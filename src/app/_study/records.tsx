"use client";
import * as React from "react";
import { CalendarDays, Flame, History, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/learning/page-header";
import { StatGrid, StatTile } from "@/components/learning/stat-tile";
import { Heatmap } from "@/components/learning/heatmap";
import { EmptyState } from "@/components/learning/empty-state";
import {
  date,
  go,
  KIND_LABEL,
  minutes,
  MODE_LABEL,
  useCourse,
  useLoad,
  type Records,
} from "./api";
import { Wait } from "./shell";

const day = (iso: string) =>
  new Date(iso + "T00:00:00+09:00").toLocaleDateString("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "long",
    day: "numeric",
    weekday: "short",
  });

/** 記録：いつ・何を・どれだけ学んだか。全部の資格を合わせて数える */
export function RecordsScreen() {
  const { courses } = useCourse();
  const r = useLoad<Records>({ type: "records" });
  const title = (id: string) => courses.find((c) => c.id === id)?.title ?? id;
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="記録"
        description="学んだ時間は、操作していた間だけを数えています（離れていた時間は入りません）。"
      />
      <Wait data={r.data} error={r.error} retry={r.retry}>
        {({ owner, time, exams }) => {
          const days = time.heatmap.map((d) => ({
            date: d.date,
            minutes: minutes(d.seconds),
          }));
          const total = days.reduce((s, d) => s + d.minutes, 0);
          return (
            <>
              <StatGrid>
                <StatTile
                  label="今日"
                  icon={<Timer aria-hidden />}
                  value={minutes(time.today)}
                  unit="分"
                  tone="primary"
                />
                <StatTile
                  label="連続"
                  icon={<Flame aria-hidden />}
                  value={time.streak}
                  unit="日"
                  tone="accent"
                />
                <StatTile
                  label="今月"
                  icon={<CalendarDays aria-hidden />}
                  value={time.month}
                  unit="日"
                />
                <StatTile
                  label="12週の合計"
                  value={Math.round((total / 60) * 10) / 10}
                  unit="時間"
                />
              </StatGrid>
              {owner && (
                <Button asChild variant="secondary" className="self-start">
                  <a href="/admin">工房の管理（動画・教材の確認）</a>
                </Button>
              )}
              <Card>
                <CardHeader>
                  <CardTitle>学習の暦</CardTitle>
                  <CardDescription>
                    色が濃い日ほど長く学んでいます。
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Heatmap days={days} />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>いつ・何を（直近14日）</CardTitle>
                </CardHeader>
                <CardContent>
                  {time.log.length ? (
                    <ul className="divide-y divide-line">
                      {time.log.map((l) => (
                        <li
                          key={l.date + l.course + l.kind + (l.ref ?? "")}
                          className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3"
                        >
                          <span className="w-28 shrink-0 text-sm">
                            {day(l.date)}
                          </span>
                          <Badge
                            tone={l.kind === "mock" ? "accent" : "primary"}
                          >
                            {KIND_LABEL[l.kind]}
                          </Badge>
                          <span className="min-w-0 flex-1 text-sm break-words">
                            {title(l.course)}
                            {l.ref ? (
                              <span className="text-ink-muted">・{l.ref}</span>
                            ) : null}
                          </span>
                          <span className="shrink-0 font-bold tabular-nums">
                            {Math.max(1, minutes(l.seconds))}分
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState
                      icon={<History />}
                      title="まだ記録がありません"
                      description="教科書を読む・問題を解く・模試を受けると、ここに残ります。"
                      action={
                        <Button onClick={() => go("")}>今日やることへ</Button>
                      }
                    />
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>受けた模試（90日）</CardTitle>
                </CardHeader>
                <CardContent>
                  {exams.length ? (
                    <ul className="divide-y divide-line">
                      {exams.map((e) => (
                        <li key={e.session}>
                          <a
                            href={`#exam-result/${e.session}`}
                            className="flex min-h-tap flex-wrap items-center gap-x-3 gap-y-1 py-2 text-ink no-underline"
                          >
                            <span className="w-28 shrink-0 text-sm">
                              {date(e.at)}
                            </span>
                            <span className="min-w-0 flex-1 text-sm break-words">
                              {e.title}
                              <span className="text-ink-muted">
                                ・{MODE_LABEL[e.mode]}
                              </span>
                            </span>
                            <span className="shrink-0 font-bold tabular-nums">
                              {e.percent}%（{e.correct}/{e.total}）
                            </span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-ink-muted">
                      まだ受けていません。試験の画面から始められます。
                    </p>
                  )}
                </CardContent>
              </Card>
            </>
          );
        }}
      </Wait>
    </div>
  );
}
