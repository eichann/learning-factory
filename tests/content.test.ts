import { OWNER } from "../src/domain/values";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { database } from "../src/server/database";
import { readMaterials } from "../src/server/materials";
import { register } from "../src/server/content/register";
import { library, published } from "../src/server/content/read";
import { openStudy } from "../src/server/study";

// docs/CONTRACT.md の不変条件を守る試験。名前の先頭の I番号は契約の表と対応する。
const fixture = "tests/fixtures/materials";
const lesson = "gyosei/02-administrative-procedure";
function setup() {
  const root = mkdtempSync(join(tmpdir(), "lf-c-"));
  cpSync(fixture, join(root, "m"), { recursive: true });
  const db = database(join(root, "data"));
  const m = () => readMaterials(join(root, "m"));
  const edit = (name: string, fn: (s: string) => string) => {
    const f = join(root, "m", lesson, name);
    writeFileSync(f, fn(readFileSync(f, "utf8")));
  };
  return { db, m, edit };
}
const message = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return String((e as Error).message);
  }
  assert.fail("登録が通ってしまった");
};

test("I5 登録した教材は公開中の版から読め、章・できること・問題がそろう", () => {
  const { db, m } = setup();
  const [r] = register(db, m());
  assert.equal(r.created, true);
  const [c] = published(db);
  assert.equal(c.version, r.version);
  assert.deepEqual(
    c.nodes.map((n) => [n.kind, n.id]),
    [
      ["course", "gyosei"],
      ["lesson", "apa"],
    ],
  );
  assert.equal(c.goals.length, 5);
  assert.equal(c.questions.length, 20);
  assert.ok(c.goals.every((g) => g.taughtIn.length > 0));
  assert.ok(c.media.some((x) => x.path.startsWith("figures/")));
});

test("同じ中身をもう一度登録しても版は増えない。中身を直すと新しい版になる", () => {
  const { db, m, edit } = setup();
  const [a] = register(db, m());
  const [b] = register(db, m());
  assert.deepEqual([b.version, b.created], [a.version, false]);
  edit("本文.md", (s) => s + "\n追記した一文。\n");
  const [c] = register(db, m());
  assert.equal(c.created, true);
  assert.ok(c.version > a.version);
  assert.equal(published(db)[0].version, c.version);
});

test("I6・I7 検査に落ちる教材は何も書かず、前の版のまま読める", () => {
  const { db, m, edit } = setup();
  const [a] = register(db, m());
  edit("問題.json", (s) =>
    s.replace(/"quote": "[^"]+"/, '"quote": "本文にない引用"'),
  );
  assert.match(
    message(() => register(db, m())),
    /引用が本文にありません/,
  );
  assert.equal(published(db)[0].version, a.version);
  const versions = db.db
    .prepare("SELECT count(*) n FROM content_versions")
    .get();
  assert.equal(Number(versions?.n), 1);
});

test("I3 一度引退した番号を、あとで使い回すと登録できない", () => {
  const { db, m, edit } = setup();
  register(db, m());
  // apa-hearing-4 を外して登録（引退）→ 同じ番号で戻すと止まる
  const original = readFileSync(join(fixture, lesson, "問題.json"), "utf8");
  edit("問題.json", (s) =>
    JSON.stringify(
      JSON.parse(s).filter((q: { id: string }) => q.id !== "apa-hearing-4"),
      null,
      1,
    ),
  );
  register(db, m());
  edit("問題.json", () => original);
  assert.match(
    message(() => register(db, m())),
    /「apa-hearing-4」は前の版で引退/,
  );
});

test("I8 差し込みの先がない・知らない差し込みは登録できない", () => {
  const { db, m, edit } = setup();
  edit("本文.md", (s) => s + "\n::quiz[apa-refusal-1]\n::figure[聴聞と弁明]\n");
  register(db, m());
  for (const [line, why] of [
    ["::quiz[no-such]", /::quiz\[no-such\] の問題がありません/],
    ["::video[no-such]", /::video\[no-such\] の素材が videos\/ にありません/],
    ["::embed[x]", /知らない差し込み「::embed」/],
    ["![図](figures/ない.svg)", /本文の図「figures\/ない.svg」がありません/],
  ] as const) {
    const s = setup();
    s.edit("本文.md", (t) => t + "\n" + line + "\n");
    assert.match(
      message(() => register(s.db, s.m())),
      why,
    );
  }
});

test("I10 前提の線に輪がある・先がないと登録できない", () => {
  const { db, m, edit } = setup();
  const needs = (pairs: Record<string, string[]>) =>
    edit("できること.json", (s) =>
      JSON.stringify(
        JSON.parse(s).map((g: { id: string }) => ({
          ...g,
          needs: pairs[g.id] ?? [],
        })),
        null,
        1,
      ),
    );
  needs({ "apa-standards": ["apa-refusal"], "apa-reasons": ["apa-standards"] });
  register(db, m());
  assert.deepEqual(
    published(db)[0].goals.find((g) => g.id === "apa-reasons")?.needs,
    ["apa-standards"],
  );
  needs({
    "apa-refusal": ["apa-reasons"],
    "apa-standards": ["apa-refusal"],
    "apa-reasons": ["apa-standards"],
  });
  assert.match(
    message(() => register(db, m())),
    /輪になっています/,
  );
  needs({ "apa-refusal": ["apa-nothing"] });
  assert.match(
    message(() => register(db, m())),
    /前提「apa-nothing」がありません/,
  );
});

test("I6 登録した版の行は、書き換えも削除もできない", () => {
  const { db, m } = setup();
  register(db, m());
  for (const sql of [
    "UPDATE content_questions SET body='{}'",
    "DELETE FROM content_questions",
    "UPDATE content_nodes SET title='x'",
    "DELETE FROM content_versions",
  ])
    assert.throws(
      () => db.db.exec(sql),
      /教材の版は(書き換えられません|消せません)/,
    );
});

test("I1 学習の記録は書き換えも削除もできない", () => {
  const { db, m } = setup();
  register(db, m());
  openStudy(db, () => library(db, "unused"));
  const [c] = published(db);
  const q = c.questions[0];
  db.db
    .prepare(
      "INSERT INTO attempts(id,book,goal,question,body,mode,choice,correct,confidence,weak,stage,due,elapsed,device,at,version,digest) VALUES('a','gyosei','g',?,'{}','check','x',1,'sure',0,0,0,0,'test',0,?,?)",
    )
    .run(q.id, c.version, q.digest);
  assert.throws(
    () => db.db.exec("UPDATE attempts SET correct=0"),
    /書き換えられません/,
  );
  assert.throws(() => db.db.exec("DELETE FROM attempts"), /消せません/);
});

test("I2 回答は回答した時の問題の版を指し、問題を直して登録し直しても変わらない", () => {
  const { db, m, edit } = setup();
  register(db, m());
  const s = openStudy(db, () => library(db, "unused"))(OWNER);
  const n = s.next("diagnosis", Date.parse("2026-12-22T03:00:00Z"))!;
  const before = published(db)[0];
  const old = before.questions.find((q) => q.id === n.question.id)!;
  s.answer(
    {
      id: crypto.randomUUID(),
      mode: "diagnosis",
      book: n.book,
      question: old.id,
      choice: old.body.choices[0].id,
      confidence: "迷った",
      elapsed: 1000,
      device: "pc",
    },
    Date.parse("2026-12-22T03:00:00Z"),
  );
  edit("問題.json", (t) => t.replace(old.body.prompt, "直した問題文"));
  const [after] = register(db, m());
  assert.ok(after.version > before.version);
  const row = db.db
    .prepare("SELECT version,digest FROM attempts WHERE question=?")
    .get(old.id);
  assert.deepEqual(
    [Number(row?.version), String(row?.digest)],
    [before.version, old.digest],
  );
  assert.notEqual(
    published(db)[0].questions.find((q) => q.id === old.id)!.digest,
    old.digest,
  );
  // 版を持たない回答、ありもしない版の回答は入らない
  for (const [v, dg] of [
    [null, null],
    [before.version, "0".repeat(64)],
  ])
    assert.throws(
      () =>
        db.db
          .prepare(
            "INSERT INTO attempts(id,book,goal,question,body,mode,choice,correct,confidence,weak,stage,due,elapsed,device,at,version,digest) VALUES(?,'gyosei','g',?,'{}','check','x',1,'sure',0,0,0,0,'test',0,?,?)",
          )
          .run(crypto.randomUUID(), old.id, v, dg),
      /公開した版の問題（version と digest）が要ります/,
    );
});

test("I4・I5 教材の表に書くのは登録の1ファイルだけ、読むのは読み出しと登録の2ファイルだけ", () => {
  const files = readdirSync("src", {
    recursive: true,
    encoding: "utf8",
  }).filter((f) => /\.tsx?$/.test(f));
  const write =
    /\b(INSERT(\s+OR\s+\w+)?\s+INTO|UPDATE|DELETE\s+FROM|REPLACE\s+INTO)\s+content_/i;
  const read = /\bFROM\s+content_|\bJOIN\s+content_/i;
  const writers = files.filter((f) =>
    write.test(readFileSync("src/" + f, "utf8")),
  );
  const readers = files.filter((f) =>
    read.test(readFileSync("src/" + f, "utf8")),
  );
  // 試験自身が見えているか（自己試験）：登録のファイルは必ず両方に引っかかる
  assert.ok(
    writers.includes("server/content/register.ts"),
    "構造の試験が登録のファイルを見つけられていません",
  );
  assert.ok(files.length > 20, "構造の試験が src のファイルを読めていません");
  assert.deepEqual(
    writers.filter((f) => f !== "server/content/register.ts"),
    [],
    "教材の表への書き込みは src/server/content/register.ts の register() を使ってください（docs/CONTRACT.md I4）",
  );
  assert.deepEqual(
    readers.filter(
      (f) =>
        ![
          "server/content/register.ts",
          "server/content/read.ts",
          "server/content/schema.ts",
        ].includes(f),
    ),
    [],
    "教材は src/server/content/read.ts の published() から読んでください（docs/CONTRACT.md I5）",
  );
});

test("学習の出題は資格ごとに分けられ、診断の残りは全体を超えない", () => {
  const { db, m } = setup();
  register(db, m());
  const s = openStudy(db, () => library(db, "x"))(OWNER);
  const q = s.next("diagnosis", Date.now(), undefined, "gyosei")!;
  assert.equal(q.book, "gyosei");
  assert.ok(
    q.left >= 1 && q.left <= q.total,
    `残り ${q.left} / 全体 ${q.total}`,
  );
  assert.equal(s.next("diagnosis", Date.now(), undefined, "nothing"), null);
  assert.equal(s.home(Date.now(), "nothing").chapters.length, 0);
});

test("I8 差し込みは行の頭だけを読み、コードの中の :: は差し込みにしない", async () => {
  const { embeds, segments } = await import("../src/domain/embeds");
  const md =
    "前\n\n::quiz[a-1]\n\n```\n::quiz[not-me]\n```\n::video[v]{10 20}\n文 ::figure[x] の途中\n::unknown[z]";
  assert.deepEqual(
    embeds(md).map((e) => [e.kind, e.name, e.options]),
    [
      ["quiz", "a-1", ""],
      ["video", "v", "10 20"],
      ["unknown", "z", ""],
    ],
  );
  assert.deepEqual(
    segments(md).map((s) =>
      s.type === "embed" ? s.kind + ":" + s.name : "md",
    ),
    ["md", "quiz:a-1", "md", "video:v", "md"],
  );
});
