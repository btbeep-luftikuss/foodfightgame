// (1.6) The bugs of Save the Cake: how they move, what they do, how they're hit and how they go. (Looks: bug-models.js;
// their map of the counter: bug-field.js; the mode itself: cake.js.) A bug can be hit, frozen, tripped, slowed, burned and
// thrown about by any food, as a Titan can: it has what the foods, the super moves and the bots ask a Titan for.
// Online the host's game moves them (cake.js sends where they are); every game shows a splat the moment its own food lands.
import * as THREE from 'three';
import { rand, clamp, forwardOf, yawOf, angleLerp, groundHeight, resolveHorizontal, sendFirst, hasLineOfSight, G } from './core.js';
import { bugGeometry, bugMaterial, bugTime } from './bug-models.js';

const V = () => new THREE.Vector3();
const _v = V(), _w = V(), _q = V(), _c = V(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _quat = new THREE.Quaternion(), _s = V(), _m = new THREE.Matrix4(), _pv = new THREE.Matrix4(), _fr = new THREE.Frustum(), _ball = new THREE.Sphere();
const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

// hp; speed (m/s); size (times the model); balls: what food can hit, [ahead, up, radius, weak spot?] in model metres;
// step: how fast the legs go; pts: how much it's worth (sprinkles, the Frenzy); worth: how much of a wave it takes up.
export const BUGS = {
  ant: { name: 'Ant', hp: 20, speed: 4.3, size: 1.3, balls: [[0, 0.52, 0.72]], step: 3.1, pts: 1, worth: 1, steals: true, color: '#e2574c', cap: 44, food: 'tomato' },
  fly: { name: 'Fruit fly', hp: 15, speed: 5.6, size: 1.25, balls: [[-0.05, 0.6, 0.74]], step: 0, pts: 1, worth: 1.2, steals: true, air: 2.6, color: '#46b4d8', cap: 18, food: 'blueberry' },
  kernel: { name: 'Popcorn bug', hp: 20, speed: 3.5, size: 1.25, balls: [[0, 0.72, 0.72]], step: 3.4, pts: 1, worth: 1.3, color: '#ffd84a', cap: 18, food: 'pineapple' },
  soldier: { name: 'Fire ant', hp: 55, speed: 5, size: 1.65, balls: [[0, 0.52, 0.72]], step: 3.1, pts: 2, worth: 2, bite: 9, color: '#8b5cf6', cap: 12, food: 'grapes' },
  beetle: { name: 'Cap beetle', hp: 90, speed: 3, size: 1.55, balls: [[-0.1, 0.62, 0.86]], step: 2.6, pts: 3, worth: 3, steals: true, shield: 70, color: '#4fcf7a', cap: 12, food: 'cucumber' },
  spitter: { name: 'Stink bug', hp: 65, speed: 2.9, size: 1.5, balls: [[-0.05, 0.62, 0.8]], step: 2.8, pts: 3, worth: 2.5, spits: true, color: '#b9e04c', cap: 10, food: 'grapes' },
  wasp: { name: 'Wasp', hp: 45, speed: 8, size: 1.45, balls: [[-0.1, 0.72, 0.78]], step: 0, pts: 3, worth: 2.6, air: 5.5, dives: true, color: '#ffd02e', cap: 10, food: 'banana' },
  snail: { name: 'Bun snail', hp: 300, speed: 1.35, size: 1.75, balls: [[-0.42, 1.12, 1.12], [1.06, 1.3, 0.62, true], [0.45, 0.35, 0.6]], step: 0, pts: 8, worth: 7, eats: 6, color: '#f0b765', cap: 6, food: 'cookie' },
  roller: { name: 'Roly-poly', hp: 80, speed: 3.4, size: 1.4, balls: [[0, 0.5, 0.82]], step: 3, pts: 3, worth: 3, rolls: 15, color: '#7f9fe0', cap: 14, food: 'blueberry' },
  gum: { name: 'Gumdrop', hp: 60, speed: 3.1, size: 1.5, balls: [[0, 0.76, 0.8]], step: 3, pts: 2, worth: 3.2, steals: true, color: '#ff9ed2', cap: 12, food: 'watermelon' },
  mini: { name: 'Little gumdrop', hp: 14, speed: 4.7, size: 0.95, balls: [[0, 0.76, 0.86]], step: 3.2, pts: 1, worth: 0.8, steals: true, color: '#fff08a', cap: 34, food: 'pineapple' },
  nurse: { name: 'Nurse', hp: 70, speed: 3.6, size: 1.4, balls: [[0, 0.6, 0.82]], step: 2.8, pts: 4, worth: 3, steals: true, heals: 0.22, color: '#ff9db4', cap: 8, food: 'watermelon' },
  egg: { name: 'Egg', hp: 30, speed: 0, size: 1.5, balls: [[0, 0.65, 0.68]], step: 0, pts: 1, worth: 0, still: 6.5, color: '#fff7e6', cap: 24, food: 'cheese' },
  gold: { name: 'Golden bug', hp: 60, speed: 7.2, size: 1.35, balls: [[0, 0.66, 0.82]], step: 2.9, pts: 6, worth: 0, runs: true, color: '#ffd447', cap: 3, food: 'cookie' },
};
export const BUG_KINDS = Object.keys(BUGS);
const CONFETTI = ['#ff5fa8', '#ffd447', '#5fd0ff', '#7ee08a', '#ffffff', '#ff8a3c'].map((c) => new THREE.Color(c));
const GOO = ['#b9e04c', '#8fc93a', '#d9f07c'].map((c) => new THREE.Color(c)), POPS = ['#fff8e6', '#ffe9b0', '#ffffff'].map((c) => new THREE.Color(c)), GOLD = ['#ffd447', '#fff0a0', '#ffb627'].map((c) => new THREE.Color(c));
const WHITE = [1.7, 1.7, 1.7], ICE = [0.62, 0.88, 1.15], HOT = [1.5, 0.62, 0.16], JUICE = [0.62, 0.25, 0.85];
export const HEAL_R = 8; // m: how far a nurse's care reaches
export const SPIT = { fly: 1.5, r: 2.7, dmg: 14, puddle: 5 }; // seconds in the air, how far it splashes (m), what it does, how long it stays sticky (s)
const TINT = new Map();
const lin = (hex) => { let c = TINT.get(hex); if (!c) TINT.set(hex, c = new THREE.Color(hex)); return c; };

export class Bug {
  constructor(game, id, kind, x, y, z) {
    const K = BUGS[kind] || kind; // (the big one brings its own: mouse.js)
    this.game = game; this.id = id; this.kind = BUGS[kind] ? kind : 'mouse'; this.K = K; this.name = K.name; this.color = K.color;
    this.isBug = true; this.isBot = true; this.isRemote = false; this.alive = true; this.team = -1;
    this.pos = new THREE.Vector3(x, y, z); this.vel = V(); this.ext = V(); this.extVel = V();
    this.yaw = 0; this.pitch = 0; this.roll = 0; this.onGround = true; this.size = K.size; this.h = 1.1 * K.size;
    this.maxHp = this.hp = K.hp; this.glaze = 0; this.shieldUp = false; this.shieldHp = 0; this.cap = K.shield || 0; this.capMax = this.cap;
    this.state = 'climb'; this.t = 0; this.age = 0; this.born = game.time; this.slice = -1; this.phase = rand(0, 6); this.gait = 0;
    this.frozenUntil = this.trippedUntil = this.rootedUntil = this.stunUntil = this.juicedUntil = this.burnUntil = this.wetUntil = this.spawnShieldUntil = 0;
    this.burnBy = null; this.burnFood = null; this.sticky = []; this.hitLog = []; this.ccLog = []; this.comboAt = -99; this.launchedAt = this.launchedUntil = -99; this.launchedFood = null;
    this.noiseAt = -99; this.squashAt = this.actionAt = this.foeAt = this.lastHitAt = -99; this.lastHitBy = null; this.lastHitFood = null; this.torchAcc = 0; this.dripAt = 0;
    this.dashT = 0; this.airJumps = 0; this.lastDodgeAt = -99; this.panUntil = 0; this.utensil = null; this.utensils = []; this.inv = []; this.sel = 0; this.stamina = 0; this.kills = 0; this.placement = null;
    this.aimDir = new THREE.Vector3(0, 0, -1); this.root = { visible: true, position: this.pos }; // (what looks at a Titan's body finds something)
    this.champ = false; this.spin = 0; this.touched = null;
    this.flash = 0; this.squash = 0; this.lean = rand(-1, 1); this.at = 0; this.burnAcc = 0; this.hurtAt = -99; this.door = null; this.goal = V(); this.wait = 0; this.side = Math.random() < 0.5 ? -1 : 1; this.net = null;
  }
  // ---- what foods and super moves ask of it
  center(out = V()) { return out.set(this.pos.x, this.pos.y + this.K.balls[0][1] * this.size, this.pos.z); }
  headPos(out = V()) { return this.center(out); }
  handPos(out = V()) { return this.center(out); }
  isFrozen() { return this.game.time < this.frozenUntil; }
  isTripped() { return this.game.time < this.trippedUntil; }
  isRooted() { return this.game.time < this.rootedUntil; }
  isWet() { return this.game.time < this.wetUntil; }
  isBurning() { return this.game.time < this.burnUntil; }
  canControl() { const t = this.game.time; return this.alive && t >= this.frozenUntil && t >= this.trippedUntil && t >= this.stunUntil; }
  rolled() { return this.state === 'curl' || this.state === 'roll'; } // (food bounces off)
  get tiny() { return this.K.worth < 2 && !this.champ; } // (one good hit does it, as long as they aren't too tough: cake.js)
  held() { const t = this.game.time; return t < this.frozenUntil || t < this.trippedUntil || t < this.rootedUntil || t < this.stunUntil; }
  selected() { return null; }
  selectedFood() { return null; }
  heavy() { return false; }
  slowAmount() { const t = this.game.time; let s = 0; for (const e of this.sticky) if (e.until > t) s += e.amt; return Math.min(0.6, s); }
  statusList() { return []; }
  // Whose food is at it right now? (online: someone else's only looks the part here: their own game says what it does)
  _theirs() { const g = this.game; return g.online && !g.arena.cake.applying && !!g.hitBy && !g.hitBy.isBug && !g.authFor(g.hitBy); }
  addSticky(amt, dur) { if (this._theirs()) return; this._tell('s', amt, dur); if (this.isWet()) return; if (this.sticky.length > 6) this.sticky.shift(); this.sticky.push({ amt: amt * (0.4 + 0.6 * this.game.arena.cake.steady), until: this.game.time + dur }); }
  juice(dur) { if (this._theirs()) return; this._tell('j', dur); this.juicedUntil = Math.max(this.juicedUntil, this.game.time + dur); }
  setWet(dur) { if (this._theirs()) return; this._tell('w', dur); this.wetUntil = this.game.time + dur; this.burnUntil = 0; this.sticky.length = 0; }
  burn(dur, by = null, food = null) { if (this._theirs()) return; this._tell('b', dur, food); if (this.isWet()) return; if (by) { this.burnBy = by; this.burnFood = food || 'chili'; } this.burnUntil = Math.max(this.burnUntil, this.game.time + dur); }
  applyHardCC(kind, dur) {
    if (!this.alive || this._theirs()) return false;
    if (this.boss) return this.boss.cc(kind, dur); // (the big one: a moment slower, no more)
    this._tell('c', kind, dur);
    const t = this.game.time; this.ccLog = this.ccLog.filter((e) => t - e < 5); if (this.ccLog.length >= 3) return false; this.ccLog.push(t);
    const k = kind === 'frozen' ? 'frozenUntil' : kind === 'tripped' ? 'trippedUntil' : kind === 'rooted' ? 'rootedUntil' : 'stunUntil';
    this[k] = Math.max(this[k], t + dur * 1.25 * this.game.arena.cake.steady);
    if (kind !== 'rooted') { this.windup = 0; if (this.state === 'aim' || this.state === 'lock' || this.rolled()) this._to('walk'); }
    return true;
  }
  trip() { if (!this.applyHardCC('tripped', 1.6)) return false; this.knock(_v.set(rand(-2, 2), 5, rand(-2, 2))); return true; }
  knock(v) {
    if (!this.alive || this.boss || this._theirs()) return;
    this._tell('k', v.x, v.y, v.z);
    if (this.K.still) return;
    const k = (this.K.worth >= 5 ? 0.22 : this.champ ? 0.35 : this.K.worth >= 2 ? 0.7 : 1.05) * this.game.arena.cake.steady; // (the later the wave, the better they keep their feet)
    this.ext.x += v.x * k; this.ext.z += v.z * k; this.ext.y = Math.max(this.ext.y, v.y * k * (this.K.air ? 0.4 : 1));
    if (this.ext.y > 2.2 && !this.K.air) { this.onGround = false; this.flip = this.ext.y > 6; }
  }
  takeDamage(n) { this.hp -= n; return n; }
  heal() {} snack() {} speedBoost() {} bodySplat() {} startUlt() {} give() { return false; } select() {} consume() {}
  flinch() { this.squash = 1; }
  _refreshHeld() {}
  _to(state) { this.state = state; this.t = 0; }
  // (online, not the host: what my food did to it, for the host's game)
  _tell(...m) { const C = this.game.arena.cake; if (!C.host && !C.applying && !this.boss) C.tell(this, m); }
}

export class Swarm {
  constructor(cake) {
    this.cake = cake; this.game = cake.game;
    this.list = []; this.byId = new Map(); this.dead = []; this.spits = []; this.nextId = 1; this.meshes = null; this.lines = 0;
  }
  // The shapes, on the graphics card once the mode is played the first time.
  build() {
    if (this.meshes) return;
    const scene = this.game.scene; this.meshes = {};
    const make = (id, geo, cap) => {
      const im = new THREE.InstancedMesh(geo, bugMaterial(), cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.visible = false;
      const gait = im.userData.gait = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3), tint = im.userData.tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      gait.setUsage(THREE.DynamicDrawUsage); tint.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iGait', gait); geo.setAttribute('iTint', tint);
      im.userData.max = cap; im.userData.n = 0; scene.add(im); this.meshes[id] = im;
    };
    for (const k of BUG_KINDS) make(k, bugGeometry(k), BUGS[k].cap);
    make('cap', bugGeometry('cap'), 14); make('rollball', bugGeometry('rollball'), 14); make('crown', bugGeometry('crown'), 12);
    // their health, over the tough ones: two flat bars each
    const bar = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false }), 48);
    bar.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(48 * 3), 3); bar.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bar.count = 0; bar.frustumCulled = false; bar.renderOrder = 6; bar.visible = false;
    scene.add(bar); this.bars = bar;
    // where a spit will land: a ring that fills up
    const ring = new THREE.InstancedMesh(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#d8ff5a', transparent: true, opacity: 0.85, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true }), 40);
    const disc = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#a8d82e', transparent: true, opacity: 0.4, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true }), 40);
    const blob = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshStandardMaterial({ color: '#b6e03c', roughness: 0.2, emissive: '#5d8a10', emissiveIntensity: 0.5 }), 20);
    for (const m of [ring, disc, blob]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.visible = false; m.renderOrder = m === blob ? 0 : 5; scene.add(m); }
    this.ring = ring; this.disc = disc; this.blob = blob;
  }
  clear() {
    this.list.length = 0; this.byId.clear(); this.dead.length = 0; this.spits.length = 0;
    if (this.meshes) { for (const m of Object.values(this.meshes)) { m.count = 0; m.visible = false; } for (const m of [this.bars, this.ring, this.disc, this.blob]) { m.count = 0; m.visible = false; } }
  }
  alive() { let n = 0; for (const b of this.list) if (b.alive) n++; return n; }

  // A new one. door: where it comes over the edge; row: its place in a line (they come up one after the other).
  // at: not over the edge but here (out of an egg, a gumdrop); champ: a champion: bigger, much tougher, with a present.
  spawn(kind, door, { id = 0, hp = 1, row = 0, side = 0, speed = 1, size = 1, champ = false, at = null } = {}) {
    const K = BUGS[kind], F = this.cake.field; if (at) door = { x: at.x, y: at.y, z: at.z, nx: 0, nz: 1 };
    const b = new Bug(this.game, id || this.nextId++, kind, door.x, door.y, door.z);
    if (champ) { b.champ = true; hp *= K.worth >= 2 ? 3.2 : 7; size *= 1.42; b.name = `Champion ${K.name.toLowerCase()}`; }
    if (size !== 1) { b.size *= size; b.h *= size; }
    this.nextId = Math.max(this.nextId, b.id + 1);
    b.hp = b.maxHp = Math.round(K.hp * hp); b.pace = speed * (K.steals ? rand(0.94, 1.06) : 1); b.door = door; b.wait = row;
    b.yaw = yawOf(-door.nx, -door.nz);
    const sx = -door.nz * side, sz = door.nx * side;
    if (at) { b._to('walk'); b.wait = 0; } else if (K.air) { b.pos.set(door.x + door.nx * rand(16, 24) + sx * 2, F.top + rand(7, 12), door.z + door.nz * rand(16, 24) + sz * 2); b._to('walk'); }
    else b.pos.set(door.x + door.nx * 1.0 + sx, door.y - 3.4, door.z + door.nz * 1.0 + sz);
    this.list.push(b); this.byId.set(b.id, b);
    return b;
  }

  // ---------------------------------------------------------------- every step
  update(dt) {
    const host = this.cake.host, now = this.game.time;
    bugTime.value = now;
    for (const b of this.list) {
      if (!b.alive) continue;
      b.age += dt; b.t += dt; b.flash = Math.max(0, b.flash - dt * 7); b.squash = Math.max(0, b.squash - dt * 4.5);
      if (b.boss) continue; // (the big one: mouse.js)
      if (host) this._think(b, dt, now); else this._follow(b, dt, now);
      if (now < b.burnUntil) {
        if ((b.burnAcc += dt) > 0.4) { b.burnAcc = 0; const by = b.burnBy; if (host || (by && this.game.authFor(by))) this.cake.hurt(b, this.cake.burnHurt(by), by, b.burnFood || 'chili', { dot: true }); }
        if (Math.random() < dt * 12) this.game.fx.spray('flames', b.center(_v), 1, { speed: 0.6, up: 2.4, colors: FIRE, size: 0.32, life: 0.4, grav: -0.2, grow: -0.6 });
      }
    }
    if (host) this._apart(dt);
    for (let i = this.list.length - 1; i >= 0; i--) if (!this.list[i].alive) { this.byId.delete(this.list[i].id); this.list.splice(i, 1); }
    this._corpses(dt); this._spitStep(dt, now);
  }

  // ---------------------------------------------------------------- what they do (the host's game)
  _think(b, dt, now) {
    const C = this.cake, F = C.field, K = b.K, g = this.game;
    if (b.wait > 0) { b.wait -= dt; return; }
    if (K.still) { b.gait = 0; if (b.age > K.still) C.hatch(b); return; }
    if (K.heals && now > (b.healAt ??= now + 1.6)) { b.healAt = now + 2.4 / C.fury; for (const o of this.list) if (o.alive && o !== b && o.hp < o.maxHp - 1 && !(o.wait > 0) && flat(o.pos, b.pos) < HEAL_R) { C.event('heal', b.id); break; } }
    const stuck = b.held(), slow = 1 - b.slowAmount();
    b.windup = b.state === 'aim' || b.state === 'lock' ? 1 : 0;
    // up over the edge
    if (b.state === 'climb') {
      if (!stuck) b.pos.y += dt * 4.6 * slow; b.gait = 1; b.phase += dt * 13;
      b.pitch = 1.25;
      if (b.pos.y >= b.door.y - 0.5) { b._to('mount'); b.goal.copy(b.pos); }
      return;
    }
    if (b.state === 'mount') { // (and over it, with a little hop)
      const u = Math.min(1, b.t / 0.26), D = b.door, sx = (b.goal.x - D.x - D.nx * 1.0), sz = (b.goal.z - D.z - D.nz * 1.0); let x = D.x + sx + D.nx * (1 - 1.7 * u), z = D.z + sz + D.nz * (1 - 1.7 * u);
      if (u >= 1 && !F.ok(F.cell(x, z))) { x = D.x; z = D.z; }
      b.pos.set(x, b.goal.y + (D.y - b.goal.y) * u + Math.sin(u * Math.PI) * 0.7, z); b.pitch = 1.25 * (1 - u); b.gait = 1; b.phase += dt * 13;
      if (u >= 1) { b.pos.y = D.y; b.vel.set(-D.nx * 3, 0, -D.nz * 3); b._to('walk'); g.fx.burst('dust', b.pos, 0.35); }
      return;
    }
    if (b.extVel.x || b.extVel.z) { this._shift(b, b.extVel.x * dt * 1.6, b.extVel.z * dt * 1.6); b.extVel.set(0, 0, 0); } // (a storm drags it along)
    b.pitch = Math.max(0, b.pitch - dt * 6);
    if (!b.onGround && !K.air) { this._flung(b, dt); return; }
    if (K.air) { this._fly(b, dt, now, stuck, slow); return; }
    if (K.rolls && this._roll(b, dt, now, stuck, slow)) return;
    // where to
    let sp = K.speed * b.pace * slow * C.pace, tx = b.pos.x, tz = b.pos.z, face = null;
    const at = b.state;
    if (at === 'grab') { // teeth in the cake
      sp = 0; face = C.pos; b.gait = 0.5; b.phase += dt * 20;
      if (!stuck && b.t > 0.6) { if (!C.take(b)) b._to('walk'); else b._to('carry'); }
    } else if (at === 'eat') { sp = 0; face = C.pos; b.phase += dt * 3; if (!C.homeCount()) b._to('walk'); else if (!stuck && (b.wait2 = (b.wait2 ?? K.eats * 0.5) - dt) <= 0) { b.wait2 = K.eats; C.eaten(b); } }
    else if (at === 'aim') { sp = 0; const t = b.mark; if (t) face = t.pos; if (!stuck && b.t > 0.95) { this._spit(b); b._to('walk'); b.rest = now + rand(3, 4.2) / C.fury; } }
    else if (at === 'bite') { sp = 0; const t = b.mark; if (t) face = t.pos; if (!stuck && b.t > 0.38) { b._to('walk'); b.rest = now + rand(1, 1.5) / C.fury; if (t && C.canHit(t) && flat(t.pos, b.pos) < 2.7 && Math.abs(t.pos.y - b.pos.y) < 1.8) C.sting(t, K.bite, b); b.ext.addScaledVector(forwardOf(b.yaw, _v), 5); } }
    else if (at === 'carry') { sp *= (C.crew > 1 ? 0.6 : 0.5) * C.carry(); // (a lone Titan needs a moment more)
      if (!F.ahead(F.toEdge, b.pos.x, b.pos.z, 2, _v)) return; tx = _v.x; tz = _v.z; if (F.dEdge[F.near(b.pos.x, b.pos.z)] < 0.9) { b._to('off'); } }
    else if (at === 'off') { // over the edge with it
      sp = K.speed; const c = F.near(b.pos.x, b.pos.z); let nx = b.pos.x - F.cx, nz = b.pos.z - F.cz; for (let k = 0; k < 4; k++) { const n = F._nb(c, k); if (n >= 0 && F.off(n)) { nx = F.x(n) - b.pos.x; nz = F.z(n) - b.pos.z; break; } }
      const l = Math.hypot(nx, nz) || 1; tx = b.pos.x + nx / l * 3; tz = b.pos.z + nz / l * 3;
    } else if (K.runs) { // the golden one: round the cake and away
      if (b.age > 15 || b.gone) { if (F.ahead(F.toEdge, b.pos.x, b.pos.z, 2, _v)) { tx = _v.x; tz = _v.z; } if (F.dEdge[F.near(b.pos.x, b.pos.z)] < 0.9) { C.escaped(b); return; } }
      else { const a = Math.atan2(b.pos.z - F.cz, b.pos.x - F.cx) + b.side * 0.55, r = 15 + 4 * Math.sin(b.age * 1.3 + b.id); let c = F.near(F.cx + Math.cos(a) * r, F.cz + Math.sin(a) * r); const f = F.flow(b.id, F.x(c), F.z(c), now); if (f && F.ahead(f, b.pos.x, b.pos.z, 2, _v)) { tx = _v.x; tz = _v.z; } }
      if (Math.random() < dt * 7) g.fx.spray('blobs', b.center(_v), 1, { speed: 1, up: 1.5, colors: GOLD, size: 0.09, life: 0.7 });
    } else if (K.bite || K.spits) { // after a Titan
      const t = this._prey(b, K.spits ? 60 : 45, now);
      if (!t) { sp *= 0.6; if (F.ahead(F.toCake, b.pos.x, b.pos.z, 3, _v) && flat(b.pos, C.pos) > 9) { tx = _v.x; tz = _v.z; } else sp = 0; }
      else {
        const d = flat(t.pos, b.pos);
        if (K.spits && d < 19 && now > (b.rest || 0) && b.age > 2.5) { b.mark = t; b._to('aim'); sp = 0; }
        else if (K.bite && d < 2.1 && now > (b.rest || 0) && Math.abs(t.pos.y - b.pos.y) < 1.8) { b.mark = t; b._to('bite'); sp = 0; }
        else if (K.spits && d < 14) { sp = d < 7 ? sp * 0.8 : 0; tx = b.pos.x * 2 - t.pos.x; tz = b.pos.z * 2 - t.pos.z; face = t.pos; }
        else if (F.clear(b.pos.x, b.pos.z, t.pos.x, t.pos.z)) { tx = t.pos.x; tz = t.pos.z; if (K.bite && d < 1.6) sp = 0; }
        else { const f = F.flow(t, t.pos.x, t.pos.z, now); if (f && F.ahead(f, b.pos.x, b.pos.z, 3, _v)) { tx = _v.x; tz = _v.z; } }
      }
    } else { // to the cake (or a slice someone dropped)
      const loose = K.steals ? C.loose(b, 11) : null, d = flat(b.pos, C.pos);
      if (loose) { tx = loose.pos.x; tz = loose.pos.z; if (Math.hypot(tx - b.pos.x, tz - b.pos.z) < 1.3 && !stuck) { C.pickUp(b, loose); b._to('carry'); } }
      else if (d < F.hole + 0.75 * b.size + 0.35) {
        if (K.steals && C.homeCount()) { b._to('grab'); }
        else if (b.kind === 'kernel' && !stuck) { C.popAtCake(b); return; }
        else if (K.eats) b._to('eat');
        else { const a = Math.atan2(b.pos.z - F.cz, b.pos.x - F.cx) + b.side * 0.4; tx = F.cx + Math.cos(a) * (F.hole + 2); tz = F.cz + Math.sin(a) * (F.hole + 2); sp *= 0.6; }
      } else if (F.ahead(F.toCake, b.pos.x, b.pos.z, 3, _v)) { tx = _v.x; tz = _v.z; if (d < F.hole + 5) { tx = F.cx; tz = F.cz; } }
    }
    if (!stuck && now > (b.feetAt || 0)) { // what it walks on: a sticky patch slows it, ice and peels' slick take its feet away (not its own kind's slime)
      b.feetAt = now + 0.2; const S = g.surface.query(b.pos.x, b.pos.y, b.pos.z, now);
      if (S && !S.map && S.owner && !S.owner.isBug) { if (S.state === 'sticky') b.addSticky(clamp(S.slow || 0.35, 0.2, 0.5), 0.3); else if (K.worth < 5 && now > (b.slipAt || 0) && Math.hypot(b.vel.x, b.vel.z) > 2) { b.slipAt = now + 3; b.trip(); } }
    }
    if (stuck) sp = 0;
    this._walk(b, tx, tz, sp, face, dt);
    if (K.eats && b.gait > 0.2 && now > (b.slime || 0)) { b.slime = now + 0.9; C.slime(b.pos); }
  }
  // The roly-poly: near enough, and nothing in between, it rolls up, spins on the spot, and rushes straight at a Titan or
  // the cake. Afterwards it lies on its back for a moment. (true: that's all it does now)
  _roll(b, dt, now, stuck, slow) {
    const C = this.cake, F = C.field, K = b.K, g = this.game;
    if (b.state === 'curl') {
      b.vel.set(0, 0, 0); b.spin += dt * (6 + 22 * b.t); b.yaw = angleLerp(b.yaw, yawOf(b.goal.x - b.pos.x, b.goal.z - b.pos.z), 1 - Math.exp(-dt * 12));
      if (Math.random() < dt * 14) g.fx.burst('dust', b.pos, 0.35);
      if (b.t > 0.8) { const dx = b.goal.x - b.pos.x, dz = b.goal.z - b.pos.z, l = Math.hypot(dx, dz) || 1; b.vel.set(dx / l, 0, dz / l); b.touched = new Set(); b._to('roll'); C.event('roll', b.id); }
      return true;
    }
    if (b.state === 'roll') {
      const v = K.rolls * Math.min(1.3, C.pace) * b.pace * (0.6 + 0.4 * slow), l = Math.hypot(b.vel.x, b.vel.z) || 1, ux = b.vel.x / l, uz = b.vel.z / l, x = b.pos.x + ux * v * dt, z = b.pos.z + uz * v * dt, c = F.cell(x + ux * 0.6, z + uz * 0.6);
      b.vel.set(ux * v, 0, uz * v); b.spin += v * dt / (0.74 * b.size); let end = b.t > 1.75;
      if (Math.hypot(x - F.cx, z - F.cz) < F.hole + 0.7 * b.size) { C.bump(b); end = true; } // (into the cake: a slice jumps out)
      else if (!F.ok(c) || Math.abs(F.h[c] - b.pos.y) > 1.2) end = true;
      else { b.pos.x = x; b.pos.z = z; b.pos.y += clamp(F.h[c] - b.pos.y, -dt * 12, dt * 12); b.yaw = yawOf(ux, uz); }
      for (const a of g.actors) if (C.canHit(a) && !b.touched.has(a) && flat(a.pos, b.pos) < 0.45 + 0.8 * b.size && Math.abs(a.pos.y - b.pos.y) < 1.7) { b.touched.add(a); C.sting(a, 15, b, 12); }
      if (Math.random() < dt * 16) g.fx.burst('dust', b.pos, 0.4);
      if (end) { b._to('walk'); b.vel.set(-ux * 2, 0, -uz * 2); b.trippedUntil = now + 2; b.rest = now + 2 + rand(1.6, 3) / C.fury; b.squash = 1; C.event('flop', b.id); }
      return true;
    }
    if (stuck || now < (b.rest ??= now + rand(0.4, 1.4)) || b.age < 1) return false;
    const t = Math.random() < 0.6 ? this._prey(b, 21, now) : null, to = t ? t.pos : flat(b.pos, C.pos) < 24 && C.homeCount() ? C.pos : null;
    if (!to) { b.rest = now + 0.4; return false; }
    const d = flat(to, b.pos), far = t ? 0 : F.hole + 1.6, k = Math.max(0, d - far) / (d || 1);
    if (d < 5 + far || !F.clear(b.pos.x, b.pos.z, b.pos.x + (to.x - b.pos.x) * k, b.pos.z + (to.z - b.pos.z) * k)) { b.rest = now + 0.35; return false; }
    b.goal.copy(to); if (t) b.goal.addScaledVector(t.vel, 0.5); b._to('curl'); C.event('curl', b.id);
    return true;
  }
  // The nearest Titan it can go for (it stays on one for a while).
  _prey(b, range, now) {
    if (b.prey && now < b.preyT && this.cake.canHit(b.prey)) return b.prey;
    let best = null, bd = range; for (const a of this.game.actors) if (this.cake.canHit(a)) { const d = flat(a.pos, b.pos) + (a === b.prey ? -4 : 0); if (d < bd) { bd = d; best = a; } }
    b.prey = best; b.preyT = now + rand(1.5, 2.5); return best;
  }
  _walk(b, tx, tz, sp, face, dt) {
    const F = this.cake.field; let dx = tx - b.pos.x, dz = tz - b.pos.z; const l = Math.hypot(dx, dz);
    if (l > 0.05) { dx /= l; dz /= l; } else sp = 0;
    const k = 1 - Math.exp(-dt * 7); b.vel.x += (dx * sp - b.vel.x) * k; b.vel.z += (dz * sp - b.vel.z) * k; b.vel.y = 0;
    const f = Math.exp(-dt * 5); b.ext.x *= f; b.ext.z *= f; b.ext.y = 0;
    const mx = (b.vel.x + b.ext.x) * dt, mz = (b.vel.z + b.ext.z) * dt;
    this._shift(b, mx, mz);
    const c = F.cell(b.pos.x, b.pos.z);
    if (F.ok(c)) { const h = F.h[c]; b.pos.y += clamp(h - b.pos.y, -dt * 9, dt * 7); } else if (F.off(c)) { this._over(b); return; }
    const v = Math.hypot(b.vel.x, b.vel.z);
    if (face) b.yaw = angleLerp(b.yaw, yawOf(face.x - b.pos.x, face.z - b.pos.z), 1 - Math.exp(-dt * 9)); else if (v > 0.4) b.yaw = angleLerp(b.yaw, yawOf(b.vel.x, b.vel.z), 1 - Math.exp(-dt * 8));
    b.gait = clamp(v / 2.2, 0, 1); b.phase += v * dt * b.K.step / b.size * 1.6;
  }
  // Move it, along whatever is in the way. Over the edge only if it was thrown there (or means to go).
  _shift(b, mx, mz) {
    const F = this.cake.field, x = b.pos.x + mx, z = b.pos.z + mz, thrown = b.state === 'off' || Math.hypot(b.ext.x, b.ext.z) > 5;
    const free = (X, Z) => { const c = F.cell(X, Z); return F.ok(c) || (F.off(c) && thrown); };
    if (free(x, z)) { b.pos.x = x; b.pos.z = z; } else if (free(x, b.pos.z)) { b.pos.x = x; b.ext.z *= -0.4; } else if (free(b.pos.x, z)) { b.pos.z = z; b.ext.x *= -0.4; } else { b.ext.x *= -0.4; b.ext.z *= -0.4; if (!F.ok(F.cell(b.pos.x, b.pos.z))) { const n = F.near(b.pos.x, b.pos.z); if (n >= 0) { b.pos.x += (F.x(n) - b.pos.x) * 0.2; b.pos.z += (F.z(n) - b.pos.z) * 0.2; } } }
    const d = Math.hypot(b.pos.x - F.cx, b.pos.z - F.cz), r = F.hole + 0.3; if (d < r) { b.pos.x = F.cx + (b.pos.x - F.cx) / (d || 1) * r; b.pos.z = F.cz + (b.pos.z - F.cz) / (d || 1) * r; } // (not into the cake)
  }
  // Thrown through the air: it lands on its back, legs going, unless it was only a hop.
  _flung(b, dt) {
    const F = this.cake.field;
    b.ext.y -= G * dt; b.pos.y += b.ext.y * dt; this._shift(b, b.ext.x * dt, b.ext.z * dt);
    b.roll += b.side * dt * 9 * (b.flip ? 1 : 0.3); b.gait = 1; b.phase += dt * 26;
    const c = F.cell(b.pos.x, b.pos.z);
    if (F.off(c)) { if (b.pos.y < F.top - 5) this._over(b); return; }
    if (F.ok(c) && b.pos.y <= F.h[c] && b.ext.y < 0) {
      b.pos.y = F.h[c]; b.onGround = true; b.squash = 1; b.ext.x *= 0.35; b.ext.z *= 0.35;
      if (b.flip) b.trippedUntil = Math.max(b.trippedUntil, this.game.time + 1.1); b.flip = false; b.ext.y = 0; b.roll = 0;
      this.game.fx.burst('dust', b.pos, 0.4);
    }
  }
  _over(b) { if (b.state === 'off') this.cake.escaped(b); else this.cake.fell(b); }
  _fly(b, dt, now, stuck, slow) {
    const C = this.cake, F = C.field, K = b.K, g = this.game;
    let sp = K.speed * b.pace * slow * C.pace, tx = C.pos.x, tz = C.pos.z, ty, face = null;
    const roof = Math.max(F.roof(b.pos.x, b.pos.z), F.roof(b.pos.x + b.vel.x * 0.5, b.pos.z + b.vel.z * 0.5));
    ty = roof + K.air + Math.sin(b.age * 2.1 + b.id) * 0.5;
    if (b.state === 'down') { // a wasp with its sting in the counter
      b.pitch = -1.0; b.gait = 1; b.phase += dt * 30; if (b.t > 2 && !stuck) { b._to('walk'); b.rest = now + rand(2, 3.4) / C.fury; b.ext.y = 6; } return;
    }
    if (b.state === 'dive') {
      const v = 25 * dt, d = b.pos.distanceTo(b.goal);
      if (d > v) b.pos.addScaledVector(_v.subVectors(b.goal, b.pos).normalize(), v); else b.pos.copy(b.goal);
      b.pitch = -1.0;
      for (const a of g.actors) if (C.canHit(a) && a.center(_w).distanceTo(b.center(_c)) < 1.75) { C.sting(a, 24, b, 9); b._to('walk'); b.rest = now + rand(3, 4.5) / C.fury; b.ext.y = 9; return; }
      if (d <= v) { b._to('down'); g.fx.burst('dust', b.pos, 0.8); g.sfx.play('thud', b.pos, 0.8); }
      return;
    }
    if (stuck && now < b.frozenUntil) { // ice falls
      const h = F.h[F.near(b.pos.x, b.pos.z)] ?? F.top; b.ext.y -= G * dt; b.pos.y = Math.max(h + 0.05, b.pos.y + b.ext.y * dt); if (b.pos.y <= h + 0.06) b.ext.y = 0; return;
    }
    if (K.dives) {
      const t = this._prey(b, 70, now);
      if (b.state === 'lock') { sp = 0; face = b.goal; ty = b.pos.y; if (b.t > 0.75) { b._to('dive'); C.event('wasp', b.id); } }
      else if (t) {
        const a = Math.atan2(b.pos.z - t.pos.z, b.pos.x - t.pos.x) + b.side * 0.5; tx = t.pos.x + Math.cos(a) * 9; tz = t.pos.z + Math.sin(a) * 9; face = t.pos;
        if (now > (b.rest ??= now + rand(2.5, 4)) && flat(b.pos, t.pos) < 14 && b.pos.y > t.pos.y + 3 && hasLineOfSight(b.center(_c), t.center(_w))) {
          b._to('lock'); b.goal.copy(t.pos).addScaledVector(t.vel, 0.45); const c = F.near(b.goal.x, b.goal.z); b.goal.y = c >= 0 && Math.abs(F.h[c] - t.pos.y) < 3 ? F.h[c] : t.pos.y; C.event('lock', b.id, b.goal.x, b.goal.y, b.goal.z);
        }
      } else sp *= 0.5;
    } else if (b.state === 'grab') { sp = 0; ty = C.pos.y + 2; face = C.pos; if (b.t > 0.7 && !stuck) b._to(C.take(b) ? 'carry' : 'walk'); }
    else if (b.state === 'carry') {
      sp *= (C.crew > 1 ? 0.66 : 0.55) * C.carry(); tx = b.pos.x * 2 - C.pos.x; tz = b.pos.z * 2 - C.pos.z; ty = roof + 3.4;
      if (F.off(F.cell(b.pos.x, b.pos.z)) && Math.max(Math.abs(b.pos.x - F.cx) / (F.nx / 2), Math.abs(b.pos.z - F.cz) / (F.nz / 2)) > 0.96) { C.escaped(b); return; }
    } else {
      const loose = C.loose(b, 9), d = Math.hypot(b.pos.x - C.pos.x, b.pos.z - C.pos.z);
      if (loose) { tx = loose.pos.x; tz = loose.pos.z; ty = loose.pos.y + 0.6; if (Math.hypot(tx - b.pos.x, tz - b.pos.z) < 1.4 && b.pos.y - loose.pos.y < 2) { C.pickUp(b, loose); b._to('carry'); } }
      else if (d < F.hole + 2.6) { ty = C.pos.y + 1.8; sp *= 0.7; if (d < F.hole + 1.4) { if (C.homeCount()) b._to('grab'); else { const a = Math.atan2(b.pos.z - F.cz, b.pos.x - F.cx) + b.side * 0.6; tx = F.cx + Math.cos(a) * (F.hole + 3); tz = F.cz + Math.sin(a) * (F.hole + 3); } } }
    }
    if (stuck) sp = 0;
    let dx = tx - b.pos.x, dz = tz - b.pos.z; const l = Math.hypot(dx, dz); if (l > 0.1) { dx /= l; dz /= l; } else sp = 0;
    const weave = K.dives ? 0 : Math.sin(b.age * 3.2 + b.id * 1.7) * 0.45, k = 1 - Math.exp(-dt * 4);
    b.vel.x += ((dx - dz * weave) * sp - b.vel.x) * k; b.vel.z += ((dz + dx * weave) * sp - b.vel.z) * k;
    const f = Math.exp(-dt * 3); b.ext.x *= f; b.ext.z *= f; b.ext.y *= f;
    b.pos.x += (b.vel.x + b.ext.x) * dt; b.pos.z += (b.vel.z + b.ext.z) * dt; b.pos.y += clamp((ty - b.pos.y) * 2.6, -7, 7) * dt + b.ext.y * dt;
    _q.copy(b.pos); if (resolveHorizontal(_q, 0.7, 1.2, 0.2)) { b.pos.x = _q.x; b.pos.z = _q.z; }
    if (face) b.yaw = angleLerp(b.yaw, yawOf(face.x - b.pos.x, face.z - b.pos.z), 1 - Math.exp(-dt * 8)); else if (Math.hypot(b.vel.x, b.vel.z) > 0.5) b.yaw = angleLerp(b.yaw, yawOf(b.vel.x, b.vel.z), 1 - Math.exp(-dt * 7));
    b.gait = 0.25; b.phase += dt * 5; b.pitch = b.state === 'lock' ? -0.5 : clamp(-Math.hypot(b.vel.x, b.vel.z) * 0.03, -0.3, 0);
  }
  // They keep out of each other's way.
  _apart(dt) {
    const L = this.list, F = this.cake.field, now = this.game.time;
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (!a.alive || a.wait > 0 || a.state === 'climb' || a.boss) continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]; if (!b.alive || b.wait > 0 || b.state === 'climb' || b.boss || !a.K.air !== !b.K.air) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, r = (a.size + b.size) * 0.62, d2 = dx * dx + dz * dz; if (d2 > r * r || Math.abs(a.pos.y - b.pos.y) > 2) continue;
        if (now < a.burnUntil !== now < b.burnUntil) { const h = now < a.burnUntil ? a : b, c = h === a ? b : a; if (Math.random() < dt * 5) c.burn(2.2, h.burnBy, h.burnFood); } // (fire jumps over)
        const d = Math.sqrt(d2) || 0.01, p = (r - d) * Math.min(1, dt * 6), wa = b.K.worth / (a.K.worth + b.K.worth + 0.01), x = dx / d * p, z = dz / d * p;
        if (F.ok(F.cell(a.pos.x - x * wa, a.pos.z - z * wa))) { a.pos.x -= x * wa; a.pos.z -= z * wa; }
        if (F.ok(F.cell(b.pos.x + x * (1 - wa), b.pos.z + z * (1 - wa)))) { b.pos.x += x * (1 - wa); b.pos.z += z * (1 - wa); }
      }
    }
  }
  // (online, not the host) Where the host says it is, smoothly.
  _follow(b, dt, now) {
    const N = b.net; if (!N) return;
    const age = now - N.at, k = 1 - Math.exp(-dt * 10);
    const x = N.x + N.vx * Math.min(age, 0.25), y = N.y, z = N.z + N.vz * Math.min(age, 0.25);
    if (Math.abs(x - b.pos.x) + Math.abs(z - b.pos.z) > 8) b.pos.set(x, y, z);
    b.pos.x += (x - b.pos.x) * k; b.pos.y += (y - b.pos.y) * k; b.pos.z += (z - b.pos.z) * k;
    b.vel.set(N.vx, 0, N.vz); b.yaw = angleLerp(b.yaw, N.yaw, k);
    const v = Math.hypot(N.vx, N.vz), up = b.state === 'climb';
    b.windup = b.state === 'aim' || b.state === 'lock' ? 1 : 0; if (b.state === 'curl') b.spin += dt * (6 + 22 * b.t); else if (b.state === 'roll') b.spin += v * dt / (0.74 * b.size); // (1.6.1)
    b.gait = up ? 1 : b.K.air ? 0.25 : clamp(v / 2.2, 0, 1); b.phase += (up ? 13 : b.K.air ? 5 : v * b.K.step / b.size * 1.6) * dt;
    b.pitch = up ? 1.25 : b.state === 'dive' || b.state === 'down' ? -1 : b.state === 'lock' ? -0.5 : Math.max(0, b.pitch - dt * 6);
  }

  // ---------------------------------------------------------------- the stink bug's spit
  _spit(b) {
    const C = this.cake, t = b.mark; if (!t || !C.canHit(t)) return;
    const lead = 0.55; _w.copy(t.pos); _w.x += t.vel.x * lead; _w.z += t.vel.z * lead;
    const c = C.field.near(_w.x, _w.z), y = c >= 0 && Math.abs(C.field.h[c] - t.pos.y) < 3 ? C.field.h[c] : groundHeight(_w.x, _w.z, t.pos.y + 1);
    C.event('spit', b.id, b.pos.x, b.pos.y + 0.75 * b.size, b.pos.z, _w.x, y, _w.z);
  }
  addSpit(x, y, z, tx, ty, tz, by) {
    if (this.spits.length >= 20) this.spits.shift();
    this.spits.push({ p: new THREE.Vector3(x, y, z), from: new THREE.Vector3(x, y, z), to: new THREE.Vector3(tx, ty, tz), t: 0, by, done: 0 });
    this.game.sfx.play('spit', this.spits[this.spits.length - 1].p, 0.9);
  }
  _spitStep(dt) {
    const g = this.game, C = this.cake;
    for (let i = this.spits.length - 1; i >= 0; i--) {
      const s = this.spits[i]; s.t += dt; const u = Math.min(1, s.t / SPIT.fly);
      if (s.done) { if ((s.done += dt) > 0.3) this.spits.splice(i, 1); continue; }
      s.p.lerpVectors(s.from, s.to, u); s.p.y += 4 * u * (1 - u) * Math.max(4, flat(s.from, s.to) * 0.42);
      if (Math.random() < dt * 22) g.fx.spray('blobs', s.p, 1, { speed: 0.6, up: 0.4, colors: GOO, size: 0.14, life: 0.5 });
      if (u < 1) continue;
      s.done = 0.001; g.fx.crown(s.to, GOO, 16, { speed: 6, up: 4.5, size: 0.17 }); g.world.paintSplat(s.to.x, s.to.y, s.to.z, SPIT.r * 0.8, 'jelly'); g.sfx.play('splat:grapes', s.to, 0.9);
      g.surface.stamp(s.to.x, s.to.y, s.to.z, SPIT.r * 0.85, 'sticky', SPIT.puddle, g.time, { slow: 0.3 });
      for (const a of g.actors) if (C.canHit(a) && g.authFor(a) && Math.hypot(a.pos.x - s.to.x, a.pos.z - s.to.z) < SPIT.r && Math.abs(a.pos.y - s.to.y) < 2) C.sting(a, SPIT.dmg, s.by || { pos: s.from, name: 'Stink bug', isBug: true }, 3);
    }
  }

  // ---------------------------------------------------------------- being hit
  // Does a food on its way from p0 to p1 (radius rad) touch it? The nearest ball it hits, or null. (a little generous)
  touch(b, p0, p1, rad) {
    const dy0 = Math.min(p0.y, p1.y) - rad - (b.K.tall || 3) * b.size, dy1 = Math.max(p0.y, p1.y) + rad + 0.6; if (b.pos.y < dy0 || b.pos.y > dy1) return null;
    const f = forwardOf(b.yaw, _v); let best = null, bd = 1e9;
    for (const B of b.K.balls) {
      _c.set(b.pos.x + f.x * B[0] * b.size, b.pos.y + B[1] * b.size, b.pos.z + f.z * B[0] * b.size);
      const r = B[2] * b.size * 0.92 + rad + 0.12, d = segDist2(p0, p1, _c); if (d < r * r && d < bd + (B[3] ? 0.6 : 0)) { bd = d; best = B; }
    }
    return best;
  }
  // Its bottle cap is between it and something flying (vx, vz) or going off (from x, z).
  capped(b, vx, vz) { if (!(b.cap > 0) || !b.canControl()) return false; const f = forwardOf(b.yaw, _v), l = Math.hypot(vx, vz) || 1; return (vx * f.x + vz * f.z) / l < -0.35; }

  // ---------------------------------------------------------------- how they go
  // Splatted: squashed flat for a blink, then flung away from the blow, spinning, and it bursts where it comes down.
  splat(b, by, food, dir = null, big = 0) {
    const K = b.K; let dx, dz;
    if (dir) { dx = dir.x; dz = dir.z; } else if (by?.pos) { dx = b.pos.x - by.pos.x; dz = b.pos.z - by.pos.z; } else { dx = rand(-1, 1); dz = rand(-1, 1); }
    const l = Math.hypot(dx, dz) || 1, pw = clamp(0.55 + big / 45, 0.6, 1.35) * (K.worth >= 5 ? 0.45 : K.worth >= 2.5 ? 0.75 : 1);
    if (this.dead.length > 26) this._burst(this.dead.shift());
    this.dead.push({
      kind: b.kind, K, by, size: b.size, pos: b.pos.clone(), yaw: b.yaw, pitch: b.pitch, roll: b.roll, phase: b.phase, t: 0, life: rand(0.42, 0.72), food, floor: b.pos.y,
      vx: dx / l * rand(7, 11) * pw + b.vel.x * 0.3, vy: rand(7.5, 11) * pw, vz: dz / l * rand(7, 11) * pw + b.vel.z * 0.3, sp: rand(9, 15) * (Math.random() < 0.5 ? -1 : 1), sr: rand(-9, 9), cap: b.cap > 0,
    });
    const c = b.center(_c), g = this.game, col = colorsOf(food);
    g.fx.crown(c, col, K.worth >= 5 ? 18 : 9, { speed: 5.5, up: 3.4, size: 0.12, life: 0.5, mist: 0.4 });
    g.sfx.play(`bug:${by && by === g.player ? Math.min(12, this.cake.chain) : 0}`, b.pos, by && by === g.player ? 1 : 0.6);
  }
  _corpses(dt) {
    const F = this.cake.field, g = this.game;
    for (let i = this.dead.length - 1; i >= 0; i--) {
      const c = this.dead[i]; c.t += dt; if (c.t < 0.055) continue;
      c.vy -= G * dt; c.pos.x += c.vx * dt; c.pos.y += c.vy * dt; c.pos.z += c.vz * dt; c.pitch += c.sp * dt; c.roll += c.sr * dt; c.phase += dt * 30;
      const k = F ? F.cell(c.pos.x, c.pos.z) : -1, h = F && F.ok(k) ? F.h[k] : c.floor - 8;
      if (Math.random() < dt * 26) g.fx.spray('blobs', c.pos, 1, { speed: 1, up: 0.6, colors: colorsOf(c.food), size: 0.11, life: 0.45 });
      if (c.t > c.life || (c.pos.y <= h && c.vy < 0)) { if (c.pos.y < h) c.pos.y = h; this.dead.splice(i, 1); this._burst(c, h); }
    }
  }
  _burst(c, h = c.floor) {
    const g = this.game, big = c.K.worth >= 5 ? 2 : c.K.worth >= 2.5 ? 1.35 : 1, col = colorsOf(c.food), own = [lin(c.K.color)];
    _v.set(c.pos.x, c.pos.y + 0.3 * c.size, c.pos.z);
    g.fx.spray('blobs', _v, 15 * big, { speed: 6.5, up: 5.5, colors: col, size: 0.17, life: 0.7 });
    g.fx.spray('blobs', _v, 8 * big, { speed: 5, up: 6, colors: own, size: 0.12, life: 0.7 });
    g.fx.spray('puffs', _v, 4 * big, { speed: 3, up: 1.4, colors: [col[0]], size: 0.32 * big, life: 0.26, grav: 0, grow: 1.3 });
    g.fx.spray('chunks', _v, 8 * big, { speed: 6, up: 8, colors: c.kind === 'gold' ? GOLD : CONFETTI, size: 0.11, life: 1.1, grav: 0.7, drag: 1 });
    if (c.pos.y - h < 2.5) g.world.paintSplat(c.pos.x, h, c.pos.z, rand(0.9, 1.3) * big, STAIN[c.food] || c.food || 'tomato');
    g.sfx.play(`splat:${STAIN[c.food] || c.food || 'tomato'}`, c.pos, 0.6);
    this.cake.sprinkle(_v, c);
  }
  // Popcorn: a loud pop, and it throws everything near it about.
  popcorn(x, y, z) {
    const g = this.game; _v.set(x, y + 0.9, z);
    g.fx.spray('chunks', _v, 26, { speed: 9, up: 9, colors: POPS, size: 0.3, life: 1.2, grav: 0.8, drag: 0.6 });
    g.fx.spray('puffs', _v, 9, { speed: 5, up: 3, colors: POPS, size: 0.7, life: 0.4, grav: 0, grow: 1.8 });
    g.fx.star(_v, lin('#fff0c0'), 1.6); g.sfx.play('popcorn', _v, 1.1);
  }

  // ---------------------------------------------------------------- drawing them
  _put(id, pos, yaw, pitch, roll, sx, sy, sz, cy, phase, gait, beat, tint, amt) {
    const M = this.meshes[id]; if (!M || M.userData.n >= M.userData.max) return;
    _ball.center.set(pos.x, pos.y + cy * sy, pos.z); _ball.radius = 1.7 * Math.max(sx, sy, sz); if (!_fr.intersectsSphere(_ball)) return;
    const i = M.userData.n++;
    _quat.setFromEuler(_e.set(pitch, yaw, roll)); _s.set(sx, sy, sz);
    _w.set(0, -cy * sy, 0).applyQuaternion(_quat); _w.x += pos.x; _w.y += pos.y + cy * sy; _w.z += pos.z; // (turning about its middle)
    M.setMatrixAt(i, _m.compose(_w, _quat, _s));
    const A = M.userData.gait.array, T = M.userData.tint.array; A[i * 3] = phase; A[i * 3 + 1] = gait; A[i * 3 + 2] = beat;
    if (tint) { T[i * 4] = tint[0]; T[i * 4 + 1] = tint[1]; T[i * 4 + 2] = tint[2]; T[i * 4 + 3] = amt; } else T[i * 4 + 3] = 0;
  }
  draw() {
    if (!this.meshes) return;
    const g = this.game, cam = g.camera, now = g.time, Bar = this.bars; let nb = 0;
    cam.updateMatrixWorld(); _fr.setFromProjectionMatrix(_pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const k in this.meshes) this.meshes[k].userData.n = 0;
    for (const b of this.list) {
      if (!b.alive || b.boss || b.wait > 0) continue;
      const K = b.K, s = b.size * Math.min(1, 0.35 + b.age * 4), q = b.squash, cy = K.balls[0][1], ice = now < b.frozenUntil, back = now < b.trippedUntil && b.onGround;
      let sy = s * (1 - 0.3 * q * Math.cos(q * 5)), sx = s * (1 + 0.16 * q), pitch = b.pitch, roll = b.roll + (back ? Math.PI : 0), y = 0, amp = b.gait;
      if (b.state === 'grab') { pitch = Math.sin(b.t * 24) * 0.12; y = Math.abs(Math.sin(b.t * 12)) * 0.18; }
      if (b.state === 'aim') { const u = Math.min(1, b.t / 0.95); sx *= 1 + 0.22 * u; sy *= 1 + 0.16 * u; pitch = 0.32 * u; }
      if (b.state === 'bite') { const u = Math.min(1, b.t / 0.38); pitch = 0.55 * Math.sin(u * 3.14); y = 0.25 * Math.sin(u * 3.14); }
      if (b.state === 'eat') pitch = Math.sin(b.t * 5) * 0.07;
      if (b.state === 'lock') roll += Math.sin(now * 40) * 0.09;
      if (back) { amp = 1; b.phase += 0.5; y = -0.12 * s; }
      if (K.still) { const u = clamp(b.age / K.still, 0, 1); roll += Math.sin(now * (7 + 26 * u) + b.id) * (0.03 + 0.2 * u * u); sy *= 1 + 0.06 * Math.sin(now * 5 + b.id); } // (an egg: it rocks more and more)
      if (b.kind === 'gum' || b.kind === 'mini') { const w = Math.sin(b.phase) * 0.07 * b.gait; sy *= 1 + w; sx *= 1 - w * 0.6; } // (they wobble)
      if (b.kind === 'kernel') y += Math.abs(Math.sin(b.phase * 0.5)) * 0.3 * b.gait; // (it bounces along)
      if (b.kind === 'snail') { sy *= 1 + 0.05 * Math.sin(b.age * 3.4) * b.gait; sx *= 1 - 0.03 * Math.sin(b.age * 3.4) * b.gait; }
      let tint = null, amt = 0;
      if (b.flash > 0.02) { tint = WHITE; amt = b.flash * 0.85; } else if (ice) { tint = ICE; amt = 0.62; } else if (now < b.burnUntil) { tint = HOT; amt = 0.3 + 0.15 * Math.sin(now * 20); } else if (now < b.juicedUntil) { tint = JUICE; amt = 0.35; }
      _q.set(b.pos.x, b.pos.y + y, b.pos.z);
      if (b.rolled()) { const sh = b.state === 'curl' ? Math.sin(now * 46) * 0.03 : 0; this._put('rollball', _q, b.yaw, -b.spin, sh, s * (1 + 0.1 * q), s * (1 - 0.1 * q), s, 0.74, 0, 0, 0, b.capFlash > now ? WHITE : tint, b.capFlash > now ? 0.6 : amt); }
      else this._put(b.kind, _q, b.yaw, pitch, roll, sx, sy, s, cy, b.phase, ice ? 0 : amp, ice || b.state === 'down' ? 0 : K.dives ? 95 : 75, tint, amt);
      if (b.cap > 0) { // (held out in front; it tips with every knock)
        const f = forwardOf(b.yaw, _v), o = back ? 0.2 : 1.02; _q.set(b.pos.x + f.x * o * s, b.pos.y + (back ? 0 : 0.04) * s, b.pos.z + f.z * o * s);
        this._put('cap', _q, b.yaw, (back ? 1.4 : -0.1) + q * 0.35, 0, s, s, s, 0.86, 0, 0, 0, b.capFlash > now ? WHITE : null, 0.6);
      }
      if (b.champ) { const f = forwardOf(b.yaw, _v), T = CROWN[b.kind] || [0.4, 0.95]; _q.set(b.pos.x + f.x * T[0] * s, b.pos.y + y + T[1] * sy + 0.05 * Math.sin(now * 6), b.pos.z + f.z * T[0] * s); this._put('crown', _q, b.yaw, back ? 2 : 0, 0, s * 0.8, s * 0.8, s * 0.8, 0.3, 0, 0, 0, null, 0); }
      if ((b.maxHp >= 45 && now - b.hurtAt < 4 || K.worth >= 5 || b.champ) && nb < 46) { // how much it has left
        const w = 1.5 + K.worth * 0.12 + (b.champ ? 0.8 : 0), top = b.pos.y + (b.kind === 'snail' ? 2.5 : b.champ ? 1.9 : 1.35) * b.size, u = clamp(b.hp / b.maxHp, 0, 1);
        for (const [ww, hh, off, col] of [[w + 0.12, 0.3, 0, '#2a1a2c'], [w * u, 0.18, 0.01, u > 0.5 ? '#ffd447' : '#ff7a4d']]) {
          if (ww <= 0.01) continue;
          _w.set((ww - w) / 2 * (off ? 1 : 0), 0, off).applyQuaternion(cam.quaternion); _w.x += b.pos.x; _w.y += top; _w.z += b.pos.z;
          Bar.setMatrixAt(nb, _m.compose(_w, cam.quaternion, _s.set(ww, hh, 1))); Bar.instanceColor.setXYZ(nb++, lin(col).r, lin(col).g, lin(col).b);
        }
      }
    }
    for (const c of this.dead) {
      const flatT = c.t < 0.055, s = c.size * (1 - 0.35 * clamp((c.t - c.life + 0.15) / 0.15, 0, 1));
      const tc = colorsOf(c.food)[0]; TC[0] = tc.r; TC[1] = tc.g; TC[2] = tc.b;
      this._put(c.kind, c.pos, c.yaw, flatT ? 0 : c.pitch, flatT ? 0 : c.roll, s * (flatT ? 1.45 : 1), s * (flatT ? 0.3 : 1), s * (flatT ? 1.45 : 1), c.K.balls[0][1], c.phase, 1, 60, flatT ? WHITE : TC, flatT ? 0.8 : 0.5);
      if (c.cap) this._put('cap', _q.set(c.pos.x, c.pos.y + c.t * 2.5, c.pos.z), c.yaw + c.t * 5, c.pitch * 1.4, 0.4, s, s, s, 0.86, 0, 0, 0, null, 0);
    }
    for (const k in this.meshes) {
      const M = this.meshes[k], n = M.userData.n; M.count = n; M.visible = n > 0; if (!n) continue;
      sendFirst(M.instanceMatrix, n); sendFirst(M.userData.gait, n); sendFirst(M.userData.tint, n);
    }
    Bar.count = nb; Bar.visible = nb > 0; if (nb) { sendFirst(Bar.instanceMatrix, nb); sendFirst(Bar.instanceColor, nb); }
    // the spit and where it lands, and the spot a wasp has picked
    let r = 0, d = 0, n = 0;
    const mark = (p, R, u) => { if (r < 40) { this.ring.setMatrixAt(r++, _m.makeScale(R, 1, R).setPosition(p.x, p.y + 0.09, p.z)); this.disc.setMatrixAt(d++, _m.makeScale(R * u, 1, R * u).setPosition(p.x, p.y + 0.08, p.z)); } };
    for (const s of this.spits) { if (s.done) continue; mark(s.to, SPIT.r, Math.min(1, s.t / SPIT.fly)); if (n < 20) this.blob.setMatrixAt(n++, _m.makeScale(1.2, 1.2 + 0.25 * Math.sin(now * 22), 1.2).setPosition(s.p.x, s.p.y, s.p.z)); }
    for (const b of this.list) if (b.alive && (b.state === 'lock' || b.state === 'dive') && b.K.dives) mark(b.goal, 1.8, b.state === 'dive' ? 1 : Math.min(1, b.t / 0.75));
    for (const [M, k] of [[this.ring, r], [this.disc, d], [this.blob, n]]) { M.count = k; M.visible = k > 0; if (k) sendFirst(M.instanceMatrix, k); }
  }
  // Soft shadows under them (game.js _blobShadows).
  shadows(place) {
    const F = this.cake.field; if (!F) return;
    for (const b of this.list) { if (!b.alive || b.wait > 0 || b.state === 'climb') continue; const c = F.cell(b.pos.x, b.pos.z); if (!F.ok(c)) continue; const h = F.h[c], up = b.pos.y - h; if (up < 14) place(b.pos.x, h + 0.01, b.pos.z, b.size * 1.75 * clamp(1 - up / 16, 0.3, 1)); }
  }
}
const TC = [0, 0, 0];
const CROWN = { ant: [0.4, 0.86], fly: [0.3, 0.98], kernel: [0, 1.3], soldier: [0.4, 0.86], beetle: [0.46, 0.98], spitter: [0.4, 1.0], wasp: [0.44, 1.02], roller: [0.72, 0.62], gum: [0, 1.24], nurse: [0.46, 1.06] }; // (where a champion's crown sits: ahead, up)
const FIRE = ['#ffb03a', '#ff7a1f', '#ffe08a'].map((c) => new THREE.Color(c));
// The colour of a food's splat (for a bug it hit), and the stain it leaves.
const COLS = { tomato: ['#e0321f', '#ff5a3c'], banana: ['#ffe34d', '#fff1a0'], carrot: ['#ff8a1f', '#ffb45a'], ice: ['#d6f3ff', '#9fdcff'], soda: ['#fff4e6', '#e8d2b8'], cheese: ['#ffc933', '#ffe48a'], grapes: ['#8b46c8', '#b77ae8'], blueberry: ['#4a5fd8', '#8093ff'], chili: ['#ff4a1f', '#ff9a3a'], cookie: ['#b9743a', '#e0a868'], watermelon: ['#ff4d6a', '#ff8fa0'], pineapple: ['#ffd23c', '#fff0a0'], jelly: ['#5fe0b0', '#a8ffd8'], cucumber: ['#8fd86a', '#d8ffc0'], dash: ['#ffffff', '#ffe9c8'], popcorn: ['#fff8e6', '#ffe9b0'], bug: ['#b9e04c', '#e4f58e'], zap: ['#ffe04a', '#fff6c8'], candy: ['#ff7ab8', '#ffd23c'], mine: ['#ff5f78', '#ff9ed2'], donut: ['#ff7ab8', '#ffd9a0'], firework: ['#ff4f9a', '#4fc3ff'], cream: ['#ffffff', '#ffe6d0'] };
const STAIN = { roast: 'chili', flames: 'chili', burning: 'chili', juice: 'grapes', grape: 'grapes', berry: 'blueberry', spiral: 'blueberry', bat: 'cucumber', dash: 'tomato', stomp: 'tomato', popcorn: 'banana', bug: 'jelly', turret: 'cookie', icestorm: 'ice', spike: 'pineapple', torch: 'chili', blender: 'watermelon', pan: 'tomato', zap: 'banana', candy: 'watermelon', mine: 'watermelon', donut: 'watermelon', meat: 'tomato', thorns: 'cookie', buddy: 'cookie', cherry: 'tomato', shard: 'ice', cone: 'ice', flambe: 'chili', firework: 'blueberry', cream: 'banana' };
const cols = {};
export function colorsOf(food) {
  let c = cols[food]; if (c) return c;
  let k = STAIN[food] || food || 'tomato'; if (!COLS[k]) k = String(k).replace(/chunk$|slice$/, '').replace(/^cuke$/, 'cucumber').replace(/^pine$/, 'pineapple').replace(/^melon$/, 'watermelon');
  return (cols[food] = (COLS[food] || COLS[k] || COLS.tomato).map((h) => new THREE.Color(h)));
}
// The distance (squared) from c to the stretch between a and b.
function segDist2(a, b, c) {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = x * x + y * y + z * z;
  const t = l > 0 ? clamp(((c.x - a.x) * x + (c.y - a.y) * y + (c.z - a.z) * z) / l, 0, 1) : 0, dx = a.x + x * t - c.x, dy = a.y + y * t - c.y, dz = a.z + z * t - c.z;
  return dx * dx + dy * dy + dz * dz;
}
