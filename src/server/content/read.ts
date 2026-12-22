import { join } from "node:path";
import { z } from "zod";
import { question, sections } from "../materials";
import type { Database } from "../database";
import { examQuestion } from "../../domain/exam";
import { ExamId, Percent } from "../../domain/values";

// 教材を読む唯一の入口。公開中の版からだけ読む（docs/CONTRACT.md I5）。版の番号を外から受け取らない。
const json = z
  .string()
  .transform((s) => JSON.parse(s) as Record<string, unknown>);

export function published({ db }: Database) {
  return db
    .prepare("SELECT course,version FROM content_published ORDER BY course")
    .all()
    .map((row) => {
      const version = Number(row.version);
      const all = (sql: string) => db.prepare(sql).all(version);
      const nodes = all(
        "SELECT id,kind,parent,position,title,body,meta FROM content_nodes WHERE version=? ORDER BY position",
      );
      const needs = all(
        "SELECT goal,needs FROM content_goal_needs WHERE version=? ORDER BY rowid",
      );
      const teaches = all(
        "SELECT node,goal,anchor FROM content_teaches WHERE version=? ORDER BY rowid",
      );
      const qGoals = all(
        "SELECT question,goal FROM content_question_goals WHERE version=? ORDER BY rowid",
      );
      return {
        course: String(row.course),
        version,
        nodes: nodes.map((n) => ({
          id: String(n.id),
          kind: String(n.kind),
          parent: n.parent === null ? null : String(n.parent),
          title: String(n.title),
          body: n.body === null ? null : String(n.body),
          meta: json.parse(n.meta),
        })),
        goals: all(
          "SELECT id,title,meta FROM content_goals WHERE version=? ORDER BY rowid",
        ).map((g) => ({
          id: String(g.id),
          title: String(g.title),
          meta: json.parse(g.meta),
          needs: needs
            .filter((e) => e.goal === g.id)
            .map((e) => String(e.needs)),
          taughtIn: teaches
            .filter((t) => t.goal === g.id)
            .map((t) => ({ node: String(t.node), anchor: String(t.anchor) })),
        })),
        questions: all(
          "SELECT id,node,body,digest FROM content_questions WHERE version=? ORDER BY rowid",
        ).map((q) => ({
          id: String(q.id),
          node: String(q.node),
          digest: String(q.digest),
          goals: qGoals
            .filter((x) => x.question === q.id)
            .map((x) => String(x.goal)),
          body: question.parse(JSON.parse(String(q.body))),
        })),
        media: all(
          "SELECT node,path,kind,digest FROM content_media WHERE version=? ORDER BY rowid",
        ).map((m) => ({
          node: String(m.node),
          path: String(m.path),
          kind: String(m.kind),
          digest: String(m.digest),
        })),
        exams: all(
          "SELECT id,title,minutes,pass FROM content_exams WHERE version=? ORDER BY position",
        ).map((e) => ({
          id: ExamId.parse(e.id),
          title: String(e.title),
          minutes: Number(e.minutes),
          passPercent: Percent.parse(e.pass),
          questions: db
            .prepare(
              "SELECT body,digest FROM content_exam_questions WHERE version=? AND exam=? ORDER BY position",
            )
            .all(version, String(e.id))
            .map((q) => ({
              ...examQuestion.parse(JSON.parse(String(q.body))),
              version,
              digest: String(q.digest),
            })),
        })),
      };
    });
}

const courseMeta = z.object({
  examMonth: z.string(),
  minutesPerDay: z.number(),
  lawAsOf: z.string(),
});
const lessonMeta = z.object({
  subject: z.string(),
  weight: z.number(),
  dir: z.string(),
});
const goalMeta = z.object({ mistake: z.string() });

/** 学習画面が使う形。公開中の版だけから作り、問題ごとに版と照合値を持つ（I2：回答に残す） */
export function library(d: Database, root: string, problems: string[] = []) {
  const books = published(d).map((c) => {
    const course = c.nodes.find((n) => n.kind === "course")!;
    const meta = courseMeta.parse(course.meta);
    return {
      id: c.course,
      title: course.title,
      ...meta,
      version: c.version,
      exams: c.exams,
      chapters: c.nodes
        .filter((n) => n.kind === "lesson")
        .map((n) => {
          const m = lessonMeta.parse(n.meta);
          const markdown = n.body ?? "";
          return {
            id: n.id,
            subject: m.subject,
            weight: m.weight,
            path: join(root, m.dir),
            title: n.title,
            markdown,
            sections: sections(markdown).list,
            media: c.media.filter((x) => x.node === n.id),
            goals: c.goals
              .filter((g) => g.taughtIn.some((t) => t.node === n.id))
              .map((g) => ({
                id: g.id,
                title: g.title,
                mistake: goalMeta.parse(g.meta).mistake,
                needs: g.needs,
                sections: g.taughtIn
                  .filter((t) => t.node === n.id)
                  .map((t) => t.anchor),
              })),
            questions: c.questions
              .filter((q) => q.node === n.id)
              .map((q) => ({
                ...q.body,
                version: c.version,
                digest: q.digest,
              })),
          };
        }),
    };
  });
  return { books, problems };
}
export type Library = ReturnType<typeof library>;
export type Stamped =
  Library["books"][number]["chapters"][number]["questions"][number];
