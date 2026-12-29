// (1.3.2) Your own pounce in Gone Rotten, seen through your own eyes: a hunter's.
//  - Stalking: a Fresh Titan ahead that a pounce would reach: claw marks close in round the crosshair, and your free hand
//    comes up, claws out, fingers rippling.
//  - The leap: both hands snap up beside your head and shoot out in front, claws bared and spread, closing in on the prey
//    the nearer it gets; your own teeth show at the top and bottom of the view, the edges of it go dark.
//  - The catch: the claws slam shut on it and the jaws snap to; the world stops for a blink; a shake, and it's ripped apart
//    to both sides.
//  - A miss: one paw rakes across, then the other, and they come down with you.
// Only for show: how fast, how far, how often and how hard a pounce is hasn't changed (rotten.js). The hands are put where
// this says by viewmodel.js (_two); no leaning or rolling of the view; Camera effects Off: no teeth and no dark edges.
import * as THREE from 'three';
import { clamp, damp, hasLineOfSight } from './core.js';
import { play } from './ultanim.js';
import { kindOf } from './rotten.js';

// The right hand (the left is its mirror image): time, where the palm is (camera space, m), the way it faces, how far the
// claws are out, how closed the hand is.
const LEAP = [[0, 0.36, -0.44, -0.6, -0.3, -0.4, -0.8, 0.3, 0], [0.055, 0.37, -0.08, -0.46, -0.1, 0, -1, 1, -0.1], [0.135, 0.25, -0.05, -1.06, -0.2, -0.75, -0.55, 1, -0.12], [0.2, 0.25, -0.12, -0.95, -0.25, -0.62, -0.65, 1, 0.05], [0.6, 0.26, -0.13, -0.98, -0.25, -0.62, -0.65, 1, 0]];
const BITE = [[0, 0.075, -0.11, -0.95, -0.95, -0.15, -0.3, 1, 0.5], [0.05, 0.06, -0.12, -0.9, -0.95, -0.15, -0.3, 1, 0.62], [0.13, 0.08, -0.17, -0.66, -0.9, -0.2, -0.4, 1, 0.6], [0.2, 0.42, 0.02, -0.78, -0.35, -0.3, -0.9, 1, 0.1], [0.3, 0.46, -0.1, -0.7, -0.3, -0.4, -0.85, 1, 0], [0.42, 0.42, -0.6, -0.55, -0.3, -0.4, -0.8, 0.4, 0]];
const BITE_L = [[0, 0.075, -0.14, -0.93, -0.95, -0.1, -0.3, 1, 0.5], [0.05, 0.06, -0.15, -0.88, -0.95, -0.1, -0.3, 1, 0.62], [0.13, 0.08, -0.22, -0.64, -0.9, -0.2, -0.4, 1, 0.6], [0.2, 0.42, -0.4, -0.72, -0.5, -0.3, -0.8, 1, 0.1], [0.3, 0.44, -0.46, -0.66, -0.4, -0.4, -0.8, 1, 0], [0.42, 0.42, -0.66, -0.55, -0.3, -0.4, -0.8, 0.4, 0]];
const RAKE = [[0, 0.26, -0.12, -0.96, -0.25, -0.62, -0.65, 1, 0], [0.05, 0.34, 0.05, -0.84, -0.4, -0.3, -0.85, 1, -0.1], [0.11, 0.06, -0.2, -0.92, -0.75, -0.45, -0.45, 1, 0.12], [0.17, -0.14, -0.38, -0.78, -0.8, -0.5, -0.3, 1, 0.2], [0.27, 0.02, -0.52, -0.66, -0.4, -0.85, -0.3, 1, 0.1], [0.38, 0.2, -0.66, -0.55, -0.3, -0.8, -0.4, 0.4, 0]];
const LAG = 0.022, SECOND = 0.09; // s: the left hand's a touch later; the second paw's rake
const OUT = 0.12;                 // s: back to how your hands were
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const _r = [], _l = [], _head = new THREE.Vector3(), _prey = new THREE.Vector3(), _inv = new THREE.Matrix4();

// The marks claws leave in the air: four thin crescents, drawn along from one end and gone from the same end.
const ARC = 18, CLAWS = 4;
function rakeGeometry() {
  const pos = [], idx = [], w = CLAWS * 2;
  for (let i = 0; i <= ARC; i++) for (let k = 0; k < CLAWS; k++) {
    const u = i / ARC, off = (k - (CLAWS - 1) / 2) * 0.17, len = 1 - Math.abs(k - 1.4) * 0.13, x = (u - 0.5) * len, y = off + 0.2 * (1 - (2 * u - 1) ** 2), t = 0.026 * Math.sin(Math.PI * u) ** 0.8;
    pos.push(x, y - t, 0, x, y + t, 0);
  }
  for (let i = 0; i < ARC; i++) for (let k = 0; k < CLAWS; k++) { const a = i * w + k * 2, b = a + w; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
}

// A row of teeth, from gum to tip, across the whole view: longer ones where a hunter has them, hanging lower at the sides.
function jawSvg() {
  const W = 1000, n = 15, gum = (x) => 62 + 74 * Math.abs(x / W * 2 - 1) ** 2.2, big = { 3: 1.75, 11: 1.75, 1: 1.2, 13: 1.2 }, step = W / n;
  let teeth = '', edge = `M-10 -10 L-10 ${gum(0)}`;
  for (let i = 0; i <= 40; i++) { const x = i * W / 40; edge += ` L${x} ${(gum(x) + 5 * Math.cos(x / step * Math.PI * 2)).toFixed(1)}`; }
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * step, y = gum(x) - 12, h = 52 * (big[i] || 0.85 + 0.15 * ((i * 7) % 3)), w = step * 0.47, lean = (0.5 - (i + 0.5) / n) * 10;
    teeth += `<path d="M${(x - w).toFixed(1)} ${y.toFixed(1)} C${(x - w * 0.95).toFixed(1)} ${(y + h * 0.5).toFixed(1)} ${(x - w * 0.42 + lean).toFixed(1)} ${(y + h).toFixed(1)} ${(x + lean).toFixed(1)} ${(y + h).toFixed(1)} S${(x + w * 0.95).toFixed(1)} ${(y + h * 0.5).toFixed(1)} ${(x + w).toFixed(1)} ${y.toFixed(1)}Z"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 240" preserveAspectRatio="none"><g fill="#efe6b0" stroke="#22142a" stroke-width="6" stroke-linejoin="round">${teeth}</g><path d="${edge} L${W + 10} -10Z" fill="#33451a" stroke="#1b250d" stroke-width="7"/></svg>`;
}
const CLAW_MARK = '<svg viewBox="0 0 40 80"><g fill="none" stroke-linecap="round"><path d="M34 8 Q8 22 10 42"/><path d="M36 26 Q18 36 18 54"/><path d="M38 46 Q28 54 28 70"/></g></svg>';
const CSS = `
.pn-dark { position: absolute; inset: 0; opacity: 0; display: none; pointer-events: none; background: radial-gradient(ellipse at 50% 48%, transparent 46%, rgba(16, 30, 4, 0.42) 76%, rgba(10, 20, 2, 0.8) 100%); }
.pn-jaw { position: absolute; left: calc(50% - max(52vw, 35vh)); width: max(104vw, 70vh); height: min(40vh, 56vw); display: none; pointer-events: none; will-change: transform; }
.pn-jaw svg { width: 100%; height: 100%; display: block; }
.pn-jaw.up { top: 0; } .pn-jaw.low { bottom: 0; } .pn-jaw.low svg { transform: scaleY(-1); }
.pn-prey { position: absolute; left: 50%; top: 50%; width: 0; height: 0; pointer-events: none; opacity: 0; transition: opacity 0.1s; }
.pn-prey span { position: absolute; top: -40px; width: 40px; height: 80px; transition: transform 0.16s cubic-bezier(0.2, 1.7, 0.4, 1); }
.pn-prey span:first-child { right: 30px; transform: translateX(-26px); } .pn-prey span:last-child { left: 30px; transform: translateX(26px) scaleX(-1); }
.pn-prey.on { opacity: 1; } .pn-prey.on span:first-child { transform: none; } .pn-prey.on span:last-child { transform: scaleX(-1); }
.pn-prey svg { width: 100%; height: 100%; overflow: visible; } .pn-prey g { stroke: #c6f24e; stroke-width: 5; filter: drop-shadow(0 0 0.6px #1c260c) drop-shadow(0 1px 1px #1c260c); }
.touchui .pn-prey { scale: 0.8; }
#hud.spectating .pn-prey, #hud.spectating .pn-jaw, #hud.spectating .pn-dark { display: none !important; }
.tbtn.roll.pn-ready { background: #a8dd3a; box-shadow: 0 0 0 4px rgba(168, 221, 58, 0.45); }
`;

export class Pounce {
  constructor(camera) {
    this.camera = camera;
    this.phase = null;       // 'leap', 'bite', 'miss' or null
    this.t = 0; this.w = 0;  // how long this phase has run; how much of your hands it has
    this.off = 0; this.near = 0; this.bites = 0; this.second = false;
    this.stalk = 0; this.ready = false; this.seen = false; this.seeAt = 0; this.clock = 0;
    this.jaw = 0; this.dark = 0;
    this.marks = null;
    this.hit = false; this.prey = null; this.aim = new THREE.Vector2(); // who's in your claws, and where they are in view
  }
  get on() { return this.phase !== null; }

  // The Fresh Titan a pounce from here would reach the way you look (or null), and how far ahead it is.
  _ahead(p, g) {
    const K = kindOf(p), far = K.leap * K.time * 0.95 + 1.9, side = 1.7 * Math.max(1, K.size), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    let best = null, bd = far;
    for (const o of g.actors) {
      if (!o.alive || o.rotten || Math.abs(o.pos.y - p.pos.y) > 2.2) continue;
      const dx = o.pos.x - p.pos.x, dz = o.pos.z - p.pos.z, d = dx * fx + dz * fz;
      if (d < 0.3 || d > bd || Math.abs(dx * fz - dz * fx) > side) continue;
      best = o; bd = d;
    }
    this.gap = bd;
    return best;
  }

  // Every frame, before the hands are placed. fp: you see through your Titan's eyes.
  step(dt, p, fp) {
    const g = p.game, hunt = !!(g && p.alive && p.rotten && g.arena?.rottenMode && g.state === 'play' && p === g.player && !g.highlights?.playing);
    this.clock += dt;
    const leaping = hunt && p.dashT > 0 && !p.isFrozen();
    if (!hunt) { this.phase = null; this.w = 0; }
    else if (leaping && !this.was) { this.phase = 'leap'; this.t = this.off = this.near = 0; this.bites = p.bitN || 0; this.w = fp ? this.w : 0; }
    else this.t += dt;
    this.was = leaping;
    if (this.phase === 'leap') {
      const o = this._ahead(p, g);
      this.near = damp(this.near, o ? clamp01(1 - (this.gap - 2) / 4) : 0, 30, dt);
      if ((p.bitN || 0) !== this.bites) { this.phase = 'bite'; this.t = 0; this.prey = p.bitWho; this.aim.set(0, 0); this.hit = true; this._mark(0, 0.3, -0.02, 0.5, 0.58, 1, 0.13); this._mark(1, -0.3, -0.24, 0.45, 0.58, -1, 0.13); }
      else if (!leaping) { this.phase = 'miss'; this.t = 0; this.second = false; g.feel.rake(); this._mark(0, 0.06, -0.14, 0.62, 0.72, -1, 0.05); this._mark(1, -0.06, -0.16, -0.62, 0.72, 1, 0.05 + SECOND); }
    } else if (this.phase === 'miss' && !this.second && this.t > SECOND) { this.second = true; g.feel.rake(0.8); }
    // your hands: in at once, back when it's over (sooner if you're already throwing again)
    const len = this.phase === 'bite' ? 0.34 : this.phase === 'miss' ? 0.38 : 9;
    if (this.phase && (this.t > len || (this.phase !== 'leap' && this.t > 0.12 && (p.charging || p.thrT < 0.1 || p.eat)))) { this.off += dt; if (this.off >= OUT) this.phase = null; }
    this.w = !this.phase ? 0 : this.off > 0 ? 1 - clamp01(this.off / OUT) : Math.min(1, this.w + dt / 0.035);
    // stalking
    const can = hunt && !this.phase && !leaping && g.time >= p.dodgeReadyAt && p.stamina >= 25 && !p.isFrozen() && !p.isTripped?.() && (p.onGround || p.airDashes < 1);
    if ((this.seeAt -= dt) <= 0) { this.seeAt = 0.1; const o = can ? this._ahead(p, g) : null; this.seen = !!o && hasLineOfSight(p.headPos(_head), o.headPos(_prey)); }
    this.ready = can && this.seen;
    this.stalk = damp(this.stalk, this.ready ? 1 : 0, this.ready ? 11 : 8, dt); if (this.stalk < 0.004) this.stalk = 0;
    this._see(dt, p, g, fp && hunt, hunt);
    this._marks(dt, fp && hunt);
  }

  // Where the hands go, into viewmodel.js's D (both hands' places in camera space).
  hands(D) {
    const u = this.t, slim = Math.min(1, Math.max(0.62, this.camera.aspect / 1.15)); // (an upright phone sees less to the sides)
    let R, L, sh = 0;
    if (this.phase === 'bite') { R = play(BITE, Math.min(u, 0.42), _r); L = play(BITE_L, Math.min(u, 0.42), _l); sh = u < 0.14 ? 0.018 * Math.sin(u * 95) : 0; }
    else if (this.phase === 'miss') { R = play(RAKE, Math.min(u, 0.38), _r); L = play(RAKE, clamp(u - SECOND, 0, 0.38), _l); }
    else { R = play(LEAP, Math.min(u, 0.6), _r); L = play(LEAP, clamp(u - LAG, 0, 0.6), _l); }
    let kr = 1, ripple = 0;
    if (this.phase === 'bite') { // (the claws shut on it, wherever in view it is)
      if (u < 0.15 && this.prey) { this.prey.center(_prey).applyMatrix4(_inv.copy(this.camera.matrixWorld).invert()); if (_prey.z < -0.4) this.aim.set(clamp(_prey.x / -_prey.z * 0.9, -0.28, 0.28), clamp(_prey.y / -_prey.z * 0.9 + 0.14, -0.28, 0.16)); }
      sh += this.aim.x;
    }
    if (this.phase === 'leap') { kr = 1 - 0.5 * this.near; ripple = 0.07 * Math.sin(u * 34) + 0.12 * this.near; }
    const up = this.phase === 'bite' ? this.aim.y : 0;
    D.C.set(R[0] * kr * slim + sh, R[1] + up, R[2]); D.L.set(-L[0] * kr * slim + sh, L[1] - 0.02 + up, L[2]);
    D.nR.set(R[3], R[4], R[5]); D.nL.set(-L[3], L[4], L[5]);
    D.cR = R[6]; D.cL = L[6]; D.fr = R[7] + ripple; D.fl = L[7] + ripple;
    D.keep = 0.55; D.tw = D.roll = D.side = 0;
  }
  // The free hand while you stalk: up at the side, its claws opening and closing one after another.
  prowl(D, bob) {
    const t = this.clock, slim = Math.min(1, Math.max(0.55, this.camera.aspect / 1.2));
    D.L.set(-0.36 * slim, -0.3 + 0.012 * Math.sin(t * 2.6) + bob, -0.74 - 0.02 * Math.sin(t * 2.6)); D.nL.set(0.35, -0.35, -0.85);
    D.cL = 1; D.fl = 0.1 + 0.16 * Math.max(0, Math.sin(t * 7)); D.keep = 0.5; D.tw = D.roll = 0;
  }

  // ---- the marks in the air
  _mark(i, x, y, rot, size, dir, wait) {
    if (!this.marks) {
      const g = rakeGeometry(), m = new THREE.MeshBasicMaterial({ color: '#e9ffb0', transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
      this.marks = [0, 1].map(() => { const o = new THREE.Mesh(g.clone(), m.clone()); o.visible = false; o.renderOrder = 998; o.frustumCulled = false; o.userData.t = 9; this.camera.add(o); return o; });
    }
    const o = this.marks[i], slim = Math.min(1, Math.max(0.6, this.camera.aspect / 1.15));
    o.position.set(x * slim, y, -0.98); o.rotation.z = rot; o.scale.set(size * dir * slim, size, 1); o.userData.t = -wait;
  }
  _marks(dt, show) {
    if (!this.marks) return;
    for (const o of this.marks) {
      const t = (o.userData.t += dt), head = clamp01(t / 0.07), tail = clamp01((t - 0.06) / 0.14);
      o.visible = show && t > 0 && tail < 1;
      if (!o.visible) continue;
      const a = Math.floor(tail * ARC), b = Math.ceil(head * ARC);
      o.geometry.setDrawRange(a * CLAWS * 6, Math.max(0, b - a) * CLAWS * 6);
      o.material.opacity = 0.85 * (1 - tail) ** 0.7;
    }
  }

  // ---- over the view: your teeth, the dark at its edges, the claw marks round the crosshair, the phone's button
  _build() {
    const hud = document.getElementById('hud'), under = hud?.firstElementChild;
    if (!under) return false;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const add = (cls, html, at) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; e.setAttribute('aria-hidden', 'true'); at.before(e); return e; };
    const jaw = jawSvg();
    this.darkEl = add('pn-dark', '', under); this.upEl = add('pn-jaw up', jaw, under); this.lowEl = add('pn-jaw low', jaw, under);
    this.preyEl = add('pn-prey', `<span>${CLAW_MARK}</span><span>${CLAW_MARK}</span>`, document.getElementById('crosshair') || under);
    this.btn = document.getElementById('tDash');
    return true;
  }
  _see(dt, p, g, show, hunt) {
    if (!this.upEl && (!hunt || typeof document === 'undefined' || !this._build())) return;
    const lv = g?.camfx ? Math.min(1, g.camfx.level) : 1, u = this.t;
    let jaw = 0, dark = 0;
    if (show && lv > 0) {
      if (this.phase === 'leap') { jaw = 0.3 * clamp01(u / 0.09) + 0.05 * this.near; dark = clamp01(u / 0.1); }
      else if (this.phase === 'bite') { jaw = u < 0.045 ? 0.35 + 0.65 * (u / 0.045) : u < 0.12 ? 1 : Math.max(0, 1 - (u - 0.12) / 0.13); dark = Math.max(0, 1 - u / 0.3); }
      else if (this.phase === 'miss') { jaw = 0.3 * Math.max(0, 1 - u / 0.14); dark = Math.max(0, 1 - u / 0.2); }
      jaw *= 0.6 + 0.4 * lv; dark *= lv;
    }
    const j = Math.round(jaw * 400) / 400, d = Math.round(dark * 50) / 50;
    if (j !== this.jaw) {
      if (!j !== !this.jaw) this.upEl.style.display = this.lowEl.style.display = j ? 'block' : 'none';
      this.jaw = j;
      const y = (-100 * (1 - j) ** 1.94).toFixed(1); // (all the way shut they still leave the middle clear)
      this.upEl.style.transform = `translateY(${y}%)`; this.lowEl.style.transform = `translateY(${-y}%)`;
    }
    if (d !== this.dark) { if (!d !== !this.dark) this.darkEl.style.display = d ? 'block' : 'none'; this.dark = d; this.darkEl.style.opacity = d; }
    const on = this.ready && hunt;
    if (on !== this.preyOn) { this.preyOn = on; this.preyEl.classList.toggle('on', on); this.btn?.classList.toggle('pn-ready', on); }
    if (hunt !== this.named && this.btn) { this.named = hunt; this.btn.textContent = hunt ? 'Pounce' : 'Dash'; }
  }
}
