// Who films the highlight reels (1.0). A play is cut like a film trailer, to the beat of the reel's own tune (music.js):
// its shots last whole beats, each with its own run of time, and the food lands exactly on one.
//   wind-up    beside whoever throws, as they draw back and let go
//   ride       behind the food, all the way to the one it's for (a long throw)
//   impact     beside them, nearly standing still; on the beat it lands: a held breath, then the splash and the
//              tumble, slow and then faster
//   again      (the last play) the splat once more, the camera going round it while time crawls
//   hero       (the last play) the world stands still, food hanging in the air, and whoever did it celebrates
// (1.1) Easy to follow: few shots, none in a hurry, and all of a play's from the same side: food flies left to right,
// from who threw it to who gets it (the other way round only where that side is blocked).
// Shots are looked for first: the camera goes where nothing stands in the way, stays on its side of the line, never
// tilts, and moves smoothly.
import * as THREE from 'three';
import { clamp, damp, lerp, raycastWorld, forwardOf, groundHeight } from './core.js';
import { FOODS } from './foods.js';
import { pathAt, pathEnd, flownTo, boxHit, timeLeft } from './flight.js';

export const BPM = 120, BEAT = 60 / BPM;
const UP = new THREE.Vector3(0, 1, 0);
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const out2 = (k) => 1 - (1 - k) ** 2, out3 = (k) => 1 - (1 - k) ** 3;
const dirOf = (az, el, o) => o.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _d = V(), _p = V(), _q = V(), _v = V(), _w = V(), _x = V(), _rt = V(), _up = V(), pos = V(), look = V(), mid = V(), _rp = V(), _rl = V();

// How time runs through a shot (0..1 of it to 0..1 of the match time it shows).
const RUN = {
  even: (k) => k,
  snap: (k) => 0.4 * k + 0.6 * k ** 2.4,           // slow, then gone (a wind-up)
  ride: (k) => 0.55 * out2(k) + 0.45 * k,           // quick off, slowing
  brake: (k) => 0.68 * out2(k) + 0.32 * k,          // down to a crawl as it lands
  burst: (k) => k < 0.12 ? 0 : 0.18 * ((k - 0.12) / 0.88) + 0.82 * ((k - 0.12) / 0.88) ** 1.9, // held, then slow, then faster
  crawl: (k) => 0.35 * k + 0.65 * k ** 2,
};
export const runOf = (seg, k) => lerp(seg.t0, seg.t1, RUN[seg.run](clamp(k, 0, 1)));

export class Director {
  constructor(reel) {
    this.r = reel; this.hl = reel.hl; this.g = reel.g;
    this.side = 1; this.shot = null; this.pos = V(); this.look = V(); this.fov = 40; this.focus = 6; this.free = 1;
  }

  // ---------------------------------------------------------------- the plan of a play
  // Its shots and how time runs through them, in beats: { segs, beats, marks (the music's parts), cap (when its caption comes) }.
  // brief: online (the room waits): no second look.
  // (1.5.1) more: beats on top, for the plays without a card before them: they start earlier and go on longer.
  plan(c, n, best, brief, more = 0) {
    const hl = this.hl, H = c.hits, h = H[0], P = h.path, segs = [], marks = [], here = (t) => hl.seen(t);
    let b = 0, shot = null;
    const mark = (sec) => { const m = marks.at(-1); if (m) m.b1 = b; marks.push({ sec, b0: b, b1: b }); };
    const cut = (type, beats, t0, t1, run = 'even', o = {}) => {
      if (!o.same) { shot = { type, h: o.h || h, b0: b, b1: b, n, t0, t1, who: o.who ?? c.a }; }
      segs.push({ shot, b0: b, b1: b + beats, t0, t1, run, after: !!o.after, rewind: !!o.rewind, cheer: !!o.cheer, hold: !!o.hold });
      b += beats; shot.b1 = b; shot.t1 = t1;
    };
    const dodge = c.kind === 'dodge', up = P ? P.s[0] : null, D = P ? flownTo(P, h.ti) : 0;
    const wind = P ? [1.3, 1, 0.75, 0.4].map((x) => up - x).find((x) => here(x) && here(x + 0.25)) ?? null : null;
    // how far back it can start: recorded all the way, with the two of them there
    const from0 = up ?? h.ti, there = (x) => { for (let t = from0 - x; t < from0; t += 0.1) if (!here(t) || !hl._aliveAt(c.a, t) || !hl._aliveAt(h.b, Math.min(t, h.tk - 0.1))) return false; return true; };
    const lead = more ? (c.ko ? [2.9, 2.4, 2.1, 1.8] : [2.4, 2.1, 1.8]).find(there) || 0 : 0, early = lead ? Math.min(more, lead > 2.5 ? 3 : lead > 2 ? 2 : 1) : 0, late = more - early; // (beats more before it, beats more after it: after a splat there's nobody left to look at)
    c.side = this._side(c, h);
    mark('build');
    // (1.3.5) A play is always told the same way, in as few pictures as can be: over the shoulder of whoever throws, with who
    // it's for in the middle of the picture; on behind the food without a cut; then, from the side, how it lands. (It was cut
    // into up to seven: the hits that wore them down first, by others; who throws, but not at whom; the flight; the landing.)
    if (P && D >= 9) {
      const near = timeLeft(P, h.ti, dodge ? 6 : 5), t0 = Math.max(up, hl.first(up, near));
      if (wind != null) { cut('throw', 3 + early, early ? up - lead : wind, up + 0.03, 'even', { who: dodge ? h.b : c.a }); shot.upB = b; }
      cut('throw', D >= 30 ? 5 : D >= 19 ? 4 : 3, t0, near, 'ride', { who: dodge ? h.b : c.a, same: wind != null });
      if (dodge) cut('orbit', 2, near, h.tk, 'brake'); else cut('impact', 2, near, h.ti, 'brake');
    } else { // close together, or no throw to follow (a super move, a fire): both of them in one picture, that goes in on it
      const near = P ? Math.max(up + 0.02, timeLeft(P, h.ti, 2.6)) : h.ti - 0.36, from = early ? from0 - lead : wind ?? (here(h.ti - 1.5) ? h.ti - 1.5 : h.ti - 0.8);
      cut('duel', 3 + early, Math.min(from, near - 0.1), near, 'even'); const duel = shot;
      if (dodge) cut('orbit', 2, near, h.tk, 'brake'); else { cut('impact', 2, near, h.ti, 'brake'); shot.after = duel; }
    }
    shot.hitB = b; mark('drop');
    let cap = b;
    if (dodge) cut('orbit', best ? 3 : 4, h.tk, h.tk + 0.8, 'crawl', { same: true, after: true });
    else {
      const last = (i) => i === H.length - 1;
      cut('impact', last(0) || H[1].ti - h.ti < 0.12 ? (best ? 3 : 4) : 2, h.ti, h.ti + (best ? 0.75 : 0.95), 'burst', { same: true, after: true });
      for (let i = 1, t = h.ti; i < H.length; i++) { // the second, the third
        const x = H[i]; if (x.ti - t < 0.12) continue;
        t = x.ti;
        const from = Math.max(x.path ? Math.max(x.path.s[0], timeLeft(x.path, x.ti, 5)) : 0, x.ti - 0.7);
        mark('build'); cut('impact', 2, from, x.ti, 'brake', { h: x }); shot.hitB = cap = b;
        mark('drop'); cut('impact', last(i) ? (best ? 3 : 4) : 2, x.ti, x.ti + (last(i) && !best ? 0.9 : 0.7), 'burst', { same: true, after: true });
      }
      if (best && !brief) { // the last one again
        const x = H.at(-1), from = Math.max(x.path ? x.path.s[0] : 0, x.ti - 0.17);
        mark('build'); cut('again', 1, from, x.ti, 'brake', { h: x, rewind: true }); shot.hitB = b;
        mark('drop'); cut('again', 3, x.ti, x.ti + 0.5, 'crawl', { same: true, after: true });
      }
    }
    if (late) { const s = segs.at(-1); s.b1 += late; b += late; shot.b1 = b; shot.t1 = s.t1 = Math.max(s.t1, Math.min(s.t1 + late * 0.45, c.t1)); }
    // (1.1: the last play only) whoever did it, the moment they stand (soon after); none if they went down too
    if (best) {
      const x = H.at(-1), from = segs.at(-1).t1;
      let th = null;
      for (let t = from; t < Math.min(x.tk + 2.4, hl.frames.at(-1).t - 0.05) && th === null; t += 0.05) { if (!hl._aliveAt(c.a, t)) break; if (hl.steady(c.a, t)) th = t; }
      if (th !== null || hl._aliveAt(c.a, from)) { mark('hero'); cut('hero', 5, th ?? from, th ?? from + 0.15, 'even', { hold: true, cheer: th !== null }); }
      else { segs.at(-1).b1 += 2; b += 2; shot.b1 = b; }
    }
    marks.at(-1).b1 = b;
    return { segs, beats: b, marks, cap };
  }
  // (1.1) The side a play is filmed from: 1 (it flies to the right of the picture), unless only the other is clear.
  _side(c, h) {
    const T = this.hl.posAt(c.kind === 'dodge' ? c.a : h.b, Math.min(h.ti, h.tk), V()), d = this._dir(c, h, h.ti, V()), a = Math.atan2(d.z, d.x);
    const free = (sg) => Math.max(...[[1.75, 0.08], [2.1, 0.3], [1.5, 0.3]].map(([o, el]) => this._clear(T, dirOf(a + sg * o, el, _w), 5) / 5));
    const f = free(1); return f < 0.9 && free(-1) > f + 0.1 ? -1 : 1;
  }

  // ---------------------------------------------------------------- looking for a place to stand
  _clear(o, d, max) { return Math.min(raycastWorld(o, d, max), boxHit(this.g.world.sightBoxes, o, d, max)); }
  // Of these ways out from `at` ([turn, height]), the first with a clear view from `dist` away (of the points in `also` too, none of them right at the lens), else the clearest.
  _way(at, list, dist, also = null) {
    let best = null;
    for (const [az, el] of list) {
      dirOf(az, el, _w);
      let free = this._clear(at, _w, dist + 0.4) / dist;
      if (free >= 1 && also) for (const q of also) { _x.copy(at).addScaledVector(_w, dist); _v.subVectors(q, _x); const l = _v.length(); if (l > 0.6) free = Math.min(free, this._clear(_x, _v.divideScalar(l), l - 0.5) / Math.max(0.1, l - 0.5) + 0.001, l / 2.4); }
      if (free >= 1) return [az, el];
      if (!best || free > best[2]) best = [az, el, free];
    }
    return best;
  }
  // Ways out, `offs` round from a: all of the play's own side first (1.1), then the other.
  _both(a, offs, els) { const L = []; for (const s of [this.side, -this.side]) for (const el of els) for (const o of offs) L.push([a + s * o, el, s]); return L; }
  _lens(f) { // a phone held upright: a wider lens
    const wide = clamp(1.2 / Math.max(0.3, this.g.camera.aspect), 1, 1.75);
    return wide > 1 ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(f) / 2) * wide)) : f;
  }
  // How far off everything in pts (r round each) fits in the frame.
  _fit(at, w, pts, r, fov) {
    const tv = Math.tan(THREE.MathUtils.degToRad(fov) / 2), th = tv * this.g.camera.aspect * 0.72, tvv = tv * 0.58;
    _rt.crossVectors(UP, w).normalize(); _up.crossVectors(w, _rt);
    let D = 0;
    for (const p of pts) { _q.subVectors(p, at); const z = _q.dot(w); D = Math.max(D, z + (Math.abs(_q.dot(_rt)) + r) / th, z + (Math.abs(_q.dot(_up)) + r) / tvv); }
    return D;
  }
  // Which way a throw was going, level (from its thrower if it has no flight).
  _dir(c, h, t, o) {
    if (h.path) { pathAt(h.path, clamp(t, h.path.s[0], pathEnd(h.path)), _q, o); o.y = 0; }
    if (!h.path || o.lengthSq() < 1e-3) { this.hl.posAt(h.b, h.ti, o); o.sub(this.hl.posAt(h.a ?? c.a, h.ti, _q)).setY(0); if (c.kind === 'dodge') o.negate(); }
    if (o.lengthSq() < 1e-3) forwardOf(this.hl.yawAt(c.a, h.ti), o);
    return o.normalize();
  }

  // Set a shot up, the first time it's on.
  _ready(s, c) {
    s.set = true;
    const hl = this.hl, h = s.h, az = (v) => Math.atan2(v.z, v.x);
    const d = s.d = this._dir(c, h, s.type === 'throw' || s.type === 'duel' ? (h.path?.s[0] ?? h.ti) : h.ti, V()), a = az(d);
    if (s.type === 'throw') {
      s.r = FOODS[h.path.food]?.radius ?? 0.35; s.hit = pathAt(h.path, h.ti, V());
      let best = null;
      for (const sg of [this.side, -this.side]) {
        let free = 1;
        for (let k = 0; k < 5; k++) { const tt = lerp(Math.max(s.t0, h.path.s[0]), s.t1, k / 4), p = pathAt(h.path, tt, V()); this._ride(s, sg, p, tt, k / 4, _a, _b); _d.subVectors(_a, p); const l = _d.length(); free = Math.min(free, this._clear(p, _d.divideScalar(l), l + 0.3) / l); }
        if (!best || free > best[1] + 0.15) best = [sg, Math.min(1, free)];
        if (best[1] >= 1) break;
      }
      s.sg = best[0]; s.to = c.kind === 'dodge' ? c.a : h.b;
      const A = hl.posAt(s.who, s.t0, V()), B = hl.posAt(s.to, Math.min(s.t0, h.tk), V()), z = Math.atan2(B.z - A.z, B.x - A.x), q = s.sg; // (the shoulder on the side the camera then flies on)
      s.off = this._way(A.setY(A.y + 0.55), [2.74, 2.44, 2.94].map((o) => [z + o * q, 0.14]).concat([2.74, 2.44].map((o) => [z + o * q, 0.45]), [2.74, 2.44].map((o) => [z - o * q, 0.14])), 3.6)[0] - z; s.z = null;
    } else if (s.type === 'impact') {
      const B = s.B = hl.posAt(h.b, Math.min(h.ti, h.tk), V()), D = s.after && !s.after.far && s.after.az !== undefined ? s.after : null, list = this._both(a, [1.8, 1.55, 2.1, 1.25, 2.45], [0.06, 0.3, 0.6, 0.95]);
      if (D) list.unshift([D.az + 0.12, D.el * 0.7]); // (from where it saw them both: it goes in, no cut)
      [s.az, s.el] = this._way(B, list, 4.9); s.glide = !!D && Math.abs(s.az - D.az) < 0.6;
      s.u = V().copy(d).negate();
    } else if (s.type === 'again') { // round the splat
      const B = s.B = hl.posAt(h.b, Math.min(h.ti, h.tk), V());
      let best = null;
      for (const el of [0.22, 0.5, 0.85]) for (const sg of [-this.side, this.side]) for (const o of [0.5, 1.3, 2.1, -0.4]) {
        const from = a + Math.PI + sg * o; let free = 1; for (const k of [0, 0.5, 1]) free = Math.min(free, this._clear(B, dirOf(from + sg * 1.5 * k, el, _w), 5.2) / 5);
        if (!best || free > best[3] + 0.02) best = [from, el, sg, Math.min(1, free)];
      }
      [s.az, s.el, s.sg] = best;
    } else if (s.type === 'orbit') { // a dodge: beside them, the food coming in from the left
      const C = hl.posAt(c.a, h.tk, V()); C.y += 0.3;
      [s.az, s.el] = this._way(C, this._both(a, [1.8, 2.1, 1.5, 2.45], [0.1, 0.35, 0.65]), 5);
    } else if (s.type === 'duel') {
      const A = hl.posAt(c.a, s.t1, V()), B = hl.posAt(h.b, Math.min(s.t1, h.tk), V()), M = _a.copy(A).lerp(B, 0.5);
      if ((s.far = Math.max(A.distanceTo(B), hl.posAt(c.a, s.t0, V()).distanceTo(hl.posAt(h.b, Math.min(s.t0, h.tk), V()))) > 11)) { // (too far apart for one picture from the side: over the shoulder of whoever did it)
        const S = A.clone().setY(A.y + 0.55), z = Math.atan2(B.z - A.z, B.x - A.x);
        s.az = this._way(S, this._both(z, [2.74, 2.44, 2.94, 2.1], [0.12, 0.35, 0.6]), 3.4)[0]; s.off = s.az - z; s.z = null; return;
      }
      const D = clamp(A.distanceTo(B) * 0.9 + 3, 5, 16);
      [s.az, s.el] = this._way(M.clone(), this._both(a, [1.6, 1.9, 1.3, 2.3], [0.2, 0.45, 0.8]), D, [A, B].map((p) => p.clone().setY(p.y + 0.5)));
    } else if (s.type === 'hero') { // in front of them, low
      const A = hl.posAt(c.a, s.t0, V()); A.y += 0.3; forwardOf(hl.yawAt(c.a, s.t0), _c); s.F = az(_c);
      const w = this._way(A, this._both(s.F, [0.3, 0.6, 0.05, 1, 1.5, 2.2, 3], [-0.1, 0.12, 0.45]), 4.3);
      [s.az, s.el] = w; s.dist = w[2] === undefined ? 4.2 : Math.max(2, w[2] * 4.2);
    } else if (s.type === 'sweep') { // down over the kitchen to where it starts
      const A = s.A = hl.posAt(c.a, s.t0, V()); let best = null;
      for (let k = 0; k < 12; k++) { const z = (k / 12) * 6.283; let f = 60; for (const q of [0, 0.35, 0.7]) f = Math.min(f, this._clear(A, dirOf(z + q, 0.5, _w), 34)); if (!best || f > best[1] + 1) best = [z, f]; }
      s.az = best[0]; s.dist = clamp(best[1] * 0.9, 7, 27);
    }
  }
  _ride(s, sg, p, t, k, P, L) { // behind the food and a little to one side, looking where it's going
    const path = s.h.path; pathAt(path, Math.min(t + 0.05, pathEnd(path)), _p, _v); pathAt(path, Math.max(t - 0.05, path.s[0]), _q);
    _v.subVectors(_p, _q); if (_v.lengthSq() < 1e-6) _v.copy(s.d); _v.normalize();
    _x.set(-_v.z, 0, _v.x); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize().multiplyScalar(sg);
    const r = s.r;
    P.copy(p).addScaledVector(_v, -(2.2 + r * 2.6)).addScaledVector(_x, 0.75 + r * 0.4).addScaledVector(UP, 0.42 + r * 0.5); L.copy(p).addScaledVector(_v, 5).lerp(s.hit, 0.45 + 0.45 * k); L.y -= P.distanceTo(L) * 0.05; // (the food a little below the middle of the picture, who it's for a little above, both clear of the words)
    return 56 - 6 * k;
  }

  // Over the shoulder of the star, who it's for in the middle beyond them, wherever the two go; turning gently.
  _shoulder(s, star, B, cut, k, dt) {
    const z = Math.atan2(B.z - star.z, B.x - star.x), wide = Math.hypot(B.x - star.x, B.z - star.z);
    if (s.z === null || wide > 3) s.z = s.z === null ? z : s.z + Math.atan2(Math.sin(z - s.z), Math.cos(z - s.z)) * Math.min(1, dt * 7);
    // (1.3.5: one far above the other, as when they're falling: from lower or higher, and always with the shoulder it's over in the picture)
    const up = clamp(Math.atan2(star.y - B.y, Math.max(3, wide)) * 0.7, -0.5, 0.7); s.up = s.up === undefined ? up : damp(s.up, up, 6, dt);
    dirOf(s.z + s.off, 0.14 + s.up, _w); pos.copy(star).addScaledVector(UP, 0.6).addScaledVector(_w, lerp(3.7, 3.3, smooth(k)));
    _p.copy(star).addScaledVector(UP, 0.5).sub(pos).normalize(); _q.copy(B).addScaledVector(UP, 0.4).sub(pos).normalize();
    look.copy(pos).addScaledVector(_p.lerp(_q, Math.min(0.5, 0.24 / Math.max(0.01, _p.angleTo(_q)))).normalize(), 4);
  }

  // ---------------------------------------------------------------- filming: once a frame
  // s: the shot; k: how far through it (0..1); lb: the beat of the play; t: the match's time shown.
  film(s, c, k, lb, t, dt) {
    const g = this.g, hl = this.hl, h = s.h, cam = g.camera, L = this.r.look;
    if (!s.set) { this.side = c.side; this._ready(s, c); } // (1.3.5: before `star` is read: getting a duel ready overwrote it, so each began in the middle of nowhere and swung over)
    const cut = this.shot !== s && !(s.glide && this.shot === s.after); if (!cut) this.shot = s;
    const star = hl.posAt(s.type === 'throw' ? s.who : c.a, t, _a);
    let fov = 42, on = star, blur = 0.9, deep = 1.0, r = 14, dim = 0, grey = 0, rush = 0, held = s.type !== 'duel' ? 0 : s.far ? 1 : 0.5; // held: how much it goes along with the star
    const past = s.hitB === undefined ? -1 : lb - s.hitB; // beats since it landed (less than 0: not yet)
    let fly = 0;
    if (s.type === 'throw') { // over their shoulder (fly: 0), then along behind the food (1): one picture, the throw in the middle of it all the way
      const B = hl.posAt(s.to, Math.min(t, h.tk), _c), P = h.path; fly = s.upB === undefined ? 1 : smooth((lb - s.upB + 0.3) / 1.1);
      if (fly < 1) this._shoulder(s, star, B, cut, k, dt);
      const p = pathAt(P, Math.max(t, P.s[0]), _b); on = mid.copy(p).lerp(s.hit, 0.5 * smooth(k));
      if (fly > 0) { fov = this._ride(s, s.sg, p, t, clamp((t - P.s[0]) / Math.max(0.05, s.t1 - P.s[0]), 0, 1), _rp, _rl); if (fly < 1) { pos.lerp(_rp, fly); look.lerp(_rl, fly); fov = lerp(48, fov, fly); } else { pos.copy(_rp); look.copy(_rl); } } else fov = 48;
      if (fly < 1) on.lerp(_x.copy(star).lerp(B, 0.35), 1 - fly); // (them, and who it's for: both sharp)
      held = 1 - fly; deep = lerp(2.4, 5, fly); blur = lerp(0.5, 0.35, fly); r = 30; rush = 0.05 * fly;
    } else if (s.type === 'impact') {
      const B = this.r.ko(h.b) && past >= 0 ? s.B : hl.posAt(h.b, t, _c), a = past < 0 ? 0 : out3(clamp(past / 2.2, 0, 1));
      dirOf(s.az, s.el, _w); on = mid.copy(B); if (past >= 0 && this.r.ko(h.b)) on.addScaledVector(s.d, 1.1 * a).addScaledVector(UP, 0.35 * a);
      const lead = past < 0 ? 1 - clamp(-past, 0, 1) : 1;
      look.copy(on).addScaledVector(s.u, 0.55 * (1 - lead * 0.7) * (1 - a)).addScaledVector(UP, lerp(0.3, 0.72, smooth(lead * 1.4 - 0.4))); // (room above them for the word)
      pos.copy(on).addScaledVector(_w, past < 0 ? lerp(5.2, 4.7, smooth(lead)) : lerp(4.7, 5.8, a)).addScaledVector(UP, 0.1);
      fov = past < 0 ? lerp(48, 44, smooth(lead)) : lerp(44, 47, a); deep = 1.6; blur = 0.6;
      dim = past < 0 ? 0.24 * smooth(lead) : 0.24 * (1 - clamp(past * 2.5, 0, 1)); grey = dim * 1.6; // (the world falls away just before it lands)
    } else if (s.type === 'again') {
      const q = (lb - s.b0) / (s.b1 - s.b0), a = past < 0 ? 0 : out2(clamp(past / 3, 0, 1));
      on = mid.copy(this.r.ko(h.b) && past >= 0 ? s.B : hl.posAt(h.b, t, _c)); if (this.r.ko(h.b)) on.addScaledVector(s.d, 0.9 * a).addScaledVector(UP, 0.3 * a); dirOf(s.az + s.sg * 1.5 * (0.7 * out2(q) + 0.3 * q), s.el, _w);
      pos.copy(on).addScaledVector(_w, lerp(4.1, 5.2, a)); look.copy(on).addScaledVector(UP, 0.36); fov = 42; deep = 1.5; dim = 0.22; grey = 0.35; blur = 0.8;
    } else if (s.type === 'orbit') {
      const q = (lb - s.b0) / (s.b1 - s.b0); on = hl.posAt(c.a, t, mid); dirOf(s.az - this.side * 0.5 * smooth(q), s.el, _w);
      pos.copy(on).addScaledVector(_w, lerp(5.4, 4.6, q)); look.copy(on).addScaledVector(UP, 0.2); fov = 45; deep = 2.2; blur = 0.5; dim = 0.14 * smooth(q * 2); grey = dim * 1.6;
    } else if (s.type === 'duel' && s.far) {
      const B = hl.posAt(h.b, Math.min(t, h.tk), _c); this._shoulder(s, star, B, cut, k, dt); fov = 48; on = mid.copy(star).lerp(B, smooth(k * 1.6 - 0.5)); deep = 1.8; blur = 0.7;
    } else if (s.type === 'duel') {
      const B = hl.posAt(h.b, Math.min(t, h.tk), _c); on = mid.copy(star).lerp(B, 0.55); dirOf(s.az + 0.12 * k, s.el, _w);
      const D = clamp(this._fit(on, _w, [star, B], 1.2, this._lens(46)), 4.5, 17); pos.copy(on).addScaledVector(_w, D * (1 - 0.08 * k)); look.copy(on); fov = 46; deep = 0.5 * D; blur = 0.5;
    } else if (s.type === 'hero') { // the star to the right of the picture, their name to the left
      dirOf(s.az + 0.1 * k, s.el, _w); const D = lerp(s.dist, s.dist * 0.84, out3(k)), wide = clamp((cam.aspect - 0.9) / 0.6, 0, 1);
      pos.copy(star).addScaledVector(_w, D).addScaledVector(UP, 0.05); _x.crossVectors(UP, _w).normalize();
      look.copy(star).addScaledVector(UP, 0.48 - 0.55 * (1 - wide)).addScaledVector(_x, -0.62 * wide); fov = 42; blur = 1; deep = 0.9;
      dim = 0.36 * smooth(k * 5); grey = 0.6 * smooth(k * 5);
    } else if (s.type === 'sweep') {
      const q = smooth(k), D = lerp(s.dist, Math.min(7, s.dist), q); dirOf(s.az + 0.7 * q, lerp(0.62, 0.3, q), _w);
      pos.copy(s.A).addScaledVector(_w, D); look.copy(s.A).addScaledVector(UP, 0.4); fov = 50; on = s.A; deep = 6; blur = 0.35; r = 30; dim = 0.12;
    }
    fov = this._lens(fov);
    if (s.glide && lb < s.b0 + 1.5) r = lerp(5, r, smooth((lb - s.b0) / 1.5)); // (in on it, unhurried)
    // out of walls: in front of whatever is between the camera and what it's on
    // (over a shoulder: that shoulder, not what's far off)
    for (const o of s.type === 'hero' ? [on, _b.copy(star).addScaledVector(UP, 0.85)] : (s.type === 'duel' && s.far) || (s.type === 'throw' && fly < 0.5) ? [_b.copy(star).addScaledVector(UP, 0.4)] : [on]) {
      _d.subVectors(pos, o); const l = _d.length(); if (l < 0.05) continue;
      const hit = this._clear(o, _d.divideScalar(l), l + 0.35);
      if (hit < l + 0.3) pos.copy(o).addScaledVector(_d, Math.max(s.type === 'throw' ? 0.8 : 1.5, hit - 0.35));
    }
    const floor = groundHeight(pos.x, pos.z, pos.y) + 0.32; if (pos.y < floor) pos.y = floor;
    if (held && !cut && s.was) { _v.subVectors(star, s.was); if (_v.lengthSq() < 9) { this.pos.addScaledVector(_v, held); this.look.addScaledVector(_v, held); } } (s.was ||= V()).copy(star); // (it goes with them, however fast they go)
    if (cut) { this.shot = s; this.pos.copy(pos); this.look.copy(look); this.fov = fov; } else {
      const w = r * 0.8;
      this.pos.set(damp(this.pos.x, pos.x, r, dt), damp(this.pos.y, pos.y, r, dt), damp(this.pos.z, pos.z, r, dt));
      this.look.set(damp(this.look.x, look.x, w, dt), damp(this.look.y, look.y, w, dt), damp(this.look.z, look.z, w, dt)); this.fov = damp(this.fov, fov, 9, dt);
    }
    if (fly > 0) { // (1.3.5: the food never leaves the picture, however it bounces: it turns after it)
      _v.subVectors(pathAt(h.path, Math.max(t, h.path.s[0]), _b), this.pos); const l = _v.length(); _d.subVectors(this.look, this.pos); const m = _d.length();
      if (l > 0.01 && m > 0.01) { const a = _v.angleTo(_d), max = lerp(0.7, 0.3, fly); if (a > max) this.look.copy(this.pos).addScaledVector(_d.divideScalar(m).lerp(_v.divideScalar(l), Math.min(1, (a - max) / a * 1.05)).normalize(), m); }
    }
    // a hit pushes the camera along with it and it settles (no shaking about)
    const R = this.r; cam.position.copy(this.pos).addScaledVector(R.pushD, R.push);
    if (R.shake > 0.01) { const q = R.shake * 0.05; cam.position.x += Math.sin(R.wob * 71) * q; cam.position.y += Math.sin(R.wob * 83 + 1) * q; }
    cam.lookAt(this.look);
    const f = this.fov - R.punch * 5; if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(true);
    // what's sharp, how soft and dim the rest is
    const z = _d.subVectors(on, cam.position).dot(_v.subVectors(this.look, cam.position).normalize());
    this.focus = cut ? z : damp(this.focus, z, 16, dt);
    L.focus = Math.max(0.5, this.focus); L.deep = deep; L.blur = blur; L.dim = cut ? dim : damp(L.dim, dim, 14, dt); L.grey = cut ? grey : damp(L.grey, grey, 14, dt); L.rush = rush + R.rush * 0.35;
    if (R.rush > 0.01 || rush) { _x.copy(on).project(cam); L.x = clamp(_x.x * 0.5 + 0.5, 0.1, 0.9); L.y = clamp(_x.y * 0.5 + 0.5, 0.1, 0.9); }
    _d.subVectors(this.look, cam.position).setY(0).normalize();
    g.sfx.setListener(cam.position, _c.set(-_d.z, 0, _d.x));
    this._unblock(s, c, on);
  }
  // Nobody and nothing the shot isn't about in front of the lens: other Titans in the way, food waiting on its plate.
  _unblock(s, c, on) {
    const g = this.g, hl = this.hl, P = g.camera.position, keep = [c.a, s.h.b, s.h.a];
    _d.subVectors(on, P); const l = _d.length(); _d.divideScalar(l || 1);
    const inWay = (p, r) => { _x.subVectors(p, P); const z = _x.dot(_d); return _x.lengthSq() < (r + 1.3) ** 2 || (z > 0 && z < l + 0.4 && _x.addScaledVector(_d, -z).lengthSq() < r * r); };
    if (s.type === 'throw') { const a = hl.actors[s.who]; if (a?.root.visible && _x.copy(a.pos).setY(a.pos.y + 1).distanceToSquared(P) < 2) a.root.visible = false; } // (past their shoulder, not through it)
    hl.actors.forEach((a, i) => { if (!keep.includes(i) && a.root.visible && inWay(_q.copy(a.pos).setY(a.pos.y + 1.05), 0.95)) { a.root.visible = false; a.glint.visible = false; } });
    const t = this.r.itemT = (this.r.itemT || 0) + this.r.realDt * 0.4;
    g.world.film((p, y) => inWay(_q.set(p.x, y, p.z), 1.3));
    g.items.film(t, P, s.type === 'sweep' ? (p) => inWay(_q.copy(p).setY(p.y + 1.1), 0.1) : () => true); // (1.3.5: no food lying about in a play: the only food to look at is the one thrown)
  }
}
