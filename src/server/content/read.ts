import { z } from "zod";
import { question } from "../materials";
import type { Database } from "../database";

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
        "SELECT goal,needs FROM content_goal_needs WHERE version=?",
      );
      const teaches = all(
        "SELECT node,goal,anchor FROM content_teaches WHERE version=?",
      );
      const qGoals = all(
        "SELECT question,goal FROM content_question_goals WHERE version=?",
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
          "SELECT id,title,meta FROM content_goals WHERE version=?",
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
          "SELECT id,node,body FROM content_questions WHERE version=?",
        ).map((q) => ({
          id: String(q.id),
          node: String(q.node),
          goals: qGoals
            .filter((x) => x.question === q.id)
            .map((x) => String(x.goal)),
          body: question.parse(JSON.parse(String(q.body))),
        })),
        media: all(
          "SELECT node,path,kind FROM content_media WHERE version=?",
        ).map((m) => ({
          node: String(m.node),
          path: String(m.path),
          kind: String(m.kind),
        })),
      };
    });
}
