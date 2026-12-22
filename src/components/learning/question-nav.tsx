import * as React from "react";
import { Flag } from "lucide-react";
import { cn } from "@/lib/utils";

export type NavItem = { number: number; answered: boolean; flagged: boolean };

/** 問題の一覧（番号の格子）。今の問題・答えた・見直しの旗、の3つを色と形の両方で示す。 */
export function QuestionNav({
  items,
  current,
  onSelect,
  className,
}: {
  items: NavItem[];
  current: number;
  onSelect?: (n: number) => void;
  className?: string;
}) {
  const answered = items.filter((i) => i.answered).length;
  const flagged = items.filter((i) => i.flagged).length;
  return (
    <nav aria-label="問題の一覧" className={cn("min-w-0", className)}>
      <p className="mb-3 text-sm text-ink-muted">
        答えた {answered} / {items.length}問 ・ 見直し {flagged}問
      </p>
      <ol className="grid grid-cols-[repeat(auto-fill,minmax(var(--spacing-tap),1fr))] gap-2">
        {items.map((i) => {
          const now = i.number === current;
          return (
            <li key={i.number}>
              <button
                type="button"
                aria-current={now ? "step" : undefined}
                aria-label={`問${i.number}、${i.answered ? "答えた" : "未回答"}${i.flagged ? "、見直しの旗あり" : ""}`}
                onClick={() => onSelect?.(i.number)}
                className={cn(
                  "relative grid min-h-tap w-full place-items-center rounded-md border text-sm font-bold tabular-nums transition-colors",
                  i.answered
                    ? "border-primary bg-primary-soft text-on-primary-soft"
                    : "border-dashed border-line-strong bg-surface text-ink-muted",
                  now && "border-solid bg-primary text-on-primary ring-2 ring-primary ring-offset-2 ring-offset-surface",
                )}
              >
                {i.number}
                {i.flagged && (
                  <Flag aria-hidden className="absolute -top-1.5 -right-1.5 size-4 rounded-full bg-accent fill-on-accent p-0.5 text-on-accent" />
                )}
              </button>
            </li>
          );
        })}
      </ol>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted" aria-hidden>
        <li className="flex items-center gap-1">
          <i className="size-3 rounded-sm border border-primary bg-primary-soft" />
          答えた
        </li>
        <li className="flex items-center gap-1">
          <i className="size-3 rounded-sm border border-dashed border-line-strong" />
          未回答
        </li>
        <li className="flex items-center gap-1">
          <Flag className="size-3 text-on-accent-soft" />
          見直し
        </li>
      </ul>
    </nav>
  );
}
