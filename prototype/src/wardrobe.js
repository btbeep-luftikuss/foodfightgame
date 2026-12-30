// (1.3) What costume pieces are made with: hats, hoods, capes, armour, tails, a pizza on your back.
// A Kit collects all the pieces of one outfit into a single skinned mesh that bends with the body and is drawn in
// one go with the body's own material (it was up to eleven separate stiff ones). Every piece says its colour by
// name (skin.mats) and which bone it hangs on; soft pieces (coats, capes, sleeves) are spread over several.
import * as THREE from 'three';
import { Builder, surface, onSheet, SHEET, BI, BONE_REST, HEAD_C, PAL_OWN, torsoPoint, torsoBones, armPoint, armBones, legPoint, legBones } from './human.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, HALF = Math.PI / 2;
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const spow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
export const lerp = (a, b, t) => a + (b - a) * t;
// Where: metres on the body (feet at 0, facing +z), turns, sizes; H: the same, from the middle of the head.
export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
export const H = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => M(HEAD_C.x + x, HEAD_C.y + y, HEAD_C.z + z, rx, ry, rz, sx, sy, sz);
export const hv = (x, y, z) => V(HEAD_C.x + x, HEAD_C.y + y, HEAD_C.z + z);
// Shapes to cut plates from
export const shapeOf = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
export const starShape = (r, inner = 0.48, n = 5) => shapeOf(Array.from({ length: n * 2 }, (_, i) => { const a = HALF + (i / (n * 2)) * TAU, R = i % 2 ? r * inner : r; return [Math.cos(a) * R, Math.sin(a) * R]; }));
export const heartShape = (r) => { const p = []; for (let i = 0; i < 22; i++) { const t = (i / 22) * TAU; p.push([(r * 16 * Math.sin(t) ** 3) / 16, (r * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))) / 16]); } return shapeOf(p); };

const WHITE = undefined;
export class Kit extends Builder {
  constructor(hi, mats) { super(); this.hi = hi; this.part = Object.fromEntries(Object.keys(mats).map((k, i) => [k, PAL_OWN + i])); this.glass = []; }
  // o: a colour's name or { c, b, sh, uv }: b a bone, [[bone, weight], ...] or a function of the point; sh how light (1: as it is),
  // or a function; uv: where on the painted corner (cloth.js more) a point is, [0 .. 1, 0 .. 1]
  _a(o, bone) {
    if (typeof o === 'string') o = { c: o };
    const part = typeof o.c === 'number' ? o.c : this.part[o.c]; if (part === undefined) throw new Error(`no such colour: ${o.c}`);
    const b = o.b ?? bone ?? 'chest', fix = typeof b === 'string' ? [[BI[b], 1]] : typeof b === 'function' ? null : b.map(([n, w]) => [typeof n === 'string' ? BI[n] : n, w]);
    return (p) => ({ b: fix || b(p), part, ao: typeof o.sh === 'function' ? o.sh(p) : o.sh ?? 1, uv: o.uv ? onSheet(SHEET.more, ...o.uv(p)) : WHITE });
  }
  // (1.3.5) While todo is a list, the pieces wait in it, in their order, and are made a few at a time (skins.js costume):
  // a whole outfit was one long frame, a dozen of them while you were gliding in.
  later(fn) { if (this.todo) this.todo.push(fn); else fn(); return this; }
  next() { const T = this.todo; this.todo = null; try { T.shift()(); } finally { this.todo = T; } }
  // one of three.js's own shapes, put in place by m
  geo(g, m, o, bone) {
    const A = this._a(o, bone), p = V(), n = V(), nm = new THREE.Matrix3().getNormalMatrix(m), P = g.attributes.position, N = g.attributes.normal, base = this.n, flip = m.determinant() < 0;
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(m); this.vert(p.x, p.y, p.z, A(p)); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); const k = this.N.length - 3; this.N[k] = n.x; this.N[k + 1] = n.y; this.N[k + 2] = n.z; }
    const I = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
    for (let i = 0; i < I.length; i += 3) this.I.push(base + I[i], base + I[i + (flip ? 2 : 1)], base + I[i + (flip ? 1 : 2)]);
    g.dispose(); return this;
  }
  _rings(n, m, pos, o, bone, { center = null, top = null, bottom = null } = {}) { const A = this._a(o, bone); surface(this, n, m, pos, (i, j, p) => A(p), { center, top: top && { p: top, a: A(top) }, bottom: bottom && { p: bottom, a: A(bottom) } }); return this; }
  // a ball (r: a number or [x, y, z]), e below 1: boxier, up to a rounded block
  ball(m, r, o, bone, { e = 1, n = 0 } = {}) {
    const R = typeof r === 'number' ? [r, r, r] : r, big = Math.max(...R), q = this.hi ? (big > 0.12 ? [16, 24] : big > 0.05 ? [11, 16] : big > 0.02 ? [7, 11] : [5, 8]) : big > 0.09 ? [7, 10] : [4, 6];
    const nr = n || q[0], mr = n ? n * 2 : q[1], pt = (f, a, out) => out.set(R[0] * spow(Math.sin(f), e) * spow(Math.sin(a), e), R[1] * spow(Math.cos(f), e), R[2] * spow(Math.sin(f), e) * spow(Math.cos(a), e)).applyMatrix4(m);
    return this._rings(nr, mr, (i, j, p) => pt(0.1 + ((Math.PI - 0.2) * i) / (nr - 1), (j / mr) * TAU, p), o, bone, { top: pt(0, 0, V()), bottom: pt(Math.PI, 0, V()) });
  }
  block(m, w, h, d, o, bone, r = 0.25) { // a box with rounded edges: r how round (0 .. 1)
    const n = this.hi ? 4 : 2, rad = Math.min(w, h, d) * 0.5 * Math.min(0.98, r * 2);
    return this.plate(shapeOf(((x, y, c) => { const q = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, HALF], [-1, -1, Math.PI], [1, -1, -HALF]]) for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * HALF; q.push([sx * (x - c) + Math.cos(a) * c, sy * (y - c) + Math.sin(a) * c]); } return q; })(w / 2 - rad * 0.6, h / 2 - rad * 0.6, Math.min(w, h) * 0.5 * r)), d, m, o, bone, rad * 0.6);
  }
  // a shape cut from a slab d thick, its middle at m, facing +z, with rounded edges
  plate(shape, d, m, o, bone, bevel = 0.004) {
    const bv = Math.min(bevel, d * 0.49), g = new THREE.ExtrudeGeometry(shape, { depth: d - bv * 2, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: this.hi ? 2 : 1, curveSegments: 8, steps: 1 });
    g.translate(0, 0, -d / 2 + bv); return this.geo(g, m, o, bone);
  }
  cone(m, r, h, o, bone, n = 0) { return this.lathe([[r * 0.96, 0], [r, h * 0.03], [r * 0.5, h * 0.52], [r * 0.12, h * 0.94], [0, h]], m, o, bone, { n }); } // its foot at m, up along y
  cyl(m, r0, r1, h, o, bone, { n = 0, bevel = 0.12 } = {}) { const b = Math.min(h * 0.45, Math.max(r0, r1) * bevel); return this.lathe([[0, 0], [r0 - b, 0], [r0, b], [r1, h - b], [r1 - b, h], [0, h]], m, o, bone, { n, crisp: true }); } // its foot at m
  ring(m, R, t, o, bone, { arc = TAU, n = 0, flat = 1 } = {}) { return this.geo(new THREE.TorusGeometry(R, t, this.hi ? 9 : 5, n || (this.hi ? Math.max(14, Math.min(34, Math.round((R * 150 * arc) / TAU + 10))) : 12), arc).scale(1, 1, flat), m, o, bone); } // round the z axis of m
  // turned on a lathe: [[radius, height], ...] up the y axis of m; wob(angle, t): how much wider there
  lathe(prof, m, o, bone, { n = 0, wob = null, crisp = false, from = 0, bend = null } = {}) {
    const big = Math.max(...prof.map((q) => q[0])), mr = n || (this.hi ? (big > 0.12 ? 28 : big > 0.05 ? 18 : big > 0.02 ? 12 : 8) : big > 0.09 ? 12 : 6), q = prof.filter(([r]) => r > 0), list = [];
    q.forEach((k, i) => { list.push(k); if (crisp && i && i < q.length - 1) list.push(k); });
    const y0 = prof[0][1], y1 = prof[prof.length - 1][1], put = (r, y, a, out) => { const t = (y - y0) / (y1 - y0 || 1), R = r * (wob ? wob(a, t) : 1); out.set(Math.sin(a) * R, y, Math.cos(a) * R); if (bend) bend(out, t); return out.applyMatrix4(m); };
    return this._rings(list.length, mr, (i, j, p) => put(list[i][0], list[i][1], from + (j / mr) * TAU, p), o, bone, { top: prof[0][0] <= 0 ? put(0, y0, 0, V()) : null, bottom: prof[prof.length - 1][0] <= 0 ? put(0, y1, 0, V()) : null });
  }
  // a tube through points; r: a number, or how thick at t (0 .. 1)
  tube(pts, r, o, bone, { n = 0, m = 0, flat = 1 } = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(...p)))), R = typeof r === 'function' ? r : () => r, len = c.getLength(), rm = Math.max(R(0), R(0.5), R(1)), N = n || (this.hi ? Math.max(4, Math.min(26, Math.round(len / Math.max(0.012, rm * 0.8)))) : Math.max(3, Math.min(8, Math.round(len / 0.06)))), mr = m || (this.hi ? (rm > 0.03 ? 12 : 8) : 5), f = c.computeFrenetFrames(N), q = V();
    const rings = [[0, 0.001], [0, 0.72], ...Array.from({ length: N + 1 }, (_, i) => [i / N, 1]), [1, 0.72], [1, 0.001]];
    return this._rings(rings.length, mr, (i, j, p) => {
      const [t, k] = rings[i], s = Math.min(N, Math.round(t * N)), a = (j / mr) * TAU, w = Math.max(0.0008, R(t)), end = i < 2 ? -1 : i > rings.length - 3 ? 1 : 0;
      c.getPoint(t, q); p.copy(q).addScaledVector(f.normals[s], Math.cos(a) * w * k * flat).addScaledVector(f.binormals[s], Math.sin(a) * w * k);
      if (end) p.addScaledVector(f.tangents[s], end * w * (k < 0.5 ? 0.6 : 0.42));
    }, o, bone);
  }
  // A sheet with two sides and a little thickness: at(u, v, out) for u, v in 0 .. 1. cols: a colour for each stretch of u,
  // [[to, colour], ...]; back: the colour behind.
  sheet(nu, nv, at, o, bone, { th = 0.008, back = null, cols = null, loop = false } = {}) {
    const us = []; for (let i = 0; i <= nu; i++) us.push(i / nu);
    if (cols) for (const [t] of cols) if (t > 0 && t < 1) { const k = us.findIndex((u) => u >= t - 1e-6); if (Math.abs(us[k] - t) < 1e-6) us.splice(k, 0, t); else us.splice(k, 0, t, t); }
    const nr = us.length, base = this.n, i0 = this.I.length, p = V(), a = V(), b = V(), n = V(), e = 1e-3, Af = this._a(o, bone), Ab = back ? this._a(typeof back === 'string' ? { ...(typeof o === 'string' ? {} : o), c: back } : back, bone) : Af;
    const Ac = cols && cols.map(([t, c]) => [t, this._a(typeof c === 'string' ? { ...(typeof o === 'string' ? {} : o), c } : c, bone)]);
    const sideOf = (i) => { if (!Ac) return Af; const u = us[i], dup = i > 0 && us[i - 1] === u; for (const [t, A] of Ac) if (u < t - 1e-6 || (Math.abs(u - t) < 1e-6 && !dup)) return A; return Ac[Ac.length - 1][1]; };
    for (const s of [1, -1]) for (let i = 0; i < nr; i++) for (let j = 0; j <= nv; j++) {
      const u = us[i], v = j / nv; at(u, v, p); at(Math.min(1, u + e), v, a); at(Math.max(0, u - e), v, b); a.sub(b); at(u, loop ? v + e : Math.min(1, v + e), b); n.copy(b); at(u, loop ? v - e : Math.max(0, v - e), b); n.sub(b); n.crossVectors(a, n).normalize();
      const rim = Math.min(1, Math.min(u, 1 - u) * nu * 1.01, loop ? 1 : Math.min(v, 1 - v) * nv * 1.01); p.addScaledVector(n, s * th * 0.5 * (0.12 + 0.88 * rim));
      const A = (s > 0 ? sideOf(i) : Ab)(p); this.vert(p.x, p.y, p.z, A);
    }
    const W = nv + 1, S = nr * W, id = (s, i, j) => base + (s ? S : 0) + i * W + j;
    for (let s = 0; s < 2; s++) for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nv; j++) { const q = [id(s, i, j), id(s, i + 1, j), id(s, i, j + 1), id(s, i + 1, j + 1)]; if (s) this.I.push(q[0], q[2], q[1], q[2], q[3], q[1]); else this.I.push(q[0], q[1], q[2], q[2], q[1], q[3]); }
    this.finish(base, i0);
    if (loop) for (let s = 0; s < 2; s++) for (let i = 0; i < nr; i++) { const x = id(s, i, 0) * 3, y = id(s, i, nv) * 3; for (let k = 0; k < 3; k++) this.N[x + k] = this.N[y + k] = this.N[x + k] + this.N[y + k]; }
    return this;
  }
  leaf(m, len, w, o, bone, { curl = 0.6, fold = 0.35, n = 0, tip = 1 } = {}) { // from m along +y, its face to +z, curling back
    const nu = n || (this.hi ? 7 : 3); return this.sheet(nu, this.hi ? 4 : 2, (u, v, p) => { const s = (v - 0.5) * 2, W = w * 0.5 * Math.sin(Math.PI * Math.pow(0.06 + 0.94 * u * 0.985, 0.62 / tip)), a = u * curl; return p.set(s * W, (Math.sin(a) / (curl || 1)) * len || u * len, -((1 - Math.cos(a)) / (curl || 1)) * len + Math.abs(s) * W * fold).applyMatrix4(m); }, o, bone, { th: 0.005 });
  }
  // ---- pieces that sit close to the body. off: how far out (a number, or by (t, a)); they round over at their edges
  _skin(at, bones, { s0, s1, a0 = -Math.PI, a1 = Math.PI, off = 0.012, n = 0, m = 0, th = 0.014, center }, o) {
    const full = a1 - a0 > TAU - 1e-3, N = n || (this.hi ? 8 : 3), Mm = m || (this.hi ? Math.max(6, Math.round((26 * (a1 - a0)) / TAU)) : Math.max(4, Math.round((10 * (a1 - a0)) / TAU))), F = typeof off === 'function' ? off : () => off;
    const O = typeof o === 'string' ? { c: o } : o, part = typeof O.c === 'number' ? O.c : this.part[O.c]; if (part === undefined) throw new Error(`no such colour: ${O.c}`);
    const sh = (p, r) => (typeof O.sh === 'function' ? O.sh(p) : O.sh ?? 1) * r;
    const rows = [[0, -th], [0, -th * 0.25], [Math.min(0.12, 0.25 / N), 0]]; for (let i = 1; i < N; i++) rows.push([i / N, 0]); rows.push([1 - Math.min(0.12, 0.25 / N), 0], [1, -th * 0.25], [1, -th]);
    const cols = []; if (full) for (let j = 0; j < Mm; j++) cols.push([j / Mm, 0]); else { cols.push([0, -th], [0, -th * 0.25], [Math.min(0.12, 0.25 / Mm), 0]); for (let j = 1; j < Mm; j++) cols.push([j / Mm, 0]); cols.push([1 - Math.min(0.12, 0.25 / Mm), 0], [1, -th * 0.25], [1, -th]); }
    const base = this.n, i0 = this.I.length, W = cols.length, p = V(), nj = full ? W : W - 1;
    for (const [t, d0] of rows) for (const [v, d1] of cols) { const a = lerp(a0, a1, v), s = lerp(typeof s0 === 'function' ? s0(a) : s0, typeof s1 === 'function' ? s1(a) : s1, t); at(s, a, p, F(t, a) + Math.min(d0, d1)); this.vert(p.x, p.y, p.z, { b: O.b ? this._a(O)(p).b : bones(p, s), part, ao: sh(p, Math.min(d0, d1) < -th * 0.5 ? 0.62 : 1) }); }
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < nj; j++) { const j1 = (j + 1) % W, q = [base + i * W + j, base + (i + 1) * W + j, base + i * W + j1, base + (i + 1) * W + j1]; this.I.push(q[0], q[1], q[2], q[2], q[1], q[3]); }
    this.finish(base, i0, center); return this;
  }
  vest(q, o) { const c = V(0, (lerp(typeof q.s0 === 'function' ? q.s0(0) : q.s0, typeof q.s1 === 'function' ? q.s1(0) : q.s1, 0.5)), 0); return this._skin((y, a, p, off) => torsoPoint(y, a, p, off), (p) => torsoBones(p.x, p.y), { center: c, ...q }, o); } // round the chest: s0, s1 heights
  sleeve(side, q, o) { const c = armPoint(side, (q.s0 + q.s1) / 2, 0, V(), -0.05); return this._skin((s, a, p, off) => armPoint(side, s, a, p, off), (p, s) => armBones(side, s), { m: this.hi ? 16 : 8, center: c, ...q }, o); } // s0, s1 down the arm
  leg(side, q, o) { const c = legPoint(side, (q.s0 + q.s1) / 2, 0, V(), -0.05); return this._skin((s, a, p, off) => legPoint(side, s, a, p, off), (p, s) => legBones(side, s), { m: this.hi ? 16 : 8, center: c, ...q }, o); }
  both(fn) { for (const s of [1, -1]) fn(s); return this; }
  cape(o, { y0 = 1.475, len = 0.72, w0 = 0.17, w1 = 0.3, folds = 4, amp = 0.022, z = 0.14, trim = null, inside = null, edge = null, tw = 0.09 } = {}) {
    const sd = (p) => [[BI.chest, 1 - sstep(1.45, 1.22, p.y)], [BI.cape, sstep(1.45, 1.22, p.y)]], O = { ...(typeof o === 'string' ? { c: o } : o), b: sd };
    return this.sheet(this.hi ? 12 : 5, this.hi ? 24 : 9, (u, v, p) => {
      const s = (0.5 - v) * 2, W = lerp(w0, w1, Math.pow(u, 0.7)), dn = edge ? edge(s) : 0, wrap = (1 - sstep(0, 0.3, u)) * 0.1 * s * s;
      return p.set(s * W, y0 - u * (len + dn) - 0.045 * s * s * (1 - u), -(z + 0.05 * u + amp * (0.25 + u) * Math.cos(s * Math.PI * folds) - 0.055 * s * s * u) + wrap);
    }, O, null, { th: 0.012, back: inside, cols: trim ? [[1 - tw, O.c], [1, trim]] : null });
  }
  // From the waist down, moving with the legs: a skirt, a coat's tails, an apron. a0 .. a1: from where to where round the
  // body (0: the front); r: [x, z] half sizes at the top and at the hem.
  skirt(o, { y0 = 1.0, y1 = 0.72, a0 = -Math.PI, a1 = Math.PI, r0 = [0.176, 0.124], r1 = [0.27, 0.23], folds = 0, amp = 0.014, trim = null, tw = 0.12, inside = null, edge = null, stiff = 0.7, th = 0.01, sharp = 1 } = {}) {
    const w = (p) => { const k = sstep(0.97, 0.7, p.y) * stiff, l = sstep(-0.09, 0.09, p.x); return [[BI.hips, 1 - k], [BI.thighL, k * l], [BI.thighR, k * (1 - l)]]; }, O = { b: w, ...(typeof o === 'string' ? { c: o } : o) }, full = a1 - a0 > TAU - 1e-3;
    return this.sheet(this.hi ? 6 : 3, this.hi ? Math.max(8, Math.round((folds ? folds * 5 : 30) * (full ? 1 : 1))) : 12, (u, v, p) => {
      const a = lerp(a0, a1, v), f = folds ? spow(Math.cos((full ? a : v * TAU) * folds), sharp) * amp * (0.15 + u) : 0, k = Math.pow(u, 0.85);
      return p.set(Math.sin(a) * (lerp(r0[0], r1[0], k) + f), lerp(y0, y1 - (edge ? edge(a) : 0), u), Math.cos(a) * (lerp(r0[1], r1[1], k) + f) - 0.004);
    }, O, null, { th, back: inside, cols: trim ? [[1 - tw, O.c], [1, trim]] : null, loop: full });
  }
  tail(pts, r, o, opt) { return this.tube(pts, r, { b: (p) => { const k = sstep(-0.1, -0.24, p.z); return [[BI.hips, 1 - k], [BI.tail, k]]; }, ...(typeof o === 'string' ? { c: o } : o) }, null, opt); }
  // round the neck: a scarf, a fur collar (lumps), a ruff
  neck(o, { y = 1.5, R = 0.105, t = 0.032, tall = 1, tilt = 0.12, lumps = 0, lump = 0.25, z = 0 } = {}) {
    const n = this.hi ? 34 : 12, m = this.hi ? 10 : 6, A = { b: [['chest', 0.75], ['neck', 0.25]], ...(typeof o === 'string' ? { c: o } : o) };
    return this._rings(m + 1, n, (i, j, p) => { const b = (i / m) * TAU, a = (j / n) * TAU, T = t * (1 + (lumps ? lump * Math.sin(a * lumps + Math.sin(b * 2) * 1.5) : 0)), x = R * 1.1 + Math.cos(b) * T; p.set(Math.sin(a) * x, y + Math.sin(b) * T * tall - Math.cos(a) * tilt * R, Math.cos(a) * (x * 0.95) - 0.004 + z); }, A, null, { center: null });
  }
  // a hood's neck: from inside the hood down onto the shoulders, so no bare neck shows
  hoodDown(o, inside) {
    const O = typeof o === 'string' ? { c: o } : o;
    this.neck({ ...O, sh: (p) => 0.86 + 0.18 * sstep(1.46, 1.55, p.y) }, { y: 1.497, t: 0.034, R: 0.112, tall: 1.05 });
    this.sheet(this.hi ? 7 : 3, this.hi ? 14 : 6, (u, v, p) => { const s = (0.5 - v) * 2, w = lerp(0.15, 0.05, u * u); return p.set(s * w, 1.515 - u * 0.2, -0.1 - 0.075 * Math.sin(Math.PI * (0.18 + 0.8 * u)) * (1 - 0.55 * s * s)); }, { ...O, sh: (p) => 0.84 + 0.2 * sstep(1.32, 1.48, p.y) }, 'chest', { th: 0.02 });
    if (inside) this.sheet(this.hi ? 4 : 2, this.hi ? 10 : 5, (u, v, p) => { const s = (0.5 - v) * 2; return p.set(s * 0.108 * (1 - 0.3 * u), 1.528 - 0.03 * u - 0.012 * s * s, -0.085 - 0.075 * u * (1 - 0.6 * s * s)); }, inside, 'chest', { th: 0.008 });
  }
  // a lock of hair, a feather, a flame: from p along d, bending by g
  tuft(p, d, len, r, o, bone, { flat = 1, g = [0, 0, 0], tip = 0 } = {}) {
    const dir = V(...(d.isVector3 ? d.toArray() : d)).normalize(), a = p.isVector3 ? p : V(...p), q = [0, 0.35, 0.7, 1].map((t) => a.clone().addScaledVector(dir, len * t).add(V(...g).multiplyScalar(t * t * len)));
    return this.tube(q, (t) => r * (tip + (1 - tip) * (1 - t * t)) * (0.75 + 0.25 * sstep(0, 0.25, t)), o, bone, { flat, n: !this.hi ? 3 : len > 0.13 ? 6 : 4, m: !this.hi ? 0 : r < 0.024 ? 5 : r < 0.045 ? 7 : 9 });
  }
  // clear stuff can't be part of it: a mesh of its own on one bone
  clear(bone, g, mat) { const r = BONE_REST[bone]; g.translate(-r.x, -r.y, -r.z); this.glass.push([bone, g, mat]); }
  done() { const g = this.geometry(); g.boundingSphere = new THREE.Sphere(V(0, 1.1, 0), 1.8); return g; }
}
for (const k of ['_rings', 'geo', 'ball', 'block', 'plate', 'cone', 'cyl', 'ring', 'lathe', 'tube', 'sheet', 'leaf', 'vest', 'sleeve', 'leg', 'cape', 'skirt', 'tail', 'neck', 'hoodDown', 'tuft', 'clear']) {
  const f = Kit.prototype[k];
  Kit.prototype[k] = function (...a) { return this.todo ? this.later(() => f.apply(this, a)) : f.apply(this, a); };
}
export { V, TAU, HALF };
