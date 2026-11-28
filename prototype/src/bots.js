// Bot brains: pick a target, pick the right food for the range, lead shots with the
// same ballistic math the projectiles use, strafe, dodge, loot and heal.
import * as THREE from 'three';
import {
  G, FLOOR_Y, FLOOR_BOUNDS, clamp, rand, pick, yawOf, forwardOf, hasLineOfSight, solveLob, groundHeight, raycastWorld,
} from './core.js';
import { FOODS } from './foods.js';
import { MAX_HP } from './actors.js';
import { isLegendary } from './utensils.js';
import { BAL } from './legendary.js';
import { NavGrid, NAV_JUMP, WALK, JUMP, JUMP2, DROP } from './nav.js';

// (0.54) Where a bot wants to be with a Legendary in hand (min, max metres), and how far it fires it.
const LEG_RANGE = { 'gold-torch': [3, 9, 11], 'gold-blender': [8, 26, 33], 'gold-mitt': [10, 50, 90] };

const STEP_UP = 0.6;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _aim = new THREE.Vector3(), _q = new THREE.Vector3(), _nv = new THREE.Vector3(), _r = new THREE.Vector3();

export const BOT_NAMES = ['Pip', 'Crouton', 'Waffles', 'Nibbles', 'Sprout', 'Mochi', 'Biscuit', 'Pickles', 'Dumpling', 'Truffle', 'Nacho', 'Gnocchi', 'Tofu', 'Pretzel', 'Kiwi', 'Muffin'];

// Preferred engagement ranges per food [min, max, score].
const RANGE = {
  carrot: [20, 70, 3.2], tomato: [6, 28, 2.6], ice: [5, 24, 2.3], soda: [5, 22, 2.5],
  banana: [5, 34, 2.1], cheese: [4, 20, 2.4], peel: [0, 7, 1.2],
  grapes: [2, 14, 2.6], chili: [6, 40, 2.5], cookie: [5, 30, 1.9], watermelon: [4, 22, 2.4],
  pineapple: [6, 24, 2.4], jelly: [5, 22, 2.1], blueberry: [2, 35, 2.7], cucumber: [10, 40, 2.7], // (0.83: a rocket: never up close, its blast hurts you too)
};

// Bot difficulty (picked on the menu): how sharp, quick, far-sighted, trigger-happy and nimble bots are.
export const BOT_LEVELS = {
  easy: { name: 'Easy', skill: [0.1, 0.35], think: 0.45, sight: 45, react: 0.9, fire: 1.6, dodge: 0.5 },
  medium: { name: 'Medium', skill: [0.3, 0.75], think: 0.25, sight: 65, react: 0.3, fire: 1, dodge: 1 },
  hard: { name: 'Hard', skill: [0.75, 0.95], think: 0.15, sight: 80, react: 0.1, fire: 0.75, dodge: 1.5 },
};

export class BotBrain {
  constructor(actor, game, skill) {
    this.a = actor; this.game = game;
    this.lv = BOT_LEVELS[game.botLevel] || BOT_LEVELS.medium;
    this.skill = skill ?? rand(...this.lv.skill);
    this.thinkT = rand(0, 0.3);
    this.target = null; this.goal = null; this.goalKind = null;
    this.strafeDir = pick([-1, 1]); this.strafeT = 0;
    this.holdUntil = 0; this.wantFire = false; this.nextShotAt = 0;
    this.stuckT = 0; this.lastPos = new THREE.Vector3(); this.unstickUntil = 0; this.unstickDir = new THREE.Vector3();
    this.foodLockUntil = 0; this.aimErr = new THREE.Vector3();
    this.pendingDodge = false; this.pendingAlt = false; this.pendingJump = false;
    this.aimYaw = 0;
    this.detourUntil = 0; this.detourSide = 1; this.doubleJumpAt = 0;
    // (0.88) the way to the goal over the map (nav.js)
    this.path = null; this.pathI = 0; this.pathGoal = new THREE.Vector3(); this.planAt = -9; this.pathAt = -9;
    this.onPath = false; this.navDown = false; this.padGoal = null; this.padUntil = 0;
  }

  think() {
    const a = this.a, g = this.game, now = g.time;
    // choose target: whoever hit me recently, else the nearest visible enemy
    let best = null, bestD = this.lv.sight;
    const eye = a.headPos(_v);
    const king = g.arena?.king;
    for (const o of g.actors) {
      if (o === a || !o.alive || g.teammates(a, o)) continue;
      const d = o.pos.distanceTo(a.pos);
      const bias = (o === a.lastHitBy && now - a.lastHitAt < 4 ? 15 : 0) + (king && g.arena.held(o).length ? 20 : 0); // (King of the Utensil: go for whoever holds a Legendary)
      if (d - bias < bestD && hasLineOfSight(eye, o.headPos(_w))) { best = o; bestD = d - bias; }
    }
    if (best && best !== this.target) this.nextShotAt = Math.max(this.nextShotAt, now + this.lv.react); // a moment to react
    this.target = best;

    // goals, most urgent first
    this.goal = null; this.goalKind = null;
    const tide = g.tide;
    const pg = g.pots.active ? g.pots.botGoal(a, this.target, bestD) : null; // Cooking Pot Wars: raid, guard, carry home
    if (pg) {
      this.goal = pg.pos.clone(); this.goalKind = pg.kind; // (0.88: up on a counter: the way there finds the pad)
    }
    else if (tide && Math.hypot(a.pos.x - tide.x, a.pos.z - tide.z) > tide.r - 4) {
      // The safe zone may be up on a counter: then take the spatula pad that lands closest to it.
      const zoneY = groundHeight(tide.x, tide.z, 50);
      let allHigh = zoneY > a.pos.y + 3;
      for (let k = 0; k < 8 && allHigh; k++) { // is any part of the zone down at my level?
        const ang = (k / 8) * Math.PI * 2;
        if (groundHeight(tide.x + Math.cos(ang) * tide.r * 0.8, tide.z + Math.sin(ang) * tide.r * 0.8, a.pos.y + 1) <= a.pos.y + 3) allHigh = false;
      }
      const it = !a.inv.some(Boolean) ? this._nearestItem(40, tide) : null;
      if (it) { this.goal = it.pos; this.goalKind = 'item'; }
      else if (allHigh) { this.goal = new THREE.Vector3(tide.x, zoneY, tide.z); this.goalKind = 'tideUp'; } // (0.88: the way finds the pad)
      else { this.goal = new THREE.Vector3(tide.x, a.pos.y, tide.z); this.goalKind = 'tide'; } // may mean jumping off a counter
    } else if (g.mode === 'chef' && a.hp < a.maxHp * 0.6 && (!this.target || bestD > 14) && this._nearestItem(90)) {
      this.goal = this._nearestItem(90).pos; this.goalKind = 'item'; // hurt: go get a heal cross
    } else if (!a.inv.some(Boolean) || (!this.target && a.inv.filter(Boolean).length < 3)) {
      const it = this._nearestItem(this.target ? 25 : 80);
      if (it) { this.goal = it.pos; this.goalKind = 'item'; }
    }
    // (0.54) King of the Utensil: a Legendary lying about is worth almost anything (unless a fight is right here)
    if (king && !this.goal && !(a.utensils || []).some(isLegendary) && (!this.target || bestD > 7)) {
      let it = null, bd = 160;
      for (const u of g.utensils.pickups) {
        if (!isLegendary(u.id) || (u.noPick === a && now < u.noPickUntil)) continue;
        const d = Math.hypot(u.pos.x - a.pos.x, u.pos.z - a.pos.z);
        if (d < bd) { bd = d; it = u; }
      }
      if (it) { this.goal = it.pos.clone(); this.goalKind = 'item'; }
    }
    // (0.79) Gone Rotten: the Fresh run from the Rotten and claim the zone; the Rotten hunt the nearest Fresh
    const A = g.arena;
    if (A?.rottenMode && g.state === 'play' && A.rot.roles && !(this.goalKind === 'item' && !a.inv.some(Boolean))) {
      if (a.rotten) {
        let prey = null, pd = Infinity;
        for (const o of g.actors) {
          if (o === a || !o.alive || o.rotten) continue;
          const Z = A.zonePos(), inZone = Z && Math.hypot(o.pos.x - Z.x, o.pos.z - Z.z) < 9 ? 25 : 0; // (whoever is claiming the zone first)
          const d = o.pos.distanceTo(a.pos) - inZone;
          if (d < pd) { pd = d; prey = o; }
        }
        if (prey) { this.goal = prey.pos.clone(); this.goalKind = 'hunt'; }
      } else {
        let th = null, td = Infinity;
        for (const o of g.actors) { if (!o.alive || !o.rotten) continue; const d = o.pos.distanceTo(a.pos); if (d < td) { td = d; th = o; } }
        const Z = A.zonePos(), inZone = Z && Math.hypot(a.pos.x - Z.x, a.pos.z - Z.z) < 6;
        // run when one is close (braver bots hold the zone a little longer)
        if (th && td < (inZone ? 6 + (1 - this.skill) * 4 : 12 + this.skill * 3)) {
          _w.set(a.pos.x - th.pos.x, 0, a.pos.z - th.pos.z).normalize();
          if (Z) { _q.set(Z.x - a.pos.x, 0, Z.z - a.pos.z).normalize(); if (_q.dot(_w) > -0.2) _w.addScaledVector(_q, 0.4).normalize(); } // (away, and round toward the zone if that's not toward them)
          const B = FLOOR_BOUNDS;
          this.goal = new THREE.Vector3(clamp(a.pos.x + _w.x * 16, B.minX + 4, B.maxX - 4), a.pos.y, clamp(a.pos.z + _w.z * 16, B.minZ + 4, B.maxZ - 4)); this.goalKind = 'flee';
          if (td < 5 && Math.random() < 0.5) this.pendingDodge = true;
        } else if (Z) {
          this.goal = Z.clone(); this.goalKind = 'zone';
        }
      }
    }
    // No utensil yet: go open a delivery box (or grab a utensil lying on the floor).
    if (!this.goal && !a.utensil && a.inv.some(Boolean) && (!this.target || bestD > 16)) {
      const u = g.utensils.nearestFor(a, this.target ? 30 : 70);
      if (u) { this.goal = u.pos.clone(); this.goalKind = 'item'; }
    }
    // Nobody in sight: go hunting. Titans can hear the fighting across the kitchen.
    if (!this.goal && !this.target && a.inv.some(Boolean)) {
      let prey = null, pd = Infinity;
      for (const o of g.actors) {
        if (o === a || !o.alive || now - o.noiseAt > 6 || g.teammates(a, o)) continue; // only hunt Titans making noise
        const d = o.pos.distanceTo(a.pos);
        if (d < pd) { pd = d; prey = o; }
      }
      if (prey) { this.goal = prey.pos.clone(); this.goalKind = 'hunt'; } // (0.88: up high: the way there finds a pad, not just any pad)
    }
    // (0.88) the way couldn't get up there: the spatula pad picked for it, until it's been taken
    if (this.padGoal && now < this.padUntil && this.goal && this.goal.y > a.pos.y + 3) { this.goal = this.padGoal; this.goalKind = 'pad'; }
    else this.padGoal = null;
    const hn = g.world.nearestHoney(a.pos);
    if (!this.goal && a.glaze < 40 && hn && hn.h.cap > 30 && hn.d < 40 && (!this.target || bestD > 18)) {
      this.goal = new THREE.Vector3(hn.h.x, hn.h.y, hn.h.z); this.goalKind = 'honey';
    }

    // heal with a banana when hurt and not under pressure
    const bananaSlot = a.inv.findIndex((s) => s && s.id === 'banana');
    if (a.hp < a.maxHp * 0.6 && bananaSlot >= 0 && (!this.target || bestD > 14) && !a.eat && g.mode !== 'chef') {
      a.select(bananaSlot);
      this.pendingAlt = true;
      this.foodLockUntil = now + 1.4;
    } else if (this.target && now > this.foodLockUntil && !a.charging) {
      this._chooseFood(bestD);
    }
    this._ult(bestD); // the held food's big move, when it fits

    // dodge incoming food
    for (const p of g.projectiles.list) {
      if (p.owner === a) continue;
      _w.subVectors(a.pos, p.pos);
      const d = _w.length();
      if (d > 10 || d < 0.5) continue;
      const along = _w.dot(p.vel) / (d * (p.vel.length() || 1));
      if (along > 0.85 && Math.random() < Math.min(0.95, this.skill * 0.55 * this.lv.dodge)) { this.pendingDodge = true; break; }
    }

    // stuck detection
    if (a.pos.distanceTo(this.lastPos) < 0.4 && (this.goal || this.target) && a.onGround) this.stuckT += 0.25;
    else this.stuckT = 0;
    this.lastPos.copy(a.pos);
    if (this.stuckT > 0.75) {
      this.stuckT = 0;
      const P = this.path, nx = P && P[this.pathI];
      if (nx && nx.how === WALK && g.world.nav) { // (0.88) the way is blocked there (a thin wall the map missed): mark it, find another
        g.world.nav.block(this.pathI > 0 ? P[this.pathI - 1].node : P.start, nx.node);
        this.path = null; this.planAt = -9;
      } else {
        this.unstickUntil = now + 0.8; this.pendingJump = true;
        // (0.88: toward open space, not just anywhere)
        let bestD = -1;
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2 + rand(0, 0.4);
          _q.set(Math.cos(ang), 0, Math.sin(ang)); _w.set(a.pos.x, a.pos.y + 1, a.pos.z);
          const d = raycastWorld(_w, _q, 8) + rand(0, 1);
          if (d > bestD) { bestD = d; this.unstickDir.copy(_q); }
        }
        this.path = null;
      }
    }
    // fresh aim error per decision (worse at range, better with skill)
    const err = (1.25 - this.skill) * 2.8 + bestD * 0.03 * (1.1 - this.skill * 0.5);
    this.aimErr.set(rand(-1, 1), rand(-0.6, 0.6), rand(-1, 1)).multiplyScalar(err);
  }

  // Ultimate alts (0.31): when the moment is right for the food in hand, use its alt.
  _ult(d) {
    const a = this.a, g = this.game, now = g.time, t = this.target;
    const s = a.selected();
    if (!s || this.pendingAlt || a.channel || a.eat || a.inTurret || now < (a.altReadyAt[s.id] || 0)) return;
    if (Math.random() > 0.2 + this.skill * 0.45) return; // not at every chance
    const dy = t ? t.pos.y - a.pos.y : 0, n = (k) => s.inf || s.count >= k;
    switch (s.id) {
      case 'tomato': if (t && d > 3 && d < 11 && Math.abs(dy) < 2 && a.stamina > 30) this.pendingAlt = true; break; // tackle
      case 'ice': if (t && d > 7 && d < 26 && n(3)) this.pendingAlt = true; break; // storm on them
      case 'watermelon': // jump, then smash down on them
        if (t && d < 10 && Math.abs(dy) < 3) { if (a.onGround) { this.pendingJump = true; this.smashAt = now + 0.45; } else this.pendingAlt = true; }
        break;
      case 'soda': if (t && d < 5 && a.onGround) this.pendingAlt = true; break; // blast off from right next to them
      case 'grapes': if (t && d > 6 && d < 22) this.pendingAlt = true; break;
      case 'pineapple': if (t && d > 3 && d < 18 && Math.abs(dy) < 2.5) this.pendingAlt = true; break;
      case 'jelly': if (t && dy > 6 && d < 30) this.pendingAlt = true; break; // a pad up to them
      case 'carrot': { // warp into the safe zone, or away when nearly out
        if (!n(3)) break;
        const T = g.tide, B = FLOOR_BOUNDS;
        if (T && T.r < 300 && Math.hypot(a.pos.x - T.x, a.pos.z - T.z) > T.r + 15) {
          a.tpAim = new THREE.Vector3(T.x, groundHeight(T.x, T.z, 60), T.z); this.pendingAlt = true;
        } else if (t && a.hp < a.maxHp * 0.3 && d < 14) {
          const x = clamp(a.pos.x - ((t.pos.x - a.pos.x) / (d || 1)) * 35, B.minX + 5, B.maxX - 5), z = clamp(a.pos.z - ((t.pos.z - a.pos.z) / (d || 1)) * 35, B.minZ + 5, B.maxZ - 5);
          a.tpAim = new THREE.Vector3(x, groundHeight(x, z, a.pos.y + 2), z); this.pendingAlt = true;
        }
        break;
      }
      case 'blueberry': {
        const near = g.actors.filter((o) => o !== a && o.alive && !g.teammates(a, o) && o.pos.distanceTo(a.pos) < 12).length;
        if (n(30) && (near >= 2 || (t && d < 8))) this.pendingAlt = true;
        break;
      }
      case 'chili': if (t && d < 6.5) this.pendingAlt = true; break; // flamethrower range
      case 'cucumber': if (t && d < 3.2 && Math.abs(dy) < 2) this.pendingAlt = true; break; // (0.83) close enough to swing the bat
      default: break;
    }
  }

  // (0.88) The way to the goal over the map's navigation grid (nav.js), and following it: planned again when
  // the goal moves on, every few seconds, and after getting stuck; it takes shortcuts where the way ahead is
  // clear and on one level, jumps (twice for a high one) where it goes up, steps off where it goes down,
  // and walks onto a spatula pad to fly where that goes. Sets mv; false: no way (steer straight at it).
  _follow(now, it, mv) {
    const a = this.a, g = this.game, W = g.world, goal = this.goal;
    const nav = W.nav || (W.nav = new NavGrid(W));
    const stale = !this.path || this.pathGoal.distanceToSquared(goal) > 9 || now > this.pathAt + 2.5;
    if (stale && now > this.planAt + 0.4 && a.onGround && nav.plannedAt !== now) { // (one bot plans a step: no hitch)
      nav.plannedAt = now;
      this.planAt = now; this.pathAt = now; this.pathGoal.copy(goal); this.pathI = 0;
      this.path = nav.find(a.pos, goal, { anyLevel: this.goalKind === 'tide' });
      // it can't get up there (no way found): the spatula pad that lands nearest it, for a while
      if (this.path && !this.path.complete && goal.y > a.pos.y + 3 && this.goalKind !== 'pad') {
        this._goPad(goal);
        if (this.goalKind === 'pad') { this.padGoal = this.goal; this.padUntil = now + 10; this.path = null; return false; }
      }
    }
    const P = this.path;
    if (!P || !P.length) return false;
    if (now < a.padUntil) { this.flown = true; return true; } // (0.88) flying off a spatula pad: hands off till it lands
    if (this.flown) { this.flown = false; this.path = null; this.planAt = -9; return false; } // (landed: plan from here)
    // the waypoints already reached (on their level; a spot on a pad isn't "reached": the pad flings you)
    while (this.pathI < P.length) {
      const w = P[this.pathI], dx = w.x - a.pos.x, dz = w.z - a.pos.z;
      if (nav.pad[w.node] < 0 && dx * dx + dz * dz < 2.2 && Math.abs(w.y - a.pos.y) < 1.4) this.pathI++; else break;
    }
    if (this.pathI >= P.length) return false; // (there: the last bit straight at it)
    const nx = P[this.pathI];
    if (nav.pad[nx.node] >= 0) { // onto the pad: right to its middle (from its rim you'd walk off before it flings you)
      let pad = null, pd = Infinity;
      for (const p of W.pads) { const d = Math.hypot(p.x - nx.x, p.z - nx.z); if (d < pd) { pd = d; pad = p; } }
      if (pad) { mv.set(pad.x - a.pos.x, 0, pad.z - a.pos.z); this.onPath = true; return true; }
    }
    // a shortcut: the furthest of the next few waypoints on this level that's in a clear straight line
    let k = this.pathI;
    if (this.lookP === P && this.lookK > this.pathI && now < this.lookT) k = this.lookK; // (worked out 5 times a second)
    else if (a.onGround && nx.how === WALK) {
      for (let j = this.pathI + 1; j < Math.min(P.length, this.pathI + 7); j++) {
        const w = P[j];
        if (w.how !== WALK || Math.abs(w.y - a.pos.y) > 0.7) break;
        _q.set(w.x - a.pos.x, 0, w.z - a.pos.z);
        const len = _q.length();
        if (len < 0.1) { k = j; continue; }
        _q.divideScalar(len);
        _r.set(-_q.z * 0.4, 0, _q.x * 0.4); // (both shoulders clear, not just the middle)
        let clear = true;
        for (const sd of [-1, 1]) { _w.set(a.pos.x + _r.x * sd, a.pos.y + 1, a.pos.z + _r.z * sd); if (raycastWorld(_w, _q, len) < len) { clear = false; break; } }
        if (!clear) break;
        let flat = true; // (and no hole or step in between)
        for (const f of [0.33, 0.66]) if (Math.abs(groundHeight(a.pos.x + _q.x * len * f, a.pos.z + _q.z * len * f, a.pos.y + 0.6) - a.pos.y) > 0.7) { flat = false; break; }
        if (!flat) break;
        k = j;
      }
      this.lookP = P; this.lookK = k; this.lookT = now + 0.2;
    }
    const w = P[k];
    mv.set(w.x - a.pos.x, 0, w.z - a.pos.z);
    this.onPath = true;
    // up: jump when close (twice for a high one; not without the stamina: wait for it)
    if ((nx.how === JUMP || nx.how === JUMP2) && nx.y > a.pos.y + STEP_UP) {
      const d = Math.hypot(nx.x - a.pos.x, nx.z - a.pos.z), high = nx.how === JUMP2 || nx.y > a.pos.y + NAV_JUMP;
      if (a.onGround && d < 3.4) {
        if (a.stamina < (high ? 45 : 20)) mv.set(0, 0, 0);
        else { it.jump = true; if (high) this.doubleJumpAt = now + 0.32; }
      }
    }
    if (nx.how === DROP || nx.y < a.pos.y - 2.5) this.navDown = true;
    return true;
  }

  _goPad(toward = null) {
    const a = this.a;
    let best = null, bd = Infinity;
    for (const p of this.game.world.pads) {
      const d = toward
        ? p.target.distanceTo(toward) + Math.hypot(a.pos.x - p.x, a.pos.z - p.z) * 0.3
        : Math.hypot(a.pos.x - p.x, a.pos.z - p.z) + rand(0, 40); // not always the same pad
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { this.goal = new THREE.Vector3(best.x, FLOOR_Y, best.z); this.goalKind = 'pad'; }
  }

  _nearestItem(maxD, insideTide = null) {
    const a = this.a;
    let best = null, bd = maxD;
    for (const it of this.game.items.pickables()) {
      if (Math.abs(it.pos.y - a.pos.y) > (this.game.world.nav ? 8 : 3)) continue; // (0.88: up a jump or two: the way there jumps)
      if (insideTide && Math.hypot(it.pos.x - insideTide.x, it.pos.z - insideTide.z) > insideTide.r) continue;
      const d = it.pos.distanceTo(a.pos);
      const wants = it.id === 'heal' ? a.hp < a.maxHp : a.inv.some((s) => !s || (s.id === it.id && s.count < FOODS[it.id].maxStack));
      if (d < bd && wants) { bd = d; best = it; }
    }
    return best;
  }

  _chooseFood(d) {
    const a = this.a, t = this.target;
    let bestI = -1, bestS = -1;
    a.inv.forEach((s, i) => {
      if (!s) return;
      const r = RANGE[s.id];
      let score = d >= r[0] && d <= r[1] ? r[2] : 0.4;
      if (s.id === 'ice' && t.isFrozen()) score = 0.2;
      if ((s.id === 'carrot' || s.id === 'tomato') && t.isFrozen()) score += 1.5; // shatter combo
      if (s.id === 'cheese' && d > 12 && !a.shieldUp) score = 2.6; // advance behind the shield
      if (i === a.sel) score += 0.6; // avoid swap lockouts
      score += Math.random() * 0.4;
      if (score > bestS) { bestS = score; bestI = i; }
    });
    if (bestI >= 0 && bestI !== a.sel) a.select(bestI);
    this.foodLockUntil = this.game.time + rand(1.2, 2.2);
  }

  intent(dt) {
    const a = this.a, g = this.game, now = g.time;
    this.thinkT -= dt;
    if (this.thinkT <= 0) { this.think(); this.thinkT = this.lv.think; }
    const it = { moveX: 0, moveZ: 0, sprint: false, jump: false, dodge: false, primary: false, alt: false, ladle: false, slot: -1, cycle: 0 };
    const t = this.target && this.target.alive ? this.target : null;
    const slot = a.selected();
    const food = slot ? FOODS[slot.id] : null;

    // ---- movement
    const mv = _v.set(0, 0, 0);
    this.onPath = false; this.navDown = false;
    if (this.goal) {
      if (!this._follow(now, it, mv)) mv.set(this.goal.x - a.pos.x, 0, this.goal.z - a.pos.z);
      it.sprint = Math.hypot(this.goal.x - a.pos.x, this.goal.z - a.pos.z) > 6;
    } else if (t) {
      const r = LEG_RANGE[a.utensil] || RANGE[slot?.id] || [8, 20];
      const want = (r[0] + Math.min(r[1], 30)) / 2;
      _w.set(t.pos.x - a.pos.x, 0, t.pos.z - a.pos.z);
      const d = _w.length() || 1;
      _w.divideScalar(d);
      const approach = clamp((d - want) / 6, -1, 1);
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeDir *= -1; this.strafeT = rand(0.8, 2.4); }
      mv.set(_w.x * approach - _w.z * this.strafeDir * 0.8, 0, _w.z * approach + _w.x * this.strafeDir * 0.8);
      if (Math.random() < dt * 0.35) { it.jump = true; if (Math.random() < 0.35) this.doubleJumpAt = now + 0.4; }
    } else {
      // wander toward the middle of the tide circle
      const tide = g.tide;
      mv.set((tide ? tide.x : 0) - a.pos.x + Math.sin(now * 0.3 + a.id) * 20, 0, (tide ? tide.z : 0) - a.pos.z + Math.cos(now * 0.23 + a.id) * 12);
    }
    if (now < this.unstickUntil) mv.copy(this.unstickDir);
    if (this.goalKind === 'pot' && g.pots.inReach(a, this.goal)) { // at an enemy pot: stand and swing the ladle
      mv.set(0, 0, 0);
      it.ladle = true;
    } else if (this.goalKind === 'guard' && Math.hypot(this.goal.x - a.pos.x, this.goal.z - a.pos.z) < 3.5) mv.set(0, 0, 0);
    else if (this.goalKind === 'zone' && Math.hypot(this.goal.x - a.pos.x, this.goal.z - a.pos.z) < 4) mv.set(0, 0, 0); // (0.79: in the zone: stay put)

    // Walls in the way (the island, the fridge, chairs): follow the wall until the way is clear.
    if (this.goal && !this.onPath && mv.lengthSq() > 1e-4) { // (0.88: only off the planned way)
      _q.copy(mv).setY(0).normalize();
      _w.set(a.pos.x, a.pos.y + 1, a.pos.z);
      if (raycastWorld(_w, _q, 5) < 5) {
        if (now > this.detourUntil) this.detourSide = pick([-1, 1]);
        this.detourUntil = now + 1.2;
      }
      if (now < this.detourUntil) mv.set(-_q.z * this.detourSide, 0, _q.x * this.detourSide).addScaledVector(_q, 0.15);
    }

    // Don't walk off a counter or the table unless the goal (or the target) is down there.
    if (a.onGround && a.pos.y > FLOOR_Y + 2 && mv.lengthSq() > 1e-4) {
      const wantDown = this.navDown || (!this.onPath && (this.goalKind === 'tide' || (this.goal && this.goal.y < a.pos.y - 3))) || (t && t.pos.y < a.pos.y - 3 && !this.goal);
      if (!wantDown) {
        _w.copy(mv).normalize();
        const gh = groundHeight(a.pos.x + _w.x * 3, a.pos.z + _w.z * 3, a.pos.y + 0.6);
        if (a.pos.y - gh > 3) { mv.set(-_w.x, 0, -_w.z).add(_q.set(-_w.z * this.strafeDir, 0, _w.x * this.strafeDir)); }
      }
    }
    for (const b of g.world.burners) {
      if (b.state === 'off' || Math.abs(a.pos.y - b.y) > 2) continue;
      _w.set(a.pos.x - b.x, 0, a.pos.z - b.z);
      const d = _w.length();
      if (d < b.r + 3) mv.addScaledVector(_w.normalize(), 3);
    }
    if (mv.lengthSq() > 1e-4) { mv.normalize(); it.moveX = mv.x; it.moveZ = mv.z; }

    // ---- aiming and throwing
    const legend = g.utensils.legend, stream = legend.isStream(a) && food && g.utensils.works(a, slot.id);
    if (t && food && a.canControl() && (stream || a.utensil === 'gold-mitt') && g.utensils.works(a, slot.id)) {
      // (0.54) a Legendary torch or blender: hold it on them (the beam: right on them; it hits at once);
      // (0.57) the Mitt: a dead-straight shot at their chest, a touch ahead of them, when it can see them
      const R = LEG_RANGE[a.utensil], from = a.handPos(_w);
      _aim.copy(t.pos).setY(t.pos.y + 1).add(_q.copy(this.aimErr).multiplyScalar(a.utensil === 'gold-blender' ? 0.8 : 0.5));
      if (a.utensil === 'gold-blender') { // (0.66) a bot's beam isn't glued on: it swings after them at a human pace and wobbles
        if (!this.beamAim || this.beamT !== t) { this.beamAim = (this.beamAim || new THREE.Vector3()).copy(from).addScaledVector(a.aimDir, from.distanceTo(_aim)); this.beamT = t; this.beamFrom = now + 0.6 - 0.3 * this.skill; } // (and a moment to react)
        this.beamAim.lerp(_aim, 1 - Math.exp(-(1.1 + 1.6 * this.skill) * dt)); // (a moving Titan slips off it)
        _aim.copy(this.beamAim);
        _aim.x += Math.sin(now * 2.7 + this.skill * 9) * 0.7; _aim.y += Math.sin(now * 3.9) * 0.4; _aim.z += Math.cos(now * 2.3) * 0.7;
      }
      if (a.utensil === 'gold-mitt') _aim.addScaledVector(t.vel, (from.distanceTo(_aim) / BAL.mitt.speed + BAL.mitt.charge * 0.3) * this.skill);
      a.aimDir.subVectors(_aim, from).normalize(); a.aimPoint.copy(_aim);
      a.yaw = this.aimYaw = yawOf(a.aimDir.x, a.aimDir.z);
      a.botTarget = t;
      const d = from.distanceTo(_aim), sees = hasLineOfSight(from, _q.copy(t.pos).setY(t.pos.y + 1));
      if (stream) it.primary = d <= R[2] && (sees || a.utensil === 'gold-torch' && d < 6) && !(a.utensil === 'gold-blender' && now < (this.beamFrom || 0));
      else if (d <= R[2] && sees && now > this.nextShotAt && now >= a.recoverUntil && !a.charging) { it.primary = !a.primaryPrev; this.nextShotAt = now + 0.3; }
    } else if (t && food && a.canControl()) {
      const from = a.handPos(_w);
      _aim.copy(t.pos).setY(t.pos.y + (food.profile === 'line' ? 1.0 : 0.8));
      const d = from.distanceTo(_aim);
      let speed = food.speed || 25;
      if (a.utensil === 'gold-cream' && g.utensils.works(a, slot.id)) speed *= 0.92;
      const tFlight = d / speed;
      _aim.addScaledVector(t.vel, tFlight * this.skill).add(this.aimErr);
      a.botTarget = t;
      if (food.profile === 'lob') {
        solveLob(from, _aim, speed, G * (food.gravity ?? 1), a.aimDir);
      } else if (food.profile === 'line' || food.profile === 'spray' || food.profile === 'auto') {
        _aim.y += 0.5 * G * (food.gravity ?? 0.3) * tFlight * tFlight;
        a.aimDir.subVectors(_aim, from).normalize();
      } else if (food.profile === 'seek') {
        a.aimDir.subVectors(_aim, from).normalize();
        a.aimDir.y += 0.15; a.aimDir.normalize();
      } else if (food.profile === 'return') {
        a.aimDir.subVectors(_aim, from).normalize();
        const off = -(food.curve || 0) * (d / speed) * 0.5; // counter the banana's drift
        const c = Math.cos(off), s = Math.sin(off);
        const x = a.aimDir.x * c - a.aimDir.z * s, z = a.aimDir.x * s + a.aimDir.z * c;
        a.aimDir.x = x; a.aimDir.z = z; a.aimDir.normalize();
      } else {
        a.aimDir.subVectors(_aim, from).setY(0).normalize();
      }
      a.aimPoint.copy(_aim);
      this.aimYaw = yawOf(a.aimDir.x, a.aimDir.z);
      a.yaw = this.aimYaw;

      const r = RANGE[slot.id] || [0, 30];
      const inRange = d <= r[1] * 1.15; // no minimum: point-blank throws are fine
      if (slot.id === 'cheese') {
        if (!a.shieldUp && d > 12 && now > this.nextShotAt) { this.pendingAlt = true; this.nextShotAt = now + 1; }
        else if (d < 13 && now > this.nextShotAt) { it.primary = true; this.nextShotAt = now + rand(0.6, 1.2); }
      } else if (food.auto) { // blueberries: fire in bursts
        if (this.burstEnd && now > this.burstEnd) { this.burstEnd = 0; this.nextShotAt = now + rand(0.4, 0.9) * (1.4 - this.skill) * this.lv.fire; }
        else if (this.burstEnd) it.primary = true;
        else if (inRange && now > this.nextShotAt) { this.burstEnd = now + rand(0.6, 1.2); it.primary = true; }
      } else if (slot.id === 'peel') {
        if (d < 7 && now > this.nextShotAt) { it.primary = true; this.nextShotAt = now + 2; }
      } else if (food.charge > 0 || this.game.utensils.botHold(a, food) > 0) {
        if (a.charging) it.primary = now < this.holdUntil;
        else if (inRange && now > this.nextShotAt && now >= a.recoverUntil) {
          it.primary = true;
          // full charge matches the aim solution; a utensil that needs a longer hold gets it
          this.holdUntil = now + Math.max(food.charge * rand(1.02, 1.15), this.game.utensils.botHold(a, food));
          this.nextShotAt = now + food.recovery + rand(0.5, 1.4) * (1.4 - this.skill) * this.lv.fire;
        }
      } else if (inRange && now > this.nextShotAt) {
        it.primary = true;
        this.nextShotAt = now + food.recovery + rand(0.5, 1.4) * (1.4 - this.skill) * this.lv.fire;
      }
    } else {
      if (mv.lengthSq() > 0.01) a.yaw = yawOf(mv.x, mv.z);
      if (a.charging) it.primary = false;
    }
    if (it.ladle) a.yaw = yawOf(this.goal.x - a.pos.x, this.goal.z - a.pos.z); // face the pot

    if (this.pendingDodge) {
      it.dodge = true;
      const f = forwardOf(a.yaw, _v);
      it.moveX = -f.z * this.strafeDir; it.moveZ = f.x * this.strafeDir;
      this.pendingDodge = false;
    }
    if (this.pendingAlt) { it.alt = true; this.pendingAlt = false; }
    if (this.smashAt && now >= this.smashAt) { // Melon Smash: at the top of the jump
      this.smashAt = 0;
      if (!a.onGround && a.selected()?.id === 'watermelon') it.alt = true;
    }
    if (this.pendingJump) { it.jump = true; this.pendingJump = false; this.doubleJumpAt = now + 0.35; } // hop over whatever is in the way
    if (this.doubleJumpAt && now >= this.doubleJumpAt) { it.jump = true; this.doubleJumpAt = 0; }
    // dash to cover long distances quickly
    if (this.goal && !it.dodge && a.onGround && Math.hypot(this.goal.x - a.pos.x, this.goal.z - a.pos.z) > 25 && Math.random() < dt * 0.9) it.dodge = true;
    return it;
  }
}
