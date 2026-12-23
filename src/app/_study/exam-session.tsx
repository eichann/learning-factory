"use client";
import * as React from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  LayoutGrid,
  RotateCcw,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { InlineConfirm } from "@/components/ui/inline-confirm";
import { Explanation } from "@/components/learning/explanation";
import { ResultBadge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { LETTERS, OptionButton } from "@/components/learning/option-button";
import { QuestionNav } from "@/components/learning/question-nav";
import { TimerChip } from "@/components/learning/timer-chip";
import { Prose } from "@/components/learning/prose";
import { Callout } from "@/components/learning/callout";
import {
  go,
  Locked,
  message,
  MODE_LABEL,
  post,
  useStudyClock,
  type ExamView,
} from "./api";
import { Loading, Trouble } from "./shell";

type Q = ExamView["questions"][number];

/** 模試を解く画面。1問ずつ。答えは選んだ瞬間に保存し、失敗したら選んだまま「もう一度保存」を出す */
export function ExamSession({ session }: { session: string }) {
  const toast = useToast();
  const [v, setView] = React.useState<ExamView>();
  const [error, fail] = React.useState("");
  const [index, setIndex] = React.useState(0);
  const [sheet, setSheet] = React.useState(false);
  const [unsaved, setUnsaved] = React.useState<Set<string>>(new Set());
  const [left, setLeft] = React.useState<number | null>(null);
  const deadline = React.useRef(0);
  const sync = React.useCallback((next: ExamView) => {
    if (next.finished) {
      go(`exam-result/${next.session}`);
      return;
    }
    setView(next);
    if (next.remaining !== null) {
      deadline.current = Date.now() + next.remaining;
      setLeft(Math.ceil(next.remaining / 1000));
    }
  }, []);
  const load = React.useCallback(() => {
    fail("");
    post<ExamView>({ type: "examView", session }).then(sync, (e) =>
      e instanceof Locked ? location.reload() : fail(message(e)),
    );
  }, [session, sync]);
  React.useEffect(load, [load]);
  useStudyClock("mock", v?.book, v?.exam.id);

  // 残り時間はサーバーの値から数える。0になったらサーバーに聞き直す（時間切れで終わる）
  const real = v?.mode === "real";
  React.useEffect(() => {
    if (!real) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setLeft(s);
      if (s <= 0) {
        clearInterval(t);
        toast({
          title: "時間になりました",
          description: "答えた分で採点します。",
          tone: "neutral",
        });
        post<{ session: string }>({ type: "examFinish", session }).then(
          () => go(`exam-result/${session}`),
          () => load(),
        );
      }
    }, 1000);
    return () => clearInterval(t);
  }, [real, session, load, toast]);

  if (error && !v) return <Trouble message={error} retry={load} />;
  if (!v) return <Loading />;
  const qs = v.questions;
  const q = qs[Math.min(index, qs.length - 1)];
  const total = qs.length;
  const unanswered = qs.filter((x) => !x.choice).length;
  const flagged = qs.filter((x) => x.flagged).length;

  const save = (target: Q, choice: string, flag: boolean) => {
    // 先に画面へ出す（選んだまま保つ）
    setView(
      (cur) =>
        cur && {
          ...cur,
          questions: cur.questions.map((x) =>
            x.id === target.id ? { ...x, choice, flagged: flag } : x,
          ),
        },
    );
    post<ExamView>({
      type: "examAnswer",
      answer: {
        id: crypto.randomUUID(),
        session,
        question: target.id,
        choice,
        flagged: flag,
      },
    }).then(
      (next) => {
        setUnsaved((s) => {
          const n = new Set(s);
          n.delete(target.id);
          return n;
        });
        sync(next);
      },
      (e) => {
        if (e instanceof Locked) return location.reload();
        setUnsaved((s) => new Set(s).add(target.id));
        toast({
          title: "答えを保存できませんでした",
          description: message(e),
          tone: "danger",
        });
        if (/終わ|時間/.test(message(e))) load();
      },
    );
  };
  const finish = () =>
    post({ type: "examFinish", session }).then(
      () => go(`exam-result/${session}`),
      (e) =>
        toast({
          title: "採点できませんでした",
          description: message(e),
          tone: "danger",
        }),
    );
  const submit = (
    <InlineConfirm
      variant="primary"
      className="w-full"
      question={
        unanswered || flagged
          ? `未回答${unanswered}問・見直し${flagged}問があります。採点しますか？`
          : "すべて答えました。採点しますか？"
      }
      confirmLabel="採点する"
      onConfirm={finish}
    >
      解き終えて採点する
    </InlineConfirm>
  );
  const pos = qs.indexOf(q);
  const locked = v.mode !== "real" && !!q.check;
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex max-w-content items-center gap-2 px-4 py-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="中断して試験の一覧へ"
            onClick={() => go("exams")}
          >
            <X aria-hidden />
          </Button>
          <p className="min-w-0 flex-1 truncate text-sm">
            <span className="font-bold">
              {pos + 1} / {total}
            </span>
            <span className="text-ink-muted">　{MODE_LABEL[v.mode]}</span>
            <span className="sr-only">。{v.exam.title}</span>
          </p>
          {left !== null && <TimerChip seconds={left} />}
          <Sheet
            open={sheet}
            onOpenChange={setSheet}
            title="問題の一覧"
            description={`未回答 ${unanswered}問・見直し ${flagged}問`}
            trigger={
              <Button variant="secondary" size="sm">
                <LayoutGrid aria-hidden />
                一覧
              </Button>
            }
            footer={submit}
          >
            <QuestionNav
              items={qs.map((x, i) => ({
                number: i + 1,
                answered: !!x.choice,
                flagged: x.flagged,
              }))}
              current={pos + 1}
              onSelect={(n) => {
                setIndex(n - 1);
                setSheet(false);
                window.scrollTo(0, 0);
              }}
            />
          </Sheet>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-content flex-1 flex-col gap-5 px-4 pt-6 pb-32">
        <p className="text-sm font-bold text-primary">
          問{q.number}・{q.area}
        </p>
        <Prose className="text-lg [&>p:first-child]:mt-0">
          <Markdown remarkPlugins={[remarkGfm]}>{q.prompt}</Markdown>
        </Prose>
        {q.figure && (
          <Callout
            kind="note"
            title={`図は問題冊子の ${q.figure.page} ページを見てください`}
          >
            <p>{q.figure.note}</p>
          </Callout>
        )}
        <fieldset className="flex flex-col gap-2" disabled={locked}>
          <legend className="sr-only">選択肢</legend>
          {q.options.map((o, i) => (
            <OptionButton
              key={o.id}
              name={`q-${q.id}`}
              value={o.id}
              letter={/^[ア-ン]$/.test(o.id) ? o.id : LETTERS[i]}
              checked={q.choice === o.id}
              disabled={locked}
              result={
                q.check
                  ? o.id === q.check.correct
                    ? "correct"
                    : o.id === q.choice && !q.check.ok
                      ? "wrong"
                      : undefined
                  : undefined
              }
              onChange={(c) => save(q, c, q.flagged)}
            >
              {o.text}
            </OptionButton>
          ))}
        </fieldset>
        {unsaved.has(q.id) && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-md bg-danger-soft p-3 text-on-danger-soft"
          >
            <p className="min-w-0 flex-1 text-sm font-bold">
              この答えはまだ保存されていません。
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => save(q, q.choice, q.flagged)}
            >
              <RotateCcw aria-hidden />
              もう一度保存
            </Button>
          </div>
        )}
        {q.check && (
          <div
            role="status"
            className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4"
          >
            <ResultBadge correct={q.check.ok} className="text-sm" />
            {!q.check.ok && (
              <p className="font-bold">正解は「{q.check.correct}」です。</p>
            )}
            <p className="text-sm text-ink-muted">分野：{q.check.topic}</p>
            <Explanation
              options={q.options}
              correct={q.check.correct}
              chosen={q.choice}
              explanation={q.check.explanation}
              cite={q.check.cite}
            />
          </div>
        )}
        <Button
          variant="ghost"
          aria-pressed={q.flagged}
          className="self-start aria-pressed:bg-accent-soft aria-pressed:text-on-accent-soft"
          onClick={() => save(q, q.choice, !q.flagged)}
        >
          <Flag aria-hidden className={q.flagged ? "fill-current" : ""} />
          {q.flagged ? "見直しの旗を外す" : "あとで見直す"}
        </Button>
        {pos === total - 1 && <div className="mt-4">{submit}</div>}
      </main>
      <nav
        aria-label="問題の移動"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid max-w-content grid-cols-2 gap-3 px-4 py-2">
          <Button
            variant="secondary"
            disabled={pos <= 0}
            onClick={() => {
              setIndex(pos - 1);
              window.scrollTo(0, 0);
            }}
          >
            <ChevronLeft aria-hidden />
            前へ
          </Button>
          {pos < total - 1 ? (
            <Button
              onClick={() => {
                setIndex(pos + 1);
                window.scrollTo(0, 0);
              }}
            >
              次へ
              <ChevronRight aria-hidden />
            </Button>
          ) : (
            <Button onClick={() => setSheet(true)}>見直して採点</Button>
          )}
        </div>
      </nav>
    </div>
  );
}
