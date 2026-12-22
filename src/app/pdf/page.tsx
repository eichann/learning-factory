"use client";
import { useEffect, useState, useRef } from "react";
import "./style.css";
import type { openStore } from "../../server/store";
import { Import, Library, Original } from "./library";
import type { Answer } from "../../domain/review";
type Store = ReturnType<typeof openStore>;
type Question = NonNullable<ReturnType<Store["current"]>>;
type State = {
  source?: string;
  home: ReturnType<Store["home"]>;
  question: Question | null;
};
const date = (ms: number) =>
  new Date(ms).toLocaleDateString("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "long",
    day: "numeric",
    weekday: "short",
  });
export default function App() {
  const [state, set] = useState<State>(),
    [error, fail] = useState(""),
    [login, lock] = useState(false),
    [busy, wait] = useState(false);
  const [view, show] = useState(""),
    [password, key] = useState("");
  const again = useRef(() => {});
  async function run(command: object, target: string, secret = "") {
    wait(true);
    fail("");
    again.current = () => run(command, target);
    try {
      const r = await fetch("/api", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-learning": "1",
          "x-login": encodeURIComponent(secret),
        },
        body: JSON.stringify(command),
      });
      if (r.status === 401) {
        lock(true);
        fail("接続先とパスワードを確認してください。");
        return;
      }
      const data = await r.json();
      if (!r.ok) {
        fail(data.error);
        return;
      }
      lock(false);
      key("");
      set(data);
      if ("type" in command && command.type === "start" && !data.question) {
        fail(
          "まだ解ける問題がありません。未回答の問題を採用するか、次の復習日までお待ちください。",
        );
        return;
      }
      if (location.hash.slice(1) !== target)
        history.pushState(null, "", "#" + target);
      show(target);
      if (!("type" in command) || command.type !== "viewed")
        window.scrollTo(0, 0);
    } catch {
      fail("接続が途切れました。");
    } finally {
      wait(false);
    }
  }
  function go(target: string) {
    const mode = target.split("/")[1];
    run(
      target.startsWith("quiz/") ? { type: "current", mode } : { type: "home" },
      target,
    );
  }
  useEffect(() => {
    const restore = () => go(location.hash.slice(1));
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const home = state?.home,
    q = state?.question;
  const start = (mode: string) => run({ type: "start", mode }, "quiz/" + mode);
  return (
    <>
      <header>
        <button onClick={() => go("")}>
          <b>▥</b> Learning Factory
        </button>
        <a href="/">今日やることへ戻る</a>
      </header>
      <main>
        {error && (
          <aside role="alert">
            {error}{" "}
            {!login && <button onClick={() => again.current()}>再試行</button>}
          </aside>
        )}
        {login ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run({ type: "home" }, "", password);
            }}
          >
            <input
              type="password"
              placeholder="パスワード"
              value={password}
              onChange={(e) => key(e.target.value)}
            />
            <button>ログイン</button>
          </form>
        ) : !home ? (
          "読み込み中…"
        ) : (
          <fieldset disabled={busy}>
            {view.startsWith("quiz/") ? (
              q ? (
                <Exercise
                  key={q.slot}
                  q={q}
                  text={state?.source}
                  send={(cmd) => run({ ...cmd, mode: q.mode }, view)}
                  exit={() => go("")}
                />
              ) : (
                <section>
                  <h1>ここまで完了</h1>
                  <p>回答を保存しました。</p>
                  <button className="primary" onClick={() => go("")}>
                    今日に戻る
                  </button>
                </section>
              )
            ) : view.startsWith("read/") &&
              home.books.some((b) => b.id === view.split("/")[1]) ? (
              <Library
                key={view}
                book={home.books.find((b) => b.id === view.split("/")[1])!}
                start={() => start(view.split("/")[1])}
                exit={() => go("")}
              />
            ) : (
              <>
                <small>LEARNING FACTORY</small>
                <h1>今日の学習</h1>
                <section className="hero">
                  <small>今日の復習</small>
                  <h1>
                    {home.due} <span>問</span>
                  </h1>
                  <p>
                    {home.next
                      ? "次の復習は " + date(home.next)
                      : "読んだところから、短い問題で確かめましょう。"}
                  </p>
                  {home.due > 0 ? (
                    <button className="primary" onClick={() => start("review")}>
                      復習を始める →
                    </button>
                  ) : (
                    <button
                      className="primary"
                      onClick={() => go("read/" + home.books[0].id)}
                    >
                      {home.books[0].updated ? "続きを読む" : "サンプルを読む"}{" "}
                      →
                    </button>
                  )}
                </section>
                {home.resumeReview && !home.due && (
                  <button onClick={() => go("quiz/review")}>
                    復習の続き・解説を開く
                  </button>
                )}
                <h2>教材</h2>
                <Import open={(id) => go("read/" + id)} />
                {home.books.map((b) => (
                  <section key={b.id}>
                    <small>
                      {b.subject}　{b.id === "sample" ? "固定サンプル" : "PDF"}
                    </small>
                    <h2>{b.title}</h2>
                    <p>
                      未確認 {b.goals} 項目 ・ 未回答 {b.unseen} 問 ・ 回答済み{" "}
                      {b.seen} 問
                    </p>
                    <button onClick={() => go("read/" + b.id)}>読む</button>
                    {(b.unseen > 0 || b.resume) && (
                      <button onClick={() => start(b.id)}>
                        {b.resume ? "演習の続き" : "まず1問解く"}
                      </button>
                    )}
                  </section>
                ))}
              </>
            )}
          </fieldset>
        )}
      </main>
    </>
  );
}
function Exercise({
  q,
  send,
  exit,
  text,
}: {
  text?: string;
  q: Question;
  send: (c: object) => void;
  exit: () => void;
}) {
  const [visible, reveal] = useState(q.mode !== "review"),
    [choice, pick] = useState(""),
    [source, open] = useState(false);
  const [started] = useState(Date.now);
  const r = q.result;
  useEffect(() => {
    function choose(e: KeyboardEvent) {
      if (!r && visible && !e.repeat && /^[1-6]$/.test(e.key)) {
        const c = q.choices[Number(e.key) - 1];
        if (c) pick(c.id);
      }
    }
    window.addEventListener("keydown", choose);
    return () => window.removeEventListener("keydown", choose);
  }, [q, visible, r]);
  function submit(confidence: Answer["confidence"]) {
    send({
      type: "answer",
      answer: {
        slot: q.slot,
        choice,
        confidence,
        elapsed: Math.max(0, Date.now() - started),
        device: innerWidth < 700 ? "mobile" : "pc",
      },
    });
  }
  return (
    <>
      <div className="bar">
        <small>
          {q.retry ? "再挑戦" : q.mode === "review" ? "復習" : "演習"}　
          {q.index} / {q.total}
        </small>
        <button onClick={exit}>終了</button>
      </div>
      <section>
        <small>
          {q.model}　・　{q.format}
        </small>
        <h2>{q.prompt}</h2>
        {r ? (
          <>
            <h2>
              {r.correct ? "正解" : "もう一度確認"}　
              {r.choices.find((c) => c.id === r.answer)?.label}
            </h2>
            <p>
              回答　{r.choices.find((c) => c.id === r.choice)?.label}（
              {r.confidence}）
            </p>
            <p>{r.reason}</p>
            <blockquote>
              {r.quote}
              <br />
              出典　p. {r.page}
            </blockquote>
            <button
              onClick={() => {
                if (!source) send({ type: "viewed", slot: q.slot });
                open(!source);
              }}
            >
              {source ? "原文を閉じる" : "原文を見る"}
            </button>
            {source && (
              <>
                <article>{text}</article>
                {q.book !== "sample" && <Original id={q.book} n={r.page} />}
              </>
            )}
            <p>
              次回　{date(r.due)} {r.seen ? "・ 解答閲覧済み（練習）" : ""}
            </p>
            <button
              className="primary"
              onClick={() => send({ type: "next", slot: q.slot })}
            >
              次へ →
            </button>
          </>
        ) : !visible ? (
          <button className="primary" onClick={() => reveal(true)}>
            選択肢を開く
          </button>
        ) : (
          <>
            {q.choices.map((c, i) => (
              <button
                className="option"
                key={c.id}
                aria-pressed={choice === c.id}
                onClick={() => pick(c.id)}
              >
                {i + 1}　{c.label}
              </button>
            ))}
            {choice && (
              <div className="bottom">
                <p>自信を選んで回答を確定</p>
                {(["自力", "迷った", "わからない"] as const).map((c) => (
                  <button key={c} onClick={() => submit(c)}>
                    {c}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </section>
      <button onClick={() => send({ type: "exclude", slot: q.slot })}>
        問題がおかしい・除外
      </button>
    </>
  );
}
