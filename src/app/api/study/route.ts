import { z } from "zod";
import { access, failure } from "../../../server/access";
import { database } from "../../../server/database";
import {
  figure,
  materialsRoot,
  readMaterials,
} from "../../../server/materials";
import { openStudy } from "../../../server/study";
import { attemptInput } from "../../../domain/goal";

const id = z.string().regex(/^[a-z0-9-]+$/);
const command = z.discriminatedUnion("type", [
  z.object({ type: z.literal("home") }),
  z.object({ type: z.literal("result") }),
  z.object({
    type: z.literal("next"),
    mode: attemptInput.shape.mode,
    goal: id.optional(),
  }),
  z.object({ type: z.literal("answer"), answer: attemptInput }),
  z.object({ type: z.literal("read"), book: id, id }),
  z.object({ type: z.literal("report"), book: id, question: id }),
]);
const load = () => readMaterials(materialsRoot());
let study: ReturnType<typeof openStudy>;
const connect = () =>
  (study ??= openStudy(database(process.env.LF_DATA || "data"), load));

export async function GET(req: Request) {
  if (!access(req) || req.headers.get("sec-fetch-site") === "cross-site")
    return new Response(null, { status: 401 });
  try {
    const p = new URL(req.url).searchParams;
    const f = figure(
      load(),
      p.get("book") ?? "",
      p.get("chapter") ?? "",
      p.get("src") ?? "",
    );
    return new Response(new Uint8Array(f.bytes), {
      headers: {
        "Content-Type": f.type,
        "Cache-Control": "private, no-cache",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  const auth = access(req);
  if (!auth) return new Response(null, { status: 401 });
  try {
    const s = connect(),
      now = Date.now(),
      cmd = command.parse(await req.json());
    const run = () => {
      switch (cmd.type) {
        case "home":
          return s.home(now);
        case "result":
          return s.result();
        case "next":
          return s.next(cmd.mode, now, cmd.goal);
        case "answer":
          return s.answer(cmd.answer, now);
        case "read":
          return s.read(cmd.book, cmd.id);
        case "report":
          s.report(cmd.book, cmd.question, now);
          return s.home(now);
      }
    };
    return Response.json(run(), {
      headers: auth.cookie ? { "set-cookie": auth.cookie } : {},
    });
  } catch (e) {
    return failure(e);
  }
}
