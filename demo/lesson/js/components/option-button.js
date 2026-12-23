// 本体 src/components/learning/option-button.tsx に当たる。中身は本物のラジオボタン。
// result: 'correct'（正解の選択肢）| 'wrong'（選んだが誤り）。色に加えて印と言葉を出す。
import {esc, ic} from '../dom.js';

export function optionButton({name, value, letter, label, checked = false, result = null, disabled = false}) {
  const state = result || (checked ? 'selected' : 'idle');
  const mark = result === 'correct' ? `<span class="opt-tag">${ic('check')}正解</span>` : result === 'wrong' ? `<span class="opt-tag">${ic('x')}あなたの答え</span>` : '';
  return `<label class="opt" data-state="${state}">
    <input type="radio" class="sr-only" name="${esc(name)}" value="${esc(value)}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
    <span class="opt-letter" aria-hidden="true">${esc(letter)}</span>
    <span class="opt-body"><span>${esc(label)}</span>${mark}</span>
  </label>`;
}
