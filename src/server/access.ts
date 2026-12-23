import { timingSafeEqual, createHmac } from "node:crypto";
import { Notice } from "../domain/question";
import { OWNER } from "../domain/values";
const localKey = crypto.randomUUID();
function same(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
/** 本人の確認。通れば、誰の記録を開くか（learner）を返す。今の入口はどれも持ち主だけのもの */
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
      learner: OWNER,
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
    return { learner: OWNER, cookie: "" };
  if (
    req.method === "POST" &&
    same(req.headers.get("x-login") ?? "", encodeURIComponent(key))
  )
    return {
      learner: OWNER,
      cookie:
        "__Host-lf=" + token + "; Path=/; Secure; HttpOnly; SameSite=Strict",
    };
  return null;
}
/** 持ち主だけの入口（原本の PDF・動画の確認）。招いた人は通さない */
export function ownerAccess(req: Request) {
  const auth = access(req);
  return auth?.learner === OWNER ? auth : null;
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
