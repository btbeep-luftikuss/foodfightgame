// (1.6) Save the Cake: what the crew's bots go for (bots.js still does the walking, the aiming and the throwing).
// First a friend in jelly, then cake that was dropped, then thieves (after them, if need be), treats, and then whatever is
// nearest the cake. Otherwise they stay near it.
import * as THREE from 'three';
import { rand, hasLineOfSight, forwardOf } from './core.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Vector3();
const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

export function crewThink(cake, br) {
  const a = br.a, g = br.game, now = g.time, C = cake.pos, boss = cake.mouse.bug?.alive ? cake.mouse.bug : null;
  br.goal = null; br.goalKind = null;
  if (a.jelly || !a.alive) { br.target = null; return; }
  const others = g.actors.filter((o) => o !== a && o.isBot && o.alive && !o.jelly);
  // who to throw at
  let best = null, bs = -1e9; const eye = a.headPos(_v), sight = br.lv.sight + 12;
  for (const b of cake.targets()) {
    if (b.state === 'climb') continue;
    const d = b.pos.distanceTo(a.pos); if (d > sight) continue;
    const dc = flat(b.pos, C); let s = -d;
    if (b.slice >= 0) s += 30; else if (b.K.steals || b.kind === 'kernel') s += Math.max(0, 15 - dc) * 0.9;
    if (b.rolled?.()) s -= 30; else if (b.K.still) s += 14; else if (b.K.heals) s += 9; else if (b.champ) s += 3; // (rolled up, food bounces off; eggs before they hatch)
    if (b.prey === a) s += 7; if (b === br.target) s += 5; if (b.kind === 'gold') s += 9; if (b.held?.()) s += 3;
    if (b.boss) s += b.boss.st.name === 'dizzy' || b.boss.st.name === 'munch' ? 30 : 4;
    if (b.cap > 0) { const f = forwardOf(b.yaw, _w), x = (a.pos.x - b.pos.x) / (d || 1), z = (a.pos.z - b.pos.z) / (d || 1); if (f.x * x + f.z * z > 0.4) s -= 12; }
    for (const o of others) if (o.botTarget === b && !b.boss) s -= 7;
    if (s > bs && hasLineOfSight(eye, b.center(_w))) { bs = s; best = b; }
  }
  if (best !== br.target) br._newTarget(best, now);
  br.target = best; const bd = best ? best.pos.distanceTo(a.pos) : 99;
  br._notice?.();

  // where to go
  let k = null;
  const mine = (p, d) => !others.some((o) => flat(o.pos, p) < d - 1); // (the nearest of us goes)
  for (const o of g.actors) if (o !== a && o.alive && o.jelly) { const d = flat(o.pos, a.pos); if (mine(o.pos, d) && (!k || d < k.d)) k = { p: o.pos, d, kind: 'free' }; }
  if (!k) for (const s of cake.slices) if (s.state === 'loose') { const d = flat(s.pos, a.pos); if (d < 30 && mine(s.pos, d) && (!k || d < k.d)) k = { p: s.pos, d, kind: 'slice' }; }
  if (!k && !(best?.slice >= 0 && bd < 17)) for (const b of cake.targets()) if (b.slice >= 0 && b.state !== 'climb') { // after a thief, wherever it goes: to where it will be
    const d = flat(b.pos, a.pos); if (!mine(b.pos, d) || (k && d >= k.d)) continue;
    const t = Math.min(2, d / 9), c = cake.field.near(b.pos.x + b.vel.x * t, b.pos.z + b.vel.z * t); k = { p: c >= 0 && !b.K.air ? _q.set(cake.field.x(c), cake.field.h[c], cake.field.z(c)) : _q.set(b.pos.x, a.pos.y, b.pos.z), d, kind: 'chase' };
  }
  if (!k) { const q = cake.treats.near(a, 26); if (q && mine(q.pos, flat(q.pos, a.pos))) k = { p: q.pos, d: flat(q.pos, a.pos), kind: 'treat' }; }
  if (!k && a.hp < a.maxHp * 0.6) { const it = br._nearestItem(36); if (it) k = { p: it.pos, d: flat(it.pos, a.pos), kind: 'item' }; }
  if (!k && !a.utensil && (!best || bd > 16) && !boss) { const u = g.utensils.nearestFor(a, 26); if (u) k = { p: u.pos, d: 9, kind: 'item' }; }
  if (!k && flat(a.pos, C) > (boss ? 30 : 21)) k = { p: post(cake, a, others.length), d: 9, kind: 'post' };
  if (!k && !best) { // nothing in sight: go and look where they are
    let b = null, nd = 32; for (const t of cake.targets()) { const d = flat(t.pos, C); if (t.state !== 'climb' && d < nd) { nd = d; b = t; } }
    if (b) k = { p: b.pos, d: flat(b.pos, a.pos), kind: 'look' };
  }
  if (!k && !best) { const p = post(cake, a, others.length); if (flat(p, a.pos) > 3) k = { p, d: 9, kind: 'post' }; }
  if (!k && best && !best.boss && bd > 24 && flat(best.pos, C) < 34) k = { p: best.pos, d: bd, kind: 'close' };
  if (k && !(k.kind === 'free' && k.d < 1.9)) { br.goal = (br.crewGoal ||= new THREE.Vector3()).copy(k.p); br.goalKind = k.kind; }

  // foods and super moves
  if (best && now > br.foodLockUntil && !a.charging) br._chooseFood(bd);
  if (best) br._ult(bd);

  // out of the way of what's coming
  const ready = a.stamina > 34, quick = 0.3 + br.skill * 0.6 * br.lv.dodge;
  const F = cake.field, open = (x, z) => F.ok(F.cell(a.pos.x + x * 5, a.pos.z + z * 5)) && F.ok(F.cell(a.pos.x + x * 7.5, a.pos.z + z * 7.5));
  const from = (x, z) => { // (never over the edge)
    if (!open(x, z)) { const cx = C.x - a.pos.x, cz = C.z - a.pos.z, s = z * cx - x * cz > 0 ? 1 : -1, t = x; x = z * s; z = -t * s; if (!open(x, z)) { const l = Math.hypot(cx, cz) || 1; x = cx / l; z = cz / l; } }
    br.dodgeX = x; br.dodgeZ = z; if (ready && now > br.dodgeAt) { br.pendingDodge = true; br.dodgeAt = now + rand(0.7, 1.3); } else { br.goal = (br.crewGoal ||= new THREE.Vector3()).set(a.pos.x + x * 6, a.pos.y, a.pos.z + z * 6); br.goalKind = 'away'; } };
  if (boss && Math.random() < quick + 0.15) { const D = cake.mouse.danger(a); if (D === 'jump') br.pendingJump = true; else if (D) from(D.x, D.z); }
  if (Math.random() < quick) for (const s of cake.swarm.spits) { if (s.done || s.t < 0.35) continue; const x = a.pos.x - s.to.x, z = a.pos.z - s.to.z, d = Math.hypot(x, z); if (d < 3.4) { from(x / (d || 1), z / (d || 1)); break; } }
  if (Math.random() < quick) for (const b of cake.swarm.list) if (b.alive && b.K.dives && (b.state === 'lock' || b.state === 'dive')) { const x = a.pos.x - b.goal.x, z = a.pos.z - b.goal.z, d = Math.hypot(x, z); if (d < 2.6) { from(x / (d || 1), z / (d || 1)); break; } }

  if (Math.random() < quick) for (const b of cake.swarm.list) if (b.alive && b.rolled()) { // (a roly-poly: to the side)
    const rolling = b.state === 'roll', x = rolling ? b.vel.x : b.goal.x - b.pos.x, z = rolling ? b.vel.z : b.goal.z - b.pos.z, l = Math.hypot(x, z) || 1, dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, on = (dx * x + dz * z) / l, off = (dx * z - dz * x) / l;
    if (on > 0 && on < 17 && Math.abs(off) < 2.6) { const s = off >= 0 ? 1 : -1; from(z / l * s, -x / l * s); break; }
  }

  // stuck
  if (a.pos.distanceTo(br.lastPos) < 0.4 && br.goal && a.onGround && k && k.d > 2.4) br.stuckT += br.lv.think; else br.stuckT = 0;
  br.lastPos.copy(a.pos);
  if (br.stuckT > 0.9) { br.stuckT = 0; br.unstickUntil = now + 0.6; br.pendingJump = true; const an = Math.random() * 6.283; br.unstickDir.set(Math.cos(an), 0, Math.sin(an)); br.path = null; }
}
// A place of its own round the cake, where it looks out over the counter.
function post(cake, a, n) {
  const i = cake.game.actors.indexOf(a), an = i / Math.max(2, n + 1) * 6.283 + 0.7, F = cake.field, c = F.near(F.cx + Math.cos(an) * 8.5, F.cz + Math.sin(an) * 8.5);
  return (a.cakePost ||= new THREE.Vector3()).set(c >= 0 ? F.x(c) : F.cx + 6, c >= 0 ? F.h[c] : F.top, c >= 0 ? F.z(c) : F.cz);
}
