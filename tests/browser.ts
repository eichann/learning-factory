import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
const root = mkdtempSync(tmpdir() + "/lf-browser-");
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3211"],
  { env: { ...process.env, LF_DATA: root, PORT: "3211" }, stdio: "inherit" },
);
import { chromium } from "playwright";
import assert from "node:assert/strict";
async function main() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const pc = await browser.newPage();
    const mobile = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    const url = "http://127.0.0.1:3211";
    const click = async (p: typeof pc, name: string) =>
      p.getByRole("button", { name }).first().click({ timeout: 10000 });
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null)
        throw Error("テスト用サーバーが起動できません");
      try {
        if ((await fetch(url + "/api")).status === 401) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.equal((await fetch(url + "/api")).status, 401);
    assert.equal((await fetch(url + "/api", { method: "POST" })).status, 401);
    await pc.goto(url + "/pdf");
    await click(pc, "サンプルを読む");
    await click(pc, "ここまでを試す");
    await pc.waitForURL("**/pdf#quiz/sample");
    await mobile.goto(pc.url());
    await mobile.getByText(/言い過ぎ/).waitFor();
    await click(pc, "言い過ぎ");
    await pc.route(
      "**/api",
      async (route) => {
        await route.fetch();
        await route.abort("failed");
      },
      { times: 1 },
    );
    await click(pc, "自力");
    await click(pc, "再試行");
    await pc.getByText(/正解/).first().waitFor();
    await click(mobile, "妥当");
    await click(mobile, "自力");
    await mobile.getByText(/正解/).first().waitFor();
    await mobile.reload();
    await mobile.getByText(/正解/).first().waitFor();
    await click(mobile, "原文を見る");
    await mobile.locator("article").waitFor();
    assert(
      await mobile.evaluate(() => document.documentElement.scrollWidth <= 390),
    );
    await click(mobile, "原文を閉じる");
    await click(mobile, "次へ");
    await click(mobile, "終了");
    await mobile.getByText(/回答済み 1 問/).waitFor();
    const db = new DatabaseSync(root + "/study.sqlite");
    assert.equal(db.prepare("SELECT count(*) n FROM answers").get()?.n, 1);
    assert.equal(db.prepare("SELECT source FROM answers").get()?.source, 1);
    // この専用DBでだけ期限を過去にする。日付境界自体はドメインテストで検証する。
    db.exec("UPDATE cards SET due=1 WHERE last<>''");
    await mobile.reload();
    await click(mobile, "復習を始める");
    await mobile.getByText(/選択肢を開く/).waitFor();
    assert.equal(await mobile.locator(".option").count(), 0);
    await click(mobile, "選択肢を開く");
    await click(mobile, "言い過ぎ");
    await click(mobile, "自力");
    await mobile.getByText(/正解/).first().waitFor();
    assert.equal(db.prepare("SELECT max(stage) n FROM answers").get()?.n, 2);
    db.close();
    await click(mobile, "終了");
    await mobile.getByText("＋ 教材を追加").click();
    await mobile
      .locator("input[type=file]")
      .setInputFiles("tests/fixtures/plant.pdf");
    await click(mobile, "PDFを開く");
    await mobile.getByAltText("原本 1 ページ").waitFor();
    await mobile.getByRole("button", { name: "→", exact: true }).click();
    await mobile.getByAltText("原本 2 ページ").waitFor();
    await mobile.waitForFunction(() =>
      Array.from(document.images).some((i) => i.naturalWidth > 0),
    );
    assert(
      await mobile.evaluate(() => document.documentElement.scrollWidth <= 390),
    );
    await click(mobile, "画像を確認して抽出");
    await mobile.getByAltText("送信画像").waitFor();
    await click(mobile, "やめる");
    process.stdout.write("PCと390pxで再送・原文・終了を確認\n");
  } finally {
    await browser.close();
  }
}
main().finally(() => server.kill("SIGTERM"));
