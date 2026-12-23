import { z } from "zod";
import { ownerAccess, failure } from "../../../server/access";
import {
  feedback,
  feedbackLog,
  listVideos,
  openVideo,
  progress,
  saveFeedback,
} from "../../../server/review";

const command = z.discriminatedUnion("type", [
  z.object({ type: z.literal("list") }),
  z.object({ type: z.literal("admin") }),
  z.object({ type: z.literal("open"), name: z.string() }),
  z.object({ type: z.literal("save"), feedback }),
]);

export async function POST(req: Request) {
  const auth = ownerAccess(req);
  if (!auth) return new Response(null, { status: 401 });
  try {
    const cmd = command.parse(await req.json());
    const run = () => {
      switch (cmd.type) {
        case "list":
          return listVideos();
        case "admin":
          return { videos: progress(), feedback: feedbackLog() };
        case "open":
          return openVideo(cmd.name);
        case "save":
          return saveFeedback(cmd.feedback);
      }
    };
    return Response.json(run(), {
      headers: auth.cookie ? { "set-cookie": auth.cookie } : {},
    });
  } catch (e) {
    return failure(e);
  }
}
