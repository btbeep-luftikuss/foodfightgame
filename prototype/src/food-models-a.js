// Food models, part one: tomato, banana, carrot, chili, cookie, cucumber, and the pieces cut from them.
//
// (0.94) Each is one closed skin drawn round a curved line (tube, hull), smooth right over both ends, with its shading
// painted into its corners and its small marks (freckles, bumps, seeds) laid on that same skin (patch), so nothing
// floats, gapes or shows an open end. No Math.random here: a food is the same on every screen.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geo, mat, once, SKIN, part } from './food-kit.js';
import { paintBy, ramp, juicy } from './look.js';

const _c = new THREE.Color(), _p = new THREE.Vector3();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// A skin round a line. line: the points it runs through; side: the way it never bends; prof: [how far along (0..1),
// how thick] from one tip to the other, both ends 0 thick; shape(a, u): what the round is multiplied by at angle a.
// at(s, a, out, lift): the point s steps down prof (2.5 is halfway from the third to the fourth), lifted off the skin.
function tube(line, side, prof, shape = null, warp = null) {
  const curve = new THREE.CatmullRomCurve3(line.map((p) => V(...p))), B = V(...side), T = V(), N = V(), P = V();
  const raw = (s, a, out) => {
    const n = prof.length - 1, i = Math.min(n - 1, Math.max(0, Math.floor(s))), t = s - i, p1 = prof[i], p2 = prof[i + 1], p0 = prof[i - 1] || p1, p3 = prof[i + 2] || p2;
    const cr = (k) => { const m1 = (p2[k] - p0[k]) / 2, m2 = (p3[k] - p1[k]) / 2, d = p2[k] - p1[k]; return p1[k] + t * (m1 + t * (3 * d - 2 * m1 - m2 + t * (m1 + m2 - 2 * d))); };
    const u = Math.min(1, Math.max(0, cr(0))), r = Math.max(0, cr(1)) * (shape ? shape(a, u, s) : 1);
    curve.getPoint(u, P); curve.getTangent(u, T); N.crossVectors(T, B).normalize();
    out.copy(P).addScaledVector(N, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r);
    return warp ? warp(out, u, a, s) : out;
  };
  const e1 = V(), e2 = V(), q = V();
  const at = (s, a, out = V(), lift = 0) => {
    raw(s, a, out);
    if (lift) { // (outwards: square to the skin here)
      const h = 0.02, s0 = Math.max(h, Math.min(prof.length - 1 - h, s));
      raw(s0 + h, a, e1).sub(raw(s0 - h, a, q)); raw(s0, a + h, e2).sub(raw(s0, a - h, q));
      out.addScaledVector(e1.cross(e2).normalize(), lift);
    }
    return out;
  };
  return { at, n: prof.length - 1 };
}
// Any closed or open sheet from a grid of points: at(i, k, v) over rows by cols, with cols closing on itself (round).
// solid: it encloses something, so it is turned the right way out by itself; flip turns an open one over.
function sheet(rows, cols, at, paint, { round = true, cap0 = false, cap1 = false, solid = cap0 && cap1, flip = false } = {}) {
  const pos = [], col = [], idx = [], v = V(), c = new THREE.Color(), id = [];
  for (let i = 0; i < rows; i++) {
    id.push([]); const pole = (i === 0 && cap0) || (i === rows - 1 && cap1);
    for (let k = 0; k < cols; k++) {
      if (pole && k) { id[i].push(id[i][0]); continue; }
      at(i, k, v); c.setRGB(1, 1, 1); paint(i, k, v, c);
      id[i].push(pos.length / 3); pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i + 1 < rows; i++) for (let k = 0; k < (round ? cols : cols - 1); k++) {
    const j = (k + 1) % cols, a = id[i][k], b = id[i][j], d = id[i + 1][k], e = id[i + 1][j];
    if (a !== b) idx.push(a, b, d); if (d !== e) idx.push(b, e, d);
  }
  if (solid) {
    const o = V(), A = V(), B = V(), C = V(), n = pos.length / 3; let vol = 0;
    for (let i = 0; i < n; i++) o.add(A.fromArray(pos, i * 3)); o.divideScalar(n);
    for (let i = 0; i < idx.length; i += 3) vol += A.fromArray(pos, idx[i] * 3).sub(o).dot(B.fromArray(pos, idx[i + 1] * 3).sub(o).cross(C.fromArray(pos, idx[i + 2] * 3).sub(o)));
    flip = vol < 0;
  }
  if (flip) for (let i = 0; i < idx.length; i += 3) { const q = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = q; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// The whole skin of a tube: a ring of corners at each step of `rings`. paint(s, a, point, colour).
const hull = (T, rings, sides, paint) => sheet(rings.length, sides, (i, k, v) => T.at(rings[i], (k / sides) * TAU, v), (i, k, v, c) => paint(rings[i], (k / sides) * TAU, v, c), { cap0: true, cap1: true });
const steps = (n, extra = []) => [...Array.from({ length: n + 1 }, (_, i) => i), ...extra].sort((a, b) => a - b);
// A small mark laid on a skin at (s, a): w metres round it, l along it. rows: [size 1..0, height] from its edge to its middle.
function patch(T, s, a, w, l, rows, paint, sides = 7, turn = 0) {
  const h = 0.05, ds = l / (T.at(s + h, a).distanceTo(T.at(s - h, a)) / (2 * h)), da = w / (T.at(s, a + h).distanceTo(T.at(s, a - h)) / (2 * h));
  return sheet(rows.length, sides, (i, k, v) => {
    const q = -(k / sides) * TAU, x = Math.cos(q) * rows[i][0], y = Math.sin(q) * rows[i][0], X = x * Math.cos(turn) - (y * Math.sin(turn) * l) / w, Y = y * Math.cos(turn) + (x * Math.sin(turn) * w) / l;
    T.at(s + Y * ds, a + X * da, v, rows[i][1]);
  }, (i, k, v, c) => paint(rows[i][0], c), { cap1: true });
}
// A stalk: a thin tube of even thickness, closed at both ends.
const stalk = (line, side, prof, sides, paint) => hull(tube(line, side, prof), steps(prof.length - 1), sides, paint);

// ---- shapes two foods share
// The carrot: a full rounded shoulder with a dimple for the greens, a tapering root, uneven rings pressed into it
const RINGS = [[0.2, 0.4, 0.7], [0.33, 2.7, 1], [0.41, 5.2, 0.7], [0.55, 1.2, 1], [0.66, 3.9, 0.8], [0.76, 0.2, 1], [0.86, 2.4, 0.8]]; // [how far along, which side, how deep]
function carrotBody(cols, deep, crown) {
  const prof = [[0, 0], [0.006, 0.013], [0.05, 0.031], [0.2, 0.074], [0.4, 0.116], [0.6, 0.15], [0.76, 0.173], [0.87, 0.184], [0.94, 0.178], [0.98, 0.145], [0.995, 0.095], [0.98, 0.05], [0.965, 0]];
  const groove = (u, a) => { let g = 0; for (const [at, side, k] of RINGS) g = Math.max(g, k * Math.exp(-(((u - at) / 0.014) ** 2)) * ease(-0.75, 0.5, Math.cos(a - side))); return g; };
  const T = tube([[0.012, 0.01, -0.65], [-0.012, -0.012, -0.3], [0.008, 0, 0.1], [0, 0, 0.35], [0, 0, 0.62]], [1, 0, 0], prof, (a, u) => (1 + 0.018 * Math.sin(a * 3 + u * 9)) * (1 - 0.15 * groove(u, a)));
  // (corners where the rings are: each needs a line down its middle and one each side)
  const S = (u) => { let i = 1; while (prof[i + 1][0] < u) i++; return i + (u - prof[i][0]) / (prof[i + 1][0] - prof[i][0]); };
  const rows = [0, 1, 2, 3, 6, 7, 8, 9, 10, 11, 12, ...RINGS.flatMap(([u]) => [S(u - 0.018), S(u), S(u + 0.018)])].sort((x, y) => x - y);
  return hull(T, rows, 14, (s, a, v, c) => {
    const u = (v.z + 0.65) / 1.27; ramp(cols, u, c);
    c.lerp(_c.set(deep), groove(u, a));
    if (s > 9) c.lerp(_c.set(crown), 0.35 * (s - 9));
  });
}
// Its feathery top (a flat fan, so it lies on a palm): arching fronds with pairs of little leaves, all from the dimple
function carrotTop(cols) {
  const L = [], up = V(), out = V(), p = V(), t = V();
  for (let f = 0; f < 6; f++) {
    const a = (f / 5) * TAU + 0.35 * Math.sin(f * 4), lean = f === 5 ? 0.02 : 0.13 + 0.025 * Math.sin(f * 7), len = 0.33 + 0.035 * Math.sin(f * 5 + 1), dx = Math.cos(a), dy = Math.sin(a);
    const line = [0, 0.33, 0.66, 1].map((k) => [dx * (0.025 + lean * k ** 1.7), dy * (0.025 + 0.45 * lean * k ** 1.7), 0.57 + len * k * (1 - 0.12 * k)]);
    const cv = new THREE.CatmullRomCurve3(line.map((q) => V(...q))); out.set(dx, dy, 0); const side = V(-dy, dx, 0);
    L.push(sheet(4, 3, (i, k, v) => { cv.getPoint(i / 3, v); const q = (k / 3) * TAU, r = 0.015 * (1 - 0.6 * (i / 3)); v.addScaledVector(side, Math.cos(q) * r).addScaledVector(out, Math.sin(q) * r); }, (i, k, v, c) => ramp(cols, i / 5, c), { solid: true }));
    for (let j = 0; j < 5; j++) for (const sg of j === 4 ? [0] : [-1, 1]) { // (a leaf: a folded diamond)
      const k = [0.4, 0.58, 0.74, 0.88, 0.97][j], w = [0.095, 0.105, 0.09, 0.068, 0.085][j]; cv.getPoint(k, p); cv.getTangent(k, t);
      const d = up.copy(t).multiplyScalar(sg ? 0.75 : 1).addScaledVector(side, sg).normalize().clone(), n = V().crossVectors(d, sg ? t : side).normalize(), q = V().crossVectors(d, n).normalize();
      const pts = [p.clone(), p.clone().addScaledVector(d, w * 0.42).addScaledVector(q, w * 0.31).addScaledVector(out, 0.012), p.clone().addScaledVector(d, w * 0.55).addScaledVector(out, -0.004), p.clone().addScaledVector(d, w * 0.42).addScaledVector(q, -w * 0.31).addScaledVector(out, 0.012), p.clone().addScaledVector(d, w * 1.25).addScaledVector(out, 0.015)];
      const g = new THREE.BufferGeometry(), I = [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.flatMap((x) => [x.x, x.y, x.z])), 3));
      const cc = pts.flatMap((x, i) => { ramp(cols, 0.35 + 0.13 * j + (i === 4 ? 0.2 : i === 0 ? -0.2 : 0), _c); return [_c.r, _c.g, _c.b]; });
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cc), 3)); g.setIndex(I); g.computeVertexNormals(); L.push(g);
    }
  }
  return mergeGeometries(L);
}

export const FOODS_A = {
  tomato() { // (0.94, the bar for the others) soft lobes, a dimple for the stalk, blush round it, a curled leafy star
    const g = new THREE.Group();
    g.add(part(once(geo, 'tomato', () => {
      const s = new THREE.SphereGeometry(0.42, 30, 18), p = s.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), h = y / 0.42;
        const lobe = 1 + 0.028 * Math.cos(a * 5) * Math.min(1, r / 0.2) * (0.55 + 0.45 * h);
        p.setXYZ(i, x * lobe, y * 0.86 - 0.085 * Math.exp(-((r / 0.13) ** 2)) * Math.sign(h) * (h > 0 ? 1 : 0.35), z * lobe);
      }
      s.computeVertexNormals();
      return paintBy(s, (x, y, z, nx, ny, nz, c) => {
        const r = Math.hypot(x, z), h = y / 0.36, crease = 0.5 + 0.5 * Math.cos(Math.atan2(z, x) * 5);
        ramp(['#a80f1c', '#d81a1a', '#ee2a1c'], h * 0.5 + 0.5, c);
        if (h > 0.4) c.lerp(_c.set('#ff7a2a'), 0.55 * Math.max(0, 1 - r / 0.24)); // paler round the stalk
        c.multiplyScalar(0.93 + 0.07 * crease);
      });
    }), 'wet'));
    g.add(part(once(geo, 'tomatoLeaf', () => {
      const L = [];
      for (let k = 0; k < 6; k++) { // six curled leaves
        const s = new THREE.PlaneGeometry(1, 1, 2, 5).toNonIndexed(), p = s.attributes.position, len = 0.27 + 0.04 * ((k * 7) % 3 - 1);
        for (let i = 0; i < p.count; i++) {
          const u = p.getY(i) + 0.5, side = p.getX(i) * 2, w = 0.062 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.2)) * (1 - u * 0.25);
          p.setXYZ(i, side * w, 0.025 + 0.05 * Math.sin(u * 2.6) - 0.1 * u * u + Math.abs(side) * 0.012, 0.02 + u * len);
        }
        s.rotateY((k / 6) * Math.PI * 2 + 0.2 * Math.sin(k * 5)); L.push(s);
      }
      const st = new THREE.CylinderGeometry(0.02, 0.034, 0.13, 7, 2).toNonIndexed(), sp = st.attributes.position;
      for (let i = 0; i < sp.count; i++) sp.setX(i, sp.getX(i) + 0.03 * Math.max(0, sp.getY(i) / 0.065) ** 2);
      st.translate(0, 0.08, 0); L.push(st);
      const m = mergeGeometries(L); m.translate(0, 0.285, 0); m.computeVertexNormals();
      return paintBy(m, (x, y, z, nx, ny, nz, c) => ramp(['#5fb03a', '#3f9434', '#2a7434'], Math.hypot(x, z) / 0.3, c));
    }), 'leaf'));
    return g;
  },
  banana() { // (0.94) five soft ridges, a squared stem with a dry cut end, a dark blossom tip, green fading to gold, a few freckles
    return part(once(geo, 'banana', () => {
      const prof = [[0, 0], [0.004, 0.05], [0.03, 0.054], [0.08, 0.04], [0.14, 0.046], [0.22, 0.092], [0.32, 0.133], [0.46, 0.15], [0.62, 0.146], [0.76, 0.124], [0.87, 0.085], [0.935, 0.05], [0.965, 0.038], [0.99, 0.034], [1, 0]];
      const five = (a) => { const q = ((a / TAU) * 5 % 1 + 1) % 1 - 0.5; return 0.9 / Math.cos(q * TAU / 5); }, four = (a) => { const q = ((a / TAU) * 4 % 1 + 1) % 1 - 0.5; return 0.9 / Math.cos(q * TAU / 4); }; // (corners at 0)
      const T = tube([[-0.57, 0.36, 0], [-0.5, 0.19, 0], [-0.3, 0.0, 0], [0, -0.09, 0], [0.31, -0.01, 0], [0.52, 0.2, 0], [0.57, 0.3, 0]], [0, 0, 1], prof, (a, u) => { const k = ease(0.1, 0.22, u); return (1 - k) * four(a) + k * five(a) * (1 + 0.02 * Math.cos(a * 5)); });
      const L = [hull(T, [0, 1, 2, 3, 4, 5, 5.5, 6, 6.35, 6.7, 7, 7.33, 7.67, 8, 8.33, 8.67, 9, 9.6, 11, 12, 13, 14], 20, (s, a, v, c) => {
        const u = s / 14, ridge = Math.max(0, Math.cos(a * 5)) ** 2;
        ramp(['#a9bd36', '#d8d234', '#fbdc2c', '#ffdd26', '#ffd61e', '#f3b81c'], (s - 3) / 8, c);
        if (s > 4 && s < 12) c.lerp(_c.set('#d98f10'), 0.5 * ridge); // a deeper line down each ridge
        if (s < 5) c.lerp(_c.set('#7fa032'), 0.5 * ease(0, 0.35, (5 - s) / 5));
        if (s < 2.5) c.lerp(_c.set('#6b4a22'), 1 - ease(1, 2.6, s)); // the cut stem
        if (s > 10.6) c.lerp(_c.set('#46301c'), ease(10.6, 12, s)); // the blossom end
      })];
      for (const [s, a, w, l] of [[6.6, 2.75, 0.013, 0.03], [7.5, 2.2, 0.011, 0.02], [8.3, 3.5, 0.014, 0.034], [7.1, 5.6, 0.012, 0.028], [8.9, 0.6, 0.012, 0.024], [6.3, 0.75, 0.01, 0.02], [9.2, 2.3, 0.009, 0.016], [7.9, 4.6, 0.01, 0.022]]) L.push(patch(T, s, a, w, l, [[1, 0.0015], [0, 0.003]], (k, c) => c.set('#a8691a'), 7));
      return mergeGeometries(L).scale(0.94, 0.94, 0.94);
    }), 'wax');
  },
  peel() { // (0.94) a star of four curling strips draped from the stem: yellow outside, cream inside, their tips turned up
    return part(once(geo, 'peel', () => {
      const L = [], P = V(), Q = V();
      for (let f = 0; f < 4; f++) {
        const a = (f / 4) * TAU + 0.16 * Math.sin(f * 3 + 1), k = 1 + 0.08 * Math.sin(f * 5), hi = 0.03 * Math.sin(f * 2.3);
        const cv = new THREE.CatmullRomCurve3([V(0.03, 0.31, 0), V(0.17 * k, 0.285 + hi, 0), V(0.34 * k, 0.17 + hi, 0.01), V(0.5 * k, 0.05, 0.02), V(0.66 * k, 0.05, 0.01 + 0.02 * Math.sin(f * 4)), V(0.78 * k, 0.14, 0), V(0.79 * k, 0.26 + hi, -0.02), V(0.68 * k, 0.32 + hi, -0.03), V(0.6 * k, 0.27 + hi, -0.03)]);
        const rows = 15, W = [0.07, 0.13, 0.178, 0.202, 0.213, 0.215, 0.21, 0.2, 0.188, 0.172, 0.152, 0.128, 0.098, 0.062, 0.014];
        const g = sheet(rows, 10, (i, c, v) => {
          const u = i / (rows - 1), under = c > 4, x = under ? (7 - c) / 2 : (c - 2) / 2; // (across: -1 .. 1; five corners on top, five beneath)
          cv.getPoint(u, P); cv.getTangent(u, Q);
          const w = W[i], sag = w * 0.42 * x * x * (1 - 0.5 * u), th = under ? 0.034 * (1 - 0.3 * Math.abs(x)) * (i === rows - 1 ? 0.3 : 1) : 0;
          v.set(P.x + Q.y * (sag + th), Math.max(under ? 0.004 : 0.02, P.y - Q.x * (sag + th)), P.z + x * w);
        }, (i, c, v, col) => {
          const u = i / (rows - 1);
          if (c > 4) { ramp(['#e9cf86', '#f6e6b4', '#fbeec4', '#f3dc9c'], u, col); if (c === 5 || c === 9) col.set('#ffdf92'); if (c === 7) col.lerp(_c.set('#d9b45e'), 0.45); return; }
          ramp(['#dfcf30', '#ffdc26', '#ffd81f', '#fbc41c', '#cf8f20'], u, col);
          if (c === 2) col.lerp(_c.set('#dc9210'), 0.55);
          if (i === rows - 1) col.set('#6b4720');
        }, { solid: true });
        const n = g.attributes.normal; // (its cut edge faces out and a little up all along: one even cream line)
        for (let i = 0; i < rows; i++) for (const [e, b, out] of [[5, 6, 1], [9, 8, -1]]) { P.fromBufferAttribute(n, i * 10 + b).multiplyScalar(0.3); P.y += 0.6; P.z += out; P.normalize(); n.setXYZ(i * 10 + e, P.x, P.y, P.z); }
        L.push(g.rotateY(-a));
      }
      // the crown it all hangs from, up to the squared stem
      const T = tube([[0, 0.23, 0], [0, 0.36, 0], [0.03, 0.47, 0.01], [0.075, 0.55, 0.02]], [0, 0, 1], [[0, 0], [0.05, 0.12], [0.2, 0.118], [0.38, 0.07], [0.6, 0.045], [0.9, 0.05], [0.99, 0.055], [1, 0]], (a, u) => 1 + 0.12 * Math.cos(a * 4) * ease(0.3, 0.6, u));
      L.push(hull(T, steps(7), 12, (s, a, v, c) => { ramp(['#ffdc26', '#f2d22a', '#c9c134', '#93a336', '#6b4a22', '#5a3d1c'], (s - 1) / 6, c); }));
      return mergeGeometries(L).scale(0.84, 0.84, 0.84);
    }), 'wax');
  },
  bananaslice() { // (0.94) a coin of banana: a yellow rim, cream flesh with faint rays, a three-part heart and its dark seeds
    return part(once(geo, 'bananaSlice', () => {
      const T = tube([[0, -0.05, 0], [0, 0.05, 0]], [0, 0, 1], [[0.03, 0], [0.03, 0.05], [0.015, 0.13], [0, 0.198], [0, 0.202], [0.02, 0.222], [0.22, 0.24], [0.78, 0.24], [0.98, 0.222], [1, 0.202], [1, 0.198], [0.985, 0.13], [0.97, 0.05], [0.97, 0]], (a) => 1 + 0.018 * Math.cos(a * 5));
      const L = [hull(T, steps(13).filter((s) => s !== 1 && s !== 12), 26, (s, a, v, c) => {
        const r = Math.hypot(v.x, v.z), k = Math.round((a / TAU) * 26);
        if (s > 3.5 && s < 9.5) { c.set(s > 5.5 && s < 7.5 ? '#ffd21e' : '#ffe04a'); return; }
        ramp(['#efcf70', '#f6e196', '#faecb4', '#f7e4a0'], r / 0.2, c);
        if (r > 0.1 && r < 0.17 && k % 2) c.lerp(_c.set('#efcf84'), 0.55);
      })];
      for (const top of [2.1, 10.9]) for (let i = 0; i < 3; i++) { // the heart: three soft lobes, two seeds in each
        const a = (i / 3) * TAU + 0.3, S = top < 5 ? 1.35 : 11.65;
        L.push(patch(T, S, a, 0.03, 0.052, [[1, 0.001], [0.55, 0.004], [0, 0.005]], (k, c) => ramp(['#d39a40', '#e6b862', '#f6dc98'], k, c), 7));
        for (const d of [-0.2, 0.2]) L.push(patch(T, S + (top < 5 ? 0.12 : -0.12), a + d, 0.008, 0.014, [[1, 0.004], [0, 0.009]], (k, c) => c.set('#5b3a1e'), 6));
      }
      return mergeGeometries(L);
    }), 'flesh');
  },
  carrot() { // (0.94) a rounded shoulder, uneven rings, feathery greens; its tip points along -z
    const g = new THREE.Group();
    g.add(part(once(geo, 'carrot', () => carrotBody(['#d95504', '#e46c06', '#e87a08', '#ea860e'], '#7a2000', '#7d7a20')), 'wax'));
    g.add(part(once(geo, 'carrotTop', () => carrotTop(['#a8cf4e', '#5fb03a', '#3f9a38', '#2a7a3a'])), 'leaf'));
    return g;
  },
  tpcarrot() { // a glowing purple carrot
    const g = new THREE.Group();
    g.add(new THREE.Mesh(once(geo, 'tpcarrot', () => carrotBody(['#8a3cf0', '#a855ff', '#bd74ff', '#d08cff'], '#5a18b8', '#f3c4ff')),
      once(mat, 'tpcarrot', () => juicy(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1, emissive: '#7a2ad6', emissiveIntensity: 0.8 }), { glow: 0.6, rim: 0.6 }))));
    g.add(new THREE.Mesh(once(geo, 'tpleaf', () => carrotTop(['#d58cff', '#f0a8ff', '#ffc4f4', '#ffe0ff'])),
      once(mat, 'tpleaf', () => juicy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: '#c060ff', emissiveIntensity: 0.55, side: THREE.DoubleSide }), { glow: 0.4, rim: 0.4 }))));
    return g;
  },
  chili() { // (0.94) a full shoulder tapering through one long bend to a flicked-up tip; a leafy cap hugging it, a curly stem
    const g = new THREE.Group();
    const T = once(geo, 'chiliT', () => tube([[0, -0.03, 0.36], [0, -0.075, 0.18], [0, -0.085, -0.04], [0, -0.02, -0.26], [0, 0.12, -0.44]], [1, 0, 0],
      [[0.03, 0], [0.012, 0.05], [0, 0.1], [0.03, 0.14], [0.1, 0.158], [0.22, 0.154], [0.36, 0.136], [0.52, 0.108], [0.68, 0.077], [0.82, 0.048], [0.93, 0.026], [0.985, 0.013], [1, 0]], (a, u) => 1 + 0.045 * Math.cos(a * 3 + 0.6 + u * 1.5) * (1 - u)));
    g.add(part(once(geo, 'chili', () => hull(T, steps(12, [4.5, 5.5]).filter((s) => s !== 1), 18, (s, a, v, c) => {
      ramp(['#ff5a1c', '#ef2412', '#e01410', '#d10f16', '#b30a1e'], s / 12, c);
      c.multiplyScalar(0.95 + 0.05 * Math.cos(a * 3 + 0.6 + s * 0.12));
    })), 'wet'));
    g.add(part(once(geo, 'chiliCap', () => {
      const N = 30, L = [];
      L.push(sheet(5, N, (i, k, v) => { // six rounded leaves over the shoulder, their points lifting off it
        const a = (k / N) * TAU, lobe = 0.5 + 0.5 * Math.cos(a * 6 + 0.4 * Math.sin(a * 2)), reach = 2.6 + 1.9 * lobe ** 1.4 + 0.25 * Math.sin(a * 2 + 1), t = [0.02, 0.35, 0.62, 0.84, 1][i];
        T.at(reach * t, a, v, 0.02 - 0.008 * t + 0.02 * lobe * Math.max(0, t - 0.7) / 0.3);
      }, (i, k, v, c) => { const lobe = 0.5 + 0.5 * Math.cos((k / N) * TAU * 6); ramp(['#7fbf3e', '#56a838', '#3f9434', '#2f8436'], i / 4, c); c.lerp(_c.set('#9ad052'), 0.35 * lobe ** 4 * (i > 0 ? 1 : 0)); }, { cap0: true, flip: true }));
      L.push(hull(tube([[0, -0.03, 0.33], [0, -0.01, 0.42], [0, 0.05, 0.49], [0, 0.14, 0.5], [0, 0.19, 0.45], [0, 0.17, 0.4]], [1, 0, 0], [[0, 0], [0.02, 0.05], [0.16, 0.036], [0.34, 0.027], [0.52, 0.025], [0.7, 0.026], [0.86, 0.03], [0.97, 0.036], [1, 0]]), steps(8, [3.5, 4.5, 5.5]), 7, (s, a, v, c) => ramp(['#4c9c36', '#6ab23c', '#86c046', '#a9c960', '#b9a668'], s / 8, c)));
      return mergeGeometries(L);
    }), 'leaf'));
    return g;
  },
  cookie() { // (0.94) baked: a dome with a cracked golden top, a dark crisp rim, chocolate chips of three sizes sunk into it
    const g = new THREE.Group();
    const top = (x, z) => { // how high the top is here
      const r = Math.hypot(x, z) / 0.45;
      return 0.02 + 0.072 * (1 - r ** 3 * 0.7) + 0.013 * Math.sin(x * 21 + 1) * Math.cos(z * 19 + 0.6) * (1 - r * r * 0.6);
    };
    const edge = (a) => 1 + 0.02 * Math.sin(a * 3 + 1) + 0.022 * Math.sin(a * 8 + 2) + 0.012 * Math.sin(a * 5);
    const N = 30, R = [[0, 1], [0.16, 1], [0.24, 1], [0.31, 1], [0.37, 1], [0.412, 1], [0.438, 0.55], [0.445, -0.1], [0.43, -0.75], [0.38, -1], [0.2, -1], [0, -1]]; // [how far out, 1 the top .. -1 the underside]
    const corner = (i, k, v) => { const a = (k / N) * TAU, r = R[i][0] * (R[i][0] > 0.12 ? edge(a) : 1), x = Math.cos(a) * r, z = Math.sin(a) * r; return v.set(x, top(x, z), z); };
    const lay = (x, z) => { // the same, of the flat facets it is drawn with (what lies on it neither sinks nor floats)
      const a = ((Math.atan2(z, x) / TAU + 1) % 1) * N, k = Math.floor(a), f = a - k, e = edge((a / N) * TAU), r = Math.hypot(x, z); let i = 0;
      const at = (j) => R[j][0] * (R[j][0] > 0.12 ? e : 1); while (i < 4 && at(i + 1) < r) i++;
      const g = (r - at(i)) / (at(i + 1) - at(i)), h = (j) => corner(j, k, _p).y * (1 - f) + corner(j, k + 1, _p).y * f;
      return h(i) * (1 - g) + h(i + 1) * g;
    };
    const dough = (x, z, c) => { const r = Math.hypot(x, z) / 0.45; ramp(['#e6b87a', '#e2ae6a', '#d79a50', '#b97434', '#7e4319'], r ** 1.7, c); return c.multiplyScalar(1 + 0.1 * Math.sin(x * 21 + 1) * Math.cos(z * 19 + 0.6)); };
    const CHIPS = [[0.02, -0.03, 0.062], [0.2, 0.07, 0.07], [-0.16, 0.13, 0.066], [-0.2, -0.1, 0.05], [0.09, -0.22, 0.066], [0.05, 0.25, 0.05], [0.31, -0.1, 0.05], [-0.32, 0.04, 0.056], [-0.09, -0.32, 0.05], [0.25, 0.25, 0.04], [-0.17, 0.31, 0.04], [0.16, -0.06, 0.034], [-0.05, 0.12, 0.034]];
    g.add(part(once(geo, 'cookie', () => {
      const L = [sheet(R.length, N, (i, k, v) => {
        const h = R[i][1], t = corner(i, k, v).y; if (h < 1) v.y = h > 0 ? -0.07 + (t + 0.07) * (0.5 + 0.5 * h) : 0.07 * h - 0.02 * (1 + h);
      }, (i, k, v, c) => { if (R[i][1] === 1) dough(v.x, v.z, c); else if (R[i][1] > -1) ramp(['#b87236', '#a05a26', '#8a4a1c'], (R[i][1] + 1) / 1.7, c); else { ramp(['#ffdca4', '#f8c884', '#cf8c48'], R[i][0] / 0.38, c); } }, { cap0: true, cap1: true })];
      // cracks: a few short ones, brown inside, pale where the dough has lifted
      for (const pts of [[[-0.29, -0.2], [-0.23, -0.02], [-0.11, 0.03], [-0.02, 0.09]], [[0.37, 0.05], [0.29, 0.02], [0.22, -0.06], [0.2, -0.17]], [[-0.3, 0.2], [-0.24, 0.23], [-0.11, 0.22], [-0.04, 0.32]]]) {
        const cv = new THREE.CatmullRomCurve3(pts.map(([x, z]) => V(x, 0, z))), n = 7, p = V(), t = V();
        L.push(sheet(n + 1, 4, (i, k, v) => { const u = i / n; cv.getPoint(u, p); cv.getTangent(u, t); const w = [-1, -0.5, 0.5, 1][k] * 0.03 * Math.sin(Math.PI * (0.06 + 0.88 * u)) * (1 + 0.2 * Math.sin(i * 2.1)); v.set(p.x - t.z * w, 0, p.z + t.x * w); v.y = lay(v.x, v.z) + (k % 3 ? 0.006 : 0.004); }, (i, k, v, c) => { dough(v.x, v.z, c); if (k % 3) c.set('#7a3d14'); else c.lerp(_c.set('#f6dcaa'), 0.6); }, { round: false }));
      }
      for (const [x, z, r] of CHIPS) if (r > 0.045) L.push(sheet(2, 7, (i, k, v) => { const a = -(k / 7) * TAU + 0.4, q = r * (i ? 0.85 : 1.45); v.set(x + Math.cos(a) * q, 0, z + Math.sin(a) * q); v.y = lay(v.x, v.z) + (i ? 0.007 : 0.0015); }, (i, k, v, c) => { dough(v.x, v.z, c); if (i) c.lerp(_c.set('#8a4a1a'), 0.75); })); // a baked dip round each big chip
      for (const [x, z, r] of [[-0.04, 0.27, 0.07], [0.28, 0.02, 0.055], [-0.02, -0.16, 0.05], [-0.31, -0.08, 0.06]]) L.push(sheet(2, 7, (i, k, v) => { const a = (k / 7) * TAU, q = i ? 0 : r * (1 + 0.2 * Math.sin(k * 2)); v.set(x + Math.cos(a) * q, i ? -0.092 : -0.0905, z + Math.sin(a) * q); }, (i, k, v, c) => c.set(i ? '#b8743a' : '#e2a45e'), { cap1: true })); // darker spots on its underside
      for (const [x, z, r] of [[0.12, 0.13, 0.017], [-0.34, -0.15, 0.02], [0.3, 0.1, 0.018], [-0.13, -0.21, 0.018], [0.22, -0.23, 0.016]]) { const o = new THREE.OctahedronGeometry(r); o.deleteAttribute('uv'); o.rotateX(x * 9).rotateY(z * 9).translate(x, lay(x, z) + r * 0.35, z); o.computeVertexNormals(); const i = Array.from({ length: 24 }, (_, j) => j); o.setIndex(i); L.push(paintBy(o, (X, Y, Z, nx, ny, nz, c) => c.set('#f0c070'))); }
      return mergeGeometries(L);
    }), 'crust'));
    const under = [[0.05, -0.04, 0.058], [-0.2, 0.12, 0.064], [0.2, 0.16, 0.054], [-0.13, -0.22, 0.056], [0.24, -0.16, 0.06]]; // (its underside, seen in a Titan's hand: chips baked in flat)
    g.add(part(once(geo, 'chip', () => mergeGeometries([...under.map(([x, z, r], j) => sheet(3, 7, (i, k, v) => { const a = (k / 7) * TAU + j, q = r * [1, 0.7, 0][i]; v.set(x + Math.cos(a) * q * (1 + 0.12 * Math.sin(j * 2)), -0.089 - r * [0, 0.2, 0.26][i], z + Math.sin(a) * q); }, (i, k, v, c) => ramp(['#5a2c14', '#7a4020', '#925230'], i / 2, c), { cap1: true })), ...CHIPS.map(([x, z, r], j) => sheet(r > 0.045 ? 4 : 3, 7, (i, k, v) => { // a squat drop with a soft point
      if (r <= 0.045 && i) i++;
      const a = -(k / 7) * TAU + j, q = r * [1, 0.86, 0.42, 0][i], lean = r * 0.18 * i;
      v.set(x + Math.cos(a) * q * (1 + 0.1 * Math.sin(j * 2)) + Math.cos(j * 2.1) * lean, top(x, z) + r * [-0.35, 0.42, 0.78, 0.92][i], z + Math.sin(a) * q + Math.sin(j * 2.1) * lean);
    }, (i, k, v, c) => ramp(['#3a1c10', '#54290f', '#6f3a1a'], i / 3, c), { cap1: true }))])), 'wax'));
    return g;
  },
  cucumber() { // (0.94) dark glossy ridges, pale streaks running up from a paler tip, small bumps, a leafy stalk (-z) and a yellow flower (+z)
    return part(once(geo, 'cuke4', () => {
      const Z = 1.24, prof = [[0, 0], [0.004, 0.045], [0.022, 0.095], [0.06, 0.142], [0.13, 0.172], [0.25, 0.188], [0.42, 0.195], [0.58, 0.195], [0.75, 0.188], [0.87, 0.172], [0.94, 0.142], [0.978, 0.097], [0.996, 0.046], [1, 0]];
      const T = tube([[0, -0.055, -0.62], [0, 0.02, -0.3], [0, 0.05, 0], [0, 0.02, 0.3], [0, -0.055, 0.62]], [1, 0, 0], prof, (a, u) => 1 + 0.03 * Math.cos(a * 8) * ease(0, 0.12, u) * ease(1, 0.9, u));
      const skin = (s, a, v, c) => {
        const u = v.z / Z + 0.5, valley = 0.5 - 0.5 * Math.cos(a * 8 + 0.35);
        ramp(['#2c8a34', '#1f7a30', '#1d7430', '#2c8c34', '#6cb648', '#c3dc84'], u, c);
        c.lerp(_c.set('#a5d660'), valley ** 2 * (0.25 + 0.55 * ease(0.25, 0.95, u))); // the streaks, in the dips between ridges
      }, L = [hull(T, steps(13), 24, skin)], P = V();
      for (const [s, a, r] of [[4.0, 0.1, 1], [4.6, 1.0, 1.1], [5.4, 2.05, 1], [6.3, 0, 1.15], [7.3, 1.1, 1], [8.3, 2.15, 0.9], [4.2, 3.2, 1.1], [5.8, 3.1, 0.9], [6.8, 4.2, 1.1], [7.8, 5.2, 1], [5.1, 5.25, 1.1], [9.1, 0.05, 0.9], [8.8, 4.15, 0.9]]) L.push(patch(T, s, a, 0.02 * r, 0.026 * r, [[1, -0.002], [0.55, 0.009 * r], [0, 0.013 * r]], (k, c) => { skin(s, a, T.at(s, a, P), c); if (k < 1) c.lerp(_c.set('#b4dc74'), 0.55 - 0.3 * k); }, 6));
      const leaf = (s, a, v, c) => ramp(['#3f9434', '#62ac3c', '#86c04a', '#b8c878'], s / 6, c);
      L.push(stalk([[0, -0.05, -0.59], [0, -0.07, -0.65], [0.01, -0.068, -0.68], [0.025, -0.05, -0.715]], [1, 0, 0], [[0, 0], [0.02, 0.06], [0.3, 0.04], [0.65, 0.032], [0.9, 0.038], [0.98, 0.04], [1, 0]], 8, leaf));
      L.push(sheet(3, 20, (i, k, v) => { const a = (k / 20) * TAU, q = 0.5 + 0.5 * Math.cos(a * 5); T.at([0.4, 1.5, 2 + 1.7 * q][i], a, v, [0.018, 0.02, 0.008 + 0.018 * q][i]); }, (i, k, v, c) => ramp(['#a6d458', '#7fc046', '#5aa83c'], i / 2, c), { cap0: true, flip: true })); // the calyx
      for (let f = 0; f < 5; f++) { // the flower: five petals, seen from both sides
        const a = (f / 5) * TAU + 0.3;
        for (const back of [0, 1]) L.push(sheet(4, 3, (i, k, v) => { const x = (back ? 1 - k : k - 1) * [0.02, 0.054, 0.05, 0.012][i], r = [0.012, 0.062, 0.108, 0.14][i]; v.set(Math.cos(a) * r - Math.sin(a) * x, -0.055 + Math.sin(a) * r + Math.cos(a) * x, 0.628 + [0, 0.03, 0.032, 0.012][i] + Math.abs(x) * 0.25 - back * 0.002); }, (i, k, v, c) => ramp(['#f5a414', '#ffd020', '#ffe03a', '#ffe85a'], i / 3, c), { round: false }));
      }
      const eye = tube([[0, -0.055, 0.62], [0, -0.055, 0.672]], [1, 0, 0], [[0, 0], [0.05, 0.026], [0.6, 0.03], [0.95, 0.018], [1, 0]]);
      L.push(hull(eye, steps(4), 7, (s, a, v, c) => c.set('#e88a12')));
      return mergeGeometries(L);
    }), 'wax');
  },
  cukeslice() { // (0.94) a coin of cucumber: dark striped rind, a pale ring, wet green flesh and a wheel of seeds
    return part(once(geo, 'cukeSlice', () => {
      const T = tube([[0, -0.035, 0], [0, 0.035, 0]], [0, 0, 1], [[0.06, 0], [0.05, 0.05], [0.03, 0.11], [0, 0.158], [0, 0.178], [0, 0.182], [0.06, 0.192], [0.25, 0.2], [0.75, 0.2], [0.94, 0.192], [1, 0.182], [1, 0.178], [1, 0.158], [0.97, 0.11], [0.95, 0.05], [0.94, 0]]);
      const L = [hull(T, steps(15).filter((s) => s !== 1 && s !== 14), 26, (s, a, v, c) => {
        const k = Math.round((a / TAU) * 26), m = Math.min(s, 15 - s);
        if (m > 4.5) { c.set(k % 4 === 1 ? '#5aa83e' : '#20732e'); if (m < 5.5) c.lerp(_c.set('#7dbb44'), 0.35); return; }
        ramp(['#dff0b0', '#c9e694', '#b2dc78', '#d6ecA0', '#a9d468'], m / 4, c);
      })];
      for (const side of [0, 1]) for (let i = 0; i < 9; i++) { // seeds, each in its own wet pocket
        const a = ((i + (side ? 0.5 : 0)) / 9) * TAU, S = (q) => (side ? 15 - q : q);
        L.push(patch(T, S(1.75), a, 0.026, 0.042, [[1, 0.0006], [0, 0.0012]], (k, c) => c.set(k ? '#b6de80' : '#93c95a'), 5));
        L.push(patch(T, S(1.75), a, 0.012, 0.027, [[1, 0.002], [0, 0.008]], (k, c) => c.set(k ? '#c4d084' : '#ecf2bc'), 6));
      }
      return mergeGeometries(L);
    }), 'flesh');
  },
};
