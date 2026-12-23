import { z } from "zod";
import { addLearner, hasLearner, type Database } from "./database";
import { OWNER, type LearnerId } from "../domain/values";
import { question } from "./materials";
import type { Library, Stamped } from "./content/read";
import { pinAttempts } from "./content/schema";
import { Notice } from "../domain/question";
import {
  attemptInput,
  choose,
  cost,
  fit,
  judge,
  today,
  type Attempt,
} from "../domain/goal";

const day = 86400000;
const state = z.object({
  book: z.string(),
  goal: z.string(),
  weak: z.int().transform(Boolean),
  stage: z.int(),
  due: z.number(),
});
const record = z.object({
  id: z.string(),
  book: z.string(),
  goal: z.string(),
  question: z.string(),
  body: z.string().transform((s) => question.parse(JSON.parse(s))),
  mode: attemptInput.shape.mode,
  choice: z.string(),
  correct: z.int().transform(Boolean),
  confidence: attemptInput.shape.confidence,
  weak: z.int().transform(Boolean),
  due: z.number(),
  at: z.number(),
});

/** 「できること」ごとの学習記録。学ぶ人を渡すと、その人の記録だけを読み書きする係を返す。教材は公開中の版（content/read.ts の library()）から読み、ここには回答だけを残す */
export function openStudy(d: Database, load: () => Library) {
  const { db, transaction } = d;
  db.exec(`
CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,book TEXT,goal TEXT,question TEXT,body TEXT,mode TEXT,choice TEXT,correct INTEGER,confidence TEXT,weak INTEGER,stage INTEGER,due INTEGER,elapsed INTEGER,device TEXT,at INTEGER);
CREATE TRIGGER IF NOT EXISTS attempts_no_update BEFORE UPDATE ON attempts BEGIN SELECT RAISE(ABORT,'学習の記録は書き換えられません。新しい記録を足してください（docs/CONTRACT.md I1）'); END;
CREATE TRIGGER IF NOT EXISTS attempts_no_delete BEFORE DELETE ON attempts BEGIN SELECT RAISE(ABORT,'学習の記録は消せません（docs/CONTRACT.md I1）'); END;
`);
  pinAttempts(db);
  addLearner(d, "attempts");
  // 主キーに人が入るので、列を足すだけでは済まない。前の表の中身を持ち主の行として移す
  const perLearner = (table: string, columns: string, key: string) => {
    const create = (name: string) =>
      `CREATE TABLE IF NOT EXISTS ${name}(learner TEXT NOT NULL,${columns},PRIMARY KEY(learner,book,${key}))`;
    transaction(() => {
      db.exec(create(table));
      if (!hasLearner(db, table))
        db.exec(`${create(table + "_next")};
INSERT INTO ${table}_next SELECT '${OWNER}',* FROM ${table};
DROP TABLE ${table};
ALTER TABLE ${table}_next RENAME TO ${table};`);
    });
  };
  perLearner(
    "goals",
    "book TEXT,goal TEXT,weak INTEGER,stage INTEGER,due INTEGER,updated INTEGER",
    "goal",
  );
  perLearner("reported", "book TEXT,question TEXT,at INTEGER", "question");

  return (me: LearnerId) => {
    const reported = (book: string) =>
      new Set(
        db
          .prepare("SELECT question FROM reported WHERE learner=? AND book=?")
          .all(me, book)
          .map((r) => String(r.question)),
      );

    /** 教材と記録を合わせる。点数の重い科目、教材の順に並べる */
    function overview(book?: string) {
      const all = load();
      // 資格ごとに分ける（行政書士と支援士を混ぜない）。指定がなければ全部
      const books = book ? all.books.filter((b) => b.id === book) : all.books;
      const problems = all.problems;
      const states = z
        .array(state)
        .parse(db.prepare("SELECT * FROM goals WHERE learner=?").all(me));
      const goals = books.flatMap((book) => {
        const hidden = reported(book.id);
        return book.chapters
          .toSorted((a, b) => b.weight - a.weight)
          .flatMap((chapter) =>
            chapter.goals.map((goal) => ({
              book,
              chapter,
              goal,
              questions: chapter.questions.filter(
                (q) => q.goal === goal.id && !hidden.has(q.id),
              ),
              state: states.find(
                (s) => s.book === book.id && s.goal === goal.id,
              ),
            })),
          );
      });
      return { books, problems, goals };
    }
    type Entry = ReturnType<typeof overview>["goals"][number];
    const fits = (e: Entry, mode: Attempt["mode"], now: number) =>
      mode === "diagnosis"
        ? !e.state
        : mode === "fix"
          ? !!e.state?.weak
          : !!e.state && !e.state.weak && e.state.due <= now;

    function home(now: number, book?: string) {
      const { books, problems, goals } = overview(book);
      const start = today(now);
      const ready = goals.filter((e) => e.questions.length);
      const review = ready.filter((e) => fits(e, "review", now));
      const weak = goals.filter((e) => fits(e, "fix", now));
      const fresh = ready.filter((e) => fits(e, "diagnosis", now));
      // 1回の計測は30分まで。開いたまま離れた時間を勉強に数えない
      const used = Math.round(
        Number(
          db
            .prepare(
              "SELECT coalesce(sum(min(elapsed,1800000)),0) n FROM attempts WHERE learner=? AND at>=?",
            )
            .get(me, start)?.n,
        ) / 60000,
      );
      const minutes = books[0]?.minutesPerDay ?? 120;
      const waiting = {
        review: review.length,
        weak: weak.length,
        diagnosis: fresh.length,
      };
      const plan = fit(minutes - used, waiting);
      return {
        now,
        // 資格の切り替え用（絞り込みに関係なく全部）
        courses: load().books.map((b) => ({
          id: b.id,
          title: b.title,
          exams: b.exams.length,
        })),
        examMonth: books[0]?.examMonth ?? "",
        minutes,
        used,
        waiting,
        plan,
        planned:
          plan.review * cost.review +
          plan.weak * cost.weak +
          plan.diagnosis * cost.diagnosis,
        weak: weak.map((e) => ({ id: e.goal.id, title: e.goal.title })),
        diagnosed: goals.some((e) => e.state),
        tomorrow: ready.filter(
          (e) => e.state && !e.state.weak && e.state.due <= start + day,
        ).length,
        // 7日以内に間違えて、そのあと別の問題で確かめ直せた項目
        fixed: Number(
          db
            .prepare(
              "SELECT count(DISTINCT a.book||':'||a.goal) n FROM attempts a JOIN goals g ON g.learner=a.learner AND g.book=a.book AND g.goal=a.goal WHERE a.learner=? AND a.mode='fix' AND a.weak=0 AND g.weak=0 AND a.at>=?",
            )
            .get(me, start - 6 * day)?.n,
        ),
        chapters: books.flatMap((b) =>
          b.chapters.map((c) => ({
            book: b.id,
            id: c.id,
            bookTitle: b.title,
            subject: c.subject,
            title: c.title,
            goals: goals
              .filter((e) => e.book.id === b.id && e.chapter.id === c.id)
              .map((e) => ({
                id: e.goal.id,
                title: e.goal.title,
                status: !e.state
                  ? ("未診断" as const)
                  : e.state.weak
                    ? ("弱点" as const)
                    : e.state.stage >= 4
                      ? ("定着" as const)
                      : ("復習中" as const),
                due: e.state && !e.state.weak ? e.state.due : null,
              })),
          })),
        ),
        problems,
      };
    }

    /** 次の1問。正答と解説は含めない */
    function next(
      mode: Attempt["mode"],
      now: number,
      goal?: string,
      book?: string,
    ) {
      const { goals } = overview(book);
      const ready = goals.filter(
        (e) =>
          e.questions.length &&
          fits(e, mode, now) &&
          (mode !== "fix" || e.goal.id === goal),
      );
      const e = ready[0];
      if (!e) return null;
      const asked = new Map(
        db
          .prepare(
            "SELECT question,max(at) at FROM attempts WHERE learner=? AND book=? GROUP BY question",
          )
          .all(me, e.book.id)
          .map((r) => [String(r.question), Number(r.at)]),
      );
      const q = choose(e.questions, asked);
      // 残りと全体は、同じ教材・出せる問題のある項目だけで数える（残りが全体を超えない）
      const left = ready.filter((x) => x.book.id === e.book.id).length;
      const total = goals.filter(
        (x) => x.book.id === e.book.id && x.questions.length,
      ).length;
      return {
        mode,
        book: e.book.id,
        goal: { id: e.goal.id, title: e.goal.title },
        left,
        total: Math.max(total, left),
        question: {
          id: q.id,
          prompt: q.prompt,
          format: q.format,
          origin: q.origin,
          choices: q.choices.map(({ id, label }) => ({ id, label })),
        },
      };
    }

    const explain = (r: z.infer<typeof record>) => {
      const label = (id: string) => r.body.choices.find((c) => c.id === id);
      return {
        goal: r.goal,
        question: r.question,
        book: r.book,
        mode: r.mode,
        prompt: r.body.prompt,
        correct: r.correct,
        weak: r.weak,
        confidence: r.confidence,
        due: r.due,
        chosen: label(r.choice)?.label ?? "",
        why: label(r.choice)?.why ?? "",
        answer: label(r.body.answer)?.label ?? "",
        reason: r.body.reason,
        quote: r.body.quote,
        cite: r.body.cite,
      };
    };

    function answer(input: Attempt, now: number) {
      const v = attemptInput.parse(input);
      const saved = () => {
        const row = db
          .prepare("SELECT * FROM attempts WHERE learner=? AND id=?")
          .get(me, v.id);
        return row ? explain(record.parse(row)) : null;
      };
      return transaction(() => {
        const again = saved();
        if (again) return again; // 通信が切れて送り直された回答
        const { goals } = overview();
        let q: Stamped | undefined;
        const e = goals.find(
          (e) =>
            e.book.id === v.book &&
            (q = e.questions.find((q) => q.id === v.question)),
        );
        if (!e || !q)
          throw new Notice(
            "この問題は教材から外れました。最初の画面に戻ってください。",
          );
        if (!fits(e, v.mode, now))
          throw new Notice(
            "この項目は別の画面で回答済みです。最初の画面に戻ってください。",
          );
        if (!q.choices.some((c) => c.id === v.choice))
          throw new Notice("選択肢を確認してください。");
        const correct = v.choice === q.answer;
        const r = judge(
          v.mode,
          e.state?.stage ?? 0,
          correct,
          v.confidence,
          now,
        );
        // 回答時の問題文も残す。あとで教材を直しても、何に答えたか分かる
        // version と digest：回答した時の問題の版（契約 I2）。あとで問題を直しても、どの版に答えたか分かる
        db.prepare(
          "INSERT INTO attempts(id,book,goal,question,body,mode,choice,correct,confidence,weak,stage,due,elapsed,device,at,version,digest,learner) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        ).run(
          v.id,
          v.book,
          q.goal,
          q.id,
          JSON.stringify(question.parse(q)),
          v.mode,
          v.choice,
          +correct,
          v.confidence,
          +r.weak,
          r.stage,
          r.due,
          v.elapsed,
          v.device,
          now,
          q.version,
          q.digest,
          me,
        );
        db.prepare("INSERT OR REPLACE INTO goals VALUES(?,?,?,?,?,?,?)").run(
          me,
          v.book,
          q.goal,
          +r.weak,
          r.stage,
          r.due,
          now,
        );
        return saved();
      });
    }

    /** 診断の結果。項目ごとの答えと解説を、終わってからまとめて見せる */
    function result() {
      return z
        .array(record)
        .parse(
          db
            .prepare(
              "SELECT * FROM attempts WHERE learner=? AND mode='diagnosis' ORDER BY at DESC,rowid DESC",
            )
            .all(me),
        )
        .filter((r, i, all) => today(r.at) === today(all[0].at))
        .reverse()
        .map(explain);
    }

    /** goal を渡すと、その「できること」に関わる節だけを返す */
    function read(book: string, id: string) {
      for (const c of load().books.find((b) => b.id === book)?.chapters ?? []) {
        const goal = c.goals.find((g) => g.id === id);
        if (goal || c.id === id)
          return {
            book,
            chapter: c.id,
            title: c.title,
            goal: goal ? { id: goal.id, title: goal.title } : null,
            // 本文の差し込み（::quiz・::figure）用。正答と解説は渡さない
            quizzes: c.questions.map((q) => ({
              id: q.id,
              goal: q.goal,
              prompt: q.prompt,
              choices: q.choices.map(({ id, label }) => ({ id, label })),
            })),
            figures: c.media
              .filter((m) => m.kind === "figure")
              .map((m) => m.path),
            videos: c.media
              .filter((m) => m.kind === "video")
              .map((m) => m.path),
            markdown: goal
              ? c.sections
                  .filter((s) => goal.sections.includes(s.title))
                  .map((s) => `## ${s.title}\n\n${s.body}`)
                  .join("\n\n")
              : c.markdown,
          };
      }
      throw new Notice("教材が見つかりません。");
    }

    /** おかしい問題を出題から外す。その問題だけが根拠の判定も取り消し、診断からやり直す */
    function report(book: string, q: string, now: number) {
      transaction(() => {
        db.prepare("INSERT OR IGNORE INTO reported VALUES(?,?,?,?)").run(
          me,
          book,
          q,
          now,
        );
        const last = db
          .prepare(
            "SELECT goal FROM attempts a WHERE learner=? AND book=? AND question=? AND NOT EXISTS(SELECT 1 FROM attempts b WHERE b.learner=a.learner AND b.book=a.book AND b.goal=a.goal AND b.question<>a.question)",
          )
          .get(me, book, q);
        if (last)
          db.prepare(
            "DELETE FROM goals WHERE learner=? AND book=? AND goal=?",
          ).run(me, book, last.goal as string);
      });
    }
    return { home, next, answer, result, read, report };
  };
}
export type Study = ReturnType<ReturnType<typeof openStudy>>;
