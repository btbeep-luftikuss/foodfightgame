// Gone Rotten (0.79, made over in 0.97): the Fresh run and claim zones, the Rotten hunt them, and whoever is
// caught gets up Rotten too. arena.js runs the mode; everything that's only this mode's is here.
//
//  - Turning: once the fight is on, one or two Titans feel queasy. TURN seconds later they turn into the Big
//    Mould. The others use those seconds to get away and find food.
//  - The Rotten can be burst: they have health like anyone. A burst one is back in a few seconds, away from the
//    Fresh, so a burst buys time and never ends the hunt.
//  - Pounce: a Rotten Titan's Dash is a leap at whoever it looks at. Landing on a Fresh Titan bites.
//  - Kinds (KINDS): whoever is caught or burst picks what to come back as: the Leaper, the Stinker or the Lump.
//  - Finding each other: the Rotten see the scent the Fresh leave behind and get a pointer now and then; the Fresh
//    hear their own heart, and mould creeps in at the edge of the screen, as one comes near.
//  - (1.3.2) Two zones are open at a time, far apart: the Fresh choose, split up or stay together; the Rotten can't guard both.
//    One is claimed: another opens. Then the fridge, on its own.
//  - A claimed zone pays: a cold breeze throws the Rotten back, and heals and feeds the Fresh who stood in it.
//  - The last zone is the fridge: it comes down out of the sky. The Fresh win when they claim it.
//  - The last Fresh Titan makes a stand: full health, tougher, stronger, food that never runs out. But a golden
//    light shows everyone where they are.
//
// Online: the host picks who turns and keeps the zones (net.js 'rz'); each player's game decides about its own
// Titan, the host's about its bots. A Titan's kind goes out in its flags. The rest (the last stand, the breeze,
// the stink, the numbers for the winner screen) every game works out by itself from what it already sees.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand, clamp, groundHeight, forwardOf, hasLineOfSight, raycastWorld, FLOOR_BOUNDS } from './core.js';
import { dress } from './skins.js';
import { HEAD_C, BONE_REST } from './human.js';

// Zones to win (the last is the fridge), how many are open at once (1.3.2), seconds to claim one alone (even: how much that
// goes by how many Fresh are left: pace()), its radius, how fast an empty one fades, how fast a Rotten Titan in it
// undoes it, seconds before a caught Titan gets up (back), before a burst one is back (burst), the Rotten's colour,
// how hard their food hits (they'd rather bite), seconds until an untouched zone moves on.
// (1.9.1) A longer match, about 3:40 (it was 2:15), as even as before: 11 zones and the fridge (it was 6), softer bites (bite),
// every claimed zone gives all the Fresh some health back (cheer), and the hurry at the end comes later (late, hurry: s).
// few: how much faster a zone fills with 3 or 4 Titans, with 5.
export const ROT = { zones: 12, open: 2, claim: 10, even: 0.8, radius: 7, decay: 0.6, drain: 0.4, back: 3, burst: 5.5, turn: 6, color: '#86c934', dmg: 0.9, move: 45, late: 190, hurry: 60, bite: 0.68, cheer: 45, few: [2.1, 1.3] };
export const ROT_SIDES = ['The Fresh', 'The Rotten'];
// hp: health; speed: how fast they run; leap, up, time: the pounce (m/s forward and up, s); cool: s between two;
// bite: what it does; shove: how hard it throws them (m/s); size; tone: their skin; cap: their mushrooms.
export const KINDS = [
  { id: 'mould', name: 'Big Mould', hp: 270, speed: 1.12, leap: 27, up: 5, time: 0.36, cool: 2.2, bite: 55, shove: 11, size: 1.12, tone: '#7f9a3f', cap: '#c4413a' },
  { id: 'leaper', name: 'Leaper', hp: 115, speed: 1.18, leap: 33, up: 7.5, time: 0.5, cool: 2, bite: 40, shove: 8, size: 0.95, tone: '#a3b84a', cap: '#f0b429', what: 'Pounces twice as far', icon: '🦗' },
  { id: 'stinker', name: 'Stinker', hp: 150, speed: 1.1, leap: 26, up: 5, time: 0.34, cool: 2.4, bite: 40, shove: 8, size: 1, tone: '#6fa06a', cap: '#3fb8a8', what: 'Leaves a slowing stink cloud', icon: '💨' },
  { id: 'lump', name: 'Lump', hp: 230, speed: 1, leap: 23, up: 4.5, time: 0.36, cool: 2.8, bite: 66, shove: 16, size: 1.2, tone: '#8a8a46', cap: '#8a5a34', what: 'Slow, tough, hits hardest', icon: '🪨' },
];
const REACH = 1.9;           // m: how close a pounce has to come
const CLOUD = { r: 4.2, life: 5.5, dmg: 6, every: 0.5 }; // the Stinker's cloud
const BREEZE = 18;           // m: how far the cold breeze of a claimed zone reaches
const NEAR = 30;             // m: a Rotten Titan this close makes your heart beat
export const LAST = { resist: 0.6, hit: 1.5, claim: 1.6, speed: 1.08 }; // the last stand
const HANG = 8;              // m: how high the fridge hangs over its zone
const PING = [2.5, 6];       // s: the pointer to the nearest Fresh is on, then off

const PUFF = [new THREE.Color('#7fae2a'), new THREE.Color('#9ac94a'), new THREE.Color('#5a7a1a')];
const STINK = [new THREE.Color('#8fcf3a'), new THREE.Color('#5fae7a'), new THREE.Color('#b7d94a')];
const SCENT = [new THREE.Color('#ff8fc8'), new THREE.Color('#ffb0d8')];
const COLD = [new THREE.Color('#ffffff'), new THREE.Color('#bfeaff'), new THREE.Color('#7fd0f2')];
const GOLD = '#ffd447';
const svg = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`)}`;
const ICON = {
  zone: svg('<path d="M8 4h3v25H8z" fill="#7a4a26"/><path d="M11 5h15l-4 6 4 6H11z" fill="#2fb84a"/>'),
  fridge: svg('<rect x="7" y="2" width="18" height="28" rx="4" fill="#cfeefb" stroke="#4aa3cc" stroke-width="2"/><path d="M7 12h18" stroke="#4aa3cc" stroke-width="2"/><path d="M11 6v3M11 16v6" stroke="#4aa3cc" stroke-width="2.5" stroke-linecap="round"/>'),
  prey: svg('<circle cx="16" cy="11" r="7" fill="#f6c39a"/><path d="M4 30c0-8 5-11 12-11s12 3 12 11z" fill="#ff7ab8"/>'),
  rot: svg('<path d="M4 16C4 8 10 4 16 4s12 4 12 12z" fill="#c4413a"/><circle cx="11" cy="10" r="2" fill="#fff3d6"/><circle cx="20" cy="9" r="2.4" fill="#fff3d6"/><path d="M12 16h8v10a4 4 0 0 1-8 0z" fill="#f2e6c4"/>'),
};
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Vector3();
const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const kindOf = (a) => KINDS[a.rotKind] || KINDS[1];

export class Rot {
  constructor(arena) {
    this.arena = arena; this.game = arena.game;
    this.clouds = []; this.cards = null;
    this.kinds = KINDS; this.rules = ROT; this.lastRules = LAST; // (to try other numbers from the console)
    this.reset();
  }
  // A new match (or the mode is over).
  reset() {
    this.roles = false; this.claimed = 0; this.winner = null;
    this.zones = [];                              // (1.3.2) the open ones: { id, pos, prog, state, at, worked } (state: 0 empty, 1 being claimed, 2 a Rotten Titan's in it)
    this.idx = 0; this.doneId = 0; this.lastZone = null; // how many have opened; which was claimed last, and where it was
    this.assigned = []; this.moved = 0; this.seenMoved = 0; this.tickAt = 0; this.seenClaimed = 0; this.seenIdx = 0; this.pickAt = 0;
    this.sick = []; this.told = false;            // who's about to turn (the host's game); have I been told it's me
    this.last = null; this.lastT = 0; this.most = 0; // the last Fresh Titan; how many Fresh there were
    this.pick = -1;                               // what I picked to come back as
    this.book = new Map();                        // Titan -> its numbers for the winner screen
    this.inside = [];                             // who stood in the fridge when it closed
    this.beatT = 0; this.near = 0; this.pingAt = 0; this.scentT = 0; this.fridgeT = -1; this.fitFor = -1; this.fit = 1;
    for (const c of this.clouds) c.until = -1;
    this._stinkStep(0);
    this._cards(false); this._marks(null); this._mesh(false); this._lastMesh(null);
    this.game.hud?.mould?.(0);
    for (const a of this.game.actors || []) { a.rotten = false; a.rotKind = 0; a.riseAt = null; a.rotAt = -99; a.rotHold = null; this.look(a); }
  }

  // ---------------------------------------------------------------- questions
  get finale() { return this.claimed >= ROT.zones - 1; }
  get state() { let k = 0; for (const Z of this.zones) k = Math.max(k, Z.state); return k; }
  zoneOf(a, r = ROT.radius) { return this.zones.find((Z) => Math.hypot(a.pos.x - Z.pos.x, a.pos.z - Z.pos.z) <= r && Math.abs(a.pos.y - Z.pos.y) <= 3) || null; } // the open zone it's in
  fresh() { return this.game.actors.filter((a) => a.alive && !a.rotten); }
  late() { return clamp((this.arena.clock() - ROT.late) / ROT.hurry, 0, 1); } // (a long match: zones fill faster and bites hurt more, so it ends)
  // (1.3.2) The more Fresh are left, the slower a zone fills; the fewer, the faster: it keeps the two sides even.
  pace() { const n = this.game.actors.length; if (n < 6) return ROT.few[n < 5 ? 0 : 1]; /* (a few friends: nobody to split up with) */ const f = Math.min(1, this.freshLeft() / (n - 2)); return 1 / (1 + ROT.even * (f - 0.5)); }
  freshLeft() { let n = 0; for (const a of this.game.actors) if (a.alive && !a.rotten) n++; return n; }
  rottenLeft() { return this.game.actors.filter((a) => a.rotten && (a.alive || a.respawnAt || a.isRemote)).length; }
  stats(a) { let s = this.book.get(a); if (!s) this.book.set(a, (s = { fresh: 0, zone: 0, bites: 0, bursts: 0 })); return s; }
  turningIn() { return Math.max(0, ROT.turn - this.arena.clock()); }
  pill() {
    const fresh = this.freshLeft(), prog = this.zones.reduce((m, Z) => Math.max(m, Z.prog), 0), pct = prog > 0.2 ? ` · ${Math.round((prog / ROT.claim) * 100)}%` : ''; // (the furthest of the open ones)
    if (!this.roles) return `Turning in ${Math.max(1, Math.ceil(this.turningIn()))}`;
    return `${this.finale ? 'The fridge' : `Zones ${this.claimed}/${ROT.zones}`} · ${fresh} fresh${pct}`;
  }
  speed(a) { return a.rotten ? kindOf(a).speed : a === this.last ? LAST.speed : 1; }
  // What a hit is worth in this mode (asked once, by the game that lands it).
  hit(target, attacker, foodId, amount) {
    if (attacker?.rotten && foodId !== 'bite' && foodId !== 'stink') amount *= ROT.dmg;
    if (attacker && attacker === this.last) amount *= LAST.hit;
    return amount;
  }

  // ---------------------------------------------------------------- turning
  // A Titan turns Rotten (mine to decide: offline any, online my own Titan and my bots). by: who caught them.
  turn(a, by = null, caught = false) {
    const g = this.game;
    if (a.rotten) return;
    a.rotten = true; a.color = ROT.color; a.rotAt = g.time;
    if (a.isRemote) return;
    a.rotKind = caught ? this._pickKind(a) : 0;
    if (!caught && a.alive) { // (an imposter turns where it stands)
      this.arm(a);
      g.fx.burst('jump', a.pos, 1.6); this._puff(a.pos, 16); g.sfx.play('growl', a.pos, 1.3);
    }
    if (a === g.player && !caught) {
      g.sfx.play('boom', null, 0.6);
      g.hud.banner("You're the Big Mould!", 'Catch the Fresh before they reach the fridge. Your Dash is a pounce: look at someone and leap', 4.2);
    }
    if (!caught) g.hud.feed(`<b style="color:${ROT.color}">${esc(a.name)}</b> <em>turned into the Big Mould</em>`, a === g.player);
  }
  arm(a) { const K = kindOf(a); a.maxHp = a.hp = K.hp; a.eat = null; }
  _pickKind(a) {
    if (a === this.game.player && this.pick > 0) return this.pick;
    return 1 + ((Math.random() * 3) | 0);
  }
  // A Titan is down: when and where it's back. (offline any; online my own Titan and my bots)
  down(a, killer) {
    const g = this.game, was = !!a.rotten;
    a.riseAt = null;
    a.respawnAt = g.time + (was ? ROT.burst + (a.rotKind === 0 ? 2 : 0) - (this.finale ? 1.5 : 0) : ROT.back);
    if (was) { if (a.rotKind === 2) this.stink(a.pos, a); }
    else if (this.roles) { // caught: they get up right where they fell
      const y = groundHeight(a.pos.x, a.pos.z, a.pos.y + 0.6);
      if (Math.abs(y - a.pos.y) < 6 && !g.world.onBurner?.(_v.copy(a.pos).setY(y))) a.riseAt = new THREE.Vector3(a.pos.x, y, a.pos.z);
      this.turn(a, killer, true);
    }
    return was;
  }
  // Someone went down (every game sees every one): who caught whom, for the winner screen.
  tally(victim, killer) {
    if (!killer || killer === victim) return;
    if (this.wasRotten(victim)) this.stats(killer).bursts++; else this.stats(killer).bites++;
  }
  // (online their flag may turn Rotten a moment before the news that they went down)
  wasRotten(a) { return !!a.rotten && this.game.time - (a.rotAt ?? -99) > 1.5; }
  // Back in: the kind it comes back as, and where.
  rise(a) {
    if (!a.rotten) return;
    if (a.rotKind !== 0) a.rotKind = a === this.game.player && this.pick > 0 ? this.pick : a.isBot && Math.random() < 0.5 ? this._pickKind(a) : a.rotKind || this._pickKind(a);
    this.arm(a);
    this.look(a);
    this._puff(a.pos, 14); this.game.sfx.play('growl', a.pos, 1.1);
    a.squash = 1;
  }
  // A burst one comes back near enough to hunt, but not on top of anyone: 28 m or more from the nearest Fresh.
  spot(a) {
    if (a.riseAt) return a.riseAt;
    const W = this.game.world;
    let best = null, bs = -Infinity;
    for (let i = 0; i < 16; i++) {
      const p = W.randomOpenSpot('floor', 5);
      let near = Infinity;
      for (const o of this.game.actors) if (o !== a && o.alive && !o.rotten) near = Math.min(near, flat(o.pos, p));
      const s = near < 28 ? near - 100 : -Math.abs(near - 40);
      if (s > bs) { bs = s; best = p; }
      if (s > -8) break;
    }
    return best || W.randomOpenSpot('floor', 5);
  }

  // ---------------------------------------------------------------- every step
  update(dt) {
    const g = this.game, now = g.time, auth = this.arena._authority();
    if (auth) { if (g.state === 'play' && !this.winner) this._host(dt, now); } else this._guest();
    this._news(now);
    const F = this.fresh();
    this._lastStand(F, dt, auth);
    if (g.state === 'play') {
      for (const a of F) { const s = this.stats(a); s.fresh += dt; if (this.roles && this.zoneOf(a)) s.zone += dt; }
      this._pounces(now);
    }
    this._stinkStep(dt);
    if (!this.seated) { const a = g.actors.find((o) => o.rig && !SEATS.has(o.skinId)); if (a) seats(a.skinId, a.rig.wearLo || a.rig.wear); else this.seated = true; } // (1.3.5: one a step, while everyone's still gliding in)
    for (const a of g.actors) {
      this.look(a);
      if (a.alive && a.rotten && (a !== g.player || !g.firstPerson) && Math.random() < dt * 9) g.fx.spray('blobs', _v.set(a.pos.x + rand(-0.4, 0.4), a.pos.y + rand(0.5, 1.9), a.pos.z + rand(-0.4, 0.4)), 1, { speed: 0.5, up: 0.5, colors: PUFF, size: 0.035, life: 1.5, grav: -0.04, drag: 1.2 }); // (spores)
    }
    this._mine(dt, now, F);
    this._mesh(true); this._lastMesh(g.state === 'play' ? this.last : null);
  }

  // The host's game (offline: mine): who turns, the zones, who has won.
  _host(dt, now) {
    const g = this.game;
    if (!this.roles) {
      const pool = g.actors.filter((a) => a.alive && !a.rotten), n = pool.length >= 6 ? 2 : 1;
      this.sick = this.sick.filter((a) => a.alive && g.actors.includes(a));
      if (pool.length >= 2) while (this.sick.length < n) {
        const left = pool.filter((a) => !this.sick.includes(a));
        const a = left[(Math.random() * left.length) | 0];
        this.sick.push(a);
        const peer = a.isRemote ? g.net?._peerOf(a) : null;
        if (peer) this.assigned.push(peer);
      }
      if (this.turningIn() <= 0 && this.sick.length) {
        for (const a of this.sick) this._assign(a);
        this.assigned = this.assigned.slice(-6);
        this.roles = true; this.pickAt = now + 3;
      }
    } else if (this.rottenLeft() === 0 && now > this.pickAt) { // (every Rotten Titan has left the room)
      const pool = g.actors.filter((a) => a.alive && !a.rotten);
      if (pool.length >= 2) {
        const a = pool[(Math.random() * pool.length) | 0], peer = a.isRemote ? g.net?._peerOf(a) : null;
        if (peer) this.assigned = [...this.assigned, peer].slice(-6);
        this._assign(a); this.pickAt = now + 3;
      }
    }
    if (this.roles && !this.winner) while (this.zones.length < (this.finale ? 1 : ROT.open)) this._open(this.lastZone);
    // the zones: Fresh inside claim one; Rotten inside undo it; empty, it fades
    for (const Z of [...this.zones]) {
      let fresh = 0, rot = 0;
      for (const a of g.actors) if (a.alive && this.zoneOf(a) === Z) { if (a.rotten) rot++; else fresh++; }
      Z.state = fresh && rot ? 2 : fresh ? 1 : 0;
      if (Z.state === 1) Z.prog += dt * Math.min(2, 1 + 0.35 * (fresh - 1)) * (this.last ? LAST.claim : 1) * (1 + this.late()) * this.pace();
      else Z.prog = Math.max(0, Z.prog - dt * (Z.state === 2 ? ROT.drain : ROT.decay));
      if (Z.prog > 0) Z.worked = now;
      if (now - Math.max(Z.at, Z.worked) > ROT.move * (1 - 0.4 * this.late())) { this._close(Z); this._open(Z.pos); this.moved++; } // (nobody has got anywhere with it: it moves)
      else if (Z.prog >= ROT.claim) {
        this.claimed++; this.doneId = Z.id; this.lastZone = Z.pos.clone();
        if (this.claimed >= ROT.zones) { this.winner = 'fresh'; break; }
        this._close(Z);
        if (this.finale) { this.zones = []; this._open(Z.pos); break; } // (the fridge: only that)
        this._open(Z.pos);
      }
    }
    if (this.roles && !this.winner && this.freshLeft() === 0 && !g.actors.some((a) => !a.rotten && a.respawnAt && !a.isRemote)) this.winner = 'rotten';
  }
  _assign(a) { if (a.isRemote) { a.rotten = true; a.rotKind = 0; a.rotAt = this.game.time; a.color = ROT.color; } else this.turn(a); }
  // Online, everyone else: the host says.
  _guest() {
    const g = this.game, z = g.net?.hostRot;
    if (!z || z.id !== g.round.id) return;
    if (z.done !== this.doneId) { const Z = this.zones.find((k) => k.id === z.done); if (Z) this.lastZone = Z.pos.clone(); this.doneId = z.done; } // (where the last one was claimed: the cheer there)
    this.roles = z.roles; this.claimed = z.claimed; this.idx = z.idx; this.moved = z.moved;
    this.zones = z.zones.map((q) => { const Z = this.zones.find((k) => k.id === q.id) || { id: q.id, pos: new THREE.Vector3(q.x, q.y, q.z), at: g.time, worked: 0 }; Z.prog = q.prog; Z.state = q.state; return Z; });
    const me = g.player;
    if (me?.alive && !me.rotten && z.assigned.includes(g.net.myPeer)) { if (z.roles) this.turn(me); else this.sick = [me]; }
  }
  _close(Z) { this.zones = this.zones.filter((k) => k !== Z); }
  // Another one opens, somewhere new: well away from the open ones and from the one that just closed (from).
  _open(from = null) {
    const g = this.game, W = g.world, not = this.zones.map((Z) => Z.pos); if (from) not.push(from);
    let best = null, bd = -1;
    for (let i = 0; i < 24; i++) {
      const p = W.randomOpenSpot('floor', ROT.radius + 1), d = not.reduce((m, q) => Math.min(m, flat(p, q)), 999);
      if (d > bd) { bd = d; best = p; }
      if (d > 85) break;
    }
    this.zones.push({ id: ++this.idx, pos: new THREE.Vector3(best.x, best.y, best.z), prog: 0, state: 0, at: g.time, worked: 0 });
  }

  // What has just happened, told to whoever plays here.
  _news(now) {
    const g = this.game, P = g.player;
    if (P && !this.told && !this.roles && this.sick.includes(P)) { // I'm about to turn
      this.told = true; g.sfx.play('gurgle', null, 1);
      g.hud.banner('You feel funny...', "You're about to turn Rotten. Stay close to the others!", 3.4);
    }
    if (this.claimed > this.seenClaimed) { // a zone claimed: the breeze, a cheer (or a groan)
      this.seenClaimed = this.claimed;
      if (this.lastZone) this._breeze(this.lastZone);
      g.sfx.play(P && !P.rotten ? 'win' : 'thud', null, 0.7);
      if (P && this.claimed < ROT.zones - 1) g.hud.banner(`Zone ${this.claimed} of ${ROT.zones} claimed`, P.rotten ? 'The Fresh are getting away: guard the others!' : 'All the Fresh heal, and the Rotten are thrown back. On to another light!', 2.2);
    }
    if (this.idx > this.seenIdx) {
      const first = this.seenIdx === 0, moved = !first && this.moved > this.seenMoved;
      this.seenIdx = this.idx; this.seenMoved = this.moved;
      if (this.finale) { // the fridge
        this.fridgeT = 0;
        g.sfx.play('final', null, 0.9);
        if (P) g.hud.banner(moved ? 'The fridge has moved!' : 'The fridge is open!', P.rotten ? 'Their last chance: keep the Fresh out of it' : 'Get in and hold it: this one wins it', 3.4);
      } else if (first) { if (P && !P.rotten) g.hud.banner("You're Fresh!", 'Two zones are open at a time: claim them under the lights. Food can burst the Rotten: they come back, but it buys time', 4.2); }
      else if (moved && P) { g.hud.banner('A zone moved!', 'Nobody claimed it: find its light', 2); g.sfx.play('whirr', null, 0.6); }
    }
    // in a zone: a tick every second while it fills
    if (P?.alive && !P.rotten && now > this.tickAt && this.zoneOf(P)?.state === 1) { this.tickAt = now + 1; g.sfx.play('tick', null, 0.8); }
  }
  // A claimed zone: the Rotten are blown back and chilled, the Fresh in it are healed and fed.
  _breeze(at) {
    const g = this.game, fx = g.fx;
    _v.copy(at).y += 0.6;
    fx.spray('puffs', _v, 26, { speed: 17, up: 1.5, spread: 1, colors: COLD, size: 0.7, life: 0.7, grav: 0, drag: 3, grow: 1.6 });
    fx.spray('blobs', _v, 40, { speed: 15, up: 9, colors: COLD, size: 0.1, life: 0.9, grav: 0.6 });
    fx.burst('jump', at, 3); g.sfx.play('freeze', at, 1.2);
    if (this.claimed >= ROT.zones) this.inside = this.fresh().filter((a) => Math.hypot(a.pos.x - at.x, a.pos.z - at.z) <= ROT.radius + 1);
    for (const a of g.actors) {
      if (!a.alive || !g.authFor(a)) continue;
      const d = Math.hypot(a.pos.x - at.x, a.pos.z - at.z);
      if (a.rotten && d < BREEZE && Math.abs(a.pos.y - at.y) < 8) {
        _w.set(a.pos.x - at.x, 0, a.pos.z - at.z); if (_w.lengthSq() < 0.01) _w.set(1, 0, 0);
        a.knock(_w.normalize().multiplyScalar(16 * (1 - (d / BREEZE) * 0.5)).setY(6)); a.addSticky(0.35, 2.5);
      } else if (!a.rotten && d <= ROT.radius + 1) {
        const n = Math.min(60, a.maxHp - a.hp);
        a.heal(60); a.give('tomato', 2);
        if (a === g.player) { if (n > 1) g.feel.yum(n); g.hud.toast('Zone claimed: healed, and 2 tomatoes'); }
      } else if (!a.rotten && ROT.cheer && a.hp < a.maxHp) { // (1.9.1) the other Fresh, wherever they are
        const n = Math.min(ROT.cheer, a.maxHp - a.hp); a.heal(ROT.cheer); if (a === g.player && n > 1) g.feel.yum(n);
      }
    }
  }

  // ---------------------------------------------------------------- the pounce
  // (actors.js asks when a Rotten Titan dashes) Leaps at where they look; a bot at whom it's after.
  pounce(a, dir) {
    const K = kindOf(a), now = this.game.time;
    a.vel.x = dir.x * K.leap; a.vel.z = dir.z * K.leap; a.vel.y = Math.max(a.vel.y, K.up); a.onGround = false;
    a.dodgeReadyAt = now + K.cool; a.knockUntil = now + K.time; a.dashT = K.time;
    if (a === this.game.player) this.game.feel.pounce(); // (1.3.2)
  }
  _pounces(now) {
    const g = this.game;
    for (const a of g.actors) {
      const on = a.alive && a.rotten && a.dashT > 0;
      if (on && !a.wasPounce) { a.wasPounce = true; if (a !== g.player) g.sfx.play('growl', a.pos, 1.2); } // (1.3.2: your own: feel.js)
      else if (!on && a.wasPounce) {
        a.wasPounce = false;
        if (a.alive && a.rotKind === 2 && this.game.actors.some((o) => o.alive && !o.rotten && flat(o.pos, a.pos) < 9)) this.stink(a.pos, a);
      }
      if (!on || a.isFrozen()) continue;
      for (const o of g.actors) {
        if (!o.alive || o.rotten || Math.abs(o.pos.y - a.pos.y) > 2.3) continue;
        const dx = o.pos.x - a.pos.x, dz = o.pos.z - a.pos.z, d = Math.hypot(dx, dz);
        if (d > REACH * Math.max(1, kindOf(a).size)) continue;
        const B = (a.bitAt ||= new Map());
        if (now - (B.get(o) ?? -9) < 0.8) continue;
        B.set(o, now);
        this._bite(a, o, d > 0.05 ? dx / d : 0, d > 0.05 ? dz / d : 1);
      }
    }
  }
  _bite(a, o, x, z) {
    const g = this.game, K = kindOf(a), P = g.player;
    const at = o.center(_w).clone();
    if (g.time < (o.spawnShieldUntil || 0)) return;
    g.damage(o, K.bite * ROT.bite * (1 + 0.4 * this.late()), a, 'bite');
    const close = a === P && g.firstPerson; // (1.3.2: an arm's length from your own eyes: small bits, no smoke in the way)
    g.fx.spray('blobs', at, close ? 22 : 14, { speed: 7, up: 4, colors: PUFF, size: close ? 0.04 : 0.12, life: 0.6 });
    if (!close) g.fx.spray('puffs', at, 5, { speed: 2.5, up: 1.5, colors: PUFF, size: 0.5, life: 0.35, grav: 0, grow: 1.6 });
    if (a !== P) g.sfx.play('chomp', o.pos, o === P ? 1.2 : 0.9);
    if (o.alive && !o.isRemote) o.knock(_v.set(x * K.shove, 5, z * K.shove));
    if (!a.isRemote) { const s = a === P ? 0.12 : 0.25; a.vel.x *= s; a.vel.z *= s; /* (1.3.2: you stay where you caught it, and see it fly) */ a.dashT = Math.min(a.dashT, 0.06); a.knockUntil = g.time; }
    if (a === P) { a.bitN = (a.bitN || 0) + 1; a.bitWho = o; g.feel.bite(o); } // (1.3.2: your claws and jaws shut on it: pounce.js)
  }

  // ---------------------------------------------------------------- the Stinker's clouds
  stink(pos, by) {
    let c = this.clouds.find((k) => k.until < 0);
    if (!c) {
      if (this.clouds.length >= 6) c = this.clouds.reduce((x, y) => (x.until < y.until ? x : y));
      else {
        const disc = new THREE.Mesh(new THREE.CircleGeometry(CLOUD.r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7fb52a', transparent: true, opacity: 0.25, depthWrite: false, fog: false }));
        disc.renderOrder = 4; disc.visible = false;
        this.clouds.push(c = { disc, pos: new THREE.Vector3(), until: -1, tick: 0, acc: 0, by: null });
      }
    }
    c.pos.set(pos.x, groundHeight(pos.x, pos.z, pos.y + 0.6), pos.z);
    c.until = this.game.time + CLOUD.life; c.tick = 0.15; c.by = by; c.acc = 0;
    this.game.scene.add(c.disc); c.disc.position.copy(c.pos).y += 0.07;
    this.game.sfx.play('gurgle', c.pos, 0.9);
  }
  _stinkStep(dt) {
    const g = this.game, now = g.time;
    for (const c of this.clouds) {
      if (c.until < 0) { if (c.disc.parent) c.disc.parent.remove(c.disc); continue; }
      const left = c.until - now;
      if (left <= 0 || g.state === 'menu') { c.until = -1; c.disc.visible = false; continue; }
      const k = clamp(Math.min((CLOUD.life - left) / 0.3, left / 0.8), 0, 1);
      c.disc.visible = true; c.disc.scale.setScalar(0.4 + 0.6 * k); c.disc.material.opacity = 0.3 * k;
      for (c.acc += dt * 13; c.acc >= 1; c.acc--) {
        const an = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * CLOUD.r * 0.9;
        g.fx.spray('puffs', _v.set(c.pos.x + Math.cos(an) * r, c.pos.y + rand(0.2, 1.6), c.pos.z + Math.sin(an) * r), 1, { speed: 0.5, up: 0.6, colors: STINK, size: 0.5, life: 1.2, grav: -0.05, drag: 1, grow: 0.3 });
      }
      if ((c.tick -= dt) > 0) continue;
      c.tick += CLOUD.every;
      for (const o of g.actors) {
        if (!o.alive || o.rotten || !g.authFor(o) || Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) > CLOUD.r || Math.abs(o.pos.y - c.pos.y) > 3) continue;
        if (!g.spared(o, c.by)) o.addSticky(0.3, 0.7);
        g.damage(o, CLOUD.dmg, c.by, 'stink', { dot: true });
      }
    }
  }

  // ---------------------------------------------------------------- the last stand
  _lastStand(F, dt, auth) {
    const g = this.game, P = g.player;
    if (g.state === 'drop') return; // (1.4.2: a match carried on with starts in it: the last one Fresh was healed a second time)
    this.most = this.roles ? Math.max(this.most, F.length) : 0;
    const one = this.roles && g.state === 'play' && F.length === 1 && this.most >= 3 && !g.actors.some((a) => !a.rotten && a.respawnAt && !a.isRemote) ? F[0] : null;
    if (one !== this.lastFor) { this.lastFor = one; this.lastT = 0; }
    if (!one) { this.last = null; return; }
    if (this.last === one || (this.lastT += dt) < 0.35) return;
    this.last = one;
    if (g.authFor(one)) {
      one.hp = one.maxHp; one.stamina = 100;
      if (!one.inv.some((s) => s && s.id !== 'peel')) one.give('tomato', 2);
      for (const s of one.inv) if (s) s.inf = true;
      one._refreshHeld?.();
    }
    g.fx.burst('tele', one.center(_w), 1.6);
    g.sfx.play('final', null, 0.9);
    if (P) g.hud.banner(one === P ? 'Last one Fresh!' : `${esc(one.name)} is the last one Fresh!`, one === P ? "Full health, tougher, stronger, endless food. But they can all see you!" : P.rotten ? 'The golden light shows you where. Finish it!' : '', 3.6);
  }
  // A golden light over the last Fresh Titan (not your own: it'd be in your way).
  _lastMesh(a) {
    const g = this.game;
    if (!a || a === g.player) { if (this.lastLight) this.lastLight.visible = false; return; }
    if (!this.lastLight) {
      this.lastLight = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.1, 60, 14, 1, true).translate(0, 30, 0), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false }));
      this.lastLight.renderOrder = 6;
    }
    if (!this.lastLight.parent) g.scene.add(this.lastLight);
    this.lastLight.visible = true; this.lastLight.position.copy(a.pos);
    this.lastLight.material.opacity = (0.36 + Math.sin(g.time * 4) * 0.08) * clamp((flat(g.camera.position, a.pos) - 2) / 4, 0.1, 1);
  }

  // ---------------------------------------------------------------- what only I see and hear
  _mine(dt, now, F) {
    const g = this.game, P = g.player, on = !!P && g.state === 'play' && this.roles && !this.winner;
    this._cards(on && !P.alive && P.rotten && P.respawnAt > now); // (1.3.3: the Big Mould too, it never got to pick)
    if (!on || !P.alive) { this._marks(null); if (this.near) { this.near = 0; g.hud.mould?.(0); } return; }
    const M = { prey: null, rot: null };
    this.zones.forEach((Z, i) => { M['zone' + i] = this._zoneMark(P, Z, i); });
    let k = 0;
    if (P.rotten) {
      let prey = this.last, bd = Infinity;
      if (!prey) for (const a of F) { const d = a.pos.distanceToSquared(P.pos); if (d < bd) { bd = d; prey = a; } }
      const t = (now - this.pingAt) % (PING[0] + PING[1]);
      if (prey && (this.last || t < PING[0])) {
        if (!this.pinged) { this.pinged = true; g.sfx.play('sniff', null, 0.45); }
        M.prey = Object.assign(this.preyMark ||= { icon: ICON.prey, color: '#ff8fc8', label: 'Fresh', pulse: true }, { pos: prey.pos, actor: prey });
      } else this.pinged = false;
      // the scent they leave behind
      if ((this.scentT -= dt) <= 0) {
        this.scentT = 0.4;
        for (const a of F) if (a.onGround && Math.hypot(a.vel.x, a.vel.z) > 1.5 && flat(a.pos, P.pos) < 55) g.fx.spray('puffs', _v.set(a.pos.x, a.pos.y + 0.45, a.pos.z), 1, { speed: 0.15, up: 0.12, colors: SCENT, size: 0.12, life: 4.5, grav: 0, drag: 1, grow: 0.02 });
      }
    } else {
      let foe = null, fd = NEAR;
      for (const a of g.actors) if (a.alive && a.rotten) { const d = a.pos.distanceTo(P.pos); if (d < fd) { fd = d; foe = a; } }
      k = foe ? clamp((NEAR - fd) / (NEAR - 5), 0, 1) : 0;
      if (foe && fd < 17) M.rot = Object.assign(this.rotMark ||= { icon: ICON.rot, color: ROT.color, label: '', kind: 'danger', edge: true, near: 0 }, { pos: foe.pos, actor: foe });
      if (k > 0 && !g.paused && (this.beatT -= dt) <= 0) { this.beatT = 1.15 - 0.75 * k; g.feel._hear('heart', null, 0.25 + 0.6 * k); }
    }
    if (Math.abs(k - this.near) > 0.02 || (!k && this.near)) { this.near = k; g.hud.mould?.(k); }
    this._marks(M);
  }
  _zoneMark(P, Z, i) {
    const f = this.finale, m = ((this.zoneM ||= [])[i] ||= { up: 5, near: ROT.radius, pos: null });
    m.pos = Z.pos; m.icon = f ? ICON.fridge : ICON.zone;
    m.color = Z.state === 2 ? '#ff5a4a' : Z.state === 1 ? '#3fd23a' : f ? '#7fd6ff' : '#ffb800';
    m.label = P.rotten ? (Z.state ? 'Stop them!' : 'Guard it') : f ? 'Get in!' : 'Claim it'; m.pulse = Z.state > 0 || f;
    return m;
  }
  _marks(M) { const f = this.game.feel; for (const id of ['zone0', 'zone1', 'zone2', 'prey', 'rot']) f?.marker?.(id, M?.[id] || null); }

  // Down: three cards to pick what to come back as (1, 2, 3, a click or a tap). (1.3.3) A Big Mould that picks none
  // stays one, and so does one that takes its pick back.
  _cards(on) {
    if (!on) { if (this.cards && !this.cards.hidden) this.cards.hidden = true; return; }
    if (!this.cards) {
      const el = this.cards = document.createElement('div');
      el.className = 'fx-kinds'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Come back as');
      el.innerHTML = `<p>Come back as</p>${KINDS.slice(1).map((K, i) => `<button type="button" data-k="${i + 1}"><kbd>${i + 1}</kbd><i>${K.icon}</i><b>${K.name}</b><span>${K.what}</span></button>`).join('')}<small>Pick none to stay the Big Mould</small>`;
      el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this._choose(+b.dataset.k); });
      addEventListener('keydown', (e) => { const m = /^(?:Digit|Numpad)([1-3])$/.exec(e.code); if (m && !el.hidden && !e.target?.closest?.('input, textarea')) this._choose(+m[1]); });
      document.body.append(el);
      el.hidden = true;
    }
    const P = this.game.player, s = P.respawnAt > 0 ? Math.max(1, Math.ceil(P.respawnAt - this.game.time)) : 0;
    if (this.cardsIn !== s) { this.cardsIn = s; this.cards.querySelector('p').textContent = s ? `Come back in ${s} s as` : 'Come back as'; } // (1.3.4)
    if (!this.cards.hidden) return;
    this.cards.hidden = false; this.wasMould = P.rotKind === 0; this.cards.querySelector('small').hidden = !this.wasMould;
    if (this.wasMould) this._pressed(0); else this._choose(this.pick > 0 ? this.pick : P.rotKind || 1, true);
  }
  _choose(k, quiet = false) {
    const P = this.game.player;
    if (!quiet && this.wasMould && P?.rotKind === k) k = 0;
    this.pick = k; if (P && !P.alive && P.rotten) P.rotKind = k;
    this._pressed(k);
    if (!quiet) this.game.sfx.play('pickup', null, 0.7);
  }
  _pressed(k) { for (const b of this.cards.querySelectorAll('button')) { const on = +b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } }

  // ---------------------------------------------------------------- how they look
  trail(pos) { this.game.fx.spray('puffs', pos, 2, { speed: 1.2, up: 0.6, colors: PUFF, size: 0.2, life: 0.45, grav: 0, drag: 3, grow: 0.3 }); } // (behind a pounce)
  _puff(pos, n) { this.game.fx.spray('puffs', _v.copy(pos).setY(pos.y + 0.8), n, { speed: 3.5, up: 2.2, colors: PUFF, size: 0.3, life: 0.6, grav: -0.05, drag: 3, grow: 0.5 }); this.game.fx.spray('blobs', _v, n * 2, { speed: 4, up: 3.5, colors: PUFF, size: 0.06, life: 0.8, grav: 0.25, drag: 1.5 }); }
  // Green skin, yellow eyes, mushrooms growing out of them, and their kind's size; or back to who they were.
  look(a) {
    const want = a.rotHold ?? (a.rotten ? 1 + (a.rotKind | 0) : 0); // (1.4.4: rotHold: as a replay shows them, highlights.js)
    if ((a.rotLook || 0) === want || !a.rig) return;
    const was = a.rotLook || 0, rig = a.rig, K = want ? KINDS[want - 1] || KINDS[1] : null;
    if (!was) a.rotScale = rig.object.scale.x;
    a.rotLook = want;
    dress(rig, a.skinId, K ? { ...a.who, rotten: true, tone: K.tone } : a.who);
    rig.object.scale.setScalar((a.rotScale || 1) * (K ? K.size : 1));
    if (a.shrooms) { for (const m of a.shrooms) m.parent?.remove(m); a.shrooms = null; }
    if (K) {
      const G = { head: headShrooms(K, a.skinId, rig.wearLo || rig.wear), chest: shrooms(K) }, boss = K.id === 'mould';
      a.shrooms = ['head', 'chest'].map((n) => { const m = new THREE.Mesh(G[n], shroomMat()); m.castShadow = !!rig.shadows; if (boss) m.userData.boss = true; rig.bones[n].add(m); return m; });
    }
    rig.setShadows(rig.shadows);
  }

  // ---------------------------------------------------------------- bots
  // Where a bot goes in this mode. Sets b.goal and b.goalKind, or leaves them alone.
  think(b, now, armed) {
    const g = this.game, a = b.a;
    if (g.state !== 'play') return;
    if (a.rotten) {
      let prey = null, pd = Infinity;
      for (const o of g.actors) {
        if (!o.alive || o.rotten) continue;
        let d = o.pos.distanceTo(a.pos) - (this.zoneOf(o, 9) ? 25 : 0) - (o.hp < 80 ? 6 : 0); // (whoever is claiming the zone first, then the weak)
        for (const x of g.brains.values()) if (x !== b && x.prey === o && x.a.alive) d += 8; // (not all after the same one)
        if (d < pd) { pd = d; prey = o; }
      }
      b.prey = prey;
      if (!prey) return;
      const d = flat(prey.pos, a.pos), K = kindOf(a), lead = Math.min(1, d / 16) * b.skill;
      b.goal = _q.copy(prey.pos).addScaledVector(prey.vel, lead).clone(); b.goal.y = prey.pos.y; b.goalKind = 'hunt';
      const far = K.leap * K.time * 1.25;
      if (now >= a.dodgeReadyAt && a.stamina >= 30 && d > 1.5 && d < far && Math.abs(prey.pos.y - a.pos.y) < 2 && Math.random() < 0.42 + b.skill * 0.16 && hasLineOfSight(a.headPos(_v), prey.headPos(_w))) {
        const t = d / K.leap;
        b.dodgeX = prey.pos.x + prey.vel.x * t * b.skill - a.pos.x; b.dodgeZ = prey.pos.z + prey.vel.z * t * b.skill - a.pos.z; b.pendingDodge = true;
      }
      return;
    }
    if (!this.roles) return;
    const Z = this._zoneFor(b);
    let th = null, td = Infinity, close = 0, mates = 0;
    for (const o of g.actors) {
      if (!o.alive || o === a) continue;
      const d = o.pos.distanceTo(a.pos);
      if (o.rotten) { if (d < 15) close++; if (d < td) { td = d; th = o; } } else if (d < 12) mates++;
    }
    const inZone = !!Z && this.zoneOf(a, 6) === Z, last = a === this.last;
    const brave = armed && a.hp > a.maxHp * (last ? 0.3 : 0.45) && close <= 1 + mates * 0.6 + (last ? 1 : 0); // (food in hand, healthy, not outnumbered: stand and fight)
    const run = inZone ? (brave ? 3.5 : 8 + (1 - b.skill) * 3) : brave ? 6 : 12 + b.skill * 3;
    if (!armed && b.goalKind === 'item' && td > 9) return; // (nothing to throw: food first)
    if (th && td < run) {
      _w.set(a.pos.x - th.pos.x, 0, a.pos.z - th.pos.z).normalize();
      if (Z) { _q.set(Z.pos.x - a.pos.x, 0, Z.pos.z - a.pos.z).normalize(); if (_q.dot(_w) > -0.2) _w.addScaledVector(_q, 0.4).normalize(); } // (away, and round toward the zone if that's not toward them)
      const B = FLOOR_BOUNDS;
      b.goal = new THREE.Vector3(clamp(a.pos.x + _w.x * 16, B.minX + 4, B.maxX - 4), a.pos.y, clamp(a.pos.z + _w.z * 16, B.minZ + 4, B.maxZ - 4)); b.goalKind = 'flee';
      if (td < 7 && now >= a.dodgeReadyAt && Math.random() < 0.15 + b.skill * 0.7) { b.dodgeX = _w.x + rand(-0.6, 0.6); b.dodgeZ = _w.z + rand(-0.6, 0.6); b.pendingDodge = true; }
    } else if (Z && !(brave && Z.state === 2 && inZone)) { b.goal = Z.pos.clone(); b.goalKind = 'zone'; } // (a Rotten Titan in our zone: fight it out)
    else if (Z) { b.goal = null; b.goalKind = null; }
  }

  // (1.3.2) Which of the open zones a Fresh bot goes for: a near one, one that's well on its way, not one with the Rotten round
  // it, not all of them the same one; and it doesn't change its mind for little.
  _zoneFor(b) {
    const a = b.a, all = this.zones;
    if (all.length < 2) { b.zid = all[0]?.id; return all[0] || null; }
    let best = null, bs = Infinity, fresh = 0;
    for (const o of this.game.actors) if (o.alive && !o.rotten) fresh++;
    for (const Z of all) {
      let s = flat(Z.pos, a.pos) - Z.prog * 3 - (b.zid === Z.id ? 15 : 0), n = 0;
      for (const o of this.game.actors) {
        if (!o.alive || o === a) continue;
        const d = flat(o.pos, Z.pos);
        if (o.rotten) { if (d < 18) s += 12; } else if (d < 9 || this.game.brains.get(o)?.zid === Z.id) n++;
      }
      if (n >= Math.max(1, Math.ceil(fresh / all.length))) s += 25; // (enough of them there)
      if (s < bs) { bs = s; best = Z; }
    }
    b.zid = best.id;
    return best;
  }

  // ---------------------------------------------------------------- the winner screen
  // [icon, what, who, how much]: only what somebody earned.
  awards() {
    const rows = [], all = [...this.book].filter(([a]) => this.game.actors.includes(a));
    const best = (key, icon, what, say) => {
      let w = null;
      for (const [a, s] of all) if (s[key] > 0 && (!w || s[key] > w[1])) w = [a, s[key]];
      if (w && say(w[1])) rows.push({ icon, what, actor: w[0], n: say(w[1]) });
    };
    const time = (s) => (s >= 5 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '');
    best('fresh', '🥬', 'Fresh the longest', time);
    best('zone', '🚩', 'Zone hero', (s) => (s >= 3 ? `${Math.round(s)} s in zones` : ''));
    best('bursts', '💥', 'Mould buster', (n) => `${n} burst`);
    best('bites', '🍄', 'Best hunter', (n) => `${n} caught`);
    return rows;
  }

  // ---------------------------------------------------------------- the zone
  // A ring on the floor that fills as it's claimed, and a tall beam of light to find it by; the last one has the
  // fridge hanging over it.
  _mesh(on) {
    const g = this.game, pool = (this.zoneMeshes ||= []), F = this.fridge, over = g.state === 'over' && this.winner, live = on && !over ? this.zones : [];
    for (let i = live.length; i < pool.length; i++) pool[i].visible = false;
    live.forEach((Z, i) => this._ring(Z, (pool[i] ||= this._makeRing())));
    if (live.length && this.finale) { this._hang(live[0]); return; }
    if (!F) return;
    const at = this.zones[0]?.pos;
    if (on && at && over && this.winner === 'fresh' && F.visible && g.time - (this.fridgeAt ?? 0) < 4) { // (won: the door shuts, and off it goes)
      const u = g.time - this.fridgeAt;
      F.userData.door.rotation.y = -2.1 * Math.max(0, 1 - u / 0.4); F.position.y = at.y + HANG * (this.fit || 1) + Math.max(0, u - 0.5) ** 2 * 7;
    } else F.visible = false;
  }
  _makeRing() {
    // (solid colours, not added light: the kitchen floor is white, where added light can't be seen)
    const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
    const m = new THREE.Group(), S = (this.ringShapes ||= {
      ring: new THREE.RingGeometry(ROT.radius - 0.9, ROT.radius, 64).rotateX(-Math.PI / 2), disc: new THREE.CircleGeometry(ROT.radius - 0.9, 64).rotateX(-Math.PI / 2),
      wall: new THREE.CylinderGeometry(ROT.radius, ROT.radius, 1.6, 64, 1, true).translate(0, 0.8, 0), // (a low glowing fence: where it starts)
      beam: new THREE.CylinderGeometry(1.6, 2.8, 120, 20, 1, true).translate(0, 60, 0), core: new THREE.CylinderGeometry(0.5, 0.9, 120, 12, 1, true).translate(0, 60, 0),
    });
    const ring = new THREE.Mesh(S.ring, mat('#ffb800', 0.95)), fill = new THREE.Mesh(S.disc, mat('#3fd23a', 0.55)), floor = new THREE.Mesh(S.disc, mat('#ffb800', 0.16));
    const wall = new THREE.Mesh(S.wall, mat('#ffb800', 0.28)), beam = new THREE.Mesh(S.beam, mat('#ffb800', 0.38)), core = new THREE.Mesh(S.core, mat('#fff6c8', 0.7));
    ring.position.y = 0.09; fill.position.y = 0.11; floor.position.y = 0.08;
    ring.renderOrder = 4; fill.renderOrder = 5; wall.renderOrder = 6; beam.renderOrder = 6; core.renderOrder = 7;
    m.add(ring, fill, floor, wall, beam, core);
    m.userData = { ring, fill, floor, beam, wall, core };
    return m;
  }
  _ring(Z, m) {
    const g = this.game;
    if (!m.parent) g.scene.add(m);
    const { ring, fill, floor, beam, wall, core } = m.userData, t = g.time, k = Math.min(1, Z.prog / ROT.claim), last = this.finale;
    m.visible = true;
    m.position.copy(Z.pos);
    const col = Z.state === 2 ? '#ff3b3b' : Z.state === 1 ? '#2fc42a' : last ? '#5cc8f5' : '#ffb800'; // (gold: free, blue: the fridge; green: being claimed; red: a Rotten Titan is in it)
    ring.material.color.set(col); beam.material.color.set(col); floor.material.color.set(col); wall.material.color.set(col); core.material.color.set(last ? '#e6f8ff' : '#fff6c8');
    fill.scale.setScalar(Math.max(0.001, k));
    ring.material.opacity = 0.75 + Math.sin(t * 5) * 0.2;
    wall.material.opacity = 0.22 + Math.sin(t * 3) * 0.08;
    if (last && this.fitFor !== Z.id) { // (how much room there is over the zone: under the table it's a small fridge, hanging lower)
      this.fitFor = Z.id;
      let up = 40;
      for (const [x, z] of [[0, 0], [4, 4], [4, -4], [-4, 4], [-4, -4]]) up = Math.min(up, raycastWorld(_v.set(Z.pos.x + x, Z.pos.y + 1.8, Z.pos.z + z), _w.set(0, 1, 0), 40) + 1.8);
      this.fit = clamp((up - 1) / (HANG + 13.5), 0.35, 1);
    }
    const away = clamp((flat(g.camera.position, m.position) - 2.5) / 4, 0, 1); // (standing in the light: it doesn't tint everything)
    beam.material.opacity = (0.32 + Math.sin(t * 2.5) * 0.06 + (Z.state ? 0.1 : 0)) * (0.12 + 0.88 * away); core.material.opacity = 0.7 * away;
    beam.scale.set(1, last ? HANG * this.fit / 120 : 1, 1); core.visible = !last; // (the fridge: only under it)
  }
  // The fridge over the last zone: it comes down out of the sky, then hangs there, bobbing.
  _hang(Z) {
    const g = this.game, t = g.time, F = (this.fridge ||= makeFridge());
    if (!F.parent) g.scene.add(F);
    if (this.fridgeT < 0) this.fridgeT = 0;
    if (!g.paused) this.fridgeT += Math.min(0.05, Math.max(0, t - (this.fridgeAt ?? t))); this.fridgeAt = t;
    const u = Math.min(1, this.fridgeT / 1.3), e = 1 - (1 - u) ** 3;
    F.visible = true;
    F.position.set(Z.pos.x, Z.pos.y + HANG * this.fit + (1 - e) * 60 + Math.sin(t * 1.4) * 0.35 * e, Z.pos.z);
    F.rotation.y = t * 0.5; F.scale.setScalar(1.5 * this.fit);
    F.userData.door.rotation.y = -2.1 * Math.min(1, Math.max(0, (this.fridgeT - 1.2) / 0.5));
  }
}

// ---------------------------------------------------------------- things to build
let SHROOM_MAT = null;
const shroomMat = () => (SHROOM_MAT ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
const SHROOMS = new Map();
const paint = (g, hex, dark = 1) => { // one colour, a little darker toward the bottom
  const c = new THREE.Color(hex), p = g.attributes.position, a = new Float32Array(p.count * 3);
  g.computeBoundingBox(); const y0 = g.boundingBox.min.y, h = g.boundingBox.max.y - y0 || 1;
  for (let i = 0; i < p.count; i++) { const k = dark + (1 - dark) * ((p.getY(i) - y0) / h); a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
};
// One mushroom, r wide, standing on the origin: a bent stem, a round cap with pale spots.
function shroom(r, cap) {
  const h = r * 1.15, parts = [];
  parts.push(paint(new THREE.CylinderGeometry(r * 0.3, r * 0.42, h, 9, 1, true).translate(0, h / 2, 0), '#efe3c2', 0.7));
  const pts = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(Math.PI / 2 - a) * r, Math.sin(Math.PI / 2 - a) * r * 0.72)); }
  pts.push(new THREE.Vector2(r * 0.86, -r * 0.1), new THREE.Vector2(r * 0.28, r * 0.04));
  parts.push(paint(new THREE.LatheGeometry(pts.reverse(), 16).translate(0, h * 0.92, 0), cap, 0.62));
  for (let i = 0; i < 6; i++) { // (spots: flat little domes lying on the cap)
    const an = i * 2.4 + 0.5, u = i === 0 ? 0.12 : 0.5 + 0.22 * (i % 2), s = r * (0.13 + 0.05 * (i % 3));
    const n = new THREE.Vector3(Math.sin(u * 1.35) * Math.cos(an), Math.cos(u * 1.35) * 1.35, Math.sin(u * 1.35) * Math.sin(an)).normalize();
    const d = new THREE.SphereGeometry(s, 8, 5).scale(1, 0.35, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n));
    parts.push(paint(d.translate(Math.sin(u * 1.35) * Math.cos(an) * r, h * 0.92 + Math.cos(u * 1.35) * r * 0.72, Math.sin(u * 1.35) * Math.sin(an) * r), '#fff3d6'));
  }
  return mergeGeometries(parts);
}
// A kind's mushrooms: on the shoulders and back, and on the head (each in that bone's own space).
export const warmKinds = () => KINDS.map((K) => () => shrooms(K)); // (1.2: made ahead: warmup.js)
const sizeOf = (K) => (K.id === 'mould' ? 1.45 : K.id === 'lump' ? 1.2 : 1), UP = new THREE.Vector3(0, 1, 0);
// (1.3.5: one is modelled for each colour of cap, the others are copies of it in their own size)
const CAPS = new Map(), copyOf = (r, cap) => { let g = CAPS.get(cap); if (!g) CAPS.set(cap, g = shroom(1, cap)); return g.clone().scale(r, r, r); };
const growOn = (K, list, bone) => mergeGeometries(list.map(([p, n, r]) => copyOf(r * sizeOf(K), K.cap).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, n.normalize())).translate(p.x - bone.x, p.y - bone.y, p.z - bone.z)));
function shrooms(K) {
  let S = SHROOMS.get(K.id);
  if (S) return S;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  S = growOn(K, [[V(0.17, 1.45, -0.03), V(0.5, 1, -0.2), 0.075], [V(-0.18, 1.44, -0.05), V(-0.6, 1, -0.4), 0.06], [V(-0.06, 1.33, -0.13), V(-0.2, 0.7, -1), 0.09], [V(0.1, 1.2, -0.13), V(0.3, 0.5, -1), 0.06]], BONE_REST.chest);
  SHROOMS.set(K.id, S);
  return S;
}
// (1.3) Every skin has a head of its own: a ray from outside finds where each mushroom stands on it.
const SPOTS = [[0.62, 0.72, 0.1, 0.075], [-0.5, 0.85, -0.15, 0.1], [-0.85, 0.42, 0.2, 0.05], [0.3, 0.75, -0.6, 0.065]], BOSS_SPOTS = [[0.08, 0.99, 0.05, 0.15], [0.9, 0.25, -0.1, 0.05]];
const SEATS = new Map();
// (1.3.5) Found once for each skin, in one go over its triangles (three.js's own way took a frame's time for every kind of
// Rotten on every head, in the middle of the fight), and before the first bite: see step.
function seats(skin, wear) {
  let L = SEATS.get(skin); if (L) return L;
  const P = wear.geometry.attributes.position.array, I = wear.geometry.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  L = [...SPOTS, ...BOSS_SPOTS].map(([x, y, z, r], k) => {
    const d = new THREE.Vector3(x, y, z).normalize(), dx = -d.x, dy = -d.y, dz = -d.z, ox = HEAD_C.x + d.x * 0.6, oy = HEAD_C.y + d.y * 0.6, oz = HEAD_C.z + d.z * 0.6; let near = 0.55, at = -1;
    for (let i = 0; i < I.length; i += 3) { // (the nearest triangle the ray goes into from outside)
      const A = I[i] * 3, B = I[i + 1] * 3, C = I[i + 2] * 3, ax = P[A], ay = P[A + 1], az = P[A + 2], ex = P[B] - ax, ey = P[B + 1] - ay, ez = P[B + 2] - az, fx = P[C] - ax, fy = P[C + 1] - ay, fz = P[C + 2] - az;
      const px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz; if (det < 1e-12) continue;
      const tx = ox - ax, ty = oy - ay, tz = oz - az, u = tx * px + ty * py + tz * pz; if (u < 0 || u > det) continue;
      const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, v = dx * qx + dy * qy + dz * qz; if (v < 0 || u + v > det) continue;
      const t = (fx * qx + fy * qy + fz * qz) / det; if (t > 0 && t < near) { near = t; at = i; }
    }
    if (at < 0) return null;
    a.fromArray(P, I[at] * 3); b.fromArray(P, I[at + 1] * 3); c.fromArray(P, I[at + 2] * 3);
    const n = b.sub(a).cross(c.sub(a)).normalize(), h = n.y;
    return { boss: k >= SPOTS.length, s: [new THREE.Vector3(ox + dx * near, oy + dy * near, oz + dz * near).addScaledVector(d, -0.006), n.clone().lerp(d, 0.4).setY(Math.max(0.1, h + 0.3)), r] };
  }).filter(Boolean);
  SEATS.set(skin, L); return L;
}
function headShrooms(K, skin, wear) {
  const key = `${K.id}|${skin}`; let S = SHROOMS.get(key);
  if (S) return S;
  const list = seats(skin, wear).filter((e) => !e.boss || K.id === 'mould').map((e) => [e.s[0], e.s[1].clone(), e.s[2]]);
  S = list.length ? growOn(K, list, BONE_REST.head) : new THREE.BufferGeometry();
  SHROOMS.set(key, S);
  return S;
}
// The fridge: cream enamel, a chrome handle, its door on a hinge, a cold light and food on the shelves inside.
function makeFridge() {
  const W = 5, H = 8.6, D = 4.2, T = 0.35;
  const box = (w, h, d, x, y, z, c, k = 0.86) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, k);
  const shell = [
    box(T, H, D, -W / 2 + T / 2, H / 2, 0, '#f7efdc'), box(T, H, D, W / 2 - T / 2, H / 2, 0, '#f7efdc'),
    box(W, T, D, 0, T / 2, 0, '#e9dfc6'), box(W, T, D, 0, H - T / 2, 0, '#fff8e8'), box(W, H, T, 0, H / 2, -D / 2 + T / 2, '#f0e6cf'),
    box(W * 0.8, 0.25, D * 0.7, 0, -0.12, 0, '#a9dcee'),
  ];
  const food = [['#e8352c', -1.3, 0.6], ['#ff9a1f', 0.1, 0.5], ['#7cc33a', 1.3, 0.55], ['#f5d04a', -0.9, 0.5], ['#8a4fc0', 0.8, 0.6], ['#e8352c', -1.2, 0.45], ['#f3f3f3', 0.3, 0.55], ['#ff9a1f', 1.4, 0.45]];
  food.forEach(([c, x, r], i) => { const y = [1, 1, 1, 3.4, 3.4, 5.8, 5.8, 5.8][i]; shell.push(paint(new THREE.SphereGeometry(r, 14, 10).translate(x, y + r - 0.35, -0.2), c, 0.7)); });
  for (const y of [2.9, 5.3]) shell.push(box(W - T * 2, 0.1, D - T * 2, 0, y - 0.1, 0.1, '#cfe6ee'));
  const g = new THREE.Group(), enamel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05 });
  const body = new THREE.Mesh(mergeGeometries(shell), enamel);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(W - T * 2.2, H - T * 2.2, 0.05).translate(0, H / 2, -D / 2 + T + 0.04), new THREE.MeshBasicMaterial({ color: '#dff6ff', fog: false }));
  const door = new THREE.Group(); door.position.set(-W / 2, 0, D / 2);
  const slab = [box(W, H, 0.4, W / 2, H / 2, 0.2, '#fff8e8'), box(W * 0.92, 0.09, 0.44, W / 2, H * 0.68, 0.2, '#cbbf9f'), box(W - 0.8, H - 0.9, 0.06, W / 2, H / 2, -0.02, '#dcecf2')];
  for (const [y, h] of [[H * 0.78, 1.1], [H * 0.5, 1.8]]) slab.push(paint(new THREE.CylinderGeometry(0.11, 0.11, h, 10).translate(W - 0.55, y, 0.62), '#c4ccd4', 0.8), box(0.16, 0.16, 0.3, W - 0.55, y + h / 2 - 0.1, 0.48, '#9aa4ae'), box(0.16, 0.16, 0.3, W - 0.55, y - h / 2 + 0.1, 0.48, '#9aa4ae'));
  door.add(new THREE.Mesh(mergeGeometries(slab), enamel));
  g.add(body, glow, door); g.userData.door = door; g.scale.setScalar(1.5);
  return g;
}
