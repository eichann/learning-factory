// ゴールのカード。知った／わかった／できた の3段に印（色だけでなく ✓・○・― と言葉で）。点数・バッジ・連続日数は出さない。
import {esc, ic} from '../dom.js';

const stage = (state, name, note) => {
  const mark = state === 'done' ? ic('check') : state === 'na' ? '<span aria-hidden="true">―</span>' : '<span class="ring" aria-hidden="true"></span>';
  const word = state === 'done' ? '済み' : state === 'na' ? '対象外' : 'まだ';
  return `<li class="stage" data-state="${state}"><span class="stage-mark">${mark}</span><span class="stage-text"><b>${name}</b><span class="sr-only">：${word}</span><small>${esc(note)}</small></span></li>`;
};

export function goalStages(st) {
  return `<ol class="stages">
    ${stage(st.known ? 'done' : 'todo', '知った', st.known ? st.how : st.ratio ? `${Math.round(st.ratio * 100)}% 見た・読んだ` : '見る か 読む')}
    ${stage(st.understood ? 'done' : 'todo', 'わかった', `問題 ${Math.min(st.correct, st.need)}/${st.need} 正解`)}
    ${stage('na', 'できた', 'この章では対象外')}
  </ol>`;
}

export function goalCard(g, st, i, {model, sectionsLinks = true} = {}) {
  const secs = g.sectionIds.map(s => model.section.get(s));
  return `<li class="goal-card" data-goal="${g.id}">
    <p class="goal-no">${ic('goal')}ゴール${i + 1}</p>
    <h3 class="goal-title">${esc(g.title)}</h3>
    ${goalStages(st)}
    ${sectionsLinks ? `<p class="goal-secs">学ぶ所：${secs.map(s => `<span>${esc(model.chapterOfSection(s.id)?.no || '')} ${esc(s.title)}</span>`).join('、')}</p>` : ''}
  </li>`;
}
