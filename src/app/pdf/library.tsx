import { useState, useEffect, useRef } from "react";
import type { workspace } from "../../server/workspace";
import type { Preview } from "../../server/consent";
import type { openStore } from "../../server/store";
type Reading = ReturnType<ReturnType<typeof workspace>["read"]>;
type Book = ReturnType<ReturnType<typeof openStore>["home"]>["books"][number];
type Confirmation = Omit<Preview, "images"> & { proof: string; token: string };
async function post<T>(cmd: object): Promise<T> {
  const r = await fetch("/api", {
    method: "POST",
    headers: { "x-learning": "1" },
    body: cmd instanceof FormData ? cmd : JSON.stringify(cmd),
  });
  if (r.status === 401) throw Error("ログインし直してください。");
  const value = await r.json();
  if (!r.ok) throw Error(value.error);
  return value;
}
export function Import({ open }: { open: (id: string) => void }) {
  const [error, fail] = useState(""),
    [pending, wait] = useState(false);
  return (
    <details>
      <summary>＋ 教材を追加</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          try {
            const data = new FormData(e.currentTarget);
            if ((data.get("file") as File).size > 52428800)
              throw Error("サイズ超過です。50 MB 以下にしてください。");
            const result = await post<{ id: string; duplicate: boolean }>(data);
            if (result.duplicate)
              alert("登録済みです。前回の続きから開きます。");
            open(result.id);
          } catch (e) {
            fail((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <p>PDFはこのMacに保存します。AIへの送信前にページを選べます。</p>
        <input name="subject" placeholder="科目" />
        <label>
          基準日（任意）
          <input name="asOf" type="date" />
        </label>
        <input name="file" required type="file" accept="application/pdf" />
        <button disabled={pending} className="primary">
          PDFを開く
        </button>
        {error}
      </form>
    </details>
  );
}
export function Original({ id, n }: { id: string; n: number }) {
  const url = "/api?book=" + id;
  return (
    <>
      <a href={url + "#page=" + n} target="_blank" rel="noreferrer">
        原本を開く ↗　PDF p. {n}
      </a>
      <img alt={"原本 " + n + " ページ"} src={url + "&page=" + n} />
    </>
  );
}
export function Library({
  book: b,
  start,
  exit,
}: {
  book: Book;
  start: () => void;
  exit: () => void;
}) {
  const id = b.id,
    sample = id === "sample";
  const [adopted, adopt] = useState(b.unseen);
  const [data, set] = useState<Reading>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [n, move] = useState(b.position),
    [from, first] = useState(b.position),
    [to, last] = useState(b.position),
    [excluded, omit] = useState<number[]>([]);
  const [model, select] = useState("sonnet"),
    [message, write] = useState(""),
    [thread, switchTo] = useState<string>(),
    [preview, check] = useState<Confirmation>();
  const active = data?.last?.status === "running";
  const bottom = useRef<HTMLDivElement>(null);
  const numbers = Array.from(
    { length: Math.min(5, Math.max(0, to - from + 1)) },
    (_, i) => from + i,
  ).filter((x) => !excluded.includes(x));
  async function action(type: string, extra: object = {}) {
    wait(true);
    fail("");
    try {
      const result = await post<Reading>({ id, type, ...extra });
      if (type === "delete") {
        exit();
        return;
      }
      if (type === "position") move((extra as { page: number }).page);
      set(result);
      if (type === "decide" && "accept" in extra && extra.accept)
        adopt((n) => n + 1);
      if (type === "confirm") {
        check(undefined);
        if (preview?.kind === "chat") {
          switchTo(preview.thread);
        }
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void action("position", { page: b.position });
  }, []);
  useEffect(() => {
    if (!active) return;
    let done = false;
    const timer = setInterval(async () => {
      try {
        const r = await post<Reading>({ id, type: "read" });
        if (!done) {
          set(r);
          if (r.last?.kind === "chat" && r.last.status === "done") write("");
          fail("");
        }
      } catch {
        if (!done) fail("通信を再確認しています。");
      }
    }, 900);
    return () => {
      done = true;
      clearInterval(timer);
    };
  }, [active, id]);
  useEffect(() => {
    if (active && data?.partial && bottom.current)
      bottom.current.scrollTop = bottom.current.scrollHeight;
  }, [data?.partial]);
  async function prepare(kind: string) {
    if (
      from < 1 ||
      to > b.count ||
      to < from ||
      to - from >= 5 ||
      !numbers.length
    ) {
      fail("有効な範囲を1〜5ページ選んでください。");
      return;
    }
    wait(true);
    fail("");
    try {
      check(
        await post<Confirmation>({
          id,
          type: "prepare",
          input: {
            kind,
            numbers,
            model,
            message,
            thread: kind === "chat" ? topic || crypto.randomUUID() : undefined,
          },
        }),
      );
      document.getElementById("confirmation")?.scrollIntoView();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const current = data?.pages.find((p) => p.page === n);
  const threads = data?.turns.filter(
    (v, i, all) => all.findIndex((t) => t.thread === v.thread) === i,
  );
  const topic = thread ?? threads?.at(-1)?.thread;
  function go(page: number) {
    first(page);
    last(page);
    omit([]);
    void action("position", { page });
  }
  return (
    <>
      <button onClick={exit}>← 今日</button>
      <div className="columns">
        <section>
          <small>
            {sample
              ? "固定サンプル"
              : b.subject + " ・ 第" + b.version + "版 " + b.asOf}
          </small>
          <h1>{b.title}</h1>
          {!sample && (
            <>
              <div className="bar">
                <button disabled={n <= 1 || busy} onClick={() => go(n - 1)}>
                  ←
                </button>
                <label>
                  PDF{" "}
                  <input
                    aria-label="表示ページ"
                    key={n}
                    style={{ width: 85 }}
                    type="number"
                    min={1}
                    max={b.count}
                    defaultValue={n}
                    onBlur={(e) => {
                      const v = +e.target.value;
                      if (v !== n && v >= 1 && v <= b.count) go(v);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                  />{" "}
                  / {b.count}
                </label>
                <button
                  disabled={n >= b.count || busy}
                  onClick={() => go(n + 1)}
                >
                  →
                </button>
              </div>
              <Original id={id} n={n} />
            </>
          )}
          {current && (
            <article>{current.text || "文字なし・出題対象外"}</article>
          )}
        </section>
        <div>
          <section>
            <h2 id="confirmation">理解を確かめる</h2>
            {adopted || b.resume ? (
              <button className="primary" onClick={start}>
                ここまでを試す
              </button>
            ) : (
              <p>
                {sample
                  ? "次の復習は「今日」から開けます。"
                  : "ページを抽出し、出題された問題を採用すると演習を始められます。"}
              </p>
            )}
            <button onClick={exit}>あとで解く</button>
            {error && <aside role="alert">{error}</aside>}
            {data?.last && (
              <p role="status">
                {active ? (
                  <>
                    {
                      (
                        {
                          extract: "抽出中",
                          generate: "問題を生成中",
                          chat: "回答中",
                        } as Record<string, string>
                      )[data.last.kind]
                    }
                    … <button onClick={() => action("stop")}>停止</button>
                  </>
                ) : (
                  data.last.info
                )}
              </p>
            )}
            {data?.last?.status === "unknown" && (
              <button onClick={() => prepare(data.last!.kind)}>
                送信範囲を再確認して再試行
              </button>
            )}
            {preview ? (
              <>
                <h2>送信内容の確認</h2>
                <p>
                  {preview.destination} ・ {preview.model}
                </p>
                {preview.pages.map((p) => (
                  <div key={p.page}>
                    PDF p. {p.page}
                    {preview.kind === "extract" ? (
                      <img
                        alt="送信画像"
                        src={"/api?book=" + id + "&page=" + p.page}
                      />
                    ) : (
                      <article>{p.text}</article>
                    )}
                  </div>
                ))}
                {preview.history.map((t, i) => (
                  <article key={i}>
                    {t.question}
                    <br />
                    {t.reply}
                  </article>
                ))}
                <article>{preview.message}</article>
                <button
                  className="primary"
                  disabled={busy || active}
                  onClick={() =>
                    action("confirm", {
                      input: preview,
                      proof: preview.proof,
                      token: preview.token,
                    })
                  }
                >
                  許可して送信
                </button>
                <button onClick={() => check(undefined)}>やめる</button>
              </>
            ) : (
              <fieldset disabled={busy || active}>
                {!sample && (
                  <>
                    <p>送る範囲（最大5ページ）</p>
                    {[from, to].map((v, i) => (
                      <label key={i}>
                        {i ? "〜" : "p."}
                        <input
                          type="number"
                          style={{ width: 90 }}
                          min={1}
                          max={b.count}
                          value={v || ""}
                          onChange={(e) => {
                            (i ? last : first)(+e.target.value);
                            omit([]);
                          }}
                        />
                      </label>
                    ))}
                    <div>
                      {Array.from(
                        { length: Math.min(5, Math.max(0, to - from + 1)) },
                        (_, i) => from + i,
                      ).map((x) => (
                        <label key={x}>
                          <input
                            type="checkbox"
                            checked={!excluded.includes(x)}
                            onChange={(e) =>
                              omit(
                                e.target.checked
                                  ? excluded.filter((v) => v !== x)
                                  : [...excluded, x],
                              )
                            }
                          />
                          {x}　
                        </label>
                      ))}
                    </div>
                  </>
                )}
                <label>
                  Claude{" "}
                  <select
                    value={model}
                    onChange={(e) => select(e.target.value)}
                  >
                    <option>sonnet</option>
                    <option>haiku</option>
                    <option>opus</option>
                  </select>
                </label>
                {!sample && (
                  <div>
                    <button onClick={() => prepare("extract")}>
                      画像を確認して抽出
                    </button>
                    <button onClick={() => prepare("generate")}>
                      本文を確認して出題
                    </button>
                  </div>
                )}
              </fieldset>
            )}
          </section>
          {data?.pending.map((q) => (
            <section key={q.id}>
              <small>採用前 ・ 初回は練習扱い</small>
              <h2>{q.body.prompt}</h2>
              {q.body.choices.map((c) => (
                <p key={c.id}>
                  {c.id === q.body.answer ? "✓ " : ""}
                  {c.label}
                </p>
              ))}
              {q.body.reason}
              <blockquote>
                p. {q.body.page}　{q.body.quote}
              </blockquote>
              <button onClick={() => go(q.body.page)}>原文を確認</button>
              {[true, false].map((accept) => (
                <button
                  key={String(accept)}
                  onClick={() => action("decide", { q: q.id, accept })}
                >
                  {accept ? "採用" : "除外"}
                </button>
              ))}
            </section>
          ))}
          <section>
            <h2>Claudeに相談</h2>
            <select
              aria-label="相談履歴"
              value={topic || ""}
              disabled={active}
              onChange={(e) => switchTo(e.target.value)}
            >
              <option value="">新しい相談</option>
              {threads?.map((t) => (
                <option key={t.thread} value={t.thread}>
                  {t.question.slice(0, 18)}
                </option>
              ))}
            </select>
            <button
              disabled={active}
              onClick={() => {
                switchTo("");
                write("");
              }}
            >
              ＋ 新規
            </button>
            <div ref={bottom} style={{ maxHeight: 450, overflowY: "auto" }}>
              {data?.turns
                .filter((t) => t.thread === topic)
                .map((t, i) => (
                  <div key={i}>
                    <blockquote>
                      {t.question}
                      <br />
                      p. {t.refs}
                    </blockquote>
                    <small>Claude ・ {t.model}</small>
                    <article>{t.reply}</article>
                  </div>
                ))}
              <article aria-live="polite">{data?.partial}</article>
            </div>
            <textarea
              disabled={!!preview || active}
              placeholder="選択範囲について質問する"
              rows={3}
              value={message}
              onChange={(e) => write(e.target.value)}
            />
            <button
              disabled={busy || active || !!preview || !message.trim()}
              onClick={() => prepare("chat")}
            >
              質問と本文を確認
            </button>
          </section>
          {!sample && (
            <button
              onClick={() => {
                if (
                  confirm(
                    "この原本・抽出本文・問題・回答履歴・復習予定・相談をすべて削除します。元に戻せません。",
                  )
                )
                  void action("delete");
              }}
            >
              教材を削除
            </button>
          )}
        </div>
      </div>
    </>
  );
}
