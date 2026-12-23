import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, globSync, mkdtempSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LearnerId, OWNER } from "../src/domain/values";
import { database } from "../src/server/database";
import { readMaterials } from "../src/server/materials";
import { register } from "../src/server/content/register";
import { library } from "../src/server/content/read";
import { openStudy } from "../src/server/study";
import { openEvents } from "../src/server/events";
import { openExams } from "../src/server/exams";

// 記録は学ぶ人ごとに分かれ、ほかの人からは見えない（docs/CONTRACT.md I14）。
const now = Date.parse("2026-12-22T03:00:00Z");
const guest = LearnerId.parse("guest-1");
function setup(prepare?: (dir: string) => void) {
  const root = mkdtempSync(join(tmpdir(), "lf-l-"));
  cpSync("tests/fixtures/materials", join(root, "m"), { recursive: true });
  prepare?.(root);
  const d = database(root);
  register(d, readMaterials(join(root, "m")));
  const load = () => library(d, join(root, "m"));
  const study = openStudy(d, load),
    events = openEvents(d),
    exams = openExams(d, load);
  return {
    d,
    as: (who: LearnerId) => ({
      study: study(who),
      events: events(who),
      exams: exams(who),
    }),
  };
}

test("I14 回答・弱点・報告・学習時間は、ほかの人に混ざらない", () => {
  const { as } = setup();
  const [a, b] = [as(OWNER), as(guest)];
  const before = b.study.home(now);
  const n = a.study.next("diagnosis", now)!;
  const answer = {
    id: crypto.randomUUID(),
    book: n.book,
    question: n.question.id,
    mode: "diagnosis" as const,
    choice: n.question.choices[0].id,
    confidence: "勘" as const,
    elapsed: 60000,
    device: "pc" as const,
  };
  a.study.answer(answer, now);
  a.events.record(
    {
      id: crypto.randomUUID(),
      kind: "read",
      course: n.book,
      seconds: 60,
      device: "pc",
    },
    now,
  );
  assert.equal(a.study.home(now).diagnosed, true);
  assert.equal(a.study.result().length, 1);
  assert.deepEqual(b.study.home(now), before, "ほかの人の画面が変わった");
  assert.equal(b.study.result().length, 0);
  assert.equal(b.events.summary(now).month, 0);

  // 同じ問題に別の人も答えられ、先の人の記録は変わらない
  const mine = a.study.home(now);
  b.study.answer({ ...answer, id: crypto.randomUUID() }, now + 1000);
  assert.deepEqual(a.study.home(now), mine);

  // 報告（出題から外す）も本人だけ
  b.study.report(n.book, n.question.id, now);
  assert.deepEqual(a.study.home(now), mine);
});

test("I14 ほかの人の模試は、番号を知っていても開けず、答えも終了もできない", () => {
  const { as } = setup();
  const [a, b] = [as(OWNER).exams, as(guest).exams];
  const id = crypto.randomUUID();
  const start = {
    id,
    book: "gyosei",
    exam: "t1",
    mode: "practice",
    device: "pc",
  } as never;
  a.start(start, now);
  const answer = {
    id: crypto.randomUUID(),
    session: id,
    question: "t-1",
    choice: "ア",
    flagged: false,
  } as never;
  for (const attack of [
    () => b.view(id, now),
    () => b.answer(answer, now),
    () => b.finish(id, now),
    () => b.result(id),
  ])
    assert.throws(attack, /見つかりません/);
  assert.throws(() => b.start(start, now)); // 同じ番号では始められない
  assert.equal(a.view(id, now).finished, false);
  a.answer(answer, now);
  assert.throws(() => b.answer(answer, now), /見つかりません/); // 送り直しの近道からも見えない
  a.finish(id, now);
  assert.equal(a.finished(0).length, 1);
  assert.equal(b.finished(0).length, 0);
  assert.equal(b.list("gyosei" as never, now)[0].history.length, 0);
  assert.equal(b.list("gyosei" as never, now)[0].wrong, 0);
});

test("I14 人ごとに分ける前の記録は、そのまま持ち主のものになる。2回開いても変わらない", () => {
  const { d, as } = setup((root) => {
    const old = new DatabaseSync(join(root, "study.sqlite"));
    old.exec(`
CREATE TABLE goals(book TEXT,goal TEXT,weak INTEGER,stage INTEGER,due INTEGER,updated INTEGER,PRIMARY KEY(book,goal));
CREATE TABLE attempts(id TEXT PRIMARY KEY,book TEXT,goal TEXT,question TEXT,body TEXT,mode TEXT,choice TEXT,correct INTEGER,confidence TEXT,weak INTEGER,stage INTEGER,due INTEGER,elapsed INTEGER,device TEXT,at INTEGER);
CREATE TABLE reported(book TEXT,question TEXT,at INTEGER,PRIMARY KEY(book,question));
CREATE TRIGGER attempts_no_update BEFORE UPDATE ON attempts BEGIN SELECT RAISE(ABORT,'x'); END;
INSERT INTO goals VALUES('gyosei','g',1,2,3,4);
INSERT INTO reported VALUES('gyosei','q',5);
INSERT INTO attempts VALUES('a','gyosei','g','q','{}','fix','x',1,'勘',0,0,0,60000,'pc',${now});`);
    old.close();
  });
  openStudy(d, () => ({ books: [], problems: [] }) as never);
  const all = (t: string) => ({
    ...d.db.prepare(`SELECT * FROM ${t}`).get(),
  });
  assert.deepEqual(all("goals"), {
    learner: "owner",
    book: "gyosei",
    goal: "g",
    weak: 1,
    stage: 2,
    due: 3,
    updated: 4,
  });
  assert.equal(all("reported").learner, "owner");
  assert.equal(all("attempts").learner, "owner");
  assert.equal(as(OWNER).study.home(now).used, 1);
  assert.equal(as(guest).study.home(now).used, 0);
});

test("I14 記録の表に触る SQL は、必ず学ぶ人（learner）で絞る", () => {
  const tables = /\b(attempts|goals|reported|study_events|exam_sessions)\b/;
  const bad = globSync("src/server/**/*.ts").flatMap((f) =>
    [
      ...readFileSync(f, "utf8").matchAll(
        /(["`])((?:SELECT|INSERT|UPDATE|DELETE)\b[^"`]*)\1/g,
      ),
    ]
      .map((m) => m[2])
      .filter((sql) => !sql.includes("pragma_table_info")) // 列の名前を調べるだけ
      .filter((sql) => tables.test(sql) && !/\blearner\b/.test(sql))
      .map((sql) => `${f}：${sql}`),
  );
  // 列の順で全部の値を入れる文だけは、名前が出ない
  assert.deepEqual(
    bad.filter((s) => !/INTO (goals|reported) VALUES/.test(s)),
    [],
  );
});

test("I14 招いた人が通れる API は学習だけ。ほかの入口は持ち主だけ（ownerAccess）", () => {
  const routes = globSync("src/app/**/route.ts");
  assert.ok(routes.length >= 4);
  for (const f of routes) {
    const s = readFileSync(f, "utf8");
    if (f === "src/app/api/study/route.ts") assert.match(s, /\baccess\(req\)/);
    else {
      assert.match(s, /\bownerAccess\(req\)/, f);
      assert.doesNotMatch(s, /\baccess\(req\)/, f);
    }
  }
});
