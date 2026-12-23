// 見本の通しの確かめ。390×844 と 1280×800 で主な流れを操作し、横はみ出し・小さすぎるタップ・画面の誤りを数える。
//   (cd demo/lesson && python3 -m http.server 3150 --bind 127.0.0.1) を立ててから
//   node demo/lesson/check.mjs        （LESSON_URL で別のアドレス）
// 画面写しは demo/lesson/shots/（Git の対象外）
import {chromium} from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const here = path.dirname(url.fileURLToPath(import.meta.url));
const URL_ = process.env.LESSON_URL || 'http://127.0.0.1:3150/';
const SHOTS = path.join(here, 'shots');
fs.mkdirSync(SHOTS, {recursive: true});

const results = [];
const fail = [];
const ok = (cond, msg) => { (cond ? results : fail).push(msg); console.log(cond ? '  ✓' : '  ✗', msg); };

async function audit(page, label) { // 横はみ出し・44px 未満の押せるもの
  return page.evaluate(label => {
    const de = document.documentElement;
    const overflow = de.scrollWidth - de.clientWidth;
    const small = [];
    for (const el of document.querySelectorAll('button, a[href], [role=slider], label.opt, .chip')) {
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      if (!r.width || !r.height || cs.visibility === 'hidden' || el.closest('[hidden]')) continue;
      if (el.classList.contains('skip')) continue;
      if (r.height < 43.5 || r.width < 43.5) small.push(`${el.tagName.toLowerCase()}.${el.className} ${Math.round(r.width)}×${Math.round(r.height)} "${el.textContent.trim().slice(0, 12)}"`);
    }
    return {label, overflow, small};
  }, label);
}

async function run(name, viewport, opts = {}) {
  console.log(`\n== ${name} ${viewport.width}×${viewport.height}${opts.reducedMotion ? '（動きを減らす）' : ''}`);
  const browser = await chromium.launch({channel: 'chrome'});
  const ctx = await browser.newContext({viewport, deviceScaleFactor: 2, isMobile: viewport.width < 600, hasTouch: viewport.width < 600, reducedMotion: opts.reducedMotion || 'no-preference'});
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  const audits = [];
  const shot = async (n) => { await page.waitForTimeout(250); await page.screenshot({path: path.join(SHOTS, `${name}-${n}.png`)}); audits.push(await audit(page, n)); };
  const L = () => page.evaluate(() => ({T: __lesson.clock.T, playing: __lesson.clock.playing, mode: __lesson.mode, ch: __lesson.clock.chapterAt(__lesson.clock.T).id}));
  const wide = viewport.width >= 1024;
  const tap = sel => page.locator(sel).first().click();

  await page.goto(URL_ + '?reset');
  await page.waitForFunction(() => window.__lesson);
  // 1. 章の頭
  ok(await page.locator('#home .goal-card').count() === 5, `${name}: 章の頭にゴールのカード5枚`);
  ok(await page.locator('#home .time-card').textContent().then(t => t.includes('スマホで終わる時間')), `${name}: 全体の時間とスマホで終わる時間`);
  await shot('01-home');
  await page.screenshot({path: path.join(SHOTS, `${name}-01-home-full.png`), fullPage: true});

  // 2. 動画で学ぶ（字幕は最初からオン）
  await tap('[data-start="watch"]');
  await page.waitForFunction(() => __lesson.clock.loaded, null, {timeout: 20000});
  await page.waitForTimeout(2500);
  let s = await L();
  ok(s.playing && s.T > 0.8 && s.mode === 'watch', `${name}: 動画が再生される（T=${s.T.toFixed(1)}）`);
  ok(await page.locator('.lp-cap span').textContent().then(t => t.length > 5), `${name}: 字幕が最初から出ている`);
  await shot('02-watch');

  // 3. 気になった → その場面の本文
  await tap('[data-d="ask"]');
  s = await L();
  ok(!s.playing, `${name}: 気になったで一時停止`);
  const pausedT = s.T;
  if (!wide) {
    ok(await page.locator('.sheet .pb.is-focus').count() === 1, `${name}: シートに今の場面の段落が光る`);
    await shot('03-curious-sheet');
    // 閉じると続きから
    await tap('.sheet-foot [data-close]');
    await page.waitForTimeout(800);
    s = await L();
    ok(s.playing && Math.abs(s.T - pausedT) < 2.5, `${name}: シートを閉じると続きから（${pausedT.toFixed(1)}→${s.T.toFixed(1)}）`);
    // もう一度出して「本文で読み続ける」
    await tap('[data-d="ask"]');
    await tap('#sheet-read');
  } else {
    ok(await page.locator('#article .pb.is-focus').count() === 1, `${name}: 右の本文で今の場面の段落が光る`);
    await shot('03-curious-side');
    await tap('[data-d="read"]');
  }
  await page.waitForTimeout(700);
  s = await L();
  ok(s.mode === 'read', `${name}: 本文で学ぶに切り替わる`);
  const focusId = await page.locator('#article .pb.is-focus').getAttribute('data-block');
  const focusTop = await page.locator('#article .pb.is-focus').evaluate(el => el.getBoundingClientRect().top);
  const miniBottom = await page.locator('#player').evaluate(el => el.getBoundingClientRect().bottom);
  ok(!!focusId && focusTop >= (wide ? -1 : miniBottom - 1) && focusTop < viewport.height / 2, `${name}: 今の場面の段落（${focusId}）が見える位置に（上端 ${Math.round(focusTop)}）`);
  if (!wide) ok(await page.locator('#player').getAttribute('data-size') === 'mini', `${name}: 読むときは動画が上に小さく固定`);
  await shot('04-read');

  // 4. 段落の「▶ この場面を見る」
  const target = page.locator('#blk-b10 [data-watch]');
  await target.scrollIntoViewIfNeeded();
  const want = await page.evaluate(() => __lesson.model.timeOfBlock('b10'));
  await target.click();
  await page.waitForTimeout(900);
  s = await L();
  ok(s.mode === 'watch' && s.playing && Math.abs(s.T - want) < 2, `${name}: この場面を見る→その時刻から再生（${want.toFixed(1)}→${s.T.toFixed(1)}）`);
  await shot('05-watch-from-paragraph');

  // 5. 区切りの問題（1 の章の終わり）→ わざと間違える → その場面の30秒へ
  const c1 = await page.evaluate(() => { const c = __lesson.model.chapter.get('c1'); return c.start + c.dur; });
  await page.evaluate(T => __lesson.clock.seek(T), c1 - 1.2);
  await page.waitForSelector('#quiz-layer:not([hidden]) .quiz', {timeout: 8000});
  ok(true, `${name}: 1 の章の終わりで区切りの問題が動画の上に出る`);
  await shot('06-break-quiz');
  const q1 = await page.locator('#quiz-layer .quiz').getAttribute('data-qid');
  const wrong = await page.evaluate(id => __lesson.model.question.get(id).choices.find(c => c.id !== __lesson.model.question.get(id).answer).id, q1);
  await page.locator(`#quiz-layer input[value="${wrong}"]`).check({force: true});
  await tap('#quiz-layer [data-act="answer"]');
  ok(await page.locator('#quiz-layer .verdict.ng').count() === 1, `${name}: 間違えると「ちがいます」と印`);
  ok(await page.locator('#quiz-layer .ex-why').count() >= 2 && await page.locator('#quiz-layer .ex-quote cite').count() === 1, `${name}: 選択肢ごとの why と根拠（cite）`);
  ok((await page.locator('#quiz-layer [data-act="back"]').textContent()).includes('30秒'), `${name}: 動画で学んでいるので戻る先は「この場面を見る（30秒）」`);
  await page.locator('#quiz-layer .quiz-result').scrollIntoViewIfNeeded();
  await shot('07-wrong');
  const back = await page.evaluate(id => { const m = __lesson.model, q = m.question.get(id), b = m.beat.get(q.back.beatId), ch = m.chapter.get(b.chapterId); return {from: Math.max(ch.start, b.gEnd - 30), to: b.gEnd}; }, q1);
  await tap('#quiz-layer [data-act="back"]');
  await page.waitForTimeout(900);
  s = await L();
  ok(s.playing && s.T >= back.from - 0.5 && s.T <= back.from + 3, `${name}: その場面の30秒前から再生（${back.from.toFixed(1)}〜${back.to.toFixed(1)}、いま ${s.T.toFixed(1)}）`);
  await shot('08-rewind');
  // 早送りで見直しの終わりへ → 問題がもう一度出る
  await page.evaluate(to => __lesson.clock.seek(to - 0.6), back.to);
  await page.waitForSelector('#quiz-layer:not([hidden]) .quiz [data-act="answer"]', {timeout: 6000});
  ok(true, `${name}: 見直しが終わると問題に戻る`);
  // 正しく答えて次へ（2問）
  for (let i = 0; i < 2; i++) {
    const qid = await page.locator('#quiz-layer .quiz').getAttribute('data-qid');
    const ans = await page.evaluate(id => __lesson.model.question.get(id).answer, qid);
    await page.locator(`#quiz-layer input[value="${ans}"]`).check({force: true});
    await tap('#quiz-layer [data-act="answer"]');
    await tap('#quiz-layer [data-act="next"]');
  }
  await page.waitForTimeout(800);
  s = await L();
  ok(s.playing && s.ch === 'c2', `${name}: 答え終わると次の章へ続きから（${s.ch}）`);
  const g1 = await page.evaluate(() => __lesson.model.goalStatus('apa-refusal', __lesson.store.state));
  ok(g1.understood, `${name}: ゴール1が「わかった」に（${g1.correct}問正解）`);

  // 6. 字幕だけの章（3）も同じ操作で進む
  const c3 = await page.evaluate(() => __lesson.model.chapter.get('c3').start);
  await page.evaluate(T => __lesson.clock.seek(T + 1), c3);
  await page.waitForTimeout(1500);
  s = await L();
  ok(s.playing && s.ch === 'c3' && s.T > c3 + 1.5, `${name}: 動画のない章は字幕だけで進む（T=${s.T.toFixed(1)}）`);
  ok(await page.locator('.lp-still').isVisible(), `${name}: 動画のない章は静止画＋字幕`);
  await shot('09-caption-only');

  // 7. 本文で学んでいるときに間違える → その段落へ
  await page.evaluate(() => __lesson.clock.pause());
  if (!wide) await tap('[data-d="read"]'); else { await tap('[data-d="read"]'); }
  await page.waitForTimeout(400);
  const slot = page.locator('#article .quiz-slot[data-goal="apa-arrival"] .quiz');
  await slot.scrollIntoViewIfNeeded();
  const q3 = await slot.getAttribute('data-qid');
  const wrong3 = await page.evaluate(id => __lesson.model.question.get(id).choices.find(c => c.id !== __lesson.model.question.get(id).answer).id, q3);
  await slot.locator(`input[value="${wrong3}"]`).check({force: true});
  await slot.locator('[data-act="answer"]').click();
  ok((await slot.locator('[data-act="back"]').textContent()).includes('段落'), `${name}: 本文で学んでいるので戻る先は「本文のその段落へ」`);
  await slot.locator('.quiz-result').scrollIntoViewIfNeeded();
  await shot('10-read-wrong');
  const backBlock = await page.evaluate(id => __lesson.model.question.get(id).back.blockId, q3);
  await slot.locator('[data-act="back"]').click();
  await page.waitForTimeout(900);
  ok(await page.locator(`#blk-${backBlock}.is-focus`).count() === 1, `${name}: 根拠の段落（${backBlock}）へ移って光る`);
  ok(await page.locator('#back-chip:not([hidden])').count() === 1, `${name}: 「問題に戻る」が出る`);
  await shot('11-read-back');
  await tap('#back-chip button');
  await page.waitForTimeout(600);

  // 8. 本文で読む → 「知った」の印（動画で見ても本文で読んでも同じ進み）
  for (const id of ['b7', 'b10', 'b12']) { await page.locator(`#blk-${id}`).scrollIntoViewIfNeeded(); await page.evaluate(id => document.getElementById('blk-' + id).scrollIntoView({block: 'center'}), id); await page.waitForTimeout(1700); }
  const g1b = await page.evaluate(() => __lesson.model.goalStatus('apa-refusal', __lesson.store.state));
  ok(g1b.known, `${name}: ゴール1が「知った」に（${g1b.how}）`);
  if (wide) await page.locator('#side-goals').scrollIntoViewIfNeeded(); else await tap('#open-goals');
  await page.waitForTimeout(300);
  ok(await page.locator(`${wide ? '#side-goals' : '.sheet'} .goal-card[data-goal="apa-refusal"] .stage[data-state="done"]`).first().isVisible(), `${name}: ゴールのカードに ✓ の印`);
  await shot('12-goals');
  if (!wide) await page.keyboard.press('Escape');

  // 9. 速さ・字幕の大きさ
  await tap('[data-d="set"]');
  await tap('.chip[data-rate="3"]');
  await tap('.chip[data-cap="xl"]');
  await shot('13-settings');
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => __lesson.clock.rate) === 3, `${name}: 3倍にできる`);
  await tap('[data-d="watch"]').catch(() => tap('[data-d="play"]'));
  await page.waitForTimeout(1200);
  await shot('14-rate3-capxl');

  // 10. 再訪で続きから
  await page.evaluate(() => { __lesson.clock.pause(); __lesson.store.flush(); });
  const before = await L();
  await page.goto(URL_);
  await page.waitForFunction(() => window.__lesson);
  ok(await page.locator('.resume-card').isVisible(), `${name}: 再訪で「続きから」が出る`);
  await shot('15-resume');
  await tap('[data-start="resume"]');
  await page.waitForTimeout(800);
  s = await L();
  ok(Math.abs(s.T - before.T) < 3, `${name}: 続きから（${before.T.toFixed(1)}→${s.T.toFixed(1)}）`);
  await page.evaluate(() => __lesson.clock.pause());

  // 11. 文字 200%
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.waitForTimeout(400);
  await shot('16-text200-lesson');
  await page.evaluate(() => __lesson.clock.pause());
  await tap('#to-home');
  await page.waitForTimeout(300);
  await shot('17-text200-home');
  if (!wide) { await tap('[data-start="read"]'); await page.waitForTimeout(400); await shot('18-text200-read'); }

  const bad = audits.filter(a => a.overflow > 0);
  const small = [...new Set(audits.flatMap(a => a.small.map(x => `${a.label}: ${x}`)))];
  ok(bad.length === 0, `${name}: 横はみ出し 0（${bad.map(a => `${a.label} ${a.overflow}px`).join('、') || 'なし'}）`);
  ok(small.length === 0, `${name}: 44px 未満の押せるもの 0${small.length ? '\n     ' + small.join('\n     ') : ''}`);
  ok(errors.length === 0, `${name}: コンソールの誤り 0${errors.length ? '\n     ' + errors.join('\n     ') : ''}`);
  await browser.close();
  return {name, audits: audits.length, errors: errors.length, overflow: bad.length, small: small.length};
}

const out = [];
out.push(await run('phone', {width: 390, height: 844}));
out.push(await run('pc', {width: 1280, height: 800}));
out.push(await run('phone-rm', {width: 390, height: 844}, {reducedMotion: 'reduce'}));
console.log('\n== まとめ');
console.table(out);
console.log(`確かめ ${results.length + fail.length} 件中 ${results.length} 件 OK、${fail.length} 件 NG`);
if (fail.length) { console.log(fail.join('\n')); process.exitCode = 1; }
