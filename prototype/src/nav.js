// Bot navigation (0.88): a map of where a Titan can stand, built once per map from the solid shapes (boxes
// and upright cylinders), and the way between two spots over it (A*).
// - The floor plan is cut into 2 m cells. In each cell, every surface a Titan can stand on (the floor, a
//   counter top, a table, the lid of a can...) with room for its body above it is a spot (up to 4 a cell).
// - From a spot to a spot in the next cell (8 ways round): walk (up a step), jump up (to 4.4 m), double jump
//   (to 8.4 m) or drop off (any height), as long as nothing stands in the way at body height (a ray, cast
//   the first time it's asked and then remembered). A spot near a spatula pad on the floor flings you to
//   where the pad aims, so that's the only way out of it.
// - A way is the cheapest route: distance, plus a little for each jump and drop. One that takes too long to
//   work out (a budget of spots looked at) goes as far as it got toward the goal.
// - A way that turns out blocked (a bot stuck on it: a thin wall between two cells) is marked so and avoided.
import { colliders, FLOOR_Y, FLOOR_BOUNDS, raycastWorld, groundHeight, STEP } from './core.js';
import * as THREE from 'three';

// (2.0) The square's size and where the plan starts: the small tables of Last Crumb have a plan of their own (world.plan:
// squares of 1 m, and no floor under the table). Only one map is ever up, so they're set when its plan is made.
let C = 2, X0 = FLOOR_BOUNDS.minX, Z0 = FLOOR_BOUNDS.minZ, NX = 0, NZ = 0;
const L = 4;                       // spots per cell at most
const BODY = 1.95, R = 0.45;       // a Titan's height and radius
export const NAV_JUMP = 4.4, NAV_JUMP2 = 8.4; // (a jump clears 5 m, a double jump 9.5: a margin)
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const PAD_R = 3.4;
const BUDGET = 4000; // spots looked at, at most, per way (a few ms; a longer way goes as far as it got)

export const WALK = 0, JUMP = 1, JUMP2 = 2, DROP = 3, PAD = 4;

function inside(c, x, z, pad) {
  if (c.type === 'box') return x >= c.minX - pad && x <= c.maxX + pad && z >= c.minZ - pad && z <= c.maxZ + pad;
  const dx = x - c.x, dz = z - c.z, r = c.r + pad;
  return dx * dx + dz * dz <= r * r;
}
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();

export class NavGrid {
  constructor(world) {
    this.world = world;
    const P = this.plan = world.plan || null, B = P || FLOOR_BOUNDS; // (2.0)
    C = P ? P.cell : 2; X0 = B.minX; Z0 = B.minZ; NX = Math.ceil((B.maxX - X0) / C); NZ = Math.ceil((B.maxZ - Z0) / C);
    const N = NX * NZ;
    this.h = new Float32Array(N * L).fill(NaN); // spot heights (NaN: none)
    this.edge = new Uint8Array(N * L * 8 * L);  // 0 not asked yet, 1 open, 2 shut
    this.pad = new Int32Array(N * L).fill(-1);  // a spot that's on a pad: the spot it flings you to
    this.lists = new Array(N);                  // the shapes over each cell
    this.enabled = colliders.map((c) => c.enabled);
    this.known = colliders.length;
    for (let i = 0; i < colliders.length; i++) this._addShape(i);
    for (let cell = 0; cell < N; cell++) this._spots(cell);
    this._pads();
    // A*: scores with a stamp per search (nothing to clear), a binary heap
    this.g = new Float32Array(N * L); this.from = new Int32Array(N * L); this.how = new Uint8Array(N * L);
    this.stamp = new Uint32Array(N * L); this.closed = new Uint32Array(N * L); this.run = 0;
    this.heap = new Int32Array(256 * 1024); this.f = new Float32Array(N * L);
    this.checkAt = 0; this.shut = []; this.tried = new Set(); // (0.98: ways found blocked: [way, until], and those that were before)
  }
  _cellsOf(c, pad) {
    const x0 = c.type === 'box' ? c.minX : c.x - c.r, x1 = c.type === 'box' ? c.maxX : c.x + c.r;
    const z0 = c.type === 'box' ? c.minZ : c.z - c.r, z1 = c.type === 'box' ? c.maxZ : c.z + c.r;
    return [Math.max(0, Math.floor((x0 - pad - X0) / C)), Math.min(NX - 1, Math.floor((x1 + pad - X0) / C)),
      Math.max(0, Math.floor((z0 - pad - Z0) / C)), Math.min(NZ - 1, Math.floor((z1 + pad - Z0) / C))];
  }
  _addShape(i) {
    if (colliders[i].mover) return; // (2.0: what rides about is not on the plan: walked round when met)
    const [ix0, ix1, iz0, iz1] = this._cellsOf(colliders[i], R + 0.5);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) (this.lists[ix + iz * NX] ||= []).push(i);
  }
  // Where a Titan can stand in this cell (its centre): each surface with room for the body above it.
  _spots(cell) {
    const cx = X0 + ((cell % NX) + 0.5) * C, cz = Z0 + (Math.floor(cell / NX) + 0.5) * C;
    const list = this.lists[cell] || [];
    const tops = this.plan ? [] : [FLOOR_Y]; // (2.0: off a small table there's nothing to stand on)
    for (const i of list) { const c = colliders[i]; if (c.enabled && !c.noStand && inside(c, cx, cz, 0.15) && c.top > FLOOR_Y + 0.05) tops.push(c.top); }
    tops.sort((a, b) => a - b);
    const out = [];
    for (let k = 0; k < tops.length; k++) {
      const h = tops[k];
      if (out.length && h - out[out.length - 1] < STEP) continue; // (a step up on the same surface)
      let room = true;
      for (const i of list) {
        const c = colliders[i];
        if (c.enabled && c.bottom < h + BODY && c.top > h + STEP && inside(c, cx, cz, R)) { room = false; break; }
      }
      if (room && !(this.plan && this._narrow(list, cx, cz, h))) out.push(h);
    }
    const base = cell * L;
    for (let k = 0; k < L; k++) this.h[base + k] = k < out.length ? out[out.length > L ? out.length - L + k : k] : NaN;
  }
  // (2.0) On a small table: right at a drop that ends the round (nothing within reach under one of its four sides).
  _narrow(list, x, z, h) {
    for (const [dx, dz] of [[0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55]]) {
      let ok = false;
      for (const i of list) { const c = colliders[i]; if (c.enabled && c.top <= h + STEP && c.top > -5 && inside(c, x + dx, z + dz, 0.05)) { ok = true; break; } }
      if (!ok) return true;
    }
    return false;
  }
  // (2.0) Ways of a map's own (toast that throws you over the gap): [{ x, z, y, r, to }], switched on and off by the map.
  links(list) {
    this.pad.fill(-1);
    for (const p of list) {
      const to = this.spotAt(p.to.x, p.to.z, p.to.y, 3); if (to < 0) continue;
      const q = Math.ceil(p.r / C), ix = Math.floor((p.x - X0) / C), iz = Math.floor((p.z - Z0) / C);
      for (let x = Math.max(0, ix - q); x <= Math.min(NX - 1, ix + q); x++) for (let z = Math.max(0, iz - q); z <= Math.min(NZ - 1, iz + q); z++) {
        if (Math.hypot(X0 + (x + 0.5) * C - p.x, Z0 + (z + 0.5) * C - p.z) > p.r) continue;
        for (let k = 0; k < L; k++) { const h = this.h[(x + z * NX) * L + k]; if (Math.abs(h - p.y) < 0.8) this.pad[(x + z * NX) * L + k] = to; }
      }
    }
  }
  _pads() {
    if (this.plan) return; // (2.0: links)
    this.pad.fill(-1);
    for (const p of this.world.pads || []) {
      const to = this.spotAt(p.target.x, p.target.z, p.target.y, 3);
      if (to < 0) continue;
      const r = Math.ceil(PAD_R / C);
      const ix = Math.floor((p.x - X0) / C), iz = Math.floor((p.z - Z0) / C);
      for (let x = ix - r; x <= ix + r; x++) for (let z = iz - r; z <= iz + r; z++) {
        if (x < 0 || z < 0 || x >= NX || z >= NZ) continue;
        const cx = X0 + (x + 0.5) * C, cz = Z0 + (z + 0.5) * C;
        if (Math.hypot(cx - p.x, cz - p.z) > PAD_R - 0.2) continue;
        for (let k = 0; k < L; k++) { const h = this.h[(x + z * NX) * L + k]; if (h < FLOOR_Y + 1.5) this.pad[(x + z * NX) * L + k] = to; }
      }
    }
  }
  // A shape appeared (a pot set down) or was switched on or off (the giant tomato burst): its cells again.
  refresh() {
    this.isles?.clear(); // (2.2)
    let changed = null;
    for (let i = 0; i < colliders.length; i++) {
      if (i >= this.known) { this._addShape(i); (changed ||= []).push(i); continue; }
      if (colliders[i].enabled !== this.enabled[i] && !colliders[i].mover) (changed ||= []).push(i);
    }
    this.known = colliders.length;
    this.enabled = colliders.map((c) => c.enabled);
    if (!changed) return;
    for (const i of changed) {
      const [ix0, ix1, iz0, iz1] = this._cellsOf(colliders[i], R + 0.5);
      for (let ix = ix0 - 1; ix <= ix1 + 1; ix++) for (let iz = iz0 - 1; iz <= iz1 + 1; iz++) {
        if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) continue;
        const cell = ix + iz * NX;
        this._spots(cell);
      }
      // (0.98) only the ways in and out of the changed cells are asked again. (All of the map's were forgotten before, and
      // the bots' next searches had to cast thousands of rays each: a long frame every time a pot was set down.)
      for (let iz = Math.max(0, iz0 - 2); iz <= Math.min(NZ - 1, iz1 + 2); iz++) this.edge.fill(0, (Math.max(0, ix0 - 2) + iz * NX) * L * 8 * L, (Math.min(NX - 1, ix1 + 2) + iz * NX + 1) * L * 8 * L);
    }
    this._pads();
  }

  // (0.98) Ask about every way between two spots ahead of time, a few milliseconds a call, while nothing much goes on (the
  // menu, the glider drop): the first searches of a match cast all those rays themselves, 10 to 45 ms in one frame.
  // True once they're all asked.
  warm(ms) {
    const end = performance.now() + ms, n = this.h.length;
    for (let a = this.warmAt || 0; a < n; a++) {
      if ((a & 31) === 0 && performance.now() >= end) { this.warmAt = a; return false; }
      if (this.h[a] !== this.h[a]) continue;
      const cell = Math.floor(a / L), ix = cell % NX, iz = Math.floor(cell / NX);
      for (let d = 0; d < 8; d++) {
        const jx = ix + DIRS[d][0], jz = iz + DIRS[d][1];
        if (jx < 0 || jz < 0 || jx >= NX || jz >= NZ) continue;
        const base = (jx + jz * NX) * L;
        for (let k = 0; k < L; k++) if (this.h[base + k] === this.h[base + k]) this._move(a, d, base + k);
      }
    }
    this.warmAt = n;
    return true;
  }

  cellOf(x, z) {
    const ix = Math.floor((x - X0) / C), iz = Math.floor((z - Z0) / C);
    return ix < 0 || iz < 0 || ix >= NX || iz >= NZ ? -1 : ix + iz * NX;
  }
  // The spot nearest (x, y, z): in its cell, the surface closest to y (at or below y + 1.5 if there's one);
  // if that cell has none (inside a wall), the nearest cell within `reach` cells that has.
  spotAt(x, z, y, reach = 2, low = -1e9) { // (low, 2.2: nothing below this)
    const ix0 = Math.floor((x - X0) / C), iz0 = Math.floor((z - Z0) / C);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= reach && best < 0; r++) {
      for (let ix = ix0 - r; ix <= ix0 + r; ix++) for (let iz = iz0 - r; iz <= iz0 + r; iz++) {
        if (Math.max(Math.abs(ix - ix0), Math.abs(iz - iz0)) !== r || ix < 0 || iz < 0 || ix >= NX || iz >= NZ) continue;
        const base = (ix + iz * NX) * L;
        for (let k = 0; k < L; k++) {
          const h = this.h[base + k];
          if (h !== h || h < low) continue;
          const d = (h > y + 1.5 ? (h - y) * 3 : Math.abs(y - h)) + r * 2 + Math.hypot(X0 + (ix + 0.5) * C - x, Z0 + (iz + 0.5) * C - z) * 0.1;
          if (d < bd) { bd = d; best = base + k; }
        }
      }
    }
    return best;
  }
  pos(node, out = new THREE.Vector3()) {
    const cell = Math.floor(node / L);
    return out.set(X0 + ((cell % NX) + 0.5) * C, this.h[node], Z0 + (Math.floor(cell / NX) + 0.5) * C);
  }
  // How you get from spot a to spot b in the next cell over (direction d): WALK, JUMP, JUMP2, DROP, or -1.
  _move(a, d, b) {
    const ha = this.h[a], hb = this.h[b], dh = hb - ha;
    let kind;
    if (Math.abs(dh) <= STEP) kind = WALK;
    else if (dh > 0) kind = dh <= NAV_JUMP ? JUMP : dh <= NAV_JUMP2 ? JUMP2 : -1;
    else {
      // a drop lands on the highest surface below: only that one
      const base = Math.floor(b / L) * L;
      for (let k = 0; k < L; k++) { const h = this.h[base + k]; if (h === h && h < ha + STEP && h > hb + 0.01) return -1; }
      kind = DROP;
    }
    if (kind < 0) return -1;
    const key = ((a * 8) + d) * L + (b % L);
    let e = this.edge[key];
    if (!e) {
      // nothing in the way at body height (at the higher of the two), and room overhead for a jump
      this.pos(a, _o); const y = Math.max(ha, hb) + 1.05;
      const [dx, dz] = DIRS[d], len = Math.hypot(dx, dz) * C;
      _d.set(dx, 0, dz).normalize();
      _o.y = y;
      let open = raycastWorld(_o, _d, len) >= len - 0.05;
      // a drop: nothing solid in between (a cell with no room on the table, for something standing on it,
      // isn't a hole to drop through)
      if (open && kind === DROP) { const pb = this.pos(b, _p); open = groundHeight(pb.x, pb.z, ha) <= hb + 0.5; }
      if (open && (kind === JUMP || kind === JUMP2)) open = raycastWorld(this.pos(a, _o).setY(ha + 1), _d.set(0, 1, 0), dh + 1.2) >= dh + 1.1; // (head room)
      e = this.edge[key] = open ? 1 : 2;
    }
    return e === 1 ? kind : -1;
  }
  _reopen(now) { // (the clock starts again each round: then all of them)
    const S = this.shut;
    for (let i = S.length - 2; i >= 0; i -= 2) if (now > S[i + 1] || now < S[i + 1] - 26) { this.edge[S[i]] = 0; S.splice(i, 2); }
  }
  block(a, b) { // a way that turned out blocked
    const ca = Math.floor(a / L), cb = Math.floor(b / L);
    const dx = (cb % NX) - (ca % NX), dz = Math.floor(cb / NX) - Math.floor(ca / NX);
    const d = DIRS.findIndex(([x, z]) => x === dx && z === dz);
    if (d < 0) return;
    // (0.98) for 25 s the first time (it may only have been someone standing there), for good if it happens again
    const key = ((a * 8) + d) * L + (b % L), again = this.tried.has(key);
    this.edge[key] = 2; this.tried.add(key);
    if (!again) this.shut.push(key, (this.world.clock ?? 0) + 25);
  }

  // (2.2) The squares that can be walked to from square s, if they're no more than a few (a tin out in the gap); else null.
  _isle(s) {
    const I = this.isles || (this.isles = new Map()); if (I.has(s)) return I.get(s);
    const seen = new Set([s]), todo = [s]; let big = false;
    while (todo.length && !big) { const v = todo.pop(), cell = Math.floor(v / L), ix = cell % NX, iz = Math.floor(cell / NX); for (let d = 0; d < 8; d++) { const jx = ix + DIRS[d][0], jz = iz + DIRS[d][1]; if (jx < 0 || jz < 0 || jx >= NX || jz >= NZ) continue; for (let k = 0; k < L; k++) { const w = (jx + jz * NX) * L + k; if (this.h[w] !== this.h[w] || seen.has(w) || this._move(v, d, w) < 0) continue; seen.add(w); todo.push(w); } } big = seen.size > 60; }
    const r = big ? null : seen; if (I.size > 4000) I.clear(); for (const v of big ? [s] : seen) I.set(v, r); return r;
  }
  // (2.2) On a small table, cut off from the rest of it? Then the best place to jump over to, or null.
  hop(from, to) {
    const s = this.spotAt(from.x, from.z, from.y, 2), seen = s < 0 ? null : this._isle(s); if (!seen) return null;
    const R2 = Math.ceil(7 / C), cx = Math.floor((from.x - X0) / C), cz = Math.floor((from.z - Z0) / C), all = [];
    for (let x = Math.max(0, cx - R2); x <= Math.min(NX - 1, cx + R2); x++) for (let z = Math.max(0, cz - R2); z <= Math.min(NZ - 1, cz + R2); z++) for (let k = 0; k < L; k++) {
      const w = (x + z * NX) * L + k, h = this.h[w]; if (h !== h || seen.has(w) || h - from.y > 4 || h < from.y - 8) continue;
      const px = X0 + (x + 0.5) * C, pz = Z0 + (z + 0.5) * C, dx = px - from.x, dz = pz - from.z, d = Math.hypot(dx, dz); if (d > 7 || d < 1) continue;
      let rim = 0; for (let e = 0; e < 8; e++) { const [ex, ez] = DIRS[e], l = Math.hypot(ex, ez); if (groundHeight(px + ex / l * 1.1, pz + ez / l * 1.1, h + 0.6) < h - 2) rim++; } if (rim > 3) continue; // (not onto a rim)
      _o.set(from.x, Math.max(from.y, h) + 1.6, from.z); if (raycastWorld(_o, _d.set(dx / d, 0, dz / d), d) < d) continue;
      all.push({ w, x: px, y: h, z: pz, c: d * 1.5 + rim * 1.2 + Math.hypot(to.x - px, to.z - pz) });
    }
    all.sort((a, b) => a.c - b.c); return all.find((o) => !this._isle(o.w)) || all[0] || null; // (the table itself before another tin)
  }

  // The way from `from` to `to` (Vector3s): [{ x, y, z, how }] (how: how you get onto that spot), or null.
  // opts.anyLevel: any surface in the goal's cell will do (the Soap Tide's middle, wherever it is).
  find(from, to, opts = {}) {
    const now = this.world.clock ?? 0;
    if (now > this.checkAt || now < this.checkAt - 3) { this.checkAt = now + 2; this.refresh(); this._reopen(now); } // (the clock restarts each round)
    const s = this.spotAt(from.x, from.z, from.y, 2), goal = this.spotAt(to.x, to.z, to.y, 3);
    if (s < 0 || goal < 0) return null;
    const goalCell = Math.floor(goal / L), gp = this.pos(goal, new THREE.Vector3());
    const run = ++this.run, H = this.heap, G = this.g, F = this.f;
    let n = 0;
    const push = (v) => { let i = n++; H[i] = v; while (i > 0) { const p = (i - 1) >> 1; if (F[H[p]] <= F[v]) break; H[i] = H[p]; i = p; } H[i] = v; };
    const pop = () => { const top = H[0], v = H[--n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && F[H[c + 1]] < F[H[c]]) c++; if (F[H[c]] >= F[v]) break; H[i] = H[c]; i = c; } H[i] = v; return top; };
    const est = (v) => { const cell = Math.floor(v / L); return Math.hypot(X0 + ((cell % NX) + 0.5) * C - gp.x, Z0 + (Math.floor(cell / NX) + 0.5) * C - gp.z) + Math.abs(this.h[v] - gp.y) * 0.15; };
    const W8 = 1.25; // (a little greedy: much less to look at, a way barely longer)
    this.stamp[s] = run; G[s] = 0; F[s] = est(s) * W8; this.from[s] = -1; this.how[s] = WALK; push(s);
    let best = s, bestH = est(s), found = -1, looked = 0;
    while (n > 0 && looked < BUDGET && n < H.length - 64) {
      const v = pop();
      if (this.closed[v] === run) continue;
      this.closed[v] = run; looked++;
      const cell = Math.floor(v / L);
      if (v === goal || (opts.anyLevel && cell === goalCell)) { found = v; break; }
      const hv = est(v);
      if (hv < bestH) { bestH = hv; best = v; }
      const pad = this.pad[v];
      if (pad >= 0) { // (on a pad: you're flung to where it aims; standing on one already, too)
        if (this.stamp[pad] !== run || G[v] + 6 < G[pad]) { this.stamp[pad] = run; G[pad] = G[v] + 6; F[pad] = G[pad] + est(pad) * W8; this.from[pad] = v; this.how[pad] = PAD; push(pad); }
        continue;
      }
      const ix = cell % NX, iz = Math.floor(cell / NX);
      for (let d = 0; d < 8; d++) {
        const jx = ix + DIRS[d][0], jz = iz + DIRS[d][1];
        if (jx < 0 || jz < 0 || jx >= NX || jz >= NZ) continue;
        const base = (jx + jz * NX) * L;
        for (let k = 0; k < L; k++) {
          const w = base + k;
          if (this.h[w] !== this.h[w] || this.closed[w] === run) continue;
          const kind = this._move(v, d, w);
          if (kind < 0) continue;
          const step = (d < 4 ? C : C * 1.4142) + (kind === JUMP ? 2.5 : kind === JUMP2 ? 5 : kind === DROP ? 1.5 + Math.min(3, (this.h[v] - this.h[w]) * 0.08) : 0);
          const gw = G[v] + step;
          if (this.stamp[w] === run && gw >= G[w]) continue;
          this.stamp[w] = run; G[w] = gw; F[w] = gw + est(w) * W8; this.from[w] = v; this.how[w] = kind; push(w);
        }
      }
    }
    const end = found >= 0 ? found : best;
    if (end === s) return found >= 0 ? [] : null;
    const out = [];
    for (let v = end; v >= 0 && v !== s; v = this.from[v]) { const p = this.pos(v); out.push({ x: p.x, y: p.y, z: p.z, how: this.how[v], node: v }); }
    out.reverse();
    out.complete = found >= 0; out.start = s;
    return out;
  }
}
