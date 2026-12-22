"use client";
import * as React from "react";
import { Clock, ListChecks, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { InlineConfirm } from "@/components/ui/inline-confirm";
import { PageHeader } from "@/components/learning/page-header";
import { EmptyState } from "@/components/learning/empty-state";
import {
  date,
  device,
  go,
  message,
  MODE_LABEL,
  post,
  useCourse,
  useLoad,
  type ExamList,
} from "./api";
import { Trouble, Wait } from "./shell";

export function ExamsScreen() {
  const { book, courses } = useCourse();
  const list = useLoad<ExamList>({ type: "exams", book }, [book]);
  const [error, fail] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const start = (exam: string, mode: "real" | "practice" | "retry") => {
    setBusy(true);
    fail("");
    post<{ session: string }>({
      type: "examStart",
      start: { id: crypto.randomUUID(), book, exam, mode, device: device() },
    }).then(
      (v) => go(`exam-session/${v.session}`),
      (e) => {
        fail(message(e));
        setBusy(false);
      },
    );
  };
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={courses.find((c) => c.id === book)?.title}
        title="試験"
        description="過去問を、本番と同じ時間で解くか、1問ずつ答え合わせしながら解きます。"
      />
      {error && <Trouble message={error} />}
      <Wait data={list.data} error={list.error} retry={list.retry}>
        {(exams) =>
          !exams.length ? (
            <EmptyState
              icon={<ListChecks />}
              title="この資格の試験はまだありません"
              description="教材フォルダの mock/exams.json に過去問の回を足すと、ここに並びます。"
              action={
                <Button variant="secondary" onClick={() => go("book")}>
                  教科書を開く
                </Button>
              }
            />
          ) : (
            <ul className="flex flex-col gap-4">
              {exams.map((e) => {
                const last = e.history[0];
                return (
                  <li key={e.id}>
                    <Card>
                      <CardHeader>
                        <CardTitle>{e.title}</CardTitle>
                        <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          <span>{e.count}問</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock aria-hidden className="size-4" />
                            本番は{e.minutes}分
                          </span>
                          <span>合格ライン {e.passPercent}%</span>
                        </CardDescription>
                      </CardHeader>
                      {last && (
                        <p className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-bold">前回</span>
                          <span className="tabular-nums">
                            {last.percent}%（{last.correct}/{last.total}問）
                          </span>
                          <Badge tone={last.passed ? "success" : "danger"}>
                            {last.passed ? "合格ライン以上" : "合格ライン未満"}
                          </Badge>
                          <span className="text-ink-muted">
                            {date(last.at)}・{MODE_LABEL[last.mode]}
                          </span>
                        </p>
                      )}
                      <CardFooter className="flex-col items-stretch sm:flex-row sm:items-center">
                        {e.open ? (
                          <Button
                            size="lg"
                            disabled={busy}
                            onClick={() =>
                              go(`exam-session/${e.open!.session}`)
                            }
                          >
                            <Play aria-hidden />
                            続きから（{MODE_LABEL[e.open.mode]}・
                            {e.open.answered}/{e.open.total}問）
                          </Button>
                        ) : (
                          <>
                            <InlineConfirm
                              variant="primary"
                              question={`${e.minutes}分を計ります。途中で閉じても時間は進みます。始めますか？`}
                              confirmLabel="始める"
                              onConfirm={() => start(e.id, "real")}
                            >
                              <Clock aria-hidden />
                              本番で受ける
                            </InlineConfirm>
                            <Button
                              variant="secondary"
                              disabled={busy}
                              onClick={() => start(e.id, "practice")}
                            >
                              練習で解く
                            </Button>
                          </>
                        )}
                        {e.wrong > 0 && !e.open && (
                          <Button
                            variant="secondary"
                            disabled={busy}
                            onClick={() => start(e.id, "retry")}
                          >
                            <RotateCcw aria-hidden />
                            間違えた問題だけ（{e.wrong}問）
                          </Button>
                        )}
                      </CardFooter>
                      {e.history.length > 0 && (
                        <details className="text-sm">
                          <summary className="flex min-h-tap cursor-pointer items-center font-bold text-primary">
                            これまでの結果（{e.history.length}回）
                          </summary>
                          <ul className="divide-y divide-line">
                            {e.history.map((x) => (
                              <li key={x.session}>
                                <a
                                  href={`#exam-result/${x.session}`}
                                  className="flex min-h-tap items-center gap-3 py-2 text-ink no-underline"
                                >
                                  <span className="w-20 shrink-0">
                                    {date(x.at)}
                                  </span>
                                  <span className="w-16 shrink-0 text-ink-muted">
                                    {MODE_LABEL[x.mode]}
                                  </span>
                                  <span className="flex-1 text-right font-bold tabular-nums">
                                    {x.percent}%（{x.correct}/{x.total}）
                                  </span>
                                </a>
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </Card>
                  </li>
                );
              })}
            </ul>
          )
        }
      </Wait>
    </div>
  );
}
