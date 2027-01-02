// Carrying on with your match after the page went away (1.2): a crash, a reload, a closed tab.
//
// While you play against bots a small note of the match (who's where, their health, food, utensils, splats, the soap,
// the zones, the pots) is kept in the browser: every few seconds, and as the page goes into the background. The menu
// offers it when it finds one. It's a note, not a recording: splats on the floor and food in the air are not in it, and
// you start again with a 3-2-1. Online the match is the room's; there only the room's name is kept, to go back to.
import * as THREE from 'three';
import { FOODS } from './foods.js';
import { UTENSIL_BY_ID, isLegendary } from './utensils.js';
import { ROT } from './rotten.js';
import { TRAITS, BOT_LEVELS } from './bots.js';
import { MAPS } from './world.js';
import { key } from './who.js';

const KEY = 'tt-match', ROOM = 'tt-room', V = 1;
const EVERY = 2500, KEEP_FOR = 3 * 3600e3, ROOM_FOR = 10 * 60e3; // ms: between two notes; how long a match, and a room, are worth going back to
const TRIES = 3, STEADY = 30; // carried on this often without STEADY seconds of play in between: it's that match that stops the game
const COUNT = 3.6; // s: a 3, a 2 and a 1
const r = (v) => Math.round(v * 100) / 100, num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const read = (k) => { try { return JSON.parse(localStorage.getItem(key(k))); } catch { return null; } };
const write = (k, v) => { try { if (v) localStorage.setItem(key(k), typeof v === 'string' ? v : JSON.stringify(v)); else localStorage.removeItem(key(k)); return true; } catch { return false; } };
const xyz = (p) => [r(p.x), r(p.y), r(p.z)], vec = (a) => new THREE.Vector3(num(a?.[0]), num(a?.[1]), num(a?.[2]));
const plain = (o) => { const n = {}; for (const [k, v] of Object.entries(o || {})) if (v === null || typeof v !== 'object' && typeof v !== 'function') n[k] = typeof v === 'number' ? r(v) : v; return n; };

// ---- the note
export function note(g, opts, extra = {}) {
  const now = g.time, left = (t) => r(Math.max(0, num(t) - now)), at = (a) => (a ? g.actors.indexOf(a) : -1);
  const T = g.tide, A = g.arena, R = A.rot, P = g.pots, U = g.utensils, L = g.world.landmark;
  const S = {
    v: V, at: Date.now(), opts: plain({ ...opts, loadout: null, potMenu: null }), map: g.world.mapId, mode: g.mode, team: g.teamSize, level: g.botLevel, ...extra,
    loadout: opts.loadout || null, potMenu: g.potMenu || null,
    tide: { x: r(T.x), z: r(T.z), r: r(T.r), dps: T.dps, phase: T.phase, mode: T.mode, t: r(T.t), to: T.to && plain(T.to), from: T.from && plain(T.from), dropped: T.dropped, longer: !!T.longer },
    sides: g.maxSides, final: !!g.finalBite, run: plain(g.drama.run), shown: plain(g.drama.shown), nem: at(g.player.nemesis),
    tomato: L ? [L.hp, L.alive ? 1 : 0] : null, dropping: g.state === 'drop' ? 1 : 0,
    who: g.actors.map((a) => {
      const B = g.brains.get(a);
      return {
        n: a.name, s: a.skinId, w: a.who, c: a.color, o: a.ownColor || null, t: a.team ?? null, p: xyz(a.pos), y: r(a.yaw), on: a.alive ? 1 : 0,
        h: [r(a.hp), a.maxHp, r(a.glaze), r(a.stamina)], k: a.kills, pl: a.placement, inv: a.inv.map((s) => (s ? plain(s) : null)), sel: a.sel,
        u: a.utensils.map((id, i) => (id ? [id, a.uStates[i].goldUntil ? left(a.uStates[i].goldUntil) : 0] : null)), us: a.uSel, ul: a.uLast ?? 0,
        alt: Object.fromEntries(Object.entries(a.altReadyAt).map(([k, t]) => [k, left(t)]).filter((e) => e[1] > 0)),
        back: a.respawnAt ? left(a.respawnAt) + 0.01 : 0, rot: a.rotten ? 1 + (a.rotKind || 0) : 0, role: a.potRole || null, carry: a.carry ?? null, wait: a.waiting ? 1 : 0,
        ...(B ? { sk: r(B.skill), tr: B.trait?.id } : {}),
      };
    }),
    food: g.items.list.filter((it) => !it.spawner && it.id !== undefined).slice(-60).map((it) => [it.id, it.count, ...xyz(it.pos)]),
    peels: g.items.traps.map((t) => [at(t.owner), ...xyz(t.pos)]).filter((t) => t[0] >= 0),
    tools: U.pickups.map((it) => [it.id, ...xyz(it.pos), it.home ? 1 : 0]), boxes: U.boxes.map((b) => [b.id, ...xyz(b.pos)]), next: left(U.nextDrop), lunch: [...U.lunch.done],
  };
  if (A.active) S.arena = { score: [...A.score], t: r(A.t), sudden: !!A.sudden, legends: !!A.legendsIn, inPlay: [...(A.inPlay || [])] };
  if (A.rottenMode) S.rot = {
    roles: !!R.roles, zones: R.zones.map((Z) => [Z.id, xyz(Z.pos), r(Z.prog), r(Z.at - now), r(Z.worked - now)]), lastZone: R.lastZone && xyz(R.lastZone), claimed: R.claimed, idx: R.idx, done: R.doneId, sc: R.seenClaimed, si: R.seenIdx, sm: R.seenMoved,
    sick: R.sick.map(at), told: !!R.told, pick: R.pick, last: at(R.last), lastT: r(num(R.lastT)), most: R.most, moved: r(num(R.moved)), pickAt: left(R.pickAt),
    book: [...R.book].map(([a, s]) => [at(a), plain(s)]).filter((e) => e[0] >= 0),
  };
  if (A.cakeMode && A.cake.saved) S.cake = A.cake.saved; // (1.6: as it was before this wave)
  if (A.crumbMode && A.crumb.saved) { S.crumb = A.crumb.saved; S.map = S.crumb.map; } // (2.0: as it was when this round began)
  if (P.active) S.pots = {
    setup: P.setup ? left(P.setupUntil) : -1, raid: left(P.raidAllAt), over: !!P.over,
    list: P.pots.map((p) => ({ placed: !!p.placed, p: xyz(p.pos), on: p.alive ? 1 : 0, carried: !!p.carried, by: at(p.carrier), h: r(p.hp), m: p.maxHp, cap: p.captures, menu: p.menu, voted: !!p.voted, spit: left(p.spitAt) })),
  };
  return S;
}

// ---- and back
const good = (S) => S && S.v === V && MAPS[S.map] && Array.isArray(S.who) && S.who.length > (S.mode === 'cake' ? 0 : 1) && (S.mode !== 'cake' || S.cake) && (S.mode !== 'crumb' || (S.crumb && MAPS[S.crumb.map])) && S.tide && Date.now() - S.at < KEEP_FOR && Date.now() >= S.at - 60e3;
export function bringBack(g, S) {
  g.botLevel = BOT_LEVELS[S.level] ? S.level : g.botLevel;
  const me = S.who[0], opts = { ...S.opts, mode: S.mode, team: S.team, myTeam: me.t ?? -1, ...(S.loadout ? { loadout: S.loadout } : {}), ...(S.potMenu ? { potMenu: S.potMenu } : {}) };
  g.newMatch(true, opts);
  g.drama.clear();
  const now = g.time, go = now + COUNT, U = g.utensils, A = g.arena, R = A.rot, W = g.world, by = (i) => g.actors[i] || null;
  const setup = S.pots && S.pots.setup >= 0;
  // the utensils and boxes a new match put out go; the match's own come instead
  U.wipe();
  for (const it of g.items.list.filter((x) => !x.spawner)) g.items.list.splice(g.items.list.indexOf(it), 1);
  g.actors.forEach((a, i) => {
    const s = S.who[i];
    if (!s) { a.alive = false; a.hide(); g.brains.delete(a); return; }
    if (s.w && typeof s.w === 'object') a.who = s.w;
    a.applySkin(a.isBot ? s.s : a.skinId);
    if (a.isBot) a.name = String(s.n);
    a.team = s.t; a.ownColor = s.o || a.ownColor; a.color = s.c;
    a.pos.copy(vec(s.p)); a.vel.set(0, 0, 0); a.yaw = num(s.y); a.gliding = false; a.onGround = true;
    [a.hp, a.maxHp, a.glaze, a.stamina] = s.h.map((v) => num(v, 100));
    a.kills = num(s.k); a.placement = num(s.pl);
    a.inv = [0, 1, 2, 3, 4].map((k) => { const q = s.inv[k]; return q && (FOODS[q.id] || q.id === 'peel') ? { ...q } : null; }); a.sel = num(s.sel);
    s.u.forEach((e, k) => {
      const id = e && UTENSIL_BY_ID[e[0]] ? e[0] : null;
      a.utensils[k] = id; a.uStates[k] = U.constructor.freshState(); if (id && e[1]) a.uStates[k].goldUntil = go + e[1];
    });
    a.uSel = num(s.us); a.uLast = num(s.ul); a.utensil = a.utensils[a.uSel] || null; a.uState = a.uStates[a.uSel] || a.uStates[0];
    for (const [k, t] of Object.entries(s.alt || {})) a.altReadyAt[k] = go + num(t);
    a.potRole = s.role; a.waiting = !!s.wait; a.respawnAt = s.back ? go + s.back : 0;
    if (s.rot) { a.rotten = true; a.rotKind = s.rot - 1; a.rotAt = now - 60; a.color = ROT.color; R.look(a); }
    if (s.on) { a.alive = true; a.spawnShieldUntil = go + 1.5; a.root.visible = true; } else { a.alive = false; a.hp = 0; a.hide(); }
    const B = g.brains.get(a);
    if (B) { if (s.sk) B.skill = s.sk; const t = TRAITS.find((x) => x.id === s.tr); if (t) B.trait = t; }
  });
  g.player.nemesis = by(S.nem);
  // the soap
  const T = g.tide;
  Object.assign(T, S.tide, { to: S.tide.to, from: S.tide.from });
  if (T.phase < T.phases.length && !T.to && g._hasTide()) g._nextCircle();
  W.setTide(T.x, T.z, T.r);
  g.maxSides = num(S.sides); g.finalBite = !!S.final;
  Object.assign(g.drama.run, S.run); Object.assign(g.drama.shown, S.shown);
  const L = W.landmark;
  if (S.tomato && L) { L.hp = num(S.tomato[0], L.hp); if (!S.tomato[1]) { L.alive = false; L.group.visible = false; L.collider.enabled = false; L.burstAt = now; L.regrowAt = now + 20; W.shadowDirty = true; } }
  // what lies about
  for (const [id, n, ...p] of S.food || []) if (FOODS[id] || id === 'peel' || id === 'heal') g.items.drop(id, n, vec(p));
  for (const [i, ...p] of S.peels || []) if (by(i)) g.items.addTrap(by(i), vec(p));
  for (const [id, x, y, z, home] of S.tools || []) if (UTENSIL_BY_ID[id]) { const it = U.drop(id, vec([x, y, z])); if (home) it.home = true; }
  U.lunch.done = [!!S.lunch?.[0], !!S.lunch?.[1]];
  for (const [id, ...p] of S.boxes || []) if (UTENSIL_BY_ID[id]) U._deliver(true, null, { id, pos: vec(p) });
  U.nextDrop = go + num(S.next, 8);
  if (S.arena && A.active) { A.score = S.arena.score.map((v) => num(v)); A.t = num(S.arena.t); A.sudden = !!S.arena.sudden; A.legendsIn = !!S.arena.legends; A.inPlay = new Set((S.arena.inPlay || []).filter((id) => isLegendary(id))); }
  if (S.rot && A.rottenMode) {
    const q = S.rot;
    Object.assign(R, { roles: q.roles, zones: (q.zones || []).map(([id, p, prog, at, worked]) => ({ id, pos: vec(p), prog, state: 0, at: go + at, worked: go + worked })), lastZone: q.lastZone ? vec(q.lastZone) : null, claimed: q.claimed, idx: q.idx, doneId: q.done || 0, seenClaimed: q.sc, seenIdx: q.si, seenMoved: q.sm || 0,
      sick: q.sick.map(by).filter(Boolean), told: q.told, pick: q.pick, last: by(q.last), lastFor: by(q.last), lastT: q.lastT, most: q.most, moved: q.moved, pickAt: go + q.pickAt });
    R.book = new Map(q.book.map(([i, s]) => [by(i), { ...R.stats(by(i)), ...s }]));
    if (R.finale) R.fridgeT = 5;
  }
  if (S.cake && A.cakeMode) A.cake.load(S.cake);
  if (S.crumb && A.crumbMode) A.crumb.load(S.crumb);
  if (S.pots && g.pots.active) {
    const P = g.pots;
    P.setup = setup; P.wasSetup = setup; P.setupUntil = go + Math.max(0, S.pots.setup); P.raidAllAt = go + S.pots.raid; P.menuAt = go;
    S.pots.list.forEach((q, i) => {
      const p = P.pots[i];
      if (!p) return;
      p.menu = q.menu; p.voted = q.voted;
      if (q.placed) P._place(i, vec(q.p));
      Object.assign(p, { hp: q.h, maxHp: q.m, captures: q.cap, spitAt: go + q.spit });
      if (!q.on) { p.alive = false; p.carried = q.carried; p.carrier = by(q.by); if (p.mesh) g.scene.remove(p.mesh); if (p.collider) p.collider.enabled = false; if (p.label) p.label.style.display = 'none'; if (p.carrier) P.setCarry(p.carrier, i); }
    });
  }
  // everyone where they were, and a count-in
  g.state = 'drop'; g.stateT = 0; g.drama.startAt = go;
  const me1 = g.player;
  g.input.yaw = me1.yaw; g.input.pitch = -0.12; g.camPivotY = me1.pos.y;
  g.hud.banner('Welcome back!', 'Your match goes on in 3', 2.2);
  for (const a of g.actors) a._refreshHeld();
  // (1.9.2: the level stays the match's: whoever came back after a splat was Medium. The menu's choice is main.js's own)
  return { ...opts, map: S.map };
}

// What the menu says about it: "Classic · Kitchen · 7 left · 2 splats".
export function sayIt(S, modeName, mapName) {
  const n = S.who.filter((a) => a.on).length, k = S.who[0].k, left = S.arena && S.mode !== 'rotten' ? Math.max(0, 240 - S.arena.t) : 0;
  if (S.crumb) return `${modeName} · ${mapName} · round ${S.crumb.n} · you have ${S.crumb.wins[0] || 0} of ${S.crumb.goal}`;
  if (S.cake) return `${modeName} · ${mapName} · wave ${S.cake.n} · ${10 - S.cake.lost} slices`;
  const how = S.mode === 'rotten' ? (S.rot.claimed >= ROT.zones - 1 ? 'the fridge' : `zone ${S.rot.claimed + 1} of ${ROT.zones - 1}`) : S.arena ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} to go` : `${n} left`;
  return `${modeName} · ${mapName} · ${how} · ${k} splat${k === 1 ? '' : 's'}`;
}

// Keeps the note up to date. on(): is there a match to keep; opts(): what it was started with.
export class Keeper {
  constructor(game, { on, opts, more, room, news }) {
    this.g = game; this.on = on; this.opts = opts; this.more = more; this.room = room;
    this.tries = 0; this.since = 0; this.kept = false;
    setInterval(() => this.keep(), EVERY);
    addEventListener('storage', (e) => { if (e.key === key(KEY) || e.key === key(ROOM)) news(); }); // (the last page's note can come in after this one has opened)
    const away = () => this.keep(true);
    addEventListener('pagehide', away); document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
  }
  keep(away = false) {
    const g = this.g;
    try {
      const room = this.room();
      if (room) { write(ROOM, { ...room, at: Date.now(), away: away ? 1 : 0 }); this.inRoom = true; }
      if (!this.on() || g.online || !g.player) return;
      if (this.tries && g.state === 'play' && g.time - this.since > STEADY) this.tries = 0; // (it's fine again)
      if (g.state === 'drop' && !g.actors.every((a) => !a.alive || a.onGround) && !away) return; // (still gliding in)
      if (g.state !== 'drop' && g.state !== 'play') return;
      this.kept = write(KEY, note(g, this.opts(), { tries: this.tries, away: away ? 1 : 0, ...this.more() })) || this.kept;
    } catch (e) { console.warn('[keep]', e); }
  }
  // This match is over, or left on purpose.
  forget() { this.tries = 0; if (this.kept || read(KEY)) write(KEY, null); this.kept = false; }
  leftRoom() { if (this.inRoom || read(ROOM)) write(ROOM, null); this.inRoom = false; }
  // A match, or a room, to go back to. (live: perhaps it's going on in another tab: look again in a moment. That one's note keeps changing.)
  find() {
    const S = read(KEY), Q = read(ROOM), ok = good(S) && (S.tries || 0) < TRIES;
    if (S && !ok) write(KEY, null);
    const q = Q && typeof Q.code === 'string' && Date.now() - Q.at < ROOM_FOR ? Q : null;
    if (Q && !q) write(ROOM, null);
    const best = ok && (!q || S.at > q.at) ? { match: S, at: S.at, away: S.away } : q ? { room: q, at: q.at, away: q.away } : null;
    const live = !!best && !best.away && !window.__ttSafe && Date.now() - best.at < EVERY * 2 && this.seen !== best.at; this.seen = best?.at;
    return best && { ...best, gaveUp: false, live } || (S && (S.tries || 0) >= TRIES ? { gaveUp: true } : null);
  }
  // Carrying on with it: counted first, in case it's this match that stops the game.
  again(S) { this.tries = (S.tries || 0) + 1; this.since = this.g.time; write(KEY, { ...S, tries: this.tries }); this.kept = true; }
}
