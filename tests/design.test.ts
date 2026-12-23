// デザインシステムの決まりを機械で止める。
// ① 生成した CSS が tokens.json と一致する ② 文字と背景の組がAA（light・dark）③ 部品に生の値を書かない
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  build,
  readTokens,
  resolve,
  root,
  type Tokens,
} from "../scripts/tokens";

const tokens = readTokens();

test("src/styles の CSS は design/tokens.json から作った通り（手で直していない）", () => {
  for (const [file, css] of Object.entries(build(tokens)))
    assert.equal(
      readFileSync(join(root, file), "utf8"),
      css,
      `${file} が古い。npm run tokens を実行する`,
    );
});

function rgb(hex: string): [number, number, number, number] {
  const h = hex.replace("#", "");
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
  if (h.length !== 6 && h.length !== 8)
    throw new Error(`色として読めない: ${hex}`);
  return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
}
const lum = ([r, g, b]: number[]) =>
  [r, g, b]
    .map((c) => c / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
export function ratio(fg: string, bg: string) {
  const [a, b] = [lum(rgb(fg)), lum(rgb(bg))].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}
export function contrastFailures(t: Tokens) {
  const bad: string[] = [];
  for (const mode of ["light", "dark"] as const)
    for (const [fg, bg, min] of t.$extensions["lf.contrast"].pairs) {
      const c = (n: string) => {
        const node = t.semantic[mode][n];
        if (!node) throw new Error(`${mode} に ${n} がない`);
        return resolve(t, String(node.$value));
      };
      const r = ratio(c(fg), c(bg));
      if (r < min)
        bad.push(
          `${mode}: ${fg} / ${bg} = ${r.toFixed(2)}（${min} 以上が必要）`,
        );
    }
  return bad;
}

test("文字と背景の組はすべて決めた比以上（AA。light と dark）", () => {
  const pairs = tokens.$extensions["lf.contrast"].pairs.length;
  assert.ok(pairs >= 20, "調べる組が少なすぎる");
  assert.deepEqual(contrastFailures(tokens), []);
});

test("コントラストの試験は、弱い色にすると落ちる（自分を試す）", () => {
  const broken: Tokens = structuredClone(tokens);
  broken.semantic.light["ink-muted"] = { $value: "{color.neutral.300}" };
  assert.ok(
    contrastFailures(broken).some((m) => m.startsWith("light: ink-muted")),
  );
});

// ③ 部品に生の値を書かない
const RULES: [RegExp, string][] = [
  [/#[0-9a-fA-F]{3,8}\b/, "色の直書き"],
  [/\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/, "色の直書き"],
  [
    /\[[^\]\s]*\d(?:px|rem|em|ms|s|%|vw|vh|dvh|svh|lvh)[^\]\s]*\]/,
    "Tailwind の任意値（[12px] など）",
  ],
  [
    /\b(?:bg|text|border|ring|fill|stroke|outline|from|to|via|divide|decoration|shadow|accent|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)(?:-\d{2,3})?\b/,
    "Tailwind の既定の色（意味の名前を使う）",
  ],
  [/style=\{\{[^}]*\b\d+(?:px|rem|ms)\b/, "style 属性に寸法の直書き"],
  [/var\(--p-/, "原色（--p-*）を部品から直接使っている"],
];
export function lint(src: string) {
  const out: string[] = [];
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .forEach((line, i) => {
      if (/^\s*\/\//.test(line) || /lint-ok/.test(line)) return;
      for (const [re, why] of RULES)
        if (re.test(line))
          out.push(`${i + 1}: ${why}: ${line.trim().slice(0, 80)}`);
    });
  return out;
}
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory()
      ? walk(p)
      : /\.(tsx|ts|css)$/.test(f)
        ? [p]
        : [];
  });

test("部品とカタログと学習の画面に色・寸法の生の値がない", () => {
  const files = [
    ...walk(join(root, "src/components")),
    ...walk(join(root, "src/app/design")),
    ...walk(join(root, "src/app/_study")),
    join(root, "src/app/page.tsx"),
  ];
  assert.ok(files.length >= 10, "調べる部品が見つからない");
  const bad = files.flatMap((f) =>
    lint(readFileSync(f, "utf8")).map(
      (m) => `${f.slice(root.length + 1)}:${m}`,
    ),
  );
  assert.deepEqual(bad, []);
});

test("生の値の検査は、直書きすると落ちる（自分を試す）", () => {
  assert.equal(lint('<div className="bg-surface p-4 text-ink" />').length, 0);
  assert.ok(lint('<div className="text-[13px]" />').length > 0);
  assert.ok(lint('<div className="max-h-[85dvh] w-[250vw]" />').length > 0);
  assert.ok(lint('<div className="bg-red-500" />').length > 0);
  assert.ok(lint("color: #fff;").length > 0);
  assert.ok(
    lint("<i style={{ width: 12px }} />".replace("12px", "12px")).length > 0,
  );
});
