import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { readMaterials } from "../src/server/materials";

// 診断、読む、確認、翌日の復習の一周。PCで始めて390pxのスマホ幅で続ける
const root = mkdtempSync(tmpdir() + "/lf-study-");
const port = "3212",
  url = "http://127.0.0.1:" + port,
  shots = process.env.LF_SHOTS;
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port],
  {
    env: {
      ...process.env,
      LF_DATA: root,
      LF_MATERIALS: "tests/fixtures/materials",
      PORT: port,
    },
    stdio: "inherit",
  },
);
const questions = readMaterials("tests/fixtures/materials").books[0].chapters[0]
  .questions;
const click = (p: Page, name: string | RegExp) =>
  p.getByRole("button", { name }).first().click({ timeout: 8000 });
async function shot(p: Page, name: string) {
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + " が横にはみ出しています",
  );
  if (shots)
    await p.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}
async function solve(p: Page, prompt: string, right: boolean, sure: string) {
  const q = questions.find((q) => q.prompt === prompt)!;
  const c = q.choices.find((c) => (c.id === q.answer) === right)!;
  const i = q.choices.indexOf(c);
  await p.locator(".option").nth(i).click();
  await click(p, sure);
  return q;
}
const heading = (p: Page) => p.locator(".exercise h1").innerText();
async function main() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(url + "/api/study")).status === 401) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.equal(
      (await fetch(url + "/api/study", { method: "POST" })).status,
      401,
    );
    const errors: string[] = [];
    const pc = await browser.newPage({
      viewport: { width: 1280, height: 860 },
    });
    const phone = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    for (const p of [pc, phone])
      p.on("pageerror", (e) => errors.push(String(e)));

    await pc.goto(url);
    await pc.getByText("診断を5問").waitFor();
    await shot(pc, "1-home");
    await click(pc, "診断を始める");
    const seen: string[] = [];
    for (let i = 0; i < 5; i++) {
      await pc.getByText(`診断 ${i + 1} / 5`).waitFor();
      const prompt = await heading(pc);
      if (i === 0) {
        await shot(pc, "2-diagnosis");
        // 保存後に応答だけが失われても、同じ回答を二重に記録しない
        await pc.route(
          "**/api/study",
          async (r) => {
            await r.fetch();
            await r.abort("failed");
          },
          { times: 1 },
        );
        await solve(pc, prompt, false, "自信あり");
        await click(pc, "もう一度試す");
      } else await solve(pc, prompt, true, i === 1 ? "勘" : "自信あり");
      seen.push(prompt);
    }
    await pc.getByText("読み直すのは2項目です").waitFor();
    await shot(pc, "3-result");
    await click(pc, "最初の項目を読む");
    await pc.getByRole("heading", { name: "二つの場面を見分けよう" }).waitFor();
    assert.equal(await pc.getByText("言い分を伝える場を選ぼう").count(), 0);
    await shot(pc, "4-read");

    await phone.goto(url);
    await phone.getByText("弱点を2つ直す").waitFor();
    await shot(phone, "5-phone-home");
    await click(phone, "弱点を直す");
    await phone
      .getByRole("heading", { name: "二つの場面を見分けよう" })
      .waitFor();
    await shot(phone, "6-phone-read");
    await click(phone, "本を閉じて");
    await phone.locator(".option").first().waitFor();
    const second = await heading(phone);
    assert(!seen.includes(second));
    await solve(phone, second, true, "自信あり");
    await phone.getByText("正解です").waitFor();
    await shot(phone, "7-phone-fix");
    await click(phone, "今日やることへ");
    await phone.getByText("弱点を1つ直す").waitFor();

    const db = new DatabaseSync(root + "/study.sqlite");
    assert.equal(db.prepare("SELECT count(*) n FROM attempts").get()?.n, 6);
    // 専用DBでだけ期限を過ぎたことにする。日付の境目は単体試験で確かめる
    db.exec("UPDATE goals SET due=1 WHERE goal='apa-refusal'");
    await phone.reload();
    await click(phone, "復習を始める");
    await click(phone, /選択肢を開く/);
    const third = await heading(phone);
    assert(![...seen, second].includes(third));
    await solve(phone, third, false, "迷った");
    await phone.getByText("ここは取り違えやすいところです").waitFor();
    await shot(phone, "8-phone-review");
    await click(phone, "教科書で確かめる");
    await phone
      .getByRole("heading", { name: "二つの場面を見分けよう" })
      .waitFor();
    await click(phone, "章全体を読む");
    await phone
      .getByRole("img", { name: /許可の取消しは聴聞へ/ })
      .scrollIntoViewIfNeeded();
    await phone.waitForFunction(() =>
      Array.from(document.images).every((i) => i.naturalWidth > 0),
    );
    await shot(phone, "9-phone-chapter");
    db.close();
    assert.deepEqual(errors, []);
    console.log("診断、読む、確認、翌日の復習の一周を、PCと390pxで確認");
  } finally {
    await browser.close();
  }
}
main().finally(() => server.kill("SIGTERM"));
