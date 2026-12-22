import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Notice } from "../../domain/question";
import type { Database } from "../database";
import { readMaterials, type Materials } from "../materials";

// 教材の表に書く唯一の入口（docs/CONTRACT.md I4）。検査に1つでも落ちたら何も書かない（I6）。

type Book = Materials["books"][number];
type Lesson = Book["chapters"][number];
const hash = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
const fileHash = (f: string) =>
  createHash("sha256").update(readFileSync(f)).digest("hex");
const media = { figure: "figures", video: "videos" } as const;
const mediaExt = {
  figure: /\.(svg|png|jpe?g|webp)$/i,
  video: /\.(mp4|webm|vtt)$/i,
} as const;

/** 1冊を表の行にする。差し込み（I8）と前提の輪（I10）をここで確かめる */
function plan(book: Book, problems: string[]) {
  const wrong = (where: string, m: string) => problems.push(`${where}：${m}`);
  const nodes = [
    {
      id: book.id,
      kind: "course",
      parent: null as string | null,
      position: 0,
      title: book.title,
      body: null as string | null,
      meta: {
        examMonth: book.examMonth,
        minutesPerDay: book.minutesPerDay,
        lawAsOf: book.lawAsOf,
      },
    },
    ...book.chapters.map((c, i) => ({
      id: c.id,
      kind: "lesson",
      parent: book.id,
      position: i + 1,
      title: c.title,
      body: c.markdown,
      meta: {
        subject: c.subject,
        weight: c.weight,
        dir: book.folder + "/" + c.dir,
      },
    })),
  ];
  if (new Set(nodes.map((n) => n.id)).size !== nodes.length)
    wrong(
      book.id,
      "コースと章に同じ番号があります。章の id を変えてください。",
    );
  const goals = book.chapters.flatMap((c) =>
    c.goals.map((g) => ({ lesson: c, goal: g })),
  );
  const goalIds = new Set(goals.map((g) => g.goal.id));
  const questions = book.chapters.flatMap((c) =>
    c.questions.map((q) => ({ lesson: c, q })),
  );
  const questionIds = new Set(questions.map((x) => x.q.id));
  const files = book.chapters.flatMap((c: Lesson) =>
    (Object.keys(media) as (keyof typeof media)[]).flatMap((kind) => {
      const dir = join(c.path, media[kind]);
      return existsSync(dir)
        ? readdirSync(dir)
            .filter((f) => mediaExt[kind].test(f))
            .map((f) => ({
              node: c.id,
              path: media[kind] + "/" + f,
              kind,
              digest: fileHash(join(dir, f)),
            }))
        : [];
    }),
  );
  // 差し込みの先が同じ版の中にあるか（I8）
  for (const c of book.chapters) {
    const where = `${book.id}/${c.id}`;
    const has = (path: string) =>
      files.some((f) => f.node === c.id && f.path === path);
    for (const m of c.markdown.matchAll(/\]\((figures\/[^)]+)\)/g))
      if (!has(m[1])) wrong(where, `本文の図「${m[1]}」がありません。`);
    for (const m of c.markdown.matchAll(/^::(\w+)(?:\[([^\]]*)\])?/gm)) {
      const [, kind, name = ""] = m;
      if (kind === "quiz") {
        if (!questionIds.has(name))
          wrong(
            where,
            `::quiz[${name}] の問題がありません。問題.json の id を書いてください。`,
          );
      } else if (kind === "figure" || kind === "video") {
        const dir = media[kind] + "/";
        if (
          !files.some(
            (f) => f.node === c.id && f.path.startsWith(dir + name + "."),
          )
        )
          wrong(where, `::${kind}[${name}] の素材が ${dir} にありません。`);
      } else
        wrong(
          where,
          `知らない差し込み「::${kind}」です。使えるのは ::video ::quiz ::figure だけです（docs/MATERIALS.md）。`,
        );
    }
  }
  // 前提の線（I10）：先がある・輪がない
  const needs = goals.flatMap(({ goal }) =>
    (goal.needs ?? []).map((n) => ({ goal: goal.id, needs: n })),
  );
  for (const e of needs)
    if (!goalIds.has(e.needs))
      wrong(book.id, `${e.goal} の前提「${e.needs}」がありません。`);
  const visit = new Map<string, number>();
  const loop = (id: string, path: string[]): string[] | null => {
    if (visit.get(id) === 2) return null;
    if (visit.get(id) === 1) return [...path, id];
    visit.set(id, 1);
    for (const e of needs.filter((e) => e.goal === id)) {
      const found = loop(e.needs, [...path, id]);
      if (found) return found;
    }
    visit.set(id, 2);
    return null;
  };
  for (const id of goalIds) {
    const found = loop(id, []);
    if (found) {
      wrong(
        book.id,
        `前提の線が輪になっています：${found.join(" → ")}。どこか1本を外してください。`,
      );
      break;
    }
  }
  const rows = {
    nodes: nodes.map((n) => ({
      ...n,
      meta: JSON.stringify(n.meta),
      digest: hash(n),
    })),
    goals: goals.map(({ goal }) => {
      const meta = { mistake: goal.mistake };
      return {
        id: goal.id,
        title: goal.title,
        meta: JSON.stringify(meta),
        digest: hash({ goal, meta }),
      };
    }),
    needs,
    teaches: goals.flatMap(({ lesson, goal }) =>
      goal.sections.map((anchor) => ({
        node: lesson.id,
        goal: goal.id,
        anchor,
      })),
    ),
    questions: questions.map(({ lesson, q }) => ({
      id: q.id,
      node: lesson.id,
      body: JSON.stringify(q),
      digest: hash(q),
    })),
    questionGoals: questions.map(({ q }) => ({ question: q.id, goal: q.goal })),
    media: files,
    // 模試（過去問）。問題の番号は模試の中で一意（同じ問題を別の回に入れない）
    exams: book.exams.map((e, i) => ({
      id: e.id,
      title: e.title,
      minutes: e.minutes,
      pass: e.passPercent,
      position: i,
      digest: hash(e),
    })),
    examQuestions: book.exams.flatMap((e) =>
      e.questions.map((q, i) => ({
        exam: e.id,
        id: q.id,
        position: i,
        body: JSON.stringify(q),
        digest: hash(q),
      })),
    ),
  };
  return { course: book.id, rows, digest: hash(rows) };
}
type Plan = ReturnType<typeof plan>;

/** 一度消えた番号を使い回していないか（I3）。台帳は持たず、過去の版から求める */
function reused(db: Database["db"], p: Plan) {
  const out: string[] = [];
  const published = db
    .prepare("SELECT version FROM content_published WHERE course=?")
    .get(p.course)?.version;
  for (const [table, ids] of [
    ["content_nodes", p.rows.nodes.map((n) => n.id)],
    ["content_goals", p.rows.goals.map((g) => g.id)],
    ["content_questions", p.rows.questions.map((q) => q.id)],
    ["content_exams", p.rows.exams.map((e) => e.id)],
    ["content_exam_questions", p.rows.examQuestions.map((q) => q.id)],
  ] as const) {
    const ever = new Set(
      db
        .prepare(
          `SELECT DISTINCT id FROM ${table} WHERE version IN (SELECT id FROM content_versions WHERE course=?)`,
        )
        .all(p.course)
        .map((r) => String(r.id)),
    );
    const now = new Set(
      db
        .prepare(`SELECT id FROM ${table} WHERE version=?`)
        .all(published ?? -1)
        .map((r) => String(r.id)),
    );
    for (const id of ids)
      if (ever.has(id) && !now.has(id))
        out.push(
          `${p.course}：番号「${id}」は前の版で引退しています。使い回さず、新しい番号にしてください（docs/CONTRACT.md I3）。`,
        );
  }
  return out;
}

/** サーバーの起動時に1回だけ呼ぶ。フォルダの教材を登録し、落ちたら前の版のまま理由を返す */
export function registerAtStart(d: Database, root: string): string[] {
  try {
    register(d, readMaterials(root));
    return [];
  } catch (e) {
    if (!(e instanceof Notice)) throw e;
    return e.message.split("\n- ").slice(1);
  }
}

/** 教材を登録する。全部入るか、何も入らないか（I6）。同じ中身なら版を増やさない */
export function register(
  { db, transaction }: Database,
  m: Materials,
  now = Date.now(),
) {
  const problems = [...m.problems];
  const plans = m.books.map((b) => plan(b, problems));
  for (const p of plans) problems.push(...reused(db, p));
  if (problems.length)
    throw new Notice(
      "登録しませんでした。直すこと：\n- " + problems.join("\n- "),
    );
  return transaction(() =>
    plans.map((p) => {
      const current = db
        .prepare(
          "SELECT v.id,v.digest FROM content_published p JOIN content_versions v ON v.id=p.version WHERE p.course=?",
        )
        .get(p.course);
      if (current?.digest === p.digest)
        return {
          course: p.course,
          version: Number(current.id),
          created: false,
        };
      const version = Number(
        db
          .prepare(
            "INSERT INTO content_versions(course,at,digest) VALUES(?,?,?)",
          )
          .run(p.course, now, p.digest).lastInsertRowid,
      );
      const put = (
        sql: string,
        list: Record<string, unknown>[],
        cols: string[],
      ) => {
        const st = db.prepare(sql);
        for (const r of list)
          st.run(version, ...cols.map((c) => r[c] as string | number | null));
      };
      const r = p.rows;
      put(
        "INSERT INTO content_nodes(version,id,kind,parent,position,title,body,meta,digest) VALUES(?,?,?,?,?,?,?,?,?)",
        r.nodes,
        ["id", "kind", "parent", "position", "title", "body", "meta", "digest"],
      );
      put(
        "INSERT INTO content_goals(version,id,title,meta,digest) VALUES(?,?,?,?,?)",
        r.goals,
        ["id", "title", "meta", "digest"],
      );
      put(
        "INSERT INTO content_goal_needs(version,goal,needs) VALUES(?,?,?)",
        r.needs,
        ["goal", "needs"],
      );
      put(
        "INSERT INTO content_teaches(version,node,goal,anchor) VALUES(?,?,?,?)",
        r.teaches,
        ["node", "goal", "anchor"],
      );
      put(
        "INSERT INTO content_questions(version,id,node,body,digest) VALUES(?,?,?,?,?)",
        r.questions,
        ["id", "node", "body", "digest"],
      );
      put(
        "INSERT INTO content_question_goals(version,question,goal) VALUES(?,?,?)",
        r.questionGoals,
        ["question", "goal"],
      );
      put(
        "INSERT INTO content_media(version,node,path,kind,digest) VALUES(?,?,?,?,?)",
        r.media,
        ["node", "path", "kind", "digest"],
      );
      put(
        "INSERT INTO content_exams(version,id,title,minutes,pass,position,digest) VALUES(?,?,?,?,?,?,?)",
        r.exams,
        ["id", "title", "minutes", "pass", "position", "digest"],
      );
      put(
        "INSERT INTO content_exam_questions(version,exam,id,position,body,digest) VALUES(?,?,?,?,?,?)",
        r.examQuestions,
        ["exam", "id", "position", "body", "digest"],
      );
      db.prepare(
        "INSERT INTO content_published(course,version) VALUES(?,?) ON CONFLICT(course) DO UPDATE SET version=excluded.version",
      ).run(p.course, version);
      return { course: p.course, version, created: true };
    }),
  );
}
