"use client";
import { useEffect, useState } from "react";

// movie-factory の絵コンテ（scenes.js）の中身。枠の中で読み込み、コマの絵はその関数で描く
type Panel = (t: number, still: boolean) => string;
export type RawScene = {
  id: string;
  title: string;
  beats: { know: string; say: string }[];
  patterns: {
    name: string;
    dim?: string;
    idea?: string;
    notes?: string[];
    panels: Panel[];
  }[];
};
export type BoardWindow = Window & {
  SCENES?: RawScene[];
  C?: { paper: string };
};
export const MARKS = "①②③④⑤⑥⑦⑧⑨";

export function Frame({ body, paper }: { body: string; paper: string }) {
  return (
    <svg
      viewBox="0 0 1280 720"
      role="img"
      dangerouslySetInnerHTML={{
        __html: `<rect width="1280" height="720" fill="${paper}"/>${body}`,
      }}
    />
  );
}

// 案を大きく再生する。1コマ約2.5秒で動き、▶次 で次の一言へ
export function Play({
  scene,
  pattern,
  step,
  paper,
  go,
  close,
}: {
  scene: RawScene;
  pattern: number;
  step: number;
  paper: string;
  go: (k: number) => void;
  close: () => void;
}) {
  const pt = scene.patterns[pattern];
  const [t, setT] = useState(0);
  const [run, setRun] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tickf = () => {
      const u = Math.min(1, (performance.now() - start) / 2500);
      setT(u);
      if (u < 1) raf = requestAnimationFrame(tickf);
    };
    raf = requestAnimationFrame(tickf);
    return () => cancelAnimationFrame(raf);
  }, [step, run]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight" && step < pt.panels.length - 1) go(step + 1);
      if (e.key === "ArrowLeft" && step > 0) go(step - 1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [step, pt, go, close]);
  const last = pt.panels.length - 1;
  return (
    <div
      className="playing"
      role="dialog"
      aria-label={`${scene.title} 案${pattern + 1}の再生`}
    >
      <div className="screen">
        <Frame body={pt.panels[step](t, false)} paper={paper} />
      </div>
      <p className="say">
        <span className="mk">{MARKS[step]}</span>
        {scene.beats[step]?.say}
      </p>
      <div className="ctl">
        <button disabled={step === 0} onClick={() => go(step - 1)}>
          ◀ 前
        </button>
        <button onClick={() => setRun((r) => r + 1)}>もう一度</button>
        <button disabled={step === last} onClick={() => go(step + 1)}>
          次 ▶
        </button>
        <button className="main" onClick={close}>
          閉じる
        </button>
      </div>
    </div>
  );
}
