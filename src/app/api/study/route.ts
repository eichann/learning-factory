import { z } from "zod";
import { access, failure } from "../../../server/access";
import { database } from "../../../server/database";
import { figure, materialsRoot } from "../../../server/materials";
import { library } from "../../../server/content/read";
import { registerAtStart } from "../../../server/content/register";
import { openStudy } from "../../../server/study";
import { eventInput, openEvents } from "../../../server/events";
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
  z.object({ type: z.literal("beat"), event: eventInput }),
  z.object({ type: z.literal("time") }),
]);
// 教材は公開中の版から読む（契約 I5）。起動して最初の要求で1回だけフォルダを登録する。
// その後の直しは工房が npm run register で登録すると、次の要求から見える。
let app: {
  study: ReturnType<typeof openStudy>;
  events: ReturnType<typeof openEvents>;
  load: () => ReturnType<typeof library>;
};
function connect() {
  if (app) return app;
  const d = database(process.env.LF_DATA || "data"),
    root = materialsRoot(),
    problems = registerAtStart(d, root),
    load = () => library(d, root, problems);
  return (app = { study: openStudy(d, load), events: openEvents(d), load });
}

export async function GET(req: Request) {
  if (!access(req) || req.headers.get("sec-fetch-site") === "cross-site")
    return new Response(null, { status: 401 });
  try {
    const p = new URL(req.url).searchParams;
    const f = figure(
      connect().load(),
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
    const { study: s, events } = connect(),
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
        case "beat":
          events.record(cmd.event, now);
          return null;
        case "time":
          return events.summary(now);
      }
    };
    return Response.json(run(), {
      headers: auth.cookie ? { "set-cookie": auth.cookie } : {},
    });
  } catch (e) {
    return failure(e);
  }
}
