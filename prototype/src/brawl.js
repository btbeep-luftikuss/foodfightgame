// Last Crumb (1.7): a battle for 2 to 4, everyone for themselves, in rounds on the counter.
//
//  - (2.0) Every round on another small map (src/crumb), off whose edge you can fall, each with a gimmick of its own.
//  - (2.0) Food lies on the map and comes back, as in Classic, each map with its own. In the first round everyone starts
//    with the same two; what you hold at the end of a round, food and utensil, you have in the next.
//  - The Soap Tide stands round the table and only closes in after three and a half minutes (2.2; it was 11 seconds).
//  - The last one standing takes the crumb. As many crumbs as the room chose (3 to 15) take the match.
//  - Everyone who lost a round picks an upgrade (brawl-perks.js); the further behind, the better the cards.
//
// Online the host's game runs the rounds and says so in 'kc' (net.js): which round, which part of it, for how long, who is in
// with how many crumbs and which upgrades, on which map. Everyone's game puts its own Titan in its place, and it decides what
// hits it. What sets a map's gimmick off goes to the host's game, which says when it happened ('kg').
import * as THREE from 'three';
import { clamp, lerp, rand, groundHeight, withSeed } from './core.js';
import { FOODS, pickupAmmo } from './foods.js';
import { Utensils, UTENSIL_BY_ID, UTENSILS } from './utensils.js';
import { Field } from './bug-field.js';
import { BotBrain } from './bots.js';
import { randomSkinId } from './skins.js';
import { BrawlPerks, BRAWL_PERKS } from './brawl-perks.js';
import { MAPS } from './world.js';
import { standAt, BIG, WAIT, CLOSE, STAND, LAST } from './crumb/base.js';
import { mapSet, cleanPoints } from './crumb/list.js';

const PLACE = { kitchen: [-2, -2], backyard: [0, 0], restaurant: [-4, 3], test: [0, 0] };
const T_SET = 3, T_NEW = 4.6, T_WON = 2.8, T_CARDS = 14; // (T_NEW: with a new map to look at first)
const SMALL = 4.5; // (m; in crumb/base.js, in s: the ring waits, closes, stands small, goes)
const END = WAIT + CLOSE + STAND + LAST, LATE = WAIT + CLOSE + STAND;
const COMMON = { tomato: 16, banana: 14, carrot: 12, blueberry: 10, soda: 9, jelly: 8, grapes: 7, ice: 6, cheese: 5, cucumber: 4, cookie: 3, chili: 3, pineapple: 2, watermelon: 1 }; // (2.0: how often, on the big maps)
const EASY = ['tomato', 'banana', 'carrot', 'blueberry', 'soda', 'jelly', 'grapes', 'ice']; // what a match may start with
const PHASES = ['drop', 'set', 'fight', 'won', 'cards', 'done'];
const FOOD_SETS = ['tomato', 'banana', 'ice', 'soda', 'grapes', 'blueberry', 'chili', 'cookie', 'watermelon', 'pineapple', 'jelly', 'cucumber', 'carrot', 'cheese'].filter((id) => FOODS[id]);
const TOYS = (UTENSILS || []).map((u) => u.id).filter((id) => !UTENSIL_BY_ID[id].legendary && id !== 'ladle');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const _c = new THREE.Vector3(), _v = new THREE.Vector3();
const num = (v, lo, hi, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d);

export class Brawl {
  constructor(arena) {
    this.arena = arena; this.game = arena.game; this.team = {}; this.W = {}; this.frenzyT = 0; this.el = null; this.field = null; this.built = null;
    this.roster = []; this.perks = new BrawlPerks(this); this.reset();
  }
  reset() {
    this.saved = null; this.on = false; this.phase = 'drop'; this.bout = 1; this.t = 0; this.roster = []; this.foods = []; this.winner = null; this.champion = null; this.soloAt = 0; this.crossN = 0; this.last = ''; this.sig = ''; this.asked = 0; this.result = null; this.fast = false; this.goal = 3; this.maps = []; this.bag = []; this.map = ''; this.len = T_SET; this.swapAt = 0; this.endT = 0; this.askedAt = 0; this.boxAt = null;
    this.curtain?.remove(); this.curtain = null; document.body.classList.remove('mapcard'); if (this.ownSpots) { this.ownSpots = false; const W = this.game.world; if (W) this.game.items.setSpawners(W.spawnPoints, W.small?.food); }
    this.line?.removeFromParent();
    this.perks.reset(); this._hud(false); document.documentElement.classList.remove('crumbset');
  }
  get host() { const g = this.game; return !g.online || !!g.net?.isHost; }
  get wave() { return this.bout; } // (perks.js asks)
  cardsFor() { return T_CARDS; }
  left() { return 10; } lost() { return 0; } stats() { return { splats: 0 }; }

  // ---------------------------------------------------------------- who is in
  idOf(a) { const g = this.game; return !a ? '' : g.online ? (a === g.player ? g.net.myPeer : g.net._peerOf(a)) : `t${a.id}`; }
  actorOf(id) { const g = this.game; return !g.online ? g.actors.find((a) => `t${a.id}` === id) || null : id === g.net.myPeer ? g.player : g.net._actorOf(id) || null; }
  entry(a) { const id = this.idOf(a); return this.roster.find((e) => e.id === id) || null; }
  wins(a) { return this.entry(a)?.wins || 0; }
  behind(a) { return Math.max(0, ...this.roster.map((e) => e.wins)) - this.wins(a); }
  inIt() { return this.roster.map((e) => this.actorOf(e.id)).filter((a) => a && !a.left); }
  ranking() { return this.inIt().map((a) => ({ actor: a, score: this.wins(a), name: a.name, color: a.color })).sort((x, y) => (y.actor === this.champion) - (x.actor === this.champion) || y.score - x.score || y.actor.kills - x.actor.kills); }

  // A match begins (every game; before anyone is put in place). The world that's up is the first round's map.
  begin() {
    this.reset(); this.on = true; this.match = (this.match | 0) + 1;
    const g = this.game, rs = g.online ? g.net.roomSettings() : { cmap: g.crumbMap, pts: g.crumbPoints };
    this.goal = cleanPoints(rs.pts); this.maps = mapSet(rs.cmap); this.map = g.world.mapId; this.bag = this.maps.filter((id) => id !== this.map).sort(() => Math.random() - 0.5);
    this._place(); this._deal();
    this._ring(0);
  }
  // The map that's up: where the ring stands, who can stand where, what lies about.
  _place() {
    const g = this.game, W = g.world, S = W.small, [x, z] = S ? S.soap : PLACE[W.mapId] || PLACE.kitchen;
    this.cx = x; this.cz = z; this.built = W;
    if (S) { this.field = null; this.top = 0; this.keys = S.ring; W.gim.begin(this.bout, this.roster.length || g.actors.length); return; }
    this.keys = null; if (this.field?.of !== W) { this.field = new Field(W, x, z, 1); this.field.of = W; } this.top = this.field.top;
    const pts = [], rules = [], F = this.field; // (the big maps: food all over the ring, the same in every game of the room)
    withSeed(`crumb:${W.mapId}`, () => {
      for (let k = 0; k < 900 && pts.length < 19; k++) {
        const a = Math.random() * 6.283, r = 3 + Math.sqrt(Math.random()) * 36, c = F.cell(x + Math.sin(a) * r, z + Math.cos(a) * r);
        if (!F.ok(c) || F.cost[c] >= 1.5 || Math.abs(F.h[c] - F.top) > 1.5) continue; const p = new THREE.Vector3(F.x(c), F.h[c], F.z(c));
        if (pts.some((q) => q.distanceTo(p) < 7)) continue; pts.push(p); rules.push(pts.length === 1 || pts.length === 6 || pts.length === 17 ? { tier: 'utensil', refill: 22 } : pts.length === 3 ? { tier: 'heal', refill: 22 } : { refill: 10 });
      }
    });
    this.ownSpots = true; g.items.setSpawners(pts, rules);
  }
  // (online) The first round's: the host's game draws one; the others take it from the host's word, or wait on a small one till they hear.
  firstMap(word) {
    const L = mapSet(word), g = this.game, k = g.net?.hostCrumb; if (!g.net || g.net.isHost) return L[(Math.random() * L.length) | 0];
    return k && MAPS[k] ? k : L.includes(g.world.mapId) ? g.world.mapId : L[0];
  }
  // The next round's map: each of them once before one comes again.
  _nextMap() {
    if (this.maps.length < 2) return this.maps[0] || this.map;
    if (!this.bag.length) { this.bag = [...this.maps].sort(() => Math.random() - 0.5); if (this.bag.at(-1) === this.map) this.bag.unshift(this.bag.pop()); } // (never the same twice running)
    return this.bag.pop();
  }
  // How far into the round's fight it is (below 0: not yet; it runs on while the winner is shown and the cards are picked): the clock of the map's gimmick.
  clock() { return this.phase === 'fight' ? this.t : this.phase === 'set' ? this.t - this.len : this.phase === 'drop' ? -1 : this.endT + this.t; }
  // (offline, and the host online) Who plays: put down once they're there.
  seatAll() {
    const g = this.game; if (!this.host) return;
    if (!g.online) this.roster = g.actors.map((a) => ({ id: this.idOf(a), wins: 0 }));
    else {
      this._fill();
      for (const a of this.inIt()) if (a.isBot && !a.isRemote && !a.alive) { g._dropIn(a, null, this.seatOf(a)); this.kit(a); g.brains.set(a, new BotBrain(a, g)); }
    }
    for (const a of this.inIt()) if (!a.perks) this.perks.enter(a);
  }
  // (the host's game) Somebody wants to play and there's room.
  _asking() { const R = this.roster, N = this.game.net, has = (id) => R.some((e) => e.id === id); return R.filter((e) => !e.id.includes('|b')).length < 4 && ((N.ready && !has(N.myPeer)) || [...N.proxies].some(([id, pr]) => pr.ready && !has(id))); }
  // (the host's game) Everyone who's there and wants to play, up to four; bots up to the size the room chose.
  _fill() {
    const g = this.game, net = g.net, rs = net.roomSettings(), me = net.myPeer || '', R = this.roster;
    for (let i = R.length - 1; i >= 0; i--) { const e = R[i], a = this.actorOf(e.id), pr = net.proxies.get(e.id); if (!a || (e.id === me ? !net.ready : pr ? !pr.ready : !g.actors.includes(a))) R.splice(i, 1); }
    const isBot = (e) => e.id.includes('|b'), people = [me, ...net.proxies.keys()].sort(), turn = (id) => (people.indexOf(id) + Math.max(0, g.round.id)) % people.length;
    const want = people.filter((id) => (id === me ? net.ready : net.proxies.get(id)?.ready) && !R.some((e) => e.id === id)).sort((p, q) => turn(p) - turn(q));
    const least = Math.min(99, ...this.inIt().map((a) => this.perks.count(a)));
    const fresh = (a) => { this.perks.enter(a); a.kills = 0; if (this.bout > 1 && least < 99) this.perks.catchUp(a, least); };
    for (const id of want) { if (R.filter((e) => !isBot(e)).length >= 4) break; const a = this.actorOf(id); if (!a) continue; R.push({ id, wins: 0 }); fresh(a); }
    const size = rs.bots === 'off' ? Math.max(2, R.filter((e) => !isBot(e)).length) : clamp(Math.max(rs.team | 0 || 2, R.filter((e) => !isBot(e)).length), 2, 4);
    while (R.length > size) { const i = R.findLastIndex(isBot); if (i < 0) break; const a = this.actorOf(R[i].id); R.splice(i, 1); if (a) { a.alive = false; a.respawnAt = 0; a.hide(); g.brains.delete(a); g.actors.splice(g.actors.indexOf(a), 1); } }
    while (R.length < size) {
      const a = g.botActors.slice(1).find((b) => !g.actors.includes(b)); if (!a) break;
      a.reset(); a.isBot = true; a.alive = false; a.hide(); a.applySkin(randomSkinId()); a.team = null; a.name = g.freeName();
      g.actors.push(a); R.push({ id: this.idOf(a), wins: 0 }); fresh(a);
    }
  }
  // What everyone starts with in the first round (and whoever comes in later): two foods the map has.
  _deal() {
    const W = this.weights(), L = EASY.filter((id) => W[id] && FOODS[id]).sort(() => Math.random() - 0.5); this.foods = (L.length > 1 ? L : ['tomato', 'banana']).slice(0, 2);
  }
  weights() { return this.game.world.small?.weights || COMMON; }
  // (2.0) What food spot i holds this time: [food, how much] (items.js asks; online the same in every game of the room). Null: nothing (yet).
  spotFood(i, s, now = this.clock(), W = this.weights()) {
    const g = this.game, r = s.rule || {}, G = g.world.gim; if (r.tier === 'utensil') return null;
    if (this.host && ((r.from && now < r.from) || (G?.holds && !G.holds(r.id, now)))) return null; // (the host's game says when)
    if (r.tier === 'heal') return ['heal', 50];
    const roll = () => {
      const L = r.only || Object.keys(W); let k = Math.random() * L.reduce((t, id) => t + (r.only ? W[id] || 3 : W[id]), 0);
      const id = L.find((f) => (k -= r.only ? W[f] || 3 : W[f]) <= 0) || L[0]; return [id, pickupAmmo(id)];
    };
    return g.online ? withSeed(`${g.net.roomName}|${g.round.id}|c${this.bout}|${i}|${s.gen % 26}`, roll) : roll();
  }
  // (the host's game) The boxes with a utensil: always at the same places, back a while after they're opened.
  _boxes() {
    const g = this.game, now = g.time, U = g.utensils, tools = (g.world.small || g.world.prop?.small)?.tools || TOYS; this.boxAt ||= new Map();
    g.items.spawners.forEach((s, i) => {
      if (s.rule?.tier !== 'utensil') return; const there = U.boxes.some((b) => b.spot === i);
      if (there) { this.boxAt.set(i, 0); return; }
      const t = this.boxAt.get(i); if (t === 0) { this.boxAt.set(i, now + (s.rule.refill || 22)); return; } if (t && now < t) return;
      const had = U.boxes.length; U._deliver(true, null, { id: tools[(Math.random() * tools.length) | 0], pos: s.pos.clone() }); if (U.boxes.length > had) U.boxes.at(-1).spot = i;
    });
  }
  // Seat i of n: round the ring, facing the middle.
  seat(i, n) {
    const S = this.game.world.small; // (2.0: the small maps have their own places: for two across the table, for three or four round it; another one every round)
    if (S) { const L = n === 2 ? S.two : S.four, [x, z, y] = L[(i + this.bout) % L.length]; return new THREE.Vector3(x, y, z); }
    const F = this.field, a = i / Math.max(2, n) * 6.283 + 0.6 + this.bout * 1.1, r0 = this.size() * 0.66;
    for (let r = r0; r > 4; r -= 0.8) for (const o of [0, 0.2, -0.2, 0.4, -0.4]) { const c = F.cell(this.cx + Math.sin(a + o) * r, this.cz + Math.cos(a + o) * r); if (F.ok(c) && F.cost[c] < 1.5 && Math.abs(F.h[c] - F.top) < 1.5) return new THREE.Vector3(F.x(c), F.h[c], F.z(c)); }
    return new THREE.Vector3(this.cx + Math.sin(a) * 6, groundHeight(this.cx, this.cz, this.top + 2), this.cz + Math.cos(a) * 6);
  }
  seatOf(a) { const i = Math.max(0, this.roster.findIndex((e) => e.id === this.idOf(a))); return this.seat(i, this.roster.length || this.game.actors.length); }
  kit(a) { a.inv = [null, null, null, null, null]; a.sel = 0; for (const id of this.foods) a.give(id, pickupAmmo(id)); a.fed = this.match; a._refreshHeld(); }
  // (2.0) Into the next round with what you had; next to nothing left: two tomatoes, so that nobody starts with empty hands.
  _keep(a, K) {
    if (!K.had) { this.kit(a); return; }
    a.inv = K.inv; a.sel = K.sel; if (K.utensils) { a.utensils = K.utensils; a.uStates = [...K.utensils, null].map(() => Utensils.freshState()); a.uSel = K.uSel; a.uLast = K.uLast; a.utensil = K.utensils[K.uSel] || null; a.uState = a.uStates[K.uSel]; }
    const n = a.inv.reduce((t, s) => t + (s ? s.id === 'peel' ? 0 : s.id === 'blueberry' ? s.count / 25 : s.count : 0), 0); if (n < 2) a.give('tomato', 2 - Math.floor(n));
    if (!a.inv[a.sel]) { const i = a.inv.findIndex(Boolean); if (i >= 0) a.sel = i; } a._refreshHeld();
  }
  // My Titans: up again, in their place, as new.
  _stand(a) {
    const g = this.game, keep = { kills: a.kills, team: null, name: a.name, color: a.color, isBot: a.isBot, ownColor: a.ownColor }, P = { perks: a.perks || {}, soup: a.soup };
    const K = { inv: a.inv, sel: a.sel, utensils: a.utensils, uSel: a.uSel, uLast: a.uLast, had: a.fed === this.match };
    a.reset(); Object.assign(a, keep); if (!a.perks) this.perks.enter(a); a.perks = P.perks; a.spareUsed = 0; this.perks.fit(a);
    const s = this.seatOf(a); a.pos.copy(s); a.pos.y += 0.05; a.vel.set(0, 0, 0); a.onGround = true; a.gliding = false; a.alive = true; a.respawnAt = 0; a.root.visible = true;
    a.hp = a.maxHp; a.glaze = Math.min(100, 40 * (a.perks.glaze || 0) + (a.treat || 0)); a.treat = 0; a.yaw = Math.atan2(s.x - this.cx, s.z - this.cz); a.fallTop = s.y; a.spawnShieldUntil = g.time + this.len;
    a.holdPos = s.clone(); this._keep(a, K); g.fx.burst('jump', a.pos, 1);
    if (!a.isBot) a.name = g.online ? g.net.name : a.name;
    const brain = g.brains.get(a); if (brain) g.brains.set(a, new BotBrain(a, g));
    if (a === g.player) { g.input.yaw = a.yaw; g.input.pitch = -0.12; g.camPivotY = a.pos.y; }
  }

  // ---------------------------------------------------------------- the ring
  size() { return this.roster.length > 2 || this.game.actors.length > 2 ? 46 : 38; } // (2.2: bigger again; 1.9: 36 and 28; it was 21 and 17)
  // How big it is f seconds into the fight.
  radius(f) {
    const K = this.keys; if (K) { let i = 0; while (i < K.length - 1 && K[i + 1][0] <= f) i++; const a = K[i], b = K[i + 1]; return b ? lerp(a[1], b[1], (f - a[0]) / (b[0] - a[0])) : a[1]; } // (2.0: a small map's own: [when, how big])
    const R = this.size(); return f < WAIT ? R : f < WAIT + CLOSE ? lerp(R, SMALL, (f - WAIT) / CLOSE) : f < WAIT + CLOSE + STAND ? SMALL : Math.max(0, lerp(SMALL, 0, (f - LATE) / LAST));
  }
  _ring(f) {
    const g = this.game, T = g.tide, shut = f >= END, r = this.radius(f), to = (T.to ||= { x: 0, z: 0, r: 0 }), early = f < WAIT;
    T.x = this.cx; T.z = this.cz; T.r = r; T.mode = early || (f < LATE && this.radius(f + 0.1) === r) ? 'wait' : 'shrink'; T.t = early ? (WAIT - f > 3 ? 30 : WAIT - f) : 30;
    T.phase = shut ? T.phases.length : 0; T.dps = f < WAIT + CLOSE ? 11 : 17; to.x = this.cx; to.z = this.cz; const s = this.keys ? SMALL * BIG : SMALL; to.r = f < WAIT + CLOSE * 0.55 ? Math.max(s, r * 0.72) : f < LATE ? s : 1;
    g.world.setTide(T.x, T.z, T.r); this._edge(r, f);
  }
  // Where the soap stands: a line of foam on the counter.
  _edge(r, f = 0) {
    const g = this.game;
    if (!this.line) { this.line = new THREE.Mesh(new THREE.RingGeometry(1, 1.016, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#eafcff', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); this.line.renderOrder = 2; }
    const m = this.line, on = r > 0.2 && r < 300; if (on && m.parent !== g.scene) g.scene.add(m); m.visible = on; if (!on) return;
    m.position.set(this.cx, this.top + 0.07, this.cz); m.scale.set(r, 1, r); m.material.opacity = f < WAIT ? 0.6 : 0.95;
  }
  // Outside it?
  outside(a) { const T = this.game.tide; return !!a?.alive && Math.hypot(a.pos.x - T.x, a.pos.z - T.z) > T.r; }
  soapK(a) { const n = a.perks?.rubber || 0; return n > 1 ? 0.2 : n ? 0.5 : 1; }

  // ---------------------------------------------------------------- every step
  update(dt) {
    const g = this.game, now = g.time; if (!this.on) return;
    if (g.state === 'over') { this._hud(false); return; }
    g.world.gim?.step(dt, this.clock(), g);
    if (this.phase === 'drop') {
      this._ring(0); if (this.host) this._boxes();
      if (g.online && this.host && now > (this.askAt || 0)) { this.askAt = now + 0.5; if (this._asking()) this.seatAll(); } // (ready a moment late: in all the same)
      if (this.host && g.state === 'play') this._to('fight'); this.perks.update(dt, now); this._hud(true); return; }
    this.t += dt;
    if (this.phase === 'fight') { this._ring(this.t); this._fight(dt, now); }
    else if (this.phase === 'set') {
      if (this.swapAt) { if (performance.now() < this.swapAt) return; this.swapAt = 0; this._swap(); }
      if (this.host && this.t > this.len - 1) this._boxes();
      if (this.curtain && this.t > this.len - 3.3) this._lift();
      for (const a of g.actors) if (!a.isRemote && a.alive && a.holdPos) { a.pos.x = a.holdPos.x; a.pos.z = a.holdPos.z; a.vel.x = a.vel.z = 0; }
      const n = Math.ceil(this.len - this.t); if (n !== this.lastN && n >= 1 && n <= 3) { this.lastN = n; g.drama._num(n, 'count'); g.drama._sound('count', n); }
    }
    if (this.host) this._run();
    this.perks.update(dt, now);
    this._hud(true);
  }
  // (the host's game) What comes next.
  _run() {
    const P = this.phase, t = this.t;
    if (P === 'set' && t >= this.len) this._to('fight');
    else if (P === 'won' && t >= T_WON) { if (this.champion) this._to('done'); else if (this.winner && this.perks.any(this.winner)) this._to('cards'); else this._next(); }
    else if (P === 'cards' && this.perks.done(T_CARDS - t)) this._next();
  }
  _next() { this.bout++; if (this.game.online) this._fill(); this.map = this._nextMap(); this._to('set'); }
  _fight(dt, now) {
    const g = this.game;
    for (const a of g.actors) if (!a.isRemote && a.alive && a.pos.y < this.top - 7 && !this.spare(a)) g.kill(a, null, 'edge'); // (1.9.1: Spare Life catches a fall too)
    if (!this.host) return;
    this._boxes();
    if (!this.keys) for (const [i, s] of [30, 75, 120, 165, 205].entries()) if (this.t > s && this.crossN <= i) { this.crossN = i + 1; g.items.share(null, 'heal', 50, _c.set(this.cx + rand(-1.5, 1.5), this.top + 24, this.cz + rand(-1.5, 1.5)), _v.set(0, -5, 0)); g.hud.toast('A green cross lands in the middle'); }
    const up = this.inIt().filter((a) => a.alive || (a.isRemote && !a.isBotProxy && this.t < 3.5 && !this.seen?.has(a))); for (const a of up) if (a.alive) (this.seen ||= new Set()).add(a);
    if (up.length > 1 || this.t < 0.4) { this.soloAt = 0; return; }
    this.soloAt ||= now; if (now - this.soloAt < 0.35) return; // (both at once: nobody's)
    this._take(up[0] || null);
  }
  _take(w) {
    this.winner = w; if (w) { const e = this.entry(w); e.wins++; if (e.wins >= this.goal) this.champion = w; }
    this._to('won');
  }

  // (1.9) Only bots left in this round: whoever was in it may skip the rest. The healthier a bot, the likelier the crumb is its.
  onlyBots() { const A = this.inIt(), bot = (a) => a.isBot || a.isBotProxy; return this.phase === 'fight' && this.t > 0.5 && A.some((a) => !bot(a)) && A.every((a) => bot(a) || !a.alive) && A.filter((a) => a.alive).length > 1; }
  canSkip() { const P = this.game.player; return this.on && !!P && !P.alive && this.asked !== this.bout && this.onlyBots() && !!this.entry(P); }
  skip() {
    const g = this.game; if (!this.canSkip()) return; this.asked = this.bout;
    if (this.host) this._skip(); else g.net.event('kq', g.round.id, this.bout);
  }
  _skip() {
    if (!this.onlyBots()) return;
    const up = this.inIt().filter((a) => a.alive), sum = up.reduce((t, a) => t + Math.max(1, a.hp), 0); let k = Math.random() * sum;
    this._take(up.find((a) => (k -= Math.max(1, a.hp)) <= 0) || up[0]);
  }

  // A part of the match begins (every game).
  _to(ph) {
    const g = this.game, P = g.player, was = this.phase; if (was === 'fight') this.endT = this.t; else if (was === 'won') this.endT += this.t; this.phase = ph; this.t = 0; this.lastN = 0; this.soloAt = 0;
    document.documentElement.classList.toggle('crumbset', ph === 'set');
    if (ph !== 'cards' && this.perks.open) this.perks.closed();
    if (ph === 'set') {
      this.winner = null; this.crossN = 0; this.seen = new Set(); for (const a of g.actors) { a.biteSet = new Map(); a.ride = null; } // (1.9.1: everyone's: online, First Bite worked in the first round only)
      if (this.host) this.len = this.map && this.map !== g.world.mapId ? T_NEW : T_SET;
      if (this.map && this.map !== g.world.mapId) { this._curtain(this.map); this.swapAt = performance.now() + 90; return; } // (the card first, then the building)
      this._lay();
    } else if (ph === 'fight') {
      if (was === 'drop' && !g.online) this.saved = this._save();
      this.seen ||= new Set(); this.seen.clear(); for (const a of g.actors) { a.holdPos = null; if (!a.isRemote) a.spawnShieldUntil = 0; }
      if (was !== 'drop') { g.drama._num(''); g.drama._say('go', { title: 'FOOD FIGHT!', sub: 'Last one standing takes the crumb', dur: 1.3 }); g.drama._sound('go'); }
    } else if (ph === 'won') {
      const w = this.winner; g.drama._num('');
      if (!w) g.hud.banner('Nobody!', 'All gone at once: that round counts for no one', T_WON);
      else {
        const n = this.wins(w), mine = w === P;
        g.hud.banner(mine ? 'The crumb is yours!' : `${esc(w.name)} takes the crumb`, this.champion ? (mine ? `That makes ${n}: you win!` : `That makes ${n}`) : `${n} of ${this.goal}`, T_WON, mine ? 'win' : 'lose');
        g.sfx.play(mine ? 'win' : 'streak', null, mine ? 0.8 : 0.5); _c.copy(w.pos).setY(w.pos.y + 1); g.fx.star(_c, new THREE.Color('#ffd447'), 2);
      }
    } else if (ph === 'cards') { g.tide.r = 330; g.world.setTide(this.cx, this.cz, 330); this._edge(330); this.perks.dealt(this.winner); }
    else if (ph === 'done' && this.host) { if (g.online) g._roundOver(); else this.arena.finish(); }
  }
  // (2.0) Another map: its name on a card while it's built, and up it goes.
  _curtain(id) {
    this.curtain?.remove(); document.body.classList.add('mapcard'); const M = MAPS[id], el = this.curtain = document.createElement('div'); el.className = 'crumbmap'; el.innerHTML = `<small>Round ${this.bout}</small><b></b><span></span>`;
    el.children[1].textContent = M?.name || id; el.children[2].textContent = M?.crumb ? M.blurb : 'The big table: no gimmick, just food and soap'; (document.getElementById('hud') || document.body).append(el);
  }
  _lift() { const el = this.curtain; this.curtain = null; document.body.classList.remove('mapcard'); if (el) { el.classList.add('up'); setTimeout(() => el.remove(), 500); } }
  _swap() { const g = this.game; g.setMap(this.map); g.highlights.newPlace?.(); this._lay(); }
  // The table is laid: everything as new, everyone in their place.
  _lay() {
    const g = this.game, P = g.player; this._place(); this._ring(0);
    g.projectiles.reset(); g.surface.reset(); g.abilities.reset(); g.items.reset(); g.utensils.wipe(); g.clearSpikes(); g.world.clearSplats(); this.boxAt = null;
    for (const a of this.inIt()) if (!a.isRemote && (a !== P || !g.online || g.net.ready)) { if (a === P && g.online && !g.round.joined) g._joinRound(); this._stand(a); }
    g.items.fillSpawners(g.time); if (!g.online) this.saved = this._save();
    const top = this.roster.filter((e) => e.wins === this.goal - 1).map((e) => this.actorOf(e.id)).filter(Boolean), M = MAPS[g.world.mapId];
    if (top.length) g.hud.banner(top.includes(P) ? 'Your match point!' : 'Match point!', M?.crumb ? M.blurb : M?.name || '', this.len); else if (!this.curtain) g.hud.banner(`Round ${this.bout}`, M?.crumb ? M.blurb : M?.name || '', this.len);
  }
  // (2.0) The match as it is when a round begins, and back to it: to carry on with after the page went away (resume.js).
  _save() {
    const A = this.roster.map((e) => this.actorOf(e.id));
    return { n: this.bout, map: this.game.world.mapId, bag: [...this.bag], maps: [...this.maps], goal: this.goal, foods: [...this.foods], wins: this.roster.map((e) => e.wins), perks: A.map((a) => ({ ...a?.perks })), sh: this.perks.shuffles,
      kit: A.map((a) => a && ({ inv: a.inv.map((s) => s && { ...s }), sel: a.sel, u: [...a.utensils], us: a.uSel, ul: a.uLast || 0, k: a.kills })) };
  }
  load(S) {
    const A = this.roster.map((e) => this.actorOf(e.id)), ok = (L) => (Array.isArray(L) ? L : []).filter((id) => MAPS[id]);
    this.bout = Math.max(1, S.n | 0); this.map = this.game.world.mapId; this.maps = ok(S.maps).length ? ok(S.maps) : [this.map]; this.bag = ok(S.bag); this.goal = cleanPoints(S.goal); if (S.foods?.length) this.foods = S.foods.filter((id) => FOODS[id]);
    this.roster.forEach((e, i) => { e.wins = clamp(S.wins?.[i] | 0, 0, this.goal - 1); });
    this.perks.bring(A, S.perks || [], {}, S.sh); this.len = T_SET;
    A.forEach((a, i) => { const K = S.kit?.[i]; if (!a || !K) return; a.inv = [0, 1, 2, 3, 4].map((k) => { const q = K.inv?.[k]; return q && (FOODS[q.id] || q.id === 'peel') && q.count > 0 ? { ...q } : null; }); a.sel = K.sel | 0; a.utensils = a.utensils.map((_, k) => (UTENSIL_BY_ID[K.u?.[k]] ? K.u[k] : null)); a.uSel = K.us | 0; a.uLast = K.ul | 0; a.kills = K.k | 0; a.fed = this.match; });
    this._lay(); this.saved = S;
  }
  // (2.0) The map's gimmick: my food hit its switch, or a Titan of mine stood on it. The host's game says whether, and when.
  trigger(what, arg = 0) {
    const g = this.game, G = g.world.gim; if (!G || this.phase !== 'fight' || !G.allows(what, this.t, arg)) return false;
    if (this.host) { this._set(what, arg); return true; }
    const key = `${what}${arg}`; if (this.askedKey === key && g.time - this.askedAt < 0.4) return false; this.askedKey = key; this.askedAt = g.time; g.net.event('kg', g.round.id, this.bout, what, arg); return true;
  }
  _set(what, arg) { const g = this.game, t = Math.round(this.t * 100) / 100; if (g.world.gim.add([what, t, arg]) && g.online) g.net.event('kg', g.round.id, this.bout, what, arg, t); }
  // (online) I'd like to play, and a round is on.
  waiting() {
    const g = this.game, R = g.round; if (R.toldWait || this.phase === 'drop') return; R.toldWait = true;
    const full = this.roster.filter((e) => !e.id.includes('|b')).length >= 4; g.hud.banner(full ? 'Four are at the table' : 'A round is on', full ? 'You get the next free seat. Watch for now.' : 'You join in at the next round. Watch for now.', 3);
  }

  // ---------------------------------------------------------------- hits and splats (game.js asks)
  quiet() { return this.phase !== 'fight' && this.phase !== 'drop'; } // (nothing hurts between rounds)
  // Held in place before a round: look about, no more.
  gate(a, it) { return (this.phase === 'set' || (this.phase === 'drop' && this.keys)) && it ? { ...it, moveX: 0, moveZ: 0, sprint: false, jump: false, dodge: false, primary: false, alt: false, ladle: false, dropFood: false, dropUt: false } : it; }
  // Spare Life: up again at once. (1.9.1: with half your health, two safe seconds and some room; a fall or the soap puts
  // you back on the counter. It was 70 health on the spot: out again before you knew it, and nothing at all after a fall)
  spare(a) {
    const g = this.game, T = g.tide; if (!a.perks?.spare || a.spareUsed) return false;
    a.spareUsed = 1; a.hp = Math.round(a.maxHp / 2); a.spawnShieldUntil = g.time + 2;
    a.burnUntil = a.frozenUntil = a.trippedUntil = 0; a.sticky.length = 0; a.tideAcc = 0;
    if (a.pos.y < this.top - 2 || Math.hypot(a.pos.x - T.x, a.pos.z - T.z) > T.r - 1) this._back(a);
    for (const b of g.actors) { // (whoever stands next to you is pushed off)
      if (b === a || !b.alive) continue; _v.subVectors(b.pos, a.pos); const d = Math.hypot(_v.x, _v.z); if (d > 7 || Math.abs(_v.y) > 3) continue;
      _v.setY(0); if (d < 0.1) _v.set(1, 0, 0); b.knock(_v.normalize().multiplyScalar(13 - d).setY(5));
    }
    this._spared(a); if (g.online) g.net.event('ks', g.round.id, this.idOf(a)); return true;
  }
  // Back on the counter: inside the ring, as far from the others as it goes.
  _back(a) {
    const g = this.game, F = this.field, T = g.tide, R = clamp(T.r - 3, 2, this.size() * 0.6); let best = -1, far = -1;
    if (!F) { // (2.0: the small maps)
      const to = new THREE.Vector3(...[this.cx, 1, this.cz]); let y; to.y = standAt(this.cx, this.cz, 1) ?? 0;
      for (let i = 0; i < 16; i++) for (const k of [0.35, 0.7, 1]) {
        const x = T.x + Math.sin(i / 16 * 6.283) * R * k, z = T.z + Math.cos(i / 16 * 6.283) * R * k; if ((y = standAt(x, z, 1.5, 1)) === null) continue;
        let d = 30; for (const b of g.actors) if (b !== a && b.alive) d = Math.min(d, Math.hypot(b.pos.x - x, b.pos.z - z)); if (d > far) { far = d; to.set(x, y, z); }
      }
      a.pos.copy(to); this._landed(a); return;
    }
    for (let i = 0; i < 16; i++) for (const k of [0.35, 0.7, 1]) {
      const c = F.cell(T.x + Math.sin(i / 16 * 6.283) * R * k, T.z + Math.cos(i / 16 * 6.283) * R * k); if (!F.ok(c) || F.cost[c] >= 1.5 || Math.abs(F.h[c] - F.top) > 1.5) continue;
      let d = 30; for (const b of g.actors) if (b !== a && b.alive) d = Math.min(d, Math.hypot(b.pos.x - F.x(c), b.pos.z - F.z(c))); if (d > far) { far = d; best = c; }
    }
    if (best < 0) a.pos.copy(this.seat(0, 1)); else a.pos.set(F.x(best), F.h[best], F.z(best));
    this._landed(a);
  }
  _landed(a) { const g = this.game; a.pos.y += 0.05; a.vel.set(0, 0, 0); a.ride = null; a.fallTop = a.pos.y; a.onGround = true; a.gliding = false; a.tdash = null; a.smash = null; a.noiseAt = g.time; if (a === g.player) g.camPivotY = a.pos.y; }
  _spared(a) {
    const g = this.game; g.fx.burst('jump', a.pos, 1.8); g.fx.star(a.center(_c), new THREE.Color('#ff6f91'), 2); g.sfx.play('spare', a.pos, 1); g.floatText(a, 'SPARE LIFE!', 'heal');
    if (a === g.player) g.hud.call('SPARE LIFE!', '#ff9fb4', 5, 1.4);
  }
  // Someone went down (every game hears of every one).
  down(victim, killer) {
    const g = this.game, n = victim.perks?.gift || 0;
    if (killer && killer !== victim && killer.alive && killer.perks?.dessert && g.authFor(killer)) { killer.treat = (killer.treat || 0) + 30 * killer.perks.dessert; killer.heal(60 * killer.perks.dessert); g.floatText(killer, `+${60 * killer.perks.dessert}`, 'heal'); } // (treat, 1.9.1: glaze for the next round; the splat that ends a round healed nobody)
    if (n && this.phase === 'fight') { const p = victim.center(new THREE.Vector3()); p.y = Math.max(p.y, this.top + 1); g.fx.burst('fire', p, 1.5); g.fx.burst('tomato', p, 2); g.sfx.play('boom', p, 1); g.explode(p, 5 + n, 40 + 20 * n, victim, 'gift', 10); }
  }
  onKill(victim, killer, mine) {
    const g = this.game; victim.respawnAt = g.time + 1e6; this.down(victim, killer);
    if (victim === g.player) { g.spectator.focusNext = killer && killer.alive ? killer : null; g.feel.event('splatted', { title: 'Splatted!', sub: `${g.drama?.loss ? `${g.drama.loss.how} · ` : ''}back in the next round`, dur: 2.2 }); }
    else if (mine) g.feel.splat({ ...mine, note: `${esc(victim.name)} is out of this round` });
  }

  // ---------------------------------------------------------------- what it says
  pill() { return this.phase === 'fight' && this.outside(this.game.player) ? 'Get in!' : this.phase === 'fight' && this.t > WAIT ? (this.t > LATE ? 'No room left!' : 'Soap!') : this.phase === 'fight' && this.t > WAIT - 30 ? `Soap in ${Math.ceil(WAIT - this.t)}` : `Round ${this.bout}`; }
  urgent() { return this.phase === 'fight' && (this.t > WAIT || this.outside(this.game.player)); }
  tension() { const m = Math.max(0, ...this.roster.map((e) => e.wins)); return this.phase === 'fight' ? (m >= this.goal - 1 || this.t > WAIT + CLOSE * 0.5 ? 2 : 1) : 1; }
  // Under the pill: everyone, with the crumbs they have.
  _hud(on) {
    const hud = document.getElementById('hud');
    if (!on || !this.roster.length) { if (this.el && !this.el.hidden) { this.el.hidden = true; hud?.classList.remove('fx-cake', 'fx-crumb'); } return; }
    if (!this.el) { const el = this.el = document.createElement('div'); el.className = 'crumbbar'; el.hidden = true; hud.append(el); }
    if (this.el.hidden) { this.el.hidden = false; hud.classList.add('fx-cake', 'fx-crumb'); this.sig = ''; }
    const P = this.game.player, L = this.inIt(), sig = L.map((a) => `${a.name}${a.color}${this.wins(a)}${a.alive ? 1 : 0}${a === P ? 'x' : ''}`).join('|'); if (sig === this.sig) return; this.sig = sig;
    this.el.innerHTML = L.map((a) => `<span class="${a === P ? 'me' : ''}${a.alive || this.phase !== 'fight' ? '' : ' out'}" style="--c:${/^#[0-9a-f]{3,8}$/i.test(a.color) ? a.color : '#fff'}"><b>${esc(a === P ? 'You' : a.name)}</b>${this.goal > 5 ? `<u>${this.wins(a)}<small>/${this.goal}</small></u>` : `<i>${Array.from({ length: this.goal }, (_, k) => `<s${k < this.wins(a) ? ' class="on"' : ''}></s>`).join('')}</i>`}</span>`).join('');
  }

  // ---------------------------------------------------------------- online (net.js: 'kc')
  snapshot() {
    const g = this.game; if (!this.on || !g.net?.isHost || g.round.id < 0) return null;
    return [g.round.id, this.bout, PHASES.indexOf(this.phase), Math.round(this.t * 100) / 100, this.roster.map((e) => { const P = this.actorOf(e.id)?.perks || {}; return [e.id, e.wins, Object.entries(P).filter(([, n]) => n).map(([k, n]) => k + n).join(' ')]; }), this.foods, this.len, this.winner ? this.idOf(this.winner) : '', this.champion ? 1 : 0, this.map, this.goal, g.world.gim?.log.slice(-24) || []];
  }
  read(k) {
    const g = this.game; if (!this.on || !Array.isArray(k) || k.length < 12 || k[0] !== g.round.id || g.net.isHost) return;
    const bout = num(k[1], 1, 999, 1) | 0, ph = PHASES[num(k[2], 0, 5) | 0], t = num(k[3], 0, 999);
    if (Array.isArray(k[4])) this.roster = k[4].slice(0, 4).filter((e) => Array.isArray(e) && typeof e[0] === 'string').map((e) => ({ id: e[0].slice(0, 80), wins: num(e[1], 0, 15) | 0, p: typeof e[2] === 'string' ? e[2].slice(0, 300) : '' }));
    if (Array.isArray(k[5])) this.foods = k[5].filter((id) => FOOD_SETS.includes(id)).slice(0, 3); this.goal = cleanPoints(k[10]); this.len = num(k[6], 1, 8, T_SET);
    const map = typeof k[9] === 'string' && MAPS[k[9]] ? k[9] : this.map;
    this.winner = typeof k[7] === 'string' && k[7] ? this.actorOf(k[7]) : null; this.champion = k[8] ? this.winner : null;
    for (const e of this.roster) { // (upgrades: the host's list; mine only ever get more)
      const a = this.actorOf(e.id); if (!a) continue; if (!a.perks) this.perks.enter(a); if (e.p === e.was) continue;
      for (const s of e.p.split(' ')) { const m = /^([a-z]+)(\d)$/.exec(s), p = m && BRAWL_PERKS.find((q) => q.id === m[1]); if (p) a.perks[p.id] = Math.max(a === g.player ? a.perks[p.id] || 0 : 0, Math.min(p.max, +m[2])); } this.perks.fit(a);
    }
    const key = `${bout}:${ph}`, off = t - this.t; // (2.0: the clock is eased onto the host's: what a map does hangs on it)
    if (key === this.last) { if (Math.abs(off) > 0.5) this.t = t; else this.t += off * 0.25; this._log(k[11]); return; }
    const first = !this.last; this.last = key; this.bout = bout; this.map = map;
    if (ph !== 'set' && map !== g.world.mapId && !this.swapAt) { g.setMap(map); this._place(); } // (in late, on another map)
    else if (first && ph !== 'set') this._place();
    if (ph !== this.phase || ph === 'set') this._to(ph); this.t = t; this._log(k[11]);
  }
  // What set the map's gimmick off in this round, as the host has it.
  _log(L) {
    const G = this.game.world.gim; if (!G || !Array.isArray(L) || this.swapAt) return;
    for (const e of L.slice(-24)) if (Array.isArray(e) && typeof e[0] === 'string' && Number.isFinite(e[1])) G.add([e[0].slice(0, 12), clamp(e[1], 0, 999), num(e[2], -99, 99)]);
  }
  // Someone picked a card.
  hear(pr, type, d, peer) {
    const g = this.game, net = g.net;
    if (type === 'kg') { // (2.0: a map's gimmick: asked of the host, or said by it)
      const G = g.world.gim; if (!G || d[0] !== g.round.id || d[1] !== this.bout || typeof d[2] !== 'string' || this.swapAt) return;
      const what = d[2].slice(0, 12), arg = num(d[3], -99, 99);
      if (net.isHost) { if (this.phase === 'fight' && this.entry(pr.actor) && G.allows(what, this.t, arg)) this._set(what, arg); } else if (peer === net.hostPeer && Number.isFinite(d[4])) G.add([what, clamp(d[4], 0, 999), arg]);
      return;
    }
    if (type === 'kq' && net.isHost && d[0] === g.round.id && d[1] === this.bout && this.entry(pr.actor)) { this._skip(); return; } // (1.9)
    if ((type !== 'kp' && type !== 'ks') || d[0] !== g.round.id || typeof d[1] !== 'string') return;
    const top = peer === net.hostPeer && !net.isHost, whose = (id) => (typeof id === 'string' && top && id.startsWith(`${peer}|b`) ? net._actorOf(id) : pr.actor); if (type === 'ks') { const b = whose(d[1]); if (b?.alive && b.perks?.spare) this._spared(b); return; } // (1.9.1: Spare Life)
    const a = whose(d[2]); if (!a || !this.perks.wait.has(a)) return; this.perks.wait.delete(a); if (net.isHost) this.perks.give(a, d[1]); else this.perks.say(a, d[1]); // (the host's list says what everyone has: read)
  }
  // The host left: this game runs the match from here.
  takeOver() {
    const g = this.game, me = g.net.myPeer;
    this.roster = this.roster.filter((e) => { const a = this.actorOf(e.id); return a && (e.id === me || g.net.proxies.has(e.id) || (e.id.startsWith(`${me}|b`) && g.actors.includes(a))); }); // (the other game's bots went with it)
    this.bag = []; this.maps = mapSet(g.net.roomSettings().cmap);
    this.winner = this.winner && this.game.actors.includes(this.winner) ? this.winner : null; if (this.phase === 'done' || (this.phase === 'won' && !this.winner)) this.champion = null;
    if (this.roster.length < 2 && (this.phase === 'fight' || this.phase === 'set')) { /* (1.9.2: in the count-in too: the crumb was a present) */ this.winner = null; this._to('won'); } // (alone: the next round, with bots)
  }
}
