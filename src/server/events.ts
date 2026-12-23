import { z } from "zod";
import { addLearner, type Database } from "./database";
import type { LearnerId } from "../domain/values";
import { Notice } from "../domain/question";
import {
  MAX_SECONDS,
  studyKind,
  dailyHeatmap,
  monthlyStudyDays,
  streakDays,
  studyLog,
  studyTime,
} from "../domain/time";
import { published } from "./content/read";

// 学習時間の記録（study_events）に書く唯一のファイル。記録は足すだけ（docs/CONTRACT.md I1）。
export const eventInput = z.object({
  id: z.uuid(),
  kind: studyKind,
  course: z.string().regex(/^[a-z0-9-]{1,64}$/),
  ref: z
    .string()
    .regex(/^[a-z0-9-]{1,64}$/)
    .optional(),
  seconds: z.int().positive(),
  device: z.enum(["pc", "mobile"]),
});
export type EventInput = z.infer<typeof eventInput>;

export function openEvents(d: Database) {
  const { db } = d;
  db.exec(`
CREATE TABLE IF NOT EXISTS study_events(id TEXT PRIMARY KEY,at INTEGER NOT NULL,seconds INTEGER NOT NULL CHECK(seconds BETWEEN 1 AND ${MAX_SECONDS}),kind TEXT NOT NULL,course TEXT NOT NULL,ref TEXT,version INTEGER NOT NULL REFERENCES content_versions(id),device TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS study_events_no_update BEFORE UPDATE ON study_events BEGIN SELECT RAISE(ABORT,'学習時間の記録は書き換えられません。新しい記録を足してください（docs/CONTRACT.md I1）'); END;
CREATE TRIGGER IF NOT EXISTS study_events_no_delete BEFORE DELETE ON study_events BEGIN SELECT RAISE(ABORT,'学習時間の記録は消せません（docs/CONTRACT.md I1）'); END;
`);
  addLearner(d, "study_events");
  db.exec(
    "CREATE INDEX IF NOT EXISTS study_events_learner_at ON study_events(learner,at)",
  );

  return (me: LearnerId) => {
    /** 1区間を足す。時刻はサーバー、秒は上限で切る、版は公開中の版。同じ id の送り直しは1回だけ */
    function record(input: EventInput, now: number) {
      const v = eventInput.parse(input);
      const course = published(d).find((c) => c.course === v.course);
      if (!course) throw new Notice("教材が見つかりません。");
      db.prepare(
        "INSERT OR IGNORE INTO study_events(id,at,seconds,kind,course,ref,version,device,learner) VALUES(?,?,?,?,?,?,?,?,?)",
      ).run(
        v.id,
        now,
        Math.min(v.seconds, MAX_SECONDS),
        v.kind,
        v.course,
        v.ref ?? null,
        course.version,
        v.device,
        me,
      );
    }

    /** 学習時間のまとめ。保存せず、記録から毎回計算する（契約 I9 と同じ考え） */
    function summary(now: number, course?: string, days = 84) {
      const events = db
        .prepare(
          "SELECT at,seconds,kind,course,ref FROM study_events WHERE learner=? AND at>=? AND (? IS NULL OR course=?) ORDER BY at",
        )
        .all(me, now - (days + 40) * 86400000, course ?? null, course ?? null)
        .map((r) => ({
          at: Number(r.at),
          seconds: Number(r.seconds),
          kind: studyKind.parse(r.kind),
          course: String(r.course),
          ref: r.ref === null ? null : String(r.ref),
        }));
      const start = now - ((now + 9 * 3600000) % 86400000);
      return {
        today: studyTime(events, { from: start, to: now + 1 }),
        streak: streakDays(events, now),
        month: monthlyStudyDays(events, now),
        heatmap: dailyHeatmap(events, now, days),
        // 「いつ・何を」の記録（直近14日）
        log: studyLog(events.filter((e) => e.at >= now - 14 * 86400000)).slice(
          0,
          60,
        ),
      };
    }
    return { record, summary };
  };
}
