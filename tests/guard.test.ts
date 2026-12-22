import { test } from "node:test";
import assert from "node:assert/strict";
import { allow, digest, type Preview } from "../src/server/consent";
import { verify } from "../src/domain/question";
import { questions, lesson } from "../src/server/sample";
import { access } from "../src/server/access";
import { readFileSync, readdirSync } from "node:fs";
test("確認した本文や送信モデルが変わったらClaudeへ渡せない", () => {
  const p: Preview = {
    kind: "generate",
    id: "test",
    destination: "Anthropic / Claude Agent SDK",
    numbers: [1],
    model: "sonnet",
    pages: [lesson],
    images: [],
    history: [],
    message: "",
  };
  assert.throws(() => allow({ ...p, pages: [] }, digest(p)));
  assert.throws(() => allow({ ...p, model: "opus" }, digest(p)));
});
test("架空の引用や範囲外のページ、重複した選択肢、不明な正答を採用しない", () => {
  const q = questions[0];
  for (const bad of [
    { quote: "教材にはない記述" },
    { page: 2 },
    { answer: "missing" },
    { reason: " " },
    { choices: [q.choices[0], q.choices[0]] },
  ])
    assert.throws(() => verify({ ...q, ...bad }, [lesson]));
});
test("未認証の外部端末と別サイトからの送信を拒否する", () => {
  process.env.LF_ORIGIN = "https://private.test";
  process.env.LF_PASSWORD = "test-password-123456789";
  const req = (host: string, origin: string, password = "") =>
    new Request(origin, {
      method: "POST",
      headers: { host, origin, "x-learning": "1", "x-login": password },
    });
  assert.equal(access(req("private.test", "https://private.test")), null);
  assert.ok(
    access(
      req("private.test", "https://private.test", process.env.LF_PASSWORD),
    )?.cookie.includes("HttpOnly"),
  );
  assert.equal(access(req("localhost:3210", "https://private.test")), null);
});
test("学習の規則は外部実装を読み込まず、Claudeへの入口とログを増やさない", () => {
  for (const file of readdirSync("src", {
    recursive: true,
    encoding: "utf8",
  }).filter((f) => /\.tsx?$/.test(f))) {
    const code = readFileSync("src/" + file, "utf8");
    assert.doesNotMatch(code, /console\.|as (Approved|Grounded)\b/);
    if (file.startsWith("domain/"))
      assert.doesNotMatch(code, /from ['"](?!\.\/|zod)/);
    if (file !== "server/claude.ts") assert.doesNotMatch(code, /@anthropic-ai/);
    if (
      !/^app\/api\/(study\/)?route\.ts$/.test(file) &&
      file.startsWith("app/")
    )
      assert.doesNotMatch(
        code,
        /import (?!type).*?server\/(database|store|claude|workspace)/,
      );
  }
});
