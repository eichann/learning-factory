"use client";
import * as React from "react";
import {
  BarChart3,
  BookOpen,
  House,
  ListChecks,
  RotateCcw,
} from "lucide-react";
import { AppShell } from "@/components/learning/app-shell";
import { Button } from "@/components/ui/button";
import { useCourse } from "./api";

export type Place = "home" | "book" | "exams" | "records" | "other";

/** 学習画面の外枠。上（スマホは下）のナビ：ホーム／教科書／試験／記録。右上で資格を切り替える */
export function StudyShell({
  place,
  children,
}: {
  place: Place;
  children: React.ReactNode;
}) {
  const { book, courses, choose } = useCourse();
  return (
    <AppShell
      brand={
        <a href="#" className="text-ink no-underline">
          Learning Factory
        </a>
      }
      right={
        courses.length > 1 ? (
          <label className="flex items-center gap-2 text-sm font-bold">
            <span className="sr-only">学ぶ資格</span>
            <select
              value={book}
              onChange={(e) => choose(e.target.value)}
              className="min-h-tap max-w-44 truncate rounded-md border border-line-strong bg-surface px-2 font-bold text-ink"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
        ) : null
      }
      nav={[
        {
          href: "#",
          label: "ホーム",
          icon: <House aria-hidden />,
          current: place === "home",
        },
        {
          href: "#book",
          label: "教科書",
          icon: <BookOpen aria-hidden />,
          current: place === "book",
        },
        {
          href: "#exams",
          label: "試験",
          icon: <ListChecks aria-hidden />,
          current: place === "exams",
        },
        {
          href: "#records",
          label: "記録",
          icon: <BarChart3 aria-hidden />,
          current: place === "records",
        },
      ]}
    >
      {children}
    </AppShell>
  );
}

export function Loading() {
  return (
    <p role="status" className="py-10 text-center text-ink-muted">
      読み込み中…
    </p>
  );
}
export function Trouble({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-md border-l-4 border-danger bg-danger-soft p-4 text-on-danger-soft"
    >
      <p className="font-bold">{message}</p>
      {retry && (
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          onClick={retry}
        >
          <RotateCcw aria-hidden />
          もう一度試す
        </Button>
      )}
    </div>
  );
}
/** 読み込み中・失敗・中身、のどれかを出す */
export function Wait<T>({
  data,
  error,
  retry,
  children,
}: {
  data: T | undefined;
  error: string;
  retry: () => void;
  children: (d: T) => React.ReactNode;
}) {
  if (error) return <Trouble message={error} retry={retry} />;
  if (data === undefined) return <Loading />;
  return <>{children(data)}</>;
}
