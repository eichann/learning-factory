// 材料（本文・ゴール・問題・動画の目盛り）から data.js を作る。手で data.js を直さない。
//   node demo/lesson/build.mjs
// 材料の場所は環境変数で変えられる：LESSON_DIR（本文.md のフォルダ）、VIDEO_DIR（timeline.js のフォルダ）
//
// つなぎ方（どれも機械で決める）
// - 動画の章 ↔ 本文の節：見出し名が同じもの。番号のない最初の章（intro）は本文の頭（最初の H2 より前）へ
// - 一言（beat）↔ 段落：節の中で順番を崩さず、文の似具合（2文字ずつの重なり）が一番高くなるように並べる。
//   似具合が低すぎる一言は段落に結ばず、節の頭へ
// - ゴール ↔ 節：できること.json の sections（H2 名）。問題 ↔ ゴール：問題.json の goal
// - 問題の「戻る先」：根拠（quote・reason）に一番似た段落と一言
// - 動画の中の位置：render.mjs と同じく「タイトル（VIDEO.title.dur 秒）→ VIDEO.only の章を順に」並べたもの
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import vm from 'node:vm';

const here = path.dirname(url.fileURLToPath(import.meta.url));
const LESSON_DIR = process.env.LESSON_DIR || '/Users/abekoichiro/work/products/learning-library/materials/gyosei/02-administrative-procedure';
const VIDEO_DIR = process.env.VIDEO_DIR || '/Users/abekoichiro/work/products/material-studio/movie/videos/gyosei-02-1_apa';
const PROD = path.join(VIDEO_DIR, 'production');
const MP4 = 'gyosei02_gate3.mp4';
const LINK_MIN = 0.12; // これより似ていない一言は節の頭へ

const read = f => fs.readFileSync(f, 'utf8');
const loadWindow = (file, key) => { const ctx = {window: {}}; vm.runInNewContext(read(file), ctx); return ctx.window[key]; };

const TL = loadWindow(path.join(VIDEO_DIR, 'timeline.js'), 'TIMELINE');
const VIDEO = loadWindow(path.join(PROD, 'video.js'), 'VIDEO');
const GOALS = JSON.parse(read(path.join(LESSON_DIR, 'できること.json')));
const QUESTIONS = JSON.parse(read(path.join(LESSON_DIR, '問題.json')));
const MD = read(path.join(LESSON_DIR, '本文.md'));

// ---------- 文の似具合 ----------
const norm = s => s.replace(/\*\*|<[^>]+>/g, '').replace(/[\s、。，．・「」『』（）()！？!?：:；;…ー―\-「」〜~"'“”]/g, '');
const grams = s => { const n = norm(s), g = new Set(); for (let i = 0; i < n.length - 1; i++) g.add(n.slice(i, i + 2)); return g; };
const dice = (a, b) => { if (!a.size || !b.size) return 0; let x = 0; for (const g of a) if (b.has(g)) x++; return 2 * x / (a.size + b.size); };
// 一言は短く段落は長いので、「一言のうち段落に出てくる割合」も足して見る
const sim = (cap, text) => { const a = grams(cap), b = grams(text); if (!a.size || !b.size) return 0; let x = 0; for (const g of a) if (b.has(g)) x++; return (dice(a, b) + x / a.size) / 2; };

// ---------- 本文を読む ----------
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const plain = s => s.replace(/\*\*/g, '');

const sections = [];
let title = '', cur = null, bi = 0;
const newSection = (id, name) => { cur = {id, title: name, blocks: []}; sections.push(cur); };
newSection('lead', 'はじめに');
const lines = MD.split('\n');
const figures = [];
for (let i = 0; i < lines.length; i++) {
  const l = lines[i];
  if (!l.trim()) continue;
  const push = b => cur.blocks.push({id: `b${++bi}`, ...b});
  if (l.startsWith('# ')) { title = l.slice(2).trim(); continue; }
  if (l.startsWith('## ')) { newSection(`s${sections.length}`, l.slice(3).trim()); continue; }
  if (/^#{3,6} /.test(l)) { const t = l.replace(/^#+ /, '').trim(); push({type: 'h', html: inline(t), text: plain(t)}); continue; }
  let m;
  if ((m = l.match(/^::figure\[(.+?)\]/)) || (m = l.match(/^!\[(.*?)\]\((.+?)\)/))) {
    const src = m[2] || `figures/${m[1]}.svg`, alt = m[2] ? m[1] : m[1];
    figures.push(src);
    push({type: 'figure', src: 'media/' + src, alt, text: alt}); continue;
  }
  if ((m = l.match(/^::quiz\[(.+?)\]/))) { push({type: 'quiz', qid: m[1], text: ''}); continue; }
  if (l.startsWith('::video')) continue; // 動画は上のプレイヤーが持つ
  if (l.startsWith('>')) {
    const q = []; while (i < lines.length && lines[i].startsWith('>')) { q.push(lines[i].replace(/^>\s?/, '')); i++; } i--;
    const parts = q.filter(x => x.trim());
    const head = parts[0]?.match(/^\*\*(.+)\*\*$/) ? plain(parts.shift()) : '';
    push({type: 'quote', cite: head, html: parts.map(inline).join('<br>'), text: parts.map(plain).join('')}); continue;
  }
  if (l.startsWith('- ')) {
    const it = []; while (i < lines.length && lines[i].startsWith('- ')) { it.push(lines[i].slice(2)); i++; } i--;
    push({type: 'ul', items: it.map(inline), text: it.map(plain).join('')}); continue;
  }
  if (l.startsWith('|')) {
    const rows = []; while (i < lines.length && lines[i].startsWith('|')) { rows.push(lines[i]); i++; } i--;
    const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
    const [h, , ...body] = rows;
    push({type: 'table', head: cells(h).map(inline), rows: body.map(r => cells(r).map(inline)), text: body.map(r => cells(r).map(plain).join('')).join('')}); continue;
  }
  const p = []; while (i < lines.length && lines[i].trim() && !/^(#|>|- |\||!\[|::)/.test(lines[i])) { p.push(lines[i]); i++; } i--;
  push({type: 'p', html: inline(p.join('')), text: plain(p.join(''))});
}

// ---------- 章と節 ----------
const byTitle = new Map(sections.map(s => [s.title, s]));
const only = VIDEO.only || TL.chapters.map(c => c.id);
let vt = VIDEO.title ? (VIDEO.title.dur ?? 3.2) : 0; // 動画の中の時刻（render.mjs と同じ並び）
const videoStart = {};
for (const c of TL.chapters) if (only.includes(c.id)) { videoStart[c.id] = vt; vt += c.dur; }
const videoDuration = vt;

let T = 0;
const unmatched = [];
const chapters = TL.chapters.map((c, ci) => {
  const sec = byTitle.get(c.title) || (!c.no && ci === 0 ? sections[0] : null);
  if (!sec) unmatched.push(c.title);
  const ch = {
    id: c.id, no: c.no, title: c.title, dur: c.dur, start: T, sectionId: sec?.id || null,
    hasVideo: c.id in videoStart, videoStart: videoStart[c.id] ?? null,
    beats: c.beats.map((b, k) => ({id: `${c.id}-${k + 1}`, cap: b.cap, start: b.start, end: b.end, gStart: T + b.start, gEnd: T + b.end, blockId: null, sim: 0})),
  };
  if (sec) sec.chapterId = c.id;
  T += c.dur;
  return ch;
});
const total = T;

// 一言 ↔ 段落：順番を崩さない並べ方の中で、似具合の合計が一番高いもの
const LINKABLE = new Set(['p', 'ul', 'quote', 'table', 'figure']);
let linked = 0, toHead = 0;
for (const ch of chapters) {
  const sec = sections.find(s => s.id === ch.sectionId); if (!sec) continue;
  const bl = sec.blocks.filter(b => LINKABLE.has(b.type)); const B = ch.beats;
  if (!bl.length) { toHead += B.length; continue; }
  const S = B.map(b => bl.map(x => sim(b.cap, x.text)));
  const dp = B.map(() => bl.map(() => -1)), from = B.map(() => bl.map(() => -1));
  for (let i = 0; i < B.length; i++) for (let j = 0; j < bl.length; j++) {
    if (i === 0) { dp[i][j] = S[i][j]; continue; }
    let best = -1, arg = -1; for (let k = 0; k <= j; k++) if (dp[i - 1][k] > best) { best = dp[i - 1][k]; arg = k; }
    dp[i][j] = best + S[i][j]; from[i][j] = arg;
  }
  let j = dp[B.length - 1].indexOf(Math.max(...dp[B.length - 1]));
  for (let i = B.length - 1; i >= 0; i--) {
    const s = S[i][j];
    if (s >= LINK_MIN) { B[i].blockId = bl[j].id; B[i].sim = +s.toFixed(3); linked++; } else { B[i].sim = +s.toFixed(3); toHead++; }
    j = from[i][j];
  }
}
// 段落の側から：結ばれた一言と「この場面を見る」の時刻
const allBlocks = sections.flatMap(s => s.blocks.map(b => (b.sectionId = s.id, b)));
for (const ch of chapters) for (const b of ch.beats) if (b.blockId) {
  const blk = allBlocks.find(x => x.id === b.blockId); (blk.beatIds ||= []).push(b.id);
}

// ---------- ゴールと問題 ----------
const secIdByTitle = t => sections.find(s => s.title === t)?.id;
const chapterOfSection = sid => chapters.find(c => c.sectionId === sid);
const goals = GOALS.map(g => {
  const sectionIds = g.sections.map(secIdByTitle);
  if (sectionIds.some(x => !x)) throw new Error(`ゴール ${g.id} の節が本文にありません：${g.sections}`);
  const chs = sectionIds.map(chapterOfSection).filter(Boolean);
  const last = chs.sort((a, b) => a.start - b.start).at(-1);
  return {id: g.id, title: g.title, mistake: g.mistake, sectionIds, chapterIds: chs.map(c => c.id), quizAfter: last?.id || null,
    questionIds: QUESTIONS.filter(q => q.goal === g.id).map(q => q.id)};
});
for (const s of sections) s.goalIds = goals.filter(g => g.sectionIds.includes(s.id)).map(g => g.id);

const questions = QUESTIONS.map(q => {
  const g = goals.find(x => x.id === q.goal);
  const key = `${q.quote || ''}${q.reason || ''}`;
  const blocks = allBlocks.filter(b => g.sectionIds.includes(b.sectionId) && LINKABLE.has(b.type));
  const beats = chapters.filter(c => g.chapterIds.includes(c.id)).flatMap(c => c.beats);
  const bestBlock = blocks.map(b => [b, sim(key, b.text) + sim(q.quote || '', b.text)]).sort((a, b) => b[1] - a[1])[0]?.[0];
  const bestBeat = beats.map(b => [b, sim(b.cap, key)]).sort((a, b) => b[1] - a[1])[0]?.[0];
  return {id: q.id, goal: q.goal, prompt: q.prompt, choices: q.choices, answer: q.answer, reason: q.reason, quote: q.quote, cite: q.cite,
    back: {blockId: bestBlock?.id || null, beatId: bestBeat?.id || null}};
});

// ---------- 書き出し ----------
const media = path.join(here, 'media');
fs.mkdirSync(path.join(media, 'figures'), {recursive: true});
for (const f of figures) fs.copyFileSync(path.join(LESSON_DIR, f), path.join(media, f));
const src = path.join(PROD, MP4), dst = path.join(media, MP4);
if (!fs.existsSync(dst) || fs.statSync(dst).size !== fs.statSync(src).size) fs.copyFileSync(src, dst);

// 見た目の元：本体の ① 原色・寸法 と ② 意味の名前 をそのまま写す（手で直さない）
const styles = path.resolve(here, '..', '..', 'src', 'styles');
fs.mkdirSync(path.join(here, 'css'), {recursive: true});
fs.writeFileSync(path.join(here, 'css', 'tokens.css'), `/* 写し：src/styles/primitives.css と theme.css（build.mjs が写す。手で直さない） */\n${read(path.join(styles, 'primitives.css'))}\n${read(path.join(styles, 'theme.css'))}`);

const LESSON = {
  built: new Date().toISOString(),
  source: {lesson: LESSON_DIR, video: VIDEO_DIR},
  id: 'gyosei-02', title, videoTitle: TL.title, credit: TL.credit,
  video: {src: `media/${MP4}`, duration: +videoDuration.toFixed(3), titleDur: VIDEO.title?.dur ?? 0, chapters: only},
  total: +total.toFixed(3), chapters, sections: sections.map(({id, title, chapterId = null, goalIds, blocks}) => ({id, title, chapterId, goalIds, blocks})),
  goals, questions,
};
fs.writeFileSync(path.join(here, 'data.js'), `// 自動生成：node demo/lesson/build.mjs。手で直さない。\nwindow.LESSON = ${JSON.stringify(LESSON, null, 1)};\n`);

console.log(`章 ${chapters.length}（動画あり ${chapters.filter(c => c.hasVideo).length}）、節 ${sections.length}、ゴール ${goals.length}、問題 ${questions.length}`);
console.log(`全体 ${total.toFixed(1)} 秒、動画ファイル ${videoDuration.toFixed(2)} 秒`);
console.log(`一言 → 段落に結んだ ${linked}、節の頭へ ${toHead}`);
if (unmatched.length) console.log('節が見つからない章：', unmatched);
for (const c of chapters) for (const b of c.beats) console.log(`  ${b.id.padEnd(8)} ${String(b.sim).padEnd(6)} → ${b.blockId || '節の頭'}  ${b.cap.slice(0, 24)}`);
