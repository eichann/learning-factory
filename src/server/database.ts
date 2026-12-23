import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { draft, type Grounded } from "../domain/question";
import { sample, questions, lesson } from "./sample";
import { contentTables } from "./content/schema";
import { OWNER } from "../domain/values";
export const book = z.object({
  id: z.string(),
  title: z.string(),
  subject: z.string(),
  count: z.int().positive(),
  position: z.int().positive(),
  version: z.int(),
  asOf: z.string(),
  file: z.string().regex(/^([a-f0-9]{64}\.pdf)?$/),
  updated: z.number(),
});
export const card = z.object({
  id: z.string(),
  book: z.string(),
  item: z.string(),
  body: z.string().transform((s) => draft.parse(JSON.parse(s))),
  model: z.string(),
  status: z.enum(["accepted", "pending", "excluded"]),
  stage: z.int(),
  due: z.number(),
  priority: z.int(),
  last: z.string(),
  seen: z.int(),
});
/** 記録の表に「誰の記録か」を足す。前からある行は持ち主のものになる（行は書き換えない。I1） */
export function addLearner({ db, transaction }: Database, table: string) {
  transaction(() => {
    if (!hasLearner(db, table))
      db.exec(
        `ALTER TABLE ${table} ADD COLUMN learner TEXT NOT NULL DEFAULT '${OWNER}'`,
      );
  });
}
export const hasLearner = (db: DatabaseSync, table: string) =>
  !!db
    .prepare("SELECT 1 FROM pragma_table_info(?) WHERE name='learner'")
    .get(table);
export function database(root: string) {
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(root, "study.sqlite"));
  db.exec(`PRAGMA foreign_keys=ON;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS books(id TEXT PRIMARY KEY,title TEXT,subject TEXT,count INTEGER,position INTEGER DEFAULT 1,version INTEGER DEFAULT 1,asOf TEXT,file TEXT,updated INTEGER);
CREATE TABLE IF NOT EXISTS pages(book TEXT REFERENCES books ON DELETE CASCADE,page INTEGER,text TEXT,state TEXT,PRIMARY KEY(book,page));
CREATE TABLE IF NOT EXISTS cards(id TEXT PRIMARY KEY,book TEXT REFERENCES books ON DELETE CASCADE,item TEXT,body TEXT,model TEXT,instruction INTEGER DEFAULT 1,status TEXT CHECK(status IN ('accepted','pending','excluded')),stage INTEGER DEFAULT 0,due INTEGER DEFAULT 0,priority INTEGER DEFAULT 0,last TEXT DEFAULT '',seen INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS answers(slot TEXT PRIMARY KEY,card TEXT REFERENCES cards ON DELETE CASCADE,at INTEGER,choice TEXT,correct INTEGER,confidence TEXT,hint INTEGER,source INTEGER,seen INTEGER,elapsed INTEGER,device TEXT,stage INTEGER,due INTEGER,rule INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(mode TEXT PRIMARY KEY,queue TEXT,pos INTEGER,updated INTEGER);
`);
  contentTables(db);
  function transaction<T>(fn: () => T) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function insert(id: string, q: Grounded, model: string) {
    db.prepare(
      "INSERT INTO cards(id,book,item,body,model,status,seen) VALUES(?,?,?,?,?,?,?)",
    ).run(
      crypto.randomUUID(),
      id,
      id + ":" + q.goal,
      JSON.stringify(q),
      model,
      id === "sample" ? "accepted" : "pending",
      Number(id !== "sample"),
    );
  }
  if (!db.prepare("SELECT id FROM books WHERE id='sample'").get())
    transaction(() => {
      db.prepare(
        "INSERT INTO books(id,title,subject,count,asOf,file,updated) VALUES(?,?,?,1,'','',0)",
      ).run(sample.id, sample.title, sample.subject);
      db.prepare("INSERT INTO pages VALUES('sample',1,?,'ok')").run(
        lesson.text,
      );
      questions.forEach((q) => insert("sample", q, "固定サンプル"));
    });
  const books = () =>
    book
      .array()
      .parse(db.prepare("SELECT * FROM books ORDER BY updated DESC").all());
  const cards = () =>
    card
      .array()
      .parse(
        db
          .prepare("SELECT * FROM cards WHERE status='accepted' ORDER BY rowid")
          .all(),
      );
  return { db, root, transaction, insert, books, cards };
}
export type Database = ReturnType<typeof database>;
