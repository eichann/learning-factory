// 1つの章を「動画」と「本文」が同じ目盛り（一言＝beat）で持つ画面。
// 見方（mode）：watch＝動画で学ぶ／read＝本文で学ぶ。切り替えても今いる所（T と段落）を失わない。
import {$, $$, esc, ic, mmss, minutes, isWide, reducedMotion} from './dom.js';
import {createModel, SECONDS_PER_QUESTION} from './model.js';
import {createStore} from './store.js';
import {LessonClock} from './clock.js';
import {createPlayer} from './components/lesson-player.js';
import {articleHTML, blockHTML, statusHTML} from './components/prose.js';
import {quizCard} from './components/quiz-card.js';
import {goalCard} from './components/goal-card.js';
import {openSheet, closeSheet, sheetOpen} from './components/sheet.js';
import {toast} from './components/toast.js';

const L = window.LESSON;
const M = createModel(L);
const store = createStore(L.id);
if (new URLSearchParams(location.search).has('reset')) store.reset();
const S = () => store.state;
const app = $('#app');
const RATES = [1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const CAPS = [['s', '小'], ['m', '中'], ['l', '大'], ['xl', '特大']];
const behavior = () => reducedMotion() ? 'auto' : 'smooth';

let view = 'home';
let mode = S().pos.mode === 'read' ? 'read' : 'watch';
let rewind = null; // 間違えたあとの見直し中 {back: fn}
let breakState = null; // 区切りの問題 {items, i, next}

// ---------- 再生 ----------
let entry = {id: null, from: 0, done: false}; // 一言を「見た」と数えるための入り口
let lastBeat = null, lastSave = 0;
let userScrollAt = 0, booted = false;
const player = createPlayer($('#player'), M, {
  onSeek: T => { clock.seek(T); },
  onToggle: () => togglePlay(),
  onExpand: () => goWatch(),
});
const clock = new LessonClock(player.video, L, {
  onTick: (T, o) => onTick(T, o),
  onState: playing => { if (booted) store.setPos({T: clock.T}); onTick(clock.T, {}); renderDock(); if (playing && isWide() && mode !== 'watch') setMode('watch'); },
  onChapter: () => renderToc(),
  onChapterEnd: (ch, next) => onChapterEnd(ch, next),
  onEnd: () => showEnd(),
  onWait: on => player.wait(on),
  onLoad: (ok) => { if (!ok) toast('動画を読み込めませんでした。字幕だけで進みます'); onTick(clock.T, {}); },
});
clock.setRate(S().settings.rate || 1);
player.setCapSize(S().settings.cap || 'm');
clock.seek(S().pos.T || 0);

function onTick(T, {seek} = {}) {
  const chapter = clock.chapterAt(T), beat = clock.beatAt(T);
  player.update(T, {chapter, beat, playing: clock.playing, rate: clock.rate, cc: S().settings.cc !== false});
  if (seek || beat.id !== entry.id) entry = {id: beat.id, from: T, done: false};
  if (clock.playing && !entry.done && T >= beat.gEnd - 0.25) {
    entry.done = true;
    if (beat.gEnd - entry.from >= 0.6 * (beat.gEnd - beat.gStart) && store.cover(beat.id, 'w')) refreshProgress();
  }
  if (beat.id !== lastBeat) { lastBeat = beat.id; followBeat(beat); renderNow(); }
  if (booted && (Date.now() - lastSave > 1000 || seek)) { lastSave = Date.now(); store.setPos({T}); }
}
function togglePlay() {
  if (clock.playing) { clock.pause(); player.flash('一時停止'); }
  else clock.play();
}
function skip(n) { clock.seek(clock.T + n); player.flash(n < 0 ? `−${-n}秒` : `＋${n}秒`); }

// 区切り：ゴールの最後の節が終わったら、そのゴールの問題を動画の上に出す（動画で学んでいるときだけ）
function onChapterEnd(ch, next) {
  if (rewind || mode !== 'watch') return;
  const goals = M.goalsEndingAt(ch.id).filter(g => !M.goalStatus(g.id, S()).understood);
  const items = goals.flatMap(g => M.breakQuestions(g.id, S()));
  if (!items.length) return;
  showBreak(items, ch, next);
  return 'hold';
}

// ---------- 見方の切り替え ----------
function setMode(m) {
  mode = m; app.dataset.mode = m;
  player.setSize(m === 'read' && !isWide() ? 'mini' : 'full');
  sizeVars();
  $('#mode-chip').innerHTML = m === 'watch' ? `${ic('video')}<span>動画で学んでいます</span>` : `${ic('book')}<span>本文で学んでいます</span>`;
  store.setPos({mode: m});
  renderDock(); renderNow();
}
const sectionFirstBlock = sid => M.section.get(sid)?.blocks[0]?.id;
const blockOfNow = () => { const b = clock.beatAt(clock.T); return b.blockId || sectionFirstBlock(M.chapter.get(M.beat.get(b.id).chapterId).sectionId); };

// 動画 → 本文：今の一言に結ばれた段落へ
function goRead({pause = true} = {}) {
  if (pause) clock.pause();
  const id = blockOfNow();
  setMode('read');
  requestAnimationFrame(() => focusBlock(id));
}
// 本文 → 動画：読んでいた段落の場面へ。動画の位置がその段落の場面の中なら、そのまま続きから
function goWatch({play = true} = {}) {
  const id = readingBlock();
  if (id) {
    const t0 = M.timeOfBlock(id), t1 = M.endOfBlock(id);
    if (!(clock.T >= t0 - 0.5 && clock.T <= t1 + 0.5)) clock.seek(t0);
  }
  setMode('watch');
  if (!isWide()) window.scrollTo({top: 0, behavior: 'auto'});
  if (play) clock.play();
}
function watchFrom(T) {
  rewindCancel(false);
  clock.seek(T); setMode('watch');
  if (!isWide()) window.scrollTo({top: 0, behavior: 'auto'});
  clock.play();
}

// 本文の段落を出して光らせる（色だけでなく「いまの場面」の札も出す）
function focusBlock(id, root = document) {
  $$('.pb.is-focus', root).forEach(x => x.classList.remove('is-focus'));
  const el = root === document ? $(`#blk-${id}`) : $(`[data-block="${id}"]`, root);
  if (!el) return;
  el.classList.add('is-focus'); el.tabIndex = -1;
  el.scrollIntoView({block: 'start', behavior: behavior()});
  el.focus({preventScroll: true});
  store.setPos({blockId: id});
}
// 読んでいる段落＝画面の上のほうで最初に見えている段落
function readingBlock() {
  if (mode !== 'read' && !isWide()) return S().pos.blockId;
  const top = isWide() ? 80 : ($('#player').getBoundingClientRect().bottom + 8);
  for (const el of $$('#article .pb')) { const r = el.getBoundingClientRect(); if (r.bottom > top + 24 && r.height) return el.dataset.block; }
  return S().pos.blockId;
}
// 再生に合わせて、本文側の「いま」を薄く示す（PC の左右並び、スマホで読みながら見るとき）
function followBeat(beat) {
  $$('#article .pb.is-now').forEach(x => x.classList.remove('is-now'));
  const id = beat.blockId; if (!id) return;
  const el = $(`#blk-${id}`); if (!el) return;
  el.classList.add('is-now');
  if (clock.playing && (isWide() || mode === 'read') && Date.now() - userScrollAt > 4000) {
    const r = el.getBoundingClientRect(), top = isWide() ? 0 : $('#player').getBoundingClientRect().bottom;
    if (r.top < top || r.top > innerHeight * 0.7) el.scrollIntoView({block: 'start', behavior: behavior()});
  }
}

// ---------- 気になった ----------
function curious() {
  const wasPlaying = clock.playing; clock.pause();
  const beat = clock.beatAt(clock.T), ch = M.chapter.get(M.beat.get(beat.id).chapterId), sec = M.section.get(ch.sectionId);
  const id = beat.blockId || sectionFirstBlock(sec.id);
  if (isWide()) { // PC は本文が横にあるので、その段落を出して光らせるだけ
    focusBlock(id); toast('右の本文に、この場面の段落を出しました。▶ で続きから見られます'); return;
  }
  const body = document.createElement('div');
  body.className = 'prose sheet-prose';
  body.innerHTML = `<p class="sheet-sec">${ch.no ? esc(ch.no) + ' ' : ''}${esc(sec.id === 'lead' ? 'はじめに' : sec.title)}</p>${sec.blocks.map(b => blockHTML(b, M, {buttons: false, prefix: 'sh'})).join('')}`;
  const sh = openSheet({
    title: 'この場面の本文', body,
    footer: `<button class="btn primary lg" data-close>${ic('play')}閉じて続きを見る <span class="num">${mmss(clock.T)}</span></button><button class="btn secondary" id="sheet-read">${ic('book')}本文で読み続ける</button>`,
    onClose: () => { clock.play(); },
  });
  void wasPlaying;
  $('#sheet-read', sh.root).addEventListener('click', () => { closeSheet(true); goRead({pause: false}); });
  const el = $(`[data-block="${id}"]`, sh.body);
  if (el) { el.classList.add('is-focus'); requestAnimationFrame(() => { sh.body.scrollTop = el.offsetTop - 12; }); }
  // シートで目にした段落も「読んだ」に数える
  setTimeout(() => { if (sheetOpen()) for (const b of M.beatsOfBlock(id)) store.cover(b, 'r'); refreshProgress(); }, 1500);
}

// ---------- 問題 ----------
function onBack(q, how, el, fromBreak) {
  if (how === 'watch') {
    const b = M.beat.get(q.back.beatId), ch = M.chapter.get(b.chapterId);
    const from = Math.max(ch.start, b.gEnd - 30);
    hideLayer();
    const reopen = () => { rewind = null; renderBackChip(); if (fromBreak) { showLayer(); breakState.card?.reset(); } else { el.scrollIntoView({block: 'center', behavior: behavior()}); el.reset(); } };
    rewind = {reopen};
    renderBackChip('見直しをやめて問題に戻る');
    clock.seek(from); clock.until = b.gEnd; clock.h.onUntil = () => { player.flash('見直し おわり'); reopen(); };
    setMode('watch'); if (!isWide()) window.scrollTo({top: 0});
    clock.play(); player.flash(`この場面を見直します ${mmss(from)}〜${mmss(b.gEnd)}`);
  } else {
    const id = q.back.blockId;
    hideLayer();
    rewind = {reopen: () => { rewind = null; renderBackChip(); if (fromBreak) { showLayer(); breakState.card?.reset(); } else { el.scrollIntoView({block: 'center', behavior: behavior()}); el.reset(); el.querySelector('input')?.focus({preventScroll: true}); } }};
    renderBackChip('問題に戻る');
    if (mode !== 'read') setMode('read');
    requestAnimationFrame(() => focusBlock(id));
  }
}
function rewindCancel(reopen = true) { if (!rewind) return; clock.until = null; const r = rewind; if (reopen) { clock.pause(); r.reopen(); } else { rewind = null; renderBackChip(); } }
function renderBackChip(label) {
  const c = $('#back-chip'); c.hidden = !label;
  if (label) c.innerHTML = `<button class="btn accent">${ic('left')}${esc(label)}</button>`;
}
$('#back-chip').addEventListener('click', () => rewindCancel(true));

function showBreak(items, ch, next) {
  breakState = {items, i: 0, ch, next, resumeT: next ? next.start : null}; // 見直しをはさんでも、続きは区切りの位置から
  renderBreak(); showLayer();
}
function renderBreak() {
  const {items, i, ch, next} = breakState;
  const q = M.question.get(items[i]);
  const last = i === items.length - 1;
  const goNext = () => { if (last) { const resumeT = breakState.resumeT; hideLayer(); breakState = null; refreshProgress(); if (next) { clock.seek(resumeT); clock.play(); } else showEnd(); } else { breakState.i++; renderBreak(); } };
  const card = quizCard(q, {store, model: M, getMode: () => mode, meta: `${i + 1} / ${items.length}`,
    onBack: (qq, how, el) => onBack(qq, how, el, true),
    next: {label: last ? (next ? '続きを見る' : 'おわりへ') : '次の問題', fn: goNext, skipLabel: last ? 'あとで解く（続きを見る）' : 'あとで解く（次へ）'}});
  breakState.card = card;
  const layer = $('#quiz-layer');
  layer.innerHTML = `<div class="ql-panel" role="dialog" aria-modal="true" aria-labelledby="ql-title" tabindex="-1">
    <header class="ql-head"><p class="ql-kicker">区切りの問題</p><h2 id="ql-title">「${esc(ch.title)}」までの確かめ</h2>
    <p class="ql-note">動画は止めています。答えたら続きから再生します。</p></header><div class="ql-body"></div></div>`;
  $('.ql-body', layer).append(card);
  $('.ql-panel', layer).focus();
}
function showLayer() { if (isWide()) $('.watch-col').scrollTop = 0; $('#quiz-layer').hidden = false; app.classList.add('has-layer'); $('.ql-panel')?.focus(); }
function hideLayer() { $('#quiz-layer').hidden = true; app.classList.remove('has-layer'); }

function showEnd() {
  const layer = $('#quiz-layer');
  layer.innerHTML = `<div class="ql-panel" role="dialog" aria-modal="true" aria-labelledby="ql-title" tabindex="-1">
    <header class="ql-head"><p class="ql-kicker">おわり</p><h2 id="ql-title">最後まで進みました</h2>
    <p class="ql-note">ゴールごとの印です。まだの段は、本文の節の終わりの問題から確かめられます。</p></header>
    <div class="ql-body"><ol class="goal-list">${L.goals.map((g, i) => goalCard(g, M.goalStatus(g.id, S()), i, {model: M})).join('')}</ol>
    <div class="quiz-actions"><button class="btn primary lg" data-end="read">${ic('book')}本文で振り返る</button><button class="btn secondary" data-end="home">章の頭へ</button></div></div></div>`;
  showLayer();
  layer.onclick = e => { const a = e.target.closest('[data-end]')?.dataset.end; if (!a) return; hideLayer(); layer.onclick = null; if (a === 'home') goHome(); else { setMode('read'); window.scrollTo({top: 0}); } };
}

// 本文の中の問題（節の終わり）
function mountInlineQuizzes() {
  for (const slot of $$('#article .quiz-slot[data-goal]')) {
    const g = M.goal.get(slot.dataset.goal);
    slot.innerHTML = `<div class="inline-quiz"><p class="iq-kicker">${ic('goal')}確かめ ― ${esc(g.title)}</p></div>`;
    const ids = g.questionIds; let i = 0;
    const box = slot.firstElementChild;
    const mount = () => {
      box.querySelector('.quiz')?.remove();
      const card = quizCard(M.question.get(ids[i]), {store, model: M, getMode: () => mode, meta: `${i + 1} / ${ids.length}`,
        onBack: (q, how, el) => onBack(q, how, el, false),
        next: i < ids.length - 1 ? {label: '次の問題', fn: () => { i++; mount(); box.scrollIntoView({block: 'start', behavior: behavior()}); }, skipLabel: '次の問題へ'} : null});
      box.append(card);
    };
    mount();
  }
}

// ---------- 画面 ----------
function renderHome() {
  const total = L.total, q = M.breakCount, qT = q * SECONDS_PER_QUESTION;
  const phone = total / 1.5 + qT;
  const videoCh = L.chapters.filter(c => c.hasVideo).map(c => c.no || 'はじめに').join('・');
  const saved = store.hasSaved() && (S().pos.T > 3 || S().pos.blockId);
  const pos = S().pos, pch = clock.chapterAt(pos.T || 0);
  $('#home').innerHTML = `<div class="home-wrap">
    <p class="eyebrow">行政書士・行政手続法　第2章</p>
    <h1 id="home-title">${esc(L.title)}</h1>
    <p class="home-lead">${esc(L.sections[0].blocks[1]?.text || '')}</p>
    <dl class="time-card">
      <div><dt>全体の時間</dt><dd><b class="num">約${Math.round((total + qT) / 60)}分</b><small>動画 ${minutes(total)} ＋ 区切りの問題 ${q}問</small></dd></div>
      <div><dt>スマホで終わる時間</dt><dd><b class="num">約${Math.round(phone / 60)}分</b><small>1.5倍・字幕オンで見て、問題に答えた場合</small></dd></div>
    </dl>
    <p class="note">${ic('video')}動画は「${esc(videoCh)}」の章まで。ほかの章は字幕だけで進む仮の再生です（同じ操作で通せます）。</p>
    ${saved ? `<div class="resume-card"><p><b>続きから</b>${pos.mode === 'read' ? '本文' : '動画'}・${esc(pch.no ? pch.no + ' ' : '')}${esc(pch.title)}　<span class="num">${mmss(pos.T || 0)}</span></p>
      <button class="btn primary lg" data-start="resume">${ic(pos.mode === 'read' ? 'book' : 'play')}続きから${pos.mode === 'read' ? '読む' : '見る'}</button></div>` : ''}
    <section class="home-goals" aria-labelledby="goals-h">
      <h2 id="goals-h">この章で得られること</h2>
      <p class="sub">ゴールは5つ。動画で見ても本文で読んでも、同じ進みとして印がつきます。</p>
      <ol class="goal-list">${L.goals.map((g, i) => goalCard(g, M.goalStatus(g.id, S()), i, {model: M})).join('')}</ol>
    </section>
    <div class="home-actions">
      <button class="btn primary lg" data-start="watch">${ic('play')}動画で学ぶ</button>
      <button class="btn secondary lg" data-start="read">${ic('book')}本文で読む</button>
    </div>
  </div>`;
}
$('#home').addEventListener('click', e => {
  const a = e.target.closest('[data-start]')?.dataset.start; if (!a) return;
  if (a === 'resume') enterLesson(S().pos.mode, {resume: true});
  else enterLesson(a, {resume: false});
});
function enterLesson(m, {resume}) {
  view = 'lesson'; app.dataset.view = 'lesson'; history.replaceState(null, '', '#lesson');
  setMode(m === 'read' ? 'read' : 'watch');
  refreshProgress();
  if (m === 'read') {
    const id = resume ? S().pos.blockId : null;
    requestAnimationFrame(() => id ? focusBlock(id) : window.scrollTo({top: 0}));
  } else {
    window.scrollTo({top: 0});
    if (!resume && clock.T > L.total - 1) clock.seek(0);
    clock.play();
  }
}
function goHome() {
  clock.pause(); hideLayer(); closeSheet(true); rewindCancel(false);
  view = 'home'; app.dataset.view = 'home'; history.replaceState(null, '', '#');
  renderHome(); window.scrollTo({top: 0}); $('#home-title')?.focus?.();
}
$('#to-home').addEventListener('click', goHome);

function renderDock() {
  const r = clock.rate, playing = clock.playing;
  $('#dock').innerHTML = `
    <button class="dk" data-d="b10" aria-label="10秒戻る">${ic('back')}<span>10秒</span></button>
    <button class="dk dk-play" data-d="play" aria-label="${playing ? '一時停止' : '再生'}">${ic(playing ? 'pause' : 'play')}<span>${playing ? '停止' : '再生'}</span></button>
    <button class="dk" data-d="f10" aria-label="10秒進む">${ic('fwd')}<span>10秒</span></button>
    <button class="dk" data-d="set" aria-label="速さと字幕（いま${r}倍）">${ic('gear')}<span class="num">${r}倍</span></button>
    ${mode === 'watch'
      ? `<button class="dk dk-ask" data-d="ask">${ic('ask')}<span>気になった</span></button><button class="dk dk-mode" data-d="read">${ic('book')}<span>読む</span></button>`
      : `<button class="dk dk-mode" data-d="watch">${ic('video')}<span>見る</span></button>`}`;
}
$('#dock').addEventListener('click', e => {
  const d = e.target.closest('[data-d]')?.dataset.d; if (!d) return;
  ({b10: () => skip(-10), f10: () => skip(10), play: togglePlay, set: openSettings, ask: curious, read: () => goRead(), watch: () => goWatch()})[d]();
});

function renderNow() {
  const ch = clock.chapterAt(clock.T), sec = M.section.get(ch.sectionId);
  const goals = (sec?.goalIds || []).map(g => M.goal.get(g).title);
  $('#now').innerHTML = `<p class="now-ch">${ch.no ? `<span class="num">${esc(ch.no)}</span>` : ''}<b>${esc(ch.title)}</b><span class="tag ${ch.hasVideo ? '' : 'is-cap'}">${ch.hasVideo ? '動画あり' : '字幕だけ'}</span></p>
    ${goals.length ? `<p class="now-goal">${ic('goal')}${goals.map(esc).join(' ／ ')}</p>` : ''}
    <p class="now-hint">${mode === 'watch' ? '気になったら「気になった」。この場面の本文が下から出て、閉じると続きから再生します。' : '段落の「▶ この場面を見る」で、その時刻から動画に戻れます。'}</p>`;
}
function renderToc() {
  const cur = clock.chapterAt(clock.T);
  $('#toc').innerHTML = `<h2 class="side-h">目次</h2><ol class="toc-list">${L.chapters.map(c => {
    const s = c.sectionId ? M.sectionStatus(c.sectionId, S()) : {known: false, ratio: 0};
    const q = L.goals.some(g => g.quizAfter === c.id);
    return `<li><button class="toc-item" data-ch="${c.id}" ${c === cur ? 'aria-current="step"' : ''}>
      <span class="toc-no num">${esc(c.no || '―')}</span>
      <span class="toc-main"><span class="toc-title">${esc(c.title)}</span>
      <span class="toc-meta"><span class="num">${mmss(c.dur)}</span>・${c.hasVideo ? '動画あり' : '字幕だけ'}${q ? '・<span aria-hidden="true">◆</span>問題' : ''}</span></span>
      <span class="toc-state">${s.known ? `${ic('check')}<span>済み</span>` : s.ratio ? `<span class="num">${Math.round(s.ratio * 100)}%</span>` : ''}</span>
    </button></li>`;
  }).join('')}</ol>`;
}
$('#toc').addEventListener('click', e => { const id = e.target.closest('[data-ch]')?.dataset.ch; if (!id) return; const c = M.chapter.get(id); if (mode === 'read' && !isWide()) { focusBlock(sectionFirstBlock(c.sectionId)); clock.seek(c.start); } else watchFrom(c.start); });

function renderSideGoals() {
  $('#side-goals').innerHTML = `<h2 class="side-h">ゴール</h2><ol class="goal-list is-compact">${L.goals.map((g, i) => goalCard(g, M.goalStatus(g.id, S()), i, {model: M, sectionsLinks: false})).join('')}</ol>`;
}
function refreshProgress() {
  renderToc(); renderSideGoals();
  for (const s of L.sections) { const h = $(`#head-${s.id} .psec-status`); if (h) h.innerHTML = statusHTML(s, M, S()); }
}
store.on(w => { if (w === 'progress' && view === 'lesson') { renderSideGoals(); renderToc(); } });

function openGoals() {
  openSheet({title: 'この章のゴール', body: `<p class="sub">知った＝見た・読んだ／わかった＝問題に正解。動画でも本文でも同じ進みです。</p><ol class="goal-list">${L.goals.map((g, i) => goalCard(g, M.goalStatus(g.id, S()), i, {model: M})).join('')}</ol>`});
}
$('#open-goals').addEventListener('click', openGoals);

function openSettings() {
  const st = S().settings;
  const sh = openSheet({title: '速さと字幕', body: `
    <fieldset class="set-group"><legend>再生の速さ</legend><div class="chips">${RATES.map(r => `<button class="chip" data-rate="${r}" aria-pressed="${r === clock.rate}">${r}倍</button>`).join('')}</div>
      <p class="sub">字幕だけの章も同じ速さで進みます。</p></fieldset>
    <fieldset class="set-group"><legend>字幕</legend><div class="chips"><button class="chip" data-cc="on" aria-pressed="${st.cc !== false}">オン</button><button class="chip" data-cc="off" aria-pressed="${st.cc === false}">オフ</button></div></fieldset>
    <fieldset class="set-group"><legend>字幕の大きさ</legend><div class="chips">${CAPS.map(([k, n]) => `<button class="chip" data-cap="${k}" aria-pressed="${(st.cap || 'm') === k}">${n}</button>`).join('')}</div></fieldset>
    <fieldset class="set-group"><legend>見本の確かめ用</legend><button class="btn danger-soft" id="reset">この端末の記録を消す</button></fieldset>`});
  sh.body.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.rate) { clock.setRate(+b.dataset.rate); store.setting('rate', +b.dataset.rate); player.flash(`${b.dataset.rate}倍`); }
    if (b.dataset.cc) { store.setting('cc', b.dataset.cc === 'on'); onTick(clock.T, {}); }
    if (b.dataset.cap) { store.setting('cap', b.dataset.cap); player.setCapSize(b.dataset.cap); }
    if (b.id === 'reset') { if (b.dataset.sure) { store.reset(); location.href = location.pathname; return; } b.dataset.sure = 1; b.textContent = '本当に消す（もう一度押す）'; return; }
    const grp = b.closest('.chips'); if (grp) grp.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', x === b));
    renderDock();
  });
}

// ---------- 本文 ----------
$('#article').innerHTML = articleHTML(M, S());
mountInlineQuizzes();
$('#article').addEventListener('click', e => {
  const w = e.target.closest('[data-watch]'); if (w) return watchFrom(M.timeOfBlock(w.dataset.watch));
  const s = e.target.closest('[data-watch-section]'); if (s) return watchFrom(M.chapterOfSection(s.dataset.watchSection).start);
});
// 本文で読んだ：段落が6割見えて1.5秒（本文で学んでいるとき）
const seenTimers = new Map();
const io = new IntersectionObserver(es => {
  for (const en of es) {
    const id = en.target.dataset.block;
    if (en.isIntersecting && en.intersectionRatio >= 0.6) {
      if (!seenTimers.has(id)) seenTimers.set(id, setTimeout(() => {
        seenTimers.delete(id);
        if (view === 'lesson' && mode === 'read') { let any = false; for (const b of M.beatsOfBlock(id)) any = store.cover(b, 'r') || any; if (any) refreshProgress(); }
      }, 1500));
    } else { clearTimeout(seenTimers.get(id)); seenTimers.delete(id); }
  }
}, {threshold: [0, 0.6]});
$$('#article .pb[data-beats]').forEach(el => io.observe(el));
// 読んでいる所を保存。PC で止まっているときに本文を動かしたら「本文で学ぶ」
let scrollT = 0;
const userScrolled = () => {
  userScrollAt = Date.now();
  if (view === 'lesson' && isWide() && !clock.playing && mode !== 'read') setMode('read');
};
addEventListener('wheel', userScrolled, {passive: true});
addEventListener('touchmove', userScrolled, {passive: true});
addEventListener('scroll', () => {
  clearTimeout(scrollT);
  scrollT = setTimeout(() => { if (view === 'lesson' && mode === 'read') { const id = readingBlock(); if (id) store.setPos({blockId: id}); } }, 300);
}, {passive: true});

// ---------- キー操作 ----------
addEventListener('keydown', e => {
  if (view !== 'lesson' || sheetOpen() || !$('#quiz-layer').hidden || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest('input,textarea,select,[role=slider]')) return;
  if ((e.key === ' ' || e.key === 'Enter') && e.target.closest('button,a,label')) return;
  const go = {' ': togglePlay, k: togglePlay, ArrowLeft: () => skip(-10), ArrowRight: () => skip(10), j: () => skip(-10), l: () => skip(10)}[e.key];
  if (go) { e.preventDefault(); go(); }
});
matchMedia('(min-width: 1024px)').addEventListener('change', () => setMode(mode));

// 下の操作と小さい動画の高さを CSS に渡す（文字を大きくしても本文が隠れないように）
function sizeVars() {
  const root = document.documentElement.style;
  root.setProperty('--dock-h', isWide() ? '0px' : `${$('#dock').offsetHeight}px`);
  root.setProperty('--mini-h', $('#player').dataset.size === 'mini' ? `${$('#player').offsetHeight}px` : '0px');
}
const ro = new ResizeObserver(sizeVars);
ro.observe($('#dock')); ro.observe($('#player'));

// ---------- はじめ ----------
renderHome(); renderDock(); renderNow(); renderToc(); renderSideGoals(); setMode(mode);
booted = true;
if (location.hash === '#lesson') enterLesson(mode, {resume: true}); else app.dataset.view = 'home';
window.__lesson = {clock, store, model: M, get mode() { return mode; }}; // 確かめ用
