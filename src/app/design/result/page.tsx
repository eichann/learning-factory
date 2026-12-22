"use client";
import { ArrowRight, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/learning/page-header";
import { MockShell } from "../shell";
import { areas, exam, wrong } from "../mock";

const correct = areas.reduce((s, a) => s + a.correct, 0);
const total = areas.reduce((s, a) => s + a.total, 0);
const percent = Math.round((correct / total) * 100);
const passed = percent >= exam.passPercent;
const sorted = [...areas].sort((a, b) => a.correct / a.total - b.correct / b.total);

export default function ResultPattern() {
  return (
    <MockShell current="result">
      <div className="flex flex-col gap-8">
        <PageHeader eyebrow={exam.title} title="模試の結果" description="12月23日・38分で解答" />

        <Card className="gap-5">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
            <p className="flex items-baseline gap-1">
              <span className="text-3xl font-bold tabular-nums md:text-4xl">{percent}</span>
              <span className="font-bold">点</span>
              <span className="sr-only">（100点満点）</span>
            </p>
            <Badge tone={passed ? "success" : "danger"} className="mb-2 text-sm">
              {passed ? "合格ラインを超えました" : "合格ラインまであと" + (exam.passPercent - percent) + "点"}
            </Badge>
          </div>
          <div>
            <div className="relative">
              <Progress value={percent} label={`得点 ${percent}点`} tone={passed ? "primary" : "danger"} className="h-3" />
              <span aria-hidden className="absolute -top-1 h-5 w-0.5 bg-ink" style={{ left: `${exam.passPercent}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-xs text-ink-muted">
              <span>{correct} / {total}問 正解</span>
              <span>合格ライン {exam.passPercent}点</span>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button size="lg"><RotateCcw aria-hidden />間違えた{wrong.length}問だけ解き直す</Button>
            <Button size="lg" variant="secondary">ホームへ</Button>
          </div>
        </Card>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>分野ごと（弱い順）</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-4">
                {sorted.map((a) => {
                  const p = Math.round((a.correct / a.total) * 100);
                  const weak = p < exam.passPercent;
                  return (
                    <li key={a.name} className="flex flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 font-bold break-words">{a.name}</span>
                        <span className="shrink-0 tabular-nums">{a.correct}/{a.total}（{p}%）</span>
                      </div>
                      <Progress value={p} label={`${a.name} ${p}%`} tone={weak ? "danger" : "primary"} />
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>間違えた問題</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-line">
                {wrong.map((w) => (
                  <li key={w.number}>
                    <a href="#" className="flex min-h-tap items-center gap-3 py-3 text-ink no-underline hover:bg-surface-muted">
                      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-danger-soft text-sm font-bold text-on-danger-soft tabular-nums">
                        {w.number}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold break-words">{w.topic}</span>
                        <span className="text-sm text-ink-muted">{w.area}</span>
                      </span>
                      <ArrowRight aria-hidden className="size-5 shrink-0 text-ink-muted" />
                    </a>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </MockShell>
  );
}
