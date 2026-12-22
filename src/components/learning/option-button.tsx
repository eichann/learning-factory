import * as React from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

export const LETTERS = ["ア", "イ", "ウ", "エ", "オ", "カ"] as const;

/**
 * 選択肢ひとつ（中身は本物のラジオボタン。矢印キーで選べる）。
 * result を渡すと採点後の見た目：correct＝正解の選択肢、wrong＝選んだが誤り。色に加えて印と言葉を出す。
 */
export function OptionButton({
  name,
  value,
  letter,
  checked,
  onChange,
  result,
  disabled,
  children,
}: {
  name: string;
  value: string;
  letter: string;
  checked: boolean;
  onChange?: (value: string) => void;
  result?: "correct" | "wrong";
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      data-state={result ?? (checked ? "selected" : "idle")}
      className={cn(
        "group flex min-h-tap w-full min-w-0 cursor-pointer items-start gap-3 rounded-md border bg-surface px-4 py-3 text-base transition-colors",
        "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
        "border-line-strong hover:border-primary",
        "data-[state=selected]:border-primary data-[state=selected]:bg-primary-soft data-[state=selected]:font-bold",
        "data-[state=correct]:border-success data-[state=correct]:bg-success-soft data-[state=correct]:text-on-success-soft",
        "data-[state=wrong]:border-danger data-[state=wrong]:bg-danger-soft data-[state=wrong]:text-on-danger-soft",
        disabled && "pointer-events-none",
      )}
    >
      <input
        type="radio"
        className="sr-only"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange?.(value)}
      />
      <span
        aria-hidden
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full border border-line-strong text-sm font-bold",
          "group-data-[state=selected]:border-primary group-data-[state=selected]:bg-primary group-data-[state=selected]:text-on-primary",
          "group-data-[state=correct]:border-success group-data-[state=correct]:bg-success group-data-[state=correct]:text-surface",
          "group-data-[state=wrong]:border-danger group-data-[state=wrong]:bg-danger group-data-[state=wrong]:text-surface",
        )}
      >
        {letter}
      </span>
      <span className="min-w-0 flex-1 pt-0.5 break-words">
        <span className="sr-only">{letter}、</span>
        {children}
      </span>
      {result && (
        <span className="flex shrink-0 items-center gap-1 pt-0.5 text-sm font-bold [&_svg]:size-4">
          {result === "correct" ? <Check aria-hidden /> : <X aria-hidden />}
          {result === "correct" ? "正解" : "あなたの答え"}
        </span>
      )}
    </label>
  );
}
