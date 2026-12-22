"use client";
import * as React from "react";
import { Button, type ButtonProps } from "./button";
import { cn } from "@/lib/utils";

/**
 * その場で確かめるボタン。ブラウザの confirm() は使わない。
 * 1回目の押下で「本当に？」と2つのボタンに変わり、もう一度選ぶと onConfirm。
 */
export function InlineConfirm({
  children,
  question,
  confirmLabel = "はい",
  cancelLabel = "やめる",
  onConfirm,
  variant = "secondary",
  danger,
  className,
}: {
  children: React.ReactNode;
  question: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  variant?: ButtonProps["variant"];
  danger?: boolean;
  className?: string;
}) {
  const [asking, setAsking] = React.useState(false);
  const yes = React.useRef<HTMLButtonElement>(null);
  const first = React.useRef<HTMLButtonElement>(null);
  const was = React.useRef(false);
  React.useEffect(() => {
    if (asking) yes.current?.focus();
    else if (was.current) first.current?.focus();
    was.current = asking;
  }, [asking]);
  if (!asking)
    return (
      <Button ref={first} variant={variant} className={className} onClick={() => setAsking(true)}>
        {children}
      </Button>
    );
  return (
    <div
      role="group"
      aria-label={question}
      className={cn("flex flex-wrap items-center gap-2 rounded-md bg-surface-muted p-2", className)}
      onKeyDown={(e) => e.key === "Escape" && setAsking(false)}
    >
      <p className="min-w-0 flex-1 px-2 text-sm font-bold" aria-live="polite">
        {question}
      </p>
      <Button
        ref={yes}
        size="sm"
        variant={danger ? "danger" : "primary"}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
        {cancelLabel}
      </Button>
    </div>
  );
}
