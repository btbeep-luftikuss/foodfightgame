// (1.6) The other big ones of Save the Cake. Underneath each is the Big Cheese (mouse.js): the same fair rules (never
// anything without showing it first), the same moves told in one message each; what's their own is here.
//
//   The Ant Queen  lays eggs with her back to you: hit her big behind while she does, and splat the eggs before they
//                  hatch. Her jaws get stuck after a charge. She calls guards, hops on her wings, and takes cake.
//   Big Roly       rolled up, food bounces off it. It rolls down three lanes in a row, bounces like a ball, and rolls
//                  into the cake so that slices jump out. Then it lies on its back: that soft belly is the spot.
import * as THREE from 'three';
import { rand, clamp, forwardOf } from './core.js';
import { Mouse, BOSS, HOPWARN, bigK } from './mouse.js';
import { queenParts, colander, bugGeometry } from './bug-models.js';

const _w = new THREE.Vector3(), ease = (u) => u * u * (3 - 2 * u), damp = (dt, k) => 1 - Math.exp(-dt * k);
const CREAM = ['#fff7e6', '#ffb0c4', '#e3c39a'].map((c) => new THREE.Color(c)), STEEL = ['#dfe7f2', '#ffffff', '#8d9bb0'].map((c) => new THREE.Color(c));

const QS = 3.3; // (how many times the shape)
const Q_UP = [[0.3, 2.0, 1.5], [1.7, 4.0, 1.35], [-3.1, 2.1, 1.9, true]], Q_LAY = [[0.3, 2.0, 1.5], [1.7, 4.0, 1.35], [-3.4, 2.3, 2.5, true]];
export class Queen extends Mouse {
  constructor(cake) {
    super(cake);
    this.kit = { id: 'queen', hp: 1900, munch: 7, rage: ['The Queen is furious!', 'More eggs, more guards. Keep going'], dizzy: 'HER JAWS ARE STUCK! HIT HER NOW', stars: [5.7, -1.7], speak: 'hiss', calls: { ant: 5, soldier: 1.2 }, angry: { ant: 4, soldier: 2.2, wasp: 0.4 }, award: 'the Queen' };
    this.K = bigK('The Ant Queen', '#e463b4', 'grapes', Q_UP);
  }
  _balls() { return this.st?.name === 'lay' ? Q_LAY : Q_UP; }
  _soft(s) { return s.name === 'dizzy' || s.name === 'cough' || s.name === 'lay' ? BOSS.soft : 1; }
  _choose(d, r) {
    const now = this.game.time; let eggs = 0; for (const b of this.cake.swarm.list) if (b.alive && b.K.still) eggs++;
    if (now > (this.layAt || 0) && eggs < 2) { this.layAt = now + 14 / this.fury; return 'lay'; }
    let k = r < 0.5 ? 'charge' : 'hop'; if (k === this.lastPlan && Math.random() < 0.6) k = k === 'hop' ? 'charge' : 'hop'; return k;
  }
  _plan(k, rest) { return k === 'lay' ? [['lay'], ['idle', rest]] : null; }
  _own(k) {
    if (k !== 'lay') return false; // (her back to whoever is nearest)
    const p = this.bug.pos, t = this._prey(), dx = t ? p.x - t.pos.x : 1, dz = t ? p.z - t.pos.z : 0, l = Math.hypot(dx, dz) || 1;
    this._do('lay', p.x, p.y, p.z, p.x + dx / l * 4, p.y, p.z + dz / l * 4, this.rage ? 2.5 : 3); return true;
  }
  _act(s) {
    if (s.name !== 'lay') return;
    const C = this.cake, b = this.bug, g = this.game, N = Math.min(9, 2 + C.crew + (this.rage ? 2 : 0) + Math.min(2, this.tier || 0)), gap = (s.dur - 1.2) / N; s.laid ||= 0;
    if (!s.said) { s.said = true; if (g.player) g.hud.call('SHE\'S LAYING EGGS! HIT HER BEHIND', '#ff9ed2', 2, 1.6); }
    while (s.laid < N && s.t > 0.75 + gap * s.laid) {
      s.laid++; this.pop = 1; g.sfx.play('lay', b.pos, 1);
      if (!C.host) continue;
      const f = forwardOf(b.yaw, _w), a = rand(-1.1, 1.1), r = rand(6, 10.5), x = b.pos.x + (-f.x * Math.cos(a) + f.z * Math.sin(a)) * r, z = b.pos.z + (-f.z * Math.cos(a) - f.x * Math.sin(a)) * r;
      const F = C.field, c = F.near(x, z); if (c >= 0) C.egg(F.x(c), F.h[c], F.z(c));
    }
  }
  _head(out) { const f = forwardOf(this.bug.yaw, _w), b = this.bug; return out.set(b.pos.x + f.x * 1.7, b.pos.y + 4.6, b.pos.z + f.z * 1.7); }
  _mouth(out) { const f = forwardOf(this.bug.yaw, _w), b = this.bug; return out.set(b.pos.x + f.x * 3.3, b.pos.y + 3.3, b.pos.z + f.z * 3.3); }
  _body(part) { const P = queenParts(), L = this.lift = new THREE.Group(); this.spin.add(L); L.scale.setScalar(QS); this.front = part(P.front, L); this.back = part(P.back, L, 0, 0.62, 0.25); }
  _pose(dt, s, n, u, now, to) {
    const G = this.grp, b = this.bug, w = HOPWARN / (this.rage ? 1.15 : 1), wind = n === 'hop' && s.t < w, air = n === 'hop' && s.t > w && !s.done || n === 'enter' && !s.done, run = n === 'charge' && !s.done, dead = n === 'dead';
    to('crouch', wind ? 1 : n === 'aim' ? 0.6 : 0, damp(dt, 9)); to('rear', n === 'squeak' || n === 'rage' ? 1 : 0, damp(dt, 10)); to('swell', n === 'lay' ? 1 : 0, damp(dt, 5)); to('fat', this.full * 0.05, damp(dt, 2));
    this.squash = Math.max(0, (this.squash || 0) - dt * 2.6); this.pop = Math.max(0, (this.pop || 0) - dt * 4);
    const q = this.squash * Math.cos(this.squash * 7), br = Math.sin(now * 2.4) * 0.02, sy = 1 - 0.26 * q - 0.2 * this.crouch + br + (air ? 0.07 : 0), sx = 1 + 0.18 * q + 0.12 * this.crouch - br * 0.6;
    G.position.copy(b.pos); G.rotation.y = b.yaw; this.spin.scale.set(sx, sy, sx);
    const fall = dead ? ease(clamp((s.t - 0.35) / 0.6, 0, 1)) : 0, bite = n === 'bite' ? Math.sin(clamp((s.t - 0.3) / 0.5, 0, 1) * Math.PI) : 0, nib = n === 'munch' ? Math.sin(s.t * 15) * 0.05 : 0, stuck = n === 'dizzy' ? Math.min(1, s.t * 6) : 0;
    this.spin.rotation.set(0, dead ? clamp(s.t / 0.5, 0, 1) * 12.566 : 0, fall * 2.95 + stuck * Math.sin(s.t * 9) * 0.05); this.spin.position.set(0, fall * 4.2 + (dead ? Math.sin(clamp(s.t / 0.95, 0, 1) * Math.PI) * 2.6 : 0), -bite * 1.6);
    this.lift.rotation.set(0.42 * this.rear + (this.rear > 0.3 ? Math.sin(now * 44) * 0.02 : 0) - 0.26 * stuck - bite * 0.2 + nib + (air ? 0.16 : 0) + (run ? -0.08 + Math.sin(s.t * 30) * 0.03 : 0) + 0.06 * this.swell, 0, 0); this.lift.position.y = Math.max(0, this.rear) * 0.5 + (run ? Math.abs(Math.sin(s.t * 20)) * 0.25 : 0);
    const sw = 1 + 0.24 * this.swell + 0.05 * this.swell * Math.sin(now * 11) - 0.22 * this.pop + this.fat; this.back.scale.set(sw, sw, sw * (1 + 0.1 * this.pop)); this.back.rotation.set(Math.sin(now * 2.1) * 0.04 + (air ? -0.25 : 0) - 0.12 * stuck, Math.sin(now * (n === 'lay' ? 9 : 1.6)) * (n === 'lay' ? 0.09 : 0.06), 0);
    const A = this.gait.array; this.ph = (this.ph || 0) + dt * (run ? 34 : n === 'aim' ? 24 : dead || stuck ? 22 : 3); A[0] = this.ph; A[1] = run || n === 'aim' ? 1 : dead || stuck ? 0.8 : 0.12; A[2] = air ? 70 : wind || this.rear > 0.3 ? 46 : 12; this.gait.needsUpdate = true;
  }
}

const RS = 3.7, R_BALL = 3.9 * 0.74;
const R_UP = [[-0.2, 1.75, 2.3], [2.5, 1.6, 1.1]], R_BARE = [[-0.2, 1.75, 2.3], [2.5, 1.6, 1.2, true]], R_ROLL = [[0, R_BALL, R_BALL]], R_BACK = [[0, 2.2, 2.5, true]];
export class Roly extends Mouse {
  constructor(cake) {
    super(cake);
    this.kit = { id: 'roly', hp: 1650, munch: 7, rage: ['Big Roly has had enough!', 'Its hat is off: the head is soft too'], dizzy: 'IT\'S ON ITS BACK! HIT THE BELLY', stars: [6, 0], speak: 'grumble', calls: { ant: 4, roller: 1.3 }, angry: { ant: 3, roller: 2, kernel: 1 }, award: 'Big Roly' };
    this.K = bigK('Big Roly', '#7f9fe0', 'blueberry', R_UP);
  }
  // Is it a ball right now?
  _rolled(s = this.st) { const n = s?.name; return n === 'charge' || n === 'crash' || (n === 'aim' && s.t > 0.22) || (n === 'hop' && s.t > 0.2 && !s.done) || (n === 'enter' && !s.done); }
  _balls() { const s = this.st; return s?.name === 'dizzy' ? R_BACK : this._rolled(s) ? R_ROLL : this.rage ? R_BARE : R_UP; }
  _soft(s) { return s.name === 'dizzy' ? 1.35 : this._rolled(s) ? 0.12 : 0.85; } // (the belly is a soft spot as well: mouse.js, nose)
  _choose(d, r) { let k = r < 0.55 ? 'charge' : 'hop'; if (k === this.lastPlan && Math.random() < 0.6) k = k === 'hop' ? 'charge' : 'hop'; return k; }
  _plan(k, rest) {
    const P2 = this.rage, L = [];
    if (k === 'steal') return [['cakeaim'], ['crash'], ['dizzy'], ['idle', 0.4]];
    if (k === 'charge') { for (let i = 0; i < (P2 ? 4 : 3); i++) L.push(['aim'], ['charge']); return [...L, ['dizzy'], ['idle', 0.4]]; }
    if (k === 'hop') { for (let i = 0; i < (P2 ? 4 : 3); i++) L.push(['hop']); return [...L, ['idle', rest + 0.5]]; }
    return null;
  }
  _own(k) {
    const p = this.bug.pos, C = this.cake, P2 = this.rage;
    if (k === 'cakeaim') { const dx = p.x - C.pos.x, dz = p.z - C.pos.z, l = Math.hypot(dx, dz) || 1, r = C.field.hole + R_BALL; this.end = { x: C.pos.x + dx / l * r, y: C.field.top, z: C.pos.z + dz / l * r }; const c = C.field.near(this.end.x, this.end.z); if (c >= 0) this.end.y = C.field.h[c]; this._do('aim', p.x, p.y, p.z, this.end.x, this.end.y, this.end.z, P2 ? 1 : 1.3); return true; }
    if (k === 'crash') { const e = this.end; this._do('crash', p.x, p.y, p.z, e.x, e.y, e.z, Math.max(0.2, Math.hypot(e.x - p.x, e.z - p.z) / 24)); return true; }
    if (k === 'dizzy') { this._do('dizzy', p.x, p.y, p.z, p.x, p.y, p.z, P2 ? 4.4 : 5); return true; }
    if (k === 'aim') { const t = this._prey(Math.random() < 0.4) || { pos: C.pos, vel: { x: 0, z: 0 } }, e = this._lane(p, t.pos.x + t.vel.x * 0.4, t.pos.z + t.vel.z * 0.4); this._do('aim', p.x, p.y, p.z, e.x, e.y, e.z, P2 ? 0.7 : 0.9); this.end = e; return true; }
    return false;
  }
  _act(s, dt) {
    const b = this.bug, g = this.game;
    if (this._rolled(s) && s.name !== 'enter') { this.turn = (this.turn || 0) + dt * (s.name === 'aim' ? 5 + 24 * clamp(s.t / s.dur, 0, 1) : s.name === 'hop' ? 7 : BOSS.charge.v / R_BALL); if (s.name === 'aim' && Math.random() < dt * 24) g.fx.burst('dust', _w.set(b.pos.x + rand(-1.6, 1.6), b.pos.y + 0.1, b.pos.z + rand(-1.6, 1.6)), 0.7); }
    if (s.name === 'aim' && !s.said) { s.said = true; const C = this.cake; if (g.player && Math.hypot(s.tx - C.pos.x, s.tz - C.pos.z) < C.field.hole + R_BALL + 1.5) g.hud.call('IT\'S ROLLING INTO THE CAKE!', '#ff8a7a', 3, 1.4); }
    if (s.name === 'crash' && s.t >= s.dur && !s.hitIt) { s.hitIt = true; g.sfx.play('slam', b.pos, 1.5); this._shake(0.6); if (this.cake.host) for (let i = 0; i < (this.rage ? 2 : 1); i++) this.cake.bump(b); }
  }
  _head(out) { const f = forwardOf(this.bug.yaw, _w), b = this.bug; return out.set(b.pos.x + f.x * 2.4, b.pos.y + 2.8, b.pos.z + f.z * 2.4); }
  _mouth(out) { const f = forwardOf(this.bug.yaw, _w), b = this.bug; return out.set(b.pos.x + f.x * 3.4, b.pos.y + 1.4, b.pos.z + f.z * 3.4); }
  _body(part) {
    const L = this.lift = new THREE.Group(); this.spin.add(L); L.scale.setScalar(RS); this.walk = part(bugGeometry('roller').clone(), L); this.hat = part(colander().clone(), L, 0, 0.6, -0.72); this.hat.scale.setScalar(0.84);
    this.ball = new THREE.Group(); this.spin.add(this.ball); this.ball.position.y = R_BALL; part(bugGeometry('rollball').clone(), this.ball, 0, -0.74, 0); this.ball.scale.setScalar(3.9);
    const inn = this.ball.children[0]; inn.position.set(0, -0.74, 0); this.ball.children[0].updateMatrix();
  }
  _pose(dt, s, n, u, now, to) {
    const G = this.grp, b = this.bug, rolled = this._rolled(s), dead = n === 'dead', back = n === 'dizzy' || dead, w = HOPWARN / (this.rage ? 1.15 : 1);
    this.squash = Math.max(0, (this.squash || 0) - dt * 2.6); to('up', back ? 1 : 0, damp(dt, 14)); to('rear', n === 'squeak' || n === 'rage' ? 1 : 0, damp(dt, 10)); if (rolled !== this.wasRolled) { this.wasRolled = rolled; this.morph = 1; } this.morph = Math.max(0, (this.morph || 0) - dt * 6);
    const q = this.squash * Math.cos(this.squash * 7), wind = n === 'hop' && s.t < w ? 1 : 0; to('crouch', wind, damp(dt, 9)); const sy = 1 - 0.28 * q - 0.24 * this.crouch + Math.sin(now * 2.2) * 0.015 - 0.25 * this.morph, sx = 1 + 0.2 * q + 0.14 * this.crouch + 0.12 * this.morph;
    G.position.copy(b.pos); G.rotation.y = b.yaw; this.spin.scale.set(sx, sy, sx); this.spin.rotation.set(0, dead ? clamp(s.t / 0.5, 0, 1) * 12.566 : 0, 0); this.spin.position.set(0, dead ? Math.sin(clamp(s.t / 0.95, 0, 1) * Math.PI) * 3 : 0, 0);
    this.lift.visible = !rolled; this.ball.visible = rolled; this.ball.rotation.x = -(this.turn || 0); if (n === 'aim') this.ball.position.x = Math.sin(now * 50) * 0.06; else this.ball.position.x = 0;
    this.lift.rotation.set(0.3 * this.rear, 0, Math.PI * this.up + (back ? Math.sin(now * 5.5) * 0.16 : 0)); this.lift.position.y = this.up * 3.55 + this.rear * 0.6;
    if (this.hatT >= 0 && this.hatT < 1.6) { this.hatT += dt; const t = this.hatT, H = this.hatV; this.hat.position.set(H[0] * t * 0.3, 0.6 + (H[1] * t - 13 * t * t) * 0.3, -0.72 + H[2] * t * 0.3); this.hat.rotation.set(t * 7, t * 4, t * 3); this.hat.visible = this.hatT < 1.5; } else if (!this.rage) { this.hatT = -1; this.hat.visible = true; this.hat.position.set(0, 0.6 + 0.02 * Math.sin(now * 3), -0.72); this.hat.rotation.set(-0.12, 0, 0.05 * Math.sin(now * 2)); }
    const A = this.gait.array; this.ph = (this.ph || 0) + dt * (back ? 26 : 5); A[0] = this.ph; A[1] = back ? 1.1 : 0.18; A[2] = 0; this.gait.needsUpdate = true;
  }
}
export const BITS = { queen: CREAM, roly: STEEL };
