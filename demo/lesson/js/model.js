// data.js（window.LESSON）を引きやすくする。進み具合の計算もここだけで決める。
export const KNOW_MIN = 0.8; // 節の一言の8割を見た・読んだら「知った」
export const UNDERSTAND_MIN = 2; // ゴールの問題に2問正解したら「わかった」
export const BREAK_QUESTIONS = 2; // 動画の区切りで出す問題の数
export const SECONDS_PER_QUESTION = 25; // 1問にかかる目安

export function createModel(L) {
  const beat = new Map(), block = new Map(), section = new Map(), chapter = new Map(), goal = new Map(), question = new Map();
  L.chapters.forEach(c => { chapter.set(c.id, c); c.beats.forEach(b => beat.set(b.id, {...b, chapterId: c.id})); });
  L.sections.forEach(s => { section.set(s.id, s); s.blocks.forEach((b, i) => block.set(b.id, {...b, sectionId: s.id, index: i})); });
  L.goals.forEach(g => goal.set(g.id, g));
  L.questions.forEach(q => question.set(q.id, q));

  const chapterOfSection = sid => chapter.get(section.get(sid)?.chapterId);
  const sectionOfChapter = cid => section.get(chapter.get(cid)?.sectionId);
  const beatsOfSection = sid => chapterOfSection(sid)?.beats || [];

  // 一言 → 本文の段落（結べなかったら節の頭＝null）
  const blockOfBeat = bid => beat.get(bid)?.blockId || null;
  // 段落 → 場面の時刻。結ばれた一言がなければ、同じ節の前の段落の一言、それもなければ章の頭
  function timeOfBlock(id) {
    const b = block.get(id); const s = section.get(b.sectionId); const ch = chapterOfSection(s.id);
    for (let i = b.index; i >= 0; i--) { const x = s.blocks[i]; if (x.beatIds?.length) return beat.get(x.beatIds[0]).gStart; }
    return ch ? ch.start : 0;
  }
  // 段落の場面の終わり（次に結ばれた段落の時刻、なければ章の終わり）
  function endOfBlock(id) {
    const b = block.get(id); const s = section.get(b.sectionId); const ch = chapterOfSection(s.id);
    for (let i = b.index + 1; i < s.blocks.length; i++) { const x = s.blocks[i]; if (x.beatIds?.length) return beat.get(x.beatIds[0]).gStart; }
    return ch ? ch.start + ch.dur : 0;
  }
  const beatsOfBlock = id => (block.get(id)?.beatIds || []);

  function sectionStatus(sid, st) {
    const B = beatsOfSection(sid); if (!B.length) return {ratio: 0, known: false, w: 0, r: 0};
    let n = 0, w = 0, r = 0;
    for (const b of B) { const c = st.covered[b.id]; if (c) { n++; if (c.w) w++; if (c.r) r++; } }
    return {ratio: n / B.length, known: n / B.length >= KNOW_MIN, w, r, n, total: B.length};
  }
  function goalStatus(gid, st) {
    const g = goal.get(gid);
    const S = g.sectionIds.map(s => sectionStatus(s, st));
    const n = S.reduce((a, x) => a + (x.n || 0), 0), total = S.reduce((a, x) => a + (x.total || 0), 0);
    const w = S.reduce((a, x) => a + x.w, 0), r = S.reduce((a, x) => a + x.r, 0);
    const correct = g.questionIds.filter(q => st.answers[q]?.everOk).length;
    const how = w && r ? '動画と本文で' : w ? '動画で見た' : r ? '本文で読んだ' : '';
    return {known: S.every(x => x.known), ratio: total ? n / total : 0, how, correct, understood: correct >= UNDERSTAND_MIN, need: UNDERSTAND_MIN};
  }
  // 区切りで出す問題：まだ正解していない問題から順に
  const breakQuestions = (gid, st) => goal.get(gid).questionIds.filter(q => !st.answers[q]?.everOk).slice(0, BREAK_QUESTIONS);
  const goalsEndingAt = cid => L.goals.filter(g => g.quizAfter === cid);
  const breakCount = L.goals.filter(g => g.quizAfter).length * BREAK_QUESTIONS;

  return {L, beat, block, section, chapter, goal, question, chapterOfSection, sectionOfChapter, blockOfBeat, timeOfBlock, endOfBlock, beatsOfBlock,
    sectionStatus, goalStatus, breakQuestions, goalsEndingAt, breakCount};
}
