// Projectile simulation. Lob and Line foods fly on simple ballistic arcs (GDD 12.1:
// analytic projectiles), Return foods steer back to the thrower, Roll foods ride the ground.
import { oops } from './steady.js';
import * as THREE from 'three';
import {
  G, FLOOR_BOUNDS, clamp, solidAt, groundHeight, resolveHorizontal, segSegDist2, segPointDist2, forwardOf,
} from './core.js';
import { FOODS, makeFoodMesh, SHOOTER_SHOTS } from './foods.js';
import { foodRoot } from './challenges.js';
import { heldScale } from './viewmodel.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _h = new THREE.Vector3(), _c = new THREE.Vector3();
const _prev = new THREE.Vector3(), _f = new THREE.Vector3(), _t = new THREE.Vector3();

const MISS = 2.2, HOMES = 25, AIMED = 2.2; // (0.96) m: food this close to your head is a near miss; how far off homing food is told; a throw that would pass this close is meant for you

export class Projectiles {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.pool = {};
  }

  getMesh(food) {
    const p = (this.pool[food] ||= []);
    let m = p.pop();
    if (!m) {
      m = new THREE.Group();
      const inner = makeFoodMesh(food);
      m.add(inner);
      m.userData.inner = inner;
      if (food === 'cheese') { inner.rotation.z = Math.PI / 2; }
      if (food === 'watermelon') { inner.rotation.y = Math.PI / 2; }
    }
    this.game.scene.add(m);
    m.visible = true;
    m.rotation.set(0, 0, 0);
    m.scale.setScalar(1);
    m.userData.inner.rotation.x = 0;
    return m;
  }
  // (1.3.4) out of the scene while it waits: a few big cascades used to leave hundreds behind, moved every frame for nothing
  releaseMesh(food, m) { m.removeFromParent(); m.visible = false; if (m.scale.x !== 1) m.scale.setScalar(1); this.pool[food].push(m); }

  launch(o) {
    // a carried utensil may rewrite the throw (split it, speed it up, flatten it ...)
    const U = this.game.utensils;
    if (U && o.u === undefined) {
      const list = U.transform(o);
      if (list) {
        let first = null;
        for (const q of list) {
          if (q.delay > 0) U.schedule(q);
          else { const p = this.launch(q); first ||= p; }
        }
        return first;
      }
    }
    const food = FOODS[o.food];
    // Cooking Pot Wars: thrown from your team's pot, its turret fires it, harder and faster (online,
    // the shot goes out as fired, with its power)
    const tur = !o.remote && !o.local && this.game.pots?.turretFor(o.owner);
    if (tur) {
      const speed = o.vel.length() * tur.speed;
      // (0.48) aimed from the muzzle at the same point, each piece turned the same way (a spread stays one)
      let vel;
      if (food.profile === 'lob' || food.profile === 'roll') vel = o.vel.clone().multiplyScalar(tur.speed);
      else {
        const was = o.owner.aimPoint.clone().sub(o.pos).normalize(), now = o.owner.aimPoint.clone().sub(tur.muzzle).normalize();
        vel = o.vel.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(was, now)).setLength(speed);
      }
      o = { ...o, pos: tur.muzzle, vel, turret: tur.mult };
      this.game.fx.burst('dust', tur.muzzle, 0.4);
    }
    const p = {
      food: o.food, owner: o.owner, pos: o.pos.clone(), vel: o.vel.clone(),
      gravity: o.gravity ?? 1, radius: o.radius ?? food.radius ?? 0.35, life: 0, maxLife: o.life ?? 6,
      spin: o.spin ?? 0, charge: o.charge ?? 1, orient: !!o.orient, roll: !!o.roll, curve: o.curve ?? 0,
      flown: 0, phase: 'out', hitSet: new Set(), done: false, keepMesh: false, rollAngle: 0, bruise: o.bruise ?? 0,
      bounces: o.bounces ?? 0, seek: o.seek ?? null, turn: o.turn ?? 0, retarget: o.retarget ?? 0, shootable: !!o.shootable,
      fuse: o.fuse ?? 0, attached: null, stuck: false, stuckAt: 0, speed: o.vel.length(),
      mesh: this.getMesh(o.food),
      u: o.u || '', x: o.x || {}, turret: o.turret || 0,
    };
    p.mesh.position.copy(p.pos);
    if (!o.local && !p.turret) this._leave(p);
    this.game.highlights?.onLaunch(p); // (0.36) remembered for the highlight reels
    if (p.u) U?.onLaunch(p);
    this.list.push(p);
    const net = this.game.net;
    if (net && !o.remote && !o.local && (o.owner === this.game.player || (o.owner?.isBot && !o.owner.isRemote && net.isHost))) net.sendThrow(o); // mine, or my bots' (host)
    return p;
  }

  // (0.98) How food leaves the hand, to look at (where it really is, and what it hits, is as ever): it starts out the size it
  // had in the hand and grows as it goes (it popped up beside the hand, twice as big), and the Juice Ball and the Ice Storm
  // burst out from between the palms as they clap shut.
  _leave(p) {
    const a = p.owner, ball = p.food === 'juiceball' || p.food === 'icestorm';
    if (!a || p.radius < 0.2) return;
    p.grow = { s: ball ? 0.12 : a.fpCam ? heldScale(p.food) * 1.05 : 0.7, t0: ball ? 0.2 : 0, dur: ball ? 0.22 : 0.13, from: ball ? new THREE.Vector3() : null, base: null };
    if (ball) p.mesh.visible = false;
  }
  _growing(p, m) {
    const G = p.grow, a = p.owner, u = (p.life - G.t0) / G.dur, b = (G.base ||= m.scale.clone()); // (a utensil may have sized it: utensils.js onLaunch)
    if (u < 0 && a.alive) { m.visible = false; return; }
    if (u >= 1 || !a.alive) { p.grow = null; m.visible = true; m.scale.copy(b); return; }
    const e = 1 - (1 - u) * (1 - u);
    m.visible = true; m.scale.copy(b).multiplyScalar(G.s + (1 - G.s) * e);
    if (G.from) { // (from between the palms, wherever they are now, out to where it flies)
      if (a.fpCam) G.from.set(0.02, -0.18, -0.8).applyQuaternion(a.fpCam.quaternion).add(a.fpCam.position); else { forwardOf(a.yaw, _f); G.from.copy(a.pos).addScaledVector(_f, 0.75).setY(a.pos.y + 1.3); }
      m.position.lerpVectors(G.from, p.pos, e);
    }
  }

  update(dt) {
    for (const p of this.list) { try { this._step(p, dt); } catch (e) { oops('food', e); p.done = true; } } // (1.1: one that fails is gone, the rest fly on)
    this._warn(dt);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (!p.done) continue;
      this.list.splice(i, 1); // (1.1: first: whatever happens next, it's gone)
      if (!p.keepMesh) this.releaseMesh(p.food, p.mesh);
      if (p.u) this.game.utensils.end(p);
    }
  }

  // (0.96) What's coming at you: food homing in on you (the nearest: feel.js points at it), a throw that would hit you
  // (its trail), and food that just went past your head.
  _warn(dt) {
    const g = this.game, P = g.player;
    this.homing = null;
    if (!P || !P.alive) return;
    let near = HOMES;
    const hx = P.pos.x, hy = P.pos.y + 1.72, hz = P.pos.z;
    for (const p of this.list) {
      if (p.done || p.attached || p.stuck || p.owner === P || g.teammates(P, p.owner)) continue;
      const dx = hx - p.pos.x, dy = hy - p.pos.y, dz = hz - p.pos.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (p.seek === P && d < near) { near = d; this.homing = p; }
      // past its closest: how close was it? (worked back along its flight, so a fast one isn't missed between two steps)
      const v = p.vel.length();
      if (!p.missed && v > 6 && d < MISS + v * dt * 1.5 && !p.hitSet.has(P)) {
        const along = (dx * p.vel.x + dy * p.vel.y + dz * p.vel.z) / v;
        if (along < 0 && -along <= Math.min(p.life * v, v * dt * 1.5) + 0.01) {
          p.missed = true; // (told once, or not at all)
          if (d * d - along * along < MISS * MISS) { _c.copy(p.pos).addScaledVector(p.vel, along / v); g.feel.whizz?.(_c); }
        }
      }
      if ((p.aimT = (p.aimT || 0) - dt) <= 0) { p.aimT = 0.1; p.aimedAtPlayer = p.seek === P || this._aimed(p, P); }
      if (p.aimedAtPlayer && v > 6) {
        const gap = 0.75 / Math.max(0.35, g.fx.scale);
        for (p.trail = (p.trail || 0) + v * dt; p.trail > gap; p.trail -= gap) g.fx.comet(p.pos, p.vel, foodRoot(p.food), p.radius, p.trail / v);
      }
    }
  }
  // Would it pass within reach of you, as it flies now?
  _aimed(p, P) {
    const v = p.vel, h2 = v.x * v.x + v.z * v.z;
    if (h2 < 16) return false;
    const dx = P.pos.x - p.pos.x, dz = P.pos.z - p.pos.z, t = (dx * v.x + dz * v.z) / h2;
    if (t <= 0 || t > 3) return false;
    const mx = dx - v.x * t, mz = dz - v.z * t;
    if (mx * mx + mz * mz > AIMED * AIMED) return false;
    return Math.abs((p.roll ? p.pos.y : p.pos.y + v.y * t - 0.5 * G * p.gravity * t * t) - P.pos.y - 1) < 3;
  }

  _end(p) { p.done = true; }

  _step(p, dt) {
    const game = this.game, food = FOODS[p.food];
    p.life += dt;
    if (p.life > p.maxLife) {
      if (p.food === 'banana') game.items.share(p.owner, 'banana', 1, p.pos);
      this._scaled(p, () => { if (food.expire) food.expire(p, game); if (p.u) game.utensils.expire(p); });
      return this._end(p);
    }
    if (p.u) { game.utensils.step(p, dt); if (p.done) return; }
    if (p.food === 'banana' && this._bananaSteer(p, dt)) return;
    if (p.attached || p.stuck) return this._fuseStep(p, food, dt);
    if (p.seek !== null || p.retarget) this._seekSteer(p, dt);

    const dist = p.vel.length() * dt; p.flown += dist; // (1.2: how far it has flown: the Cucumber grows with it)
    const n = clamp(Math.ceil(dist / 0.45), 1, 16);
    const sdt = dt / n;
    for (let s = 0; s < n && !p.done; s++) {
      _prev.copy(p.pos);
      p.vel.y -= G * p.gravity * sdt;
      p.pos.addScaledVector(p.vel, sdt);
      if (p.roll) this._rollPhysics(p, sdt);
      if (this._collide(p, food)) return this._end(p);
      if (p.attached || p.stuck) break;
    }

    if (food.fly) food.fly(p, game, dt); // trails (the ability foods)

    // visuals
    const m = p.mesh;
    m.position.copy(p.pos);
    if (p.orient) {
      m.lookAt(_t.copy(p.pos).sub(p.vel)); // carrot tip (-z) leads
      if (p.spin) m.rotateZ(p.life * p.spin); // (0.84: and twists along its length, like a dart: the Cucumber)
    } else if (p.roll) {
      m.rotation.y = Math.atan2(p.vel.x, p.vel.z);
      p.rollAngle += Math.hypot(p.vel.x, p.vel.z) * dt / p.radius;
      m.userData.inner.rotation.x = p.rollAngle;
    } else {
      m.rotation.x += p.spin * dt; m.rotation.y += p.spin * 0.7 * dt;
    }
    if (p.grow) this._growing(p, m);
    if (p.roll && p.life > 0.3 && Math.hypot(p.vel.x, p.vel.z) < 2.5) {
      this._scaled(p, () => { if (food.expire) food.expire(p, game); if (p.u) game.utensils.expire(p); });
      this._end(p);
    }
  }

  // Homing (Chili, Cookie): turn toward the target at a limited rate, so a sharp dodge beats it.
  _seekSteer(p, dt) {
    let t = p.seek;
    if ((!t || !t.alive) && p.retarget) { t = p.seek = this.game.nearestEnemy(p.owner, p.retarget, p.pos); }
    if (!t || !t.alive) return;
    t.center(_c);
    _t.subVectors(_c, p.pos);
    const dist = _t.length();
    _t.divideScalar(dist || 1);
    const cur = _f.copy(p.vel).normalize();
    const ang = Math.acos(Math.max(-1, Math.min(1, cur.dot(_t))));
    // Turn harder up close so seekers close in instead of orbiting their target.
    const turn = p.turn * (1 + 4 * Math.max(0, 1 - dist / 20));
    if (ang > 1e-4) cur.lerp(_t, Math.min(1, (turn * dt) / ang)).normalize();
    p.vel.copy(cur).multiplyScalar(p.speed);
  }

  // Sticky bombs (Pineapple): ride along on a Titan or sit on a surface until the fuse ends.
  _fuseStep(p, food, dt) {
    const game = this.game;
    if (!p.stuckAt) p.stuckAt = game.time;
    const a = p.attached;
    if (a) {
      // Dashing, getting Wet or being splatted shakes it off (GDD: sticky bombs are always removable)
      if (!a.alive || a.lastDodgeAt > p.stuckAt || a.isWet()) {
        p.attached = null; p.stuck = true;
        p.pos.y = groundHeight(p.pos.x, p.pos.z, p.pos.y + 0.5) + 0.4;
      } else {
        forwardOf(a.yaw, _f);
        p.pos.copy(a.pos).addScaledVector(_f, -0.45).setY(a.pos.y + 1.1);
      }
    }
    p.fuse -= dt;
    const m = p.mesh;
    m.position.copy(p.pos);
    const s = 1 + Math.max(0, 0.6 - p.fuse) * 0.6 + Math.sin(game.time * (30 - p.fuse * 10)) * 0.06;
    m.scale.setScalar(s);
    if (p.fuse <= 0) { m.scale.setScalar(1); game.sfx.food = foodRoot(p.food); this._scaled(p, () => food.detonate(p, game)); game.sfx.food = null; this._end(p); }
  }

  // Banana: curve outward, then home back to the thrower's hand.
  _bananaSteer(p, dt) {
    const o = p.owner;
    if (p.phase === 'out') {
      // (0.58) out almost dead straight (a slight drift), easing off near the far end, then home
      const a = p.curve * dt, c = Math.cos(a), s = Math.sin(a);
      const x = p.vel.x * c - p.vel.z * s, z = p.vel.x * s + p.vel.z * c;
      p.vel.x = x; p.vel.z = z;
      const R = p.speed * (FOODS.banana.reach || 1.1);
      p.outDist = (p.outDist || 0) + p.vel.length() * dt;
      const k = Math.max(0.3, 1 - 0.7 * Math.min(1, p.outDist / R) ** 3);
      p.vel.setLength(p.speed * k);
      if (p.outDist >= R) { p.phase = 'back'; p.hitSet.clear(); }
      if (p.life % 0.3 < dt) this.game.sfx.play('whirr', p.pos, 0.5);
      return false;
    }
    if (!o.alive) { this.game.items.share(p.owner, 'banana', 1, p.pos); this._end(p); return true; }
    o.handPos(_h);
    _t.subVectors(_h, p.pos);
    const d = _t.length();
    if (d < 1.6) {
      // Each catch bruises the banana; after its third throw it is mush and is not refunded.
      if (p.bruise < 2) {
        if (o.give('banana', 1)) {
          const s = o.inv.find((x) => x && x.id === 'banana');
          if (s && !s.inf) s.bruise = Math.max(s.bruise || 0, p.bruise + 1);
        } else this.game.items.share(o, 'banana', 1, o.pos);
        this.game.sfx.play('pickup', o.pos, 0.8);
      } else {
        this.game.fx.burst('banana', p.pos);
        this.game.floatText(o, 'MUSH', 'slip');
      }
      this._end(p);
      return true;
    }
    _t.multiplyScalar(Math.max(8, p.speed * 1.05) / d); // (0.58: straight back, as fast as it's still going)
    p.vel.lerp(_t, 1 - Math.exp(-9 * dt));
    return false;
  }

  _rollPhysics(p, sdt) {
    const r = p.radius;
    const gy = groundHeight(p.pos.x, p.pos.z, p.pos.y - r + 0.6, 0.6, 0);
    if (p.pos.y - r <= gy) {
      if (p.vel.y < -8) this.game.sfx.play('thud', p.pos, 0.7);
      p.pos.y = gy + r;
      p.vel.y = p.vel.y < -8 ? -p.vel.y * 0.25 : 0;
      const k = Math.exp(-0.18 * sdt);
      p.vel.x *= k; p.vel.z *= k;
    }
    _c.set(p.pos.x, p.pos.y - r, p.pos.z);
    const nrm = resolveHorizontal(_c, r, r * 2, 0.6);
    if (nrm) {
      const d = p.vel.x * nrm.x + p.vel.z * nrm.z;
      if (d < 0) {
        if (p.food === 'watermelon' && -d > 9) { FOODS.watermelon.split(p, this.game); p.done = true; return; } // bursts on a hard hit
        p.vel.x -= 2 * d * nrm.x; p.vel.z -= 2 * d * nrm.z; p.vel.x *= 0.75; p.vel.z *= 0.75; this.game.sfx.play('thud', p.pos, 0.6);
      }
      p.pos.x = _c.x; p.pos.z = _c.z;
    }
    if (_c.x <= FLOOR_BOUNDS.minX + 0.01 || _c.x >= FLOOR_BOUNDS.maxX - 0.01) p.vel.x *= -0.7;
    if (_c.z <= FLOOR_BOUNDS.minZ + 0.01 || _c.z >= FLOOR_BOUNDS.maxZ - 0.01) p.vel.z *= -0.7;
  }

  // Run fn with the projectile's utensil damage multiplier applied (fuses, rolls that stop).
  _scaled(p, fn) {
    if (!p.u && !p.turret) return fn();
    this.game.dmgScale = (p.u ? p.x.m ?? 1 : 1) * (p.turret || 1);
    try { fn(); } finally { this.game.dmgScale = 1; }
  }

  // A food's impact, with the thrower's utensil before and after it. Damage dealt inside is
  // scaled by the projectile's utensil multiplier (and crits / peel layers).
  _impact(p, food, hit) {
    const s = this.game.sfx, was = s.food, by = this.game.hitBy; // (0.96) its splat sounds like it
    s.food = foodRoot(p.food); this.game.hitBy = p.owner; // (1.4.2, game.js: spared)
    try { return this._impact1(p, food, hit); } finally { s.food = was; this.game.hitBy = by; }
  }
  _impact1(p, food, hit) {
    // (0.48) someone else's carrot, berry or grape hitting one of my Titans: just the splash here (their
    // game decides the hit, its damage and what it does to them: see SHOOTER_DECIDES)
    const inert = p.remote && SHOOTER_SHOTS.has(p.food) && hit.actor && !hit.actor.isRemote;
    if (inert) { this.game.inertHit = true; try { return this._impact0(p, food, hit); } finally { this.game.inertHit = false; } }
    return this._impact0(p, food, hit);
  }
  _impact0(p, food, hit) {
    if (!p.u && !p.turret) return food.impact(p, hit, this.game);
    const game = this.game, U = game.utensils;
    if (!p.u) { game.dmgScale = p.turret; try { return food.impact(p, hit, game); } finally { game.dmgScale = 1; } }
    game.dmgScale = (p.x.m ?? 1) * (p.turret || 1);
    let done;
    try {
      if (U.pre(p, hit)) done = false;
      else { done = food.impact(p, hit, game); U.post(p, hit); }
    } finally { game.dmgScale = 1; }
    return done;
  }

  // Returns true if the projectile is finished.
  _collide(p, food) {
    const game = this.game;
    const rad = p.radius, all = game.actors; // (0.98: gone through by number: up to 16 times a food a frame, each round trip left rubbish behind)
    // 1) cheese shields block projectiles from the front
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      if (a.panUntil > game.time && a.alive && game.utensils.panHits(a, p)) return true; // (1.2: a Pan knocks it back)
      if (!a.alive || !a.shieldUp || a === p.owner || p.roll || p.u === 'oven-mitt' || p.u === 'knife') continue; // a power throw or a knife slice goes straight through
      if (p.remote && SHOOTER_SHOTS.has(p.food) && !a.isRemote) continue; // (0.48: their game decides shield or body)
      forwardOf(a.yaw, _f);
      _c.copy(a.pos).addScaledVector(_f, 1.45).setY(a.pos.y + 1.0);
      if (segPointDist2(_prev, p.pos, _c) < (1.5 + rad) ** 2 && (p.vel.x * _f.x + p.vel.z * _f.z) < 0) {
        game.damageShield(a, food.dmg || 25, p.owner);
        if (p.food === 'banana') { game.items.share(p.owner, 'banana', 1, p.pos); return true; }
        return this._impact(p, food, { point: p.pos.clone(), blockedBy: a, world: false });
      }
    }
    // 2) actors: body capsule plus a head sphere for face hits
    const reach = Math.sqrt((p.pos.x - _prev.x) ** 2 + (p.pos.z - _prev.z) ** 2) + rad + 1.2; // (0.53: a quick "anywhere near?" first)
    const yLo = Math.min(_prev.y, p.pos.y) - 2.1 - rad, yHi = Math.max(_prev.y, p.pos.y) + rad + 0.1; // (its body and head reach 0.05 to 2.04 m up, plus the food's size)
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      if (!a.alive || p.hitSet.has(a)) continue;
      const qx = a.pos.x - p.pos.x, qz = a.pos.z - p.pos.z;
      if (qx * qx + qz * qz > reach * reach || a.pos.y < yLo || a.pos.y > yHi) continue;
      if (a === p.owner && !(p.selfOk && p.life > p.selfAfter)) continue; // a ricochet can come back at you
      _a.set(a.pos.x, a.pos.y + 0.5, a.pos.z); _b.set(a.pos.x, a.pos.y + 1.0, a.pos.z);
      _h.set(a.pos.x, a.pos.y + 1.74, a.pos.z);
      const headHit = segPointDist2(_prev, p.pos, _h) < (0.3 + rad) ** 2; // human head (0.22 m) with a little slack
      const bodyHit = segSegDist2(_prev, p.pos, _a, _b) < (0.45 + rad) ** 2;
      if (!headHit && !bodyHit) continue;
      p.hitSet.add(a);
      const head = headHit && food.profile === 'line';
      game.highlights?.onProjectileHit(p, a, head);
      const done = this._impact(p, food, { point: p.pos.clone(), actor: a, head, world: false });
      if (p.x.pc > 0 && !p.attached && !p.stuck) { p.x.pc--; continue; } // a piercing shot (a Legendary Oven Mitt carrot) goes on through
      if (done) return true;
      if (p.attached || p.stuck) return false;
      if (!food.pierce) return true;
    }
    // 3) the landmark tomato (and utensil delivery boxes, which any food bursts open)
    if (game.utensils.boxes.length) game.utensils.hitBox(_prev, p.pos, rad, p.owner);
    const L = game.world.landmark;
    // 3a) any thrown food knocks enemy cookies out of the air (GDD Cookie counterplay)
    if (!p.shootable) {
      for (const q of this.list) {
        if (!q.shootable || q.done || q.owner === p.owner) continue;
        if (segPointDist2(_prev, p.pos, q.pos) < (0.5 + rad) ** 2) {
          q.done = true;
          game.fx.burst('crumb', q.pos);
          game.sfx.play('crunch', q.pos, 0.8);
        }
      }
    }
    if (L.alive && L.collider.enabled && !p.roll) {
      _c.set(L.x, L.y * L.group.scale.y, L.z);
      if (p.pos.distanceTo(_c) < L.r * L.group.scale.x * 0.95 + rad) {
        game.hitLandmark(food.dmg || 20, p.owner, p.pos);
        if (p.food === 'banana') { game.items.share(p.owner, 'banana', 1, p.pos); return true; }
        this._impact(p, food, { point: p.pos.clone(), world: true, top: false });
        return !(p.stuck || p.attached);
      }
    }
    if (p.roll) return false;
    // 4) static world
    const s = solidAt(p.pos, rad * 0.5);
    if (s) {
      const top = _prev.y >= s.groundY - 0.05;
      if (!top && p.x.wb > 0) { // Rolling Pin / Spatula: ricochet off the wall
        p.x.wb--;
        _c.set(p.pos.x, _prev.y, _prev.z);
        if (solidAt(_c, rad * 0.5)) p.vel.x = -p.vel.x; else p.vel.z = -p.vel.z;
        p.pos.copy(_prev);
        p.hitSet.clear();
        game.utensils.bounced(p);
        return false;
      }
      const point = top ? p.pos.clone().setY(s.groundY) : _prev.clone();
      return this._impact(p, food, { point, world: true, top, from: _prev.clone() });
    }
    return false;
  }

  reset() {
    for (const p of this.list) { this.releaseMesh(p.food, p.mesh); if (p.u) this.game.utensils.end(p); }
    this.list.length = 0;
  }
}
