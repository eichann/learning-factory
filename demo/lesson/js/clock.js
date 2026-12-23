// 章を通した1本の時計。動画がある章は <video> の位置から、ない章は「字幕だけの仮の再生」で時刻を進める。
// 呼ぶ側は動画の有無を気にせず、play / pause / seek / rate だけを使う。
// T は「レッスンの通し時刻」（最初の章の頭が 0）。beat.gStart / gEnd と同じ目盛り。
export class LessonClock {
  constructor(video, lesson, h = {}) {
    this.v = video; this.L = lesson; this.h = h;
    this.T = 0; this.playing = false; this.rate = 1; this.until = null; this.ch = lesson.chapters[0];
    this.loaded = false;
    // python の簡易サーバーは途中からの読み込み（Range）に対応しないので、丸ごと読んでから使う
    this.ready = fetch(lesson.video.src).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then(b => new Promise((res, rej) => {
        video.src = URL.createObjectURL(b);
        video.addEventListener('loadedmetadata', () => { this.loaded = true; res(); }, {once: true});
        video.addEventListener('error', () => rej(new Error('動画を開けません')), {once: true});
      }))
      .then(() => { this.v.playbackRate = this.rate; this.sync(); this.h.onLoad?.(true); })
      .catch(e => { this.failed = true; this.h.onLoad?.(false, e); });
    this.loop = this.loop.bind(this);
  }
  get total() { return this.L.total; }
  chapterAt(T) { const C = this.L.chapters; for (let i = C.length - 1; i >= 0; i--) if (T >= C[i].start - 1e-6) return C[i]; return C[0]; }
  beatAt(T) {
    const ch = this.chapterAt(T); let b = null;
    for (const x of ch.beats) if (T >= x.gStart - 0.05) b = x; // 一言のすき間では直前の一言のまま
    return b || ch.beats[0];
  }
  usesVideo(ch = this.ch) { return ch.hasVideo && !this.failed; }
  sync() { // 動画の位置を T に合わせる
    if (!this.usesVideo() || !this.loaded) return;
    const want = this.ch.videoStart + (this.T - this.ch.start);
    if (Math.abs(this.v.currentTime - want) > 0.25) this.v.currentTime = want;
  }
  seek(T) {
    T = Math.max(0, Math.min(this.total - 0.05, T));
    const prev = this.ch; this.T = T; this.ch = this.chapterAt(T);
    if (!this.usesVideo()) this.v.pause();
    this.sync();
    if (this.playing && this.usesVideo()) this.playVideo();
    if (prev !== this.ch) this.h.onChapter?.(this.ch);
    this.h.onTick?.(this.T, {seek: true});
  }
  setRate(r) { this.rate = r; this.v.playbackRate = r; this.v.defaultPlaybackRate = r; this.h.onTick?.(this.T, {}); }
  async playVideo() {
    if (!this.loaded) { this.h.onWait?.(true); await this.ready.catch(() => {}); this.h.onWait?.(false); if (!this.playing) return; if (!this.usesVideo()) return; }
    this.sync();
    try { await this.v.play(); } catch (e) { if (e.name !== 'AbortError') { this.playing = false; this.h.onState?.(false); } }
  }
  play() {
    if (this.playing) return;
    if (this.T >= this.total - 0.1) this.seek(0);
    this.playing = true; this.last = performance.now();
    if (this.usesVideo()) this.playVideo();
    this.h.onState?.(true);
    requestAnimationFrame(this.loop);
  }
  pause() {
    if (!this.playing) return;
    this.playing = false; this.v.pause(); this.h.onState?.(false); this.h.onTick?.(this.T, {});
  }
  toggle() { this.playing ? this.pause() : this.play(); }
  loop(now) {
    if (!this.playing) return;
    const dt = Math.min(0.25, (now - this.last) / 1000); this.last = now;
    const ch = this.ch;
    if (this.usesVideo()) {
      if (this.loaded && !this.v.paused && !this.v.seeking) this.T = ch.start + (this.v.currentTime - ch.videoStart);
    } else this.T += dt * this.rate;
    if (this.until != null && this.T >= this.until) {
      this.T = this.until; const f = this.h.onUntil; this.until = null; this.pause(); f?.(); return;
    }
    if (this.T >= ch.start + ch.dur - 0.02 || (this.usesVideo() && this.v.ended)) { this.boundary(ch); return; }
    this.h.onTick?.(this.T, {});
    requestAnimationFrame(this.loop);
  }
  boundary(ch) {
    const C = this.L.chapters, next = C[C.indexOf(ch) + 1];
    this.v.pause();
    this.T = ch.start + ch.dur; this.h.onTick?.(this.T, {});
    const hold = this.h.onChapterEnd?.(ch, next) === 'hold';
    if (!next) { this.playing = false; this.T = this.total - 0.05; this.h.onState?.(false); this.h.onEnd?.(); return; }
    if (hold) { this.playing = false; this.h.onState?.(false); this.seek(next.start); return; }
    this.seek(next.start);
    if (this.usesVideo()) this.playVideo();
    requestAnimationFrame(this.loop);
  }
}
