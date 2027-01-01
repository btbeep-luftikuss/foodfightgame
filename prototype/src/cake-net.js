// (1.6.1) Save the Cake online. The host's game runs the waves, the bugs, the big ones and the slices; this is how the
// others follow it, and how what their food does gets back.
//
//   kz  (in every update of the host) everything as it is now: the wave, the slices, where every bug is and how it's
//       doing, the big one. Ten to fifteen times a second it's made afresh. Whoever joins late has it all at once.
//   ke  (an event) something happens: a wave, a spit, a present... (cake.js event)
//   kd  a bug is splatted, by whom        kt  what my food did to the bugs (to the host, a few times a second)
//   ks  I touched a slice                 kb  a bug got your Titan
//   kj  my food hit the jelly you're in   kp  I picked an upgrade     kq  all my upgrades (for whoever came late)
//
// Each game decides what its own Titan's food hits, and shows the splat at once; the host's word on a bug's health is the
// last. Should the host's game not agree that a bug is gone, it comes back after a moment.
import * as THREE from 'three';
import { clamp } from './core.js';
import { FOODS } from './foods.js';
import { BUG_KINDS } from './bugs.js';
import { BOSS_ID } from './mouse.js';
import { PERK_BY_ID } from './perk-list.js';

const PHASES = ['drop', 'ready', 'wave', 'boss', 'clear', 'cards'];
const STATES = ['climb', 'mount', 'walk', 'grab', 'eat', 'aim', 'bite', 'carry', 'off', 'lock', 'dive', 'down', 'curl', 'roll'];
const FROZEN = 1, TRIPPED = 2, STUCK = 4, BURNING = 8, CHAMP = 16, CAP = 32, AIR = 64, WET = 128, JUICY = 256;
const CC = new Set(['frozen', 'rooted', 'tripped', 'stunned']), FREE_TO_SAY = new Set(['free', 'spare', 'bub', 'took']); // (what a game may say of its own Titans)
const MOVES = new Set(['enter', 'idle', 'hop', 'tail', 'aim', 'charge', 'crash', 'squeak', 'dizzy', 'munch', 'bite', 'cough', 'rage', 'lay', 'dead', 'roll', 'curl', 'bounce', 'uncurl']);
const num = (v, lo, hi, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d);
const word = (v) => (typeof v === 'string' && /^[a-z][a-zA-Z0-9-]{0,23}$/.test(v) && v !== 'constructor' ? v : '');
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
// numbers as letters: n characters each
const put = (v, n) => clamp(Math.round(v) || 0, 0, 36 ** n - 1).toString(36).padStart(n, '0');
const get = (s, i, n) => parseInt(s.slice(i, i + n), 36) || 0;
const ONE = 18; // (characters a bug)
const V = new THREE.Vector3();

export class CakeNet {
  constructor(cake) { this.cake = cake; this.game = cake.game; this.reset(); }
  reset() { this.out = new Map(); this.sentAt = 0; this.gone = new Map(); this.code = null; this.codeN = 0; this.at = -9; this.last = null; this.mineAt = 0; this.known = new Set(); this.late = true; this.end = null; this.fillAt = 0; this.caught = false; }
  get net() { return this.game.net; }

  // ---------------------------------------------------------------- the host tells
  snapshot() {
    const C = this.cake, g = this.game; if (!C.on || !this.net?.isHost || g.round.id < 0) return null;
    if (this.code && this.code[0] === g.round.id && ++this.codeN % 2) return this.code;
    const F = C.field, xy = (p) => put((p.x - F.cx + 64) * 10, 2) + put((p.y - F.top + 24) * 15, 2) + put((p.z - F.cz + 64) * 10, 2), now = g.time;
    const slices = C.slices.map((s) => (s.state === 'carried' ? `c${put(s.by === BOSS_ID ? 46655 : s.by % 46655, 3)}` : s.state === 'loose' ? `l${xy(s.pos)}` : s.state === 'lost' ? (s.eaten ? 'e' : 'x') : s.state === 'fly' ? 'f' : 'h')).join('');
    let bugs = '';
    for (const b of C.swarm.list) {
      if (!b.alive || b.wait > 0 || b.boss) continue;
      const f = (b.isFrozen() ? FROZEN : 0) | (b.isTripped() ? TRIPPED : 0) | (b.isRooted() || now < b.stunUntil ? STUCK : 0) | (b.isBurning() ? BURNING : 0) | (b.champ ? CHAMP : 0) | (b.cap > 0 ? CAP : 0) | (b.onGround ? 0 : AIR) | (b.isWet() ? WET : 0) | (now < b.juicedUntil ? JUICY : 0);
      bugs += put(b.id % 46655, 3) + put(BUG_KINDS.indexOf(b.kind), 1) + put(Math.max(0, STATES.indexOf(b.state)), 1) + xy(b.pos) + put(((b.yaw / 6.28319 % 1) + 1) % 1 * 36, 1) + put(b.hp / b.maxHp * 1295, 2) + put(f, 2) + put(b.size / b.K.size / (b.champ ? 1.42 : 1) * 12, 2);
    }
    const m = C.mouse, B = m.bug && !m.gone ? m : null, s = B?.st;
    this.code = [g.round.id, PHASES.indexOf(C.phase), C.wave, r1(Math.max(-1, C.t)), [r2(C.meter), r1(C.frenzyT), C.crew, r2(C.hp), r2(C.fury), C.pulse, C.pulses], C.plan || [], slices, bugs, Object.entries(C.team),
      s ? [m.kit.id, s.name, r2(s.x), r2(s.y), r2(s.z), r2(s.tx), r2(s.ty), r2(s.tz), r2(s.dur), s.n, r2(s.t), Math.round(B.bug.hp), B.bug.maxHp, m.rage ? 1 : 0, Math.round(B.bug.age)] : 0,
      r1(now % 1000), C.result ? this._result() : 0];
    return this.code;
  }
  _result() { const C = this.cake, R = C.result; return [R.wave, R.bosses, R.time, this.game.actors.filter((a) => a.alive).slice(0, 6).map((a) => { const s = C.stats(a); return [C.idOf(a), s.splats, s.saves, s.frees, Math.round(s.boss), s.stomps, s.treats, s.chain]; })]; }

  // ---------------------------------------------------------------- the others read
  read(k) {
    const C = this.cake, g = this.game, now = g.time; if (!C.on || !Array.isArray(k) || k.length < 12 || k[0] !== g.round.id || typeof k[6] !== 'string' || typeof k[7] !== 'string' || k[7].length > 120 * ONE || this.net.isHost) return;
    const sig = k[10]; if (sig === this.last) return; const gap = this.last == null ? 0 : clamp(((num(sig, 0, 1000) - this.last) % 1000 + 1000) % 1000, 0.02, 1); this.last = num(sig, 0, 1000); this.at = now;
    const N = Array.isArray(k[4]) ? k[4] : [], wave = num(k[2], 0, 9999) | 0, was = C.applying; C.applying = true;
    try {
      const plan = (Array.isArray(k[5]) ? k[5] : []).slice(0, 3).map(word).filter(Boolean);
      if (wave > 0 && wave !== C.wave && plan.length) C._wave([wave, ...plan]);
      const ph = PHASES[num(k[1], 0, 5) | 0]; if (ph !== C.phase) { if (ph === 'wave') g.sfx.play('go', null, 0.8); C.phase = ph; }
      C.t = num(k[3], -1, 99); C.meter = num(N[0], 0, 1); C.crew = num(N[2], 1, 6, 1) | 0; C.hp = num(N[3], 0.1, 1e6, 1); C.fury = num(N[4], 0.1, 50, 1); C.pulse = num(N[5], 0, 20) | 0; C.pulses = num(N[6], 0, 20) | 0;
      const fr = num(N[1], 0, 60); if (fr > 1 && !C.frenzyT && this.late) C.frenzyT = fr; else if (!fr && C.frenzyT > 1.5) C.frenzyT = 0.01;
      if (Array.isArray(k[8])) for (const e of k[8].slice(0, 30)) { const p = Array.isArray(e) && PERK_BY_ID[word(e[0])]; if (!p?.team) continue; const n = num(e[1], 0, p.max) | 0; if (n > (C.team[p.id] || 0)) { C.team[p.id] = n; if (p.id === 'toast') { C.toasters = n; C._toastersShow(); } } }
      this._bugs(k[7], gap, now); this._boss(k[9], now); this._slices(k[6], now);
      if (Array.isArray(k[11])) this.end = k[11];
      this.late = false;
    } finally { C.applying = was; }
  }
  // Someone else's Titan is stuck in jelly, or out of it again.
  stuck(a, on) {
    const C = this.cake, g = this.game;
    if (on && !a.jelly) {
      a.jelly = { at: g.time, until: Infinity, free: 0, hits: 0, wob: 1 }; C.stats(a).down++;
      g.sfx.play('jelly', a.pos, 1.1); g.fx.burst('jelly', a.center(V), 1.6);
      if (g.player?.alive && !g.player.jelly) g.hud.call(`${a.name} is stuck in jelly!`, '#7fd0ff', 1, 1.3);
    } else if (!on && a.jelly) C._loosen(a);
  }
  _at(s, i, out) { const F = this.cake.field; return out.set(get(s, i, 2) / 10 - 64 + F.cx, get(s, i + 2, 2) / 15 - 24 + F.top, get(s, i + 4, 2) / 10 - 64 + F.cz); }
  _bugs(s, gap, now) {
    const S = this.cake.swarm, here = new Set();
    for (const [id, t] of this.gone) if (now - t > 1.4) this.gone.delete(id);
    for (let i = 0; i + ONE <= s.length; i += ONE) {
      const id = get(s, i, 3), kind = BUG_KINDS[get(s, i + 3, 1)], state = STATES[get(s, i + 4, 1)] || 'walk'; if (!kind || !id) continue; here.add(id);
      if (this.gone.has(id)) continue; // (splatted here already: the host hasn't heard yet)
      const p = this._at(s, i + 5, V), yaw = get(s, i + 11, 1) / 36 * 6.28319, hp = get(s, i + 12, 2) / 1295, f = get(s, i + 14, 2), size = get(s, i + 16, 2) / 12;
      let b = S.byId.get(id);
      if (!b) { b = S.spawn(kind, null, { id, hp: this.cake.hp, size: clamp(size, 0.2, 6), champ: !!(f & CHAMP), at: p }); b.yaw = yaw; b.state = state; b.net = { x: p.x, y: p.y, z: p.z, vx: 0, vz: 0, yaw, at: now }; if (!(f & CAP)) b.cap = 0; }
      const N = b.net, k = gap ? 0.6 : 0, vx = gap ? clamp((p.x - N.x) / gap, -32, 32) : 0, vz = gap ? clamp((p.z - N.z) / gap, -32, 32) : 0;
      N.vx += (vx - N.vx) * k; N.vz += (vz - N.vz) * k; N.x = p.x; N.y = p.y; N.z = p.z; N.yaw = yaw; N.at = now; N.air = !!(f & AIR);
      const mine = now - Math.max(b.hurtAt, b.ccLog.at(-1) ?? -9) < 0.5; // (what I've just done to it: the host may not know yet)
      if (state !== b.state && !mine) b._to(state);
      const h = Math.max(1, hp * b.maxHp); b.hp = mine ? Math.min(b.hp, h) : h;
      if (!(f & CAP) && b.cap > 0) { b.cap = 0; g_clang(this.game, b); } 
      const on = (key, bit) => { if (f & bit) b[key] = Math.max(b[key], now + 0.3); else if (!mine) b[key] = 0; };
      on('frozenUntil', FROZEN); on('trippedUntil', TRIPPED); on('stunUntil', STUCK); on('burnUntil', BURNING); on('wetUntil', WET); on('juicedUntil', JUICY);
    }
    for (const b of S.list) if (!b.boss && b.alive) { if (here.has(b.id)) b.lostAt = 0; else if (!b.lostAt) b.lostAt = now; else if (now - b.lostAt > 0.6) b.alive = false; } // (the word of its splat comes first, as a rule)
  }
  _boss(k, now) {
    const C = this.cake; if (!Array.isArray(k)) return; const M = Object.hasOwn(C.big, k[0]) ? C.big[k[0]] : null, name = word(k[1]); if (!M || !name) return;
    C.mouse = M; const n = (i, lo, hi) => num(k[i], lo, hi), max = n(12, 1, 1e7);
    if (!M.bug || M.gone) { // (I came in the middle of it)
      if (name === 'dead') return; const at = [n(2, -300, 300), n(3, -40, 120), n(4, -300, 300), n(5, -300, 300), n(6, -40, 120), n(7, -300, 300)];
      M.on('ms', ['enter', ...at, 1.5, max]); if (name !== 'enter') M.on('ms', [name, ...at, n(8, 0.1, 30), n(9, 0, 1e7)]); M.rage = k[13] === 1; M.st.t = n(10, 0, 60); M.bug.age = n(14, 0, 9999);
    }
    const b = M.bug; if (!b?.alive) return; const h = n(11, 0, 1e7); b.maxHp = max; b.hp = Math.max(1, now - b.hurtAt < 0.4 ? Math.min(b.hp, h) : h);
  }
  _slices(s, now) {
    const C = this.cake; for (const b of C.swarm.list) b.slice = -1; if (C.mouse.bug) C.mouse.bug.slice = -1;
    let i = 0;
    for (const q of C.slices) {
      const c = s[i++], was = q.state; if (c === undefined) return;
      if (c === 'c') {
        let id = get(s, i, 3); i += 3; if (id === 46655) id = BOSS_ID; const b = C.swarm.byId.get(id) || C.mouse.carrier(id);
        if (this.gone.has(id)) continue; // (I've just splatted its thief)
        if (b) b.slice = q.i; if (was !== 'carried') C._slice(q, 'carried', { by: id }); else q.by = id;
      } else if (c === 'l') {
        this._at(s, i, V); i += 6; if (was !== 'loose' && !(now - (q.asked || -9) < 1)) { const y = V.y; C._slice(q, 'loose', { x: V.x, y, z: V.z, from: was === 'carried' ? q.pos.y : y + 2 }); }
      } else if (c === 'x' || c === 'e') { if (was !== 'lost') C._slice(q, 'lost', { eaten: c === 'e' }); }
      else if (was !== 'home' && was !== 'fly') { if (was === 'lost') q.pos.set(C.pos.x, C.pos.y + 9, C.pos.z); C._slice(q, 'fly'); }
    }
  }

  // It's over: everyone's numbers, as the host has them (the same for everybody).
  final() {
    const C = this.cake, E = this.end; if (this.net?.isHost || !E) return;
    C.wave = Math.max(1, num(E[0], 1, 9999) | 0); C.beaten = num(E[1], 0, 999) | 0; C.playT = num(E[2], 0, 1e6);
    for (const e of (Array.isArray(E[3]) ? E[3] : []).slice(0, 6)) { const a = Array.isArray(e) && typeof e[0] === 'string' ? this.net._actorOf(e[0]) : null; if (!a) continue; const s = C.stats(a); ['splats', 'saves', 'frees', 'boss', 'stomps', 'treats', 'chain'].forEach((k, i) => { s[k] = Math.max(k === 'chain' ? s[k] : 0, num(e[i + 1], 0, 1e7)); }); a.kills = s.splats; }
  }

  // ---------------------------------------------------------------- what my food does (to the host)
  tell(b, m) {
    let L = this.out.get(b.id); if (!L) this.out.set(b.id, (L = []));
    const same = m[0] === 'h' ? L.find((x) => x[0] === 'h' && x[2] === m[2]) : m[0] === 'k' ? L.find((x) => x[0] === 'k') : m[0] === 'p' ? L.find((x) => x[0] === 'p') : m[0] === 'c' ? null : L.find((x) => x[0] === m[0]);
    if (same && m[0] === 'h') same[1] = r1(same[1] + m[1]); else if (same && m[0] === 'k') { for (let i = 1; i < 4; i++) same[i] = r1(clamp(same[i] + m[i], -40, 40)); } else if (same && m[0] === 'p') same[1] += m[1]; else if (same) same.splice(0, same.length, ...m);
    else if (L.length < 9) L.push(m.map((v) => (typeof v === 'number' ? r1(v) : v ?? '')));
  }
  splat(b) { this.gone.set(b.id, this.game.time); if (!this.cake.host && !this.cake.applying) this.tell(b, ['x']); } // (gone, here at least)
  update(dt, now) {
    const C = this.cake, g = this.game, net = this.net; if (!g.online || !net) return;
    if (!C.host && C.phase !== 'drop') C.t -= dt;
    if (this.out.size && now - this.sentAt > 0.066) {
      this.sentAt = now; let part = [], n = 0; const send = () => { if (part.length) net.event('kt', g.round.id, part); part = []; n = 0; };
      for (const [id, L] of this.out) { const e = [id, ...L], l = JSON.stringify(e).length; if (n + l > 700) send(); part.push(e); n += l; } send(); this.out.clear();
    }
    for (const a of g.actors) if (!a.perks) C.perks.enter(a);
    if (!this.caught && g.player?.alive && g.round.joined && (C.host ? g.state === 'play' : !this.late)) { // (I've dropped in: late, and I get what the others have got by now)
      this.caught = true; C.cameAt = C.wave; const n = C.wave - 1 - (C.phase === 'ready' || C.fighting() ? 0 : -1);
      if (C.wave > 1 && n > 0) { C.perks.catchUp(g.player, n); this.mineAt = now; g.hud.banner(`Wave ${C.wave}`, `You catch up: ${Math.min(30, n)} upgrade${n === 1 ? '' : 's'} picked for you`, 3); }
    }
    // all my upgrades, for whoever is new here (and now and then, should one have been missed)
    let fresh = false; for (const p of net.proxies.keys()) if (!this.known.has(p)) { this.known.add(p); fresh = true; }
    if (fresh) this.mineAt = Math.min(this.mineAt || 1e9, now + 1.2);
    if (now > this.mineAt && C.wave) { this.mineAt = now + 14; for (const a of g.actors) if (a.alive && g.authFor(a)) { const L = Object.entries(a.perks || {}).filter(([, n]) => n); if (L.length) net.event('kq', g.round.id, C.idOf(a), Object.fromEntries(L)); } }
    if (net.isHost && now > this.fillAt && g.state !== 'over' && C.phase !== 'cards') { this.fillAt = now + 1; g._crewFill(); }
  }

  // ---------------------------------------------------------------- what others tell (net.js _event)
  hear(pr, type, d, peer) {
    const C = this.cake, g = this.game, net = this.net, a = pr.actor, top = peer === net.hostPeer && !net.isHost; if (!C.on || d[0] !== g.round.id) return;
    const theirs = (id) => (id == null || id === '' ? a : typeof id === 'string' && (id === peer || (top && id.startsWith(`${peer}|b`))) ? net._actorOf(id) : null), food = (v) => (word(v) && (FOODS[v] || /^[a-z]+$/.test(v)) ? v : 'tomato');
    if (type === 'ke') {
      const k = word(d[1]); if (!k || (!top && !FREE_TO_SAY.has(k))) return;
      const A = d.slice(2, 12).map((v) => (typeof v === 'number' ? num(v, -1e7, 1e7) : typeof v === 'string' ? v.slice(0, 80) : null));
      if (k === 'ms' && !MOVES.has(A[0]) && !word(A[0])) return; if (k === 'wave' && A[0] === C.wave) return; // (known already)
      if (!top && k !== 'took' && theirs(A[0]) !== a) return; if (!top && k === 'took' && theirs(A[1]) !== a) return;
      if (k === 'ms' && A[0] !== 'enter' && !C.mouse.bug) return;
      const was = C.applying; C.applying = true; try { C._on(k, A); } finally { C.applying = was; }
    } else if (type === 'kd') {
      if (!top) return; const id = num(d[1], 1, 46654) | 0, b = C.swarm.byId.get(id), by = typeof d[2] === 'string' ? net._actorOf(d[2]) : null; if (!b?.alive) { this.gone.set(id, g.time); return; }
      const was = C.applying; C.applying = true; try { C.down(b, by, food(d[3]), num(d[4], 0, 1e6)); } finally { C.applying = was; } this.gone.set(id, g.time);
    } else if (type === 'kt') { if (net.isHost && Array.isArray(d[1]) && g.state === 'play') for (const e of d[1].slice(0, 60)) if (Array.isArray(e)) this._did(a, e, food); }
    else if (type === 'ks') { if (net.isHost) { const s = C.slices[num(d[1], 0, 9) | 0]; if (s && flatTo(a, s.pos) < 14) C.save(s.i, a); } }
    else if (type === 'kb') { const t = top && typeof d[1] === 'string' ? net._actorOf(d[1]) : null; if (t && g.authFor(t)) { const id = num(d[3], 0, 99999) | 0, b = C.swarm.byId.get(id) || C.mouse.carrier(id); C.sting(t, num(d[2], 0, 200), b || { name: 'Bug', isBug: true, color: '#ffb35a' }, num(d[4], 0, 40)); } }
    else if (type === 'kj') { const t = typeof d[1] === 'string' ? net._actorOf(d[1]) : null, by = theirs(d[3]); if (t && by && g.authFor(t)) C.crack(t, by, num(d[2], 0, 1) * 22, true); }
    else if (type === 'kp') { const t = theirs(d[2]), id = word(d[1]); if (t && PERK_BY_ID[id]) C.perks.remote(t, id, d[3] === 1); }
    else if (type === 'kq') { const t = theirs(d[1]), o = d[2]; if (!t || !o || typeof o !== 'object') return; if (!t.perks) C.perks.enter(t); for (const [id, n] of Object.entries(o).slice(0, 60)) { const p = word(id) && PERK_BY_ID[id]; if (p && !p.team) t.perks[id] = Math.max(t.perks[id] || 0, num(n, 0, p.max) | 0); } }
  }
  // (the host's game) What a player's food did to one bug.
  _did(a, [id, ...L], food) {
    const C = this.cake, b = C.swarm.byId.get(id) || C.mouse.carrier(id); if (!b?.alive) return; const o = { raw: true, through: true, net: true };
    this.game.hitBy = null;
    for (const m of L.slice(0, 9)) {
      if (!Array.isArray(m) || !b.alive) break; const k = m[0];
      if (k === 'h') C.hurt(b, num(m[1], 0, 20000), a, food(m[2]), { ...o, dot: m[2] === 'chili' && m[1] < 12 });
      else if (k === 'x') { if (!b.boss && b.hp < b.maxHp * 0.35 + 12) C.down(b, a, food(b.lastHitFood), 20, o); }
      else if (k === 'p') { if (b.cap > 0) C._cap(b, num(m[1], 0, 9999), a); }
      else if (k === 'i') b.frozenUntil = 0; // (it broke the ice)
      else if (k === 'c') { if (CC.has(m[1])) b.applyHardCC(m[1], num(m[2], 0, 4)); }
      else if (b.boss) continue;
      else if (k === 's') b.addSticky(num(m[1], 0, 1), num(m[2], 0, 8)); else if (k === 'j') b.juice(num(m[1], 0, 8)); else if (k === 'w') b.setWet(num(m[1], 0, 8)); else if (k === 'b') b.burn(num(m[1], 0, 8), a, food(m[2]));
      else if (k === 'k') b.knock(new THREE.Vector3(num(m[1], -40, 40), num(m[2], -40, 40), num(m[3], -40, 40)));
    }
  }
}
const flatTo = (a, p) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z);
const g_clang = (g, b) => g.sfx.play('clang', b.pos, 0.6);
