import type { DatabaseSync } from "node:sqlite";

// 教材の表。決まりは docs/CONTRACT.md。版ごとの行は書き換えない（I6）。
// 書いてよいのは register.ts だけ、読んでよいのは read.ts と register.ts だけ（tests/content.test.ts の構造の試験で止める）。
const versioned = [
  "content_nodes",
  "content_goals",
  "content_goal_needs",
  "content_teaches",
  "content_questions",
  "content_question_goals",
  "content_media",
  "content_exams",
  "content_exam_questions",
  "content_versions",
] as const;

export function contentTables(db: DatabaseSync) {
  db.exec(`
CREATE TABLE IF NOT EXISTS content_versions(id INTEGER PRIMARY KEY AUTOINCREMENT,course TEXT NOT NULL,at INTEGER NOT NULL,digest TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS content_published(course TEXT PRIMARY KEY,version INTEGER NOT NULL REFERENCES content_versions(id));
CREATE TABLE IF NOT EXISTS content_nodes(version INTEGER NOT NULL REFERENCES content_versions(id),id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('course','section','lesson','chapter')),parent TEXT,position INTEGER NOT NULL,title TEXT NOT NULL,body TEXT,meta TEXT NOT NULL,digest TEXT NOT NULL,PRIMARY KEY(version,id));
CREATE TABLE IF NOT EXISTS content_goals(version INTEGER NOT NULL REFERENCES content_versions(id),id TEXT NOT NULL,title TEXT NOT NULL,meta TEXT NOT NULL,digest TEXT NOT NULL,PRIMARY KEY(version,id));
CREATE TABLE IF NOT EXISTS content_goal_needs(version INTEGER NOT NULL,goal TEXT NOT NULL,needs TEXT NOT NULL,PRIMARY KEY(version,goal,needs),FOREIGN KEY(version,goal) REFERENCES content_goals(version,id),FOREIGN KEY(version,needs) REFERENCES content_goals(version,id));
CREATE TABLE IF NOT EXISTS content_teaches(version INTEGER NOT NULL,node TEXT NOT NULL,goal TEXT NOT NULL,anchor TEXT NOT NULL,PRIMARY KEY(version,node,goal,anchor),FOREIGN KEY(version,node) REFERENCES content_nodes(version,id),FOREIGN KEY(version,goal) REFERENCES content_goals(version,id));
CREATE TABLE IF NOT EXISTS content_questions(version INTEGER NOT NULL REFERENCES content_versions(id),id TEXT NOT NULL,node TEXT NOT NULL,body TEXT NOT NULL,digest TEXT NOT NULL,PRIMARY KEY(version,id),FOREIGN KEY(version,node) REFERENCES content_nodes(version,id));
CREATE TABLE IF NOT EXISTS content_question_goals(version INTEGER NOT NULL,question TEXT NOT NULL,goal TEXT NOT NULL,PRIMARY KEY(version,question,goal),FOREIGN KEY(version,question) REFERENCES content_questions(version,id),FOREIGN KEY(version,goal) REFERENCES content_goals(version,id));
CREATE TABLE IF NOT EXISTS content_exams(version INTEGER NOT NULL REFERENCES content_versions(id),id TEXT NOT NULL,title TEXT NOT NULL,minutes INTEGER NOT NULL,pass INTEGER NOT NULL,position INTEGER NOT NULL,digest TEXT NOT NULL,PRIMARY KEY(version,id));
CREATE TABLE IF NOT EXISTS content_exam_questions(version INTEGER NOT NULL,exam TEXT NOT NULL,id TEXT NOT NULL,position INTEGER NOT NULL,body TEXT NOT NULL,digest TEXT NOT NULL,PRIMARY KEY(version,exam,id),FOREIGN KEY(version,exam) REFERENCES content_exams(version,id));
CREATE TABLE IF NOT EXISTS content_media(version INTEGER NOT NULL REFERENCES content_versions(id),node TEXT NOT NULL,path TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('figure','video')),digest TEXT NOT NULL,PRIMARY KEY(version,node,path),FOREIGN KEY(version,node) REFERENCES content_nodes(version,id));
`);
  for (const t of versioned)
    db.exec(`
CREATE TRIGGER IF NOT EXISTS ${t}_no_update BEFORE UPDATE ON ${t} BEGIN SELECT RAISE(ABORT,'教材の版は書き換えられません。工房で直して登録し直してください（docs/CONTRACT.md I6）'); END;
CREATE TRIGGER IF NOT EXISTS ${t}_no_delete BEFORE DELETE ON ${t} BEGIN SELECT RAISE(ABORT,'教材の版は消せません。番号を引退させるときは、次の版から外して登録し直してください（docs/CONTRACT.md I3・I6）'); END;`);
}

/** 回答の記録を、回答した時の問題の版に結びつける（docs/CONTRACT.md I2）。attempts を作った後に呼ぶ */
export function pinAttempts(db: DatabaseSync) {
  const cols = db
    .prepare("SELECT name FROM pragma_table_info('attempts')")
    .all()
    .map((r) => String(r.name));
  // 以前の記録（版の番号がない回答）はそのまま残し、新しい回答から版を持たせる
  if (!cols.includes("version"))
    db.exec("ALTER TABLE attempts ADD COLUMN version INTEGER");
  if (!cols.includes("digest"))
    db.exec("ALTER TABLE attempts ADD COLUMN digest TEXT");
  db.exec(`
CREATE TRIGGER IF NOT EXISTS attempts_pin_version BEFORE INSERT ON attempts
WHEN NOT EXISTS(SELECT 1 FROM content_questions WHERE version=NEW.version AND id=NEW.question AND digest=NEW.digest)
BEGIN SELECT RAISE(ABORT,'回答には、公開した版の問題（version と digest）が要ります。教材は src/server/content/read.ts の library() から渡してください（docs/CONTRACT.md I2）'); END;`);
}

/** 模試の回答を、回答した時の問題の版に結びつける（docs/CONTRACT.md I2）。exam_answers を作った後に呼ぶ */
export function pinExamAnswers(db: DatabaseSync) {
  db.exec(`
CREATE TRIGGER IF NOT EXISTS exam_answers_pin_version BEFORE INSERT ON exam_answers
WHEN NOT EXISTS(SELECT 1 FROM content_exam_questions WHERE version=NEW.version AND id=NEW.question AND digest=NEW.digest)
BEGIN SELECT RAISE(ABORT,'模試の回答には、公開した版の問題（version と digest）が要ります。問題は src/server/content/read.ts の library() から渡してください（docs/CONTRACT.md I2）'); END;`);
}
