"use client";
import * as React from "react";
import { BookOpen, Flame, Inbox, ListChecks, Target, Timer } from "lucide-react";
import tokens from "../../../design/tokens.json";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, MasteryBadge, MASTERY, ResultBadge, type Mastery } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet } from "@/components/ui/sheet";
import { InlineConfirm } from "@/components/ui/inline-confirm";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/learning/page-header";
import { StatGrid, StatTile } from "@/components/learning/stat-tile";
import { Heatmap } from "@/components/learning/heatmap";
import { LETTERS, OptionButton } from "@/components/learning/option-button";
import { QuestionNav } from "@/components/learning/question-nav";
import { TimerChip } from "@/components/learning/timer-chip";
import { EmptyState } from "@/components/learning/empty-state";
import { CodeBlock } from "@/components/learning/code-block";
import { Callout } from "@/components/learning/callout";
import { Prose } from "@/components/learning/prose";
import { ThemeToggle } from "./theme-toggle";
import { days, exam } from "./mock";

const semantic = Object.keys(tokens.semantic.light).filter((k) => !k.startsWith("$"));
const nav = Array.from({ length: 25 }, (_, i) => ({
  number: i + 1,
  answered: i < 9 || i === 13,
  flagged: i === 4 || i === 13,
}));

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20 border-t border-line pt-8">
      <h2 id={`${id}-h`} className="mb-4 text-xl font-bold">
        {title}
      </h2>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  );
}
// Tailwind が見つけられるよう、字の大きさの名前は省略せずに書く
const TYPE = { "3xl": "text-3xl", "2xl": "text-2xl", xl: "text-xl", lg: "text-lg", base: "text-base", sm: "text-sm", xs: "text-xs" };
const Row = ({ children }: { children: React.ReactNode }) => <div className="flex flex-wrap items-center gap-3">{children}</div>;

export function Catalog() {
  const toast = useToast();
  const [pick, setPick] = React.useState<string>("1");
  const [current, setCurrent] = React.useState(10);
  const [confirmed, setConfirmed] = React.useState(0);
  const q = exam.questions[0];
  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex max-w-page items-center gap-3 px-4 py-1 md:px-6">
          <p className="min-w-0 flex-1 truncate font-bold">デザインシステム</p>
          <nav aria-label="型見本" className="flex gap-1 overflow-x-auto">
            <Button asChild variant="link" size="sm"><a href="/design/home">ホーム</a></Button>
            <Button asChild variant="link" size="sm"><a href="/design/exam">模試</a></Button>
            <Button asChild variant="link" size="sm"><a href="/design/result">結果</a></Button>
          </nav>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto flex max-w-page flex-col gap-10 px-4 py-8 md:px-6">
        <PageHeader
          eyebrow="Learning Factory"
          title="部品のカタログ"
          description="部品と状態をすべて並べる。色・寸法は design/tokens.json だけが決める。右上で暗い表示に切り替えられる。"
        />

        <Section id="color" title="色（意味の名前）">
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
            {semantic.map((n) => (
              <li key={n} className="flex min-w-0 items-center gap-2 text-xs">
                <i className="size-8 shrink-0 rounded-sm ring-1 ring-line" style={{ background: `var(--lf-${n})` }} />
                <code className="truncate">{n}</code>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="type" title="文字">
          {Object.entries(TYPE).map(([s, cls]) => (
            <p key={s} className={`${cls} font-bold`}>
              text-{s}：攻撃者はなぜ検索欄を狙うのか
            </p>
          ))}
          <p className="font-serif">明朝（引用・条文）：何人も、法律の定める手続によらなければ…</p>
        </Section>

        <Section id="button" title="ボタン（どれも 44px 以上）">
          <Row>
            <Button>はじめる</Button>
            <Button variant="secondary">あとで</Button>
            <Button variant="ghost">戻る</Button>
            <Button variant="link">解説を読む</Button>
            <Button variant="danger">記録を消す</Button>
          </Row>
          <Row>
            <Button size="sm">小</Button>
            <Button size="lg">大きいボタン</Button>
            <Button size="icon" aria-label="時間"><Timer aria-hidden /></Button>
            <Button disabled>押せない</Button>
            <Button variant="secondary" disabled>押せない</Button>
          </Row>
          <Button block className="md:w-auto">幅いっぱい（スマホの主ボタン）</Button>
        </Section>

        <Section id="badge" title="札（習熟・正誤）">
          <Row>
            {(Object.keys(MASTERY) as Mastery[]).map((m) => <MasteryBadge key={m} stage={m} />)}
          </Row>
          <Row>
            <ResultBadge correct />
            <ResultBadge correct={false} />
            <Badge tone="primary">新しい</Badge>
            <Badge tone="info">動画あり</Badge>
          </Row>
        </Section>

        <Section id="card" title="カード・進み具合・タブ">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>第3章 SQL インジェクション</CardTitle>
                <CardDescription>みなと商会の検索欄が全件を返した日</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <div className="flex justify-between text-sm"><span>できること</span><span className="font-bold">2 / 3</span></div>
                <Progress value={2} max={3} label="できること 3つのうち2つ" />
                <Progress value={30} label="残り時間" tone="accent" />
                <Progress value={10} label="弱点" tone="danger" />
              </CardContent>
              <CardFooter>
                <Button>続きを読む</Button>
                <MasteryBadge stage="review" />
              </CardFooter>
            </Card>
            <Card>
              <Tabs defaultValue="read">
                <TabsList aria-label="学び方">
                  <TabsTrigger value="read"><BookOpen aria-hidden className="size-4" />読む</TabsTrigger>
                  <TabsTrigger value="solve"><ListChecks aria-hidden className="size-4" />解く</TabsTrigger>
                  <TabsTrigger value="exam"><Target aria-hidden className="size-4" />模試</TabsTrigger>
                </TabsList>
                <TabsContent value="read">本文と図で、なぜ起きるかを先に知る。</TabsContent>
                <TabsContent value="solve">1問ずつ解いて、すぐ答え合わせ。</TabsContent>
                <TabsContent value="exam">本番と同じ時間で、まとめて解く。</TabsContent>
              </Tabs>
            </Card>
          </div>
        </Section>

        <Section id="overlay" title="引き出し・その場の確認・知らせ">
          <Row>
            <Sheet
              title="問題の一覧"
              description="番号を押すとその問題へ"
              trigger={<Button variant="secondary">引き出しを開く</Button>}
              footer={<Button block>採点する</Button>}
            >
              <QuestionNav items={nav} current={current} onSelect={setCurrent} />
            </Sheet>
            <InlineConfirm question="模試を終えて採点しますか？" onConfirm={() => setConfirmed((c) => c + 1)}>
              採点する
            </InlineConfirm>
            <InlineConfirm question="記録を消しますか？元に戻せません" danger variant="ghost" confirmLabel="消す" onConfirm={() => setConfirmed((c) => c + 1)}>
              記録を消す
            </InlineConfirm>
            <Button variant="ghost" onClick={() => toast({ title: "保存しました", description: "続きはホームから", tone: "success" })}>
              知らせを出す
            </Button>
          </Row>
          <p className="text-sm text-ink-muted" aria-live="polite">確定した回数：{confirmed}</p>
        </Section>

        <Section id="stat" title="見出し・数字・暦">
          <StatGrid>
            <StatTile label="連続" value={12} unit="日" icon={<Flame aria-hidden />} tone="accent" hint="最長 21日" />
            <StatTile label="今週" value="3.5" unit="時間" hint="先週より +40分" />
            <StatTile label="定着" value={18} unit="項目" tone="primary" />
            <StatTile label="試験まで" value={56} unit="日" />
          </StatGrid>
          <Card><Heatmap days={days} /></Card>
        </Section>

        <Section id="option" title="選択肢（ア〜エ）と問題の一覧">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-bold">解く前（選んだ状態）</legend>
            {q.options.map((o, i) => (
              <OptionButton key={i} name="demo" value={String(i)} letter={LETTERS[i]} checked={pick === String(i)} onChange={setPick}>
                {o}
              </OptionButton>
            ))}
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-bold">採点のあと（正解・あなたの答え）</legend>
            {q.options.map((o, i) => (
              <OptionButton key={i} name="graded" value={String(i)} letter={LETTERS[i]} checked={i === 0} disabled
                result={i === q.correct ? "correct" : i === 0 ? "wrong" : undefined}>
                {o}
              </OptionButton>
            ))}
          </fieldset>
          <Card><QuestionNav items={nav} current={current} onSelect={setCurrent} /></Card>
          <Row>
            <TimerChip seconds={1834} />
            <TimerChip seconds={272} />
            <TimerChip seconds={41} />
          </Row>
        </Section>

        <Section id="text" title="本文・コード・囲み">
          <Prose>
            <h2>なぜ全件が出たのか</h2>
            <p>検索欄の文字が、そのまま <code>SQL</code> の一部として読まれたからです。順に確かめます。</p>
            <ol>
              <li>検索欄に文字を入れる</li>
              <li>サーバーが SQL 文に<strong>つなげる</strong></li>
              <li>データベースが条件を「常に真」と読む</li>
            </ol>
          </Prose>
          <CodeBlock
            language="js"
            title="shop.mjs（直す前）"
            code={"const sql = \"SELECT * FROM products WHERE name LIKE '%\" + keyword + \"%' AND deleted = 0 ORDER BY id DESC LIMIT 100\";\nconst rows = db.prepare(sql).all();"}
          />
          <Callout kind="note">プレースホルダは「値の入れ物」。中身は SQL として読まれません。</Callout>
          <Callout kind="tip" title="試験のコツ">「根本的な対策」と問われたら、入口でなく作りを直す選択肢を選ぶ。</Callout>
          <Callout kind="warn">練習は自分の Mac の中だけで。よそのサイトには試さない。</Callout>
          <Callout kind="danger">本番のデータベースで試すと、データが消えることがあります。</Callout>
        </Section>

        <Section id="empty" title="空の状態">
          <EmptyState
            icon={<Inbox />}
            title="まだ間違えた問題はありません"
            description="模試を1回解くと、ここに間違えた問題が集まります。"
            action={<Button>模試を解く</Button>}
          />
        </Section>
      </main>
    </div>
  );
}
