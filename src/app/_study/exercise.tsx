"use client";
import * as React from "react";
import type { Attempt } from "../../domain/goal";
import { Button } from "@/components/ui/button";
import { Badge, ResultBadge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { OptionButton, LETTERS } from "@/components/learning/option-button";
import { PageHeader } from "@/components/learning/page-header";
import { EmptyState } from "@/components/learning/empty-state";
import {
  date,
  device,
  go,
  Locked,
  message,
  post,
  useCourse,
  useLoad,
  useStudyClock,
  type Answered,
  type Next,
} from "./api";
import { Loading, Trouble, Wait } from "./shell";

type Mode = Attempt["mode"];
const NAME = { diagnosis: "診断", review: "復習", fix: "確認" } as const;

function Explain({ r }: { r: Answered }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="font-bold">あなたの答え</dt>
        <dd>
          {r.chosen}（{r.confidence}）
        </dd>
        {!r.correct && (
          <>
            <dt className="font-bold">正解</dt>
            <dd>{r.answer}</dd>
          </>
        )}
      </dl>
      {r.why && <p>{r.why}</p>}
      <p>{r.reason}</p>
      <blockquote className="border-l-4 border-line-strong pl-4">
        <p>{r.quote}</p>
        <cite className="text-xs text-ink-muted not-italic">
          教科書より。根拠は{r.cite}
        </cite>
      </blockquote>
    </div>
  );
}

/** 診断・復習・弱点の確認。1問ずつ、自信と一緒に答える */
export function Exercise({
  mode,
  book: fixed,
  goal,
}: {
  mode: Mode;
  book?: string;
  goal?: string;
}) {
  const { book: current } = useCourse();
  const book = fixed ?? current;
  const [q, setQ] = React.useState<Next | null>();
  const [result, judge] = React.useState<Answered>();
  const [choice, pick] = React.useState("");
  const [open, reveal] = React.useState(false);
  const [error, fail] = React.useState("");
  const [busy, wait] = React.useState(false);
  const attempt = React.useRef({ id: "", started: 0 });
  const again = React.useRef(() => {});
  useStudyClock("quiz", q?.book ?? book);
  const run = React.useCallback(async (work: () => Promise<void>) => {
    again.current = () => run(work);
    wait(true);
    fail("");
    try {
      await work();
    } catch (e) {
      if (e instanceof Locked) location.reload();
      else fail(message(e));
    } finally {
      wait(false);
    }
  }, []);
  const load = React.useCallback(
    () =>
      run(async () => {
        const next = await post<Next | null>({
          type: "next",
          mode,
          goal,
          book,
        });
        attempt.current = { id: crypto.randomUUID(), started: Date.now() };
        judge(undefined);
        pick("");
        reveal(mode === "diagnosis" || next?.question.format === "○×");
        setQ(next);
        window.scrollTo(0, 0);
        if (!next && mode === "diagnosis") go("result");
      }),
    [run, mode, goal, book],
  );
  React.useEffect(() => {
    load();
  }, [load]);
  const submit = (confidence: Attempt["confidence"]) => {
    if (!q) return;
    // 弱点は、読み始めてからの時間も学習時間に入れる
    const from =
      (mode === "fix" && Number(sessionStorage.getItem("reading:" + goal))) ||
      attempt.current.started;
    const answer = {
      id: attempt.current.id,
      mode,
      book: q.book,
      question: q.question.id,
      choice,
      confidence,
      elapsed: Math.max(0, Date.now() - from),
      device: device(),
    };
    run(async () => {
      const r = await post<Answered>({ type: "answer", answer });
      if (mode === "fix") sessionStorage.removeItem("reading:" + goal);
      if (mode === "diagnosis") await load();
      else judge(r);
    });
  };
  const report = () =>
    q &&
    run(async () => {
      await post({ type: "report", book: q.book, question: q.question.id });
      await load();
    });
  const trouble = error && (
    <Trouble message={error} retry={() => again.current()} />
  );
  if (q === undefined) return trouble || <Loading />;
  if (!q)
    return (
      <EmptyState
        title={mode === "review" ? "復習はここまでです" : "確かめ終わりました"}
        description="答えは保存しました。"
        action={<Button onClick={() => go("")}>今日やることへ</Button>}
      />
    );
  return (
    <article className="flex flex-col gap-5">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone="primary" className="text-sm">
          {NAME[mode]}
          {mode === "diagnosis"
            ? ` ${Math.max(1, q.total - q.left + 1)} / ${q.total}`
            : mode === "review"
              ? ` 残り${q.left}問`
              : ""}
        </Badge>
        <span className="text-ink-muted">{q.question.origin}の問題</span>
      </p>
      <h1 className="text-lg font-bold break-words">{q.question.prompt}</h1>
      {trouble}
      {result ? (
        <Card role="status">
          <CardHeader>
            <ResultBadge correct={result.correct} className="text-sm" />
            <CardTitle>
              {result.correct
                ? result.weak
                  ? "合っていました。勘だったので、もう一度確かめます"
                  : "正解です"
                : "ここは取り違えやすいところです"}
            </CardTitle>
          </CardHeader>
          <Explain r={result} />
          <p className="text-sm font-bold">
            {result.weak
              ? "弱点として残しました。読み直すと、別の問題で確かめられます。"
              : `次は${date(result.due)}に、違う聞き方で確かめます。`}
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            {result.weak ? (
              <>
                <Button onClick={() => go(`read/${q.book}/${q.goal.id}`)}>
                  教科書で確かめる
                </Button>
                {mode === "review" && (
                  <Button variant="secondary" onClick={load}>
                    先に復習を続ける
                  </Button>
                )}
              </>
            ) : (
              <Button onClick={mode === "review" ? load : () => go("")}>
                {mode === "review" ? "次へ" : "今日やることへ"}
              </Button>
            )}
          </div>
        </Card>
      ) : !open ? (
        <Button size="lg" block onClick={() => reveal(true)}>
          頭の中で答えたら、選択肢を開く
        </Button>
      ) : (
        <fieldset disabled={busy} className="flex flex-col gap-2">
          <legend className="sr-only">選択肢</legend>
          {q.question.choices.map((c, i) => (
            <OptionButton
              key={c.id}
              name={`q-${q.question.id}`}
              value={c.id}
              letter={LETTERS[i]}
              checked={choice === c.id}
              onChange={pick}
            >
              {c.label}
            </OptionButton>
          ))}
          {choice && (
            <div className="mt-3 flex flex-col gap-2 rounded-md bg-surface-muted p-4">
              <p className="text-sm font-bold">
                {mode === "diagnosis"
                  ? "どのくらい自信がありますか？ 解説は最後にまとめて出ます。"
                  : "どのくらい自信がありますか？ 選ぶと答え合わせをします。"}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(["自信あり", "迷った", "勘"] as const).map((c) => (
                  <Button key={c} variant="secondary" onClick={() => submit(c)}>
                    {c}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </fieldset>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <Button variant="ghost" onClick={() => go("")}>
          中断する
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={report}>
          問題がおかしいので外す
        </Button>
      </div>
    </article>
  );
}

/** 診断の結果：読み直す項目 */
export function Diagnosed() {
  const { book } = useCourse();
  const r = useLoad<Answered[]>({ type: "result" });
  return (
    <Wait data={r.data} error={r.error} retry={r.retry}>
      {(all) => {
        const data = all.filter((x) => x.book === book);
        const weak = data.filter((x) => x.weak);
        return (
          <div className="flex flex-col gap-6">
            <PageHeader
              title={
                !data.length
                  ? "まだ診断していません"
                  : weak.length
                    ? `読み直すのは${weak.length}項目です`
                    : "読み直す項目はありません"
              }
              description={
                weak.length
                  ? "間違えた項目と、勘で当たった項目だけを読みます。"
                  : data.length
                    ? "期限が来たら、違う聞き方で確かめます。"
                    : "読む前に解くと、読むところを絞れます。"
              }
            />
            <Button
              size="lg"
              onClick={() =>
                go(
                  weak.length
                    ? `read/${weak[0].book}/${weak[0].goal}`
                    : data.length
                      ? ""
                      : "diagnosis",
                )
              }
            >
              {weak.length
                ? "最初の項目を読む"
                : data.length
                  ? "今日やることへ"
                  : "診断を始める"}
            </Button>
            <ul className="flex flex-col gap-3">
              {[...weak, ...data.filter((x) => !x.weak)].map((x) => (
                <li key={x.question}>
                  <Card className="gap-3">
                    <details>
                      <summary className="flex min-h-tap cursor-pointer items-center gap-3">
                        <Badge tone={x.weak ? "danger" : "success"}>
                          {x.correct ? (x.weak ? "勘" : "正解") : "間違い"}
                        </Badge>
                        <span className="min-w-0 flex-1 font-bold break-words">
                          {x.prompt}
                        </span>
                      </summary>
                      <div className="pt-3">
                        <Explain r={x} />
                      </div>
                    </details>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        );
      }}
    </Wait>
  );
}
