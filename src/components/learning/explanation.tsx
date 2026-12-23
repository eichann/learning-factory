import * as React from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** 印で正誤を出しているので、本文の頭の「正解です。」「誤りです。」は繰り返さない */
const withoutVerdict = (why: string) =>
  why.replace(/^(正解|誤り|正しい|誤った記述)です[。、]\s*/, "") || why;

type Option = { id: string; text: string };
type Explained = {
  point: string;
  options: { id: string; why: string }[];
  source: string;
};

/**
 * 問題の解説。要点 → 選択肢ごとの「なぜ」→ 根拠。
 * 正解と自分の答えは、色だけでなく印と言葉でも分かるようにする。
 */
export function Explanation({
  options,
  correct,
  chosen,
  explanation,
  cite,
  className,
}: {
  options: Option[];
  correct: string;
  chosen: string;
  explanation: Explained | null;
  cite: string;
  className?: string;
}) {
  if (!explanation)
    return (
      <p className={cn("text-sm text-ink-muted", className)}>
        この問題の解説はまだありません。出典：{cite}
      </p>
    );
  return (
    <section
      aria-label="解説"
      className={cn("flex flex-col gap-3 text-sm", className)}
    >
      <div>
        <h3 className="font-bold">要点</h3>
        <p className="mt-1">{explanation.point}</p>
      </div>
      <div>
        <h3 className="font-bold">選択肢ごとのなぜ</h3>
        <ul className="mt-2 flex flex-col gap-2">
          {explanation.options.map((o) => {
            const ok = o.id === correct;
            const mine = o.id === chosen;
            const text = options.find((x) => x.id === o.id)?.text ?? "";
            return (
              <li
                key={o.id}
                className={cn(
                  "flex gap-3 rounded-md border p-3",
                  ok
                    ? "border-success bg-success-soft"
                    : mine
                      ? "border-danger bg-danger-soft"
                      : "border-line",
                )}
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-sm border border-line bg-surface font-bold">
                  {o.id}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 font-bold">
                    {ok ? (
                      <span className="inline-flex items-center gap-1">
                        <Check aria-hidden className="size-4" />
                        正解
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <X aria-hidden className="size-4" />
                        誤り
                      </span>
                    )}
                    {mine && <span>（あなたの答え）</span>}
                  </p>
                  <p className="mt-1 line-clamp-2 text-ink-muted">{text}</p>
                  <p className="mt-1">{withoutVerdict(o.why)}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="text-ink-muted">
        根拠：{explanation.source}／出典：{cite}
      </p>
    </section>
  );
}
