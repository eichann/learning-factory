import * as React from "react";
import { Info, Lightbulb, TriangleAlert, OctagonAlert } from "lucide-react";
import { cn } from "@/lib/utils";

const KIND = {
  note: { icon: Info, label: "メモ", cls: "border-info-soft bg-info-soft text-on-info-soft" },
  tip: { icon: Lightbulb, label: "コツ", cls: "border-primary-soft bg-primary-soft text-on-primary-soft" },
  warn: { icon: TriangleAlert, label: "注意", cls: "border-accent bg-accent-soft text-on-accent-soft" },
  danger: { icon: OctagonAlert, label: "危険", cls: "border-danger bg-danger-soft text-on-danger-soft" },
} as const;

/** 本文の中の囲み。種類は印と言葉でも分かる。 */
export function Callout({
  kind = "note",
  title,
  children,
  className,
}: {
  kind?: keyof typeof KIND;
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const k = KIND[kind];
  const Icon = k.icon;
  return (
    <aside className={cn("flex gap-3 rounded-md border-l-4 p-4", k.cls, className)}>
      <Icon aria-hidden className="mt-1 size-5 shrink-0" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-bold">{title ?? k.label}</p>
        <div className="mt-1 [&_p+p]:mt-2">{children}</div>
      </div>
    </aside>
  );
}
