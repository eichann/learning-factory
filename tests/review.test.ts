import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  listVideos,
  openVideo,
  saveFeedback,
  videoFile,
} from "../src/server/review";

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "lf-review-"));
  const dir = join(root, "demo-1_test");
  mkdirSync(join(dir, "production"), { recursive: true });
  mkdirSync(join(dir, "storyboard"), { recursive: true });
  writeFileSync(
    join(dir, "story.json"),
    JSON.stringify({
      title: "架空の動画",
      chapters: [
        {
          id: "intro",
          no: "",
          title: "はじめに",
          beats: [
            { cap: "一つ目", know: "A" },
            { cap: "二つ目", know: "B", pauseAfter: 2 },
          ],
        },
        {
          id: "c1",
          no: "1",
          title: "本題",
          beats: [{ cap: "三つ目", know: "C" }],
        },
      ],
    }),
  );
  writeFileSync(
    join(dir, "timeline.js"),
    "window.TIMELINE = " +
      JSON.stringify({
        chapters: [
          { id: "intro", dur: 10, beats: [{ start: 0.6 }, { start: 5 }] },
          { id: "c1", dur: 8, beats: [{ start: 0.5 }] },
        ],
      }) +
      ";\n",
  );
  writeFileSync(
    join(dir, "production/video.js"),
    "window.VIDEO = {title: {label: 'x', main: 'y'}};",
  );
  writeFileSync(join(dir, "production/test.mp4"), Buffer.alloc(10));
  writeFileSync(
    join(dir, "storyboard/scenes.js"),
    "window.SCENES = [{id:'s1', patterns: []}]",
  );
  writeFileSync(join(root, "secret.txt"), "外");
  mkdirSync(join(root, "no-story"));
  return { root, dir };
}

test("台本のある動画だけを並べ、一言の番号と動画の中の秒数を求める", () => {
  const { root } = fixture();
  assert.deepEqual(
    listVideos(root).map((v) => v.name),
    ["demo-1_test"],
  );
  const v = openVideo("demo-1_test", root);
  assert.deepEqual(
    v.chapters[0].beats.map((b) => b.label),
    ["導入-1", "導入-2"],
  );
  assert.equal(v.chapters[0].beats[1].pause, 2);
  // 題名の札 3.2 秒 + 章の長さを順に足す（player.js と同じ）
  assert.deepEqual(v.timeline, [
    { label: "導入-1", start: 3.8 },
    { label: "導入-2", start: 8.2 },
    { label: "1-1", start: 13.7 },
  ]);
  assert.equal(v.storyboard, true);
  // 一部だけ書き出したとき（only）は、その章だけで数える
  writeFileSync(
    join(root, "demo-1_test/production/video.js"),
    "window.VIDEO = {title: {label: 'x', main: 'y', dur: 2}, only: ['c1'], embeds: {}};",
  );
  assert.deepEqual(openVideo("demo-1_test", root).timeline, [
    { label: "1-1", start: 2.5 },
  ]);
  assert.deepEqual(
    v.videos.map((x) => x.path),
    ["production/test.mp4"],
  );
});

test("FBを言葉そのままで動画フォルダに残し、空のFBは送らない", () => {
  const { root, dir } = fixture();
  const now = new Date(2026, 11, 22, 16, 5);
  assert.throws(() =>
    saveFeedback(
      {
        name: "demo-1_test",
        gate: 1,
        items: [{ where: "導入-1", text: "  " }],
      },
      root,
      now,
    ),
  );
  const r = saveFeedback(
    {
      name: "demo-1_test",
      gate: 1,
      note: "全体に長い",
      items: [{ where: "導入-1「一つ目」", text: "短く\nしたい" }],
    },
    root,
    now,
  );
  assert.equal(r.file, join(dir, "review/FB_関門1_2026-12-22_1605.md"));
  const md = readFileSync(r.file, "utf8");
  assert.match(md, /全体に長い/);
  assert.match(md, /\*\*導入-1「一つ目」\*\*\n  短く\n  したい/);
  assert.match(r.prompt, /FB_関門1_2026-12-22_1605\.md/);
  // 同じ分に2回送っても上書きしない
  const again = saveFeedback(
    { name: "demo-1_test", gate: 1, items: [{ where: "x", text: "y" }] },
    root,
    now,
  );
  assert.notEqual(again.file, r.file);
  assert.deepEqual(openVideo("demo-1_test", root).sent.length, 2);
});

test("動画フォルダの外や隠しファイル、知らない種類のファイルは返さない", () => {
  const { root } = fixture();
  assert.equal(
    videoFile(["demo-1_test", "production", "test.mp4"], root).type,
    "video/mp4",
  );
  for (const bad of [
    ["demo-1_test", "..", "secret.txt"],
    ["..", "secret.txt"],
    ["demo-1_test", ".git", "config"],
    ["demo-1_test", "story.txt"],
    ["no-story", "x.js"],
    ["demo-1_test"],
  ])
    assert.throws(() => videoFile(bad, root), String(bad));
  assert.throws(() => openVideo("../demo-1_test", root));
  // 雛形の絵コンテは、まだ無いものとして扱う
  writeFileSync(
    join(root, "demo-1_test/storyboard/scenes.js"),
    "const S1 = { id: 's1', title: '場面1 タイトル', patterns: [] };",
  );
  assert.equal(openVideo("demo-1_test", root).storyboard, false);
});
