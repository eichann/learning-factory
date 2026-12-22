"use client";
import * as React from "react";
import { Progress as P } from "radix-ui";
import { cn } from "@/lib/utils";

/** 進み具合の棒。label は読み上げ用（見た目に出す文字は呼ぶ側で）。 */
export function Progress({
  value,
  max = 100,
  label,
  tone = "primary",
  className,
}: {
  value: number;
  max?: number;
  label: string;
  tone?: "primary" | "accent" | "danger";
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const fill = { primary: "bg-primary", accent: "bg-accent", danger: "bg-danger" }[tone];
  return (
    <P.Root
      data-slot="progress"
      value={value}
      max={max}
      aria-label={label}
      className={cn("relative h-2 w-full overflow-hidden rounded-full bg-surface-muted ring-1 ring-line ring-inset", className)}
    >
      <P.Indicator
        className={cn("h-full rounded-full transition-transform", fill)}
        style={{ transform: `translateX(-${100 - pct}%)` }}
      />
    </P.Root>
  );
}
