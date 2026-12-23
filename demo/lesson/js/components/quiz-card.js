// 問題ひとつ。動画の区切り（上に重ねる）と本文の中（節の終わり）の両方で同じものを使う。
// 間違えたときの「戻る先」は、今の見方（mode）で変わる：動画＝その場面の30秒、本文＝その段落。
import {esc, ic, LETTERS} from '../dom.js';
import {optionButton} from './option-button.js';
import {explanation} from './explanation.js';

export function quizCard(q, {store, model, getMode, onBack, next, meta = ''}) {
  const el = document.createElement('div');
  el.className = 'quiz'; el.dataset.qid = q.id;
  let chosen = null;
  const goal = model.goal.get(q.goal);
  const name = `q-${q.id}-${Math.random().toString(36).slice(2, 6)}`;

  function render(result = null) {
    const opts = q.choices.map((c, i) => optionButton({
      name, value: c.id, letter: LETTERS[i], label: c.label, checked: chosen === c.id, disabled: !!result,
      result: result ? (c.id === q.answer ? 'correct' : c.id === chosen ? 'wrong' : null) : null,
    })).join('');
    const ok = result === 'ok';
    const mode = getMode();
    const backLabel = mode === 'watch' ? `${ic('video')}この場面を見る（30秒）` : `${ic('book')}本文のその段落へ`;
    const backNote = mode === 'watch' ? '動画で学んでいるので、関係する場面の30秒を見直してから答え直します。' : '本文で学んでいるので、根拠の段落へ移ります。';
    el.innerHTML = `
      <p class="quiz-meta">${ic('goal')}<span>${esc(goal.title)}</span>${meta ? `<span class="quiz-count">${esc(meta)}</span>` : ''}</p>
      <fieldset class="quiz-set"><legend class="quiz-prompt">${esc(q.prompt)}</legend><div class="opts">${opts}</div></fieldset>
      ${result ? `<div class="quiz-result" role="status">
          <p tabindex="-1" class="verdict ${ok ? 'ok' : 'ng'}">${ok ? `${ic('check')}正解です` : `${ic('x')}ちがいます。正しいのは ${LETTERS[q.choices.findIndex(c => c.id === q.answer)]} です`}</p>
          ${ok ? '' : `<p class="mistake">よくある思い違い：${esc(goal.mistake)}</p>`}
          ${explanation(q, chosen)}
          <div class="quiz-actions">
            ${ok ? (next ? `<button class="btn primary lg" data-act="next">${esc(next.label)}</button>` : '')
              : `<p class="back-note">${backNote}</p><button class="btn primary lg" data-act="back">${backLabel}</button><button class="btn secondary" data-act="retry">答え直す</button>`}
            ${!ok && next?.skipLabel ? `<button class="btn ghost" data-act="next">${esc(next.skipLabel)}</button>` : ''}
          </div></div>`
        : `<div class="quiz-actions"><button class="btn primary lg" data-act="answer" ${chosen ? '' : 'disabled'}>答える</button>${next?.skipLabel ? `<button class="btn ghost" data-act="next">${esc(next.skipLabel)}</button>` : ''}</div>`}`;
  }
  el.addEventListener('change', e => { if (e.target.name === name) { chosen = e.target.value; render(); el.querySelector(`input[value="${chosen}"]`)?.focus(); } });
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-act]')?.dataset.act; if (!a) return;
    if (a === 'answer' && chosen) {
      const ok = chosen === q.answer; store.answer(q.id, chosen, ok); render(ok ? 'ok' : 'ng');
      el.querySelector('.verdict')?.focus?.();
    }
    if (a === 'retry') { chosen = null; render(); el.querySelector('input')?.focus(); }
    if (a === 'back') onBack(q, getMode(), el);
    if (a === 'next') next?.fn();
  });
  el.reset = () => { chosen = null; render(); };
  render();
  return el;
}
