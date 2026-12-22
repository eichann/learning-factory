"use client";
import * as React from "react";
import { ArrowRight, BookOpen, CalendarDays, Flame, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MasteryBadge } from "@/components/ui/badge";
import { PageHeader } from "@/components/learning/page-header";
import { StatGrid, StatTile } from "@/components/learning/stat-tile";
import { EmptyState } from "@/components/learning/empty-state";
import {
  date,
  go,
  minutes,
  months,
  post,
  useCourse,
  useLoad,
  type ExamList,
  type Home,
  type Summary,
} from "./api";
import { Trouble, Wait } from "./shell";

export const STAGE = {
  未診断: "untested",
  弱点: "weak",
  復習中: "review",
  定着: "solid",
} as const;

type Step = { title: string; note: string; label: string; open: () => void };

/**
 * 学びの輪：模試 → 弱い所を教科書で → 練習・復習 → また模試。
 * 今いちばん先にやることを1つだけ大きく出し、ほかは下に並べる。
 */
export function nextSteps(h: Home, exams: ExamList, book: string): Step[] {
  const out: Step[] = [];
  const open = exams.find((e) => e.open);
  const taken = exams.some((e) => e.history.length);
  const wrong = exams.find((e) => e.wrong > 0);
  if (open?.open)
    out.push({
      title: "模試の続き",
      note: `${open.title}。${open.open.answered} / ${open.open.total}問 答えています`,
      label: "続きから解く",
      open: () => go(`exam-session/${open.open!.session}`),
    });
  else if (exams.length && !taken)
    out.push({
      title: "まず模試を1回解く",
      note: "今の力を測り、どこから学ぶかを決めます。時間を計る本番と、すぐ答え合わせする練習を選べます",
      label: "試験を選ぶ",
      open: () => go("exams"),
    });
  if (wrong)
    out.push({
      title: `模試で間違えた${wrong.wrong}問を解き直す`,
      note: "間違えた問題だけを、練習の形でもう一度解きます",
      label: "解き直す",
      open: () => startRetry(book, wrong.id),
    });
  if (h.plan.review > 0)
    out.push({
      title: `復習を${h.plan.review}問`,
      note: "前とは違う聞き方で、覚えているか確かめます",
      label: "復習を始める",
      open: () => go("review"),
    });
  if (h.plan.weak > 0 && h.weak[0])
    out.push({
      title: `弱点を${h.plan.weak}つ直す`,
      note: `まずは「${h.weak[0].title}」を教科書で読みます`,
      label: "教科書で読む",
      open: () => go(`read/${book}/${h.weak[0].id}`),
    });
  if (h.plan.diagnosis > 0)
    out.push({
      title: `診断を${h.plan.diagnosis}問`,
      note: "読む前に解いて、読むところを決めます",
      label: "診断を始める",
      open: () => go("diagnosis"),
    });
  if (taken && !open && !wrong)
    out.push({
      title: "もう一度、模試で力を測る",
      note: "学んだ分だけ点が上がったか確かめます",
      label: "試験を選ぶ",
      open: () => go("exams"),
    });
  return out;
}

export async function startRetry(book: string, exam: string) {
  const v = await post<{ session: string }>({
    type: "examStart",
    start: {
      id: crypto.randomUUID(),
      book,
      exam,
      mode: "retry",
      device: innerWidth < 700 ? "mobile" : "pc",
    },
  });
  go(`exam-session/${v.session}`);
}

export function HomeScreen() {
  const { book, courses } = useCourse();
  const home = useLoad<Home>({ type: "home", book }, [book]);
  const exams = useLoad<ExamList>({ type: "exams", book }, [book]);
  const time = useLoad<Summary>({ type: "time" }, [book]);
  const [error, fail] = React.useState("");
  const title = courses.find((c) => c.id === book)?.title ?? "";
  return (
    <Wait
      data={home.data}
      error={home.error || exams.error}
      retry={() => (home.retry(), exams.retry())}
    >
      {(h) => {
        if (!exams.data) return null;
        const steps = nextSteps(h, exams.data, book);
        const [first, ...rest] = steps;
        const all = h.chapters.flatMap((c) => c.goals);
        const count = (s: string) => all.filter((g) => g.status === s).length;
        const run = (s: Step) => () => {
          fail("");
          Promise.resolve(s.open()).catch((e) =>
            fail(e instanceof Error ? e.message : String(e)),
          );
        };
        return (
          <div className="flex flex-col gap-8">
            <PageHeader
              eyebrow={title}
              title="今日やること"
              description={`${date(h.now)}${h.examMonth ? `、試験まで約${months(h.examMonth, h.now)}か月` : ""}`}
            />
            {h.problems.length > 0 && (
              <Trouble
                message={`読み込めない教材があります（${h.problems.length}件）。ほかの教材はそのまま使えます。`}
              />
            )}
            {error && <Trouble message={error} />}
            {first ? (
              <Card className="gap-4 border-primary">
                <CardHeader>
                  <p className="text-sm font-bold text-primary">次にやること</p>
                  <CardTitle className="text-xl">{first.title}</CardTitle>
                  <CardDescription className="text-base">
                    {first.note}
                  </CardDescription>
                </CardHeader>
                <Button size="lg" block onClick={run(first)}>
                  {first.label}
                  <ArrowRight aria-hidden />
                </Button>
              </Card>
            ) : (
              <EmptyState
                icon={<BookOpen />}
                title={
                  all.length
                    ? "今日の分は終わりです"
                    : "この資格の教材はまだありません"
                }
                description={
                  all.length
                    ? h.tomorrow
                      ? `明日は${h.tomorrow}問を復習します。教科書の続きを読んでもかまいません。`
                      : "次の復習日まで、教科書を読み進めましょう。"
                    : "教材フォルダに章を入れると、ここに並びます。試験があれば先に解けます。"
                }
                action={
                  <Button
                    variant="secondary"
                    onClick={() => go(all.length ? "book" : "exams")}
                  >
                    {all.length ? "教科書を開く" : "試験を見る"}
                  </Button>
                }
              />
            )}
            <StatGrid>
              <StatTile
                label="今日"
                icon={<Timer aria-hidden />}
                value={time.data ? minutes(time.data.today) : "–"}
                unit="分"
                tone="primary"
                hint={`目安 ${h.minutes}分`}
              />
              <StatTile
                label="連続"
                icon={<Flame aria-hidden />}
                value={time.data?.streak ?? "–"}
                unit="日"
                tone="accent"
              />
              <StatTile
                label="今月"
                icon={<CalendarDays aria-hidden />}
                value={time.data?.month ?? "–"}
                unit="日"
              />
              <StatTile
                label="直した弱点"
                value={h.fixed}
                unit="つ"
                hint="この7日"
              />
            </StatGrid>
            {rest.length > 0 && (
              <section aria-labelledby="also" className="flex flex-col gap-3">
                <h2 id="also" className="text-lg font-bold">
                  そのあとに
                </h2>
                <ul className="flex flex-col gap-2">
                  {rest.map((s) => (
                    <li
                      key={s.title}
                      className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold">{s.title}</p>
                        <p className="text-sm text-ink-muted">{s.note}</p>
                      </div>
                      <Button variant="secondary" size="sm" onClick={run(s)}>
                        {s.label}
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {all.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>できること</CardTitle>
                  <CardDescription>
                    {h.diagnosed
                      ? `弱点${count("弱点")}・復習中${count("復習中")}・定着${count("定着")}・未診断${count("未診断")}`
                      : "診断をすると、弱点が分かります。"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="divide-y divide-line">
                    {h.chapters
                      .flatMap((c) => c.goals.map((g) => ({ c, g })))
                      .map(({ c, g }) => (
                        <li key={c.id + g.id}>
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
              </Card>
            )}
          </div>
        );
      }}
    </Wait>
  );
}
