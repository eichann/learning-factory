import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawn } from "node:child_process";
import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";

// 動画の確認ページ：台本・絵コンテ・動画にFBを書きため、まとめて保存する。架空の動画フォルダで試す
const root = mkdtempSync(join(tmpdir(), "lf-review-"));
const dir = join(root, "demo-1_test");
for (const d of ["production", "storyboard"])
  mkdirSync(join(dir, d), { recursive: true });
writeFileSync(
  join(dir, "story.json"),
  JSON.stringify({
    title: "架空の解説動画",
    goal: "見終わった人が、二つを見分けられる",
    chapters: [
      {
        id: "intro",
        no: "",
        title: "はじめに",
        beats: [
          { cap: "最初の一言です。", know: "始まり" },
          { cap: "考える間を置く一言です。", know: "問い", pauseAfter: 2 },
        ],
      },
      {
        id: "c1",
        no: "1",
        title: "本題",
        beats: [{ cap: "本題の一言です。", know: "本題" }],
      },
    ],
  }),
);
writeFileSync(
  join(dir, "timeline.js"),
  "window.TIMELINE = " +
    JSON.stringify({
      chapters: [
        { id: "intro", dur: 1, beats: [{ start: 0 }, { start: 0.5 }] },
        { id: "c1", dur: 1, beats: [{ start: 0.2 }] },
      ],
    }) +
    ";",
);
writeFileSync(
  join(dir, "storyboard/scenes.js"),
  `window.SCENES = [{id: "s1", title: "二つの場面", beats: [{know: "見分ける", say: "架空の一言です。"}], patterns: [
    {name: "たとえを使う", idea: "a", notes: ["左から出る"], panels: [(t, s) => '<text x="100" y="100" font-size="40">案1 ' + (s ? "静止" : t.toFixed(1)) + '</text>']},
    {name: "図だけ", idea: "b", notes: ["丸が出る"], panels: [(t, s) => '<circle cx="640" cy="360" r="' + (s ? 80 : 80 * t) + '"/>']}]}];`,
);
writeFileSync(
  join(dir, "storyboard/index.html"),
  `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/slow"><body><p>元の絵コンテ</p><script src="scenes.js"></script></body>`,
);
execFileSync("ffmpeg", [
  "-v",
  "error",
  "-f",
  "lavfi",
  "-i",
  "color=c=gray:s=320x180:d=2:r=24",
  "-pix_fmt",
  "yuv420p",
  join(dir, "production/demo.mp4"),
]);

const port = "3213",
  url = "http://127.0.0.1:" + port,
  shots = process.env.LF_SHOTS;
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port],
  {
    env: {
      ...process.env,
      LF_MOVIES: root,
      LF_DATA: join(root, "data"),
      PORT: port,
    },
    stdio: "inherit",
  },
);
async function shot(p: Page, name: string) {
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + " が横にはみ出しています",
  );
  if (shots)
    await p.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}
const saved = () =>
  readdirSync(join(dir, "review"))
    .sort()
    .map((f) => readFileSync(join(dir, "review", f), "utf8"));

let current: Page | undefined;
async function main() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(url + "/api/review")).status !== 0) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    // 外からの送信とクッキーのない読み出しは断る
    assert.equal(
      (await fetch(url + "/api/review", { method: "POST" })).status,
      401,
    );
    assert.equal(
      (await fetch(url + "/review-files/demo-1_test/production/demo.mp4"))
        .status,
      401,
    );
    const errors: string[] = [];
    const pc = await (
      await browser.newContext({
        viewport: { width: 1280, height: 860 },
      })
    ).newPage();
    pc.on("pageerror", (e) => errors.push(String(e)));
    pc.setDefaultTimeout(8000);
    current = pc;
    await pc.goto(url + "/review");

    // 関門1：一言をクリックして書く。再読み込みしても書きかけは残る
    await pc
      .getByRole("heading", { name: "架空の解説動画" })
      .waitFor({ timeout: 10000 });
    await pc.getByText("2秒止める").waitFor();
    await pc.getByRole("button", { name: "導入-2にFBを書く" }).click();
    await pc.getByPlaceholder("導入-2 へのFB").fill("問いの前に\n間がほしい");
    await pc.getByPlaceholder("全体を通して感じたこと").fill("全体に少し長い");
    await pc.reload();
    await pc.getByPlaceholder("導入-2 へのFB").waitFor();
    assert.equal(
      await pc.getByPlaceholder("導入-2 へのFB").inputValue(),
      "問いの前に\n間がほしい",
    );
    await shot(pc, "review-1-script");
    await pc.getByRole("button", { name: "まとめてAIに送る" }).click();
    await pc.getByRole("status").getByText("1件を保存しました").waitFor();
    let md = saved();
    assert.equal(md.length, 1);
    assert.match(md[0], /# FB 関門1（台本）demo-1_test/);
    assert.match(md[0], /全体に少し長い/);
    assert.match(
      md[0],
      /\*\*導入-2「考える間を置く一言です。」\*\*\n  問いの前に\n  間がほしい/,
    );
    assert.equal(
      await pc.getByPlaceholder("導入-2 へのFB").count(),
      0,
      "送ったら書きかけを空にする",
    );

    // 関門2：絵コンテのコマを読める大きさで並べ、★・案の選択・再生・案ごとのFBを一緒に送る
    await pc.getByRole("button", { name: /関門2/ }).click();
    await pc.getByRole("heading", { name: "案1　たとえを使う" }).waitFor();
    await pc.getByText("見分ける").waitFor();
    await pc.getByRole("button", { name: "案1の①に★" }).click();
    assert.equal(
      await pc
        .getByRole("button", { name: "案1の①に★" })
        .getAttribute("aria-pressed"),
      "true",
    );
    await pc.getByRole("button", { name: "この案を選ぶ" }).nth(1).click();
    await pc.getByRole("button", { name: "▶ 再生" }).first().click();
    await pc.getByRole("dialog").getByText("架空の一言です。").waitFor();
    await pc.waitForTimeout(400);
    assert.match(
      await pc.getByRole("dialog").locator("svg").innerHTML(),
      /案1 0\.[1-9]/,
      "再生中は動く",
    );
    await pc.keyboard.press("Escape");
    assert.equal(await pc.getByRole("dialog").count(), 0);
    // 元の絵コンテ（別の文書）で選び直しても反映される
    const tab = await pc.context().newPage();
    await tab.route(/fonts\.googleapis/, (r) => r.abort());
    await tab.goto(url + "/review-files/demo-1_test/storyboard/index.html");
    await tab.evaluate(() => {
      const k = "mf-sb-" + location.pathname;
      localStorage.setItem(
        k,
        JSON.stringify({
          ...JSON.parse(localStorage.getItem(k) || "{}"),
          "s1-2:0": true,
        }),
      );
    });
    await tab.close();
    await pc
      .getByRole("button", { name: "案2の①に★" })
      .and(pc.locator('[aria-pressed="true"]'))
      .waitFor();
    await pc.getByRole("button", { name: "FBを書く" }).nth(1).click();
    await pc.getByPlaceholder("気づいたこと").fill("図だけの案が分かりやすい");
    await pc.getByText("この案を選ぶ：二つの場面 案2（図だけ）").waitFor();
    await shot(pc, "review-2-board");
    await pc.getByRole("button", { name: "まとめてAIに送る" }).click();
    await pc.getByRole("status").waitFor();
    md = saved();
    const board = md.find((m) => m.includes("関門2"))!;
    assert.match(board, /この案を選ぶ：二つの場面 案2（図だけ）/);
    assert.match(board, /★ 二つの場面 案1（たとえを使う） の ①/);
    assert.match(board, /★ 二つの場面 案2（図だけ） の ①/);
    assert.match(
      board,
      /\*\*二つの場面 案2（図だけ）\*\*\n  図だけの案が分かりやすい/,
    );

    // 関門3：再生中に C を押すと、秒数とその時の一言が付く（題名の札なし：導入 1秒 → 1-1 は 1.2秒から）
    await pc.getByRole("button", { name: /関門3/ }).click();
    const video = pc.locator("video");
    await video.waitFor();
    await pc.waitForFunction(
      () => (document.querySelector("video")?.readyState ?? 0) >= 1,
      null,
      { timeout: 10000 },
    );
    await video.evaluate((v: HTMLVideoElement) => (v.currentTime = 1.5));
    await pc.waitForFunction(
      () => Math.abs(document.querySelector("video")!.currentTime - 1.5) < 0.1,
    );
    await pc.locator("h2").first().click();
    await pc.keyboard.press("c");
    await pc.getByText("0:01（1-1）").first().waitFor();
    await pc.getByPlaceholder("気づいたこと").fill("文字が重なる");
    await pc.getByRole("button", { name: "0:01（1-1）へ戻る" }).waitFor();
    await shot(pc, "review-3-video");
    await pc.getByRole("button", { name: "まとめてAIに送る" }).click();
    await pc.getByRole("status").waitFor();
    assert.match(
      saved().find((m) => m.includes("関門3"))!,
      /\*\*0:01（1-1）\*\*\n  文字が重なる/,
    );

    // 動画の早送り（Range）と、フォルダの外は返さない
    const cookie = (await pc.context().cookies())
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
    const part = await fetch(
      url + "/review-files/demo-1_test/production/demo.mp4",
      { headers: { cookie, range: "bytes=0-99" } },
    );
    assert.equal(part.status, 206);
    assert.equal((await part.arrayBuffer()).byteLength, 100);
    writeFileSync(join(root, "secret.json"), "{}");
    for (const bad of ["%252E%252E/secret.json", "%2E%2E%2Fsecret.json"])
      assert.equal(
        (
          await fetch(url + "/review-files/demo-1_test/" + bad, {
            headers: { cookie },
          })
        ).status,
        404,
        bad,
      );

    // スマホ幅でも横にはみ出さない
    const phone = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    phone.on("pageerror", (e) => errors.push(String(e)));
    await phone.goto(url + "/review");
    await phone
      .getByRole("heading", { name: "架空の解説動画" })
      .waitFor({ timeout: 10000 });
    await shot(phone, "review-phone");

    // スマホの絵コンテ：1画面に1場面。押して選び、理由を押し、横向きの全画面で見る
    await phone.goto(url + "/review?video=demo-1_test&gate=2");
    const flip = phone.locator(".flip");
    await flip.waitFor({ timeout: 10000 });
    await flip.getByRole("button", { name: "案2" }).click();
    await flip.getByRole("button", { name: "この案がいい" }).click();
    await flip.getByRole("button", { name: "案1" }).click();
    await flip.getByRole("button", { name: "直したい" }).click();
    await flip.getByRole("button", { name: "たとえが合わない" }).click();
    await shot(phone, "review-phone-board");
    await flip.getByRole("button", { name: /大きく見る/ }).click();
    const wide = await phone
      .getByRole("dialog")
      .locator(".screen svg")
      .boundingBox();
    assert(wide && wide.height > 550, "横向きの全画面になっていない");
    await phone.getByRole("button", { name: "閉じる" }).click();
    // 途中で横に回しても、見ていた案のまま
    const turned = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    // 外の書体が返ってこなくても、絵コンテは出る
    await turned.route(/fonts\.googleapis/, () => {});
    await turned.goto(url + "/review?video=demo-1_test&gate=2");
    const second = turned
      .locator(".plans")
      .getByRole("button", { name: "案2" });
    await second.click();
    await turned.setViewportSize({ width: 844, height: 390 });
    await turned.waitForFunction(() => innerWidth > innerHeight);
    assert.equal(await second.getAttribute("aria-pressed"), "true");
    await turned.close();
    await phone.getByRole("button", { name: "まとめてAIに送る" }).click();
    await phone.getByText("1件を保存しました").waitFor();
    const last = saved().find((f) => f.includes("たとえが合わない")) ?? "";
    assert.match(last, /この案を選ぶ：二つの場面 案2/);
    assert.match(last, /案1（たとえを使う）\*\*\n  たとえが合わない/);

    // 管理の画面から、確認する工程へ入れる
    await phone.goto(url + "/admin");
    await phone
      .getByRole("heading", { name: "あなたの確認待ち" })
      .waitFor({ timeout: 10000 });
    await shot(phone, "admin-phone");
    await phone.getByRole("link", { name: /台本/ }).first().click();
    await phone.waitForURL(/gate=1/);
    assert.deepEqual(errors, []);
    assert(existsSync(join(dir, "story.json")));
    console.log("review browser: ok");
  } catch (e) {
    console.error((await current?.locator("body").innerText())?.slice(0, 1500));
    throw e;
  } finally {
    await browser.close();
    server.kill();
  }
}
main().catch(async (e) => {
  console.error(e);
  server.kill();
  process.exit(1);
});
