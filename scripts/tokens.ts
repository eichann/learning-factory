// design/tokens.json（DTCG）から src/styles の3つの CSS を作る。トークンの唯一の元は tokens.json。
// npm run tokens で書き出す。試験（tests/design.test.ts）は同じ関数で作り直し、手で直した CSS を止める。
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

type Node = { $value?: unknown; $type?: string; [k: string]: unknown };
export type Tokens = {
  primitive: Record<string, Node>;
  semantic: { light: Record<string, Node>; dark: Record<string, Node> };
  $extensions: {
    "lf.contrast": { pairs: [string, string, number][] };
    "lf.shadcn": Record<string, string>;
  };
};
export const root = join(fileURLToPath(import.meta.url), "../..");
export const readTokens = (): Tokens =>
  JSON.parse(readFileSync(join(root, "design/tokens.json"), "utf8"));

const HEADER =
  "/* 自動生成: design/tokens.json → npm run tokens。手で直さない。 */\n";

/** 葉（$value を持つもの）を [パス, 値] で返す */
function leaves(node: Node, path: string[] = []): [string[], unknown][] {
  if (node.$value !== undefined) return [[path, node.$value]];
  return Object.entries(node)
    .filter(([k]) => !k.startsWith("$"))
    .flatMap(([k, v]) => leaves(v as Node, [...path, k]));
}
const cssValue = (v: unknown) =>
  Array.isArray(v)
    ? v.map((f) => (/\s/.test(f) ? `"${f}"` : f)).join(", ")
    : String(v);
const pvar = (path: string[]) => `--p-${path.join("-")}`;
/** 字の大きさは rem で出す（利用者が文字を大きくする設定に従うため）。16px = 1rem。 */
const out = (path: string[], v: unknown) =>
  path[0] === "font" && path[1] === "size" && /^\d+(\.\d+)?px$/.test(String(v))
    ? `${parseFloat(String(v)) / 16}rem`
    : cssValue(v);

/** {color.green.700} → 原色の値（コントラストの計算用） */
export function resolve(t: Tokens, value: string): string {
  const m = /^\{(.+)\}$/.exec(value);
  if (!m) return value;
  let n: Node = t.primitive as unknown as Node;
  for (const k of m[1].split(".")) {
    n = n[k] as Node;
    if (!n) throw new Error(`参照先がない: ${value}`);
  }
  return String(n.$value);
}
function semanticValue(v: unknown) {
  const m = /^\{(.+)\}$/.exec(String(v));
  return m ? `var(${pvar(m[1].split("."))})` : String(v);
}

export function build(t: Tokens): Record<string, string> {
  const prim = leaves(t.primitive as unknown as Node)
    .map(([p, v]) => `  ${pvar(p)}: ${out(p, v)};`)
    .join("\n");
  const names = Object.keys(t.semantic.light).filter((k) => !k.startsWith("$"));
  const dark = Object.keys(t.semantic.dark).filter((k) => !k.startsWith("$"));
  const missing = names.filter((n) => !dark.includes(n)).concat(dark.filter((n) => !names.includes(n)));
  if (missing.length) throw new Error(`light と dark で名前が揃っていない: ${missing}`);
  const block = (mode: "light" | "dark") =>
    names.map((n) => `  --lf-${n}: ${semanticValue(t.semantic[mode][n].$value)};`).join("\n");
  const theme =
    `:root,\n[data-theme="light"] {\n  color-scheme: light;\n${block("light")}\n}\n` +
    `[data-theme="dark"] {\n  color-scheme: dark;\n${block("dark")}\n}\n`;
  const shadcn = Object.entries(t.$extensions["lf.shadcn"])
    .filter(([k]) => !k.startsWith("$"))
    .map(([k, v]) => `  --color-${k}: var(--lf-${v});`)
    .join("\n");
  const sizes = Object.keys((t.primitive.font.size as Node)).filter((k) => !k.startsWith("$"));
  const lh: Record<string, string> = { xs: "1.5", sm: "1.6", base: "1.8", lg: "1.7", xl: "1.6", "2xl": "1.5", "3xl": "1.45", "4xl": "1.2" };
  const bridge = `/* shadcn/ui と Tailwind の名前を、意味の層（--lf-*）につなぐ。Tailwind の既定の色・字の大きさ・角丸・影は消す。 */
@theme {
  --color-*: initial;
  --text-*: initial;
  --radius-*: initial;
  --shadow-*: initial;
}
@theme inline {
${names.map((n) => `  --color-${n}: var(--lf-${n});`).join("\n")}
${shadcn}
  --spacing: var(--p-size-unit);
  --spacing-tap: var(--p-size-tap);
  --container-content: var(--p-size-content);
  --container-page: var(--p-size-page);
${Object.keys(t.primitive.radius as Node).filter((k) => !k.startsWith("$")).map((k) => `  --radius-${k}: var(--p-radius-${k});`).join("\n")}
  --font-sans: var(--p-font-family-gothic);
  --font-serif: var(--p-font-family-mincho);
  --font-mono: var(--p-font-family-mono);
${sizes.map((k) => `  --text-${k}: var(--p-font-size-${k});\n  --text-${k}--line-height: ${lh[k] ?? "1.6"};`).join("\n")}
  --shadow-sm: var(--p-shadow-sm);
  --shadow-md: var(--p-shadow-md);
  --default-transition-duration: var(--p-duration-base);
}
`;
  return {
    "src/styles/primitives.css": `${HEADER}/* ① 原色と寸法。部品から直接使わない。 */\n:root {\n${prim}\n}\n`,
    "src/styles/theme.css": `${HEADER}/* ② 意味の名前。部品はここ（とその橋）だけを使う。 */\n${theme}`,
    "src/styles/tailwind-bridge.css": HEADER + bridge,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const [file, css] of Object.entries(build(readTokens()))) {
    writeFileSync(join(root, file), css);
    console.log("書き出し:", file);
  }
}
