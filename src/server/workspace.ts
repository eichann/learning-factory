import { z } from "zod";
import { unlinkSync } from "node:fs";
import { verify, Notice } from "../domain/question";
import { card, type Database } from "./database";
import { claude, generation, transcription, type Agent } from "./claude";
import { original, render } from "./pdf";
import { request, digest, allow, type Preview, type Approved } from "./consent";
const turn = z.object({
  thread: z.uuid(),
  question: z.string(),
  reply: z.string(),
  model: z.string(),
  refs: z.string(),
  at: z.number(),
});
const page = z.object({ page: z.int(), text: z.string(), state: z.string() });
const job = z.object({
  id: z.uuid(),
  status: z.string(),
  info: z.string(),
  kind: z.string(),
});
export function workspace(data: Database, agent: Agent = claude) {
  const { db, books, transaction, insert } = data;
  db.exec(`CREATE TABLE IF NOT EXISTS turns(thread TEXT,book TEXT REFERENCES books ON DELETE CASCADE,question TEXT,reply TEXT,model TEXT,refs TEXT,at INTEGER);
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,book TEXT REFERENCES books ON DELETE CASCADE,kind TEXT,digest TEXT,status TEXT,info TEXT);
UPDATE jobs SET status='unknown',info='前回の処理が中断されました。送信結果は不明です。' WHERE status='running';`);
  const running = new Map<
    string,
    { abort: AbortController; partial: string }
  >();
  const history = (id: string) =>
    turn
      .array()
      .parse(
        db.prepare("SELECT * FROM turns WHERE book=? ORDER BY rowid").all(id),
      );
  const pages = (id: string) =>
    page
      .array()
      .parse(
        db.prepare("SELECT * FROM pages WHERE book=? ORDER BY page").all(id),
      );
  function read(id: string) {
    const last = job
      .optional()
      .parse(
        db
          .prepare(
            "SELECT * FROM jobs WHERE book=? ORDER BY rowid DESC LIMIT 1",
          )
          .get(id),
      );
    return {
      pages: pages(id),
      pending: card
        .array()
        .parse(
          db
            .prepare("SELECT * FROM cards WHERE book=? AND status='pending'")
            .all(id),
        ),
      turns: history(id),
      last,
      partial: running.get(id)?.partial,
    };
  }
  function position(id: string, n: number) {
    if (!books().some((b) => b.id === id && n >= 1 && n <= b.count))
      throw new Notice("ページが範囲外です。");
    db.prepare("UPDATE books SET position=?,updated=? WHERE id=?").run(
      n,
      Date.now(),
      id,
    );
  }
  async function prepare(id: string, input: unknown): Promise<Preview> {
    const r = request.parse(input);
    const b = books().find((b) => b.id === id);
    if (
      !b ||
      new Set(r.numbers).size !== r.numbers.length ||
      r.numbers.some((n) => n > b.count)
    )
      throw new Notice("ページ範囲を確認してください。");
    const saved = pages(id);
    const selected = r.numbers.map((page) => ({
      page,
      text: saved.find((p) => p.page === page)?.text || "",
    }));
    const images: string[] = [];
    if (r.kind === "extract") {
      const path = original(data, id);
      for (const p of selected) {
        if (p.text)
          throw new Notice("抽出済みのページを選択から外してください。");
        images.push((await render(path, p.page)).toString("base64"));
      }
    } else if (selected.some((p) => !p.text.trim()))
      throw new Notice("文字のないページや未抽出ページを外してください。");
    if (r.kind === "chat" && !r.message.trim())
      throw new Notice("質問を入力してください。");
    return {
      ...r,
      id,
      pages: selected,
      images,
      destination: "Anthropic / Claude Agent SDK",
      history:
        r.kind === "chat"
          ? history(id)
              .filter((t) => t.thread === r.thread)
              .slice(-6)
              .map(({ question, reply }) => ({ question, reply }))
          : [],
      message: r.kind === "chat" ? r.message : "",
    };
  }
  function commit(input: Approved, value: unknown) {
    const { kind, id, model, numbers } = input;
    if (kind === "extract") {
      const { pages } = transcription.parse(value);
      if (
        pages.length !== numbers.length ||
        pages.some((p, i) => p.page !== numbers[i])
      )
        throw new Notice("ページ番号の不一致で抽出を保留しました。");
      for (const p of pages)
        db.prepare("INSERT OR REPLACE INTO pages VALUES(?,?,?,?)").run(
          id,
          p.page,
          p.text.trim(),
          p.text.trim() ? "ok" : "empty",
        );
      return pages.some((p) => !p.text.trim())
        ? "文字なしのページがあります。"
        : "抽出しました。原本と照合してください。";
    }
    if (kind === "generate") {
      const drafts = generation.parse(value).questions;
      if (drafts.length > 5) throw new Notice("問題数が上限を超えました。");
      let count = 0;
      for (const d of drafts) {
        let q;
        try {
          q = verify(d, input.pages);
        } catch {
          continue;
        }
        insert(id, q, "Claude / " + model);
        count++;
      }
      return (
        count +
        " 問を確認できます。検証で除外 " +
        (drafts.length - count) +
        " 問"
      );
    }
    db.prepare("INSERT INTO turns VALUES(?,?,?,?,?,?,?)").run(
      input.thread || crypto.randomUUID(),
      id,
      input.message,
      z.string().trim().min(1).parse(value),
      model,
      numbers.join(", "),
      Date.now(),
    );
    return "回答しました。";
  }
  function launch(input: Approved, token: string) {
    const { id, kind } = input;
    if (
      running.has(id) ||
      db.prepare("SELECT id FROM jobs WHERE id=?").get(token)
    )
      return;
    const key = digest(input);
    if (
      kind !== "chat" &&
      db
        .prepare("SELECT id FROM jobs WHERE digest=? AND status='done'")
        .get(key)
    )
      throw new Notice(
        "同じ範囲は処理済みです。保存済みの内容を利用してください。",
      );
    db.prepare("INSERT INTO jobs VALUES(?,?,?,?,'running','')").run(
      token,
      id,
      kind,
      key,
    );
    const state = { abort: new AbortController(), partial: "" };
    running.set(id, state);
    const timer = setTimeout(() => state.abort.abort(), 180000);
    const finish = (status: string, info: string) =>
      db
        .prepare("UPDATE jobs SET status=?,info=? WHERE id=?")
        .run(status, info, token);
    void agent(input, state.abort, (s) => {
      state.partial += s;
    })
      .then((value) => {
        if (state.abort.signal.aborted) throw new Notice("停止しました。");
        transaction(() => finish("done", commit(input, value)));
      })
      .catch((e) =>
        finish(
          "unknown",
          state.abort.signal.aborted
            ? "停止しました。送信済みの可能性があります。"
            : e instanceof Notice
              ? e.message
              : "Claudeの応答を確認できません。送信結果は不明です。",
        ),
      )
      .finally(() => {
        clearTimeout(timer);
        running.delete(id);
      });
  }
  async function confirm(
    id: string,
    input: unknown,
    proof: string,
    token: string,
  ) {
    if (db.prepare("SELECT id FROM jobs WHERE id=?").get(token)) return;
    launch(allow(await prepare(id, input), proof), token);
  }
  function remove(id: string) {
    if (running.has(id))
      throw new Notice("処理が終了してから削除してください。");
    const path = original(data, id);
    transaction(() => {
      db.prepare("DELETE FROM sessions WHERE mode=?").run(id);
      db.prepare("DELETE FROM books WHERE id=?").run(id);
      unlinkSync(path);
    });
  }
  function decide(id: string, q: string, accept: boolean) {
    db.prepare(
      "UPDATE cards SET status=? WHERE book=? AND id=? AND status='pending'",
    ).run(accept ? "accepted" : "excluded", id, q);
  }
  return {
    read,
    position,
    prepare,
    confirm,
    decide,
    remove,
    stop: (id: string) => running.get(id)?.abort.abort(),
  };
}
