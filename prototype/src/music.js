// Music (0.89): a cheerful, bouncy kitchen soundtrack, played live on the Web Audio clock (no sound files):
// marimba, a plucky bass, bouncy drums, chord stabs and a whistly lead, written as patterns over chord
// progressions, scheduled a moment ahead (so a slow frame never stumbles the beat).
// - The menu has a laid-back tune.
// - A match has one that builds with it: drums, bass and marimba from the drop; chord stabs, a backbeat and
//   a bigger bass once the fight is on; at the end (the last few Titans, the last of the Soap Tide, the last
//   minute on the clock) the lead comes in over a busier beat, a step higher.
// - (1.0) A highlight reel has its own, cut to the pictures: it builds up to each splat, holds its breath, and comes
//   down with everything on the very beat the food lands. The reel says where it is (cue), and goes by its beat (at).
// - Quieter while paused; a bar of quiet between tunes.
// Settings: Music Off / Low / Medium / High (on this device).
import { table } from './core.js';

const nf = (n) => 440 * Math.pow(2, (n - 69) / 12);

// chords as semitones above the key's root (a major key): I ii iii IV V vi
const CH = { I: [0, 4, 7], ii: [2, 5, 9], iii: [4, 7, 11], IV: [5, 9, 12], V: [7, 11, 14], vi: [9, 12, 16] };

// The lead: [step (16ths in the bar), semitones above the root, length in 16ths], a bar each, 4 bars.
const LEAD = [
  [[0, 16, 2], [2, 16, 2], [4, 19, 2], [6, 21, 2], [8, 23, 3], [12, 21, 2], [14, 19, 2]],
  [[0, 19, 3], [4, 16, 3], [8, 12, 2], [10, 14, 2], [12, 16, 4]],
  [[0, 14, 2], [2, 14, 2], [4, 19, 3], [8, 23, 2], [10, 21, 2], [12, 19, 4]],
  [[0, 18, 3], [4, 21, 3], [8, 26, 6], [14, 24, 2]],
];
const MENU_LEAD = [
  [[0, 12, 4], [6, 14, 2], [8, 16, 6]],
  [[0, 17, 4], [6, 16, 2], [8, 14, 6]],
  [[0, 12, 4], [6, 14, 2], [8, 16, 4], [12, 19, 4]],
  [[0, 14, 8], [8, 11, 8]],
];

const TRACKS = {
  menu: { bpm: 100, key: 65, prog: ['I', 'vi', 'IV', 'V'], swing: 0.12 },
  match: { bpm: 126, key: 67, prog: ['vi', 'IV', 'I', 'V'], swing: 0.06 },
  reel: { bpm: 120, key: 62, prog: ['vi', 'IV', 'I', 'V'], swing: 0 },
};
export const MUSIC_LEVELS = table({ off: 0, low: 0.16, medium: 0.32, high: 0.5 });

export class Music {
  constructor(sfx) {
    this.sfx = sfx;
    this.level = MUSIC_LEVELS.medium;
    this.track = null; this.want = 'menu'; this.intensity = 0; this.lift = 0;
    this.step = 0; this.nextTime = 0; this.bus = null; this.quiet = 1; this.gap = 0; this.dull = false;
  }
  setLevel(v) { this.level = v; this._gain(); }
  _gain() {
    if (!this.bus) return;
    const ctx = this.sfx.ctx, g = this.level * this.quiet * (this.gap > 0 ? 0 : 1);
    this.bus.gain.setTargetAtTime(g, ctx.currentTime, this.gap > 0 ? 0.25 : 0.4);
  }
  // (0.96) Out of the way for a moment (a splat, a fanfare): down to `level` of its loudness for `seconds`, then back.
  duck(level = 0.3, seconds = 0.3) {
    if (!this.bus) return;
    const t = this.sfx.ctx.currentTime, g = this.dip.gain;
    if (t < this.duckTo && level > this.duckAt) return; // (a deeper one is on)
    this.duckTo = t + seconds; this.duckAt = level;
    g.cancelScheduledValues(t); g.setTargetAtTime(level, t, 0.02); g.setTargetAtTime(1, t + seconds, 0.12);
  }
  // Muffled, as if from the next room (you're low on health).
  muffle(on) {
    if (on === this.dull) return;
    this.dull = on;
    if (this.bus) this.tone.frequency.setTargetAtTime(on ? 620 : 20000, this.sfx.ctx.currentTime, on ? 0.15 : 0.4);
  }
  // Every frame: which tune (and how intense), how loud; then the notes for the next moment.
  update(dt, { tune = 'menu', intensity = 0, duck = 1, cue = null } = {}) {
    const ctx = this.sfx.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.bus) {
      this.bus = ctx.createGain(); this.bus.gain.value = 0;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
      this.dip = ctx.createGain(); this.tone = ctx.createBiquadFilter(); // (0.96: duck() and muffle())
      this.tone.type = 'lowpass'; this.tone.Q.value = 0.4; this.tone.frequency.value = this.dull ? 620 : 20000;
      this.bus.connect(comp).connect(this.tone).connect(this.dip).connect(ctx.destination);
      this.noise = this.sfx.noise;
    }
    if (this.level <= 0) { this._gain(); return; }
    this.cue = cue;
    if (tune === 'reel' && this.want !== 'reel') { this.want = this.track = 'reel'; this.gap = 0; this.step = 0; this.nextTime = ctx.currentTime + 0.03; } // (1.0: at once, with the first picture)
    if (tune !== this.want) { this.want = tune; this.gap = 1.2; } // (a moment of quiet, then the new tune)
    if (this.gap > 0) { this.gap -= dt; if (this.gap <= 0) { this.track = this.want; this.step = 0; this.nextTime = ctx.currentTime + 0.05; } }
    if (!this.track) { this.track = this.want; this.nextTime = ctx.currentTime + 0.05; }
    this.intensity = intensity; this.quiet = duck;
    this._gain();
    if (this.gap > 0) return;
    const T = TRACKS[this.track], sd = 60 / T.bpm / 4;
    if (this.nextTime < ctx.currentTime - 0.3) this.nextTime = ctx.currentTime + 0.05; // (back from a hidden tab)
    while (this.nextTime < ctx.currentTime + 0.18) {
      const s = this.step % 16, swing = s % 2 ? sd * T.swing : 0;
      this._play(T, this.step, this.nextTime + swing, sd);
      this.nextTime += sd; this.step++;
    }
  }

  // (1.0) The beat the reel's tune is at now (null: it isn't playing), and moving it to another.
  at() { const c = this.sfx.ctx; return this.track === 'reel' && this.level > 0 && this.gap <= 0 && c?.state === 'running' ? (this.step - (this.nextTime - c.currentTime) / (60 / TRACKS.reel.bpm / 4)) / 4 : null; }
  seek(beat) { const c = this.sfx.ctx; if (!c) return; const sd = 60 / TRACKS.reel.bpm / 4; this.step = Math.ceil(beat * 4); this.nextTime = c.currentTime + (this.step - beat * 4) * sd; }

  // (1.0) The reel's tune at a 16th: which part of the play it's under (see Reel.cue), how long that lasts, how far in.
  _reel(T, step, t, sd) {
    const q = this.cue?.(step / 4 + 0.01); if (!q) return;
    const i = Math.round(q.into * 4), left = Math.round(q.left * 4), s = i % 16, bar = Math.floor(i / 16), root = T.key + Math.min(5, q.n || 0), P = CH[T.prog[((q.n || 0) + bar) % 4]];
    const chord = (at, dur, vol) => { this._stab(at, P.map((c) => root + c - 12), dur, vol); this._stab(at, [root + P[0]], dur, vol * 0.8); };
    if (q.sec === 'title') { // three big chords and a roll into the first play
      if (i === 0 || i === 6 || i === 12) { this._boom(t, 0.9); this._crash(t, i ? 0.12 : 0.3); chord(t, sd * (i === 12 ? 3 : 5), 0.15); }
      if (left <= 4) this._snare(t, 0.2 + (4 - left) * 0.09);
      this._hat(t, i % 4 ? 0.05 : 0.1);
    } else if (q.sec === 'build') { // a pulse that fills up and climbs; the last breath before it lands is silence
      if (i === 0 && left >= 6) this._riser(t, (left - 1) * sd, 0.26);
      if (left <= 1) return;
      const k = 1 - left / Math.max(1, i + left);
      if (i % 2 === 0) this._bass(t, root - 24 + P[0], sd * 1.6, 0.3 + 0.25 * k);
      if (i % 4 === 0) this._kick(t, 0.45 + 0.3 * k);
      this._hat(t, i % 4 === 2 ? 0.12 : 0.05 + 0.05 * k);
      if (i % 2 === 0) this._marimba(t, root + P[(i / 2) % 3] + (k > 0.5 ? 12 : 0), 0.12 + 0.12 * k);
      if (left <= 8 && (left <= 4 || i % 2 === 0)) this._snare(t, 0.12 + (8 - left) * 0.05); // (a roll, twice as fast at the end)
    } else if (q.sec === 'drop') { // it lands: everything at once, then half time with a fat backbeat
      if (i === 0) { this._boom(t, 1); this._crash(t, 0.5); chord(t, sd * 7, 0.2); this._bass(t, root - 24 + P[0], sd * 6, 0.7); return; }
      if (s % 16 === 6 || s % 16 === 10) { this._kick(t, 0.8); this._bass(t, root - 24 + P[0], sd * 2, 0.6); }
      if (s % 8 === 4) this._snare(t, 0.6);
      if (i % 2 === 0) this._hat(t, i % 4 === 2 ? 0.14 : 0.08, i % 4 === 2);
      for (const [st, n, len] of LEAD[(q.n || 0) % 4]) if (st === i - 4) this._lead(t, root + n - 12, len * sd, 0.15); // (1.1: a bit of the tune after every splat, now only the last play has a celebration)
    } else if (q.sec === 'hero') { // whoever did it: the lead on top, four on the floor
      if (i === 0) { this._crash(t, 0.22); this._boom(t, 0.7); }
      if (i % 4 === 0) this._kick(t, 0.75);
      if (i % 8 === 4) this._snare(t, 0.5);
      this._hat(t, i % 4 === 2 ? 0.16 : 0.06, i % 4 === 2);
      if ([0, 3, 6, 8, 11, 14].includes(s)) this._bass(t, root - 24 + P[0] + (s === 6 || s === 14 ? 12 : 0), sd * 2, 0.55);
      if (i % 4 === 2) this._stab(t, P.map((c) => root + c - 12), sd * 0.9, 0.09);
      for (const [st, n, len] of LEAD[(q.n || 0) % 4]) if (st === s) this._lead(t, root + n - 12, len * sd, 0.2);
    } else if (q.sec === 'vs') { // (1.3.5) who, to whom: a chord for each, and a short roll into the play
      if (i === 0 || i === 4) { this._kick(t, 0.8); chord(t, sd * 3, 0.11); this._bass(t, root - 24 + P[0], sd * 3, 0.5); }
      if (left <= 4) this._snare(t, 0.1 + (4 - left) * 0.06);
      this._hat(t, i % 4 ? 0.04 : 0.08);
    } else if (q.sec === 'card') { // the best one's card: a heartbeat, and a long climb
      if (i === 0) { this._crash(t, 0.35); this._boom(t, 0.9); chord(t, sd * 6, 0.14); this._riser(t, left * sd, 0.3); }
      if (i % 8 === 0 || i % 8 === 2) this._kick(t, i % 8 ? 0.55 : 0.85);
      if (left <= 4) this._snare(t, 0.15 + (4 - left) * 0.1);
    } else if (q.sec === 'end' && i === 0) { this._boom(t, 1); this._crash(t, 0.5); for (const c of [0, 4, 7, 12]) this._lead(t, root + c, sd * 9, 0.12); chord(t, sd * 9, 0.16); this._bass(t, root - 24, sd * 9, 0.7); }
  }

  _play(T, step, t, sd) {
    if (this.track === 'reel') { this._reel(T, step, t, sd); return; }
    const bar = Math.floor(step / 16), s = step % 16, I = this.track === 'match' ? this.intensity : 0;
    const lift = this.track === 'match' && I >= 2 ? 2 : 0; // (the last stretch: a step higher)
    const chord = CH[T.prog[bar % T.prog.length]], root = T.key + lift;
    if (this.track === 'menu') {
      if (s === 0 || s === 8) this._kick(t, 0.5);
      if (s === 4 || s === 12) this._click(t, 0.25);
      if (s % 2 === 0) this._hat(t, s % 4 ? 0.06 : 0.1);
      if (s === 0 || s === 6 || s === 10) this._bass(t, root - 24 + chord[0] + (s === 10 ? 7 : 0), sd * 3, 0.5);
      if (s % 2 === 0) { const arp = [0, 1, 2, 1, 2, 1, 0, 2]; this._marimba(t, root + chord[arp[(s / 2) % 8]], 0.22); }
      if (bar % 8 >= 4) for (const [st, n, len] of MENU_LEAD[bar % 4]) if (st === s) this._lead(t, root + n, len * sd, 0.12);
      return;
    }
    // the match
    const four = I >= 1 || s % 8 === 0 || s === 10;
    if (four && s % 4 === 0) this._kick(t, I >= 1 ? 0.8 : 0.6);
    if (I < 1 && s === 10) this._kick(t, 0.45);
    if (I >= 1 && (s === 4 || s === 12)) this._snare(t, 0.5);
    if (I >= 2 && bar % 4 === 3 && s >= 12) this._snare(t, 0.22 + (s - 12) * 0.06); // (a fill into the next phrase)
    if (I >= 2 ? true : s % 2 === 0) this._hat(t, s % 4 === 2 ? 0.14 : 0.07);
    if (I >= 1 && s % 4 === 2) this._hat(t, 0.1, true);
    const bassHits = I >= 1 ? [0, 3, 6, 8, 11, 14] : [0, 6, 8, 14];
    if (bassHits.includes(s)) this._bass(t, root - 24 + chord[0] + (s === 6 || s === 14 ? 12 : 0), sd * 2, I >= 1 ? 0.6 : 0.45);
    if (s % 2 === 0) { const arp = [0, 2, 1, 2, 0, 2, 1, 0]; this._marimba(t, root + chord[arp[(s / 2) % 8]], I >= 2 ? 0.14 : 0.2); }
    if (I >= 1 && (s === 2 || s === 6 || s === 10 || s === 14)) this._stab(t, chord.map((c) => root + c - 12), sd * 0.9, 0.07);
    if (I >= 2) for (const [st, n, len] of LEAD[bar % 4]) if (st === s) this._lead(t, root + n - 12, len * sd, 0.14);
  }

  // ---- the instruments (each note: a few nodes, gone when it ends)
  _env(t, a, d, vol) {
    const g = this.sfx.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    g.connect(this.bus);
    return g;
  }
  _osc(type, freq, t, dur, out, detune = 0) {
    const o = this.sfx.ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    o.connect(out); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  _marimba(t, n, vol) { // a soft wooden tone: a sine and its bright overtone, quick to fade
    const g = this._env(t, 0.004, 0.32, vol);
    this._osc('sine', nf(n), t, 0.36, g);
    const g2 = this._env(t, 0.002, 0.07, vol * 0.35);
    this._osc('sine', nf(n) * 4, t, 0.1, g2);
  }
  _bass(t, n, dur, vol) { // plucky: a triangle with a quick filter sweep
    const ctx = this.sfx.ctx, f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(220, t + Math.min(0.25, dur));
    const g = this._env(t, 0.005, dur, vol);
    f.connect(g);
    this._osc('square', nf(n), t, dur, f);
    this._osc('triangle', nf(n), t, dur, g);
  }
  _stab(t, notes, dur, vol) { // short chord stabs off the beat
    const ctx = this.sfx.ctx, f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 2200;
    const g = this._env(t, 0.004, dur, vol);
    f.connect(g);
    for (const n of notes) this._osc('square', nf(n), t, dur, f);
  }
  _lead(t, n, dur, vol) { // a whistly lead: a triangle with a touch of vibrato, held for its length
    const ctx = this.sfx.ctx, g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.setValueAtTime(vol, t + Math.max(0.03, dur - 0.06));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.bus);
    const o = this._osc('triangle', nf(n), t, dur, g);
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 5.5; lg.gain.value = 9;
    lfo.connect(lg).connect(o.detune); lfo.start(t + 0.08); lfo.stop(t + dur + 0.05);
    this._osc('sine', nf(n + 12), t, dur, this._env(t, 0.02, dur, vol * 0.25));
  }
  _kick(t, vol) {
    const ctx = this.sfx.ctx, g = this._env(t, 0.002, 0.22, vol);
    const o = ctx.createOscillator();
    o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    o.connect(g); o.start(t); o.stop(t + 0.3);
  }
  _noiseHit(t, type, freq, q, dur, vol) {
    if (!this.noise) return;
    const ctx = this.sfx.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    src.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this._env(t, 0.002, dur, vol);
    src.connect(f).connect(g); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }
  _snare(t, vol) { this._noiseHit(t, 'bandpass', 1900, 0.8, 0.16, vol); this._osc('triangle', 185, t, 0.08, this._env(t, 0.002, 0.07, vol * 0.5)); }
  _hat(t, vol, open = false) { this._noiseHit(t, 'highpass', 7500, 0.7, open ? 0.14 : 0.04, vol); }
  // (1.0) for the reels: a deep boom, a cymbal, a rush of air that climbs for `dur` seconds and is cut off
  _boom(t, vol) {
    const o = this.sfx.ctx.createOscillator();
    o.type = 'sine'; o.frequency.setValueAtTime(96, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.5);
    o.connect(this._env(t, 0.003, 0.75, vol)); o.start(t); o.stop(t + 0.85);
    this._noiseHit(t, 'lowpass', 900, 0.6, 0.18, vol * 0.6);
  }
  _crash(t, vol) { this._noiseHit(t, 'highpass', 5200, 0.5, 0.95, vol); this._noiseHit(t, 'bandpass', 3400, 0.8, 0.45, vol * 0.5); }
  _riser(t, dur, vol) {
    if (!this.noise || dur <= 0) return;
    const ctx = this.sfx.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), o = ctx.createOscillator(), h = ctx.createGain();
    src.buffer = this.noise; src.loop = true; f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(5200, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.03);
    src.connect(f).connect(g).connect(this.bus); src.start(t); src.stop(t + dur + 0.05);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + dur);
    h.gain.setValueAtTime(0.0001, t); h.gain.exponentialRampToValueAtTime(vol * 0.13, t + dur); h.gain.linearRampToValueAtTime(0.0001, t + dur + 0.03);
    o.connect(h).connect(this.bus); o.start(t); o.stop(t + dur + 0.05);
  }
  _click(t, vol) { this._noiseHit(t, 'bandpass', 3200, 2, 0.03, vol); }
}
