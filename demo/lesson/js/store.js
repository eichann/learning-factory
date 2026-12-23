// 学びの記録（この端末の localStorage）。
// 進み具合の目盛りは「一言（beat）」ひとつ。動画で見ても本文で読んでも、同じ一言に印がつく。
const DEFAULT = () => ({
  pos: {T: 0, mode: 'watch', blockId: null, at: 0}, // 今いる所
  covered: {}, // beatId → {w: 見た, r: 読んだ}
  answers: {}, // questionId → {choice, ok, everOk, tries}
  settings: {rate: 1, cc: true, cap: 'm'},
});

export function createStore(lessonId) {
  const key = `lf.lesson.${lessonId}`;
  let s;
  try { s = {...DEFAULT(), ...JSON.parse(localStorage.getItem(key) || '{}')}; } catch { s = DEFAULT(); }
  let timer = 0;
  const save = () => { clearTimeout(timer); timer = setTimeout(flush, 250); };
  const flush = () => { clearTimeout(timer); try { localStorage.setItem(key, JSON.stringify(s)); } catch { /* 容量切れは無視 */ } };
  addEventListener('pagehide', flush);
  const listeners = new Set();
  const emit = what => listeners.forEach(f => f(what));
  return {
    get state() { return s; },
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    setPos(p) { s.pos = {...s.pos, ...p, at: Date.now()}; save(); },
    cover(beatId, how) { // how: 'w' | 'r'
      const c = s.covered[beatId] ||= {};
      if (c[how]) return false;
      c[how] = 1; save(); emit('progress'); return true;
    },
    answer(qid, choice, ok) {
      const a = s.answers[qid] ||= {tries: 0, everOk: false};
      a.choice = choice; a.ok = ok; a.tries++; if (ok) a.everOk = true; save(); emit('progress');
    },
    setting(k, v) { s.settings[k] = v; save(); emit('settings'); },
    hasSaved() { return s.pos.at > 0; },
    reset() { s = DEFAULT(); flush(); emit('progress'); emit('settings'); },
    flush,
  };
}
