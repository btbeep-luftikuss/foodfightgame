// Heads (1.3): every Titan has a whole head made of food (or a helmet), a bold face cut into it and light inside.
//
// Three ways to make one, each drawing it and giving back { F, S }:
//  F(x, y, off): the point of its front x to the side and y up from its middle, off out from it (where the face goes);
//  S(a, y, off): the point of its skin at the angle a round it (0: the front) and the height y.
// Then carve(): a shape cut into the front, a rim of flesh ('cut') round the light ('hole').
import * as THREE from 'three';
import { BI } from './human.js';
import { M, H, V, hv, sstep, lerp, TAU, HALF, starShape, heartShape, shapeOf } from './wardrobe.js';
import { around, fade, bow, spark, sprinkle, candle, leafy } from './trims.js';

const { cos, sin, abs, PI, sign, pow, max, min } = Math;
const spow = (v, e) => sign(v) * pow(abs(v), e);

// ---------------------------------------------------------------- three ways to make a head
// turned: [[radius, height], ...] from the bottom up, smoothed. wob(a, y): how much wider there; bump(i, j): how far out a
// point of its net is (kernels, pleats, scales).
function turned(K, prof, o, { sx = 1, sz = 1, z = 0, wob = null, bump = null, R = 0, n = 0, m = 0 } = {}) {
  const c = new THREE.CatmullRomCurve3(prof.map(([r, y]) => V(r, y, 0)), false, 'centripetal'), L = 100, T = Array.from({ length: L + 1 }, (_, i) => { const p = c.getPointAt(i / L), t = c.getTangentAt(i / L); return [max(0, p.x), p.y, t.y, -t.x]; });
  const big = max(...T.map((t) => t[0])), at = (u, a, off, p) => { const f = min(1, max(0, u)) * L, i = min(L - 1, f | 0), k = f - i, A = T[i], B = T[i + 1], r = (lerp(A[0], B[0], k) + lerp(A[2], B[2], k) * off) * (wob ? wob(a, lerp(A[1], B[1], k)) : 1); return p.set(sin(a) * r * sx, 1.745 + lerp(A[1], B[1], k) + lerp(A[3], B[3], k) * off, 0.012 + z + cos(a) * r * sz); };
  const uOf = (y) => { let best = 0, r = -1; for (let i = 0; i < L; i++) { const a = T[i][1], b = T[i + 1][1]; if ((a - y) * (b - y) <= 0 && T[i][0] > r) { r = T[i][0]; best = (i + (b === a ? 0 : (y - a) / (b - a))) / L; } } return r < 0 ? (y > 0 ? 1 : 0) : best; };
  const N = n || (K.hi ? 20 : 8), W = m || (K.hi ? 40 : 16), pt = (u, a, off = 0) => at(u, a, off, V());
  K._rings(N, W, (i, j, p) => at(lerp(0.02, 0.98, i / (N - 1)), (j / W) * TAU, bump ? bump(i, j) : 0, p), o, 'head', { top: pt(0, 0), bottom: pt(1, 0) });
  const S = (a, y, off = 0, p = V()) => at(uOf(y), a, off, p);
  return { S, F: (x, y, off = 0, p = V()) => at(uOf(y), x / (R || big * sx), off, p) };
}
// lump: a rounded block, r: [x, y, z]; pw 2: a ball .. 6: a box with round corners. wob(x, y, z): bumps, by the point on a unit ball
function lump(K, [rx, ry, rz], o, { pw = 2, y: y0 = 0, z: z0 = 0, wob = null, n = 0, m = 0 } = {}) {
  const e = 2 / pw, N = n || (K.hi ? 18 : 8), W = m || (K.hi ? 32 : 14);
  const put = (x, y, z, off, p) => { const k = wob ? wob(x, y, z) : 1; p.set(spow(x, pw - 1) / rx, spow(y, pw - 1) / ry, spow(z, pw - 1) / rz).normalize(); return p.set(p.x * off + x * rx * k, 1.745 + y0 + p.y * off + y * ry * k, 0.012 + z0 + p.z * off + z * rz * k); };
  const pt = (b, a, p = V()) => put(spow(sin(b), e) * spow(sin(a), e), spow(cos(b), e), spow(sin(b), e) * spow(cos(a), e), 0, p);
  K._rings(N, W, (i, j, p) => pt(lerp(0.12, PI - 0.12, i / (N - 1)), (j / W) * TAU, p), o, 'head', { top: pt(0, 0), bottom: pt(PI, 0) });
  const S = (a, y, off = 0, p = V()) => { const Y = max(-0.999, min(0.999, (y - y0) / ry)), k = pow(1 - pow(abs(Y), pw), 1 / pw); return put(k * spow(sin(a), e), Y, k * spow(cos(a), e), off, p); };
  return { S, F: (x, y, off = 0, p = V()) => { let X = x / rx, Y = (y - y0) / ry, q = pow(abs(X), pw) + pow(abs(Y), pw); if (q > 0.96) { const k = pow(0.96 / q, 1 / pw); X *= k; Y *= k; q = 0.96; } return put(X, Y, pow(1 - q, 1 / pw), off, p); } };
}
// pillow: a flat food facing you: rim(t): how far out its edge is (t from +x towards +y), d: half as thick as it is
function pillow(K, rim, d, o, { pw = 3.4, y: y0 = 0, z: z0 = 0, n = 0, m = 0 } = {}) {
  const e = 2 / pw, N = n || (K.hi ? 17 : 8), W = m || (K.hi ? 44 : 18);
  K._rings(N, W, (i, j, p) => { const f = lerp(0.04, PI - 0.04, i / (N - 1)), t = (j / W) * TAU, r = rim(t) * pow(sin(f), e); return p.copy(hv(cos(t) * r, y0 + sin(t) * r, z0 + spow(cos(f), e) * d)); }, o, 'head', { top: hv(0, y0, z0 + d), bottom: hv(0, y0, z0 - d) });
  const Z = (x, y) => { const q = Math.hypot(x, y) / rim(Math.atan2(y, x)); return pow(max(0, 1 - pow(min(1, q), pw)), 1 / pw) * d; };
  const wide = (y) => { let a = 0, b = 0.4; for (let i = 0; i < 18; i++) { const x = (a + b) / 2; if (Math.hypot(x, y) < rim(Math.atan2(y, x))) a = x; else b = x; } return a; };
  return { F: (x, y, off = 0, p = V()) => p.copy(hv(x, y, z0 + Z(x, y - y0) + off)), S: (a, y, off = 0, p = V()) => { const X = wide(y - y0), x = X * sin(a); return p.copy(hv(x + off * sin(a), y, z0 + sign(cos(a)) * Z(x, y - y0) + off * cos(a))); } };
}
// an outline with straight sides and round corners: [[the way a side faces, how far out it is], ...]; k: how sharp the corners
const sides = (list, k = 8) => (t) => { let s = 0; for (const [f, d] of list) s += pow(max(0, cos(t - f)) / d, k); return pow(s, -1 / k); };
// a ring of dough facing you
function hoop(K, R, r, o, { y = 0, z = 0, squash = 1 } = {}) {
  const N = K.hi ? 18 : 9, W = K.hi ? 40 : 16, at = (b, t, off, p) => { const q = R + cos(b) * (r + off); return p.copy(hv(cos(t) * q, y + sin(t) * q, z + sin(b) * (r + off) * squash)); };
  K.later(() => {
  const base = K.n, i0 = K.I.length, A = K._a(o, 'head'), p = V();
  for (let i = 0; i < N; i++) for (let j = 0; j < W; j++) { at((i / N) * TAU, (j / W) * TAU, 0, p); K.vert(p.x, p.y, p.z, A(p)); }
  for (let i = 0; i < N; i++) for (let j = 0; j < W; j++) { const a = base + i * W + j, b = base + ((i + 1) % N) * W + j, c = base + i * W + ((j + 1) % W), d = base + ((i + 1) % N) * W + ((j + 1) % W); K.I.push(a, c, b, c, d, b); }
  K.smooth(i0);
  });
  return { at: (b, t, off = 0, q = V()) => at(b, t, off, q), F: (x, yy, off = 0, q = V()) => { const h = Math.hypot(x, yy - y), k = max(-0.97, min(0.97, (h - R) / r)); return at(Math.acos(k), Math.atan2(yy - y, x), off, q); } };
}

// ---------------------------------------------------------------- what goes on it
// a band round it, from the height y0 up to y1 (numbers, or by the angle), off out from the skin
const wrap = (K, ...a) => K.later(() => wrapNow(K, ...a));
function wrapNow(K, S, y0, y1, off, o, { th = 0.02, n = 0, m = 0, a0 = -PI, a1 = PI } = {}) {
  const f = (v) => (typeof v === 'function' ? v : () => v), Y0 = f(y0), Y1 = f(y1), O = f(off), full = a1 - a0 > TAU - 1e-3, N = n || (K.hi ? 5 : 2), W = m || Math.round(((K.hi ? 40 : 16) * (a1 - a0)) / TAU), rows = [[0, -th], [0.03, 0]], i0 = K.I.length, base = K.n, A = K._a(o, 'head'), p = V(), C = full ? W : W + 1;
  for (let i = 1; i < N; i++) rows.push([i / N, 0]); rows.push([0.97, 0], [1, -th]);
  for (const [t, d] of rows) for (let j = 0; j < C; j++) { const a = lerp(a0, a1, j / W), edge = full ? 0 : min(j, W - j) === 0 ? -th : 0; S(a, lerp(Y0(a), Y1(a), t), O(a) + min(d, edge), p); K.vert(p.x, p.y, p.z, A(p)); }
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < W; j++) { const j1 = (j + 1) % C, q = [base + i * C + j, base + (i + 1) * C + j, base + i * C + j1, base + (i + 1) * C + j1]; K.I.push(q[0], q[2], q[1], q[2], q[3], q[1]); }
  K.finish(base, i0, V(0, 1.745 + (Y0(0) + Y1(0)) / 2, 0.012));
}
const area = (q) => q.reduce((s, [x, y], i) => { const [X, Y] = q[(i + 1) % q.length]; return s + x * Y - X * y; }, 0);
// an outline, d further out all round
const grow = (q, d) => { const s = area(q) > 0 ? 1 : -1, n = q.length; return q.map(([x, y], i) => { const [ax, ay] = q[(i + n - 1) % n], [bx, by] = q[(i + 1) % n], l1 = Math.hypot(x - ax, y - ay) || 1, l2 = Math.hypot(bx - x, by - y) || 1, n1 = [(y - ay) / l1, -(x - ax) / l1], n2 = [(by - y) / l2, -(bx - x) / l2]; let mx = n1[0] + n2[0], my = n1[1] + n2[1]; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; const k = min(1.7, 1 / max(0.3, mx * n1[0] + my * n1[1])); return [x + s * mx * d * k, y + s * my * d * k]; }); };
// a flat shape laid on the front: cut into small triangles, so it follows the curve
const patch = (K, ...a) => K.later(() => patchNow(K, ...a));
function patchNow(K, F, q, c, off, bone = 'head') {
  const g = new THREE.ShapeGeometry(shapeOf(q)), P = g.attributes.position, I = g.index.array, far = K.hi ? 0.034 : 0.06, todo = [], out = []; for (let i = 0; i < I.length; i += 3) todo.push([I[i], I[i + 1], I[i + 2]].map((k) => [P.getX(k), P.getY(k)]));
  while (todo.length) { const t = todo.pop(); let e = -1, l = far; for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > l) { l = d; e = i; } } if (e < 0) { out.push(...t); continue; } const a = t[e], b = t[(e + 1) % 3], z = t[(e + 2) % 3], h = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; todo.push([a, h, z], [h, b, z]); }
  g.dispose(); const r = new THREE.BufferGeometry(), pos = new Float32Array(out.length * 3), nor = new Float32Array(out.length * 3), p = V(), a = V(), b = V();
  out.forEach(([x, y], i) => { F(x, y, off, p); F(x + 0.004, y, off, a).sub(F(x - 0.004, y, off, b)); const ax = a.clone(); F(x, y + 0.004, off, a).sub(F(x, y - 0.004, off, b)); ax.cross(a).normalize(); pos.set([p.x, p.y, p.z], i * 3); nor.set([ax.x, ax.y, ax.z], i * 3); });
  r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); K.geo(r, new THREE.Matrix4(), c, bone);
}
const carve = (K, F, q, { rim = 0.0105, off = 0.005, bone = 'head', hole = 'hole', cut = 'cut' } = {}) => { patch(K, F, grow(q, rim), cut, off, bone); patch(K, F, q, hole, off + 0.005, bone); };
const flip = (q) => q.map(([x, y]) => [-x, y]);
// two eyes (or one: only 1 or -1), on the bone that shuts them; pupil: a shape left dark in the middle of each
const eyes = (K, F, q, { only = 0, pupil = null, ...o } = {}) => { K.eyeY = q.reduce((s, p) => s + p[1], 0) / q.length; for (const s of [1, -1]) if (!only || only === s) { const r = s > 0 ? q : flip(q); carve(K, F, r, { ...o, bone: 'lids' }); if (pupil) patch(K, F, s > 0 ? pupil : flip(pupil), 'cut', (o.off ?? 0.005) + 0.009, 'lids'); } };

// ---------------------------------------------------------------- eyes and mouths to cut
const oval = (x, y, w, h, n = 18) => Array.from({ length: n }, (_, i) => [x + cos((i / n) * TAU) * w, y + sin((i / n) * TAU) * h]);
// an oval with its top cut off by a straight lid; tilt above 0: keen, below 0: gentle. low: the same from below (a cheek)
const lidded = (x, y, w, h, { lid = 0.4, tilt = 0.4, low = -2 } = {}) => oval(x, y, w, h, 26).map(([X, Y]) => [X, max(y + low * h, min(Y, y + lid * h + tilt * (X - x)))]);
const happy = (x, y, w, h, t, n = 10) => [...Array.from({ length: n + 1 }, (_, i) => { const a = PI - (i / n) * PI; return [x + cos(a) * w, y + sin(a) * h]; }), ...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * PI; return [x + cos(a) * (w - t), y - t * 0.35 + sin(a) * (h - t * 0.8)]; })];
const place = (shape, x, y, turn = 0) => shape.getPoints(1).map((p) => [x + p.x * cos(turn) - p.y * sin(turn), y + p.x * sin(turn) + p.y * cos(turn)]);
// a grin: w half as wide, h deep, up: how far its corners are up; teeth from above and below: [from x, to x, how long, a fang?]
const grin = (y, w, h, { up = 0.035, top = [], low = [], lop = 0, n = 14, full = 0.6 } = {}) => {
  const U = (x) => y + up * (x / w) ** 2 + lop * x, L = (x) => U(x) - h * pow(max(0, 1 - (x / w) ** 2), full);
  const walk = (E, teeth, s) => { const q = []; for (let i = 0; i <= n; i++) { const x = -w + (2 * w * i) / n; if (!teeth.some(([a, b]) => x > a - 0.004 && x < b + 0.004)) q.push([x, E(x), x]); } for (const [a, b, d, fang] of teeth) { q.push([a, E(a), a]); if (fang) q.push([(a + b) / 2, E((a + b) / 2) + s * d, (a + b) / 2]); else q.push([a + 0.001, E(a) + s * d, a + 1e-4], [b - 0.001, E(b) + s * d, b - 1e-4]); q.push([b, E(b), b]); } return q.sort((p, r) => p[2] - r[2]).map(([x, Y]) => [x, Y]); };
  const a = walk(U, top, -1), b = walk(L, low, 1).reverse(); return [...a, ...b.slice(1, -1)];
};
// (1.3.1) for a face of one's own: a line along f(x), t thick; a box with round corners; a moon; brows; lashes; what it looks at
const band = (f, x0, x1, t, n = 14) => { const P = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, x = lerp(x0, x1, u); return [x, f(x), t * (0.35 + 0.65 * pow(sin(PI * u), 0.4))]; }); return [...P.map(([x, y, w]) => [x, y + w]), ...P.reverse().map(([x, y, w]) => [x, y - w])]; };
const box = (x, y, w, h, r = 0.012) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([a, b], q) => [0, 0.5, 1].map((t) => [x + a * (w - r) + cos((q + t) * HALF) * r, y + b * (h - r) + sin((q + t) * HALF) * r]));
const moon = (x, y, r, turn = 0, k = 0.5, A = 2.25, n = 14) => { const tx = cos(A) * r, ty = sin(A) * r, c = -k * r, R = Math.hypot(tx - c, ty), B = Math.atan2(ty, tx - c), q = []; for (let i = 0; i <= n; i++) { const a = lerp(-A, A, i / n); q.push([cos(a) * r, sin(a) * r]); } for (let i = 1; i < n; i++) { const a = lerp(B, -B, i / n); q.push([c + cos(a) * R, sin(a) * R]); } return q.map(([u, v]) => [x + u * cos(turn) - v * sin(turn), y + u * sin(turn) + v * cos(turn)]); };
const brow = (K, F, pts, r, c = 'cut', off = 0.008) => K.tube(pts.map(([x, y]) => F(x, y, off)), (t) => r * (0.55 + 0.45 * sin(PI * t)), c, 'head', { n: K.hi ? 8 : 4, m: K.hi ? 7 : 4 });
const brows = (K, F, pts, r, c, off) => { brow(K, F, pts, r, c, off); brow(K, F, flip(pts), r, c, off); };
const lashes = (K, F, list, off = 0.007, c = 'cut') => { for (const s of [1, -1]) for (const [x, y, X, Y, w = 0.0075] of list) { const l = Math.hypot(X - x, Y - y), a = (-(Y - y) / l) * w, b = ((X - x) / l) * w, q = [[x + a, y + b], [x - a, y - b], [X, Y]]; patch(K, F, s > 0 ? q : flip(q), c, off, 'lids'); } };
const look = (K, F, x, y, w, h = w, off = 0.014, c = 'cut') => patch(K, F, oval(x, y, w, h, 14), c, off, 'lids');
// round things stuck on the front (seeds, cheeks, chips): [x, y, size, ...]
const stick = (K, F, x, y, r, c, off = 0, e = 1) => K.ball(new THREE.Matrix4().setPosition(F(x, y, off)), r, c, 'head', { e });
const drips = (y, d, n, k = 0) => (a) => y - d * pow(0.5 + 0.5 * sin(a * n + k + 0.7 * sin(a * 2 + k)), 1.5); // a dripping edge
// warm light, and light of another colour
const LIGHT = ['#ffd02a', 0.6, 0, '#ff9a10'], EMBER = ['#ffa02a', 0.6, 0, '#ff6a0c'];

export const HEADS = {
  // a tomato in the big puffy hat
  chef: {
    tone: '#ef4632', mats: { white: ['#fffdf8', 0.85], fruit: ['#f2402e', 0.3], leaf: ['#4fae3a', 0.65], hole: LIGHT, cut: ['#6e1408', 0.6], tash: ['#3c1c14', 0.6] },
    build: (K) => {
      const { F, S } = turned(K, [[0, -0.178], [0.1, -0.19], [0.195, -0.14], [0.238, -0.02], [0.222, 0.09], [0.14, 0.155], [0, 0.16]], { c: 'fruit', sh: fade(1.55, 1.86, 0.8, 1.06) }, { wob: (a) => 1 - 0.035 * pow(1 - abs(sin(a * 2.5 + 0.8)), 2) });
      eyes(K, F, oval(0.08, 0.042, 0.033, 0.043)); brows(K, F, [[0.042, 0.104], [0.08, 0.12], [0.122, 0.102]], 0.0115, 'tash'); carve(K, F, grin(-0.076, 0.078, 0.052, { up: 0.012 })); K.both((s) => K.tube([F(0.002 * s, -0.03, 0.014), F(0.045 * s, -0.052, 0.02), F(0.094 * s, -0.046, 0.016), F(0.126 * s, -0.008, 0.01)], (t) => 0.027 * (1 - 0.8 * t * t), 'tash', 'head', { n: K.hi ? 12 : 5 }));
      if (K.hat) { const m = H(0, 0.066, -0.012, -0.12, 0, 0.07, 1.1, 1.1, 1.14);
        K.lathe([[0.15, 0.07], [0.156, 0.074], [0.158, 0.15], [0.15, 0.156]], m, { c: 'white', sh: 0.96 }, 'head', { crisp: true });
        K.lathe([[0.148, 0.148], [0.185, 0.172], [0.218, 0.215], [0.222, 0.258], [0.19, 0.302], [0.12, 0.325], [0, 0.318]], m, { c: 'white', sh: fade(1.94, 2.06, 0.8, 1.05) }, 'head', { n: K.hi ? 44 : 14, wob: (a, t) => 1 + 0.055 * sin(PI * min(1, t * 1.1)) * cos(a * 9) }); }
      around(7, (a) => K.leaf(new THREE.Matrix4().setPosition(S(a, K.hat ? 0.125 : 0.14, 0.004)).multiply(M(0, 0, 0, 0, a, 0)).multiply(M(0, 0, 0, K.hat ? 2.2 : 1.7, 0, 0)).multiply(M(0, 0, 0, 0, PI, 0)), 0.1, 0.05, 'leaf', 'head', { curl: -0.5 }), 0.42);
      if (!K.hat) K.tube([S(0, 0.158), hv(0.006, 0.2, 0), hv(0.02, 0.225, 0)], 0.013, 'leaf', 'head');
    },
  },
  // a rice ball with a sheet of nori for a mask
  ninja: {
    tone: '#2c2c40', mats: { rice: ['#fffaf0', 0.85], nori: ['#20242c', 0.6], red: ['#f0342c', 0.7], steel: ['#cfd6de', 0.3, 0.55], hole: ['#ffe45a', 0.5, 0, '#ff9a1a'], cut: ['#3a2f3a', 0.7] },
    build: (K) => {
      const rim = sides([[-HALF, 0.182], [PI / 6, 0.158], [(PI * 5) / 6, 0.158]], 5), { F, S } = pillow(K, rim, 0.142, { c: 'rice', sh: (p) => 0.97 + 0.05 * sin(p.x * 150) * sin(p.y * 140) * sin(p.z * 130) }, { pw: 2.7 });
      if (K.hi) for (let i = 0; i < 46; i++) { const a = i * 2.4, y = -0.0 + 0.23 * ((i * 0.618) % 1), q = S(a, y, 0.001); if (cos(a) > 0.3 && y < 0.1) continue; K.ball(new THREE.Matrix4().setPosition(q).multiply(M(0, 0, 0, i, i * 2, i * 3)), [0.014, 0.0085, 0.0085], 'rice', 'head'); }
      wrap(K, S, (a) => -0.172, (a) => -0.022 + 0.02 * cos(a) ** 2, 0.008, { c: 'nori', sh: fade(1.56, 1.74, 0.8, 1.15) }, { n: K.hi ? 7 : 3 });
      wrap(K, S, 0.088, 0.135, 0.013, 'red'); K.block(new THREE.Matrix4().setPosition(F(0, 0.112, 0.016)).multiply(M(0, 0, 0, -0.3)), 0.1, 0.044, 0.014, 'steel', 'head', 0.3);
      eyes(K, F, [[0.022, 0.03], [0.07, 0.014], [0.125, 0.024], [0.152, 0.066], [0.09, 0.054], [0.03, 0.046]]);
      const b = S(PI, 0.112, 0.012); K.ball(new THREE.Matrix4().setPosition(b), [0.024, 0.028, 0.02], 'red', 'head');
      for (const [s, l] of [[1, 0.38], [-1, 0.3]]) K.sheet(8, 2, (u, v, p) => p.set(s * (0.012 + 0.05 * u) + (v - 0.5) * 0.05 * (1 + 0.3 * u), b.y - u * l, b.z - 0.05 * sin(u * 3.4) - 0.05 * u + (v - 0.5) * 0.01), { c: 'red', b: (q) => { const k = sstep(1.82, 1.58, q.y); return [[BI.head, 1 - k], [BI.cape, k]]; } }, null, { th: 0.009 });
    },
  },
  // a sprout in a space bubble
  astro: {
    tone: '#7ccf4a', mats: { sprout: ['#8edb55', 0.5], leafy: ['#6cc23f', 0.5], hole: ['#fff06a', 0.5, 0, '#ffb81a'], cut: ['#1f5a24', 0.6] },
    build: (K) => {
      const { F, S } = lump(K, [0.186, 0.184, 0.182], { c: 'sprout', sh: fade(1.56, 1.9, 0.82, 1.08) }, { pw: 2.15 });
      for (const [a, w, l] of [[1.75, 0.85, 0.33], [-1.75, 0.85, 0.33], [PI, 1.0, 0.35], [2.5, 0.7, 0.3], [-2.5, 0.7, 0.3]]) { K.sheet(K.hi ? 8 : 4, K.hi ? 8 : 3, (u, v, p) => { const k = (v - 0.5) * 2; return S(a + k * w * pow(sin(PI * (0.12 + 0.8 * u)), 0.6), -0.165 + l * u, 0.006 + 0.012 * abs(k) + 0.014 * u * u, p); }, { c: 'leafy', sh: (p) => 1.04 }, 'head', { th: 0.007 }); if (K.hi) K.tube([0.05, 0.35, 0.65, 0.95].map((u) => S(a, -0.165 + l * u, 0.013 + 0.014 * u * u)), 0.0045, 'cut', 'head', { n: 6, m: 5 }); }
      eyes(K, F, oval(0.072, 0.026, 0.043, 0.053)); for (const s of [1, -1]) look(K, F, 0.072 * s + 0.004, 0.04, 0.019, 0.024); brows(K, F, [[0.05, 0.103], [0.076, 0.115], [0.104, 0.104]], 0.0075); carve(K, F, oval(0, -0.07, 0.027, 0.032));
    },
  },
  // a great helm, two eyes burning in it
  knight: {
    tone: '#a2acb9', mats: { hole: ['#ffcf3a', 0.5, 0, '#ff9410'], cut: ['#2c3444', 0.6] },
    build: (K) => {
      const { F, S } = turned(K, [[0.1, -0.205], [0.18, -0.19], [0.216, -0.08], [0.22, 0.05], [0.195, 0.15], [0.11, 0.212], [0, 0.23]], { c: 'steel', sh: fade(1.54, 1.94, 0.82, 1.08) }, { sz: 1.02 });
      wrap(K, S, 0.088, 0.122, 0.012, 'edge'); wrap(K, S, -0.196, -0.165, 0.012, 'edge'); K.tube([-0.19, -0.1, 0, 0.09, 0.16, 0.21].map((y) => F(0, y, 0.004)), 0.0115, 'edge', 'head'); K.tube([S(0, 0.2, 0.004), hv(0, 0.236, 0), S(PI, 0.2, 0.004), S(PI, 0.05, 0.004), S(PI, -0.16, 0.004)], 0.0115, 'edge', 'head'); around(12, (a) => K.ball(new THREE.Matrix4().setPosition(S(a, 0.105, 0.013)), 0.008, 'gold', 'head'), 0.26);
      eyes(K, F, [[0.02, 0.006], [0.088, 0.01], [0.156, 0.028], [0.156, 0.062], [0.088, 0.05], [0.02, 0.046]]); for (const s of [1, -1]) for (const [x, y] of [[0.038, -0.045], [0.072, -0.045], [0.106, -0.045], [0.055, -0.076], [0.089, -0.076], [0.038, -0.107], [0.072, -0.107], [0.106, -0.107]]) carve(K, F, oval(x * s, y, 0.0095, 0.0095, 10), { rim: 0.005 });
      K.both((s) => { const q = S(HALF * s, 0.03, 0); K.cyl(new THREE.Matrix4().setPosition(q).multiply(M(0, 0, 0, 0, 0, -HALF * s)), 0.036, 0.03, 0.02, 'gold', 'head'); });
      for (let i = 0; i < 8; i++) { const t = i / 7, b = lerp(0.25, 2.3, t); K.tuft(hv(0, 0.232 * sin(b) + 0.004, 0.21 * cos(b)), [0, sin(b) + 0.35, cos(b) - 0.55], 0.13 + 0.08 * sin(PI * t), 0.04, { c: 'plume', sh: 0.92 + 0.12 * (i % 2) }, 'head', { g: [0, -0.3, -0.5], flat: 0.8 }); }
    },
  },
  // a pickle in a tricorn, one eye lit
  pirate: {
    tone: '#7fb544', mats: { pickle: ['#79b340', 0.35], wart: ['#94cc52', 0.4], hole: ['#ffe04a', 0.5, 0, '#ffa81a'], cut: ['#2f4a12', 0.6] },
    build: (K) => {
      const { F, S } = turned(K, [[0, -0.205], [0.1, -0.2], [0.178, -0.13], [0.2, 0], [0.188, 0.12], [0.13, 0.2], [0, 0.23]], { c: 'pickle', sh: (p) => lerp(0.78, 1.06, sstep(1.55, 1.9, p.y)) * (0.95 + 0.07 * sin(Math.atan2(p.x, p.z) * 9)) }, { wob: (a, y) => 1 + 0.02 * sin(a * 9) });
      for (let i = 0; i < (K.hi ? 40 : 10); i++) { const a = i * 2.4, y = -0.16 + 0.29 * ((i * 0.618) % 1); if (cos(a) > 0.35) continue; K.ball(new THREE.Matrix4().setPosition(S(a, y, -0.002)), 0.012 + 0.006 * (i % 3) / 2, 'wart', 'head', { n: 4 }); }
      eyes(K, F, lidded(0.074, 0.032, 0.044, 0.05, { lid: 0.3, tilt: 0.35 }), { only: 1 }); brow(K, F, [[0.022, 0.062], [0.075, 0.074], [0.128, 0.104]], 0.0125, 'cut', 0.01); carve(K, F, grin(-0.066, 0.108, 0.058, { up: 0.034, lop: 0.12, top: [[-0.05, -0.024, 0.02], [0.03, 0.052, 0.018]], low: [[-0.01, 0.014, 0.018]] })); patch(K, F, [[-0.047, -0.062], [-0.027, -0.066], [-0.027, -0.084], [-0.047, -0.08]], 'gold', 0.014);
      patch(K, F, oval(-0.074, 0.034, 0.056, 0.056, 22), 'gold', 0.008); patch(K, F, oval(-0.074, 0.034, 0.05, 0.05, 22), 'black', 0.013); K.tube([0.2, 0.55, 1.1, 1.8, 2.5, 3.2, 4.0, 4.8, 5.5, 5.85].map((a) => S(a, 0.074 + 0.05 * cos(a - 0.6), 0.008)), 0.0075, 'black', 'head', { n: K.hi ? 26 : 9, m: 5 });
      const B = H(0, 0.062, -0.01, -0.08, 0, 0.04, 1.24, 1.12, 1.24);
      K.sheet(6, K.hi ? 42 : 15, (u, v, p) => { const a = (v * 2 - 1) * PI, k = 0.5 + 0.5 * cos(a * 3), r = lerp(0.142, lerp(0.3, 0.2, k), pow(u, 0.85)); return p.set(sin(a) * r, 0.088 + (0.01 + 0.135 * k) * pow(u, 1.6), cos(a) * r * 1.02).applyMatrix4(B); }, { c: 'hat', sh: fade(1.88, 2.06, 0.85, 1.25) }, 'head', { th: 0.016, loop: true, cols: [[0.86, 'hat'], [1, 'gold']] });
      K.lathe([[0.146, 0.07], [0.15, 0.09], [0.142, 0.19], [0.11, 0.225], [0, 0.232]], B, { c: 'hat', sh: 1.1 }, 'head');
      const E = B.clone().multiply(M(0, 0.165, 0.208, -0.22, 0, 0, 1.15, 1.25, 1.15)); K.ball(E.clone().multiply(M(0, 0.012, 0)), [0.026, 0.024, 0.01], 'bone', 'head'); K.block(E.clone().multiply(M(0, -0.014, 0)), 0.026, 0.016, 0.014, 'bone', 'head', 0.3); K.both((s) => K.ball(E.clone().multiply(M(0.01 * s, 0.012, 0.008)), [0.0068, 0.0075, 0.005], 'black', 'head')); for (const r of [0.6, -0.6]) K.tube([-0.045, 0.045].map((x) => V(x, -0.016, -0.004).applyMatrix4(E.clone().multiply(M(0, 0, 0, 0, 0, r)))), 0.0055, 'bone', 'head');
      K.tuft(hv(-0.16, 0.26, -0.02), [-0.5, 0.75, -0.7], 0.22, 0.034, 'parrot', 'head', { g: [-0.2, -0.45, -0.3], flat: 0.35 }); K.ring(new THREE.Matrix4().setPosition(S(-1.45, -0.09, 0.006)).multiply(M(0, 0, 0, 0, 0.5, 0)), 0.024, 0.0055, 'gold', 'head');
    },
  },
  // a whole dinosaur's head
  dino: {
    tone: '#5bcf6e', mats: { hole: ['#ffe04a', 0.5, 0, '#ff9a10'], cut: ['#1f4a2c', 0.7] },
    build: (K) => {
      const G = { c: 'green', sh: fade(1.55, 1.9, 0.8, 1.08) }, a = lump(K, [0.205, 0.178, 0.19], G, { pw: 2.2, y: 0.024 }), b = lump(K, [0.168, 0.095, 0.135], G, { pw: 2.4, y: -0.075, z: 0.115 });
      eyes(K, a.F, lidded(0.094, 0.078, 0.04, 0.046, { lid: 0.3, tilt: 0.55 }), { pupil: [[0.084, 0.076], [0.09, 0.045], [0.096, 0.078], [0.091, 0.098]] }); carve(K, b.F, grin(-0.076, 0.128, 0.046, { up: 0.03, top: [[-0.1, -0.075, 0.021, 1], [-0.066, -0.04, 0.026, 1], [-0.03, -0.004, 0.024, 1], [0.004, 0.03, 0.024, 1], [0.04, 0.066, 0.026, 1], [0.075, 0.1, 0.021, 1]] }), { cut: 'white', rim: 0.007 });
      K.both((s) => { K.ball(new THREE.Matrix4().setPosition(b.F(0.04 * s, -0.022, 0)), [0.015, 0.011, 0.014], 'dark', 'head'); K.tube([a.F(0.045 * s, 0.108, 0.012), a.F(0.085 * s, 0.13, 0.018), a.F(0.135 * s, 0.128, 0.012)], (t) => 0.012 + 0.012 * sin(PI * t), 'green', 'head'); });
      for (const [y, h] of [[0.195, 0.085], [0.14, 0.105], [0.05, 0.105], [-0.05, 0.09]]) { const q = a.S(PI, y, -0.012), up = V().subVectors(q, hv(0, 0.02, 0)).normalize(); K.cone(new THREE.Matrix4().compose(q, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), up), V(0.7, 1, 1)), 0.05, h, 'spike', 'head', 8); } K.cone(H(0, 0.19, 0.03, 0.05, 0, 0, 0.7, 1, 1), 0.045, 0.085, 'spike', 'head', 8);
    },
  },
  // a chrome toaster with a face of light
  robot: {
    tone: '#d3dce7', mats: { hole: ['#8ff6ff', 0.3, 0, '#22c4e8'], cut: ['#1d5674', 0.4, 0, '#06202e'] },
    build: (K) => {
      const { S } = lump(K, [0.226, 0.172, 0.165], { c: 'chrome', sh: fade(1.57, 1.92, 0.84, 1.07) }, { pw: 5, y: -0.01 }), Z = 0.176, F = (x, y, off = 0, p = V()) => p.copy(hv(x, y, Z + off - 0.25 * x * x)); wrap(K, S, -0.18, -0.145, 0.014, 'orange');
      K.block(H(0, -0.004, 0.158), 0.37, 0.245, 0.036, 'dark', 'head', 0.49); eyes(K, F, box(0.085, 0.034, 0.036, 0.04, 0.012), { rim: 0.007 }); for (let i = -3; i <= 3; i++) carve(K, F, box(i * 0.031, -0.082 + 0.0042 * i * i, 0.0115, 0.0135, 0.004), { rim: 0.004 });
      const sh = shapeOf([[-0.066, -0.06], [0.066, -0.06], [0.066, 0.02], [0.079, 0.036], [0.076, 0.06], [0.05, 0.07], [0, 0.074], [-0.05, 0.07], [-0.076, 0.06], [-0.079, 0.036], [-0.066, 0.02]]);
      K.both((s) => { K.block(H(0, 0.16, -0.012 + 0.062 * s), 0.27, 0.008, 0.052, 'dark', 'head', 0.4); const T = H(0.004 * s, 0.196 + 0.03 * (s > 0 ? 1 : 0), -0.012 + 0.062 * s, 0, 0, 0.05 * s, 1.4, 1.35, 1.3); K.plate(sh, 0.024, T, 'toast', 'head', 0.005); K.plate(sh, 0.027, T.clone().multiply(M(0, 0, 0, 0, 0, 0, 0.82, 0.84, 1)), 'crumb', 'head', 0.003); const q = S(HALF * s, 0, 0); K.cyl(new THREE.Matrix4().setPosition(q).multiply(M(0, 0, 0, 0, 0, -HALF * s)), 0.05, 0.042, 0.032, 'orange', 'head'); K.cyl(new THREE.Matrix4().setPosition(q).multiply(M(0.028 * s, 0, 0, 0, 0, -HALF * s)), 0.028, 0.022, 0.012, 'chrome', 'head'); });
      K.block(H(0, 0.24, 0.07), 0.05, 0.044, 0.014, 'butter', 'head', 0.4); K.tube([hv(0.255, 0, -0.004), hv(0.272, 0.1, -0.01), hv(0.274, 0.19, -0.012)], 0.006, 'chrome', 'head'); K.ball(H(0.274, 0.206, -0.012), 0.02, 'glow', 'head');
    },
  },
  // a waffle, syrup running down it, with a beard to its belt
  wizard: {
    tone: '#e6b066', mats: { hole: ['#8ffcff', 0.4, 0, '#18b4e0'], cut: ['#5a2f14', 0.6], ridge: ['#f2bf74', 0.6] },
    build: (K) => {
      const { F, S } = lump(K, [0.208, 0.2, 0.145], { c: 'waffle', sh: fade(1.55, 1.9, 0.78, 1.0) }, { pw: 5.5 });
      for (let i = -2; i <= 2; i++) { const x = i * 0.074; for (const z of [1, -1]) { const b = (X, Y) => { const q = F(X, Y, 0.002); if (z < 0) q.z = 0.024 - q.z; return q; }; K.tube([-0.185, -0.1, 0, 0.1, 0.18].map((y) => b(x, y)), 0.0115, 'ridge', 'head', { n: 5, m: K.hi ? 6 : 4 }); K.tube([-0.19, -0.1, 0, 0.1, 0.19].map((X) => b(X, x)), 0.0115, 'ridge', 'head', { n: 5, m: K.hi ? 6 : 4 }); } }
      wrap(K, S, drips(0.128, 0.09, 5, 0.6), 0.196, 0.016, 'syrup', { n: K.hi ? 6 : 3, m: K.hi ? 56 : 18 }); eyes(K, F, lidded(0.083, 0.022, 0.043, 0.042, { lid: 0.42, tilt: -0.38 }), { off: 0.014 }); carve(K, F, grin(-0.07, 0.06, 0.036, { up: 0.014 }), { off: 0.014 });
      for (let r = 0; r < 3; r++) for (let i = -3 + (r > 1 ? 1 : 0); i <= 3 - (r > 1 ? 1 : 0); i++) { const s = i / 3, q = F(s * (0.172 - 0.02 * r), -0.125 - 0.028 * r + 0.075 * s * s, 0.006); K.tuft(q, [s * 0.25, -1, 0.3 - 0.18 * abs(s)], (0.19 + 0.07 * r) * (1.15 - 0.55 * abs(s)), 0.042 - 0.003 * r, { c: 'beard', sh: 0.9 + 0.05 * r + 0.05 * (i & 1) }, 'head', { g: [-s * 0.4, -0.1, 0.05] }); }
      K.both((s) => { K.tuft(F(0.008 * s, -0.045, 0.014), [s, -0.25, 0.1], 0.12, 0.022, { c: 'beard', sh: 1.05 }, 'head', { g: [0.1 * s, -0.35, -0.3] }); K.tuft(F(0.034 * s, 0.076, 0.014), [s, 0.4, 0.1], 0.1, 0.017, 'beard', 'head', { g: [0, -0.35, -0.3] }); });
      const m = H(0, 0.075, -0.01, -0.12, 0, 0, 1.28, 1.05, 1.22), bend = (v, t) => { const k = pow(t, 2.1); v.x += 0.11 * k; v.z -= 0.13 * k; }, at = (...q) => m.clone().multiply(M(...q));
      K.sheet(3, K.hi ? 36 : 14, (u, v, p) => { const a = (v * 2 - 1) * PI, r = lerp(0.135, 0.3, u); return p.set(sin(a) * r, 0.1 - 0.03 * u + 0.03 * u * cos(a * 2 + 0.6) + 0.012 * u * sin(a * 5), cos(a) * r).applyMatrix4(m); }, { c: 'hat', sh: 1.02 }, 'head', { th: 0.016, loop: true, cols: [[0.9, 'hat'], [1, 'star']], back: 'lining' });
      K.lathe([[0.152, 0.085], [0.146, 0.15], [0.124, 0.23], [0.1, 0.31], [0.074, 0.39], [0.05, 0.46], [0.028, 0.525], [0, 0.57]], m, { c: 'hat', sh: fade(1.92, 2.3, 0.86, 1.18) }, 'head', { bend, wob: (a, t) => 1 + 0.05 * sin(t * 21) * (t > 0.15 ? 1 : 0) });
      K.lathe([[0.153, 0.098], [0.162, 0.102], [0.159, 0.15], [0.149, 0.154]], m, 'gold', 'head', { crisp: true }); K.plate(starShape(0.036), 0.016, at(0, 0.127, 0.166), 'star', 'head');
      for (const [a, y, r, s] of [[0.5, 0.22, 0.119, 0.03], [-0.55, 0.3, 0.098, 0.024], [1.9, 0.26, 0.117, 0.03], [-2.2, 0.21, 0.13, 0.028], [3.0, 0.34, 0.088, 0.022]]) { const k = pow((y - 0.085) / 0.485, 2.1); K.plate(starShape(s), 0.012, at(sin(a) * r + 0.11 * k, y, cos(a) * r - 0.13 * k, -0.28, a, 0.2), 'star', 'head'); }
    },
  },
  // a big ginger cat, shades pushed up
  cat: {
    tone: '#ff9f3a', mats: { hole: ['#c8ff5a', 0.4, 0, '#5ac81a'], cut: ['#7a3510', 0.7] },
    build: (K) => {
      const { F, S } = lump(K, [0.23, 0.182, 0.18], { c: 'fur', sh: fade(1.56, 1.9, 0.82, 1.07) }, { pw: 2.2, wob: (x, y, z) => 1 + 0.03 * abs(x) * (y < 0 ? 1 : 0) });
      for (const s of [1, -1]) { for (const [x, y, l, w] of [[0.05, 0.168, 0.06, 0.013]]) patch(K, F, [[(x - w) * s, y], [x * s, y - l], [(x + w) * s, y]], 'stripe', 0.004); for (const [y, w] of [[0.0, 0.01], [-0.045, 0.01], [0.045, 0.01]]) K.sheet(3, 2, (u, v, p) => S(s * lerp(1.15, 1.95, u), y + (v - 0.5) * 2 * w * sin(PI * (0.15 + 0.8 * (1 - u))) + 0.012 * u, 0.003, p), 'stripe', 'head', { th: 0.005 }); } patch(K, F, [[-0.012, 0.17], [0, 0.095], [0.012, 0.17]], 'stripe', 0.004);
      eyes(K, F, lidded(0.086, 0.036, 0.048, 0.044, { lid: 0.08, tilt: 0.14 }), { pupil: [[0.096, 0.036], [0.086, -0.004], [0.076, 0.036]] });
      K.both((s) => stick(K, F, 0.036 * s, -0.052, [0.05, 0.038, 0.028], 'cream', -0.004)); stick(K, F, 0, -0.026, [0.02, 0.014, 0.013], 'pink', 0.024); carve(K, F, grin(-0.09, 0.08, 0.032, { up: 0.022, lop: 0.26, top: [[0.018, 0.042, 0.022, 1]] }), { off: 0.006 });
      if (K.hi) for (const s of [1, -1]) for (const [y, d] of [[-0.04, 0.03], [-0.06, 0], [-0.08, -0.03]]) K.tube([F(0.07 * s, y, 0.018), F(0.07 * s, y, 0.03).add(V(0.09 * s, d * 0.6, 0)), F(0.07 * s, y, 0.0).add(V(0.17 * s, d * 1.6 - 0.01, 0))], 0.0026, 'cream', 'head', { n: 5, m: 4 });
      K.both((s) => { const m = H(0.128 * s, 0.122, -0.01, -0.05, 0.2 * s, -0.36 * s, 1.18, 1.18, 1.1); K.sheet(6, 6, (u, v, p) => { const x = (v - 0.5) * 2, w = 0.07 * pow(1 - u, 0.78) + 0.002; return p.set(x * w, u * 0.135, -0.04 * (1 - x * x) * (1 - u) + 0.02).applyMatrix4(m); }, 'fur', 'head', { th: 0.026 }); K.sheet(5, 4, (u, v, p) => { const x = (v - 0.5) * 2, w = 0.047 * pow(1 - u, 0.8) + 0.001; return p.set(x * w, 0.014 + u * 0.1, -0.026 * (1 - x * x) * (1 - u) + 0.032).applyMatrix4(m); }, 'pink', 'head', { th: 0.008 }); K.tuft(V(0, 0.01, 0.03).applyMatrix4(m), [0, 1, 0.4], 0.05, 0.014, 'cream', 'head'); });
      K.both((s) => { const q = new THREE.Matrix4().setPosition(F(0.07 * s, 0.122, 0.016)).multiply(M(0, 0, 0, -0.62, 0.2 * s, 0)); K.block(q, 0.122, 0.076, 0.018, 'shades', 'head', 0.42); K.block(q.clone().multiply(M(0, 0, 0.007)), 0.1, 0.057, 0.014, 'lens', 'head', 0.42); K.block(q.clone().multiply(M(-0.02, 0.006, 0.0155, 0, 0, -0.6)), 0.026, 0.007, 0.003, 'cream', 'head', 0.3); K.tube([F(0.128 * s, 0.118, 0.014), S(1.1 * s, 0.1, 0.006), S(1.7 * s, 0.07, 0.004)], 0.007, 'shades', 'head', { n: 5, m: 5 }); }); K.block(new THREE.Matrix4().setPosition(F(0, 0.126, 0.02)).multiply(M(0, 0, 0, -0.62)), 0.04, 0.014, 0.012, 'shades', 'head', 0.4);
    },
  },
  // a potato in a mask
  hero: {
    tone: '#e0b070', mats: { spud: ['#e2b06c', 0.75], dot: ['#a87440', 0.85], green: ['#6fcf4a', 0.6], hole: LIGHT, cut: ['#14306e', 0.5], jaw: ['#5e3414', 0.7] },
    build: (K) => {
      const { F, S } = lump(K, [0.212, 0.205, 0.188], { c: 'spud', sh: (p) => lerp(0.8, 1.06, sstep(1.54, 1.9, p.y)) * (1 + 0.03 * sin(p.x * 60) * sin(p.y * 55)) }, { pw: 2.3, wob: (x, y, z) => 1 + 0.035 * sin(x * 4 + 1) * cos(y * 3.4) + 0.02 * sin(z * 5 + y * 4) });
      for (const [a, y, r] of [[0.75, -0.13, 0.012], [-0.85, -0.02, 0.013], [-0.4, 0.15, 0.012], [0.3, 0.165, 0.01], [1.6, 0.13, 0.014], [2.4, -0.06, 0.015], [-2.6, 0.08, 0.014], [-1.7, -0.12, 0.013], [3.1, -0.13, 0.012]]) K.ball(new THREE.Matrix4().setPosition(S(a, y, -0.003)).multiply(M(0, 0, 0, 0, a, 0)), [r * 1.35, r * 0.75, 0.007], 'dot', 'head');
      wrap(K, S, (a) => -0.018 + 0.035 * sstep(0.35, 1.4, abs(a)) + 0.02 * (1 - sstep(0.0, 0.25, abs(a))), (a) => 0.102 - 0.045 * sstep(0.5, 1.5, abs(a)) - 0.016 * (1 - sstep(0.0, 0.2, abs(a))), 0.01, 'blue', { n: K.hi ? 7 : 3, m: K.hi ? 52 : 18 });
      eyes(K, F, lidded(0.083, 0.038, 0.044, 0.042, { lid: 0.22, tilt: 0.24 }), { off: 0.015, rim: 0.007 }); carve(K, F, grin(-0.066, 0.108, 0.056, { up: 0.02, lop: 0.1, full: 0.32 }), { cut: 'jaw' }); patch(K, F, band((x) => -0.092 + 0.1 * x + 1.2 * x * x, -0.094, 0.1, 0.0035), 'jaw', 0.0165); patch(K, F, band((x) => -0.147 + 3 * x * x, -0.024, 0.024, 0.0055), 'jaw', 0.006);
      K.tube([hv(0, 0.195, 0.02), hv(0.0, 0.25, 0.03), hv(0.02, 0.295, 0.06), hv(0.05, 0.29, 0.1), hv(0.045, 0.255, 0.105)], (t) => 0.02 * (1 - 0.7 * t), 'green', 'head'); K.leaf(H(-0.004, 0.2, 0.0, -0.4, 0, 0.7), 0.1, 0.05, 'green', 'head', { curl: 0.7 });
      const b = S(PI, 0.04, 0.012); K.both((s) => K.tuft(b.clone().add(V(0.012 * s, 0, 0)), [0.5 * s, -0.7, -0.6], 0.14, 0.02, 'blue', 'head', { flat: 0.4 })); K.ball(new THREE.Matrix4().setPosition(b), 0.022, 'blue', 'head');
    },
  },
  // a turnip with a beard like a haystack
  viking: {
    tone: '#c583c9', mats: { root: ['#b765bd', 0.45], hole: ['#ffe25a', 0.5, 0, '#ffa21a'], cut: ['#4c1552', 0.6] },
    build: (K) => {
      const { F, S } = turned(K, [[0, -0.2], [0.09, -0.19], [0.18, -0.13], [0.228, -0.01], [0.215, 0.1], [0.14, 0.18], [0, 0.2]], { c: 'root', sh: (p) => lerp(0.8, 1.06, sstep(1.56, 1.86, p.y)) }, {});
      K.lathe([[0.226, 0.068], [0.238, 0.078], [0.232, 0.13], [0.19, 0.2], [0.11, 0.245], [0, 0.258]], H(0, 0, 0), { c: 'steel', sh: fade(1.8, 1.99, 0.84, 1.06) }, 'head', { n: K.hi ? 36 : 14 }); K.lathe([[0.232, 0.062], [0.247, 0.068], [0.247, 0.104], [0.234, 0.11]], H(0, 0, 0), 'edge', 'head', { crisp: true, n: K.hi ? 36 : 14 }); around(12, (a) => K.ball(H(sin(a) * 0.248, 0.086, cos(a) * 0.248), 0.0095, 'steel', 'head'), 0.26);
      for (const r of [0, HALF]) K.tube([-1.25, -0.7, 0, 0.7, 1.25].map((t) => { const q = 0.244 * sin(abs(t)) / sin(1.25); return hv(sin(r) * q * sign(t), 0.1 + 0.166 * pow(cos(min(HALF, abs(t) * 1.2)), 0.55), cos(r) * q * sign(t)); }), 0.0135, 'edge', 'head'); K.ball(H(0, 0.268, 0), 0.026, 'edge', 'head');
      K.both((s) => { K.tube([hv(0.2 * s, 0.11, 0), hv(0.275 * s, 0.115, 0.0), hv(0.33 * s, 0.17, 0.005), hv(0.33 * s, 0.27, 0.02)], (t) => lerp(0.045, 0.005, pow(t, 0.9)), { c: 'horn', sh: (p) => lerp(0.74, 1.08, sstep(1.84, 2.0, p.y)) }, 'head'); K.ring(H(0.226 * s, 0.112, 0, 0, HALF, 0), 0.044, 0.014, 'edge', 'head'); });
      eyes(K, F, lidded(0.086, 0.006, 0.044, 0.046, { lid: 0.02, tilt: 0.55 })); K.both((s) => K.tube([F(0.022 * s, 0.006, 0.02), F(0.08 * s, 0.038, 0.024), F(0.14 * s, 0.062, 0.012)], (t) => 0.022 * (1 - 0.55 * t), 'beard', 'head', { n: K.hi ? 9 : 4 })); carve(K, F, grin(-0.085, 0.088, 0.046, { up: 0.006, full: 0.35, top: [[-0.05, -0.026, 0.02, 1], [0.026, 0.05, 0.02, 1]], low: [[-0.01, 0.014, 0.016]] })); stick(K, F, 0, -0.03, [0.026, 0.022, 0.024], { c: 'root', sh: 1.12 }, 0.008);
      for (let r = 0; r < 2; r++) for (let i = -3; i <= 3; i++) { const s = i / 3, q = F(s * (0.225 - r * 0.03), -0.128 - 0.018 * r + 0.1 * s * s, -0.002); K.tuft(q, [s * 0.35, -1, 0.42 - 0.2 * abs(s)], (0.16 + 0.03 * r) * (1.1 - 0.35 * abs(s)), 0.052, { c: 'beard', sh: 0.88 + 0.09 * ((i + 4 + r) % 2) }, 'head', { g: [-s * 0.3, -0.1, -0.1], tip: 0.12 }); }
      K.both((s) => { K.tuft(F(0.008 * s, -0.062, 0.012), [s, -0.3, 0.12], 0.15, 0.028, { c: 'beard', sh: 1.06 }, 'head', { g: [0.1 * s, -0.1, -0.5] }); const x = 0.05 * s, z = 0.2; for (let i = 0; i < 5; i++) K.ball(H(x * (1 + 0.1 * i) + 0.006 * (i % 2 ? 1 : -1), -0.225 - i * 0.032, z - i * 0.006), [0.027 - i * 0.002, 0.024, 0.024 - i * 0.002], { c: 'beard', sh: i % 2 ? 0.92 : 1.05 }, 'head'); K.ring(H(x * 1.5, -0.382, z - 0.028, HALF), 0.017, 0.0075, 'edge', 'head'); K.tuft(hv(x * 1.5, -0.386, z - 0.028), [0, -1, 0], 0.055, 0.018, 'beard', 'head'); });
    },
  },
  // a ball of night sky, dipped in glaze
  galaxy: {
    tone: '#7a4fd0', mats: { glaze: ['#ff86dc', 0.18, 0, '#4a1046'], hole: ['#ffef9a', 0.4, 0, '#e0a020'], cut: ['#6fe8ff', 0.4, 0, '#107a90'] },
    build: (K) => {
      const { F, S } = lump(K, [0.218, 0.202, 0.205], { c: 'cape', uv: (p) => [0.5 + p.x / 0.52, 0.5 + (p.y - 1.745) / 0.5] }, {});
      wrap(K, S, drips(0.115, 0.075, 6, 1.1), 0.2015, 0.012, { c: 'glaze', sh: 1 }, { n: K.hi ? 8 : 4, m: K.hi ? 60 : 20 }); if (K.hi) for (let i = 0; i < 24; i++) { const a = i * 2.4, y = 0.13 + 0.066 * ((i * 0.618) % 1); sprinkle(K, new THREE.Matrix4().setPosition(S(a, y, 0.014)).multiply(M(0, 0, 0, 0, a, i)), ['star', 'ring', 'planet'][i % 3], 'head', 1.1); }
      eyes(K, F, place(starShape(0.054, 0.5), 0.083, 0.024, -0.14)); carve(K, F, moon(0, -0.05, 0.078, -HALF, 0.5, 1.85));
      K.ring(H(0, 0.3, -0.03, HALF - 0.2), 0.14, 0.0155, 'halo', 'head'); spark(K, 0.11, 2.04, 0.09, 0.034, 'star', 'head');
    },
  },
  // a watermelon with its headphones on
  fruitpunch: {
    tone: '#5fbf52', mats: { melon: ['#66c654', 0.35], dark2: ['#2c8a3c', 0.4], hole: ['#ff5f78', 0.4, 0, '#d01a3a'], cut: ['#f4ffe2', 0.6], pip: ['#2a1a20', 0.3] },
    build: (K) => {
      const { F, S } = lump(K, [0.23, 0.204, 0.208], { c: 'melon', sh: fade(1.55, 1.9, 0.84, 1.07) }, { pw: 2.1 });
      for (let i = 0; i < 8; i++) { const a = 0.52 + i * ((TAU - 1.04) / 7); K.sheet(K.hi ? 14 : 5, 2, (u, v, p) => { const y = lerp(-0.196, 0.198, u), w = 0.2 * (0.6 + 0.4 * abs(sin(u * 16 + i))) * (0.4 + 0.6 * sin(PI * u)); return S(a + 0.09 * sin(u * 21 + i * 2) + (v - 0.5) * w * 1.3, y, 0.0025, p); }, 'dark2', 'head', { th: 0.004 }); }
      eyes(K, F, happy(0.085, 0.012, 0.047, 0.056, 0.024), { rim: 0.01 }); carve(K, F, grin(-0.05, 0.118, 0.072, { up: 0.04 }), { rim: 0.012 }); for (const [x, y] of [[-0.07, -0.062], [-0.032, -0.082], [0.012, -0.066], [0.04, -0.092], [0.076, -0.06]]) K.ball(new THREE.Matrix4().setPosition(F(x, y, 0.012)), [0.0065, 0.0095, 0.004], 'pip', 'head');
      K.tube([hv(0, 0.198, 0), hv(0.006, 0.232, 0.004), hv(0.03, 0.25, 0.0)], (t) => 0.014 - 0.005 * t, 'dark2', 'head');
      const arc = (R, a0, n) => Array.from({ length: n }, (_, i) => { const a = lerp(-a0, a0, i / (n - 1)); return hv(sin(a) * (R + 0.014), cos(a) * R + 0.002, -0.01); }); K.tube(arc(0.232, 1.6, 9), 0.018, 'phones', 'head', { flat: 1.4 }); K.tube(arc(0.222, 0.7, 5), 0.022, 'pad', 'head', { flat: 1.3 });
      K.both((s) => { K.cyl(H(0.212 * s, -0.008, -0.01, 0, 0, -HALF * s), 0.074, 0.074, 0.03, 'pad', 'head', { bevel: 0.35 }); K.cyl(H(0.236 * s, -0.008, -0.01, 0, 0, -HALF * s), 0.078, 0.066, 0.04, 'phones', 'head', { bevel: 0.2 }); K.ring(H(0.276 * s, -0.008, -0.01, 0, HALF, 0), 0.046, 0.009, 'cup', 'head'); K.plate(starShape(0.026), 0.01, H(0.279 * s, -0.008, -0.01, 0, HALF * s, 0), 'speaker', 'head', 0.003); }); K.tube([hv(-0.256, -0.05, 0.02), hv(-0.24, -0.12, 0.11), hv(-0.15, -0.135, 0.19)], 0.006, 'phones', 'head'); K.ball(H(-0.14, -0.134, 0.196), [0.017, 0.013, 0.013], 'cup', 'head');
    },
  },
  // a double burger, its fillings a great grin
  burger: {
    tone: '#eda24a', mats: { hole: ['#ffdf5a', 0.5, 0, '#ff9a1a'], cut: ['#6b3a1c', 0.7], olive: ['#a8c84a', 0.35], stick: ['#e8c890', 0.7] },
    build: (K) => {
      const wavy = (n, k) => (t) => 1 + k * sin(t * n), top = turned(K, [[0.19, 0.0], [0.238, 0.006], [0.25, 0.04], [0.235, 0.12], [0.165, 0.205], [0.07, 0.238], [0, 0.242]], { c: 'bun', sh: fade(1.73, 1.95, 0.84, 1.08) }, { n: K.hi ? 16 : 8 });
      K.lathe([[0, -0.2], [0.17, -0.2], [0.222, -0.176], [0.232, -0.14], [0.215, -0.118], [0, -0.115]], H(0, 0, 0), { c: 'bun', sh: fade(1.54, 1.63, 0.8, 1.02) }, 'head'); const meat = turned(K, [[0.2, -0.108], [0.228, -0.1], [0.236, -0.06], [0.228, -0.02], [0.2, -0.014]], { c: 'patty', sh: (p) => 0.95 + 0.12 * sin(p.x * 130) * sin(p.z * 120) }, { n: K.hi ? 8 : 5, wob: wavy(7, 0.01) });
      const wave = (y, r0, c, k) => K.sheet(3, K.hi ? 66 : 20, (u, v, p) => { const t = v * TAU, r = lerp(0.15, r0, u); return p.copy(hv(sin(t) * r, y + u * (k * sin(t * 12) - k * 0.8) + 0.004 * sin(t * 25) * u, cos(t) * r)); }, { c, sh: 1.02 }, 'head', { th: 0.012, loop: true }); wave(-0.108, 0.264, 'lettuce', 0.014); for (const t of [0.6, 2.6, 4.7]) K.cyl(H(sin(t) * 0.1, -0.022, cos(t) * 0.1), 0.135, 0.135, 0.02, 'tomato', 'head');
      K.sheet(8, 8, (u, v, p) => { const x = (u - 0.5) * 2, z = (v - 0.5) * 2, R = Math.hypot(x, z) * 0.2, r = max(0, R - 0.222), k = r ? 0.25 : 1; const h = Math.atan2(x, z) + 0.785, q = min(R, 0.243); return p.copy(hv(sin(h) * q, 0.004 - r * 1.1, cos(h) * q)); }, 'cheese', 'head', { th: 0.012 });
      if (K.hi) for (let i = 0; i < 44; i++) { const a = i * 2.4, y = 0.236 - 0.0032 * i; const q = top.S(a, max(0.07, y), 0.002); if (cos(a) > 0.2 && y < 0.165) continue; K.ball(new THREE.Matrix4().setPosition(q).multiply(M(0, 0, 0, 0, a * 1.7, 0)), [0.0075, 0.0055, 0.0115], 'seed', 'head'); }
      eyes(K, top.F, lidded(0.087, 0.07, 0.046, 0.05, { lid: 0.05, tilt: 0.34 })); brows(K, top.F, [[0.03, 0.068], [0.088, 0.092], [0.146, 0.116]], 0.0155, 'cut', 0.01); carve(K, meat.F, grin(-0.036, 0.178, 0.058, { up: 0.012, full: 0.4, top: [[-0.115, -0.085, 0.022, 1], [-0.06, -0.022, 0.03, 1], [0.022, 0.06, 0.03, 1], [0.085, 0.115, 0.022, 1]] }), { cut: 'bunl', rim: 0.006 });
      K.tube([hv(0, 0.22, 0), hv(0, 0.36, 0)], 0.006, 'stick', 'head'); K.ball(H(0, 0.285, 0), [0.032, 0.028, 0.032], 'olive', 'head'); K.sheet(4, 3, (u, v, p) => p.copy(hv(-0.004 - u * 0.1, 0.345 + (v - 0.5) * 0.06 * (1 - 0.0 * u), 0.012 * sin(u * 5))), 'red', 'head', { th: 0.006 }); K.ball(H(0, 0.366, 0), 0.011, 'red', 'head');
    },
  },
  // a frosted ring; the hole is its mouth
  donut: {
    tone: '#e6b070', mats: { hole: ['#ffe45a', 0.5, 0, '#ffa81a'], cut: ['#8a2a5c', 0.5], tongue: ['#ff5a6e', 0.4] },
    build: (K) => {
      const T = hoop(K, 0.142, 0.1, { c: 'dough', sh: fade(1.52, 1.9, 0.82, 1.05) }, { y: -0.004 });
      K.sheet(K.hi ? 12 : 5, K.hi ? 60 : 20, (u, v, p) => { const t = v * TAU, w = 0.12 * sin(t * 7) + 0.09 * sin(t * 11 + 1); return T.at(lerp(0.14 + w, PI - 0.22 + 0.08 * sin(t * 6), u), t, 0.011 * pow(sin(PI * (0.06 + 0.88 * u)), 0.35), p); }, { c: 'frost', sh: 1 }, 'head', { th: 0.008, loop: true });
      if (K.hi) for (let i = 0; i < 54; i++) { const t = i * 2.4, b = 0.45 + 2.1 * ((i * 0.618) % 1), q = T.at(b, t, 0.014), x = q.x, y = q.y - 1.745; if (q.z > 0 && y > -0.09 && y < 0.18 && abs(x) < 0.16) continue; sprinkle(K, new THREE.Matrix4().setPosition(q).multiply(M(0, 0, 0, 0, 0, i * 1.7)), `s${1 + (i % 4)}`, 'head', 1.15); }
      eyes(K, (x, y, off, p) => T.F(x, y, off + 0.011, p), happy(0.1, 0.078, 0.042, 0.048, 0.021)); lashes(K, (x, y, off, p) => T.F(x, y, off + 0.011, p), [[0.13, 0.112, 0.158, 0.128], [0.139, 0.096, 0.168, 0.104]]); K.ball(H(0, -0.004, 0.0), [0.058, 0.058, 0.02], 'hole', 'head'); K.ball(H(0, -0.034, 0.03, 0.5), [0.026, 0.026, 0.018], 'tongue', 'head');
      bow(K, H(0.13, 0.215, 0.05, -0.15, 0.2, -0.45), 0.075, 's2', 's4', 'head');
    },
  },
  // three scoops in a waffle cup
  icecream: {
    tone: '#ffa8cc', mats: { hole: LIGHT, cut: ['#8a1f52', 0.6], tongue: ['#ff4f7a', 0.4] },
    build: (K) => {
      const cup = turned(K, [[0.07, -0.212], [0.13, -0.204], [0.2, -0.07], [0.216, -0.03], [0.2, -0.02]], { c: 'waffle', sh: fade(1.54, 1.72, 0.8, 1.02) }, { n: K.hi ? 8 : 5 }); if (K.hi) for (const s of [1, -1]) around(11, (a) => K.tube([0, 0.5, 1].map((t) => cup.S(a + s * t * 0.75, lerp(-0.2, -0.04, t), 0.001)), 0.0055, 'line', 'head', { n: 5, m: 4 }));
      const { F, S } = turned(K, [[0.16, -0.03], [0.222, -0.03], [0.24, 0.0], [0.232, 0.08], [0.175, 0.17], [0.07, 0.212], [0, 0.216]], { c: 'straw', sh: (p) => lerp(0.86, 1.05, sstep(1.7, 1.93, p.y)) * (1 + 0.04 * sin(p.x * 80 + p.y * 60) * sin(p.z * 70)) }, { n: K.hi ? 16 : 7 }); wrap(K, S, (a) => -0.03 - 0.05 * pow(0.5 + 0.5 * sin(a * 7 + 0.7 * sin(a * 3)), 1.4), 0.004, (a) => 0.004, { c: 'straw', sh: 1.02 }, { n: K.hi ? 5 : 2, m: K.hi ? 60 : 20, th: 0.024 });
      const scoop = (m, r, c, n) => { K.ball(m, [r, r * 0.92, r], { c, sh: (p) => 1 + 0.05 * sin(p.x * 90 + p.y * 70) * sin(p.z * 80) }, 'head'); K.lathe([[r * 0.86, -r * 0.72], [r * 1.14, -r * 0.62], [r * 1.12, -r * 0.4], [r * 0.9, -r * 0.3]], m, { c, sh: 1.02 }, 'head', { wob: (a) => 1 + 0.05 * sin(a * n) }); };
      scoop(H(0.008, 0.275, -0.012), 0.142, 'mint', 9); scoop(H(-0.014, 0.42, -0.008), 0.106, 'choc', 8); K.lathe([[0.1, 0.0], [0.092, 0.03], [0.05, 0.062], [0, 0.07]], H(-0.014, 0.47, -0.008), 'cream', 'head', { wob: (a, t) => 1 + 0.16 * (1 - t) * sin(a * 6) }); K.ball(H(-0.012, 0.562, -0.004), 0.034, 'cherry', 'head'); K.tube([hv(-0.01, 0.59, -0.004), hv(0.0, 0.622, -0.004), hv(0.03, 0.645, 0)], 0.0042, 'stem', 'head');
      if (K.hi) for (let i = 0; i < 18; i++) { const a = i * 2.4, b = 0.5 + (i % 5) * 0.2; sprinkle(K, H(0.008 + sin(a) * sin(b) * 0.144, 0.275 + cos(b) * 0.133, -0.012 + cos(a) * sin(b) * 0.144, 0, a, 0.8 * sin(i)), i % 3 ? (i % 2 ? 's1' : 's2') : 'cherry', 'head', 0.9); } K.tube([hv(0.1, 0.38, -0.02), hv(0.17, 0.5, -0.03), hv(0.205, 0.57, -0.035)], 0.0165, 'waffle', 'head');
      eyes(K, F, oval(0.092, 0.108, 0.033, 0.042), { only: 1 }); eyes(K, F, happy(0.09, 0.088, 0.041, 0.042, 0.02), { only: -1 }); carve(K, F, grin(0.034, 0.062, 0.044, { up: 0.02, lop: 0.12 })); patch(K, F, oval(0.02, 0.008, 0.02, 0.0165), 'tongue', 0.013);
    },
  },
  // a slice, cheese and all, in flying goggles
  pizza: {
    tone: '#f2c04e', mats: { hole: EMBER, cut: ['#7a2a10', 0.6] },
    build: (K) => {
      const rim = sides([[HALF, 0.15], [-PI / 6, 0.14], [(-PI * 5) / 6, 0.14]], 9), { F } = pillow(K, rim, 0.088, { c: 'cheese', sh: fade(1.52, 1.86, 0.88, 1.04) }, { pw: 4, y: 0.012 });
      K.tube([[-0.262, 0.128, 0], [-0.18, 0.162, 0.012], [0, 0.176, 0.016], [0.18, 0.162, 0.012], [0.262, 0.128, 0]].map((q) => hv(...q)), (t) => 0.062 * pow(sin(PI * (0.1 + 0.8 * t)), 0.3), { c: 'crust', sh: (p) => 0.98 + 0.08 * sin(p.x * 60) }, 'head', { flat: 1.35, m: K.hi ? 12 : 6 });
      for (const z of [1, -1]) for (const [x, y, r] of z > 0 ? [[-0.172, 0.085, 0.036], [0.018, 0.09, 0.028], [0.13, -0.035, 0.03], [-0.045, -0.165, 0.026]] : [[-0.1, 0.06, 0.05], [0.1, 0.05, 0.05], [0.0, -0.08, 0.046]]) { const q = F(x, y, 0.001); if (z < 0) q.z = 0.024 - q.z; K.cyl(new THREE.Matrix4().setPosition(q).multiply(M(0, 0, 0, HALF * z)), r, r * 0.92, 0.012, 'pep', 'head', { bevel: 0.3 }); }
      for (const [x, y, l] of [[-0.115, -0.1, 0.055], [0.1, -0.135, 0.05], [0.0, -0.225, 0.045]]) K.tube([hv(x, y + 0.03, 0.03), hv(x, y - l * 0.5, 0.045), hv(x, y - l, 0.04)], (t) => 0.017 + 0.007 * t, 'cheese', 'head');
      eyes(K, F, lidded(0.083, 0.034, 0.04, 0.044, { lid: 0.22, tilt: 0.24 })); brow(K, F, [[0.036, 0.088], [0.084, 0.108], [0.128, 0.1]], 0.0095); brow(K, F, [[-0.034, 0.056], [-0.084, 0.076], [-0.13, 0.094]], 0.0095); carve(K, F, grin(-0.058, 0.076, 0.042, { up: 0.018, lop: 0.22, full: 0.4 }));
      K.lathe([[0.19, 0.17], [0.2, 0.185], [0.19, 0.24], [0.13, 0.295], [0, 0.312]], H(0, 0, 0, 0, 0, 0, 1, 1, 0.62), { c: 'leather', sh: fade(1.9, 2.05, 0.86, 1.06) }, 'head'); K.lathe([[0.19, 0.165], [0.208, 0.172], [0.208, 0.196], [0.19, 0.204]], H(0, 0, 0, 0, 0, 0, 1, 1, 0.64), 'fleece', 'head');
      K.both((s) => { const m = H(0.064 * s, 0.222, 0.115, -0.3, 0.24 * s); K.cyl(m.clone().multiply(M(0, 0, -0.018, HALF)), 0.056, 0.052, 0.04, 'brass', 'head', { bevel: 0.15 }); K.ball(m.clone().multiply(M(0, 0, 0.02)), [0.043, 0.043, 0.014], 'lens', 'head'); K.block(m.clone().multiply(M(-0.013, 0.013, 0.0335, 0, 0, 0.7)), 0.024, 0.007, 0.003, 'fleece', 'head', 0.3); K.sheet(5, 3, (u, v, p) => p.copy(hv((0.206 + 0.03 * sin(u * 2)) * s, 0.18 - 0.2 * u, (v - 0.5) * 0.1 * (1 - 0.35 * u))), 'leather', 'head', { th: 0.02 }); });
    },
  },
  // a bushy head on a thick stalk, masked
  broccoli: {
    tone: '#a8d878', mats: { hole: ['#ffe45a', 0.5, 0, '#ffa81a'], cut: ['#4a7a2c', 0.6] },
    build: (K) => {
      const { F, S } = turned(K, [[0.08, -0.205], [0.15, -0.195], [0.178, -0.1], [0.18, 0.0], [0.195, 0.09], [0.17, 0.15], [0, 0.16]], { c: 'stem', sh: fade(1.54, 1.88, 0.84, 1.05) }, { wob: (a, y) => 1 + 0.018 * sin(a * 7) });
      wrap(K, S, (a) => -0.02 + 0.03 * sstep(0.4, 1.4, abs(a)), (a) => 0.088 - 0.03 * sstep(0.5, 1.5, abs(a)), 0.009, 'mask', { n: K.hi ? 6 : 3 }); eyes(K, F, lidded(0.082, 0.036, 0.042, 0.038, { lid: 0.12, tilt: 0.1 }), { off: 0.014, cut: 'mask' }); for (const s of [1, -1]) look(K, F, 0.082 * s + 0.018, 0.024, 0.0155, 0.019, 0.024, 'mask'); carve(K, F, grin(-0.076, 0.07, 0.034, { up: 0.012, lop: 0.42, top: [[0.018, 0.04, 0.017]] }));
      const clump = (x, y, z, r, c) => { K.ball(H(x, y, z), r, { c, sh: (p) => lerp(0.8, 1.06, sstep(1.745 + y - r, 1.745 + y + r * 0.8, p.y)) }, 'head'); if (K.hi) for (let i = 0; i < 9; i++) { const a = i * 2.4 + x * 30, b = 0.3 + (i % 5) * 0.32; K.ball(H(x + sin(a) * sin(b) * r * 0.86, y + cos(b) * r * 0.86, z + cos(a) * sin(b) * r * 0.86), r * 0.36, i % 3 ? c : 'tip', 'head', { n: 4 }); } };
      around(8, (a, i) => clump(sin(a) * 0.2, 0.152 + 0.016 * (i % 2), cos(a) * 0.185 - 0.01, 0.082 + 0.008 * (i % 3), i % 2 ? 'floret' : 'deep'), 0.39); around(5, (a, i) => clump(sin(a) * 0.115, 0.25, cos(a) * 0.105 - 0.01, 0.092, i % 2 ? 'deep' : 'floret'), 0.3); clump(0, 0.315, -0.01, 0.09, 'floret');
      const b = S(PI, 0.03, 0.01); K.both((s) => K.tuft(b.clone().add(V(0.012 * s, 0, 0)), [0.35 * s, -0.5, -0.75], 0.18, 0.022, 'mask', 'head', { flat: 0.35, g: [0.1 * s, -0.4, 0] })); K.ball(new THREE.Matrix4().setPosition(b), 0.022, 'mask', 'head');
    },
  },
  // a crunchy taco, stuffed to the top
  taco: {
    tone: '#eeb552', mats: { hole: EMBER, cut: ['#6a2c0c', 0.7], bake: ['#d8963a', 0.75], tongue: ['#ff5a4a', 0.4] },
    build: (K) => {
      const rim = (t) => pow(pow(1 / 0.246, 7) + pow(max(0, sin(t)) / 0.075, 7), -1 / 7), { F } = pillow(K, rim, 0.112, { c: 'shell', sh: fade(1.54, 1.84, 0.86, 1.05) }, { pw: 3, y: 0.036 });
      for (const [x, y, r] of [[-0.17, -0.02, 0.014], [0.18, 0.03, 0.012], [0.06, -0.175, 0.012], [-0.09, -0.15, 0.01], [0.155, -0.09, 0.013], [-0.2, 0.06, 0.01]]) stick(K, F, x, y, [r * 1.2, r, 0.004], 'bake', 0);
      for (const z of [0.06, 0.005, -0.055]) K.sheet(3, K.hi ? 34 : 12, (u, v, p) => { const x = lerp(-0.215, 0.215, v), h = 0.085 * pow(cos(x * 5.6), 0.5) * u; return p.copy(hv(x, 0.09 + h + 0.012 * u * sin(v * 26 + z * 60), z + 0.018 * u * sin(v * 31 + z * 40))); }, { c: 'lettuce', sh: fade(1.82, 1.92, 0.85, 1.08) }, 'head', { th: 0.01 });
      for (let i = 0; i < (K.hi ? 11 : 6); i++) { const n = K.hi ? 10 : 5, x = lerp(-0.17, 0.17, i / n); K.block(H(x, 0.165 + 0.02 * cos(x * 8) + 0.012 * (i % 2), 0.028 * (i % 3 - 1), i, i * 0.7, i * 1.3), 0.046, 0.04, 0.04, i % 3 === 1 ? 'meat' : 'tomato', 'head', 0.3); } if (K.hi) for (let i = 0; i < 15; i++) { const x = lerp(-0.18, 0.18, i / 14); K.tube([hv(x - 0.02, 0.185, 0.05 * sin(i * 3)), hv(x, 0.215 + 0.012 * sin(i * 2), 0.04 * sin(i * 3 + 1)), hv(x + 0.024, 0.18, 0.075 * cos(i))], 0.0058, 'cheese', 'head', { n: 4, m: 4 }); }
      eyes(K, F, happy(0.088, 0.004, 0.044, 0.05, 0.022)); carve(K, F, grin(-0.05, 0.1, 0.09, { up: 0.022, full: 0.5 })); patch(K, F, oval(0, -0.118, 0.042, 0.017), 'tongue', 0.013);
      const L = H(0.17, 0.2, 0.05, -0.1, -0.35, -0.5); K.sheet(5, K.hi ? 16 : 7, (u, v, p) => { const a = lerp(0, PI, v), r = lerp(0.004, 0.085, u); return p.set(cos(a) * r, sin(a) * r, 0).applyMatrix4(L); }, 'lime', 'head', { th: 0.03, cols: [[0.8, 'lime'], [0.88, 'pith'], [1, 'rind']] }); if (K.hi) for (let i = 1; i < 5; i++) K.tube([0.012, 0.062].map((r) => V(cos((i / 5) * PI) * r, sin((i / 5) * PI) * r, 0.016).applyMatrix4(L)), 0.003, 'pith', 'head', { n: 2, m: 4 });
    },
  },
  // a fat carrot in a captain's cap
  carrotcap: {
    tone: '#ff8f3a', mats: { hole: LIGHT, cut: ['#a83c0c', 0.6] },
    build: (K) => {
      const { F, S } = turned(K, [[0, -0.222], [0.07, -0.21], [0.132, -0.15], [0.186, -0.03], [0.212, 0.09], [0.19, 0.165], [0, 0.18]], { c: 'carrot', sh: fade(1.53, 1.86, 0.82, 1.06) }, { wob: (a, y) => 1 + 0.012 * sin(y * 90) });
      for (const [a, y, l] of [[1.35, 0.03, 0.5], [-1.2, -0.06, 0.45], [2.4, 0.07, 0.6], [-2.2, 0.0, 0.6], [3.1, -0.09, 0.5], [0.95, -0.12, 0.35], [-1.0, 0.075, 0.3]]) K.tube([-1, -0.33, 0.33, 1].map((t) => S(a + t * l * 0.5, y - 0.004 * t * t, 0.0005)), 0.0052, 'ridge', 'head', { n: 5, m: 5 });
      eyes(K, F, lidded(0.084, 0.024, 0.04, 0.046, { lid: 0.34, tilt: 0.1 })); brows(K, F, [[0.036, 0.062], [0.086, 0.076], [0.132, 0.08]], 0.0125); carve(K, F, grin(-0.066, 0.07, 0.03, { up: 0.01, full: 0.35 }));
      const m = H(0, 0.062, -0.012, -0.12, 0, 0, 1.24, 1.06, 1.24), at = (...q) => m.clone().multiply(M(...q)); K.lathe([[0.152, 0.075], [0.162, 0.082], [0.164, 0.118], [0.176, 0.136], [0.19, 0.17], [0.172, 0.205], [0.128, 0.226], [0.06, 0.234], [0, 0.23]], m, { c: 'sash', sh: fade(1.88, 2.02, 0.9, 1.04) }, 'head'); K.lathe([[0.163, 0.078], [0.17, 0.082], [0.17, 0.12], [0.163, 0.124]], m, 'peak', 'head', { crisp: true }); K.tube([-0.9, -0.45, 0, 0.45, 0.9].map((a) => V(sin(a) * 0.173, 0.1 - 0.008 * cos(a), cos(a) * 0.173).applyMatrix4(m)), 0.0065, 'gold', 'head'); K.both((s) => K.ball(at(sin(0.95) * 0.172 * s, 0.1, cos(0.95) * 0.172), 0.012, 'gold', 'head'));
      const B = at(0, 0.092, 0.135, 0.22); K.sheet(5, K.hi ? 18 : 8, (u, v, p) => { const a = lerp(-1.1, 1.1, v), r = lerp(0.03, 0.115, u); return p.set(sin(a) * r * 1.2, -0.03 * u * u + 0.012 * cos(a) * u, cos(a) * r).applyMatrix4(B); }, 'peak', 'head', { th: 0.013 });
      K.cyl(at(0, 0.155, 0.184, HALF + 0.12), 0.03, 0.028, 0.01, 'gold', 'head'); K.leaf(at(0, 0.137, 0.197), 0.038, 0.022, 'leaf', 'head', { curl: 0.1 });
      for (const [a, t, l] of [[0, 0.1, 0.24], [1.1, 0.5, 0.2], [2.3, 0.62, 0.19], [3.4, 0.5, 0.22], [4.5, 0.62, 0.19], [5.5, 0.48, 0.2]]) { const base = at(0, 0.225, 0, 0, a, 0).multiply(M(0, 0, 0.01, t, 0, 0)); K.tube([0, 0.35, 0.7, 1].map((k) => V(0, l * k, 0.1 * k * k * t).applyMatrix4(base)), (k) => 0.0072 * (1 - 0.6 * k), 'leaf', 'head'); for (let j = 0; j < (K.hi ? 6 : 3); j++) { const k = 0.35 + (j / (K.hi ? 6 : 3)) * 0.62; for (const s of [1, -1]) K.leaf(base.clone().multiply(M(0, l * k, 0.1 * k * k * t, 0.2, 0, -s * 1.0)), 0.062 * (1.15 - 0.55 * k), 0.026, j % 2 ? 'leaf' : 'deep', 'head', { curl: 0.5, n: K.hi ? 4 : 2 }); } K.leaf(base.clone().multiply(M(0, l * 0.96, 0.1 * t, 0.25)), 0.05, 0.026, 'leaf', 'head', { n: 4 }); }
    },
  },
  // corn on the cob, peeking out of its husk
  corncob: {
    tone: '#f6cf4a', mats: { hole: EMBER, cut: ['#6e3a06', 0.6] },
    build: (K) => {
      const n = K.hi ? 31 : 11, { F, S } = turned(K, [[0.09, -0.21], [0.16, -0.2], [0.196, -0.09], [0.198, 0.08], [0.175, 0.23], [0.11, 0.33], [0, 0.365]], { c: 'kernel', sh: (p) => 1 }, { n, m: K.hi ? 44 : 16, bump: (i, j) => (K.hi ? (i % 2 && j % 2 ? 0.007 : i % 2 || j % 2 ? -0.003 : -0.007) : 0) });
      eyes(K, F, oval(0.066, 0.052, 0.029, 0.041), { off: 0.01 }); carve(K, F, grin(-0.036, 0.082, 0.06, { up: 0.026, top: [[-0.025, -0.002, 0.03], [0.002, 0.025, 0.03]] }), { off: 0.01 });
      for (let k = 0; k < 7; k++) { const a = lerp(0.95, TAU - 0.95, k / 6), l = k % 2 ? 0.36 : 0.44, w = k % 2 ? 0.44 : 0.52; K.sheet(K.hi ? 9 : 4, K.hi ? 6 : 2, (u, v, p) => { const s = (v - 0.5) * 2, y = -0.205 + l * u; return S(a + s * w * pow(sin(PI * (0.2 + 0.79 * u)), 0.7), min(0.3, y), 0.014 + 0.008 * (k % 2) + 0.12 * pow(max(0, u - 0.45), 1.8) + 0.008 * s * s, p); }, { c: k % 2 ? 'deep' : 'husk', sh: (p) => lerp(0.85, 1.08, sstep(1.55, 1.95, p.y)) }, 'head', { th: 0.009 }); }
      for (let k = 0; k < (K.hi ? 15 : 6); k++) { const a = k * 2.4; K.tuft(hv(sin(a) * 0.022, 0.35, cos(a) * 0.022), [sin(a) * 0.6, 1, cos(a) * 0.6], 0.17, 0.0105, 'silk', 'head', { g: [sin(a) * 0.5, -0.8, cos(a) * 0.5], tip: 0.3 }); }
    },
  },
  // the first of them: a carved pumpkin, ten fat ribs and a candle inside
  pumpkin: {
    tone: '#ff8a26', mats: { pump: ['#ff861f', 0.5], stem: ['#7a9a3a', 0.85], hole: ['#ffd84a', 0.6, 0, '#ffae1a'], cut: ['#ffc36a', 0.7] },
    build: (K) => {
      const rib = (a) => 1 - 0.105 * pow(1 - abs(sin(a * 5)), 2.2), at = (a, b, off = 0, p = V()) => { const r = (0.222 + off) * rib(a); return p.copy(hv(sin(b) * sin(a) * r * 1.08, cos(b) * (0.194 + off) * (1 - 0.12 * pow(abs(cos(b)), 8)) + 0.006, sin(b) * cos(a) * r * 1.04 - 0.002)); }, F = (x, y, off, p) => at(x / 0.215, HALF - y / 0.194, off, p);
      K.sheet(K.hi ? 20 : 8, K.hi ? 60 : 20, (u, v, p) => at((v * 2 - 1) * PI, lerp(0.02, PI - 0.05, u), 0, p), { c: 'pump', sh: (p) => (0.72 + 0.34 * pow(abs(sin(Math.atan2(p.x, p.z - 0.01) * 5)), 0.6)) * lerp(0.82, 1.05, sstep(1.56, 1.86, p.y)) }, 'head', { th: 0.004, loop: true });
      eyes(K, F, [[0.032, 0.018], [0.115, 0.03], [0.094, 0.1], [0.06, 0.075]], { rim: 0.0085 }); carve(K, F, [[-0.018, -0.022], [0.018, -0.022], [0, 0.008]], { rim: 0.006 }); carve(K, F, [[-0.13, -0.035], [-0.085, -0.052], [-0.07, -0.036], [-0.05, -0.058], [-0.018, -0.063], [-0.006, -0.043], [0.02, -0.043], [0.03, -0.063], [0.055, -0.057], [0.075, -0.038], [0.09, -0.051], [0.13, -0.035], [0.1, -0.09], [0.066, -0.108], [0.05, -0.09], [0.022, -0.09], [0.012, -0.115], [-0.03, -0.114], [-0.066, -0.106], [-0.1, -0.09]], { rim: 0.007 });
      K.lathe([[0.062, 0.168], [0.042, 0.19], [0.032, 0.22], [0.028, 0.265], [0.036, 0.285], [0, 0.29]], H(0, 0, 0), { c: 'stem', sh: fade(1.92, 2.03, 0.8, 1.1) }, 'head', { wob: (a, t) => 1 + 0.16 * (1 - t * 0.6) * cos(a * 5), bend: (v, t) => { v.x += 0.045 * t * t; v.z -= 0.02 * t * t; } });
      K.tube(Array.from({ length: 16 }, (_, i) => { const t = i / 15, a = t * 12; return hv(0.05 + 0.13 * t + 0.022 * sin(a), 0.2 + 0.03 * sin(t * 3) - 0.05 * t + 0.02 * cos(a), 0.06 * t + 0.02 * cos(a)); }), 0.0052, 'vine', 'head'); for (const [a, s, r] of [[2.2, 0.12, -0.9], [-1.0, 0.1, 0.8]]) leafy(K, H(sin(a) * 0.045, 0.196, cos(a) * 0.045, 0, a, 0).multiply(M(0, 0, 0, 1.2, 0, r * 0.3)), s, 'leaf', 'vine', 'head');
    },
  },
  // a fat toadstool
  mushroom: {
    tone: '#f3e2c4', mats: { hole: ['#d2ff7a', 0.4, 0, '#6ad020'], cut: ['#5a4030', 0.7] },
    build: (K) => {
      const { F } = turned(K, [[0, -0.205], [0.12, -0.2], [0.188, -0.13], [0.192, -0.02], [0.175, 0.08], [0.16, 0.16], [0, 0.18]], { c: 'stalk', sh: fade(1.54, 1.84, 0.86, 1.02) }, {}); eyes(K, F, lidded(0.082, 0.004, 0.044, 0.044, { lid: -0.12, tilt: -0.24 })); lashes(K, F, [[0.114, -0.012, 0.136, -0.024, 0.006]]); carve(K, F, grin(-0.072, 0.052, 0.028, { up: 0.018 })); K.both((s) => stick(K, F, 0.13 * s, -0.062, [0.026, 0.017, 0.006], 'pink', 0));
      const m = H(0, 0.032, -0.014, -0.1, 0, 0.05), k = 1.04; K.lathe([[0.15, 0.075], [0.22, 0.066], [0.3, 0.058], [0.336, 0.068], [0.345, 0.092], [0.33, 0.14], [0.285, 0.2], [0.205, 0.258], [0.11, 0.29], [0, 0.302]], m, { c: 'cap', sh: fade(1.83, 2.06, 0.8, 1.06) }, 'head', { n: K.hi ? 34 : 14, wob: (a, t) => 1 + 0.018 * sin(a * 3 + 1) }); if (K.hi) around(40, (a) => K.sheet(2, 1, (u, v, p) => p.set(sin(a + (v - 0.5) * 0.03) * lerp(0.15, 0.325, u), 0.068 - 0.013 * sin(u * PI) - (v ? 0.004 : 0) - 0.006 * u, cos(a + (v - 0.5) * 0.03) * lerp(0.15, 0.325, u)).applyMatrix4(m), 'gill', 'head', { th: 0.006 })); K.lathe([[0.3, 0.055], [0.15, 0.064]], m, 'gill', 'head');
      for (const [b, a, r] of [[0.06, 0, 0.05], [0.62, 0.35, 0.046], [0.68, 1.6, 0.05], [0.6, 2.9, 0.045], [0.66, 4.2, 0.05], [0.64, 5.35, 0.04], [1.12, 0.95, 0.036], [1.1, -0.2, 0.032], [1.15, 2.2, 0.038], [1.12, 3.5, 0.034], [1.15, 4.85, 0.036], [1.1, 5.75, 0.03]]) { const y = 0.092 + 0.21 * pow(cos(b), 0.85), R = 0.342 * pow(sin(b), 0.8); K.ball(m.clone().multiply(M(sin(a) * R, y, cos(a) * R, 0, a, 0)).multiply(M(0, 0, 0, b * 0.95)), [r, r * 0.3, r], 'spot', 'head'); }
    },
  },
  // His Majesty the pineapple
  pineking: {
    tone: '#f4b63a', mats: { hole: LIGHT, cut: ['#7a3c0c', 0.6] },
    build: (K) => {
      const N = K.hi ? 17 : 8, { F, S } = turned(K, [[0.08, -0.208], [0.16, -0.194], [0.216, -0.08], [0.214, 0.06], [0.17, 0.165], [0.08, 0.205], [0, 0.21]], { c: 'skin', sh: fade(1.54, 1.9, 0.84, 1.06) }, { n: N, m: K.hi ? 32 : 16, bump: (i, j) => ((i + j) % 2 ? 0.008 : -0.008) });
      if (K.hi) for (let r = 0; r < 8; r++) for (let i = 0; i < 16; i++) { const a = ((i + (r % 2) * 0.5) / 16) * TAU, y = -0.165 + r * 0.043; if (cos(a) > 0.52 && y < 0.115) continue; const q = S(a, y, 0.004); K.ball(new THREE.Matrix4().setPosition(q).multiply(M(0, 0, 0, 0, a, 0)), [0.012, 0.009, 0.007], 'eye', 'head', { n: 3 }); }
      eyes(K, F, lidded(0.086, 0.02, 0.044, 0.044, { lid: -0.02, tilt: 0.02 }), { off: 0.013 }); brows(K, F, [[0.04, 0.06], [0.086, 0.09], [0.138, 0.078]], 0.0105, 'cut', 0.016); carve(K, F, grin(-0.07, 0.07, 0.036, { up: 0.016, lop: 0.22 }), { off: 0.013 });
      const m = H(0, 0.05, -0.006, -0.08); K.lathe([[0.176, 0.07], [0.196, 0.076], [0.202, 0.12], [0.194, 0.126], [0.178, 0.124]], m, 'gold', 'head', { crisp: true }); for (const y of [0.078, 0.122]) K.ring(m.clone().multiply(M(0, y, 0, HALF)), 0.199, 0.009, 'gold', 'head'); around(8, (a, i) => { const q = m.clone().multiply(M(sin(a) * 0.202, 0.118, cos(a) * 0.202, 0, a, 0)); K.plate(shapeOf([[-0.042, -0.01], [0.042, -0.01], [0.021, 0.035], [0, i % 2 ? 0.062 : 0.085], [-0.021, 0.035]]), 0.014, q.clone().multiply(M(0, 0, 0, 0.14)), 'gold', 'head', 0.004); K.ball(q.clone().multiply(M(0, i % 2 ? 0.07 : 0.094, 0.012)), 0.013, i % 2 ? 'gem2' : 'gem', 'head'); K.ball(m.clone().multiply(M(sin(a) * 0.203, 0.099, cos(a) * 0.203, 0, a, 0)), i % 2 ? [0.012, 0.012, 0.008] : [0.02, 0.018, 0.012], i % 2 ? 'gem2' : 'gem', 'head', { e: 0.8 }); });
      for (const [n, t, l, y, c] of [[8, 1.0, 0.18, 0.15, 'deep'], [7, 0.66, 0.24, 0.165, 'leaf'], [6, 0.36, 0.3, 0.175, 'deep'], [4, 0.12, 0.34, 0.18, 'leaf']]) around(n, (a) => K.leaf(m.clone().multiply(M(sin(a) * 0.03, y, cos(a) * 0.03, 0, a, 0)).multiply(M(0, 0, 0, t)).multiply(M(0, 0, 0, 0, PI, 0)), l, 0.066, { c, sh: fade(1.95, 2.22, 0.82, 1.1) }, 'head', { curl: 0.75, fold: -0.4, tip: 0.85 }), t * 2);
    },
  },
  // a radish that shines
  rainbowroot: {
    tone: '#ff7ac4', mats: { hole: ['#ffffff', 0.3, 0, '#8ad8ff'], cut: ['#8a1060', 0.5, 0, '#30041e'] },
    build: (K) => {
      const { F, S } = turned(K, [[0, -0.222], [0.045, -0.212], [0.14, -0.16], [0.218, -0.03], [0.21, 0.085], [0.13, 0.17], [0, 0.185]], { c: 'bulb', sh: fade(1.56, 1.88, 0.8, 1.08) }, {}); wrap(K, S, -0.2205, (a) => -0.142 + 0.014 * sin(a * 7), 0.004, 'root', { th: 0.006, n: 4 });
      eyes(K, F, lidded(0.085, 0.024, 0.044, 0.054, { lid: 0.8, tilt: 0.12 }), { pupil: place(starShape(0.024, 0.4, 4), 0.085, 0.026) }); lashes(K, F, [[0.112, 0.068, 0.134, 0.098], [0.126, 0.048, 0.158, 0.066]]); carve(K, F, grin(-0.056, 0.1, 0.062, { up: 0.036 }));
      const m = H(0, 0.058, -0.006, -0.08); K.lathe([[0.166, 0.082], [0.19, 0.088], [0.192, 0.112], [0.17, 0.118]], m, 'gold', 'head', { crisp: true }); around(9, (a, i) => { const h = i === 0 ? 0.075 : 0.05; K.lathe([[0.02, 0], [0.018, 0.02], [0.006, h * 0.85], [0, h]], m.clone().multiply(M(sin(a) * 0.185, 0.112, cos(a) * 0.185)), 'gold', 'head', { n: 6 }); K.ball(m.clone().multiply(M(sin(a) * 0.185, 0.116 + h, cos(a) * 0.185)), 0.012, `r${1 + (i % 6)}`, 'head'); });
      ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'].forEach((c, i) => { const a = lerp(-1.25, 1.25, i / 5), l = 0.32 - 0.05 * abs(i - 2.5) * 0.6; K.leaf(m.clone().multiply(M(sin(a) * 0.03, 0.115, -0.01, -0.12, 0, -a * 0.72)), l, 0.086, c, 'head', { curl: 0.35, fold: 0.2 }); K.leaf(m.clone().multiply(M(sin(a) * 0.03, 0.11, -0.03, -0.5, 0, -a * 0.6 + 0.1)), l * 0.8, 0.074, `r${6 - i}`, 'head', { curl: 0.5, fold: 0.2 }); });
    },
  },
  // a flaky croissant under a wide hat
  croissant: {
    tone: '#eab05c', mats: { hole: EMBER, cut: ['#7a3a10', 0.7] },
    build: (K) => {
      const seg = (x) => abs(((x * 3.1 + 10.5) % 1) - 0.5) * 2, { F } = lump(K, [0.236, 0.178, 0.178], { c: 'crust', sh: (p) => lerp(0.62, 1.08, pow(1 - pow(seg((p.x) / 0.236), 5), 1)) * lerp(0.86, 1.04, sstep(1.58, 1.88, p.y)) }, { pw: 2.1, m: K.hi ? 60 : 18, wob: (x) => 1 - 0.07 * pow(seg(x), 4) });
      K.both((s) => { const P = [hv(0.16 * s, 0.03, 0.03), hv(0.245 * s, -0.02, 0.055), hv(0.272 * s, -0.11, 0.1), hv(0.225 * s, -0.19, 0.15)]; K.tube(P, (t) => lerp(0.115, 0.022, pow(t, 0.8)) * (1 - 0.1 * pow(abs(((t * 4) % 1) - 0.5) * 2, 4)), { c: 'crust', sh: (p) => lerp(0.72, 1.04, 0.5 + 0.5 * sin((p.y + abs(p.x) * 0.6) * 110)) * lerp(0.85, 1.05, sstep(1.55, 1.75, p.y)) }, 'head', { n: K.hi ? 20 : 7, m: K.hi ? 14 : 7 }); });
      eyes(K, F, lidded(0.082, 0.02, 0.046, 0.042, { lid: -0.05, tilt: 0.2, low: -0.62 })); brows(K, F, [[0.03, 0.026], [0.084, 0.05], [0.138, 0.06]], 0.0115); carve(K, F, grin(-0.07, 0.07, 0.03, { up: 0.012, lop: 0.2 })); K.tube([F(0.05, -0.082, 0.012), F(0.09, -0.09, 0.03), F(0.13, -0.088, 0.055)], 0.0045, 'gold', 'head', { n: 5, m: 5 });
      const m = H(0, 0.062, -0.012, -0.1, 0, 0.04, 1.22, 1.1, 1.2), at = (...q) => m.clone().multiply(M(...q)); K.sheet(6, K.hi ? 44 : 16, (u, v, p) => { const a = (v * 2 - 1) * PI, s = abs(sin(a)), r = lerp(0.14, lerp(0.31, 0.29, s), u); return p.set(sin(a) * r, 0.092 + 0.12 * pow(s, 2.4) * u * u - 0.018 * pow(abs(cos(a)), 2) * u, cos(a) * r).applyMatrix4(m); }, { c: 'hat', sh: fade(1.86, 2.04, 0.88, 1.1) }, 'head', { th: 0.017, loop: true, cols: [[0.9, 'hat'], [1, 'band']] });
      K.lathe([[0.15, 0.085], [0.15, 0.13], [0.146, 0.2], [0.132, 0.25], [0.1, 0.272], [0.04, 0.262], [0, 0.25]], m, { c: 'hat', sh: fade(1.9, 2.08, 0.88, 1.12) }, 'head', { wob: (a, t) => 1 - 0.14 * sstep(0.3, 1, t) * pow(abs(sin(a)), 6) - 0.1 * sstep(0.5, 1, t) * pow(max(0, cos(a)), 8) }); K.lathe([[0.15, 0.1], [0.156, 0.103], [0.155, 0.146], [0.148, 0.15]], m, 'band', 'head', { crisp: true }); K.cyl(at(0, 0.128, 0.158, HALF), 0.026, 0.023, 0.012, 'silver', 'head'); K.plate(starShape(0.024), 0.01, at(0, 0.128, 0.174), 'gold', 'head', 0.003);
    },
  },
  // a cupcake in its paper case
  cupcake: {
    tone: '#f3a9c8', mats: { hole: LIGHT, cut: ['#1c6a86', 0.6] },
    build: (K) => {
      const m = K.hi ? 56 : 18, { F } = turned(K, [[0.11, -0.21], [0.156, -0.205], [0.186, -0.1], [0.214, 0.03], [0.222, 0.075], [0.2, 0.085]], { c: 'wrap', sh: fade(1.54, 1.82, 0.84, 1.05) }, { n: K.hi ? 12 : 6, m, bump: (i, j) => (j % 2 ? 0.0055 : -0.0055) }); K.ring(H(0, 0.078, 0, HALF), 0.22, 0.01, 'wrap2', 'head', { n: K.hi ? 44 : 16 });
      eyes(K, F, place(heartShape(0.05), 0.085, 0.022, -0.12), { off: 0.011 }); carve(K, F, grin(-0.068, 0.062, 0.044, { up: 0.022 }), { off: 0.011 }); K.both((s) => stick(K, F, 0.142 * s, -0.052, [0.022, 0.014, 0.006], 'frost', 0.007));
      const L = 3.6, N = K.hi ? 84 : 30, at = (t, k = 0) => { const a = t * TAU * L, r = 0.168 * pow(1 - t, 0.82) + k; return hv(sin(a) * r + 0.012 * t, 0.1 + 0.32 * pow(t, 0.9), cos(a) * r - 0.004 - 0.02 * t); }; K.tube(Array.from({ length: N + 1 }, (_, i) => at(i / N)), (t) => 0.072 * (1 - 0.72 * t), { c: 'frost', sh: (p) => 0.94 + 0.08 * sin(Math.atan2(p.x, p.z) * 12 + p.y * 40) }, 'head', { n: N, m: K.hi ? 10 : 6 }); K.lathe([[0.2, 0.07], [0.14, 0.2], [0.07, 0.33], [0, 0.38]], H(0, 0, -0.004), { c: 'frost', sh: 0.86 }, 'head');
      K.ball(H(0.014, 0.448, -0.024), 0.044, 'cherry', 'head'); K.ball(H(0.0, 0.465, 0.013), [0.0085, 0.011, 0.004], 's4', 'head'); K.tube([hv(0.014, 0.486, -0.024), hv(0.026, 0.526, -0.026), hv(0.062, 0.556, -0.022)], 0.005, 'stem', 'head'); if (K.hi) for (let i = 0; i < 38; i++) { const t = 0.03 + (i / 38) * 0.86, q = at(t + 0.013 * sin(i * 3), 0.067 * (1 - 0.72 * t)); q.y += 0.018; sprinkle(K, new THREE.Matrix4().setPosition(q).multiply(M(0, 0, 0, 0, t * TAU * L, i * 1.7)), `s${1 + (i % 4)}`, 'head', 1.2); }
      bow(K, H(-0.19, 0.135, 0.12, -0.1, -0.75, 0.3), 0.082, 'bow', 's2', 'head');
    },
  },
  // a bagel of means
  bagel: {
    tone: '#e2a860', mats: { hole: EMBER, cut: ['#6a3412', 0.7] },
    build: (K) => {
      const T = hoop(K, 0.134, 0.108, { c: 'bagel', sh: (p) => lerp(0.8, 1.06, sstep(1.52, 1.9, p.y)) * (0.97 + 0.06 * sin(p.x * 40) * sin(p.y * 45)) }, { y: -0.002 }); K.ball(H(0, 0, 0), [0.04, 0.04, 0.012], 'cut', 'head');
      if (K.hi) for (let i = 0; i < 90; i++) { const t = i * 2.4, b = -0.2 + 3.5 * ((i * 0.618) % 1), q = T.at(b, t, 0.0), x = abs(q.x), y = q.y - 1.745; if (q.z > 0.02 && ((y > -0.08 && y < 0.17 && x < 0.16) || (y < -0.04 && x < 0.15))) continue; K.ball(new THREE.Matrix4().setPosition(q).multiply(M(0, 0, 0, 0.5, 0, i * 1.3)), [0.0068, 0.0115, 0.005], i % 4 ? 'seed' : 'poppy', 'head', { n: 4 }); }
      eyes(K, T.F, oval(0.092, 0.074, 0.03, 0.034), { only: 1 }); eyes(K, T.F, lidded(0.092, 0.07, 0.038, 0.038, { lid: 0.05, tilt: -0.05 }), { only: -1 }); brow(K, T.F, [[0.05, 0.142], [0.094, 0.156], [0.136, 0.14]], 0.0095, 'cut', 0.006); brow(K, T.F, [[-0.05, 0.096], [-0.094, 0.108], [-0.138, 0.1]], 0.0095, 'cut', 0.006); carve(K, T.F, grin(-0.132, 0.052, 0.026, { up: 0.014 }));
      const e = T.F(0.092, 0.074, 0.012); K.ring(new THREE.Matrix4().setPosition(e).multiply(M(0, 0, 0, -0.12, 0.2, 0)), 0.056, 0.0085, 'gold', 'head'); K.tube([e.clone().add(V(0.05, -0.02, -0.004)), hv(0.18, -0.03, 0.1), hv(0.19, -0.12, 0.09), hv(0.14, -0.21, 0.12)], 0.0036, 'gold', 'head'); K.both((s) => K.tube([T.F(0.012 * s, -0.082, 0.012), T.F(0.055 * s, -0.096, 0.014), T.F(0.105 * s, -0.078, 0.012), T.F(0.128 * s, -0.04, 0.012), T.F(0.108 * s, -0.022, 0.012)], (t) => 0.0165 * (1 - 0.72 * t), 'wax', 'head'));
      const m = H(0.02, 0.095, -0.004, -0.06, 0, -0.1, 1.02, 0.95, 1.02); K.lathe([[0.13, 0.126], [0.225, 0.122], [0.232, 0.13], [0.225, 0.14], [0.14, 0.142]], m, { c: 'hat', sh: 1.05 }, 'head'); K.lathe([[0.142, 0.13], [0.138, 0.2], [0.14, 0.3], [0.152, 0.372], [0.148, 0.38], [0, 0.378]], m, { c: 'hat', sh: fade(1.96, 2.2, 0.9, 1.35) }, 'head'); K.lathe([[0.144, 0.142], [0.15, 0.146], [0.147, 0.198], [0.14, 0.202]], m, 'band', 'head', { crisp: true }); K.tuft(V(0.13, 0.17, 0.07).applyMatrix4(m), [0.4, 1, -0.25], 0.21, 0.026, 'red', 'head', { flat: 0.3, g: [0.3, -0.25, -0.3] }); K.ball(m.clone().multiply(M(0.128, 0.172, 0.078)), 0.018, 'gold', 'head');
    },
  },
  // a gingerbread face piped with icing
  ginger: {
    tone: '#c9803e', mats: { bread: ['#cf8540', 0.85], hole: ['#ffe24a', 0.5, 0, '#ffa81a'] },
    build: (K) => {
      const rim = (t) => pow(pow(abs(cos(t)) / 0.238, 2.4) + pow(abs(sin(t)) / 0.205, 2.4), -1 / 2.4), { F } = pillow(K, rim, 0.112, { c: 'bread', sh: (p) => lerp(0.84, 1.05, sstep(1.54, 1.88, p.y)) * (0.98 + 0.05 * sin(p.x * 50) * sin(p.y * 47)) }, { pw: 4 });
      const N = K.hi ? 72 : 24; for (const z of [1, -1]) K.tube(Array.from({ length: N + 1 }, (_, i) => { const t = (i / N) * TAU, r = rim(t) * (0.845 + 0.035 * sin(t * 18)), q = F(cos(t) * r, sin(t) * r, 0.003); if (z < 0) q.z = 0.024 - q.z; return q; }), 0.0085, 'ice', 'head', { n: N, m: K.hi ? 6 : 4 });
      eyes(K, F, lidded(0.083, 0.02, 0.036, 0.042, { lid: 0.3, tilt: 0.04 }), { cut: 'ice', rim: 0.011 }); K.both((s) => K.tube([F(0.036 * s, 0.056, 0.01), F(0.084 * s, 0.07, 0.01), F(0.132 * s, 0.074, 0.01)], 0.0095, 'ice', 'head', { n: 6, m: K.hi ? 7 : 4 })); carve(K, F, band((x) => -0.068 - 1.4 * x * x, -0.066, 0.066, 0.0125), { cut: 'ice', rim: 0.01 }); K.both((s) => stick(K, F, 0.152 * s, -0.04, [0.022, 0.02, 0.014], 'red', 0.002));
      const m = H(0, 0.07, -0.004, -0.06, 0, 0, 1.1, 1, 1); K.lathe([[0.158, 0.05], [0.18, 0.07], [0.19, 0.15], [0.188, 0.26], [0.172, 0.35], [0.12, 0.415], [0, 0.435]], m, { c: 'hat', sh: fade(1.86, 2.22, 0.82, 1.1) }, 'head', { wob: (a, t) => 1 + 0.018 * sin(a * 13 + t * 20) }); if (K.hi) for (let i = 0; i < 90; i++) { const a = i * 2.399, t = (i + 0.5) / 90, y = 0.09 + 0.31 * t, r = 0.186 * (t > 0.7 ? Math.sqrt(1 - pow((t - 0.7) / 0.42, 2)) : 1); K.tuft(V(sin(a) * r, y, cos(a) * r).applyMatrix4(m), [sin(a), -0.75 + 0.5 * t, cos(a)], 0.052, 0.018, { c: i % 3 ? 'hat' : 'tuft', sh: 0.95 + 0.12 * (i % 2) }, 'head', { flat: 0.6, g: [0, -0.35, 0] }); }
      K.lathe([[0.17, 0.04], [0.196, 0.05], [0.2, 0.075], [0.18, 0.09]], m, 'ice', 'head', { wob: (a) => 1 + 0.02 * sin(a * 14) }); K.cyl(m.clone().multiply(M(0, 0.2, 0.192, HALF)), 0.05, 0.046, 0.014, 'gold', 'head'); for (const r of [0.7, -0.7]) K.tube([V(-0.034, 0, 0), V(0.034, 0, 0)].map((v) => v.applyMatrix4(m.clone().multiply(M(0, 0.2, 0.212, 0, 0, r)))), 0.0065, 'red', 'head'); K.tuft(V(0.17, 0.12, 0.04).applyMatrix4(m), [0.3, 1, 0], 0.26, 0.026, 'red', 'head', { flat: 0.6, g: [0.1, 0.05, -0.15], tip: 0.25 });
    },
  },
  // a birthday cake with its candles lit
  cakeroyale: {
    tone: '#ffd9e6', mats: { hole: LIGHT, cut: ['#a82a62', 0.6] },
    build: (K) => {
      const { F, S } = turned(K, [[0.16, -0.208], [0.212, -0.202], [0.22, -0.18], [0.22, 0.0], [0.22, 0.12], [0.206, 0.14], [0, 0.142]], { c: 'cake', sh: fade(1.54, 1.86, 0.88, 1.02) }, { n: K.hi ? 18 : 8 }); wrap(K, S, drips(0.112, 0.07, 6, 0.4), 0.1405, 0.012, 'pink', { n: K.hi ? 6 : 3, m: K.hi ? 60 : 20 }); K.lathe([[0, 0.142], [0.214, 0.146], [0, 0.156]], H(0, 0, 0), 'pink', 'head', { n: K.hi ? 32 : 14 });
      const pearls = (R, y, n, r) => { if (K.hi) around(n, (a) => K.ball(H(sin(a) * R, y, cos(a) * R), r, 'pearl', 'head', { n: 4 })); else K.ring(H(0, y, 0, HALF), R, r * 0.9, 'pearl', 'head'); }; pearls(0.226, -0.19, 30, 0.0125);
      eyes(K, F, lidded(0.086, -0.002, 0.04, 0.05, { lid: 0.5, tilt: -0.06 })); lashes(K, F, [[0.104, 0.026, 0.12, 0.056], [0.118, 0.018, 0.143, 0.042], [0.126, 0.004, 0.156, 0.018]]); carve(K, F, grin(-0.082, 0.058, 0.038, { up: 0.024 })); K.both((s) => patch(K, F, place(heartShape(0.019), 0.158 * s, -0.06), 'c2', 0.004));
      const tier = (R, y0, y1, c) => K.lathe([[R, y0], [R + 0.004, y0 + 0.01], [R + 0.004, y1 - 0.012], [R - 0.008, y1], [0, y1]], H(0, 0, 0), { c, sh: 1 }, 'head', { n: K.hi ? 32 : 14 }), edge = (R, y, h, n) => K.sheet(4, K.hi ? 64 : 18, (u, v, p) => { const a = v * TAU, d = h * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(a * n + sin(a * 2)), 1.6)), r = R + (u < 0.3 ? -0.03 * (1 - u / 0.3) : 0.006 * sin(PI * u)); return p.copy(hv(sin(a) * r, y + (u < 0.3 ? 0.006 : 0.006 - ((u - 0.3) / 0.7) * d), cos(a) * r)); }, 'pink', 'head', { th: 0.014, loop: true }); tier(0.142, 0.14, 0.245, 'frost'); edge(0.149, 0.241, 0.06, 6); tier(0.084, 0.245, 0.33, 'cake'); edge(0.09, 0.326, 0.05, 5); pearls(0.148, 0.156, 20, 0.011); pearls(0.09, 0.257, 14, 0.0095);
      around(5, (a, i) => candle(K, H(sin(a) * 0.182, 0.148, cos(a) * 0.182), `c${1 + (i % 3)}`, 'flame', 'head', 0.066), 0.35); around(3, (a, i) => candle(K, H(sin(a) * 0.115, 0.245, cos(a) * 0.115), `c${1 + ((i + 1) % 3)}`, 'flame', 'head', 0.058), 0.1); candle(K, H(0, 0.33, 0), 'c2', 'flame', 'head', 0.078); around(4, (a) => K.lathe([[0, 0], [0.018, 0.006], [0.024, 0.022], [0.012, 0.042], [0, 0.046]], H(sin(a) * 0.055, 0.33, cos(a) * 0.055), 'berry', 'head'), 0.6);
      K.plate(heartShape(0.034), 0.018, H(0, 0.196, 0.15), 'gold', 'head'); K.plate(heartShape(0.022), 0.022, H(0, 0.197, 0.153), 'berry', 'head');
    },
  },
  // a cookie with a ring of its own
  cosmiccookie: {
    tone: '#eeae5e', mats: { hole: ['#8ff4ff', 0.3, 0, '#1ab0e0'], cut: ['#33206a', 0.5, 0, '#140a38'] },
    build: (K) => {
      const rim = (t) => 0.232 * (1 + 0.018 * sin(t * 5) + 0.011 * sin(t * 11)), { F } = pillow(K, rim, 0.106, { c: 'dough', sh: (p) => lerp(0.84, 1.05, sstep(1.54, 1.9, p.y)) * (0.97 + 0.07 * sin(p.x * 55) * sin(p.y * 48)) }, { pw: 2.7 });
      const chip = (x, y, s, z) => { const q = F(x, y, -0.002); if (z < 0) q.z = 0.024 - q.z; K.lathe([[s, 0], [s * 0.92, s * 0.3], [s * 0.35, s * 0.62], [0, s * 0.7]], new THREE.Matrix4().setPosition(q).multiply(M(0, 0, 0, HALF * z)), 'chip', 'head', { n: 9 }); }; for (const [x, y, s] of [[-0.165, 0.08, 0.024], [0.0, 0.135, 0.028], [0.17, 0.075, 0.022], [-0.07, 0.17, 0.02], [0.095, 0.155, 0.024], [0.17, -0.08, 0.024], [-0.17, -0.07, 0.022], [0.0, -0.17, 0.024], [0.0, 0.03, 0.016]]) chip(x, y, s, 1); for (const [x, y, s] of [[0, 0, 0.03], [0.1, 0.09, 0.028], [-0.1, 0.07, 0.03], [0.07, -0.11, 0.028], [-0.09, -0.09, 0.026], [0.0, 0.16, 0.024]]) chip(x, y, s, -1);
      eyes(K, F, oval(0.083, 0.036, 0.042, 0.047), { pupil: moon(0.08, 0.037, 0.027, 0.5, 0.45, 2.1) }); carve(K, F, grin(-0.056, 0.092, 0.05, { up: 0.032, lop: 0.12 }));
      const R = H(0, 0.03, 0, HALF - 0.36, 0.26, 0); K.ring(R, 0.36, 0.015, 'ring', 'head', { flat: 0.4, n: K.hi ? 56 : 24 }); K.ring(R, 0.4, 0.0085, 'ring2', 'head', { flat: 0.4, n: K.hi ? 56 : 24 }); for (const [a, r] of [[0.7, 0.032], [2.9, 0.026], [4.9, 0.029]]) { K.ball(R.clone().multiply(M(cos(a) * 0.38, sin(a) * 0.38, 0, a, a, 0)), [r, r * 0.8, r], 'dough', 'head', { e: 0.8 }); K.ball(R.clone().multiply(M(cos(a) * 0.38 + r * 0.55, sin(a) * 0.38, r * 0.5)), r * 0.35, 'chip', 'head'); }
      spark(K, -0.2, 2.02, 0.05, 0.034, 'star', 'head');
    },
  },
};
