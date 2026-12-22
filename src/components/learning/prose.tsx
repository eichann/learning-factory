import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * 教材の本文（Markdown を描いた結果）を包む。見出し・番号付きの列挙・表・引用の見た目をここで決める。
 * 表と長い URL は中で折り返すか横に動かし、ページをはみ出させない。
 */
export function Prose({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "max-w-content min-w-0 text-base leading-loose break-words text-ink",
        "[&_h1]:mb-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:leading-snug md:[&_h1]:text-3xl",
        "[&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:border-b [&_h2]:border-line [&_h2]:pb-1 [&_h2]:text-xl [&_h2]:font-bold",
        "[&_h3]:mt-8 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-bold",
        "[&_p]:mt-4 [&_strong]:text-on-primary-soft",
        "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
        "[&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:mt-1 [&_li::marker]:text-primary",
        "[&_blockquote]:mt-4 [&_blockquote]:border-l-4 [&_blockquote]:border-line-strong [&_blockquote]:pl-4 [&_blockquote]:font-serif",
        "[&_:not(pre)>code]:rounded-sm [&_:not(pre)>code]:bg-surface-muted [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-sm",
        "[&_table]:mt-4 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:text-sm [&_td]:border [&_td]:border-line [&_td]:p-2 [&_th]:border [&_th]:border-line [&_th]:bg-surface-muted [&_th]:p-2",
        "[&_img]:h-auto [&_img]:max-w-full",
        className,
      )}
      {...props}
    />
  );
}
