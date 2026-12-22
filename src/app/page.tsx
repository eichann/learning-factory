"use client";
import "./study.css";
import { useEffect, useMemo, useRef, useState } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Study } from "../server/study";
import type { Attempt } from "../domain/goal";
import { beat, IDLE_SECONDS, type StudyKind } from "../domain/time";

type Home = ReturnType<Study["home"]>;
type Next = NonNullable<ReturnType<Study["next"]>>;
type Result = NonNullable<ReturnType<Study["answer"]>>;
type Reading = ReturnType<Study["read"]>;
type Mode = Attempt["mode"];
class Locked extends Error {}

async function post<T>(command: object, secret = ""): Promise<T> {
  let r: Response;
  try {
    r = await fetch("/api/study", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-learning": "1",
        "x-login": encodeURIComponent(secret),
      },
      body: JSON.stringify(command),
    });
  } catch {
    throw Error("接続が途切れました。");
  }
  if (r.status === 401) throw new Locked();
  const data = await r.json();
  if (!r.ok) throw Error(data.error);
  return data;
}
const date = (ms: number) =>
  new Date(ms).toLocaleDateString("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "long",
    day: "numeric",
    weekday: "short",
  });
const months = (exam: string, now: number) => {
  const [y, m] = exam.split("-").map(Number),
    d = new Date(now + 9 * 3600000);
  return (y - d.getUTCFullYear()) * 12 + m - 1 - d.getUTCMonth();
};
const go = (target: string) => {
  location.hash = target;
};

/** 学習時間を記録する。操作があった間だけ、1分ごとに送る（数え方は domain/time.ts） */
function useStudyClock(kind: StudyKind, course?: string, ref?: string) {
  useEffect(() => {
    if (!course) return;
    const t = { lastSent: Date.now(), lastInput: Date.now() };
    const touch = () => (t.lastInput = Date.now());
    const events = ["pointerdown", "keydown", "scroll", "touchstart"];
    events.forEach((e) => addEventListener(e, touch, { passive: true }));
    const send = () => {
      const now = Date.now();
      const playing = [...document.querySelectorAll("video")].some(
        (v) => !v.paused && !v.ended,
      );
      const seconds = beat({ ...t, now, playing });
      t.lastSent = now;
      if (!seconds || document.hidden) return;
      post({
        type: "beat",
        event: {
          id: crypto.randomUUID(),
          kind,
          course,
          ref,
          seconds,
          device: innerWidth < 700 ? "mobile" : "pc",
        },
      }).catch(() => {});
    };
    const timer = setInterval(send, IDLE_SECONDS * 1000);
    return () => {
      send();
      clearInterval(timer);
      events.forEach((e) => removeEventListener(e, touch));
    };
  }, [kind, course, ref]);
}

export default function App() {
  const [view, show] = useState<string>();
  const [locked, lock] = useState(false),
    [password, type] = useState(""),
    [error, fail] = useState("");
  useEffect(() => {
    const read = () => {
      show(location.hash.slice(1));
      window.scrollTo(0, 0);
    };
    // 先に認証Cookieを受け取る。図解の読み込みに使う
    post({ type: "home" }).then(read, (e) =>
      e instanceof Locked ? lock(true) : fail(e.message),
    );
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const [page, a, b] = (view ?? "").split("/");
  return (
    <>
      <header className="top">
        <a className="brand" href="#">
          Learning Factory
        </a>
        <nav className="links">
          <a href="/review">動画を確認</a>
          <a href="/pdf">PDFを読む</a>
        </nav>
      </header>
      <main>
        {error && <Trouble message={error} retry={() => location.reload()} />}
        {locked ? (
          <form
            className="login"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await post({ type: "home" }, password);
                location.reload();
              } catch {
                fail("接続先とパスワードを確認してください。");
              }
            }}
          >
            <label htmlFor="password">パスワード</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => type(e.target.value)}
            />
            <button className="main">ログイン</button>
          </form>
        ) : view === undefined ? (
          !error && <p>読み込み中…</p>
        ) : page === "diagnosis" || page === "review" ? (
          <Exercise key={page} mode={page} />
        ) : page === "result" ? (
          <Diagnosed />
        ) : page === "read" ? (
          <Read key={view} book={a} id={b} />
        ) : page === "fix" ? (
          <Exercise key={view} mode="fix" book={a} goal={b} />
        ) : (
          <Today />
        )}
      </main>
    </>
  );
}

function Trouble({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="trouble" role="alert">
      <p>{message}</p>
      <button onClick={retry}>もう一度試す</button>
    </div>
  );
}
/** 画面を開いたときに1回読み込む。失敗したらやり直せる */
function useLoad<T>(command: object) {
  const [data, set] = useState<T>(),
    [error, fail] = useState("");
  const load = () => {
    fail("");
    post<T>(command).then(set, (e) =>
      e instanceof Locked ? location.reload() : fail(e.message),
    );
  };
  useEffect(load, []);
  return {
    data,
    wait: error ? <Trouble message={error} retry={load} /> : <p>読み込み中…</p>,
  };
}

function Today() {
  const { data: h, wait } = useLoad<Home>({ type: "home" });
  if (!h) return wait;
  const { plan, waiting } = h;
  const book = h.chapters[0]?.book;
  const steps = [
    plan.review > 0 && {
      key: "review",
      title: `復習を${plan.review}問`,
      note: "前とは違う聞き方で、覚えているか確かめます",
      minutes: plan.review * 2,
      label: "復習を始める",
      open: () => go("review"),
    },
    plan.weak > 0 && {
      key: "weak",
      title: `弱点を${plan.weak}つ直す`,
      note: `まずは「${h.weak[0].title}」`,
      minutes: plan.weak * 12,
      label: "弱点を直す",
      open: () => go(`read/${book}/${h.weak[0].id}`),
    },
    plan.diagnosis > 0 && {
      key: "diagnosis",
      title: `診断を${plan.diagnosis}問`,
      note: "読む前に解いて、読むところを決めます",
      minutes: plan.diagnosis * 2,
      label: "診断を始める",
      open: () => go("diagnosis"),
    },
  ].filter((s) => !!s);
  const later =
    waiting.review +
    waiting.weak +
    waiting.diagnosis -
    plan.review -
    plan.weak -
    plan.diagnosis;
  const all = h.chapters.flatMap((c) => c.goals);
  const count = (s: string) => all.filter((g) => g.status === s).length;
  return (
    <>
      <div className="day">
        <h1>今日やること</h1>
        <p>
          {date(h.now)}
          {h.examMonth && `、試験まで約${months(h.examMonth, h.now)}か月`}
        </p>
      </div>
      {h.problems.length > 0 && (
        <div className="trouble" role="alert">
          <p>読み込めない教材があります。ほかの教材はそのまま使えます。</p>
          <ul>
            {h.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {steps.length > 0 ? (
        <ol className="steps">
          {steps.map((s, i) => (
            <li key={s.key} className={i ? "" : "first"}>
              <div>
                <h2>{s.title}</h2>
                <p>{s.note}</p>
              </div>
              <span>約{s.minutes}分</span>
              <button className={i ? "" : "main"} onClick={s.open}>
                {s.label}
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <div className="done">
          <h2>
            {!all.length
              ? "教材がまだありません"
              : later
                ? "今日の2時間を使い切りました"
                : "今日の分は終わりです"}
          </h2>
          <p>
            {!all.length
              ? "教材フォルダに章を入れると、ここに並びます。"
              : h.tomorrow
                ? `明日は${h.tomorrow}問を復習します。`
                : "次の復習日まで、新しい教材を足せます。"}
          </p>
        </div>
      )}
      <p className="time">
        今日の学習 {h.used}分 / {h.minutes}分
        {later > 0 && `。残り${later}件は明日以降に回します`}
      </p>
      {all.length > 0 && (
        <section className="map" aria-labelledby="map">
          <h2 id="map">できること</h2>
          <p>
            {h.diagnosed
              ? `弱点${count("弱点")}、復習中${count("復習中")}、定着${count("定着")}、未診断${count("未診断")}。この7日で直した弱点は${h.fixed}つです。`
              : "診断をすると、弱点が分かります。"}
          </p>
          {h.chapters.map((c) => (
            <div key={c.id}>
              <h3>
                <small>
                  {c.bookTitle} {c.subject}
                </small>
                {c.title}
              </h3>
              <ul>
                {c.goals.map((g) => (
                  <li key={g.id}>
                    <a href={`#read/${c.book}/${g.id}`}>{g.title}</a>
                    <span
                      className={
                        "tag " +
                        {
                          未診断: "none",
                          弱点: "weak",
                          復習中: "learning",
                          定着: "firm",
                        }[g.status]
                      }
                    >
                      {g.status}
                    </span>
                    <small>{g.due ? `次は${date(g.due)}` : ""}</small>
                  </li>
                ))}
              </ul>
              <a className="whole" href={`#read/${c.book}/${c.id}`}>
                この章を最初から読む
              </a>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

function Exercise({
  mode,
  book,
  goal,
}: {
  mode: Mode;
  book?: string;
  goal?: string;
}) {
  const [q, set] = useState<Next | null>(),
    [result, judge] = useState<Result>(),
    [choice, pick] = useState(""),
    [open, reveal] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const attempt = useRef({ id: "", started: 0 });
  const again = useRef(() => {});
  useStudyClock("quiz", q?.book ?? book);
  async function run(work: () => Promise<void>) {
    again.current = () => run(work);
    wait(true);
    fail("");
    try {
      await work();
    } catch (e) {
      if (e instanceof Locked) location.reload();
      else fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const load = () =>
    run(async () => {
      const next = await post<Next | null>({ type: "next", mode, goal });
      attempt.current = { id: crypto.randomUUID(), started: Date.now() };
      judge(undefined);
      pick("");
      reveal(mode === "diagnosis" || next?.question.format === "○×");
      set(next);
      window.scrollTo(0, 0);
      if (!next && mode === "diagnosis") go("result");
    });
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const c = q?.question.choices[Number(e.key) - 1];
      if (c && open && !result && !busy) pick(c.id);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [q, open, result, busy]);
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
      device: innerWidth < 700 ? "mobile" : "pc",
    };
    run(async () => {
      const r = await post<Result>({ type: "answer", answer });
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
  if (q === undefined) return trouble || <p>読み込み中…</p>;
  if (!q)
    return (
      <div className="done">
        <h1>
          {mode === "review" ? "復習はここまでです" : "確かめ終わりました"}
        </h1>
        <p>答えは保存しました。</p>
        <button className="main" onClick={() => go("")}>
          今日やることへ
        </button>
      </div>
    );
  const name = { diagnosis: "診断", review: "復習", fix: "確認" }[mode];
  return (
    <article className="exercise">
      <p className="count">
        <b>
          {name}
          {mode === "diagnosis"
            ? ` ${q.total - q.left + 1} / ${q.total}`
            : mode === "review"
              ? ` 残り${q.left}問`
              : ""}
        </b>
        <span>{q.question.origin}の問題</span>
      </p>
      <h1>{q.question.prompt}</h1>
      {trouble}
      {result ? (
        <div className="result" role="status">
          <h2 className={result.correct ? "yes" : "no"}>
            {result.correct
              ? result.weak
                ? "合っていました。勘だったので、もう一度確かめます"
                : "正解です"
              : "ここは取り違えやすいところです"}
          </h2>
          <Explain r={result} />
          <p className="due">
            {result.weak
              ? "弱点として残しました。読み直すと、別の問題で確かめられます。"
              : `次は${date(result.due)}に、違う聞き方で確かめます。`}
          </p>
          <div className="actions">
            {result.weak ? (
              <>
                <button
                  className="main"
                  onClick={() => go(`read/${q.book}/${q.goal.id}`)}
                >
                  教科書で確かめる
                </button>
                {mode === "review" && (
                  <button onClick={load}>先に復習を続ける</button>
                )}
              </>
            ) : (
              <button
                className="main"
                onClick={mode === "review" ? load : () => go("")}
              >
                {mode === "review" ? "次へ" : "今日やることへ"}
              </button>
            )}
          </div>
        </div>
      ) : !open ? (
        <button className="main wide" onClick={() => reveal(true)}>
          頭の中で答えたら、選択肢を開く
        </button>
      ) : (
        <fieldset disabled={busy}>
          <legend className="hidden">選択肢</legend>
          {q.question.choices.map((c, i) => (
            <button
              key={c.id}
              className="option"
              aria-pressed={choice === c.id}
              onClick={() => pick(c.id)}
            >
              <span aria-hidden="true">{i + 1}</span>
              {c.label}
            </button>
          ))}
          {choice && (
            <div className="sure">
              <p>
                {mode === "diagnosis"
                  ? "どのくらい自信がありますか？ 解説は最後にまとめて出ます。"
                  : "どのくらい自信がありますか？ 選ぶと答え合わせをします。"}
              </p>
              {(["自信あり", "迷った", "勘"] as const).map((c) => (
                <button key={c} onClick={() => submit(c)}>
                  {c}
                </button>
              ))}
            </div>
          )}
        </fieldset>
      )}
      <div className="foot">
        <a href="#">中断する</a>
        <button className="text" disabled={busy} onClick={report}>
          問題がおかしいので外す
        </button>
      </div>
    </article>
  );
}

function Explain({ r }: { r: Result }) {
  return (
    <>
      <dl>
        <dt>あなたの答え</dt>
        <dd>
          {r.chosen}（{r.confidence}）
        </dd>
        {!r.correct && (
          <>
            <dt>正解</dt>
            <dd>{r.answer}</dd>
          </>
        )}
      </dl>
      {r.why && <p>{r.why}</p>}
      <p>{r.reason}</p>
      <blockquote>
        <p>{r.quote}</p>
        <cite>教科書より。根拠は{r.cite}</cite>
      </blockquote>
    </>
  );
}

function Diagnosed() {
  const { data, wait } = useLoad<Result[]>({ type: "result" });
  if (!data) return wait;
  const weak = data.filter((r) => r.weak);
  return (
    <div className="diagnosed">
      <h1>
        {!data.length
          ? "まだ診断していません"
          : weak.length
            ? `読み直すのは${weak.length}項目です`
            : "読み直す項目はありません"}
      </h1>
      <p>
        {weak.length
          ? "間違えた項目と、勘で当たった項目だけを読みます。"
          : data.length
            ? "期限が来たら、違う聞き方で確かめます。"
            : "読む前に解くと、読むところを絞れます。"}
      </p>
      <button
        className="main"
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
      </button>
      {[...weak, ...data.filter((r) => !r.weak)].map((r) => (
        <details key={r.question}>
          <summary>
            <span className={"tag " + (r.weak ? "weak" : "learning")}>
              {r.correct ? (r.weak ? "勘" : "正解") : "間違い"}
            </span>
            {r.prompt}
          </summary>
          <Explain r={r} />
        </details>
      ))}
    </div>
  );
}

function Read({ book, id }: { book: string; id: string }) {
  const { data: r, wait } = useLoad<Reading>({ type: "read", book, id });
  const { data: h } = useLoad<Home>({ type: "home" });
  useStudyClock("read", book, id);
  useEffect(() => {
    sessionStorage.setItem("reading:" + id, String(Date.now()));
  }, [id]);
  // 再描画のたびに図を読み込み直さないよう、部品は教材が変わったときだけ作る
  const parts = useMemo<Components>(
    () => ({
      img: ({ src, alt }) => (
        <img
          alt={alt}
          src={
            "/api/study?" +
            new URLSearchParams({
              book: book,
              chapter: r?.chapter ?? "",
              src: decodeURIComponent(String(src)),
            })
          }
        />
      ),
      table: ({ children }) => (
        <div className="table">
          <table>{children}</table>
        </div>
      ),
    }),
    [book, r?.chapter],
  );
  if (!r) return wait;
  const weak = h?.weak.some((w) => w.id === id);
  return (
    <article className="book">
      {r.goal && (
        <div className="aim">
          <p>{r.title}</p>
          <h1>{r.goal.title}</h1>
        </div>
      )}
      <Markdown remarkPlugins={[remarkGfm]} components={parts}>
        {r.markdown}
      </Markdown>
      <div className="actions">
        {weak && (
          <button className="main" onClick={() => go(`fix/${book}/${id}`)}>
            本を閉じて、別の1問で確かめる
          </button>
        )}
        {r.goal && (
          <button onClick={() => go(`read/${book}/${r.chapter}`)}>
            章全体を読む
          </button>
        )}
        <button onClick={() => go("")}>今日やることへ</button>
      </div>
    </article>
  );
}
