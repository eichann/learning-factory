import { OWNER } from "../src/domain/values";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  beat,
  dailyHeatmap,
  monthlyStudyDays,
  streakDays,
  studyTime,
} from "../src/domain/time";
import { database } from "../src/server/database";
import { readMaterials } from "../src/server/materials";
import { register } from "../src/server/content/register";
import { openEvents } from "../src/server/events";

// 学習時間（techcamp の learning_events に倣う）。記録は足すだけ、時間・連続日数・暦は毎回計算する。
const at = (s: string) => Date.parse(s + "+09:00"); // 日本時間で書く
const min = 60;

test("学習時間：重なった区間（複数のタブ）は1回だけ数え、範囲の外は数えない", () => {
  const e = [
    { at: at("2026-12-22T10:02:00"), seconds: 120 }, // 10:00〜10:02
    { at: at("2026-12-22T10:02:00"), seconds: 120 }, // 別のタブで同じ時間
    { at: at("2026-12-22T10:03:00"), seconds: 120 }, // 10:01〜10:03（1分重なる）
  ];
  const day = {
    from: at("2026-12-22T00:00:00"),
    to: at("2026-12-23T00:00:00"),
  };
  assert.equal(studyTime(e, day), 3 * min);
  assert.equal(
    studyTime(e, { from: at("2026-12-22T10:02:00"), to: day.to }),
    1 * min,
  );
});

test("学習時間：1回の記録は120秒まで。それより長い区間は切って数える", () => {
  const e = [{ at: at("2026-12-22T10:30:00"), seconds: 1800 }];
  const day = {
    from: at("2026-12-22T00:00:00"),
    to: at("2026-12-23T00:00:00"),
  };
  assert.equal(studyTime(e, day), 120);
});

test("画面の判断：操作が60秒なく、動画も止まっていれば送らない。送る秒は120まで", () => {
  const now = at("2026-12-22T10:00:00");
  assert.equal(
    beat({
      now,
      lastSent: now - 60000,
      lastInput: now - 61000,
      playing: false,
    }),
    null,
  );
  assert.equal(
    beat({ now, lastSent: now - 60000, lastInput: now - 61000, playing: true }),
    60,
  );
  assert.equal(
    beat({
      now,
      lastSent: now - 600000,
      lastInput: now - 1000,
      playing: false,
    }),
    120,
  );
});

test("連続日数：日本時間で数え、今日まだ学んでいなければ昨日から数える", () => {
  const e = [
    "2026-12-20T23:59:00",
    "2026-12-21T08:00:00",
    "2026-12-22T00:01:30",
  ].map((s) => ({ at: at(s), seconds: 60 }));
  // 12-22 0:01:30 の区間は 0:00:30〜0:01:30。12-20・21・22 の3日
  assert.equal(streakDays(e, at("2026-12-22T21:00:00")), 3);
  // 12-23 はまだ学んでいない → 昨日（12-22）から数えて3日
  assert.equal(streakDays(e, at("2026-12-23T09:00:00")), 3);
  // 12-24 には途切れている
  assert.equal(streakDays(e, at("2026-12-24T09:00:00")), 0);
});

test("暦と今月の日数：日をまたぐ区間は日ごとに分ける", () => {
  const e = [{ at: at("2026-12-01T00:00:30"), seconds: 90 }]; // 11-30 23:59:00〜12-01 0:00:30
  const map = dailyHeatmap(e, at("2026-12-01T12:00:00"), 3);
  assert.deepEqual(map, [
    { date: "2026-11-29", seconds: 0 },
    { date: "2026-11-30", seconds: 60 },
    { date: "2026-12-01", seconds: 30 },
  ]);
  assert.equal(monthlyStudyDays(e, at("2026-12-01T12:00:00")), 1);
});

test("I1 学習時間の記録は、時刻はサーバー・秒は上限・版は公開中の版で足すだけ。書き換えも削除もできない", () => {
  const d = database(mkdtempSync(join(tmpdir(), "lf-t-")));
  const [r] = register(d, readMaterials("tests/fixtures/materials"));
  const ev = openEvents(d)(OWNER);
  const now = at("2026-12-22T10:00:00");
  const input = {
    id: crypto.randomUUID(),
    kind: "read" as const,
    course: "gyosei",
    ref: "apa",
    seconds: 999,
    device: "pc" as const,
  };
  ev.record(input, now);
  ev.record(input, now + 5000); // 送り直しは1回だけ
  const rows = d.db.prepare("SELECT * FROM study_events").all();
  assert.equal(rows.length, 1);
  assert.deepEqual(
    [rows[0].at, rows[0].seconds, rows[0].version],
    [now, 120, r.version],
  );
  assert.equal(ev.summary(now).today, 120);
  assert.equal(ev.summary(now).streak, 1);
  assert.throws(
    () =>
      ev.record({ ...input, id: crypto.randomUUID(), course: "nothing" }, now),
    /教材が見つかりません/,
  );
  assert.throws(
    () => d.db.exec("UPDATE study_events SET seconds=1"),
    /学習時間の記録は書き換えられません/,
  );
  assert.throws(
    () => d.db.exec("DELETE FROM study_events"),
    /学習時間の記録は消せません/,
  );
});

test("I1 学習時間の記録に書くのは src/server/events.ts だけ", () => {
  const files = readdirSync("src", {
    recursive: true,
    encoding: "utf8",
  }).filter((f) => /\.tsx?$/.test(f));
  const write =
    /\b(INSERT(\s+OR\s+\w+)?\s+INTO|UPDATE|DELETE\s+FROM|REPLACE\s+INTO)\s+study_events\b/i;
  const writers = files.filter((f) =>
    write.test(readFileSync("src/" + f, "utf8")),
  );
  assert.ok(
    writers.includes("server/events.ts"),
    "構造の試験が events.ts を見つけられていません",
  );
  assert.deepEqual(
    writers.filter((f) => f !== "server/events.ts"),
    [],
    "学習時間の記録は src/server/events.ts の record() で足してください（docs/CONTRACT.md I1）",
  );
});

test("学習の記録：日・教材・種類ごとにまとめ、重なりは1回だけ数え、新しい順に並べる", async () => {
  const { studyLog } = await import("../src/domain/time");
  const t = Date.UTC(2026, 11, 22, 3, 0, 0); // 日本時間 12時
  const e = (
    at: number,
    kind: "read" | "mock",
    seconds = 60,
    course = "riss",
  ) => ({ at, seconds, kind, course, ref: null });
  const log = studyLog([
    e(t, "read"),
    e(t + 30_000, "read"),
    e(t + 3600_000, "mock", 120),
    e(t - 86_400_000, "read"),
  ]);
  assert.deepEqual(
    log.map((x) => [x.date, x.kind, x.seconds]),
    [
      ["2026-12-22", "mock", 120],
      ["2026-12-22", "read", 90],
      ["2026-12-21", "read", 60],
    ],
  );
});
