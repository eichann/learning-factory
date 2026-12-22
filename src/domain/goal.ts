import { z } from "zod";
import { schedule } from "./review";

export const attemptInput = z.object({
  id: z.uuid(),
  mode: z.enum(["diagnosis", "fix", "review"]),
  book: z.string(),
  question: z.string(),
  choice: z.string().min(1),
  confidence: z.enum(["自信あり", "迷った", "勘"]),
  elapsed: z.int().nonnegative(),
  device: z.enum(["pc", "mobile"]),
});
export type Attempt = z.infer<typeof attemptInput>;

const day = 86400000,
  offset = 9 * 3600000;
/** 日本時間の、その日の午前0時 */
export const today = (now: number) =>
  Math.floor((now + offset) / day) * day - offset;

/** 1回の答えから、弱点かどうかと次に聞く日を決める。勘の正解は弱点として扱う。 */
export function judge(
  mode: Attempt["mode"],
  stage: number,
  correct: boolean,
  confidence: Attempt["confidence"],
  now: number,
) {
  const weak = !correct || confidence === "勘";
  const sure = confidence === "自信あり";
  // 最初から自信を持って正解できた項目は、翌日ではなく3日後に確かめる
  const base = mode === "diagnosis" ? Number(!weak && sure) : stage;
  const next = schedule(
    base,
    correct,
    weak ? "わからない" : sure ? "自力" : "迷った",
    mode === "fix", // 読んだ直後の正解では間隔を延ばさない
    false,
    now,
  );
  return { weak, ...next };
}

/** まだ出していない問題を優先し、なければ最後に出した日が古い問題を選ぶ */
export function choose<T extends { id: string }>(
  questions: T[],
  asked: Map<string, number>,
) {
  return questions.toSorted(
    (a, b) => (asked.get(a.id) ?? 0) - (asked.get(b.id) ?? 0),
  )[0];
}

// 1件にかかる時間の目安（分）。実績がたまったら見直す
export const cost = { review: 2, weak: 12, diagnosis: 2 };

/** 残り時間に収まる量だけを、復習、弱点、診断の順に選ぶ */
export function fit(
  minutes: number,
  waiting: { review: number; weak: number; diagnosis: number },
) {
  let left = Math.max(0, minutes);
  const take = (kind: keyof typeof cost) => {
    const n = Math.min(waiting[kind], Math.floor(left / cost[kind]));
    left -= n * cost[kind];
    return n;
  };
  return {
    review: take("review"),
    weak: take("weak"),
    diagnosis: take("diagnosis"),
  };
}
