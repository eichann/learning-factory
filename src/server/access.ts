import { timingSafeEqual, createHmac } from "node:crypto";
import { Notice } from "../domain/question";
const localKey = crypto.randomUUID();
function same(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function access(req: Request) {
  const host = req.headers.get("host");
  const port = process.env.PORT || "3210";
  const local =
    (host === "127.0.0.1:" + port || host === "localhost:" + port) &&
    !req.headers.has("tailscale-user-login") &&
    (!req.headers.has("x-forwarded-host") ||
      req.headers.get("x-forwarded-host") === host);
  const origin = local ? "http://" + host : process.env.LF_ORIGIN;
  if (
    !origin ||
    (!local && (!origin.startsWith("https://") || origin !== "https://" + host))
  )
    return null;
  if (
    req.method === "POST" &&
    (req.headers.get("origin") !== origin ||
      req.headers.get("x-learning") !== "1")
  )
    return null;
  if (local) {
    if (
      req.method === "GET" &&
      !req.headers
        .get("cookie")
        ?.split("; ")
        .includes("lf-local=" + localKey)
    )
      return null;
    return {
      cookie: "lf-local=" + localKey + "; HttpOnly; SameSite=Strict; Path=/",
    };
  }
  const key = process.env.LF_PASSWORD;
  if (!key || key.length < 20) return null;
  const day = Math.floor(Date.now() / 86400000);
  const token = createHmac("sha256", key)
    .update(origin + day)
    .digest("hex");
  if (
    same(
      req.headers.get("cookie")?.match(/(?:^|; )__Host-lf=([^;]+)/)?.[1] ?? "",
      token,
    )
  )
    return { cookie: "" };
  if (
    req.method === "POST" &&
    same(req.headers.get("x-login") ?? "", encodeURIComponent(key))
  )
    return {
      cookie:
        "__Host-lf=" + token + "; Path=/; Secure; HttpOnly; SameSite=Strict",
    };
  return null;
}
export function failure(e: unknown) {
  return Response.json(
    {
      error:
        e instanceof Notice
          ? e.message
          : "処理できませんでした。入力と保存先を確認してください。",
    },
    { status: 400 },
  );
}
