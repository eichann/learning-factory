"use client";
// 工房の管理：確認待ち・動画の各工程・FB と手当て。入れるのは持ち主だけ（/api/review が止める）
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/learning/page-header";
import type { feedbackLog, progress } from "../../server/review";
import { post } from "../review/api";

type Admin = {
  videos: ReturnType<typeof progress>;
  feedback: ReturnType<typeof feedbackLog>;
};
const review = (name: string, gate: number) =>
  `/review?video=${encodeURIComponent(name)}&gate=${gate}`;

export default function AdminPage() {
  const [data, setData] = useState<Admin | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    post<Admin>({ type: "admin" }).then(setData, (e: Error) =>
      setError(e.message),
    );
  }, []);
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-4 md:p-8">
      <PageHeader
        eyebrow="工房の管理"
        title="確認と FB"
        actions={
          <Button asChild variant="secondary">
            <a href="/">学習にもどる</a>
          </Button>
        }
      />
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p className="text-ink-muted">読み込んでいます。</p>}
      {data && <Body {...data} />}
    </main>
  );
}

function Body({ videos, feedback }: Admin) {
  const waiting = videos.filter((v) => v.waiting !== null);
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>あなたの確認待ち</CardTitle>
        </CardHeader>
        <CardContent>
          {waiting.length === 0 && (
            <p className="text-ink-muted">今はありません。</p>
          )}
          <ul className="flex flex-col gap-4">
            {waiting.map((v) => (
              <li key={v.name} className="flex flex-col gap-2">
                <p className="font-bold">{v.title}</p>
                <Button asChild block>
                  <a href={review(v.name, v.waiting!)}>
                    {v.gates.find((g) => g.gate === v.waiting)?.name}を見る
                  </a>
                </Button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>動画</CardTitle>
          <CardDescription>
            工程を押すと、その画面を開いて FB を書けます。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-6">
            {videos.map((v) => (
              <li key={v.name}>
                <p className="font-bold">{v.title}</p>
                {v.trouble && <p className="mt-1 text-danger">{v.trouble}</p>}
                <ul className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
                  {v.gates.map((g) => (
                    <li key={g.gate}>
                      <a
                        href={review(v.name, g.gate)}
                        className="flex h-full flex-col items-start gap-2 rounded-md border border-line p-3"
                      >
                        <span className="text-sm">{g.name}</span>
                        <Badge
                          tone={
                            v.waiting === g.gate
                              ? "accent"
                              : g.answered
                                ? "success"
                                : "neutral"
                          }
                        >
                          {v.waiting === g.gate
                            ? "確認待ち"
                            : g.answered
                              ? "FB 済み"
                              : g.made
                                ? "見られます"
                                : "まだ"}
                        </Badge>
                      </a>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>FB と、直したこと</CardTitle>
          <CardDescription>
            記録 {feedback.total} 件
            {feedback.broken > 0 &&
              `（ほかに読めない行が ${feedback.broken} 行）`}
            。
            {feedback.repeated.length
              ? `同じ種類がまた出たもの：${feedback.repeated.map((r) => `${r.kind}（${r.n}回）`).join("、")}`
              : "同じ種類がまた出たものはありません。"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-line">
            {feedback.items.map((f, i) => (
              <li key={i}>
                <details className="py-3">
                  <summary className="cursor-pointer font-bold">
                    {f.kind}
                  </summary>
                  <p className="mt-2 text-sm text-ink-muted">
                    {f.date}・{f.work}・{f.gate}・
                    {f.by === "owner" ? "あなた" : "AI"}の指摘
                  </p>
                  <p className="mt-1 text-sm break-words">{f.fix}</p>
                </details>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
