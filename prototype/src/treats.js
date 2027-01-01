// (1.6) Save the Cake: what a tough bug sometimes leaves behind. Touch it and it happens at once, for the whole crew; a
// present is for whoever unwraps it. They lie there for a while, blink, and are gone. (Presents don't go: what's still
// wrapped when the wave is done unwraps itself.)
//
//   freeze   an ice lolly: every bug stands still         party   a party popper: Party Time, right now
//   cream    a cream pie: splat go all the small ones     magnet  stolen slices fly home, and one that was lost
//   feast    everyone well again, and out of the jelly    gift    one more level of an upgrade you have
//
// The host's game says what drops ('treat'); whoever touches it first says so ('took').
import * as THREE from 'three';
import { rand } from './core.js';
import { PERK_BY_ID } from './perk-list.js';

const svg = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g stroke="#22142a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`)}`;
export const TREATS = {
  freeze: { say: 'FREEZE! NOBODY MOVES', color: '#9fe6ff', icon: svg('<path d="M14 21h4v9h-4z" fill="#e8c48a"/><path d="M8 10a8 8 0 0 1 16 0v12H8z" fill="#7fd8ff"/><path d="M13 9v8M19 9v8" stroke="#e8fbff" stroke-width="3"/>') },
  cream: { say: 'CREAM PIE! SPLAT', color: '#fff0d8', icon: svg('<path d="M3 19h26l-5 9H8z" fill="#d99a52"/><path d="M4 19c0-6 5-5 6-9 1-4 11-4 12 0 1 4 6 3 6 9z" fill="#fff"/><circle cx="16" cy="6" r="3" fill="#d81e36"/>') },
  party: { say: '', color: '#ff9be0', icon: svg('<path d="M4 28 11 9l12 12z" fill="#b77cff"/><path d="M9 15l8 8" stroke="#ffd447" stroke-width="3"/><path d="M19 9l3-5M24 12l5-2M22 16l6 3" stroke="#ff7ab8" stroke-width="3"/>') },
  magnet: { say: 'CAKE MAGNET!', color: '#ff8fbf', icon: svg('<path d="M6 6h7v11a3 3 0 0 0 6 0V6h7v11a10 10 0 0 1-20 0z" fill="#e8323f"/><path d="M6 6h7v5H6zM19 6h7v5h-7z" fill="#eef3fa"/>') },
  feast: { say: 'A FEAST FOR EVERYONE!', color: '#ffb35a', icon: svg('<path d="M9 23 4 28" stroke="#fff3dc" stroke-width="5"/><path d="M8 24C4 14 13 3 22 5c8 2 8 12 1 17-5 3-11 6-15 2z" fill="#c76a2a"/>') },
  gift: { say: '', color: '#ffd447', icon: svg('<path d="M4 12h24v6H4zM6 18h20v11H6z" fill="#ff5fa8"/><path d="M13 12h6v17h-6z" fill="#ffd447"/><path d="M16 12C8 12 8 4 12 4c3 0 4 8 4 8s1-8 4-8c4 0 4 8-4 8z" fill="#ffd447"/>') },
};
const PLAIN = ['freeze', 'cream', 'party', 'magnet', 'feast'];
const LIE = 22, BLINK = 6; // s
const WHITE = new THREE.Color('#ffffff'), CREAM = ['#ffffff', '#fff3e2', '#ffe0ec'].map((c) => new THREE.Color(c)), _v = new THREE.Vector3();
const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

export class Treats {
  constructor(cake) { this.cake = cake; this.game = cake.game; this.list = []; this.clear(); }
  clear() { this.list.length = 0; this.nextId = 1; this.wave = 0; this.last = ''; this.M = []; }
  begin() { this.wave = 0; } // (a new wave)
  // (the host's game) Perhaps one falls out of this bug. sure: one is due.
  maybe(b) {
    const C = this.cake; if (this.wave >= 2 || C.phase !== 'wave') return; let luck = 0; for (const a of this.game.actors) luck = Math.max(luck, a.perks?.luck || 0);
    const due = C.wave >= 3 && !this.wave && C.pulse >= C.pulses - 1; if (!due && Math.random() > 0.07 + 0.025 * luck) return;
    this.wave++; const L = PLAIN.filter((k) => k !== this.last && (k !== 'magnet' || C.lost() > 0 || C.moving() > 1)); this.last = L[(Math.random() * L.length) | 0]; this.put(this.last, b.pos);
  }
  // It lies where the bug was (never under the cake, or over the edge).
  put(kind, p) {
    const F = this.cake.field; let x = p.x, z = p.z; const d = Math.hypot(x - F.cx, z - F.cz), r = F.hole + 2; if (d < r) { x = F.cx + (x - F.cx) / (d || 1) * r; z = F.cz + (z - F.cz) / (d || 1) * r; }
    const c = F.near(x, z, 9); if (c < 0) return; this.cake.event('treat', this.nextId, kind, F.ok(F.cell(x, z)) ? x : F.x(c), F.h[c], F.ok(F.cell(x, z)) ? z : F.z(c), p.y);
  }
  // ---- every game
  lies(id, kind, x, y, z, from) {
    const g = this.game, K = TREATS[kind]; if (!K) return; this.nextId = Math.max(this.nextId, id + 1); if (this.list.length > 7) this.list.shift();
    this.list.push({ id, kind, pos: new THREE.Vector3(x, y, z), from: Math.max(0, (from ?? y) - y), t: 0, gone: false, asked: 0 });
    g.sfx.play('treat', _v.set(x, y, z), 0.9); g.fx.star(_v.set(x, y + 1, z), new THREE.Color(K.color), 1.6);
    if (kind === 'gift' && g.player && !this.toldGift) { this.toldGift = true; g.hud.call('A PRESENT! GO AND GET IT', K.color, 3, 1.5); }
  }
  update(dt, now) {
    const g = this.game, C = this.cake;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const q = this.list[i]; q.t += dt;
      if (q.gone || (q.t > LIE && q.kind !== 'gift')) { if (!q.gone) g.fx.spray('puffs', _v.copy(q.pos).setY(q.pos.y + 0.6), 4, { speed: 2, up: 2, colors: [WHITE], size: 0.4, life: 0.3, grav: 0, grow: 1.5 }); this.list.splice(i, 1); continue; }
      if (Math.random() < dt * 4) g.fx.spray('blobs', _v.set(q.pos.x + rand(-0.6, 0.6), q.pos.y + 0.3, q.pos.z + rand(-0.6, 0.6)), 1, { speed: 0.3, up: 2, colors: [new THREE.Color(TREATS[q.kind].color), WHITE], size: 0.07, life: 0.8, grav: -0.05 });
      if (g.state !== 'play' || q.t < 0.35 || now - q.asked < 1) continue;
      for (const a of g.actors) if (a.alive && !a.jelly && g.authFor(a) && flat(a.pos, q.pos) < 1.9 && Math.abs(a.pos.y - q.pos.y) < 2.6) { q.asked = now; C.event('took', q.id, C.idOf(a)); break; }
    }
  }
  // Someone has touched it.
  took(id, a) {
    const q = this.list.find((t) => t.id === id && !t.gone); if (!q) return; q.gone = true;
    const g = this.game, C = this.cake, K = TREATS[q.kind], now = g.time, me = a && a === g.player;
    g.fx.star(_v.copy(q.pos).setY(q.pos.y + 1), new THREE.Color(K.color), 2.4); if (me && g.input.isTouch) navigator.vibrate?.(22); if (a) C.stats(a).treats++;
    if (q.kind === 'gift') { this._unwrap(q, a, me); return; }
    if (g.player && K.say) g.hud.call(K.say, K.color, 4, 1.6);
    if (q.kind === 'party') C.party();
    else if (q.kind === 'freeze') C.freezeAll(5);
    else if (q.kind === 'cream') {
      g.sfx.play('cream', q.pos, 1.4); g.fx.shake(0.25); g.fx.spray('blobs', _v, 40, { speed: 15, up: 9, colors: CREAM, size: 0.34, life: 1, grav: 0.8 }); g.fx.spray('puffs', _v, 10, { speed: 8, up: 4, colors: CREAM, size: 1, life: 0.5, grav: 0, grow: 1.8 });
      for (let k = 0; k < 7; k++) { const an = k / 7 * 6.283, r = rand(3, 9); g.world.paintSplat(q.pos.x + Math.cos(an) * r, q.pos.y, q.pos.z + Math.sin(an) * r, rand(1.1, 1.9), 'banana'); }
      if (C.host) for (const b of [...C.targets()]) if (b.alive && b.state !== 'climb') C.hurt(b, b.boss ? b.maxHp * 0.035 : b.tiny ? 1e5 : b.maxHp * 0.25 + 30 * C.grow, a, 'cream', { raw: true, through: true, net: !!a && !g.authFor(a) });
    } else if (q.kind === 'magnet') {
      g.sfx.play('magnet', C.pos, 1); if (C.host) { for (const s of C.slices) if (s.state === 'carried' || s.state === 'loose') { const b = C.swarm.byId.get(s.by); if (s.state === 'carried' && !b) continue; if (b) { b.slice = -1; b._to('walk'); b.trip(); } s.saver = null; C._slice(s, 'fly', { by: 0 }); } C.event('slices', 1); }
    } else if (q.kind === 'feast') { g.sfx.play('yum', null, 1); for (const o of g.actors) if (o.alive && g.authFor(o)) { if (o.jelly) C.own(() => C.free(o, a)); o.heal(o.maxHp); o.spawnShieldUntil = Math.max(o.spawnShieldUntil || 0, now + 2); g.fx.burst('juice', o.center(_v), 0.8); } }
  }
  _unwrap(q, a, me) {
    const g = this.game; g.sfx.play('present', q.pos, 1); for (let k = 0; k < 2; k++) g.fx.spray('chunks', _v, 18, { speed: 7, up: 10, colors: ['#ff5fa8', '#ffd447', '#5fd0ff', '#7ee08a'].map((c) => new THREE.Color(c)), size: 0.15, life: 1.3, grav: 0.6, drag: 1 });
    if (!a || !g.authFor(a)) return; const p = this.cake.perks.gift(a); if (!p || !me) return;
    const n = this.cake.perks.level(a, PERK_BY_ID[p.id]); g.hud.banner(`${p.name}${n > 1 ? ` ${n}` : ''}`, p.what(n), 2.2, 'gift'); g.hud.ultFlash?.('#ffd447');
  }
  // The wave is done: what's still wrapped unwraps itself, for the nearest Titan (the host's game says for whom).
  end() { const g = this.game, C = this.cake; for (const q of this.list) { if (q.gone) continue; if (q.kind !== 'gift') continue; if (!C.host) continue; let best = null, bd = 1e9; for (const a of g.actors) if (a.alive && !a.left) { const d = flat(a.pos, q.pos) - (a.isBot ? 0 : 1000); if (d < bd) { bd = d; best = a; } } if (best) C.event('took', q.id, C.idOf(best)); } }
  // The nearest one to a Titan, for the crew's bots.
  near(a, r) { let best = null, bd = r; for (const q of this.list) if (!q.gone && q.t > 0.3) { const d = flat(q.pos, a.pos); if (d < bd) { bd = d; best = q; } } return best; }
  marks(M) { // (presents first)
    let n = 0; for (const gift of [true, false]) for (const q of this.list) if (!q.gone && n < 3 && (q.kind === 'gift') === gift) { const m = (this.M[n] ||= { up: 2.1, near: 2.5 }), K = TREATS[q.kind]; m.pos = q.pos; m.icon = K.icon; m.color = K.color; m.label = q.kind === 'gift' ? 'Present' : ''; m.pulse = q.t > LIE - BLINK && q.kind !== 'gift'; M[`ct${n++}`] = m; }
  }
  draw(dt, props) {
    const C = this.cake, now = this.game.time;
    for (const q of this.list) {
      if (q.gone) continue; const u = Math.min(1, q.t / 0.45), left = LIE - q.t; if (q.kind !== 'gift' && left < BLINK && Math.sin(left * (left < 2.5 ? 26 : 13)) < -0.25) continue;
      const y = q.from * (1 - u * u) + (u < 1 ? 0 : 0.34 + 0.16 * Math.sin(now * 3 + q.id)) + Math.sin(u * 3.14) * 0.8, s = 1.25 * (0.4 + 0.6 * u) * (1 + 0.04 * Math.sin(now * 6 + q.id));
      props.add(q.kind, q.pos.x, q.pos.y + y, q.pos.z, now * 1.5 + q.id, s, 0, 0.08 * Math.sin(now * 2 + q.id)); C.sign(q.pos.x, q.pos.y, q.pos.z, 1.15 + 0.1 * Math.sin(now * 5 + q.id), q.kind === 'gift' ? 'gift' : 'treat');
    }
  }
}
