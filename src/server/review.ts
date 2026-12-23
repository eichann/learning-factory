// movie-factory の動画フォルダを読み、関門ごとの FB を動画フォルダの review/ に残す。
// 正本は movie-factory 側（story.json など）。ここでは読むことと、FB の保存だけをする。
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { extname, join, relative, resolve, sep } from "node:path";
import { z } from "zod";
import { Notice } from "../domain/question";

export const gates = {
  1: "台本",
  2: "絵コンテ",
  3: "最初の3分の1",
  4: "完成",
} as const;
export type Gate = keyof typeof gates;

const name = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/)
  .max(80);
const beat = z.object({
  cap: z.string(),
  know: z.string().default(""),
  pauseAfter: z.number().optional(),
});
const story = z.object({
  title: z.string().default(""),
  goal: z.string().default(""),
  chapters: z.array(
    z.object({
      id: z.string(),
      no: z.string().default(""),
      title: z.string().default(""),
      beats: z.array(beat),
    }),
  ),
});
const timeline = z.object({
  chapters: z.array(
    z.object({
      id: z.string(),
      dur: z.number(),
      beats: z.array(z.object({ start: z.number() })),
    }),
  ),
});
export const feedback = z.object({
  name,
  gate: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  note: z.string().max(20000).default(""),
  picks: z.array(z.string().max(300)).max(200).default([]),
  items: z
    .array(
      z.object({
        where: z.string().min(1).max(500),
        text: z.string().max(20000),
      }),
    )
    .max(500),
});

export const moviesRoot = () =>
  resolve(
    process.env.LF_MOVIES ||
      join(homedir(), "work/products/material-studio/movie/videos"),
  );

function folder(root: string, video: string) {
  const dir = join(root, name.parse(video));
  if (!existsSync(join(dir, "story.json")))
    throw new Notice("動画のフォルダが見つかりません。");
  return dir;
}
const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8"));

// 一言の番号は「章の番号-何番目」。導入は「導入」。
export const label = (no: string, i: number) => `${no || "導入"}-${i + 1}`;

function videos(dir: string) {
  const out: { path: string; size: number; time: number }[] = [];
  for (const sub of ["", "production", "review"]) {
    const d = join(dir, sub);
    if (!existsSync(d)) continue;
    for (const f of readdirSync(d)) {
      if (extname(f).toLowerCase() !== ".mp4" || f.startsWith(".")) continue;
      const s = statSync(join(d, f));
      out.push({
        path: sub ? sub + "/" + f : f,
        size: s.size,
        time: s.mtimeMs,
      });
    }
  }
  return out.sort((a, b) => b.time - a.time);
}

// timeline.js は「window.TIMELINE = {JSON};」。実行せずに JSON として読む。
function readTimeline(dir: string) {
  const file = join(dir, "timeline.js");
  if (!existsSync(file)) return null;
  try {
    const text = readFileSync(file, "utf8")
      .replace(/^\s*window\.TIMELINE\s*=\s*/, "")
      .replace(/;\s*$/, "");
    return timeline.parse(JSON.parse(text));
  } catch {
    return null;
  }
}
// 題名の札の長さ。player.js と同じく、指定がなければ 3.2 秒。
function titleSeconds(dir: string) {
  const file = join(dir, "production/video.js");
  if (!existsSync(file)) return 0;
  const code = readFileSync(file, "utf8");
  if (!/title\s*:/.test(code)) return 0;
  const m = code.match(/title\s*:\s*\{[^}]*?dur\s*:\s*([\d.]+)/);
  return m ? Number(m[1]) : 3.2;
}
// 一部だけ書き出すとき（関門3など）は video.js の only: ['intro', 'c1'] の章だけが並ぶ
function onlyChapters(dir: string) {
  const file = join(dir, "production/video.js");
  if (!existsSync(file)) return null;
  const m = readFileSync(file, "utf8").match(
    /(?<![\w.])only\s*:\s*\[([^\]]*)\]/,
  );
  return m ? [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]) : null;
}

export function listVideos(root = moviesRoot()) {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter(
      (d) =>
        d.isDirectory() &&
        name.safeParse(d.name).success &&
        existsSync(join(root, d.name, "story.json")),
    )
    .map((d) => {
      const file = join(root, d.name, "story.json");
      let title = "";
      try {
        title = story.parse(readJson(file)).title;
      } catch {}
      return { name: d.name, title, time: statSync(file).mtimeMs };
    })
    .sort((a, b) => b.time - a.time);
}

export function openVideo(video: string, root = moviesRoot()) {
  const dir = folder(root, video);
  let s: z.infer<typeof story>;
  try {
    s = story.parse(readJson(join(dir, "story.json")));
  } catch {
    throw new Notice("台本（story.json）の形が読めません。");
  }
  const t = readTimeline(dir);
  const head = titleSeconds(dir),
    only = onlyChapters(dir);
  // 動画の中の秒数 → 一言。player.js と同じ足し方（題名の札 → 章の長さを順に）。
  const at: { label: string; start: number }[] = [];
  if (t) {
    let offset = head;
    for (const c of t.chapters) {
      const ch = s.chapters.find((x) => x.id === c.id);
      if (!ch || (only && !only.includes(c.id))) continue;
      c.beats.forEach((b, i) =>
        at.push({
          label: label(ch.no, i),
          start: Math.round((offset + b.start) * 100) / 100,
        }),
      );
      offset += c.dur;
    }
  }
  const sb = join(dir, "storyboard/scenes.js");
  return {
    name: video,
    title: s.title,
    goal: s.goal,
    chapters: s.chapters.map((c) => ({
      id: c.id,
      no: c.no,
      title: c.title,
      beats: c.beats.map((b, i) => ({
        label: label(c.no, i),
        cap: b.cap,
        know: b.know,
        pause: b.pauseAfter ?? 0,
      })),
    })),
    timeline: at,
    // 雛形（tools/new_video.sh が置く「場面1 タイトル」）のままなら、まだ無いものとする
    storyboard:
      existsSync(sb) &&
      /patterns\s*:/.test(readFileSync(sb, "utf8")) &&
      !readFileSync(sb, "utf8").includes("'場面1 タイトル'"),
    videos: videos(dir),
    sent: existsSync(join(dir, "review"))
      ? readdirSync(join(dir, "review"))
          .filter((f) => /^FB_関門\d_.*\.md$/.test(f))
          .sort()
          .reverse()
      : [],
  };
}

/** 動画ごとに、4つの関門の今。1本が読めなくても、ほかの動画は出す */
export function progress(root = moviesRoot()) {
  return listVideos(root).map(({ name, title }) => {
    try {
      return { name, title: title || name, trouble: "", ...steps(name, root) };
    } catch (e) {
      const trouble =
        e instanceof Notice ? e.message : "動画のフォルダが読めません。";
      return { name, title: title || name, trouble, gates: [], waiting: null };
    }
  });
}
/** 最後に変わった物にまだ FB がなければ、本人の確認待ち */
function steps(name: string, root: string) {
  const v = openVideo(name, root),
    dir = join(root, name);
  const changed = (f: string) =>
    existsSync(join(dir, f)) ? statSync(join(dir, f)).mtimeMs : 0;
  // 一部だけの書き出しは関門3。設定を変えた後、まだ書き出していない古い動画は数えない
  const film: Gate = onlyChapters(dir) ? 3 : 4;
  const fresh = v.videos.find((x) => x.time >= changed("production/video.js"));
  const made: Partial<Record<Gate, number>> = {
    1: changed("story.json"),
    ...(v.storyboard && { 2: changed("storyboard/scenes.js") }),
    ...(fresh && { [film]: fresh.time }),
  };
  const order: Gate[] = [1, 2, 3, 4];
  const all = order.map((gate) => {
    const fb = v.sent
      .filter((f) => f.startsWith(`FB_関門${gate}_`))
      .map((f) => changed("review/" + f));
    return {
      gate,
      name: gates[gate],
      made: made[gate] ?? null,
      answered: fb.length ? Math.max(...fb) : null,
    };
  });
  const latest = all
    .filter((g) => g.made !== null)
    .toSorted((a, b) => b.made! - a.made! || b.gate - a.gate)[0];
  return {
    gates: all,
    waiting:
      latest && (latest.answered ?? 0) < latest.made! ? latest.gate : null,
  };
}

const logged = z.object({
  date: z.string(),
  work: z.string(),
  gate: z.string(),
  by: z.string(),
  kind: z.string(),
  weight: z.string(),
  fix: z.string(),
});
/** 教材の工房に残した FB と、その手当て（新しい順）。同じ種類がまた出たかも数える */
export function feedbackLog(
  file = process.env.LF_FEEDBACK ||
    join(homedir(), "work/products/material-studio/feedback/log/fb.jsonl"),
) {
  if (!existsSync(file))
    return { total: 0, broken: 0, repeated: [], items: [] };
  const items: z.infer<typeof logged>[] = [];
  let broken = 0; // 読めない行は飛ばし、何行あったかを画面に出す
  for (const line of readFileSync(file, "utf8").split("\n").toReversed()) {
    if (!line.trim()) continue;
    try {
      items.push(logged.parse(JSON.parse(line)));
    } catch {
      broken++;
    }
  }
  const count = new Map<string, number>();
  for (const i of items) count.set(i.kind, (count.get(i.kind) ?? 0) + 1);
  return {
    total: items.length,
    broken,
    repeated: [...count]
      .filter(([, n]) => n > 1)
      .map(([kind, n]) => ({ kind, n })),
    items: items.slice(0, 30),
  };
}

const stamp = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
};

// FB は言葉そのままで残す（movie-factory の feedback/README.md の決まり）。
export function saveFeedback(
  input: z.input<typeof feedback>,
  root = moviesRoot(),
  now = new Date(),
) {
  const fb = feedback.parse(input);
  const items = fb.items.filter((i) => i.text.trim());
  if (!items.length && !fb.note.trim() && !fb.picks.length)
    throw new Notice("送るFBがありません。");
  const dir = folder(root, fb.name);
  const gate = gates[fb.gate];
  const lines = [
    `# FB 関門${fb.gate}（${gate}）${fb.name}`,
    "",
    `- 日時：${stamp(now)
      .replace("_", " ")
      .replace(/(\d\d)(\d\d)$/, "$1:$2")}`,
    "- 書き方：オーナーの言葉そのまま（確認ページから送信）",
    "",
  ];
  if (fb.note.trim()) lines.push("## 全体", "", fb.note.trim(), "");
  if (fb.picks.length)
    lines.push("## 選んだもの", "", ...fb.picks.map((p) => `- ${p}`), "");
  if (items.length) {
    lines.push("## 場所ごと", "");
    for (const i of items)
      lines.push(
        `- **${i.where}**`,
        ...i.text
          .trim()
          .split("\n")
          .map((l) => "  " + l),
      );
    lines.push("");
  }
  mkdirSync(join(dir, "review"), { recursive: true });
  let file = join(dir, "review", `FB_関門${fb.gate}_${stamp(now)}.md`);
  for (let n = 2; existsSync(file); n++)
    file = join(dir, "review", `FB_関門${fb.gate}_${stamp(now)}_${n}.md`);
  writeFileSync(file, lines.join("\n"), { flag: "wx" });
  const prompt = `movie-factory の動画「${fb.name}」の関門${fb.gate}（${gate}）の FB を保存しました。${file} を読んで、FB ごとに原因と直し方を示してから直してください。`;
  return { file, prompt, count: items.length };
}

const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp4": "video/mp4",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
};

// 動画フォルダの中のファイルだけを返す。隠しファイルと上の階層には出ない。
export function videoFile(parts: string[], root = moviesRoot()) {
  const [video, ...rest] = parts;
  if (!rest.length || rest.some((p) => !p || p.startsWith(".")))
    throw new Notice("ファイルが見つかりません。");
  const dir = folder(root, video);
  const file = resolve(dir, ...rest);
  const type = types[extname(file).toLowerCase()];
  if (
    !type ||
    relative(dir, file).startsWith("..") ||
    !file.startsWith(dir + sep) ||
    !existsSync(file) ||
    !statSync(file).isFile()
  )
    throw new Notice("ファイルが見つかりません。");
  return { file, type, size: statSync(file).size };
}
