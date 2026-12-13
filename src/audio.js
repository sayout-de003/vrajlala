// Procedural Web Audio score: tanpura drone, bansuri phrases in raga Bhupali, bells, storm and effects.
const SA = 138.59; // C#3
const BHUPALI = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2, 3];

export class Sound {
  constructor() { this.ctx = null; this.musicVol = 0.7; this.sfxVol = 0.9; this.muted = false; this.storm = 0; this.files = {}; this.slots = {}; this.want = null; }
  // Recorded music: slots (title, explore, storm…) map to MP3 files; tracks crossfade and resume where they left off.
  useTracks(slots) {
    this.slots = slots;
    for (const url of new Set(Object.values(slots))) {
      const a = new Audio(url); a.loop = true; a.preload = 'auto'; a.volume = 0;
      this.files[url] = { a, v: 0, pending: false };
    }
  }
  setTrack(slot) { this.want = slot; }
  musicTick(dt) {
    const wantUrl = this.slots[this.want];
    for (const [url, f] of Object.entries(this.files)) {
      const target = url === wantUrl && !this.muted ? this.musicVol * 0.85 : 0;
      const step = dt / (target > f.v ? 2.0 : 1.4);
      f.v = target > f.v ? Math.min(target, f.v + step) : Math.max(target, f.v - step);
      f.a.volume = Math.min(1, Math.max(0, f.v));
      if (target > 0 && f.a.paused && !f.pending) { f.pending = true; f.a.play().then(() => (f.pending = false), () => setTimeout(() => (f.pending = false), 800)); }
      else if (f.v <= 0.001 && !f.a.paused) f.a.pause();
    }
  }
  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.8; this.master.connect(c.destination);
    this.music = c.createGain(); this.music.gain.value = this.musicVol; this.music.connect(this.master);
    this.sfx = c.createGain(); this.sfx.gain.value = this.sfxVol; this.sfx.connect(this.master);
    this.verb = c.createConvolver(); this.verb.buffer = this.impulse(2.8); const vg = c.createGain(); vg.gain.value = 0.35; this.verb.connect(vg); vg.connect(this.master);
    this.noiseBuf = this.makeNoise(2);
    // rain bed
    const rs = c.createBufferSource(); rs.buffer = this.noiseBuf; rs.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    this.rainG = c.createGain(); this.rainG.gain.value = 0; rs.connect(hp); hp.connect(this.rainG); this.rainG.connect(this.master); rs.start();
    this.nextPluck = c.currentTime + 0.3; this.pluckI = 0; this.nextPhrase = c.currentTime + 6;
    this.timer = setInterval(() => this.tick(), 120);
  }
  impulse(sec) {
    const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
    return b;
  }
  makeNoise(sec) { const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; }
  setMusic(v) { this.musicVol = v; if (this.music) this.music.gain.value = v; }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.8; }
  setStorm(s) { this.storm = s; if (this.rainG) this.rainG.gain.value = s * 0.22; }
  tick() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    if (Object.keys(this.files).length) return; // recorded music replaces the generated drone
    while (this.nextPluck < c.currentTime + 0.4) {
      const seq = [0.75, 1, 1, 0.5];
      this.pluck(SA * seq[this.pluckI % 4], this.nextPluck);
      this.pluckI++; this.nextPluck += this.pluckI % 4 === 0 ? 1.4 : 0.95;
    }
    if (c.currentTime > this.nextPhrase) { this.flutePhrase(0.05, this.music); this.nextPhrase = c.currentTime + 14 + Math.random() * 10; }
  }
  pluck(f, t) {
    const c = this.ctx, g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(500, t + 2.5); lp.Q.value = 2;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + 3.6);
    for (const [m, typ] of [[1, 'sawtooth'], [2.003, 'triangle'], [0.998, 'sawtooth']]) { const o = c.createOscillator(); o.type = typ; o.frequency.value = f * m; o.connect(lp); o.start(t); o.stop(t + 3.7); }
    lp.connect(g); g.connect(this.music); g.connect(this.verb);
  }
  note(f, t, dur, vol, dest) {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), vib = c.createOscillator(), vg = c.createGain();
    o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2;
    vib.frequency.value = 5.2; vg.gain.value = f * 0.007; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    const g2 = c.createGain(); g2.gain.value = 0.12; o2.connect(g2); g2.connect(g); o.connect(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.08); g.gain.setValueAtTime(vol * 0.85, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
    const n = c.createBufferSource(); n.buffer = this.noiseBuf; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 3; const ng = c.createGain(); ng.gain.setValueAtTime(vol * 0.25, t); ng.gain.linearRampToValueAtTime(0, t + dur);
    n.connect(bp); bp.connect(ng); ng.connect(g);
    g.connect(dest); g.connect(this.verb);
    for (const x of [o, o2, vib]) { x.start(t); x.stop(t + dur + 0.05); } n.start(t, Math.random()); n.stop(t + dur);
  }
  flutePhrase(vol = 0.12, dest) {
    const c = this.ctx; if (!c) return;
    let t = c.currentTime + 0.02, i = 2 + Math.floor(Math.random() * 3);
    const n = 4 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) {
      const d = k === n - 1 ? 1.2 : 0.22 + Math.random() * 0.4;
      this.note(SA * 4 * BHUPALI[i], t, d, vol, dest || this.sfx);
      t += d * 0.92; i = Math.max(0, Math.min(BHUPALI.length - 1, i + (Math.random() > 0.5 ? 1 : -1) * (1 + Math.floor(Math.random() * 2))));
    }
  }
  flute() { this.init(); this.flutePhrase(0.16, this.sfx); }
  bell(f = 880, vol = 0.18) {
    const c = this.ctx; if (!c) return; const t = c.currentTime;
    for (const [m, a] of [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.9, 0.12]]) {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(vol * a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4 / m + 0.4);
      o.connect(g); g.connect(this.sfx); g.connect(this.verb); o.start(t); o.stop(t + 3);
    }
  }
  chime(step = 0) { this.bell(SA * 8 * BHUPALI[step % BHUPALI.length] / 2, 0.08); }
  burst(dur, f0, f1, vol, type = 'lowpass', dest) {
    const c = this.ctx; if (!c) return; const t = c.currentTime;
    const n = c.createBufferSource(); n.buffer = this.noiseBuf; const fl = c.createBiquadFilter(); fl.type = type;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(fl); fl.connect(g); g.connect(dest || this.sfx); n.start(t, Math.random()); n.stop(t + dur);
    return g;
  }
  thud(f0 = 160, f1 = 50, vol = 0.4, dur = 0.3) {
    const c = this.ctx; if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur);
  }
  crack() { this.burst(0.25, 3000, 400, 0.4, 'bandpass'); this.thud(220, 80, 0.3, 0.2); }
  thunder() { const g = this.burst(3.5, 600, 40, 0.9, 'lowpass'); this.thud(70, 25, 0.6, 2); }
  hit() { this.thud(180, 60, 0.5, 0.25); this.burst(0.15, 2000, 300, 0.25, 'bandpass'); }
  whoosh() { this.burst(0.5, 400, 2400, 0.25, 'bandpass'); }
  drum() { this.thud(240, 90, 0.45, 0.35); this.burst(0.08, 5000, 2000, 0.12, 'highpass'); }
  jump() { this.burst(0.18, 600, 1600, 0.06, 'bandpass'); }
  splash() { this.burst(0.35, 1800, 500, 0.08, 'bandpass'); }
  moo() {
    const c = this.ctx; if (!c) return; const t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(120, t); o.frequency.linearRampToValueAtTime(95, t + 0.9);
    f.type = 'bandpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(800, t + 0.5); f.Q.value = 4;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.1); g.gain.linearRampToValueAtTime(0, t + 1);
    o.connect(f); f.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 1.05);
  }
  fanfare() { [0, 2, 4, 5, 7].forEach((s, i) => setTimeout(() => this.chime(s), i * 140)); setTimeout(() => this.bell(SA * 2, 0.25), 800); }
}
