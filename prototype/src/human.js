// Human Titans (0.14): sculpted, skinned characters.
//
// Every Titan is ONE skinned mesh (plus one for the head and costume, wardrobe.js) instead of a stack of capsules:
//  - The body is lofted from cross-sections: a torso with chest, shoulder blades, waist, belt and hips;
//    arms and legs that bend smoothly at the elbow and knee (vertices blend between two bones); hands
//    with fingers and a thumb; sneakers with soles and laces. (1.3) The head is a skin's own: heads.js.
//  - Colours come from a per-Titan palette: each vertex stores a "part" id (skin, shirt, cuff, belt,
//    shoe, sole...) and the shader looks its colour, roughness and metalness up in the palette.
//    One material and one draw call per Titan, whatever the outfit. A per-vertex ambient-occlusion
//    term darkens armpits, creases, the crotch and under the chin.
//  - An 18-bone skeleton is posed procedurally every frame (walk and run cycles, jump, glide, dash,
//    wind-up and throw, eat, shield, look up/down with the aim, blink).
//  - Two levels of detail share the skeleton: about 13k vertices up close, about 2k further away.
import * as THREE from 'three';
import { wearCloth } from './cloth.js';
import { tpPose, ultWeight, play, BODY_THROW, BODY_USE } from './ultanim.js';

export const SHOE_COLORS = ['#f4f1ea', '#1e1e24', '#d8342c', '#2f5fd0', '#f2c230', '#7a4a2a', '#3aa860', '#ff7a2a'];
export const pick = (list) => list[(Math.random() * list.length) | 0];

// ---------------------------------------------------------------- small math helpers
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const gauss = (v, s) => Math.exp(-(v * v) / (s * s));
const band = (v, lo, hi) => (v <= lo || v >= hi ? 0 : Math.sin((Math.PI * (v - lo)) / (hi - lo)));
const spow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
const TAU = Math.PI * 2;
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
// A smooth curve through keys [[x, v1, v2, ...], ...] (x ascending).
function curve(keys) {
  return (x) => {
    let i = 0;
    while (i < keys.length - 2 && x > keys[i + 1][0]) i++;
    const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
    const t = clamp01((x - k1[0]) / (k2[0] - k1[0]));
    const out = [];
    for (let c = 1; c < k1.length; c++) out.push(catmull(k0[c], k1[c], k2[c], k3[c], t));
    return out;
  };
}

// ---------------------------------------------------------------- palette parts
export const P = {
  skin: 0, shirt: 1, accent: 2, midArm: 3, forearm: 4, shortCuff: 5, longCuff: 6, hands: 7, pants: 8, belt: 9,
  buckle: 10, shoes: 11, soles: 12, laces: 13, lowerLeg: 14, collar: 15, socks: 16,
};
export const PAL_OWN = 17; // (1.3) from here on: the colours of a skin's head and costume pieces (skins.js, heads.js mats)
const PAL_N = 48, CLAW = PAL_N - 1; // (1.3.2) the last one: a Rotten Titan's claws, the colour of old bone
// (1.3) Where on the sheet of cloth (cloth.js) each part of the body finds its colours: x, y, width, height, out of 1024 x 512.
export const SHEET = { w: 1024, h: 512, torso: [0, 0, 512, 352], leg: [512, 0, 256, 416], arm: [768, 0, 192, 272], more: [768, 288, 256, 224], white: [976, 16, 32, 32] };
const WHITE_UV = [(SHEET.white[0] + 16) / SHEET.w, 1 - (SHEET.white[1] + 16) / SHEET.h];
export const onSheet = (r, u, v) => [(r[0] + 2 + u * (r[2] - 4)) / SHEET.w, 1 - (r[1] + 2 + v * (r[3] - 4)) / SHEET.h];

// ---------------------------------------------------------------- skeleton (model space: feet at y = 0, facing +z)
const D8 = THREE.MathUtils.degToRad(8);
export const HEAD_C = V(0, 1.745, 0.012); // the middle of the head
export const HEAD_S = 1.24, HAND_S = 1.14; // (1.3) how much bigger than life heads and hands are
const armFrame = (side) => ({
  S: V(0.205 * side, 1.398, -0.012),                     // shoulder joint
  d: V(Math.sin(D8) * side, -Math.cos(D8), 0),           // down the arm (hanging 8 degrees out)
  ex: V(Math.cos(D8) * side, Math.sin(D8), 0),           // outward, across the arm
});
const legFrame = (side) => {
  const H = V(0.092 * side, 0.925, 0), A = V(0.097 * side, 0.085, -0.005);
  return { H, A, d: A.clone().sub(H).normalize(), len: H.distanceTo(A) };
};
const AL = armFrame(1), AR = armFrame(-1), LL = legFrame(1), LR = legFrame(-1);
export const BONE_NAMES = ['hips', 'spine', 'chest', 'neck', 'head', 'lids', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'cape', 'tail']; // (1.3: cape and tail: what hangs down their back, and what grows out of it)
export const BI = Object.fromEntries(BONE_NAMES.map((n, i) => [n, i]));
const PARENT = {
  spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', lids: 'head',
  upperArmL: 'chest', foreArmL: 'upperArmL', handL: 'foreArmL', upperArmR: 'chest', foreArmR: 'upperArmR', handR: 'foreArmR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR', cape: 'chest', tail: 'hips',
};
const at = (f, s) => f.S.clone().addScaledVector(f.d, s);
const atLeg = (f, s) => f.H.clone().addScaledVector(f.d, s);
export const BONE_REST = {
  hips: V(0, 0.95, 0), spine: V(0, 1.08, 0), chest: V(0, 1.27, 0), neck: V(0, 1.49, 0), head: V(0, 1.6, 0), lids: V(0, 1.8, 0), // (1.3: lids: the eyes are on it: it squeezes them shut)
  upperArmL: AL.S.clone(), foreArmL: at(AL, 0.29), handL: at(AL, 0.55),
  upperArmR: AR.S.clone(), foreArmR: at(AR, 0.29), handR: at(AR, 0.55),
  thighL: LL.H.clone(), shinL: atLeg(LL, 0.425), footL: LL.A.clone(),
  thighR: LR.H.clone(), shinR: atLeg(LR, 0.425), footR: LR.A.clone(), cape: V(0, 1.44, -0.12), tail: V(0, 0.95, -0.11),
};

// ---------------------------------------------------------------- geometry builder
// Collects vertices with skin weights, a palette part and an AO term. Each surface is oriented
// outward and gets smooth normals of its own (parts never share vertices, so seams stay crisp).
export class Builder {
  constructor() { this.P = []; this.N = []; this.I = []; this.SI = []; this.SW = []; this.PT = []; this.AO = []; this.UV = []; }
  get n() { return this.P.length / 3; }
  vert(x, y, z, a) {
    this.P.push(x, y, z); this.N.push(0, 0, 0);
    if (!a.b || a.b.length === 1) { this.SI.push(a.b ? a.b[0][0] : 0, 0, 0, 0); this.SW.push(1, 0, 0, 0); } // (1.3.5: most of them)
    else {
      const b = a.b.filter((e) => e[1] > 1e-4).sort((p, q) => q[1] - p[1]).slice(0, 4);
      let sum = 0;
      for (const e of b) sum += e[1];
      for (let k = 0; k < 4; k++) { const e = b[k]; this.SI.push(e ? e[0] : 0); this.SW.push(e ? e[1] / sum : 0); }
    }
    this.PT.push(a.part ?? 0); this.AO.push(a.ao ?? 1);
    const w = a.uv || WHITE_UV; this.UV.push(w[0], w[1]);
  }
  // orient triangles [idx0..] so they face away from `center` (or the surface centroid), then smooth normals
  finish(base, idx0, center = null) {
    const Pp = this.P, I = this.I;
    let c = center;
    if (!c) {
      c = V();
      for (let v = base; v < this.n; v++) { c.x += Pp[v * 3]; c.y += Pp[v * 3 + 1]; c.z += Pp[v * 3 + 2]; }
      c.divideScalar(Math.max(1, this.n - base));
    }
    const a = V(), b = V(), d = V(), e1 = V(), e2 = V(), fn = V();
    let vote = 0;
    const tri = (k) => { a.fromArray(Pp, I[k] * 3); b.fromArray(Pp, I[k + 1] * 3); d.fromArray(Pp, I[k + 2] * 3); e1.subVectors(b, a); e2.subVectors(d, a); fn.crossVectors(e1, e2); };
    for (let k = idx0; k < I.length; k += 3) {
      tri(k);
      const cx = (a.x + b.x + d.x) / 3 - c.x, cy = (a.y + b.y + d.y) / 3 - c.y, cz = (a.z + b.z + d.z) / 3 - c.z;
      vote += fn.x * cx + fn.y * cy + fn.z * cz;
    }
    if (vote < 0) for (let k = idx0; k < I.length; k += 3) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; }
    this.smooth(idx0);
  }
  smooth(idx0) {
    const Pp = this.P, I = this.I, N = this.N;
    const a = V(), b = V(), d = V(), e1 = V(), e2 = V(), fn = V();
    for (let k = idx0; k < I.length; k += 3) {
      a.fromArray(Pp, I[k] * 3); b.fromArray(Pp, I[k + 1] * 3); d.fromArray(Pp, I[k + 2] * 3);
      e1.subVectors(b, a); e2.subVectors(d, a); fn.crossVectors(e1, e2);
      for (let q = 0; q < 3; q++) { const v = I[k + q] * 3; N[v] += fn.x; N[v + 1] += fn.y; N[v + 2] += fn.z; }
    }
  }
  geometry() {
    const N = this.N;
    for (let v = 0; v < N.length; v += 3) {
      const l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1;
      N[v] /= l; N[v + 1] /= l; N[v + 2] /= l;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.SI, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.SW, 4));
    g.setAttribute('part', new THREE.Float32BufferAttribute(this.PT, 1));
    g.setAttribute('ao', new THREE.Float32BufferAttribute(this.AO, 1));
    g.setAttribute('clothAt', new THREE.Float32BufferAttribute(this.UV, 2));
    g.setIndex(this.I);
    return g;
  }
}

// A closed (or capped) surface made of rings: pos(i, j, out) fills ring i, column j of M.
// seam: one column more, its two ends in the same place (so a picture can go right round it).
export function surface(B, nR, M, pos, attr, { top = null, bottom = null, center = null, seam = false, open = false } = {}) { // open: not closed round, a patch with four sides
  const base = B.n, idx0 = B.I.length, p = V(), W = seam ? M + 1 : M;
  for (let i = 0; i < nR; i++) {
    for (let j = 0; j < W; j++) { pos(i, j, p); B.vert(p.x, p.y, p.z, typeof attr === 'function' ? attr(i, j, p) : attr); }
  }
  const id = (i, j) => base + i * W + (j % W);
  for (let i = 0; i < nR - 1; i++) {
    for (let j = 0; j < (open ? M - 1 : M); j++) B.I.push(id(i, j), id(i + 1, j), id(i, j + 1), id(i, j + 1), id(i + 1, j), id(i + 1, j + 1));
  }
  if (top) { const t = B.n; B.vert(top.p.x, top.p.y, top.p.z, top.a); for (let j = 0; j < M; j++) B.I.push(t, id(0, j), id(0, j + 1)); }
  if (bottom) { const t = B.n; B.vert(bottom.p.x, bottom.p.y, bottom.p.z, bottom.a); for (let j = 0; j < M; j++) B.I.push(id(nR - 1, j), t, id(nR - 1, j + 1)); }
  B.finish(base, idx0, center);
  if (seam) for (let i = 0; i < nR; i++) { const a = id(i, 0) * 3, b = id(i, M) * 3; for (let q = 0; q < 3; q++) B.N[a + q] = B.N[b + q] = B.N[a + q] + B.N[b + q]; }
}

// Ellipsoid along three axes (ax: unit vectors, r: radii). cap: 'top' or 'bottom' keeps only that cap, down to phiMax.
export function ellip(B, c, axes, r, nR, M, attr, { cap = null, phiMax = Math.PI } = {}) {
  const [X, Y, Z] = axes;
  const phi0 = 0.08, rings = [];
  if (cap === 'top') for (let i = 0; i < nR; i++) rings.push(phi0 + ((phiMax - phi0) * (i + 1)) / nR);
  else if (cap === 'bottom') for (let i = 0; i < nR; i++) rings.push(Math.PI - phiMax + ((phiMax - phi0) * i) / nR);
  else for (let i = 0; i < nR; i++) rings.push(phi0 + ((Math.PI - 2 * phi0) * i) / (nR - 1));
  const pt = (phi, a, out) => {
    const sx = Math.sin(phi) * Math.sin(a) * r[0], sy = Math.cos(phi) * r[1], sz = Math.sin(phi) * Math.cos(a) * r[2];
    return out.copy(c).addScaledVector(X, sx).addScaledVector(Y, sy).addScaledVector(Z, sz);
  };
  const A = typeof attr === 'function' ? attr : () => attr;
  surface(B, rings.length, M, (i, j, p) => pt(rings[i], (j / M) * TAU, p), (i, j, p) => A(i, j, p, rings.length), {
    top: cap === 'bottom' ? null : { p: pt(0, 0, V()), a: A(-1, 0, null, rings.length) },
    bottom: cap === 'top' ? null : { p: pt(Math.PI, 0, V()), a: A(rings.length, 0, null, rings.length) },
    center: c,
  });
}
export const AXES = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)];
export const rotAxes = (euler) => { const q = new THREE.Quaternion().setFromEuler(euler); return AXES.map((a) => a.clone().applyQuaternion(q)); };
const E = (x = 0, y = 0, z = 0) => new THREE.Euler(x, y, z);

// Capsule from a to b (radius r0 at a, r1 at b) with rounded ends.
export function capsule(B, a, b, r0, r1, M, attr, nc = 3) {
  const dir = b.clone().sub(a).normalize();
  const ref = Math.abs(dir.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0);
  const e1 = V().crossVectors(dir, ref).normalize(), e2 = V().crossVectors(dir, e1);
  const rings = [];
  for (let q = 1; q <= nc; q++) { const t = (Math.PI / 2) * (1 - q / nc); rings.push([a.clone().addScaledVector(dir, -r0 * Math.sin(t)), r0 * Math.cos(t)]); }
  for (let q = nc; q >= 1; q--) { const t = (Math.PI / 2) * (1 - q / nc); rings.push([b.clone().addScaledVector(dir, r1 * Math.sin(t)), r1 * Math.cos(t)]); }
  surface(B, rings.length, M, (i, j, p) => {
    const [c, r] = rings[i], ang = (j / M) * TAU;
    p.copy(c).addScaledVector(e1, Math.cos(ang) * r).addScaledVector(e2, Math.sin(ang) * r);
  }, attr, { top: { p: a.clone().addScaledVector(dir, -r0), a: attr }, bottom: { p: b.clone().addScaledVector(dir, r1), a: attr } });
}

// ---------------------------------------------------------------- torso
const TORSO = curve([ // y, half-width, front depth, back depth (1.3: shoulders that slope into the arms)
  [0.803, 0.030, 0.030, 0.030],
  [0.818, 0.075, 0.055, 0.058],
  [0.845, 0.128, 0.082, 0.090],
  [0.880, 0.162, 0.102, 0.118],
  [0.925, 0.170, 0.106, 0.122],
  [0.965, 0.162, 0.104, 0.110],
  [0.995, 0.160, 0.104, 0.106],
  [1.040, 0.157, 0.106, 0.103],
  [1.110, 0.160, 0.111, 0.102],
  [1.190, 0.170, 0.117, 0.104],
  [1.270, 0.184, 0.124, 0.107],
  [1.340, 0.200, 0.128, 0.112],
  [1.400, 0.216, 0.119, 0.113],
  [1.440, 0.216, 0.104, 0.107],
  [1.470, 0.196, 0.090, 0.096],
  [1.495, 0.152, 0.077, 0.085],
  [1.515, 0.108, 0.067, 0.074],
  [1.535, 0.072, 0.058, 0.063],
  [1.548, 0.056, 0.050, 0.056],
]);
const TORSO_Y_HI = [1.548, 1.54, 1.528, 1.5175, 1.5165, 1.505, 1.4955, 1.4945, 1.485, 1.47, 1.45, 1.43, 1.41, 1.39, 1.37, 1.345, 1.32, 1.29, 1.26, 1.23, 1.2, 1.17,
  1.14, 1.11, 1.08, 1.05, 1.025, 1.013, 1.011, 1.0, 0.997, 0.9935, 0.98, 0.967, 0.963, 0.95, 0.935, 0.92, 0.905, 0.89, 0.875, 0.86, 0.848,
  0.836, 0.826, 0.816, 0.809];
const TORSO_Y_LO = [1.548, 1.5175, 1.5165, 1.4955, 1.4945, 1.45, 1.38, 1.28, 1.16, 1.04, 0.997, 0.9935, 0.967, 0.963, 0.92, 0.87, 0.825];
const torsoPart = (y) => (y > 1.517 ? P.skin : y >= 1.495 ? P.collar : y >= 0.995 ? P.shirt : y >= 0.965 ? P.belt : P.pants);
const torsoScale = (y) => (y > 1.517 ? 1 : y >= 1.495 ? 1.05 : y >= 0.995 && y < 1.012 ? 1.025 : y >= 0.965 && y < 0.995 ? 1.045 : 1);
export function torsoBones(x, y) {
  const t1 = sstep(0.98, 1.13, y), t2 = sstep(1.13, 1.3, y), t3 = sstep(1.47, 1.56, y) * 0.6;
  const wa = sstep(0.12, 0.2, Math.abs(x)) * sstep(1.3, 1.42, y) * 0.35;
  const k = 1 - wa;
  return [[BI.hips, (1 - t1) * k], [BI.spine, t1 * (1 - t2) * k], [BI.chest, t1 * t2 * (1 - t3) * k], [BI.neck, t1 * t2 * t3 * k], [x > 0 ? BI.upperArmL : BI.upperArmR, wa]];
}
// (1.3) A point of the torso: at height y, angle a round it (0: the front, + their left), off metres out from the shirt.
const TEX = 2 / 2.5;
export function torsoPoint(y, a, out = V(), off = 0) {
  const sa = Math.sin(a), c = Math.cos(a);
  let [w, df, db] = TORSO(y);
  w *= 1 + 0.07 * sstep(1.05, 1.3, y) * (1 - sstep(1.47, 1.53, y)) + 0.03 * band(y, 0.84, 1.0);
  const x = w * spow(sa, TEX), u = x / w, au = Math.abs(u);
  let z = (c >= 0 ? df : db) * spow(c, TEX);
  if (c > 0) {
    z += 0.008 * gauss(au - 0.5, 0.3) * band(y, 1.26, 1.4) * c;   // chest
    z += 0.004 * gauss(u, 0.5) * band(y, 1.02, 1.12) * c;          // belly
  } else {
    z -= 0.008 * gauss(au - 0.5, 0.3) * band(y, 1.3, 1.44) * -c;   // shoulder blades
    z += 0.006 * gauss(u, 0.12) * band(y, 1.02, 1.45);             // spine groove
    z -= 0.012 * gauss(au - 0.48, 0.32) * band(y, 0.84, 0.97) * -c; // glutes
    z += 0.008 * gauss(u, 0.08) * band(y, 0.83, 0.95);
  }
  if (off) { const d = c >= 0 ? df : db, nx = x / (w * w), nz = z / (d * d), l = Math.hypot(nx, nz) || 1; return out.set(x + (nx / l) * off, y, z + (nz / l) * off); }
  return out.set(x, y, z);
}
// How far round the shirt an angle is (-1 .. 1: the middle of the back to the middle of the back), so cloth isn't stretched.
const _ARC = new Map(), _ta = V(), _tb = V();
export function torsoRound(y, a) {
  let L = _ARC.get(y);
  if (!L) { L = [0]; torsoPoint(y, 0, _ta); for (let k = 1; k <= 48; k++) { torsoPoint(y, (k / 48) * Math.PI, _tb); L.push(L[k - 1] + _ta.distanceTo(_tb)); _ta.copy(_tb); } _ARC.set(y, L); }
  const f = clamp01(Math.abs(a) / Math.PI) * 48, i = Math.min(47, f | 0);
  return (Math.sign(a) * (L[i] + (L[i + 1] - L[i]) * (f - i))) / L[48];
}
function torso(B, hi) {
  const ys = hi ? TORSO_Y_HI : TORSO_Y_LO, M = hi ? 32 : 12;
  let lastU = 0;
  const an = (j) => ((j / M) * 2 - 1) * Math.PI;
  surface(B, ys.length, M, (i, j, p) => {
    const y = ys[i], k = torsoScale(y);
    torsoPoint(y, an(j), p); lastU = Math.abs(spow(Math.sin(an(j)), TEX)); p.x *= k; p.z *= k;
  }, (i, j, p) => {
    const y = p.y;
    let ao = 0.88 + 0.12 * sstep(0.82, 1.32, y);
    ao *= 1 - 0.18 * sstep(0.78, 0.98, lastU) * band(y, 1.26, 1.44);       // armpits
    if (y < 0.86) ao *= 0.75 + 0.25 * sstep(0.8, 0.86, y);                  // crotch
    if (y > 1.49 && y < 1.496) ao *= 0.85;                                  // under the collar
    if (y > 0.988 && y < 0.996) ao *= 0.8;                                  // shirt hem over the belt
    return { b: torsoBones(p.x, y), part: torsoPart(y), ao, uv: y > 1.517 ? null : onSheet(SHEET.torso, 0.5 + 0.5 * torsoRound(y, an(j)), (1.56 - y) / 0.76) };
  }, {
    top: { p: V(0, 1.556, 0), a: { b: [[BI.neck, 0.5], [BI.chest, 0.5]], part: P.skin } },
    bottom: { p: V(0, 0.8, 0.005), a: { b: [[BI.hips, 1]], part: P.pants, ao: 0.6, uv: onSheet(SHEET.torso, 0.5, 0.99) } },
    center: V(0, 1.2, 0), seam: true,
  });
  // belt buckle
  ellip(B, V(0, 0.98, 0.1115), AXES, [0.024, 0.0165, 0.005], hi ? 5 : 3, hi ? 12 : 6, { b: [[BI.hips, 1]], part: P.buckle, ao: 1 });
}

// ---------------------------------------------------------------- neck
function neck(B, hi) {
  const ys = hi ? [1.69, 1.67, 1.64, 1.61, 1.58, 1.55, 1.52, 1.49, 1.47] : [1.69, 1.6, 1.53, 1.47], M = hi ? 16 : 8;
  surface(B, ys.length, M, (i, j, p) => {
    const y = ys[i], a = (j / M) * TAU, s = Math.sin(a), c = Math.cos(a);
    const flare = 1 + Math.max(0, 1.52 - y) * 2.2;
    p.set(0.055 * s * flare, y, -0.004 + (c >= 0 ? 0.05 : 0.058) * c * (1 + Math.max(0, 1.52 - y) * 0.8));
  }, (i, j, p) => {
    const y = p.y, wh = sstep(1.6, 1.67, y);
    const b = y < 1.53 ? [[BI.chest, 0.45], [BI.neck, 0.55]] : [[BI.neck, 1 - wh], [BI.head, wh]];
    return { b, part: P.skin, ao: p.z > 0.02 && y > 1.58 ? 0.8 : 0.93 };
  }, { top: { p: V(0, 1.705, -0.004), a: { b: [[BI.head, 1]], part: P.skin } }, bottom: { p: V(0, 1.46, 0), a: { b: [[BI.chest, 1]], part: P.skin } } });
}

// ---------------------------------------------------------------- arms and hands
const ARM = curve([ // s along the arm, radius across, radius front-back, front offset
  [0.00, 0.068, 0.070, 0.000],
  [0.05, 0.073, 0.074, 0.000],
  [0.12, 0.069, 0.072, 0.003],
  [0.20, 0.064, 0.068, 0.005],
  [0.27, 0.058, 0.059, 0.000],
  [0.29, 0.056, 0.056, -0.002],
  [0.32, 0.057, 0.058, 0.000],
  [0.38, 0.058, 0.060, 0.002],
  [0.46, 0.050, 0.054, 0.001],
  [0.53, 0.041, 0.047, 0.000],
  [0.55, 0.039, 0.045, 0.000],
]);
const CAP = 0.044; // how far the rounded shoulder end reaches above the joint
const ARM_S_HI = [-0.054, -0.05, -0.042, -0.03, -0.016, 0, 0.03, 0.06, 0.09, 0.115, 0.128, 0.1295, 0.1375, 0.145, 0.1465, 0.17, 0.2, 0.23, 0.26,
  0.28, 0.3, 0.32, 0.35, 0.38, 0.41, 0.44, 0.47, 0.5, 0.519, 0.5205, 0.535, 0.55];
const ARM_S_LO = [-0.045, -0.022, 0, 0.1, 0.128, 0.1295, 0.1465, 0.24, 0.29, 0.38, 0.47, 0.519, 0.5205, 0.55];
const armPart = (s) => (s < 0.1295 ? P.shirt : s < 0.1465 ? P.shortCuff : s < 0.29 ? P.midArm : s < 0.5205 ? P.forearm : P.longCuff);
const armExtra = (s) => (s < 0.1295 ? 0.008 + 0.006 * sstep(0.03, 0.12, s) : s < 0.1465 ? 0.0165 : s >= 0.5205 ? 0.006 : 0.004 * sstep(0.4, 0.5, s));
function armProfile(s) {
  if (s < 0) { const [rx, rz] = ARM(0); const k = Math.sqrt(Math.max(0, 1 - (s / CAP) ** 2)); return [rx * k, rz * k, 0]; }
  return ARM(Math.min(s, 0.55));
}
// (1.3) A point of an arm s metres down from the shoulder, angle a round it (0: the front, +: the outside), off out from it.
const _F = V(0, 0, 1);
export function armPoint(side, s, a, out = V(), off = 0) {
  const f = side > 0 ? AL : AR, [rx, rz, cz] = armProfile(s), e = (armExtra(s) + off) * (s < 0 ? Math.sqrt(Math.max(0, 1 - (s / CAP) ** 2)) : 1);
  return out.copy(f.S).addScaledVector(f.d, s < 0 && off ? s * (1 + off / CAP) : s).addScaledVector(f.ex, (rx + e) * Math.sin(a)).addScaledVector(_F, (rz + e) * Math.cos(a) + cz);
}
export function armBones(side, s) {
  const up = side > 0 ? BI.upperArmL : BI.upperArmR, fore = side > 0 ? BI.foreArmL : BI.foreArmR, wf = sstep(0.25, 0.33, s), wc = 0.3 * (1 - sstep(-0.04, 0.03, s));
  return [[up, (1 - wf) * (1 - wc)], [fore, wf * (1 - wc)], [BI.chest, wc]];
}
function arm(B, side, hi, sStart = -1) {
  const f = side > 0 ? AL : AR;
  const up = side > 0 ? BI.upperArmL : BI.upperArmR, fore = side > 0 ? BI.foreArmL : BI.foreArmR;
  const list = (hi ? ARM_S_HI : ARM_S_LO).filter((s) => s >= sStart), M = hi ? 16 : 8, an = (j) => (j / M) * TAU - Math.PI / 2;
  surface(B, list.length, M, (i, j, p) => armPoint(side, list[i], an(j), p), (i, j) => {
    const s = list[i], a = an(j), med = -Math.sin(a), front = Math.cos(a);
    let ao = 1;
    ao *= 1 - 0.16 * gauss(s - 0.29, 0.03) * sstep(0.2, 0.8, front);        // inner elbow
    ao *= 1 - 0.2 * sstep(0.3, 0.9, med) * (1 - sstep(0.0, 0.08, s));       // armpit
    if (s > 0.1465 && s < 0.18) ao *= 0.88;
    return { b: armBones(side, s), part: armPart(s), ao, uv: onSheet(SHEET.arm, j / M, (s + 0.06) / 0.62) };
  }, { seam: true,
    top: { p: f.S.clone().addScaledVector(f.d, list[0] < 0 ? -CAP - 0.004 : list[0]), a: { b: [[up, 0.7], [BI.chest, 0.3]], part: P.shirt } },
    bottom: { p: f.S.clone().addScaledVector(f.d, 0.562), a: { b: [[fore, 1]], part: P.longCuff } },
  });
}
// Holding a utensil by its handle: how far the fingers curl, and where the hollow inside the fist is
// (d down the hand from the wrist, m toward the palm side, f along the knuckles), with its radius:
// a handle up to that thick runs through the fist without touching the fingers (found by fitting the
// largest circle inside the loop of palm and curled middle finger; see the 0.23 notes).
//   fp: your first-person fist, a tight grip on a thin handle; tp: every Titan's left hand.
export const GRIP = {
  fp: { curl: 1.2, thumb: 0.45, d: 0.0785, m: 0.030, f: 0.0015, r: 0.0112 },
  tp: { curl: 0.9, thumb: 0.45, d: 0.088, m: 0.0345, f: 0.0015, r: 0.0177 },
};

// Hand hanging from the wrist, palm toward the body, thumb forward. curl bends each finger joint toward the palm.
// (1.3.2) claw: your own hands in first person can bare their claws (a Rotten Titan's pounce): 0 none to be seen, 1 out, the
// fingers spread and hooked. Always the same shape underneath, so one blends into the other.
function hand(B, side, hi, curl = 0.32, thumbCurl = 0.25, bone = null, claw = null) {
  const f = side > 0 ? AL : AR;
  const D = f.d, Md = f.ex.clone().negate(), F = V(0, 0, 1);
  const W = f.S.clone().addScaledVector(D, 0.55);
  const b = bone ?? (side > 0 ? BI.handL : BI.handR);
  const A = (part, ao = 1) => ({ b: [[b, 1]], part, ao });
  const pt = (d, m, fr) => W.clone().addScaledVector(D, d).addScaledVector(Md, m).addScaledVector(F, fr);
  ellip(B, pt(0.052, 0.002, 0), [Md, D, F], [0.019, 0.054, 0.043], hi ? 8 : 4, hi ? 14 : 8, A(P.hands));
  const bend = (k) => D.clone().multiplyScalar(Math.cos(k)).addScaledVector(Md, Math.sin(k)).normalize();
  if (hi) {
    // (a claw: two tapering pieces, hooked; hidden, it's a speck inside the finger's tip)
    const nail = (tip, d1, d2, r, len) => {
      const k = claw ? 1 : 0.02, a = tip.clone().addScaledVector(d1, claw ? 0 : -0.004), m = a.clone().addScaledVector(d1, len * 0.55 * k), e = m.clone().addScaledVector(d2, len * 0.6 * k);
      capsule(B, a, m, r * k, r * 0.72 * k, 7, A(CLAW), 2); capsule(B, m, e, r * 0.72 * k, r * 0.12 * k, 7, A(CLAW), 2);
    };
    const Z = [0.029, 0.01, -0.009, -0.026], L = [0.072, 0.08, 0.075, 0.06], R = [0.0115, 0.012, 0.0112, 0.0098];
    for (let k = 0; k < 4; k++) {
      const fan = claw ? [0.42, 0.13, -0.15, -0.44][k] : 0, way = (c) => bend(c).addScaledVector(F, fan).normalize(), long = claw ? 1.12 : 1;
      const p0 = pt(0.094, 0.003, Z[k]);
      const p1 = p0.clone().addScaledVector(way(claw ? -0.22 : curl * 0.5), 0.44 * L[k] * long);
      const p2 = p1.clone().addScaledVector(way(claw ? 0.75 : curl * 1.5), 0.31 * L[k] * long);
      const p3 = p2.clone().addScaledVector(way(claw ? 1.25 : curl * 2.4), 0.25 * L[k] * long);
      capsule(B, p0, p1, R[k], R[k] * 0.96, 8, A(P.hands, 0.97));
      capsule(B, p1, p2, R[k] * 0.95, R[k] * 0.9, 8, A(P.hands));
      capsule(B, p2, p3, R[k] * 0.9, R[k] * 0.82, 8, A(P.hands));
      if (claw !== null) nail(p3, way(claw ? 1.2 : curl * 2.4), way(claw ? 1.75 : curl * 2.4), R[k] * 0.74, 0.03);
    }
    const t0 = pt(0.03, 0.01, 0.028);
    const td = D.clone().multiplyScalar(0.5).addScaledVector(F, 0.62).addScaledVector(Md, 0.35).normalize();
    const tb = (k) => td.clone().multiplyScalar(Math.cos(k)).addScaledVector(Md, Math.sin(k)).normalize();
    const t1 = t0.clone().addScaledVector(td, 0.04), t2 = t1.clone().addScaledVector(tb(thumbCurl), 0.032), t3 = t2.clone().addScaledVector(tb(thumbCurl * 2), 0.026);
    capsule(B, t0, t1, 0.0145, 0.0135, 8, A(P.hands));
    capsule(B, t1, t2, 0.0133, 0.0125, 8, A(P.hands));
    capsule(B, t2, t3, 0.0122, 0.011, 8, A(P.hands));
    if (claw !== null) nail(t3, tb(thumbCurl * 2), tb(thumbCurl * 2 + (claw ? 0.6 : 0)), 0.0095, 0.028);
  } else {
    ellip(B, pt(0.118, 0.008, 0.0), [Md, bend(curl), F], [0.015, 0.045, 0.041], 4, 8, A(P.hands));
    ellip(B, pt(0.058, 0.012, 0.036), [Md, bend(0.4), F], [0.012, 0.03, 0.012], 3, 6, A(P.hands));
  }
}

// ---------------------------------------------------------------- legs and shoes
const LEG = curve([
  [0.000, 0.084, 0.090, 0.000],
  [0.080, 0.089, 0.098, 0.004],
  [0.200, 0.083, 0.091, 0.006],
  [0.320, 0.073, 0.079, 0.006],
  [0.400, 0.064, 0.068, 0.008],
  [0.425, 0.060, 0.064, 0.012],
  [0.460, 0.060, 0.061, 0.004],
  [0.530, 0.063, 0.069, -0.012],
  [0.600, 0.062, 0.068, -0.012],
  [0.680, 0.053, 0.058, -0.005],
  [0.760, 0.046, 0.047, 0.000],
  [0.840, 0.044, 0.045, 0.004],
]);
const LEG_S_HI = [-0.06, -0.055, -0.045, -0.03, -0.015, 0, 0.04, 0.09, 0.14, 0.19, 0.24, 0.29, 0.33, 0.37, 0.4, 0.425, 0.4495, 0.4505, 0.48, 0.52, 0.56,
  0.6, 0.64, 0.68, 0.71, 0.735, 0.76, 0.7865, 0.7875, 0.8, 0.815, 0.83, 0.84];
const LEG_S_LO = [-0.05, -0.02, 0.05, 0.2, 0.35, 0.425, 0.4495, 0.4505, 0.62, 0.72, 0.7865, 0.7875, 0.84];
const legPart = (s) => (s < 0.45 ? P.pants : s < 0.7875 ? P.lowerLeg : P.socks);
// (1.3) A point of a leg s metres down from the hip, angle a round it (0: the front, +: the outside), off out from it.
export function legPoint(side, s, a, out = V(), off = 0) {
  const f = side > 0 ? LL : LR;
  let [rx, rz, cz] = LEG(Math.min(0.84, Math.max(0, s))), e = (s < 0.7875 ? 0.01 + 0.018 * sstep(0.6, 0.7865, s) : 0) + off;
  if (s < 0) { const k = Math.sqrt(Math.max(0, 1 - (s / 0.064) ** 2)); rx *= k; rz *= k; e *= k; }
  out.copy(f.H).addScaledVector(f.d, s); out.x += side * (rx + e) * Math.sin(a); out.z += (rz + e) * Math.cos(a) + cz;
  return out;
}
export function legBones(side, s) {
  const th = side > 0 ? BI.thighL : BI.thighR, sh = side > 0 ? BI.shinL : BI.shinR, w = sstep(0.38, 0.47, s), wh = 0.3 * (1 - sstep(-0.03, 0.03, s));
  return [[th, (1 - w) * (1 - wh)], [sh, w * (1 - wh)], [BI.hips, wh]];
}
function leg(B, side, hi) {
  const f = side > 0 ? LL : LR;
  const th = side > 0 ? BI.thighL : BI.thighR, sh = side > 0 ? BI.shinL : BI.shinR;
  const list = hi ? LEG_S_HI : LEG_S_LO, M = hi ? 16 : 8, an = (j) => ((j / M) * 2 - 1) * Math.PI;
  surface(B, list.length, M, (i, j, p) => legPoint(side, list[i], an(j), p), (i, j) => {
    const s = list[i], a = an(j), med = -Math.sin(a), front = Math.cos(a);
    let ao = 1;
    ao *= 1 - 0.2 * sstep(0.2, 0.9, med) * (1 - sstep(0.02, 0.14, s));   // inner thigh
    ao *= 1 - 0.14 * gauss(s - 0.43, 0.04) * sstep(0.2, 0.9, -front);   // back of the knee
    ao *= 1 - 0.06 * (0.5 + 0.5 * Math.sin(s * 150 + a * 2)) * (gauss(s - 0.43, 0.05) + gauss(s - 0.76, 0.04)); // creases
    if (s >= 0.7875) ao *= 0.85;
    return { b: legBones(side, s), part: legPart(s), ao, uv: s < 0.7875 ? onSheet(SHEET.leg, j / M, (s + 0.07) / 0.92) : null };
  }, { seam: true,
    top: { p: f.H.clone().addScaledVector(f.d, -0.066), a: { b: [[th, 0.7], [BI.hips, 0.3]], part: P.pants } },
    bottom: { p: f.H.clone().addScaledVector(f.d, 0.848), a: { b: [[sh, 1]], part: P.socks } },
  });
}
const SHOE = curve([ // z from the ankle, half-width, height (1.3: chunkier, on a sole of their own)
  [-0.102, 0.012, 0.055],
  [-0.094, 0.034, 0.100],
  [-0.082, 0.046, 0.124],
  [-0.058, 0.053, 0.135],
  [-0.022, 0.056, 0.136],
  [0.012, 0.057, 0.130],
  [0.046, 0.060, 0.112],
  [0.092, 0.065, 0.096],
  [0.138, 0.067, 0.082],
  [0.172, 0.063, 0.071],
  [0.200, 0.052, 0.058],
  [0.218, 0.034, 0.046],
  [0.228, 0.012, 0.034],
]);
const SHOE_Z_HI = [-0.098, -0.091, -0.082, -0.07, -0.052, -0.028, 0, 0.034, 0.068, 0.1, 0.13, 0.1515, 0.1525, 0.17, 0.188, 0.204, 0.215, 0.223];
const SHOE_Z_LO = [-0.094, -0.058, 0.0, 0.09, 0.17, 0.215];
function shoe(B, side, hi) {
  const f = side > 0 ? LL : LR, bone = side > 0 ? BI.footL : BI.footR, A = (part, ao = 1) => ({ b: [[bone, 1]], part, ao });
  const zs = hi ? SHOE_Z_HI : SHOE_Z_LO, M = hi ? 18 : 8, ox = (z) => side * (0.003 + 0.009 * sstep(0, 0.22, z)), spring = (z) => 0.016 * sstep(0.12, 0.23, z);
  surface(B, zs.length, M, (i, j, p) => { // the upper
    const z = zs[i], [w, h] = SHOE(z), a = (j / M) * TAU, sa = Math.sin(a), ca = Math.cos(a), lo = 0.018 + spring(z);
    p.set(f.A.x + ox(z) + w * spow(sa, 0.6) * side, lo + (h - 0.018) * (0.5 + 0.5 * spow(ca, 0.62)), f.A.z + z);
  }, (i, j, p) => A(zs[i] > 0.152 ? P.soles : P.shoes, p.y < 0.035 ? 0.8 : 1), {
    top: { p: V(f.A.x, 0.05, f.A.z - 0.104), a: A(P.shoes) }, bottom: { p: V(f.A.x + side * 0.012, 0.045, f.A.z + 0.23), a: A(P.soles) }, center: V(f.A.x, 0.05, f.A.z + 0.06),
  });
  const S = hi ? [[-0.002, 0.88, 0.6], [0.004, 1.01, 0.7], [0.026, 1.05, 1], [0.034, 1.03, 1], [0.036, 0.9, 0.9]] : [[0, 0.95, 0.65], [0.03, 1.05, 1], [0.034, 0.9, 1]], N = hi ? 24 : 12; // the sole, all round
  surface(B, S.length, N, (i, j, p) => {
    const t = (j / N) * TAU, z = 0.063 + 0.166 * Math.cos(t) * (1 + (S[i][1] - 1) * 0.3), w = Math.max(0.02, SHOE(Math.max(-0.098, Math.min(0.222, z)))[0]) * 1.07 * S[i][1];
    p.set(f.A.x + ox(z) + w * spow(Math.sin(t), 0.55), S[i][0] + spring(z), f.A.z + z);
  }, (i) => A(P.soles, S[i][2]), { top: { p: V(f.A.x + side * 0.006, 0, f.A.z + 0.06), a: A(P.soles, 0.5) }, center: V(f.A.x + side * 0.006, 0.018, f.A.z + 0.06) });
  if (hi) {
    const top = (z, x) => V(f.A.x + ox(z) + x, SHOE(z)[1] + spring(z) - 0.0025 - Math.abs(x) * 0.3, f.A.z + z);
    for (const z of [0.045, 0.074, 0.103, 0.13]) capsule(B, top(z, -0.026), top(z + 0.006, 0.026), 0.0058, 0.0058, 6, A(P.laces), 2); // laces
    ellip(B, V(f.A.x, 0.139, f.A.z + 0.024), rotAxes(E(-0.75, 0, 0)), [0.03, 0.034, 0.011], 6, 12, A(P.laces, 0.95)); // tongue
    ellip(B, V(f.A.x, 0.118, f.A.z - 0.088), rotAxes(E(0.2, 0, 0)), [0.015, 0.028, 0.009], 5, 10, A(P.laces, 0.95)); // the tab at the heel
  }
}

// ---------------------------------------------------------------- whole body
const BODY_CACHE = {};
export function bodyGeometry(hi) {
  const key = hi ? 'hi' : 'lo';
  if (BODY_CACHE[key]) return BODY_CACHE[key];
  const B = new Builder();
  torso(B, hi); neck(B, hi);
  // the left hand is a loose fist, ready to hold a utensil by its handle
  for (const s of [1, -1]) { arm(B, s, hi); if (s > 0) hand(B, s, hi, GRIP.tp.curl, GRIP.tp.thumb); else hand(B, s, hi); leg(B, s, hi); shoe(B, s, hi); }
  const g = B.geometry();
  g.boundingSphere = new THREE.Sphere(V(0, 1, 0), 1.45);
  BODY_CACHE[key] = g;
  return g;
}

// First-person arm: the right forearm and a hand cupped around the food, wrist at the origin.
// The forearm runs back toward the lower right of the screen; the palm faces up and left, under the food.
const _bs = new THREE.Vector3();
const BODY_SPLATS = 6; // (0.92) splats a Titan can wear at once (the oldest is replaced)
export const FP_ARM_UP = V(0.32, -0.5, 0.8).normalize();
export const FP_PALM_N = (() => { const n = V(-0.3, 1, 0.05); return n.addScaledVector(FP_ARM_UP, -n.dot(FP_ARM_UP)).normalize(); })();
export function fpArmGeometry(curl = 0.62, thumbCurl = 0.35, claw = 0) { // (a fist around a handle: curl about 1.2)
  const B = new Builder();
  arm(B, -1, true, 0.1);
  hand(B, -1, true, curl, thumbCurl, 0, claw);
  const g = B.geometry();
  const f = AR, W = f.S.clone().addScaledVector(f.d, 0.55);
  const rest = new THREE.Matrix4().makeBasis(f.ex.clone().negate(), f.d.clone().negate(), V(0, 0, 1)).setPosition(W);
  const y = FP_ARM_UP, x = FP_PALM_N, z = V().crossVectors(x, y);
  const place = new THREE.Matrix4().makeBasis(x, y, z);
  g.applyMatrix4(place.multiply(rest.invert()));
  const p = g.attributes.position, v = V(); // (0.98) the upper end pulled far back: no cut end in view, however far you reach
  for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).dot(y) > 0.425) { v.addScaledVector(y, 0.9); p.setXYZ(i, v.x, v.y, v.z); }
  g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
  return g;
}

// ---------------------------------------------------------------- palette material
export function makeHumanMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0 });
  const u = mat.userData.pal = {
    uPal: { value: Array.from({ length: PAL_N }, (_, i) => (i === CLAW ? new THREE.Vector4(0.8, 0.7, 0.42, 0.35) : new THREE.Vector4(1, 1, 1, 0.6))) }, // colour, roughness
    uPalE: { value: Array.from({ length: PAL_N }, () => new THREE.Vector4(0, 0, 0, 0)) }, // glow, metalness
    uCloth: { value: whiteCloth() }, // (1.3) what's painted on their clothes (cloth.js)
    // (0.92) food splatted on this Titan: where (in the body's rest pose, so it stays put as they move) and how big,
    // and its colour and how strong (fading). See HumanRig.splat().
    uSplP: { value: Array.from({ length: BODY_SPLATS }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uSplC: { value: Array.from({ length: BODY_SPLATS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    // The palette is looked up per vertex and the colours interpolated, so where two parts meet the
    // colour blends between those two (interpolating the part id itself would pass through others).
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float part;
attribute float ao;
attribute vec2 clothAt;
uniform vec4 uPal[${PAL_N}];
uniform vec4 uPalE[${PAL_N}];
varying vec2 vCloth;
varying vec3 vPalC;
varying vec3 vPalE;
varying vec2 vPalRM;
varying vec3 vRest;
varying float vSkin;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_SKINNING
vRest = position; vSkin = 1.0;
#else
vRest = vec3(0.0); vSkin = 0.0;
#endif
int pIdx = int(part + 0.5);
vPalC = uPal[pIdx].rgb * ao;
vPalE = uPalE[pIdx].rgb;
vPalRM = vec2(uPal[pIdx].a, uPalE[pIdx].a);
vCloth = clothAt;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPalC;
varying vec3 vPalE;
varying vec2 vPalRM;
varying vec3 vRest;
varying float vSkin;
varying vec2 vCloth;
uniform sampler2D uCloth;
uniform vec4 uSplP[${BODY_SPLATS}];
uniform vec4 uSplC[${BODY_SPLATS}];`)
      // (0.92) the splats on the body: lumpy blobs round each one's centre, running down a little (drips),
      // glossy while they're there (only on the skinned body: the first-person arm shares this material; the
      // fragment shader can't see USE_SKINNING, so the vertex shader says so)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 clothC = texture2D(uCloth, vCloth).rgb;
diffuseColor.rgb *= vPalC * clothC;
float sWet = 0.0;
if (vSkin > 0.5) for (int i = 0; i < ${BODY_SPLATS}; i++) {
  vec4 sp = uSplP[i];
  if (sp.w <= 0.0 || uSplC[i].a <= 0.0) continue;
  vec3 d = (vRest - sp.xyz) / sp.w;
  d.y *= d.y < 0.0 ? 0.75 : 1.2;
  float lump = sin(d.x * 7.3 + sin(d.y * 5.1 + sp.x * 9.0)) * sin(d.y * 6.1 + sin(d.z * 4.7)) * sin(d.z * 8.9 + sin(d.x * 5.9 + sp.z * 7.0));
  float a = smoothstep(1.0, 0.9, length(d) + 0.3 * lump) * uSplC[i].a;
  diffuseColor.rgb = mix(diffuseColor.rgb, uSplC[i].rgb, a);
  sWet = max(sWet, a);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(vPalRM.x, 0.3, sWet);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vPalRM.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += vPalE * clothC;
float rimF = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
totalEmissiveRadiance += (vec3(1.0, 0.92, 0.8) * 0.18 + diffuseColor.rgb * 0.35) * pow(rimF, 2.8);`);
  };
  mat.customProgramCacheKey = () => 'human-palette-4';
  mat.addEventListener('dispose', () => { wearCloth(mat.userData.cloth, false); mat.userData.cloth = null; });
  return mat;
}

// Nothing painted: white all over (one for everybody).
let WHITE = null;
function whiteCloth() {
  if (!WHITE) { WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); WHITE.needsUpdate = true; }
  return WHITE;
}
// Colours for every part from an outfit spec (see skins.js dress()). (1.3) Where the clothes are painted (cloth.js) the
// paint has the colour, so there it's white here; s.extra: the colours of the costume pieces, [colour, roughness, metalness, glow].
const _c = new THREE.Color(), _w = new THREE.Color();
function fillPalette(mat, s) {
  const { uPal, uPalE, uCloth } = mat.userData.pal;
  const set = (k, hex, r = 0.6, m = 0, glow = null) => { _c.set(hex); uPal.value[k].set(_c.r, _c.g, _c.b, r); if (glow) _c.set(glow); else _c.setRGB(0, 0, 0); uPalE.value[k].set(_c.r, _c.g, _c.b, m); };
  const hexMix = (a, b, k) => '#' + _c.set(a).lerp(_w.set(b), k).getHexString();
  const long = s.sleeves === 'long', none = s.sleeves === 'none', W = s.cloth ? s.tint || '#ffffff' : null; // (none: bare arms to the shoulder)
  const accent = s.accent || hexMix(s.shirt, '#000000', 0.22);
  set(P.skin, s.tone, 0.5);
  set(P.shirt, W || s.shirt, 0.82);
  set(P.accent, accent, 0.75);
  set(P.collar, W || s.collar || accent, 0.8);
  set(P.midArm, long ? W || s.shirt : s.tone, long ? 0.82 : 0.5);
  set(P.forearm, long ? W || s.shirt : s.tone, long ? 0.82 : 0.5);
  set(P.shortCuff, W || (long ? s.shirt : accent), 0.8);
  set(P.longCuff, long ? W || accent : s.tone, long ? 0.78 : 0.5);
  set(P.hands, s.gloves || s.tone, s.gloves ? 0.55 : 0.5);
  set(P.pants, W || s.pants, 0.88);
  set(P.lowerLeg, W || s.boots || s.pants, s.boots ? 0.45 : 0.88);
  set(P.belt, s.belt || '#3a2a1e', 0.5);
  set(P.buckle, s.buckle || '#c9b27a', 0.3, 0.9);
  set(P.shoes, s.boots || s.shoes, 0.42);
  set(P.soles, s.soles || (s.boots ? hexMix(s.boots, '#000000', 0.45) : '#f1ede4'), 0.7);
  set(P.laces, s.laces || (s.boots ? hexMix(s.boots, '#ffffff', 0.14) : '#f4f1ea'), 0.7);
  set(P.socks, s.socks || s.boots || '#ece8e0', 0.9);
  for (const [k, [r, m]] of Object.entries(s.rm || {})) { uPal.value[P[k]].w = r; uPalE.value[P[k]].w = m; }
  if (s.glow) {
    _c.set(s.glow); const parts = ['shirt', 'pants', 'collar', 'lowerLeg', 'shortCuff', ...(long ? ['midArm', 'forearm'] : []), ...(s.gloves ? ['hands'] : [])];
    for (const k of parts) { const e = uPalE.value[P[k]]; e.set(_c.r, _c.g, _c.b, e.w); }
  }
  (s.extra || []).forEach((e, i) => set(PAL_OWN + i, e[0], e[1] ?? 0.55, e[2] || 0, e[3]));
  if (s.cloth !== mat.userData.cloth) { wearCloth(s.cloth, true); wearCloth(mat.userData.cloth, false); mat.userData.cloth = s.cloth || null; }
  uCloth.value = s.cloth || whiteCloth();
}

// ---------------------------------------------------------------- the rig
const _tg = {};
const mix = (a, b, t) => a + (b - a) * t;
const seg = (a, b, x) => clamp01((x - a) / (b - a));
const outBack = (t, s = 1.7) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
for (const n of BONE_NAMES) _tg[n] = [0, 0, 0];

// (0.98) Knees bent just as much as the body comes down (c metres), the feet staying flat on the floor; kL, kR: more on one leg.
const _pt = [];
function squat(T, c, kL = 1, kR = 1) {
  if (!(c > 0)) return c || 0;
  const q = Math.acos(Math.max(0.1, 1 - c / 0.85));
  T.thighL[0] -= q * kL; T.shinL[0] += 2 * q * kL; T.footL[0] -= q * kL; T.thighR[0] -= q * kR; T.shinR[0] += 2 * q * kR; T.footR[0] -= q * kR;
  return c;
}

const BONY = new THREE.MeshDepthMaterial();
const HEAD_Y = BONE_REST.head.y;
const _cl = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), V(), V(), V(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
// How wide a skin's head is where a hand would meet it: half of it, brims and rings left out.
function headWidth(g) {
  const P = g.attributes.position, I = g.attributes.skinIndex; let w = 0.18;
  for (let i = 0; i < P.count; i++) if (I.getX(i) === BI.head && Math.abs(P.getY(i) - HEAD_C.y) < 0.09) w = Math.max(w, Math.abs(P.getX(i)));
  return Math.min(0.26, w);
}
export class HumanRig {
  constructor({ lod = true } = {}) {
    this.object = new THREE.Group();
    this.bones = {};
    const list = BONE_NAMES.map((n) => { const b = new THREE.Bone(); b.name = n; this.bones[n] = b; return b; });
    for (const n of BONE_NAMES) {
      const b = this.bones[n], p = PARENT[n];
      if (p) { this.bones[p].add(b); b.position.copy(BONE_REST[n]).sub(BONE_REST[p]); } else { this.object.add(b); b.position.copy(BONE_REST[n]); }
    }
    this.skeleton = new THREE.Skeleton(list);
    this.material = makeHumanMaterial();
    this.hi = new THREE.SkinnedMesh(bodyGeometry(true), this.material);
    this.object.add(this.hi);
    this.object.updateMatrixWorld(true);
    this.hi.bind(this.skeleton);
    this.meshes = [this.hi];
    if (lod) {
      this.lo = new THREE.SkinnedMesh(bodyGeometry(false), this.material);
      this.object.add(this.lo);
      this.lo.bind(this.skeleton, this.hi.bindMatrix);
      this.lo.visible = false;
      this.meshes.push(this.lo);
    }
    for (const m of this.meshes) m.customDepthMaterial = BONY; // (1.2: their own for the shadows: the one for everything was changed over for each of them)
    for (const m of this.meshes) m.boundingSphere = new THREE.Sphere(V(0, 1, 0), 1.6);
    this.bones.head.scale.setScalar(HEAD_S); this.bones.handL.scale.setScalar(HAND_S); this.bones.handR.scale.setScalar(HAND_S); // (1.3)
    // (1.3) The costume: one skinned mesh for all of it, up close and further off, in the body's own material; and glass, if any.
    this.wear = null; this.wearLo = null;
    // where held food sits: in the right palm (bone space of handR)
    this.handAnchorR = new THREE.Group();
    this.handAnchorR.position.copy(AR.d).multiplyScalar(0.075).addScaledVector(AR.ex, -0.035);
    this.bones.handR.add(this.handAnchorR); this.handAnchorR.scale.setScalar(1 / HAND_S); // (what's held keeps its size)
    // ... and the utensil in the left fist: the tool points forward out of the fist (up when the forearm is raised)
    // the left fist (bone space of handL): a handle runs through the hollow along the knuckles (+z)
    const G = GRIP.tp;
    this.handAnchorL = new THREE.Group();
    this.handAnchorL.position.copy(AL.d).multiplyScalar(G.d).addScaledVector(AL.ex, -G.m).add(V(0, 0, G.f));
    this.handAnchorL.rotation.x = Math.PI / 2; // the utensil's +y (up its handle) along the knuckles
    this.bones.handL.add(this.handAnchorL); this.handAnchorL.scale.setScalar(1 / HAND_S);
    // ... and the left palm, turned up (see the toolPalm pose), for gadgets without a handle
    this.palmAnchorL = new THREE.Group();
    this.palmAnchorL.position.copy(AL.d).multiplyScalar(0.06);
    this.palmAnchorL.quaternion.setFromUnitVectors(V(0, 1, 0), AL.ex.clone().negate()); // +y out of the palm
    this.bones.handL.add(this.palmAnchorL); this.palmAnchorL.scale.setScalar(1 / HAND_S);
    this.outfit = [];
    this.blinkT = 1 + Math.random() * 3; this.blinkK = 0; this.moved = []; this.headW = 0.24;
    this.near = true;
  }
  setLook(spec) { fillPalette(this.material, spec); }
  // (1.3) How tall it stands, hat and all.
  get tall() { const g = (this.wear || this.wearLo)?.geometry; if (!g) return 2; g.boundingBox || g.computeBoundingBox(); return HEAD_Y + (g.boundingBox.max.y - HEAD_Y) * HEAD_S; }
  // c: the head and costume (skins.js costume): c.lo, c.hi: its shapes (wardrobe.js); c.glass: [[bone, geometry, material], ...];
  // c.eyeY: how high its eyes are, from the middle of the head.
  setOutfit(c) {
    const lo = this.lo ? c.lo : null;
    if (lo) this.wearLo = this._put(lo, this.wearLo);
    this.due = lo && !c.ready ? c : null; if (!this.due) this.wear = this._put(c.hi, this.wear);
    const g = lo || c.hi; this.headW = g.userData.headW ||= headWidth(g);
    this.eyeY = HEAD_C.y + c.eyeY - BONE_REST.lids.y;
    for (const o of this.outfit) o.parent?.remove(o);
    this.outfit = [];
    for (const [bone, geo, mat] of c.glass) { const m = new THREE.Mesh(geo, mat); m.renderOrder = 3; m.castShadow = false; this.bones[bone].add(m); this.outfit.push(m); }
    this.setNear(this.near, true); this.setShadows(this.shadows);
  }
  _put(geo, was) {
    if (was) { was.geometry = geo; return was; }
    const m = new THREE.SkinnedMesh(geo, this.material);
    m.boundingSphere = new THREE.Sphere(V(0, 1.1, 0), 1.8); m.customDepthMaterial = BONY; this.object.add(m); m.bind(this.skeleton, this.hi.bindMatrix); return m;
  }
  // The costume for up close, a bit at a time (game.js, one Titan after the other): until then it wears the simpler one.
  finish(ms) {
    const c = this.due; if (!c || !c.step(ms)) return;
    this.due = null; this.wear = this._put(c.hi, this.wear); this.setNear(this.near, true); this.setShadows(this.shadows);
  }
  setShadows(on) {
    this.shadows = !!on;
    for (const m of this.meshes) m.castShadow = this.shadows;
    if (this.wear) this.wear.castShadow = this.shadows; if (this.wearLo) this.wearLo.castShadow = this.shadows;
  }
  // (0.98) Where the bones have moved each part of the skin right now, worked out once; then where point i of the skin is.
  // (three.js works out a point's bones again for every point: a splash on several Titans took milliseconds.)
  _bones(m) {
    const B = m.skeleton.bones, I = m.skeleton.boneInverses, X = (this.boneX ||= B.map(() => new THREE.Matrix4()));
    for (let i = 0; i < B.length; i++) X[i].multiplyMatrices(B[i].matrixWorld, I[i]).multiply(m.bindMatrix);
    (this.skinX ||= new THREE.Matrix4()).multiplyMatrices(m.matrixWorld, m.bindMatrixInverse);
  }
  _at(m, i, out) {
    const g = m.geometry.attributes, k = i * 4, S = g.skinIndex.array, G = g.skinWeight.array, P = g.position.array, px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
    let x = 0, y = 0, z = 0;
    for (let j = 0; j < 4; j++) {
      const w = G[k + j]; if (w === 0) continue;
      const e = this.boneX[S[k + j]].elements;
      x += (e[0] * px + e[4] * py + e[8] * pz + e[12]) * w; y += (e[1] * px + e[5] * py + e[9] * pz + e[13]) * w; z += (e[2] * px + e[6] * py + e[10] * pz + e[14]) * w;
    }
    return out.set(x, y, z).applyMatrix4(this.skinX);
  }
  // (0.92) Food splatted on the body where it hit (`at`, in the world): found on the body as it stands now (the
  // nearest of its points, worked out through the bones), kept in its rest pose so it moves with them. `col` is
  // a colour (in the working space), `r` its size (m). The oldest of BODY_SPLATS goes for a new one.
  splat(at, col, r) {
    const v = _bs, body = this.lo || this.hi, wear = this.wearLo || this.wear;
    let top = this.object; while (top.parent && !top.parent.isScene) top = top.parent;
    top.updateMatrixWorld(true); // (where it stands right now, bones and all)
    this._bones(body);
    let best = -1, bd = Infinity, pos = null;
    for (const m of [body, wear]) { // (1.3: the head's a part of what they wear)
      const Q = m?.geometry.attributes.position; if (!Q) continue;
      for (let i = 0, step = Math.max(1, Math.floor(Q.count / 700)); i < Q.count; i += step) {
        this._at(m, i, v);
        const d = v.distanceToSquared(at);
        if (d < bd) { bd = d; best = i; pos = Q; }
      }
    }
    if (best < 0 || bd > 1.5 * 1.5) return false;
    const P = this.material.userData.pal, k = (this.splatN = ((this.splatN || 0) + 1) % P.uSplP.value.length);
    P.uSplP.value[k].set(pos.getX(best), pos.getY(best), pos.getZ(best), r);
    P.uSplC.value[k].set(col.r, col.g, col.b, 0.95);
    (this.splatAge ||= new Float32Array(P.uSplP.value.length))[k] = 0;
    return true;
  }
  // they dry and fade after a while (and come off at once with clearSplats: a fresh Titan)
  stepSplats(dt) {
    const A = this.splatAge;
    if (!A) return;
    const C = this.material.userData.pal.uSplC.value;
    for (let i = 0; i < A.length; i++) if (C[i].w > 0) { A[i] += dt; C[i].w = A[i] < 16 ? 0.95 : Math.max(0, 0.95 * (1 - (A[i] - 16) / 5)); }
  }
  clearSplats() { for (const c of this.material.userData.pal.uSplC.value) c.w = 0; }

  setNear(near, again = false) {
    if (!this.lo || (near === this.near && !again)) return;
    this.near = near;
    this.hi.visible = near; this.lo.visible = !near;
    const fine = near && !this.due; if (this.wear) this.wear.visible = fine; if (this.wearLo) this.wearLo.visible = !fine;
  }

  // Pose the skeleton for this frame. s: see Actor.updateVisual.
  pose(s, dt) {
    if (s.frozen) return; // frozen in ice: hold the pose
    const T = _tg;
    for (const n of BONE_NAMES) { T[n][0] = 0; T[n][1] = 0; T[n][2] = 0; }
    const t = s.t, a = s.stride || 0, ph = s.phase || 0, sn = Math.sin(ph), cs = Math.cos(ph);
    const idle = 1 - Math.min(1, a * 2.5), br = Math.sin(t * 2.2), pitch = s.pitch || 0;
    let bob = (Math.abs(cs) - 1) * 0.04 * a;
    // --- walk / run / idle (0.93: a proper gait: a walk swings loose arms with a little elbow; a run leans in,
    // pumps bent arms, lifts the knees higher and pushes off the toes; the shoulders turn against the hips and
    // the head stays level; idle Titans breathe, shift their weight and look about, each to their own clock)
    const run = clamp01((a - 0.4) / 0.6), seed = s.seed || 0, ti = t + seed;
    const lean = 0.05 * a + 0.13 * run + (s.sprint ? 0.05 : 0);
    T.hips[1] = sn * (0.12 + 0.05 * run) * a; T.hips[2] = sn * 0.05 * a + idle * 0.03 * Math.sin(ti * 0.5);
    T.spine[0] = lean * 0.5; T.spine[1] = -sn * 0.06 * a; T.spine[2] = -idle * 0.02 * Math.sin(ti * 0.5);
    T.chest[0] = -pitch * 0.18 + lean * 0.5 + br * 0.012 * idle; T.chest[1] = -sn * (0.14 + 0.08 * run) * a; T.chest[2] = -sn * 0.02 * a;
    T.neck[0] = -pitch * 0.2; T.neck[1] = sn * 0.04 * a;
    T.head[0] = -pitch * 0.32 - 0.04 * a - lean * 0.6 + 0.02 * a * Math.abs(cs); T.head[1] = -T.chest[1] * 0.55 + idle * (s.lookAround ? 0.25 : 0.14) * Math.sin(ti * 0.37);
    if (s.hipYaw) { T.hips[1] += s.hipYaw; T.spine[1] -= s.hipYaw * 0.55; T.chest[1] -= s.hipYaw * 0.45; } // (0.98) sideways, the hips and legs turn the way it runs, the shoulders stay on the target
    const swing = (0.5 + 0.3 * run) * a, fwdArm = -0.04 - 0.2 * run;
    T.upperArmL[0] = sn * swing + fwdArm; T.upperArmL[2] = 0.09 + 0.06 * a + 0.04 * run;
    T.upperArmR[0] = -sn * swing + fwdArm; T.upperArmR[2] = -(0.09 + 0.06 * a + 0.04 * run);
    T.foreArmL[0] = -(0.2 + 0.45 * a) - Math.max(0, -sn) * 0.45 * a - 0.85 * run;
    T.foreArmR[0] = -(0.2 + 0.45 * a) - Math.max(0, sn) * 0.45 * a - 0.85 * run;
    T.handL[0] = -0.08 - 0.25 * run; T.handR[0] = -0.08 - 0.25 * run;
    const tL = -sn * (0.62 + 0.22 * run) * a, tR = sn * (0.62 + 0.22 * run) * a;
    const kL = 0.08 + a * (0.15 + (1.1 + 0.35 * run) * Math.max(0, cs)), kR = 0.08 + a * (0.15 + (1.1 + 0.35 * run) * Math.max(0, -cs));
    T.thighL[0] = tL - 0.03; T.thighL[2] = 0.015; T.shinL[0] = kL;
    T.thighR[0] = tR - 0.03; T.thighR[2] = -0.015; T.shinR[0] = kR;
    T.footL[0] = -(tL + kL) * 0.85 + (sn < 0 ? -sn * (0.35 + 0.3 * run) * a : 0);
    T.footR[0] = -(tR + kR) * 0.85 + (sn > 0 ? sn * (0.35 + 0.3 * run) * a : 0);
    bob = (Math.abs(cs) - 1) * (0.04 + 0.03 * run) * a;
    // (0.98) standing: ready for anything, feet apart, knees a little bent, the weight going from one to the other
    if (idle > 0 && s.onGround) {
      const ws = Math.sin(ti * 0.5) * idle;
      bob -= squat(T, 0.03 * idle, 1 - 0.5 * ws, 1 + 0.5 * ws); T.thighL[2] += 0.09 * idle; T.thighR[2] -= 0.09 * idle; T.footL[2] = -0.08 * idle; T.footR[2] = 0.08 * idle; T.footL[1] = 0.12 * idle; T.footR[1] = -0.12 * idle;
    }
    if (s.holding && !s.heavy) { // (0.98) food is carried in front, at the waist (running, it went through its head)
      T.upperArmR[0] = -0.14 - sn * 0.16 * a; T.upperArmR[2] = -0.44; T.foreArmR[0] = -1.25 - 0.12 * sn * a - 0.15 * run; T.handR[0] = 0.05;
    }
    // idle fidgets, now and then: a toss of what's in hand, a roll of the shoulders, a big stretch, a bounce on its toes
    if (idle > 0.5 && !s.charging && !s.ult && !s.eating && s.onGround) {
      const cyc = (ti % 7 + 7) % 7, which = Math.floor(ti / 7 + 40) % 4;
      if (cyc < 0.6 && which === 0 && s.holding) { const f = Math.sin((cyc / 0.6) * Math.PI); T.foreArmR[0] -= 0.6 * f; T.upperArmR[0] -= 0.2 * f; T.head[0] -= 0.16 * f; }
      else if (cyc < 1.2 && which === 1) { const f = Math.sin((cyc / 1.2) * Math.PI); T.upperArmL[2] += 0.2 * f; T.upperArmR[2] -= 0.2 * f; T.chest[0] -= 0.06 * f; T.head[1] += 0.45 * f * (seed % 2 ? 1 : -1); }
      else if (cyc < 1.6 && which === 2 && !s.tool && !s.toolPalm) { const f = Math.pow(Math.sin((cyc / 1.6) * Math.PI), 0.8); T.upperArmL[0] = mix(T.upperArmL[0], -2.9, f); T.foreArmL[0] = mix(T.foreArmL[0], -0.9, f); T.chest[0] -= 0.16 * f; T.chest[2] -= 0.14 * f; T.head[0] -= 0.2 * f; }
      else if (cyc < 1.1 && which === 3) { const f = Math.abs(Math.sin(cyc / 1.1 * Math.PI * 3)); bob += 0.05 * f; T.footL[0] += 0.35 * f; T.footR[0] += 0.35 * f; T.upperArmL[2] += 0.12 * f; T.upperArmR[2] -= 0.08 * f; }
    }
    // --- a utensil in the left hand: forearm raised so it's held out in front, swinging a little less
    if (s.tool) {
      T.upperArmL[0] = sn * 0.2 * a - 0.32; T.upperArmL[2] = 0.18;
      T.foreArmL[0] = -1.15; T.foreArmL[1] = -0.25; T.handL[0] = -0.1; T.handL[2] = 0.15;
    } else if (s.toolPalm) { // a gadget carried on the upturned palm, out in front
      T.upperArmL[0] = sn * 0.15 * a - 0.45; T.upperArmL[2] = 0.22;
      T.foreArmL[0] = -1.2; T.foreArmL[1] = Math.PI / 2; T.handL[0] = 0; T.handL[2] = 0;
    }
    // --- airborne (0.93): going up, the knees come up and the arms throw up with the jump; at the top the legs
    // trail; coming down, the arms go up and out to balance and the legs reach for the ground, toes up
    if (!s.onGround && !s.gliding && !s.tripped) {
      const vy = s.vy || 0, rise = clamp01(vy / 11), fall = clamp01(-vy / 14);
      T.thighL[0] = mix(mix(-0.4, -0.15, fall), -1.0, rise); T.shinL[0] = mix(mix(0.6, 0.35, fall), 1.5, rise); T.footL[0] = 0.2 - 0.45 * fall;
      T.thighR[0] = mix(mix(0.0, 0.1, fall), -0.4, rise); T.shinR[0] = mix(mix(0.4, 0.3, fall), 0.9, rise); T.footR[0] = 0.15 - 0.4 * fall;
      T.upperArmL[0] = mix(-0.3, -1.7, rise) - 0.5 * fall; T.upperArmL[2] = 0.45 + 0.5 * fall;
      T.upperArmR[0] = mix(-0.3, -1.7, rise) - 0.5 * fall; T.upperArmR[2] = -(0.45 + 0.5 * fall);
      T.foreArmL[0] = T.foreArmR[0] = -0.5 - 0.5 * rise + 0.2 * fall;
      T.spine[0] = 0.1 * rise; T.chest[0] += 0.08 * rise - 0.1 * fall; T.head[0] += 0.1 * fall;
      bob = 0;
    }
    // --- landing (0.93): the knees give, the body folds forward and the arms swing out ahead, then it all
    // springs back up (harder from higher)
    if (s.landK > 0 && s.onGround) {
      const u = s.landT || 0, lk = s.landK * Math.pow(Math.sin(Math.min(1, u / 0.42) * Math.PI), 0.7) * (u < 0.42 ? 1 : 0);
      bob -= squat(T, 0.3 * lk); // (0.98: the knees give just as much as the body comes down)
      T.spine[0] += 0.18 * lk; T.chest[0] += 0.12 * lk; T.head[0] += 0.1 * lk;
      T.upperArmL[0] -= 0.7 * lk; T.upperArmR[0] -= 0.7 * lk; T.upperArmL[2] += 0.25 * lk; T.upperArmR[2] -= 0.25 * lk; T.foreArmL[0] -= 0.3 * lk; T.foreArmR[0] -= 0.3 * lk;
    }
    if (s.gliding) {
      const sw = Math.sin(t * 2.3) * 0.12;
      T.upperArmL[0] = -2.8; T.upperArmL[2] = 0.3; T.upperArmR[0] = -2.8; T.upperArmR[2] = -0.3;
      T.foreArmL[0] = T.foreArmR[0] = -0.25;
      T.thighL[0] = -0.25 + sw; T.shinL[0] = 0.45; T.thighR[0] = 0.05 - sw; T.shinR[0] = 0.55; T.footL[0] = T.footR[0] = 0.3;
      T.chest[0] -= 0.08; T.head[0] -= 0.15; bob = 0;
    }
    if (!s.onGround && !s.gliding) {
      if (s.flipT < 0.46) { // (0.98) a double jump: a somersault, tucked up tight (the turning: actors.js)
        const k = Math.pow(Math.sin(Math.min(1, s.flipT / 0.46) * Math.PI), 0.5), B = (b, i, v) => { T[b][i] = mix(T[b][i], v, k); };
        B('thighL', 0, -1.95); B('thighR', 0, -1.95); B('shinL', 0, 2.15); B('shinR', 0, 2.15); B('spine', 0, 0.45); B('chest', 0, 0.3); B('head', 0, 0.4);
        B('upperArmL', 0, -1.1); B('upperArmL', 2, 0.1); B('foreArmL', 0, -1.1); B('upperArmR', 0, -1.1); B('upperArmR', 2, -0.1); B('foreArmR', 0, -1.1);
      } else if (s.launchT < 6) {
        const w = sstep(0, 0.12, s.launchT) * clamp01(((s.vy || 0) + 12) / 7), B = (b, i, v) => { T[b][i] = mix(T[b][i], v, w); };
        if (s.blast) { // (0.98) sent flying: arms and legs everywhere
          const f = Math.sin(t * 19 + seed), q = Math.cos(t * 17 + seed);
          B('upperArmL', 0, -1.9 + 0.9 * f); B('upperArmL', 2, 0.9 + 0.2 * q); B('upperArmR', 0, -1.9 - 0.9 * f); B('upperArmR', 2, -0.9 + 0.2 * q); B('foreArmL', 0, -0.5 + 0.3 * q); B('foreArmR', 0, -0.5 - 0.3 * q);
          B('thighL', 0, -0.6 + 0.6 * q); B('thighR', 0, -0.6 - 0.6 * q); B('thighL', 2, 0.25); B('thighR', 2, -0.25); B('shinL', 0, 0.7 - 0.4 * q); B('shinR', 0, 0.7 + 0.4 * q); B('chest', 0, -0.25); B('head', 0, -0.2 + 0.1 * f);
        } else { // off a launch pad: spread out like a star
          const f = 0.06 * Math.sin(t * 9 + seed);
          B('upperArmL', 0, -0.35); B('upperArmL', 2, 1.75 + f); B('upperArmR', 0, -0.35); B('upperArmR', 2, -1.75 - f); B('foreArmL', 0, -0.12); B('foreArmR', 0, -0.12);
          B('thighL', 0, 0.02); B('thighR', 0, 0.02); B('thighL', 2, 0.42 - f); B('thighR', 2, -0.42 + f); B('shinL', 0, 0.1); B('shinR', 0, 0.1); B('footL', 0, 0.5); B('footR', 0, 0.5); B('chest', 0, -0.2); B('head', 0, -0.1);
        }
      }
    }
    if (s.dashing) { // (0.93: arms trailing straight back, head pushed forward, the back leg kicked up)
      T.spine[0] = 0.25; T.chest[0] += 0.12; T.head[0] -= 0.3;
      T.upperArmL[0] = 1.25; T.upperArmL[2] = 0.3; T.upperArmR[0] = 1.25; T.upperArmR[2] = -0.3;
      T.foreArmL[0] = T.foreArmR[0] = -0.15;
      T.thighL[0] = -0.95; T.shinL[0] = 0.5; T.thighR[0] = 0.65; T.shinR[0] = 1.3; T.footR[0] = 0.4;
    }
    if (s.tripped) { // (0.98: the feet shoot out from under it, arms windmilling; down flat, and a bounce)
      const u = s.slipT == null ? 1 : s.slipT, k = 1 - sstep(0.22, 0.42, u), bn = u > 0.3 && u < 0.7 ? Math.sin((u - 0.3) / 0.4 * Math.PI) * 0.3 : 0, m = u * 24;
      T.upperArmL[0] = mix(0, -1.9 + 1.2 * Math.sin(m), k); T.upperArmL[2] = mix(1.3, 0.8, k); T.upperArmR[0] = mix(0, -1.9 - 1.2 * Math.sin(m), k); T.upperArmR[2] = mix(-1.3, -0.8, k);
      T.foreArmL[0] = T.foreArmR[0] = -0.3 - bn;
      T.thighL[0] = mix(-0.1, -1.5, k) - bn; T.thighR[0] = mix(-0.1, -0.9, k) - bn * 0.7; T.thighL[2] = 0.12; T.thighR[2] = -0.12; T.shinL[0] = mix(0.15, 0.35, k) + bn; T.shinR[0] = mix(0.15, 0.7, k) + bn; T.footL[0] = T.footR[0] = -0.1;
      T.head[0] = mix(-0.35, 0.4, k); T.chest[0] = 0.15 * k; T.spine[0] = 0.1 * k; bob = 0;
    } else if (s.slipT >= 8.5 && s.slipT < 9 && s.onGround) { // getting up: crouched, a hand on the floor, then up
      const k = 1 - sstep(0, 1, (s.slipT - 8.5) / 0.5);
      bob -= squat(T, 0.42 * k); T.spine[0] += 0.5 * k; T.chest[0] += 0.3 * k; T.head[0] -= 0.4 * k;
      T.upperArmL[0] = mix(T.upperArmL[0], -0.75, k); T.upperArmL[2] = mix(T.upperArmL[2], 0.3, k); T.foreArmL[0] = mix(T.foreArmL[0], -0.1, k);
    }
    if (s.rot && !s.gliding && !s.tripped) { // (0.97) Gone Rotten: hunched, arms out in front, hands hanging, the head lolling; a pounce: flat out, reaching
      if (s.dashing) {
        T.spine[0] = 0.15; T.chest[0] = 0.1; T.head[0] = -0.75;
        T.upperArmL[0] = -2.5; T.upperArmL[2] = -0.05; T.upperArmR[0] = -2.5; T.upperArmR[2] = 0.05; T.foreArmL[0] = T.foreArmR[0] = -0.25; T.handL[0] = T.handR[0] = -0.5;
        T.thighL[0] = 0.35; T.shinL[0] = 0.5; T.thighR[0] = 0.55; T.shinR[0] = 0.9;
      } else {
        const lo = Math.sin(ti * 1.9), hi = Math.sin(ti * 1.3 + 1);
        T.spine[0] += 0.26; T.chest[0] += 0.22; T.chest[2] += 0.07 * lo; T.head[0] -= 0.34; T.head[2] += 0.2 + 0.1 * hi; T.head[1] += 0.12 * lo;
        if (!s.tool && !s.toolPalm) { T.upperArmL[0] = -1.85 + 0.12 * lo + sn * 0.12 * a; T.upperArmL[2] = -0.06; T.foreArmL[0] = -0.3 - 0.1 * hi; T.handL[0] = 0.6; }
        T.upperArmR[0] = (s.holding ? -1.4 : -1.65) - 0.12 * lo - sn * 0.12 * a; T.upperArmR[2] = 0.08; T.foreArmR[0] = (s.holding ? 0.05 : -0.3) + 0.1 * hi; T.handR[0] = s.holding ? 0 : 0.6;
      }
    }
    // --- hands and arms: food actions (right hand throws)
    if (s.burning && !s.charging && !s.eating && !s.ult && s.onGround) { // (0.98) on fire: slapping the flames out
      const f = Math.sin(t * 17 + seed), q = Math.sin(t * 4.1 + seed);
      if (!s.tool && !s.toolPalm) { T.upperArmL[0] = -0.55 + 0.35 * f; T.upperArmL[2] = -0.15 + 0.2 * q; T.foreArmL[0] = -1.55 + 0.45 * f; }
      if (!s.holding) { T.upperArmR[0] = -0.55 - 0.35 * f; T.upperArmR[2] = 0.15 + 0.2 * q; T.foreArmR[0] = -1.55 - 0.45 * f; }
      T.head[0] += 0.3; T.head[1] += 0.3 * q; T.chest[1] += 0.2 * q; T.chest[0] += 0.1;
    }
    if (s.charging) { // the wind-up: the arm back and up, the body coiled round to the right, weight on the back foot
      const c = s.charge || 0, w = Math.min(1, a * 1.5), y = s.style; // (less of the stance while running; 0.98: each food its own way)
      if (y === 'heave') { // up over its head, in both hands
        T.upperArmR[0] = -0.85 - 1.95 * c; T.upperArmL[0] = -0.85 - 1.95 * c; T.upperArmR[2] = 0.12; T.upperArmL[2] = -0.12; T.foreArmR[0] = T.foreArmL[0] = -1 + 0.45 * c; T.spine[0] -= 0.14 * c; T.chest[0] -= 0.12 * c; bob -= squat(T, 0.06 * c * (1 - w));
      } else if (y === 'side') { // out to the side, coiled like for a discus
        T.upperArmR[0] = -0.6 - 0.3 * c; T.upperArmR[2] = -0.35 - 0.95 * c; T.foreArmR[0] = -1.1 + 0.3 * c; T.chest[1] -= 0.75 * c; T.spine[1] -= 0.25 * c; T.hips[1] -= 0.15 * c * (1 - w); T.head[1] += 0.75 * c;
        T.upperArmL[0] = -1.1 * c; T.upperArmL[2] = 0.05; T.foreArmL[0] = -0.4;
      } else if (y === 'dart') { // by its ear, elbow up, the other arm pointing it at you
        T.upperArmR[0] = -0.6 - 1.1 * c - pitch * 0.5 * c; T.upperArmR[2] = -0.25 - 0.4 * c; T.foreArmR[0] = -1.4 - 0.6 * c; T.chest[1] -= 0.42 * c; T.spine[1] -= 0.18 * c; T.head[1] += 0.5 * c;
        T.upperArmL[0] = (-1.45 - pitch * 0.8) * c - 0.1; T.upperArmL[2] = -0.12 * c + 0.05; T.foreArmL[0] = -0.12;
      } else {
        T.upperArmR[0] = 0.35 + 2.1 * c; T.upperArmR[2] = -0.35 - 0.2 * c; T.foreArmR[0] = -0.8 - 0.7 * c; T.handR[0] = -0.3 * c;
        T.chest[1] -= 0.45 * c; T.spine[1] -= 0.2 * c; T.hips[1] -= 0.12 * c * (1 - w); T.chest[0] -= 0.06 * c;
        T.upperArmL[0] = -1.2 * c - 0.1; T.upperArmL[2] = 0.15; T.foreArmL[0] = -0.3;
        T.head[1] += 0.55 * c; // (eyes on the target as the body turns away)
      }
      if (w < 1) { const st = c * (1 - w); T.thighL[0] -= 0.25 * st; T.thighR[0] += 0.15 * st; T.shinR[0] += 0.25 * st; T.footR[0] += 0.15 * st; }
    }
    if (s.auto) { // rapid fire: arm straight out at the target, the other hand steadying it
      T.upperArmR[0] = -1.42 - pitch * 0.8 + Math.sin(t * 60) * 0.03; T.upperArmR[2] = 0.05; T.foreArmR[0] = -0.12;
      T.upperArmL[0] = -1.22 - pitch * 0.8; T.upperArmL[2] = -0.32; T.foreArmL[0] = -0.55;
    } else if (s.thrT < 0.6 && !s.charging && BODY_THROW[s.style]) { // (0.98) the throw: each food its own way (ultanim.js): over the arm, round the side,
      // from the ear, heaved with both hands; the body uncoils past square, the front foot steps in, the arm sweeps through
      const K = BODY_THROW[s.style], end = K[K.length - 1][0], u = Math.min(s.thrT, end), k = 1 - sstep(end - 0.14, end, u), w = Math.min(1, a * 1.5), P = play(K, u, _pt), B = (b, i, v) => { T[b][i] = mix(T[b][i], v, k); };
      B('upperArmR', 0, P[0] - (u < 0.15 ? pitch * 0.6 : 0)); B('upperArmR', 2, P[1]); B('foreArmR', 0, P[2]); B('handR', 0, P[3]);
      T.chest[1] += P[4] * 0.72; T.spine[1] += P[4] * 0.28; T.hips[1] += P[4] * 0.25 * (1 - w); T.spine[0] += P[5]; T.head[1] -= P[4] * 0.8; T.head[0] -= P[5] * 0.5; // (eyes still on the target)
      if (!s.tool && !s.toolPalm) { B('upperArmL', 0, P[6]); B('upperArmL', 2, P[7]); B('foreArmL', 0, P[8]); }
      if (w < 1 && s.onGround) { const st = P[9] * (1 - w); T.thighL[0] -= 0.5 * st; T.shinL[0] += 0.42 * st; T.footL[0] += 0.08 * st; T.thighR[0] += 0.38 * st; T.shinR[0] += 0.12 * st; T.footR[0] += 0.3 * st; bob -= 0.06 * st; }
    }
    if (s.useT < 0.4 && (s.tool || s.toolPalm) && BODY_USE[s.use]) { // (0.98) the utensil: chopped, swung, punched out, pumped
      const K = BODY_USE[s.use], end = K[K.length - 1][0], u = Math.min(s.useT, end), k = 1 - sstep(end - 0.12, end, u), P = play(K, u, _pt);
      T.upperArmL[0] = mix(T.upperArmL[0], P[0], k); T.upperArmL[2] = mix(T.upperArmL[2], P[1], k); T.foreArmL[0] = mix(T.foreArmL[0], P[2], k); T.chest[1] += P[3] * 0.5 * k;
    }
    if (s.bat != null) { // (0.85) a two-handed bat swing: wound up over the right shoulder, round through the front, follow round
      const k = s.bat, w = k < 0.18 ? -k / 0.18 : k < 0.5 ? -1 + 2 * ((k - 0.18) / 0.32) : 1 - (k - 0.5) / 0.5; // -1 wound .. +1 followed through
      T.chest[1] = 0.9 * w; T.spine[1] = 0.35 * w; T.hips[1] += 0.15 * w;
      T.upperArmR[0] = -1.25 - 0.25 * Math.max(0, -w); T.upperArmR[2] = -0.25 + 0.55 * w; T.foreArmR[0] = -0.6 - 0.8 * Math.max(0, -w);
      T.upperArmL[0] = -1.25 - 0.25 * Math.max(0, -w); T.upperArmL[2] = -0.65 + 0.55 * w; T.foreArmL[0] = -0.9 - 0.5 * Math.max(0, -w);
      T.handR[0] = -0.4 * Math.max(0, -w); T.head[1] = -w * 0.85; T.hips[1] += 0.2 * w; // (0.98: eyes on the ball, the hips into it, a step)
      const st = clamp01(w + 0.4) * (1 - Math.min(1, a * 1.5)); T.thighL[0] -= 0.4 * st; T.shinL[0] += 0.35 * st; T.thighR[0] += 0.3 * st; T.footR[0] += 0.35 * st; bob -= 0.05 * st;
    }
    if (s.ult) { const w = ultWeight(s.ult); T.bobK = 0; if (w > 0) { const c = tpPose(T, s.ult, w); bob -= squat(T, c) + T.bobK; } } // (0.90) a super move, acted out (ultanim.js; 0.91: the whole body, crouching into it)
    if (s.eating) { // (0.98: three bites: up to the mouth, a bite, a chew)
      const n = (s.eatU || 0) * 3, v = n - Math.floor(n), up = sstep(0, 0.24, v) * (1 - 0.8 * sstep(0.5, 0.75, v)), bite = Math.exp(-(((v - 0.4) / 0.07) ** 2)), ch = v > 0.5 ? Math.sin(t * 22) : 0;
      T.upperArmR[0] = mix(-0.7, -1.62, up); T.upperArmR[2] = mix(0, 0.42, up); T.foreArmR[0] = mix(-1.5, -2.2, up); T.handR[0] = -0.3 * up;
      T.head[0] += 0.1 * up + 0.24 * bite + 0.045 * ch; T.chest[0] += 0.05 * bite; T.upperArmL[2] += 0.05;
    }
    if (s.shield) { T.upperArmL[0] = -1.25; T.upperArmL[2] = -0.2; T.upperArmR[0] = -1.25; T.upperArmR[2] = 0.2; T.foreArmL[0] = T.foreArmR[0] = -0.6; }
    else if (s.heavy) { T.upperArmL[0] = -0.85; T.upperArmL[2] = -0.1; T.upperArmR[0] = -0.85; T.upperArmR[2] = 0.1; T.foreArmL[0] = T.foreArmR[0] = -1.0; }
    if (s.wave) { const w = Math.sin(t * 9); T.upperArmR[0] = -0.35; T.upperArmR[2] = -2.55; T.foreArmR[0] = -0.2; T.foreArmR[2] = w * 0.45; T.head[2] = 0.08; }
    if (s.winT >= 0 && s.onGround && !s.ult) { // (0.98) you've won: one of three dances
      const u = s.winT, k = sstep(0, 0.3, u), B = (b, i, v) => { T[b][i] = mix(T[b][i], v, k); }, b = u * 6.2, S = Math.sin(b), C = Math.cos(b);
      if (s.dance === 0) { // fists in the air, jumping
        const hop = Math.max(0, Math.sin(b * 1.5)), g = 1 - hop;
        B('upperArmL', 0, -2.75 + 0.35 * S); B('upperArmL', 2, 0.3); B('upperArmR', 0, -2.75 - 0.35 * S); B('upperArmR', 2, -0.3); B('foreArmL', 0, -0.35 - 0.4 * Math.max(0, S)); B('foreArmR', 0, -0.35 - 0.4 * Math.max(0, -S)); B('head', 0, -0.25); B('chest', 0, -0.1);
        T.footL[0] += 0.5 * hop * k; T.footR[0] += 0.5 * hop * k; bob += 0.26 * hop * k - squat(T, 0.1 * g * k);
      } else if (s.dance === 1) { // a shimmy: hips one way, elbows the other, stepping from side to side
        B('hips', 1, 0.35 * S); B('hips', 2, 0.13 * C); B('chest', 1, -0.55 * S); B('chest', 2, -0.12 * C); B('head', 1, 0.2 * S); B('head', 0, 0.08 * Math.sin(b * 2));
        B('upperArmL', 0, -0.75 + 0.5 * S); B('upperArmL', 2, 0.35); B('foreArmL', 0, -1.75); B('upperArmR', 0, -0.75 - 0.5 * S); B('upperArmR', 2, -0.35); B('foreArmR', 0, -1.75);
        T.thighL[2] += 0.18 * k * Math.max(0, C); T.thighR[2] -= 0.18 * k * Math.max(0, -C); bob -= squat(T, 0.07 * k, 1 + 0.5 * C, 1 - 0.5 * C);
      } else { // pointing: up to the sky, down across, a hand on the hip
        const q = 0.5 + 0.5 * Math.sin(b * 0.75) / Math.max(0.55, Math.abs(Math.sin(b * 0.75)));
        B('upperArmR', 0, mix(-0.85, -2.6, q)); B('upperArmR', 2, mix(0.55, -0.6, q)); B('foreArmR', 0, -0.12); B('upperArmL', 0, 0.35); B('upperArmL', 2, 0.85); B('foreArmL', 0, -1.7); B('foreArmL', 1, 0.6);
        B('chest', 1, mix(0.45, -0.35, q)); B('head', 0, mix(0.2, -0.4, q)); B('head', 1, mix(0.1, -0.3, q)); B('hips', 2, mix(0.12, -0.12, q)); B('chest', 2, mix(-0.1, 0.1, q));
        bob -= squat(T, 0.06 * k, 1 - 0.7 * (q - 0.5), 1 + 0.7 * (q - 0.5));
      }
    }
    if (s.hitT != null && s.hitT < 0.6 && s.hitK > 0) { // (0.93) a hit: a flinch away from it, arms up to guard, a knee buckles, a rebound
      const u = s.hitT, env = s.hitK * Math.exp(-u * 6.5) * Math.min(1, u / 0.04), fl = env * Math.cos(u * 18), side = s.hitSide || 0, front = s.hitFront ?? 1;
      T.chest[0] -= 0.35 * fl * front; T.chest[2] += 0.3 * fl * side; T.hips[2] += 0.1 * fl * side; T.spine[0] -= 0.1 * fl * front;
      T.head[0] -= 0.3 * fl * front; T.head[1] += 0.35 * fl * side; T.head[2] += 0.15 * fl * side;
      T.upperArmL[0] -= 0.8 * env; T.upperArmR[0] -= 0.8 * env; T.upperArmL[2] += 0.35 * env; T.upperArmR[2] -= 0.35 * env;
      T.foreArmL[0] -= 0.9 * env; T.foreArmR[0] -= 0.9 * env;
      if (side >= 0) { T.shinR[0] += 0.6 * env; T.thighR[0] -= 0.25 * env; } else { T.shinL[0] += 0.6 * env; T.thighL[0] -= 0.25 * env; }
      bob -= 0.08 * env;
    } else if (s.hit) { T.head[0] -= 0.3 * s.hit; T.chest[0] -= 0.08 * s.hit; }
    if (s.ko != null) { // (0.93) splatted: flung head over heels (the body tumbles, actors.js), arms and legs flailing
      const u = s.ko, fl = Math.sin(u * 28);
      T.upperArmL[0] = -2.3 + 0.3 * fl; T.upperArmL[2] = 0.7; T.upperArmR[0] = -2.3 - 0.3 * fl; T.upperArmR[2] = -0.7;
      T.foreArmL[0] = -0.5 + 0.2 * fl; T.foreArmR[0] = -0.5 - 0.2 * fl;
      T.thighL[0] = -0.5 + 0.3 * fl; T.thighL[2] = 0.35; T.thighR[0] = 0.2 - 0.3 * fl; T.thighR[2] = -0.35; T.shinL[0] = 0.4; T.shinR[0] = 0.6;
      T.head[0] = -0.35; T.chest[0] = -0.15; T.spine[0] = -0.1;
    }
    // (1.3) What hangs down their back swings out behind them as they run, dash and fall; a tail wags.
    T.cape[0] = 0.05 + 0.5 * run + 0.12 * a + (s.dashing ? 0.75 : 0) + (s.onGround ? 0 : clamp01(-(s.vy || 0) / 12) * 1.3) + (0.03 + 0.07 * run) * Math.sin(ti * (2 + 7 * run)) - T.chest[0] - T.spine[0] * 0.6; T.cape[2] = 0.05 * Math.sin(ti * 1.3) - sn * 0.08 * a;
    T.tail[0] = 0.08 * Math.sin(ti * 1.7) + 0.35 * run + (s.dashing ? 0.4 : 0) + (s.onGround ? 0 : 0.35); T.tail[1] = (0.22 + 0.2 * a) * Math.sin(ti * (2.4 + 5 * a));
    // --- apply, smoothed so poses blend instead of snapping
    const k = 1 - Math.exp(-(s.snap ? 1e3 : s.ult ? 50 : s.landK > 0 || (s.hitT != null && s.hitT < 0.3) || s.thrT < 0.45 || s.useT < 0.3 || (s.tripped && s.slipT < 0.5) ? 40 : 22) * dt); // (0.91: snappier through a super move, or its quick moves blur; 0.93: and through a landing, a flinch, a throw)
    for (const [r, was] of this.moved) r.copy(was); this.moved.length = 0; // (1.3: the arms as they were before _clear)
    for (const n of BONE_NAMES) {
      const r = this.bones[n].rotation, g = T[n];
      r.x += (g[0] - r.x) * k; r.y += (g[1] - r.y) * k; r.z += (g[2] - r.z) * k;
    }
    const hp = this.bones.hips.position;
    hp.y += (BONE_REST.hips.y + bob - hp.y) * k;
    // blink every few seconds (and squint when hit)
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blinkT = 2 + Math.random() * 3.5; this.blinkK = 0.14; }
    let lid = 0;
    if (this.blinkK > 0) { this.blinkK -= dt; lid = 1.08 * Math.sin(Math.PI * clamp01(1 - this.blinkK / 0.14)); }
    lid = 1 - 0.9 * Math.min(1, Math.max(lid, (s.hit || 0) * 0.5)); // (1.3: the light in their eyes squeezed to a line)
    this.bones.lids.scale.y = lid; this.bones.lids.position.y = BONE_REST.lids.y - BONE_REST.head.y + (1 - lid) * (this.eyeY || 0);
    if (this.near) this._clear();
  }
  // (1.3) Heads are big now: a hand that would go into the head (a wave, a bite, a throw) is moved out to beside it.
  _clear() {
    const B = this.bones, up = (m, b) => { b.updateMatrix(); return m.multiply(b.matrix); }, [mc, mh, m, hi, S, H, n, q, qc, qi] = _cl;
    up(up(up(mc.identity(), B.hips), B.spine), B.chest); up(up(mh.copy(mc), B.neck), B.head);
    hi.copy(mh).invert(); const w = this.headW + 0.05, h = 0.26, d = 0.25; // (its half width, height and depth, with a hand's thickness)
    for (let k = 0; k < 2; k++) {
      const s = k ? 'R' : 'L', A = B['upperArm' + s], F = k ? AR : AL; if (A.rotation.x > -0.5 && Math.abs(A.rotation.z) < 1.2) continue; // (hanging down)
      let was = null;
      for (let i = 0; i < 3; i++) {
        up(up(up(m.copy(mc), A), B['foreArm' + s]), B['hand' + s]); H.copy(F.d).multiplyScalar(0.06).applyMatrix4(m); S.copy(A.position).applyMatrix4(mc);
        n.copy(H).applyMatrix4(hi); n.y -= HEAD_C.y - HEAD_Y; n.z -= HEAD_C.z; const l = Math.hypot(n.x / w, n.y / h, n.z / d); if (l >= 0.995) break;
        if (l < 0.05) n.x += (k ? -1 : 1) * 0.05; // (right in the middle: out to its own side)
        n.multiplyScalar(1 / Math.hypot(n.x / w, n.y / h, n.z / d)); n.y += HEAD_C.y - HEAD_Y; n.z += HEAD_C.z; n.applyMatrix4(mh); // where it should be
        q.setFromUnitVectors(H.sub(S).normalize(), n.sub(S).normalize()); qc.setFromRotationMatrix(mc); q.premultiply(qi.copy(qc).invert()).multiply(qc);
        if (!was) { was = A.rotation.clone(); this.moved.push([A.rotation, was]); }
        A.quaternion.premultiply(q);
      }
    }
  }
}
