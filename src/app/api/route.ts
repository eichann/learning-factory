import { z } from "zod";
import { readFileSync } from "node:fs";
import { openStore } from "../../server/store";
import { ownerAccess, failure } from "../../server/access";
import { answerInput } from "../../domain/review";
import { workspace } from "../../server/workspace";
import { request, digest } from "../../server/consent";
import { upload, original, render, limit } from "../../server/pdf";
import { Notice } from "../../domain/question";
const id = z.string().regex(/^(sample|[a-f0-9]{64})$/);
const action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("home") }),
  z.object({ type: z.enum(["read", "stop", "delete"]), id }),
  z.object({ type: z.literal("position"), id, page: z.int().positive() }),
  z.object({ type: z.literal("prepare"), id, input: request }),
  z.object({
    type: z.literal("confirm"),
    id,
    input: request,
    proof: z.string(),
    token: z.uuid(),
  }),
  z.object({ type: z.literal("decide"), id, q: z.uuid(), accept: z.boolean() }),
  z.object({ type: z.enum(["start", "current"]), mode: z.string() }),
  z.object({
    type: z.literal("answer"),
    mode: z.string(),
    answer: answerInput,
  }),
  z.object({
    type: z.enum(["next", "exclude", "viewed"]),
    mode: z.string(),
    slot: z.uuid(),
  }),
]);
function connect() {
  const store = openStore(process.env.LF_DATA || "data");
  return { store, library: workspace(store.data) };
}
let connection: ReturnType<typeof connect>;
export async function GET(req: Request) {
  if (!ownerAccess(req) || req.headers.get("sec-fetch-site") === "cross-site")
    return new Response(null, { status: 401 });
  try {
    const params = new URL(req.url).searchParams;
    const { store } = (connection ??= connect());
    const path = original(store.data, id.parse(params.get("book")));
    const n = params.get("page");
    const bytes = n
      ? await render(path, z.coerce.number().int().positive().parse(n))
      : readFileSync(path);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": n ? "image/jpeg" : "application/pdf",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Security-Policy": "frame-ancestors 'self'",
      },
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  const auth = ownerAccess(req);
  if (!auth) return new Response(null, { status: 401 });
  try {
    const { store, library } = (connection ??= connect());
    const now = Date.now();
    if (Number(req.headers.get("content-length")) > limit + 65536)
      throw new Notice("サイズ超過です。50 MB 以下にしてください。");
    if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) throw new Notice("PDFを選んでください。");
      return Response.json(
        await upload(
          store.data,
          file,
          String(form.get("subject") || ""),
          String(form.get("asOf") || ""),
        ),
      );
    }
    const cmd = action.parse(await req.json());
    if ("id" in cmd) {
      const { id } = cmd;
      if (cmd.type === "prepare") {
        const p = await library.prepare(id, cmd.input);
        return Response.json({
          ...p,
          images: undefined,
          proof: digest(p),
          token: crypto.randomUUID(),
        });
      }
      if (cmd.type === "confirm")
        await library.confirm(id, cmd.input, cmd.proof, cmd.token);
      if (cmd.type === "position") library.position(id, cmd.page);
      if (cmd.type === "decide") library.decide(id, cmd.q, cmd.accept);
      if (cmd.type === "stop") library.stop(id);
      if (cmd.type === "delete") library.remove(id);
      else return Response.json(library.read(id));
    }
    if (cmd.type === "start") store.start(cmd.mode, now);
    if (cmd.type === "answer") store.answer(cmd.answer, now, cmd.mode);
    if (cmd.type === "viewed") store.viewed(cmd.mode, cmd.slot);
    if (cmd.type === "next" || cmd.type === "exclude")
      store.advance(cmd.mode, cmd.slot, cmd.type === "exclude", now);
    const question = "mode" in cmd ? store.current(cmd.mode) : null;
    const source = question?.result
      ? library
          .read(question.book)
          .pages.find((p) => p.page === question.result?.page)?.text
      : null;
    return Response.json(
      { home: store.home(now), question, source },
      { headers: auth.cookie ? { "set-cookie": auth.cookie } : {} },
    );
  } catch (e) {
    return failure(e);
  }
}
