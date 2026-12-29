// (1.3) The clothes' paint: seams, stripes, buttons, pockets, badges. Each skin paints one sheet
// (SHEET in human.js says where on it the shirt, sleeves and trousers are), so all that detail costs no
// extra drawing. Everything is in metres on the body, so a 3 cm button is a 3 cm button.
import * as THREE from 'three';
import { SHEET } from './human.js';

const _a = new THREE.Color(), _b = new THREE.Color();
export const mixHex = (a, b, k) => '#' + _a.set(a).lerp(_b.set(b), k).getHexString();
export const dark = (c, k = 0.25) => mixHex(c, '#120c1c', k), light = (c, k = 0.25) => mixHex(c, '#ffffff', k);
const TAU = Math.PI * 2;

export class Paint {
  constructor(size) {
    const c = this.canvas = document.createElement('canvas');
    c.width = SHEET.w * size; c.height = SHEET.h * size;
    this.k = size; this.g = c.getContext('2d');
    this.g.fillStyle = '#ffffff'; this.g.fillRect(0, 0, c.width, c.height);
  }
  _in(r, m, fn) {
    const g = this.g, k = this.k; g.save(); g.setTransform(k, 0, 0, k, 0, 0);
    g.beginPath(); g.rect(r[0], r[1], r[2], r[3]); g.clip(); g.transform(...m); g.lineJoin = g.lineCap = 'round'; fn(g, this); g.restore();
  }
  // The shirt and hips: x from the middle of the front (+: their left; the middle of the back is +-0.5), y the height.
  torso(fn) { this._in(SHEET.torso, [508, 0, 0, -348 / 0.76, 256, 2 + (1.56 * 348) / 0.76], fn); }
  back(fn) { for (const s of [-0.5, 0.5]) this.torso((g, p) => { g.translate(s, 0); fn(g, p); }); } // x from the middle of the back
  // Both arms: x from the outside of the arm (+: to the back), s down from the shoulder.
  arm(fn) { this._in(SHEET.arm, [188 / 0.42, 0, 0, 268 / 0.62, 864, 2 + (0.06 * 268) / 0.62], fn); }
  // Both legs: x from the front (+: to the outside), s down from the hip.
  leg(fn) { this._in(SHEET.leg, [252 / 0.5, 0, 0, 412 / 0.92, 640, 2 + (0.07 * 412) / 0.92], fn); }

  // A corner for the pieces modelled on top (wardrobe.js: uv): a cape's lining, a kite's face. 0 .. 1 both ways, up.
  more(fn) { const r = SHEET.more; this._in(r, [r[2] - 4, 0, 0, -(r[3] - 4), r[0] + 2, r[1] + r[3] - 2], fn); }

  // ---- what to draw with, in any of those
  rect(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  poly(g, pts, c, line = 0, close = true) {
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath();
    if (line) { g.strokeStyle = c; g.lineWidth = line; g.stroke(); } else { g.fillStyle = c; g.fill(); }
  }
  line(g, pts, c, w) { this.poly(g, pts, c, w, false); }
  dot(g, x, y, r, c, ry = r) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, TAU); g.fill(); }
  ring(g, x, y, r, c, w) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(x, y, r, r, 0, 0, TAU); g.stroke(); }
  star(g, x, y, r, c, n = 5, inner = 0.45, turn = 0) { const q = []; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU + Math.PI / 2 + turn, R = i % 2 ? r * inner : r; q.push([x + Math.cos(a) * R, y + Math.sin(a) * R]); } this.poly(g, q, c); }
  seam(g, pts, w = 0.0035) { // a sewn seam: a dark line with light stitches beside it
    this.line(g, pts, 'rgba(20,10,30,0.34)', w);
  }
  stitch(g, pts, c = 'rgba(255,255,255,0.55)', w = 0.003, gap = 0.009) { g.save(); g.setLineDash([gap, gap * 0.8]); g.lineCap = 'butt'; this.line(g, pts, c, w); g.restore(); }
  button(g, x, y, r, c) { this.dot(g, x, y - r * 0.2, r * 1.15, 'rgba(20,10,30,0.35)'); this.dot(g, x, y, r, c); this.ring(g, x, y, r * 0.72, dark(c, 0.22), r * 0.16); this.dot(g, x - r * 0.25, y, r * 0.14, dark(c, 0.55)); this.dot(g, x + r * 0.25, y, r * 0.14, dark(c, 0.55)); }
  zip(g, x, y0, y1, c = '#c9ced6') { this.rect(g, x - 0.009, Math.min(y0, y1), 0.018, Math.abs(y1 - y0), 'rgba(20,10,30,0.5)'); this.stitch(g, [[x, y0], [x, y1]], c, 0.011, 0.0055); }
  pocket(g, x, y, w, h, c, flap = null) { // its top edge at y
    const q = [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y - h * 0.75], [x + w * 0.36, y - h], [x - w * 0.36, y - h], [x - w / 2, y - h * 0.75]];
    this.poly(g, q.map(([a, b]) => [a, b - 0.004]), 'rgba(20,10,30,0.28)'); this.poly(g, q, c); this.poly(g, q, dark(c, 0.3), 0.003);
    this.stitch(g, q.slice(1).concat([q[0]]).map(([a, b]) => [x + (a - x) * 0.88, y - (y - b) * 0.9 - 0.004]), light(c, 0.35), 0.0025);
    if (flap) { const f = [[x - w * 0.53, y + 0.006], [x + w * 0.53, y + 0.006], [x + w * 0.53, y - h * 0.26], [x, y - h * 0.4], [x - w * 0.53, y - h * 0.26]]; this.poly(g, f.map(([a, b]) => [a, b - 0.004]), 'rgba(20,10,30,0.25)'); this.poly(g, f, flap); this.button(g, x, y - h * 0.2, 0.008, light(flap, 0.5)); }
  }
  // stripes across (y from y0 up to y1, in turn), checks and dots, over a box
  bands(g, x0, x1, y0, y1, h, cs) { for (let y = y0, i = 0; y < y1; y += h, i++) if (cs[i % cs.length]) this.rect(g, x0, y, x1 - x0, h * 1.02, cs[i % cs.length]); }
  checks(g, x0, x1, y0, y1, s, c) { let r = 0; for (let y = y0; y < y1; y += s, r++) for (let x = x0 + (r % 2) * s; x < x1; x += s * 2) this.rect(g, x, y, s, s, c); }
  dots(g, x0, x1, y0, y1, s, r, c) { let q = 0; for (let y = y0; y <= y1; y += s * 0.87, q++) for (let x = x0 + (q % 2) * s * 0.5; x <= x1; x += s) this.dot(g, x, y, r, typeof c === 'function' ? c(x, y, q) : c); }
  grid(g, x0, x1, y0, y1, s, c, w, tilt = false) {
    g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
    const L = x1 - x0 + y1 - y0;
    if (tilt) for (let d = -L; d < L; d += s) { this.line(g, [[x0 + d, y0], [x0 + d + L, y0 + L]], c, w); this.line(g, [[x0 + d + L, y0], [x0 + d, y0 + L]], c, w); }
    else { for (let x = x0; x <= x1; x += s) this.line(g, [[x, y0], [x, y1]], c, w); for (let y = y0; y <= y1; y += s) this.line(g, [[x0, y], [x1, y]], c, w); }
    g.restore();
  }
  // a night sky: deep blue to purple, clouds of colour, stars small and big
  sky(g, x0, x1, y0, y1, n, seed = 1, big = 0.011) {
    const R = (i) => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); }, w = x1 - x0, h = y1 - y0;
    g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
    const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, '#1b1150'); f.addColorStop(0.55, '#33208c'); f.addColorStop(1, '#4a2aa8'); g.fillStyle = f; g.fillRect(x0, y0, w, h);
    ['#ff5ad0', '#3fd0ff', '#a860ff', '#ff7ab8', '#4f7bff'].forEach((c, i) => { for (let j = 0; j < 2; j++) this.soft(g, x0 + R(i * 7 + j + 1) * w, y0 + R(i * 5 + j + 40) * h, w * (0.16 + 0.12 * R(i + j + 9)), h * (0.14 + 0.12 * R(i + j + 19)), c, 0.55); });
    for (let i = 0; i < n; i++) { const x = x0 + R(i + 100) * w, y = y0 + R(i + 400) * h, s = R(i + 700), c = ['#ffffff', '#fff3b0', '#bfe8ff'][i % 3]; if (s > 0.86) this.star(g, x, y, big * (0.7 + s * 0.6), c, 4, 0.3); else this.dot(g, x, y, big * (0.1 + 0.18 * s), c); }
    g.restore();
  }
  // Something soft: a shadow or a glow
  soft(g, x, y, rx, ry, c, a = 0.3) {
    g.save(); g.translate(x, y); g.scale(rx, ry); const f = g.createRadialGradient(0, 0, 0, 0, 0, 1); _a.set(c); const s = `${Math.round(_a.getHex() >> 16 & 255)},${_a.getHex() >> 8 & 255},${_a.getHex() & 255}`;
    f.addColorStop(0, `rgba(${s},${a})`); f.addColorStop(1, `rgba(${s},0)`); g.fillStyle = f; g.fillRect(-1, -1, 2, 2); g.restore();
  }

  // The plain clothes every skin starts from: shirt, collar, trousers, sleeves, boots, with seams and soft folds.
  base(q) {
    const long = q.sleeves === 'long', none = q.sleeves === 'none', S = 'rgba(20,10,30,';
    this.torso((g) => {
      this.rect(g, -0.6, 0.995, 1.2, 0.6, q.shirt); this.rect(g, -0.6, 1.4945, 1.2, 0.1, q.collar);
      this.rect(g, -0.6, 0.965, 1.2, 0.03, '#ffffff'); this.rect(g, -0.6, 0.7, 1.2, 0.265, q.pants);
      for (const s of [1, -1]) { this.soft(g, 0.25 * s, 1.36, 0.09, 0.13, '#160c20', 0.26); this.soft(g, 0.25 * s, 1.03, 0.12, 0.05, '#160c20', 0.2); this.seam(g, [[0.25 * s, 1.3], [0.25 * s, 0.995]], 0.003); }
      this.soft(g, 0, 1.36, 0.17, 0.1, '#ffffff', 0.13); // (light on the chest)
      for (const [x, y, w, t] of [[0.17, 1.06, 0.07, 0.02], [-0.15, 1.08, 0.08, -0.02], [0.13, 1.12, 0.05, 0.015], [-0.4, 1.06, 0.08, 0.02], [0.41, 1.08, 0.07, -0.02]]) this.line(g, [[x - w, y], [x, y + t], [x + w, y + t * 0.4]], S + '0.1)', 0.009); // (folds)
      this.rect(g, -0.6, 0.995, 1.2, 0.0035, S + '0.4)'); this.stitch(g, [[-0.5, 1.011], [0.5, 1.011]], 'rgba(255,255,255,0.28)', 0.0025);
      this.rect(g, -0.6, 1.491, 1.2, 0.005, S + '0.28)');
      this.seam(g, [[0, 0.965], [0, 0.85]]); for (const s of [1, -1]) { this.line(g, [[0.1 * s, 0.962], [0.175 * s, 0.915]], S + '0.35)', 0.004); this.seam(g, [[0.25 * s, 0.965], [0.25 * s, 0.8]], 0.003); }
      for (const s of [1, -1]) this.pocket(g, 0.405 * s, 0.94, 0.09, 0.075, mixHex(q.pants, '#120c1c', 0.1));
    });
    this.arm((g) => {
      if (!none) this.rect(g, -0.3, -0.1, 0.6, long ? 0.8 : 0.2295, q.shirt);
      if (!none && !long) { this.rect(g, -0.3, 0.1295, 0.6, 0.017, q.accent); this.rect(g, -0.3, 0.126, 0.6, 0.005, S + '0.25)'); }
      if (long) {
        this.rect(g, -0.3, 0.5205, 0.6, 0.1, q.accent); this.rect(g, -0.3, 0.516, 0.6, 0.006, S + '0.3)');
        for (const [s, d] of [[0.255, 0.012], [0.285, -0.01], [0.31, 0.012], [0.47, 0.008], [0.49, -0.006]]) this.line(g, [[-0.17, s], [-0.1, s + d], [-0.02, s]], S + '0.13)', 0.007);
      }
      if (!none) this.soft(g, -0.21, 0.04, 0.1, 0.12, '#160c20', 0.28), this.soft(g, 0.21, 0.04, 0.1, 0.12, '#160c20', 0.28), this.soft(g, 0, 0.03, 0.09, 0.08, '#ffffff', 0.14);
      if (!none) this.line(g, [[-0.2, 0.012], [0.2, 0.012]], S + '0.1)', 0.004);
    });
    this.leg((g) => {
      this.rect(g, -0.3, -0.1, 0.6, 1.1, q.pants);
      this.seam(g, [[0.125, -0.07], [0.125, 0.45]], 0.003); this.soft(g, 0, 0.18, 0.07, 0.2, '#ffffff', 0.09);
      for (const [s, d] of [[0.395, 0.012], [0.425, -0.012], [0.46, 0.01]]) this.line(g, [[-0.075, s], [0, s + d], [0.075, s]], S + '0.12)', 0.008);
      if (q.boots) { this.rect(g, -0.3, 0.45, 0.6, 0.5, q.boots); this.rect(g, -0.3, 0.45, 0.6, 0.022, dark(q.boots, 0.28)); this.rect(g, -0.3, 0.472, 0.6, 0.004, light(q.boots, 0.2)); this.soft(g, 0, 0.62, 0.05, 0.12, '#ffffff', 0.14); }
      else { for (const [s, d] of [[0.7, 0.012], [0.735, -0.012], [0.765, 0.01]]) this.line(g, [[-0.12, s], [0, s + d], [0.12, s]], S + '0.12)', 0.008); this.rect(g, -0.3, 0.772, 0.6, 0.004, S + '0.3)'); }
    });
  }
  texture() {
    const t = new THREE.CanvasTexture(this.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
}

// One sheet per outfit (and per shirt and skin colour), shared by everybody who wears it; the last few nobody wears are kept.
const SHEETS = new Map(), SPARE = 5;
export const clothSize = { k: 0.5 }; // half size in a match and for the little pictures, whole on the Locker's stage (titanPreview)
export function clothFor(key, draw, k = clothSize.k) {
  key = `${key}|${k}`;
  let e = SHEETS.get(key);
  if (!e) { const p = new Paint(k); draw(p); e = { t: p.texture(), n: 0 }; e.t.userData.sheet = key; }
  SHEETS.delete(key); SHEETS.set(key, e); // (the newest last)
  return e.t;
}
export function wearCloth(t, on) { // somebody puts it on, or takes it off
  const e = t && SHEETS.get(t.userData.sheet);
  if (!e) return;
  e.n = Math.max(0, e.n + (on ? 1 : -1));
  let spare = 0; for (const x of SHEETS.values()) if (!x.n) spare++;
  for (const [k, x] of SHEETS) { if (spare <= SPARE) break; if (!x.n && x !== e) { x.t.dispose(); SHEETS.delete(k); spare--; } }
}
export const clothCount = () => SHEETS.size;
