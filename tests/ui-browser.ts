// npm run ui:check — 学習の画面を、スマホの幅（390px）の本物のブラウザで通しで操作する。
// ホーム → 試験 → 本番 → 3問（旗つき）→ 一覧 → 採点 → 結果 → 間違えた問題だけ → 練習の答え合わせ → 記録 → 教科書（図・問題・はみ出し）→ 資格の切り替えと診断。
// サーバーは UI_URL（既定 http://127.0.0.1:3240）。データは使い捨てのフォルダにすること。画面写しは tmp/ui-shots（Git の対象外）。
import { mkdirSync } from "node:fs";
import { chromium, type Page } from "playwright";

const url = process.env.UI_URL ?? "http://127.0.0.1:3240";
const shots = "tmp/ui-shots";
const problems: string[] = [];
const steps: string[] = [];

async function overflow(page: Page, where: string) {
  const r = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  if (r[0] > r[1]) problems.push(`${where}：横にはみ出し（${r[0]} > ${r[1]}）`);
}
async function shot(page: Page, name: string) {
  await page.waitForTimeout(300);
  await overflow(page, name);
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
  steps.push(name);
}
function check(ok: unknown, what: string) {
  if (!ok) problems.push(what);
}

async function main() {
  mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(60_000);
  page.on("console", (m) => m.type() === "error" && problems.push(`console：${m.text().slice(0, 120)}`));
  page.on("pageerror", (e) => problems.push(`pageerror：${e.message.slice(0, 120)}`));
  page.on("response", (r) => r.status() >= 400 && r.status() !== 401 && problems.push(`${r.status()}：${r.url().slice(0, 100)}`));

  await page.goto(url + "/");
  // 支援士を選ぶ（模試がある資格）
  const select = page.getByLabel("学ぶ資格");
  await select.first().waitFor();
  const riss = await select.first().locator("option").evaluateAll((os) => os.find((o) => o.textContent?.includes("支援士"))?.getAttribute("value"));
  await select.first().selectOption(riss ?? "riss");
  await page.getByText("次にやること").waitFor();
  await shot(page, "01-home");

  await page.goto(url + "/#exams");
  await page.getByRole("button", { name: "本番で受ける" }).first().click();
  await page.getByRole("button", { name: "始める" }).click();
  await page.waitForURL(/#exam-session\//);
  await page.getByRole("timer").waitFor();
  await shot(page, "02-exam-q1");
  // 3問に答える（1問目は旗も立てる）
  for (let i = 0; i < 3; i++) {
    await page.locator('label:has(input[type="radio"])').nth(1).click();
    if (i === 0) await page.getByRole("button", { name: "あとで見直す" }).click();
    await page.waitForTimeout(400);
    if (i < 2) await page.getByRole("button", { name: "次へ" }).click();
  }
  await shot(page, "03-exam-q3");
  await page.getByRole("button", { name: "一覧", exact: true }).click();
  await page.getByRole("navigation", { name: "問題の一覧" }).waitFor();
  const nav = await page.getByRole("navigation", { name: "問題の一覧" }).innerText();
  check(nav.includes("答えた 3") && nav.includes("見直し 1"), `問題の一覧の数が違う：${nav.slice(0, 40)}`);
  await shot(page, "04-exam-sheet");
  await page.getByRole("button", { name: "解き終えて採点する" }).click();
  const ask = await page.getByRole("group").innerText();
  check(/未回答22問・見直し1問/.test(ask), `採点の確認の文が違う：${ask}`);
  await page.getByRole("button", { name: "採点する" }).click();
  await page.waitForURL(/#exam-result\//);
  await page.getByText("分野ごと（弱い順）").waitFor();
  await shot(page, "05-result");
  const retry = page.getByRole("button", { name: /間違えた\d+問だけ解き直す/ });
  check(await retry.count(), "結果に「間違えた問題だけ解き直す」がない");
  await page.locator("summary").first().click();
  await shot(page, "06-result-open");

  await retry.click();
  await page.waitForURL(/#exam-session\//);
  await page.locator('label:has(input[type="radio"])').first().click();
  await page.getByRole("status").filter({ hasText: /正解|不正解/ }).waitFor();
  const st = await page.getByRole("status").filter({ hasText: /正解|不正解/ }).innerText();
  check(/出典/.test(st), "練習の答え合わせに出典がない");
  await shot(page, "07-retry-checked");

  await page.goto(url + "/#records");
  await page.getByText("学習の暦").waitFor();
  await shot(page, "08-records");
  const rec = await page.locator("main").innerText();
  check(/模試/.test(rec), "記録に模試が出ていない");

  await page.goto(url + "/#book");
  await page.getByRole("button", { name: "この章を最初から読む" }).first().click();
  await page.waitForURL(/#read\//);
  await page.getByText("考えてみよう").first().waitFor();
  const imgs = await page.locator("main img").evaluateAll((is) => is.map((i) => [(i as HTMLImageElement).complete, (i as HTMLImageElement).naturalWidth]));
  check(imgs.length >= 1 && imgs.every(([c, w]) => c && Number(w) > 0), `図が出ていない：${JSON.stringify(imgs)}`);
  const quizzes = await page.getByText("考えてみよう").count();
  check(quizzes >= 5, `本文の問題が ${quizzes} 個しかない`);
  const raw = await page.locator("main").innerText();
  check(!/::(quiz|figure|video)\[/.test(raw), "差し込みが文字のまま出ている");
  const pres = await page.locator("main pre").count();
  check(pres >= 3, `コードの囲みが ${pres} 個しかない`);
  await shot(page, "09-read");

  // 行政書士に切り替えて、診断の番号が正の数になる
  const gyosei = await page.getByLabel("学ぶ資格").first().locator("option").evaluateAll((os) => os.find((o) => o.textContent?.includes("行政書士"))?.getAttribute("value"));
  await page.goto(url + "/#");
  await page.getByLabel("学ぶ資格").first().selectOption(gyosei ?? "gyosei");
  await page.goto(url + "/#diagnosis");
  const badge = page.getByText(/^診断 /);
  await badge.waitFor();
  const t = await badge.innerText();
  const m = /診断 (\d+) \/ (\d+)/.exec(t);
  check(m && Number(m[1]) >= 1 && Number(m[1]) <= Number(m[2]), `診断の番号がおかしい：${t}`);
  await shot(page, "10-diagnosis-gyosei");

  await browser.close();
  console.log(`画面 ${steps.length} 枚を ${shots} に保存`);
  if (problems.length) {
    console.log("問題：\n- " + [...new Set(problems)].join("\n- "));
    process.exitCode = 1;
  } else console.log("問題なし");
}
main().catch((e) => {
  console.error(e);
  console.log("ここまで：" + steps.join(" → "));
  if (problems.length) console.log("問題：\n- " + [...new Set(problems)].join("\n- "));
  process.exit(1);
});
