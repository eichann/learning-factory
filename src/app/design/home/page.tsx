"use client";
import { ArrowRight, CalendarDays, Flame, PlayCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MasteryBadge, type Mastery } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { StatGrid, StatTile } from "@/components/learning/stat-tile";
import { Heatmap } from "@/components/learning/heatmap";
import { MockShell } from "../shell";
import { days } from "../mock";

const plan: { title: string; kind: string; minutes: number; stage: Mastery }[] = [
  { title: "SQL インジェクションの原因を説明できる", kind: "復習 3問", minutes: 6, stage: "weak" },
  { title: "プレースホルダで直せる", kind: "復習 2問", minutes: 4, stage: "review" },
  { title: "第4章 XSS を読む", kind: "本文・図", minutes: 15, stage: "untested" },
];

export default function Home() {
  return (
    <MockShell current="home">
      <div className="flex flex-col gap-8">
        <div>
          <p className="text-sm text-ink-muted">12月23日（水）</p>
          <h1 className="text-2xl font-bold md:text-3xl">おかえりなさい。今日は25分の予定です</h1>
        </div>

        <section aria-labelledby="next-h" className="rounded-xl bg-primary-soft p-5 text-on-primary-soft md:p-8">
          <p className="text-sm font-bold">次にやること</p>
          <h2 id="next-h" className="mt-1 text-xl font-bold text-ink md:text-2xl">弱点の「SQL インジェクションの原因」を3問</h2>
          <p className="mt-1 text-sm">きのう間違えた問題です。6分ほど。</p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <Button size="lg"><RotateCcw aria-hidden />復習をはじめる</Button>
            <Button size="lg" variant="secondary"><PlayCircle aria-hidden />先に動画を見る（3分）</Button>
          </div>
        </section>

        <StatGrid>
          <StatTile label="連続" value={12} unit="日" icon={<Flame aria-hidden />} tone="accent" hint="あと1日で自己最長に並ぶ" />
          <StatTile label="今週" value="3.5" unit="時間" hint="目標 5時間" />
          <StatTile label="定着" value={18} unit="/ 105" tone="primary" hint="できることの数" />
          <StatTile label="試験まで" value={56} unit="日" icon={<CalendarDays aria-hidden />} />
        </StatGrid>

        <div className="grid gap-6 md:grid-cols-5">
          <Card className="md:col-span-3">
            <CardHeader><CardTitle>今日の予定</CardTitle></CardHeader>
            <CardContent>
              <ul className="divide-y divide-line">
                {plan.map((p) => (
                  <li key={p.title}>
                    <a href="#" className="flex min-h-tap items-center gap-3 py-3 text-ink no-underline hover:bg-surface-muted">
                      <MasteryBadge stage={p.stage} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold break-words">{p.title}</span>
                        <span className="text-sm text-ink-muted">{p.kind}・{p.minutes}分</span>
                      </span>
                      <ArrowRight aria-hidden className="size-5 shrink-0 text-ink-muted" />
                    </a>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle>学習の暦</CardTitle>
              <p className="text-sm text-ink-muted">過去12週・84日のうち 58日</p>
            </CardHeader>
            <CardContent><Heatmap days={days} /></CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle>情報処理安全確保支援士</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2">
            <div className="flex justify-between text-sm"><span>できること</span><span className="font-bold tabular-nums">18 / 105</span></div>
            <Progress value={18} max={105} label="できること 105のうち18" />
          </CardContent>
        </Card>
      </div>
    </MockShell>
  );
}
