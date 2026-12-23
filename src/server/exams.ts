import { z } from "zod";
import { addLearner, type Database } from "./database";
import type { Library } from "./content/read";
import { pinExamAnswers } from "./content/schema";
import { Notice } from "../domain/question";
import { areaOf, examMode, remaining, score, topicOf } from "../domain/exam";
import {
  ChoiceId,
  CourseId,
  ExamId,
  type LearnerId,
  QuestionId,
  SessionId,
} from "../domain/values";

// 模試の記録。受けた回・答え・終わった時刻を足すだけで、書き換えも削除もしない（docs/CONTRACT.md I1）。
// 点数や分野ごとの正答率は保存せず、答えから毎回計算する（I9）。
const GRACE = 30_000; // 通信の遅れのぶん、締切の後も少しだけ答えを受け付ける

export const startInput = z.object({
  id: SessionId,
  book: CourseId,
  exam: ExamId,
  mode: examMode,
  device: z.enum(["mobile", "pc"]),
});
export const answerInput = z.object({
  id: z.uuid(),
  session: SessionId,
  question: QuestionId,
  choice: ChoiceId, // 空は「答えを消した」
  flagged: z.boolean(),
});

export function openExams(d: Database, load: () => Library) {
  const { db, transaction } = d;
  db.exec(`
CREATE TABLE IF NOT EXISTS exam_sessions(id TEXT PRIMARY KEY,book TEXT NOT NULL,exam TEXT NOT NULL,version INTEGER NOT NULL,mode TEXT NOT NULL,questions TEXT NOT NULL,started INTEGER NOT NULL,deadline INTEGER NOT NULL,device TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS exam_answers(id TEXT PRIMARY KEY,session TEXT NOT NULL REFERENCES exam_sessions(id),question TEXT NOT NULL,version INTEGER NOT NULL,digest TEXT NOT NULL,choice TEXT NOT NULL,flagged INTEGER NOT NULL,at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS exam_finished(session TEXT PRIMARY KEY REFERENCES exam_sessions(id),at INTEGER NOT NULL,reason TEXT NOT NULL);
`);
  for (const t of ["exam_sessions", "exam_answers", "exam_finished"])
    db.exec(`
CREATE TRIGGER IF NOT EXISTS ${t}_no_update BEFORE UPDATE ON ${t} BEGIN SELECT RAISE(ABORT,'模試の記録は書き換えられません。新しい記録を足してください（docs/CONTRACT.md I1）'); END;
CREATE TRIGGER IF NOT EXISTS ${t}_no_delete BEFORE DELETE ON ${t} BEGIN SELECT RAISE(ABORT,'模試の記録は消せません（docs/CONTRACT.md I1）'); END;`);
  pinExamAnswers(db);
  // 答えと終わりは回に付くので、人は回だけが持つ
  addLearner(d, "exam_sessions");

  return (me: LearnerId) => {
    const examOf = (book: string, exam: string) => {
      const e = load()
        .books.find((b) => b.id === book)
        ?.exams.find((x) => x.id === exam);
      if (!e)
        throw new Notice(
          "この模試は見つかりません。試験の一覧に戻ってください。",
        );
      return e;
    };
    type Exam = ReturnType<typeof examOf>;
    const sessionRow = z.object({
      id: z.string(),
      book: z.string(),
      exam: z.string(),
      mode: examMode,
      questions: z
        .string()
        .transform((s) => z.array(QuestionId).parse(JSON.parse(s))),
      started: z.number(),
      deadline: z.number(),
    });
    /** 回を開く唯一の口。ほかの人の回は「見つからない」 */
    const getSession = (id: string) => {
      const row = db
        .prepare("SELECT * FROM exam_sessions WHERE learner=? AND id=?")
        .get(me, id);
      if (!row)
        throw new Notice(
          "この回は見つかりません。試験の一覧に戻ってください。",
        );
      return sessionRow.parse(row);
    };
    const finishedAt = (id: string) =>
      db.prepare("SELECT at FROM exam_finished WHERE session=?").get(id)?.at as
        number | undefined;
    /** 問題ごとの最後の答え（空の答えは「消した」） */
    const latest = (session: string) => {
      // DB から読んだ値は、ここで値オブジェクトに直す（境界で1回だけ確かめる）
      const map = new Map<QuestionId, { choice: ChoiceId; flagged: boolean }>();
      for (const r of db
        .prepare(
          "SELECT question,choice,flagged FROM exam_answers WHERE session=? ORDER BY at,rowid",
        )
        .all(session))
        map.set(QuestionId.parse(r.question), {
          choice: ChoiceId.parse(r.choice),
          flagged: !!r.flagged,
        });
      return map;
    };
    const chosenOf = (session: string) =>
      new Map(
        [...latest(session)]
          .filter(([, a]) => a.choice)
          .map(([q, a]) => [q, a.choice]),
      );
    /** 回の問題。版を直しても、受けた回は受けた時の問題で答え合わせしたいので、公開中の版の同じ番号を使う */
    const questionsOf = (s: z.infer<typeof sessionRow>, e: Exam) =>
      s.questions
        .map((id) => e.questions.find((q) => q.id === id))
        .filter((q) => !!q);

    /** 締切を過ぎた本番は、開いた時に終わらせる */
    function settle(s: z.infer<typeof sessionRow>, now: number) {
      if (s.mode === "real" && !finishedAt(s.id) && now > s.deadline + GRACE)
        db.prepare("INSERT OR IGNORE INTO exam_finished VALUES(?,?,?)").run(
          s.id,
          s.deadline,
          "timeout",
        );
    }

    function result(id: string) {
      const s = getSession(id),
        e = examOf(s.book, s.exam),
        qs = questionsOf(s, e),
        chosen = chosenOf(id);
      return {
        session: id,
        book: s.book,
        exam: { id: e.id, title: e.title, passPercent: e.passPercent },
        mode: s.mode,
        at: finishedAt(id) ?? s.started,
        minutes: Math.round(
          ((finishedAt(id) ?? s.started) - s.started) / 60000,
        ),
        ...score(qs, chosen, e.passPercent),
        items: qs.map((q) => ({
          id: q.id,
          number: q.number,
          prompt: q.body.source,
          options: q.options,
          chosen: chosen.get(q.id) ?? "",
          correct: q.correct,
          ok: chosen.get(q.id) === q.correct,
          area: areaOf(q),
          topic: topicOf(q),
          cite: q.cite,
          figure: q.figure,
          explanation: q.explanation,
        })),
      };
    }

    /** 終わった回で、最後に答えた時に間違えていた問題（解き直しの候補） */
    function wrong(book: string, exam: string) {
      const last = new Map<string, boolean>();
      for (const r of db
        .prepare(
          `SELECT a.question,a.choice,a.digest FROM exam_answers a JOIN exam_sessions s ON s.id=a.session
         JOIN exam_finished f ON f.session=s.id WHERE s.learner=? AND s.book=? AND s.exam=? ORDER BY a.at,a.rowid`,
        )
        .all(me, book, exam)) {
        const q = examOf(book, exam).questions.find((x) => x.id === r.question);
        if (q && r.choice) last.set(q.id, r.choice === q.correct);
      }
      // 終わった回で答えなかった問題も、間違いとして扱う
      for (const r of db
        .prepare(
          `SELECT s.questions FROM exam_sessions s JOIN exam_finished f ON f.session=s.id WHERE s.learner=? AND s.book=? AND s.exam=? AND s.mode<>'retry'`,
        )
        .all(me, book, exam))
        for (const q of JSON.parse(String(r.questions)) as string[])
          if (!last.has(q)) last.set(q, false);
      return [...last].filter(([, ok]) => !ok).map(([q]) => q);
    }

    function list(book: string, now: number) {
      const b = load().books.find((x) => x.id === book);
      if (!b) return [];
      return b.exams.map((e) => {
        const sessions = db
          .prepare(
            "SELECT * FROM exam_sessions WHERE learner=? AND book=? AND exam=? ORDER BY started DESC",
          )
          .all(me, book, e.id)
          .map((r) => sessionRow.parse(r));
        sessions.forEach((s) => settle(s, now));
        const open = sessions.find((s) => !finishedAt(s.id));
        return {
          id: e.id,
          title: e.title,
          minutes: e.minutes,
          passPercent: e.passPercent,
          count: e.questions.length,
          open: open
            ? {
                session: open.id,
                mode: open.mode,
                answered: chosenOf(open.id).size,
                total: open.questions.length,
              }
            : null,
          wrong: wrong(book, e.id).length,
          history: sessions
            .filter((s) => finishedAt(s.id))
            .map((s) => {
              const r = result(s.id);
              return {
                session: s.id,
                mode: s.mode,
                at: r.at,
                percent: r.percent,
                passed: r.passed,
                correct: r.correct,
                total: r.total,
              };
            }),
        };
      });
    }

    function start(input: z.infer<typeof startInput>, now: number) {
      const v = startInput.parse(input);
      return transaction(() => {
        if (
          db
            .prepare("SELECT 1 FROM exam_sessions WHERE learner=? AND id=?")
            .get(me, v.id)
        )
          return view(v.id, now);
        const e = examOf(v.book, v.exam);
        const ids =
          v.mode === "retry"
            ? wrong(v.book, v.exam)
            : e.questions.map((q) => q.id);
        if (!ids.length) throw new Notice("解き直す問題はありません。");
        db.prepare(
          "INSERT INTO exam_sessions(id,book,exam,version,mode,questions,started,deadline,device,learner) VALUES(?,?,?,?,?,?,?,?,?,?)",
        ).run(
          v.id,
          v.book,
          v.exam,
          e.questions[0].version,
          v.mode,
          JSON.stringify(ids),
          now,
          v.mode === "real" ? now + e.minutes * 60000 : 0,
          v.device,
          me,
        );
        return view(v.id, now);
      });
    }

    /** 解いている画面に渡す形。本番は終わるまで正解を渡さない。練習は答えた問題だけ正解を渡す */
    function view(id: string, now: number) {
      const s = getSession(id);
      settle(s, now);
      const e = examOf(s.book, s.exam),
        done = !!finishedAt(id),
        answers = latest(id),
        show = done || s.mode !== "real";
      return {
        session: id,
        book: s.book,
        exam: { id: e.id, title: e.title, minutes: e.minutes },
        mode: s.mode,
        finished: done,
        remaining: s.mode === "real" ? remaining(s.deadline, now) : null,
        questions: questionsOf(s, e).map((q) => {
          const a = answers.get(q.id);
          const answered = !!a?.choice;
          return {
            id: q.id,
            number: q.number,
            prompt: q.body.source,
            options: q.options,
            figure: q.figure,
            area: areaOf(q),
            choice: a?.choice ?? "",
            flagged: a?.flagged ?? false,
            check:
              show && answered
                ? {
                    correct: q.correct,
                    ok: a!.choice === q.correct,
                    cite: q.cite,
                    topic: topicOf(q),
                    explanation: q.explanation,
                  }
                : null,
          };
        }),
      };
    }

    function answer(input: z.infer<typeof answerInput>, now: number) {
      const v = answerInput.parse(input);
      return transaction(() => {
        const s = getSession(v.session);
        if (
          db
            .prepare("SELECT 1 FROM exam_answers WHERE session=? AND id=?")
            .get(s.id, v.id)
        )
          return view(s.id, now);
        settle(s, now);
        if (finishedAt(s.id))
          throw new Notice(
            s.mode === "real"
              ? "時間が来たので、この回は終わりました。結果を見てください。"
              : "この回は終わっています。",
          );
        const q = questionsOf(s, examOf(s.book, s.exam)).find(
          (x) => x.id === v.question,
        );
        if (!q) throw new Notice("この問題はこの回にありません。");
        if (v.choice && !q.options.some((o) => o.id === v.choice))
          throw new Notice("選択肢を確認してください。");
        db.prepare("INSERT INTO exam_answers VALUES(?,?,?,?,?,?,?,?)").run(
          v.id,
          s.id,
          q.id,
          q.version,
          q.digest,
          v.choice,
          +v.flagged,
          now,
        );
        return view(s.id, now);
      });
    }

    function finish(id: string, now: number) {
      transaction(() => {
        const s = getSession(id);
        settle(s, now);
        db.prepare("INSERT OR IGNORE INTO exam_finished VALUES(?,?,?)").run(
          id,
          now,
          "submit",
        );
      });
      return result(id);
    }

    /** 記録の画面用：終わった回の一覧（新しい順） */
    function finished(since: number) {
      return db
        .prepare(
          "SELECT f.session FROM exam_finished f JOIN exam_sessions s ON s.id=f.session WHERE s.learner=? AND f.at>=? ORDER BY f.at DESC",
        )
        .all(me, since)
        .map((r) => {
          const x = result(String(r.session));
          return {
            session: x.session,
            book: x.book,
            title: x.exam.title,
            mode: x.mode,
            at: x.at,
            percent: x.percent,
            correct: x.correct,
            total: x.total,
          };
        });
    }

    return { list, start, view, answer, finish, result, finished };
  };
}
export type Exams = ReturnType<ReturnType<typeof openExams>>;
