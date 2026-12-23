// 本体 src/components/learning/explanation.tsx に当たる。要点 → 選択肢ごとの「なぜ」→ 根拠（条文と出典）。
import {esc, ic, LETTERS} from '../dom.js';

export function explanation(q, chosen) {
  const rows = q.choices.map((c, i) => {
    const ok = c.id === q.answer, mine = c.id === chosen;
    const tag = ok ? `<b class="ex-tag ok">${ic('check')}正解</b>` : mine ? `<b class="ex-tag ng">${ic('x')}あなたの答え</b>` : '';
    const why = ok ? '' : c.why ? `<p class="ex-why">${esc(c.why)}</p>` : '';
    return `<li class="ex-row ${ok ? 'is-ok' : ''} ${mine && !ok ? 'is-ng' : ''}"><div class="ex-head"><span class="ex-letter">${LETTERS[i]}</span><span>${esc(c.label)}</span>${tag}</div>${why}</li>`;
  }).join('');
  return `<div class="ex">
    <p class="ex-point"><b>ポイント</b>${esc(q.reason)}</p>
    <ul class="ex-list" aria-label="選択肢ごとの説明">${rows}</ul>
    ${q.quote ? `<blockquote class="ex-quote"><p>${esc(q.quote)}</p><cite>${esc(q.cite)}</cite></blockquote>` : `<p class="ex-cite">出典：${esc(q.cite)}</p>`}
  </div>`;
}
