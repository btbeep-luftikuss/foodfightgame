// Things several outfits have (1.3): cuffs, buckles, pouches, bows, scarves, sashes, candles, sprinkles. See skins.js.
import * as THREE from 'three';
import { BI as K_B, torsoPoint, torsoBones, legPoint } from './human.js';
import { dark, light } from './cloth.js';
import { M, V, sstep, lerp, TAU, HALF } from './wardrobe.js';

let _glass = null;
export const GLASS = () => (_glass ||= new THREE.MeshStandardMaterial({ color: '#cfefff', transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, depthWrite: false }));
const { cos, sin, abs, PI } = Math;
export const around = (n, fn, a0 = 0) => { for (let i = 0; i < n; i++) fn(a0 + (i / n) * TAU, i); };
export const fade = (y0, y1, a = 0.72, b = 1.06) => (p) => lerp(a, b, sstep(y0, y1, p.y)); // darker at y0, lighter at y1
// boots' tops, turned over
export const cuffs = (K, c, { s = 0.45, w = 0.06, off = 0.03, flare = 0.012 } = {}) => K.both((k) => K.leg(k, { s0: s - 0.012, s1: s + w, off: (t) => off + flare * (1 - t), n: 3 }, c));
export const gloveCuffs = (K, c, { s0 = 0.43, s1 = 0.535, off = 0.018, flare = 0.02 } = {}) => K.both((k) => K.sleeve(k, { s0, s1, off: (t) => off + flare * (1 - t), n: 3 }, c));
export const beltBuckle = (K, frame, plate, { r = 0.034, y = 0.98, z = 0 } = {}) => { K.block(M(0, y, 0.122 + z), r * 2.3, r * 1.75, 0.018, frame, 'hips', 0.3); if (plate) K.block(M(0, y, 0.13 + z), r * 1.5, r * 1.0, 0.014, plate, 'hips', 0.3); };
export const pouch = (K, a, c, flap, y = 0.955, w = 0.062) => { const m = M(sin(a) * 0.178, y, cos(a) * 0.128, 0, a, 0); K.block(m, w, 0.066, 0.04, c, 'hips', 0.3); K.block(M(sin(a) * 0.186, y + 0.02, cos(a) * 0.136, 0, a, 0), w * 1.06, 0.03, 0.036, flap, 'hips', 0.35); };
export const bow = (K, m, s, c, knot, bone) => { for (const k of [1, -1]) K.sheet(4, 5, (u, v, p) => { const w = (0.35 + 0.75 * sin(PI * (0.12 + u * 0.72))) * s * 0.62, b = sin(u * PI) * s * 0.28; return p.set(k * u * s * 1.25, (v - 0.5) * 2 * w * 0.72, b * cos((v - 0.5) * 2.4) + 0.004).applyMatrix4(m); }, { c, sh: 0.98 }, bone, { th: s * 0.16 }); K.ball(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, s * 0.12)), [s * 0.24, s * 0.28, s * 0.2], knot || c, bone, { e: 0.7 }); };
export const dangle = (K, x, y, z, len, w, c, bone = 'cape', { tilt = 0, sway = 0.05, back = true } = {}) => K.sheet(6, 2, (u, v, p) => p.set(x + (v - 0.5) * w * (0.8 + 0.4 * u) + tilt * u * len, y - u * len, z + (back ? -1 : 1) * (sway * sin(u * 4.2) + 0.03 * u)), c, bone, { th: 0.009 });
export const scarfNeck = (K, c, knot = null, { t = 0.034, tails = 1 } = {}) => {
  K.neck({ c, sh: (p) => 0.86 + 0.2 * sstep(1.46, 1.53, p.y) }, { y: 1.497, t, R: 0.108, tall: 0.95, lumps: 5, lump: 0.14 });
  if (tails) { K.sheet(4, 5, (u, v, p) => { const s = (v - 0.5) * 2; return p.set(s * 0.088 * (1 - u * 0.96), 1.485 - u * 0.12, 0.118 + 0.02 * (1 - s * s) * (1 - u) + 0.012 * u); }, { c, sh: 1.02 }, 'chest', { th: 0.016 }); }
  if (knot) K.ball(M(0, 1.476, 0.142), [0.02, 0.017, 0.015], knot, 'chest');
};
export const spark = (K, x, y, z, r, c, bone, turn = 0) => { for (const [a, b] of [[0, 0], [HALF, 0], [0, HALF]]) if (!b) K.lathe([[0, -r * 1.35], [r * 0.2, -r * 0.24], [r * 0.2, r * 0.24], [0, r * 1.35]], M(x, y, z, 0, turn, a), c, bone, { n: 4 }); K.ball(M(x, y, z), r * 0.32, c, bone); }; // a twinkle
export const sprinkle = (K, m, c, bone, s = 1) => K.tube([V(-0.012 * s, 0, 0).applyMatrix4(m), V(0.012 * s, 0, 0).applyMatrix4(m)], 0.0048 * s, c, bone, { n: 1, m: K.hi ? 6 : 4 });
export const candle = (K, m, c, flame, bone, h = 0.06) => { K.cyl(m, 0.011, 0.011, h, c, bone, { bevel: 0.2 }); const f = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, h + 0.004, 0)); K.lathe([[0, 0], [0.011, 0.012], [0.008, 0.028], [0, 0.046]], f, flame, bone); };
export const S35 = 'rgba(20,10,30,0.35)';
export const belly = (p, c, { y0 = 1.02, y1 = 1.44, w = 0.13, bars = 0 } = {}) => p.torso((g) => { const cy = (y0 + y1) / 2; p.dot(g, 0, cy, w, c, (y1 - y0) / 2); if (bars) { g.save(); g.beginPath(); g.ellipse(0, cy, w, (y1 - y0) / 2, 0, 0, TAU); g.clip(); for (let i = 1; i < bars; i++) { const y = lerp(y0, y1, i / bars); p.line(g, [[-w, y + 0.012], [0, y - 0.004], [w, y + 0.012]], dark(c, 0.18), 0.006); } g.restore(); } });
export const openCoat = (p, q, { coat, trim, w = 0.05, w1 = 0.09, inner }) => p.torso((g) => { // a coat open down the front, over what's under it (inner)
  if (inner) { p.poly(g, [[-w - 0.015, 1.5], [w + 0.015, 1.5], [w1, 0.995], [-w1, 0.995]], inner); p.line(g, [[0, 1.49], [0, 1.0]], S35, 0.003); }
  for (const s of [1, -1]) { p.poly(g, [[s * (w + 0.012), 1.5], [s * 0.14, 1.5], [s * 0.115, 1.38], [s * 0.135, 1.36], [s * (w + 0.02), 1.2]], light(coat, 0.1)); p.line(g, [[s * (w + 0.012), 1.5], [s * 0.115, 1.385], [s * 0.135, 1.36], [s * (w + 0.02), 1.2], [s * w1, 0.995]], trim, 0.009); }
});

// a sash from one shoulder to the other hip, lying on the chest and back
export const sash = (K, c, { w = 0.03, gem = 'gold', off = 0.022 } = {}) => {
  K.sheet(2, K.hi ? 40 : 16, (u, v, p) => { const a = v * TAU, y = 1.235 + 0.2 * sin(a + 0.35) - (u - 0.5) * 2 * w; return torsoPoint(Math.min(1.485, y), a, p, off); }, { c, sh: 1, b: (p) => torsoBones(p.x, p.y) }, null, { th: 0.01, loop: true });
  if (gem) { const p = torsoPoint(1.05, 5.0, V(), off + 0.01); K.ball(new THREE.Matrix4().setPosition(p), [0.022, 0.022, 0.014], gem, 'hips'); }
};
export const torsoPt = (y, a, off) => torsoPoint(y, a, V(), off);
export const legPt = (s, y, a, off) => legPoint(s, y, a, V(), off);
export const legBone = (s, side) => (s < 0.4 ? 'thigh' : 'shin') + (side > 0 ? 'L' : 'R');
export const skirtBones = (stiff) => (p) => { const k = sstep(0.97, 0.7, p.y) * stiff, l = sstep(-0.09, 0.09, p.x); return [[K_B.hips, 1 - k], [K_B.thighL, k * l], [K_B.thighR, k * (1 - l)]]; };
// a broad leaf with five lobes and a vein (a pumpkin's), from m along +y
export const leafy = (K, m, s, c, vein, bone) => {
  const n = K.hi ? 15 : 7; K.sheet(3, n, (u, v, p) => { const a = lerp(-2.5, 2.5, v), r = s * (0.36 + 0.2 * Math.pow(abs(cos(a * 1.25)), 0.7)) * u; return p.set(sin(a) * r, s * 0.32 + cos(a) * r, -0.3 * r * r / s + 0.004).applyMatrix4(m); }, { c, sh: 1 }, bone, { th: 0.006 });
  K.tube([V(0, -0.02, 0), V(0, s * 0.35, 0.007), V(0, s * 0.78, 0.002)].map((v) => v.applyMatrix4(m)), 0.0042, vein, bone, { n: 3, m: 4 });
};
// a coil of rope at the hip
export const lasso = (K, c) => { for (let i = 0; i < 3; i++) K.ring(M(-0.205 - 0.008 * i, 0.9 - 0.004 * i, 0.03, 0.06 * i, HALF - 0.12, 0.05 * i, 1, 1.18, 1), 0.068 - 0.004 * i, 0.0085, c, 'hips'); K.tube([[-0.19, 1.0, 0.03], [-0.215, 0.965, 0.03], [-0.2, 0.93, 0.03]], 0.0075, c, 'hips'); };
