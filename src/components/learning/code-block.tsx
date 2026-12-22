import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * コードの囲み。長い行は囲みの中だけで横に動かし、ページ全体ははみ出さない。
 * キーボードでも横に動かせるよう tabIndex を付ける。
 */
export function CodeBlock({
  code,
  language,
  title,
  className,
}: {
  code: string;
  language?: string;
  title?: string;
  className?: string;
}) {
  const label = title ?? (language ? `${language} のコード` : "コード");
  return (
    <figure className={cn("my-4 max-w-full min-w-0 overflow-hidden rounded-md bg-code-bg text-code-ink", className)}>
      {(title || language) && (
        <figcaption className="flex justify-between gap-2 border-b border-line-strong px-4 py-2 text-xs">
          <span className="truncate font-bold">{title}</span>
          {language && <span className="font-mono">{language}</span>}
        </figcaption>
      )}
      <pre tabIndex={0} aria-label={label} className="overflow-x-auto p-4 font-mono text-sm leading-relaxed">
        <code>{code.replace(/\n$/, "")}</code>
      </pre>
    </figure>
  );
}
