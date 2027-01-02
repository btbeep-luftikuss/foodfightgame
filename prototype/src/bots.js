// Bot brains: pick a target, pick the right food for the range, lead shots with the
// same ballistic math the projectiles use, strafe, dodge, loot and heal.
import * as THREE from 'three';
import {
  STEP,
  G, FLOOR_Y, FLOOR_BOUNDS, clamp, rand, pick, yawOf, forwardOf, hasLineOfSight, solveLob, groundHeight, raycastWorld, table,
} from './core.js';
import { FOODS, stackMax } from './foods.js';
import { MAX_HP } from './actors.js';
import { isLegendary } from './utensils.js';
import { BAL } from './legendary.js';
import { nextCircle, RING } from './lunchbox.js';
import { NavGrid, NAV_JUMP, WALK, JUMP, JUMP2, DROP } from './nav.js';

// (0.54) Where a bot wants to be with a Legendary in hand (min, max metres), and how far it fires it.
const LEG_RANGE = { 'gold-torch': [3, 9, 11], 'gold-blender': [8, 26, 33], 'gold-mitt': [10, 50, 90] };

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _aim = new THREE.Vector3(), _q = new THREE.Vector3(), _nv = new THREE.Vector3(), _r = new THREE.Vector3(), _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _p3 = new THREE.Vector3();

export const BOT_NAMES = ['Pip', 'Crouton', 'Waffles', 'Nibbles', 'Sprout', 'Mochi', 'Biscuit', 'Pickles', 'Dumpling', 'Truffle', 'Nacho', 'Gnocchi', 'Tofu', 'Pretzel', 'Kiwi', 'Muffin'];

// Preferred engagement ranges per food [min, max, score].
const RANGE = {
  carrot: [20, 70, 2.7], tomato: [6, 28, 2.6], ice: [5, 24, 2.3], soda: [5, 22, 2.5],
  banana: [5, 34, 2.1], cheese: [4, 20, 2.4], peel: [0, 7, 1.2],
  grapes: [2, 14, 2.6], chili: [6, 40, 2.5], cookie: [5, 30, 1.9], watermelon: [4, 22, 2.4],
  pineapple: [6, 24, 2.4], jelly: [5, 22, 2.1], blueberry: [2, 35, 2.7], cucumber: [14, 55, 2.7], // (1.2: it grows as it flies) (0.83: a rocket: never up close, its blast hurts you too)
};

// Bot difficulty (picked on the menu): how sharp, quick, far-sighted, trigger-happy and nimble bots are.
// (0.95) react is a person's now (it was 0.3 and 0.1); settle: seconds of clear sight until their aim is at its
// best; mob: how many of them go for the same player at once.
export const BOT_LEVELS = table({
  easy: { name: 'Easy', skill: [0.1, 0.35], think: 0.45, sight: 45, react: 0.9, fire: 2, dodge: 0.5, settle: 2.5, mob: 1 },
  medium: { name: 'Medium', skill: [0.3, 0.75], think: 0.25, sight: 65, react: 0.45, fire: 1.35, dodge: 1, settle: 1.5, mob: 2 },
  hard: { name: 'Hard', skill: [0.75, 0.95], think: 0.15, sight: 80, react: 0.28, fire: 0.75, dodge: 1.5, settle: 0.9, mob: 3 },
});

// (0.95) Something to throw? (a leftover peel is only a trap: a bot with one used to count itself armed)
const NO_MARK = new Set(['peel', 'cheese', 'jelly', 'watermelon', 'pineapple']); // (2.0: not spent on a switch)
const armed = (a) => a.inv.some((s) => s && s.id !== 'peel');
const foodsOf = (a) => a.inv.reduce((n, s) => n + (s && s.id !== 'peel' ? 1 : 0), 0);
// (0.95) A habit each, for the whole match (dealt out evenly, kept through a respawn): the Brawler fights close
// and dashes in; the Sniper keeps the long shots and moves on after two; the Trickster lives on traps and super
// moves; the Scavenger loots first, opens boxes and runs sooner.
export const TRAITS = [{ id: 'brawler', name: 'Brawler' }, { id: 'sniper', name: 'Sniper' }, { id: 'trickster', name: 'Trickster' }, { id: 'scavenger', name: 'Scavenger' }];
const DEALS = new WeakMap(); // game -> this match's deal
function traitFor(a, g) {
  const key = `${g.matchNo || 0}:${g.round?.id ?? ''}`;
  let d = DEALS.get(g);
  if (d?.key !== key) {
    d = { key, by: new Map(), left: [] };
    DEALS.set(g, d);
  }
  let t = d.by.get(a.id);
  if (!t) {
    if (!d.left.length) d.left = [...TRAITS].sort(() => Math.random() - 0.5);
    d.by.set(a.id, (t = d.left.pop()));
  }
  return t;
}
const LONG = new Set(['carrot', 'cucumber']), TRICKS = new Set(['ice', 'jelly', 'banana', 'peel']);
const HEAVY = new Set(['cheese', 'watermelon', 'pineapple', 'cucumber', 'soda']); // (0.95: a wind-up you can see before these)
// (0.95) How sure the aim is on one Titan: off by twice its error at first, easing to 0.65 of it; a dash or a
// double jump throws it back to 1.5 (SHAKEN: as far along as that).
const aimScale = (u) => 2 - 1.35 * (1 - (1 - Math.min(1, u)) ** 2), SHAKEN = 0.206;
// (0.95) Whose turn it is on a player: player -> [{ b: the brain, since, until }]; and who's waiting for one
const TURNS = new WeakMap(), WAITING = new WeakMap();
const HITTERS = new Set(['carrot', 'watermelon', 'cheese', 'pineapple', 'cucumber']); // (0.98: what to break the ice with)
const safeSpot = (T, x, z, m = 4) => !T || Math.hypot(x - T.x, z - T.z) < T.r - m;
const flatD = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

export class BotBrain {
  constructor(actor, game, skill) {
    this.a = actor; this.game = game;
    this.lv = BOT_LEVELS[game.arena?.cakeMode ? game.arena.cake.rules.bots : game.botLevel] || BOT_LEVELS.medium;
    this.skill = skill ?? rand(...this.lv.skill);
    this.trait = traitFor(actor, game); // (0.95)
    this.thinkT = rand(0, 0.3);
    this.target = null; this.goal = null; this.goalKind = null;
    this.strafeDir = pick([-1, 1]); this.strafeT = 0;
    this.holdUntil = 0; this.nextShotAt = 0;
    this.stuckT = 0; this.lastPos = new THREE.Vector3(); this.unstickUntil = 0; this.unstickDir = new THREE.Vector3();
    this.foodLockUntil = 0; this.aimErr = new THREE.Vector3();
    this.pendingDodge = false; this.pendingAlt = false; this.pendingJump = false;
    this.aimYaw = 0;
    this.detourUntil = 0; this.detourSide = 1; this.doubleJumpAt = 0;
    // (0.88) the way to the goal over the map (nav.js)
    this.path = null; this.pathI = 0; this.pathGoal = new THREE.Vector3(); this.planAt = -9; this.pathAt = -9;
    this.onPath = false; this.navDown = false; this.padGoal = null; this.padUntil = 0;
    this.seenAt = 0; this.lostAt = -99; this.lastT = null; this.sureT = 0; this.errOf = null; this.err = new THREE.Vector3(); this.errPhase = rand(0, 6); // (0.95) the aim on this target
    this.tDash = false; this.tAir = 0; this.restUntil = 0; // (its dashes and double jumps; my rest between turns on a player)
    this.met = new WeakSet(); this.warnSide = 0; this.warnOff = 1.5; this.recSeen = 0; // (players I've fired a warning at, or who've hit me)
    this.retreatUntil = 0; this.retreatNext = 0; this.fleeGoal = new THREE.Vector3(); // (0.95) hurt: breaking off
    this.shots = 0; this.moveTo = null; this.moveUntil = 0; this.windFor = null; this.windAt = 0; this.leap = null; this.hop = null; this.hopAt = 0; this.seek = null; this.seekT = 0; this.slamBy = 0; this.tIced = false; // (0.95) a sniper's next spot; a heavy throw's wind-up; the jump into a Melon Smash
    this.toldAt = -99; this.askAt = 0; // (0.95) the ! and ? over my head
    this.seenPos = new THREE.Vector3(); this.seenWho = null; this.seenT = -99; // (0.98) where I last saw them
    this.keep = 0; this.wantItem = null; this.noWay = null; this.blockT = 0; this.flyId = null; this.flyAt = 0; this.flyOk = true; // (0.98) staying on an errand; food that can't get there from here
    this.haz = []; this.hazKnown = new WeakMap(); this.roundT = 0; this.roundRest = 0; this.tJuiced = false; // (0.98) traps and fires I've noticed
    this.leave = null; this.leaveAt = 0; this.dodgeAt = 0; this.dodgeX = 0; this.dodgeZ = 0; // (0.95) a trap to leave behind; a dash with a direction
  }

  think() {
    if (this.game.arena?.cakeMode) return this.game.arena.cake.think(this); // (1.6)
    const a = this.a, g = this.game, now = g.time;
    // choose target: whoever hit me recently, else the nearest visible enemy
    let best = null, bestD = this.lv.sight;
    const eye = a.headPos(_v);
    const king = g.arena?.king, was = this.goalKind, wasGoal = this.goal, small = g.world.small;
    for (const o of g.actors) {
      if (o === a || !o.alive || g.teammates(a, o)) continue;
      if (now < (o.spawnShieldUntil || 0) && o.pos.distanceToSquared(a.pos) > 64) continue; // (0.98: just back in: nothing hurts them yet)
      if (!o.isBot && !this._turnOpen(o, now)) continue; // (0.95: enough of us on that player already)
      const d = o.pos.distanceTo(a.pos);
      const bias = (o === a.lastHitBy && now - a.lastHitAt < 4 ? 15 : 0) + (king && g.arena.held(o).length ? 20 : 0) + (g.utensils.goldBox?.holder === o ? 25 : 0)
        + (1 - o.hp / o.maxHp) * 6 + (o === this.target ? 3 : 0) + (o.isFrozen() || now < o.trippedUntil ? 5 : 0) + (g.teamSize > 1 && this._mates(o, now) ? 8 : 0); // (0.98: finish who's nearly out, stay on who I'm on, jump on who's down, and fight whoever my team fights) // (King of the Utensil: go for whoever holds a Legendary; 0.95: stop whoever is opening the Golden Lunchbox)
      if (d - bias < bestD && hasLineOfSight(eye, o.headPos(_w))) { best = o; bestD = d - bias; }
    }
    if (best) bestD = best.pos.distanceTo(a.pos); // (0.98: how far they really are)
    const pressD = best && best === a.lastHitBy && now - a.lastHitAt < 3 ? bestD - 12 : bestD; // (... and how close it feels while they're hitting me: no time to eat or shop)
    if (best !== this.target) this._newTarget(best, now);
    this.target = best;
    if (best) { this.seenPos.copy(best.pos); this.seenPos.x += best.vel.x * 0.6; this.seenPos.z += best.vel.z * 0.6; this.seenWho = best; this.seenT = now; }
    this._notice();
    if (best && !best.isBot) this._takeTurn(best, now);
    this._tells(now);
    if (a.lastHitBy && !a.lastHitBy.isBot && now - a.lastHitAt < 4) this.met.add(a.lastHitBy);

    // goals, most urgent first
    this.goal = null; this.goalKind = null; let heal = null;
    const tide = g.tide, food = armed(a), threat = g.state === 'drop' ? null : this.target; // (0.95: still dropping in: nobody throws yet, so loot)
    const safe = this._safeZone(tide), scav = this.trait.id === 'scavenger', gold = food && g.utensils.lunch.timed && g.utensils.lunch.has(a); // (gold: a Legendary on the clock: use it while it lasts)
    const pg = g.pots.active ? g.pots.botGoal(a, this.target, bestD) : null; // Cooking Pot Wars: raid, guard, carry home
    if (pg) {
      this.goal = pg.pos.clone(); this.goalKind = pg.kind; // (0.88: up on a counter: the way there finds the pad)
    }
    else if (safe) {
      // The safe zone may be up on a counter: then take the spatula pad that lands closest to it.
      const zoneY = groundHeight(safe.x, safe.z, 50);
      let allHigh = zoneY > a.pos.y + 3;
      for (let k = 0; k < 8 && allHigh; k++) { // is any part of the zone down at my level?
        const ang = (k / 8) * Math.PI * 2;
        if (groundHeight(safe.x + Math.cos(ang) * safe.r * 0.8, safe.z + Math.sin(ang) * safe.r * 0.8, a.pos.y + 1) <= a.pos.y + 3) allHigh = false;
      }
      const it = !food ? this._nearestItem(40, safe) : null;
      if (it) { this.goal = it.pos; this.goalKind = 'item'; }
      else if (allHigh) { this.goal = new THREE.Vector3(safe.x, zoneY, safe.z); this.goalKind = 'tideUp'; } // (0.88: the way finds the pad)
      else { this.goal = new THREE.Vector3(safe.x, small ? 0 : a.pos.y, safe.z); this.goalKind = 'tide'; } // may mean jumping off a counter
    } else if (!gold && this._retreat(now, threat, bestD, tide)) {
      this.goal = this.fleeGoal; this.goalKind = 'retreat';
    } else if (g.endless && a.hp < a.maxHp * 0.6 && (!this.target || pressD > 14) && this._nearestItem(90)) {
      this.goal = this._nearestItem(90).pos; this.goalKind = 'item'; // hurt: go get a heal cross
    } else if (food && this._wantsBox(tide)) { // (0.95) the Golden Lunchbox
      this.goal = g.utensils.goldBox.pos; this.goalKind = 'box';
    } else if (!gold && (g.mode === 'classic' || small) && a.hp < a.maxHp - 20 && (!this.target || pressD > 11) && (heal = this._nearestItem(a.hp < a.maxHp * 0.6 ? 38 : 15, null, 'heal'))) {
      this.goal = heal.pos; this.goalKind = 'item'; // (1.3.6) a green cross a splatted Titan left
    } else if (food && !gold && a.hp < a.maxHp * 0.75 && (!threat || pressD > 18) && this._mend(now)) { // (0.95: hurt and left alone: honey or a banana first)
    } else if (!food || (!gold && !threat && foodsOf(a) < 3) || (threat && pressD > (scav ? 9 : 12) && foodsOf(a) < (scav ? 3 : 2))) {
      // (0.95) nothing to throw: the nearest food, whoever is about (it only looked 25 m, and fought on with a peel);
      // down to one kind with nobody close: a top-up from what's near
      const it = this._nearestItem(!food ? 90 : threat ? (scav ? 35 : 20) : 80);
      if (it) { this.goal = it.pos; this.goalKind = 'item'; }
    }
    if (!food && threat && this.goal) { // (0.95) caught with nothing: leave a peel behind, and jink out of their aim on the way
      if (bestD < 22) this._leaveBehind(now);
      if (bestD < 40 && now > this.dodgeAt && a.stamina > 45) {
        _w.subVectors(a.pos, threat.pos); const d = _w.length() || 1;
        if (_w.dot(threat.aimDir) / d > 0.975 && Math.random() < 0.35 + this.skill * 0.5) {
          const gx = this.goal.x - a.pos.x, gz = this.goal.z - a.pos.z, sd = -threat.aimDir.z * gx + threat.aimDir.x * gz >= 0 ? 1 : -1; // (across their aim, to the side the food is on)
          this.dodgeX = -threat.aimDir.z * sd; this.dodgeZ = threat.aimDir.x * sd; this.pendingDodge = true; this.dodgeAt = now + rand(1.2, 2.2);
        }
      }
    }
    // (0.54) King of the Utensil: a Legendary lying about is worth almost anything (unless a fight is right here)
    if ((king || g.utensils.lunch.timed) && !this.goal && !(a.utensils || []).some(isLegendary) && (!this.target || bestD > 7)) {
      let it = null, bd = king ? 160 : 45; // (0.95: Classic too, from closer: a Golden Lunchbox's)
      for (const u of g.utensils.pickups) {
        if (!isLegendary(u.id) || (u.noPick === a && now < u.noPickUntil)) continue;
        const d = Math.hypot(u.pos.x - a.pos.x, u.pos.z - a.pos.z);
        if (d < bd) { bd = d; it = u; }
      }
      if (it) { this.goal = it.pos.clone(); this.goalKind = 'item'; }
    }
    if (g.arena?.rottenMode) g.arena.rot.think(this, now, food); // (0.97) Gone Rotten: hunt, or claim, fight and run (rotten.js)
    // No utensil yet: go open a delivery box (or grab a utensil lying on the floor).
    if (!this.goal && !a.utensil && food && !a.rotten && (!threat || pressD > (scav ? 9 : 16))) {
      const u = g.utensils.nearestFor(a, threat ? (scav ? 45 : 30) : 70);
      if (u) { this.goal = u.pos.clone(); this.goalKind = 'item'; }
    }
    // (0.98) halfway to some food or honey: carry on, unless they're close (it turned round every time someone came in sight)
    const errand = (k) => k === 'item' || k === 'honey';
    if ((!this.goal || (food && errand(this.goalKind) && this.goalKind !== was)) && now < this.keep && wasGoal && errand(was) && (!threat || pressD > 9) && (was === 'honey' ? a.glaze < 90 : g.items.list.includes(this.wantItem) && wasGoal === this.wantItem.pos)) { this.goal = wasGoal; this.goalKind = was; }
    else if (errand(this.goalKind) && was !== this.goalKind) this.keep = now + 2;
    // (0.98) they slipped out of sight: look where they went (not the Fresh: nobody goes looking for a Rotten Titan)
    const hunted = g.arena?.rottenMode && !a.rotten;
    if (!this.goal && !this.target && food && !hunted && this.seenWho && now - this.seenT < 5) {
      const o = this.seenWho;
      if (!o.alive || a.hp < a.maxHp * 0.35 || flatD(a.pos, this.seenPos) < 3 || !safeSpot(tide, this.seenPos.x, this.seenPos.z, 1) || (!o.isBot && !this._turnOpen(o, now))) this.seenWho = null;
      else { this.goal = this.seenPos; this.goalKind = 'hunt'; }
    }
    if (!this.goal && !this.target && food && g.teamSize > 1) { // (0.98) a teammate is under fire: go and help
      let bd = 70;
      for (const m of g.actors) if (m !== a && m.alive && g.teammates(a, m) && m.lastHitBy?.alive && now - m.lastHitAt < 3) { const d = flatD(m.pos, a.pos); if (d < bd && d > 6) { bd = d; this.goal = m.pos.clone(); this.goalKind = 'hunt'; } }
    }
    // Nobody in sight: go hunting. Titans can hear the fighting across the kitchen.
    if (!this.goal && !this.target && food) {
      let prey = null, pd = Infinity;
      for (const o of g.actors) {
        if (o === a || !o.alive || now - o.noiseAt > 6 || g.teammates(a, o) || (!o.isBot && !this._turnOpen(o, now))) continue; // only hunt Titans making noise (0.95: and whose turn it is)
        const d = o.pos.distanceTo(a.pos);
        if (d < pd) { pd = d; prey = o; }
      }
      if (prey) { this.goal = prey.pos.clone(); this.goalKind = 'hunt'; } // (0.88: up high: the way there finds a pad, not just any pad)
    }
    if (!this.goal && !this.target && food && g.arena?.crumbMode) { // (2.2) Last Crumb: all quiet? Off to where the nearest of them was a few seconds ago (the tables are bigger now)
      if (now > this.seekT || !this.seek || flatD(a.pos, this.seek) < 3) { let bd = Infinity; this.seek = null; this.seekT = now + rand(3, 5); for (const o of g.actors) { if (o === a || !o.alive || (!o.isBot && !this._turnOpen(o, now))) continue; const d = o.pos.distanceTo(a.pos); if (d < bd) { bd = d; this.seek = o.pos.clone(); } } }
      if (this.seek) { this.goal = this.seek; this.goalKind = 'hunt'; }
    }
    if (!this.goal && this.moveTo && threat) { // (0.95) a Sniper moves on after two shots
      if (now < this.moveUntil && flatD(a.pos, this.moveTo) > 1.5) { this.goal = this.moveTo; this.goalKind = 'move'; } else this.moveTo = null;
    }
    if (!this.goal && threat && food && !hunted && this.trait.id !== 'sniper' && !a.charging) { // (0.98) too far for what I hold: go to them by a way that gets there
      const r = RANGE[a.selected()?.id];
      if (r && bestD > r[1] * 1.15 + (was === 'close' ? -3 : 2)) { this.goal = threat.pos; this.goalKind = 'close'; }
    }
    // (0.88) the way couldn't get up there: the spatula pad picked for it, until it's been taken
    if (this.padGoal && now < this.padUntil && this.goal && this.goal.y > a.pos.y + 3) { this.goal = this.padGoal; this.goalKind = 'pad'; }
    else this.padGoal = null;
    const hn = g.world.nearestHoney(a.pos);
    if (!this.goal && a.glaze < 40 && hn && hn.h.cap > 30 && hn.d < 40 && (!this.target || pressD > 18)) {
      this.goal = new THREE.Vector3(hn.h.x, hn.h.y, hn.h.z); this.goalKind = 'honey';
    }

    if (small || (g.world.prop && a.pos.y > -4)) { if (this.mark && now > this.markBy) this.mark = null; g.world.gim?.think(this, now, bestD); } // (2.0: the map's gimmick: somewhere to go, or a switch to hit)
    // heal with a banana when hurt and not under pressure
    const bananaSlot = a.inv.findIndex((s) => s && s.id === 'banana');
    if (a.hp < a.maxHp * 0.7 && bananaSlot >= 0 && !a.eat && !this.leap && (!this.target || pressD > (this.goalKind === 'retreat' ? 10 : 13)) && !g.endless) {
      a.select(bananaSlot);
      this.pendingAlt = true;
      this.foodLockUntil = now + 1.4;
    } else if (this.target && now > this.foodLockUntil && !a.charging) {
      this._chooseFood(bestD);
    }
    if (this.goalKind !== 'retreat') this._ult(bestD); // the held food's big move, when it fits
    if (threat && !this.goal && food) { // (0.95) habits in a fight
      if (this.trait.id === 'brawler' && bestD > 8 && bestD < 22 && a.stamina > 60 && now > this.dodgeAt && Math.random() < 0.8 * this.lv.think) {
        this.dodgeX = threat.pos.x - a.pos.x; this.dodgeZ = threat.pos.z - a.pos.z; this.pendingDodge = true; this.dodgeAt = now + rand(1.5, 3); // (dash in)
      } else if (this.trait.id === 'sniper' && bestD < 13 && a.stamina > 60 && now > this.dodgeAt && Math.random() < 0.2 && safeSpot(tide, a.pos.x * 2 - threat.pos.x, a.pos.z * 2 - threat.pos.z)) {
        this.dodgeX = a.pos.x - threat.pos.x; this.dodgeZ = a.pos.z - threat.pos.z; this.pendingDodge = true; this.dodgeAt = now + rand(1.5, 3); // (dash back out)
      } else if (this.trait.id === 'trickster' && bestD < 13 && Math.random() < 0.12 && a.inv.some((s) => s && s.id === 'peel')) this._leaveBehind(now);
    }

    // dodge incoming food
    for (const p of g.projectiles.list) {
      if (p.owner === a || p.done || p.stuck || p.attached || g.teammates(a, p.owner)) continue;
      if (p.life < this.lv.react) continue; // (0.95: nobody dodges what they can't have seen yet)
      const eta = this._comes(p);
      if (eta < 0) continue;
      if (p.roll && eta > 0.5) continue; // (0.98: a melon or a cheese rolling in: wait for it, and hop over)
      if (Math.random() < Math.min(0.95, this.skill * 0.55 * this.lv.dodge)) {
        if (p.roll && a.onGround && Math.random() < 0.7) this.pendingJump = true; else this._sidestep(p);
        break;
      }
    }

    // stuck detection
    if (a.pos.distanceTo(this.lastPos) < 0.4 && (this.goal || this.target) && a.onGround && !this._waits()) this.stuckT += 0.25;
    else this.stuckT = 0;
    this.lastPos.copy(a.pos);
    // (0.95) right up against a counter the way can start on top of it: step out into the open and plan again
    const N = g.world.nav, off = a.onGround && N && this.path?.start != null && N.h[this.path.start] > a.pos.y + 3 && now > this.unstickUntil + 0.5;
    if (off) {
      let far = -1;
      for (let k = 0; k < 8; k++) { // (whichever way there's floor on my level on the map, and the clearest)
        const an = (k / 8) * Math.PI * 2, x = Math.cos(an), z = Math.sin(an), n = N.spotAt(a.pos.x + x * 3.4, a.pos.z + z * 3.4, a.pos.y, 0);
        if (n < 0 || Math.abs(N.h[n] - a.pos.y) > 1) continue;
        const d = raycastWorld(_w.set(a.pos.x, a.pos.y + 1, a.pos.z), _q.set(x, 0, z), 8);
        if (d > far) { far = d; this.unstickDir.copy(_q); }
      }
      this.unstickUntil = now + 0.45; this.path = null; this.planAt = now + 0.05; this.stuckT = 0;
    } else if (this.stuckT > 0.75) {
      this.stuckT = 0;
      const P = this.path, nx = P && P[this.pathI];
      if (nx && nx.how === WALK && g.world.nav && !g.world.gim?.frame?.(a.pos.x, a.pos.y, a.pos.z, _q)) { // (0.88) the way is blocked there (a thin wall the map missed): mark it, find another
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
  }

  // ---------------------------------------------------------------- (0.95) fair fights
  // Someone new in my sights (or nobody): a moment to react, and the aim starts over (half way, if it's the same
  // Titan back within 3 s).
  _newTarget(o, now) {
    const was = this.target;
    if (was) { this.lastT = was; this.lostAt = now; }
    if (!o) return;
    const back = o === this.lastT && now - this.lostAt < 3;
    this.nextShotAt = Math.max(this.nextShotAt, now + this.lv.react * (back ? 0.5 : 1)); // a moment to react
    this.seenAt = now;
    this.sureT *= back ? 0.5 : 0;
    if (!back) this._newErr();
    this.errOf = o; this.tDash = o.dashT > 0; this.tAir = o.airJumps || 0;
    this.warnSide = 0; this.warnOff = rand(1.2, 1.8);
  }
  _newErr() { this.err.set(rand(-1, 1), rand(-0.6, 0.6), rand(-1, 1)); }
  // One error per target (it was a new one every think, so deaths felt like dice): worse at range, better with
  // skill, and it closes in the longer they're in clear sight. It sways a little; a dash shakes it off.
  _aimStep(t, d, dt, now, sniping = false) {
    if (this.errOf !== t) return;
    this.sureT += dt;
    const dash = t.dashT > 0, air = t.airJumps || 0;
    if ((dash && !this.tDash) || air > this.tAir) { this.sureT = Math.min(this.sureT, this.lv.settle * SHAKEN); this._newErr(); }
    this.tDash = dash; this.tAir = air;
    const w = now * 1.4 + this.errPhase, e = this.err, sk = this.skill * (sniping ? 0.3 : 1); // (a carrot is the hardest to place)
    this.aimErr.set(e.x * 0.8 + Math.sin(w) * 0.4, e.y * 0.8 + Math.sin(w * 1.3) * 0.2, e.z * 0.8 + Math.cos(w * 0.9) * 0.4)
      .multiplyScalar(((1.25 - sk) * 2.8 + d * 0.03 * (1.1 - sk * 0.5)) * aimScale(this.sureT / this.lv.settle));
  }
  // The first throw at a player who hasn't hit me goes past them, on the side they'll see it: it says "look out".
  _warns(t) { return !t.isBot && !this.met.has(t); }
  _warnAim(t, from, food) {
    _q.set(t.pos.z - from.z, 0, from.x - t.pos.x).normalize(); // (across the line between us)
    if (!this.warnSide) {
      const run = t.vel.x * _q.x + t.vel.z * _q.z, f = forwardOf(t.yaw, _r), see = f.x * _q.x + f.z * _q.z;
      this.warnSide = Math.sign(Math.abs(run) > 1.5 ? run : Math.abs(see) > 0.2 ? see : rand(-1, 1)) || 1; // (ahead of them if they run, else where they look)
    }
    const off = this.warnOff + (food.profile === 'roll' ? 0.5 : food.profile === 'spray' ? 0.5 : food.auto ? 0.3 + from.distanceTo(t.pos) * 0.03 : 0);
    _aim.addScaledVector(_q, this.warnSide * off).addScaledVector(this.aimErr, 0.08);
    if (food.profile === 'lob') _aim.y += 0.5; // (past them, not at their feet)
  }
  // At most 1, 2 or 3 of us (the difficulty) on one player at a time, for 3 to 4 s each; the others find someone
  // else, or food. Whoever the player hits may answer at once: the one longest at it makes room. Not with 3 or
  // fewer Titans left, nor for the Rotten, who hunt.
  _limited() { const g = this.game; return !g.arena?.rottenMode && g.actors.reduce((n, o) => n + (o.alive ? 1 : 0), 0) > 3; }
  _turns(o) {
    const g = this.game;
    let l = TURNS.get(o);
    if (!l) TURNS.set(o, (l = []));
    for (let i = l.length - 1; i >= 0; i--) { const b = l[i].b; if (b.target !== o || !b.a.alive || g.brains.get(b.a) !== b) l.splice(i, 1); }
    return l;
  }
  _angry(o, now) { return this.a.lastHitBy === o && now - this.a.lastHitAt < 3; }
  _turnOpen(o, now) {
    if (!this._limited()) return true;
    const l = this._turns(o), mine = l.find((e) => e.b === this);
    if (mine) {
      if (now < mine.until || now - (WAITING.get(o) ?? -9) > 1) return true; // (my turn, or nobody else wants it)
      this.restUntil = now + rand(2, 3);
      return false;
    }
    if (l.length < this.lv.mob) return now > this.restUntil || this._angry(o, now);
    if (o.pos.distanceToSquared(this.a.pos) < this.lv.sight ** 2) WAITING.set(o, now);
    return this._angry(o, now) && l.some((e) => now > e.since + 1 && !e.b._angry(o, now));
  }
  _takeTurn(o, now) {
    if (!this._limited()) return;
    const l = this._turns(o);
    if (l.some((e) => e.b === this)) return;
    while (l.length >= this.lv.mob) { // (they hit me: my turn)
      let k = -1;
      for (let i = 0; i < l.length; i++) if (!l[i].b._angry(o, now) && (k < 0 || l[i].since < l[k].since)) k = i;
      if (k < 0) { this._newTarget(null, now); this.target = null; return; }
      const b = l[k].b; b._newTarget(null, now); b.target = null; b.restUntil = now + rand(2, 3); l.splice(k, 1);
    }
    l.push({ b: this, since: now, until: now + rand(3, 4) });
  }
  // A heavy throw that goes at once is wound up first: the arm goes back for 0.35 s, for all to see.
  _wound(now, dt) {
    const a = this.a, s = a.selected();
    if (this.windFor !== s || now - this.windAt > 1.2) { this.windFor = s; this.windAt = now; }
    if (now - this.windAt >= 0.35) { this.windFor = null; return true; }
    a.charging = true; a.chargeT += dt;
    return false;
  }
  // A throw just went out.
  _threw(now, t, slot) {
    if (this.trait.id === 'sniper' && t && slot && !FOODS[slot.id].auto && slot.id !== 'peel' && ++this.shots >= 2) this._moveOn(t, now);
    if (t && slot?.id !== 'peel' && !(slot && FOODS[slot.id].auto)) this.met.add(t); // (the berries' warning is their whole first burst)
  }

  // ---------------------------------------------------------------- (0.98) thinking ahead
  // Is my team on them already (or are they on one of us)?
  _mates(o, now) {
    const a = this.a, g = this.game;
    for (const m of g.actors) if (m !== a && m.alive && g.teammates(a, m) && flatD(m.pos, a.pos) < 50 && ((m.lastHitBy === o && now - m.lastHitAt < 3) || g.brains.get(m)?.target === o)) return true;
    return false;
  }
  // Will this food land on me, or right beside me? The seconds until then, or -1.
  _comes(p) {
    const a = this.a, dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, d = Math.hypot(dx, dz), v = Math.hypot(p.vel.x, p.vel.z);
    if (d > 10 || d < 0.5 || v < 3) return -1;
    const along = (dx * p.vel.x + dz * p.vel.z) / v, t = along / v;
    if (along <= 0 || Math.abs(dx * p.vel.z - dz * p.vel.x) / v > p.radius + 1.7) return -1; // (going past)
    const y = p.pos.y + p.vel.y * t - (p.roll ? 0 : 0.5 * G * p.gravity * t * t) - a.pos.y;
    return y > 3.2 || (y < -4 && !p.roll && p.pos.y < a.pos.y) ? -1 : t;
  }
  // A dash out of its line, on the side it isn't on, where there's floor and room.
  _sidestep(p) {
    const a = this.a, v = Math.hypot(p.vel.x, p.vel.z) || 1, nx = -p.vel.z / v, nz = p.vel.x / v, T = this.game.tide;
    const side = (a.pos.x - p.pos.x) * nx + (a.pos.z - p.pos.z) * nz >= 0 ? 1 : -1;
    this.pendingDodge = true;
    for (const s of [side, -side]) {
      const x = nx * s, z = nz * s;
      if (raycastWorld(_p1.set(a.pos.x, a.pos.y + 1, a.pos.z), _p2.set(x, 0, z), 3.5) < 3.5) continue;
      if (Math.abs(groundHeight(a.pos.x + x * 4, a.pos.z + z * 4, a.pos.y + 0.6) - a.pos.y) > 1.5 || !safeSpot(T, a.pos.x + x * 4, a.pos.z + z * 4, 0)) continue;
      this.dodgeX = x; this.dodgeZ = z;
      return;
    }
  }
  // Would this food get to them, the way it flies or rolls, or is there a wall, a table leg, a step in between?
  _gets(now, id, food, from, speed, to) {
    if (this.flyId === id && now < this.flyAt) return this.flyOk;
    this.flyId = id; this.flyAt = now + 0.15;
    const a = this.a, dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1, D = d - 1.6;
    let ok = true;
    if (D <= 0.3) return (this.flyOk = true);
    if (food.profile === 'roll') {
      _p2.set(dx / d, 0, dz / d);
      ok = raycastWorld(_p1.set(from.x, a.pos.y + 0.7, from.z), _p2, D) >= D;
      for (let k = 1; k <= 3 && ok; k++) if (Math.abs(groundHeight(from.x + dx * k / 3, from.z + dz * k / 3, a.pos.y + 0.6) - a.pos.y) > 0.9) ok = false;
    } else if (food.profile === 'lob') {
      const g = G * (food.gravity ?? 1), v = speed, hs = v * Math.hypot(a.aimDir.x, a.aimDir.z) || 1, T = D / hs, n = d > 14 ? 5 : 3;
      _p1.copy(from);
      for (let k = 1; k <= n && ok; k++) {
        const t = T * k / n;
        _p3.set(from.x + a.aimDir.x * v * t, from.y + a.aimDir.y * v * t - 0.5 * g * t * t, from.z + a.aimDir.z * v * t);
        const len = _p2.subVectors(_p3, _p1).length();
        if (raycastWorld(_p1, _p2.divideScalar(len || 1), len) < len - 0.05) ok = false;
        _p1.copy(_p3);
      }
    } else ok = raycastWorld(_p1.copy(from), _p2.subVectors(to, from).normalize(), D) >= D;
    return (this.flyOk = ok);
  }
  // Nothing gets through from here: another food, and a step to the side it's open from.
  _reroute(now, id, t, d) {
    const a = this.a;
    this.blockT = 0; this.noWay = { id, until: now + 2 };
    if (!a.charging && now >= a.swapLockUntil) this._chooseFood(d);
    const wx = (t.pos.x - a.pos.x) / d, wz = (t.pos.z - a.pos.z) / d;
    for (const s of [this.strafeDir, -this.strafeDir]) {
      const x = a.pos.x - wz * s * 3, z = a.pos.z + wx * s * 3;
      if (raycastWorld(_p1.set(a.pos.x, a.pos.y + 1, a.pos.z), _p2.set(-wz * s, 0, wx * s), 3) < 3) continue;
      if (hasLineOfSight(_p1.set(x, a.pos.y + 1.2, z), _p2.copy(t.pos).setY(t.pos.y + 1))) { this.strafeDir = s; this.strafeT = 1.1; return; }
    }
  }
  // (1.4.5) One of my own team in the way of this throw? It would freeze, trip or burn them. (A lob goes over their heads.)
  _mateInWay(from, to, food) {
    const g = this.game, a = this.a;
    if (!(g.teamSize > 1 || g.arena.rottenMode)) return false;
    const x = to.x - from.x, z = to.z - from.z, l = Math.hypot(x, z);
    if (l < 1.5) return false;
    for (const m of g.actors) {
      if (!m.alive || !g.teammates(a, m)) continue;
      const mx = m.pos.x - from.x, mz = m.pos.z - from.z, k = (mx * x + mz * z) / (l * l);
      if (k < 0 || k > 0.96 || Math.abs(mx * z - mz * x) > l * 0.95 || (food.profile === 'lob' && k > 0.2 && k < 0.8)) continue;
      if (Math.abs(from.y + (to.y - from.y) * k - m.pos.y - 1) < 1.5) return true;
    }
    return false;
  }
  // The traps, fires, webs and spikes near me (1.4.5: my own team's too: they do the same to me), those I've noticed: sharper bots notice more, nobody all of them.
  _notice() {
    const a = this.a, g = this.game, H = this.haz;
    H.length = 0;
    const add = (o, p, r) => {
      if (Math.abs(p.y - a.pos.y) > 2 || flatD(p, a.pos) > 9 + r) return;
      let k = this.hazKnown.get(o);
      if (k === undefined) this.hazKnown.set(o, (k = Math.random() < 0.25 + this.skill * 0.65));
      if (k) H.push({ x: p.x, z: p.z, r });
    };
    for (const t of g.items.traps) if (t.owner !== a) add(t, t.pos, 1.4);
    for (const z of g.spikes) if (z.owner !== a) add(z, z.pos, z.r);
    for (const z of g.utensils.zones) if (z.owner !== a) add(z, z.pos, z.r);
    for (const z of g.world.gim?.danger() || []) if (flatD(z, a.pos) < z.r + 6) H.push(z); // (2.0)
  }
  // Round them: the way bends past each one, never stops, and gives up on it after a while (so nobody stands waiting by a peel).
  _round(mv, now, dt) {
    if (!this.haz.length || now < this.roundRest || !this.a.onGround) return;
    const a = this.a, l = Math.hypot(mv.x, mv.z);
    if (l < 1e-3) return;
    const ux = mv.x / l, uz = mv.z / l;
    let bend = 0;
    for (const h of this.haz) {
      const dx = h.x - a.pos.x, dz = h.z - a.pos.z, along = dx * ux + dz * uz, off = ux * dz - uz * dx, r = h.r + 0.55;
      if (along <= 0 || along > r + 3.5 || Math.abs(off) >= r || dx * dx + dz * dz < h.r * h.r) continue; // (behind me, far off, beside the way, or I'm in it already: straight on out)
      if (this.goalKind === 'item' && this.goal && Math.hypot(this.goal.x - h.x, this.goal.z - h.z) < h.r + 0.4) continue; // (what I'm after lies there)
      const b = (off >= 0 ? -1 : 1) * Math.min(1.8, (r - Math.abs(off)) / Math.max(0.6, along - h.r * 0.5) * 1.6 + 0.15);
      if (Math.abs(b) > Math.abs(bend)) bend = b;
    }
    if (!bend) { this.roundT = Math.max(0, this.roundT - dt * 3); return; }
    if ((this.roundT += dt) > 1.8) { this.roundT = 0; this.roundRest = now + 1; return; }
    mv.set(ux - uz * bend, 0, uz + ux * bend);
  }

  // A dash that way would end in one.
  _intoTrap(x, z) {
    const a = this.a, l = Math.hypot(x, z) || 1;
    for (const h of this.haz) {
      const dx = h.x - a.pos.x, dz = h.z - a.pos.z, along = (dx * x + dz * z) / l;
      if (along > 0 && along < 7 && Math.abs(dx * z - dz * x) / l < h.r + 0.2) return true;
    }
    return false;
  }

  // Ultimate alts (0.31): when the moment is right for the food in hand, use its alt.
  _ult(d) {
    const a = this.a, g = this.game, now = g.time, t = this.target;
    const s = a.selected();
    if (!s || this.pendingAlt || a.channel || a.eat || a.inTurret || now < (a.altReadyAt[s.id] || 0)) return;
    if (s.id !== 'watermelon' && Math.random() > (0.2 + this.skill * 0.45) * (this.trait.id === 'trickster' ? 1.5 : 1)) return; // not at every chance (0.95: a Trickster takes more of them)
    const dy = t ? t.pos.y - a.pos.y : 0, n = (k) => s.inf || s.count >= k;
    switch (s.id) {
      case 'tomato': if (n(2) && t && d > 3 && d < 11 && Math.abs(dy) < 2 && a.stamina > 30) this.pendingAlt = true; break; // tackle
      case 'ice': if (t && d > 7 && d < 26 && n(3)) this.pendingAlt = true; break; // storm on them
      case 'watermelon': // jump, then smash down on them
        // (0.95) only with a real drop under it: a double jump toward them, straight down from the top (intent)
        if (t && now < this.slamBy && a.onGround && !this.leap && d > 3 && d < 12 && Math.abs(dy) < 2 && a.stamina >= 45 && raycastWorld(_w.copy(a.pos).setY(a.pos.y + 1), _q.set(0, 1, 0), 11) >= 11) this.leap = { t0: now, up2: false };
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
      case 'cucumber': if (t && d < 3 && Math.abs(dy) < 2) this.pendingAlt = true; break; // (0.83) close enough to swing the bat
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
    if (W.small && !this.hop && a.onGround && (!P || !P.complete) && now > this.hopAt) { this.hopAt = now + 1.5; const h = nav.hop(a.pos, goal); if (h) this.hop = { ...h, t0: now, up: false }; } // (2.2: cut off on a tin in the gap: over it)
    if (!P || !P.length) return false;
    if (now < a.padUntil) { this.flown = true; return true; } // (0.88) flying off a spatula pad: hands off till it lands
    if (this.flown) { this.flown = false; this.path = null; this.planAt = -9; return false; } // (landed: plan from here)
    // the waypoints already reached (on their level; a spot on a pad isn't "reached": the pad flings you)
    while (this.pathI < P.length) {
      const w = P[this.pathI], dx = w.x - a.pos.x, dz = w.z - a.pos.z;
      if (nav.pad[w.node] < 0 && dx * dx + dz * dz < (W.small ? 0.7 : 2.2) && Math.abs(w.y - a.pos.y) < 1.4) this.pathI++;
      else if (this.haz.length && w.how === WALK && P[this.pathI + 1]?.how === WALK && dx * dx + dz * dz < 20 && this.haz.some((h) => Math.hypot(h.x - w.x, h.z - w.z) < h.r + 0.55)) this.pathI++; // (0.98: that spot is in a trap: on to the next)
      else break;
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
        if (w.how !== WALK || Math.abs(w.y - a.pos.y) > STEP + 0.1) break;
        _q.set(w.x - a.pos.x, 0, w.z - a.pos.z);
        const len = _q.length();
        if (len < 0.1) { k = j; continue; }
        _q.divideScalar(len);
        _r.set(-_q.z * 0.4, 0, _q.x * 0.4); // (both shoulders clear, not just the middle)
        let clear = true;
        for (const sd of [-1, 1]) { _w.set(a.pos.x + _r.x * sd, a.pos.y + 1, a.pos.z + _r.z * sd); if (raycastWorld(_w, _q, len) < len) { clear = false; break; } }
        _w.set(a.pos.x, a.pos.y + 1.85, a.pos.z); if (clear && raycastWorld(_w, _q, len) < len) clear = false; // (0.95: and the head: a mug's handle is open at chest height)
        if (!clear) break;
        let flat = true; // (and no hole or step in between)
        if (this._high()) { for (let s = 0.5; s < len && flat; s += 0.5) for (const sd of [-1.2, 1.2]) if (groundHeight(a.pos.x + _q.x * s + _r.x * sd, a.pos.z + _q.z * s + _r.z * sd, a.pos.y + 0.6, 0.6, 0) < a.pos.y - 0.7) { flat = false; break; } } // (2.0: along an edge: all the way, both feet)
        else for (const f of [0.33, 0.66]) if (Math.abs(groundHeight(a.pos.x + _q.x * len * f, a.pos.z + _q.z * len * f, a.pos.y + 0.6) - a.pos.y) > 0.7) { flat = false; break; }
        if (!flat) break;
        k = j;
      }
      this.lookP = P; this.lookK = k; this.lookT = now + 0.2;
    }
    const w = P[k];
    mv.set(w.x - a.pos.x, 0, w.z - a.pos.z);
    this.onPath = true;
    // up: jump when close (twice for a high one; not without the stamina: wait for it)
    if ((nx.how === JUMP || nx.how === JUMP2) && nx.y > a.pos.y + STEP) {
      const d = Math.hypot(nx.x - a.pos.x, nx.z - a.pos.z), high = nx.how === JUMP2 || nx.y > a.pos.y + NAV_JUMP;
      if (a.onGround && d < 3.4) {
        if (a.stamina < (high ? 45 : 20)) mv.set(0, 0, 0);
        else { it.jump = true; if (high) this.doubleJumpAt = now + 0.32; }
      }
    }
    if (nx.how === DROP || nx.y < a.pos.y - 2.5) this.navDown = true;
    return true;
  }

  // (0.95) The circle to be in: the one around us now, or (the tide about to come in) the next one, which it's
  // time to walk to. null: fine where we are.
  _safeZone(T) {
    if (!T) return null;
    const p = this.a.pos, to = nextCircle(T);
    if (Math.hypot(p.x - T.x, p.z - T.z) > T.r - 4) return T.mode === 'shrink' && to ? to : T;
    return to && (T.mode === 'shrink' || T.t < 12) && Math.hypot(p.x - to.x, p.z - to.z) > Math.max(2, to.r - 3) ? to : null;
  }

  // ---------------------------------------------------------------- (0.95) habits, breaking off, and showing it
  _tells(now) { // '!' as it picks the player out, '?' once it has lost them (for the name over its head)
    const a = this.a, P = this.game.player;
    if (!P || P === a) return;
    if (this.target === P) {
      if (now - this.toldAt > 8) a.tell = { k: '!', until: now + 0.8 };
      this.toldAt = now; this.askAt = 0;
    } else if (now - this.toldAt < 1 && !this.target && P.alive) this.askAt ||= now + 0.6;
    if (this.askAt && now >= this.askAt) { this.askAt = 0; if (!this.target && P.alive) a.tell = { k: '?', until: now + 1.2 }; }
  }
  // Standing still on purpose (not stuck).
  _waits() { return (this.goalKind === 'retreat' || this.goalKind === 'honey' || this.goalKind === 'box') && this.goal && flatD(this.a.pos, this.goal) < (this.goalKind === 'box' ? RING - 0.1 : 2); }
  // The Golden Lunchbox: within 120 m (a run of 14 s: it falls for 8), up to 4 of us (a utensil in hand is no reason
  // not to), and never badly hurt: that only fed the crowd round it, and matches ended early.
  _wantsBox(T) {
    const a = this.a, g = this.game, b = g.utensils.goldBox;
    if (!b || flatD(a.pos, b.pos) > 120 || !safeSpot(T, b.pos.x, b.pos.z, 1) || g.utensils.lunch.has(a) || a.hp < a.maxHp * 0.4) return false;
    let n = 0;
    for (const x of g.brains.values()) if (x !== this && x.goalKind === 'box' && x.a.alive) n++;
    return n < 4;
  }
  // A Sniper's next spot: 9 to 14 m to the side, on this level.
  _moveOn(t, now) {
    const a = this.a, T = this.game.tide, dx = t.pos.x - a.pos.x, dz = t.pos.z - a.pos.z, l = Math.hypot(dx, dz) || 1;
    this.shots = 0;
    for (let k = 0; k < 4; k++) {
      const s = (k % 2 ? -1 : 1) * this.strafeDir * rand(9, 14), x = a.pos.x - (dz / l) * s, z = a.pos.z + (dx / l) * s;
      if (Math.abs(groundHeight(x, z, a.pos.y + 1) - a.pos.y) > 1 || (T && Math.hypot(x - T.x, z - T.z) > T.r - 5)) continue;
      (this.moveTo ||= new THREE.Vector3()).set(x, a.pos.y, z); this.moveUntil = now + 2.5;
      return;
    }
  }
  // Hurt and left alone: honey, else a banana off the floor.
  _mend(now) {
    const a = this.a, g = this.game, T = g.tide, hn = g.world.nearestHoney(a.pos);
    if (hn && a.glaze < 60 && hn.h.cap > 30 && hn.d < 70 && Math.hypot(hn.h.x - T.x, hn.h.z - T.z) < T.r - 2) { this.goal = new THREE.Vector3(hn.h.x, hn.h.y, hn.h.z); this.goalKind = 'honey'; return true; }
    const it = !g.endless && !a.inv.some((s) => s && s.id === 'banana') ? this._nearestItem(60, null, 'banana') : null;
    if (it) { this.goal = it.pos; this.goalKind = 'item'; }
    return !!it;
  }
  // Nearly out, with them not on top of me yet: break off for 3 to 5 s to honey, a banana or behind something,
  // leaving a peel or ice behind (at most once every 20 s; not once the circle is small, and not every time).
  _retreat(now, threat, d, T) {
    const a = this.a, g = this.game;
    if (now < this.retreatUntil) {
      if (threat && d < 4) this.retreatUntil = 0; // (caught: turn and fight)
      else if (flatD(a.pos, this.fleeGoal) < 1.5 && !this.target && a.glaze > 60) this.retreatUntil = Math.min(this.retreatUntil, now + 0.6);
      return now < this.retreatUntil;
    }
    if (!threat || d <= 5 || now < this.retreatNext || a.hp > a.maxHp * (this.trait.id === 'scavenger' ? 0.45 : 0.3) || (T && T.r < 36) || g.arena?.rottenMode || a.carry != null || a.inTurret) return false;
    if (Math.random() > 0.3 + this.skill * 0.5) { this.retreatNext = now + 8; return false; } // (stands and fights this time)
    const at = this._refuge(threat, d, T);
    if (!at) { this.retreatNext = now + 3; return false; }
    this.fleeGoal.copy(at); this.retreatNext = now + 20; this.retreatUntil = now + rand(3, 5); this.leap = null; this.moveTo = null;
    this._leaveBehind(now);
    if (a.stamina > 40) { this.dodgeX = at.x - a.pos.x; this.dodgeZ = at.z - a.pos.z; this.pendingDodge = true; }
    return true;
  }
  _refuge(t, d, T) {
    const a = this.a, g = this.game, ax = (a.pos.x - t.pos.x) / d, az = (a.pos.z - t.pos.z) / d;
    const ok = (x, z) => (!T || Math.hypot(x - T.x, z - T.z) < T.r - 4) && (x - a.pos.x) * ax + (z - a.pos.z) * az > -0.35 * Math.hypot(x - a.pos.x, z - a.pos.z); // (in the circle, and not back through them)
    const hn = g.world.nearestHoney(a.pos);
    if (hn && a.glaze < 60 && hn.h.cap > 30 && hn.d < 40 && ok(hn.h.x, hn.h.z)) return _r.set(hn.h.x, hn.h.y, hn.h.z);
    if (g.endless || g.mode === 'classic' || g.world.small) { const it = this._nearestItem(30, null, 'heal'); if (it && ok(it.pos.x, it.pos.z)) return _r.copy(it.pos); } // (1.3.6)
    if (!g.endless && !a.inv.some((s) => s && s.id === 'banana')) { const it = this._nearestItem(30, null, 'banana'); if (it && ok(it.pos.x, it.pos.z)) return _r.copy(it.pos); }
    let best = -9; // cover: somewhere on this level they can't see, the more away from them the better
    const eye = t.headPos(_w), B = FLOOR_BOUNDS;
    for (let k = 0; k < 12; k++) {
      const an = (k / 12) * Math.PI * 2 + rand(0, 0.5), r = rand(9, 20), x = clamp(a.pos.x + Math.cos(an) * r, B.minX + 3, B.maxX - 3), z = clamp(a.pos.z + Math.sin(an) * r, B.minZ + 3, B.maxZ - 3);
      if (!ok(x, z)) continue;
      const y = groundHeight(x, z, a.pos.y + 1);
      if (Math.abs(y - a.pos.y) > 1.2) continue;
      const s = (hasLineOfSight(eye, _q.set(x, y + 1.5, z)) ? 0 : 2) + ((x - a.pos.x) * ax + (z - a.pos.z) * az) / 20;
      if (s > best) { best = s; _r.set(x, y, z); }
    }
    return best > -9 ? _r : null;
  }
  // Into a Melon Smash: up, up again at the top, over them, and down (only from 5 m or more).
  _leapStep(now, t, it, mv) {
    const a = this.a, L = this.leap;
    if (!t || a.selected()?.id !== 'watermelon' || now > L.t0 + 2.4 || (a.onGround && now > L.t0 + 0.3)) { this.leap = null; return; }
    _q.copy(t.pos).addScaledVector(t.vel, 0.3); mv.set(_q.x - a.pos.x, 0, _q.z - a.pos.z);
    const hd = mv.length();
    if (hd < 1.5) mv.set(-a.vel.x, 0, -a.vel.z);
    if (a.onGround) it.jump = true;
    else if (!L.up2 && now > L.t0 + 0.5 && a.vel.y < 2) { it.jump = true; L.up2 = true; }
    else if (L.up2 && a.vel.y < 1.5) {
      const drop = Math.max(a.fallTop, a.pos.y) - groundHeight(a.pos.x, a.pos.z, a.pos.y);
      if (drop >= 5.2 && hd < 4.5) { it.alt = true; this.leap = null; } else if (a.vel.y < -7) this.leap = null; // (missed them: just land)
    }
  }

  // (0.95) Leave a trap behind for whoever is after us: a peel, or an ice cube to skid on (at most every 5 s).
  _leaveBehind(now) {
    if (this.leave || now < this.leaveAt) return;
    const i = this.a.inv.findIndex((s) => s && s.id === 'peel'), k = i >= 0 ? i : this.a.inv.findIndex((s) => s && s.id === 'ice');
    if (k < 0) return;
    this.leave = { id: this.a.inv[k].id, i: k, until: now + 1.5, rec: this.a.recoverUntil }; this.leaveAt = now + 5;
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

  // (0.95: only: just this food; a Sniper and a Trickster go out of their way for what they like)
  _nearestItem(maxD, insideTide = null, only = null) {
    const a = this.a, T = this.game.tide, likes = this.trait.id === 'sniper' ? LONG : this.trait.id === 'trickster' ? TRICKS : null;
    let best = null, bd = maxD;
    const next = T && (T.mode === 'shrink' || T.t < 15) ? nextCircle(T) : null;
    const foe = this.target?.alive && this.game.state !== 'drop' ? this.target : null;
    for (const it of this.game.items.pickables()) {
      if (only ? it.id !== only : it.id === 'heal' && !this.game.endless) continue; // (1.3.6: Classic: a green cross is no food)
      if (it.spawner?.rule?.bots === 0 || (it.spawner?.rule?.move && !it.slid && this.skill < 0.42) || it.pos.y < -2) continue; // (2.0: a spot they can't get to, or that moves too fast for them)
      if (Math.abs(it.pos.y - a.pos.y) > (this.game.world.nav ? 8 : 3)) continue; // (0.88: up a jump or two: the way there jumps)
      if (insideTide && Math.hypot(it.pos.x - insideTide.x, it.pos.z - insideTide.z) > insideTide.r) continue;
      if (T && Math.hypot(it.pos.x - T.x, it.pos.z - T.z) > T.r - 2) continue; // (0.95: not out in the soap)
      if (next && Math.hypot(it.pos.x - next.x, it.pos.z - next.z) > Math.max(2, next.r - 3)) continue; // (0.98: nor where it's about to be: they went back and forth)
      let d = it.pos.distanceTo(a.pos) * (likes?.has(it.id) ? 0.55 : 1);
      if (it === this.wantItem) d *= 0.75; // (0.98: not from one to the other and back)
      if (foe && !only) { const e = flatD(it.pos, foe.pos); if (e < 9 && e < flatD(a.pos, foe.pos)) d += (9 - e) * 2; } // (0.98: nor right past whoever is after me)
      if (d >= bd) continue;
      const wants = it.id === 'heal' ? a.hp < a.maxHp : (a.inv.some((s) => !s) && !(this.game.arena?.crumbMode && a.inv.some((s) => s?.id === it.id))) || a.inv.some((s) => s && s.id === it.id && s.count < stackMax(it.id, this.game));
      if (wants) { bd = d; best = it; }
    }
    if (!only) this.wantItem = best;
    return best;
  }

  _chooseFood(d) {
    const a = this.a, t = this.target, sniper = this.trait.id === 'sniper', tricks = this.trait.id === 'trickster';
    let bestI = -1, bestS = -9;
    const now = this.game.time, dy = Math.abs(t.pos.y - a.pos.y), has = (f) => a.inv.some((s) => s && f(s.id)), guard = t.shieldUp && this.game._inFront(t, a.pos);
    a.inv.forEach((s, i) => {
      if (!s) return;
      const r = RANGE[s.id];
      let score = d >= r[0] && d <= r[1] ? r[2] : 0.4;
      if (s.id === 'ice' && t.isFrozen()) score = 0.2;
      if (t.isFrozen() && d < 24 && (s.id === 'carrot' || s.id === 'watermelon' || s.id === 'cheese')) score += 2; // shatter combo (0.95: the harder the hit, the better)
      if (s.id === 'chili' && this.game.time < t.juicedUntil && d < 30) score += 2; // (0.95: juice burns)
      if (sniper && LONG.has(s.id)) score += d > 15 ? 1.6 : -0.8; // (0.95: kept for the long shots)
      if (tricks && TRICKS.has(s.id)) score += 0.9;
      if ((s.id === 'cookie' || s.id === 'chili') && this._warns(t)) score -= 2; // (0.95: a warning shot can't be one that homes in)
      if (s.id === 'cheese' && d > 12 && !a.shieldUp) score = 2.6; // advance behind the shield
      const P = FOODS[s.id].profile; // (0.98) think it through:
      if (P === 'roll' && dy > 1.2) score -= 2; // it can't roll up to them
      if (this.noWay?.id === s.id && now < this.noWay.until) score -= 2.5; // there's something in the way
      if (guard) score += s.id === 'pineapple' || s.id === 'jelly' ? 0.8 : P === 'lob' ? 0 : -0.8; // over their shield, not into it
      if (s.id === 'ice' && !t.isFrozen() && d < 24 && has((id) => HITTERS.has(id))) score += 0.7 * (0.4 + this.skill); // freeze them, then the big one
      if (s.id === 'grapes' && now > t.juicedUntil && has((id) => id === 'chili')) score += 0.5 * (0.4 + this.skill); // juice them, then light it
      if (i === a.sel) score += 0.6; // avoid swap lockouts
      score += Math.random() * 0.4;
      if (score > bestS) { bestS = score; bestI = i; }
    });
    if (bestI >= 0 && bestI !== a.sel) a.select(bestI);
    if (a.inv[bestI]?.id === 'watermelon') { if (this.game.time > this.slamBy + 1) this.slamBy = this.game.time + (d < 18 && Math.random() < 0.45 + this.skill * 0.4 ? 3 : 0); } // (0.95: smash down on them, or roll it)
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
    if (a.recoverUntil !== this.recSeen) { if (a.recoverUntil > now) this._threw(now, t, slot); this.recSeen = a.recoverUntil; } // (0.95)
    const iced = !!t && t.isFrozen(); // (0.95) frozen: quick, the hard hitters
    if (iced && !this.tIced && !a.charging && !this.leave && !this.leap && this.goalKind !== 'retreat' && Math.random() < 0.4 + this.skill * 0.6) { this._chooseFood(t.pos.distanceTo(a.pos)); this.nextShotAt = Math.min(this.nextShotAt, now + 0.1); }
    this.tIced = iced;
    const juiced = !!t && now < t.juicedUntil; // (0.98) dripping with juice: the chili, if there is one
    if (juiced && !this.tJuiced && !a.charging && !this.leave && !this.leap && this.goalKind !== 'retreat' && a.inv.some((s) => s?.id === 'chili') && Math.random() < 0.3 + this.skill * 0.6) this._chooseFood(t.pos.distanceTo(a.pos));
    this.tJuiced = juiced;
    if (t) this._aimStep(t, t.pos.distanceTo(a.pos), dt, now, slot?.id === 'carrot');

    // ---- movement
    const mv = _v.set(0, 0, 0);
    this.onPath = false; this.navDown = false;
    if (this.goal) {
      if (!this._follow(now, it, mv)) mv.set(this.goal.x - a.pos.x, 0, this.goal.z - a.pos.z);
      it.sprint = Math.hypot(this.goal.x - a.pos.x, this.goal.z - a.pos.z) > 6;
    } else if (t) {
      const r = !armed(a) ? [35, 45] : LEG_RANGE[a.utensil] || RANGE[slot?.id] || [8, 20]; // (0.95: nothing to throw: back off)
      const T = this.trait.id;
      const want = T === 'sniper' && armed(a) ? (LONG.has(slot?.id) ? 42 : Math.min(r[1], 34)) : (r[0] + Math.min(r[1], 30)) / 2 * (T === 'brawler' ? 0.6 : 1) * (now < this.slamBy ? 0.6 : 1); // (0.95: habits)
      _w.set(t.pos.x - a.pos.x, 0, t.pos.z - a.pos.z);
      const d = _w.length() || 1;
      _w.divideScalar(d);
      const approach = clamp((d - want) / 6, -1, 1);
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeDir *= -1; this.strafeT = rand(0.8, 2.4); }
      mv.set(_w.x * approach - _w.z * this.strafeDir * 0.8, 0, _w.z * approach + _w.x * this.strafeDir * 0.8);
      if (Math.random() < dt * 0.35) { it.jump = true; if (Math.random() < 0.35) this.doubleJumpAt = now + 0.4; }
    } else if (g.arena?.cakeMode) mv.set(0, 0, 0); // (1.6: at its post by the cake: it looks out)
    else {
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
      if (!wantDown && !this._high()) {
        _w.copy(mv).normalize();
        const gh = groundHeight(a.pos.x + _w.x * 3, a.pos.z + _w.z * 3, a.pos.y + 0.6);
        if (a.pos.y - gh > 3) { mv.set(-_w.x, 0, -_w.z).add(_q.set(-_w.z * this.strafeDir, 0, _w.x * this.strafeDir)); }
      }
    }
    if (this._waits()) { const w = now * 1.6 + this.errPhase, r = this.goalKind === 'box' ? 2.05 : 1.4; mv.set(this.goal.x + Math.cos(w) * r - a.pos.x, 0, this.goal.z + Math.sin(w) * r - a.pos.z); if (mv.lengthSq() < 0.15) mv.set(0, 0, 0); it.sprint = false; } // (0.95: in cover, or in the honey: pacing about)
    if (this.leap) this._leapStep(now, t, it, mv); else this._round(mv, now, dt); // (0.98)
    g.world.gim?.steer?.(this, mv, it); // (2.0: round the dishes that ride by)
    if (g.world.gim?.wait(this)) { mv.set(0, 0, 0); it.jump = it.dodge = false; this.pendingJump = this.pendingDodge = false; } // (2.0: standing on something that's about to go off)
    if (this.hop) this._hopStep(now, it, mv);
    else if (this._high() && !a.gliding && now >= a.padUntil) { if (!a.onGround) this._catchOn(now, it, mv); else if (!this.onPath || now < this.unstickUntil) this._mind(mv, it); else this._sure(mv, it); } // (2.0: down there is out of the round)
    for (const b of g.world.burners) {
      if (b.state === 'off' || Math.abs(a.pos.y - b.y) > 2) continue;
      _w.set(a.pos.x - b.x, 0, a.pos.z - b.z);
      const d = _w.length();
      if (d < b.r + 3) mv.addScaledVector(_w.normalize(), 3);
    }
    if (mv.lengthSq() > 1e-4) { mv.normalize(); it.moveX = mv.x; it.moveZ = mv.z; }

    // ---- aiming and throwing
    const calm = g.state !== 'drop' && !this.leap && (this.goalKind !== 'retreat' || (t && flatD(a.pos, this.goal) < 2)); // (0.95) nobody throws before the fight is on, in a leap, or running away
    if (this.leave && (now > this.leave.until || a.recoverUntil > this.leave.rec + 1e-3 || a.inv[this.leave.i]?.id !== this.leave.id)) this.leave = null;
    const legend = g.utensils.legend, stream = legend.isStream(a) && food && g.utensils.works(a, slot.id);
    if (this.leave && g.state !== 'drop' && a.canControl()) { // (0.95) a peel or a sheet of ice right behind us, without stopping
      const L = this.leave;
      if (a.sel !== L.i) { a.select(L.i); it.primary = false; } else if (now >= a.swapLockUntil && now >= a.recoverUntil) {
        const l = Math.hypot(a.vel.x, a.vel.z), f = l > 1 ? _q.set(-a.vel.x / l, 0, -a.vel.z / l) : forwardOf(a.yaw, _q).negate();
        a.aimDir.set(f.x, L.id === 'ice' ? -0.12 : 0, f.z).normalize(); a.aimPoint.copy(a.pos).addScaledVector(f, 7);
        a.yaw = yawOf(f.x, f.z);
        it.primary = L.id === 'ice' ? !a.charging || a.chargeT < 0.2 : !a.primaryPrev;
      }
    } else if (t && food && calm && a.canControl() && (stream || a.utensil === 'gold-mitt') && g.utensils.works(a, slot.id)) {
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
    } else if (this.mark && food && calm && slot.id !== 'peel' && a.canControl()) this._hitMark(now, it, food, slot);
    else if (t && food && calm && !(slot.id === 'watermelon' && now < this.slamBy) && a.canControl()) {
      const from = a.handPos(_w);
      _aim.copy(t.pos).setY(t.pos.y + (food.profile === 'line' ? 1.0 : 0.8)); if (t.isBug) t.center(_aim); // (1.6)
      const d = from.distanceTo(_aim);
      let speed = food.speed || 25;
      if (a.utensil === 'gold-cream' && g.utensils.works(a, slot.id)) speed *= 0.92;
      const tFlight = d / speed;
      const warn = slot.id !== 'peel' && this._warns(t); // (0.95: the first one goes past a player)
      _aim.addScaledVector(t.vel, tFlight * (warn ? 1 : slot.id === 'carrot' ? this.skill * 0.6 : this.skill)); // (0.95: a carrot is nearly there at once: it needn't lead so well)
      if (warn) this._warnAim(t, from, food); else _aim.add(this.aimErr);
      a.botTarget = warn ? null : t; // (and nothing homes in on them)
      if (food.profile === 'lob') {
        solveLob(from, _aim, speed, G * (food.gravity ?? 1), a.aimDir);
      } else if (food.profile === 'line' || food.profile === 'spray' || food.profile === 'auto') {
        _aim.y += 0.5 * G * (food.gravity ?? 0.3) * tFlight * tFlight;
        a.aimDir.subVectors(_aim, from).normalize();
      } else if (food.profile === 'seek') {
        a.aimDir.subVectors(_aim, from).normalize();
        if (!warn) { a.aimDir.y += 0.15; a.aimDir.normalize(); }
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
      // (0.98) nothing in the way of it? (1 in 8 throws went into a wall); nor at someone just back in, still protected
      const gets = slot.id === 'peel' || this._gets(now, slot.id, food, from, speed, _aim) && (g.arena?.cakeMode || !this._mateInWay(from, _aim, food)), inRange = d <= r[1] * 1.15 && gets && now >= (t.spawnShieldUntil || 0); // no minimum: point-blank throws are fine
      if (gets) this.blockT = Math.max(0, this.blockT - dt * 2); else if ((this.blockT += dt) > 0.4) this._reroute(now, slot.id, t, Math.max(1, t.pos.distanceTo(a.pos)));
      if (slot.id === 'cheese') {
        if (!a.shieldUp && d > 12 && now > this.nextShotAt) { this.pendingAlt = true; this.nextShotAt = now + 1; }
        else if (d < 13 && gets && now > this.nextShotAt && this._wound(now, dt)) { it.primary = true; this.nextShotAt = now + rand(0.6, 1.2); }
      } else if (food.auto) { // blueberries: fire in bursts
        if (this.burstEnd && now > this.burstEnd) { this.burstEnd = 0; this.met.add(t); this.nextShotAt = now + rand(0.4, 0.9) * (1.4 - this.skill) * this.lv.fire; }
        else if (this.burstEnd) it.primary = true;
        else if (inRange && now > this.nextShotAt) { this.burstEnd = now + rand(0.6, 1.2); it.primary = true; }
      } else if (slot.id === 'peel') {
        if (d < 7 && now > this.nextShotAt) { it.primary = true; this.nextShotAt = now + 2; }
      } else if (food.charge > 0 || this.game.utensils.botHold(a, food) > 0) {
        if (a.charging) it.primary = now < this.holdUntil + (gets ? 0 : 0.6); // (0.98: they went behind something: hold on to it a moment)
        else if (inRange && now > this.nextShotAt && now >= a.recoverUntil && (slot.id !== 'carrot' || now - this.seenAt > 0.5)) { // (0.95: a sniper needs a steady look first)
          it.primary = true;
          // full charge matches the aim solution; a utensil that needs a longer hold gets it
          this.holdUntil = now + Math.max(food.charge * rand(1.02, 1.15), this.game.utensils.botHold(a, food), HEAVY.has(slot.id) ? 0.35 : 0);
          if (iced && slot.id === 'carrot') this.holdUntil = Math.min(this.holdUntil, Math.max(now + 0.2, t.frozenUntil - 0.3)); // (0.95: a quick one, while the ice lasts)
          this.nextShotAt = now + food.recovery + rand(0.5, 1.4) * (1.4 - this.skill) * this.lv.fire + (slot.id === 'carrot' ? 1.8 : 0);
        }
      } else if (inRange && now > this.nextShotAt && (!HEAVY.has(slot.id) || this._wound(now, dt))) {
        it.primary = true;
        this.nextShotAt = now + food.recovery + rand(0.5, 1.4) * (1.4 - this.skill) * this.lv.fire;
      }
    } else {
      if (mv.lengthSq() > 0.01) a.yaw = yawOf(mv.x, mv.z);
      if (a.charging) it.primary = false;
    }
    if (it.ladle) a.yaw = yawOf(this.goal.x - a.pos.x, this.goal.z - a.pos.z); // face the pot

    if (this.pendingDodge && a.rotten && !this.dodgeX && !this.dodgeZ) this.pendingDodge = false; // (0.97: Gone Rotten: a pounce is only for catching someone)
    if (this.pendingDodge) {
      it.dodge = true;
      if (this.dodgeX || this.dodgeZ) { it.moveX = this.dodgeX; it.moveZ = this.dodgeZ; this.dodgeX = this.dodgeZ = 0; } // (0.95: this way)
      else { const f = forwardOf(a.yaw, _v); it.moveX = -f.z * this.strafeDir; it.moveZ = f.x * this.strafeDir; }
      this.pendingDodge = false;
    }
    if (this.pendingAlt) { it.alt = g.state !== 'drop'; this.pendingAlt = false; }
    if (this.pendingJump) { it.jump = true; this.pendingJump = false; this.doubleJumpAt = now + 0.35; } // hop over whatever is in the way
    if (this.doubleJumpAt && now >= this.doubleJumpAt) { it.jump = true; this.doubleJumpAt = 0; }
    // dash to cover long distances quickly
    if (this.goal && !it.dodge && a.onGround && Math.hypot(this.goal.x - a.pos.x, this.goal.z - a.pos.z) > 25 && Math.random() < dt * 0.9) it.dodge = true;
    if (it.dodge && this.haz.length && this._intoTrap(it.moveX, it.moveZ)) it.dodge = false; // (0.98: not onto a peel I know of)
    if (it.jump && this._high() && a.onGround && Math.hypot(a.vel.x, a.vel.z) > 9.5) it.jump = false; // (2.0: shoved along: a hop would only carry it on)
    if (it.dodge && this._high()) { const l = Math.hypot(it.moveX, it.moveZ) || 1; if (this.saveDash !== now) for (const d of a.onGround && !it.jump ? [2.5, 5, 7.5, 10] : [3, 6, 9, 12, 15]) if (groundHeight(a.pos.x + it.moveX / l * d, a.pos.z + it.moveZ / l * d, a.pos.y + 0.6) < -3) it.dodge = false; } // (2.0: nor over the edge)
    return it;
  }
  // (2.2) Is off the edge out of the round? On the small tables, and on the big maps' counters in Last Crumb.
  _high() { const g = this.game; return !!(g.world.small || g.arena?.crumbMode); }
  // (2.2) A hop from here, moving on that way: is there floor under all of it, as far as it goes? (a jump is up for 1.4 s)
  _lands(ux, uz) {
    const a = this.a, v = Math.hypot(a.vel.x, a.vel.z), go = Math.max(3.4, Math.min(11, v * 1.4)), vx = v > 1 ? a.vel.x / v : ux, vz = v > 1 ? a.vel.z / v : uz;
    for (const [x, z] of [[ux, uz], [vx, vz], [ux + vx, uz + vz]]) { const l = Math.hypot(x, z); if (l < 0.2) continue; for (const k of [0.45, 0.75, 1, 1.15]) if (groundHeight(a.pos.x + x / l * go * k, a.pos.z + z / l * go * k, a.pos.y + 0.6) < a.pos.y - 3) return false; }
    return true;
  }
  // (2.0) A small table, and nowhere planned to go: turn along the edge in time, and don't hop about right beside it.
  _mind(mv, it) {
    const a = this.a; if (mv.lengthSq() < 1e-4) return; const l = Math.hypot(mv.x, mv.z), ux = mv.x / l, uz = mv.z / l, far = 1.3 + Math.hypot(a.vel.x, a.vel.z) * 0.22;
    const deep = (x, z, d) => groundHeight(a.pos.x + x * d, a.pos.z + z * d, a.pos.y + 0.6) < a.pos.y - 3, bad = (x, z) => deep(x, z, far) || deep(x, z, far * 0.5);
    if (it.jump && !this._lands(ux, uz)) it.jump = false;
    if (!bad(ux, uz)) return;
    for (const k of [0.8, 1.6, 2.4, 3.14]) for (const s of [this.strafeDir, -this.strafeDir]) {
      const c = Math.cos(k * s), n = Math.sin(k * s), x = ux * c - uz * n, z = ux * n + uz * c; if (bad(x, z)) continue;
      mv.set(x * l, 0, z * l); if (s !== this.strafeDir) { this.strafeDir = s; this.strafeT = 1; } it.jump = false; return;
    }
    mv.set(0, 0, 0); it.jump = false;
  }
  // (2.2) A jump over a gap: to the edge, off it, and on over with the second jump and the dash if it's far.
  _hopStep(now, it, mv) {
    const a = this.a, H = this.hop, dx = H.x - a.pos.x, dz = H.z - a.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d; it.dodge = false;
    if (now > H.t0 + 4 || now < a.padUntil || (H.up && a.onGround && now > H.up + 0.3)) { this.hop = null; this.path = null; this.planAt = -9; return; }
    mv.set(dx, 0, dz); it.jump = false; it.sprint = true;
    if (a.onGround) { if (!H.up && a.stamina > 45 && groundHeight(a.pos.x + ux * 0.9, a.pos.z + uz * 0.9, a.pos.y + 0.6, 0.6, 0) < a.pos.y - 1) { it.jump = true; H.up = now; } else if (a.stamina <= 45) mv.set(0, 0, 0); return; }
    if (!H.up) H.up = now; const fall = (a.vel.y + Math.sqrt(Math.max(0, a.vel.y * a.vel.y + 2 * G * Math.max(0, a.pos.y - H.y)))) / G;
    const far = (a.vel.x * ux + a.vel.z * uz) * fall + 5 * fall * fall; // (how far on I can still get, steering at it)
    if (a.vel.y < 1 && a.airJumps < 1 && (far < d - 0.8 || (d > 1 && a.pos.y < H.y + 0.4))) it.jump = true;
    else if (a.vel.y < 0 && a.airDashes < 1 && far < d - 0.8 && d > 1.5) { it.dodge = true; it.moveX = ux; it.moveZ = uz; }
    else { const T = Math.max(0.15, fall), k = Math.min(1, 9 * T / d); mv.set(dx * k / T - a.vel.x, 0, dz * k / T - a.vel.z); } // (to come down right on it)
  }
  // (2.0) On a planned way that only walks: is there floor ahead? (shoved across a gap, the old way still led over it)
  _sure(mv, it) {
    const a = this.a, n = this.path?.[this.pathI]; if (!n || n.how !== WALK || mv.lengthSq() < 1e-4) return;
    const l = Math.hypot(mv.x, mv.z), d = Math.min(l, 1.1 + Math.hypot(a.vel.x, a.vel.z) * 0.12); if (it.jump && !this._lands(mv.x / l, mv.z / l)) it.jump = false; if (l < 0.5 || groundHeight(a.pos.x + mv.x / l * d, a.pos.z + mv.z / l * d, a.pos.y + 0.6, 0.6, 0.3) > a.pos.y - 3) return;
    this.path = null; this.planAt = -9; mv.set(0, 0, 0);
  }
  // (2.0) In the air: will I come down on something? If not, back to the nearest place to stand, with the jump and the dash still left.
  _catchOn(now, it, mv) {
    const a = this.a, N = this.game.world.nav, y = a.pos.y, fall = (a.vel.y + Math.sqrt(Math.max(0, a.vel.y * a.vel.y + 2 * G * (y + 0.4)))) / G, k = fall * 0.8;
    const x = a.pos.x + a.vel.x * k, z = a.pos.z + a.vel.z * k, ok = (px, pz) => groundHeight(px, pz, y + 0.6) > -3, l = Math.hypot(mv.x, mv.z);
    if (y > -0.3 && ok(x, z)) { if (!this.onPath && l > 0.1 && !ok(x + mv.x / l * 1.6, z + mv.z / l * 1.6)) { mv.set(0, 0, 0); } it.jump &&= ok(a.pos.x + a.vel.x, a.pos.z + a.vel.z) && ok(a.pos.x + a.vel.x * 1.5, a.pos.z + a.vel.z * 1.5); return; }
    if (!N) return; const f = clamp(k, 0, 0.6); let i = N.spotAt(a.pos.x + a.vel.x * f, a.pos.z + a.vel.z * f, Math.max(0, y), this.game.world.small ? 8 : 20, -3); if (i < 0) return; const p = N.pos(i, _nv), dx = p.x - a.pos.x, dz = p.z - a.pos.z, d = Math.hypot(dx, dz);
    mv.set(dx, 0, dz); it.jump = false; this.doubleJumpAt = 0; if (Math.random() > 0.5 + this.skill * 0.5) return; // (the less skilled, the later it comes to them)
    if (a.vel.y < 1.5 && a.airJumps < 1 && y < 4) it.jump = true; else if (d > 1.6 && a.airDashes < 1 && a.vel.y < 0 && y < 1.5) { it.dodge = true; it.moveX = dx / d; it.moveZ = dz / d; this.saveDash = now; }
  }
  // (2.0) A switch of the map's to hit (this.mark: { x, y, z, h }, until this.markBy).
  _hitMark(now, it, food, slot) {
    const a = this.a, s = this.mark, from = a.handPos(_w), speed = food.speed || 25; _aim.set(s.x, s.y + s.h * 0.55, s.z); const d = from.distanceTo(_aim), T = d / speed;
    if (food.profile === 'lob') solveLob(from, _aim, speed, G * (food.gravity ?? 1), a.aimDir);
    else { if (food.profile === 'line' || food.profile === 'spray' || food.profile === 'auto') _aim.y += 0.5 * G * (food.gravity ?? 0.3) * T * T; a.aimDir.subVectors(_aim, from).normalize(); }
    a.aimPoint.copy(_aim); a.yaw = this.aimYaw = yawOf(a.aimDir.x, a.aimDir.z); a.botTarget = null;
    if (this.markRec !== a.recoverUntil && a.recoverUntil > now) { this.mark = null; return; } // (thrown)
    if (a.charging) it.primary = now < this.holdUntil;
    else if (now >= a.recoverUntil && now >= a.swapLockUntil) { it.primary = true; this.markRec = a.recoverUntil; this.holdUntil = now + Math.max((food.charge || 0) * 1.08, this.game.utensils.botHold(a, food)); }
  }
  // (what a map's gimmick asks for) Throw something at switch s, if there's anything that gets there.
  aimAt(s, now) {
    const a = this.a; if (this.mark || a.charging || now < a.swapLockUntil) return false; const from = a.handPos(_w), d = Math.hypot(s.x - from.x, s.z - from.z);
    let i = a.sel, ok = (q) => q && !NO_MARK.has(q.id) && d < (RANGE[q.id]?.[1] || 20) * 1.1; if (!ok(a.inv[i])) i = a.inv.findIndex(ok);
    if (i < 0) return false; const k = Math.min(0.9, (s.r + 0.2) / (d || 1)); // (the near side of it: a solid thing would be in its own way)
    if (!hasLineOfSight(from, _q.set(s.x + (from.x - s.x) * k, s.y + s.h * 0.6, s.z + (from.z - s.z) * k))) return false;
    if (i !== a.sel) a.select(i); this.mark = s; this.markBy = now + 1.6; this.markRec = a.recoverUntil; this.foodLockUntil = now + 1.6; return true;
  }
}
