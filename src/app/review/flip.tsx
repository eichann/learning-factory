"use client";
// スマホの絵コンテ：1画面に1場面。横に払うと別の案、押すと横向きの全画面で大きく見る。
// 答えは「この案」か「直したい」。直したいは、よくある指摘を押すだけでも送れる。
import { useEffect, useRef, useState } from "react";
import { Frame, MARKS, Play, type RawScene } from "./board";

const REASONS = [
  "何を伝えたいか分からない",
  "文字が多い・小さい",
  "動きが分かりにくい",
  "たとえが合わない",
  "話す順番と違う",
  "要らない飾りがある",
];
const STEP = 2500, // 1コマの動き
  HOLD = 900; // 動き終わってから次へ進むまで

export function Flip({
  scenes,
  paper,
  picks,
  save,
  text,
  write,
  remove,
}: {
  scenes: RawScene[];
  paper: string;
  picks: Record<string, boolean>;
  save: (next: Record<string, boolean>) => void;
  text: (key: string) => string | undefined;
  write: (key: string, where: string, text: string) => void;
  remove: (key: string) => void;
}) {
  const [at, setAt] = useState({ s: 0, p: 0 });
  const [big, setBig] = useState<number | null>(null);
  const [step, setStep] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; y: number } | null>(null);

  const scene = scenes[at.s],
    pattern = scene.patterns[at.p],
    id = `${scene.id}-${at.p + 1}`,
    key = `scene:${id}`,
    where = `${scene.title} 案${at.p + 1}（${pattern.name}）`,
    said = text(key),
    chosen = !!picks["dir:" + id];
  const move = (s: number, p: number) => {
    setAt({ s, p });
    setStep(0);
  };
  const turn = (s: number) => {
    move(s, 0);
    top.current?.scrollIntoView({ block: "start" });
  };
  const answered = (s: RawScene) =>
    s.patterns.some(
      (_, i) =>
        picks[`dir:${s.id}-${i + 1}`] || text(`scene:${s.id}-${i + 1}`)?.trim(),
    );
  const done = scenes.filter(answered).length;

  // 1つの場面で選べる案は1つ
  const choose = () => {
    const next = { ...picks };
    scene.patterns.forEach((_, i) => delete next[`dir:${scene.id}-${i + 1}`]);
    if (!chosen) next["dir:" + id] = true;
    save(next);
  };
  const lines = (said ?? "").split("\n");
  const reason = (r: string) =>
    write(
      key,
      where,
      (lines.includes(r)
        ? lines.filter((l) => l !== r)
        : [r, ...lines.filter(Boolean)]
      ).join("\n"),
    );

  return (
    <>
      <div className="flip" ref={top}>
        <p className="count">
          <span>
            場面 {at.s + 1} / {scenes.length}
          </span>
          <span>答えた場面 {done}</span>
        </p>
        <h2>{scene.title}</h2>
        <div className="plans" role="group" aria-label="案">
          {scene.patterns.map((p, i) => (
            <button
              key={i}
              aria-pressed={i === at.p}
              onClick={() => move(at.s, i)}
            >
              案{i + 1}
              {picks[`dir:${scene.id}-${i + 1}`] ? " ✓" : ""}
            </button>
          ))}
        </div>
        <div
          className="show"
          onTouchStart={(e) =>
            (from.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY,
            })
          }
          onTouchEnd={(e) => {
            const a = from.current,
              b = e.changedTouches[0];
            from.current = null;
            if (!a || Math.abs(b.clientX - a.x) < 50) return;
            if (Math.abs(b.clientX - a.x) < 2 * Math.abs(b.clientY - a.y))
              return;
            const p = at.p + (b.clientX < a.x ? 1 : -1);
            if (scene.patterns[p]) move(at.s, p);
          }}
        >
          <Loop
            key={id}
            panels={pattern.panels}
            paper={paper}
            step={step}
            go={setStep}
            open={() => setBig(step)}
            label={`${where} を大きく見る`}
          />
        </div>
        <div className="steps" role="group" aria-label="コマ">
          {pattern.panels.map((_, k) => (
            <button
              key={k}
              aria-pressed={k === step}
              aria-label={`${k + 1}コマ目`}
              onClick={() => setStep(k)}
            >
              {MARKS[k]}
            </button>
          ))}
        </div>
        <p className="know">{scene.beats[step]?.know}</p>
        <p className="say">{scene.beats[step]?.say}</p>
        <p className="plan">
          <b>{pattern.name}</b>
          {pattern.idea && <>：{pattern.idea}</>}
        </p>
        <div className="judge">
          <button
            className={chosen ? "main" : ""}
            aria-pressed={chosen}
            onClick={choose}
          >
            {chosen ? "✓ この案" : "この案がいい"}
          </button>
          <button
            aria-pressed={said !== undefined}
            onClick={() =>
              said === undefined ? write(key, where, "") : remove(key)
            }
          >
            {said === undefined ? "直したい" : "✕ 直したいをやめる"}
          </button>
        </div>
        {said !== undefined && (
          <div className="why">
            <div className="reasons" role="group" aria-label="直したい理由">
              {REASONS.map((r) => (
                <button
                  key={r}
                  aria-pressed={lines.includes(r)}
                  onClick={() => reason(r)}
                >
                  {r}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={said}
              aria-label={where + " で直したいこと"}
              placeholder="気づいたこと（上を押すだけでも送れます）"
              onChange={(e) => write(key, where, e.target.value)}
            />
          </div>
        )}
        <div className="turn">
          <button disabled={at.s === 0} onClick={() => turn(at.s - 1)}>
            前の場面
          </button>
          {at.s < scenes.length - 1 ? (
            <button className="main" onClick={() => turn(at.s + 1)}>
              次の場面
            </button>
          ) : (
            <button
              className="main"
              onClick={() => document.querySelector(".tray")?.scrollIntoView()}
            >
              まとめて見る
            </button>
          )}
        </div>
      </div>
      {big !== null && (
        <Play
          scene={scene}
          pattern={at.p}
          step={big}
          paper={paper}
          go={setBig}
          close={() => setBig(null)}
        />
      )}
    </>
  );
}

/** コマを順に動かし、最後のコマで止まる。動きを減らす設定の端末では、動かさずに最後の形を見せる */
function Loop({
  panels,
  paper,
  step,
  go,
  open,
  label,
}: {
  panels: RawScene["patterns"][number]["panels"];
  paper: string;
  step: number;
  go: (k: number) => void;
  open: () => void;
  label: string;
}) {
  const [t, setT] = useState(1);
  const last = step === panels.length - 1;
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setT(1);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = () => {
      const ms = performance.now() - start;
      setT(Math.min(1, ms / STEP));
      if (ms < STEP) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const next = last ? 0 : window.setTimeout(() => go(step + 1), STEP + HOLD);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(next);
    };
  }, [step, last, go]);
  return (
    <button className="frame" aria-label={label} onClick={open}>
      <Frame body={panels[step](t, false)} paper={paper} />
      <span className="zoom">押すと大きく</span>
    </button>
  );
}
