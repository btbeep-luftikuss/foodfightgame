// (1.6) The Big Cheese: the giant mouse at the end of Save the Cake. (cake.js runs the fight; its shape: bug-models.js.)
//
// It never does anything without showing it first, and every trick has an answer:
//   hop     a ring on the counter fills up: get out of it.
//   tail    it winds up, then spins right round: jump over the tail.
//   charge  a red lane: step aside. It ends dizzy: everything hurts it more, and its nose the most.
//   squeak  it calls more bugs.
//   munch   it bites a slice out of the cake and sits down to eat: hit it hard enough and it drops the slice.
// Ice, peels and other tricks don't stop it, but they add up: enough of them and it's dizzy too. At half its health the
// hat comes off (there's a sore bump under it), and it does everything two or three times in a row.
//
// Each thing it does is one message ('ms'): what, from where to where, how long. Every game works out where the mouse is
// from that and the time since, so online it's the same for all without sending its every step.
//
// The other big ones (bosses.js) are made on this: each has its own look, words and tricks (kit, _choose, _make, draw).
import * as THREE from 'three';
import { rand, clamp, forwardOf, yawOf } from './core.js';
import { Bug } from './bugs.js';
import { mouseParts, MOUSE_TAIL, bugMaterial } from './bug-models.js';

export const BOSS_ID = 60000;
// hp: for one player with no power-ups (cake.js _power); more: extra for each one after that. The rest: how far (m), how hard. daze: how many of a player's tricks
// (ice, trips, stuns; about 2 each for a good one) make it dizzy; cough: how much of its health makes it drop a slice.
export const BOSS = { hp: 2100, more: 0.5, stomp: { r: 4.4, dmg: 28 }, tail: { r: 9, dmg: 22 }, charge: { w: 2.9, dmg: 32, v: 27, len: 27 }, land: { r: 6, dmg: 12 }, munch: 8, cough: 0.06, daze: 9, soft: 1.5, nose: 1.6, steal: 24, call: 19 };
// what a direct hit counts for on it, food by food: made for one big target, some would hardly tickle it otherwise.
const FAIR = { tomato: 1.35, banana: 1.6, carrot: 1.5, ice: 1.8, soda: 1.25, cheese: 1.4, cookie: 2.5, jelly: 2.8, cucumber: 1.35, grapes: 0.8, blueberry: 0.9, pineapple: 0.9, watermelon: 1.1 };
const STAND = [[0, 2.0, 2.0], [1.4, 2.7, 1.5], [3.9, 2.55, 0.75, true]], SIT = [[-0.3, 2.3, 2.1], [0.5, 4.2, 1.6], [2.6, 4.9, 0.8, true]];
export const bigK = (name, color, food, balls) => ({ name, hp: 1, speed: 0, size: 1, balls, step: 0, pts: 30, worth: 60, color, food, tall: 9, cap: 1 });
const KIT = { id: 'mouse', hp: 2100, munch: BOSS.munch, rage: ['Now it\'s angry!', 'There\'s a sore bump under that hat'], award: 'the Big Cheese', dizzy: 'IT\'S DIZZY! HIT IT NOW', stars: [5, -1.9], speak: 'squeak', calls: { ant: 4, fly: 1, kernel: 1.2 }, angry: { ant: 3, fly: 1, kernel: 1.4, soldier: 1 } };
const WHITE = new THREE.Color('#ffffff');
const V = () => new THREE.Vector3();
const _v = V(), _w = V(), _o = new THREE.Object3D(), RED = new THREE.Color('#ff4a3a'), YEL = new THREE.Color('#ffd447'), CRUMB = ['#ffd98c', '#ff9fc8', '#fff3e2'].map((c) => new THREE.Color(c)), CHEESE = ['#ffc92e', '#ffe06a', '#e8a21c'].map((c) => new THREE.Color(c)), SWEAT = ['#bfeaff', '#8fd4ff'].map((c) => new THREE.Color(c));
const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), wrap = (a) => ((a + Math.PI) % 6.28319 + 6.28319) % 6.28319 - Math.PI, ease = (u) => u * u * (3 - 2 * u);
export const HOPWARN = 0.62;

export class Mouse {
  constructor(cake) { this.cake = cake; this.game = cake.game; this.kit = KIT; this.K = bigK('The Big Cheese', '#b6abe6', 'cheese', STAND); this.bug = null; this.grp = null; this.gone = false; this.st = null; this.waves = []; this.clear(); }
  clear() {
    this.bug = null; this.st = null; this.gone = false; this.plan = []; this.rage = false; this.rageDue = false; this.full = this.fat = 0; this.puffed = false; this.daze = 0; this.dazed = 0; this.cough = 0; this.waves.length = 0; this.hatT = -1; this.look = V();
    if (this.grp) { this.grp.visible = false; for (const m of [this.ring, this.disc, this.lane, this.wave]) m.visible = false; }
  }

  // ---------------------------------------------------------------- the fight, in the host's game
  start(crew, power = 1, tier = 0) {
    this._open(); this.fury = Math.min(1.5, 1 + 0.06 * tier); this.tier = tier;
    const hp = Math.round(this.kit.hp * (1 + BOSS.more * (crew - 1)) * (1 + 0.3 * tier) * Math.max(1, power) ** 0.85), s = this._spot(this.cake.pos.x, this.cake.pos.z, 13, 20);
    const now = this.game.time; this.stealAt = now + 13; this.callAt = now + 17; this.turns = 0; this.lastPlan = '';
    this._do('enter', s.x, s.y, s.z, s.x, s.y, s.z, 1.5, hp);
  }
  // (1.6.1) The host left: it goes on from what it's doing, in this game now.
  takeOver(now) { this._open(); this.tier = this.cake.W.tier || 0; this.fury = Math.min(1.5, 1 + 0.06 * this.tier); this.stealAt = now + 9; this.callAt = now + 12; this.turns = 0; this.lastPlan = ''; this.plan = []; this.cough = this.bug.maxHp * BOSS.cough; this.rageDue = !this.rage && this.bug.hp <= this.bug.maxHp * 0.5; }
  // Where there's room for it: every square with open counter all round.
  _open() {
    const F = this.cake.field, C = this.cake.pos; if (this.openOf === F) return; this.openOf = F; this.open = [];
    for (let c = 0; c < F.n; c++) {
      if (!F.ok(c) || F.dCake[c] > 45) continue; const x = F.x(c), z = F.z(c), h = F.h[c], dc = Math.hypot(x - C.x, z - C.z); if (dc < F.hole + 3.2 || dc > 34) continue;
      let ok = true; for (let k = 0; k < 12 && ok; k++) for (const r of [1.6, 3]) { const a = k / 12 * 6.283, m = F.cell(x + Math.cos(a) * r, z + Math.sin(a) * r); if (!F.ok(m) || Math.abs(F.h[m] - h) > 1.25) { ok = false; break; } }
      if (ok) this.open.push({ x, y: h, z, dc });
    }
    if (!this.open.length) this.open.push({ x: C.x + F.hole + 5, y: F.top, z: C.z, dc: F.hole + 5 });
  }
  // The open spot nearest to (x, z); or, with r0 and r1, any one that far from it.
  _spot(x, z, r0 = 0, r1 = 0) {
    if (r1) { const L = this.open.filter((o) => { const d = Math.hypot(o.x - x, o.z - z); return d >= r0 && d <= r1; }); if (L.length) return L[(Math.random() * L.length) | 0]; }
    let b = this.open[0], bd = 1e9; for (const o of this.open) { const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; b = o; } } return b;
  }
  _do(name, x, y, z, tx, ty, tz, dur, n = this.full) { this.cake.event('ms', name, x, y, z, tx, ty, tz, dur, n); } // (n: its health as it comes in; after that how many slices it has eaten)
  _prey(far = false) {
    const C = this.cake, b = this.bug; let best = null, bs = 1e9;
    for (const a of this.game.actors) if (C.canHit(a)) { const d = flat(a.pos, b.pos), s = (far ? -d : d) + rand(0, 7) + (a === this.last ? 6 : 0); if (s < bs) { bs = s; best = a; } }
    this.last = best; return best;
  }
  // What's next.
  _next(now) {
    const b = this.bug, C = this.cake, p = b.pos;
    if (this.rageDue && !this.rage) { this.plan.length = 0; this._do('rage', p.x, p.y, p.z, p.x, p.y, p.z, 1.9); return; }
    if (this.dazeDue) { this.dazeDue = false; this.plan.length = 0; this._do('dizzy', p.x, p.y, p.z, p.x, p.y, p.z, 3); return; }
    if (!this.plan.length) {
      const prey = this._prey(), d = prey ? flat(prey.pos, p) : 99, P2 = this.rage; let k;
      if (!prey) k = 'wait'; else if (now > this.stealAt && C.homeCount()) { k = 'steal'; this.stealAt = now + BOSS.steal * (P2 ? 0.8 : 1) / this.fury; } else if (now > this.callAt && C.swarm.alive() < 3 + 3 * C.crew) { k = 'squeak'; this.callAt = now + BOSS.call / this.fury; } else { const r = Math.random(); k = this._choose(d, r); }
      this.lastPlan = k; const rest = (P2 ? 0.75 : 1.25) / this.fury;
      this.plan = this._plan(k, rest) || (k === 'wait' ? [['idle', 0.8]] : k === 'steal' ? [['cake'], ['bite'], ['away'], ['munch'], ['idle', rest]] : k === 'squeak' ? [['squeak'], ['idle', rest]]
        : k === 'tail' ? (P2 ? [['tail'], ['tail'], ['idle', rest]] : [['tail'], ['idle', rest]]) : k === 'charge' ? (P2 ? [['aim'], ['charge'], ['aim'], ['charge'], ['dizzy'], ['idle', 0.4]] : [['aim'], ['charge'], ['dizzy'], ['idle', 0.4]]) : P2 ? [['hop'], ['hop'], ['hop'], ['idle', rest]] : [['hop'], ['idle', rest]]);
    }
    const [k, n] = this.plan.shift(), P2 = this.rage;
    if (this._own(k, n)) return;
    if (k === 'idle') { const t = this._prey(); this._do('idle', p.x, p.y, p.z, t ? t.pos.x : C.pos.x, p.y, t ? t.pos.z : C.pos.z, n); }
    else if (k === 'hop') { const t = this._prey(Math.random() < 0.4); const lead = t ? 0.7 : 0, s = this._spot(t ? t.pos.x + t.vel.x * lead : p.x, t ? t.pos.z + t.vel.z * lead : p.z); this._hop(s); }
    else if (k === 'cake') { const a = Math.atan2(p.z - C.pos.z, p.x - C.pos.x); this._hop(this._spot(C.pos.x + Math.cos(a) * 7, C.pos.z + Math.sin(a) * 7)); }
    else if (k === 'away') this._hop(this._spot(C.pos.x, C.pos.z, 12, 18));
    else if (k === 'bite') this._do('bite', p.x, p.y, p.z, C.pos.x, p.y, C.pos.z, 1.05);
    else if (k === 'munch') { if (b.slice < 0) { this.plan.length = 0; this._do('idle', p.x, p.y, p.z, C.pos.x, p.y, C.pos.z, 0.3); return; } this.cough = b.maxHp * BOSS.cough; this._do('munch', p.x, p.y, p.z, C.pos.x, p.y, C.pos.z, this.kit.munch); }
    else if (k === 'tail') this._do('tail', p.x, p.y, p.z, p.x, p.y, p.z, P2 ? 1.0 : 1.3);
    else if (k === 'squeak') this._do('squeak', p.x, p.y, p.z, C.pos.x, p.y, C.pos.z, 1.5);
    else if (k === 'dizzy') this._do('dizzy', p.x, p.y, p.z, p.x, p.y, p.z, P2 ? 4 : 3.4);
    else if (k === 'aim') { const t = this._prey(true) || { pos: C.pos, vel: V() }, e = this._lane(p, t.pos.x + t.vel.x * 0.4, t.pos.z + t.vel.z * 0.4); this._do('aim', p.x, p.y, p.z, e.x, e.y, e.z, P2 ? 0.8 : 1.1); this.end = e; }
    else if (k === 'charge') { const e = this.end; this._do('charge', p.x, p.y, p.z, e.x, e.y, e.z, Math.max(0.2, Math.hypot(e.x - p.x, e.z - p.z) / BOSS.charge.v)); }
  }
  // Its own tricks: which one next (d: how far its prey is, r: 0 to 1), what one is made of, and doing it. (bosses.js)
  _choose(d, r) { let k = d < 8.5 ? (r < 0.52 ? 'tail' : r < 0.8 ? 'hop' : 'charge') : r < 0.5 ? 'charge' : 'hop'; if (k === this.lastPlan && Math.random() < 0.6) k = k === 'hop' ? 'charge' : 'hop'; return k; }
  _plan() { return null; }
  _own() { return false; }
  _balls() { return this.sit > 0.5 ? SIT : STAND; }
  // What a hit is worth right now, by what it's doing. (0.3 or less: it bounces off)
  _soft(s) { return s.name === 'dizzy' || s.name === 'cough' ? BOSS.soft : 1; }
  _hop(s) { const p = this.bug.pos, d = Math.hypot(s.x - p.x, s.z - p.z); this._do('hop', p.x, p.y, p.z, s.x, s.y, s.z, (HOPWARN + 0.72 + d * 0.014) / (this.rage ? 1.15 : 1)); }
  // How far it can run that way: until there's no room for it any more.
  _lane(p, tx, tz) {
    const F = this.cake.field, C = this.cake.pos; let dx = tx - p.x, dz = tz - p.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; let x = p.x, z = p.z, y = p.y;
    for (let s = 0.5; s <= BOSS.charge.len; s += 0.5) {
      const X = p.x + dx * s, Z = p.z + dz * s; let ok = Math.hypot(X - C.x, Z - C.z) > F.hole + 2.6;
      for (const o of [-1.7, 0, 1.7]) { const c = F.cell(X + dx * 2.2 - dz * o, Z + dz * 2.2 + dx * o); if (!F.ok(c) || Math.abs(F.h[c] - y) > 1.25) ok = false; }
      if (!ok) break; x = X; z = Z; y = F.h[F.cell(X, Z)] ?? y;
    }
    return { x, y, z };
  }

  // ---------------------------------------------------------------- what every game sees
  // It starts something (from cake.js _on).
  on(kind, d) {
    if (kind !== 'ms') return;
    const g = this.game, [name, x, y, z, tx, ty, tz, dur, n] = d;
    if (name === 'enter') { this._make(); const b = this.bug = new Bug(g, BOSS_ID, this.K, x, y, z); b.boss = this; b.maxHp = b.hp = n; b.yaw = yawOf(this.cake.pos.x - x, this.cake.pos.z - z); b.state = 'boss'; b.onGround = true; this.gone = false; this.shownHp = 1; this.rage = this.rageDue = this.puffed = false; this.full = 0; this.sit = this.crouch = this.jaw = this.arms = this.squash = 0; }
    const b = this.bug; if (!b) return;
    const was = this.st?.name; this._ends(was);
    b.pos.set(x, y, z); if (name !== 'enter') this.full = n;
    this.st = { name, t: 0, dur, x, y, z, tx, ty, tz, n, yaw: b.yaw, to: Math.abs(tx - x) + Math.abs(tz - z) > 0.3 ? yawOf(tx - x, tz - z) : b.yaw, hit: new Set(), done: false };
    const say = (s, gain = 1) => g.sfx.play(s, b.pos, gain);
    if (name === 'enter') { this.hatT = -1; }
    else if (name === 'hop') say('whoosh', 0.5);
    else if (name === 'tail') say('swish', 1);
    else if (name === 'aim') { say('growl', 1.2); }
    else if (name === 'charge' || name === 'crash') { say(this.kit.id === 'roly' ? 'roll' : 'stampede', 1.4); }
    else if (name === 'squeak') { say(this.kit.speak, 1.5); }
    else if (name === 'dizzy') { say('dizzy', 1.2); if (g.player) g.hud.call(this.kit.dizzy, '#ffd447', 3, 1.5); }
    else if (name === 'munch') { if (g.player) g.hud.call('MAKE IT DROP THE SLICE!', '#ff8fbf', 2, 1.8); }
    else if (name === 'cough') { say(this.kit.speak, 1.2); if (g.player) g.hud.call('IT DROPPED THE SLICE!', '#8dffb0', 3, 1.3); }
    else if (name === 'rage') { this.rage = true; this.hatT = 0; this.hatV = [rand(-3, 3), 13, rand(-3, 3)]; say('clang', 1); say(this.kit.speak, 1.7); g.fx.spray('chunks', this._head(_v), 16, { speed: 8, up: 8, colors: CHEESE, size: 0.22, life: 1.2 }); if (g.player) g.feel.event('rage', { title: this.kit.rage[0], sub: this.kit.rage[1], dur: 2.4 }); }
    else if (name === 'dead') { b.alive = false; say(this.kit.speak, 1.6); g.sfx.play('boom', b.pos, 0.8); g.feel.slowMo(1.1, 0.25); g.feel._stop(110); g.fx.shake(0.5); for (const o of this.cake.swarm.list) if (o.alive) { o.alive = false; this.cake.swarm.splat(o, null, 'cheese'); } }
  }
  // Something it was doing is over (or cut short).
  _ends(was) { if (was === 'munch' || was === 'bite') this.jaw = 0; }
  update(dt, now) {
    const b = this.bug, s = this.st, g = this.game, C = this.cake; if (!b || !s) return;
    s.t += dt; const u = clamp(s.t / s.dur, 0, 1); b.flash = Math.max(0, b.flash - dt * 8); b.age += dt;
    if (now < b.burnUntil && b.alive) { if ((b.burnAcc += dt) > 0.4) { b.burnAcc = 0; const by = b.burnBy; if (C.host || (by && g.authFor(by))) C.hurt(b, C.burnHurt(by) * 1.4, by, b.burnFood || 'chili', { dot: true }); } if (Math.random() < dt * 20) g.fx.spray('flames', _v.set(b.pos.x + rand(-1.6, 1.6), b.pos.y + rand(1, 4), b.pos.z + rand(-1.6, 1.6)), 1, { speed: 0.6, up: 2.4, colors: CHEESE, size: 0.5, life: 0.5, grav: -0.2, grow: -0.8 }); }
    b.K.balls = this._balls();
    // where it is
    const turnT = clamp(s.t / 0.45, 0, 1);
    if (s.name !== 'tail' && s.name !== 'dizzy' && s.name !== 'dead') b.yaw = s.yaw + wrap(s.to - s.yaw) * ease(turnT);
    if (s.name === 'enter') { const f = clamp(s.t / 1.15, 0, 1); b.pos.y = s.y + 42 * (1 - f * f); if (f >= 1 && !s.done) { s.done = true; this._land(BOSS.land, 1.6); } }
    else if (s.name === 'hop') {
      const w = HOPWARN / (this.rage ? 1.15 : 1), f = clamp((s.t - w) / Math.max(0.2, s.dur - w), 0, 1), d = Math.hypot(s.tx - s.x, s.tz - s.z);
      b.pos.x = s.x + (s.tx - s.x) * f; b.pos.z = s.z + (s.tz - s.z) * f; b.pos.y = s.y + (s.ty - s.y) * f + 4 * f * (1 - f) * (4.6 + d * 0.13);
      if (f > 0 && !s.up) { s.up = true; g.sfx.play('boing', b.pos, 1.1); g.fx.burst('dust', _v.set(s.x, s.y, s.z), 1.6); }
      if (f >= 1 && !s.done) { s.done = true; b.pos.set(s.tx, s.ty, s.tz); this._land(BOSS.stomp, 1); }
    } else if (s.name === 'charge' || s.name === 'crash') {
      b.pos.x = s.x + (s.tx - s.x) * u; b.pos.z = s.z + (s.tz - s.z) * u; b.pos.y = s.y + (s.ty - s.y) * u; const f = forwardOf(b.yaw, _v);
      for (const a of g.actors) if (g.authFor(a) && C.canHit(a) && !s.hit.has(a)) { const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, ah = dx * f.x + dz * f.z, sd = Math.abs(dx * f.z - dz * f.x); if (ah > -2 && ah < 4 && sd < BOSS.charge.w && a.pos.y - b.pos.y < 3.4) { s.hit.add(a); C.sting(a, BOSS.charge.dmg, b, 17); g.sfx.play('slam', a.pos, 1); } }
      if (C.host) for (const o of C.swarm.list) if (o.alive && o.state !== 'climb' && flat(o.pos, b.pos) < 2.9 && Math.abs(o.pos.y - b.pos.y) < 3) C.hurt(o, 1e5, null, 'stomp', { raw: true, through: true }); // (it runs over its own helpers)
      if (Math.random() < dt * 30) g.fx.burst('dust', _w.set(b.pos.x - f.x * 2 + rand(-1, 1), b.pos.y + 0.1, b.pos.z - f.z * 2 + rand(-1, 1)), 0.6);
      if (u >= 1 && !s.done) { s.done = true; this.squash = 1; g.sfx.play('thud', b.pos, 1.3); this._shake(0.3); }
    } else if (s.name === 'tail') {
      const w = s.dur - 0.62, f = clamp((s.t - w) / 0.52, 0, 1), was = s.f || 0; s.f = f; b.yaw = s.yaw + ease(f) * 6.2832;
      if (f > 0 && !s.up) { s.up = true; g.sfx.play('tailspin', b.pos, 1.3); }
      if (f > was) for (const a of g.actors) if (g.authFor(a) && C.canHit(a) && !s.hit.has(a)) {
        const d = flat(a.pos, b.pos); if (d > BOSS.tail.r || a.pos.y - b.pos.y > 1.05 || a.pos.y - b.pos.y < -1.5) continue;
        const at = yawOf(b.pos.x - a.pos.x, b.pos.z - a.pos.z), i0 = wrap(at - (s.yaw + ease(was) * 6.2832)), sweep = (ease(f) - ease(was)) * 6.2832; if (((i0 % 6.2832) + 6.2832) % 6.2832 <= sweep + 0.25) { s.hit.add(a); C.sting(a, BOSS.tail.dmg, b, 13); g.sfx.play('swish', a.pos, 1); }
      }
    } else if (s.name === 'bite') {
      if (s.t > 0.62 && !s.done) { s.done = true; g.sfx.play('chomp', b.pos, 1.3); g.fx.spray('chunks', this._mouth(_v), 14, { speed: 6, up: 5, colors: CRUMB, size: 0.2, life: 0.9 }); if (C.host && b.slice < 0) C.take(b); }
    } else if (s.name === 'munch') { if (now > (this.nibT || 0)) { this.nibT = now + 0.42; g.sfx.play('crunch', b.pos, 0.7); g.fx.spray('chunks', this._mouth(_v), 4, { speed: 3, up: 3, colors: CRUMB, size: 0.15, life: 0.7 }); } }
    else if (s.name === 'squeak') { if (s.t > 0.45 && !s.done) { s.done = true; this._shake(0.15); if (C.host) C.call(4 + 3 * C.crew, now); } }
    else if (s.name === 'dizzy') b.yaw = s.yaw + Math.sin(s.t * 3) * 0.25;
    else if (s.name === 'dead') { if (s.t > 0.95 && !s.done) { s.done = true; this._shake(0.7); g.sfx.play('slam', b.pos, 1.5); g.fx.burst('dust', b.pos, 3); for (let k = 0; k < 6; k++) g.fx.spray('chunks', _v.set(b.pos.x + rand(-2, 2), b.pos.y + rand(1, 4), b.pos.z + rand(-2, 2)), 16, { speed: 9, up: 11, colors: [...CHEESE, ...CRUMB], size: 0.2, life: 2, grav: 0.5, drag: 1.1 }); } if (s.t > 2.7 && !this.gone) { this.gone = true; for (let k = 0; k < 5; k++) g.fx.burst('dust', _v.set(b.pos.x + rand(-2, 2), b.pos.y + rand(0.5, 3), b.pos.z + rand(-2, 2)), 2.4); } }
    this._act(s, dt, now, u);
    // it's solid: nobody stands inside it; land on its head and you bounce off
    if (b.alive && b.pos.y < s.y + 6) for (const a of g.actors) {
      if (!g.authFor(a) || !a.alive || a.jelly) continue; const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, d = Math.hypot(dx, dz) || 0.01, up = a.pos.y - b.pos.y;
      if (d < 2.5 && up > 2.9 && up < 5.6 && a.vel.y < -1 && !a.onGround) { a.vel.y = 11; a.airJumps = 0; a.airDashes = 0; a.fallTop = a.pos.y; g.sfx.play('stomp', a.pos, 1.2); g.fx.burst('jump', a.pos, 1.2); this.squash = 1; C.hurt(b, 45, a, 'stomp', { raw: true }); this.cake.stats(a).stomps++; continue; }
      if (d < 2.5 && up < 3.2 && up > -1.5) { a.pos.x = b.pos.x + dx / d * 2.5; a.pos.z = b.pos.z + dz / d * 2.5; }
    }
    if (b.alive && b.age > 66) { if (!this.puffed) { this.puffed = true; if (g.player) g.hud.call('IT\'S GETTING TIRED! KEEP GOING', '#8dffb0', 3, 1.6); } if (Math.random() < dt * Math.min(9, (b.age - 60) * 0.1)) g.fx.spray('blobs', this._head(_v), 1, { speed: 3, up: 3.4, colors: SWEAT, size: 0.13, life: 0.7 }); }
    if (this.rage && b.alive && Math.random() < dt * 5) g.fx.spray('puffs', this._head(_v), 1, { speed: 1.5, up: 3, colors: [WHITE], size: 0.4, life: 0.6, grav: -0.1, grow: 1 });
    if (!C.host || !b.alive) return;
    if (s.name === 'munch' && this.cough <= 0) { this._drop(); this.plan = [['idle', 0.8]]; const p = b.pos; this._do('cough', p.x, p.y, p.z, p.x, p.y, p.z, 1.3); return; }
    if (this.rageDue && !this.rage && (s.name === 'munch' || s.name === 'idle' || s.name === 'dizzy') && s.t > 0.4) { this._drop(); this._next(now); return; }
    if (s.t < s.dur) return;
    if (s.name === 'munch' && b.slice >= 0) { const i = b.slice; b.slice = -1; this.full++; C._slice(C.slices[i], 'lost', { eaten: true }); }
    if (g.state === 'play') this._next(now);
  }
  _act() {}
  _drop() { const b = this.bug; if (b.slice < 0) return; const C = this.cake, i = b.slice, dx = C.pos.x - b.pos.x, dz = C.pos.z - b.pos.z, l = Math.hypot(dx, dz) || 1; b.slice = -1; C.drop(i, b.pos.x + dx / l * 5, b.pos.y + 3, b.pos.z + dz / l * 5, b.lastHitBy); }
  _shake(k) { const g = this.game, d = g.camera.position.distanceTo(this.bug.pos); g.fx.shake(k * clamp(1.4 - d / 45, 0.15, 1)); }
  // It comes down: whoever is under it, or right beside it, knows.
  _land(S, power) {
    const g = this.game, C = this.cake, b = this.bug; this.squash = 1;
    g.sfx.play('slam', b.pos, 1.4); g.sfx.play('boom', b.pos, 0.5); this._shake(0.45 * power);
    for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; g.fx.burst('dust', _v.set(b.pos.x + Math.cos(a) * S.r * 0.7, b.pos.y + 0.1, b.pos.z + Math.sin(a) * S.r * 0.7), 0.8); }
    this.waves.push({ x: b.pos.x, y: b.pos.y + 0.12, z: b.pos.z, t: 0, r: S.r * 1.25 }); if (this.waves.length > 4) this.waves.shift();
    for (const a of g.actors) if (g.authFor(a) && C.canHit(a) && flat(a.pos, b.pos) < S.r && a.pos.y - b.pos.y < 2.2 && a.pos.y - b.pos.y > -2) C.sting(a, S.dmg * (1 - 0.4 * flat(a.pos, b.pos) / S.r), b, 12);
  }
  // It gets tired, and full: after a minute it feels every hit more, and more still with every slice it has eaten. (So the
  // fight never drags on, and a crew that's losing cake catches up.)
  _weary() { return (1 + 0.12 * this.full) * (1 + clamp(((this.bug?.age || 0) - 60) / 60, 0, 2.5)); }
  // Every hit on it. (cake.js hurt)
  hurt(amt, by, food, o = {}) {
    const b = this.bug, g = this.game, C = this.cake, s = this.st; if (!b?.alive || s.name === 'enter' || s.name === 'dead') return 0;
    const me = by && by === g.player, now = g.time; let crit = !!o.head;
    if (!C.applying && !o.net) {
      const soft = this._soft(s); if (by && !o.dot) amt *= FAIR[food] || 1; amt *= this._weary() * soft; if (soft <= 0.3 && !o.dot) this._clink(by, now);
      if (crit) amt *= BOSS.nose; if (this.kit.id === 'mouse' && this.rage && o.y > b.pos.y + 4) { amt *= 1.3; crit = true; }
      const k = by ? C.perks.power(b, by, food, o) : null; if (k) { amt *= k.m; crit ||= k.crit; }
    }
    b.hp -= amt; b.flash = o.dot ? Math.max(b.flash, 0.25) : 1; b.hurtAt = now; if (!o.dot) this.squash = Math.max(this.squash, clamp(amt / 90, 0.12, 0.5));
    if (by) { b.lastHitBy = by; b.lastHitAt = now; C.stats(by).boss += amt; if (!C.applying && !o.dot && !o.net) C.perks.onHit(b, by, food, o); }
    if (me) { g.hud.number(b, amt, o.dot ? 'burn' : crit ? 'crit' : 'dmg', !!o.dot || amt < 9); if (!o.dot) { g.hud.hitmarker(crit, false); g.sfx.play(crit ? 'headshot' : `hit:${Math.round(amt)}`, null, 0.8); if (amt >= 24 && performance.now() - (this.stopAt || 0) > 160) { this.stopAt = performance.now(); g.feel._stop(clamp(14 + amt * 0.5, 24, 60)); } } }
    if (!C.host) { if (!C.applying && by) C.tell(b, ['h', Math.round(amt * 10) / 10, food || '']); return amt; }
    this.cough -= amt; C._gain(amt / 45);
    if (b.hp <= b.maxHp * 0.5 && !this.rage) this.rageDue = true;
    if (b.hp <= 0) { this._drop(); const p = b.pos; this._do('dead', p.x, s.name === 'hop' ? s.ty : p.y, p.z, p.x, p.y, p.z, 3); }
    return amt;
  }
  // Food bounces off it.
  _clink(by, now) { const g = this.game, b = this.bug; if (now < (this.clinkAt || 0)) return; this.clinkAt = now + 0.09; g.sfx.play('tink', b.pos, 1); g.fx.spray('chunks', b.center(_v), 3, { speed: 7, up: 5, colors: CHEESE, size: 0.12, life: 0.4 }); if (by === g.player && now > (this.saidAt || 0)) { this.saidAt = now + 6; g.hud.call('IT BOUNCES OFF!', '#c8d4e8', 2, 1); } }
  // A freeze, a trip, a stun: it shrugs them off, but they add up. (bugs.js applyHardCC)
  cc(kind, dur) {
    const C = this.cake, b = this.bug, g = this.game; if (!b?.alive) return false;
    if (!C.host) { if (!C.applying) C.tell(b, ['c', kind, dur]); return true; }
    if (this.st.name === 'dizzy') return true;
    this.daze += clamp(dur, 0.5, 2.5); this.flashIce = g.time + 0.25;
    if (this.daze >= BOSS.daze * (1 + 0.5 * this.dazed) * (0.6 + 0.4 * C.crew)) { this.daze = 0; this.dazed++; this.dazeDue = true; if (this.st.name === 'idle' || this.st.name === 'munch') { this._drop(); this._next(g.time); } }
    return true;
  }
  carrier(id) { return id === BOSS_ID && this.bug?.alive ? this.bug : null; }
  _head(out) { const b = this.bug, f = forwardOf(b.yaw, _w), s = this.sit || 0; return out.set(b.pos.x + f.x * (1.9 - 1.2 * s), b.pos.y + 3.6 + 1.9 * s, b.pos.z + f.z * (1.9 - 1.2 * s)); }
  _mouth(out) { const b = this.bug, f = forwardOf(b.yaw, _w), s = this.sit || 0; return out.set(b.pos.x + f.x * (3.7 - 1.0 * s), b.pos.y + 1.7 + 2.3 * s, b.pos.z + f.z * (3.7 - 1.0 * s)); }
  // (for the bots) Where a Titan had better not be right now: 'jump', or which way to run ({ x, z }), or null.
  danger(a) {
    const s = this.st, b = this.bug; if (!s || !b?.alive) return null;
    if (s.name === 'hop' || s.name === 'enter') { const dx = a.pos.x - s.tx, dz = a.pos.z - s.tz, d = Math.hypot(dx, dz); return d < BOSS.stomp.r + 1.2 && s.dur - s.t < 1.35 ? { x: dx / (d || 1), z: dz / (d || 1) } : null; }
    if (s.name === 'tail') return flat(a.pos, b.pos) < BOSS.tail.r + 0.5 && s.dur - s.t < 0.78 ? 'jump' : null;
    if (s.name === 'aim' || s.name === 'charge' || s.name === 'crash') { const dx = s.tx - s.x, dz = s.tz - s.z, l = Math.hypot(dx, dz) || 1, px = a.pos.x - s.x, pz = a.pos.z - s.z, ah = (px * dx + pz * dz) / l, sd = (px * dz - pz * dx) / l; return ah > -3 && ah < l + 4 && Math.abs(sd) < BOSS.charge.w + 0.8 ? { x: dz / l * (sd < 0 ? -1 : 1), z: -dx / l * (sd < 0 ? -1 : 1) } : null; }
    return null;
  }
  marks(M, icon) { const b = this.bug; if (!b?.alive) return; const m = (this.mark ||= { icon, color: '#ff8fbf', up: 7, near: 16 }), s = this.st.name; m.pos = b.pos; m.icon = icon; m.label = s === 'munch' ? 'It has a slice!' : s === 'dizzy' ? 'Hit it now!' : s === 'lay' ? 'Eggs!' : ''; m.pulse = !!m.label; m.near = m.label ? 6 : 16; M.cm = m; }
  bar(el) {
    if (!el) return; const b = this.bug, on = !!b && !this.gone && this.st?.name !== 'enter'; if (el.hidden === on) { el.hidden = !on; el.firstChild.textContent = this.K.name; document.getElementById('hud').classList.toggle('fx-boss', on); } if (!on) return;
    const u = Math.max(0, b.hp / b.maxHp), k = Math.round(u * 200); if (k !== this.barK) { this.barK = k; el.querySelector('u').style.transform = `scaleX(${u})`; el.classList.toggle('low', u < 0.5); }
  }

  // ---------------------------------------------------------------- how it looks
  _make() {
    if (this.grp) { this.grp.visible = true; return; }
    const g = this.game, I = new THREE.Matrix4();
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(4), 4); this.tint.setUsage(THREE.DynamicDrawUsage); const gait = this.gait = new THREE.InstancedBufferAttribute(new Float32Array(3), 3); gait.setUsage(THREE.DynamicDrawUsage);
    const part = (geo, dad, x = 0, y = 0, z = 0) => { geo.setAttribute('iTint', this.tint); geo.setAttribute('iGait', gait); const m = new THREE.InstancedMesh(geo, bugMaterial(), 1); m.setMatrixAt(0, I); m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; m.position.set(x, y, z); dad.add(m); return m; };
    const grp = this.grp = new THREE.Group(); this.spin = new THREE.Group(); grp.add(this.spin); this._body(part);
    this.stars = new THREE.InstancedMesh(mouseParts().star, new THREE.MeshBasicMaterial({ color: '#ffe04a', toneMapped: false }), 5); this.stars.frustumCulled = false; this.stars.visible = false; grp.add(this.stars);
    grp.traverse((o) => { o.userData.noStain = true; }); g.scene.add(grp);
    const flatMat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 56).rotateX(-Math.PI / 2), flatMat('#ff4a3a', 0.95)); this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), flatMat('#ff4a3a', 0.3));
    { // the lane: arrows that say which way
      const pos = [], ix = []; const quad = (a, b, c, d) => { const n = pos.length / 3; pos.push(...a, ...b, ...c, ...d); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); }; quad([-1, 0, 0], [1, 0, 0], [1, 0, -1], [-1, 0, -1]); const N = 7; for (let i = 0; i < N; i++) { const z0 = -(i + 0.2) / N, t = 0.35 / N; for (const s of [-1, 1]) quad([0, 0.01, z0 - t], [s * 0.62, 0.01, z0], [s * 0.62, 0.01, z0 - t], [0, 0.01, z0 - 2 * t]); }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setIndex(ix); this.lane = new THREE.Mesh(lg, flatMat('#ff4a3a', 0.42));
    }
    this.wave = new THREE.InstancedMesh(new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2), flatMat('#fff2c8', 0.6), 4); this.wave.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (const m of [this.ring, this.disc, this.lane, this.wave]) { m.visible = false; m.renderOrder = 5; m.frustumCulled = false; m.userData.noStain = true; g.scene.add(m); }
  }
  _body(part) {
    const P = mouseParts(), spin = this.spin, body = this.body = new THREE.Group(); spin.add(body); body.position.set(0, 0.9, 1.5); // (it sits up round its hips)
    const inB = new THREE.Group(); inB.position.set(0, -0.9, -1.5); body.add(inB);
    part(P.body, inB); const head = this.head = new THREE.Group(); head.position.set(0, 2.75, -1.35); inB.add(head); part(P.head, head); this.nose = part(P.nose, head, 0, -0.03, -2.66);
    this.ears = [-1, 1].map((sd) => { const e = part(P.ear, head, sd * 0.92, 0.72, -0.05); e.rotation.z = -sd * 0.5; return e; });
    this.hat = part(P.hat, head, 0, 1.12, -0.5); this.bump = part(P.bump, head, 0, 1.12, -0.55); this.brows = part(P.brows, head);
    this.armL = [-1, 1].map((sd) => part(P.arm, inB, sd * 0.98, 2.0, -1.0)); this.feet = [-1, 1].map((sd) => part(P.foot, spin, sd * 1.35, 0, 0.75));
    this.tail = part(P.tail, spin); this.tail.castShadow = true;
  }
  draw(dt) {
    const G = this.grp; if (!G) return; const b = this.bug, s = this.st; G.visible = !!b && !!s && !this.gone;
    if (!G.visible) { for (const m of [this.ring, this.disc, this.lane, this.wave]) m.visible = false; return; }
    const g = this.game, now = g.time, n = s.name, u = clamp(s.t / s.dur, 0, 1), k = 1 - Math.exp(-dt * 9), to = (key, v, q = k) => { this[key] = (this[key] || 0) + (v - (this[key] || 0)) * q; };
    this._pose(dt, s, n, u, now, to);
    const T = this.tint.array, ice = (this.flashIce || 0) > now; if (b.flash > 0.03) { T[0] = T[1] = T[2] = 1.6; T[3] = b.flash * 0.6; } else if (ice) { T[0] = 0.62; T[1] = 0.88; T[2] = 1.15; T[3] = 0.5; } else if (this.rage) { T[0] = 0.85; T[1] = 0.12; T[2] = 0.1; T[3] = 0.13 + 0.05 * Math.sin(now * 5); } else T[3] = 0; this.tint.needsUpdate = true;
    this.stars.visible = n === 'dizzy' || n === 'cough'; if (this.stars.visible) { for (let i = 0; i < 5; i++) { const a = now * 3.4 + i * 1.2566, f = 1.9; _o.position.set(Math.cos(a) * f, this.kit.stars[0] + Math.sin(now * 5 + i) * 0.18, this.kit.stars[1] + Math.sin(a) * f); _o.rotation.set(0, now * 4 + i, 0); _o.scale.setScalar(Math.min(1, s.t * 5)); _o.updateMatrix(); this.stars.setMatrixAt(i, _o.matrix); } this.stars.instanceMatrix.needsUpdate = true; }
    // what's coming, on the counter
    const mark = (x, y, z, r, f) => { this.ring.visible = this.disc.visible = true; this.ring.position.set(x, y + 0.14, z); this.ring.scale.set(r, 1, r); this.disc.position.set(x, y + 0.12, z); this.disc.scale.set(r * f, 1, r * f); const c = this.ring.material.color; c.copy(RED).lerp(YEL, 0.35 + 0.35 * Math.sin(now * 22)); };
    this.ring.visible = this.disc.visible = this.lane.visible = false;
    if ((n === 'hop' || n === 'enter') && !s.done) mark(s.tx, s.ty, s.tz, n === 'hop' ? BOSS.stomp.r : BOSS.land.r, clamp(s.t / (n === 'hop' ? s.dur : 1.15), 0.05, 1));
    else if (n === 'tail' && (s.f || 0) < 1) mark(b.pos.x, b.pos.y, b.pos.z, BOSS.tail.r, clamp(s.t / (s.dur - 0.62), 0.05, 1));
    else if (n === 'aim' || ((n === 'charge' || n === 'crash') && !s.done)) { const L = this.lane, l = Math.hypot(s.tx - s.x, s.tz - s.z) + 3; L.visible = true; L.position.set(s.x, Math.max(s.y, s.ty) + 0.13, s.z); L.rotation.y = s.to; L.scale.set(BOSS.charge.w, 1, n === 'aim' ? l * ease(clamp(s.t / 0.35, 0, 1)) : l); L.material.opacity = 0.34 + 0.16 * Math.sin(now * 20); }
    let nw = 0; for (let i = this.waves.length - 1; i >= 0; i--) { const W = this.waves[i]; W.t += dt; if (W.t > 0.45) { this.waves.splice(i, 1); continue; } const r = W.r * (0.3 + 0.7 * Math.sqrt(W.t / 0.45)); _o.position.set(W.x, W.y, W.z); _o.rotation.set(0, 0, 0); _o.scale.set(r, 1, r); _o.updateMatrix(); this.wave.setMatrixAt(nw++, _o.matrix); } this.wave.count = nw; this.wave.visible = nw > 0; if (nw) this.wave.instanceMatrix.needsUpdate = true;
  }
  // How the mouse holds itself, whatever it's doing.
  _pose(dt, s, n, u, now, to) {
    const G = this.grp, b = this.bug;
    const w = HOPWARN / (this.rage ? 1.15 : 1), wind = n === 'hop' && s.t < w || n === 'tail' && s.t < s.dur - 0.62, air = n === 'hop' && s.t > w && !s.done || n === 'enter' && !s.done, run = n === 'charge' && !s.done || n === 'aim';
    to('sit', n === 'munch' || n === 'squeak' || n === 'rage' || (n === 'enter' && s.done) ? 1 : 0); to('crouch', wind ? 1 : n === 'aim' ? 0.55 : 0); to('jaw', n === 'squeak' || n === 'rage' || (n === 'bite' && s.t > 0.35 && s.t < 0.7) ? 1 : 0, 1 - Math.exp(-dt * 16)); this.squash = Math.max(0, (this.squash || 0) - dt * 2.6);
    const q = this.squash * Math.cos(this.squash * 7), br = Math.sin(now * 2.6) * 0.02, sy = 1 - 0.3 * q - 0.2 * this.crouch + br + (air ? 0.08 : 0), sx = 1 + 0.2 * q + 0.12 * this.crouch - br * 0.6 - (air ? 0.04 : 0);
    G.position.copy(b.pos); G.rotation.y = b.yaw; to('fat', this.full * 0.05, 1 - Math.exp(-dt * 2)); this.spin.scale.set(sx * (1 + this.fat), sy, sx * (1 + this.fat * 0.7)); // (a slice more, a bit rounder)
    const dead = n === 'dead', fall = dead ? ease(clamp((s.t - 0.35) / 0.6, 0, 1)) : 0; // (over on its back, feet in the air)
    this.spin.rotation.set(fall * 2.9, dead ? clamp(s.t / 0.5, 0, 1) * 12.566 : 0, n === 'dizzy' ? Math.sin(s.t * 2.6) * 0.11 : 0); this.spin.position.set(0, fall * 3.4 + (dead ? Math.sin(clamp(s.t / 0.95, 0, 1) * Math.PI) * 2.6 : 0), 0);
    const bounce = run ? Math.sin(s.t * 26) * (n === 'aim' ? 0.05 : 0.14) : 0;
    this.body.rotation.x = 0.92 * this.sit + (air ? 0.3 : 0) - 0.14 * this.crouch + bounce; this.body.position.y = 0.9 + Math.abs(bounce) * 1.4;
    const bite = n === 'bite' ? Math.sin(clamp((s.t - 0.3) / 0.5, 0, 1) * Math.PI) : 0, nib = n === 'munch' ? Math.sin(s.t * 15) * 0.07 : 0, yell = this.jaw * Math.sin(now * 46) * 0.05;
    this.head.rotation.set(-0.86 * this.sit + (n === 'munch' ? -0.28 : 0) - (air ? 0.2 : 0) + 0.2 * this.crouch + nib + yell + 0.26 * this.jaw + (n === 'dizzy' ? Math.sin(s.t * 4) * 0.12 : Math.sin(now * 1.7) * 0.04) - bite * 0.25, n === 'dizzy' ? Math.sin(s.t * 3.1) * 0.3 : Math.sin(now * 0.9) * (n === 'idle' ? 0.12 : 0.03), n === 'dizzy' ? Math.sin(s.t * 2.3) * 0.25 : 0);
    this.head.position.set(0, 2.75, -1.35 - bite * 1.5); const np = 1 + 0.07 * Math.sin(now * 9) + (n === 'dizzy' ? 0.22 + 0.12 * Math.sin(now * 14) : 0); this.nose.scale.setScalar(np);
    this.ears.forEach((e, i) => { const sd = i ? 1 : -1; e.rotation.set(0.12 * Math.sin(now * 3.1 + i) - (run ? 0.7 : 0) - (air ? 0.4 : 0), 0, -sd * (0.5 + 0.1 * Math.sin(now * 2.3 + i * 2) + 0.35 * this.crouch + this.squash * 0.5)); });
    this.armL.forEach((e, i) => { const sd = i ? 1 : -1; e.rotation.set((n === 'munch' ? -0.55 + nib * 2 : n === 'squeak' || n === 'rage' ? -1.5 + yell * 3 : 0) * this.sit + (run ? Math.sin(s.t * 26 + i * 3.1) * 0.8 : 0) + (air ? -0.8 : 0) + (wind && n === 'hop' ? 0.3 : 0), sd * (n === 'munch' ? 0.5 : n === 'squeak' || n === 'rage' ? -0.6 : 0), 0); });
    this.feet.forEach((e, i) => { const sd = i ? 1 : -1, st = run ? Math.sin(s.t * 26 + i * 3.1) : 0; e.position.set(sd * 1.35, Math.max(0, st) * 0.6 + (air ? -0.15 : 0), 0.75 + st * 0.8); e.rotation.x = air ? 0.7 : run ? st * 0.4 : 0; });
    this.hat.visible = this.hatT < 1.6; this.bump.visible = this.brows.visible = this.rage;
    if (this.hatT >= 0 && this.hatT < 1.6) { this.hatT += dt; const t = this.hatT, H = this.hatV; this.hat.position.set(H[0] * t, 1.12 + H[1] * t - 13 * t * t, -0.5 + H[2] * t); this.hat.rotation.set(t * 7, t * 4, t * 3); } else if (!this.rage) { this.hatT = -1; this.hat.position.set(0, 1.08 + 0.12 * Math.abs(bounce) + this.squash * 0.4, -0.5); this.hat.rotation.set(0.1 + 0.04 * Math.sin(now * 2.1), Math.sin(now * 1.3) * 0.05, -0.09); }
    this._tail(now, n, s);
  }
  // The tail, bent afresh every frame: swishing about, up when it winds up, straight out as it spins.
  _tail(now, n, s) {
    const G = this.tail.geometry, P = G.attributes.position, N = G.attributes.normal, { n: R, r: Q } = MOUSE_TAIL, spinning = n === 'tail' && (s.f || 0) > 0 && s.f < 1; this.stiff = (this.stiff || 0) + ((spinning ? 1 : 0) - (this.stiff || 0)) * 0.4;
    const wind = n === 'tail' && !spinning && (s.f || 0) === 0 ? 1 : 0; this.tup = (this.tup || 0) + (wind - (this.tup || 0)) * 0.12; const st = this.stiff, up = this.tup;
    let px = 0, py = 1.15, pz = 2.7; const at = (t, o) => { const wag = Math.sin(now * (n === 'dizzy' ? 5 : 2.4) + t * 3.2) * t * 1.5 * (1 - st), lag = -st * t * t * 2.6; o[0] = wag + lag; o[1] = 1.15 - 0.78 * Math.min(1, t * 1.5) + (1 - st) * Math.sin(t * 3.1) * 0.35 + up * t * t * 3.4; o[2] = 2.7 + t * (4.9 + 1.7 * st - 1.4 * up); };
    const a = [0, 0, 0], c = [0, 0, 0];
    for (let i = 0; i < R; i++) {
      const t = i / (R - 1); at(t, a); at(Math.min(1, t + 0.05), c); if (i === 0) { px = a[0]; py = a[1]; pz = a[2]; } let dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2]; if (i === R - 1) { dx = a[0] - px; dy = a[1] - py; dz = a[2] - pz; } const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; px = a[0]; py = a[1]; pz = a[2];
      let sx = dz, sz = -dx; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl; const ux = dy * sz, uy = dz * sx - dx * sz, uz = -dy * sx, rad = 0.36 * (1 - 0.78 * t);
      for (let j = 0; j <= Q; j++) { const an = j / Q * 6.2832, cs = Math.cos(an), sn = Math.sin(an), nx = sx * cs + ux * sn, ny = uy * sn, nz = sz * cs + uz * sn, k = i * (Q + 1) + j; P.setXYZ(k, a[0] + nx * rad, a[1] + ny * rad, a[2] + nz * rad); N.setXYZ(k, nx, ny, nz); }
    }
    P.needsUpdate = true; N.needsUpdate = true;
  }
}
