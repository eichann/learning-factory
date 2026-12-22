import { z } from "zod";
import { database } from "./database";
import { answerInput, schedule, ordered, type Answer } from "../domain/review";
import { Notice } from "../domain/question";
const queue = z.array(
  z.object({
    id: z.string(),
    slot: z.uuid(),
    retry: z.boolean(),
    previous: z.string(),
  }),
);
const session = z.object({
  mode: z.string(),
  queue: z.string().transform((s) => queue.parse(JSON.parse(s))),
  pos: z.int(),
});
const result = z.object({
  choice: z.string(),
  correct: z.int().transform(Boolean),
  stage: z.int(),
  due: z.number(),
  confidence: z.string(),
  seen: z.int(),
});
export function openStore(root: string) {
  const data = database(root);
  const { db, transaction, books, cards } = data;
  function home(now: number) {
    const all = cards();
    return {
      resumeReview: !!active("review"),
      due: all.filter((q) => q.due && q.due <= now).length,
      next: all.filter((q) => q.due > now).sort((a, b) => a.due - b.due)[0]
        ?.due,
      books: books().map((b) => {
        const available = all.filter((q) => q.book === b.id);
        const unseen = available.filter((q) => !q.last);
        const items = Array.from(
          new Set(available.map((q) => q.item)),
          (item) => {
            const related = available.filter((q) => q.item === item);
            const seen = related.filter((q) => q.last).length;
            return {
              goal: related[0].body.goal,
              seen,
              unseen: related.length - seen,
            };
          },
        );
        return {
          ...b,
          resume: !!active(b.id),
          unseen: unseen.length,
          items,
          goals: items.filter((i) => !i.seen).length,
          seen: available.length - unseen.length,
        };
      }),
    };
  }
  function save(s: z.infer<typeof session>, now: number) {
    db.prepare("INSERT OR REPLACE INTO sessions VALUES(?,?,?,?)").run(
      s.mode,
      JSON.stringify(s.queue),
      s.pos,
      now,
    );
  }
  function active(mode?: string) {
    const row = mode
      ? db.prepare("SELECT * FROM sessions WHERE mode=?").get(mode)
      : db
          .prepare(
            "SELECT * FROM sessions ORDER BY updated DESC,rowid DESC LIMIT 1",
          )
          .get();
    if (!row) return;
    const s = session.parse(row);
    const all = cards();
    while (s.pos < s.queue.length) {
      const entry = s.queue[s.pos];
      const q = all.find((q) => q.id === entry.id);
      if (q && (q.last === entry.previous || q.last === entry.slot))
        return { s, q, entry };
      s.pos++;
    }
  }
  function current(mode?: string) {
    const a = active(mode);
    if (!a) return null;
    const { s, q, entry } = a;
    const { prompt, choices, format } = q.body;
    const row = db
      .prepare("SELECT * FROM answers WHERE slot=?")
      .get(entry.slot);
    return {
      mode: s.mode,
      slot: entry.slot,
      index: s.pos + 1,
      total: s.queue.length,
      retry: entry.retry,
      book: q.book,
      model: q.model,
      prompt,
      choices,
      format,
      seen: q.seen === 1,
      result: row ? { ...result.parse(row), ...q.body } : null,
    };
  }
  function start(mode: string, now: number) {
    const existing = active(mode);
    if (existing) {
      if (
        mode !== "review" ||
        existing.entry.retry ||
        existing.q.last !== existing.entry.slot
      )
        return;
      const next = existing.s.queue.slice(existing.s.pos + 1);
      if (
        next.some(
          (e) => e.retry || cards().some((c) => c.id === e.id && c.due <= now),
        )
      )
        return;
    }
    const list =
      mode === "review"
        ? ordered(cards().filter((q) => q.due && q.due <= now))
        : cards().filter((q) => q.book === mode && !q.last);
    if (!list.length) return;
    save(
      {
        mode,
        pos: 0,
        queue: list.map((q) => ({
          id: q.id,
          slot: crypto.randomUUID(),
          retry: false,
          previous: q.last,
        })),
      },
      now,
    );
  }
  function answer(input: Answer, now: number, mode?: string) {
    const v = answerInput.parse(input);
    transaction(() => {
      const a = active(mode);
      if (!a || a.entry.slot !== v.slot || a.q.last === v.slot) return;
      const { q, s, entry } = a;
      if (!q.body.choices.some((c) => c.id === v.choice))
        throw new Notice("選択肢を確認してください。");
      const correct = v.choice === q.body.answer;
      const { stage, due } = schedule(
        q.stage,
        correct,
        v.confidence,
        !!q.seen,
        entry.retry,
        now,
      );
      db.prepare("INSERT INTO answers VALUES(?,?,?,?,?,?,0,0,?,?,?,?,?,0)").run(
        v.slot,
        q.id,
        now,
        v.choice,
        +correct,
        v.confidence,
        q.seen,
        v.elapsed,
        v.device,
        stage,
        due,
      );
      db.prepare(
        "UPDATE cards SET stage=?,due=?,last=?,priority=?,seen=0 WHERE id=?",
      ).run(stage, due, v.slot, +(!correct && v.confidence === "自力"), q.id);
      if (!entry.retry && (!correct || v.confidence === "わからない"))
        s.queue.splice(s.pos + 2, 0, {
          id: q.id,
          slot: crypto.randomUUID(),
          previous: v.slot,
          retry: true,
        });
      save(s, now);
    });
  }
  function viewed(mode: string, slot: string) {
    const a = active(mode);
    if (a && a.entry.slot === slot && a.q.last === slot)
      db.prepare("UPDATE answers SET source=1 WHERE slot=?").run(slot);
  }
  function advance(mode: string, slot: string, exclude: boolean, now: number) {
    transaction(() => {
      const a = active(mode);
      if (!a || a.entry.slot !== slot) return;
      if (exclude)
        db.prepare("UPDATE cards SET status='excluded' WHERE id=?").run(a.q.id);
      else if (a.q.last !== slot) return;
      a.s.pos++;
      save(a.s, now);
    });
  }
  return {
    data,
    viewed,
    start,
    answer,
    current,
    advance,
    home,
    close: () => db.close(),
  };
}
