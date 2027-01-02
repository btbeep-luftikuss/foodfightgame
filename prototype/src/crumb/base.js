// The small maps of Last Crumb (2.0): what their own files build with (Kit), and what a gimmick is made of (Gimmick).
import * as THREE from 'three';
import { detailed, juicy } from '../look.js';
import { addBox, addCyl, groundHeight, solidAt, clamp } from '../core.js';
import { canvasTex, chip, turn, paint, mixHex } from '../world.js';
const MINOR = 1, NO_STAND = 2;

// (2.2) How much bigger than its plan a map is. Its own file works in the plan's metres: everything drawn hangs in a group
// that is this much bigger, its solid shapes are put down bigger (Kit.solids) and look plan-sized to the gimmick (handle).
// Whatever comes from or goes to the game (who stands where, food, sounds, sparks, the bots' places) is in real metres.
export const BIG = 1.5;
// The soap waits three and a half minutes, then closes, stands small, and shuts (brawl.js too).
export const WAIT = 210, CLOSE = 40, STAND = 5, LAST = 9;
// A moment of the plan's round (there the soap waited 11 s and closed in 26) in ours.
export const later = (t) => (t <= 11 ? t * WAIT / 11 : t <= 37 ? WAIT + (t - 11) * CLOSE / 26 : t - 37 + WAIT + CLOSE);
// A map's data as the game reads it (world.small): food, seats and soap in real metres, the soap by our clock.
const made = new Map();
export function real(id, D) {
  let R = made.get(id); if (R) return R;
  const q = (v) => Math.round(v * BIG * 1000) / 1000, all = (L) => L.map((p) => p.map(q));
  made.set(id, R = { ...D, four: all(D.four), two: all(D.two), soap: D.soap.map(q), ring: D.ring.map(([t, r]) => [Math.round(later(t) * 100) / 100, q(r)]), food: D.food.map((f) => ({ ...f, at: f.at.map(q) })) }); return R;
}
const handle = (c) => ({ real: c, get x() { return c.x / BIG; }, set x(v) { c.x = v * BIG; }, get z() { return c.z / BIG; }, set z(v) { c.z = v * BIG; }, get r() { return c.r / BIG; }, get top() { return c.top / BIG; }, set top(v) { c.top = v * BIG; }, get bottom() { return c.bottom / BIG; }, set bottom(v) { c.bottom = v * BIG; } });

// The materials: colours are painted on the corners, so these few do for everything and most of it merges into a few draws.
function mats(W) {
  const m = W._kit();
  m.satin = detailed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.44 }), { size: 4, amount: 0.03, macro: 0.015 }); // painted wood, plastic, card
  m.matte = detailed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), { size: 2.4, amount: 0.08, macro: 0.015 }); // stone, paper, crust
  m.cloth = detailed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), { kind: 'weave', size: 3.2, amount: 0.15, macro: 0.02 });
  m.timber = detailed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46 }), { kind: 'grain', size: 3.4, amount: 0.16, along: 'x' }); // (the grain runs along x)
  m.timberZ = detailed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46 }), { kind: 'grain', size: 3.4, amount: 0.16, along: 'z' });
  m.timberY = detailed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46 }), { kind: 'grain', size: 3.4, amount: 0.16, along: 'y' });
  m.glass = new THREE.MeshPhysicalMaterial({ color: '#d8ecff', roughness: 0.05, transparent: true, opacity: 0.4, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide });
  m.glassFull = new THREE.MeshPhysicalMaterial({ color: '#e6f3ff', roughness: 0.04, transparent: true, opacity: 0.14, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false });
  m.jam = juicy(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.06 }), { glow: 0.55, rim: 0.3 });
  m.food = juicy(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.14 }), { glow: 0.4, rim: 0.35 });
  m.foodMatte = juicy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), { glow: 0.2, rim: 0.28 });
  m.leaf = juicy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), { glow: 0.4, rim: 0.3 });
  m.lamp = new THREE.MeshBasicMaterial({ vertexColors: true });
  for (const k of ['jam', 'food', 'foodMatte', 'leaf']) m[k].userData.look = true;
  return m;
}

// What a map's own file builds with.
export class Kit {
  constructor(W, D, R) { // (D: its plan; R: the same in real metres)
    this.W = W; this.D = R; this.plan = D; this.m = mats(W); this.parts = new Map(); this.drawn = new Set();
    const piece = ([id, round, x, z, w, d, y, h, color, flags = 0], floor) => {
      const o = { id, floor, round: !!round, x, z, w: round ? w * 2 : w, d: round ? w * 2 : d, r: round ? w : Math.min(w, d) / 2, color, y: floor ? y - h : y, top: floor ? y : y + h, h, minor: !!(flags & MINOR), noStand: !!(flags & NO_STAND) };
      this.parts.set(id, o);
    };
    for (const f of D.floors) piece(f, true);
    for (const s of D.solids) piece(s, false);
  }
  // The solid shapes. `own`: { id: { reach, mover, surface, ... } } for those that move or sound different.
  solids(own = {}) {
    for (const o of this.parts.values()) {
      const p = { surface: 'plastic', ...(o.noStand ? { noStand: true } : {}), ...own[o.id] };
      if (p.skip) continue;
      const c = this.solid(o.round, o.x, o.z, o.round ? o.r : o.w, o.d, o.y, o.top, p); c.id = o.id; o.col = handle(c);
    }
    for (const [id, round, x, z, w, d, y, h] of this.plan.cover) this.solid(round, x, z, w, d, y, y + h, { surface: 'cloth', ...own[id] }).id = id; // (2.2: cress, curtains, leaves: solid too)
  }
  handle(c) { return handle(c); }
  // One more solid shape, in the plan's metres: round (w: its radius) or a box.
  solid(round, x, z, w, d, y, top, p = {}) { const B = BIG; return round ? addCyl(x * B, z * B, w * B, y * B, top * B, p) : addBox((x - w / 2) * B, (x + w / 2) * B, (z - d / 2) * B, (z + d / 2) * B, y * B, top * B, p); }
  o(id) { const o = this.parts.get(id); if (!o) throw new Error(`no piece ${id}`); return o; }
  all(re) { return [...this.parts.values()].filter((o) => re.test(o.id)); }
  done(...ids) { for (const id of ids) this.drawn.add(id); }
  // A mesh in the world (opts: cast, receive, dyn: it moves, shade: false for what hangs on something).
  put(geo, mat, x = 0, y = 0, z = 0, opts) { return this.W._mesh(geo, typeof mat === 'string' ? this.m[mat] : mat, x, y, z, opts); }
  // A piece's own shape, drawn: geo stands on y = 0 in its middle. (ry: turned.)
  on(o, geo, mat, opts = {}) { if (typeof o === 'string') o = this.o(o); this.drawn.add(o.id); const m = this.put(geo, mat, o.x, o.y + (opts.dy || 0), o.z, o.floor ? { shade: false, ...opts } : opts); if (opts.ry) m.rotation.y = opts.ry; return m; }
  // Something that moves: a group of its own, out of the merged scenery. Its meshes are given as [geo, mat, x, y, z].
  group(x, y, z, list = [], { cast = true } = {}) {
    const g = new THREE.Group(); g.position.set(x, y, z); this.W.scene.add(g); g.userData.dyn = true; g.userData.noStain = true;
    for (const [geo, mat, gx = 0, gy = 0, gz = 0] of list) this.into(g, geo, mat, gx, gy, gz, { cast });
    return g;
  }
  into(g, geo, mat, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) {
    const o = new THREE.Mesh(geo, typeof mat === 'string' ? this.m[mat] : mat); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = receive; o.userData.dyn = true; g.add(o); return o;
  }
  tex(w, h, draw, opt) { return canvasTex(w, h, draw, opt); }
  // A flat picture lying on a top (its transparent parts show what's under it).
  decal(w, d, px, draw, x, y, z, { ry = 0, lit = true, round = false } = {}) {
    const map = canvasTex(px, Math.max(8, Math.round(px * d / w)), draw); map.anisotropy = 8;
    const opt = { map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
    const mat = lit ? new THREE.MeshStandardMaterial({ ...opt, roughness: 0.6 }) : new THREE.MeshBasicMaterial(opt);
    const m = this.put(round ? new THREE.CircleGeometry(w / 2, 48).rotateX(-Math.PI / 2) : new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat, x, y + 0.012, z, { cast: false, shade: false });
    m.rotation.y = ry; m.userData.noStain = true; return m;
  }
  // Whatever a map's file left alone: a plain rounded shape in the plan's colour.
  rest() {
    for (const o of this.parts.values()) {
      if (this.drawn.has(o.id)) continue;
      const c = o.color, low = (px, y, pz, out) => mixHex('#000000', c, 0.86 + 0.14 * clamp((y + o.h / 2) / Math.min(o.h, 2), 0, 1), out);
      if (o.round) { const b = Math.min(0.16, o.h * 0.2, o.r * 0.3); this.put(turn([[0, 0, c], [o.r - b, 0], [o.r, b], [o.r, o.h - b], [o.r - b, o.h], [0, o.h]], Math.min(64, 18 + Math.round(o.r * 4))), 'satin', o.x, o.y, o.z); }
      else this.put(paint(chip(o.w, o.h, o.d, Math.min(0.22, o.h * 0.25, o.w * 0.25, o.d * 0.25), 2), low), 'satin', o.x, o.y + o.h / 2, o.z);
    }
  }
}

// What a map's gimmick is made of. Everything it does is worked out from the round's clock and a short list of what the
// players set off ([what, when, ...]), so every game in a room, a replay and somebody who joins late all see the same.
//   allows(what, t, ...) may it be set off now?   solid(t) where its solid parts stand at t   pose(t, run) how it looks at t
//   flow(x, y, z, dt, out) how far the floor there moves in dt (null: it doesn't)   play(from, to, game) sounds, sparks, blows
export class Gimmick {
  constructor(K) { this.K = K; this.W = K.W; this.switches = []; this.links = []; }
  // (endless, 2.1: the Test World: no soap, no end, so nothing of it stops for good)
  begin(bout, n, endless = false) { this.run = { bout, n, log: [], endless }; this.t = -9; this.fresh?.(); this.solid(-9); this.pose(-9, this.run); }
  get log() { return this.run.log; }
  // Something was set off (the host's game says when). In order of time, each once.
  add(e) {
    if (this.log.some((o) => o[0] === e[0] && Math.abs(o[1] - e[1]) < 0.02 && o[2] === e[2])) return false;
    let i = this.log.length; while (i > 0 && this.log[i - 1][1] > e[1]) i--; this.log.splice(i, 0, e); this.changed?.(e); return true;
  }
  // (the highlights) As it looked at t in that round.
  show(t, run) { if (run !== this.run) { this.run = run; this.changed?.(); } this.t = t; this.pose(t, run); }
  allows() { return false; }
  solid() {} pose() {} play() {} flow() { return null; }
  // Every step of a round.
  step(dt, t, game) {
    const was = this.t; this.t = t; this.solid(t);
    if (was > -9 && t > was && t - was < 1) this.play(was, t, game);
    this.pose(t, this.run); this._drift(dt, game);
  }
  // Whoever and whatever stands on a floor that moves goes along (and keeps its speed in a jump, until it lands).
  _drift(dt, g) {
    const d = _d;
    for (const a of g.actors) {
      if (!a.alive || a.isRemote) { a.ride = null; continue; }
      if (a.onGround && !a.gliding) { if (this.flow(a.pos.x, a.pos.y, a.pos.z, dt, d)) (a.ride ||= new THREE.Vector3()).copy(d).divideScalar(dt); else a.ride = null; }
      if (a.ride) a.extVel.add(a.ride);
    }
    const on = (p, y) => { if (this.flow(p.x, y, p.z, dt, d)) { p.x += d.x; p.z += d.z; return true; } return false; };
    for (const p of g.projectiles.list) if (!p.done && !p.attached && (p.stuck || (p.roll && p.vel.y === 0))) on(p.pos, p.pos.y - p.radius);
    for (const it of g.items.traps) if (on(it.pos, it.pos.y)) { it.mesh.position.x = it.pos.x; it.mesh.position.z = it.pos.z; }
    for (const it of g.items.tramps) if (on(it.pos, it.pos.y)) { it.mesh.position.x = it.meter.position.x = it.pos.x; it.mesh.position.z = it.meter.position.z = it.pos.z; }
    for (const it of g.items.list) if (!it.spawner && !it.vel) on(it.pos, it.pos.y);
    for (const it of g.utensils.pickups) if (on(it.pos, it.pos.y)) { it.ring.position.x = it.pos.x; it.ring.position.z = it.pos.z; }
  }
  // Food on its way from a to b (rad thick): does it hit one of the switches? (x, y, z: the middle of its foot; r, h)
  struck(a, b, rad) {
    for (const s of this.switches) {
      if (!this.ready(s)) continue;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = dx * dx + dz * dz, k = L > 1e-6 ? clamp(((s.x - a.x) * dx + (s.z - a.z) * dz) / L, 0, 1) : 0;
      const x = a.x + dx * k, y = a.y + dy * k, z = a.z + dz * k;
      if (Math.hypot(x - s.x, z - s.z) < s.r + rad && y > s.y - rad && y < s.y + s.h + rad) return s;
    }
    return null;
  }
  ready(s) { return this.allows(s.what, this.t, s.arg); }
  // (2.2) A switch, given in the plan's metres.
  sw(what, arg, x, y, z, r, h) { this.switches.push({ what, arg, x: x * BIG, y: y * BIG, z: z * BIG, r: r * BIG, h: h * BIG }); }
  // How far out it is still dry at t (the soap's plan).
  ringAt(t) { if (this.run.endless) return 99 * BIG; const R = this.K.D.ring; for (let n = 1; n < R.length; n++) if (t < R[n][0]) { const [a, p] = R[n - 1], [b, q] = R[n]; return p + (q - p) * (t - a) / (b - a || 1); } return R[R.length - 1][1]; }
  // Bots: (a brain may go for something of the map's: brain.goal, or brain.mark = a switch to throw at)
  think() {} danger() { return null; } wait() { return false; }
}
const _d = new THREE.Vector3();

// How far something has gone by t that changes its speed now and then: L = [[when, the new speed, how long that takes], ...] in
// order. out.v: its speed then.
export function gone(t, L, out) {
  let a = 0, v = 0, was = L[0][0];
  for (let i = 0; i < L.length && t > L[i][0]; i++) { const [t0, to, dur] = L[i], s = Math.min(t, t0 + dur, i + 1 < L.length ? L[i + 1][0] : Infinity) - t0, v0 = v; a += v * (t0 - was); a += v0 * s + (to - v0) * s * s / (2 * dur); v = v0 + (to - v0) * s / dur; was = t0 + s; }
  out.v = v; return t > was ? a + v * (t - was) : a;
}

// May somebody stand there? (at about height y; room: how much of it round them) Its height, or null. Nothing that moves counts.
export function standAt(x, z, y = 1, room = 0.7) {
  const h = groundHeight(x, z, y, 0.6, 0);
  if (h < -2) return null;
  for (const [dx, dz] of [[room, 0], [-room, 0], [0, room], [0, -room], [0, 0]]) if (Math.abs(groundHeight(x + dx, z + dz, h, 0.5, 0) - h) > 0.5 || solidAt(_d.set(x + dx, h + 1, z + dz))) return null;
  return h;
}
