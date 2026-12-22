import { z } from "zod";
export const answerInput = z.object({
  slot: z.uuid(),
  choice: z.string().min(1),
  confidence: z.enum(["自力", "迷った", "わからない"]),
  device: z.enum(["pc", "mobile"]),
  elapsed: z.int().nonnegative(),
});
export type Answer = z.infer<typeof answerInput>;
const day = 86400000,
  offset = 9 * 3600000;
export function schedule(
  stage: number,
  correct: boolean,
  confidence: Answer["confidence"],
  seen: boolean,
  retry: boolean,
  now: number,
) {
  const reset = !correct || confidence === "わからない";
  const promote = !reset && !retry && !seen && confidence === "自力";
  const interval = promote ? [1, 3, 7, 14, 30][Math.min(stage, 4)] : 1;
  return {
    stage: reset ? 0 : promote ? Math.min(stage + 1, 5) : stage,
    due: (Math.floor((now + offset) / day) + interval) * day - offset,
  };
}
export function ordered<T extends { due: number; priority: number }>(
  rows: T[],
) {
  return rows.toSorted((a, b) => a.due - b.due || b.priority - a.priority);
}
