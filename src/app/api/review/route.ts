import { z } from "zod";
import { ownerAccess, failure } from "../../../server/access";
import {
  feedback,
  listVideos,
  openVideo,
  saveFeedback,
} from "../../../server/review";

const command = z.discriminatedUnion("type", [
  z.object({ type: z.literal("list") }),
  z.object({ type: z.literal("open"), name: z.string() }),
  z.object({ type: z.literal("save"), feedback }),
]);

export async function POST(req: Request) {
  const auth = ownerAccess(req);
  if (!auth) return new Response(null, { status: 401 });
  try {
    const cmd = command.parse(await req.json());
    const body =
      cmd.type === "list"
        ? listVideos()
        : cmd.type === "open"
          ? openVideo(cmd.name)
          : saveFeedback(cmd.feedback);
    return Response.json(body, {
      headers: auth.cookie ? { "set-cookie": auth.cookie } : {},
    });
  } catch (e) {
    return failure(e);
  }
}
