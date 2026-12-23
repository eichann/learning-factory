import { z } from "zod";
import { access, failure } from "../../../server/access";
import { database } from "../../../server/database";
import { figure, materialsRoot } from "../../../server/materials";
import { library } from "../../../server/content/read";
import { registerAtStart } from "../../../server/content/register";
import { openStudy } from "../../../server/study";
import { eventInput, openEvents } from "../../../server/events";
import { attemptInput } from "../../../domain/goal";
import { answerInput, openExams, startInput } from "../../../server/exams";
import { CourseId, OWNER, SessionId } from "../../../domain/values";

const id = z.string().regex(/^[a-z0-9-]+$/);
const command = z.discriminatedUnion("type", [
  z.object({ type: z.literal("home"), book: CourseId.optional() }),
  z.object({ type: z.literal("result") }),
  z.object({
    type: z.literal("next"),
    mode: attemptInput.shape.mode,
    goal: id.optional(),
    book: CourseId.optional(),
  }),
  z.object({ type: z.literal("answer"), answer: attemptInput }),
  z.object({ type: z.literal("read"), book: id, id }),
  z.object({ type: z.literal("report"), book: id, question: id }),
  z.object({ type: z.literal("beat"), event: eventInput }),
  z.object({ type: z.literal("time"), book: CourseId.optional() }),
  // 模試（過去問）。値は入口で1回だけ確かめる（domain/values.ts）
  z.object({ type: z.literal("exams"), book: CourseId }),
  z.object({ type: z.literal("examStart"), start: startInput }),
  z.object({ type: z.literal("examView"), session: SessionId }),
  z.object({ type: z.literal("examAnswer"), answer: answerInput }),
  z.object({ type: z.literal("examFinish"), session: SessionId }),
  z.object({ type: z.literal("examResult"), session: SessionId }),
  // 記録の画面：学習時間・連続日数・暦と、終わった模試
  z.object({ type: z.literal("records"), book: CourseId.optional() }),
]);
// 教材は公開中の版から読む（契約 I5）。起動して最初の要求で1回だけフォルダを登録する。
// その後の直しは工房が npm run register で登録すると、次の要求から見える。
let app: {
  study: ReturnType<typeof openStudy>;
  events: ReturnType<typeof openEvents>;
  exams: ReturnType<typeof openExams>;
  load: () => ReturnType<typeof library>;
};
function connect() {
  if (app) return app;
  const d = database(process.env.LF_DATA || "data"),
    root = materialsRoot(),
    problems = registerAtStart(d, root),
    load = () => library(d, root, problems);
  return (app = {
    study: openStudy(d, load),
    events: openEvents(d),
    exams: openExams(d, load),
    load,
  });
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
    const app = connect(),
      s = app.study(auth.learner),
      events = app.events(auth.learner),
      exams = app.exams(auth.learner),
      now = Date.now(),
      cmd = command.parse(await req.json());
    const run = () => {
      switch (cmd.type) {
        case "home":
          return s.home(now, cmd.book);
        case "result":
          return s.result();
        case "next":
          return s.next(cmd.mode, now, cmd.goal, cmd.book);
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
          return events.summary(now, cmd.book);
        case "exams":
          return exams.list(cmd.book, now);
        case "examStart":
          return exams.start(cmd.start, now);
        case "examView":
          return exams.view(cmd.session, now);
        case "examAnswer":
          return exams.answer(cmd.answer, now);
        case "examFinish":
          return exams.finish(cmd.session, now);
        case "examResult":
          return exams.result(cmd.session);
        case "records":
          return {
            owner: auth.learner === OWNER,
            time: events.summary(now, cmd.book),
            exams: exams
              .finished(now - 90 * 86_400_000)
              .filter((e) => !cmd.book || e.book === cmd.book),
          };
      }
    };
    return Response.json(run(), {
      headers: auth.cookie ? { "set-cookie": auth.cookie } : {},
    });
  } catch (e) {
    return failure(e);
  }
}
