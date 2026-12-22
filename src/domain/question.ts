import { z } from "zod";
export class Notice extends Error {}
export const draft = z.object({
  goal: z.string(),
  prompt: z.string(),
  format: z.enum(["○×", "単一選択", "誤り指摘"]),
  choices: z.array(z.object({ id: z.string(), label: z.string() })),
  answer: z.string(),
  reason: z.string(),
  page: z.number(),
  quote: z.string(),
});
export type Page = { page: number; text: string };
export type Draft = z.infer<typeof draft>;
const normalize = (s: string) => s.normalize("NFKC").replace(/\s/g, "");
const checked = draft.brand<"Grounded">();
export type Grounded = z.infer<typeof checked>;
export function verify(input: unknown, pages: Page[]): Grounded {
  const q = draft.parse(input);
  const page = pages.find((p) => p.page === q.page);
  const c = q.choices;
  if (
    !page ||
    !normalize(page.text).includes(normalize(q.quote)) ||
    [
      q.goal,
      q.prompt,
      q.quote,
      q.reason,
      ...c.flatMap((x) => [x.id, x.label]),
    ].some((s) => !normalize(s)) ||
    c.length < 2 ||
    c.length > 6 ||
    new Set(c.map((x) => normalize(x.id))).size !== c.length ||
    new Set(c.map((x) => normalize(x.label))).size !== c.length ||
    !c.some((x) => x.id === q.answer) ||
    (q.format === "○×" &&
      (c.length !== 2 ||
        !["○", "×"].every((label) => c.some((x) => x.label === label))))
  )
    throw new Notice("引用・正答・選択肢を確認できません。");
  return checked.parse(q);
}
