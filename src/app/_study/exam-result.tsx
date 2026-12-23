"use client";
import * as React from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { BookOpen, ListChecks, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/learning/page-header";
import { Prose } from "@/components/learning/prose";
import { Explanation } from "@/components/learning/explanation";
import {
  date,
  device,
  go,
  message,
  MODE_LABEL,
  post,
  related,
  useLoad,
  type ExamResult,
  type Home,
} from "./api";
import { Trouble, Wait } from "./shell";

type Chapter = Home["chapters"][number];
/** 間違えた問題の分野に近い章（名前に6文字以上の同じ並びがある章）。なければ null */
export function chapterFor(
  item: { area: string; topic: string },
  chapters: Chapter[],
) {
  return (
    chapters.find((c) =>
      [item.topic, item.area].some(
        (w) =>
          related(w, c.subject + c.title) || related(c.subject + c.title, w),
      ),
    ) ?? null
  );
}

export function ExamResultScreen({ session }: { session: string }) {
  const r = useLoad<ExamResult>({ type: "examResult", session }, [session]);
  const home = useLoad<Home>(
    r.data ? { type: "home", book: r.data.book } : null,
    [r.data?.book],
  );
  const [error, fail] = React.useState("");
  const retry = (book: string, exam: string) =>
    post<{ session: string }>({
      type: "examStart",
      start: {
        id: crypto.randomUUID(),
        book,
        exam,
        mode: "retry",
        device: device(),
      },
    }).then(
      (v) => go(`exam-session/${v.session}`),
      (e) => fail(message(e)),
    );
  return (
    <Wait data={r.data} error={r.error} retry={r.retry}>
      {(x) => {
        const wrong = x.items.filter((i) => !i.ok);
        const right = x.items.filter((i) => i.ok);
        const chapters = home.data?.chapters ?? [];
        const firstWeak = wrong
          .map((w) => chapterFor(w, chapters))
          .find((c) => c);
        return (
          <div className="flex flex-col gap-8">
            <PageHeader
              eyebrow={`${x.exam.title}・${MODE_LABEL[x.mode]}`}
              title="結果"
              description={`${date(x.at)}・${x.minutes}分で解答`}
            />
            {error && <Trouble message={error} />}
            <Card className="gap-5">
              <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                <p className="flex items-baseline gap-1">
                  <span className="text-4xl font-bold tabular-nums">
                    {x.percent}
                  </span>
                  <span className="font-bold">%</span>
                </p>
                <Badge
                  tone={x.passed ? "success" : "danger"}
                  className="mb-2 text-sm"
                >
                  {x.passed
                    ? "合格ラインを超えました"
                    : `合格ラインまであと${x.exam.passPercent - x.percent}%`}
                </Badge>
              </div>
              <div>
                <div className="relative">
                  <Progress
                    value={x.percent}
                    label={`得点 ${x.percent}%`}
                    tone={x.passed ? "primary" : "danger"}
                    className="h-3"
                  />
                  <span
                    aria-hidden
                    className="absolute -top-1 h-5 w-0.5 bg-ink"
                    style={{ left: `${x.exam.passPercent}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-xs text-ink-muted">
                  <span>
                    {x.correct} / {x.total}問 正解（未回答{" "}
                    {x.total - x.answered}問）
                  </span>
                  <span>合格ライン {x.exam.passPercent}%</span>
                </div>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                {wrong.length > 0 && (
                  <Button size="lg" onClick={() => retry(x.book, x.exam.id)}>
                    <RotateCcw aria-hidden />
                    間違えた{wrong.length}問だけ解き直す
                  </Button>
                )}
                {firstWeak && (
                  <Button
                    size="lg"
                    variant="secondary"
                    onClick={() => go(`read/${firstWeak.book}/${firstWeak.id}`)}
                  >
                    <BookOpen aria-hidden />
                    教科書で学ぶ
                  </Button>
                )}
                <Button
                  size="lg"
                  variant="secondary"
                  onClick={() => go("exams")}
                >
                  <ListChecks aria-hidden />
                  試験の一覧へ
                </Button>
              </div>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>分野ごと（弱い順）</CardTitle>
                <CardDescription>
                  赤い棒の分野から学ぶと、点が上がりやすくなります。
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-4">
                  {x.areas.map((a) => {
                    const p = Math.round((a.correct / a.total) * 100);
                    const weak = p < x.exam.passPercent;
                    return (
                      <li key={a.area} className="flex flex-col gap-1">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="min-w-0 font-bold break-words">
                            {a.area}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {a.correct}/{a.total}（{p}%）
                          </span>
                        </div>
                        <Progress
                          value={p}
                          label={`${a.area} ${p}%`}
                          tone={weak ? "danger" : "primary"}
                        />
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>間違えた問題と解説（{wrong.length}問）</CardTitle>
                <CardDescription>
                  {wrong.length
                    ? "なぜその答えになるのか、ほかの選択肢はどこが違うのかを読んでから、解き直しましょう。"
                    : "全問正解です。"}
                </CardDescription>
              </CardHeader>
              {wrong.length > 0 && (
                <CardContent>
                  <Items items={wrong} chapters={chapters} />
                </CardContent>
              )}
            </Card>
            {right.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>正解した問題の解説（{right.length}問）</CardTitle>
                  <CardDescription>
                    たまたま当たった問題がないか、理由を確かめておきましょう。
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Items items={right} chapters={chapters} />
                </CardContent>
              </Card>
            )}
          </div>
        );
      }}
    </Wait>
  );
}

type Item = ExamResult["items"][number];

/** 問題ごとに開いて、問題文・解説・関係する章を見る */
function Items({ items, chapters }: { items: Item[]; chapters: Chapter[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((w) => {
        const c = chapterFor(w, chapters);
        return (
          <li key={w.id}>
            <details className="group">
              <summary className="flex min-h-tap cursor-pointer items-center gap-3 py-3">
                <span
                  className={
                    w.ok
                      ? "grid size-9 shrink-0 place-items-center rounded-md bg-success-soft text-sm font-bold tabular-nums"
                      : "grid size-9 shrink-0 place-items-center rounded-md bg-danger-soft text-sm font-bold text-on-danger-soft tabular-nums"
                  }
                >
                  {w.number}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block font-bold break-words">
                    {w.prompt.replace(/[*_`#>]/g, "").slice(0, 80)}
                  </span>
                  <span className="text-sm text-ink-muted">
                    {w.area}・{w.topic}
                    {!w.ok && (w.chosen ? `・あなたの答え ${w.chosen}` : "・未回答")}
                    ・正解 {w.correct}
                  </span>
                </span>
              </summary>
              <div className="flex flex-col gap-4 pb-4">
                <Prose className="text-sm [&>p:first-child]:mt-0">
                  <Markdown remarkPlugins={[remarkGfm]}>{w.prompt}</Markdown>
                </Prose>
                <Explanation
                  options={w.options}
                  correct={w.correct}
                  chosen={w.chosen}
                  explanation={w.explanation}
                  cite={w.cite}
                />
                {c ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="self-start"
                    onClick={() => go(`read/${c.book}/${c.id}`)}
                  >
                    <BookOpen aria-hidden />
                    関係する章「{c.title}」を読む
                  </Button>
                ) : (
                  <p className="text-sm text-ink-muted">
                    この分野の教材はまだありません。
                  </p>
                )}
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
