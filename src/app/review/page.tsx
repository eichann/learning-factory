"use client";
// movie-factory の4つの関門を、1つの画面で確かめる。
// FB は場所ごとに書きため、最後にまとめて動画フォルダへ保存する（AI は会話の中で読む）。
import "../study.css";
import "./review.css";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { post } from "./api";
import { Frame, MARKS, Play, type BoardWindow, type RawScene } from "./board";
import { Flip } from "./flip";
import type { listVideos, openVideo, saveFeedback } from "../../server/review";

type Video = ReturnType<typeof openVideo>;
type Item = { key: string; where: string; text: string; t?: number };
type Draft = { items: Item[]; note: string };
type Gate = 1 | 2 | 3 | 4;
type Scene = {
  id: string;
  title: string;
  patterns: { name: string; idea?: string }[];
};
const gateNames: Record<Gate, string> = {
  1: "台本",
  2: "絵コンテ",
  3: "最初の3分の1",
  4: "完成",
};
const empty: Draft = { items: [], note: "" };

const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const store = (name: string, gate: Gate) => `lf-review:${name}:${gate}`;
const sbBase = (name: string) =>
  `/review-files/${encodeURIComponent(name)}/storyboard/`;
const sbPath = (name: string) => sbBase(name) + "index.html";

// 絵コンテHTMLが localStorage に残す選択（★と「この案を選ぶ」）を文にする。
function storyboardPicks(name: string, scenes: Scene[]) {
  let picks: Record<string, boolean> = {};
  try {
    picks = JSON.parse(localStorage.getItem("mf-sb-" + sbPath(name)) || "{}");
  } catch {}
  const title = (id: string) => {
    const [sc, n] = id.split("-");
    const s = scenes.find((x) => x.id === sc);
    const p = s?.patterns[Number(n) - 1];
    return s ? `${s.title} 案${n}（${p?.name ?? ""}）` : id;
  };
  return Object.keys(picks).map((k) =>
    k.startsWith("dir:")
      ? `この案を選ぶ：${title(k.slice(4))}`
      : `★ ${title(k.split(":")[0])} の ${"①②③④⑤⑥"[Number(k.split(":")[1])] ?? ""}`,
  );
}

export default function Review() {
  const [list, setList] = useState<ReturnType<typeof listVideos>>([]);
  const [video, setVideo] = useState<Video | null>(null);
  const [gate, setGate] = useState<Gate>(1);
  const [draft, setDraft] = useState<Draft>(empty);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<ReturnType<typeof saveFeedback> | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const focus = useRef("");

  const open = useCallback(async (name: string) => {
    setError("");
    try {
      const v = await post<Video>({ type: "open", name });
      setVideo(v);
      history.replaceState(null, "", "?video=" + encodeURIComponent(name));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    (async () => {
      try {
        const l = await post<ReturnType<typeof listVideos>>({ type: "list" });
        setList(l);
        const query = new URLSearchParams(location.search);
        const want = query.get("video"),
          at = Number(query.get("gate"));
        const gates: Gate[] = [1, 2, 3, 4];
        setGate(gates.find((g) => g === at) ?? 1);
        const first = l.find((v) => v.name === want) ?? l[0];
        if (first) await open(first.name);
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [open]);

  // 書きかけは端末に残す（閉じても消えない）。送ったら空にする。
  // 送った後に動画の情報を読み直しても、書きかけと「保存しました」は保つ
  const name = video?.name;
  useEffect(() => {
    if (!name) return;
    try {
      setDraft(
        JSON.parse(localStorage.getItem(store(name, gate)) || "null") ?? empty,
      );
    } catch {
      setDraft(empty);
    }
    setSent(null);
  }, [name, gate]);
  const update = (next: (d: Draft) => Draft) =>
    setDraft((d) => {
      const n = next(d);
      if (video)
        localStorage.setItem(store(video.name, gate), JSON.stringify(n));
      return n;
    });
  const write = (key: string, where: string, text: string, t?: number) =>
    update((d) => {
      const has = d.items.some((i) => i.key === key);
      const items = has
        ? d.items.map((i) => (i.key === key ? { ...i, text } : i))
        : [...d.items, { key, where, text, t }];
      return { ...d, items };
    });
  const remove = (key: string) =>
    update((d) => ({ ...d, items: d.items.filter((i) => i.key !== key) }));
  const add = (key: string, where: string, t?: number) => {
    focus.current = key;
    if (!draft.items.some((i) => i.key === key)) write(key, where, "", t);
  };

  // 絵コンテ（枠の中でも別のタブでも）で選び直したら読み直す
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const again = () => setTick((t) => t + 1);
    addEventListener("storage", again);
    addEventListener("focus", again);
    return () => {
      removeEventListener("storage", again);
      removeEventListener("focus", again);
    };
  }, []);
  const picks = useMemo(
    () => (video && gate === 2 ? storyboardPicks(video.name, scenes) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [video, gate, scenes, tick],
  );
  const filled = draft.items.filter((i) => i.text.trim());

  async function send() {
    if (!video) return;
    setBusy(true);
    setError("");
    try {
      const r = await post<ReturnType<typeof saveFeedback>>({
        type: "save",
        feedback: {
          name: video.name,
          gate,
          note: draft.note,
          picks,
          items: filled.map(({ where, text }) => ({ where, text })),
        },
      });
      await navigator.clipboard?.writeText(r.prompt).catch(() => {});
      update(() => empty);
      setSent(r);
      setVideo(await post<Video>({ type: "open", name: video.name }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="review">
      <header className="top">
        <a className="brand" href="/">
          Learning Factory
        </a>
        <label className="pick">
          <span>動画</span>
          <select
            value={video?.name ?? ""}
            onChange={(e) => open(e.target.value)}
          >
            {list.map((v) => (
              <option key={v.name} value={v.name}>
                {v.title || v.name}
              </option>
            ))}
          </select>
        </label>
        <a href="/admin">工房の管理へ</a>
      </header>
      {video && (
        <nav className="gates" aria-label="関門">
          {([1, 2, 3, 4] as Gate[]).map((g) => (
            <button
              key={g}
              aria-current={g === gate ? "step" : undefined}
              onClick={() => setGate(g)}
            >
              <b>関門{g}</b>
              {gateNames[g]}
            </button>
          ))}
        </nav>
      )}
      {error && (
        <p className="trouble" role="alert">
          {error}
        </p>
      )}
      {!video && !error && list.length === 0 && (
        <p className="empty">
          確認できる動画がありません。movie-factory
          で台本（story.json）を作ると、ここに出ます。
        </p>
      )}
      {video && (
        <div className="desk">
          <section className="stage" aria-label={gateNames[gate]}>
            {gate === 1 && (
              <Script
                video={video}
                draft={draft}
                add={add}
                write={write}
                focus={focus}
              />
            )}
            {gate === 2 && (
              <Storyboard
                video={video}
                setScenes={setScenes}
                add={add}
                write={write}
                remove={remove}
                draft={draft}
                repick={() => setTick((t) => t + 1)}
              />
            )}
            {(gate === 3 || gate === 4) && (
              <Player video={video} gate={gate} add={add} draft={draft} />
            )}
          </section>
          <aside className="tray" aria-label="書いたFB">
            <h2>
              FB <small>{filled.length}件</small>
            </h2>
            <label className="note">
              <span>全体について</span>
              <textarea
                rows={3}
                value={draft.note}
                placeholder="全体を通して感じたこと"
                onChange={(e) =>
                  update((d) => ({ ...d, note: e.target.value }))
                }
              />
            </label>
            {picks.length > 0 && (
              <div className="picked">
                <h3>絵コンテで選んだもの</h3>
                <ul>
                  {picks.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            )}
            <ol className="items">
              {[...draft.items]
                .sort((a, b) => (a.t ?? 0) - (b.t ?? 0))
                .map((i) => (
                  <li key={i.key}>
                    <div className="where">
                      <span>{i.where}</span>
                      <button
                        className="text"
                        onClick={() => remove(i.key)}
                        aria-label={i.where + "のFBを消す"}
                      >
                        消す
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={i.text}
                      autoFocus={focus.current === i.key}
                      onFocus={() => (focus.current = "")}
                      placeholder="気づいたこと"
                      onChange={(e) => write(i.key, i.where, e.target.value)}
                    />
                  </li>
                ))}
            </ol>
            {draft.items.length === 0 && (
              <p className="hint">
                {gate === 1
                  ? "一言をクリックすると、そこにFBを書けます。"
                  : gate === 2
                    ? "案の横の「FBを書く」から書けます。★と「この案を選ぶ」も一緒に送ります。"
                    : "再生中に「ここにFB」を押すと、秒数とその時の一言が付きます。"}
              </p>
            )}
            <button
              className="main send"
              disabled={
                busy || (!filled.length && !draft.note.trim() && !picks.length)
              }
              onClick={send}
            >
              {busy ? "保存しています" : "まとめてAIに送る"}
            </button>
            {sent && (
              <div className="sent" role="status">
                <p>
                  <b>{sent.count}件を保存しました。</b>
                  Claude Code に貼る文をコピーしました。
                </p>
                <code>{sent.file}</code>
              </div>
            )}
            {video.sent.length > 0 && (
              <details className="history">
                <summary>送ったFB（{video.sent.length}）</summary>
                <ul>
                  {video.sent.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </details>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

type Add = (key: string, where: string, t?: number) => void;

function Script({
  video,
  draft,
  add,
  write,
  focus,
}: {
  video: Video;
  draft: Draft;
  add: Add;
  write: (key: string, where: string, text: string) => void;
  focus: React.RefObject<string>;
}) {
  const chars = video.chapters.reduce(
    (a, c) => a + c.beats.reduce((x, b) => x + b.cap.length, 0),
    0,
  );
  return (
    <div className="script">
      <div className="lead">
        <h1>{video.title}</h1>
        {video.goal && <p className="goal">ゴール：{video.goal}</p>}
        <p className="meta">
          {video.chapters.reduce((a, c) => a + c.beats.length, 0)}の一言、字幕{" "}
          {chars.toLocaleString()}字。字幕÷6.5秒で約
          {Math.round((chars / 6.5 / 60) * 10) / 10}分
        </p>
      </div>
      {video.chapters.map((c) => (
        <section key={c.id} className="chapter">
          <h2>
            {c.no && <span className="no">{c.no}</span>}
            {c.title}
          </h2>
          <ol>
            {c.beats.map((b) => {
              const key = "beat:" + b.label;
              const where = `${b.label}「${b.cap.slice(0, 24)}${b.cap.length > 24 ? "…" : ""}」`;
              const item = draft.items.find((i) => i.key === key);
              return (
                <li key={key} className={item ? "beat on" : "beat"}>
                  <button
                    className="line"
                    onClick={() => add(key, where)}
                    aria-label={`${b.label}にFBを書く`}
                  >
                    <span className="label">{b.label}</span>
                    <span className="cap">
                      {b.cap}
                      {b.pause > 0 && (
                        <span className="pause">{b.pause}秒止める</span>
                      )}
                    </span>
                    <span className="know">{b.know}</span>
                  </button>
                  {item && (
                    <textarea
                      rows={2}
                      value={item.text}
                      autoFocus={focus.current === key}
                      onFocus={() => (focus.current = "")}
                      placeholder={`${b.label} へのFB`}
                      onChange={(e) => write(key, where, e.target.value)}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

// 絵コンテは、机では案を並べて比べ、スマホでは1画面に1場面ずつめくる
// 横に回したスマホも同じ見せ方のままにする（幅だけで分けると、回した時に場面1へ戻ってしまう）
const narrow = "(max-width: 720px), (pointer: coarse) and (max-height: 500px)";
const usePhone = () =>
  useSyncExternalStore(
    (f) => {
      const m = matchMedia(narrow);
      m.addEventListener("change", f);
      return () => m.removeEventListener("change", f);
    },
    () => matchMedia(narrow).matches,
    () => false,
  );

function Storyboard({
  video,
  setScenes,
  add,
  write,
  remove,
  draft,
  repick,
}: {
  video: Video;
  setScenes: (s: Scene[]) => void;
  add: Add;
  write: (key: string, where: string, text: string) => void;
  remove: (key: string) => void;
  draft: Draft;
  repick: () => void;
}) {
  const [raw, setRaw] = useState<RawScene[]>([]);
  const [paper, setPaper] = useState("#fbfbf9");
  const [picks, setPicks] = useState<Record<string, boolean>>({});
  const [play, setPlay] = useState<{ s: number; p: number; k: number } | null>(
    null,
  );
  const key = "mf-sb-" + sbPath(video.name);
  const load = () => {
    try {
      setPicks(JSON.parse(localStorage.getItem(key) || "{}"));
    } catch {
      setPicks({});
    }
  };
  useEffect(() => {
    load();
    // 元の絵コンテ（別のタブ）で選び直したときも読み直す
    addEventListener("storage", load);
    return () => removeEventListener("storage", load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const phone = usePhone();
  const save = (next: Record<string, boolean>) => {
    localStorage.setItem(key, JSON.stringify(next));
    setPicks(next);
    repick();
  };
  const toggle = (k: string) => {
    const next = { ...picks };
    if (next[k]) delete next[k];
    else next[k] = true;
    save(next);
  };
  if (!video.storyboard)
    return (
      <p className="empty">
        まだ絵コンテがありません。台本が決まると、ここに案が並びます。
      </p>
    );
  const read = (f: HTMLIFrameElement) => {
    const w = f.contentWindow as BoardWindow | null;
    const all = w?.SCENES ?? [];
    setRaw(all);
    if (w?.C?.paper) setPaper(w.C.paper);
    setScenes(
      all.map((s) => ({
        id: s.id,
        title: s.title,
        patterns: s.patterns.map((p) => ({ name: p.name, idea: p.idea })),
      })),
    );
  };
  return (
    <div className="board">
      {/* 絵コンテの関数を読み込むためだけの枠（見せない）。元のページごと読むと、外の書体が遅い時に全部待たされる */}
      <iframe
        title="絵コンテの読み込み"
        className="loader"
        srcDoc={["kit.js", "scenes.js"]
          .map((f) => `<script src="${sbBase(video.name)}${f}"></script>`)
          .join("")}
        onLoad={(e) => read(e.currentTarget)}
        aria-hidden="true"
        tabIndex={-1}
      />
      {phone && raw.length > 0 && (
        <Flip
          key={video.name}
          scenes={raw}
          paper={paper}
          picks={picks}
          save={save}
          text={(k) => draft.items.find((i) => i.key === k)?.text}
          write={write}
          remove={remove}
        />
      )}
      {!phone && (
        <p className="hint">
          場面ごとに案を並べています。▶で動きを確かめ、良いコマに★、良い案に「この案を選ぶ」。{" "}
          <a href={sbPath(video.name)} target="_blank" rel="noreferrer">
            元の絵コンテを開く
          </a>
        </p>
      )}
      {raw.length === 0 && (
        <p className="empty">絵コンテを読み込んでいます。</p>
      )}
      {!phone && raw.length > 0 && (
        <nav className="jump" aria-label="場面">
          {raw.map((s) => (
            <a key={s.id} href={"#sb-" + s.id}>
              {s.title}
            </a>
          ))}
        </nav>
      )}
      {!phone &&
        raw.map((sc, si) => (
          <section key={sc.id} id={"sb-" + sc.id} className="sbscene">
            <h2>{sc.title}</h2>
            <ol className="knows">
              {sc.beats.map((b, k) => (
                <li key={k}>
                  <span className="mk">{MARKS[k]}</span>
                  <b>{b.know}</b>
                  <small>{b.say}</small>
                </li>
              ))}
            </ol>
            {sc.patterns.map((pt, pi) => {
              const id = `${sc.id}-${pi + 1}`;
              const fbKey = `scene:${id}`;
              const writing = draft.items.some((x) => x.key === fbKey);
              const chosen = !!picks["dir:" + id];
              return (
                <article key={id} className={chosen ? "pattern on" : "pattern"}>
                  <header>
                    <div>
                      <h3>
                        案{pi + 1}　{pt.name}
                      </h3>
                      {pt.idea && <p>{pt.idea}</p>}
                    </div>
                    <div className="acts">
                      <button onClick={() => setPlay({ s: si, p: pi, k: 0 })}>
                        ▶ 再生
                      </button>
                      <button
                        className={chosen ? "main" : ""}
                        aria-pressed={chosen}
                        onClick={() => toggle("dir:" + id)}
                      >
                        {chosen ? "選んだ案" : "この案を選ぶ"}
                      </button>
                      <button
                        disabled={writing}
                        onClick={() =>
                          add(fbKey, `${sc.title} 案${pi + 1}（${pt.name}）`)
                        }
                      >
                        {writing ? "FBを書いています" : "FBを書く"}
                      </button>
                    </div>
                  </header>
                  <ol className="panels">
                    {pt.panels.map((f, k) => {
                      const pk = `${id}:${k}`;
                      return (
                        <li key={k} className={picks[pk] ? "star" : ""}>
                          <button
                            className="frame"
                            aria-pressed={!!picks[pk]}
                            aria-label={`案${pi + 1}の${MARKS[k]}に★`}
                            onClick={() => toggle(pk)}
                          >
                            <Frame body={f(1, true)} paper={paper} />
                            <span className="badge">★</span>
                          </button>
                          <p>
                            <span className="mk">{MARKS[k]}</span>
                            {pt.notes?.[k]}
                          </p>
                        </li>
                      );
                    })}
                  </ol>
                </article>
              );
            })}
          </section>
        ))}
      {play && raw[play.s] && (
        <Play
          scene={raw[play.s]}
          pattern={play.p}
          step={play.k}
          paper={paper}
          go={(k) => setPlay({ ...play, k })}
          close={() => setPlay(null)}
        />
      )}
    </div>
  );
}

function Player({
  video,
  gate,
  add,
  draft,
}: {
  video: Video;
  gate: 3 | 4;
  add: Add;
  draft: Draft;
}) {
  const [path, setPath] = useState(video.videos[0]?.path ?? "");
  const ref = useRef<HTMLVideoElement>(null);
  const beatAt = useCallback(
    (t: number) => {
      let hit = "";
      for (const b of video.timeline) if (t >= b.start - 0.25) hit = b.label;
      return hit;
    },
    [video],
  );
  const mark = useCallback(() => {
    const v = ref.current;
    if (!v) return;
    v.pause();
    const t = Math.round(v.currentTime * 10) / 10;
    const b = beatAt(t);
    add(`t:${path}:${t}`, `${clock(t)}${b ? `（${b}）` : ""}`, t);
  }, [add, beatAt, path]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("textarea, input, select")) return;
      if (e.key === "c") {
        e.preventDefault();
        mark();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [mark]);
  if (!video.videos.length)
    return (
      <p className="empty">
        まだ動画がありません。{gate === 3 ? "最初の3分の1" : "完成版"}
        を書き出すと、ここで再生できます。
      </p>
    );
  const marks = draft.items.filter(
    (i) => i.t != null && i.key.startsWith(`t:${path}:`),
  );
  return (
    <div className="player">
      <label className="pick">
        <span>見る動画</span>
        <select value={path} onChange={(e) => setPath(e.target.value)}>
          {video.videos.map((v) => (
            <option key={v.path} value={v.path}>
              {v.path}（{Math.round(v.size / 1e6)}MB）
            </option>
          ))}
        </select>
      </label>
      <video
        ref={ref}
        key={path}
        controls
        preload="metadata"
        src={`/review-files/${encodeURIComponent(video.name)}/${path
          .split("/")
          .map(encodeURIComponent)
          .join("/")}`}
      />
      <div className="mark">
        <button className="main" onClick={mark}>
          ここにFB
        </button>
        <small>
          キーボードの C
          でも書けます。一時停止して、秒数とその時の一言が付きます。
        </small>
      </div>
      {marks.length > 0 && (
        <ul className="marks" aria-label="FBを書いた場所">
          {marks.map((i) => (
            <li key={i.key}>
              <button
                className="text"
                onClick={() => {
                  if (ref.current)
                    ref.current.currentTime = Math.max(0, (i.t ?? 0) - 2);
                }}
              >
                {i.where}へ戻る
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
