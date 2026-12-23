import { OWNER } from "../src/domain/values";
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { choose, fit, judge } from "../src/domain/goal";
import { database } from "../src/server/database";
import { figure, readMaterials } from "../src/server/materials";
import { openStudy } from "../src/server/study";
import { register } from "../src/server/content/register";
import { library } from "../src/server/content/read";

/** 教材を登録し、公開中の版から学習を始める（アプリと同じ道筋） */
function boot(dir: string, root = "tests/fixtures/materials") {
  const d = database(dir);
  register(d, readMaterials(root));
  return { d, study: openStudy(d, () => library(d, root))(OWNER) };
}

const now = Date.parse("2026-12-22T03:00:00Z");
const midnight = Date.parse("2026-12-22T15:00:00Z"); // 日本時間の翌日0時
const day = 86400000;
const chapter = "gyosei/02-administrative-procedure";
function open(root = "tests/fixtures/materials") {
  const dir = mkdtempSync(tmpdir() + "/lf-");
  const start = () => boot(dir, root).study;
  return { study: start(), restart: start };
}
type Study = ReturnType<typeof open>["study"];
const key = new Map(
  readMaterials("tests/fixtures/materials").books[0].chapters[0].questions.map(
    (q) => [q.id, q],
  ),
);
function solve(
  s: Study,
  mode: "diagnosis" | "fix" | "review",
  right: boolean,
  confidence: "自信あり" | "迷った" | "勘",
  at: number,
  goal?: string,
) {
  const n = s.next(mode, at, goal)!;
  const q = key.get(n.question.id)!;
  const input = {
    id: crypto.randomUUID(),
    mode,
    book: n.book,
    question: q.id,
    choice: right ? q.answer : q.choices.find((c) => c.id !== q.answer)!.id,
    confidence,
    elapsed: 60000,
    device: "pc" as const,
  };
  return { input, goal: q.goal, id: q.id, result: s.answer(input, at)! };
}

test("勘の正解は弱点、自信のある正解は3日後、迷った正解は翌日に確かめる", () => {
  assert.equal(judge("diagnosis", 0, true, "勘", now).weak, true);
  assert.equal(judge("diagnosis", 0, false, "自信あり", now).weak, true);
  assert.equal(
    judge("diagnosis", 0, true, "自信あり", now).due,
    midnight + 2 * day,
  );
  assert.equal(judge("diagnosis", 0, true, "迷った", now).due, midnight);
});
test("読んだ直後の正解では間隔を延ばさず、翌日にもう一度聞く", () => {
  assert.deepEqual(judge("fix", 0, true, "自信あり", now), {
    weak: false,
    stage: 0,
    due: midnight,
  });
});
test("今日の時間に収まる分だけを、復習、弱点、診断の順に選ぶ", () => {
  assert.deepEqual(fit(30, { review: 5, weak: 3, diagnosis: 9 }), {
    review: 5,
    weak: 1,
    diagnosis: 4,
  });
  assert.deepEqual(fit(-5, { review: 1, weak: 1, diagnosis: 1 }), {
    review: 0,
    weak: 0,
    diagnosis: 0,
  });
});
test("同じできることでも、まだ出していない問題を先に選ぶ", () => {
  const list = [{ id: "a" }, { id: "b" }];
  assert.equal(choose(list, new Map([["a", 5]])).id, "b");
  assert.equal(
    choose(
      list,
      new Map([
        ["a", 5],
        ["b", 9],
      ]),
    ).id,
    "a",
  );
});

test("診断で間違えた項目だけを読み、別の問題で確かめ、翌日にまた別の問題が出る", () => {
  const { study: s } = open();
  assert.equal(s.home(now).plan.diagnosis, 5);
  const first = solve(s, "diagnosis", false, "自信あり", now);
  for (let i = 0; i < 4; i++) solve(s, "diagnosis", true, "自信あり", now);
  assert.equal(s.next("diagnosis", now), null);
  assert.deepEqual(
    s.home(now).weak.map((w) => w.id),
    [first.goal],
  );
  assert.equal(s.result().length, 5);

  const text = s.read("gyosei", first.goal).markdown;
  assert(text.includes("二つの場面を見分けよう"));
  assert(!text.includes("言い分を伝える場を選ぼう"));

  const second = solve(s, "fix", true, "自信あり", now, first.goal);
  assert.notEqual(second.id, first.id);
  assert.equal(s.home(now).plan.weak, 0);
  assert.equal(s.home(now).fixed, 1);
  assert.equal(s.home(now).tomorrow, 1);
  assert.equal(s.next("review", midnight - 1), null);

  const third = solve(s, "review", true, "自信あり", midnight);
  assert.equal(third.goal, first.goal);
  assert(![first.id, second.id].includes(third.id));
  assert.equal(s.next("review", midnight), null);
});
test("再送と別端末の回答は1回だけ記録し、再起動しても続きから始まる", () => {
  const { study: s, restart } = open();
  const a = solve(s, "diagnosis", false, "迷った", now);
  assert.deepEqual(s.answer(a.input, now + 9), a.result);
  assert.throws(
    () => s.answer({ ...a.input, id: crypto.randomUUID() }, now),
    /別の画面で回答済み/,
  );
  const again = restart();
  assert.equal(again.home(now).plan.diagnosis, 4);
  assert.equal(again.home(now).used, 1);
});
test("解く前の問題には、正答も解説も含めない", () => {
  const text = JSON.stringify(open().study.next("diagnosis", now));
  assert(!/"(answer|reason|why|quote)"/.test(text));
});
test("おかしい問題は二度と出さず、その答えだけによる弱点の判定も取り消す", () => {
  const { study: s } = open();
  const a = solve(s, "diagnosis", false, "自信あり", now);
  s.report("gyosei", a.id, now);
  assert.equal(s.home(now).weak.length, 0);
  const n = s.next("diagnosis", now)!;
  assert.equal(n.goal.id, a.goal);
  assert.notEqual(n.question.id, a.id);
});

function broken(file: string, change: (s: string) => string) {
  const root = mkdtempSync(tmpdir() + "/lf-m-");
  cpSync("tests/fixtures/materials", root, { recursive: true });
  const path = join(root, chapter, file);
  writeFileSync(path, change(readFileSync(path, "utf8")));
  return readMaterials(root);
}
test("教材の章、できること、問題、引用がすべてつながっている", () => {
  const m = readMaterials("tests/fixtures/materials");
  assert.deepEqual(m.problems, []);
  assert.equal(m.books[0].chapters[0].questions.length, 20);
});
test("本文を直して引用や見出しが合わなくなった章は、理由を示して出題から外す", () => {
  const quote = broken("本文.md", (s) =>
    s.replace("書面で断るなら、理由も書面で示します。", ""),
  );
  assert.match(quote.problems[0], /apa-reasons-2 の引用が本文にありません/);
  assert.equal(quote.books[0].chapters.length, 0);
  const heading = broken("本文.md", (s) =>
    s.replace("## 二つの場面を見分けよう", "## 別の見出し"),
  );
  assert.match(heading.problems[0], /apa-refusal が指す見出し/);
  assert.match(broken("問題.json", () => "{").problems[0], /読み込めません/);
});
test("本文を直しても、回答時の問題文と学習の記録は残る", () => {
  const dir = mkdtempSync(tmpdir() + "/lf-");
  const { d, study: s } = boot(dir);
  const a = solve(s, "diagnosis", false, "迷った", now);
  register(
    d,
    broken("問題.json", (t) =>
      t.replace(key.get(a.id)!.prompt, "直した問題文"),
    ),
  );
  assert.equal(s.result()[0].prompt, key.get(a.id)!.prompt);
  assert.equal(s.home(now).weak[0].id, a.goal);
});
test("図解フォルダの外や、画像以外のファイルは返さない", () => {
  const m = library(
    boot(mkdtempSync(tmpdir() + "/lf-")).d,
    "tests/fixtures/materials",
  );
  assert.equal(
    figure(m, "gyosei", "apa", "figures/聴聞と弁明.svg").type,
    "image/svg+xml",
  );
  for (const src of [
    "問題.json",
    "../book.json",
    "figures/../../book.json",
    "figures/ない.svg",
  ])
    assert.throws(() => figure(m, "gyosei", "apa", src), /見つかりません/);
});
