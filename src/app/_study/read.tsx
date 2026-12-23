"use client";
import * as React from "react";
import { Dialog as D } from "radix-ui";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { BookOpen, HelpCircle, Home as HomeIcon, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MasteryBadge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/learning/page-header";
import { Prose } from "@/components/learning/prose";
import { CodeBlock } from "@/components/learning/code-block";
import { EmptyState } from "@/components/learning/empty-state";
import { segments } from "../../domain/embeds";
import {
  go,
  useCourse,
  useLoad,
  useStudyClock,
  type Home,
  type Reading,
} from "./api";
import { Wait } from "./shell";
import { STAGE } from "./home";

/** 教科書：章の一覧と、できることの段階 */
export function BookScreen() {
  const { book, courses } = useCourse();
  const h = useLoad<Home>({ type: "home", book }, [book]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={courses.find((c) => c.id === book)?.title}
        title="教科書"
      />
      <Wait data={h.data} error={h.error} retry={h.retry}>
        {(d) =>
          !d.chapters.length ? (
            <EmptyState
              icon={<BookOpen />}
              title="この資格の教科書はまだありません"
              description="教材フォルダに章を入れると、ここに並びます。先に試験で力を測れます。"
              action={<Button onClick={() => go("exams")}>試験を見る</Button>}
            />
          ) : (
            <ul className="flex flex-col gap-4">
              {d.chapters.map((c) => (
                <li key={c.id}>
                  <Card>
                    <CardHeader>
                      <p className="text-sm font-bold text-primary">
                        {c.subject}
                      </p>
                      <CardTitle>{c.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="divide-y divide-line">
                        {c.goals.map((g) => (
                          <li key={g.id}>
                            <a
                              href={`#read/${c.book}/${g.id}`}
                              className="flex min-h-tap items-center gap-3 py-2 text-ink no-underline"
                            >
                              <span className="min-w-0 flex-1 break-words">
                                {g.title}
                              </span>
                              <MasteryBadge stage={STAGE[g.status]} />
                            </a>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                    <Button onClick={() => go(`read/${c.book}/${c.id}`)}>
                      <BookOpen aria-hidden />
                      この章を最初から読む
                    </Button>
                  </Card>
                </li>
              ))}
            </ul>
          )
        }
      </Wait>
    </div>
  );
}

const figureUrl = (book: string, chapter: string, src: string) =>
  "/api/study?" + new URLSearchParams({ book, chapter, src });

/** 図解。押すと同じ画面の上に大きく出す（新しいタブを開かない。スマホで図の応答がダウンロードとして扱われたため）。
 * 大きく出した図をもう一度押すと拡大し、指で動かして細部を読める。フォーカスの閉じ込めと戻しは radix の Dialog に任せる */
function Figure({ src, name }: { src: string; name: string }) {
  const [zoom, setZoom] = React.useState(false);
  return (
    <figure className="my-6">
      <D.Root onOpenChange={() => setZoom(false)}>
        <D.Trigger asChild>
          <button
            type="button"
            className="block w-full cursor-zoom-in"
            aria-label={`図：${name} を大きく見る`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={`図：${name}`}
              className="w-full rounded-md border border-line bg-surface"
            />
          </button>
        </D.Trigger>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-sm" />
          <D.Content
            aria-describedby={undefined}
            className="fixed inset-0 z-50 flex flex-col"
          >
            <D.Title className="sr-only">図：{name}</D.Title>
            <div className="flex justify-end p-2">
              <D.Close className="rounded-md bg-surface px-4 py-3 text-sm text-ink">
                閉じる
              </D.Close>
            </div>
            <D.Close asChild>
              <div className="min-h-0 flex-1 overflow-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`図：${name}`}
                  onClick={(e) => {
                    e.preventDefault();
                    setZoom((z) => !z);
                  }}
                  className={
                    zoom
                      ? "w-[250vw] max-w-none cursor-zoom-out bg-surface sm:w-[200vw]" // lint-ok: 画面の幅に対する倍率で拡大する（固定の寸法ではない）
                      : "mx-auto max-h-full w-full cursor-zoom-in bg-surface object-contain"
                  }
                />
              </div>
            </D.Close>
            <p className="m-3 self-center rounded-md bg-surface px-3 py-1 text-xs text-ink-muted">
              図を押すと拡大・縮小。図の外を押すか「閉じる」で戻ります。
            </p>
          </D.Content>
        </D.Portal>
      </D.Root>
    </figure>
  );
}

/** 本文の中の問題。答え合わせは記録の残る練習の画面で行う（ここで答えさせると、記録の決まりを外れるため） */
function QuizCard({
  quiz,
  open,
}: {
  quiz: Reading["quizzes"][number] | undefined;
  open: () => void;
}) {
  if (!quiz) return null;
  return (
    <aside className="my-6 flex flex-col gap-3 rounded-lg border border-primary bg-primary-soft p-4 text-on-primary-soft">
      <p className="flex items-center gap-2 text-sm font-bold">
        <HelpCircle aria-hidden className="size-5" />
        考えてみよう
      </p>
      <div className="text-ink [&_p]:mt-0">
        <Markdown remarkPlugins={[remarkGfm]}>{quiz.prompt}</Markdown>
      </div>
      <ol className="mt-0! flex list-none flex-col gap-1 pl-0! text-sm text-ink">
        {quiz.choices.map((c, i) => (
          <li key={c.id} className="flex gap-2 rounded-md bg-surface px-3 py-2">
            <span className="font-bold">{i + 1}.</span>
            <span className="min-w-0 break-words">{c.label}</span>
          </li>
        ))}
      </ol>
      <Button
        variant="secondary"
        size="sm"
        className="self-start"
        onClick={open}
      >
        答えを選んで確かめる
      </Button>
    </aside>
  );
}

export function ReadScreen({ book, id }: { book: string; id: string }) {
  const r = useLoad<Reading>({ type: "read", book, id }, [book, id]);
  const h = useLoad<Home>({ type: "home", book }, [book]);
  useStudyClock("read", book, id);
  React.useEffect(() => {
    sessionStorage.setItem("reading:" + id, String(Date.now()));
  }, [id]);
  const chapter = r.data?.chapter ?? "";
  // 再描画のたびに図を読み込み直さないよう、部品は章が変わったときだけ作る
  const parts = React.useMemo<Components>(
    () => ({
      img: ({ src, alt }) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt={alt ?? ""}
          src={figureUrl(book, chapter, decodeURIComponent(String(src)))}
        />
      ),
      pre: ({ children }) => {
        const code = React.Children.toArray(children).find((c) =>
          React.isValidElement<{
            className?: string;
            children?: React.ReactNode;
          }>(c),
        );
        if (
          !React.isValidElement<{
            className?: string;
            children?: React.ReactNode;
          }>(code)
        )
          return <pre>{children}</pre>;
        const lang = /language-(\w+)/.exec(code.props.className ?? "")?.[1];
        return (
          <CodeBlock code={String(code.props.children ?? "")} language={lang} />
        );
      },
    }),
    [book, chapter],
  );
  const status = (goal: string) =>
    h.data?.chapters.flatMap((c) => c.goals).find((g) => g.id === goal)?.status;
  const practise = (goal: string) => {
    const s = status(goal);
    go(
      s === "弱点"
        ? `fix/${book}/${goal}`
        : s === "未診断" || !s
          ? "diagnosis"
          : "review",
    );
  };
  return (
    <Wait data={r.data} error={r.error} retry={r.retry}>
      {(d) => {
        const weak = h.data?.weak.some((w) => w.id === id);
        return (
          <article className="flex flex-col gap-6">
            <PageHeader
              eyebrow={d.goal ? d.title : undefined}
              title={d.goal ? d.goal.title : d.title}
            />
            <Prose>
              {segments(d.markdown).map((s, i) => {
                if (s.type === "markdown")
                  return (
                    <Markdown
                      key={i}
                      remarkPlugins={[remarkGfm]}
                      components={parts}
                    >
                      {s.text}
                    </Markdown>
                  );
                if (s.kind === "figure") {
                  const src = d.figures.find((f) =>
                    f.startsWith(`figures/${s.name}.`),
                  );
                  return src ? (
                    <Figure
                      key={i}
                      src={figureUrl(book, chapter, src)}
                      name={s.name}
                    />
                  ) : null;
                }
                if (s.kind === "quiz") {
                  const quiz = d.quizzes.find((q) => q.id === s.name);
                  return (
                    <QuizCard
                      key={i}
                      quiz={quiz}
                      open={() => quiz && practise(quiz.goal)}
                    />
                  );
                }
                return (
                  <aside
                    key={i}
                    className="my-6 flex items-center gap-3 rounded-md border border-dashed border-line-strong bg-surface p-4 text-sm text-ink-muted"
                  >
                    <Video aria-hidden className="size-5 shrink-0" />
                    動画は準備中です。
                  </aside>
                );
              })}
            </Prose>
            <Card>
              <CardHeader>
                <CardTitle>読み終えたら</CardTitle>
                <CardDescription>
                  本を閉じて、別の問題で確かめると記憶に残ります。
                </CardDescription>
              </CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                {weak && (
                  <Button onClick={() => go(`fix/${book}/${id}`)}>
                    本を閉じて、別の1問で確かめる
                  </Button>
                )}
                {d.goal && (
                  <Button
                    variant="secondary"
                    onClick={() => go(`read/${book}/${d.chapter}`)}
                  >
                    章全体を読む
                  </Button>
                )}
                <Button variant="secondary" onClick={() => go("")}>
                  <HomeIcon aria-hidden />
                  今日やることへ
                </Button>
              </div>
            </Card>
          </article>
        );
      }}
    </Wait>
  );
}
