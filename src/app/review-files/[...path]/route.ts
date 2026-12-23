// 確認ページの中で、movie-factory の絵コンテ（HTML）と動画を開くための受け口。
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { ownerAccess } from "../../../server/access";
import { videoFile } from "../../../server/review";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  if (!ownerAccess(req) || req.headers.get("sec-fetch-site") === "cross-site")
    return new Response(null, { status: 401 });
  let f: ReturnType<typeof videoFile>;
  try {
    f = videoFile((await params).path.map(decodeURIComponent));
  } catch {
    return new Response(null, { status: 404 });
  }
  const headers: Record<string, string> = {
    "Content-Type": f.type,
    "Cache-Control": "private, no-cache",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Accept-Ranges": "bytes",
  };
  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const start = range[1]
      ? Number(range[1])
      : Math.max(0, f.size - Number(range[2]));
    const end =
      range[1] && range[2]
        ? Math.min(Number(range[2]), f.size - 1)
        : f.size - 1;
    if (start > end || start >= f.size)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${f.size}` },
      });
    return new Response(
      Readable.toWeb(
        createReadStream(f.file, { start, end }),
      ) as ReadableStream,
      {
        status: 206,
        headers: {
          ...headers,
          "Content-Range": `bytes ${start}-${end}/${f.size}`,
          "Content-Length": String(end - start + 1),
        },
      },
    );
  }
  return new Response(
    Readable.toWeb(createReadStream(f.file)) as ReadableStream,
    { headers: { ...headers, "Content-Length": String(f.size) } },
  );
}
