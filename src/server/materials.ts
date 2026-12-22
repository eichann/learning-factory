import { createHash } from "node:crypto";
import { readFileSync, readdirSync, existsSync, realpathSync } from "node:fs";
import { join, extname, sep } from "node:path";
import { homedir } from "node:os";
import { z } from "zod";
import { Notice } from "../domain/question";
import { checkExam, examIndex, examQuestion } from "../domain/exam";
import type { Library } from "./content/read";

// 教材フォルダが正本。形は docs/MATERIALS.md を参照
const id = z.string().regex(/^[a-z0-9-]+$/);
const folder = z.string().regex(/^[^./\\][^/\\]*$/);
const text = z.string().trim().min(1);
const bookFile = z.object({
  id,
  title: text,
  examMonth: z.string().regex(/^\d{4}-\d{2}$/),
  minutesPerDay: z.int().positive(),
  lawAsOf: z.string(),
  chapters: z.array(
    z.object({ id, dir: folder, subject: text, weight: z.number() }),
  ),
});
const goalFile = z.array(
  z.object({
    id,
    title: text,
    sections: z.array(text).min(1),
    mistake: text,
    needs: z.array(id).optional(),
  }),
);
export const question = z.object({
  id,
  goal: id,
  origin: z.enum(["AI作成", "過去問"]),
  format: z.enum(["○×", "単一選択"]),
  prompt: text,
  choices: z
    .array(z.object({ id: text, label: text, why: text.optional() }))
    .min(2)
    .max(6),
  answer: text,
  reason: text,
  quote: text,
  cite: text,
});
export type Question = z.infer<typeof question>;
const plain = (s: string) => s.normalize("NFKC").replace(/[\s*>]/g, "");
const twice = (list: string[]) => list.find((x, i) => list.indexOf(x) !== i);

export function sections(markdown: string) {
  const parts = markdown.split(/^## +/m);
  return {
    title: parts[0].match(/^# +(.+)$/m)?.[1].trim() ?? "",
    list: parts.slice(1).map((p) => {
      const end = p.indexOf("\n");
      return { title: p.slice(0, end).trim(), body: p.slice(end).trim() };
    }),
  };
}

function chapter(root: string, meta: z.infer<typeof bookFile>["chapters"][0]) {
  const dir = join(root, meta.dir);
  const markdown = readFileSync(join(dir, "本文.md"), "utf8");
  const json = (name: string) =>
    JSON.parse(readFileSync(join(dir, name), "utf8"));
  const goals = goalFile.parse(json("できること.json"));
  const questions = z.array(question).parse(json("問題.json"));
  const { title, list } = sections(markdown);
  const wrong = (message: string) => {
    throw new Notice(message);
  };
  if (!title) wrong("本文.md に「# 章の題名」がありません。");
  for (const g of goals) {
    for (const s of g.sections)
      if (list.filter((x) => x.title === s).length !== 1)
        wrong(`${g.id} が指す見出し「${s}」が本文に1つだけ必要です。`);
    if (questions.filter((q) => q.goal === g.id).length < 2)
      wrong(`${g.id} の問題が2問未満です。確認と復習で別の問題を使います。`);
  }
  const body = plain(markdown);
  for (const q of questions) {
    if (!goals.some((g) => g.id === q.goal))
      wrong(`${q.id} の goal「${q.goal}」がありません。`);
    if (!q.choices.some((c) => c.id === q.answer))
      wrong(`${q.id} の正答が選択肢にありません。`);
    if (
      twice(q.choices.map((c) => c.id)) ||
      twice(q.choices.map((c) => plain(c.label)))
    )
      wrong(`${q.id} に同じ選択肢があります。`);
    if (!body.includes(plain(q.quote)))
      wrong(`${q.id} の引用が本文にありません。`);
  }
  return {
    ...meta,
    path: dir,
    title,
    markdown,
    sections: list,
    goals,
    questions,
  };
}

/** 教材フォルダを読む。壊れた章は外し、理由を返す。ほかの章はそのまま使える */
// 教材の正本はアプリの外（learning-library/materials）。工房が書き、このアプリは読むだけ。
export function materialsRoot() {
  return (
    process.env.LF_MATERIALS ||
    join(homedir(), "work/products/learning-library/materials")
  );
}

/** 模試（過去問）。mock/exams.json に並べた回だけを読む。形は domain/exam.ts */
function exams(dir: string) {
  const index = join(dir, "mock", "exams.json");
  if (!existsSync(index)) return [];
  const list = examIndex.parse(JSON.parse(readFileSync(index, "utf8")));
  return list.map((e) => {
    const questions = z
      .array(examQuestion)
      .min(1)
      .parse(JSON.parse(readFileSync(join(dir, "mock", e.file), "utf8")));
    const bad = checkExam(questions);
    if (bad.length) throw new Notice(`${e.file}：${bad.join(" ")}`);
    return { ...e, questions };
  });
}

export function readMaterials(root: string) {
  const problems: string[] = [];
  const books: (Omit<z.infer<typeof bookFile>, "chapters"> & {
    folder: string;
    chapters: ReturnType<typeof chapter>[];
    exams: ReturnType<typeof exams>;
  })[] = [];
  const explain = (where: string, e: unknown) =>
    problems.push(
      where +
        "：" +
        (e instanceof Notice
          ? e.message
          : e instanceof z.ZodError
            ? e.issues[0].path.join(".") + " の形を確認してください。"
            : "読み込めません。ファイルとJSONの形を確認してください。"),
    );
  for (const name of existsSync(root) ? readdirSync(root) : []) {
    const dir = join(root, name);
    if (!existsSync(join(dir, "book.json"))) continue;
    try {
      const meta = bookFile.parse(
        JSON.parse(readFileSync(join(dir, "book.json"), "utf8")),
      );
      if (books.some((b) => b.id === meta.id))
        throw new Notice(`教材のID「${meta.id}」が重複しています。`);
      const chapters: ReturnType<typeof chapter>[] = [];
      for (const c of meta.chapters)
        try {
          const next = chapter(dir, c);
          const all = [...chapters, next];
          const same =
            twice(all.map((x) => x.id)) ??
            twice(all.flatMap((x) => x.goals.map((g) => g.id))) ??
            twice(all.flatMap((x) => x.questions.map((q) => q.id)));
          if (same) throw new Notice(`ID「${same}」が重複しています。`);
          chapters.push(next);
        } catch (e) {
          explain(name + "/" + c.dir, e);
        }
      let found: ReturnType<typeof exams> = [];
      try {
        found = exams(dir);
      } catch (e) {
        explain(name + "/mock", e);
      }
      books.push({ ...meta, folder: name, chapters, exams: found });
    } catch (e) {
      explain(name, e);
    }
  }
  return { books, problems };
}
export type Materials = ReturnType<typeof readMaterials>;

const types: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
};
/** 図解だけを返す。原本や章の外のファイル、公開中の版と中身が違うファイルは返さない（契約 I5） */
export function figure(m: Library, book: string, ch: string, src: string) {
  const c = m.books
    .find((b) => b.id === book)
    ?.chapters.find((c) => c.id === ch);
  const type = types[extname(src).toLowerCase()];
  if (!c || !type) throw new Notice("図解が見つかりません。");
  const base = join(c.path, "figures"),
    file = join(c.path, src);
  if (
    !existsSync(file) ||
    !realpathSync(file)
      .normalize()
      .startsWith(realpathSync(base).normalize() + sep)
  )
    throw new Notice("図解が見つかりません。");
  const bytes = readFileSync(file);
  const media = c.media.find((x) => x.path === src);
  if (!media) throw new Notice("図解が見つかりません。");
  if (createHash("sha256").update(bytes).digest("hex") !== media.digest)
    throw new Notice(
      "図解が登録した版と違います。工房で npm run register を実行して登録し直してください。",
    );
  return { bytes, type };
}
