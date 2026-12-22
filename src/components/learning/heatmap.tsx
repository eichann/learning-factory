import * as React from "react";
import { cn } from "@/lib/utils";

export type Day = { date: string; minutes: number };
const LEVEL = ["bg-heat-0", "bg-heat-1", "bg-heat-2", "bg-heat-3", "bg-heat-4"] as const;
/** 分 → 5段階。0分は0、15分未満1、30分未満2、60分未満3、それ以上4。 */
export const level = (m: number) => (m <= 0 ? 0 : m < 15 ? 1 : m < 30 ? 2 : m < 60 ? 3 : 4);
const fmt = (d: string) =>
  new Date(d + "T00:00:00+09:00").toLocaleDateString("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "long",
    day: "numeric",
    weekday: "short",
  });

/**
 * 学習の暦（12週×7日、5段階）。列が週、行が曜日。days は古い順に84日。
 * どのマスも「日付 分数」を読み上げる。幅は親に合わせて縮み、はみ出さない。
 */
export function Heatmap({ days, className }: { days: Day[]; className?: string }) {
  const total = days.reduce((s, d) => s + d.minutes, 0);
  const active = days.filter((d) => d.minutes > 0).length;
  return (
    <figure className={cn("min-w-0", className)}>
      <div
        role="list"
        aria-label={`過去${Math.ceil(days.length / 7)}週の学習。${active}日、合計${Math.round(total / 60)}時間`}
        className="grid grid-flow-col grid-rows-7 gap-1"
        style={{ gridTemplateColumns: `repeat(${Math.ceil(days.length / 7)}, minmax(0, 1fr))` }}
      >
        {days.map((d) => (
          <span
            role="listitem"
            key={d.date}
            data-level={level(d.minutes)}
            aria-label={`${fmt(d.date)} ${d.minutes > 0 ? d.minutes + "分" : "学習なし"}`}
            title={`${fmt(d.date)} ${d.minutes}分`}
            className={cn("aspect-square rounded-sm", LEVEL[level(d.minutes)])}
          />
        ))}
      </div>
      <figcaption className="mt-2 flex items-center justify-end gap-1 text-xs text-ink-muted" aria-hidden>
        少
        {LEVEL.map((c) => (
          <i key={c} className={cn("size-3 rounded-sm", c)} />
        ))}
        多
      </figcaption>
    </figure>
  );
}
