// Who films the highlight reels (1.0). A play is cut like a film trailer, to the beat of the reel's own tune (music.js):
// its shots last whole beats, each with its own run of time, and the food lands exactly on one.
//   wind-up    close in front of whoever throws, as they draw back and let go
//   ride       along with the food: ahead of it looking back, beside it, or behind it (a long throw)
//   incoming   past the shoulder of the one it's coming for
//   impact     close beside them, nearly standing still; on the beat it lands: a held breath, then the splash and the
//              tumble, slow and then faster
//   again      (the best play) the splat once more, the camera going round it while time crawls
//   hero       the world stands still, food hanging in the air, and whoever did it celebrates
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
const _a = V(), _b = V(), _c = V(), _d = V(), _p = V(), _q = V(), _v = V(), _w = V(), _x = V(), _rt = V(), _up = V(), pos = V(), look = V(), mid = V();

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
  plan(c, n, best, brief) {
    const hl = this.hl, H = c.hits, h = H[0], P = h.path, segs = [], marks = [], here = (t) => hl.seen(t);
    let b = 0, shot = null;
    const mark = (sec) => { const m = marks.at(-1); if (m) m.b1 = b; marks.push({ sec, b0: b, b1: b }); };
    const cut = (type, beats, t0, t1, run = 'even', o = {}) => {
      if (!o.same) { shot = { type, h: o.h || h, b0: b, b1: b, n, t0, t1 }; }
      segs.push({ shot, b0: b, b1: b + beats, t0, t1, run, after: !!o.after, rewind: !!o.rewind, cheer: !!o.cheer, hold: !!o.hold, pre: o.pre || null });
      b += beats; shot.b1 = b; shot.t1 = t1;
    };
    const dodge = c.kind === 'dodge', up = P ? P.s[0] : null, D = P ? flownTo(P, h.ti) : 0;
    const wind = P && here(up - 0.75) ? up - 0.75 : P && here(up - 0.4) ? up - 0.4 : null;
    mark('build');
    // the hits that wore them down, a cut each, right as they land
    const pre = (c.pre || []).filter((p) => p.ti < h.ti - 0.9 && here(p.ti - 0.15) && here(p.ti + 0.3) && hl._aliveAt(p.b, p.ti)).slice(dodge ? 9 : -3);
    for (const p of pre) { cut('jab', 1, p.ti - 0.13, p.ti + 0.36, 'even', { h: p, pre: p }); }
    if (dodge) {
      const w = here(h.tk - 1.3) ? h.tk - 1.3 : h.tk - 0.7;
      cut('duel', 2, w, h.tk - 0.42, 'even'); cut('orbit', 2, h.tk - 0.42, h.tk, 'brake');
      shot.hitB = b; mark('drop'); cut('orbit', 2, h.tk, h.tk + 0.5, 'crawl', { same: true, after: true });
    } else {
      if (P && D >= 19) { // a long one: up to 8 beats to the hit
        const left = Math.max(3, 6 - pre.length), ride = clamp(Math.round(left * 0.62), 2, 4), w = left - ride;
        const tr = timeLeft(P, h.ti, 11), tl = timeLeft(P, h.ti, 4.6), t0 = Math.max(up, hl.first(up, tr));
        if (wind != null) cut('wind', Math.max(1, w), wind, up + 0.03, 'snap');
        if (ride === 4) { const tm = lerp(t0, tr, 0.5); cut('ride', 2, t0, tm, 'even'); shot.how = 0; cut('ride', 2, tm, tr, 'ride'); shot.how = 1; } else cut('ride', ride, t0, tr, 'ride');
        cut('incoming', 1, tr, tl, 'ride');
        cut('impact', 1, tl, h.ti, 'brake');
      } else if (P && D >= 7.5) {
        const tl = timeLeft(P, h.ti, 4.2);
        if (wind != null) cut('wind', pre.length === 1 ? 1 : 2, wind, up + 0.03, 'snap');
        cut(D > 11 && n % 2 ? 'ride' : 'incoming', 1, up, tl, 'ride');
        cut('impact', 1, tl, h.ti, 'brake');
      } else if (P) { // close up: the whole throw in one shot
        if (wind != null) cut('wind', pre.length ? 1 : 2, wind, up + 0.02, 'snap');
        cut('impact', 1, Math.max(up, h.ti - 0.32), h.ti, 'brake');
      } else { // no throw to follow (a super move, a fire): both of them, then the one it gets
        const w = here(h.ti - 1.5) ? h.ti - 1.5 : h.ti - 0.8;
        cut('duel', 2, w, h.ti - 0.36, 'even'); cut('impact', pre.length === 1 ? 1 : 2, h.ti - 0.36, h.ti, 'brake');
      }
      shot.hitB = b; mark('drop');
      const last = (i) => i === H.length - 1;
      cut('impact', last(0) || H[1].ti - h.ti < 0.12 ? 2 : 1, h.ti, h.ti + 0.62, 'burst', { same: true, after: true });
      for (let i = 1, t = h.ti; i < H.length; i++) { // the second, the third
        const x = H[i]; if (x.ti - t < 0.12) continue;
        t = x.ti;
        const from = Math.max(x.path ? Math.max(x.path.s[0], timeLeft(x.path, x.ti, 4.6)) : 0, x.ti - 0.45);
        mark('build'); cut('impact', 1, from, x.ti, 'brake', { h: x }); shot.hitB = b;
        mark('drop'); cut('impact', last(i) ? 2 : 1, x.ti, x.ti + 0.6, 'burst', { same: true, after: true });
      }
      if (best && !brief) { // the best one again
        const x = H.at(-1), from = Math.max(x.path ? x.path.s[0] : 0, x.ti - 0.17);
        mark('build'); cut('again', 1, from, x.ti, 'brake', { h: x, rewind: true }); shot.hitB = b;
        mark('drop'); cut('again', 3, x.ti, x.ti + 0.5, 'crawl', { same: true, after: true });
      }
    }
    // whoever did it, the moment they stand (soon after); none if they went down too
    const x = H.at(-1), from = segs.at(-1).t1;
    let th = null;
    for (let t = from; t < Math.min(x.tk + 2.4, hl.frames.at(-1).t - 0.05) && th === null; t += 0.05) { if (!hl._aliveAt(c.a, t)) break; if (hl.steady(c.a, t)) th = t; }
    const fly = th === null && hl._aliveAt(c.a, from);
    let cap = b - 1;
    if (th !== null || fly) { mark('hero'); cap = b; cut('hero', best ? 5 : 3, th ?? from, th ?? from + 0.15, 'even', { hold: true, cheer: th !== null }); }
    else if (segs.at(-1).after) { segs.at(-1).b1 += 1.5; b += 1.5; shot.b1 = b; cap = b - 2.5; }
    marks.at(-1).b1 = b;
    return { segs, beats: b, marks, cap };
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
  _both(a, offs, els) { const L = []; for (const el of els) for (const o of offs) for (const s of [this.side, -this.side]) L.push([a + s * o, el, s]); return L; }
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
    const d = s.d = this._dir(c, h, s.type === 'wind' || s.type === 'duel' ? (h.path?.s[0] ?? h.ti) : h.ti, V()), a = az(d);
    if (s.type === 'wind') { // ahead of them, a little to one side: the throw comes past the lens
      const A = hl.posAt(c.a, s.t1, V()); A.y += 0.45;
      const v = [[0.42, 0.95, 0.2], [1.1, 0.5, 0.25], [0.6, 0.25, 1.3]][s.n % 3];
      const w = this._way(A, this._both(a, v.concat(1.6, 2.2, 2.8), s.n % 3 === 2 ? [-0.2, 0.05, 0.4] : [0.02, 0.3, 0.65]), 3.6, [0, 0.4].map((k) => { const p = hl.posAt(c.a, lerp(s.t0, s.t1, k), V()); p.y += 0.45; return p; })); // (where they come from too)
      [s.az, s.el] = w; if (w[2] === undefined) this.side = Math.sign(Math.sin(s.az - a)) || 1;
    } else if (s.type === 'ride') {
      s.sg = this.side; s.r = FOODS[h.path.food]?.radius ?? 0.35;
      s.hit = pathAt(h.path, h.ti, V());
      const order = s.how === 1 ? ['chase', 'side'] : s.how === 0 ? (s.n % 2 ? ['front', 'side'] : ['side', 'front']) : [['side', 'chase', 'front'], ['front', 'chase', 'side'], ['chase', 'side', 'front']][s.n % 3];
      let best = null;
      for (const how of [...order, 'chase']) for (const sg of [this.side, -this.side]) {
        let free = 1;
        for (let k = 0; k < 5; k++) { const p = pathAt(h.path, lerp(s.t0, s.t1, k / 4), V()); this._ride(s, how, sg, p, lerp(s.t0, s.t1, k / 4), k / 4, _a, _b); _d.subVectors(_a, p); const l = _d.length(); free = Math.min(free, this._clear(p, _d.divideScalar(l), l + 0.3) / l); }
        if (!best || free > best[2] + 0.02) best = [how, sg, Math.min(1, free)];
        if (best[2] >= 1) break;
      }
      [s.way, s.sg] = best;
    } else if (s.type === 'incoming') { // over the shoulder of the one it's for
      const B = hl.posAt(h.b, s.t1, V()); B.y += 0.55;
      s.az = this._way(B, this._both(a, [0.42, 0.75, 0.2, 1.1], [0.1, 0.35, 0.6]), 3)[0]; s.el = 0.12;
    } else if (s.type === 'impact' || s.type === 'jab') {
      const B = s.B = hl.posAt(h.b, Math.min(h.ti, h.tk), V()), f = hl.yawAt(h.b, h.ti); forwardOf(f, _c);
      const face = Math.atan2(_c.z, _c.x), list = this._both(a + Math.PI, s.type === 'jab' ? [1.2, 0.8, 1.7] : [1.12, 1.45, 0.8, 1.9, 0.4], [0.05, 0.3, 0.6]);
      // (their face to the camera, rather than their back, when both sides are free)
      const turn = (x) => Math.cos(x[0] - face); list.sort((x, y) => (x[1] - y[1]) || (turn(y) - turn(x)) * 0.5 + (Math.abs(Math.cos(x[0] - a)) - Math.abs(Math.cos(y[0] - a))) * 0.6);
      [s.az, s.el] = this._way(B, list, s.type === 'jab' ? 3.4 : 4.6);
      s.u = V().copy(d).negate(); this.side = Math.sign(Math.sin(s.az - a - Math.PI)) || 1;
    } else if (s.type === 'again') { // round the splat
      const B = s.B = hl.posAt(h.b, Math.min(h.ti, h.tk), V());
      let best = null;
      for (const el of [0.22, 0.5, 0.85]) for (const sg of [-this.side, this.side]) for (const o of [0.5, 1.3, 2.1, -0.4]) {
        const from = a + Math.PI + sg * o; let free = 1; for (const k of [0, 0.5, 1]) free = Math.min(free, this._clear(B, dirOf(from + sg * 1.5 * k, el, _w), 5.2) / 5);
        if (!best || free > best[3] + 0.02) best = [from, el, sg, Math.min(1, free)];
      }
      [s.az, s.el, s.sg] = best;
    } else if (s.type === 'orbit') { // a dodge: on the side it goes past, round them
      const C = hl.posAt(c.a, h.tk, V()), n = V().set(-d.z, 0, d.x), F = h.path ? pathAt(h.path, h.tk, V()) : C, big = (FOODS[h.path?.food]?.radius ?? 0.35) >= 0.5;
      const sg = (Math.sign(_a.subVectors(F, C).dot(n)) || 1) * (big ? -1 : 1), at = Math.atan2(n.z * sg, n.x * sg) - 0.75;
      const ok = (z) => [0, 0.8, 1.6].reduce((m, k) => Math.min(m, this._clear(C, dirOf(z + k, 0.14, _w), 5) / 4.8), 1), other = at + Math.PI;
      s.az = ok(at) >= 1 || ok(at) >= ok(other) ? at : other;
    } else if (s.type === 'duel') {
      const A = hl.posAt(c.a, s.t1, V()), B = hl.posAt(h.b, Math.min(s.t1, h.tk), V()), M = _a.copy(A).lerp(B, 0.5);
      if ((s.far = Math.max(A.distanceTo(B), hl.posAt(c.a, s.t0, V()).distanceTo(hl.posAt(h.b, Math.min(s.t0, h.tk), V()))) > 9)) { // (too far apart for one picture from the side: over the shoulder of whoever did it)
        const S = A.clone().setY(A.y + 0.55), z = Math.atan2(B.z - A.z, B.x - A.x);
        s.az = this._way(S, this._both(z + Math.PI, [0.4, 0.7, 0.2, 1.05], [0.12, 0.35, 0.6]), 3.2)[0]; s.el = 0.14; return;
      }
      const D = clamp(A.distanceTo(B) * 0.9 + 3, 5, 16);
      [s.az, s.el] = this._way(M.clone(), this._both(a, [1.25, 1.7, 0.7, 2.4], [0.22, 0.5, 0.9]), D, [A, B].map((p) => p.clone().setY(p.y + 0.5)));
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
  _ride(s, how, sg, p, t, k, P, L) {
    const path = s.h.path; pathAt(path, Math.min(t + 0.05, pathEnd(path)), _p, _v); pathAt(path, Math.max(t - 0.05, path.s[0]), _q);
    _v.subVectors(_p, _q); if (_v.lengthSq() < 1e-6) _v.copy(s.d); _v.normalize();
    _x.set(-_v.z, 0, _v.x); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize().multiplyScalar(sg);
    const r = s.r;
    if (how === 'chase') { P.copy(p).addScaledVector(_v, -(1.7 + r * 2.4)).addScaledVector(_x, 0.42).addScaledVector(UP, 0.32 + r * 0.6); L.copy(p).addScaledVector(_v, 5).lerp(s.hit, 0.35 + 0.4 * k); return 60 - 10 * k; }
    if (how === 'front') { P.copy(p).addScaledVector(_v, lerp(2.3, 1.5, smooth(k)) + r * 2.4).addScaledVector(_x, 0.55).addScaledVector(UP, 0.12); L.copy(p).addScaledVector(_v, -0.5); return 44; }
    P.copy(p).addScaledVector(_x, 1.6 + r * 2.4).addScaledVector(_v, lerp(-0.7, 0.9, smooth(k))).addScaledVector(UP, 0.22); L.copy(p).addScaledVector(_v, 0.4); return 44;
  }

  // ---------------------------------------------------------------- filming: once a frame
  // s: the shot; k: how far through it (0..1); lb: the beat of the play; t: the match's time shown.
  film(s, c, k, lb, t, dt) {
    const g = this.g, hl = this.hl, h = s.h, cam = g.camera, cut = this.shot !== s, L = this.r.look, star = hl.posAt(c.a, t, _a);
    if (!s.set) this._ready(s, c);
    let fov = 42, on = star, blur = 0.9, deep = 1.0, r = 14, dim = 0, grey = 0, rush = 0;
    const past = s.hitB === undefined ? -1 : lb - s.hitB; // beats since it landed (less than 0: not yet)
    if (s.type === 'wind') {
      dirOf(s.az, s.el, _w); pos.copy(star).addScaledVector(UP, 0.35).addScaledVector(_w, lerp(3.7, 2.75, smooth(k)));
      look.copy(star).addScaledVector(UP, 0.4).addScaledVector(s.d, 0.35); fov = lerp(43, 37, k); blur = 1; r = 60;
    } else if (s.type === 'ride') {
      const p = pathAt(h.path, t, _c); fov = this._ride(s, s.way, s.sg, p, t, k, pos, look);
      on = p; deep = 0.5; r = 40; rush = s.way === 'chase' ? 0.12 * (1 - k * 0.6) : 0.05; blur = s.way === 'chase' ? 0.7 : 1;
    } else if (s.type === 'incoming') {
      const B = hl.posAt(h.b, t, _c), F = h.path ? pathAt(h.path, t, _b) : hl.posAt(h.a ?? c.a, t, _b);
      dirOf(s.az, s.el, _w); pos.copy(B).addScaledVector(UP, 0.6).addScaledVector(_w, lerp(3.1, 2.7, k));
      // (toward the food, as far as keeps the one it's for in the picture: one coming down from above, from lower down)
      _p.subVectors(F, B); const up = Math.atan2(_p.y, Math.hypot(_p.x, _p.z)); pos.y -= clamp(up, 0, 1) * 1.6;
      _p.copy(B).addScaledVector(UP, 0.5).sub(pos).normalize(); _q.subVectors(F, pos).normalize(); const an = _p.angleTo(_q);
      look.copy(pos).addScaledVector(_p.lerp(_q, Math.min(0.5, 0.24 / Math.max(0.01, an))).normalize(), 4); fov = lerp(46, 58, smooth((an - 0.4) / 0.5)); r = 40; on = mid.copy(F).lerp(B, smooth(k * 1.2)); deep = 1.6; blur = 0.8;
    } else if (s.type === 'impact') {
      const B = this.r.ko(h.b) && past >= 0 ? s.B : hl.posAt(h.b, t, _c), a = past < 0 ? 0 : out3(clamp(past / 2.2, 0, 1));
      dirOf(s.az, s.el, _w); on = mid.copy(B); if (past >= 0 && this.r.ko(h.b)) on.addScaledVector(s.d, 1.1 * a).addScaledVector(UP, 0.35 * a);
      const lead = past < 0 ? 1 - clamp(-past, 0, 1) : 1;
      look.copy(on).addScaledVector(s.u, 0.55 * (1 - lead * 0.7) * (1 - a)).addScaledVector(UP, lerp(0.12, 0.42, smooth(lead * 1.4 - 0.4))); // (room above them for the word)
      pos.copy(on).addScaledVector(_w, past < 0 ? lerp(4.9, 4.25, smooth(lead)) : lerp(4.25, 5.7, a)).addScaledVector(UP, 0.1);
      fov = past < 0 ? lerp(48, 44, smooth(lead)) : lerp(44, 47, a); deep = 1.3; blur = past < 0 ? 0.95 : 0.7;
      dim = past < 0 ? 0.3 * smooth(lead) : 0.3 * (1 - clamp(past * 2.5, 0, 1)); grey = dim * 1.6; // (the world falls away just before it lands)
    } else if (s.type === 'jab') {
      const B = hl.posAt(h.b, t, _c); dirOf(s.az, s.el, _w);
      pos.copy(B).addScaledVector(_w, lerp(3.5, 3, k)).addScaledVector(UP, 0.25); look.copy(B).addScaledVector(s.u, 0.35).addScaledVector(UP, 0.25); fov = 44; on = B; r = 45; // (close behind: they may be flying)
    } else if (s.type === 'again') {
      const q = (lb - s.b0) / (s.b1 - s.b0), a = past < 0 ? 0 : out2(clamp(past / 3, 0, 1));
      on = mid.copy(this.r.ko(h.b) && past >= 0 ? s.B : hl.posAt(h.b, t, _c)); if (this.r.ko(h.b)) on.addScaledVector(s.d, 0.9 * a).addScaledVector(UP, 0.3 * a); dirOf(s.az + s.sg * 1.5 * (0.7 * out2(q) + 0.3 * q), s.el, _w);
      pos.copy(on).addScaledVector(_w, lerp(4.1, 5.2, a)); look.copy(on).addScaledVector(UP, 0.36); fov = 42; deep = 1.5; dim = 0.22; grey = 0.35; blur = 0.8;
    } else if (s.type === 'orbit') {
      const q = (lb - s.b0) / (s.b1 - s.b0); on = hl.posAt(c.a, t, mid); dirOf(s.az + 1.7 * (0.6 * out2(q) + 0.4 * q), 0.12, _w);
      pos.copy(on).addScaledVector(_w, lerp(4.9, 4.2, q)); look.copy(on).addScaledVector(UP, 0.08); fov = 44; deep = 1.6; dim = 0.18 * smooth(q * 2); grey = dim * 1.6;
    } else if (s.type === 'duel' && s.far) {
      const B = hl.posAt(h.b, Math.min(t, h.tk), _c); dirOf(s.az, s.el, _w); pos.copy(star).addScaledVector(UP, 0.6).addScaledVector(_w, lerp(3.4, 2.9, smooth(k)));
      _p.copy(star).addScaledVector(UP, 0.5).sub(pos).normalize(); _q.copy(B).addScaledVector(UP, 0.4).sub(pos).normalize();
      look.copy(pos).addScaledVector(_p.lerp(_q, 0.5).normalize(), 4); fov = 48; on = mid.copy(star).lerp(B, smooth(k * 1.6 - 0.5)); deep = 1.8; blur = 0.7;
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
    // out of walls: in front of whatever is between the camera and what it's on
    // (over a shoulder: that shoulder, not what's far off)
    for (const o of s.type === 'hero' || s.type === 'wind' ? [on, _b.copy(star).addScaledVector(UP, 0.85)] : s.type === 'incoming' ? [hl.posAt(h.b, t, _b)] : s.type === 'duel' && s.far ? [star] : [on]) {
      _d.subVectors(pos, o); const l = _d.length(); if (l < 0.05) continue;
      const hit = this._clear(o, _d.divideScalar(l), l + 0.35);
      if (hit < l + 0.3) pos.copy(o).addScaledVector(_d, Math.max(s.type === 'ride' ? 0.8 : 1.5, hit - 0.35));
    }
    const floor = groundHeight(pos.x, pos.z, pos.y) + 0.32; if (pos.y < floor) pos.y = floor;
    if (cut) { this.shot = s; this.pos.copy(pos); this.look.copy(look); this.fov = fov; } else {
      const w = r * 0.8;
      this.pos.set(damp(this.pos.x, pos.x, r, dt), damp(this.pos.y, pos.y, r, dt), damp(this.pos.z, pos.z, r, dt));
      this.look.set(damp(this.look.x, look.x, w, dt), damp(this.look.y, look.y, w, dt), damp(this.look.z, look.z, w, dt)); this.fov = damp(this.fov, fov, 9, dt);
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
    hl.actors.forEach((a, i) => { if (!keep.includes(i) && a.root.visible && inWay(_q.copy(a.pos).setY(a.pos.y + 1.05), 0.95)) { a.root.visible = false; a.glint.visible = false; } });
    const t = this.r.itemT = (this.r.itemT || 0) + this.r.realDt * 0.4;
    g.world.film((p, y) => inWay(_q.set(p.x, y, p.z), 1.3));
    g.items.film(t, P, (p) => inWay(_q.copy(p).setY(p.y + 1.1), s.type === 'sweep' ? 0.1 : 1.35));
  }
}
