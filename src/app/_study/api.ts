"use client";
// 学習画面が共通で使うもの：サーバーとのやりとり、画面の移動、学習時間の記録、表示の形。
import { createContext, useContext, useEffect, useState } from "react";
import type { Study } from "../../server/study";
import type { Exams } from "../../server/exams";
import type { openEvents } from "../../server/events";
import { beat, IDLE_SECONDS, type StudyKind } from "../../domain/time";

export type Home = ReturnType<Study["home"]>;
export type Next = NonNullable<ReturnType<Study["next"]>>;
export type Answered = NonNullable<ReturnType<Study["answer"]>>;
export type Reading = ReturnType<Study["read"]>;
export type ExamList = ReturnType<Exams["list"]>;
export type ExamView = ReturnType<Exams["view"]>;
export type ExamResult = ReturnType<Exams["result"]>;
export type Summary = ReturnType<
  ReturnType<ReturnType<typeof openEvents>>["summary"]
>;
export type Records = {
  owner: boolean;
  time: Summary;
  exams: ReturnType<Exams["finished"]>;
};

export class Locked extends Error {}

export async function post<T>(command: object, secret = ""): Promise<T> {
  let r: Response;
  try {
    r = await fetch("/api/study", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-learning": "1",
        "x-login": encodeURIComponent(secret),
      },
      body: JSON.stringify(command),
    });
  } catch {
    throw Error("接続が途切れました。電波のよい所で、もう一度試してください。");
  }
  if (r.status === 401) throw new Locked();
  const data = await r.json();
  if (!r.ok) throw Error(data.error ?? "うまくいきませんでした。");
  return data;
}
export const message = (e: unknown) =>
  e instanceof Error ? e.message : "うまくいきませんでした。";

export const go = (target: string) => {
  location.hash = target;
};
export const device = () => (innerWidth < 700 ? "mobile" : "pc");

export const date = (ms: number) =>
  new Date(ms).toLocaleDateString("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "long",
    day: "numeric",
    weekday: "short",
  });
export const months = (exam: string, now: number) => {
  const [y, m] = exam.split("-").map(Number),
    d = new Date(now + 9 * 3600000);
  return (y - d.getUTCFullYear()) * 12 + m - 1 - d.getUTCMonth();
};
export const minutes = (seconds: number) => Math.round(seconds / 60);
export const KIND_LABEL: Record<StudyKind, string> = {
  read: "読む",
  video: "動画",
  quiz: "問題",
  mock: "模試",
  tutor: "AI生徒",
};
export const MODE_LABEL = {
  real: "本番",
  practice: "練習",
  retry: "解き直し",
} as const;

/** 学んでいる資格（行政書士・支援士など）。端末に覚え、すべての呼び出しに渡す */
export type Course = { id: string; title: string; exams: number };
export const CourseContext = createContext<{
  book: string;
  courses: Course[];
  choose: (id: string) => void;
}>({ book: "", courses: [], choose: () => {} });
export const useCourse = () => useContext(CourseContext);
export const COURSE_KEY = "lf-course";

/** 画面を開いたときに読み込む。失敗したら理由を出してやり直せる */
export function useLoad<T>(command: object | null, deps: unknown[] = []) {
  const [data, set] = useState<T>();
  const [error, fail] = useState("");
  const [n, reload] = useState(0);
  useEffect(() => {
    if (!command) return;
    let live = true;
    fail("");
    post<T>(command).then(
      (d) => live && set(d),
      (e) => {
        if (e instanceof Locked) location.reload();
        else if (live) fail(message(e));
      },
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, ...deps]);
  return { data, error, retry: () => reload((x) => x + 1), set };
}

/** 学習時間を記録する。操作があった間だけ、1分ごとに送る（数え方は domain/time.ts） */
export function useStudyClock(kind: StudyKind, course?: string, ref?: string) {
  useEffect(() => {
    if (!course) return;
    const t = { lastSent: Date.now(), lastInput: Date.now() };
    const touch = () => (t.lastInput = Date.now());
    const events = ["pointerdown", "keydown", "scroll", "touchstart"];
    events.forEach((e) => addEventListener(e, touch, { passive: true }));
    const send = () => {
      const now = Date.now();
      const playing = [...document.querySelectorAll("video")].some(
        (v) => !v.paused && !v.ended,
      );
      const seconds = beat({ ...t, now, playing });
      t.lastSent = now;
      if (!seconds || document.hidden) return;
      post({
        type: "beat",
        event: {
          id: crypto.randomUUID(),
          kind,
          course,
          ref,
          seconds,
          device: device(),
        },
      }).catch(() => {});
    };
    const timer = setInterval(send, IDLE_SECONDS * 1000);
    return () => {
      send();
      clearInterval(timer);
      events.forEach((e) => removeEventListener(e, touch));
    };
  }, [kind, course, ref]);
}

/** 2つの言葉に、6文字以上の同じ並びがあるか（分野と章の名前を結びつける目安） */
export function related(a: string, b: string, size = 6) {
  for (let i = 0; i + size <= a.length; i++)
    if (b.includes(a.slice(i, i + size))) return true;
  return false;
}
