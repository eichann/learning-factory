// 本体 src/components/learning/prose.tsx に当たる本文。段落ごとに data-block を持ち、
// 動画の一言と結ばれた段落には「▶ この場面を見る」を付ける（時刻は data.js の対応表から）。
import {esc, ic, mmss} from '../dom.js';

export function blockHTML(b, model, {buttons = true, prefix = 'blk'} = {}) {
  let inner = '';
  if (b.type === 'p') inner = `<p>${b.html}</p>`;
  else if (b.type === 'h') inner = `<h3 class="pb-h">${b.html}</h3>`;
  else if (b.type === 'ul') inner = `<ul>${b.items.map(i => `<li>${i}</li>`).join('')}</ul>`;
  else if (b.type === 'quote') inner = `<blockquote class="law">${b.cite ? `<cite>${esc(b.cite)}</cite>` : ''}<p>${b.html}</p></blockquote>`;
  else if (b.type === 'table') inner = `<div class="table-wrap" tabindex="0" role="region" aria-label="表"><table><thead><tr>${b.head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map((c, i) => i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  else if (b.type === 'figure') inner = `<figure><img src="${esc(b.src)}" alt="${esc(b.alt)}" loading="lazy"><figcaption>${esc(b.alt)}</figcaption></figure>`;
  else if (b.type === 'quiz') inner = `<div class="quiz-slot" data-qid="${esc(b.qid)}"></div>`;
  const anchored = b.beatIds?.length;
  const btn = buttons && anchored ? watchButton(model.timeOfBlock(b.id), model, `data-watch="${b.id}"`, 'この場面を見る') : '';
  return `<div class="pb pb-${b.type}" id="${prefix}-${b.id}" data-block="${b.id}" ${anchored ? `data-beats="${b.beatIds.join(' ')}"` : ''}>
    <span class="here-tag" aria-hidden="true">${ic('left')}いまの場面</span>${inner}${btn}</div>`;
}

function watchButton(T, model, attr, label) {
  const ch = [...model.chapter.values()].findLast(c => T >= c.start - 1e-6);
  const how = ch?.hasVideo ? '' : '<span class="wb-note">字幕だけ</span>';
  return `<button class="btn watch-btn" ${attr}>${ic('play')}<span>${label}</span><span class="wb-time num">${mmss(T)}</span>${how}</button>`;
}

// 節の進み：✓ と言葉（見た／読んだ）。途中は割合
export function statusHTML(s, model, st) {
  const x = model.sectionStatus(s.id, st);
  const how = x.w && x.r ? '見た・読んだ' : x.w ? '見た' : x.r ? '読んだ' : '';
  return x.known ? `${ic('check')}${how}` : x.ratio ? `${Math.round(x.ratio * 100)}% 見た・読んだ` : '';
}

export function sectionHead(s, model, st) {
  const ch = model.chapterOfSection(s.id);
  const goals = s.goalIds.map(g => model.goal.get(g).title);
  return `<p class="psec-kicker">${ch?.no ? `<span class="num">${esc(ch.no)}</span>` : ''}
      <span class="tag ${ch?.hasVideo ? '' : 'is-cap'}">${ch?.hasVideo ? ic('video') + '動画あり' : '字幕だけ（動画は準備中）'}</span>
      <span class="psec-status">${statusHTML(s, model, st)}</span></p>
    <h2 id="h-${s.id}">${esc(s.id === 'lead' ? 'はじめに' : s.title)}</h2>
    ${goals.length ? `<p class="psec-goals">${ic('goal')}${goals.map(esc).join(' ／ ')}</p>` : ''}
    ${ch ? watchButton(ch.start, model, `data-watch-section="${s.id}"`, 'この節を見る') : ''}`;
}

export function articleHTML(model, st) {
  const L = model.L;
  return `<header class="article-head"><p class="eyebrow">行政書士・行政手続法</p><h1>${esc(L.title)}</h1></header>
  ${L.sections.map(s => `<section class="psec" id="sec-${s.id}" data-section="${s.id}" aria-labelledby="h-${s.id}">
      <header class="psec-head" id="head-${s.id}">${sectionHead(s, model, st)}</header>
      ${s.blocks.map(b => blockHTML(b, model)).join('')}
      ${L.goals.filter(g => g.sectionIds.at(-1) === s.id).map(g => `<div class="quiz-slot" data-goal="${g.id}"></div>`).join('')}
    </section>`).join('')}`;
}
