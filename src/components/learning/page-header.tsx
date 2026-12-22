import * as React from "react";
import { cn } from "@/lib/utils";

/** 画面の見出し。eyebrow は「どの教科書の・どこ」、actions は右（スマホでは下）に並ぶ。 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-4 md:flex-row md:items-end md:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="text-sm font-bold text-primary">{eyebrow}</p>}
        <h1 className="text-2xl font-bold text-balance break-words md:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  );
}
