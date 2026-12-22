import { z } from "zod";
import { hash } from "./pdf";
import { Notice } from "../domain/question";
export const request = z.object({
  kind: z.enum(["extract", "generate", "chat"]),
  model: z.enum(["sonnet", "haiku", "opus"]),
  numbers: z.array(z.int().positive()).min(1).max(5),
  message: z.string().max(4000).default(""),
  thread: z.uuid().optional(),
});
const payload = request.extend({
  id: z.string(),
  pages: z.array(z.object({ page: z.int(), text: z.string() })),
  images: z.array(z.string()),
  history: z.array(z.object({ question: z.string(), reply: z.string() })),
  destination: z.literal("Anthropic / Claude Agent SDK"),
});
export type Preview = z.infer<typeof payload>;
const approved = payload.brand<"Approved">();
export type Approved = z.infer<typeof approved>;
export const digest = (p: Preview) => hash(JSON.stringify(payload.parse(p)));
export function allow(p: Preview, confirmation: string): Approved {
  if (digest(p) !== confirmation)
    throw new Notice("送信内容が変わりました。再確認してください。");
  return approved.parse(p);
}
