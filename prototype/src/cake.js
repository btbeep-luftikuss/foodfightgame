// (1.6) Save the Cake: one to four Titans together against a counter full of hungry bugs, for as long as there's cake.
// (arena.js runs it as a mode.)
//
//  - The cake: ten slices in the middle. Thieves carry them off, over the edge a slice is gone. Splat the thief and it
//    drops: touch it and it flies home (or it finds its own way after a while). No cake left: it's over, and the wave
//    you got to is what counts.
//  - Waves without end (waves.js). Each comes in pulses: they build up, there's a peak, and a breather once you've
//    cleared it. A crew that's struggling gets a longer breather and a smaller next pulse; one that's flying gets a few
//    extra (_direct). They get tougher by a share every time, so in the end every cake goes.
//  - Every fifth one is a big one (mouse.js, bosses.js). Beaten, it gives slices back.
//  - After every wave: health, a pick of three upgrades (perks.js), and a utensil box comes down close by (a Golden
//    Lunchbox after a big one). Tough bugs leave treats behind now and then, champions always a present (treats.js).
//  - Party Time: a meter the crew fills together; full, everyone's food is bigger and faster for a few seconds.
//  - Nobody is out: at no health a Titan is stuck in jelly. Friends free it by standing close or throwing food at it.
//  - Bigger crews get more bugs (and a little tougher ones), looked at again as each wave starts.
//
// The bugs: bugs.js. Online the host's game runs the waves, the bugs and the slices ('kz', net.js); each player's game
// decides what its own food hits and what happens to its own Titan.
import * as THREE from 'three';
import { rand, clamp, pick, addCyl, groundHeight, sendFirst } from './core.js';
import { Swarm, BUGS, HEAL_R } from './bugs.js';
import { Field } from './bug-field.js';
import { sliceGeometry, cakeMaterial, makeStand, makeJelly, makeToaster, toastGeometry, CAKE_H, STAND_H, SLICES } from './cake-models.js';
import { Props } from './cake-props.js';
import { Perks } from './perks.js';
import { Treats, TREATS } from './treats.js';
import { Mouse } from './mouse.js';
import { Queen, Roly } from './bosses.js';
import { TWISTS, RISE, isBoss, planOf, waveOf, toughOf } from './waves.js';
import { ARMS, CLEAN } from './perk-list.js';
import { crewThink } from './crew.js';
import { modify } from './combat.js';
import { CakeNet } from './cake-net.js';
import { LEGENDARY_IDS } from './utensils.js';

// lie: s until a dropped slice goes home by itself; reach: how close you have to come to one (m); jelly, alone: s stuck
// (with friends about, and on your own); near, free: a friend this close (m) for this long (s) frees you; hits: or this
// many throws; back: health you get up with; frenzy: what fills the meter; pick: s to choose a card online; chain: s
// between two splats that still count as one chain; bots: how good the crew's bots are. (There's no easy or hard here: it
// starts easy and gets harder by itself, and everyone's best wave means the same.)
export const CAKE = { lie: 14, reach: 2.4, home: 0.7, jelly: 12, alone: 5, near: 3, free: 2, hits: 3, back: 0.6, guard: 2, frenzy: 34, frenzyFor: 9, pick: 25, chain: 2.6, falls: 9, bots: 'medium' };
const PLACE = { kitchen: [-2, -2], backyard: [0, 0], restaurant: [-4, 3], test: [0, 0] };
const ALONE = [0.65, 0.68, 0.7, 0.75, 1, 0.85, 0.92]; // (how much of the first waves comes for one Titan on its own)
export const TITLES = [[5, 'Crumb Guard'], [10, 'Cake Knight'], [15, 'Cake Hero'], [20, 'Cake Legend'], [25, 'Cake Myth'], [30, 'Keeper of the Cake']]; // (for beating this wave)
export const titleFor = (n) => TITLES.reduce((t, [k, name]) => (n >= k ? name : t), 'Kitchen Helper');
export const CHAIN = [[5, 'TASTY!'], [10, 'DELICIOUS!'], [20, 'SCRUMPTIOUS!'], [35, 'WHAT A FEAST!'], [50, 'LEGENDARY!']];
const RAINBOW = ['#ff4f9a', '#ffd23c', '#4fc3ff', '#6fdc7f', '#ff8a34', '#b77cff'].map((c) => new THREE.Color(c));
const CREAM = ['#fff3e2', '#ff9fc8', '#ffd98c'].map((c) => new THREE.Color(c)), GOLD = ['#ffd447', '#fff0a0', '#ffb627'].map((c) => new THREE.Color(c)), SHELL = ['#fff7e6', '#ffe2b8', '#ffffff'].map((c) => new THREE.Color(c)), HEARTS = ['#ff6f91', '#ffb0c4', '#ffffff'].map((c) => new THREE.Color(c));
const SIGN = Object.fromEntries(Object.entries({ slice: '#8dffb0', gift: '#ffd447', treat: '#fff0b8', meat: '#ffb35a', hot: '#ff7a3a' }).map(([k, c]) => [k, new THREE.Color(c)]));
const HUNTS = new Set(['soldier', 'spitter', 'wasp']);
const PLAINLY = new Set(['snail', 'wasp', 'mini', 'kernel', 'gold', 'egg']); // (these are never champions)
const TOUGH = 2.4; // (worth this or more: it has a health bar, and its splat is a moment)
const MAX = { Low: 26, Medium: 34 }; // (the most bugs at once, by picture quality; else 42)
const NONE = { id: '', worth: 0, pulses: 0, mix: {} };
const SIGNS = 32;
const svg = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`)}`;
export const ICON = {
  slice: svg('<path d="M3 13 22 5c5 1 7 4 7 8z" fill="#ff8fbf"/><path d="M3 13h26v13H3z" fill="#ffd98c"/><path d="M3 17h26v3H3z" fill="#e23a56"/><path d="M3 13h26v2.5H3z" fill="#ff7fb4"/><circle cx="20" cy="6" r="3.6" fill="#d81e36"/>'),
  jelly: svg('<rect x="4" y="5" width="24" height="23" rx="6" fill="#59b8ff"/><circle cx="12" cy="15" r="2.6" fill="#17324a"/><circle cx="20" cy="15" r="2.6" fill="#17324a"/><path d="M11 23q5-4 10 0" fill="none" stroke="#17324a" stroke-width="2.4" stroke-linecap="round"/>'),
  bugs: svg('<ellipse cx="16" cy="19" rx="8" ry="9" fill="#e2574c"/><circle cx="16" cy="9" r="5.5" fill="#b0303c"/><circle cx="13.6" cy="8.4" r="2" fill="#fff"/><circle cx="18.4" cy="8.4" r="2" fill="#fff"/><path d="M8 15 3 12M8 20H2M9 25l-5 4M24 15l5-3M24 20h6M23 25l5 4" stroke="#7d2032" stroke-width="2" stroke-linecap="round"/>'),
  mouse: svg('<circle cx="8" cy="9" r="6" fill="#ff9fb8"/><circle cx="24" cy="9" r="6" fill="#ff9fb8"/><ellipse cx="16" cy="18" rx="10" ry="9" fill="#9a93b8"/><circle cx="12.4" cy="16" r="1.8" fill="#22142a"/><circle cx="19.6" cy="16" r="1.8" fill="#22142a"/><circle cx="16" cy="22" r="2.6" fill="#ff5f7f"/>'),
};
const V = () => new THREE.Vector3();
const _v = V(), _w = V(), _q = V(), _o = new THREE.Object3D(), _m = new THREE.Matrix4(), _zero = new THREE.Matrix4().makeScale(0, 0, 0);
const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const turn = (i) => (i / SLICES) * Math.PI * 2; // (where slice i sits)
// a slice's middle, from the middle of the cake (its shape has its tip there)
const MID = 1.55;

export class Cake {
  constructor(arena) {
    this.arena = arena; this.game = arena.game;
    this.pos = V(); this.field = null; this.built = null;
    this.swarm = new Swarm(this); this.treats = new Treats(this);
    this.big = { mouse: new Mouse(this), queen: new Queen(this), roly: new Roly(this) }; this.mouse = this.big.mouse; // (mouse: whichever of them it is)
    this.rules = CAKE; this.tough = RISE; this.startAt = 1; this.forcePlan = null; this.spotAt = null; // (to try other numbers, places and later waves from the console)
    this.slices = Array.from({ length: SLICES }, (_, i) => ({ i, state: 'home', pos: V(), from: V(), to: V(), yaw: 0, t: 0, by: 0, at: 0, wob: 0, saver: null }));
    this.candy = []; this.candyMesh = null; this.toasts = []; this.rings = []; this.props = null; this.gl = 0;
    this.applying = false; this.on = false; this.direct = null; this.team = {};
    this.perks = new Perks(this); this.link = new CakeNet(this); // (link: 1.6.1, online)
    this.reset();
  }
  get host() { const g = this.game; return !g.online || !!g.net?.isHost; }
  // A new match, or the mode is over.
  reset() {
    this.phase = 'drop'; this.wave = 0; this.t = 0; this.plan = null; this.W = NONE; this.seen = new Set(); this.result = null;
    this.queue = []; this.pulse = 0; this.pulses = 0; this.lastWorth = 1; this.nextAt = 0; this.budget = 0; this.waveT = 0; this.goldAt = []; this.champAt = [];
    this.hp = this.pace = this.fury = this.bite = this.grow = this.steady = 1; this.crew = 1; this.stress = 0; this.eased = 0; this.safeUsed = 0;
    this.team = {}; this.toasters = 0; this.toastAt = 0; // (team: the upgrades that are for everyone)
    this.chain = 0; this.chainT = 0; this.meter = 0; this.frenzyT = 0; this.frenzyMax = CAKE.frenzyFor;
    this.book = new Map(); this.pops = []; this.playT = 0; this.slicesAtWave = SLICES; this.lateAlarm = 0; this.told = {}; this.coins = 0; this.beaten = 0; this.best = 0; this.record = false; this.recordAt = 0;
    for (const s of this.slices) Object.assign(s, { state: 'home', t: 0, by: 0, wob: 0, saver: null });
    this.swarm.clear(); for (const k in this.big) this.big[k].clear(); this.mouse = this.big.mouse; this.perks.reset(); this.treats.clear(); this.candy.length = 0; this.toasts.length = 0; this.rings.length = 0;
    for (const a of this.game.actors || []) { this._loosen(a); a.ride = null; }
    this._show(false); this._marks(null); this._hud(false);
    if (this.col?.enabled) { this.col.enabled = false; this.game.world?.nav?.refresh?.(); }
    this.on = false; this.from = 0; this.again = null; this.saved = null; this.peak = 0; this.cameAt = 0; this.link.reset();
  }
  // The mode starts: the cake on its stand, the bugs' map of the counter, their shapes.
  begin() {
    this.reset();
    this.on = true;
    const g = this.game, W = g.world, [x, z] = this.spotAt || PLACE[W.mapId] || PLACE.kitchen;
    if (this.built !== W) { // (a new map: nothing of the old one's is left)
      this.built = W;
      const y = groundHeight(x, z, W.regions[W.playerRegion].top + 3, 3);
      this.pos.set(x, y, z);
      this.field = new Field(W, x, z, 3.1);
      this.col = addCyl(x, z, 3.05, y, y + STAND_H + CAKE_H + 0.1, { surface: 'cream' });
    }
    this.col.enabled = true;
    W.nav?.refresh?.();
    this.swarm.build();
    this._show(true);
    for (const a of g.actors) { this.perks.enter(a); a.ride = null; }
    if (g.online) return; // (1.6.1: the boxes come once the round's floor is cleared: game.js beginRound)
    this.best = g.cakeBest?.(g.actors.length) || 0;
    this.boxes2();
  }
  boxes2() { this._box(true); this._box(true); }
  // (the host's game) A utensil box, close to the cake: waiting there, or by parachute. gold: a Golden Lunchbox.
  _box(landed = false, gold = false) {
    const g = this.game, U = g.utensils; if (!this.host || U.boxes.length > 5) return;
    let at = null; for (let k = 0; k < 40; k++) { const s = this.field.spot(gold ? 7 : 8, gold ? 13 : 17), p = new THREE.Vector3(s.x, s.y, s.z); at ||= p; if (U.lunch._clear(p)) { at = p; break; } }
    U._deliver(landed, null, gold ? { id: pick(LEGENDARY_IDS), pos: at } : { pos: at });
  }

  // Where a Titan drops in: spread round the cake.
  seat(i, n) { const F = this.field, a = i / Math.max(1, n) * 6.283 + 0.5; for (let r = 9; r > 5; r -= 0.7) for (const o of [0, 0.35, -0.35, 0.7, -0.7]) { const x = F.cx + Math.sin(a + o) * r, z = F.cz + Math.cos(a + o) * r, c = F.cell(x, z); if (F.ok(c) && F.cost[c] < 1.5) return new THREE.Vector3(F.x(c), F.h[c], F.z(c)); } const s = F.spot(6, 12); return new THREE.Vector3(s.x, s.y, s.z); }

  // ---------------------------------------------------------------- questions
  homeCount() { let n = 0; for (const s of this.slices) if (s.state === 'home' || s.state === 'fly') n++; return n; }
  left() { let n = 0; for (const s of this.slices) if (s.state !== 'lost') n++; return n; } // (still to be saved)
  lost() { return SLICES - this.left(); }
  moving() { let n = 0; for (const s of this.slices) if (s.state === 'carried' || s.state === 'loose') n++; return n; }
  boss() { return this.phase === 'boss'; }
  fighting() { return this.phase === 'wave' || this.phase === 'boss'; }
  frenzy() { return this.frenzyT > 0; }
  carry() { return 1 - 0.15 * (this.team.heavy || 0); } // (Heavy Cake: how fast a thief gets on with a slice)
  canHit(a) { return a.alive && !a.jelly && !a.gliding && this.game.time >= (a.spawnShieldUntil || 0) && this.game.state === 'play' && a.pos.y > this.field.top - 4; }
  stats(a) { let s = this.book.get(a); if (!s) this.book.set(a, (s = { splats: 0, saves: 0, frees: 0, chain: 0, boss: 0, stomps: 0, down: 0, treats: 0 })); return s; }
  // Who a Titan is in a message, and back.
  idOf(a) { return !a ? '' : this.game.online ? this.game.net._peerOf(a) : a.id; }
  who(id) { const g = this.game; return id === '' || id == null ? null : (g.online ? g.net._actorOf(id) : g.actors.find((a) => a.id === id)) || null; }
  pill() {
    const n = this.left();
    if (this.game.state === 'drop') return 'Drop in';
    return `Wave ${Math.max(1, this.wave)} · ${n} slice${n === 1 ? '' : 's'}`;
  }
  // 0 to 2: how tense it is (the music)
  tension() { return this.boss() || this.frenzy() || (this.phase === 'wave' && (this.left() <= 3 || (this.wave > 2 && this.pulse >= this.pulses - 1))) ? 2 : this.phase === 'wave' ? 1 : 0; }

  // ---------------------------------------------------------------- every step
  update(dt) {
    if (!this.on) return;
    const g = this.game, now = g.time;
    if (g.state === 'play' || g.state === 'over') {
      if (g.state === 'play') this.playT += dt;
      if (this.host && g.state === 'play') this._host(dt, now);
      this.swarm.update(dt);
      this.mouse.update(dt, now);
    }
    this._slices(dt, now);
    this._pops(dt);
    this._titans(dt, now);
    this._toasters(dt, now);
    this._candyStep(dt);
    if (this.chain && (this.chainT -= dt) <= 0) this.chain = 0;
    if (this.frenzyT > 0 && (this.frenzyT -= dt) <= 0) { this.frenzyT = 0; g.sfx.play('gurgle', null, 0.5); }
    for (const a of g.actors) if (a.rowN && now - a.rowAt > CAKE.chain) a.rowN = 0;
    this.treats.update(dt, now);
    this.perks.update(dt, now);
    this.link.update(dt, now);
    this._mine(dt, now);
  }

  // (1.6.1) Who's in the crew: everyone offline; online whoever has dropped in. And how many it was at most.
  crewNow() { const g = this.game; return g.online ? g.actors.filter((a) => a.alive) : g.actors; }
  size() { return this.game.online ? (this.peak = Math.min(4, Math.max(this.peak, this.crewNow().length))) || 1 : this.game.actors.length; }
  tell(b, m) { this.link.tell(b, m); }
  // (1.6.1) The host left and this game runs it now: the same wave goes on, with what's there.
  takeOver() {
    const g = this.game, now = g.time, W = this.W;
    for (const b of this.swarm.list) { b.net = null; b.rest = b.healAt = undefined; if (b.boss || !b.alive) continue; b.age = Math.max(b.age, 1); if (['climb', 'mount', 'off', 'down', 'dive', 'lock', 'aim', 'bite', 'grab', 'curl', 'roll'].includes(b.state)) { if (['climb', 'mount', 'off', 'down'].includes(b.state) && b.slice < 0) { b.alive = false; continue; } b._to('walk'); } }
    for (const s of this.slices) if (s.state === 'carried' && !this.swarm.byId.get(s.by)?.alive && !this.mouse.carrier(s.by)) this.drop(s.i, s.pos.x, s.pos.y, s.pos.z);
    this.crew = this._crewSize(); this.queue.length = 0; this.nextAt = 0; this.lastWorth = 4; this.stress = 0.4; this.goldAt = []; this.champAt = []; this.pulseAt = now; this.slicesAtWave = this.left();
    const T = toughOf(this.wave), m = this.crew - 1; this.pace = (W.pace || 1) * (1 + 0.04 * m) * T.pace; this.budget = (W.worth || 0) * (1 + 0.95 * m);
    if (this.phase === 'drop' && this.wave) this.phase = 'ready';
    if (this.phase === 'boss') { if (this.mouse.bug && !this.mouse.gone) this.mouse.takeOver(now); else this.mouse.gone = true; }
    if (this.phase === 'cards' && !this.perks.open) this.t = 0;
  }

  // ---------------------------------------------------------------- the waves (the host's game)
  _host(dt, now) {
    const P = this.phase; this.t -= dt;
    if (!this.left()) { this.finish(); return; }
    if (P === 'drop') { this.wave = Math.max(1, this.from || this.startAt) - 1; this._next(4.5); }
    else if (P === 'ready') { if (this.t <= 0) { if (isBoss(this.wave)) this._bossIn(); else this._startWave(); } }
    else if (P === 'wave') this._direct(dt, now);
    else if (P === 'boss') { this._drain(now); if (this.mouse.gone) this._cleared(); }
    else if (P === 'clear') { if (this.t <= 0) { this.phase = 'cards'; this.t = CAKE.pick; this.perks.deal(this.wave); } }
    else if (P === 'cards') { if (this.perks.done(this.t)) { this.perks.close(); this._next(isBoss(this.wave + 1) ? 5 : 4); } }
  }
  _next(t) { const n = this.wave + 1; this.event('wave', n, ...(this.again || this.forcePlan || planOf(n, this.seen))); this.again = null; this.phase = 'ready'; this.t = t; this.saved = this.game.online ? null : this._save(); }
  // The run as it is before a wave, and back to it: to carry on with after the page went away (resume.js).
  _save() {
    const A = this.game.actors;
    return { n: this.wave, plan: this.plan, seen: [...this.seen], lost: this.lost(), team: { ...this.team }, perks: A.map((a) => ({ ...a.perks })), sh: this.perks.shuffles, coins: this.coins, beaten: this.beaten, book: A.map((a) => ({ ...this.stats(a) })), time: Math.round(this.playT), meter: Math.round(this.meter * 100) / 100, rec: this.record ? 1 : 0 };
  }
  load(S) {
    const A = this.game.actors;
    this.from = Math.max(1, S.n | 0); this.again = Array.isArray(S.plan) ? S.plan : null; this.seen = new Set(S.seen || []);
    for (let i = 0; i < S.lost && i < SLICES - 1; i++) this.slices[SLICES - 1 - i].state = 'lost';
    this.perks.bring(A, S.perks || [], S.team || {}, S.sh);
    Object.assign(this, { coins: S.coins || 0, beaten: S.beaten || 0, playT: S.time || 0, meter: S.meter || 0, record: !!S.rec });
    A.forEach((a, i) => Object.assign(this.stats(a), S.book?.[i])); this.saved = S;
  }
  // (every game) The next wave: what it's made of, how tough it is, and everyone's told.
  _wave([n, ...plan]) {
    const g = this.game, T = toughOf(n), P = plan[0];
    this.wave = n; this.plan = plan; this.W = waveOf(n, ...plan); this.phase = 'ready'; this.safeUsed = 0; this.treats.begin();
    if (!this.host && TWISTS[P]) { if (this.seen.has(P)) this.seen.clear(); this.seen.add(P); } // (should this become the host's game)
    this.bite = T.dmg; this.grow = T.hp ** 0.5; this.steady = T.steady; for (const a of g.actors) a.spareUsed = 0;
    if (!g.player) return;
    if (g.online && !this.record) this.best = g.cakeBest?.(this.size()) || 0;
    const boss = isBoss(n), W = this.W, rec = this.best > 0 && n > this.best && !this.record && !this.late();
    g.feel.event('wave', { title: boss ? `${W.name}!` : `Wave ${n}: ${W.name}`, sub: W.sub, dur: 3.4 });
    g.sfx.play(boss ? 'final' : 'streak', null, 0.7);
    if (rec) { this.record = true; this.recordAt = g.time + 1.5; }
  }
  // (1.6.1) Dropped in when the crew was well on its way: fun, but not a record.
  late() { return this.cameAt > 3; }
  _startWave() {
    const W = this.W, T = toughOf(this.wave), n = this.crew = this._crewSize(), m = n - 1;
    this.phase = 'wave'; this.waveT = 0; this.queue.length = 0; this.pulse = 0; this.pulses = W.pulses; this.slicesAtWave = this.left();
    this.budget = W.worth * (1 + 0.95 * m) * (m ? 1 : ALONE[this.wave - 1] || 1);
    this.hp = (1 + 0.18 * m) * T.hp * (W.hp || 1); this.pace = (W.pace || 1) * (1 + 0.04 * m) * T.pace; this.fury = (1 + 0.12 * m) * T.fury;
    this.nextAt = 0; this.eased = 0; this.lastWorth = 1; this.stress = 0;
    this.goldAt = W.golds ? Array.from({ length: W.pulses }, (_, i) => i) : this.wave >= 2 && Math.random() < 0.6 ? [1 + ((Math.random() * (W.pulses - 1)) | 0)] : [];
    const c = W.champs || 0; this.champAt = Array.from({ length: c }, (_, i) => 1 + Math.min(W.pulses - 2, ((i + Math.random()) / c * (W.pulses - 1)) | 0)); // (from the second pulse on, spread out)
    this.game.sfx.play('go', null, 0.8);
  }
  _crewSize() { let n = 0; for (const a of this.game.actors) if (!a.left && (a.alive || (!this.game.online && (a.isBot || a === this.game.player)))) n++; return clamp(n, 1, 6); }
  _worth() { let n = 0; for (const b of this.swarm.list) if (b.alive && !b.K.runs) n += b.K.worth * (b.champ ? 3 : 1); return n; }
  // The next pulse, when it's time: the crew has (nearly) cleared the last one, or it has gone on long enough. How the
  // most stressed of them is doing decides how long the breather is and how much comes next.
  _direct(dt, now) {
    this.waveT += dt;
    let worst = 0; for (const a of this.game.actors) if (a.alive) worst = Math.max(worst, a.jelly ? 1 : 1 - a.hp / a.maxHp);
    const s = clamp(worst * 0.7 + this.moving() * 0.16 / (0.6 + 0.4 * this.crew) + (this.slicesAtWave - this.left()) * 0.1, 0, 1); this.stress += (s - this.stress) * Math.min(1, dt * (s > this.stress ? 3 : 0.35));
    if (this._drain(now)) return;
    const worth = this._worth();
    if (this.pulse >= this.pulses) { if (worth <= 0 && !this.pops.length) this._cleared(); return; }
    if (!this.nextAt) { // (waiting for this pulse to be dealt with)
      const long = now - (this.pulseAt || 0) > 15 + this.pulse, over = worth <= this.lastWorth * (0.22 + 0.08 * (this.crew - 1)); // (a bigger crew never quite gets to sit down)
      if (this.pulse && !over && !(long && this.stress < 0.55)) return;
      const rest = this.pulse ? (over && this.stress < 0.25 ? 0.7 : 1.6 + this.stress * 5) : 0.6;
      this.nextAt = now + rest; return;
    }
    if (now < this.nextAt) return;
    this.nextAt = 0; this.pulseAt = now;
    const W = this.W, P = this.pulses, k = this.pulse++;
    let part = this.budget / P * (0.72 + 0.56 * k / Math.max(1, P - 1)); // (each a bit more than the one before)
    const few = this.left(); if (few <= 5) part *= few <= 2 ? 0.6 : few <= 3 ? 0.7 : 0.84; // (little cake left: they don't come in such numbers for it)
    if (this.stress > 0.55) { part *= 0.72; this.eased++; } else if (k && this.stress < 0.25) part *= this.stress < 0.12 ? 1.25 : 1.12;
    this._pulse(W, part * (W.many || 1), k, now);
    if (this.goldAt.includes(k)) for (let i = 0; i < (W.golds || 1); i++) this.queue.push({ kind: 'gold', door: this._door(), at: now + 2 + i, side: 0 });
    for (const c of this.champAt) if (c === k) this._champ(W.mix, now + rand(1.2, 3));
  }
  // A champion: one of this wave's kinds, bigger and much tougher, with a present.
  _champ(mix, at) { const L = Object.keys(mix).filter((k) => !PLAINLY.has(k)); this.queue.push({ kind: L.length ? pick(L) : 'ant', door: this._door(), at, side: 0, champ: true }); }
  // Those whose turn it is come up (true: more to come). Never more at once than the device draws easily.
  _drain(now) {
    const cap = MAX[this.game.quality.name] || 42; let n = 0; for (const b of this.swarm.list) if (b.alive) n++;
    for (let i = 0; i < this.queue.length && n < cap;) { if (this.queue[i].at <= now) { this._send(this.queue.splice(i, 1)[0]); n++; } else i++; }
    return this.queue.length > 0;
  }
  // A big one calls for help.
  call(worth, now) { const k = this.mouse.kit; this._pulse({ mix: this.mouse.rage ? k.angry : k.calls }, worth, 1, now); if (this.wave >= 20) this._champ({ soldier: 1, beetle: 1, roller: 1 }, now + 2); }
  _door() { const D = this.field.doors; return D[(Math.random() * D.length) | 0]; }
  // A pulse: what, through which doors (more of them for more Titans), in lines.
  _pulse(W, part, k, now) {
    const F = this.field, D = F.doors, nd = clamp(1 + ((this.crew - 1) * 0.7 | 0) + (k > 1 ? 1 : 0) + (this.wave >= 3 ? 1 : 0) + (this.wave >= 12 ? 1 : 0), 1, 5), start = (Math.random() * D.length) | 0, doors = [];
    for (let i = 0; i < nd; i++) doors.push(D[(start + Math.round(i * D.length / nd + rand(-0.8, 0.8)) + D.length) % D.length]);
    const list = [];
    let left = part; const mix = {}; for (const m in W.mix) mix[m] = W.mix[m] * (HUNTS.has(m) ? 1 + 0.3 * (this.crew - 1) : 1); // (more of those that come for you)
    const total = Object.values(mix).reduce((a, b) => a + b, 0), few = { snail: 1 + (this.crew >> 1), nurse: 1 + (this.crew >> 1) };
    if (k === 0 && W.first) for (const id of W.first) { list.push(id); left -= BUGS[id].worth; }
    for (let guard = 0; left > 0 && guard < 120; guard++) {
      let r = Math.random() * total, id = 'ant'; for (const m in mix) if ((r -= mix[m]) <= 0) { id = m; break; }
      if (BUGS[id].worth > left + 1.5) id = 'ant' in W.mix ? 'ant' : id;
      if (few[id] && list.filter((x) => x === id).length >= few[id]) continue;
      list.push(id); left -= BUGS[id].worth;
    }
    // the same kind walks together: a line of ants is a lovely thing to roll a watermelon down
    const rows = doors.map(() => 0); let di = 0, last = null, run = 0;
    list.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    for (const id of list) {
      if (id !== last || run >= 6) { di = (di + 1) % doors.length; run = 0; last = id; } run++;
      const slow = BUGS[id].worth >= TOUGH ? 1.3 : 0.42;
      this.queue.push({ kind: id, door: doors[di], at: now + 0.9 + rows[di], side: ((run % 3) - 1) * 0.75 }); rows[di] += slow;
    }
    this.queue.sort((a, b) => a.at - b.at);
    this.lastWorth = Math.max(1, part);
    this.event('doors', ...doors.map((d) => D.indexOf(d)));
  }
  _send(q) { const b = this.swarm.spawn(q.kind, q.door, { side: q.side, hp: this.hp, size: this.phase === 'wave' ? this.W.size || 1 : 1, champ: !!q.champ }); if (q.kind === 'gold') this.event('gold', b.id); if (q.champ) this.event('champ', b.id); }
  _cleared() {
    const n = this.wave, boss = isBoss(n), lost = Math.max(0, this.slicesAtWave - this.left()), back = Math.min(this.lost(), boss ? 3 : lost <= 0 && n > 1 ? 1 : 0);
    this.phase = 'clear'; this.t = boss ? 3.6 : 2.4; this.queue.length = 0;
    this.treats.end();
    this._box(false, boss || n === 3); if (this.crew > 2) this._box();
    this.event('clear', n, lost, back); if (back) this.event('slices', back);
  }
  _bossIn() {
    const W = this.W, T = toughOf(this.wave), n = this.crew = this._crewSize();
    this.phase = 'boss'; this.slicesAtWave = this.left(); this.pace = T.pace; this.fury = T.fury; this.hp = (1 + 0.18 * (n - 1)) * T.hp; this.queue.length = 0;
    this.event('boss', W.boss); this.mouse.start(n, this._power(), W.tier);
  }
  // How hard the crew hits by now: what its upgrades make of a throw (1: none). A big one's health grows with that, so
  // it's a real fight whatever you picked.
  _power() {
    let n = 0, p = 0; for (const a of this.game.actors) if (!a.left && a.alive) { n++; p += this.perks.strength(a); }
    const T = this.team; return (p + 0.3 * (T.toast || 0) * (T.bakery ? 1.6 : 1) + 0.12 * (T.candle || 0)) / Math.max(1, n);
  }
  // ---- eggs, gumdrops, and what rolls into the cake
  egg(x, y, z) { const b = this.swarm.spawn('egg', null, { at: { x, y, z }, hp: this.hp }); b.yaw = rand(0, 6); this.event('egg', x, y, z); }
  hatch(b) {
    if (!b.alive) return; b.alive = false; const p = b.pos; this.event('hatch', b.id, p.x, p.y, p.z);
    for (const k of Math.random() < 0.3 ? ['soldier'] : ['ant', 'ant']) { const o = this.swarm.spawn(k, null, { at: p, hp: this.hp }); o.yaw = rand(0, 6); o.knock(_v.set(rand(-4, 4), 5, rand(-4, 4))); }
  }
  _minis(b) { for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + b.yaw, o = this.swarm.spawn('mini', null, { at: b.pos, hp: this.hp, size: b.champ ? 1.3 : b.size / b.K.size }); o.yaw = a; o.onGround = true; o.knock(_v.set(Math.sin(a) * 6, 6.5, Math.cos(a) * 6)); } }
  // Something hit the cake: the slice nearest to it jumps out.
  bump(b) { this.event('bump', b.pos.x, b.pos.y, b.pos.z); this._out(b.pos); }
  popAtCake(b) { b.alive = false; this.event('pop', b.id, b.pos.x, b.pos.y, b.pos.z); this._out(b.pos); }
  _out(p) {
    let best = null, bd = 99; for (const s of this.slices) if (s.state === 'home') { const d = flat(this._home(s.i, _v), p); if (d < bd) { bd = d; best = s; } } if (!best) return;
    const a = Math.atan2(p.x - this.pos.x, p.z - this.pos.z) + rand(-0.5, 0.5), r = rand(6.5, 9); best.saver = null; this.drop(best.i, this.pos.x + Math.sin(a) * r, this.pos.y + 3, this.pos.z + Math.cos(a) * r);
  }

  // ---------------------------------------------------------------- slices
  take(b) { // (a thief at the cake)
    if (!b.boss && this.safeUsed < (this.team.safe || 0)) { this.safeUsed++; this.event('shock', b.id); return false; } // (Cake Alarm)
    let best = null, bd = 9; const a = Math.atan2(b.pos.x - this.pos.x, b.pos.z - this.pos.z);
    for (const s of this.slices) if (s.state === 'home') { const d = Math.abs(((turn(s.i) - a + 9.4248) % 6.2832) - 3.1416); if (d < bd) { bd = d; best = s; } }
    if (!best) return false;
    b.slice = best.i; this._slice(best, 'carried', { by: b.id });
    return true;
  }
  pickUp(b, s) { b.slice = s.i; this._slice(s, 'carried', { by: b.id }); }
  loose(b, range) { let best = null, bd = range; for (const s of this.slices) if (s.state === 'loose' && s.t > 2.2) { const d = flat(s.pos, b.pos); if (d < bd) { bd = d; best = s; } } return best; }
  eaten(b) { let best = null, bd = 99; for (const s of this.slices) if (s.state === 'home') { const d = Math.hypot(this.pos.x + Math.sin(turn(s.i)) * 2 - b.pos.x, this.pos.z + Math.cos(turn(s.i)) * 2 - b.pos.z); if (d < bd) { bd = d; best = s; } } if (best) this._slice(best, 'lost', { eaten: true }); }
  escaped(b) { b.alive = false; if (b.slice >= 0) { this._slice(this.slices[b.slice], 'lost'); b.slice = -1; } this.event('left', b.id); }
  fell(b) { const by = this.game.time - b.lastHitAt < 5 ? b.lastHitBy : null; this.down(b, by, b.lastHitFood || 'tomato', 20); }
  // A slice comes loose: it lies where it fell (over the edge: it goes straight home, somebody caught it just in time).
  drop(i, x, y, z, by = null) {
    const F = this.field, s = this.slices[i], c = F.cell(x, z);
    s.saver = by;
    if (!F.ok(c) && F.off(c)) { s.pos.set(x, y, z); this._slice(s, 'fly', { by: by ? 1 : 0 }); return; }
    const n = F.ok(c) ? c : F.near(x, z), px = F.ok(c) ? x : F.x(n), pz = F.ok(c) ? z : F.z(n), d = Math.hypot(px - F.cx, pz - F.cz), k = d < F.hole + 1.6 ? (F.hole + 1.6) / (d || 1) : 1;
    this._slice(s, 'loose', { x: F.cx + (px - F.cx) * k, y: n >= 0 ? F.h[n] : y, z: F.cz + (pz - F.cz) * k, from: y });
  }
  // Someone touched it: home it goes.
  save(i, a) {
    const s = this.slices[i]; if (s.state !== 'loose') return;
    if (!this.host) { this.game.net.event('ks', this.game.round.id, i); s.asked = this.game.time; }
    s.saver = a; this._slice(s, 'fly', { by: 1 });
    if (a) { this.stats(a).saves++; this._gain(2.5); }
  }
  // What happens to a slice, seen and heard (every game: online from the host's list).
  _slice(s, state, o = {}) {
    const g = this.game, was = s.state; if (was === state && state !== 'carried') return;
    s.state = state; s.t = 0; s.by = o.by || 0;
    const mine = !!g.player;
    if (state === 'carried') {
      s.from.copy(s.pos);
      if (was === 'home') { g.sfx.play('stolen', this.pos, 0.9); this._crumbs(this._home(s.i, _v), 10); if (mine && g.time > this.lateAlarm) { this.lateAlarm = g.time + 6; g.hud.call('A SLICE IS STOLEN!', '#ff8fbf', 1, 1); } }
    } else if (state === 'loose') {
      s.pos.set(o.x, o.y, o.z); s.from.set(o.x, o.from ?? o.y + 1.5, o.z); this._crumbs(s.from, 8);
    } else if (state === 'fly') {
      s.from.copy(s.pos); g.sfx.play('lift', s.pos, 0.7); if (o.by && s.saver) { this._crumbs(s.pos, 6); if (s.saver === g.player) { g.hud.call('SAVED!', '#8dffb0', 3, 0.8); if (g.input.isTouch) navigator.vibrate?.(18); } }
    } else if (state === 'home') {
      s.wob = 1; if (was === 'fly') { g.sfx.play('home', this.pos, 0.9); this._crumbs(this._home(s.i, _v), 8); for (const q of this.slices) q.wob = Math.max(q.wob, 0.45); }
    } else if (state === 'lost') {
      g.sfx.play(o.eaten ? 'chomp' : 'lost', null, 0.8); this._crumbs(o.eaten ? this._home(s.i, _v) : s.pos, 16);
      const n = this.left(); if (mine && n > 0) g.hud.toast(o.eaten ? `A slice was eaten: ${n} left` : `A slice is gone: ${n} left`);
      if (mine && n <= 3 && n > 0 && this.told.low !== n) { this.told.low = n; g.feel.event('low', { title: n === 1 ? 'The last slice!' : `Only ${n} slices left!`, sub: 'Stop the thieves', dur: 2.2 }); }
      if (!n) g.fx.burst('steam', _v.copy(this.pos).setY(this.pos.y + STAND_H + CAKE_H + 1.7), 1);
    }
  }
  _home(i, out) { const a = turn(i); return out.set(this.pos.x + Math.sin(a) * MID, this.pos.y + STAND_H + 1, this.pos.z + Math.cos(a) * MID); }
  _crumbs(p, n) { const fx = this.game.fx; fx.spray('chunks', p, n, { speed: 4, up: 4.5, colors: CREAM, size: 0.14, life: 0.9 }); }
  _slices(dt, now) {
    const g = this.game;
    for (const s of this.slices) {
      s.t += dt; s.wob = Math.max(0, s.wob - dt * 2.2);
      if (s.state === 'carried') {
        const b = this.swarm.byId.get(s.by) || this.mouse.carrier(s.by);
        if (b?.boss) { b.boss._mouth(s.pos); s.pos.y -= 0.5; s.yaw = b.yaw + Math.PI; } else if (b?.alive) { s.pos.copy(b.pos); s.pos.y += b.K.air ? -0.7 : 0.95 * b.size; s.yaw = b.yaw; } else if (this.host && s.t > 0.4) this.drop(s.i, s.pos.x, s.pos.y, s.pos.z);
      } else if (s.state === 'loose') {
        if (g.state === 'play') for (const a of g.actors) if (a.alive && !a.jelly && g.authFor(a) && s.t > 0.12 && !(now - (s.asked || -9) < 1) && flat(a.pos, s.pos) < (a.perks?.arms ? ARMS(a.perks.arms) : CAKE.reach) && Math.abs(a.pos.y - s.pos.y) < 4.5) { this.save(s.i, a); break; }
        if (s.state === 'loose' && this.host && (s.t > CAKE.lie || !this.fighting())) this._slice(s, 'fly');
        if (Math.random() < dt * 5) g.fx.spray('blobs', _v.set(s.pos.x, s.pos.y + 0.5, s.pos.z), 1, { speed: 0.8, up: 2.2, colors: GOLD, size: 0.07, life: 0.8, grav: -0.05 });
      } else if (s.state === 'fly') {
        if (Math.random() < dt * 40) g.fx.spray('blobs', this._flyAt(s, _v), 1, { speed: 0.5, up: 0.3, colors: RAINBOW, size: 0.1, life: 0.6, grav: 0.1 });
        if (s.t >= CAKE.home + flat(s.from, this.pos) * 0.012) this._slice(s, 'home');
      }
    }
  }
  _flyAt(s, out) { const D = CAKE.home + flat(s.from, this.pos) * 0.012, u = clamp(s.t / D, 0, 1), e = u * u * (3 - 2 * u); this._home(s.i, _w); out.lerpVectors(s.from, _w, e); out.y += Math.sin(u * Math.PI) * (3 + flat(s.from, this.pos) * 0.14); return out; }

  // ---------------------------------------------------------------- food on bugs
  // Every hit on a bug comes here (game.js damage). by: the Titan (null: nobody's). Online its own game decides it.
  hurt(b, amt, by, food, o = {}) {
    const g = this.game;
    if (!b.alive || amt <= 0 || g.state === 'over' || b.state === 'climb' && b.age < 0.15) return 0;
    if (g.online && !this.applying && !o.net) { if (by ? !g.authFor(by) : !this.host) return 0; }
    if (by?.isBug) by = null;
    if (!o.raw) amt *= g.dmgScale;
    const me = by && by === g.player, now = g.time, mine = !!by && !this.applying && !o.net, ice = b.isFrozen();
    b.iced = ice && !o.dot; // (any hit breaks the ice: what the upgrades want to know about it)
    if (b.boss) return this.mouse.hurt(amt, by, food, o);
    if (b.rolled() && !o.dot && !o.through) { amt *= 0.2; this._clink(b, me, now); } // (a rolled-up roly-poly)
    if (b.cap > 0 && !o.dot && !o.through && by && !b.held() && b.openAt !== now) { // (a blast in front of a cap: the cap takes most of it)
      const dx = b.pos.x - (o.x ?? by.pos.x), dz = b.pos.z - (o.z ?? by.pos.z); if (this.swarm.capped(b, dx, dz)) { this._cap(b, amt, by); amt *= 0.25; }
    }
    let crit = !!o.head;
    if (!o.dot && mine) { const m = modify(b, amt, food, { time: now }); amt = m.amt; if (m.broke) { b.frozenUntil = 0; g._iceBreaks(b); if (!this.host) this.tell(b, ['i']); } if (m.combo && me && BUGS[b.kind].worth >= TOUGH) g.hud.call(m.combo.label, m.combo.color, 2, 0.9); }
    const k = mine ? this.perks.power(b, by, food, o) : null; if (k) { amt *= k.m; crit ||= k.crit; }
    if (b === this.direct && !o.dot) { amt = Math.max(amt, Math.min(b.hp, b.K.hp * 1.55 * (k ? k.m : 1))); if (food === 'ice') this._frost(b); } // (projectiles.js: one good hit does it, as long as they aren't too tough)
    if (k && by.perks.finish && amt < b.hp && b.hp - amt < CLEAN(by.perks.finish) * b.maxHp) { amt = b.hp; if (b.K.worth >= TOUGH) g.fx.star(b.center(_v), RAINBOW[1], 1.4); } // (Clean Plate)
    if (by) { b.lastHitBy = by; b.lastHitAt = now; b.lastHitFood = food; }
    b.hp -= amt; b.flash = o.dot ? Math.max(b.flash, 0.3) : 1; b.squash = o.dot ? b.squash : 1; b.hurtAt = now;
    if (mine) { if (!this.host) this.tell(b, ['h', Math.round(amt * 10) / 10, food]); if (!o.dot) this.perks.onHit(b, by, food, o); }
    const dead = b.hp <= 0;
    if (me) this._felt(b, amt, dead, crit, o.dot);
    if (dead && b.alive) this.down(b, by, food, amt, o);
    return amt;
  }
  // What fire does to a bug, every 0.4 s. (by: whose; none: the candle on the cake)
  burnHurt(by) { const n = by?.perks?.hot || 0; return (by ? 5 * (n > 1 ? 2 ** (n - 1) : 1) : 6 * Math.max(1, this.team.candle || 0)) * this.grow; }
  _clink(b, me, now) {
    const g = this.game; b.squash = Math.max(b.squash, 0.4); if (now < (b.tinkAt || 0)) return; b.tinkAt = now + 0.09; b.capFlash = now + 0.09;
    g.sfx.play('tink', b.pos, 0.8); g.fx.spray('chunks', b.center(_v), 3, { speed: 6, up: 4, colors: GOLD, size: 0.08, life: 0.4 });
    if (me && now > (this.clinkAt || 0)) { this.clinkAt = now + 12; g.hud.call('IT BOUNCES OFF! STEP ASIDE', '#c8d4e8', 2, 1.3); }
  }
  // An ice cube breaks on a small one: those right beside it freeze.
  _frost(b) { for (const o of this.swarm.list) if (o !== b && o.alive && !(o.wait > 0) && flat(o.pos, b.pos) < 3 && Math.abs(o.pos.y - b.pos.y) < 2.5) o.applyHardCC('frozen', 1); }
  // The bottle cap takes it: tink. It flies off when it's had enough.
  _cap(b, amt, by) {
    const g = this.game, now = g.time;
    b.cap -= amt; b.capFlash = now + 0.09; b.squash = Math.max(b.squash, 0.5);
    if (now > (b.tinkAt || 0)) { b.tinkAt = now + 0.07; g.sfx.play('tink', b.pos, 0.9); g.fx.spray('chunks', b.center(_v), 3, { speed: 5, up: 3, colors: GOLD, size: 0.08, life: 0.4 }); if (by === g.player) g.hud.hitmarker(false, false); }
    if (!this.host && !this.applying) this.tell(b, ['p', Math.round(amt)]);
    if (b.cap <= 0) this._capOff(b);
  }
  _capOff(b) {
    const g = this.game; b.cap = 0;
    g.sfx.play('clang', b.pos, 0.8); g.fx.spray('chunks', b.center(_v), 10, { speed: 7, up: 8, colors: [RAINBOW[0], CREAM[0]], size: 0.16, life: 0.9 });
    b.applyHardCC('stunned', 0.9);
  }
  // What I feel of my own hit: light for the small ones (there are so many), a real knock for the tough ones.
  _felt(b, amt, dead, crit, dot) {
    const g = this.game, tough = b.K.worth >= TOUGH;
    if (tough || crit || (!dead && !dot)) g.hud.number(b, amt, dot ? 'burn' : crit ? 'crit' : 'dmg', !!dot || !tough);
    if (dot) { if (dead) g.hud.hitmarker(false, true); return; }
    g.hud.hitmarker(crit, dead);
    if (!dead) g.sfx.play(crit ? 'headshot' : `hit:${Math.round(amt)}`, null, 0.7);
    if (tough && (dead || amt >= 24)) { if (performance.now() - (this.stopAt || 0) > 180) { this.stopAt = performance.now(); g.feel._stop(dead ? 55 : 30); } }
    if (dead && g.input.isTouch && performance.now() - (this.buzzAt || 0) > 90) { this.buzzAt = performance.now(); navigator.vibrate?.(tough ? 24 : 9); }
  }
  // A bug is splatted: by whom, with what. Every game sees it (online: the splatter's at once, the others' from the host).
  down(b, by, food, amt = 20, o = {}) {
    if (!b.alive) return;
    const g = this.game, me = !!by && by === g.player, K = b.K, now = g.time;
    b.alive = false; if (!this.host) this.link.splat(b);
    if (by) { const s = this.stats(by); s.splats++; by.kills = s.splats; if (food === 'stomp') s.stomps++; by.rowN = (by.rowN || 0) + 1; by.rowAt = now; }
    if (me) {
      this.chain++; this.chainT = CAKE.chain; const s = this.stats(by); s.chain = Math.max(s.chain, this.chain);
      const c = CHAIN.find(([n]) => n === this.chain); if (c) { g.hud.call(`${c[1]} ${c[0]} in a row`, ['#ffd447', '#ff9be0', '#8dffb0', '#9fdcff', '#ffb35a'][CHAIN.indexOf(c)], 5, 1.4); g.sfx.streakN = CHAIN.indexOf(c) + 2; g.sfx.play('streak', null, 0.7); g.stat('streak'); }
      if (K.worth >= TOUGH || b.champ) g.camfx.hitConfirm(40, false);
    }
    this.swarm.splat(b, by, food, o.dir || null, amt);
    if (b.kind === 'kernel') this.pops.push({ t: 0.09, x: b.pos.x, y: b.pos.y, z: b.pos.z, by, r: 4.4, dmg: 45 * this.grow, food: 'popcorn', fx: 1 });
    if (b.kind === 'gold') { g.sfx.play('coins', b.pos, 1); g.fx.star(b.center(_v), GOLD[0], 1.6); if (g.player) this._earn(15, 'Golden bug!'); }
    if (b.champ) { g.fx.star(b.center(_v), GOLD[0], 2.6); g.fx.spray('chunks', _v, 16, { speed: 8, up: 10, colors: GOLD, size: 0.16, life: 1.2 }); g.sfx.play('coins', b.pos, 0.7); }
    if (by && g.authFor(by)) this.perks.onSplat(b, by, food); // (1.6.1: also when the host's game was the first to see it go)
    if (this.host) {
      if (b.slice >= 0) { const i = b.slice; b.slice = -1; this.drop(i, b.pos.x, b.pos.y, b.pos.z, by); }
      if (g.online) g.net.event('kd', g.round.id, b.id, by ? g.net._peerOf(by) : '', food || '', Math.round(amt));
      if (b.kind === 'gum') this._minis(b);
      if (b.champ) this.treats.put('gift', b.pos); else if (K.worth >= TOUGH) this.treats.maybe(b);
      if (K.worth >= TOUGH && this._someoneHurt() && Math.random() < 0.4) g.items.share(null, 'heal', 30, b.center(V()), new THREE.Vector3(rand(-2, 2), 8, rand(-2, 2)));
    } else if (b.slice >= 0 && !this.applying) { const s = this.slices[b.slice]; if (s) s.saver = by; }
    this._gain(K.pts * (b.champ ? 3 : 1)); b.goneAt = now;
  }
  // Coins for me. (not in the Test World)
  _earn(n, why = '') { const g = this.game; if (g.sandbox.active) return; g.wallet?.earn(n); this.coins += n; if (why) g.hud.chip(`<span class="who">${why}</span><u>+${n}</u>`); }
  _someoneHurt() { return this.game.actors.some((a) => a.alive && !a.jelly && a.hp < a.maxHp * 0.65); }
  // Party Time: the crew's meter.
  _gain(n) {
    if (!this.host || this.frenzyT > 0 || !this.fighting()) return;
    this.meter = Math.min(1, this.meter + n * (1 + 0.3 * (this.team.sweet || 0)) / (CAKE.frenzy * (1 + 0.62 * (this.crew - 1)) * (1 + 0.045 * Math.max(0, this.wave - 4))));
    if (this.meter >= 1 && (this.swarm.alive() >= 4 || this.phase === 'boss')) { this.meter = 0; this.event('party'); }
  }
  // Bursts that come a blink later (popcorn, popping candy, flames, ice): one sets off the next.
  _pops(dt) {
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]; if ((p.t -= dt) > 0) continue;
      this.pops.splice(i, 1);
      if (p.fx === 1) this.swarm.popcorn(p.x, p.y, p.z); else this.perks.burst(p);
      this.blast(p.x, p.y, p.z, p.r, p.dmg, p.by, p.food);
    }
  }
  // Every bug near a spot is hit and thrown.
  blast(x, y, z, r, dmg, by, food, push = 7) {
    for (const b of this.targets()) {
      const dx = b.pos.x - x, dz = b.pos.z - z, d = Math.hypot(dx, dz) - (b.boss ? 2.5 : 0.5 * b.size); if (d > r || Math.abs(b.pos.y - y) > r + 1) continue;
      const k = 1 - 0.55 * clamp(d / r, 0, 1), l = Math.hypot(dx, dz) || 1;
      this.hurt(b, dmg * k, by, food, { raw: true, x, z });
      if (b.alive && !b.boss) b.knock(_q.set(dx / l * push * k, 4 + 3 * k, dz / l * push * k));
    }
  }
  targets() { const T = []; for (const b of this.swarm.list) if (b.alive && !(b.wait > 0)) T.push(b); if (this.mouse.bug?.alive) T.push(this.mouse.bug); return T; }
  // Every bug stands still for a while. (every game does it for itself: what counts is the host's)
  freezeAll(s) {
    const g = this.game, now = g.time; g.sfx.play('freezeall', null, 1); g.hud.ultFlash?.('#bfeaff');
    for (const b of this.targets()) {
      if (b.boss) { if (this.host) b.boss.cc('frozen', 2.5); continue; }
      b.frozenUntil = Math.max(b.frozenUntil, now + s); if (b.rolled() || b.state === 'aim' || b.state === 'lock') b._to('walk'); g.fx.burst('ice', b.center(_v), 0.4);
    }
  }
  slime(p) { const g = this.game; g.surface.stamp(p.x, p.y, p.z, 1.1, 'sticky', 7, g.time, { slow: 0.25 }); }
  // Candy that jumps out of a splatted bug and flies to whoever did it.
  sprinkle(p, c) {
    if (!c.by?.alive || c.by.isRemote && Math.random() < 0.5) return;
    const g = this.game, n = Math.min(9, 2 + Math.round(c.K.pts * 1.2)), low = g.quality.name === 'Low';
    for (let i = 0; i < (low ? Math.ceil(n / 2) : n) && this.candy.length < 110; i++) this.candy.push({ x: p.x, y: p.y, z: p.z, vx: rand(-4.5, 4.5), vy: rand(4, 8.5), vz: rand(-4.5, 4.5), t: rand(-0.08, 0.06), to: c.by, c: (Math.random() * 6) | 0, s: rand(0, 6), f: this._floor(p) });
  }
  _floor(p) { const F = this.field, c = F.cell(p.x, p.z); return F.ok(c) ? F.h[c] + 0.1 : p.y - 3; }
  _candyStep(dt) {
    const g = this.game, L = this.candy; if (!L.length) return;
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i]; q.t += dt; q.s += dt * 9;
      if (q.t < 0.42) { q.vy -= 20 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < q.f) { q.y = q.f; q.vy *= -0.4; q.vx *= 0.6; q.vz *= 0.6; } continue; }
      const a = q.to; if (!a.alive || q.t > 2.2) { L.splice(i, 1); continue; }
      const me = a === g.player && g.firstPerson; _v.set(a.pos.x, a.pos.y + (me ? 1.25 : 1.1), a.pos.z);
      const dx = _v.x - q.x, dy = _v.y - q.y, dz = _v.z - q.z, d = Math.hypot(dx, dy, dz) || 1, v = 5 + (q.t - 0.42) * 62;
      if (d < Math.max(0.55, v * dt)) { L.splice(i, 1); if (a === g.player && performance.now() - (this.tingAt || 0) > 45) { this.tingN = performance.now() - (this.tingAt || 0) < 500 ? Math.min(14, (this.tingN || 0) + 1) : 0; this.tingAt = performance.now(); g.sfx.tingN = this.tingN; g.sfx.play('ting', null, 0.35); } continue; }
      q.x += dx / d * v * dt; q.y += dy / d * v * dt; q.z += dz / d * v * dt;
    }
  }

  // ---------------------------------------------------------------- bugs on Titans
  // A bug got a Titan (bite, sting, goo): its own game decides what that does.
  sting(a, dmg, bug, shove = 0) {
    const g = this.game, P = a.perks;
    if (a.isRemote) { if (this.host) g.net.event('kb', g.round.id, g.net._peerOf(a), Math.round(dmg), bug.id || 0, shove); return; }
    if (!this.canHit(a) || this.perks.things.guard(a)) return;
    dmg *= this.bite; a.stungAt = g.time;
    if (bug?.pos && shove) { _v.set(a.pos.x - bug.pos.x, 0, a.pos.z - bug.pos.z); const l = _v.length() || 1; _v.multiplyScalar(shove / l).setY(Math.min(6, shove * 0.55)); a.knock(_v.multiplyScalar(P?.crust ? 0.5 : 1)); }
    g.damage(a, dmg, bug, 'sting');
    if (P?.thorns && bug?.alive && bug.isBug) { this.hurt(bug, 30 * P.thorns * this.grow, a, 'thorns', { raw: true, through: true }); g.fx.burst('crumb', a.center(_v), 0.8); }
  }
  // A Titan has no health left (game.js damage): stuck in jelly. Its friends can get it out.
  jell(a) {
    const g = this.game, now = g.time;
    if (a.jelly) { a.hp = 1; return; }
    if (a.perks?.spare && (a.spareUsed || 0) < a.perks.spare) { a.spareUsed = (a.spareUsed || 0) + 1; a.hp = Math.round(a.maxHp * 0.6); a.spawnShieldUntil = now + 2; this.event('spare', this.idOf(a)); return; } // (Spare Life)
    const alone = !g.actors.some((o) => o !== a && o.alive && !o.jelly && !o.left);
    a.hp = 1; a.jelly = { at: now, until: now + (alone ? CAKE.alone : CAKE.jelly), free: 0, hits: 0, wob: 1 };
    a.stunUntil = now + 99; a.charging = false; a.eat = null; a.streamOn = false; a.shieldUp = false; a.sticky.length = 0; a.burnUntil = a.frozenUntil = a.trippedUntil = a.rootedUntil = a.juicedUntil = 0; a.vel.set(0, 0, 0);
    this.stats(a).down++;
    g.sfx.play('jelly', a.pos, 1.1); g.fx.burst('jelly', a.center(_v), 1.6);
    g.hud.feed(`<b style="color:${a.color}">${esc(a.name)}</b> <em>is stuck in jelly</em>`, a === g.player);
    if (a === g.player) {
      this.wasFp = g.firstPerson; g.firstPerson = false; this.chain = 0;
      g.feel.event('splatted', { title: 'Stuck in jelly!', sub: alone ? `Wriggle free: ${CAKE.alone} s` : 'A friend can free you with a few throws', dur: 2.6 });
      g.input.isTouch && navigator.vibrate?.([40, 30, 60]);
    } else if (g.player && !g.player.jelly) g.hud.call(`${a.name} is stuck in jelly!`, '#7fd0ff', 1, 1.3);
  }
  // A friend's food on the jelly.
  crack(a, by, amt) {
    if (!a.jelly || !by || by.isBug || amt < 4 && this.game.time < (a.jelly.next || 0)) return;
    const g = this.game, J = a.jelly;
    if (a.isRemote) { if (g.authFor(by)) g.net.event('kj', g.round.id, g.net._peerOf(a), Math.min(1, amt / 22)); J.wob = 1; g.sfx.play('squish', a.pos, 0.8); return; }
    J.next = g.time + 0.12; J.hits += Math.min(1, amt / 22); J.wob = 1; J.by = by; g.sfx.play('squish', a.pos, 0.8); g.fx.burst('jelly', a.center(_v), 0.5);
    if (J.hits >= CAKE.hits) this.free(a, by);
  }
  free(a, by = null) {
    const g = this.game; if (!a.jelly) return;
    this._loosen(a);
    a.hp = Math.max(a.hp, Math.round(a.maxHp * CAKE.back)); a.spawnShieldUntil = g.time + CAKE.guard; a.stamina = 100;
    this.event('free', this.idOf(a), this.idOf(by));
    if (a === g.player && by && by !== a) g.hud.banner('Free!', `${esc(by.name)} got you out`, 1.8);
  }
  _loosen(a) {
    if (!a.jelly) return;
    if (a.jelly.mesh) this.game.scene.remove(a.jelly.mesh);
    a.jelly = null; if (!a.isRemote) a.stunUntil = 0;
    if (a === this.game.player && this.wasFp != null) { this.game.firstPerson = this.wasFp; this.wasFp = null; }
  }
  _freed(a, by) {
    const g = this.game; if (!a) return;
    this._loosen(a);
    g.sfx.play('boing', a.pos, 1); g.fx.burst('jelly', a.center(_v), 2.2); g.fx.star(a.center(_v), RAINBOW[2], 1.6); a.squash = 1;
    if (by && by !== a) { this.stats(by).frees++; g.hud.feed(`<b style="color:${by.color}">${esc(by.name)}</b> <em>freed</em> <b style="color:${a.color}">${esc(a.name)}</b>`, by === g.player || a === g.player); if (by === g.player) { g.hud.call('FREED A FRIEND!', '#8dffb0', 4, 1.2); g.sfx.play('yum', null, 0.8); } }
    if (g.authFor(a)) this.blast(a.pos.x, a.pos.y, a.pos.z, 6, 25 * this.grow, a, 'jelly', 11); // (out with a bang)
  }

  // ---------------------------------------------------------------- the Titans
  _titans(dt, now) {
    const g = this.game, F = this.field, play = g.state === 'play';
    for (const a of g.actors) {
      const J = a.jelly, P = a.perks || NONE;
      if (J && a.isRemote) { J.wob = Math.max(0, J.wob - dt * 2); const by = a.alive && g.actors.some((o) => o !== a && o.alive && !o.jelly && flat(o.pos, a.pos) < CAKE.near); J.free = clamp(J.free + (by ? dt : -dt * 0.4), 0, CAKE.free); continue; } // (1.6.1: how far along they are, to look at)
      if (!a.alive || !g.authFor(a)) continue;
      if (play && (a.ride || a.pos.y < F.top - CAKE.falls && !a.gliding)) this._ride(a, dt, now);
      if (J) {
        a.stunUntil = now + 9; J.wob = Math.max(0, J.wob - dt * 2);
        let who = null; for (const o of g.actors) if (o !== a && o.alive && !o.jelly && flat(o.pos, a.pos) < CAKE.near && Math.abs(o.pos.y - a.pos.y) < 2.5) { J.free += dt; who = o; }
        if (who) J.by = who; else J.free = Math.max(0, J.free - dt * 0.4);
        if (J.free >= CAKE.free) this.free(a, J.by); else if (now >= J.until) this.free(a);
        continue;
      }
      if (!play || a.ride) continue;
      // jump on them, dash through them
      const down = !a.onGround && a.vel.y < -2.5, dash = a.dashT > 0;
      if (!dash) a.dashHit = null; else if (!a.dashHit) a.dashHit = new Set();
      if (dash && P.comet) g.fx.spray('flames', _v.set(a.pos.x + rand(-0.4, 0.4), a.pos.y + rand(0.2, 1.4), a.pos.z + rand(-0.4, 0.4)), 2, { speed: 1, up: 1.5, colors: [GOLD[2], RAINBOW[4]], size: 0.5, life: 0.35, grav: -0.1, grow: -0.7 });
      if (!down && !dash) continue;
      for (const b of this.swarm.list) {
        if (!b.alive || b.wait > 0 || b.state === 'climb') continue;
        const d = flat(a.pos, b.pos), top = b.pos.y + (b.kind === 'snail' ? 2.1 : 1.15) * b.size;
        if (down && d < 0.45 + 0.75 * b.size && a.pos.y < top + 0.25 && a.pos.y > b.pos.y + 0.25 * b.size) { this._stomp(a, b); break; }
        if (dash && d < 0.9 + 0.7 * b.size && Math.abs(a.pos.y - b.pos.y) < 1.9 && !a.dashHit.has(b)) {
          a.dashHit.add(b); const l = Math.hypot(a.vel.x, a.vel.z) || 1; _q.set(a.vel.x / l, 0, a.vel.z / l);
          g.sfx.play('squish', b.pos, 0.9); b.knock(_v.set(_q.x * 11, 6, _q.z * 11)); if (P.comet) b.burn(3, a, 'chili'); this.hurt(b, 30 * this.grow * (P.comet ? (P.comet > 1 ? 4 : 2.5) : 1), a, 'dash', { raw: true, through: true, dir: _q.clone() });
        }
      }
    }
  }
  // Jumped on: it's squashed, its cap flies off, and up you go again. (Bouncy Boots, or a Bouncy castle: and everything round it is thrown about)
  _stomp(a, b) {
    const g = this.game, P = a.perks || NONE, n = P.boots || 0, hops = this.W.id === 'hops' && this.phase === 'wave', x = b.pos.x, y = b.pos.y, z = b.pos.z;
    a.vel.y = P.sugar || n || hops ? 10.8 : 9.2; a.airJumps = 0; a.airDashes = 0; a.fallTop = a.pos.y; a.squash = 0.6;
    if (b.cap > 0) { this._capOff(b); if (!this.host) this.tell(b, ['p', 999]); }
    g.sfx.play('stomp', b.pos, 1); g.fx.burst('jump', b.pos, 0.9);
    if (b.rolled()) b._to('walk'); b.trip(); this.hurt(b, 45 * this.grow, a, 'stomp', { raw: true, through: true }); if (a === g.player) { g.fx.shake(0.12); g.camfx.hitConfirm(26, false); }
    if (!n && !hops) return;
    const r = 2.6 + 0.6 * n + (hops ? 1.2 : 0); this.rings.push({ x, y: y + 0.1, z, t: 0, r: r * 1.15 }); if (this.rings.length > 6) this.rings.shift();
    for (let k = 0; k < 8; k++) { const an = k / 8 * 6.283; g.fx.burst('dust', _v.set(x + Math.cos(an) * r * 0.6, y + 0.1, z + Math.sin(an) * r * 0.6), 0.5); }
    g.sfx.play('boom', _v.set(x, y, z), 0.35); this.blast(x, y, z, r, (14 + 14 * n + (hops ? 16 : 0)) * this.grow, a, 'stomp', 11);
  }


  // Over the edge: something soft catches you on the way down and tosses you back, up past the counter's side first, then
  // down close to the cake. (A plain throw got stuck on the counter's side, again and again.)
  _ride(a, dt, now) {
    const g = this.game; let R = a.ride;
    if (!R) {
      const s = this.field.spot(7, 13), T = 1.5 + flat(a.pos, s) * 0.008;
      R = a.ride = { t: 0, T, x: a.pos.x, y: a.pos.y, z: a.pos.z, to: s };
      a.spawnShieldUntil = now + T + 1; a.padUntil = a.knockUntil = now + T; a.dashT = 0; a.airJumps = 0; a.airDashes = 0;
      g.sfx.play('boing', a.pos, 1.2); g.fx.burst('jelly', a.pos, 1.5);
    }
    R.t += dt;
    const u = Math.min(1, R.t / R.T), top = Math.max(R.to.y, this.field.top) + 8, h = clamp((u - 0.34) / 0.66, 0, 1), e = h * h * (3 - 2 * h);
    a.pos.set(R.x + (R.to.x - R.x) * e, u < 0.6 ? top - (top - R.y) * (1 - u / 0.6) ** 2 : top - (top - R.to.y) * ((u - 0.6) / 0.4) ** 2, R.z + (R.to.z - R.z) * e);
    a.vel.set(0, u < 0.6 ? 8 : -6, 0); a.onGround = false; a.fallTop = a.pos.y;
    if (u >= 1) { a.ride = null; a.pos.y += 0.05; a.vel.y = -3; a.padUntil = a.knockUntil = 0; }
  }

  // ---------------------------------------------------------------- toasters on the cake (an upgrade)
  _toasters(dt, now) {
    const g = this.game, hot = this.team.bakery; if (!this.toasters && !this.toasts.length) return;
    if (this.host && g.state === 'play' && now >= this.toastAt && this.fighting()) {
      let best = null, bd = 30; for (const b of this.targets()) { const d = flat(b.pos, this.pos) - (b.slice >= 0 ? 12 : 0) - (b.boss ? -6 : 0); if (d < bd && b.state !== 'climb') { bd = d; best = b; } }
      if (best) { this.toastAt = now + 1.15 / this.toasters; this.event('toast', best.id); }
    }
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const q = this.toasts[i]; q.t += dt; const b = q.b; if (b.alive) b.center(q.to);
      const u = Math.min(1, q.t / q.dur); q.p.lerpVectors(q.from, q.to, u); q.p.y += Math.sin(u * Math.PI) * q.up;
      if (hot && Math.random() < dt * 30) g.fx.spray('flames', q.p, 1, { speed: 0.4, up: 0.6, colors: [GOLD[2], RAINBOW[4]], size: 0.3, life: 0.25, grav: -0.1, grow: -0.6 });
      if (u < 1) continue;
      this.toasts.splice(i, 1); g.fx.burst(hot ? 'fire' : 'crumb', q.to, 0.7);
      if (!this.host) continue;
      if (b.alive) this.hurt(b, 26 * this.grow, null, 'turret', { raw: true });
      if (hot) { this.blast(q.to.x, q.to.y - 0.6, q.to.z, 2.6, 16 * this.grow, null, 'turret', 6); for (const o of this.targets()) if (o.alive && flat(o.pos, q.to) < 2.6) o.burn(2.5, null, 'chili'); }
    }
  }

  // ---------------------------------------------------------------- what everyone sees and hears
  // Something happens: here, and (online) in everyone's game.
  event(kind, ...d) { const g = this.game; if (g.online && !this.applying) g.net.event('ke', g.round.id, kind, ...d.map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))); this._on(kind, d); }
  // (inside something another game told us) What follows is our own doing, so the others hear of it.
  own(fn) { const was = this.applying; this.applying = false; try { fn(); } finally { this.applying = was; } }
  _on(kind, d) {
    const g = this.game, S = this.swarm, F = this.field, b = S.byId.get(d[0]) || null, me = g.player;
    switch (kind) {
      case 'wave': this._wave(d); break;
      case 'doors': this.doorsAt = g.time; this.doorsNow = d.map((i) => F.doors[i]).filter(Boolean); for (const o of this.doorsNow) for (let k = 0; k < 3; k++) g.fx.burst('dust', _v.set(o.x + rand(-1.5, 1.5), o.y + 0.1, o.z + rand(-1.5, 1.5)), 0.8); g.sfx.play('skitter', this.doorsNow[0] ? _v.set(this.doorsNow[0].x, this.doorsNow[0].y, this.doorsNow[0].z) : null, 0.9); break;
      case 'clear': this._clear(d[0], d[1], d[2]); break;
      case 'boss': this.phase = 'boss'; this.mouse = this.big[d[0]] || this.big.mouse; break;
      case 'cards': if (!this.host) this.t = CAKE.pick; this.perks.dealt(); break;
      case 'cardsoff': this.perks.closed(); break;
      case 'party': this.party(); break;
      case 'slices': { let n = d[0]; for (const s of this.slices) if (s.state === 'lost' && n-- > 0) { s.pos.set(this.pos.x, this.pos.y + 9, this.pos.z); this._slice(s, 'fly'); } break; }
      // ---- the bugs
      case 'gold': this.goldId = d[0]; if (me) { g.hud.call('A GOLDEN BUG!', '#ffd447', 2, 1.2); g.sfx.play('ting', null, 0.7); } break;
      case 'champ': if (me) { g.hud.call('A CHAMPION! IT HAS A PRESENT', '#ffd447', 3, 1.6); g.sfx.play('growl', null, 0.6); } break;
      case 'left': if (b) b.alive = false; break;
      case 'spit': S.addSpit(d[1], d[2], d[3], d[4], d[5], d[6], b); break;
      case 'lock': if (b) { b.goal.set(d[1], d[2], d[3]); if (!this.host) b._to('lock'); g.sfx.play('buzz', b.pos, 1); } break;
      case 'wasp': if (b) { if (!this.host) b._to('dive'); g.sfx.play('whizz', b.pos, 1.2); } break;
      case 'curl': case 'roll': if (b) { if (!this.host) b._to(kind); g.sfx.play(kind, b.pos, 0.9); } break;
      case 'flop': if (b) { if (!this.host) { b._to('walk'); b.trippedUntil = g.time + 2; } g.sfx.play('flop', b.pos, 1); g.fx.burst('dust', b.pos, 0.7); } break;
      case 'heal': if (b) { // the nurse: everyone near her feels better
        g.sfx.play('heal', b.pos, 0.8); this.rings.push({ x: b.pos.x, y: b.pos.y + 0.12, z: b.pos.z, t: 0, r: HEAL_R, heal: true }); if (this.rings.length > 6) this.rings.shift();
        for (const o of S.list) if (o.alive && o !== b && o.hp < o.maxHp && flat(o.pos, b.pos) < HEAL_R) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp * b.K.heals); g.fx.spray('blobs', o.center(_v), 3, { speed: 1, up: 3, colors: HEARTS, size: 0.13, life: 0.7, grav: -0.05 }); }
      } break;
      case 'egg': g.fx.burst('dust', _v.set(d[0], d[1] + 0.1, d[2]), 0.6); break;
      case 'hatch': if (b) b.alive = false; _v.set(d[1], d[2] + 0.8, d[3]); g.fx.spray('chunks', _v, 14, { speed: 5, up: 7, colors: SHELL, size: 0.2, life: 0.9 }); g.sfx.play('hatch', _v, 1); break;
      case 'pop': { if (b) b.alive = false; S.popcorn(d[1], d[2], d[3]); g.fx.shake(0.12); this._near(d[1], d[2], d[3], 4, 14, 'Popcorn bug'); break; }
      case 'bump': _v.set((d[0] + this.pos.x) / 2, this.pos.y + STAND_H + 1, (d[2] + this.pos.z) / 2); this._crumbs(_v, 18); g.sfx.play('slam', _v, 0.9); g.fx.shake(0.15); for (const s of this.slices) s.wob = 1; break;
      case 'shock': if (b) { // (Cake Alarm)
        _w.set(this.pos.x, this.pos.y + STAND_H + CAKE_H + 1, this.pos.z); this.perks.things.bolt(_w, b.center(new THREE.Vector3()), 0.3); g.sfx.play('zap', b.pos, 1.2); g.fx.star(b.center(_v), GOLD[0], 1.8);
        if (this.host) { b.applyHardCC('stunned', 2); this.hurt(b, 60 * this.grow, null, 'zap', { raw: true, through: true }); }
      } break;
      // ---- the Titans and what they've got
      case 'free': this._freed(this.who(d[0]), this.who(d[1])); break;
      case 'spare': { const a = this.who(d[0]); if (!a) break; g.sfx.play('spare', a.pos, 1); g.fx.burst('juice', a.center(_v), 1.6); g.fx.star(a.center(_v), HEARTS[0], 2.4); if (a === me) g.hud.call('SPARE LIFE!', '#ff9fb4', 5, 1.4); if (g.authFor(a)) this.blast(a.pos.x, a.pos.y, a.pos.z, 6.5, 45 * this.grow, a, 'jelly', 12); break; }
      case 'bub': { const a = this.who(d[0]); if (a) this.perks.things.popped(a); break; }
      case 'toast': { const t = b || (this.mouse.bug?.id === d[0] ? this.mouse.bug : null); if (t) { const from = this._toaster(this.toasts.length % Math.max(1, this.toasters), V()); this.toasts.push({ b: t, from, to: t.center(V()), p: from.clone(), t: 0, dur: 0.22 + from.distanceTo(t.pos) * 0.018, up: 1.2 + from.distanceTo(t.pos) * 0.06 }); this.popT = 0; g.sfx.play('toast', this.pos, 0.6); } break; }
      case 'flick': this.perks.things.flick(b); break;
      case 'meat': this.perks.things.fall(d[0], d[1], d[2], null, 4.8, 62 * this.grow); break;
      case 'treat': this.treats.lies(...d); break;
      case 'took': this.treats.took(d[0], this.who(d[1])); break;
      default: this.mouse.on(kind, d);
    }
  }
  // Whoever stands near something that goes off.
  _near(x, y, z, r, dmg, name) { const g = this.game; for (const a of g.actors) if (g.authFor(a) && this.canHit(a) && Math.hypot(a.pos.x - x, a.pos.z - z) < r && Math.abs(a.pos.y - y) < 3) this.own(() => this.sting(a, dmg, { pos: new THREE.Vector3(x, y, z), name, isBug: true, color: '#ffd84a' }, 9)); }
  // Party Time.
  party() {
    const g = this.game;
    this.frenzyT = this.frenzyMax = CAKE.frenzyFor + 3 * (this.team.party || 0);
    g.sfx.play('party', null, 0.9); g.fx.shake(0.2);
    if (g.player) { g.feel.event('party', { title: 'PARTY TIME!', sub: 'Bigger food, twice as much of it, twice as fast', dur: 2.4 }); g.hud.ultFlash?.('#ff9be0'); g.fovKick = clamp((g.fovKick || 0) + 9, -14, 22); }
    for (const a of g.actors) if (a.alive && g.authFor(a) && !a.jelly) { a.stamina = 100; a.recoverUntil = Math.min(a.recoverUntil, g.time + 0.1); }
    if (this.team.cool) this.freezeAll(3.5);
  }
  // A wave is done: everyone's freed, healed, paid.
  _clear(n, lost = 0, back = 0) {
    const g = this.game, boss = isBoss(n); this.phase = 'clear'; if (boss) this.beaten++;
    for (const a of g.actors) { if (g.authFor(a) && a.alive) { if (a.jelly) { this._loosen(a); a.squash = 1; g.fx.burst('jelly', a.center(_v), 2); } a.snack?.(a.maxHp); } }
    g.sfx.play(boss ? 'win' : 'fanfare', null, 0.8); this.swarm.spits.length = 0;
    for (let k = 0; k < (boss ? 10 : 5); k++) g.fx.spray('chunks', _v.set(this.pos.x + rand(-4, 4), this.pos.y + rand(4, 7), this.pos.z + rand(-4, 4)), 14, { speed: 9, up: 11, colors: RAINBOW, size: 0.16, life: 2, grav: 0.5, drag: 1.2 });
    if (!g.player) return;
    const whole = lost <= 0, coins = 8 + 3 * Math.min(n, 15) + (whole ? 8 : 0) + (boss ? 40 : 0) + 8 * (g.player.perks?.tips || 0), spin = (whole || boss) && this.perks.earn(1), title = TITLES.find(([k]) => k === n)?.[1];
    this._earn(coins);
    const bits = [back ? `${back} slice${back === 1 ? '' : 's'} back` : whole ? '' : `${this.left()} of ${SLICES} slices left`, spin ? '+1 Shuffle' : '', `+${coins} coins`].filter(Boolean).join(' · ');
    g.feel.event('clear', { title: title ? `You're a ${title} now!` : boss ? `${this.W.name} is beaten!` : whole ? 'Not a crumb missing!' : 'Wave cleared!', sub: bits, dur: boss ? 3.4 : 2.6 });
  }

  // ---------------------------------------------------------------- my pointers, my meter
  _mine(dt, now) {
    const g = this.game, P = g.player; if (!P) return;
    this._hud(g.state === 'play' || g.state === 'drop');
    if (g.state !== 'play') { this._marks(null); return; }
    if (this.recordAt && now > this.recordAt) { this.recordAt = 0; g.hud.call(`NEW RECORD! WAVE ${this.wave}`, '#ffd447', 6, 2.4); g.sfx.play('record', null, 0.9); g.hud.ultFlash?.('#ffd447'); }
    const M = {}; let n = 0;
    // slices on the move: the nearest to being lost first
    const S = this.slices.filter((s) => s.state === 'carried' || s.state === 'loose').sort((a, b) => flat(b.pos, this.pos) - flat(a.pos, this.pos));
    for (const s of S.slice(0, 3)) { const m = ((this.sliceM ||= [])[n] ||= { icon: ICON.slice, up: 2.2, near: 3 }); m.pos = s.pos; m.color = s.state === 'loose' ? '#8dffb0' : '#ff5a6e'; m.label = s.state === 'loose' ? 'Touch it' : 'Thief!'; m.pulse = s.state === 'carried'; M[`cs${n++}`] = m; }
    n = 0; for (const a of g.actors) if (a !== P && a.jelly && a.alive && n < 2) { const m = ((this.jellyM ||= [])[n] ||= { icon: ICON.jelly, color: '#7fd0ff', label: 'Free them', pulse: true, up: 3, near: 3 }); m.pos = a.pos; M[`cj${n++}`] = m; }
    if (this.doorsNow && now - this.doorsAt < 3.4) this.doorsNow.slice(0, 4).forEach((o, i) => { const m = ((this.doorM ||= [])[i] ||= { icon: ICON.bugs, color: '#ffb35a', label: '', up: 1.6, near: 2, pos: V() }); m.pos.set(o.x, o.y, o.z); M[`cd${i}`] = m; });
    const gb = this.goldId && this.swarm.byId.get(this.goldId); if (gb?.alive) { const m = (this.goldM ||= { icon: '', color: '#ffd447', label: 'Coins', up: 2.4, near: 2 }); m.icon ||= g.hud.icons?.coin || ICON.bugs; m.pos = gb.pos; M.cg = m; }
    const ch = this.swarm.list.find((b) => b.champ && b.alive && b.state !== 'climb'); if (ch) { const m = (this.champM ||= { icon: TREATS.gift.icon, color: '#ffd447', label: 'Champion', up: 3.6, near: 5 }); m.pos = ch.pos; M.cc = m; }
    this.treats.marks(M);
    this.mouse.marks(M, ICON.mouse);
    this._marks(M);
  }
  _marks(M) { const f = this.game.feel; this.shown ||= new Set(); for (const id of this.shown) if (!M?.[id]) { f?.marker(id, null); this.shown.delete(id); } if (M) for (const id in M) { f.marker(id, M[id]); this.shown.add(id); } }
  // The strip under the pill: the slices one by one, the party meter, the boss's health.
  _hud(on) {
    if (!on) { if (this.el) this.el.hidden = true; document.getElementById('hud')?.classList.remove('fx-cake', 'fx-boss'); return; }
    if (!this.el) {
      const el = this.el = document.createElement('div'); el.className = 'cakebar'; el.style.setProperty('--slice', `url("${ICON.slice}")`); el.innerHTML = `<div class="cb-boss" hidden><b></b><i><u></u></i></div><div class="cb-row">${'<s></s>'.repeat(SLICES)}</div><div class="cb-party" title="Party Time: fill it together"><u></u></div>`;
      document.getElementById('hud').append(el); this.pips = [...el.querySelectorAll('s')]; this.partyEl = el.querySelector('.cb-party'); this.bossEl = el.querySelector('.cb-boss'); this.elSig = ''; el.hidden = true;
    }
    if (this.el.hidden) { this.el.hidden = false; document.getElementById('hud').classList.add('fx-cake'); }
    const sig = this.slices.map((s) => ({ home: 'h', fly: 'h', carried: 'c', loose: 'l', lost: 'x' }[s.state])).sort((a, b) => 'hlcx'.indexOf(a) - 'hlcx'.indexOf(b)).join('');
    if (sig !== this.elSig) { this.elSig = sig; this.pips.forEach((p, i) => { p.className = { h: '', l: 'l', c: 'c', x: 'x' }[sig[i]]; }); }
    const m = this.frenzyT > 0 ? this.frenzyT / this.frenzyMax : this.meter, w = Math.round(m * 100);
    if (w !== this.elW) { this.elW = w; this.partyEl.firstChild.style.transform = `scaleX(${w / 100})`; } const fr = this.frenzyT > 0; if (fr !== this.elF) { this.elF = fr; this.partyEl.classList.toggle('on', fr); }
    this.mouse.bar(this.bossEl);
  }

  // ---------------------------------------------------------------- the end
  // (the host's game, or mine alone) No cake left.
  finish() {
    const g = this.game; if (g.state === 'over' || this.result) return;
    this.settle();
    if (g.online) { g._roundOver(); return; }
    this.arena.over = true; g.state = 'over'; g.endAt = g.time;
    this.announce();
  }
  // What it came to: how far the crew got, and who did what best.
  settle() {
    const w = Math.max(1, this.wave); let n = 0; for (const a of this.crewNow()) n += this.stats(a).splats;
    this.result = { wave: w, title: titleFor(w - 1), record: this.record, before: this.best, won: this.record || this.beaten > 0, bosses: this.beaten, splats: n, crew: this.size(), late: this.late(), time: Math.round(this.playT), coins: this.coins, awards: this._awards() };
    return this.result;
  }
  announce() {
    const g = this.game, R = this.result, P = g.player; if (!R) return;
    const order = [...this.crewNow()].sort((a, b) => this.stats(b).splats - this.stats(a).splats); order.forEach((a, i) => { a.placement = i + 1; });
    for (const a of g.actors) this._loosen(a);
    this._marks(null); if (this.perks.open) this.perks.closed(); g.highlights.stopRecording();
    for (const b of this.swarm.list) b.goal.copy(this.pos);
    g.sfx.play(R.won ? 'win' : 'lose', null, 0.8);
    const text = R.record ? `Your best yet: wave ${R.wave}!` : `You reached wave ${R.wave}.${R.before > R.wave ? ` Your best is wave ${R.before}.` : ''}`;
    if (P) g.hud.banner(R.record ? 'New record!' : 'The cake is gone', g.online && !P.alive ? `The crew reached wave ${R.wave}` : text, 4, R.won ? 'win' : 'lose');
    if (g.online) { g.onMatchEvent?.('roundOver', { won: R.won, placement: R.won ? 1 : P?.placement || 2, winner: R.won ? P || order[0] : null, team: null, draw: false, text, cake: R }); return; } // (1.6.1)
    g.onMatchEvent?.('over', { winner: R.won ? P || order[0] : null, team: null, won: R.won, text, cake: R });
  }
  // One for each: what they were best at.
  _awards() {
    const g = this.game, s = (n) => (n === 1 ? '' : 's'), ICO = { frees: '🤝', saves: '🍰', boss: '👊', stomps: '👟', treats: '🎁', chain: '🔥', splats: '🐞' }, L = [['frees', 'Best friend', (n) => `freed ${n} time${s(n)}`], ['saves', 'Slice saver', (n) => `${n} slice${s(n)} saved`], ['boss', 'Boss buster', (n) => `${Math.round(n)} damage to the big ones`], ['stomps', 'Bouncer', (n) => `${n} bug${s(n)} jumped on`], ['treats', 'Treat hunter', (n) => `${n} treat${s(n)} picked up`], ['chain', 'On a roll', (n) => `${n} splats in a row`], ['splats', 'Bug basher', (n) => `${n} splat${s(n)}`]];
    const A = this.crewNow(), out = new Map(), left = [...A];
    for (const [k, title, say] of L) { let best = null; for (const a of left) if (this.stats(a)[k] >= (k === 'chain' ? 3 : 1) && (!best || this.stats(a)[k] > this.stats(best)[k])) best = a; if (!best || (k !== 'splats' && k !== 'chain' && A.some((o) => o !== best && this.stats(o)[k] >= this.stats(best)[k]))) continue; out.set(best, { icon: ICO[k], title, say: say(this.stats(best)[k]) }); left.splice(left.indexOf(best), 1); if (!left.length) break; }
    for (const a of left) out.set(a, { icon: '🧁', title: 'Crew member', say: `${this.stats(a).splats} splat${s(this.stats(a).splats)}` });
    return out;
  }

  // ---------------------------------------------------------------- how it looks
  _show(on) {
    const g = this.game;
    if (on && !this.stand) {
      this.stand = makeStand(); this.flame = this.stand.userData.flame;
      const M = this.mesh = new THREE.InstancedMesh(sliceGeometry(), cakeMaterial(), SLICES); M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); M.castShadow = true; M.receiveShadow = true; M.frustumCulled = false;
      const c = this.candyMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.055, 0.15, 2, 5), new THREE.MeshBasicMaterial({ toneMapped: false }), 110); c.instanceMatrix.setUsage(THREE.DynamicDrawUsage); c.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(330), 3); c.frustumCulled = false; c.count = 0; c.visible = false;
      const t = this.toastMesh = new THREE.InstancedMesh(toastGeometry(), cakeMaterial(), 8); t.instanceMatrix.setUsage(THREE.DynamicDrawUsage); t.frustumCulled = false; t.count = 0; t.visible = false;
      this.boxes = [];
      // rings on the counter: under what's to be picked up, where a meatball will land; and the ones that spread out
      const flatMat = (opacity) => new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false });
      this.glow = new THREE.InstancedMesh(new THREE.RingGeometry(1.0, 1.35, 36).rotateX(-Math.PI / 2), flatMat(0.8), SIGNS); this.ripple = new THREE.InstancedMesh(new THREE.RingGeometry(0.88, 1, 48).rotateX(-Math.PI / 2), flatMat(0.6), 6);
      for (const m of [this.glow, this.ripple]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3); m.frustumCulled = false; m.count = 0; m.visible = false; m.renderOrder = 4; }
      this.props = new Props(g.scene);
    }
    if (!this.stand) return;
    for (const o of [this.stand, this.mesh, this.candyMesh, this.toastMesh, this.glow, this.ripple]) { if (on && !o.parent) g.scene.add(o); else if (!on) o.removeFromParent(); }
    this.props.clear();
    if (!on) { for (const b of this.boxes) b.removeFromParent(); return; }
    this.stand.position.copy(this.pos); this.stand.traverse((o) => { o.userData.noStain = true; });
    this.toastMesh.count = this.candyMesh.count = 0;
    if (g.world) g.world.shadowDirty = true;
  }
  _toaster(i, out) { const n = Math.max(1, this.toasters), a = (i / n) * 6.283 + 0.6; return out.set(this.pos.x + Math.sin(a) * (n > 1 ? 1.2 : 0.95), this.pos.y + STAND_H + CAKE_H + 0.85, this.pos.z + Math.cos(a) * (n > 1 ? 1.2 : 0.95)); }
  _toastersShow() {
    while (this.boxes.length < this.toasters) { const m = makeToaster(); this.boxes.push(m); }
    this.boxes.forEach((m, i) => { if (i < this.toasters) { this._toaster(i, m.position); m.position.y -= 0.8; if (!m.parent) this.game.scene.add(m); } else m.removeFromParent(); });
  }
  // Every frame.
  draw(dt) {
    if (!this.on || !this.stand) return;
    const g = this.game, now = g.time, M = this.mesh, low = this.left() === 0; this.gl = 0;
    this.swarm.draw(); this.mouse.draw(dt);
    for (const s of this.slices) {
      const i = s.i;
      if (s.state === 'lost') { M.setMatrixAt(i, _zero); continue; }
      const a = turn(i); let k = 1;
      if (s.state === 'home') { const w = s.wob * Math.sin(s.wob * 16) * 0.12; _o.position.set(this.pos.x, this.pos.y + STAND_H + Math.max(0, w) * 0.6, this.pos.z); _o.rotation.set(0, a, 0); _o.scale.set(1 + w * 0.4, 1 + w, 1 + w * 0.4); _o.updateMatrix(); M.setMatrixAt(i, _o.matrix); continue; }
      if (s.state === 'carried') { const u = clamp(s.t / 0.25, 0, 1); k = 0.62; _v.copy(s.pos); if (u < 1) _v.lerp(this._home(i, _w), 1 - u); _v.y += Math.sin(now * 9 + i) * 0.06; this._sliceAt(i, _v, s.yaw + Math.sin(now * 7 + i) * 0.1, k, Math.sin(now * 8 + i) * 0.09); }
      else if (s.state === 'loose') { const u = clamp(s.t / 0.35, 0, 1), y = s.from.y + (s.pos.y + 0.12 - s.from.y) * u * u + (u >= 1 ? 0.18 + Math.sin(now * 3 + i) * 0.12 : 0); k = 0.72; this._sliceAt(i, _v.set(s.pos.x, y, s.pos.z), now * 1.3 + i, k, 0); this.sign(s.pos.x, s.pos.y, s.pos.z, 1 + 0.12 * Math.sin(now * 6 + i), 'slice'); }
      else { const D = CAKE.home + flat(s.from, this.pos) * 0.012, u = clamp(s.t / D, 0, 1); this._flyAt(s, _v); this._sliceAt(i, _v, a + (1 - u) * 9, 0.72 + 0.28 * u, 0, u); }
    }
    M.instanceMatrix.needsUpdate = true;
    this.perks.things.draw(dt, this.props); this.treats.draw(dt, this.props); this.props.flush();
    const gl = this.gl; this.glow.count = gl; this.glow.visible = gl > 0; if (gl) { sendFirst(this.glow.instanceMatrix, gl); sendFirst(this.glow.instanceColor, gl); }
    let rn = 0; for (let i = this.rings.length - 1; i >= 0; i--) { const R = this.rings[i], T = R.heal ? 0.6 : 0.34; R.t += dt; if (R.t > T) { this.rings.splice(i, 1); continue; } const r = R.r * (0.25 + 0.75 * Math.sqrt(R.t / T)), c = R.heal ? HEARTS[1] : GOLD[1]; this.ripple.setMatrixAt(rn, _m.makeScale(r, 1, r).setPosition(R.x, R.y, R.z)); this.ripple.instanceColor.setXYZ(rn++, c.r, c.g, c.b); } this.ripple.count = rn; this.ripple.visible = rn > 0; if (rn) { sendFirst(this.ripple.instanceMatrix, rn); sendFirst(this.ripple.instanceColor, rn); }
    this.flame.visible = !low; if (!low) { const f = 1 + 0.12 * Math.sin(now * 17) + 0.08 * Math.sin(now * 29), p = (this.frenzyT > 0 ? 1.7 : 1) * (1 + 0.45 * (this.team.candle || 0)); this.flame.scale.set(p * (1.05 - 0.05 * f), p * f, p * (1.05 - 0.05 * f)); this.flame.rotation.z = Math.sin(now * 5) * 0.06; }
    const C = this.candyMesh, n = this.candy.length; for (let i = 0; i < n; i++) { const q = this.candy[i], c = RAINBOW[q.c]; _o.position.set(q.x, q.y, q.z); _o.rotation.set(q.s, q.s * 1.3, 0.5); _o.scale.setScalar(1.15); _o.updateMatrix(); C.setMatrixAt(i, _o.matrix); C.instanceColor.setXYZ(i, c.r, c.g, c.b); }
    C.count = n; C.visible = n > 0; if (n) { sendFirst(C.instanceMatrix, n); sendFirst(C.instanceColor, n); }
    const T = this.toastMesh, nt = Math.min(8, this.toasts.length); for (let i = 0; i < nt; i++) { const q = this.toasts[i]; _o.position.copy(q.p); _o.rotation.set(q.t * 14, q.t * 5, 0); _o.scale.setScalar(1.1); _o.updateMatrix(); T.setMatrixAt(i, _o.matrix); } T.count = nt; T.visible = nt > 0; if (nt) sendFirst(T.instanceMatrix, nt);
    this.popT = (this.popT ?? 1) + dt; this.boxes.forEach((m) => { const k = Math.max(0, 1 - this.popT * 5); m.scale.set(1.15 + 0.12 * k, 1.15 - 0.2 * k, 1.15 + 0.12 * k); });
    // those in jelly
    for (const a of g.actors) {
      const J = a.jelly; if (!J) continue;
      if (!J.mesh) { J.mesh = makeJelly(a.color); g.scene.add(J.mesh); J.t = 0; }
      J.t += dt; const w = Math.sin(now * 5) * 0.03 + J.wob * Math.sin(now * 26) * 0.1, u = Math.min(1, J.t * 5), p = J.free / CAKE.free;
      J.mesh.position.copy(a.pos); J.mesh.scale.set(u * (1 - w), u * (1 + w), u * (1 - w)); J.mesh.rotation.y = a.yaw; J.mesh.userData.body.material.opacity = 0.62 - 0.3 * p;
    }
  }
  _sliceAt(i, p, yaw, k, tilt, up = 0) { _o.position.set(p.x - Math.sin(yaw) * MID * k * (1 - up), p.y - 1 * k * up, p.z - Math.cos(yaw) * MID * k * (1 - up)); if (up) _o.position.lerp(_w.set(this.pos.x, this.pos.y + STAND_H, this.pos.z), up ** 4); _o.rotation.set(0, yaw, tilt, 'YXZ'); _o.scale.setScalar(k); _o.updateMatrix(); this.mesh.setMatrixAt(i, _o.matrix); }

  // A ring on the counter.
  sign(x, y, z, r, kind) { const i = this.gl; if (i >= SIGNS) return; this.gl++; const c = SIGN[kind] || SIGN.treat; this.glow.setMatrixAt(i, _m.makeScale(r, 1, r).setPosition(x, y + 0.07, z)); this.glow.instanceColor.setXYZ(i, c.r, c.g, c.b); }

  // ---------------------------------------------------------------- the crew's bots
  think(brain) { crewThink(this, brain); }
}
