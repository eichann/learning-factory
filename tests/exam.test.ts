import { OWNER } from "../src/domain/values";
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { database } from "../src/server/database";
import { readMaterials } from "../src/server/materials";
import { register } from "../src/server/content/register";
import { library } from "../src/server/content/read";
import { openExams } from "../src/server/exams";
import { checkExam, examQuestion, score } from "../src/domain/exam";
import { ChoiceId, Percent, QuestionId } from "../src/domain/values";

// 模試（過去問を解く）の試験。問題は自作の試験用（tests/fixtures/materials/gyosei/mock）。
function setup() {
  const root = mkdtempSync(join(tmpdir(), "lf-x-"));
  cpSync("tests/fixtures/materials", join(root, "m"), { recursive: true });
  const d = database(join(root, "data"));
  const m = () => readMaterials(join(root, "m"));
  register(d, m());
  const x = openExams(d, () => library(d, join(root, "m")))(OWNER);
  return { d, x, root, m };
}
const id = () => crypto.randomUUID();
const T = 1_800_000_000_000;
const start = (
  x: ReturnType<typeof setup>["x"],
  mode: "real" | "practice" | "retry",
  now = T,
) =>
  x.start(
    { id: id(), book: "gyosei", exam: "t1", mode, device: "mobile" } as never,
    now,
  );
const ans = (
  x: ReturnType<typeof setup>["x"],
  session: string,
  question: string,
  choice: string,
  now = T + 1000,
  rid = id(),
) =>
  x.answer(
    { id: rid, session, question, choice, flagged: false } as never,
    now,
  );

test("模試：本番は終わるまで正解を見せず、最後の答えで採点し、分野ごとの正答率を出す", () => {
  const { x } = setup();
  const v = start(x, "real");
  assert.equal(v.questions.length, 3);
  assert.equal(v.remaining, 120_000);
  const a = ans(x, v.session, "t-1", "ア");
  assert.equal(a.questions[0].check, null, "本番で答え合わせを見せてしまった");
  assert.ok(
    !JSON.stringify(a).includes("試験用の要点"),
    "本番で解説を見せてしまった",
  );
  ans(x, v.session, "t-1", "イ", T + 2000); // 答えを変えた
  ans(x, v.session, "t-3", "ア", T + 3000);
  const r = x.finish(v.session, T + 60_000);
  assert.equal(r.correct, 1);
  assert.equal(r.answered, 2);
  assert.equal(r.percent, 33);
  assert.equal(r.passed, false);
  assert.deepEqual(
    r.areas.map((a) => [a.area, a.correct, a.total]),
    [
      ["組織", 0, 1],
      ["手続", 1, 2],
    ],
  );
  assert.equal(r.items[1].chosen, "", "答えなかった問題");
  assert.deepEqual(
    r.items[0].explanation?.options.map((o) => o.id),
    ["ア", "イ", "ウ", "エ"],
    "本番でも終わったら、全選択肢の解説を見せる（#29）",
  );
});

test("模試：練習は答えた問題だけすぐ答え合わせし、間違えた問題だけを解き直せる", () => {
  const { x } = setup();
  const v = start(x, "practice");
  assert.equal(v.remaining, null);
  const a = ans(x, v.session, "t-1", "ア");
  assert.equal(a.questions[0].check?.ok, false);
  assert.equal(a.questions[0].check?.correct, "イ");
  assert.equal(
    a.questions[0].check?.explanation?.point,
    "試験用の要点。",
    "練習で答えたら、すぐ解説も見せる（#29）",
  );
  assert.equal(
    a.questions[1].check,
    null,
    "答えていない問題の正解を見せてしまった",
  );
  ans(x, v.session, "t-2", "ア");
  x.finish(v.session, T + 5000);
  const list = x.list("gyosei", T + 6000);
  assert.equal(list[0].wrong, 2); // t-1 を間違え、t-3 は答えていない
  const retry = start(x, "retry", T + 7000);
  assert.deepEqual(
    retry.questions.map((q) => q.id),
    ["t-1", "t-3"],
  );
  ans(x, retry.session, "t-1", "イ", T + 8000);
  x.finish(retry.session, T + 9000);
  assert.equal(
    x.list("gyosei", T + 10_000)[0].wrong,
    1,
    "解き直して正解した問題は外れる",
  );
});

test("模試：本番の時間が来たら答えを受け付けず、開いた時に終わった回になる", () => {
  const { x } = setup();
  const v = start(x, "real");
  assert.throws(
    () => ans(x, v.session, "t-1", "イ", T + 120_000 + 31_000),
    /時間が来た/,
  );
  const l = x.list("gyosei", T + 200_000);
  assert.equal(l[0].open, null);
  assert.equal(l[0].history.length, 1);
});

test("I12 模試の答えの送り直しは1回だけ記録し、回を始める送り直しも同じ回になる", () => {
  const { x, d } = setup();
  const sid = id();
  const v1 = x.start(
    {
      id: sid,
      book: "gyosei",
      exam: "t1",
      mode: "real",
      device: "pc",
    } as never,
    T,
  );
  const v2 = x.start(
    {
      id: sid,
      book: "gyosei",
      exam: "t1",
      mode: "real",
      device: "pc",
    } as never,
    T + 5,
  );
  assert.equal(v1.session, v2.session);
  const rid = id();
  ans(x, sid, "t-1", "イ", T + 10, rid);
  ans(x, sid, "t-1", "イ", T + 20, rid);
  assert.equal(d.db.prepare("SELECT count(*) n FROM exam_answers").get()!.n, 1);
});

test("I1 模試の記録は書き換えも削除もできない", () => {
  const { x, d } = setup();
  const v = start(x, "real");
  ans(x, v.session, "t-1", "イ");
  x.finish(v.session, T + 2000);
  for (const sql of [
    "UPDATE exam_answers SET choice='ア'",
    "DELETE FROM exam_answers",
    "UPDATE exam_sessions SET mode='practice'",
    "DELETE FROM exam_finished",
  ])
    assert.throws(() => d.db.exec(sql), /模試の記録は/);
});

test("I2 模試の回答は公開した版の問題を指し、問題を直して登録し直しても採点は変わらない", () => {
  const { x, d, root, m } = setup();
  const v = start(x, "real");
  ans(x, v.session, "t-1", "イ");
  x.finish(v.session, T + 2000);
  const f = join(root, "m/gyosei/mock/t1.json");
  writeFileSync(
    f,
    readFileSync(f, "utf8").replace("試験用の問1。", "試験用の問1（直した）。"),
  );
  register(d, m());
  assert.equal(x.result(v.session).correct, 1);
  assert.throws(
    () =>
      d.db
        .prepare("INSERT INTO exam_answers VALUES(?,?,?,?,?,?,?,?)")
        .run(id(), v.session, "t-1", 999, "x", "イ", 0, T),
    /公開した版の問題/,
  );
});

test("模試の採点：分野は正答率の低い順。値オブジェクトは確かめてから作る", () => {
  const q = (n: string, area: string, correct: string) => ({
    id: QuestionId.parse(n),
    correct: ChoiceId.parse(correct),
    points: 4,
    tags: ["中分類:" + area],
  });
  const r = score(
    [q("a", "暗号", "ア"), q("b", "暗号", "イ"), q("c", "網", "ア")],
    new Map([
      [QuestionId.parse("a"), ChoiceId.parse("ア")],
      [QuestionId.parse("c"), ChoiceId.parse("ア")],
    ]),
    Percent.parse(60),
  );
  assert.equal(r.percent, 67);
  assert.equal(r.passed, true);
  assert.deepEqual(
    r.areas.map((a) => a.area),
    ["暗号", "網"],
  );
  assert.throws(() => QuestionId.parse("Bad ID"));
  assert.throws(() => Percent.parse(101));
});

test("模試の解説は、選択肢と同じ記号を同じ順にすべて並べる", () => {
  const q = examQuestion.parse(
    JSON.parse(
      readFileSync("tests/fixtures/materials/gyosei/mock/t1.json", "utf8"),
    )[0],
  );
  assert.deepEqual(checkExam([q]), []);
  const broken = {
    ...q,
    explanation: {
      ...q.explanation!,
      options: q.explanation!.options.slice(1),
    },
  };
  assert.match(checkExam([broken]).join(""), /同じ記号を同じ順/);
});
