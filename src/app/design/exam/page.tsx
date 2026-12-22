"use client";
import * as React from "react";
import { ChevronLeft, ChevronRight, Flag, LayoutGrid } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { InlineConfirm } from "@/components/ui/inline-confirm";
import { LETTERS, OptionButton } from "@/components/learning/option-button";
import { QuestionNav } from "@/components/learning/question-nav";
import { TimerChip } from "@/components/learning/timer-chip";
import { Prose } from "@/components/learning/prose";
import { exam } from "../mock";
import { ThemeToggle } from "../theme-toggle";

const TOTAL = 25;

export default function ExamPattern() {
  const q = exam.questions[0];
  const [current, setCurrent] = React.useState(q.number);
  const [answers, setAnswers] = React.useState<Record<number, string>>({ 1: "0", 2: "2" });
  const [flags, setFlags] = React.useState<Set<number>>(new Set([2]));
  const [open, setOpen] = React.useState(false);
  const flagged = flags.has(current);
  const items = Array.from({ length: TOTAL }, (_, i) => ({
    number: i + 1,
    answered: answers[i + 1] !== undefined,
    flagged: flags.has(i + 1),
  }));
  const unanswered = TOTAL - Object.keys(answers).length;
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex max-w-content items-center gap-2 px-4 py-1">
          <p className="min-w-0 flex-1 truncate text-sm">
            <span className="font-bold">問 {current}</span>
            <span className="text-ink-muted"> / {TOTAL}</span>
            <span className="sr-only">。{exam.title}</span>
          </p>
          <TimerChip seconds={1834} />
          <ThemeToggle />
          <Sheet
            open={open}
            onOpenChange={setOpen}
            title="問題の一覧"
            description={`未回答 ${unanswered}問`}
            trigger={<Button variant="secondary" size="sm"><LayoutGrid aria-hidden />一覧</Button>}
            footer={
              <InlineConfirm question={unanswered ? `未回答が${unanswered}問あります。採点しますか？` : "採点しますか？"} variant="primary" className="w-full" onConfirm={() => setOpen(false)}>
                解き終えて採点する
              </InlineConfirm>
            }
          >
            <QuestionNav items={items} current={current} onSelect={(n) => { setCurrent(n); setOpen(false); }} />
          </Sheet>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-content flex-1 flex-col gap-5 px-4 pt-6 pb-32">
        <p className="text-sm font-bold text-primary">{q.area}</p>
        <Prose className="text-lg">
          <p className="!mt-0">{q.body.split("`")[0]}<code>{q.body.split("`")[1]}</code>{q.body.split("`")[2]}</p>
        </Prose>
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">選択肢</legend>
          {q.options.map((o, i) => (
            <OptionButton key={i} name={`q${current}`} value={String(i)} letter={LETTERS[i]}
              checked={answers[current] === String(i)} onChange={(v) => setAnswers((a) => ({ ...a, [current]: v }))}>
              {o}
            </OptionButton>
          ))}
        </fieldset>
        <Button variant="ghost" aria-pressed={flagged} className="self-start aria-pressed:bg-accent-soft aria-pressed:text-on-accent-soft"
          onClick={() => setFlags((f) => { const n = new Set(f); if (n.has(current)) n.delete(current); else n.add(current); return n; })}>
          <Flag aria-hidden className={flagged ? "fill-current" : ""} />
          {flagged ? "見直しの旗を外す" : "あとで見直す"}
        </Button>
      </main>

      <nav aria-label="問題の移動" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-content grid-cols-2 gap-3 px-4 py-2">
          <Button variant="secondary" disabled={current <= 1} onClick={() => setCurrent((c) => c - 1)}><ChevronLeft aria-hidden />前へ</Button>
          {current < TOTAL ? (
            <Button onClick={() => setCurrent((c) => c + 1)}>次へ<ChevronRight aria-hidden /></Button>
          ) : (
            <Button onClick={() => setOpen(true)}>見直して採点</Button>
          )}
        </div>
      </nav>
    </div>
  );
}
