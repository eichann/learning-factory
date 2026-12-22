import * as React from "react";
import { cn } from "@/lib/utils";

/** 数字ひとつ。値と単位を分け、読み上げでは「ラベル 値単位」の順に読む。 */
export function StatTile({
  label,
  value,
  unit,
  hint,
  icon,
  tone = "neutral",
  className,
}: {
  label: string;
  value: React.ReactNode;
  unit?: string;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "neutral" | "primary" | "accent";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-lg border p-4",
        tone === "neutral" && "border-line bg-surface",
        tone === "primary" && "border-transparent bg-primary-soft text-on-primary-soft",
        tone === "accent" && "border-transparent bg-accent-soft text-on-accent-soft",
        className,
      )}
    >
      <dt className="flex items-center gap-1.5 text-sm font-bold [&_svg]:size-4">
        {icon}
        {label}
      </dt>
      <dd className="flex items-baseline gap-1">
        <span className="text-3xl font-bold tabular-nums">{value}</span>
        {unit && <span className="text-sm font-bold">{unit}</span>}
      </dd>
      {hint && <dd className={cn("text-xs", tone === "neutral" && "text-ink-muted")}>{hint}</dd>}
    </div>
  );
}
/** StatTile を並べる入れ物（dl）。スマホで2列、広い画面で4列。 */
export function StatGrid({ className, ...props }: React.ComponentProps<"dl">) {
  return <dl className={cn("grid grid-cols-2 gap-3 md:grid-cols-4", className)} {...props} />;
}
