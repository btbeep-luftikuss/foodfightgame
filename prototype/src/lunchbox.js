// The Golden Lunchbox (0.95): the big prize of a Classic match (Solo to Quads). 25 s before the Soap Tide's second
// shrink a golden box parachutes in, somewhere open inside the next circle, under a tall golden beam; once more
// before the fourth if more than 4 Titans are left. Stand in its ring for 2 s to open it: a hit starts the count
// again, and it waits while two rivals are in the ring. Thrown food can't open it. Inside: one of the Legendary
// utensils (legendary.js), for 25 s; then it crumbles. Splatted with 8 s or more left, it drops, and whoever picks it
// up has 12 s. Whoever holds one has a golden beam over their head.
//
// It's one of the delivery boxes (utensils.js keeps, drops, shares and opens it: online as the same 'ub' and 'ug'
// messages, with a Legendary's id, from which every game knows it's the golden one). Only the host drops it; every
// game counts for its own Titans, and draws the count of everyone's.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { groundHeight, clamp, damp, rand, pick } from './core.js';
import { UTENSIL_BY_ID, LEGENDARY_IDS, isLegendary, utensilIcon, withArt } from './utensils.js';

export const RING = 2.6, OPEN_FOR = 2; // the ring you stand in (m), and for how long (s)
const PASS = 0.7; // seconds it still takes at least, after passing to a teammate in the ring
const FROM_BOX = 25, FROM_FLOOR = 12, KEEP = 8, LIES = 20; // seconds: a Legendary out of the box, off the floor; what must be left of it to drop; how long it lies there
const DROPS = [{ phase: 1, left: 25, over: 0 }, { phase: 3, left: 99, over: 4 }]; // the tide's phase (its 2nd and 4th), how long before that shrink, and more Titans than this left
const FALL = 55 / 7; // seconds under the parachute (as every delivery)
const W = 3.2, H = 2.4, D = 2, SEG = 60;
const GOLD = '#ffc21e';
const _v = new THREE.Vector3();
let KIT = null;
const col = (hex) => new THREE.Color(hex);
const BITS = [col('#ffc21e'), col('#ffe27a'), col('#e08a00')];

// The circle the Soap Tide goes to next (only if it's this phase's: null when nobody has picked it yet)
export const nextCircle = (T) => (T?.to && T.to.r === T.phases?.[T.phase]?.r ? T.to : null);

// Its shapes, made once (the pictures on its sides: once per utensil).
function kit() {
  if (KIT) return KIT;
  const glow = (o) => new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false }); // (solid, not added light: that can't be seen on a white floor)
  const c = document.createElement('canvas'); c.width = 128; c.height = 32;
  const x = c.getContext('2d');
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#fff3c4' : GOLD; x.fillRect(i * 16, 0, 16, 32); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const latch = (sx) => new THREE.BoxGeometry(0.42, 0.62, 0.14).translate(sx * 0.95, H * 0.12, D / 2 + 0.05);
  const strings = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) strings.push(new THREE.Vector3(sx * 3.1, 1.2, sz * 3.1), new THREE.Vector3(sx * W * 0.45, -3.2, sz * D * 0.45));
  const mk = (r0, r1) => new THREE.RingGeometry(r0, r1, SEG).rotateX(-Math.PI / 2);
  return (KIT = {
    box: new RoundedBoxGeometry(W, H, D, 3, 0.28),
    trim: mergeGeometries([ // the seam under the lid, the handle, two latches
      new THREE.BoxGeometry(W + 0.06, 0.1, D + 0.06).translate(0, H * 0.18, 0).toNonIndexed(),
      new THREE.TorusGeometry(0.62, 0.13, 8, 20, Math.PI).translate(0, H / 2 - 0.04, 0).toNonIndexed(), latch(1).toNonIndexed(), latch(-1).toNonIndexed(),
    ]),
    gold: new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.3, metalness: 0.2, emissive: '#8a5200', emissiveIntensity: 0.4 }),
    dark: new THREE.MeshStandardMaterial({ color: '#b96a08', roughness: 0.4, metalness: 0.2, emissive: '#4a2600', emissiveIntensity: 0.4 }),
    chute: new THREE.SphereGeometry(3.8, 20, 6, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1, 0.6, 1),
    chuteMat: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide, emissive: '#6a4200', emissiveIntensity: 0.3 }),
    stringMat: new THREE.LineBasicMaterial({ color: '#8a5a10' }), strings,
    ring: () => mk(RING - 0.32, RING), fill: mk(RING - 0.85, RING - 0.38),
    beam: new THREE.CylinderGeometry(0.9, 1.7, 70, 16, 1, true).translate(0, 35, 0), mark: new THREE.CylinderGeometry(0.35, 0.75, 40, 12, 1, true).translate(0, 20, 0),
    glow, faces: {},
  });
}
function face(id) { // the front and back: a picture of what's inside
  const K = kit();
  if (K.faces[id]) return K.faces[id];
  const c = document.createElement('canvas'); c.width = 320; c.height = 240;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 240);
  g.addColorStop(0, '#ffd758'); g.addColorStop(1, '#f5a800');
  x.fillStyle = g; x.fillRect(0, 0, 320, 240);
  x.fillStyle = '#fff8e4'; x.beginPath(); if (x.roundRect) x.roundRect(78, 78, 164, 146, 26); else x.rect(78, 78, 164, 146); x.fill();
  x.strokeStyle = '#c97800'; x.lineWidth = 6; x.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  withArt(id, (img) => { x.drawImage(img, 94, 84, 132, 132); tex.needsUpdate = true; });
  return (K.faces[id] = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.1, emissive: '#6a4200', emissiveIntensity: 0.25 }));
}

export class Lunchbox {
  constructor(U) {
    this.U = U; this.game = U.game;
    this.box = null; this.done = [false, false];
    this.marks = new Map(); // holder -> the beam over them
  }
  reset() {
    this.box = null; this.done[0] = this.done[1] = false; // (the box itself went with the other boxes)
    for (const m of this.marks.values()) this.game.scene.remove(m);
    this.marks.clear();
    this._mark();
  }
  // Do Legendaries run out here? (King of the Utensil and the Test World keep theirs)
  get timed() { const m = this.game.mode; return m !== 'king' && m !== 'sandbox'; }

  // ---------------------------------------------------------------- it comes down
  _drops() {
    const g = this.game, T = g.tide;
    if (g.mode !== 'classic' || g.state !== 'play' || !T || T.mode !== 'wait' || (g.online && !g.net?.isHost)) return;
    for (let i = 0; i < DROPS.length; i++) {
      const P = DROPS[i];
      if (this.done[i] || T.phase !== P.phase || T.t > P.left) continue;
      this.done[i] = true;
      if (this.box || (P.over && g.aliveCount() <= P.over)) continue;
      const pos = this._spot(T);
      const out = new Set(); for (const a of g.actors) for (const id of g.arena.held(a)) out.add(id);
      if (pos) this.U._deliver(false, null, { id: pick(LEGENDARY_IDS.filter((id) => !out.has(id))), pos });
    }
  }
  // Open ground inside the next circle, clear all round and not in the soap: near its middle, and not too far from
  // the Titans still in it.
  _spot(T) {
    const g = this.game, world = g.world, C = nextCircle(T) || { x: T.x, z: T.z, r: (T.phases?.[T.phase]?.r ?? T.r) * 0.7 };
    let best = null, bd = Infinity;
    const names = ['floor', ...Object.keys(world.regions).filter((k) => k !== 'floor')];
    for (const name of names) {
      const R = world.regions[name];
      if (!R) continue;
      for (const f of [0.35, 0.8]) {
        const q = { ...R, minX: Math.max(R.minX, C.x - C.r * f), maxX: Math.min(R.maxX, C.x + C.r * f), minZ: Math.max(R.minZ, C.z - C.r * f), maxZ: Math.min(R.maxZ, C.z + C.r * f) };
        const m = Math.min(4, (q.maxX - q.minX) / 3, (q.maxZ - q.minZ) / 3);
        if (m <= 0.3) continue;
        for (let k = 0; k < 16; k++) {
          const p = world.randomOpenSpot(q, m), d = Math.hypot(p.x - C.x, p.z - C.z), s = d * 0.4 + this._crowd(p);
          if (!p.lengthSq() || s >= bd || d > C.r * 0.85 || !this._clear(p)) continue;
          bd = s; best = p;
        }
        if (best) return best;
      }
    }
    return best;
  }
  _crowd(p) { // how far off the 4 nearest Titans are, on average
    const l = this.game.actors.filter((a) => a.alive).map((a) => a.pos.distanceTo(p)).sort((x, y) => x - y).slice(0, 4);
    return l.reduce((s, d) => s + d, 0) / (l.length || 1);
  }
  _clear(p) {
    const g = this.game;
    if (g.world.inWater(p) || g.world.inHoney(p)) return false;
    for (let k = 0; k < 8; k++) { // level all round, with nothing tall over it
      const x = p.x + Math.cos(k * 0.785) * 3.2, z = p.z + Math.sin(k * 0.785) * 3.2;
      if (Math.abs(groundHeight(x, z, p.y + 1) - p.y) > 0.5 || groundHeight(x, z, 500, 0, 0.5) > p.y + 1) return false;
    }
    return g.utensils.boxes.every((b) => Math.hypot(b.pos.x - p.x, b.pos.z - p.z) > 7);
  }
  // The box itself, for Utensils._deliver (here or from the room).
  make(id, pos, landed, from) {
    const g = this.game, K = kit(), f = face(id);
    const grp = new THREE.Group(), box = new THREE.Group(), body = new THREE.Mesh(K.box, [K.gold, K.gold, K.gold, K.gold, f, f]);
    box.add(body, new THREE.Mesh(K.trim, K.dark));
    box.traverse((o) => { if (o.isMesh) o.castShadow = !!g.quality.dynamicShadows; });
    const chute = new THREE.Group();
    chute.add(new THREE.Mesh(K.chute, K.chuteMat), new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(K.strings), K.stringMat));
    chute.position.y = H / 2 + 3; chute.visible = !landed;
    grp.add(box, chute);
    const ring = new THREE.Mesh(K.ring(), K.glow(0.9)), fill = new THREE.Mesh(K.fill, K.glow(0.95)), beam = new THREE.Mesh(K.beam, K.glow(0.4));
    ring.position.set(pos.x, pos.y + 0.09, pos.z); fill.position.set(pos.x, pos.y + 0.1, pos.z); beam.position.copy(pos);
    fill.geometry.setDrawRange(0, 0); ring.renderOrder = 4; fill.renderOrder = 5; beam.renderOrder = 6;
    const y = landed ? pos.y : pos.y + from;
    grp.position.set(pos.x, y + H / 2, pos.z); grp.rotation.y = rand(-0.5, 0.5);
    g.scene.add(grp, ring, fill, beam);
    this.box = { id, gold: true, pos, y, h: H, grp, box, chute, ring, fill, beam, falling: !landed, sway: rand(0, 6), wob: rand(1, 2), wig: 0, born: g.time, lands: g.time + (landed ? 0 : FALL), holder: null, progress: 0, rival: false, hitAt: g.time, hp: 0 };
    this._mark();
    if (!landed && g.state !== 'menu') {
      const say = { title: 'Golden Lunchbox!', sub: 'A Legendary utensil is on its way down: stand in the ring to open it', dur: 3.2 };
      if (g.feel?.event) g.feel.event('lunchbox', say); else if (g.player) g.hud.banner(say.title, say.sub, say.dur);
    }
    return this.box;
  }
  // Everything it has in the scene (the highlight reels hide it: the beams would stand where the match ended).
  meshes() {
    const b = this.box, l = [...this.marks.values()];
    if (b) l.push(b.grp, b.ring, b.fill, b.beam);
    return l;
  }
  _mark() { // the pointer to it
    const b = this.box;
    this.game.feel?.marker?.('lunchbox', b ? { pos: b.pos, icon: utensilIcon(b.id), color: GOLD, label: 'Golden Lunchbox', pulse: true } : null);
  }
  // Someone has it (or it went): called by Utensils.openBox, which takes it off the map.
  opened(b, by) {
    const g = this.game, at = _v.set(b.pos.x, b.y + H / 2, b.pos.z), mine = !!g.player && (by || b.holder) === g.player;
    g.scene.remove(b.fill); b.fill.material.dispose();
    if (this.box === b) this.box = null;
    this._mark();
    g.fx.spray('chunks', at, 26, { speed: 9, up: 8, colors: BITS, size: 0.32, life: 1.1 });
    if (!mine) { g.fx.spray('puffs', at, 12, { speed: 5, up: 3, colors: BITS, size: 0.6, life: 0.7, grav: 0.1, grow: 1.2 }); g.fx.burst('jump', b.pos, 2.4); } // (yours goes off in your face: only the bits)
    g.sfx.play('boom', at, 0.5);
    const who = by || b.holder;
    if (who && g.player && who !== g.player) g.hud.toast(`${who.name} opened the Golden Lunchbox: ${UTENSIL_BY_ID[b.id].name}!`);
  }

  // ---------------------------------------------------------------- opening it
  _inRing(a, b) { return a.alive && Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) <= RING && Math.abs(a.pos.y - b.pos.y) < 2.2; }
  // Which of the Titans in the ring opens it. Teammates don't pause each other, so every game has to name the same one,
  // or two of them would each open it: a player before a bot, then the lowest id in the room (offline: the order
  // they're in, you first). The team that was opening it goes on.
  _opener(b) {
    const g = this.game, h = b.holder;
    let who = null, same = false;
    for (const a of g.actors) {
      if (!this._inRing(a, b) || this.has(a)) continue; // (one Legendary each)
      const s = a === h || g.teammates(a, h);
      if (!who || (s && !same) || (s === same && this._before(a, who))) { who = a; same = s; }
    }
    return who;
  }
  _before(a, c) {
    const g = this.game, bot = !!(a.isBot || a.isBotProxy);
    if (!g.online || !g.net) return false;
    return bot !== !!(c.isBot || c.isBotProxy) ? !bot : g.net._peerOf(a) < g.net._peerOf(c);
  }
  _count(b, dt) {
    const g = this.game, h = b.holder, who = this._opener(b);
    if (who !== h) { // a teammate goes on from where it was, but never opens it at once: the other game has to hear first
      b.progress = who && h?.alive && g.teammates(who, h) ? Math.min(b.progress, 1 - PASS / OPEN_FOR) : 0;
      b.holder = who; b.hitAt = g.time; b.hp = who ? who.hp + who.glaze : 0;
    }
    b.rival = false;
    if (!who) return;
    for (const a of g.actors) if (a !== who && this._inRing(a, b) && !g.teammates(a, who)) { b.rival = true; break; }
    // a hit starts it over (someone else's Titan: their health going down says so)
    const hp = who.hp + who.glaze, hit = who.isRemote ? hp < b.hp - 2.5 : who.lastHitAt > b.hitAt;
    b.hp = hp;
    if (hit) { b.hitAt = g.time; b.progress = 0; if (who === g.player) g.sfx.play('tick', null, 0.6); }
    if (b.rival) return;
    b.progress = Math.min(who.isRemote ? 0.98 : 1, b.progress + dt / OPEN_FOR); // (their game says when it's open)
    if (b.progress >= 1) this.U.openBox(b, who);
  }
  _look(b, dt) {
    const t = this.game.time, cam = this.game.camera.position, k = Math.round(b.progress * SEG) * 6, P = this.game.player;
    // it sinks while you stand in its ring, so you can see over it who's coming
    const s = damp(b.grp.scale.x, P && !b.falling && this._inRing(P, b) ? 0.6 : 1, 9, dt);
    b.grp.scale.setScalar(s); b.h = H * s;
    b.fill.geometry.setDrawRange(0, k);
    const c = b.rival ? '#ff4a3a' : b.holder ? '#3fd23a' : GOLD;
    b.fill.material.color.set(c); b.ring.material.color.set(c);
    b.ring.material.opacity = 0.75 + Math.sin(t * 5) * 0.2;
    b.beam.material.opacity = (0.4 + Math.sin(t * 2.5) * 0.08) * clamp((Math.hypot(cam.x - b.pos.x, cam.z - b.pos.z) - 3) / 14, 0.12, 1); // (thin up close: it'd be all you see)
    b.beam.rotation.y = t * 0.4;
  }

  // The HUD's line while you stand in the ring (null: you don't).
  brief(a) {
    const b = this.box;
    if (!b || b.falling || !this._inRing(a, b)) return null;
    if (this.has(a)) return { text: 'you already have a Legendary', warn: true };
    if (b.rival) return { text: 'waiting, a rival is in the ring', warn: true };
    return { text: b.holder && b.holder !== a ? 'your teammate is opening it' : `opening ${Math.floor(b.progress * 10) * 10}%` };
  }

  // ---------------------------------------------------------------- the Legendary's clock
  has(a) { // is a Titan carrying one?
    if (isLegendary(a.utensil)) return true;
    const l = a.isRemote ? a.netKit?.ids : a.utensils;
    if (l) for (let i = 0; i < l.length; i++) if (l[i] && isLegendary(l[i])) return true;
    return false;
  }
  lend(a, i, boxed) { if (this.timed) a.uStates[i].goldUntil = this.game.time + (boxed ? FROM_BOX : FROM_FLOOR); }
  left(a) { // seconds left of the one in hand (0: not on the clock)
    const u = a.uState?.goldUntil;
    return u ? Math.max(0, u - this.game.time) : 0;
  }
  keeps(s) { return s.goldUntil - this.game.time >= KEEP; } // (2.1: is enough of it left to put it down?)
  // Splatted: does it drop (true), or crumble?
  drops(a, id) {
    const i = a.utensils?.indexOf(id) ?? -1, u = i >= 0 ? a.uStates[i].goldUntil : 0;
    if (!u || u - this.game.time >= KEEP) return true;
    this._dust(a.pos);
    return false;
  }
  _dust(at) {
    const g = this.game;
    g.fx.spray('chunks', _v.copy(at).setY(at.y + 1.2), 16, { speed: 4, up: 3, colors: BITS, size: 0.16, life: 0.8 });
    g.sfx.play('crumble', at, 0.9);
  }
  _clock() {
    const g = this.game, now = g.time;
    for (const a of g.actors) {
      if (a.isRemote || !a.alive || !a.uStates) continue;
      for (let i = 0; i < a.utensils.length; i++) {
        const u = a.uStates[i]?.goldUntil;
        if (!u || now < u || !isLegendary(a.utensils[i])) continue;
        const id = a.utensils[i];
        a.utensils[i] = null; a.uStates[i] = this.U.constructor.freshState();
        if (a.uSel === i) {
          a.utensil = null; a.uState = a.uStates[i]; a.streamOn = false; a.charging = false;
          const k = a.utensils.findIndex(Boolean); if (k >= 0) this.U.select(a, k); // (back to one of your own)
        }
        this._dust(a.pos);
        if (a === g.player) g.hud.toast(`Your ${UTENSIL_BY_ID[id].name} crumbled`);
      }
    }
    if (g.online && !g.net?.isHost) return; // one nobody picks up doesn't lie there for ever (online the host says)
    for (const it of this.U.pickups) if (isLegendary(it.id) && now - it.born > LIES) {
      this._dust(it.pos);
      if (g.online && it.key) { g.net.event('ug', g.round.id, it.key); this.U.gone.add(it.key); }
      g.arena._take(it);
      break;
    }
  }
  // A golden beam over every Titan holding one (not your own: it'd be in your way), as in King of the Utensil.
  _marks() {
    const g = this.game, t = g.time;
    for (const a of g.actors) {
      const on = a.alive && this.has(a);
      let m = this.marks.get(a);
      if (!on) { if (m) { g.scene.remove(m); m.material.dispose(); this.marks.delete(a); } continue; }
      if (!m) { const K = kit(); m = new THREE.Mesh(K.mark, K.glow(0.4)); m.renderOrder = 6; g.scene.add(m); this.marks.set(a, m); }
      m.visible = a !== g.player;
      m.position.copy(a.pos);
      m.material.opacity = 0.34 + Math.sin(t * 3) * 0.08;
    }
    for (const [a, m] of this.marks) if (!g.actors.includes(a)) { g.scene.remove(m); m.material.dispose(); this.marks.delete(a); }
  }

  update(dt) {
    if (!this.timed) return;
    this._drops();
    const b = this.box;
    if (b) {
      if (!b.falling) {
        for (const a of this.game.actors) { // solid enough: nobody stands inside it
          if (!a.alive || a.isRemote || Math.abs(a.pos.y - b.pos.y) > 1.8) continue;
          const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, d = Math.hypot(dx, dz);
          if (d < 1.6 && d > 0.01) { a.pos.x += (dx / d) * (1.6 - d); a.pos.z += (dz / d) * (1.6 - d); }
        }
        this._count(b, dt);
      }
      if (this.box === b) this._look(b, dt);
    }
    this._clock();
    this._marks();
  }
}
