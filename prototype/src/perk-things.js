// (1.6) What Save the Cake's upgrades put into the world: donuts that circle a Titan, gumdrops it leaves behind, its
// gingerbread buddies, meatballs from above, sugar bubbles, rockets and lightning; and for the whole crew the candle's
// flames and the icing round the cake. Every game runs them for every Titan (it only needs to know who has what). What
// they do to a bug counts in that Titan's own game (cake.js hurt), what the crew's things do in the host's.
import * as THREE from 'three';
import { rand, clamp, forwardOf, yawOf, angleLerp, sendFirst } from './core.js';
import { BUBBLE_T, MEAT_T, ICING } from './perk-list.js';

const V = () => new THREE.Vector3(), _v = V(), _w = V(), _x = V(), _y = V(), _z = V(), _f = V(), _m = new THREE.Matrix4();
const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), cols = (...L) => L.map((c) => new THREE.Color(c));
const SAUCE = cols('#e8402a', '#ff7a4a', '#8c4a26', '#ffd98c'), GUM = cols('#ff5f78', '#ff9ed2', '#ffd447', '#8ff0c8'), SPARK = cols('#ffe04a', '#fff6c8', '#ffffff'), ROCKET = cols('#ff4f9a', '#ffd23c', '#4fc3ff', '#6fdc7f', '#ff8a34', '#b77cff'), FIRE = cols('#ffb03a', '#ff7a1f', '#ffe08a'), DOUGH = cols('#c67a3c', '#e0a868', '#fff4e2'), SOAP = cols('#dff4ff', '#ffffff', '#ffd9f0');
const FALL = 0.95; // s: how long a meatball is on its way down
const SPOTS = [[-1.5, -1.4], [-1.5, 1.4], [-2.5, -2.5], [-2.5, 2.5]]; // (where buddies walk: ahead, to the side)
export const ICE_R = 5.5; // m: how far the icing reaches from the cake

export class Things {
  constructor(perks) { this.perks = perks; this.cake = perks.cake; this.game = perks.game; this.T = new Map(); this.falls = []; this.bolts = []; this.rockets = []; this.cookies = []; this.clear(); }
  clear() {
    this.T.clear(); for (const L of [this.falls, this.bolts, this.rockets, this.cookies]) L.length = 0;
    this.candleAt = this.icingAt = this.meatAt = 0; this.iced = 0;
    for (const m of [this.bub, this.zap, this.icing]) if (m) m.visible = false;
  }
  of(a) { let t = this.T.get(a); if (!t) this.T.set(a, (t = { mines: [], buds: [], hit: new WeakMap(), bub: 0, bubT: 0, meat: 0, thun: 0, dash: false, spin: rand(0, 6), n: 0, r: 2.6 })); return t; }

  // ---------------------------------------------------------------- every step
  update(dt, now) {
    const g = this.game, C = this.cake, fight = C.fighting() && g.state === 'play';
    for (const a of g.actors) {
      const P = a.perks; if (!P || !a.alive) continue;
      const t = this.of(a), on = fight && !a.jelly;
      if (P.ring) this._donuts(a, P, t, dt, now, on); else t.n = 0;
      if (P.mines) this._mines(a, P, t, dt, now, fight);
      if (P.helper) this._buddies(a, P, t, dt, now, on);
      if (P.meatball && on) this._meatballs(a, P, t, now);
      if (P.thunder && on && now > t.thun) this._thunder(a, t, now);
      if (P.snack && !a.isRemote && !a.jelly && now - a.stungAt > 4 && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + 3 * P.snack * dt);
      if (P.bubble) t.bubT = now >= t.bub ? Math.min(1, t.bubT + dt * 3) : 0;
    }
    this._falls(dt); this._rockets(dt); this._cookies(dt);
    for (let i = this.bolts.length - 1; i >= 0; i--) if ((this.bolts[i].t += dt) > 0.15) this.bolts.splice(i, 1);
    if (C.host && fight) this._team(now);
  }

  // ---- Donut Ring: they go round and round, and hit what they touch.
  _donuts(a, P, t, dt, now, on) {
    const C = this.cake, big = P.carousel ? 1 : 0; t.n = (P.ring + 1) * (1 + big); t.r = big ? 3.7 : 2.6; t.spin = (t.spin + dt * (big ? 4.4 : 3.1)) % 6.2832;
    if (!on) return;
    const step = 6.2832 / t.n;
    for (const b of C.targets()) {
      if (!b.alive || now < (t.hit.get(b) || 0) || Math.abs(b.pos.y - a.pos.y) > 2.2) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), w = b.boss ? 3 : 0.55 + 0.6 * b.size; if (Math.abs(d - t.r) > w) continue;
      const k = (((Math.atan2(dz, dx) - t.spin) % step) + step) % step; if (Math.min(k, step - k) * t.r > w) continue;
      t.hit.set(b, now + 0.5); C.hurt(b, 16 * C.grow, a, 'donut', { raw: true }); if (b.alive && !b.boss) b.knock(_v.set(dx / (d || 1) * 5, 3, dz / (d || 1) * 5));
      this.game.sfx.play('donut', b.pos, 0.6);
    }
  }
  // ---- Gumdrop Mines: one is left behind by every dash.
  _mines(a, P, t, dt, now, fight) {
    const C = this.cake, F = C.field, dash = a.dashT > 0, L = t.mines;
    if (dash && !t.dash && a.pos.y > C.field.top - 3) { const c = F.near(a.pos.x, a.pos.z), y = c >= 0 && Math.abs(F.h[c] - a.pos.y) < 4 ? F.h[c] : a.pos.y; L.push({ x: a.pos.x, y, z: a.pos.z, t: 0, ry: rand(0, 6) }); if (L.length > 3 + 2 * P.mines) L.shift(); this.game.sfx.play('lay', a.pos, 0.5); }
    t.dash = dash;
    for (let i = L.length - 1; i >= 0; i--) {
      const m = L[i]; m.t += dt; if (m.t > 40) { L.splice(i, 1); continue; } if (m.t < 0.35 || !fight) continue;
      let hit = false; for (const b of C.targets()) if (b.alive && b.state !== 'climb' && !b.K.still && flat(b.pos, m) < (b.boss ? 3.4 : 1 + 0.6 * b.size) && b.pos.y - m.y < 2.4 && b.pos.y - m.y > -1.5) { hit = true; break; }
      if (!hit) continue;
      L.splice(i, 1); this._boom(m, a, 3 + 0.6 * P.mines, (30 + 26 * P.mines) * C.grow);
    }
  }
  _boom(m, a, r, dmg) {
    const g = this.game; _v.set(m.x, m.y + 0.5, m.z); g.fx.spray('chunks', _v, 16, { speed: 9, up: 8, colors: GUM, size: 0.2, life: 0.9 }); g.fx.spray('puffs', _v, 5, { speed: 4, up: 2, colors: GUM, size: 0.6, life: 0.3, grav: 0, grow: 1.6 }); g.fx.star(_v, GUM[2], 2);
    g.world.paintSplat(m.x, m.y, m.z, 1.8, 'watermelon'); g.sfx.play('popcorn', _v, 1); g.sfx.play('boom', _v, 0.35);
    this.cake.blast(m.x, m.y, m.z, r, dmg, a, 'mine', 10);
  }
  // ---- Gingerbread buddies: they hop along behind their Titan and throw cookies.
  _buddies(a, P, t, dt, now, on) {
    const C = this.cake, F = C.field, g = this.game, n = Math.min(4, P.helper + (P.army ? 2 : 0)), every = P.army ? 0.95 : 1.4, f = forwardOf(a.yaw, _f);
    while (t.buds.length < n) { const q = { x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.yaw, ph: rand(0, 6), at: now + rand(0.4, 1.2), sq: 1, mv: 0, look: 0 }; t.buds.push(q); g.fx.spray('chunks', _v.set(q.x, q.y + 1, q.z), 12, { speed: 5, up: 6, colors: DOUGH, size: 0.14, life: 0.8 }); }
    for (let i = 0; i < n; i++) {
      const q = t.buds[i], [A, S] = SPOTS[i], tx = a.pos.x + f.x * A + f.z * S, tz = a.pos.z + f.z * A - f.x * S; let dx = tx - q.x, dz = tz - q.z; const d = Math.hypot(dx, dz);
      if (d > 15 || Math.abs(a.pos.y - q.y) > 9 && a.onGround) { q.x = tx; q.z = tz; q.y = a.pos.y; q.sq = 1; g.fx.spray('puffs', _v.set(q.x, q.y + 0.6, q.z), 4, { speed: 2, up: 2, colors: DOUGH, size: 0.4, life: 0.3, grav: 0, grow: 1.4 }); }
      const v = d > 0.25 ? Math.min(d * 3.4, 11) : 0; if (v) { q.x += dx / d * v * dt; q.z += dz / d * v * dt; }
      const c = F.cell(q.x, q.z), gy = F.ok(c) && Math.abs(F.h[c] - a.pos.y) < 5 ? F.h[c] : a.pos.y; q.y += clamp(gy - q.y, -dt * 12, dt * 12);
      q.mv += (Math.min(1, v / 5) - q.mv) * Math.min(1, dt * 8); q.ph += dt * (3 + 11 * q.mv); q.sq = Math.max(0, q.sq - dt * 3.4); q.look -= dt;
      if (q.look <= 0) q.yaw = angleLerp(q.yaw, v > 0.6 ? yawOf(dx, dz) : a.yaw, Math.min(1, dt * 7));
      if (!on || now < q.at) continue;
      let b = null, bs = 18; for (const o of C.targets()) if (o.alive && o.state !== 'climb') { const e = flat(o.pos, q) - (o.slice >= 0 ? 7 : 0); if (e < bs && Math.abs(o.pos.y - q.y) < 9) { bs = e; b = o; } }
      if (!b) { q.at = now + 0.3; continue; }
      q.at = now + every * rand(0.88, 1.14); q.sq = 1; q.look = 0.45; q.yaw = yawOf(b.pos.x - q.x, b.pos.z - q.z);
      const from = new THREE.Vector3(q.x, q.y + 1.2, q.z); this.cookies.push({ from, to: b.center(V()), p: from.clone(), b, t: 0, dur: 0.16 + flat(b.pos, q) * 0.024, by: a }); g.sfx.play('throw', from, 0.35);
    }
  }
  _cookies(dt) {
    const C = this.cake, g = this.game;
    for (let i = this.cookies.length - 1; i >= 0; i--) {
      const q = this.cookies[i], b = q.b; q.t += dt; if (b.alive) b.center(q.to); const u = Math.min(1, q.t / q.dur); q.p.lerpVectors(q.from, q.to, u); q.p.y += Math.sin(u * Math.PI) * (0.5 + q.dur * 2.4);
      if (u < 1) continue;
      this.cookies.splice(i, 1); g.fx.burst('crumb', q.to, 0.7); if (b.alive) C.hurt(b, 20 * C.grow, q.by, 'buddy', { raw: true });
    }
  }
  // ---- Meatball Rain: on the thickest crowd.
  _meatballs(a, P, t, now) {
    t.meat ||= now + 2.5; if (now < t.meat) return;
    const L = this.crowds(P.meteor ? 3 : 1, a.pos, 42); if (!L.length) { t.meat = now + 0.4; return; }
    t.meat = now + MEAT_T(P.meatball); L.forEach((b, i) => this.over(b, -0.24 * i, a, 4.6, 70 * this.cake.grow, !!P.meteor));
  }
  // The bugs with the most others round them, none near another.
  crowds(n, near, range) {
    const T = this.cake.targets().filter((b) => b.alive && b.state !== 'climb' && b.state !== 'mount' && flat(b.pos, near) < range), out = [];
    const S = T.map((b) => { let s = b.boss ? 7 : 0; for (const o of T) if (Math.abs(o.pos.x - b.pos.x) < 4 && Math.abs(o.pos.z - b.pos.z) < 4) s += Math.min(3, o.K.worth || 1); return [s, b]; }).sort((x, y) => y[0] - x[0]);
    for (const [, b] of S) { if (out.length >= n) break; if (!out.some((o) => flat(o.pos, b.pos) < 5)) out.push(b); }
    return out;
  }
  over(b, t, by, r, dmg, hot) { const F = this.cake.field, x = b.pos.x + b.vel.x * 0.7, z = b.pos.z + b.vel.z * 0.7, c = F.near(x, z); this.fall(c >= 0 ? x : b.pos.x, c >= 0 ? F.h[c] : b.pos.y, c >= 0 ? z : b.pos.z, by, r, dmg, hot, t); }
  fall(x, y, z, by, r, dmg, hot = false, t = 0) { if (this.falls.length > 9) return; this.falls.push({ x, y, z, by, r, dmg, hot, t, done: false, ry: rand(0, 6) }); this.game.sfx.play('whistle', _v.set(x, y + 6, z), 0.7); }
  _falls(dt) {
    const g = this.game, C = this.cake;
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const m = this.falls[i]; m.t += dt; if (m.t > FALL + 0.7) { this.falls.splice(i, 1); continue; }
      if (m.hot && m.t > 0 && m.t < FALL && Math.random() < dt * 40) g.fx.spray('flames', _v.set(m.x, m.y + 26 * (1 - (m.t / FALL) ** 1.5) + 1.4, m.z), 1, { speed: 1, up: 3, colors: FIRE, size: 0.8, life: 0.4, grav: -0.1, grow: -0.8 });
      if (m.t < FALL || m.done) continue;
      m.done = true; _v.set(m.x, m.y + 0.6, m.z);
      g.fx.crown(_v, SAUCE, 22, { speed: 8, up: 6, size: 0.24 }); g.fx.spray('chunks', _v, 16, { speed: 9, up: 9, colors: SAUCE, size: 0.24, life: 1 }); g.world.paintSplat(m.x, m.y, m.z, 2.4, 'tomato'); g.sfx.play('meat', _v, 1.2);
      const d = g.camera.position.distanceTo(_v); g.fx.shake(0.3 * clamp(1.3 - d / 30, 0, 1)); if (m.hot) g.fx.burst('fire', _v, 1.4);
      C.blast(m.x, m.y, m.z, m.r, m.dmg, m.by, 'meat', 9); if (m.hot && (m.by ? g.authFor(m.by) : C.host)) for (const b of C.targets()) if (b.alive && flat(b.pos, m) < m.r) b.burn(3, m.by, 'chili');
    }
  }
  // ---- Fireworks: up they go, and after the nearest bug.
  rocket(p, by) { const g = this.game; if (this.rockets.length > 13 || g.time < (by.rocketAt || 0)) return; by.rocketAt = g.time + 0.1; this.rockets.push({ p: new THREE.Vector3(p.x, p.y + 0.8, p.z), v: new THREE.Vector3(rand(-4, 4), rand(11, 14), rand(-4, 4)), t: 0, b: null, by, c: ROCKET[(Math.random() * 6) | 0] }); g.sfx.play('whizz', p, 0.6); }
  _rockets(dt) {
    const g = this.game, C = this.cake;
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const q = this.rockets[i]; q.t += dt;
      if (q.t > 0.3) { if (!q.b?.alive) { q.b = null; let bd = 26; for (const b of C.targets()) if (b.alive && b.state !== 'climb') { const d = b.pos.distanceTo(q.p) + rand(0, 5); if (d < bd) { bd = d; q.b = b; } } } if (q.b) { q.b.center(_v).sub(q.p); const d = _v.length() || 1; q.v.lerp(_v.multiplyScalar(27 / d), Math.min(1, dt * 7)); } else q.v.y -= 12 * dt; } else q.v.y -= 14 * dt;
      q.p.addScaledVector(q.v, dt); g.fx.spray('blobs', q.p, 1, { speed: 0.4, up: 0.2, colors: [q.c, SPARK[1]], size: 0.13, life: 0.34, grav: 0.1 });
      const hit = q.b?.alive && q.b.center(_v).distanceTo(q.p) < (q.b.boss ? 2.6 : 1); if (!hit && q.t < 1.9) continue;
      this.rockets.splice(i, 1); g.fx.spray('chunks', q.p, 14, { speed: 8, up: 4, colors: [q.c, SPARK[1], q.c], size: 0.11, life: 0.6 }); g.fx.star(q.p, q.c, 1.2); g.sfx.play('popcorn', q.p, 0.5);
      if (hit) { C.hurt(q.b, 26 * C.grow, q.by, 'firework', { raw: true }); C.blast(q.p.x, q.p.y - 0.6, q.p.z, 2, 10 * C.grow, q.by, 'firework', 5); }
    }
  }
  // ---- Fizzy Zap: from bug to bug. Thunderstorm: from above.
  chain(b, by, n, dmg) {
    const C = this.cake, seen = new Set([b]); let from = b;
    for (let k = 0; k < n; k++) { let best = null, bd = 6.5; for (const o of C.targets()) if (o.alive && !seen.has(o) && o.state !== 'climb') { const d = o.pos.distanceTo(from.pos); if (d < bd) { bd = d; best = o; } } if (!best) break; seen.add(best); this.bolt(from.center(_x), best.center(_y), 0.15); C.hurt(best, dmg, by, 'zap', { raw: true, through: true }); from = best; }
    if (seen.size > 1) this.game.sfx.play('zap', b.pos, 0.6);
  }
  _thunder(a, t, now) {
    const C = this.cake, L = C.targets().filter((b) => b.alive && b.state !== 'climb' && flat(b.pos, a.pos) < 16); if (!L.length) { t.thun = now + 0.2; return; }
    t.thun = now + 1; const b = L[(Math.random() * L.length) | 0], g = this.game; b.center(_y); this.bolt(_x.copy(_y).setY(_y.y + 15), _y, 0.34); g.fx.star(_y, SPARK[0], 1.8); g.fx.spray('blobs', _y, 8, { speed: 6, up: 4, colors: SPARK, size: 0.1, life: 0.4 }); g.sfx.play('zap', b.pos, 1);
    C.hurt(b, 46 * C.grow, a, 'zap', { raw: true, through: true }); C.blast(b.pos.x, b.pos.y, b.pos.z, 2.4, 18 * C.grow, a, 'zap', 4);
  }
  bolt(a, b, w) { if (this.bolts.length > 24) this.bolts.shift(); const n = 5, P = []; for (let i = 0; i <= n; i++) { const u = i / n, k = i && i < n ? a.distanceTo(b) * 0.09 : 0; P.push(new THREE.Vector3().lerpVectors(a, b, u).add(_z.set(rand(-k, k), rand(-k, k), rand(-k, k)))); } this.bolts.push({ P, t: 0, w }); }
  // ---- Sugar Bubble: it takes the hit. (true: nothing happened to you)
  guard(a) {
    const P = a.perks, g = this.game, C = this.cake, t = P?.bubble ? this.of(a) : null; if (!t || g.time < t.bub) return false;
    C.event('bub', C.idOf(a)); a.spawnShieldUntil = Math.max(a.spawnShieldUntil || 0, g.time + 0.6);
    if (P.sundae) { a.heal(40); for (const b of C.targets()) if (b.alive && flat(b.pos, a.pos) < 6) { b.applyHardCC('frozen', 2.2); } g.fx.burst('ice', a.center(_v), 2.2); }
    return true;
  }
  popped(a) { const g = this.game, t = this.of(a); t.bub = g.time + BUBBLE_T(a.perks?.bubble || 1); t.bubT = 0; g.fx.spray('blobs', a.center(_v), 18, { speed: 6, up: 2.5, colors: SOAP, size: 0.12, life: 0.5 }); g.sfx.play('bubble', a.pos, 1); }
  ready(a) { return !!a?.perks?.bubble && this.game.time >= this.of(a).bub; }

  // ---- the crew's (the host's game): the candle, the icing, and the meatball weather
  _team(now) {
    const C = this.cake, F = C.field, T = C.team, g = this.game;
    if (T.candle && now > this.candleAt) {
      this.candleAt = now + 0.35; const r = F.hole + 2.6 + 1.3 * T.candle;
      for (const b of C.targets()) if (b.alive && b.burnUntil < now + 0.3 && b.state !== 'climb' && flat(b.pos, C.pos) < r + (b.boss ? 2 : 0)) { if (now > b.burnUntil) { b.burnBy = null; C.event('flick', b.id); } b.burn(1.3, null, 'chili'); }
    }
    if (T.icing && now > this.icingAt) {
      this.icingAt = now + 0.2;
      for (const b of C.targets()) if (b.alive && !b.boss && !b.K.air && !b.K.still && b.onGround && flat(b.pos, C.pos) < F.hole + ICE_R) { b.addSticky(ICING(T.icing), 0.3); if (T.royal && now > (b.royalAt || 0)) { b.royalAt = now + 4; b.applyHardCC('frozen', 1.4); g.fx.burst('ice', b.center(_v), 0.5); } }
    }
    if (C.W.id === 'meatballs' && C.phase === 'wave' && now > this.meatAt) { this.meatAt = now + rand(1.7, 2.6); const b = this.crowds(1, C.pos, 46)[0]; if (b) { const c = F.near(b.pos.x + b.vel.x * 0.7, b.pos.z + b.vel.z * 0.7); if (c >= 0) C.event('meat', F.x(c), F.h[c], F.z(c)); } }
  }
  // The candle's flame leaps over to a bug.
  flick(b) { const C = this.cake, g = this.game; if (!b) return; _w.set(C.pos.x, C.pos.y + 4.9, C.pos.z); b.center(_x); for (let i = 1; i < 6; i++) g.fx.spray('flames', _v.lerpVectors(_w, _x, i / 6).setY(_w.y + (_x.y - _w.y) * (i / 6) + Math.sin(i / 6 * 3.14) * 1.4), 1, { speed: 0.4, up: 0.8, colors: FIRE, size: 0.42, life: 0.25 + i * 0.05, grav: -0.1, grow: -0.6 }); }

  // ---------------------------------------------------------------- drawing them (props: cake-props.js)
  _build() {
    const g = this.game;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide, vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { mat4 m = modelViewMatrix * instanceMatrix; vec4 p = m * vec4(position, 1.0); vN = normalize(mat3(m) * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 vN; varying vec3 vV; void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); vec3 c = mix(vec3(0.55, 0.86, 1.0), vec3(1.0, 0.72, 0.92), 0.5 + 0.5 * vN.y); float s = smoothstep(0.9, 0.97, dot(normalize(vN), normalize(vec3(-0.45, 0.6, 0.65)))); gl_FragColor = vec4(mix(c, vec3(1.0), max(s, f * f * 0.5)), 0.1 + 0.62 * f * f + 0.6 * s); }' });
    this.bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1.42, 24, 16), mat, 4);
    this.zap = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#fff7b0', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true }), 125);
    for (const m of [this.bub, this.zap]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.visible = false; m.renderOrder = 6; m.userData.noStain = true; g.scene.add(m); }
  }
  draw(dt, props) {
    const g = this.game, C = this.cake, now = g.time; if (!this.bub) this._build();
    let nb = 0;
    for (const a of g.actors) {
      const P = a.perks, t = this.T.get(a); if (!P || !t || !a.alive) continue; const off = a.jelly ? 0.6 : 1;
      if (P.ring) for (let i = 0; i < t.n; i++) { const an = t.spin + i / t.n * 6.2832; props.add('donut', a.pos.x + Math.cos(an) * t.r, a.pos.y + 0.72 + 0.12 * Math.sin(now * 3 + i * 1.7), a.pos.z + Math.sin(an) * t.r, -an, 0.9 * off, 0.35, now * 5 + i); }
      for (const m of t.mines) { const u = Math.min(1, m.t * 5), w = 0.05 * Math.sin(now * 6 + m.ry); props.add('mine', m.x, m.y, m.z, m.ry, (0.85 - w * 0.6) * u, 0, 0, (0.85 + w) * u * (1 + 0.5 * Math.sin(Math.min(1, m.t * 2.5) * 3.14))); }
      for (const q of t.buds) { const h = Math.abs(Math.sin(q.ph)) * (0.1 + 0.42 * q.mv), sq = q.sq * Math.sin(q.sq * 9) * 0.22; props.add('buddy', q.x, q.y + h, q.z, q.yaw, 0.92 * (1 - sq * 0.5), q.mv * 0.16 * Math.sin(q.ph * 2), 0.16 * Math.sin(q.ph) * (0.25 + q.mv), 0.92 * (1 + sq)); }
      if (P.bubble && t.bubT > 0 && !(a === g.player && g.firstPerson) && nb < 4) { const s = t.bubT * (1 + 0.025 * Math.sin(now * 3.1)); this.bub.setMatrixAt(nb++, _m.makeScale(s, s * (1 + 0.03 * Math.sin(now * 4.3)), s).setPosition(a.pos.x, a.pos.y + 1.05, a.pos.z)); }
    }
    this.bub.count = nb; this.bub.visible = nb > 0; if (nb) sendFirst(this.bub.instanceMatrix, nb);
    for (const m of this.falls) {
      if (m.t < 0) continue; const u = Math.min(1, m.t / FALL), after = Math.max(0, m.t - FALL);
      if (!m.done) { C.sign(m.x, m.y, m.z, m.r * 0.74 * (1.25 - 0.25 * u), m.hot ? 'hot' : 'meat'); props.add('meatball', m.x, m.y + 1 + 26 * (1 - u ** 1.5), m.z, m.ry, 1.15, now * 7); }
      else { const s = 1.15 * (1 - clamp((after - 0.35) / 0.35, 0, 1)), q = Math.exp(-after * 7) * Math.cos(after * 26) * 0.4; if (s > 0.02) props.add('meatball', m.x, m.y + s * (0.86 - q * 0.6), m.z, m.ry, s * (1 + q * 0.5), 0, 0, s * (1 - q)); }
    }
    for (const q of this.cookies) props.add('cookie', q.p.x, q.p.y, q.p.z, q.t * 9, 1, q.t * 13);
    // lightning: thin strips that face the camera
    let nz = 0; const cam = g.camera.position;
    for (const B of this.bolts) { const k = 1 - B.t / 0.15; for (let i = 1; i < B.P.length && nz < 125; i++) { const a = B.P[i - 1], b = B.P[i]; _x.subVectors(b, a); const l = _x.length() || 1; _x.divideScalar(l); _w.addVectors(a, b).multiplyScalar(0.5); _z.subVectors(cam, _w).normalize(); _y.crossVectors(_z, _x).normalize(); _z.crossVectors(_x, _y); _m.makeBasis(_x.multiplyScalar(l * 1.06), _y.multiplyScalar(B.w * (0.4 + k)), _z).setPosition(_w); this.zap.setMatrixAt(nz++, _m); } }
    this.zap.count = nz; this.zap.visible = nz > 0; if (nz) sendFirst(this.zap.instanceMatrix, nz);
    this._icing(dt);
  }
  // The icing: a pink ring on the counter that follows how high it is.
  _icing(dt) {
    const C = this.cake, n = C.team.icing || 0; if (!n) { if (this.icing) this.icing.visible = false; this.iced = 0; return; }
    if (this.icedOf !== C.field) {
      this.icedOf = C.field; const F = C.field, N = 84, R = 9, pos = [], cl = [], ix = [], H = [], pink = new THREE.Color('#ffffff'), lo = new THREE.Color('#e9c3d2'), c = new THREE.Color();
      for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) { const a = i / N * 6.2832, v = j / R, r = F.hole - 0.25 + (ICE_R + 0.25) * v * (1 + 0.07 * Math.sin(a * 5 + 1) + 0.05 * Math.sin(a * 11)), x = Math.cos(a) * r, z = Math.sin(a) * r, k = F.cell(C.pos.x + x, C.pos.z + z), h = F.ok(k) ? F.h[k] : NaN, up = v > 0.93 ? 0.012 : 0.05 + 0.03 * Math.sin(v * 3 + a * 3) ** 2; H.push(h); pos.push(x, (h === h ? h - C.pos.y : 0) + up, z); c.copy(lo).lerp(pink, 0.55 + 0.45 * Math.sin(a * 7 + v * 9) * Math.sin(v * 5 + a * 2)); cl.push(c.r, c.g, c.b); }
      for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, d = a + N + 1, e = d + 1, L = [H[a], H[b], H[d], H[e]]; if (L.some((h) => h !== h) || Math.max(...L) - Math.min(...L) > 0.3) continue; ix.push(a, b, d, b, e, d); }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); G.setIndex(ix); G.computeVertexNormals();
      if (this.icing) { this.icing.geometry.dispose(); this.icing.geometry = G; } else { this.icing = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); this.icing.receiveShadow = true; this.icing.userData.noStain = true; this.game.scene.add(this.icing); }
    }
    this.iced = Math.min(1, this.iced + dt * 1.6); const s = 0.2 + 0.8 * (1 - (1 - this.iced) ** 3); this.icing.visible = true; this.icing.position.copy(C.pos); this.icing.scale.set(s, 1, s); this.icing.material.color.set(C.team.royal ? '#a9dcff' : '#ff8fc0');
  }
}
