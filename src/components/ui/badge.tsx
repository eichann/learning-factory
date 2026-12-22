import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-bold whitespace-nowrap [&_svg]:size-3.5",
  {
    variants: {
      tone: {
        neutral: "bg-surface-muted text-ink-muted ring-1 ring-line ring-inset",
        primary: "bg-primary-soft text-on-primary-soft",
        accent: "bg-accent-soft text-on-accent-soft",
        success: "bg-success-soft text-on-success-soft",
        danger: "bg-danger-soft text-on-danger-soft",
        info: "bg-info-soft text-on-info-soft",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export function Badge({ className, tone, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ tone }), className)} {...props} />;
}

/** 習熟の段階。名前と色の対応はここだけで決める。 */
export const MASTERY = {
  untested: { label: "未診断", tone: "neutral" },
  weak: { label: "弱点", tone: "danger" },
  review: { label: "復習中", tone: "accent" },
  solid: { label: "定着", tone: "success" },
} as const;
export type Mastery = keyof typeof MASTERY;
/** 並べる順（弱い→強い） */
export const MASTERY_ORDER = ["untested", "weak", "review", "solid"] as const satisfies readonly Mastery[];

export function MasteryBadge({ stage, className }: { stage: Mastery; className?: string }) {
  const m = MASTERY[stage];
  return (
    <Badge tone={m.tone} className={className} data-stage={stage}>
      {m.label}
    </Badge>
  );
}

/** 正誤。色だけに頼らず、印と言葉も付ける。 */
export function ResultBadge({ correct, className }: { correct: boolean; className?: string }) {
  return (
    <Badge tone={correct ? "success" : "danger"} className={className}>
      {correct ? <Check aria-hidden /> : <X aria-hidden />}
      {correct ? "正解" : "不正解"}
    </Badge>
  );
}
