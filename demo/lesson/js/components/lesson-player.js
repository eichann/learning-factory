// 動画の囲み（本体ではまだない部品：DESIGN_SYSTEM.md「図と動画の囲みの部品」）。
// 動画がある章は <video>、ない章は「静止画＋字幕」。字幕は最初からオン。大きさは4段。
// size: 'full'（動画で学ぶ）| 'mini'（本文を読むとき、上に小さく固定）
import {$, esc, ic, mmss} from '../dom.js';

export function createPlayer(root, model, {onSeek, onToggle, onExpand}) {
  const L = model.L;
  root.innerHTML = `
    <div class="lp-stage">
      <video playsinline preload="auto" aria-label="動画：${esc(L.videoTitle)}"></video>
      <div class="lp-still" hidden><p class="lp-still-no"></p><p class="lp-still-title"></p><p class="lp-still-note">この場面の動画は準備中です。字幕だけで進みます（仮の再生）</p></div>
      <button class="lp-big" type="button" aria-label="再生">${ic('play')}</button>
      <p class="lp-flash" aria-hidden="true"></p>
      <p class="lp-wait" hidden>動画を読み込んでいます…</p>
    </div>
    <div class="lp-cap" aria-label="字幕"><span></span></div>
    <div class="lp-mini">
      <p class="lp-mini-ch"></p>
      <p class="lp-mini-cap"></p>
    </div>
    <button class="btn icon lp-mini-play" type="button" aria-label="再生">${ic('play')}</button>
    <button class="btn icon ghost lp-mini-expand" type="button" aria-label="動画で学ぶに戻る">${ic('expand')}</button>
    <div class="lp-bar">
      <div class="lp-seek" role="slider" tabindex="0" aria-label="再生位置（全体）" aria-valuemin="0" aria-valuemax="${Math.round(L.total)}">
        ${L.chapters.map(c => `<span class="seg ${c.hasVideo ? '' : 'is-cap'}" style="flex-grow:${c.dur.toFixed(2)}" title="${esc(c.no)} ${esc(c.title)}${c.hasVideo ? '' : '（字幕だけ）'}"><i></i>${L.goals.some(g => g.quizAfter === c.id) ? '<b class="qmark" aria-hidden="true">◆</b>' : ''}</span>`).join('')}
      </div>
      <p class="lp-time num"><span class="t-now">0:00</span> / ${mmss(L.total)}<span class="t-left"></span></p>
      <p class="lp-legend"><span class="lg-cap">斜線</span>＝字幕だけで進む章　<span aria-hidden="true">◆</span>＝問題の区切り</p>
    </div>`;
  const v = $('video', root), still = $('.lp-still', root), cap = $('.lp-cap span', root), capBox = $('.lp-cap', root);
  const seek = $('.lp-seek', root), segs = [...root.querySelectorAll('.seg i')];
  const at = e => { const r = seek.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * L.total; };
  let drag = false;
  seek.addEventListener('pointerdown', e => { drag = true; seek.setPointerCapture(e.pointerId); onSeek(at(e)); });
  seek.addEventListener('pointermove', e => { if (drag) onSeek(at(e)); });
  seek.addEventListener('pointerup', () => drag = false);
  seek.addEventListener('pointercancel', () => drag = false);
  seek.addEventListener('keydown', e => {
    const d = {ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5}[e.key];
    if (d) { e.preventDefault(); onSeek(api.T + d); }
    if (e.key === 'Home') { e.preventDefault(); onSeek(0); }
    if (e.key === 'End') { e.preventDefault(); onSeek(L.total - 1); }
  });
  $('.lp-big', root).addEventListener('click', onToggle);
  $('.lp-mini-play', root).addEventListener('click', onToggle);
  $('.lp-mini-expand', root).addEventListener('click', onExpand);
  v.addEventListener('click', onToggle);
  still.addEventListener('click', onToggle);

  let flashT = 0;
  const api = {
    video: v, T: 0,
    update(T, {chapter, beat, playing, rate, cc}) {
      api.T = T;
      const local = T - chapter.start;
      const showCap = cc && beat && T >= beat.gStart - 0.05 && T <= beat.gEnd + 0.6;
      cap.textContent = showCap ? beat.cap : ''; capBox.hidden = !cc;
      still.hidden = chapter.hasVideo && !api.failed; v.hidden = !still.hidden;
      if (!still.hidden) { $('.lp-still-no', root).textContent = chapter.no ? `第${chapter.no}節` : 'はじめに'; $('.lp-still-title', root).textContent = chapter.title; }
      L.chapters.forEach((c, i) => { const p = Math.min(1, Math.max(0, (T - c.start) / c.dur)); segs[i].style.width = `${p * 100}%`; });
      seek.setAttribute('aria-valuenow', Math.round(T));
      seek.setAttribute('aria-valuetext', `${mmss(T)}、${chapter.no ? chapter.no + ' ' : ''}${chapter.title}`);
      $('.t-now', root).textContent = mmss(T);
      $('.t-left', root).textContent = rate !== 1 ? `　${rate}倍であと ${mmss((L.total - T) / rate)}` : `　あと ${mmss(L.total - T)}`;
      $('.lp-mini-ch', root).textContent = `${chapter.no ? chapter.no + ' ' : ''}${chapter.title}${chapter.hasVideo ? '' : '（字幕だけ）'}`;
      $('.lp-mini-cap', root).textContent = beat?.cap || '';
      const label = playing ? '一時停止' : '再生';
      for (const b of root.querySelectorAll('.lp-big,.lp-mini-play')) { b.setAttribute('aria-label', label); b.innerHTML = ic(playing ? 'pause' : 'play'); }
      root.classList.toggle('is-playing', playing);
      void local;
    },
    flash(text) { const f = $('.lp-flash', root); f.textContent = text; f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); clearTimeout(flashT); flashT = setTimeout(() => f.classList.remove('go'), 1200); },
    wait(on) { $('.lp-wait', root).hidden = !on; },
    setCapSize(s) { root.dataset.cap = s; },
    setSize(s) { root.dataset.size = s; },
  };
  return api;
}
