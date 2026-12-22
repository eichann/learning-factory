import * as React from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

export const clock = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

/** 残り時間。5分を切ると黄、1分を切ると赤。読み上げは1分ごとにしか変わらない文にする。 */
export function TimerChip({ seconds, className }: { seconds: number; className?: string }) {
  const state = seconds <= 60 ? "critical" : seconds <= 300 ? "warn" : "normal";
  return (
    <span
      role="timer"
      data-state={state}
      aria-label={`残り${Math.ceil(seconds / 60)}分`}
      className={cn(
        "inline-flex min-h-tap items-center gap-1.5 rounded-full px-3 font-bold tabular-nums [&_svg]:size-4",
        state === "normal" && "bg-surface-muted text-ink",
        state === "warn" && "bg-accent-soft text-on-accent-soft",
        state === "critical" && "bg-danger-soft text-on-danger-soft",
        className,
      )}
    >
      <Clock aria-hidden />
      <span aria-hidden>{clock(seconds)}</span>
    </span>
  );
}
