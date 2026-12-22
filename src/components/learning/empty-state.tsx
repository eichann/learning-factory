import * as React from "react";
import { cn } from "@/lib/utils";

/** 中身がまだないとき。何がないかと、次に何をすればよいかを必ず言う。 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-lg border border-dashed border-line-strong bg-surface px-6 py-10 text-center",
        className,
      )}
    >
      {icon && (
        <div aria-hidden className="grid size-12 place-items-center rounded-full bg-primary-soft text-on-primary-soft [&_svg]:size-6">
          {icon}
        </div>
      )}
      <p className="text-lg font-bold">{title}</p>
      {description && <p className="max-w-prose text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-2 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}
