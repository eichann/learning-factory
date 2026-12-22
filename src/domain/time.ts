import { z } from "zod";

// 学習時間の決まり（techcamp の learning_events に倣う）。記録は足すだけで、時間・連続日数・暦はここで毎回計算する。
// 3つの時間を混ぜない：目安（教材の分数）・実測（ここ）・模試の制限時間。

/** 1回の記録で数える秒の上限。開いたまま離れた時間を数えない */
export const MAX_SECONDS = 120;
/** 最後の操作からこの秒数を過ぎたら、動画の再生中を除き数えない */
export const IDLE_SECONDS = 60;
export const studyKind = z.enum(["read", "video", "quiz", "mock", "tutor"]);
export type StudyKind = z.infer<typeof studyKind>;

/** at：区間の終わり（サーバーの時刻）。seconds：区間の長さ */
export type StudyEvent = { at: number; seconds: number };

const DAY = 86400000,
  JST = 9 * 3600000;
/** 日本時間の日付（YYYY-MM-DD） */
export const jstDate = (ms: number) =>
  new Date(ms + JST).toISOString().slice(0, 10);
const dayStart = (ms: number) => Math.floor((ms + JST) / DAY) * DAY - JST;

/** 区間を重ならない形にまとめる（複数のタブで同じ時間を二重に数えない） */
function merged(events: StudyEvent[]) {
  const spans = events
    .map((e) => {
      const s = Math.min(Math.max(e.seconds, 0), MAX_SECONDS) * 1000;
      return [e.at - s, e.at] as [number, number];
    })
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const [a, b] of spans) {
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** 範囲 [from, to) の学習秒数 */
export function studyTime(
  events: StudyEvent[],
  range: { from: number; to: number },
) {
  let ms = 0;
  for (const [a, b] of merged(events))
    ms += Math.max(0, Math.min(b, range.to) - Math.max(a, range.from));
  return Math.round(ms / 1000);
}

/** 日本時間の日ごとの学習秒数（日をまたぐ区間は分けて数える） */
function perDay(events: StudyEvent[]) {
  const days = new Map<string, number>();
  for (const [a, b] of merged(events))
    for (let d = dayStart(a); d < b; d += DAY) {
      const ms = Math.min(b, d + DAY) - Math.max(a, d);
      const key = jstDate(d);
      days.set(key, (days.get(key) ?? 0) + ms);
    }
  return days;
}

/** 続けて学んだ日数。今日まだ学んでいなければ、昨日から数える */
export function streakDays(events: StudyEvent[], now: number) {
  const days = perDay(events);
  let d = dayStart(now);
  if (!days.has(jstDate(d))) d -= DAY;
  let n = 0;
  while (days.has(jstDate(d))) {
    n++;
    d -= DAY;
  }
  return n;
}

/** 今月（日本時間）に学んだ日数 */
export function monthlyStudyDays(events: StudyEvent[], now: number) {
  const month = jstDate(now).slice(0, 7);
  return [...perDay(events).keys()].filter((k) => k.startsWith(month)).length;
}

/** 今日までの days 日の暦。古い日から順に、日付と学習秒数 */
export function dailyHeatmap(events: StudyEvent[], now: number, days: number) {
  const map = perDay(events);
  const today = dayStart(now);
  return Array.from({ length: days }, (_, i) => {
    const date = jstDate(today - (days - 1 - i) * DAY);
    return { date, seconds: Math.round((map.get(date) ?? 0) / 1000) };
  });
}

/**
 * 画面側の判断：今送る秒数。送らないときは null。
 * 直近 IDLE_SECONDS 秒に操作があるか、動画の再生中だけ数える。
 * 呼んだ側は、送っても送らなくても lastSent を now にする（離れていた時間を後で数えない）。
 */
export function beat(s: {
  now: number;
  lastSent: number;
  lastInput: number;
  playing: boolean;
}) {
  const active = s.playing || s.now - s.lastInput <= IDLE_SECONDS * 1000;
  const seconds = Math.min(
    Math.floor((s.now - s.lastSent) / 1000),
    MAX_SECONDS,
  );
  return active && seconds > 0 ? seconds : null;
}

/**
 * 「いつ・何を・どれだけ」の記録（新しい日から）。日・教材・種類・場所ごとに秒を足す。
 * 重なりの除き方は studyTime と同じにしたいので、区間ごとではなく studyTime で数える。
 */
export function studyLog<
  E extends StudyEvent & {
    kind: StudyKind;
    course: string;
    ref: string | null;
  },
>(events: E[]) {
  const groups = new Map<
    string,
    {
      date: string;
      course: string;
      kind: StudyKind;
      ref: string | null;
      events: E[];
    }
  >();
  for (const e of events) {
    const date = jstDate(e.at - e.seconds * 1000);
    const key = [date, e.course, e.kind, e.ref ?? ""].join("|");
    const g = groups.get(key) ?? {
      date,
      course: e.course,
      kind: e.kind,
      ref: e.ref,
      events: [],
    };
    g.events.push(e);
    groups.set(key, g);
  }
  return [...groups.values()]
    .map(({ events: list, ...g }) => ({
      ...g,
      seconds: studyTime(list, {
        from: Math.min(...list.map((e) => e.at - e.seconds * 1000)),
        to: Math.max(...list.map((e) => e.at)) + 1,
      }),
      last: Math.max(...list.map((e) => e.at)),
    }))
    .toSorted((a, b) => b.last - a.last);
}
