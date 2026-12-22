// npm run design:check — デザインのカタログと型見本を、本物のブラウザで調べる。
// 390px と 1280px、明るい・暗い、文字200% のそれぞれで：横にはみ出さない／押せるものは 44px 以上／入力欄は 16px 以上。
// 画面写しは tmp/design-shots（Git の対象外）へ。サーバーは DESIGN_URL、なければ自分で 3230 番に立てる。
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawn, type ChildProcess } from "node:child_process";
import { chromium, type Page } from "playwright";

const PORT = process.env.DESIGN_PORT ?? "3230";
const url = process.env.DESIGN_URL ?? `http://127.0.0.1:${PORT}`;
const pages = ["/design", "/design/home", "/design/exam", "/design/result"];
const widths = [390, 1280];
const shots = "tmp/design-shots";
const TAP = 44;

async function up() {
  try {
    return (await fetch(url + "/design")).ok;
  } catch {
    return false;
  }
}
async function serve(): Promise<ChildProcess | null> {
  if (await up()) return null;
  const data = mkdtempSync(tmpdir() + "/lf-design-");
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", PORT], {
    env: { ...process.env, LF_DATA: data, PORT },
    stdio: "ignore",
  });
  for (let i = 0; i < 150; i++) {
    if (await up()) return server;
    await new Promise((r) => setTimeout(r, 200));
  }
  server.kill();
  throw Error("サーバーが起動しない（先に npm run build）");
}

/** 押せるもの（ボタン・タブ・選択肢・ナビのリンク・ボタン形のリンク）の大きさを調べる */
function smallTargets(page: Page) {
  return page.evaluate((TAP) => {
    const sel = 'button, [role="tab"], label:has(> input[type="radio"]), nav a, a[data-slot="button"], summary';
    const bad: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (r.width <= 1 || r.height <= 1 || st.visibility === "hidden" || el.closest("[aria-hidden=true]")) continue;
      if (el.matches('[data-slot="button"]') && st.textDecorationLine.includes("underline") && el.closest("p")) continue;
      if (r.height < TAP - 0.5 || r.width < TAP - 0.5)
        bad.push(`${el.tagName.toLowerCase()}「${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 20)}」${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return bad;
  }, TAP);
}
function overflow(page: Page) {
  return page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const sw = document.documentElement.scrollWidth;
    if (sw <= w) return null;
    // どれがはみ出したかを示す（横に動く囲みの中は除く）
    const culprits: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const r = el.getBoundingClientRect();
      if (r.right > w + 1 && !el.closest("pre, [data-scroll]")) culprits.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`);
      if (culprits.length > 3) break;
    }
    return `scrollWidth ${sw} > ${w}: ${culprits.join(" | ")}`;
  });
}
function smallInputs(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("input:not([type=radio]):not([type=checkbox]), textarea, select")]
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
      .map((el) => el.outerHTML.slice(0, 60)),
  );
}

async function main() {
  const server = await serve();
  const browser = await chromium.launch({ channel: "chrome" });
  mkdirSync(shots, { recursive: true });
  const failures: string[] = [];
  let checks = 0;
  try {
    for (const width of widths)
      for (const theme of ["light", "dark"] as const) {
        const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
        await ctx.addInitScript((t) => localStorage.setItem("lf-theme", t), theme);
        const page = await ctx.newPage();
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(e.message));
        for (const path of pages) {
          const where = `${path} ${width}px ${theme}`;
          await page.goto(url + path, { waitUntil: "networkidle" });
          await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme);
          const name = `${path.replace(/\//g, "_").slice(1)}-${width}-${theme}`;
          await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
          for (const [what, list] of [
            ["押せる大きさ", await smallTargets(page)],
            ["入力欄の字", await smallInputs(page)],
          ] as const) {
            checks++;
            if (list.length) failures.push(`${where} ${what}: ${list.slice(0, 5).join(", ")}`);
          }
          for (const zoom of ["100%", "200%"]) {
            await page.evaluate((z) => (document.documentElement.style.fontSize = z), zoom);
            await page.waitForTimeout(50);
            checks++;
            const o = await overflow(page);
            if (o) failures.push(`${where} 文字${zoom} 横はみ出し: ${o}`);
            if (zoom === "200%" && theme === "light") await page.screenshot({ path: `${shots}/${name}-text200.png`, fullPage: true });
          }
          await page.evaluate(() => (document.documentElement.style.fontSize = ""));
          if (path === "/design/exam") {
            await page.getByRole("button", { name: "一覧" }).click();
            await page.getByRole("dialog").waitFor();
            await page.waitForTimeout(500);
            await page.screenshot({ path: `${shots}/${name}-sheet.png` });
            checks++;
            const inSheet = await smallTargets(page);
            if (inSheet.length) failures.push(`${where} 引き出しの中 押せる大きさ: ${inSheet.join(", ")}`);
            await page.keyboard.press("Escape");
          }
        }
        checks++;
        if (errors.length) failures.push(`${width}px ${theme} 画面の誤り: ${errors.join(" / ")}`);
        await ctx.close();
      }
  } finally {
    await browser.close();
    server?.kill();
  }
  console.log(`調べた数: ${checks}　画面写し: ${shots}/`);
  if (failures.length) {
    console.error(`落ちた: ${failures.length}件\n` + failures.join("\n"));
    process.exit(1);
  }
  console.log("design:check すべて通過");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
