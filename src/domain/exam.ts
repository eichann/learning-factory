import { z } from "zod";
import { ChoiceId, ExamId, Percent, QuestionId } from "./values";

// 模試（過去問をそのまま解く試験）の形と採点。techcamp の exam_questions の spec に寄せる（docs/POLICY_LOOPS.md）。
// ここは純粋な規則だけ。保存は server/exams.ts、教材の登録は server/content/register.ts。

const text = z.string().trim().min(1);

/** 解説：要点、選択肢ごとの「なぜ」（全選択肢・同じ順）、根拠にした資料。正誤だけでは学べないため（material-studio #29） */
export const examExplanation = z.object({
  point: text,
  options: z.array(z.object({ id: ChoiceId, why: text })).min(2),
  source: text,
});
export type ExamExplanation = z.infer<typeof examExplanation>;

export const examQuestion = z.object({
  id: QuestionId,
  specVersion: z.literal(1),
  type: z.literal("single_choice"),
  number: z.int().positive(),
  body: z.object({ format: z.literal("markdown"), source: text }),
  options: z
    .array(z.object({ id: ChoiceId, text }))
    .min(2)
    .max(6),
  correct: ChoiceId,
  points: z.number().positive(),
  expectedSeconds: z.int().positive(),
  tags: z.array(text),
  figure: z.object({ page: z.int(), note: text }).nullable(),
  explanation: examExplanation.nullable(),
  cite: text,
});
export type ExamQuestion = z.infer<typeof examQuestion>;

export const examIndex = z.array(
  z.object({
    id: ExamId,
    file: z.string().regex(/^[a-z0-9-]+\.json$/),
    title: text,
    minutes: z.int().positive(),
    passPercent: Percent,
  }),
);

/** 模試1回分の中身を確かめる。直し方を名指しする文を返す（空なら合格） */
export function checkExam(questions: ExamQuestion[]) {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const q of questions) {
    if (ids.has(q.id)) out.push(`問題の番号「${q.id}」が重複しています。`);
    ids.add(q.id);
    if (!q.options.some((o) => o.id === q.correct))
      out.push(`${q.id} の正解「${q.correct}」が選択肢にありません。`);
    if (new Set(q.options.map((o) => o.id)).size !== q.options.length)
      out.push(`${q.id} に同じ記号の選択肢があります。`);
    const why = q.explanation?.options.map((o) => o.id).join(",");
    if (why !== undefined && why !== q.options.map((o) => o.id).join(","))
      out.push(
        `${q.id} の解説は、選択肢と同じ記号を同じ順にすべて並べてください（解説：${why}）。`,
      );
  }
  return out;
}

export const examMode = z.enum(["real", "practice", "retry"]);
export type ExamMode = z.infer<typeof examMode>;

/** 分野は tags の「中分類:」から取る。なければ「その他」 */
export const areaOf = (q: Pick<ExamQuestion, "tags">) =>
  q.tags.find((t) => t.startsWith("中分類:"))?.slice(4) ?? "その他";
export const topicOf = (q: Pick<ExamQuestion, "tags">) =>
  q.tags.find((t) => t.startsWith("項目:"))?.slice(3) ??
  q.tags.find((t) => t.startsWith("小分類:"))?.slice(4) ??
  areaOf(q);

/** 最後に選んだ答えで採点する。答えていない問題は不正解 */
export function score(
  questions: Pick<ExamQuestion, "id" | "correct" | "points" | "tags">[],
  chosen: Map<QuestionId, ChoiceId>,
  passPercent: Percent,
) {
  const items = questions.map((q) => ({
    id: q.id,
    area: areaOf(q),
    answered: chosen.has(q.id),
    correct: chosen.get(q.id) === q.correct,
    points: q.points,
  }));
  const full = items.reduce((s, i) => s + i.points, 0);
  const got = items.reduce((s, i) => s + (i.correct ? i.points : 0), 0);
  const areas = new Map<
    string,
    { area: string; total: number; correct: number }
  >();
  for (const i of items) {
    const a = areas.get(i.area) ?? { area: i.area, total: 0, correct: 0 };
    a.total++;
    if (i.correct) a.correct++;
    areas.set(i.area, a);
  }
  const percent = full ? Math.round((got / full) * 100) : 0;
  return {
    correct: items.filter((i) => i.correct).length,
    answered: items.filter((i) => i.answered).length,
    total: items.length,
    percent,
    passed: percent >= passPercent,
    // 正答率の低い分野から並べる。同じなら問題の多い分野を先に
    areas: [...areas.values()].toSorted(
      (a, b) => a.correct / a.total - b.correct / b.total || b.total - a.total,
    ),
  };
}

/** 本番の残り時間。締切を過ぎたら 0 */
export const remaining = (deadline: number, now: number) =>
  Math.max(0, deadline - now);
