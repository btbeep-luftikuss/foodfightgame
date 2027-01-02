// Highlight reels (0.36; shot like a sports replay since 0.37). While a match vs bots plays, the game
// records what you could see, 15 times a second: every Titan's pose (where it is and faces, its aim,
// moving, gliding, dashing, charging, what it holds), every flying food, every burst and every sound;
// and each throw's flight, 30 times a second, from the hand to where it lands. It also scores the
// moments worth seeing again:
//   - splats: knockouts by a throw or an ability; more for a long throw, a headshot, a double or
//     triple splat (one Titan splatting several in a few seconds), and the splat that won the match;
//   - snipes: a hit by a throw that flew 30 m or more (along its flight, every climb and drop
//     counted; a snipe splat if it knocked them out);
//   - dodges: a dangerous throw passing within a metre of a Titan who was running, dashing or in the
//     air, and missing (a double dodge when two come close together);
//   - big hits (your reel only, to fill it out): a hit of 30 or more, or a headshot.
// Only the frames around those moments are kept (plus the last 9 s), so a long match stays small.
//
// At the end a reel plays the best of them back, best last. (1.0) It's cut like a film trailer, to the beat of its own
// tune: director.js plans each play's shots in beats and films them, cinema.js makes the picture a film's (soft behind
// what the shot is about, richer colours), splatwipe.js cuts from one play to the next with a splat on the lens. A splat
// (0.46) opens with the hits that wore them down, up to 3, a beat each. The food lands on the beat: a breath, the splash
// in slow motion, the one it hit sent tumbling; then the world stands still while whoever did it celebrates, their name
// beside them. The best play is shown twice, the second time from all round.
// Two reels: the whole match ("Match highlights"), and only your own plays ("Your highlights"). While a reel plays the
// match is frozen; afterwards everything is put back.
//
// Online (0.38) each player's game records the round as it saw it (hits on other players as it
// showed them, knockouts as the room reported them), and when a round ends a short "Round
// highlights" reel plays (the best plays, always with your best one). The match can't wait for
// one player there, so it goes on underneath: every frame the reel poses the recording for the
// frame that's drawn, then puts the live match back (see Reel.unpose). The host starts the next
// round once everyone has watched or skipped (or after REEL_WAIT in game.js).
import * as THREE from 'three';
import { clamp, lerp, segSegDist2, angleLerp, groundHeight } from './core.js';
import { FOODS, FOOD_IDS } from './foods.js';
import { PALETTE } from './fx.js';
import { UTENSIL_IDS, UTENSIL_BY_ID, utensilIcon } from './utensils.js';
import { SPIKE_GAP, ULT_COLOR } from './abilities.js';
import { drawStream, rootOf } from './legendary.js';
import { pathAt, pathEnd, flownTo } from './flight.js';
import { Director, runOf, BEAT } from './director.js';
import { SplatWipe } from './splatwipe.js';
import { barColor } from './hud.js';

const HZ = 15;                // frames a second
const K = 17;                 // numbers per Titan per frame: x y z yaw pitch vx vy vz flags charge armT held hitFlash utensil health (0..1) glaze (0..1) full health
const KIND = 12; // (the bits above FL: which kind of Rotten)
const FL = { alive: 1, ground: 2, glide: 4, dash: 8, trip: 16, frozen: 32, rooted: 64, charging: 128, shield: 256, eating: 512, burning: 1024, rotten: 2048 };
const KEEP = 9;               // seconds of the latest frames always kept (a throw can fly for 6 s)
const SNIPE = 30;             // metres: a hit by a throw that flew this far is a snipe
// (0.65) what a snipe is worth by food: a carrot is aimed all the way (the real sniper's shot: first in the reels);
// a chili or a cookie homes in on its own, so its long hit is luckier than skilful (unless a Legendary Oven
// Mitt fired it dead straight)
const SNIPE_FOOD = { carrot: 30, chili: -25, cookie: -15 };
const snipeBonus = (food, u) => { const b = SNIPE_FOOD[food] || 0; return b < 0 && u === 'gold-mitt' ? 0 : b; };
const DODGE_R = 1.1;          // a dangerous throw passing this close to a Titan's body (and missing) is a dodge
const HELD = [...FOOD_IDS, 'peel'];
const MAX_MOMENTS = 90;
const PATH_MAX = 4 * 240;     // numbers kept per flight path: its last 8 s
const TRAIL_N = 150;          // points along a trail
// (0.72) A Legendary stream's recorded aim at time t ([t, dx, dy, dz, reach, stage] samples): the direction
// (between the two samples around t), how far it reached, its ramp stage; null if it has none yet
const _aimDir = new THREE.Vector3();
function aimAt(S, t) {
  if (!S || S.length < 6) return null;
  let i = 0;
  while (i + 6 < S.length && S[i + 6] <= t) i += 6;
  const j = i + 6 < S.length ? i + 6 : i, k = j > i ? clamp((t - S[i]) / Math.max(1e-3, S[j] - S[i]), 0, 1) : 0;
  _aimDir.set(lerp(S[i + 1], S[j + 1], k), lerp(S[i + 2], S[j + 2], k), lerp(S[i + 3], S[j + 3], k)).normalize();
  return { dir: _aimDir, reach: lerp(S[i + 4], S[j + 4], k), st: Math.max(0, k < 0.5 ? S[i + 5] : S[j + 5]) };
}
const HOW = { roast: 'Fire', bat: 'Bat Swing', bite: 'Bite', stink: 'Stink' }; // (1.3.5) what did it, where that's no food with a picture
const VS = 3; // (1.3.5) beats the card before a play stays (1.5.1: if it's the only one; the others get them as longer shots)
const KO_HOLD = 0.05;         // seconds a splatted Titan stands there after the hit, before they're sent tumbling
const UP = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color('#ffffff'), _col = new THREE.Color();

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _h = new THREE.Vector3(), _u = new THREE.Vector3();
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _x = new THREE.Vector3(), _rt = new THREE.Vector3(), _up = new THREE.Vector3();
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _ea = new THREE.Euler(), _eb = new THREE.Euler();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const foodName = (id) => (FOODS[id]?.name || '').replace(/ies$/, 'y').replace(/s$/, '');
const danger = (food) => FOODS[food]?.dmg ?? 25; // (most foods work out their damage as they land)
const mult = (n) => ['', '', 'Double', 'Triple', 'Quadruple'][n] || `${n}x`;
// each food's splash (fx.js bursts), for the knockout's big one
const BURST = { roast: 'fire', cucumber: 'cucumber', cukeslice: 'cukeslice', bat: 'jump', pan: 'jump', tomato: 'tomato', banana: 'banana', carrot: 'carrot', ice: 'ice', soda: 'soda', cheese: 'cheese', grapes: 'grape', grape: 'grape', chili: 'fire', cookie: 'crumb', watermelon: 'melon', melonchunk: 'melon', pineapple: 'pine', jelly: 'jelly', blueberry: 'berry', berry: 'berry' };
// (0.50) a splat by an ability (its damage's name): what it's called, its colour, the big word
const ABILITY = {
  storm: ['Ice Storm', ULT_COLOR.ice, 'Blizzard!'], spikes: ['Spike Line', ULT_COLOR.pineapple, 'Skewered!'],
  flames: ['Flamethrower', ULT_COLOR.chili, 'Toasted!'], tslam: ['Tomato Dash', ULT_COLOR.tomato, 'Slammed!'],
  smash: ['Melon Smash', ULT_COLOR.watermelon, 'Smashed!'], megajump: ['Mega Jump', ULT_COLOR.soda, 'Stomped!'],
  juice: ['Juice Ball', ULT_COLOR.grapes, 'Juiced!'], warp: ['Teleport', ULT_COLOR.carrot, 'Warped!'], pan: ['Pan', '#a49bc4', 'Clang!'],
};
// a Titan's colour made bright and saturated (a trail that shows up on a cream table)
const vivid = (css) => { const c = new THREE.Color(css || '#ffd447'), h = {}; c.getHSL(h); return c.setHSL(h.h, Math.max(0.75, h.s), clamp(h.l, 0.52, 0.6)); };
// one Titan in two frames: alive in both and not teleported (a respawn) between them
const linked = (A, B, o) => (A[o + 8] & B[o + 8] & FL.alive) !== 0 && Math.hypot(B[o] - A[o], B[o + 2] - A[o + 2]) < 8;
export class Highlights {
  constructor(game) {
    this.game = game;
    this.on = false;            // recording
    this.playing = null;        // the reel playing now
    this.frames = []; this.events = []; this.moments = [];
    this.actors = []; this.idx = new Map(); this.meta = [];
    this.nextPid = 1; this.sampleAt = 0; this.pruneAt = 0; this.lastStep = 0;
    this.lastHit = new Map();   // victim -> the last hit on them
    this.pending = null;        // the throw hitting someone this instant (its damage follows)
    // every burst and sound, so a replay looks and sounds like the match
    const fx = game.fx, sfx = game.sfx;
    const burst = fx.burst.bind(fx), play = sfx.play.bind(sfx);
    // (the match's own, not a reel's replay of them; under an online reel the live match's aren't shown)
    fx.burst = (kind, pos, power) => {
      const R = this.playing;
      if (this.rec && pos && !R?.emitting) this.events.push({ t: game.time, fx: kind, x: pos.x, y: pos.y, z: pos.z, p: power });
      if (R?.live && !R.emitting) return;
      return burst(kind, pos, power);
    };
    sfx.play = (name, pos, gain) => {
      const R = this.playing;
      if (this.rec && !R?.emitting) this.events.push({ t: game.time, sfx: name, pos: pos ? [pos.x, pos.y, pos.z] : null, g: gain });
      if (R?.live && !R.emitting) return;
      return play(name, pos, gain);
    };
    // (0.50) every puddle, rink and patch on the floor (soda, ice, melted cheese, a Juice Ball's...)
    const S = game.surface, addZone = S._addZone.bind(S);
    S._addZone = (x, y, z, r, look, now, duration) => {
      if (this.rec && !this.playing?.emitting) { const m = S._rides(x, y, z); this.events.push({ t: game.time, pud: look, x, y, z, r, end: game.time + duration, on: m ? [m.x, m.z] : null }); } // (2.0: on: where on a floor that moves)
      return addZone(x, y, z, r, look, now, duration);
    };
  }
  // (0.50) An ability's storm, spike line, ground fire or flamethrower starts.
  onAbility(kind, o) {
    if (!this.rec) return;
    const t = this.game.time;
    let e;
    if (kind === 'storm') e = { ab: kind, x: o.pos.x, y: o.pos.y, z: o.pos.z, r: o.r, end: o.until };
    else if (kind === 'flame') e = { ab: kind, x: o.pos.x, y: o.pos.y, z: o.pos.z, r: o.r, seed: o.seed, end: o.until };
    else if (kind === 'spikes') e = { ab: kind, pts: o.pts.map((sp) => [sp.p.x, sp.p.y, sp.p.z, sp.s, sp.tilt, sp.spin]), end: o.until };
    else if (kind === 'flamer') { if (!this.idx.has(o.owner)) return; e = { ab: kind, a: this.idx.get(o.owner), end: t + o.dur }; }
    else if (kind === 'stream') { if (!this.idx.has(o.owner)) return null; e = { ab: kind, a: this.idx.get(o.owner), u: o.u, food: o.food, end: t + 0.12 }; } // (0.54) a Legendary torch or blender
    else if (kind === 'wave') e = { ab: kind, x: o.pos.x, y: o.pos.y, z: o.pos.z, r: o.r, end: t + o.r / 12 + 0.1 }; // (0.54) a Legendary Ice Cream Machine's freeze wave
    else if (kind === 'cloud') e = { ab: kind, food: o.food, pts: [t, o.pos.x, o.pos.y, o.pos.z], end: o.end }; // (0.72) a Legendary Grater's rain cloud (pts: where it drifted)
    else return null;
    e.t = t;
    this.events.push(e);
    return e;
  }
  // (0.50) A utensil's zone (a Whisk's vortex, a Mortar's cloud, a Deep Fryer's fire, a candy web) starts.
  onZone(z) {
    if (!this.rec) return;
    const e = { t: this.game.time, zone: z.kind, x: z.pos.x, y: z.pos.y, z: z.pos.z, r: z.r, tint: z.tint, dur: z.until - z.t0, end: z.until, wind: z.wind ? [z.wind.x, z.wind.z] : null };
    z.hl = e; // (its real end, if it goes early)
    this.events.push(e);
  }

  // ------------------------------------------------------------------ recording
  // Recording now: a match (or an online round) is on, and no reel has the match waiting.
  get rec() { return this.on && !(this.playing && !this.playing.live); }
  // A new match (or online round): record it.
  start() {
    this.stop();
    const g = this.game;
    this.frames = []; this.events = []; this.moments = [];
    this.lastHit.clear(); this.pending = null;
    this.on = !!g.player;
    this.actors = [...g.actors];
    this.idx = new Map(this.actors.map((a, i) => [a, i]));
    this.meta = this.actors.map((a) => ({ name: a.name, color: a.color }));
    this.sampleAt = 0; this.pruneAt = g.time + 1; this.lastStep = g.time;
  }
  stopRecording() { this.on = false; }
  // (2.0) Another table for the next round (Last Crumb): the plays on the last one can't be shown here.
  newPlace() { if (!this.on || this.playing) return; this.frames = []; this.events = []; this.moments = []; this.lastHit.clear(); this.pending = null; }

  // Every simulation step (30 a second): each flight path, then dodges; a frame 15 times a second.
  step() {
    if (!this.rec) return;
    const g = this.game, t = g.time;
    this.stepDt = clamp(t - this.lastStep, 1 / 120, 1 / 15);
    this.lastStep = t;
    for (const p of g.projectiles.list) {
      const s = p.hl?.path?.s;
      if (!s || p.done) continue;
      if (t > s[s.length - 4] + 1e-4) s.push(t, p.pos.x, p.pos.y, p.pos.z);
      if (s.length > PATH_MAX) s.splice(0, 4 * 60);
    }
    this._watchDodges(t);
    if (t < this.sampleAt) return;
    this.sampleAt = t + 1 / HZ - 1e-4;
    // Titans who turned up since (online: players dropping in late, the host's bots on other screens)
    for (const a of g.actors) if (!this.idx.has(a)) { this.idx.set(a, this.actors.length); this.actors.push(a); this.meta.push({ name: a.name, color: a.color }); }
    const buf = new Float32Array(this.actors.length * K);
    this.actors.forEach((a, i) => {
      const o = i * K;
      buf[o] = a.pos.x; buf[o + 1] = a.pos.y; buf[o + 2] = a.pos.z;
      buf[o + 3] = a.yaw; buf[o + 4] = Math.asin(clamp(a.aimDir.y, -1, 1));
      buf[o + 5] = a.vel.x; buf[o + 6] = a.vel.y; buf[o + 7] = a.vel.z;
      let f = 0;
      if (a.alive) f |= FL.alive;
      if (a.onGround) f |= FL.ground;
      if (a.gliding) f |= FL.glide;
      if (a.dashT > 0) f |= FL.dash;
      if (a.isTripped()) f |= FL.trip;
      if (a.isFrozen()) f |= FL.frozen;
      if (a.isRooted()) f |= FL.rooted;
      if (a.charging) f |= FL.charging;
      if (a.shieldUp) f |= FL.shield;
      if (a.eat) f |= FL.eating;
      if (a.isBurning()) f |= FL.burning;
      if (a.rotten) f |= FL.rotten | (a.rotKind & 7) << KIND; // (1.4.4: which kind)
      buf[o + 8] = f;
      const food = a.selectedFood();
      buf[o + 9] = a.charging && food ? clamp(a.chargeT / Math.max(0.2, food.charge || 1), 0, 1) : 0;
      buf[o + 10] = a.armT;
      buf[o + 11] = HELD.indexOf(a.selected()?.id);
      buf[o + 12] = a.hitFlash;
      buf[o + 13] = UTENSIL_IDS.indexOf(a.utensil); // (0.50) the utensil in their hand
      buf[o + 14] = clamp(a.hp / (a.maxHp || 200), 0, 1); // (1.1)
      buf[o + 15] = clamp(a.glaze / 100, 0, 1); buf[o + 16] = a.maxHp || 200; // (1.3.4)
    });
    const proj = [];
    for (const p of g.projectiles.list) {
      if (p.done || !p.hl || !p.mesh?.visible) continue;
      const m = p.mesh;
      // (0.50) its whole shape (a Rolling Pin flattens it into a disc) and its utensil's coat
      proj.push([p.hl.id, p.food, m.position.x, m.position.y, m.position.z, m.rotation.x, m.rotation.y, m.rotation.z, m.userData.inner?.rotation.x || 0, m.scale.x, m.scale.y, m.scale.z, p.hl.u]);
    }
    this.frames.push({ t, a: buf, p: proj, tide: [g.tide.x, g.tide.z, g.tide.r], gim: g.world.gim?.run ? [g.world.gim.run, g.world.gim.t] : null }); // (2.0: gim: a small table's gimmick: its round, and how far into it)
    if (t >= this.pruneAt) this._prune();
  }

  // Drop what no moment needs (older than KEEP and outside every moment's clip).
  _prune() {
    const t = this.game.time;
    this.pruneAt = t + 1;
    const from = t - KEEP;
    const wins = this.moments.map((m) => [Math.min(m.t0 - 0.7, (m.hits[0].tt ?? m.hits[0].tk) - 3.3), m.t1 + 0.7]); // (1.5.1: the plays start earlier)
    for (const c of this.playing?.clips || []) wins.push([c.t0 - 1, c.t1 + 2]); // (online, the reel playing over the match)
    this.actors.forEach((a, i) => { this.meta[i].name = a.name; this.meta[i].color = a.color; });
    // (0.98) the stretches to keep, joined where they overlap: late in a long match each of thousands of frames was held
    // against hundreds of them, a long frame once a second
    wins.sort((x, y) => x[0] - y[0]);
    let n = 0;
    for (const w of wins) { if (n && w[0] <= wins[n - 1][1]) wins[n - 1][1] = Math.max(wins[n - 1][1], w[1]); else wins[n++] = w; }
    wins.length = n;
    const meets = (a, b) => { for (let i = 0; i < n; i++) if (a <= wins[i][1] && b >= wins[i][0]) return true; return false; };
    let k = 0, F = this.frames; // (they are in order of time)
    for (let i = 0, w = 0; i < F.length; i++) {
      const t0 = F[i].t; while (w < n && wins[w][1] < t0) w++;
      if (t0 >= from || (w < n && t0 >= wins[w][0])) F[k++] = F[i];
    }
    F.length = k; k = 0;
    const E = this.events;
    for (let i = 0; i < E.length; i++) { const e = E[i]; if (e.t >= from || meets(e.t, e.t) || (e.end && (e.end >= from || meets(e.t, e.end)))) E[k++] = e; } // (a puddle or zone that lasts into a clip)
    E.length = k;
  }

  onLaunch(p) {
    if (!this.rec) return;
    const g = this.game;
    // (0.50) a utensil's throw: which, how big a coat, and the bits of it that change its look
    const u = p.u ? { u: p.u, r: p.radius, x: { sm: p.x.sm ? 1 : 0, mx: p.x.mx || '', pp: p.x.pp ? 1 : 0, ms: p.x.ms ? 1 : 0, cs: p.x.cs | 0, tf: p.x.tf ? 1 : 0, gc: p.x.gc ? 1 : 0 }, pel: /^(grape|berry)$/.test(p.food) } : null; // (0.72: the Legendary marks too)
    p.hl = {
      id: this.nextPid++, t: g.time, from: (p.owner?.pos || p.pos).clone(), owner: p.owner, near: null, u, bank: 0, hits: 0,
      // its flight, from the hand (it left at the start of this step)
      path: { s: [g.time - (this.stepDt || 1 / 30), p.pos.x, p.pos.y, p.pos.z], orient: !!p.orient, food: p.food, u },
    };
  }

  // A throw hits a Titan (its damage, if any, follows in the same instant).
  onProjectileHit(p, a, head) {
    if (!this.rec || !p.hl || !p.owner || p.owner === a) return;
    const t = this.game.time, P = p.hl.path;
    let ti = t;
    if (P) { // where it touched them, and when (part way through this step)
      const s = P.s, n = s.length, last = s[n - 4];
      const d = Math.hypot(p.pos.x - s[n - 3], p.pos.y - s[n - 2], p.pos.z - s[n - 1]);
      ti = clamp(last + d / Math.max(1, p.vel.length()), last + 1e-3, Math.max(t, last + 1e-3));
      s.push(ti, p.pos.x, p.pos.y, p.pos.z);
    }
    // how far: the length of its flight, up and down included (0.40); else thrower to target
    const dist = P ? flownTo(P, ti) : p.hl.from.distanceTo(a.pos);
    p.hl.hits++; // (a piercing shot goes on through: the 2nd, 3rd Titan it skewers)
    this.pending = { victim: a, by: p.owner, t, launchT: p.hl.t, dist, pid: p.hl.id, head: !!head, food: p.food, path: P, ti, u: p.u || '', bank: p.hl.bank, nth: p.hl.hits };
  }

  // (online, a hit on another player is their game's to decide: this is the damage it showed here)
  onDamage(target, attacker, amt, foodId, opts = {}) {
    if (!this.rec || !attacker || attacker === target || !this.idx.has(attacker) || !this.idx.has(target)) return;
    const g = this.game;
    const pend = this.pending && this.pending.victim === target && this.pending.by === attacker && this.pending.t === g.time ? this.pending : null;
    const rec = pend ? { ...pend, amt } : { victim: target, by: attacker, t: g.time, launchT: null, dist: attacker.pos.distanceTo(target.pos), pid: 0, head: !!opts.head, food: foodId, amt, path: null, ti: g.time };
    this.lastHit.set(target, rec);
    if (pend && rec.dist >= SNIPE && amt >= 14) this._snipe(rec); // (not a stray berry or grape)
    else if (attacker === g.player && (amt >= 30 || rec.head || (pend && this._trick(rec) && amt >= 12))) this._bigHit(rec); // (a trick shot is worth seeing)
  }

  _hit(rec) { return { tk: rec.t, tt: rec.launchT, ti: rec.ti ?? rec.t, b: this.idx.get(rec.victim), pid: rec.pid, path: rec.path || null, head: !!rec.head, dist: rec.dist, food: rec.food, u: rec.u || '', bank: rec.bank || 0, nth: rec.nth || 1, amt: rec.amt || 0 }; }
  // (0.50) a throw's trick shots: banked off a wall (Rolling Pin, Spatula), on through another Titan (a piercing shot)
  _trick(rec) { return (rec?.bank ? 16 : 0) + ((rec?.nth || 1) > 1 ? 14 : 0); }

  _snipe(rec) {
    const a = this.idx.get(rec.by), hit = this._hit(rec);
    const old = this.moments.find((m) => m.pid === rec.pid && m.kind === 'snipe');
    if (old) return; // the same throw (it pierced on through someone else)
    this._add({
      kind: 'snipe', a, hits: [hit], pid: rec.pid, dist: rec.dist, food: rec.food, head: rec.head, amt: rec.amt, ko: false, count: 1, u: rec.u,
      score: 32 + Math.min(36, (rec.dist - SNIPE) * 1.2) + (rec.head ? 15 : 0) + Math.min(20, rec.amt / 3) + this._trick(rec) + snipeBonus(rec.food, rec.u),
    });
  }

  _bigHit(rec) {
    const a = this.idx.get(rec.by);
    if (this.moments.some((m) => m.a === a && Math.abs(m.hits.at(-1).tk - rec.t) < 2)) return; // already part of a play
    this._add({ kind: 'hit', a, hits: [this._hit(rec)], pid: rec.pid, dist: rec.dist, food: rec.food, head: rec.head, amt: rec.amt, ko: false, count: 1, u: rec.u, score: 12 + rec.amt / 2 + (rec.head ? 12 : 0) + this._trick(rec) });
  }

  // `late`: how long after the hit that knocked them out the knockout can come (online it comes over
  // the network, a moment after the hit showed here; then it's that hit's moment)
  onKill(victim, killer, foodId, late = 0.25) {
    if (!this.rec || !killer || killer === victim || !this.idx.has(killer) || !this.idx.has(victim)) return;
    const g = this.game, t = g.time;
    const a = this.idx.get(killer), b = this.idx.get(victim);
    const h = this.lastHit.get(victim);
    const link = h && h.by === killer && t - h.t < 6 ? h : null;
    const dist = link ? link.dist : killer.pos.distanceTo(victim.pos);
    const hit = link ? this._hit(link) : { tk: t, tt: null, ti: t, b, pid: 0, path: null, head: false, dist, food: foodId };
    const same = link && t - link.t <= late;
    if (link && !same) Object.assign(hit, { tt: null, ti: t, pid: 0, path: null, bank: 0, nth: 1 }); // (knocked out later, by a burn: not that throw's moment)
    hit.tk = same ? link.t : t; hit.b = b;
    const air = !killer.onGround;
    const bonus = Math.min(40, dist * 0.8) + (link?.head ? 15 : 0) + (air ? 10 : 0) + (same ? this._trick(link) : 0);
    // a snipe that knocked them out: a snipe splat (1.4.4: at that moment: one who burned down seconds later is a splat of its own)
    const snipe = link?.pid ? this.moments.find((m) => m.kind === 'snipe' && m.pid === link.pid && m.hits[0].b === b) : null;
    if (snipe && same) { snipe.ko = true; snipe.score += 45; snipe.t1 = Math.max(snipe.t1, hit.tk + 2.2); return; }
    // a double, a triple ...: the same Titan splatted someone a moment ago
    const prev = this.moments.find((m) => m.ko && m.a === a && t - m.hits.at(-1).tk < 4.5);
    if (prev) {
      prev.hits.push(hit); prev.count++;
      prev.score += 40 + bonus * 0.5;
      prev.t1 = hit.tk + 2.2;
      return;
    }
    // (a big hit that was the same throw becomes this splat)
    const big = this.moments.findIndex((m) => m.kind === 'hit' && m.a === a && Math.abs(m.hits[0].tk - t) < 0.3);
    if (big >= 0) this.moments.splice(big, 1);
    this._add({ kind: 'splat', a, hits: [hit], pid: hit.pid, dist, food: link?.food || foodId, head: !!link?.head, ko: true, count: 1, u: same ? link.u : '', score: 48 + bonus });
  }

  // The match is over: the last splat won it (and its clip runs on, for the crane up and away).
  onOver() {
    if (!this.rec) return;
    const t = this.game.time;
    const last = this.moments.filter((m) => m.ko && t - m.hits.at(-1).tk < 3).sort((p, q) => q.hits.at(-1).tk - p.hits.at(-1).tk)[0];
    if (last) { last.final = true; last.score += 35; last.t1 = Math.max(last.t1, last.hits.at(-1).tk + 3.2); }
  }

  // Dangerous throws passing close: how close each came to each Titan; when it moves off again
  // without hitting them, that's a dodge (if they were moving, dashing or in the air).
  _watchDodges(t) {
    const g = this.game;
    for (const p of g.projectiles.list) {
      if (p.done || !p.hl || !p.owner || p.life < 0.08) continue;
      if (danger(p.food) < 12) continue; // (berries and grape shot whizz past all the time)
      // the stretch it flew this step (a fast carrot covers metres in one)
      const s = p.hl.path?.s, n = s ? s.length : 0;
      const from = n >= 8 ? _c.set(s[n - 7], s[n - 6], s[n - 5]) : _c.copy(p.pos);
      _d.subVectors(p.pos, from);
      const l2 = _d.lengthSq();
      for (const a of this.actors) {
        if (!a.alive || a === p.owner || g.teammates(a, p.owner)) continue;
        _a.set(a.pos.x, a.pos.y + 0.5, a.pos.z); _b.set(a.pos.x, a.pos.y + 1.74, a.pos.z);
        const d = Math.sqrt(segSegDist2(from, p.pos, _a, _b)) - (p.radius || 0.35);
        let e = p.hl.near?.get(a);
        if (d < DODGE_R) {
          if (!e) { e = { d: 99, done: false }; (p.hl.near ||= new Map()).set(a, e); }
          if (d < e.d && !e.done) {
            // when it was closest (part way along this step's stretch)
            const k = l2 > 1e-6 ? clamp(((a.pos.x - from.x) * _d.x + (a.pos.y + 1.1 - from.y) * _d.y + (a.pos.z - from.z) * _d.z) / l2, 0, 1) : 1;
            const tc = n >= 8 ? lerp(s[n - 8], s[n - 4], k) : t;
            Object.assign(e, { d, t: tc, speed: Math.hypot(a.vel.x, a.vel.z), air: !a.onGround, dash: a.dashT > 0 || !!a.tdash });
            e.v = p.vel.length();
          }
        } else if (e && !e.done && d > e.d + 0.9) {
          e.done = true;
          if (!p.hitSet.has(a)) this._dodge(p, a, e);
        }
      }
    }
  }

  _dodge(p, a, e) {
    if (!(e.speed > 3 || e.air || e.dash)) return; // standing still while a throw misses isn't a dodge
    const ai = this.idx.get(a), bi = this.idx.get(p.owner);
    if (ai === undefined || bi === undefined) return;
    const hit = { tk: e.t, tt: p.hl.t, ti: e.t, b: bi, pid: p.hl.id, path: p.hl.path, head: false, dist: p.hl.from.distanceTo(a.pos) };
    const score = 24 + (DODGE_R - e.d) * 16 + (e.dash ? 14 : 0) + (e.air ? 8 : 0) + Math.min(14, e.v / 4) + (danger(p.food) >= 30 ? 8 : 0);
    const prev = this.moments.find((m) => m.kind === 'dodge' && m.a === ai && e.t - m.hits.at(-1).tk < 2.5);
    if (prev) { prev.hits.push(hit); prev.count++; prev.score += 16; prev.t1 = e.t + 1.8; return; }
    this._add({ kind: 'dodge', a: ai, hits: [hit], pid: p.hl.id, dist: 0, food: p.food, ko: false, count: 1, score, close: e.d });
  }

  _add(m) {
    const h = m.hits[0];
    m.t0 = m.t0 ?? (h.tt != null ? Math.min(h.tt - 1.3, h.tk - 2.2) : h.tk - 3);
    m.t0 = Math.max(m.t0, h.tk - 4.3); // (a long, slow flight: the clip starts late in it)
    m.t1 = m.t1 ?? h.tk + (m.kind === 'dodge' ? 1.8 : 2.2);
    this.moments.push(m);
    if (this.moments.length > MAX_MOMENTS) { // forget the weakest that isn't yours
      const me = this.idx.get(this.game.player);
      let w = -1;
      this.moments.forEach((x, i) => { if (x.a !== me && (w < 0 || x.score < this.moments[w].score)) w = i; });
      if (w < 0) this.moments.forEach((x, i) => { if (w < 0 || x.score < this.moments[w].score) w = i; }); // (1.9.2: all yours, in the Test World: the weakest of them, or it grew for as long as you practised)
      this.moments.splice(w, 1);
    }
  }

  // ------------------------------------------------------------------ the reels
  // The plays for a reel: 'all' (the match) or 'me' (your own), best last. Splats first (knockouts,
  // snipe splats included), then snipes and big hits; a dodge only to fill a gap, one at most, never
  // the last play (0.39). opts.max: at most this many; opts.mine: your best play is always one of
  // them (online round reels).
  reel(mode, opts = {}) {
    const fr = this.frames;
    if (fr.length < 10) return [];
    const first = fr[0].t, last = fr.at(-1).t;
    const me = this.idx.get(this.game.player);
    let pool = this.moments.filter((m) => m.t0 >= first - 0.01 && m.hits.at(-1).tk <= last - 0.3);
    pool = mode === 'me' ? pool.filter((m) => m.a === me) : pool.filter((m) => m.kind !== 'hit');
    // a dodge that was splatted straight after isn't one to show
    for (const m of pool) if (m.kind === 'dodge' && !this._aliveAt(m.a, Math.min(last, m.hits.at(-1).tk + 1.2))) m.score *= 0.4;
    const rank = (m) => (m.ko || (m.kind === 'snipe' && m.food === 'carrot') ? 0 : m.kind === 'dodge' ? 2 : 1); // (0.65: a carrot snipe ranks with the splats)
    pool.sort((p, q) => rank(p) - rank(q) || q.score - p.score);
    const max = opts.max || 5, kinds = {}, out = [];
    if (opts.mine) { const i = pool.findIndex((m) => m.a === me); if (i > 0) pool.unshift(...pool.splice(i, 1)); }
    for (const m of pool) {
      if (out.length >= max) break;
      if (out.some((o) => Math.min(o.t1, m.t1) - Math.max(o.t0, m.t0) > 0.4 * Math.min(o.t1 - o.t0, m.t1 - m.t0))) continue; // overlaps a chosen one
      if (m.kind === 'dodge' ? kinds.dodge >= 1 : !m.ko && (kinds[m.kind] || 0) >= 3) continue; // (splats can fill a reel)
      kinds[m.kind] = (kinds[m.kind] || 0) + 1;
      const hits = m.hits.filter((h) => m.kind !== 'dodge' || h.tk - m.hits[0].tk <= 0.8).map((h) => ({ ...h })), cut = hits.length < m.hits.length; // (1.9.2: a second dodge later than that isn't in the picture: not a double one)
      out.push({ ...m, hits, count: cut ? hits.length : m.count, t0: Math.max(m.t0, first), t1: Math.min(cut ? hits.at(-1).tk + 1.8 : m.t1, last) });
    }
    out.sort((p, q) => rank(q) - rank(p) || p.score - q.score); // best last: a splat closes the reel when there is one
    return out;
  }
  has(mode) { return this.reel(mode).length > 0; }

  // opts: max, mine (see reel); live (online: the match goes on under it); title
  play(mode, onDone, opts = {}) {
    if (this.playing) return false;
    const clips = this.reel(mode, opts);
    if (!clips.length) return false;
    this.playing = new Reel(this, clips, mode, (quiet) => { this.playing = null; if (!quiet) onDone?.(); }, opts);
    return true;
  }
  fail() { const r = this.playing; if (!r) return; try { r.finish(); } catch { r.over = true; this.playing = null; r.root.hidden = true; document.body.classList.remove('reeling'); r.done(false); } } // (1.1: something went wrong in it: over, back to the match)
  stop() { if (this.playing) this.playing.finish(true); } // (quietly: leaving for the menu, a new match)

  // ------------------------------------------------------------------ reading the recording
  _at(t) { // the frame index just before time t, and how far toward the next
    const fr = this.frames;
    let lo = 0, hi = fr.length - 1;
    if (t <= fr[0].t) return [0, 0];
    if (t >= fr[hi].t) return [hi, 0];
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fr[mid].t <= t) lo = mid; else hi = mid; }
    return [lo, (t - fr[lo].t) / Math.max(1e-6, fr[lo + 1].t - fr[lo].t)];
  }
  // (1.0) Recorded at time t; the first recorded moment from a to b; standing there, able to celebrate.
  seen(t) { const [j, k] = this._at(t), F = this.frames; return Math.abs(F[j].t - t) < 0.15 || (k > 0 && k < 1 && F[Math.min(j + 1, F.length - 1)].t - F[j].t < 0.25); }
  first(a, b) { for (let t = a; t < b; t += 0.05) if (this.seen(t)) return t; return b; }
  steady(i, t) { const [j] = this._at(t), f = this.frames[j].a[i * K + 8]; return (f & FL.alive) !== 0 && (f & FL.ground) !== 0 && !(f & (FL.trip | FL.frozen | FL.dash | FL.glide)); }
  hpAt(i, t) { return this.frames[this._at(t)[0]].a[i * K + 14] ?? 1; } // (1.1) their health, 0..1; were they one of the Rotten?
  glazeAt(i, t) { return this.frames[this._at(t)[0]].a[i * K + 15] || 0; } // (1.3.4) their honey shield, 0..1; their full health
  fullAt(i, t) { return this.frames[this._at(t)[0]].a[i * K + 16] || 200; }
  rotAt(i, t) { return (this.frames[this._at(t)[0]].a[i * K + 8] & FL.rotten) !== 0; }
  _aliveAt(i, t) { const [j] = this._at(t); return (this.frames[j].a[i * K + 8] & FL.alive) !== 0; }
  yawAt(i, t) { const [j, k] = this._at(t), fr = this.frames, o = i * K + 3, A = fr[j].a, B = fr[Math.min(j + 1, fr.length - 1)].a; return angleLerp(A[o] ?? B[o] ?? 0, B[o] ?? A[o] ?? 0, k); }
  // A Titan's middle (or feet) at time t: a smooth curve through the frames (slow motion shows the
  // corners of straight lines between them), no sliding across a respawn.
  posAt(i, t, out = new THREE.Vector3(), mid = true) {
    const fr = this.frames, [j, k] = this._at(t), o = i * K;
    const F = fr[j], N = fr[Math.min(j + 1, fr.length - 1)], A = F.a, B = N.a, h = N.t - F.t;
    if (h <= 0 || h > 0.25 || !linked(A, B, o)) {
      let P = k < 0.5 ? A : B;
      if (P.length <= o) P = P === A ? B : A; // (a frame from before they turned up)
      out.set(P[o] || 0, P[o + 1] || 0, P[o + 2] || 0);
    } else {
      const k2 = k * k, k3 = k2 * k;
      const h00 = 2 * k3 - 3 * k2 + 1, h10 = k3 - 2 * k2 + k, h01 = 3 * k2 - 2 * k3, h11 = k3 - k2;
      const flat = (A[o + 8] & B[o + 8] & FL.ground) !== 0; // (walking: never dip below the ground)
      for (let c = 0; c < 3; c++) {
        if (c === 1 && flat) { out.y = lerp(A[o + 1], B[o + 1], k); continue; }
        out.setComponent(c, h00 * A[o + c] + h10 * this._slope(j, o, c) * h + h01 * B[o + c] + h11 * this._slope(j + 1, o, c) * h);
      }
    }
    if (mid) out.y += 1.05;
    return out;
  }
  _slope(j, o, c) { // how fast a Titan's coordinate changes at frame j (from the frames either side)
    const fr = this.frames, n = fr.length, P = fr[j];
    const a = j > 0 && P.t - fr[j - 1].t < 0.25 && linked(fr[j - 1].a, P.a, o) ? fr[j - 1] : P;
    const b = j < n - 1 && fr[j + 1].t - P.t < 0.25 && linked(P.a, fr[j + 1].a, o) ? fr[j + 1] : P;
    return a === b ? 0 : (b.a[o + c] - a.a[o + c]) / (b.t - a.t);
  }
}

// ---------------------------------------------------------------------------------------------
// One reel playing: poses the Titans and the flying food from the recording, replays the bursts and
// sounds, directs the camera and runs the overlay. The live match waits, and is put back after.
class Reel {
  constructor(hl, clips, mode, done, opts = {}) {
    this.hl = hl; this.g = hl.game; this.clips = clips; this.mode = mode; this.done = done;
    this.live = !!opts.live;   // online: the match goes on underneath (see unpose)
    this.rInv = new Map();     // (online) what each Titan holds in the replay, apart from what they hold live
    this.rKo = new Map();
    this.ghosts = new Map(); // pid -> mesh
    this.lent = new Set(); // (0.75) Titans who left the room since: back in the scene for the replay
    this.zg = new Map();     // (0.50) a recorded utensil zone -> its replayed one
    this.pg = new Map();     // ... a recorded puddle -> its replayed one
    this.ag = new Map();     // ... a recorded ice storm -> its replayed one
    this.wg = new Map();     // (0.54) ... a Legendary freeze wave -> its replayed ring
    this.streams = new Set(); // (0.54) Titans whose Legendary cone or beam is shown now
    this.paths = new Map();  // pid -> the flight path of a throw in this play
    this.realDt = 0; this.fxStep = 0;
    // (1.0) what a hit does to the camera: a push along with it, a jolt, the lens in, a rush toward the middle, a flash
    this.push = 0; this.pushD = new THREE.Vector3(); this.shake = 0; this.wob = 0; this.punch = 0; this.rush = 0; this.flash = 0;
    this.look = hl.cinema?.look || {}; Object.assign(this.look, { blur: 0, dim: 0, grey: 0, rush: 0, flash: 0, dark: 1 });
    this.kos = new Map();
    this._save();
    this._makeFx();
    this.el = (id) => document.getElementById(id);
    this.root = this.el('reel');
    this.root.hidden = false;
    document.body.classList.add('reeling');
    this.root.classList.remove('out', 'slow', 'bullet', 'wiping');
    this.el('reel-cap').classList.remove('on');
    this.tagEl = [this.el('reel-tag-a'), this.el('reel-tag-b')]; for (const el of this.tagEl) { el.hidden = true; el._on = false; el._i = -1; }
    this.distEl = this.el('reel-dist'); this.distB = this.distEl.querySelector('b');
    this.distEl.classList.remove('on');
    const me = this.g.player && this.hl.idx.get(this.g.player);
    this.me = me; this.big = opts.title || (mode === 'me' ? 'Your highlights' : 'Match highlights');
    this.wipe = new SplatWipe(this.el('reel-paint')); this.wipe.clear();
    this.dir = new Director(this);
    // (1.0) the whole reel laid out in beats: a title, the plays, a card before the best one, the end
    this.tl = []; let b = 0;
    const add = (type, beats, o = {}) => { this.tl.push({ type, b0: b, b1: b + beats, ...o }); b += beats; };
    // (1.5.1) Who hit whom is told before the last play only. The others have those beats for the play itself.
    const plan = () => clips.forEach((c, i) => { const last = i === clips.length - 1; c.plan = this.dir.plan(c, i, last, this.live, last ? 0 : VS); });
    for (const c of clips) this._prepare(c); plan();
    if (this.live) while (clips.length > 1 && clips.reduce((n, c) => n + c.plan.beats, 12) > 60) { // (the room waits for it: 30 seconds at most)
      const i = opts.mine ? clips.findIndex((c) => c.a !== me) : 0; // (1.4.4: your best play stays: being the smallest it was the first to go)
      clips.splice(Math.max(0, i), 1); plan();
    }
    clips.forEach((c, i) => {
      const best = i === clips.length - 1 && clips.length > 1, p = c.plan;
      c.t0 = Math.min(...p.segs.map((x) => x.t0)); c.t1 = Math.max(c.t1, ...p.segs.map((x) => x.t1)); // (what online keeps of the recording)
      if (!i) add('title', 4, { i });
      if (best) add('card', 5, { i, wipe: true }); else if (clips.length === 1) add('vs', VS, { i, wipe: true });
      add('clip', p.beats, { i, plan: p, best, wipe: !best || !i });
    });
    add('end', 3, { i: clips.length - 1 });
    this.progEl = this.el('reel-prog'); this.progEl.innerHTML = clips.map(() => '<i><b></b></i>').join(''); // (1.3.5: a piece for each play)
    this.parts = clips.map((c, i) => { const x = this.tl.filter((o) => o.i === i && o.type !== 'end'); return [x[0].b0, x.at(-1).b1, this.progEl.children[i].firstChild]; });
    for (const c of clips) for (const i of [c.a, ...c.hits.map((h) => h.b)]) this._face(i); // (asked for now, there by the time they're shown)
    this.beats = b; this.beat = 0; this.at = -1; this.ci = -1; this.t = 0;
    this._enter(0);
  }

  // ---------------------------------------------------------------- save and put back the live match
  // What a reel changes on the Titans: where they are, what they're doing, what they hold.
  _grab() {
    return this.hl.actors.map((a) => ({
      a, pos: a.pos.clone(), vel: a.vel.clone(), yaw: a.yaw, aimY: a.aimDir.y, alive: a.alive, vis: a.root.visible,
      onGround: a.onGround, gliding: a.gliding, dashT: a.dashT, frozenUntil: a.frozenUntil, trippedUntil: a.trippedUntil,
      rootedUntil: a.rootedUntil, burnUntil: a.burnUntil, charging: a.charging, chargeT: a.chargeT, armT: a.armT,
      eat: a.eat, shieldUp: a.shieldUp, inv: a.inv, sel: a.sel, hitFlash: a.hitFlash, fpCam: a.fpCam, utensil: a.utensil,
      winT: a.winT, koT: a.koT, koPos: a.koPos, koDir: a.koDir, koSpin: a.koSpin, koYaw: a.koYaw, // (1.0: the tumble of one splatted)
    }));
  }
  _putBack(list) {
    for (const x of list) {
      const a = x.a;
      Object.assign(a, {
        yaw: x.yaw, alive: x.alive, onGround: x.onGround, gliding: x.gliding, dashT: x.dashT, frozenUntil: x.frozenUntil,
        trippedUntil: x.trippedUntil, rootedUntil: x.rootedUntil, burnUntil: x.burnUntil, charging: x.charging, chargeT: x.chargeT,
        armT: x.armT, eat: x.eat, shieldUp: x.shieldUp, inv: x.inv, sel: x.sel, hitFlash: x.hitFlash, fpCam: x.fpCam, utensil: x.utensil,
        winT: x.winT, koT: x.koT, koPos: x.koPos, koDir: x.koDir, koSpin: x.koSpin, koYaw: x.koYaw,
      });
      if (!(x.koT > 0)) { a.body.rotation.set(0, 0, 0); a.body.scale.setScalar(1); }
      a.pos.copy(x.pos); a.vel.copy(x.vel); a.aimDir.y = x.aimY;
      a.root.visible = x.vis; a.root.scale.set(1, 1, 1);
    }
  }
  _save() {
    const g = this.g;
    this.saved = {
      time: g.time, fovKick: g.fovKick, fov: g.camera.fov,
      camPos: g.camera.position.clone(), camQ: g.camera.quaternion.clone(),
      tide: [g.tide.x, g.tide.z, g.tide.r], gim: g.world.gim?.run ? [g.world.gim.t, g.world.gim.run] : null,
      actors: this._grab(),
      projVis: this.g.projectiles.list.map((p) => [p, p.mesh.visible]),
      hud: !g.hud.el.hidden,
    };
    g.hud.show(false);
    g.previewDots.count = 0;
    g.fx.clear();
    if (this.live) return; // (online: posed and put back frame by frame, see _pose)
    for (const p of this.g.projectiles.list) p.mesh.visible = false;
    this.saved.world = this._hideWorld();
    for (const a of this.hl.actors) { a.fpCam = null; a.inv = [null, null, null, null, null]; a.sel = 0; a.koT = 0; a.koPos = a.koDir = null; }
  }
  // Online, the match goes on under the reel (the host still runs the room). Each frame: keep the live
  // state, hide what's live but not in the replay (thrown food, Titans who came later), pose the
  // replay, draw it; then unpose puts the live state back (main.js calls it once the frame is drawn,
  // game.update before stepping), so the match carries on exactly as if nobody watched.
  _pose() {
    const g = this.g;
    this.posed = {
      time: g.time, actors: this._grab(), gim: g.world.gim?.run ? [g.world.gim.t, g.world.gim.run] : null,
      proj: g.projectiles.list.map((p) => [p, p.mesh.visible]),
      others: g.actors.filter((a) => !this.hl.idx.has(a)).map((a) => [a, a.root.visible]),
    };
    for (const p of g.projectiles.list) p.mesh.visible = false;
    this.posed.world = this._hideWorld();
    for (const [a] of this.posed.others) { a.root.visible = false; a.glint.visible = false; }
    for (const a of this.hl.actors) {
      if (!this.rInv.has(a)) this.rInv.set(a, [null, null, null, null, null]);
      a.fpCam = null; a.inv = this.rInv.get(a); a.sel = 0;
      Object.assign(a, this.rKo.get(a) || { koT: 0, koPos: null, koDir: null }); // (the replay's own tumble, from frame to frame)
    }
    g.previewDots.count = 0;
  }
  unpose() {
    const s = this.posed;
    if (!s) return;
    this.posed = null;
    const g = this.g;
    for (const a of this.hl.actors) this.rKo.set(a, { koT: a.koT, koPos: a.koPos, koDir: a.koDir, koSpin: a.koSpin, koYaw: a.koYaw });
    this._putBack(s.actors);
    for (const [p, v] of s.proj) p.mesh.visible = v && !p.done;
    this._showWorld(s.world);
    for (const [a, v] of s.others) a.root.visible = v;
    g.time = s.time;
    g.world.setTide(g.tide.x, g.tide.z, g.tide.r); if (s.gim) g.world.gim?.show(...s.gim);
  }
  // (0.50) The live match's utensil zones and puddles, hidden while the replay shows its own.
  _hideWorld() {
    const g = this.g, list = [];
    for (const z of g.utensils.zones) if (z.mesh) list.push([z.mesh, z.mesh.visible]);
    for (const z of g.surface.zones) list.push([z.mesh, z.mesh.visible]);
    for (const v of g.abilities.vortices) list.push([v.group, v.group.visible]);
    for (const m of g.utensils.lunch.meshes()) list.push([m, m.visible]); // (0.95: the Golden Lunchbox, and the beams over who holds a Legendary)
    for (const [m] of list) m.visible = false;
    return list;
  }
  _showWorld(list) {
    for (const [m, v] of list || []) m.visible = v;
    this.g.abilities.drawAt(this.g.time); // (the live ground fires and spikes again)
  }
  _clearWorld() {
    const g = this.g;
    for (const z of this.zg.values()) g.utensils._dropZone(z);
    for (const z of this.pg.values()) g.surface.dropPuddle(z);
    for (const v of this.ag.values()) g.abilities._dropVortex(v);
    for (const m of this.wg.values()) g.utensils.legend._dropWave({ mesh: m });
    for (const a of this.streams) this._endStream(a);
    for (const a of this.hl.actors) if (a.rotHold != null) { a.rotHold = null; g.arena.rot?.look(a); } // (1.4.4: as they are now)
    this.zg.clear(); this.pg.clear(); this.ag.clear(); this.wg.clear(); this.streams.clear();
  }
  _endStream(a) { a.replayStream = false; const fx = this.g.utensils.legend.fx.get(a); if (fx && !a.streamOn) fx.grp.visible = false; }
  _drop(m) { // a replayed food (and its utensil coat) back to the pools
    this.g.utensils.releaseAttach(m.userData.att); m.userData.att = null; m.userData.uv = null; m.userData.prevPos = null; // (1.9.2: no tracer from where the last one was)
    this.g.projectiles.releaseMesh(m.userData.food, m);
  }
  _restore() {
    const g = this.g, s = this.saved;
    for (const a of this.lent) { if (!g.actors.includes(a)) { a.hide(); g.scene.remove(a.root); } }
    this.lent.clear();
    for (const m of this.ghosts.values()) this._drop(m);
    this.ghosts.clear();
    this._clearWorld();
    if (this.live) { // (online: the match went on; it's back as it is now, the camera to the match)
      this.unpose();
      for (const a of this.hl.actors) { a.root.scale.set(1, 1, 1); a._refreshHeld(); }
      g.camera.fov = s.fov; g.camera.updateProjectionMatrix();
      g.fx.clear(); g.fx.film(null); g.world.film(null);
      g.hud.show(s.hud);
      return;
    }
    this._putBack(s.actors);
    for (const x of s.actors) x.a._refreshHeld();
    for (const [p, v] of s.projVis) p.mesh.visible = v && !p.done;
    this._showWorld(s.world);
    g.time = s.time; g.fovKick = s.fovKick;
    g.camera.position.copy(s.camPos); g.camera.quaternion.copy(s.camQ); g.camera.fov = s.fov; g.camera.updateProjectionMatrix();
    g.world.setTide(...s.tide); if (s.gim) g.world.gim?.show(...s.gim);
    g.fx.clear(); g.fx.film(null); g.world.film(null);
    g.hud.show(s.hud);
  }
  finish(quiet = false) {
    if (this.over) return;
    this.over = true;
    this.root.hidden = true;
    this.root.classList.remove('slow', 'bullet');
    document.body.classList.remove('reeling');
    this.el('reel-title').classList.remove('on');
    this.distEl.classList.remove('on');
    this.wipe.clear(); this.wipe.draw(0);
    this._disposeFx();
    this._restore();
    this.done(quiet);
  }
  skip() { this.finish(); }
  next() { // (1.0) the next play, there and then, its beat with it (1.9.2: from a card: the play it's about)
    const now = this.tl[this.at]; let i = this.at + 1; while (now.type === 'clip' && i < this.tl.length && this.tl[i].type !== 'end' && this.tl[i].i === now.i) i++;
    if (this.tl[this.at].type === 'end' || i >= this.tl.length || this.tl[i].type === 'end') { this.finish(); return; }
    this.beat = this.tl[i].b0; this.g.music?.seek?.(this.beat);
    this._enter(i);
  }
  // (1.0) The beat it's at: the tune's when it plays (gently drawn to it: a slow frame doesn't jump), else counted.
  _clock(dt) {
    this.beat += dt / BEAT;
    const m = this.g.music?.at?.(); if (m == null) return;
    const d = m - this.beat;
    if (Math.abs(d) > 1) this.g.music.seek(this.beat); else this.beat = Math.max(this.beat - dt / BEAT, this.beat + d * Math.min(1, dt * 5));
  }
  // What the tune should play at a beat: the part, how far in, how long it goes on, which play (each a step higher).
  cue(b) {
    const it = this.tl.find((x) => b < x.b1); if (!it || b < it.b0) return null;
    let sec = it.type, b0 = it.b0, b1 = it.b1;
    if (it.type === 'clip') { const q = b - it.b0, m = it.plan.marks.find((x) => q < x.b1) || it.plan.marks.at(-1); sec = m.sec; b0 = it.b0 + m.b0; b1 = it.b0 + m.b1; }
    return { sec, into: b - b0, left: b1 - b, n: it.i };
  }
  ko(b) { return this.kos.has(b); }
  cheer(a) { return this.seg?.cheer && a === this.hl.actors[this.clip.a] ? this.cheerT : -1; }

  // ---------------------------------------------------------------- the reel's own effects
  // Glowing trails behind the flying food, and shockwave rings where it lands.
  _makeFx() {
    const g = this.g;
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.955, 1, 72);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#fff1c2', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false }));
      m.visible = false; m.renderOrder = 6; m.frustumCulled = false;
      g.scene.add(m);
      this.rings.push({ m, age: 9, delay: 0, life: 0.55, size: 4 });
    }
    this.lit = new Float32Array(32); this.seenWas = new Float32Array(32);
    this.marks = ['#ffd12a', '#ff4532'].map((color) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, fog: false }));
      m.visible = false; m.renderOrder = 4; g.scene.add(m); return m;
    });
    this.trails = [];
    for (let i = 0; i < 4; i++) {
      const geo = new THREE.BufferGeometry();
      const pos = new THREE.BufferAttribute(new Float32Array(TRAIL_N * 9), 3).setUsage(THREE.DynamicDrawUsage);
      const col = new THREE.BufferAttribute(new Float32Array(TRAIL_N * 12), 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', pos); geo.setAttribute('color', col);
      const idx = []; // three across each point: an edge, the bright core, the other edge
      for (let k = 0; k < TRAIL_N - 1; k++) { const a = k * 3, b = a + 3; idx.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1); }
      geo.setIndex(idx);
      geo.setDrawRange(0, 0);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, fog: false }));
      mesh.visible = false; mesh.renderOrder = 5; mesh.frustumCulled = false;
      g.scene.add(mesh);
      this.trails.push({ mesh, pos, col, tr: null });
    }
    this._tp = Array.from({ length: TRAIL_N }, () => new THREE.Vector3());
  }
  _disposeFx() {
    for (const o of [...this.marks, ...this.rings.map((r) => r.m), ...this.trails.map((t) => t.mesh)]) {
      this.g.scene.remove(o); o.geometry.dispose(); o.material.dispose();
    }
  }
  _ring(at, size, delay = 0, life = 0.55, color = null) {
    const r = this.rings.find((x) => x.age - x.delay >= x.life) || this.rings[0];
    r.m.position.copy(at); Object.assign(r, { age: 0, delay, life, size });
    r.m.material.color.copy(_col.copy(color).lerp(WHITE, 0.5));
  }
  _drawRings(dt) { // (in real time: they spread through the freeze)
    for (const r of this.rings) {
      r.age += dt;
      const k = (r.age - r.delay) / r.life;
      if (k < 0 || k >= 1) { r.m.visible = false; continue; }
      r.m.visible = true;
      r.m.scale.setScalar(lerp(0.3, r.size, 1 - (1 - k) ** 3));
      r.m.material.opacity = 0.32 * (1 - k) ** 1.5;
      r.m.quaternion.copy(this.g.camera.quaternion);
    }
  }
  // A streak of juice behind each throw in the play, in the food's colours (1.0: flat paint, thinning out to nothing
  // a few metres behind; it was a see-through beam all the way back): points spaced along its flight.
  _setTrails(c) {
    for (const R of this.trails) { R.tr = null; R.mesh.visible = false; }
    let i = 0;
    for (const [pid, P] of this.paths) {
      if (i >= this.trails.length) break;
      const h = c.hits.find((x) => x.pid === pid);
      if (!h) continue; // (a lead-up hit's throw: no trail, it's a quick cut)
      const cols = PALETTE[BURST[P.food]] || PALETTE.tomato;
      const s = P.s, t1 = pathEnd(P);
      const t0 = Math.min(t1, Math.max(s[0], c.t0 - 0.5));
      let len = 0;
      for (let k = 4; k < s.length; k += 4) if (s[k] >= t0) len += Math.hypot(s[k + 1] - s[k - 3], s[k + 2] - s[k - 2], s[k + 3] - s[k - 1]);
      const gap = Math.max(0.25, len / (TRAIL_N - 4));
      const prev = pathAt(P, t0, new THREE.Vector3()), cur = new THREE.Vector3();
      const pts = [t0, prev.x, prev.y, prev.z];
      const steps = Math.min(3000, Math.ceil((t1 - t0) * 600) + 2);
      let acc = 0;
      for (let k = 1; k <= steps && pts.length < (TRAIL_N - 2) * 4; k++) {
        const tt = t0 + ((t1 - t0) * k) / steps;
        pathAt(P, tt, cur);
        acc += cur.distanceTo(prev); prev.copy(cur);
        if (acc >= gap || k === steps) { acc = 0; pts.push(tt, cur.x, cur.y, cur.z); }
      }
      this.trails[i++].tr = {
        P, pts, end: t1, after: 0, tail: Math.max(3, Math.round(5 / gap)), wide: 0.34 * Math.min(0.4, (FOODS[P.food]?.radius ?? 0.3) * 0.75),
        edge: cols[0], core: cols[1] || cols[0],
      };
    }
  }
  _drawTrails() {
    const cp = this.g.camera.position, t = this.t;
    for (const R of this.trails) {
      const T = R.tr;
      if (!T || t < T.pts[0]) { R.mesh.visible = false; continue; }
      if (t >= T.end) T.after += this.realDt;
      const fade = 1 - smooth(T.after / 0.3);
      const pts = T.pts;
      let n = 0;
      while (n * 4 < pts.length && pts[n * 4] <= t) n++;
      const head = t < T.end, i0 = Math.max(0, n - T.tail), m = Math.min(TRAIL_N, n - i0 + (head ? 1 : 0));
      if (fade <= 0 || m < 2) { R.mesh.visible = false; continue; }
      R.mesh.visible = true;
      const P = this._tp;
      for (let i = 0; i < m; i++) {
        const q = i + i0;
        if (q < n) P[i].set(pts[q * 4 + 1], pts[q * 4 + 2], pts[q * 4 + 3]);
        else pathAt(T.P, t, P[i]); // (the food itself)
      }
      const pa = R.pos.array, ca = R.col.array;
      for (let i = 0; i < m; i++) {
        const f = i / (m - 1), Q = P[i];
        _u.subVectors(P[Math.min(m - 1, i + 1)], P[Math.max(0, i - 1)]); // along it
        _v.subVectors(cp, Q);                                            // toward the camera
        const dc = _v.length();
        _w.crossVectors(_u, _v);
        if (_w.lengthSq() < 1e-10) _w.crossVectors(_u, UP);
        if (_w.lengthSq() < 1e-10) _w.set(1, 0, 0);
        _w.normalize().multiplyScalar(T.wide * f ** 0.8 * fade * smooth((dc - 1) / 2.4) * (1 + 0.16 * Math.sin((i + i0) * 1.9)) * Math.max(1, dc / 18)); // (still a line far away; nothing right by the lens)
        const o = i * 9;
        pa[o] = Q.x - _w.x; pa[o + 1] = Q.y - _w.y; pa[o + 2] = Q.z - _w.z;
        pa[o + 3] = Q.x; pa[o + 4] = Q.y; pa[o + 5] = Q.z;
        pa[o + 6] = Q.x + _w.x; pa[o + 7] = Q.y + _w.y; pa[o + 8] = Q.z + _w.z;
        const q = i * 12, E = T.edge, C = T.core;
        ca[q] = ca[q + 8] = E.r; ca[q + 1] = ca[q + 9] = E.g; ca[q + 2] = ca[q + 10] = E.b; ca[q + 3] = ca[q + 7] = ca[q + 11] = 1;
        ca[q + 4] = C.r; ca[q + 5] = C.g; ca[q + 6] = C.b;
      }
      R.pos.needsUpdate = true; R.col.needsUpdate = true;
      R.mesh.geometry.setDrawRange(0, (m - 1) * 12);
    }
  }

  // ---------------------------------------------------------------- overlay
  _title(big, small, dur = 1.9) {
    const t = this.el('reel-title');
    t.innerHTML = `<strong>${big}</strong>${small[0] === '<' ? small : small ? `<span>${small}</span>` : ''}`;
    t.classList.remove('on'); void t.offsetWidth; t.classList.add('on');
    this.titleT = dur;
  }
  _name(i, mid = false) {
    if (i === this.me) return `<b class="you">${mid ? 'you' : 'You'}</b>`;
    const m = this.hl.meta[i];
    return `<b class="nm" style="--c:${m?.color || '#fff'}">${esc(m?.name || 'Titan')}</b>`;
  }
  // (1.3.5) One line at the bottom that stays put all through a play, the way the throw goes: who throws, with what, at whom;
  // and once it lands, what came of it in the middle. The star of the play gold, who it's for red: as over their heads, and
  // round them in the picture. (It was a sentence, then another one, then a badge and a third.)
  _line(how) {
    if (this.lineIs === how || this.clip !== this.clips.at(-1)) return; const was = this.lineIs; this.lineIs = how;
    const c = this.clip, line = this.el('reel-line');
    if (how === 'hero') { line.classList.remove('on'); this._caption(c, true); return; }
    const next = how.startsWith('next') ? +how.slice(4) : 0, n = next || (how.startsWith('done') ? +how.slice(4) || c.hits.length : 0), fresh = !was;
    line.innerHTML = this._match(c, n, false, next);
    if (fresh) { line.classList.remove('on'); void line.offsetWidth; } line.classList.toggle('hit', n > 0 && !next); line.classList.add('on');
  }
  // Who, with what, to whom. n: how many of them it has hit so far (0: none yet); next: on its way to this one of them.
  _match(c, n = 0, big = false, next = 0) {
    const h = c.hits[next || Math.max(0, n - 1)] || c.hits[0], dodge = c.kind === 'dodge', nm = (i, foe) => `<span class="rn ${foe ? 'foe' : 'star'}">${big ? this._pic(i) : ''}<b>${foe ? '' : '★ '}${i === this.me ? 'You' : esc(this.hl.meta[i]?.name || 'Titan')}</b></span>`;
    const to = [...new Set(c.hits.map((x) => x.b))], foes = to.map((i, k) => nm(i, true).replace('class="rn', `class="rn${c.ko && k < n ? ' out' : ''}`)).join('');
    const food = h.food || c.food, ab = !dodge && (ABILITY[food] || (HOW[food] && [HOW[food], '#ff7a1c'])), id = rootOf(food), pic = !ab && (FOOD_IDS.includes(id) || id === 'peel') ? this.hl.pics?.(id) : '';
    const what = ab ? `<em style="--c:${ab[1]}">${ab[0]}</em>` : pic ? `<img ${pic} alt="${esc(foodName(food))}">` : '';
    const did = dodge ? 'missed' : c.ko ? 'splatted' : 'hit';
    const mid = `<span class="rw">${what}${n && !next ? `<u>${did}</u>` : '<s></s>'}</span>`;
    const far = !dodge && c.dist >= 12 && c.count === 1 ? `${Math.round(c.dist)}\u00a0m` : '', u = !dodge && UTENSIL_BY_ID[c.u];
    const more = n || big ? [far, u ? esc(u.name) : '', !dodge && c.hits.some((x) => x.bank) ? 'off the wall' : ''].filter(Boolean).join(' · ') : '';
    return `<span class="rrow">${dodge ? foes : nm(c.a, false)}${mid}${dodge ? nm(c.a, false) : foes}</span>${more ? `<small>${more}</small>` : ''}`;
  }
  _kind(c) {
    const n = c.count;
    if (c.kind === 'dodge') return n > 1 ? `${mult(n)} dodge` : 'Dodge';
    if (c.kind === 'hit') return c.head ? 'Direct hit' : 'Big hit';
    if (n === 1 && c.hits.some((h) => h.bank)) return c.ko ? 'Bank shot splat' : 'Bank shot'; // (0.50; a double, a triple keeps its name)
    if (n === 1 && c.hits.some((h) => h.nth > 1)) return c.ko ? 'Skewer splat' : 'Skewered';
    if (c.kind === 'snipe') return c.ko ? 'Snipe splat' : 'Snipe';
    return c.final ? (n > 1 ? `${mult(n)} splat to win` : 'Winning splat') : n > 1 ? `${mult(n)} splat` : 'Splat';
  }
  // A Titan's picture (the Locker's, if it's drawn: icons.js), on their role's colour.
  _face(i) { const a = this.hl.actors[i]; return a?.skinId ? this.hl.pics?.(`skin:${a.skinId}`) || '' : ''; }
  _pic(i) { const f = this._face(i), rot = this.g.arena?.rottenMode && this.hl.rotAt(i, this.clip.hits[0].tk - 0.1); return `<i class="rf${rot ? ' rot' : ''}">${f ? `<img ${f} alt="">` : ''}</i>`; }
  // The card on the paint before the only play: which one, what to look out for, who does it to whom.
  _card(c, i) {
    const v = this.el('reel-vs'); v.innerHTML = `<p>Play ${i + 1} of ${this.clips.length}</p><strong>${this._kind(c)}</strong><div class="reel-line big on">${this._match(c, 0, true)}</div>`;
    v.classList.remove('on'); void v.offsetWidth; v.classList.add('on');
  }
  _show(kind, text, hero = false) {
    const cap = this.el('reel-cap'); this.el('reel-kind').textContent = kind; this.el('reel-kind').hidden = !kind; this.el('reel-text').innerHTML = text; this.el('reel-name').hidden = !hero;
    cap.classList.remove('on'); void cap.offsetWidth; cap.classList.add('on');
  }
  _caption(c, hero = false) {
    const n = c.count, a = this._name(c.a), b = this._name(c.hits[0].b, true), food = foodName(c.food);
    const kind = this._kind(c); let text;
    if (c.kind === 'dodge') text = `${a} dodged ${n > 1 ? `${n} throws` : c.hits[0].b === this.me ? `${b}r ${food || 'throw'}` : `${b}'s ${food || 'throw'}`}`;
    else if (c.kind === 'snipe') text = `${a} ${c.ko ? 'splatted' : 'hit'} ${b} from <b>${Math.round(c.dist)}\u00a0m</b>${food ? ` with ${/^[aeiou]/i.test(food) ? 'an' : 'a'} ${food}` : ''}`;
    else if (c.kind === 'hit') text = `${a} hit ${b} for <b>${Math.round(c.amt)}</b>`;
    else {
      const victims = c.hits.map((h) => this._name(h.b, true));
      text = `${a} splatted ${victims.length > 1 ? `${victims.slice(0, -1).join(', ')} and ${victims.at(-1)}` : victims[0]}${c.dist >= 12 && n === 1 ? ` from <b>${Math.round(c.dist)}\u00a0m</b>` : ''}`;
    }
    // (0.50) the utensil that made it, and its trick: banked off a wall, on through another Titan
    const u = c.kind !== 'dodge' && UTENSIL_BY_ID[c.u], bank = c.kind !== 'dodge' && c.hits.some((h) => h.bank), skew = c.kind !== 'dodge' && c.hits.some((h) => h.nth > 1);
    if (u) text += ` <span class="ut"><img src="${utensilIcon(c.u)}" alt="">${esc(u.name)}${bank ? ', off the wall' : skew ? ', on through' : ''}</span>`;
    else if (c.kind !== 'dodge' && ABILITY[c.food]) text += ` <span class="ut ab" style="--c:${ABILITY[c.food][1]}">${ABILITY[c.food][0]}</span>`;
    const nm = this.el('reel-name'), m = this.hl.meta[c.a]; // (1.0) whoever did it, big, in their colour
    nm.textContent = c.a === this.me ? 'You' : m?.name || 'Titan'; nm.style.setProperty('--c', `#${vivid(m?.color).getHexString()}`); nm.style.setProperty('--n', Math.max(4, nm.textContent.length));
    this._show(kind, text, hero);
  }
  // (1.1) The two it's about, by name, over their heads: who throws, and who it's for with their health going down
  // (in the match's own colours: Gone Rotten's are red for the Fresh, mouldy green for the Rotten).
  _tags(dt) {
    const s = this.seg.shot, h = s.h, c = this.clip, on = this.stage === 'clip' && s.type !== 'hero', cam = this.g.camera, W = innerWidth, H = innerHeight;
    const dodge = c.kind === 'dodge', who = [dodge ? h.b : c.a, dodge ? c.a : h.b], rm = !!this.g.arena?.rottenMode;
    for (let k = 0; k < 2; k++) {
      const el = this.tagEl[k], q = el._q ||= { name: el.querySelector('.name'), h: el.querySelector('.h'), was: el.querySelector('.fx-was'), g: el.querySelector('.g'), num: el.querySelector('.rt-num'), bits: el.querySelector('.rt-bits') }, i = who[k], a = this.hl.actors[i];
      const down = k === 1 && this.ko(i) && this.popped.has(h); let x = 0, y = 0, show = on && !!a && (down || a.root.visible);
      if (show) { _x.copy(a.pos).setY(a.pos.y + 2.15); if (down && s.B) _x.copy(s.B).setY(s.B.y + 1.1); _x.project(cam); // (one sent tumbling: where they stood)
        x = (_x.x * 0.5 + 0.5) * W; y = (0.5 - _x.y * 0.5) * H; show = _x.z < 1 && x > -W * 0.02 && x < W * 1.02 && y > -H * 0.1 && y < H * 0.95; const e = Math.min(90, W * 0.12); x = clamp(x, e, W - Math.max(e, Math.min(130, W * 0.26))); y = clamp(y, H * 0.11 + Math.max(48, H * 0.075) + (this.distEl.classList.contains('on') && Math.abs(x - W / 2) < 130 ? H * 0.09 : 0), H * 0.78); } // (1.3.5: held inside the picture, not gone at its edge)
      const back = show && !el._on; if (el._on !== show) { el._on = show; el.hidden = !show; }
      if (!show) continue;
      const role = (k === 1) === dodge ? 'star' : 'foe'; if (el._role !== role) { el._role = role; el.classList.toggle('star', role === 'star'); el.classList.toggle('foe', role === 'foe'); }
      if (el._i !== i) { el._i = i; el._hp = -1; el._ko = false; this._mended(el); q.name.textContent = i === this.me ? 'You' : this.hl.meta[i]?.name || 'Titan'; }
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      const rot = rm && this.hl.rotAt(i, Math.min(this.t, h.tk - 0.05)), col = rm ? '#f0503a' : barColor(this.hl.meta[i]?.color || '#fff');
      if (el._c !== col) { el._c = col; el.style.setProperty('--c', col); } if (el._r !== rot) { el._r = rot; el.classList.toggle('fx-rot', rot); }
      const got = this.popped.has(h) && k === 1 && !dodge, hp = Math.round((down ? 0 : got ? Math.min(this.hl.hpAt(i, this.t), this.hl.hpAt(i, h.tk + 0.1)) : this.hl.hpAt(i, k ? Math.min(this.t, h.ti - 0.04, h.tk - 0.04) : this.t)) * 100);
      const bang = down && !el._ko && !back; el._ko = down; // (the splat itself: even when the hit took their last 1%)
      if (el._hp !== hp || bang) {
        const hit = !k || dodge ? null : got ? h : null, now = hit && el._hit !== hit; // (its number counts once)
        const lost = el._hp - hp, cut = el._hp < 0 || lost < 0 || (back && !now); el._hp = hp;
        if (hit) el._hit = hit;
        if (cut && !hit) el._hit = null; // (seen again: the same number again)
        if (cut) this._mended(el, hp); else if (lost >= 2 || bang) this._tagHit(el, lost, down, now ? hit.amt : 0, this.hl.fullAt(i, h.tk - 0.1), hit || h);
      } else if (back) this._mended(el, hp); // (back in view: an old number doesn't fly again)
      const gl = down ? 0 : Math.round(this.hl.glazeAt(i, k && !got ? Math.min(this.t, h.tk - 0.05) : this.t) * 50) * 2, low = hp > 0 && hp <= 30;
      if (el._g !== gl) { el._g = gl; q.g.style.width = `${gl}%`; } if (el._low !== low) { el._low = low; el.classList.toggle('low', low); }
      this._bar(el, dt);
    }
  }
  // (1.3.4) A bar as it was before any hit; and one that has just lost `lost` percent: it jolts, and what it took flies off
  // it (quick ones add up). A splat: it runs out, and bursts into bits in the food's colours.
  // (1.3.5) All of it is drawn here, a bit each frame: v.hp and v.was: how full it is shown, and how far the darker piece it
  // lost reaches; hit, ko: seconds since. It was left to the page's own animations: with "Reduce motion" on, on the
  // device, there are none, and the white flash laid over the bar never went away again. And no white any more.
  _mended(el, hp = 100) {
    const v = el._v ||= {}; v.hp = v.was = hp; v.hold = 0; v.hit = v.ko = 9; el._sum = 0; v.bits = false;
    el._q.bits.textContent = ''; el.classList.remove('ko');
  }
  _tagHit(el, lost, ko, amt, full, h) {
    const q = el._q, v = el._v, n = Math.max(1, Math.round(amt || lost / 100 * full)), more = v.hit < 0.5;
    el._sum = more ? el._sum + n : n; v.hold = 0.32; v.hit = v.hit < 0.2 && !ko ? 0.1 : 0; // (one after the other, as from a jet: it doesn't start from the top each time)
    q.num.textContent = `-${el._sum}`; q.num.classList.toggle('crit', ko || !!h.head);
    if (ko) { v.ko = 0; v.bits = false; v.food = h.food || this.clip.food; el.classList.add('ko'); }
  }
  _bar(el, dt) {
    const q = el._q, v = el._v, hp = el._hp, calm = document.documentElement.classList.contains('calm'), set = (e, k, x) => { if (e[`_${k}`] !== x) { e[`_${k}`] = x; if (k.startsWith('--')) e.style.setProperty(k, x); else e.style[k] = x; } };
    v.hit += dt; v.ko += dt;
    v.hp += (hp - v.hp) * (1 - Math.exp(-dt * (v.ko < 9 ? 11 : 16))); if (Math.abs(v.hp - hp) < 0.4) v.hp = hp;
    if ((v.hold -= dt) < 0) v.was = Math.max(v.hp, v.was - dt * (40 + (v.was - v.hp) * 4));
    set(q.h, 'width', `${v.hp.toFixed(1)}%`); set(q.was, 'width', `${Math.max(v.hp, v.was).toFixed(1)}%`);
    const j = Math.max(0, 1 - v.hit / 0.42), m = q.mini ||= el.querySelector('.mini'), B = clamp((v.ko - 0.42) / 0.2, 0, 1), out = v.ko < 9 || el._ko ? B : 0; // (B: bursting, once it has run out)
    set(el, '--f', (j * j).toFixed(2)); set(el, '--l', el._low ? (0.5 - 0.5 * Math.cos(this.beat * 11)).toFixed(2) : '0');
    set(m, 'transform', calm || (!j && !out) ? '' : `translateX(${(Math.sin(v.hit * 46) * 6 * j * j).toFixed(1)}px) scale(${(1 + 0.3 * j * j + 0.5 * out).toFixed(3)}, ${((1 + 0.6 * j * j) * (1 - 0.85 * out)).toFixed(3)}) rotate(${(Math.sin(v.hit * 38 + 2) * 5 * j * j).toFixed(1)}deg)`);
    set(m, 'opacity', el._ko && v.ko >= 9 ? '0' : (1 - out * out).toFixed(2));
    const u = v.hit / 1.2, e = 1 - (1 - Math.min(1, u * 5)) ** 3;
    set(q.num, 'opacity', u >= 1 ? '0' : Math.min(1, (1 - u) * 3.4).toFixed(2));
    if (u < 1) set(q.num, 'transform', calm ? 'translate(0.3em, -60%)' : `translate(${(-0.6 * (1 - e) * 1.5 + 0.3).toFixed(2)}em, ${(-50 - 14 * e - 70 * Math.max(0, u - 0.4)).toFixed(0)}%) scale(${(2.1 - 1.1 * e + 0.12 * Math.sin(Math.min(1, u * 4) * Math.PI)).toFixed(3)})`);
    if (B > 0 && B < 1 && !v.bits && !calm) {
      v.bits = true; const cols = PALETTE[BURST[v.food] || 'tomato'] || PALETTE.tomato;
      q.bits.innerHTML = Array.from({ length: 12 }, (_, i) => { const a = (i / 12 + Math.random() * 0.06) * Math.PI * 2, r = 2.4 + Math.random() * 2.6;
        return `<i style="left:${8 + (i % 6) * 17}%;--x:${(Math.cos(a) * r).toFixed(2)}em;--y:${(Math.sin(a) * r * 0.7 - 1.4).toFixed(2)}em;--r:${Math.round(Math.random() * 540 - 270)}deg;--b:${i % 3 ? `#${cols[i % 2 ? 0 : 1 % cols.length].getHexString()}` : el._r ? '#a8dc4a' : el._c}"></i>`; }).join('');
    }
  }
  _pop(word, kind = '', flash = 0.75) {
    const p = this.el('reel-pop');
    p.textContent = word;
    p.className = `reel-pop ${kind}`; void p.offsetWidth; p.classList.add('on');
  }
  // The metres a long throw has flown, while the camera is with it; the way through the reel; the paint.
  _overlay(lb) {
    const s = this.seg.shot, h = s.h, de = this.distEl, P = h.path;
    if (P && h.far && ((s.type === 'throw' && this.t >= P.s[0]) || (s.type === 'impact' && lb < (s.hitB ?? 0)))) { // (1.3.5: up top in the middle, till the word takes its place)
      de.classList.add('on');
      const v = Math.round(h.dist * (this.t < (h.ti0 ?? h.ti) ? clamp(flownTo(P, this.t) / h.flown, 0, 1) : 1));
      if (v !== this.distShown) { this.distShown = v; this.distB.textContent = v; }
    } else if (de.classList.contains('on')) de.classList.remove('on');
    this.root.classList.toggle('bullet', !this.hl.cinema?.on && s.type === 'throw' && this.t >= (P?.s[0] ?? 1e9)); // (drawn lines where the film look is off)
  }
  _paint(dt) {
    const it = this.tl[this.at], nx = this.tl[this.at + 1], b = this.beat, W = this.wipe;
    let k = 0;
    if (it.type === 'vs') k = 1; // (1.3.5: it stays for the card)
    else if (nx?.wipe && b > it.b1 - 0.7) {
      k = 0.001 + (b - it.b1 + 0.7) / 0.7;
      if (this.wiped !== this.at) { // (in the last food's colours, from where it landed)
        this.wiped = this.at; const c = it.type === 'clip' ? this.clip : null, cols = PALETTE[c ? BURST[c.hits.at(-1).food || c.food] : 'tomato'] || PALETTE.tomato;
        W.set([`#${cols[0].getHexString()}`, `#${(cols[1] || cols[0]).getHexString()}`], [0.5 + (Math.random() - 0.5) * 0.3, 0.46]);
        this._sfx('swish', null, 0.8);
      }
    } else if (it.wipe && b < it.b0 + 1.1) k = 1 + Math.max(0, b - it.b0) / 1.1;
    this.root.classList.toggle('wiping', k > 0.2 && k < 1.7);
    W.k = Math.min(1.999, k); W.draw(dt);
  }

  // ---------------------------------------------------------------- clips
  // The next part of the reel: the title, a play, the card before the best one, the end.
  _enter(at) {
    this.at = at;
    const it = this.tl[at], c = this.clips[it.i];
    this.el('reel-cap').classList.remove('on'); this.el('reel-pop').classList.remove('on'); this.distEl.classList.remove('on'); this.el('reel-line').classList.remove('on'); this.el('reel-vs').classList.remove('on');
    this.stage = it.type;
    if (it.type === 'end') { this.root.classList.add('out'); return; }
    if (this.clip !== c) { this.ci = it.i; this.clip = c; this.paths = c.paths; this.kos = c.kos; this.g.fx.clear(); this._setTrails(c); }
    this.lineIs = ''; const no = this.el('reel-no'); no.textContent = it.type === 'clip' && it.best && this.clips.length > 1 ? 'Play of the match' : it.type === 'clip' && this.clips.length > 1 ? `Play ${it.i + 1} of ${this.clips.length}` : ''; no.classList.remove('again'); // (1.1)
    if (it.type === 'clip') {
      this.el('reel-title').classList.remove('on');
      this.si = 0; this._segment(it.plan.segs[0], true);
      if (it.best && this.clips.length > 1) this.flash = 0.5; // (out of the card)
      return;
    }
    // the title, the card: the world held still where the play starts, the camera coming down to it
    const S = this.tl.find((x) => x.type === 'clip' && x.i === it.i).plan.segs, s0 = S[0];
    if (it.type === 'vs') { this.seg = { ...s0, hold: true }; this._seek(s0.t0); this._card(c, it.i); this._sfx('stamp', null, 0.4); return; } // (the first picture of the play, behind the paint)
    this.seg = { shot: { type: 'sweep', h: s0.shot.h, t0: s0.t0, t1: s0.t0, b0: 0, b1: it.b1 - it.b0, n: it.i }, t0: s0.t0, t1: s0.t0, hold: true };
    this._seek(s0.t0);
    this._title(it.type === 'title' ? this.big : this.mode === 'me' ? 'Your best play' : 'Play of the match', it.type === 'title' ? `${this.clips.length} ${this.clips.length === 1 ? 'play' : 'plays'}${this.mode === 'me' ? ' starring you' : ''}` : `<div class="reel-line big on">${this._match(c, 0, true)}</div>`, 1.9);
  }
  // On to another moment of the recording: nothing in the air from the last one.
  _seek(t) {
    this.t = t; this.evT = t; this.popped = new Set();
    for (const m of this.ghosts.values()) this._drop(m);
    this.ghosts.clear();
    for (const a of this.hl.actors) if (a.koT > 0) { a.koT = 0; a.root.visible = false; a.body.rotation.set(0, 0, 0); a.body.scale.setScalar(1); }
    for (const r of this.rings) { r.age = 9; r.m.visible = false; }
    for (const R of this.trails) if (R.tr) R.tr.after = 0;
  }
  _segment(g, first = false) {
    const cut = !this.seg || this.seg.shot !== g.shot;
    this.seg = g;
    if (first || g.rewind || g.t0 < this.t - 1e-3 || g.t0 > this.t + 0.04) { // (back at all: a fast throw is metres on in a hundredth of a second)
      this.g.fx.clear(); this._seek(g.t0); for (const h of this.clip.hits) if (h.ti < g.t0 - 1e-3) this.popped.add(h); }
    if (g.cheer) this.cheerT = 0;
    if (g.shot.type === 'hero') this._line('hero'); else if (!this.lineIs.startsWith('done')) this._line('start'); // (1.1)
    if (g.shot.type === 'again') { const no = this.el('reel-no'); no.textContent = 'Again, in slow motion'; no.classList.add('again'); } else if (g.shot.type === 'hero') this.el('reel-no').textContent = '';
    if (cut) { this.el('reel-pop').classList.remove('on'); this.push *= 0.2; this.shake = 0; this.punch = 0;  if (g.shot.type === 'hero') { this._sfx(this.tl[this.at].best || this.clips.length === 1 ? 'win' : 'stamp', null, 0.55); this.flash = Math.max(this.flash, 0.22); } }
  }

  // Each hit of a play: when it touched (ti), the way it flew, who it knocks out.
  _prepare(c) {
    this.paths = c.paths = new Map();
    for (const h of c.hits) {
      h.ti ??= h.tk;
      if (!(h.ti <= h.tk && h.ti > h.tk - 0.2)) h.ti = h.tk;
      let P = h.path && h.path.s.length >= 8 ? h.path : null;
      // (0.39) a knockout: the food flew up to the edge of their body; in the replay it carries on all the
      // way into them (their chest, or their head on a headshot) and bursts there
      if (P && c.ko && Math.abs(pathEnd(P) - h.ti) < 1e-3) {
        const end = pathAt(P, h.ti, new THREE.Vector3(), _v), C = this.hl.posAt(h.b, h.ti, new THREE.Vector3(), false);
        C.y += h.head ? 1.7 : 1.05;
        const d = end.distanceTo(C);
        if (d > 0.05 && d < 3) {
          const dt = d / Math.max(4, _v.length());
          P = { ...P, s: [...P.s, h.ti + dt, C.x, C.y, C.z] };
          h.ti0 = h.ti; h.ti += dt;
        }
      }
      h.path = P;
      if (P) this.paths.set(h.pid, P);
      h.far = !!P && c.kind !== 'dodge' && (h.dist || 0) >= 13;
      if (P) h.flown = Math.max(0.1, flownTo(P, h.ti0 ?? h.ti)); // (the counter's full distance: up and down count)
    }
    // who it knocks out: they stay in the replay as it lands (from the last frame they were in)
    // (knocked out: gone from the recording a moment after; online, once the room said so)
    this.kos = c.kos = new Map();
    if (c.ko) {
      const fr = this.hl.frames, up = (k, b) => (fr[k].a[b * K + 8] & FL.alive) !== 0;
      for (const x of c.hits) {
        let dead = -1;
        for (let k = this.hl._at(x.tk)[0]; k < fr.length && fr[k].t <= x.tk + 1.6; k++) if (!up(k, x.b)) { dead = k; break; }
        if (dead < 0) continue;
        let j = dead;
        while (j > 0 && !up(j, x.b)) j--;
        // (0.75) the frame itself, not its index: online the recording goes on under the reel and drops
        // old frames, so an index would soon point at a later one (with them already gone: invisible)
        this.kos.set(x.b, { tk: Math.max(x.tk, x.ti), f: fr[j], dead: fr[dead].t }); // (squashed once the food is in)
      }
    }
  }

  // ---------------------------------------------------------------- per frame
  update(realDt) {
    if (this.over) return;
    if (this.live) { this.unpose(); this._pose(); } // (online: keep the live match's state, then pose the replay)
    const dt = clamp(realDt, 0, 0.1), L = this.look;
    this.realDt = dt; this._clock(dt); this.wob += dt;
    if (this.titleT > 0 && (this.titleT -= dt) <= 0) this.el('reel-title').classList.remove('on');
    this.push *= Math.exp(-dt * 7); this.shake = Math.max(0, this.shake - dt * 3.2); this.punch *= Math.exp(-dt * 6); this.rush *= Math.exp(-dt * 7); this.flash *= Math.exp(-dt * 13);
    while (this.at < this.tl.length - 1 && this.beat >= this.tl[this.at].b1) { if (this.stage === 'clip') this._through(this.tl[this.at].plan.beats); this._enter(this.at + 1); }
    const it = this.tl[this.at], lb = this.beat - it.b0;
    L.flash = this.flash; L.dark = 0;
    this.el('reel-flash').style.opacity = this.hl.cinema?.on ? 0 : (this.flash * 0.45).toFixed(3);
    if (it.type === 'clip') {
      this._through(lb);
      const g = this.seg, k = clamp((lb - g.b0) / (g.b1 - g.b0), 0, 1), was = this.t;
      if (g.hold && !g.cheer) this._to(g.t1); else this._to(runOf(g, k));
      if (g.cheer) this.cheerT += dt;
      const step = Math.max(0, this.t - was);
      this.fxStep = g.hold ? dt * 0.035 : g.after ? Math.max(step, dt * 0.16) : step; // (the splash never quite stops: it hangs in the air)
      this._frame(step, dt, () => this.dir.film(g.shot, this.clip, clamp((lb - g.shot.b0) / (g.shot.b1 - g.shot.b0), 0, 1), lb, this.t, dt));
      if (this.lineIs !== 'hero') { const n = this.clip.ko ? this.clip.hits.reduce((m, h) => m + (this.popped.has(h) ? 1 : 0), 0) : 0; const i = this.clip.hits.indexOf(g.shot.h); if (n && i > 0 && !this.popped.has(g.shot.h)) this._line(`next${i}`); else if (lb >= it.plan.cap || n) this._line(`done${lb >= it.plan.cap ? '' : n}`); }
      this._overlay(lb);
    } else {
      const g = this.seg, k = it.type === 'vs' ? 0 : clamp(lb / (it.b1 - it.b0), 0, 1);
      if (it.type === 'end') { if (this.cheerT !== undefined) this.cheerT += dt; L.dark = smooth(k * 1.15); if (this.beat >= it.b1) { this.finish(); return; } }
      this.fxStep = it.type === 'end' ? dt * 0.035 : 0;
      this._frame(0, dt, () => (it.type === 'end' ? this.dir.film(g.shot, this.clip, 1, g.shot.b1, this.t, dt) : this.dir.film(g.shot, this.clip, k, it.type === 'vs' ? 0 : lb, this.t, dt)));
    }
    this._tags(dt); this._paint(dt);
    for (const p of this.parts) { const w = `${(clamp((this.beat - p[0]) / (p[1] - p[0]), 0, 1) * 100).toFixed(1)}%`; if (p[3] !== w) p[2].style.width = p[3] = w; }
    this._cast();
  }
  // (1.3.5) Who the picture is about, for the film look (cinema.js): they and the food stand out from the rest. Where there's
  // no film look (Low, a slow device): a ring at their feet.
  _cast() {
    const L = this.look, C = L.cast || (L.cast = [[], [], []]), c = this.clip, s = this.seg?.shot, dodge = c?.kind === 'dodge', on = this.stage === 'clip' && s.type !== 'hero', A = this.hl.actors;
    for (const x of C) x.length = 0;
    L.spot = on ? 1 : 0;
    const put = (k, a) => { if (a?.root.visible) C[k].push(a.body); }, foes = c ? (c.hits.length > 1 ? [...new Set(c.hits.map((h) => h.b))] : [c.hits[0].b]) : [];
    if (on) { put(0, A[c.a]); for (const i of foes) put(1, A[i]); for (const [pid, m] of this.ghosts) if (this.paths.has(pid) && m.visible) C[2].push(m); }
    const low = on && !this.hl.cinema?.on;
    [A[c?.a], A[s?.h?.b]].forEach((a, k) => { const m = this.marks[k]; m.visible = low && !!a?.root.visible && a.koT <= 0; if (!m.visible) return; m.position.set(a.pos.x, groundHeight(a.pos.x, a.pos.z, a.pos.y + 0.6) + 0.06, a.pos.z); m.scale.setScalar(Math.max(0.85, m.position.distanceTo(this.g.camera.position) * 0.035)); });
  }
  // Through every shot up to this beat (a slow frame may pass one whole: what lands in it still lands).
  _through(lb) {
    const S = this.tl[this.at].plan.segs;
    while (this.si < S.length - 1 && lb >= S[this.si].b1) { this._to(S[this.si].t1); this._segment(S[++this.si]); }
  }
  // The recording on to time t: what lands, bursts and sounds on the way.
  _to(t) {
    if (t <= this.t) return;
    const c = this.clip;
    this.t = t;
    c.hits.forEach((h, n) => { if (!this.popped.has(h) && t >= h.ti - 1e-6) { this.popped.add(h); this._impact(h, n); } });
    // (a hit's own burst and sounds wait for the food to land: see _impact)
    const upTo = Math.min(t, ...c.hits.filter((h) => !this.popped.has(h)).map((h) => (h.ti0 ?? h.ti) - 1e-4));
    if (upTo > this.evT) { this._events(this.evT, upTo); this.evT = upTo; }
  }

  // The instant a throw lands (or whizzes past a dodger): freeze, flash, shockwave, lens punch, boom.
  _impact(h, n) {
    const c = this.clip, g = this.g, dodge = c.kind === 'dodge', ko = c.ko;
    this._events(this.evT, h.tk); this.evT = Math.max(this.evT, h.tk); // (its splat goes off as it lands)
    const at = h.path ? pathAt(h.path, h.ti, _h) : this.hl.posAt(dodge ? c.a : h.b, h.tk, _h);
    const big = ko && this.kos.has(h.b); // the splat itself
    const kind = BURST[h.food || c.food] || 'tomato', cols = PALETTE[kind] || PALETTE.tomato;
    const v = this.hl.actors[h.b], by = this.hl.actors[c.a], way = dodge ? null : this.dir._dir(c, h, h.ti, _w).clone();
    if (big) { // (0.39) a bigger explosion than any hit (1.0: on through them the way it was going, a ring of drops
      // round it, some back at the thrower: juice, not petals), and they go tumbling off
      v.bodySplat?.(h.food || c.food, by, true); v.splatOut?.(by); v.koDir?.copy(way); v.koPos?.copy(v.pos);
      const F = g.fx;
      F.spray('blobs', at, 70, { speed: 8, up: 5, spread: 0.55, dir: way, colors: cols, size: 0.2, life: 1.5, grav: 0.55, drag: 1.2 });
      F.spray('blobs', at, 60, { speed: 7, up: 8, spread: 1, colors: cols, size: 0.11, life: 1.3, grav: 0.6, drag: 1.4 });
      F.crown(at, cols, 34, { speed: 8, up: 5, size: 0.15, life: 1.3 });
      F.spray('blobs', at, 16, { speed: 5, up: 3, spread: 0.5, dir: _x.copy(way).negate(), colors: cols, size: 0.09, life: 1.1, grav: 0.6 });
      F.spray('chunks', at, 18, { speed: 7, up: 7, spread: 0.8, dir: way, colors: cols, size: 0.13, life: 1.5 });
      F.spray('puffs', at, 7, { speed: 2.2, up: 1.4, colors: [cols[1] || cols[0]], size: 0.55, life: 0.4, grav: 0, grow: 1.6 });
    } else if (!dodge) { v.bodySplat?.(h.food || c.food, by, true); v.flinch?.(by, c.amt || 30); }
    let word;
    if (dodge) word = n ? `${mult(n + 1)} dodge!` : 'Dodged!';
    else if (h.head) word = 'Direct hit!';
    else if (c.kind === 'snipe') word = ko ? 'Sniped!' : 'Snipe!';
    else if (c.kind === 'hit') word = 'Bam!';
    else word = n ? `${mult(n + 1)}!` : c.final && c.hits.length === 1 ? 'Winner!' : 'Splat!';
    if (!dodge && !n && !h.head && !(c.final && ko)) { // (0.50) a trick shot, an ability
      if (h.bank) word = ko ? 'Bank splat!' : 'Bank shot!';
      else if (h.nth > 1) word = 'Skewered!';
      else if (ABILITY[h.food || c.food] && c.kind !== 'snipe') word = ABILITY[h.food || c.food][2];
    }
    this._pop(word, dodge ? 'dodge' : ko ? 'ko' : '');
    this._jolt(this.seg.shot, dodge ? 0.15 : big ? 1 : 0.65); this.rush = dodge ? 0.25 : big ? 0.6 : 0.4; this.flash = dodge ? 0.1 : big ? 0.38 : 0.25;
    if (dodge) { this._sfx('whoosh', at, 0.9); return; }
    this._ring(at, big ? 6 : 3.4, 0, big ? 0.7 : 0.5, cols[1] || cols[0]);
    this._sfx(ko ? 'boom' : 'thud', at, big ? 0.85 : ko ? 0.5 : 0.7);
    if (big) this._sfx('splatout', at, 0.8);
  }

  // (1.0) A hit's push on the camera: the way it was going, a jolt, the lens in.
  _jolt(s, k) { if (s.d) this.pushD.copy(s.d); else this.pushD.set(0, 0, 0); this.push = 0.42 * k; this.shake = 0.9 * k; this.punch = 1.1 * k; }
  // The reel's own sounds (online, the live match's are muted while a reel plays).
  _sfx(name, pos, gain) { this.emitting = true; this.g.sfx.play(name, pos, gain); this.emitting = false; }
  // Bursts and sounds from the recording, between two moments.
  _events(a, b) {
    const g = this.g;
    for (const e of this.hl.events) {
      if (e.t <= a || e.t > b || !this._near(e.fx ? e : e.pos ? { x: e.pos[0], y: e.pos[1], z: e.pos[2] } : null)) continue;
      this.emitting = true;
      if (e.fx) g.fx.burst(e.fx, _c.set(e.x, e.y, e.z), e.p);
      else if (e.sfx) g.sfx.play(e.sfx, e.pos ? _d.set(e.pos[0], e.pos[1], e.pos[2]) : null, e.g);
      this.emitting = false;
    }
  }

  // (1.3.5) Does it belong to this play? What others threw and hit meanwhile only got in the way.
  _near(p, food = null) {
    if (!p || !this.clip) return true;
    const c = this.clip, d2 = (q, r) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 < r * r;
    if (food !== null) return food === c.food && [...this.ghosts].some(([pid, m]) => this.paths.has(pid) && d2(m.position, 4)); // (the rest of a handful)
    return d2(this.hl.actors[c.a].pos, 3.5) || c.hits.some((h) => d2(this.hl.actors[h.b].pos, 4.5)) || [...this.ghosts].some(([pid, m]) => this.paths.has(pid) && d2(m.position, 3));
  }
  _ghost(pid, food, uv) {
    let m = this.ghosts.get(pid);
    if (!m) {
      m = this.g.projectiles.getMesh(food); m.userData.food = food; this.ghosts.set(pid, m);
      if (uv) { m.userData.uv = uv; m.userData.att = this.g.utensils.attach(uv.u, uv.x, uv.r, m.position); m.userData.trT = 0; for (const o of m.userData.att || []) if (o.userData.kind === 'hex') o.visible = false; } // (0.50) its utensil's coat
    }
    m.visible = true;
    return m;
  }
  // (0.50) A replayed utensil throw: its coat follows it, its trail puffs out behind.
  _coat(m, step) {
    const uv = m.userData.uv;
    if (!uv) return;
    const U = this.g.utensils;
    U.poseAttach(m.userData.att, m.position, uv.r, this.t, step);
    if (uv.u === 'gold-mitt' && uv.x?.ms) { // (0.72) a Legendary Oven Mitt shot: its tracer, along the way it flew
      const prev = m.userData.prevPos;
      if (prev && step > 0) U.legend.tracer(prev, m.position, m.userData.food);
      (m.userData.prevPos ||= new THREE.Vector3()).copy(m.position);
    }
    if ((m.userData.trT -= step) > 0 || this.g.fx.scale <= 0) return;
    m.userData.trT = uv.pel ? 0.09 : 0.045;
    this.emitting = true; U.trail(uv.u, m.userData.food, m.position, uv.x); this.emitting = false;
  }
  // (0.50) The utensil zones and puddles of the moment shown, as they were then.
  _world(t, step) {
    const g = this.g, U = g.utensils, S = g.surface, Ab = g.abilities, flames = [], lines = [];
    const shown = this.streams; this.streams = new Set();
    for (const e of this.hl.events) {
      if (!e.zone && !e.pud && !e.ab) continue;
      const on = t >= e.t && t < e.end;
      if (e.ab) { // an ability's storm, fires, spikes, flamethrower
        if (e.ab === 'wave' && !on && this.wg.has(e)) { U.legend._dropWave({ mesh: this.wg.get(e) }); this.wg.delete(e); continue; }
        if (e.ab === 'storm') {
          let v = this.ag.get(e);
          if (!on) { if (v) { Ab._dropVortex(v); this.ag.delete(e); } continue; }
          if (!v) { v = Ab.stormMesh({ pos: new THREE.Vector3(e.x, e.y, e.z), born: e.t, until: e.end, r: e.r }); this.ag.set(e, v); }
          Ab.stormLook(v, t, step);
        } else if (!on) continue;
        else if (e.ab === 'flame') flames.push({ pos: _u.set(e.x, e.y, e.z).clone(), r: e.r, born: e.t, until: e.end, seed: e.seed });
        else if (e.ab === 'spikes') lines.push({ born: e.t, until: e.end, pts: e.pts.map((p, i) => ({ p: new THREE.Vector3(p[0], p[1], p[2]), s: p[3], tilt: p[4], spin: p[5], up: t >= e.t + i * SPIKE_GAP })) });
        else if (e.ab === 'stream') { // (0.54) a Legendary torch's cone or blender's beam, from their hand the way they aimed
          const a = this.hl.actors[e.a];
          if (!a?.alive) continue;
          a.replayStream = true; this.streams.add(a);
          const L = U.legend, s = aimAt(e.aim, t); // (0.72) the way they aimed it then, as far as it reached, its ramp then
          if (s) drawStream(L, a, e.u, e.food, step, s.reach || null, s.st, t, s.dir);
          else drawStream(L, a, e.u, e.food, step, null, Math.min(2, Math.floor((t - e.t) / 1.2)), t, _u.set(-Math.sin(a.yaw), a.aimDir.y, -Math.cos(a.yaw)));
        } else if (e.ab === 'wave') {
          const m = U.legend.waveAt(this.wg.get(e), e.x, e.y, e.z, e.r, t - e.t);
          if (m) this.wg.set(e, m); else this.wg.delete(e);
        } else if (e.ab === 'cloud' && step > 0) { // (0.72) a Grater's rain cloud, where it was then
          const P = e.pts; let i = 0;
          while (i + 4 < P.length && P[i + 4] <= t) i += 4;
          const k = i + 4 < P.length ? clamp((t - P[i]) / Math.max(1e-3, P[i + 4] - P[i]), 0, 1) : 0, j = i + 4 < P.length ? i + 4 : i;
          e.c ||= { food: e.food, cols: null };
          e.c.x = lerp(P[i + 1], P[j + 1], k); e.c.y = lerp(P[i + 2], P[j + 2], k); e.c.z = lerp(P[i + 3], P[j + 3], k);
          U.legend._powder(e.c, step, Math.min(1, (t - e.t) / 0.35));
        }
        else if (e.ab === 'flamer' && step > 0) { // from their hand, the way they faced
          const a = this.hl.actors[e.a];
          if (!a?.alive) continue;
          const p = Math.asin(clamp(a.aimDir.y, -0.6, 0.45));
          Ab.flamerFx(a.handPos(_rt), _up.set(-Math.sin(a.yaw) * Math.cos(p), Math.sin(p), -Math.cos(a.yaw) * Math.cos(p)));
        }
        continue;
      }
      if (e.zone) {
        let z = this.zg.get(e);
        if (!on) { if (z) { U._dropZone(z); this.zg.delete(e); } continue; }
        if (!z) {
          z = { kind: e.zone, pos: new THREE.Vector3(e.x, e.y, e.z), r: e.r, tint: e.tint, t0: e.t, until: e.t + e.dur, mesh: null };
          U.zoneMesh(z); this.zg.set(e, z);
        }
        if (e.wind) z.pos.set(e.x + e.wind[0] * (t - e.t), e.y, e.z + e.wind[1] * (t - e.t)); // (a cloud drifts on the wind)
        this.emitting = true; U.zoneLook(z, t, step); this.emitting = false;
      } else {
        let z = this.pg.get(e);
        if (!on) { if (z) { S.dropPuddle(z); this.pg.delete(e); } continue; }
        if (!z) { z = S.puddle(e.x, e.y, e.z, e.r, e.pud, e.t, e.end - e.t); this.pg.set(e, z); }
        S.posePuddle(z, t); if (e.on && z.mesh && g.world.gim?.unframe) { g.world.gim.unframe(e.on[0], e.on[1], _u); z.mesh.position.x = _u.x; z.mesh.position.z = _u.z; }
      }
    }
    for (const a of shown) if (!this.streams.has(a)) this._endStream(a); // (0.54: a replayed stream that stopped)
    Ab.drawAt(t, flames, lines);
  }
  _spin(m, q, r, k) { // a food's tumble between two frames
    _qa.setFromEuler(_ea.set(q[5], q[6], q[7])); _qb.setFromEuler(_eb.set(r[5], r[6], r[7]));
    m.quaternion.slerpQuaternions(_qa, _qb, k);
    if (m.userData.inner) m.userData.inner.rotation.x = angleLerp(q[8], r[8], k);
    const S = k < 0.5 ? q : r;
    m.scale.set(S[9] || 1, S[10] ?? S[9] ?? 1, S[11] ?? S[9] ?? 1); // (0.50: flat, stretched, as it flew)
  }

  // Pose everything at the clip's time, then the camera.
  _frame(step, realDt, camera) {
    const g = this.g, hl = this.hl, t = this.t;
    g.time = t;
    const rot = g.arena.rottenMode ? g.arena.rot : null;
    const [j, k] = hl._at(t), fr = hl.frames, F = fr[j], N = fr[Math.min(j + 1, fr.length - 1)];
    hl.actors.forEach((a, i) => {
      const o = i * K;
      let A = F.a, B = N.a, flags = (k < 0.5 ? A : B)[o + 8], kk = linked(A, B, o) ? k : k < 0.5 ? 0 : 1; // (a respawn or a teleport: don't slide)
      // splatted in this play: still there as the food lands, then squashed flat into the confetti and
      // gone (online, however late the room said so)
      const ko = this.kos.get(i), inKo = ko && t >= ko.tk - 0.3 && t < Math.max(ko.dead, ko.tk + KO_HOLD) + 0.05;
      const hold = inKo && !linked(A, B, o); // (the recording has them gone already: their last pose)
      if (hold) { A = B = ko.f.a; flags = A[o + 8]; kk = 0; }
      if (inKo && (t >= ko.tk + KO_HOLD || a.koT > 0)) flags = 0;
      const alive = (flags & FL.alive) !== 0;
      if (alive && rot) { a.rotHold = flags & FL.rotten ? 1 + (flags >> KIND & 7) : 0; rot.look(a); } // (1.4.4: Gone Rotten: Fresh or Rotten, as they were then)
      if (alive && a.koT > 0) { a.koT = 0; a.body.rotation.set(0, 0, 0); a.body.scale.setScalar(1); }
      a.alive = alive; a.root.visible = alive || a.koT > 0; // (1.0: tumbling away: actors.js _koStep)
      if (alive && !a.root.parent) { g.scene.add(a.root); this.lent.add(a); } // (0.75: they left the room since; here for the replay)
      a.root.scale.set(1, 1, 1);
      if (!alive) { a.glint.visible = false; return; }
      if (hold) { const e = clamp(Math.min(t, ko.tk) - ko.f.t, 0, 0.15); a.pos.set(A[o] + A[o + 5] * e, A[o + 1] + Math.max(0, A[o + 6]) * e, A[o + 2] + A[o + 7] * e); }
      else hl.posAt(i, t, a.pos, false);
      a.yaw = angleLerp(A[o + 3], B[o + 3], kk);
      a.aimDir.y = Math.sin(lerp(A[o + 4], B[o + 4], kk));
      a.vel.set(lerp(A[o + 5], B[o + 5], kk), lerp(A[o + 6], B[o + 6], kk), lerp(A[o + 7], B[o + 7], kk));
      a.onGround = !!(flags & FL.ground); a.gliding = !!(flags & FL.glide);
      a.dashT = flags & FL.dash ? 0.1 : 0;
      a.trippedUntil = flags & FL.trip ? t + 1 : 0; a.frozenUntil = flags & FL.frozen ? t + 1 : 0;
      a.rootedUntil = flags & FL.rooted ? t + 1 : 0; a.burnUntil = flags & FL.burning ? t + 1 : 0;
      a.charging = !!(flags & FL.charging); a.shieldUp = !!(flags & FL.shield);
      a.eat = flags & FL.eating ? (a.eat || { end: Infinity, done: () => {}, dmg: 0 }) : null;
      const held = (k < 0.5 ? A : B)[o + 11];
      const id = held >= 0 ? HELD[held] : null;
      if ((a.inv[0]?.id || null) !== id) a.inv[0] = id ? { id, count: 1 } : null;
      a.sel = 0;
      if ((a.heldId || null) !== id) a._refreshHeld();
      const ui = (k < 0.5 ? A : B)[o + 13];
      a.utensil = ui >= 0 ? UTENSIL_IDS[ui] : null; // (0.50) the utensil they had then (drawn by updateVisual)
      const food = id ? FOODS[id] : null;
      a.chargeT = lerp(A[o + 9], B[o + 9], kk) * Math.max(0.2, food?.charge || 1);
      a.armT = lerp(A[o + 10], B[o + 10], kk);
      const f = lerp(A[o + 12], B[o + 12], kk), was = this.lit[i]; // (1.3.5: hit: they light up for a blink, not white all through the slow motion)
      this.lit[i] = f > this.seenWas[i] + 0.25 ? 0.5 : was * Math.exp(-(this.realDt || 0) * 14); this.seenWas[i] = f; a.hitFlash = this.lit[i];
      if (this.seg.cheer && i === this.clip.a) { // (1.0) the world stands still, and they celebrate
        a.vel.set(0, 0, 0); a.onGround = true; a.gliding = a.charging = a.shieldUp = false; a.dashT = 0; a.eat = null; a.trippedUntil = a.frozenUntil = a.rootedUntil = 0; a.aimDir.y = 0;
      }
    });
    // the flying food: the throws in this play ride their flight paths, the rest their frames
    const seen = new Set();
    for (const [pid, P] of this.paths) {
      if (t < P.s[0] || t > pathEnd(P)) continue;
      seen.add(pid);
      const m = this._ghost(pid, P.food, P.u);
      pathAt(P, t, m.position, _v);
      const q = F.p.find((x) => x[0] === pid), r = N.p.find((x) => x[0] === pid);
      if (q || r) this._spin(m, q || r, r || q, k);
      if (P.orient && _v.lengthSq() > 1e-6) m.lookAt(_w.copy(m.position).sub(_v)); // (a carrot's tip leads)
      this._coat(m, step);
    }
    for (const q of F.p) {
      const pid = q[0], P = this.paths.get(pid);
      if (seen.has(pid) || (P && t >= P.s[0]) || (!P && rootOf(q[1]) !== rootOf(this.seg.shot.h?.food || this.clip.food))) continue; // (1.3.5: only what this play is about: another's cheese wheel rolled right through the picture)
      const r = N.p.find((x) => x[0] === pid);
      if (!r && k >= 0.5) continue; // (it landed between these two frames)
      seen.add(pid);
      const m = this._ghost(pid, q[1], q[12]), R = r || q;
      m.position.set(lerp(q[2], R[2], k), lerp(q[3], R[3], k), lerp(q[4], R[4], k));
      this._spin(m, q, R, k);
      this._coat(m, step);
    }
    for (const r of N.p) { // (just thrown, between these two frames)
      const pid = r[0];
      if (seen.has(pid) || this.paths.has(pid) || k < 0.5 || F.p.some((x) => x[0] === pid) || !this._near({ x: r[2], y: r[3], z: r[4] }, r[1])) continue;
      seen.add(pid);
      const m = this._ghost(pid, r[1], r[12]);
      m.position.set(r[2], r[3], r[4]);
      this._spin(m, r, r, 0);
      this._coat(m, step);
    }
    for (const [pid, m] of this.ghosts) if (!seen.has(pid)) { this._drop(m); this.ghosts.delete(pid); }
    if (F.gim) { const A = F.gim, B = N.gim; g.world.gim?.show(B && B[0] === A[0] && B[1] > A[1] ? lerp(A[1], B[1], k) : A[1], A[0]); } // (2.0: the turning table, the belt, the toast, as they were)
    this._world(t, step);
    g.world.setTide(lerp(F.tide[0], N.tide[0], k), lerp(F.tide[1], N.tide[1], k), lerp(F.tide[2], N.tide[2], k));
    // animate at the speed of play (slow motion slows the Titans too)
    for (const a of hl.actors) {
      a.updateVisual(this.seg.cheer && a === hl.actors[this.clip.a] ? Math.max(realDt, 1e-4) : Math.max(step, 1e-4), g.camera);
      if (a.glint.visible) a.glint.scale.multiplyScalar(0.45); // (a sniper's glint: not a flare over the whole shot)
    }
    g.utensils.updateVisual();
    g.fx.update(this.fxStep);
    g._blobShadows();
    g.viewModel.update(realDt, g.player || g.actors[0], false);
    camera();
    g.fx.film(g.camera.position);
    this._drawTrails();
    this._drawRings(realDt);
  }
}
