// 本文の差し込み（::video[id]{from to}・::quiz[id]・::figure[name]）の読み方。登録の検査と画面の両方がここを使う。
// 行の頭に書いた物だけを差し込みとして読む。``` で囲んだコードの中は読まない。

export const embedKinds = ["video", "quiz", "figure"] as const;
export type EmbedKind = (typeof embedKinds)[number];
export type Embed = {
  kind: string;
  name: string;
  options: string;
  line: number;
};
export type Segment =
  | { type: "markdown"; text: string }
  | { type: "embed"; kind: EmbedKind; name: string; options: string };

const isKind = (k: string): k is EmbedKind =>
  (embedKinds as readonly string[]).includes(k);
const line = /^::(\w+)(?:\[([^\]]*)\])?(?:\{([^}]*)\})?\s*$/;
const fence = /^\s*(```|~~~)/;

/** 差し込みの一覧（知らない種類も含む。検査はこの一覧で行う） */
export function embeds(markdown: string): Embed[] {
  const out: Embed[] = [];
  let inCode = false;
  markdown.split("\n").forEach((l, i) => {
    if (fence.test(l)) inCode = !inCode;
    else if (!inCode) {
      const m = line.exec(l);
      if (m)
        out.push({
          kind: m[1],
          name: m[2] ?? "",
          options: m[3] ?? "",
          line: i + 1,
        });
    }
  });
  return out;
}

/** 本文を、ふつうの文と差し込みの並びに分ける（画面用）。知らない種類は文として残す */
export function segments(markdown: string): Segment[] {
  const out: Segment[] = [];
  let buf: string[] = [];
  let inCode = false;
  const flush = () => {
    const text = buf.join("\n");
    if (text.trim()) out.push({ type: "markdown", text });
    buf = [];
  };
  for (const l of markdown.split("\n")) {
    if (fence.test(l)) inCode = !inCode;
    const m = !inCode && line.exec(l);
    const kind = m ? m[1] : "";
    if (m && isKind(kind)) {
      flush();
      out.push({
        type: "embed",
        kind,
        name: m[2] ?? "",
        options: m[3] ?? "",
      });
    } else buf.push(l);
  }
  flush();
  return out;
}
