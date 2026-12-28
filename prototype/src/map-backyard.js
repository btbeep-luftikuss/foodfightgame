// The Backyard BBQ (0.21): the second map. A lawn under an open sky, fenced in, with a giant picnic
// table in the middle (the main high ground, y 0, like the kitchen island), two benches alongside it,
// a kettle grill whose coals heat up like the stove burners, a cooler to climb, a kiddie pool that
// gets you Wet, a picnic blanket spread with giant food, two trees and a hedge for cover.
// It uses the kitchen's frame (lawn at FLOOR_Y, the same footprint), so everything else just works.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeEnv, rbox, paintBy, detailed, juicy } from './look.js';
import { addBox, addCyl, withSeed } from './core.js';
import { canvasTex, F } from './world.js';

export const BACKYARD_REGIONS = {
  table: { minX: -66, maxX: 66, minZ: -30, maxZ: 30, top: 0, weight: 0.3 },
  floor: { minX: -225, maxX: 225, minZ: -160, maxZ: 150, top: F, weight: 0.47 },
  bench: { minX: -60, maxX: 60, minZ: -56, maxZ: 56, top: -18, weight: 0.17 },
  cooler: { minX: -166, maxX: -134, minZ: -110, maxZ: -90, top: -10, weight: 0.06 },
};

// ---------------------------------------------------------------- textures (0.94: drawn again, sharper and calmer)
const speck = (R, a, b) => a + R() * (b - a);
function lawn(x, w, h) { // 26 m of it: two broad mown stripes with soft edges, patches, and short strokes of many greens
  const R = lcg(71), bands = x.createLinearGradient(0, 0, w, 0);
  for (const [t, c] of [[0, '#629d45'], [0.05, '#6aa44b'], [0.45, '#6aa44b'], [0.55, '#5b9641'], [0.95, '#5b9641'], [1, '#629d45']]) bands.addColorStop(t, c);
  x.fillStyle = bands; x.fillRect(0, 0, w, h);
  const wrap = (px, py, r, fn) => { for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) if (px + dx > -r && px + dx < w + r && py + dy > -r && py + dy < h + r) fn(px + dx, py + dy); };
  for (let i = 0; i < 46; i++) { // sunny and mossy patches
    const r = speck(R, 40, 120), c = ['150,196,72', '52,128,52', '96,170,60', '44,120,62'][i % 4];
    wrap(R() * w, R() * h, r, (a, b) => { const g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, `rgba(${c},0.2)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); });
  }
  x.lineCap = 'round';
  const tones = ['rgba(150,204,82,0.5)', 'rgba(44,112,40,0.42)', 'rgba(112,184,64,0.5)', 'rgba(36,100,48,0.36)', 'rgba(186,216,104,0.34)'];
  for (let i = 0; i < 9000; i++) {
    const a = R() * w, b = R() * h, l = speck(R, 4, 11), t = speck(R, -0.7, 0.7);
    x.strokeStyle = tones[i % 5]; x.lineWidth = speck(R, 0.8, 2);
    wrap(a, b, 12, (u, v) => { x.beginPath(); x.moveTo(u, v); x.lineTo(u + Math.sin(t) * l, v - Math.cos(t) * l); x.stroke(); });
  }
}
function gingham(x, w) { // one white, two half and one full check: threads crossing, the red a soft brick (food is the red that shouts)
  const s = w / 2;
  x.fillStyle = '#efe6d8'; x.fillRect(0, 0, w, w);
  x.fillStyle = 'rgba(190,58,52,0.56)'; x.fillRect(0, 0, s, w); x.fillRect(0, 0, w, s);
  for (let i = 0; i < w; i += 4) { // every other thread a shade darker, both ways
    x.fillStyle = 'rgba(110,40,40,0.07)'; x.fillRect(i, 0, 2, w); x.fillRect(0, i, w, 2);
  }
  x.fillStyle = 'rgba(255,250,240,0.4)'; for (const a of [0, s]) { x.fillRect(a - 1, 0, 2, w); x.fillRect(0, a - 1, w, 2); }
}
function plaid(x, w) {
  x.fillStyle = '#5a87bd'; x.fillRect(0, 0, w, w);
  const band = (a, b, c) => { x.fillStyle = c; x.fillRect(a * w, 0, b * w, w); x.fillRect(0, a * w, w, b * w); };
  band(0.06, 0.34, 'rgba(36,70,130,0.4)'); band(0.52, 0.12, 'rgba(236,232,214,0.42)'); band(0.7, 0.04, 'rgba(236,190,90,0.7)'); band(0.8, 0.04, 'rgba(236,190,90,0.7)'); band(0.21, 0.03, 'rgba(236,232,214,0.45)');
  for (let i = 0; i < w; i += 4) { x.fillStyle = 'rgba(20,36,76,0.08)'; x.fillRect(i, 0, 2, w); x.fillRect(0, i, w, 2); }
}
// Four printed labels on one sheet, one each quarter: 0 charcoal, 1 ketchup, 2 mustard, 3 the cooler's snowflake.
function labels(x, w) {
  const q = w / 2, at = (i, bg, fn) => { x.save(); x.translate((i % 2) * q, i > 1 ? q : 0); x.beginPath(); x.rect(0, 0, q, q); x.clip(); x.fillStyle = bg; x.fillRect(0, 0, q, q); x.scale(q / 100, q / 100); fn(); x.restore(); };
  const word = (t, y, size, c, line) => { x.font = `900 ${size}px "Arial Black", Arial, sans-serif`; x.textAlign = 'center'; x.lineJoin = 'round'; if (line) { x.strokeStyle = line; x.lineWidth = size * 0.28; x.strokeText(t, 50, y, 90); } x.fillStyle = c; x.fillText(t, 50, y, 90); };
  const drop = (cx, cy, r, c) => { x.fillStyle = c; x.beginPath(); x.moveTo(cx, cy - r * 1.9); x.bezierCurveTo(cx + r * 0.4, cy - r, cx + r, cy - r * 0.6, cx + r, cy); x.arc(cx, cy, r, 0, Math.PI); x.bezierCurveTo(cx - r, cy - r * 0.6, cx - r * 0.4, cy - r, cx, cy - r * 1.9); x.fill(); };
  at(0, '#f0b53a', () => {
    x.fillStyle = '#d9562b'; x.fillRect(0, 0, 100, 9); x.fillRect(0, 91, 100, 9);
    drop(50, 44, 21, '#d8432a'); drop(37, 50, 12, '#d8432a'); drop(64, 49, 13, '#d8432a'); drop(50, 49, 13, '#f58a2c'); drop(50, 53, 7, '#ffd968');
    word('CHARCOAL', 83, 15, '#3a2a30');
  });
  at(1, '#f0e8dc', () => { x.fillStyle = '#4f9a3c'; x.fillRect(0, 0, 100, 7); x.fillRect(0, 93, 100, 7); word('KETCHUP', 40, 19, '#c4241c'); x.fillStyle = '#d9301f'; x.beginPath(); x.ellipse(50, 67, 18, 15, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.ellipse(43, 61, 5, 3, -0.6, 0, 7); x.fill(); x.fillStyle = '#4f9a3c'; for (let k = 0; k < 5; k++) { x.save(); x.translate(50, 54); x.rotate(-1.5 + k * 0.75); x.beginPath(); x.ellipse(0, -5, 2.4, 6, 0, 0, 7); x.fill(); x.restore(); } });
  at(2, '#f7efdc', () => { x.fillStyle = '#7a4a22'; x.fillRect(0, 0, 100, 7); x.fillRect(0, 93, 100, 7); word('MUSTARD', 40, 19, '#a8641a'); x.fillStyle = '#f0bb22'; for (let k = 0; k < 4; k++) { x.save(); x.translate(50, 67); x.rotate(0.785 + k * 1.571); x.beginPath(); x.ellipse(0, -10, 7.5, 9.5, 0, 0, 7); x.fill(); x.restore(); } x.fillStyle = '#b8741c'; x.beginPath(); x.arc(50, 67, 5, 0, 7); x.fill(); });
  at(3, '#ece7de', () => {
    x.strokeStyle = '#2f7fc4'; x.lineWidth = 5; x.lineCap = 'round';
    for (let k = 0; k < 6; k++) { x.save(); x.translate(50, 42); x.rotate(k * Math.PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -27); x.moveTo(-7, -23); x.lineTo(0, -16); x.lineTo(7, -23); x.stroke(); x.restore(); }
    word('CHILL', 86, 14, '#2f7fc4'); x.lineWidth = 3; x.beginPath(); x.arc(50, 50, 46, 0, 7); x.stroke();
  });
}

// ---------------------------------------------------------------- shapes (0.94)
const TAU = Math.PI * 2, _c = new THREE.Color(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Vector3();
// Random numbers for looks only: the map's own (seeded) ones place food and time the burners, so they are left alone.
function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
// ... and those stay where they were in 0.93: the map's seed, this many numbers in.
const atSeed = (skip, fn) => withSeed('map:backyard', () => { for (let i = 0; i < skip; i++) Math.random(); return fn(); });
const wob = (x, y, z) => (Math.sin(x * 1.1 + 1.7 * Math.sin(z * 0.7 + y)) + Math.sin(y * 1.3 + 1.4 * Math.sin(x * 0.8)) + Math.sin(z * 1.2 + 1.5 * Math.sin(y * 0.9 + x * 0.4))) / 3; // -1..1, smooth
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// look.js's ramp, for the tens of thousands of corners painted here: each colour is read from its text only once.
const _hex = new Map(), hue = (h) => { let c = _hex.get(h); if (!c) _hex.set(h, c = new THREE.Color(h)); return c; };
const ramp = (stops, t, out) => { const u = Math.min(0.99999, Math.max(0, t)) * (stops.length - 1), i = Math.floor(u); return out.copy(hue(stops[i])).lerp(hue(stops[i + 1]), u - i); };

// Many painted shapes in one: each added with a colour (or a painter, given its own corners), turned and moved.
class Pile {
  constructor() { this.n = 0; this.a = new Float32Array(11 * 600); } // eleven numbers a corner: place, normal, uv, colour
  clear() { this.n = 0; }
  room(k) { const need = (this.n + k) * 11; if (need <= this.a.length) return; const b = new Float32Array(Math.max(need, this.a.length * 2)); b.set(this.a.subarray(0, this.n * 11)); this.a = b; }
  add(geo, color, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s, m = null } = {}) {
    if (typeof color === 'function') paintBy(geo, color);
    const M = m || _m4.compose(_v.set(x, y, z), _qu.setFromEuler(_eu.set(rx, ry, rz)), _w.set(sx, sy, sz)), A = geo.attributes, I = geo.index?.array, count = I ? I.length : A.position.count;
    const e = M.elements, f = _nm.getNormalMatrix(M).elements, a = A.position.array, b = A.normal.array, U = A.uv?.array, C = typeof color !== 'string' && A.color?.array; if (!C) _c.copy(hue(color));
    this.room(count); const o = this.a; let k = this.n * 11; this.n += count;
    for (let q = 0; q < count; q++) {
      const i = I ? I[q] : q, px = a[i * 3], py = a[i * 3 + 1], pz = a[i * 3 + 2], nx = b[i * 3], ny = b[i * 3 + 1], nz = b[i * 3 + 2];
      o[k++] = e[0] * px + e[4] * py + e[8] * pz + e[12]; o[k++] = e[1] * px + e[5] * py + e[9] * pz + e[13]; o[k++] = e[2] * px + e[6] * py + e[10] * pz + e[14];
      const qx = f[0] * nx + f[3] * ny + f[6] * nz, qy = f[1] * nx + f[4] * ny + f[7] * nz, qz = f[2] * nx + f[5] * ny + f[8] * nz, l = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1;
      o[k++] = qx / l; o[k++] = qy / l; o[k++] = qz / l;
      o[k++] = U ? U[i * 2] : 0; o[k++] = U ? U[i * 2 + 1] : 0;
      if (C) { o[k++] = C[i * 3]; o[k++] = C[i * 3 + 1]; o[k++] = C[i * 3 + 2]; } else { o[k++] = _c.r; o[k++] = _c.g; o[k++] = _c.b; }
    }
    return this;
  }
  // a flat four-cornered piece (counter-clockwise from its front); far: another colour for its last two corners
  quad(a, b, c, d, color, uv = null, far = color) {
    _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _w.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]); _q.crossVectors(_v, _w).normalize();
    this.room(6); const o = this.a; let i = this.n * 11; this.n += 6;
    for (const k of [0, 1, 2, 0, 2, 3]) { const t = [a, b, c, d][k], h = hue(k > 1 ? far : color), w = uv ? uv(t) : [k === 1 || k === 2 ? 1 : 0, k > 1 ? 1 : 0]; for (const v of [t[0], t[1], t[2], _q.x, _q.y, _q.z, w[0], w[1], h.r, h.g, h.b]) o[i++] = v; }
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry(), n = this.n, o = this.a; let at = 0;
    for (const [name, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const d = new Float32Array(n * s); for (let i = 0, k = at, j = 0; i < n; i++, k += 11) for (let c = 0; c < s; c++) d[j++] = o[k + c]; at += s; g.setAttribute(name, new THREE.BufferAttribute(d, s)); }
    return g;
  }
}
const _m4 = new THREE.Matrix4(), _qu = new THREE.Quaternion(), _eu = new THREE.Euler(), _nm = new THREE.Matrix3();

// A skin over a grid of points, smooth all over: fn(u, v) gives a corner; u goes round (closed), v along.
// It faces where (step in u) x (step in v) points. ring: v comes round to its start as well.
function skin(nu, nv, fn, closed = true, ring = false) {
  const pos = [], idx = [], w = closed ? nu : nu + 1, same = (a, b) => pos[a * 3] === pos[b * 3] && pos[a * 3 + 1] === pos[b * 3 + 1] && pos[a * 3 + 2] === pos[b * 3 + 2];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < w; i++) pos.push(...fn(i / nu, j / nv, i, j));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = j * w + (i + 1) % w; if (!same(a, b)) idx.push(a, b, a + w); if (!same(a + w, b + w)) idx.push(b, b + w, a + w); } // (none without a size, where a shape closes to a point)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals();
  if (ring) { const N = g.attributes.normal; for (let i = 0; i < w; i++) { const e = nv * w + i; _v.fromBufferAttribute(N, i).add(_w.fromBufferAttribute(N, e)).normalize(); N.setXYZ(i, _v.x, _v.y, _v.z); N.setXYZ(e, _v.x, _v.y, _v.z); } }
  return g;
}
// Turned on a lathe: a profile of [radius, height] from the bottom up (start and end at radius 0 to close it).
const turned = (prof, n = 24, mod = null) => skin(n, prof.length - 1, (u, v, i, j) => { const a = u * TAU, r = prof[j][0] * (mod ? mod(a, prof[j][1]) : 1); return [r * Math.cos(a), prof[j][1], -r * Math.sin(a)]; });
// A round bar along a curve, its ends closed and rounded: rad(u) its thickness.
function bar(pts, rad, segs = 12, n = 8, flat = 1) {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), f = cv.computeFrenetFrames(segs, false), r = typeof rad === 'function' ? rad : () => rad;
  return skin(n, segs + 2, (u, v, i, j) => {
    const k = Math.min(segs, Math.max(0, j - 1)), t = k / segs, a = u * TAU, R = j === 0 || j === segs + 2 ? 0 : r(t), c = cv.getPoint(t);
    const e = j === 0 ? -0.35 * r(0) : j === segs + 2 ? 0.35 * r(1) : 0, N = f.normals[k], B = f.binormals[k], T = f.tangents[k];
    return ['x', 'y', 'z'].map((q) => c[q] + (N[q] * Math.cos(a) + B[q] * Math.sin(a) * flat) * R + T[q] * e);
  });
}
// A ball made of many smaller ones, as one smooth skin: leaf masses and clouds. lobes: [x, y, z, r]; k: how deep the creases. long: more corners towards both ends
// of a long one (they would come out pointed).
const balls = new Map(); // (a plain ball of each fineness, its corners shared, made once)
function puff(lobes, detail, k = 0.35, bump = null, long = 1) {
  if (!balls.has(detail)) { const b = new THREE.IcosahedronGeometry(1, detail); b.deleteAttribute('uv'); b.deleteAttribute('normal'); balls.set(detail, mergeVertices(b, 1e-4)); }
  const g = balls.get(detail).clone(), p = g.attributes.position, crease = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i); _v.x *= long; _v.normalize(); let hi = 0, next = 0;
    for (const [x, y, z, r] of lobes) { const d = _v.x * x + _v.y * y + _v.z * z, q = r * r - (x * x + y * y + z * z - d * d); if (q <= 0) continue; const t = d + Math.sqrt(q); if (t > hi) { next = hi; hi = t; } else if (t > next) next = t; }
    crease[i] = 1 - step(0, k, (hi - next) / (hi || 1)); let R = hi; if (bump) R += bump(_v.x * hi, _v.y * hi, _v.z * hi);
    p.setXYZ(i, _v.x * R, _v.y * R, _v.z * R);
  }
  g.computeVertexNormals(); g.setAttribute('crease', new THREE.BufferAttribute(crease, 1));
  return g;
}
// Leaves: light and yellow on top, deep blue-green below and in the creases.
const LEAF = ['#1c5a36', '#2b7436', '#449636', '#6cb840', '#a4d95a'];
function leafMass(R, r, squash, detail, lobes = 14) {
  const L = [[0, 0, 0, r * 0.74]];
  for (let i = 0; i < lobes; i++) { // spread evenly over a ball
    const y = 1 - 2 * (i + 0.5) / lobes, a = i * 2.39996 + R() * 0.5, q = Math.sqrt(1 - y * y), d = r * speck(R, 0.52, 0.64), s = r * speck(R, 0.34, 0.46);
    L.push([Math.cos(a) * q * d, y * d * squash, Math.sin(a) * q * d, s]);
  }
  const g = puff(L, detail, 0.16, (x, y, z) => r * 0.022 * wob(x * 14 / r, y * 14 / r, z * 14 / r)), cr = g.attributes.crease, p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / r, t = 0.44 + 0.3 * h + 0.3 * n.getY(i) - 0.34 * cr.getX(i) * (1 - 0.5 * Math.max(0, n.getY(i))) + 0.07 * wob(p.getX(i) * 0.35, p.getY(i) * 0.35, p.getZ(i) * 0.35);
    ramp(LEAF, t, _c); c.set([_c.r, _c.g, _c.b], i * 3);
  }
  g.deleteAttribute('crease'); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
// A plank with softly rounded edges (44 triangles, half an rbox): flat faces, shading that rolls over the edge.
function plank(w, h, d, b = 0.25) {
  const H = [w / 2, h / 2, d / 2], pos = [], nor = [];
  const pt = (s, k) => { const p = s.map((v, q) => v * (q === k ? H[q] : H[q] - b)), n = [0, 0, 0]; n[k] = s[k]; return [p, n]; };
  const tri = (a, c, e) => { const f = _v.set(c[0][0] - a[0][0], c[0][1] - a[0][1], c[0][2] - a[0][2]).cross(_w.set(e[0][0] - a[0][0], e[0][1] - a[0][1], e[0][2] - a[0][2])); if (f.x * (a[0][0] + c[0][0] + e[0][0]) + f.y * (a[0][1] + c[0][1] + e[0][1]) + f.z * (a[0][2] + c[0][2] + e[0][2]) < 0) [c, e] = [e, c]; for (const q of [a, c, e]) { pos.push(...q[0]); nor.push(...q[1]); } };
  const four = (a, c, e, f) => { tri(a, c, e); tri(a, e, f); };
  for (let k = 0; k < 3; k++) { const i = (k + 1) % 3, j = (k + 2) % 3;
    for (const s of [-1, 1]) { const v = (a, c) => { const t = [0, 0, 0]; t[k] = s; t[i] = a; t[j] = c; return t; }; four(pt(v(-1, -1), k), pt(v(1, -1), k), pt(v(1, 1), k), pt(v(-1, 1), k)); }
    for (const a of [-1, 1]) for (const c of [-1, 1]) { const v = (e) => { const t = [0, 0, 0]; t[k] = e; t[i] = a; t[j] = c; return t; }; four(pt(v(-1), i), pt(v(1), i), pt(v(1), j), pt(v(-1), j)); }
  }
  for (const a of [-1, 1]) for (const c of [-1, 1]) for (const e of [-1, 1]) tri(pt([a, c, e], 0), pt([a, c, e], 1), pt([a, c, e], 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  return g;
}
const box = (P, x0, x1, y0, y1, z0, z1, color, b = 0.25) => P.add(plank(x1 - x0, y1 - y0, z1 - z0, Math.min(b, (x1 - x0) * 0.45, (y1 - y0) * 0.45, (z1 - z0) * 0.45)), color, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const ball = (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b);
const label = (g, q) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (q % 2) * 0.5 + 0.01 + u.getX(i) * 0.48, (q > 1 ? 0 : 0.5) + 0.01 + u.getY(i) * 0.48); return g; };

export function buildBackyard(W) {
  const S = W.scene, R = W.real, m = W.mats;
  // ---------------------------------------------------------------- sky and sun
  R.background = new THREE.Color('#9fd3f2');
  R.fog = new THREE.Fog('#cde8f6', 260, 820);
  R.environment?.dispose();
  R.environment = makeEnv(W.renderer, 'backyard');
  R.environmentIntensity = 0.75;
  S.add(new THREE.HemisphereLight('#e8f4ff', '#7fa05a', 1.25));
  const sun = new THREE.DirectionalLight('#fff0d2', 3.0);
  sun.position.set(140, 230, 110);
  sun.target.position.set(0, -20, 0);
  S.add(sun, sun.target);
  sun.castShadow = !!W.quality.shadows;
  sun.shadow.mapSize.set(W.quality.shadows || 2048, W.quality.shadows || 2048);
  Object.assign(sun.shadow.camera, { left: -270, right: 270, top: 230, bottom: -230, near: 20, far: 640 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.6;
  W.sun = sun;
  scenery(W);

  // ---------------------------------------------------------------- materials
  // (0.94) few of them, their colours painted into the shapes: everything of one kind merges into one draw
  const paintable = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  m.grass = detailed(new THREE.MeshStandardMaterial({ map: canvasTex(1024, 1024, lawn, { repeat: [68, 68] }), roughness: 0.95 }), { kind: 'grass', size: 2, amount: 0.32, macro: 0.1 });
  m.wood = detailed(paintable({ roughness: 0.62 }), { kind: 'grain', size: 7, amount: 0.24, along: 'x' });
  m.upright = detailed(paintable({ roughness: 0.68 }), { kind: 'grain', size: 6, amount: 0.24, along: 'y' }); // legs, posts, trunks
  m.fence = detailed(paintable({ roughness: 0.72 }), { kind: 'grain', size: 6, amount: 0.1, along: 'y', macro: 0.03 });
  m.house = detailed(paintable({ roughness: 0.85 }), { kind: 'speckle', size: 12, amount: 0.07, macro: 0.03 });
  m.cloth = detailed(paintable({ map: canvasTex(256, 256, gingham, { repeat: [1, 1] }), roughness: 0.92, side: THREE.DoubleSide }), { kind: 'weave', size: 2.6, amount: 0.15, macro: 0.03 });
  m.rug = detailed(paintable({ map: canvasTex(256, 256, plaid, { repeat: [1, 1] }), roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -1 }), { kind: 'weave', size: 3.4, amount: 0.22, macro: 0.04 });
  m.steel = paintable({ metalness: 0.9, roughness: 0.27 });
  m.dark = new THREE.MeshStandardMaterial({ color: '#2b2a2e', roughness: 0.5, metalness: 0.4 });
  m.water = new THREE.MeshPhysicalMaterial({ color: '#9fdcff', roughness: 0.03, transparent: true, opacity: 0.82, clearcoat: 1, depthWrite: false }); // (0.40) 0.6 before
  m.leaves = detailed(paintable({ roughness: 0.8 }), { kind: 'speckle', size: 10, amount: 0.3, macro: 0.05 });
  m.glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.15 });
  m.print = new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, labels), roughness: 0.55 });
  m.food = juicy(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.22 }), { glow: 0.22, rim: 0.3 });
  m.food.userData.look = true; // (the lowest tier may drop the glow and merge it)
  m.foodMatte = detailed(paintable({ roughness: 0.8 }), { kind: 'speckle', size: 3.2, amount: 0.12, macro: 0.02 });
  m.ice = new THREE.MeshPhysicalMaterial({ color: '#d8f1ff', roughness: 0.05, transparent: true, opacity: 0.86, clearcoat: 1 });
  const put = (P, mat, o) => W._mesh(P.geo(), mat, 0, 0, 0, o);
  const stick = (geo, x, y, z) => { W._mesh(geo, m.print, x, y, z, { cast: false }).userData.noShade = true; }; // (a printed label: no shadow of its own)

  // ---------------------------------------------------------------- lawn, fence, the house beyond
  W._mesh(new THREE.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2), m.grass, 0, F, -5, { cast: false });
  fenceAndHouse(W, put);

  // ---------------------------------------------------------------- the picnic table (y 0) and benches (y -18)
  // (0.94) real planks: gaps, end grain, screws; a cloth with a hem that folds over both long sides
  {
    const WOOD = ['#d59a58', '#c98c4c', '#dda563', '#c58646', '#d29352', '#dba05c', '#c88b4e', '#d0954f'];
    const grainEnds = (hex) => (x, y, z, nx, ny, nz, c) => { c.set(hex); if (Math.abs(nx) > 0.75) c.multiplyScalar(0.86).lerp(_c.set('#8a5228'), 0.3); else if (ny < -0.5) c.lerp(_c.set('#d0704a'), 0.55); }; // (darker where it was sawn; warmer underneath, where only the lawn lights it)
    const screw = (P, x, y, z) => { P.add(new THREE.CircleGeometry(0.4, 7).rotateX(-Math.PI / 2), '#8b8582', x, y + 0.06, z); const c = 0.22, q = 0.05, a = x * 1.7 + z * 2.3, C = Math.cos(a), S = Math.sin(a), at = (u, v) => [x + u * C - v * S, y + 0.082, z + u * S + v * C]; P.quad(at(-c, q), at(c, q), at(c, -q), at(-c, -q), '#4a4442'); };
    const top = new Pile(), n = 8, pw = 68 / n;
    for (let i = 0; i < n; i++) {
      const z = -34 + (i + 0.5) * pw;
      top.add(plank(140, 3, pw - 0.36, 0.34), grainEnds(WOOD[i]), 0, -1.5, z);
      for (const sx of [-1, 1]) for (const dz of [-2.2, 2.2]) screw(top, sx * 68.4, 0, z + dz);
    }
    box(top, -69, 69, -2.4, -1.4, -33.2, 33.2, '#6b4122'); // (what shows between them)
    put(top, m.wood);
    addBox(-70, 70, -34, 34, -3, 0, { surface: 'wood' });
    const under = new Pile();
    for (const x of [-51.6, 0, 51.6]) box(under, x - 1.7, x + 1.7, -5.4, -2.9, -31, 31, '#b37639', 0.35); // battens the planks are screwed to
    // the cloth: its checks 4.4 m, the pattern running on over the edge; 3 cm up, below everybody's soft shadow
    const cu = (x, z) => [x / 8.8 + 0.25, z / 8.8 + 0.25], cl = new Pile(), HEM = '#e9d9cf';
    cl.quad([-66.3, 0.03, 34.2], [66.3, 0.03, 34.2], [66.3, 0.03, -34.2], [-66.3, 0.03, -34.2], '#ffffff', (t) => cu(t[0], t[2]));
    for (const sx of [-1, 1]) { // the hem at each end, folded double, and its stitches
      const a = sx < 0 ? -66.3 : 65, b = a + 1.3; cl.quad([a, 0.1, 34.2], [b, 0.1, 34.2], [b, 0.1, -34.2], [a, 0.1, -34.2], HEM, (t) => cu(t[0], t[2]));
      cl.quad([sx * 66.3, 0, -sx * -34.2], [sx * 66.3, 0, sx * -34.2], [sx * 66.3, 0.1, sx * -34.2], [sx * 66.3, 0.1, -sx * -34.2], '#c9a79c', () => [0.75, 0.25]);
      const A = sx * 65, i = A - sx * 0.16; cl.quad([i, 0.032, sx * -34.2], [i, 0.032, sx * 34.2], [A, 0.1, sx * 34.2], [A, 0.1, sx * -34.2], '#e3aba0', () => [0.75, 0.25]); // (its inner edge slopes down to the cloth, a warm rose: upright it was a hard dark line; its ends are closed too)
      for (const s of [-1, 1]) { const e = s > 0 ? [a, b] : [b, a]; cl.quad([e[0], -0.02, s * 34.205], [e[1], -0.02, s * 34.205], [e[1], 0.1, s * 34.205], [e[0], 0.1, s * 34.205], HEM, () => [0.75, 0.25]); }
      for (let z = -33.6; z < 33.6; z += 1.5) cl.quad([sx * 65.25 - 0.07, 0.115, z + 0.8], [sx * 65.25 + 0.07, 0.115, z + 0.8], [sx * 65.25 + 0.07, 0.115, z], [sx * 65.25 - 0.07, 0.115, z], '#fff6ea', () => [0.75, 0.25]);
    }
    W._mesh(cl.geo(), m.cloth, 0, 0, 0, { cast: false });
    for (const sz of [-1, 1]) { // hanging over the sides in soft folds
      const rows = [0.03, -6.1, -6.5], g = skin(90, 2, (u, v, i, j) => {
        const x = -66.3 + u * 132.6, y = rows[j], k = Math.min(1, -y / 5), f = 0.5 + 0.5 * Math.sin(x * 1.35 + 1.1 * Math.sin(x * 0.31)) * (0.75 + 0.25 * Math.sin(x * 0.17));
        return [x, y - (j ? 0.35 * f : 0), sz * (34.2 + (j ? 0.06 : 0) + 0.42 * f * k)];
      }, false), p = g.attributes.position, uv = new Float32Array(p.count * 2), N = g.attributes.normal;
      for (let i = 0; i < p.count; i++) { const w = cu(p.getX(i), sz * (34.2 - p.getY(i))); uv[i * 2] = w[0]; uv[i * 2 + 1] = w[1]; }
      if (sz > 0) for (let i = 0; i < p.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
      if (sz > 0) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      paintBy(g, (x, y, z, nx, ny, nz, c) => { const f = (Math.abs(z) - 34.2) / 0.42; c.set(y < -5.9 ? HEM : '#ffffff').multiplyScalar(0.8 + 0.2 * Math.min(1, f + 0.35 + (y > -1 ? 0.6 : 0))); });
      W._mesh(g, m.cloth, 0, 0, 0, { cast: false });
    }
    const bolt = (P, x, y, z) => { const s = Math.sign(x) * Math.sign(Math.abs(x) - 56); P.add(new THREE.CylinderGeometry(0.62, 0.7, 0.3, 6, 1, true).rotateZ(-s * Math.PI / 2), '#77777c', x, y, z); P.add(new THREE.CircleGeometry(0.62, 6, Math.PI / 6).rotateY(s * Math.PI / 2), '#8b8b90', x + s * 0.15, y, z); };
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) { // A-frame legs
        const leg = W._mesh(paintBy(plank(4, 37.2, 4, 0.4).translate(0, -1.4, 0), (x, y, z, nx, ny, nz, c) => c.set('#c08043').multiplyScalar(Math.abs(ny) > 0.75 ? 0.8 : 1)), m.upright, sx * 56, F + 17, sz * 22);
        leg.rotation.x = sz * 0.28; leg.updateMatrix(); // (0.94) it ends under the top; its solid shape comes 0.75 m through, where a cracker lies on the cloth
        cracker(W, sx * 56, sz * 16.95);
        W._rodOf(leg, 40, 2, 12, { surface: 'wood' }); // (0.35) solid along the slanted leg (it was a wide block)
      }
      box(under, sx * 56 - 2, sx * 56 + 2, -22, -19, -62, 62, '#b97a3e', 0.35); // the beam that carries the benches
      addBox(sx * 56 - 2, sx * 56 + 2, -62, 62, -22, -19, { surface: 'wood' });
      for (const sz of [-1, 1]) { // the posts under the ends of the beam (0.35: drawn now; they were invisible)
        const z0 = sz * 62 - (sz > 0 ? 4 : 0), z1 = sz * 62 + (sz > 0 ? 0 : 4);
        { const L = new Pile(); box(L, sx * 56 - 2, sx * 56 + 2, F, -22, z0, z1, '#bd7d41', 0.4); put(L, m.upright); } // (one by one: each its own soft shadow)
        addBox(sx * 56 - 2, sx * 56 + 2, z0, z1, F, -19, { surface: 'wood' });
        for (const s of [-1, 1]) { bolt(under, sx * 56 + s * 2.05, -20.5, sz * 22.6); bolt(under, sx * 56 + s * 2.05, -20.5, sz * 60); }
      }
    }
    put(under, m.wood);
    for (const sz of [-1, 1]) {
      const z0 = sz > 0 ? 46 : -58, z1 = sz > 0 ? 58 : -46, P = new Pile();
      for (const k of [0, 1]) {
        const z = z0 + 3 + k * 6;
        P.add(plank(128, 3, 5.7, 0.34), grainEnds(WOOD[(k * 3 + (sz > 0 ? 2 : 5)) % 8]), 0, -19.5, z);
        for (const sx of [-1, 1]) for (const dz of [-1.5, 1.5]) screw(P, sx * 56, -18, z + dz);
      }
      box(P, -63, 63, -20.6, -19.6, z0 + 2, z1 - 2, '#6b4122');
      put(P, m.wood);
      addBox(-64, 64, z0, z1, -21, -18, { surface: 'wood' });
    }
  }

  // ---------------------------------------------------------------- the kettle grill (coals heat up like the burners)
  {
    const gx = 150, gz = -95, top = -8, feet = new Pile();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const leg = W._mesh(paintBy(turned([[0, -15], [1.1, -14.9], [1.15, -13.4], [1.0, -13.2], [0.95, 0], [1.05, 15], [0, 15]], 10), (x, y, z, nx, ny, nz, c) => c.set(y < -13.3 ? '#3a3a42' : '#c3c8ce')), m.steel, gx + Math.cos(a) * 12, F + 13, gz + Math.sin(a) * 12);
      leg.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25); leg.updateMatrix();
      W._rodOf(leg, 30, 1.2, 8, { surface: 'steel' }); // (0.35) solid along the slanted leg
    }
    // (0.94) an enamel bowl with a rolled rim, vents and an ash dish; a real grate over the coals
    const bowl = [[0, -22]]; for (let k = 1; k <= 6; k++) { const a = (k / 6) * Math.PI / 2; bowl.push([22 * Math.sin(a), -22 * Math.cos(a)]); }
    const K = new Pile();
    K.add(turned([...bowl, [22.35, 0.1], [22.4, 0.5], [22, 0.75], [21.4, 0.6], [21, 0], [20.6, -1.2], [0, -1.2]], 32), (x, y, z, nx, ny, nz, c) => { const r = Math.hypot(x, z); if (r < 21.2 && y > -1.5) c.set('#4a4448'); else ramp(['#5e1220', '#a81d22', '#cf3027', '#d93a2c'], (y + 22) / 22, c); }, gx, top, gz);
    K.add(new THREE.TorusGeometry(22.08, 0.3, 3, 32).rotateX(Math.PI / 2), '#f0c9a8', gx, top - 3.2, gz, { sx: 0.99, sz: 0.99 }); // a cream pinstripe
    put(K, m.food);
    const G = new Pile();
    G.add(turned([[0, -1.1], [4.4, -0.9], [5.2, 0], [4.9, 0.3], [0, 0.3]], 16), '#b9bec5', gx, top - 22.6, gz);
    for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 1.2; G.add(new THREE.CylinderGeometry(1.7, 1.7, 0.3, 14).rotateX(Math.PI / 2), '#c9ced4', gx + Math.sin(a) * 15.6, top - 15.7, gz + Math.cos(a) * 15.6, { m: new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationX(0.8)).setPosition(gx + Math.sin(a) * 15.6, top - 15.7, gz + Math.cos(a) * 15.6) }); }
    for (let k = -8; k <= 8; k++) { const x = k * 2.4, h = Math.sqrt(20.9 ** 2 - x * x); G.add(new THREE.CylinderGeometry(0.2, 0.2, h * 2, 6, 1, true).rotateX(Math.PI / 2), '#aeb2b8', gx + x, top - 0.12, gz); }
    for (const z of [-11, 11]) G.add(new THREE.CylinderGeometry(0.26, 0.26, Math.sqrt(21 ** 2 - 121) * 2, 6, 1, true).rotateZ(Math.PI / 2), '#9ca1a8', gx, top - 0.36, gz + z);
    put(G, m.steel, { cast: false });
    { // charcoal under the grate
      const R = lcg(5), C = new Pile();
      for (let k = 0; k < 40; k++) { const a = k * 2.4, r = 19 * Math.sqrt((k + 0.5) / 40); C.add(new THREE.OctahedronGeometry(1, 0), k % 5 ? '#39343a' : '#6a5a5a', gx + Math.cos(a) * r, top - 1.15, gz + Math.sin(a) * r, { ry: R() * 3, rx: R() * 3, sx: 2.3, sy: 0.75, sz: 1.9 }); }
      put(C, m.foodMatte, { cast: false });
    }
    W._roundCols(gx, gz, top - 22, top, 8, (y) => Math.sqrt(Math.max(0, 484 - (top - y) ** 2)), { surface: 'steel' }); // (0.35) a round bowl, not a drum
    [[gx - 7, gz - 4], [gx + 7, gz - 4], [gx, gz + 8]].forEach(([x, z], i) => atSeed(12042 + i * 38, () => W._burner(x, top, z, 4.2, x === gx)));
    // a bag of charcoal propped against it: cover from one side
    {
      const g = rbox(12, 22, 24, 1.5, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { // a paper sack: slack in its sides, creased, its mouth rolled over
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = step(6, 10.6, y), dent = 0.35 * (1 + wob(y * 0.5, z * 0.45, x)) * (1 - Math.abs(y) / 11.5);
        p.setXYZ(i, x * (1 - 0.18 * up) - Math.sign(x) * dent, y, z * (1 - 0.03 * up) - Math.sign(z) * dent * 0.6);
      }
      g.computeVertexNormals();
      const B = new Pile().add(g, (x, y, z, nx, ny, nz, c) => c.set(y > 7.4 ? '#c9925a' : '#5a5060').multiplyScalar(0.95 + 0.06 * wob(x, y * 0.6, z * 0.5)), gx + 32, F + 11, gz - 2);
      for (const y of [8.4]) for (const s of [-1, 1]) B.add(plank(0.5, 2.4, 21, 0.2), '#a8713e', gx + 32 + s * 5.35, F + 11 + y, gz - 2, { rz: s * 0.2 });
      put(B, m.foodMatte);
      for (const s of [-1, 1]) stick(label(new THREE.PlaneGeometry(14, 12).rotateY(s * Math.PI / 2), 0), gx + 32 + s * 6.12, F + 11, gz - 2);
    }
    addBox(gx + 26, gx + 38, gz - 14, gz + 10, F, F + 22, { surface: 'plastic' });
    // (0.35) vegetables on the grate: a zucchini and a ring of pineapple, with grill marks
    const V = new Pile();
    V.add(bar([[-5.2, 0, 0], [-2, 0.1, 0.1], [2, 0.1, 0.1], [4.7, 0, 0]], (u) => 1.6 * Math.min(1, 0.72 + 1.6 * Math.min(u, 1 - u)), 10, 12), (px, py, pz, nx, ny, nz, c) => { const a = Math.atan2(pz, py); ramp(['#1f5a22', '#3b8a2c', '#6db23c'], 0.45 + 0.35 * Math.sin(a * 7 + Math.sin(px)) + 0.15 * ny, c); if (py > 0.5 && Math.abs(Math.sin(px * 1.15 + 0.4)) > 0.93) c.set('#3a2412'); }, gx - 2, top + 1.6, gz + 14);
    V.add(new THREE.CylinderGeometry(0.75, 1.0, 1.5, 8).rotateZ(-Math.PI / 2), '#a9b765', gx + 3.6, top + 1.6, gz + 14);
    put(V, m.food);
    const PA = new Pile().add(skin(26, 5, (u, v) => { const a = -u * TAU, b = v * TAU, r = 3.6 + (1.4 + 0.12 * Math.sin(a * 13)) * Math.cos(b); return [r * Math.cos(a), 0.98 * Math.sin(b), r * Math.sin(a)]; }, true, true), (px, py, pz, nx, ny, nz, c) => { const r = Math.hypot(px, pz); ramp(['#fff0a0', '#ffd84a', '#f0a81c'], Math.abs(r - 3.4) / 1.6 * 0.8 + 0.12 * Math.sin(Math.atan2(pz, px) * 26), c); if (py > 0.35 && Math.abs(Math.sin(px * 1.1 + pz * 0.4)) > 0.92) c.set('#8a4a18'); }, gx + 12, top + 1, gz + 9);
    put(PA, m.food);
    W._lyingCyl('x', gx - 7.6, gx + 3.6, top + 1.6, gz + 14, 1.6, { surface: 'fruit' });
    addCyl(gx + 12, gz + 9, 5, top, top + 2, { surface: 'fruit' });
  }

  // ---------------------------------------------------------------- the cooler (y -10) and a melt puddle
  {
    const C = new Pile(), LID = new Pile(), blue = (x, y, z, nx, ny, nz, c) => ramp(['#1c5fa8', '#2f86d6', '#4aa2e6'], 0.5 + y / 24, c).multiplyScalar(y > 9 && ny < 0.9 ? 0.62 : 1);
    C.add(rbox(36, 23.4, 24, 2, 1), blue, -150, F + 11.9, -100);
    box(C, -167, -133, F, F + 1.4, -111, -89, '#e6e0d6', 0.5);
    for (const s of [-1, 1]) { // a moulded panel in each long side, a stripe round it
      box(C, -165, -135, F + 3.4, F + 4.4, -100 + s * 12 - 0.2, -100 + s * 12 + 0.2, '#e6e0d6', 0.18);
      box(C, -165, -135, F + 20.6, F + 21.6, -100 + s * 12 - 0.2, -100 + s * 12 + 0.2, '#e6e0d6', 0.18);
    }
    LID.add(rbox(38, 2.2, 26, 0.7, 1), '#d8d1c3', -150, -11.1, -100); // (its shadow on the box is painted: cast, it had saw teeth)
    { // on top: an ice-blue panel in a dark groove, in three parts, a cup ring in each outer one. All within 3 cm of the lid:
      // the food's rings and everybody's soft shadows lie 4 to 6 cm above what is solid
      const flat = (x, z, w, d, y, c) => LID.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], c);
      flat(-150, -100, 33.6, 21.6, -9.985, '#5f88a2'); for (const [x, w] of [[-161.1, 10.8], [-150, 10.8], [-138.9, 10.8]]) flat(x, -100, w, 21, -9.97, '#94b8cb');
      for (const s of [-1, 1]) LID.add(new THREE.RingGeometry(2.9, 3.25, 26).rotateX(-Math.PI / 2), '#6f98b0', -150 + s * 11.1, -9.962, -96);
    }
    for (const x of [-162, -138]) { box(C, x - 1.6, x + 1.6, -13.6, -10.9, -87.5, -86.7, '#2f86d6', 0.3); box(C, x - 1.2, x + 1.2, -13.4, -11, -113.3, -112.6, '#b9bec5', 0.2); } // latches, hinges
    C.add(new THREE.CylinderGeometry(1.1, 1.25, 0.7, 14).rotateZ(Math.PI / 2), '#ece6da', -131.9, F + 3.2, -94); // the drain plug
    addBox(-168, -132, -112, -88, F, -12, { surface: 'plastic' }); // (0.35) the box, then its wider lid
    addBox(-169, -131, -113, -87, -12, -10, { surface: 'plastic' });
    addBox(-156, -144, -88, -86, -18, -14, { surface: 'plastic' }); // its handle
    C.add(bar([[-155.2, -15.2, -88.2], [-155.2, -15.4, -87], [-154.4, -16.4, -86.7], [-150, -17, -86.7], [-145.6, -16.4, -86.7], [-144.8, -15.4, -87], [-144.8, -15.2, -88.2]], 0.68, 11, 7), '#ece6da');
    for (const x of [-155, -145]) C.add(plank(2, 3.4, 0.8, 0.3), '#d8d1c5', x, -15.6, -87.7);
    put(C, m.food); put(LID, m.food, { cast: false });
    stick(label(new THREE.CircleGeometry(5.3, 24), 3), -150, F + 11, -87.92);
  }
  W._water(-128, F, -80, 14, 9);
  for (const [x, z, a] of [[-122, -70, 0.66], [-135, -76, 0.21]]) {
    addCyl(x, z, 3.1, F, F + 5, { surface: 'ice' }); // (0.52) round: the cube is turned, its corners were outside
    W._mesh(plank(5, 5, 5, 0.8).rotateY(a), m.ice, x, F + 2.5, z);
  }

  // ---------------------------------------------------------------- kiddie pool: get Wet
  {
    const px = -140, pz = 95, r = 30, P = new Pile();
    // (0.28) an inflatable rim you climb over (a ring of solid sections) and water you wade in
    // (0.94) blown up in sections: pinched seams between them, stripes, a valve
    const seams = 16;
    for (let k = 0; k < seams; k++) {
      const g = skin(5, 14, (u, v) => { const a = -(k + 0.5 - 0.5 * Math.cos(u * Math.PI)) * TAU / seams, b = (0.9 * v - 0.2) * TAU, t = 2.4 * (0.8 + 0.2 * Math.sin(u * Math.PI) ** 0.55), q = r + t * Math.cos(b); return [q * Math.cos(a), 2.4 + t * Math.sin(b), q * Math.sin(a)]; }, false);  // (open underneath, where it lies on the grass)
      P.add(g, k % 2 ? '#38a6dd' : k % 4 ? '#ffc93c' : '#efe9de', px, F, pz);
      if (k % 2) { put(P, m.food); P.clear(); } // (two at a time: the shadow under each lies along the ring, not over the pool's floor)
    }
    P.add(new THREE.CylinderGeometry(0.5, 0.65, 0.6, 12), '#e6e0d6', px + 29.4 * Math.cos(-0.6), F + 4.75, pz + 29.4 * Math.sin(-0.6));
    put(P, m.food); P.clear();
    P.add(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), '#3fa9dc', px, F + 0.4, pz); // its floor, a little off the grass
    { // printed on its floor: bubbles and fish
      const disc = (x, z, q, c, h) => P.add(new THREE.CircleGeometry(q, 12).rotateX(-Math.PI / 2), c, px + x, F + 0.4 + h * 1.6, pz + z);
      for (const [x, z, q] of [[-14, -10, 3], [-9, -15, 1.6], [16, 12, 2.6], [11, 17, 1.4], [-18, 8, 1.8], [2, 20, 2], [20, -4, 1.6]]) { disc(x, z, q, '#bfe8f6', 0.13); disc(x, z, q * 0.68, '#3fa9dc', 0.16); }
      for (const [x, z, s, c] of [[-6, 6, 1, '#ff8a4a'], [3, -14, -1, '#ffd23f']]) { P.add(new THREE.CircleGeometry(3.6, 20).rotateX(-Math.PI / 2).scale(1.35, 1, 0.8), c, px + x, F + 0.6, pz + z); P.add(new THREE.CircleGeometry(2.6, 3).rotateX(-Math.PI / 2), c, px + x - s * 6, F + 0.6, pz + z, { ry: s > 0 ? 0 : Math.PI }); disc(x + s * 2.4, z - 0.6, 0.6, '#1d3550', 0.18); }
    }
    for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2; addCyl(px + Math.cos(a) * r, pz + Math.sin(a) * r, 2.5, F, F + 4.8, { surface: 'plastic' }); }
    W._water(px, F + 1, pz, r - 2.4, r - 2.4);
    put(P, m.foodMatte, { cast: false }).userData.noShade = true; P.clear();
    // a rubber duck to hide behind
    const D = '#ffd02e', body = ball(5, 17, 10), bp = body.attributes.position;
    for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), t = step(1.5, 5, -x); bp.setXYZ(i, x * 1.28, (y < 0 ? y * 0.8 : y * 0.78) + t * t * 3.6 * (0.4 + 0.12 * y), z * (1 - 0.42 * t)); }
    body.computeVertexNormals();
    const shade = (x, y, z, nx, ny, nz, c) => ramp(['#f0a012', '#ffc824', '#ffdf52'], 0.55 + 0.45 * ny, c);
    P.add(body, shade, px + 8, F + 7.4, pz - 6);
    P.add(ball(3.4, 14, 9), shade, px + 12, F + 12, pz - 6);
    for (const s of [-1, 1]) {
      P.add(ball(1, 10, 6), shade, px + 6.6, F + 8.3, pz - 6 + s * 4.5, { sx: 3.4, sy: 1.9, sz: 0.9, rz: -0.35, ry: s * 0.12 }); // wings
      P.add(ball(0.62, 8, 5), '#241c2a', px + 14.2, F + 13, pz - 6 + s * 2.35, { sz: 0.7 });
      P.add(ball(0.2, 4, 3), '#ffffff', px + 14.55, F + 13.3, pz - 6 + s * 2.72);
    }
    for (const s of [-1, 1]) P.add(ball(1, 11, 5), '#ff7d1c', px + 15.6, F + 11.6 + s * 0.42, pz - 6, { sx: 1.9, sy: 0.55, sz: 1.5, rz: s * 0.16 }); // a two-part bill
    put(P, m.food); P.clear();
    // it bobs on a fat jet of water: wading through that is no trouble, and the gap under it makes sense
    P.add(turned([[2.9, 0.95], [1.9, 1.2], [1.5, 1.8], [1.5, 2.6], [1.9, 3.3], [2.3, 3.7], [2.2, 4.2]], 16, (a, y) => (y < 3 ? 1 + 0.06 * Math.cos(a * 8) : 1)), '#ffffff', px + 8, F, pz - 6); put(P, m.water, { cast: false }).userData.noShade = true;
    addCyl(px + 8, pz - 6, 5.6, F + 3.4, F + 11.6, { surface: 'plastic' }); // (0.35) the duck's body, then its head
    addCyl(px + 12, pz - 6, 3, F + 9, F + 15.2, { surface: 'plastic' });
  }

  // ---------------------------------------------------------------- the picnic blanket and its giant food
  {
    const bx = 60, bz = 110, ru = (t) => [t[0] / 24, t[2] / 24], RUG = new Pile(), gloss = new Pile(), matte = new Pile();
    const serve = () => { for (const [P, mat] of [[gloss, m.food], [matte, m.foodMatte]]) if (P.n) { put(P, mat); P.clear(); } }; // (one thing at a time, so each darkens to its own foot and has its own soft shadow)
    const dye = (h) => { const k = `fringe ${h}`; if (!_hex.has(k)) { const c = new THREE.Color(h); c.r *= 2; c.g *= 1.75; c.b *= 1.62; _hex.set(k, c); } return k; }; // (it takes the same cloth: made up for that spot's blue)
    RUG.quad([bx - 60, F + 0.02, bz + 35], [bx + 60, F + 0.02, bz + 35], [bx + 60, F + 0.02, bz - 35], [bx - 60, F + 0.02, bz - 35], '#ffffff', ru);
    for (const sx of [-1, 1]) for (let k = 0; k < 40; k++) { // a fringe at both ends
      const z = bz - 34.3 + k * 1.76, x = bx + sx * 60, d = 0.5 * Math.sin(k * 2.3); const q = [[x, F + 0.03, z + 0.62], [x + sx * 2.2, F + 0.03, z + 0.5 + d * 0.5], [x + sx * 2.2, F + 0.03, z + d * 0.5], [x, F + 0.03, z - 0.62]]; if (sx < 0) q.reverse(); RUG.quad(...q, dye(k % 3 ? '#e9e0cc' : '#d8b25e'), () => [0.58, 0.58]);
    }
    W._mesh(RUG.geo(), m.rug, 0, 0, 0, { cast: false });
    // a sandwich: bread, lettuce, cheese, tomato, bread (0.35: no meat)
    const sx = bx - 30, sz = bz - 8, layers = [['#e9c27a', 3.2], ['#6cc04a', 1.2], ['#ffd23f', 1], ['#e0402c', 1.6], ['#e9c27a', 3.2]];
    let y = F;
    for (const [c, h] of layers) { sandwichLayer(c, h, y, sx, sz, gloss, matte); y += h; }
    serve();
    addBox(sx - 11, sx + 11, sz - 11, sz + 11, F, y, { surface: 'fruit' });
    // (0.35) a giant cupcake (it was a burger): a striped paper case, three swirls of frosting, a cherry
    const ux = bx + 2, uz = bz + 18;
    cupcake(ux, uz, gloss, matte); serve();
    W._roundCols(ux, uz, F, F + 9, 2, (y) => 10 + 2 * (y - F) / 9, { surface: 'bread' });
    addCyl(ux, uz, 11, F + 9, F + 13, { surface: 'bread' });
    addCyl(ux, uz, 8.5, F + 13, F + 16, { surface: 'bread' });
    addCyl(ux, uz, 6.5, F + 16, F + 19, { surface: 'bread' });
    addCyl(ux, uz, 4.2, F + 19, F + 22, { surface: 'bread' });
    addCyl(ux, uz, 2.2, F + 22, F + 26.6, { surface: 'fruit' });
    // a corn cob
    cornCob(bx + 34, F + 4, bz - 14, gloss); serve();
    W._lyingCyl('x', bx + 23, bx + 45, F + 4, bz - 14, 4, { surface: 'fruit' }); // (0.35) round, with rounded ends
    W._lyingCyl('x', bx + 20, bx + 48, F + 4, bz - 14, 2.6, { surface: 'fruit' });
    // ketchup and mustard
    for (const [x, z, c] of [[bx - 4, bz - 20, '#d62a1e'], [bx + 6, bz - 24, '#f2c21c']]) {
      const red = c === '#d62a1e', ribs = (a, y) => (y > 18.2 && y < 20 ? 1 + 0.025 * Math.cos(a * 9) : 1), stops = red ? ['#8e1018', '#c81f1a', '#e23a26'] : ['#c67a08', '#eeb018', '#ffd23a'];
      gloss.add(turned([[3.7, 0], [4.3, 0.5], [4.35, 4], [4.2, 5], [4.2, 14.6], [4.35, 15.6], [4.3, 17], [3.8, 18.1], [3.85, 18.5], [3.8, 19.8], [2.5, 20.9], [1.1, 23.6], [0.75, 26.2], [0, 26.5]], 18, ribs), (px, py, pz, nx, ny, nz, q) => { if (py > 24.4) q.set('#f0e8da'); else ramp(stops, 0.25 + py / 30 + 0.2 * ny, q); }, x, F, z); serve();
      const lb = skin(9, 1, (u, v) => { const a = -1.1 + u * 2.2; return [4.26 * Math.sin(a), 5.4 + v * 8.8, 4.26 * Math.cos(a)]; }, false), uv = []; for (let j = 0; j < 2; j++) for (let i = 0; i <= 9; i++) uv.push(i / 9, j);
      lb.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      for (const a of [0.5, 0.5 + Math.PI]) stick(label(lb.clone(), red ? 1 : 2).rotateY(a), x, F, z);
      addCyl(x, z, 4.2, F, F + 18, { surface: 'plastic' }); // (0.35) the bottle, its cone, its nozzle
      W._roundCols(x, z, F + 18, F + 24, 2, (y) => 4 * (1 - (y - F - 18) / 6), { surface: 'plastic' });
      addCyl(x, z, 0.8, F + 23, F + 26.5, { surface: 'plastic' });
    }
    // a slice of watermelon lying on its side, and paper cups
    // (0.35) a half slice standing on its cut edge (half of it was under the lawn)
    melonSlice(bx + 40, F + 0.05, bz + 22, gloss); serve();
    for (const [y0, y1] of [[0, 4], [4, 7.5], [7.5, 10.5], [10.5, 12.6], [12.6, 13.8]]) { // (0.35) stepped to its round top
      const hw = Math.sqrt(196 - ((y0 + y1) / 2) ** 2);
      addBox(bx + 40 - hw, bx + 40 + hw, bz + 20, bz + 24, F + y0, F + y1, { surface: 'fruit' });
    }
    for (const [x, z] of [[bx - 40, bz + 22], [bx - 30, bz + 28]]) {
      paperCup(x, z, gloss); serve();
      addCyl(x, z, 3.6, F, F + 9, { surface: 'plastic' });
      W._ring(x, z, 4, 0.5, F + 9, F + 11, 8, { surface: 'plastic' });
    }
    W._honey(bx + 22, F, bz - 30, 5);
  }

  // ---------------------------------------------------------------- trees and a hedge for cover
  let ti = 0;
  for (const [x, z, r] of [[-200, -30, 7], [205, 70, 8]]) {
    bigTree(W, m, x, z, r, ti++);
    W._roundCols(x, z, F, F + 110, 5, (y) => r * (1.2 - (0.4 * (y - F)) / 110), { surface: 'wood' }); // (0.35) it narrows going up
  }
  for (const [x0, x1, z0, z1] of [[-238, -222, -150, -70], [222, 238, -40, 30], [-120, -40, 150, 162]]) {
    W._mesh(hedge(x1 - x0, 14, z1 - z0), m.leaves, (x0 + x1) / 2, F, (z0 + z1) / 2);
    addBox(x0, x1, z0, z1, F, F + 14, { surface: 'wood' });
  }
  // a garden gnome and a watering can
  gnome(W, m, 120, 60);
  addCyl(120, 60, 3.6, F, F + 10, { surface: 'plastic' }); // (0.35) body, head, hat
  addCyl(120, 60, 2.8, F + 10, F + 14.6, { surface: 'plastic' });
  W._roundCols(120, 60, F + 14.6, F + 21.5, 3, (y) => 3.3 * (1 - (y - F - 13.5) / 8), { surface: 'plastic' });
  {
    const P = new Pile(), Z = '#c4cbd0', Y = '#d9dee2';
    P.add(turned([[6.6, 0], [7, 0.4], [7, 0.9], [6.8, 1.3], [6.8, 5.2], [7, 5.5], [7, 6.1], [6.8, 6.4], [6.8, 10.8], [7, 11.2], [6.9, 11.95], [6.3, 11.8], [6.2, 11], [0, 10.9]], 20), (x, y, z, nx, ny, nz, c) => c.set(y > 10.7 && Math.hypot(x, z) < 6.35 ? '#5b6a72' : (y > 5.1 && y < 6.5) || y > 11 || y < 1.2 ? Y : Z), -60, F, -130);
    P.add(skin(10, 2, (u, v) => { const a = -Math.PI / 2 + u * Math.PI, q = 1 - v; return [-6.7 * Math.cos(a) * q, 11.9 + 0.35 * Math.sin(v * Math.PI / 2), 6.7 * Math.sin(a)]; }, false), Y, -60, F, -130); // half its mouth covered
    P.add(bar([[-54.4, F + 6.4, -130], [-53.5, F + 7.2, -130], [-48.6, F + 11.1, -130], [-44.6, F + 14.3, -130]], (u) => 1.45 - 0.45 * u, 3, 10), Z);
    P.add(turned([[0, -0.6], [1, -0.6], [1.7, 0.9], [1.75, 1.2], [1.5, 1.35], [0, 1.45]], 12), (x, y, z, nx, ny, nz, c) => c.set('#c98a52'), -44.2, F + 14.6, -130, { rz: -0.9 }); // a copper rose
    P.add(bar([[-60.6, F + 12.2, -136.6], [-62.6, F + 12.3, -136], [-66, F + 12.35, -132.6], [-66, F + 12.35, -127.4], [-62.6, F + 12.3, -124], [-60.6, F + 12.2, -123.4]], 0.36, 9, 5), '#aab2b8'); // its handle, folded down
    put(P, m.steel);
  }
  W._rod(new THREE.Vector3(-53.5, F + 7.2, -130), new THREE.Vector3(-43.7, F + 15, -130), 1.2, 7, { surface: 'steel' }); // the spout (0.35: along it)
  addCyl(-60, -130, 7, F, F + 12, { surface: 'steel' });

  greenery(W, m);

  // ---------------------------------------------------------------- pads, the giant tomato, the tide, spawns
  W._pads([
    [-84, 0, -52, 0, 0], [84, 0, 52, 0, 0], [-84, 18, -44, 0, 14], [84, -18, 44, 0, -14],
    [-150, 30, -50, 0, 20], [150, 30, 50, 0, -20], [0, 120, 10, 0, 22], [-30, -120, -20, 0, -22],
    [0, 74, 0, -18, 52], [0, -74, 0, -18, -52], [-40, 76, -36, -18, 52], [40, -76, 36, -18, -52],
    [-120, -100, -150, -10, -100], [118, -122, 150, -8, -112],
  ]);
  W._landmark(-34, 12);
  W._tide();
  // spawn spots for food: the table, the benches, the cooler and around the lawn
  const pts = [];
  atSeed(12774, () => { // (0.94) drawn where 0.93 had them, however many shapes the garden is made of
    for (let i = 0; i < 18; i++) pts.push(W.randomOpenSpot('table', 4));
    for (let i = 0; i < 8; i++) pts.push(W.randomOpenSpot('bench', 2));
    for (let i = 0; i < 2; i++) pts.push(W.randomOpenSpot('cooler', 3));
    for (let i = 0; i < 30; i++) pts.push(W.randomOpenSpot('floor', 4));
  });
  W.spawnPoints = pts;
}

// ================================================================ the parts (0.94)
// ---------------------------------------------------------------- beyond the garden: sky, clouds, hills
function scenery(W) {
  const S = { add: (o) => { o.userData.noStain = true; W.scene.add(o); } };
  // Low sees only 430 m: what lies further is drawn at the very back instead of being cut off half way, and there the
  // hills fade into the haze like everything before them.
  const flat = (o, haze = 0) => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: haze > 0, ...o }); m.customProgramCacheKey = () => `beyond-${haze}`;
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n  gl_Position.z = min(gl_Position.z, gl_Position.w * ${(0.999999 - haze * 0.0000015).toFixed(7)});`); if (haze) sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `
  #ifdef USE_FOG
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 0.72 * (1.0 - smoothstep(420.0, 640.0, fogFar)));
  #endif`); }; return m; };
  { // deep blue overhead, pale and a little warm at the horizon, brighter round the sun
    const g = new THREE.SphereGeometry(1100, 24, 9, 0, TAU, 0, Math.PI / 2), sun = new THREE.Vector3(140, 250, 110).normalize(), warm = new THREE.Color('#ffe9bd');
    paintBy(g, (x, y, z, nx, ny, nz, c) => {
      const h = Math.max(0, y / 1100); ramp(['#f1f3e6', '#c5e7f7', '#8ccdf3', '#62b1ec', '#4a9de4', '#3f8fdc', '#3a86d4'], Math.pow(h, 0.62), c);
      const d = Math.max(0, (x * sun.x + y * sun.y + z * sun.z) / 1100); const k = 0.95 * d ** 70 + 0.3 * d ** 14; c.r += warm.r * k; c.g += warm.g * k; c.b += warm.b * k;
    });
    const sky = new THREE.Mesh(g, flat({ side: THREE.BackSide, depthWrite: false }));
    sky.position.y = F - 40; sky.renderOrder = -3;
    S.add(sky);
  }
  { // clouds: heaps of soft balls on a flat foot, lit from above, lilac underneath
    const white = flat(), R = lcg(23);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + speck(R, -0.25, 0.25), d = speck(R, 560, 820), s = speck(R, 0.8, 1.35), L = [[0, 0, 0, 34]];
      const P = new Pile(), n = 7; for (let k = 0; k < n; k++) { const t = k / (n - 1) * 2 - 1; L.push([t * 52, speck(R, -4, 10) + 14 * (1 - t * t), speck(R, -9, 9), speck(R, 18, 25) * (1 - 0.25 * t * t)]); }
      const g = puff(L, 3, 0.2, null, 2.3), p = g.attributes.position, cr = g.attributes.crease, c = new Float32Array(p.count * 3);
      for (let j = 0; j < p.count; j++) if (p.getY(j) < -4) p.setY(j, -4 + (p.getY(j) + 4) * 0.16);
      g.computeVertexNormals();
      for (let j = 0; j < p.count; j++) { const ny = g.attributes.normal.getY(j); ramp(['#a9bfe0', '#cfdcee', '#f2f3f4', '#fffdf6'], 0.34 + 0.4 * ny + p.getY(j) / 130 - 0.2 * cr.getX(j), _c); c.set([_c.r, _c.g, _c.b], j * 3); }
      g.deleteAttribute('crease'); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      const y = speck(R, 150, 330);
      P.add(g, null, Math.cos(a) * d, y, Math.sin(a) * d, { ry: Math.PI / 2 - a, sx: s * 1.25, sy: s * 0.95, sz: s });
      const cloud = new THREE.Mesh(P.geo(), white); cloud.renderOrder = -2; S.add(cloud);
    }
  }
  { // two rows of hills, bluer the further off, the nearer one wooded along its crest
    for (const [r, h0, stops, seed, trees] of [[900, 112, ['#cfe6ea', '#a9d0d8', '#86b9cc'], 2.2, 0], [610, 46, ['#cfe5c8', '#a5cf9a', '#7bb479', '#5f9f69'], 0.4, 1]]) {
      const crest = (a) => h0 * (0.72 + 0.24 * Math.sin(a * 3 + seed) + 0.16 * Math.sin(a * 5 + seed * 3) + 0.07 * Math.sin(a * 11 + seed)) + (trees ? 7 * Math.abs(Math.sin(a * 51)) * (0.5 + 0.5 * Math.sin(a * 9 + 1)) + 4 * Math.abs(Math.sin(a * 97 + 1)) : 0);
      const P = new Pile().add(skin(trees ? 110 : 40, 2, (u, v) => { const a = u * TAU; return [r * Math.cos(a), F - 6 + v ** 0.8 * (crest(a) - F + 6), r * Math.sin(a)]; }), (x, y, z, nx, ny, nz, c) => ramp(stops, (y - F) / (h0 - F) * (trees ? 1.05 : 0.95) + 0.05 * Math.sin(Math.atan2(z, x) * 17), c));
      const hills = new THREE.Mesh(P.geo(), flat({}, 1 + trees)); hills.renderOrder = -1; S.add(hills);
    }
  }
}

// The house, the neighbours and the trees over the fence, on Low: what would lie past its view (430 m) keeps its place just
// before the hills instead of being cut off, and the haze leaves it a little of its colour. Elsewhere nothing changes.
// (lift: drawn a little before what it is fixed to. near: for things inside the garden: only the haze part)
function beyond(m, lift = 0, near = false) {
  const own = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh) => { own.call(m, sh);
    if (!near) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  if (gl_Position.z > gl_Position.w * 0.99999) gl_Position.z = gl_Position.w * 0.999994 - 0.0016;' + (lift ? `\n  gl_Position.z -= gl_Position.w * ${lift.toFixed(6)};` : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('fogColor, fogFactor )', 'fogColor, min( fogFactor, mix( 0.8, 1.0, smoothstep( 420.0, 640.0, fogFar ) ) ) )'));
  };
  m.customProgramCacheKey = () => `${key}|beyond${near ? 'near' : lift}`;
  if (!near) m.userData.look = false; // (never merged into the lowest tier's plain shapes: those would be cut off again)
  return m;
}
// ... and it is drawn there at all: its bounds reach into what Low sees.
const reach = (W, o) => {
  if (!(W.quality.far < 1000)) return o;
  const g = o.geometry; g.computeBoundingSphere(); const b = g.boundingSphere, c = b.center.clone().applyEuler(o.rotation).add(o.position);
  b.radius = Math.max(b.radius, Math.hypot(Math.abs(c.x) + 235, Math.max(168 - c.z, c.z + 178)) - W.quality.far + 40); return o;
};

// ---------------------------------------------------------------- fence, house, neighbours, trees over the fence
function fenceAndHouse(W, put) {
  const m = W.mats, H = 34, R = lcg(3);
  const low = W.quality.far < 1000, plaster = () => detailed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { kind: 'speckle', size: 12, amount: 0.07, macro: 0.03 });
  // (on Low the house's trim is drawn apart from its long boards: where one runs past the view, its depth is not exact)
  if (low) for (const k of ['leaves', 'upright', 'fence']) beyond(m[k], 0, true);
  m.houseTrim = low ? beyond(plaster(), 0.00004) : m.house; beyond(m.house); beyond(m.glass, low ? 0.00004 : 0); m.farLeaves = beyond(detailed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), { kind: 'speckle', size: 10, amount: 0.3, macro: 0.05 })); m.farBark = beyond(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 }));
  // One picket: a board with a round head, its face where the fence always was, its edges rolled back.
  const picket = (w, h) => {
    const a = w / 2, k = a * 0.95, rows = [[a, 0], [a, h - k]]; for (const t of [48, 90]) rows.push([a * Math.cos(t * Math.PI / 180), h - k + k * Math.sin(t * Math.PI / 180)]);
    const e = 0.42, inn = rows.map(([x, y]) => [x * (a - e) / a, y <= h - k ? y : h - k + (y - h + k) * (k - e) / k]), P = [], N = [];
    const v = (p, n) => { P.push(...p); N.push(...n); }, F0 = [0, 0, 1];
    for (let j = 0; j + 1 < rows.length; j++) {
      const [x0, y0] = inn[j], [x1, y1] = inn[j + 1];
      v([-x0, y0, 0], F0); v([x0, y0, 0], F0); v([x1, y1, 0], F0); if (x1 > 0.01) { v([-x0, y0, 0], F0); v([x1, y1, 0], F0); v([-x1, y1, 0], F0); }
      const nr = (q) => { const [x, y] = rows[q]; return y <= h - k + 0.01 ? [1, 0] : [x / a, (y - h + k) / k]; }, n0 = nr(j), n1 = nr(j + 1);
      for (const s of [1, -1]) { const A = [s * x0, y0, 0], B = [s * rows[j][0], rows[j][1], -0.9], C = [s * rows[j + 1][0], rows[j + 1][1], -0.9], D = [s * x1, y1, 0], n = (q) => [s * q[0], q[1], 0.15], a1 = [[A, F0], [B, n(n0)], [C, n(n1)], [D, F0]]; for (const q of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) v(...a1[q]); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); return g;
  };
  const WHITE = '#ece4d6', tint = (hex) => { const k = speck(R, 0.93, 1.02), w = speck(R, 0, 0.05); return (x, y, z, nx, ny, nz, c) => c.set(hex).multiplyScalar(k).lerp(_c.set('#c9a779'), w); };
  // each side: from, to, facing (turn), in stretches of 22 slots: a post, ten pickets, a post, ten pickets, on two rails
  for (const [x0, z0, x1, z1, ry, n] of [[-243, -178, 243, -178, 0, 4], [243, 168, -243, 168, Math.PI, 4], [-243, 168, -243, -178, Math.PI / 2, 3], [243, -178, 243, 168, -Math.PI / 2, 3]]) {
    const len = Math.hypot(x1 - x0, z1 - z0), slots = n * 22, pitch = len / slots, dx = (x1 - x0) / len, dz = (z1 - z0) / len;
    const pk = picket(pitch - 0.62, H), nx = Math.sin(ry), nz = Math.cos(ry);
    for (let s = 0; s < n; s++) {
      const P = new Pile();
      for (let i = 0; i < 22; i++) {
        const t = (s * 22 + i) * pitch, x = x0 + dx * t, z = z0 + dz * t;
        if (i % 11) { P.add(pk, tint(WHITE), x, F, z, { ry, sy: 1 + 0.012 * Math.sin(i * 4.7 + s) }); continue; }
        const px = x - nx * 2.6, pz = z - nz * 2.6; // a post with a cap and a ball
        P.add(new THREE.BoxGeometry(6, 38, 6), '#e4dbcb', px, F + 19, pz, { ry }); P.add(new THREE.CylinderGeometry(4.6, 5.4, 1.8, 4, 1).rotateY(Math.PI / 4), '#f0e9dd', px, F + 38.8, pz, { ry });
        P.add(ball(2.5, 7, 3), '#f0e9dd', px, F + 41.4, pz);
      }
      const mid = (s * 22 + 11) * pitch, mx = x0 + dx * mid - nx * 1.7, mz = z0 + dz * mid - nz * 1.7;
      for (const y of [8, 25]) P.add(new THREE.BoxGeometry(22 * pitch, 3.6, 1.4), '#cfc4b2', mx, F + y, mz, { ry });
      put(P, m.fence, { cast: false });
    }
  }
  house(W, put);
  { // the neighbours' roofs, softened by the haze
    const hut = (x, z, w, d, h, wall, roof, door, ry) => {
      const q = new Pile(); q.add(shown(w, h, d, false), wall, 0, h / 2, 0);
      for (const s of [-1, 1]) q.add(new THREE.BoxGeometry(w + 14, 3, Math.hypot(d / 2 + 8, d * 0.42)), roof, 0, h + d * 0.2, s * (d / 4 + 2), { rx: s * Math.atan2(d * 0.42, d / 2 + 8) });
      for (const s of [-1, 1]) q.add(new THREE.CylinderGeometry(0.01, d / 2, d * 0.4, 4, 1).rotateY(Math.PI / 4).scale(0.02, 1, 1.35), wall, s * w * 0.495, h + d * 0.2, 0);
      q.add(shown(12, 36, 12, false), '#a8604a', w * 0.28, h + d * 0.4, d * 0.1);
      const T = '#f0e9dd', z1 = d / 2, pane = (x, y, z, a, b) => { q.quad([x - a, y - b, z], [x + a, y - b, z], [x + a, y + b, z], [x - a, y + b, z], '#6d9fbc', null, '#a9d0e0'); for (const [u, v] of [[0.7, b], [a, 0.7]]) q.quad([x - u, y - v, z + 0.5], [x + u, y - v, z + 0.5], [x + u, y + v, z + 0.5], [x - u, y + v, z + 0.5], T); };
      for (const s of [-1, 0, 1]) { const X = s * w * 0.3, Y = h * 0.72; q.add(shown(21, 25, 2, false), T, X, Y, z1); pane(X, Y, z1 + 1.2, 8, 10); q.add(shown(24, 2.4, 5, false), T, X, Y - 13, z1 + 1); for (const k of [-1, 1]) q.add(shown(6.4, 24, 1.6, false), door, X + k * 14.4, Y, z1 + 0.6); }
      q.add(shown(w + 2, 4, 2.4, false), T, 0, h - 3, z1); q.add(shown(w + 14, 3, 3, false), T, 0, h - 3.6, z1 + 9); // a board under the eaves, a gutter
      for (const s of [-1, 1]) q.add(shown(4, h, 2.4, false), T, s * (w / 2 - 1.6), h / 2, z1);
      { const X = -w * 0.16, Y = h + d * 0.17, Z = z1 - d * 0.2; q.add(new THREE.BoxGeometry(24, 22, d * 0.3), wall, X, Y, Z - d * 0.06); pane(X, Y + 0.5, Z + d * 0.09 + 0.6, 7, 7); for (const s of [-1, 1]) q.add(new THREE.BoxGeometry(19, 2.6, d * 0.36), roof, X + s * 7.6, Y + 14.6, Z - d * 0.05, { rz: -s * 0.55 }); q.add(new THREE.CylinderGeometry(12, 12, 1, 3, 1).rotateX(Math.PI / 2).scale(1, 0.55, 1), T, X, Y + 13.6, Z + d * 0.09 - 0.4); } // a dormer
      reach(W, put(new Pile().add(q.geo(), null, x, F, z, { ry }), m.house, { cast: false })).userData.noShade = true; // (each its own: only the ones in sight are drawn; no soft shadow at a foot nobody sees)
    };
    hut(-430, -40, 150, 110, 88, '#cfd9c4', '#6f7f8a', '#4a6f94', Math.PI / 2 - 0.1); hut(450, 60, 160, 110, 92, '#e8c9b0', '#96563f', '#4f8a62', -Math.PI / 2 + 0.12);
    hut(120, 420, 170, 110, 84, '#d6dfe6', '#a8604a', '#c4604a', Math.PI + 0.08); hut(-170, 430, 140, 100, 90, '#eadcb6', '#5f7f78', '#3f8f8a', Math.PI - 0.12); hut(330, -400, 140, 100, 84, '#dfe6d2', '#7a5a4a', '#b8643f', -0.5);
  }
  const lt = lcg(88); // treetops over the fences
  for (const [x, z] of [[-320, -60], [-330, 90], [330, -40], [320, 110], [200, -300], [260, 240], [-260, 250]]) {
    const T = new Pile(); T.add(turned([[0, 0], [13, 0], [10.4, 5], [8.6, 16], [6, 110]], 8), (px, py, pz, nx, ny, nz, c) => ramp(['#5a3a26', '#7d5636'], 0.5 + 0.5 * nx, c), x, F, z);
    const g = leafMass(lt, 52, 0.86, Math.abs(x) > 300 ? 4 : 3, 11);
    { const o = W._mesh(g, m.farLeaves, x, F + 138, z, { cast: false }); o.rotation.y = x; reach(W, o); }
    reach(W, put(T, m.farBark, { cast: false })).userData.noShade = true;
  }
}

// A box without the faces nobody can see: its back, and its top where that is high over everybody's head.
function shown(w, h, d, top = true) {
  const g = new THREE.BoxGeometry(w, h, d), I = Array.from(g.index.array); g.setIndex(top ? I.slice(0, 30) : [...I.slice(0, 12), ...I.slice(18, 30)]); return g;
}
function house(W, put) {
  const box = (P, x0, x1, y0, y1, z0, z1, color) => P.add(shown(x1 - x0, y1 - y0, z1 - z0, y1 < 30), color, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); // (seen from 250 m: no rounded edges)
  const m = W.mats, X0 = -200, X1 = 120, Z0 = -330, Z1 = -250, zc = -290, EAVE = 118, RIDGE = 180, P = new Pile(), G = new Pile(), B = new Pile(), TRIM = '#f0e9dd', WALL = '#ecd9ac', SHUT = '#3f8f8a';
  // lapped boards: each leans out to a lip with a dark line under it
  const lap = 5.35;
  for (let y = 0; y < EAVE - 0.1; y += lap) {
    const a = F + y, b = F + Math.min(EAVE, y + lap), col = _c2.set(WALL).multiplyScalar(0.96 + 0.05 * Math.sin(y * 3.7)).getStyle();
    B.quad([X0, a, Z1 + 0.9], [X1, a, Z1 + 0.9], [X1, b, Z1], [X0, b, Z1], col, null, '#c4aa74'); B.quad([X0, a, Z1], [X1, a, Z1], [X1, a, Z1 + 0.9], [X0, a, Z1 + 0.9], '#a88a5c');
  }
  for (const s of [-1, 1]) { const x = s > 0 ? X1 : X0; // the gable ends, narrowing under the roof
    for (let y = 0; y < RIDGE - 1; y += lap) {
      const half = (q) => (q <= EAVE ? 40 : Math.max(0, 40 * (RIDGE - q) / (RIDGE - EAVE))), a = F + y, y2 = Math.min(RIDGE, y + lap), b = F + y2, h0 = half(y), h1 = half(y2), o = x + s * 0.9;
      const q = [[o, a, zc + h0], [o, a, zc - h0], [x, b, zc - h1], [x, b, zc + h1]], u = [[x, a, zc + h0], [x, a, zc - h0], [o, a, zc - h0], [o, a, zc + h0]]; if (s < 0) { q.reverse(); u.reverse(); }
      B.quad(...q, s > 0 ? WALL : '#c4aa74', null, s > 0 ? '#c4aa74' : WALL); B.quad(...u, '#a88a5c');
    }
    if (s > 0) for (const [q, geo, c, o] of [[P, new THREE.CylinderGeometry(11, 11, 1.6, 16).rotateZ(Math.PI / 2), TRIM, 1.2], [G, new THREE.CylinderGeometry(8.4, 8.4, 2, 16).rotateZ(Math.PI / 2), '#6fa6c4', 1.4], [P, new THREE.BoxGeometry(0.8, 17, 1.4), TRIM, 2.3], [P, new THREE.BoxGeometry(0.8, 1.4, 17), TRIM, 2.3]]) q.add(geo, c, x + o, F + 134, zc); // (a round window; the other end nobody can see it on)
  }
  for (const x of [X0, X1]) box(P, x - 2.4, x + 2.4, F, F + EAVE, Z1 - 2, Z1 + 1.8, TRIM, 0.6); // corner boards
  // windows: frame, sill, bars, curtains, shutters, a box of flowers
  const ico = new THREE.ConeGeometry(1, 1, 5, 1, true).translate(0, 0.42, 0); // (a flower's upper half: the rest is in the box)
  const win = (x, y, w = 32, h = 32) => {
    const x0 = x - w / 2, x1 = x + w / 2, z = Z1 + 1;
    G.quad([x0, y, z], [x1, y, z], [x1, y + h, z], [x0, y + h, z], '#6fa3c2');
    G.quad([x0 + w * 0.12, y, z + 0.1], [x0 + w * 0.3, y, z + 0.1], [x0 + w * 0.72, y + h, z + 0.1], [x0 + w * 0.5, y + h, z + 0.1], '#a9d3e4'); // the sky in the pane
    for (const s of [-1, 1]) { const e = x + s * w / 2, t = [[e, y, z + 0.2], [e - s * w * 0.13, y, z + 0.2], [e - s * w * 0.4, y + h, z + 0.2], [e, y + h, z + 0.2]]; if (s > 0) t.reverse(); G.quad(...t, '#dfe6e2'); }
    box(P, x0 - 3, x0, y - 2, y + h + 2, z - 1, z + 2, TRIM, 0.5); box(P, x1, x1 + 3, y - 2, y + h + 2, z - 1, z + 2, TRIM, 0.5);
    box(P, x0 - 4.6, x1 + 4.6, y + h, y + h + 4, z - 1, z + 3, TRIM, 0.7); box(P, x0 - 5, x1 + 5, y - 3, y, z - 1, z + 4.4, TRIM, 0.7);
    box(P, x - 0.9, x + 0.9, y, y + h, z - 0.2, z + 1.2, TRIM, 0.3); box(P, x0, x1, y + h * 0.5 - 0.9, y + h * 0.5 + 0.9, z - 0.2, z + 1.2, TRIM, 0.3);
    for (const s of [-1, 1]) { const c = x + s * (w / 2 + 9.4); box(P, c - 5.6, c + 5.6, y - 1.6, y + h + 1.6, z - 0.6, z + 1.2, SHUT, 0.5); for (let k = 0; k < 5; k++) { const q = y + 1.4 + k * (h - 3.4) / 4.75; P.quad([c - 4.2, q, z + 2], [c + 4.2, q, z + 2], [c + 4.2, q + 4.2, z + 1.25], [c - 4.2, q + 4.2, z + 1.25], '#5cb0a7'); P.quad([c - 4.2, q, z + 1.25], [c + 4.2, q, z + 1.25], [c + 4.2, q, z + 2], [c - 4.2, q, z + 2], '#24605c'); } }
    box(P, x0 - 2, x1 + 2, y - 8.6, y - 3.2, z + 0.4, z + 6, '#b8693f', 0.8);
    const R = lcg(x + 400); for (let k = 0; k < 11; k++) { const q = x0 + (k + 0.5) * w / 11; P.add(ico, k % 2 ? ['#e8536a', '#f7c23c', '#f3ece0'][k % 3] : '#4f9a3e', q + speck(R, -0.6, 0.6), y - 2.6 + speck(R, -0.6, 1.4), z + 3.4 + speck(R, -1, 1.6), { s: k % 2 ? 2.1 : 3.1 }); }
  };
  for (const x of [-160, -100, 20, 80]) win(x, F + 60);
  { // the back door under a little porch, three steps down to the grass
    const x = -40, z = Z1 + 1;
    box(P, x - 18, x + 18, F + 6, F + 56, z - 1, z + 1, '#c4513c', 0.5); box(P, x - 22, x - 18, F + 5, F + 60, z - 1, z + 2.6, TRIM, 0.6); box(P, x + 18, x + 22, F + 5, F + 60, z - 1, z + 2.6, TRIM, 0.6);
    for (const s of [-1, 1]) { box(P, x + s * 8.6 - 6, x + s * 8.6 + 6, F + 11, F + 27, z + 0.4, z + 1.7, '#d8674e', 0.4); G.quad([x + s * 8.6 - 6, F + 33, z + 1.2], [x + s * 8.6 + 6, F + 33, z + 1.2], [x + s * 8.6 + 6, F + 51, z + 1.2], [x + s * 8.6 - 6, F + 51, z + 1.2], '#8fc0d6'); }
    P.add(ball(1.5, 6, 4), '#e0b04a', x + 14.6, F + 30, z + 2.6);
    for (let k = 0; k < 3; k++) box(P, x - 26 - k * 2, x + 26 + k * 2, F, F + 6 - k * 2, z, z + 17 + k * 6, ['#d3cabb', '#c9bfaf', '#bfb5a5'][k], 0.5);
    for (const s of [-1, 1]) { box(P, x + s * 23 - 1.7, x + s * 23 + 1.7, F + 5, F + 66, z + 12, z + 15.4, TRIM, 0.5); P.add(new THREE.BoxGeometry(36, 2.4, 24), '#b55a40', x + s * 15, F + 74.5, z + 8, { rz: -s * 0.46 }); }
    box(P, x - 27, x + 27, F + 63, F + 67, z, z + 17, TRIM, 0.6);
  }
  // the roof: rows of round-ended tiles, each row lying on the one below
  const TILE = ['#b4523a', '#c25f42', '#a94a37', '#ba5a3c', '#cb6b49'], rows = 7, zE = Z1 + 9, y0 = F + EAVE - 7, y1 = F + RIDGE + 2, tw = 14.4, across = Math.round((X1 - X0 + 24) / tw), rl = X0 - 12;
  const at = (t, lift) => [y0 + (y1 - y0) * t + lift, zE + (zc - zE) * t + lift * 0.6];
  { const [a, b] = at(0, 0), [c, d] = at(1, 0); for (let i = 0, w = across * tw / 6; i < 6; i++) B.quad([rl + i * w, a, b], [rl + (i + 1) * w, a, b], [rl + (i + 1) * w, c, d], [rl + i * w, c, d], '#6e2f28'); B.quad([rl + across * tw, a, 2 * zc - b], [rl, a, 2 * zc - b], [rl, c, d], [rl + across * tw, c, d], '#a94a37');
    const rr = rl + across * tw, U = '#c9a878', V = '#a9865a'; // ... and its lining: boards you see from below wherever it reaches past the walls
    for (const [p, q] of [[rl, X0 + 1], [X1 - 1, rr]]) { B.quad([p, a - 1.4, b], [p, c - 1.4, d], [q, c - 1.4, d], [q, a - 1.4, b], U, null, V); B.quad([p, c - 1.4, d], [p, a - 1.4, 2 * zc - b], [q, a - 1.4, 2 * zc - b], [q, c - 1.4, d], V, null, U); }
    B.quad([rl, a, Z1 - 2], [rl + across * tw, a, Z1 - 2], [rl + across * tw, a, b], [rl, a, b], '#d9cfbf'); }
  const tile = new THREE.BufferGeometry(); { const [w, h] = [tw / 2 - 0.3, (Math.hypot(y1 - y0, zc - zE) / rows) * 1.16], p = [[-w, h, 0], [-w, 3.2, 1.5], [-w * 0.48, 0.2, 1.8], [w * 0.48, 0.2, 1.8], [w, 3.2, 1.5], [w, h, 0]], V = []; for (let i = 1; i < 5; i++) V.push(...p[0], ...p[i], ...p[i + 1]); tile.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V), 3)); tile.computeVertexNormals(); }
  const lean = Math.atan2(zE - zc, y1 - y0);
  for (let j = 0; j < rows; j++) for (let i = 0; i < across; i++) {
    const [y, z] = at(j / rows, 0.3), sh = j % 2 ? 0.5 : 0; if (j % 2 && i === across - 1) continue;
    P.add(tile, TILE[(i * 7 + j * 3 + ((i * j) % 4)) % 5], rl + (i + 0.5 + sh) * tw, y, z, { rx: -lean });
  }
  for (let i = 0; i < 10; i++) P.add(new THREE.CylinderGeometry(3, 3.4, 36, 6, 1, true), TILE[i % 5], rl + 18 + i * (across * tw - 36) / 9, y1 + 0.6, zc, { rz: Math.PI / 2 }); // ridge tiles
  for (const s of [-1, 1]) { const x = s > 0 ? rl + across * tw + 0.4 : rl - 0.4; for (const f of [-1, 1]) P.add(new THREE.BoxGeometry(2, Math.hypot(y1 - y0, zc - zE) + 2, 4.4), TRIM, x, (y0 + y1) / 2 - 1.4, zc + f * (zE - zc) / 2, { rx: -f * lean }); } // barge boards
  P.add(bar([[rl, y0 - 0.6, zE + 1.4], [-40, y0 - 0.6, zE + 1.4], [rl + across * tw, y0 - 0.6, zE + 1.4]], 2, 2, 7), TRIM); // the gutter, its pipes
  for (const x of [X0 + 5, X1 - 5]) P.add(bar([[x, y0 - 1, zE], [x, y0 - 5, zE - 1], [x, y0 - 10, Z1 + 3.4], [x, F + 40, Z1 + 3.4], [x, F + 2, Z1 + 3.4]], 1.5, 6, 5), TRIM);
  for (const [x, z, h] of [[-120, -300, 46]]) { // the chimney, course by course, with two pots
    for (let k = 0; k < 10; k++) B.add(shown(26 - (k % 2) * 0.9, h / 9.6, 20 - (k % 2) * 0.9, false), k % 2 ? '#b8674c' : '#a95842', x, F + 152 + k * h / 9.6, z);
    B.add(shown(31, 4, 25, false), '#d9cfbf', x, F + 201, z); for (const s of [-1, 1]) B.add(turned([[4, 0], [3.4, 7], [4.2, 8], [4.2, 9.6]], 9), '#c9764f', x + s * 6.6, F + 203, z);
  }
  for (const [q, mat] of [[B, m.house], [P, m.houseTrim], [G, m.glass]]) reach(W, put(q, mat, { cast: false })).userData.noShade = true;
}
const _c2 = new THREE.Color();

// ---------------------------------------------------------------- trees and hedges near by
function bigTree(W, m, x, z, r, i) {
  const R = lcg(500 + i * 77), T = new Pile(), H = 112, ph = i * 1.3;
  const lobes = (a, y) => { const k = Math.exp(-y / 5); return 1 + k * (0.075 * Math.cos(5 * a + ph) - 0.03) + 0.028 * Math.sin(a * 13 + 1.6 * Math.sin(y * 0.16 + i) + 0.6 * Math.sin(a * 3 + y * 0.05)); };
  const bark = (px, py, pz, nx, ny, nz, c) => { const a = Math.atan2(-pz, px), g = Math.sin(a * 13 + 1.6 * Math.sin(py * 0.16 + i) + 0.6 * Math.sin(a * 3 + py * 0.05)); ramp(['#4c3020', '#7a5233', '#a27548'], 0.5 + 0.38 * g + 0.12 * Math.sin(py * 0.9 + a * 4), c); };
  T.add(turned([0, 1, 3, 7, 14, 26, 44, 68, H].map((y) => [r * (1.2 - 0.4 * y / 110), y]), 28, lobes), bark, x, F, z);
  for (let k = 0; k < 5; k++) { // roots running out under the grass (low enough to walk over)
    const a = -(ph + k * TAU / 5), l = r * speck(R, 1.9, 2.5), bend = speck(R, -0.25, 0.25), at = (d, b, y) => [Math.cos(a + b) * d, y, Math.sin(a + b) * d];
    T.add(bar([at(r * 0.9, 0, 0.1), at(r * 1.35, bend * 0.3, -0.35), at(l * 0.8, bend, -0.5), at(l, bend * 1.6, -0.75)], (u) => 0.95 - 0.35 * u, 3, 5), '#7a5233', x, F, z);
  }
  const side = [[0.6, 27, 100, 21], [2.7, 29, 108, 19], [4.6, 25, 96, 18]];
  for (const [a, d, y, s] of side) {
    const q = a + i * 0.9, X = Math.cos(q), Z = Math.sin(q);
    T.add(bar([[X * r * 0.3, 58, Z * r * 0.3], [X * d * 0.35, 72, Z * d * 0.35], [X * d * 0.75, y - 12, Z * d * 0.75], [X * d, y, Z * d]], (u) => r * (0.42 - 0.26 * u), 4, 7), '#7a5233', x, F, z);
    W._mesh(leafMass(R, s, 0.84, 3, 8), m.leaves, x + X * d, F + y, z + Z * d);
  }
  W._mesh(T.geo(), m.upright, 0, 0, 0);
  W._mesh(leafMass(R, 40, 0.86, 4, 14), m.leaves, x, F + 126, z);
}
// A clipped hedge: a soft box of leaves, no further out than the solid box it stands for. Its foot at y 0.
function hedge(w, h, d) {
  const turn = w > d, L = Math.max(w, d), a = Math.min(w, d) / 2, rr = 2.6, nv = Math.round(L / 3.6), nu = 11, cap = [[0, 0.3], [0.5, 0.3], [0.86, 0.45], [0.97, 1.2], [1, 2.6]], per = 2 * h + 2 * a;
  let g = skin(nu, nv + 6, (u, v, i, j) => {
    let s = u * per, x, y; if (s < h) { x = a; y = s; } else if (s < h + 2 * a) { x = a - (s - h); y = h; } else { x = -a; y = h - (s - h - 2 * a); }
    const cx = Math.max(-a + rr, Math.min(a - rr, x)), cy = Math.min(h - rr, y); let ox = x - cx, oy = y - cy; const l = Math.hypot(ox, oy) || 1; if (y > h - rr && Math.abs(x) > a - rr) { x = cx + ox / l * rr; y = cy + oy / l * rr; }
    ox /= l; oy /= l;
    const e = Math.min(j, nv + 6 - j), sg = j < nv / 2 ? -1 : 1, k = cap[e]?.[0] ?? 1, z = e < 5 ? sg * (L / 2 - cap[e][1]) : -L / 2 + 2.6 + (j - 4) * (L - 5.2) / (nv - 2);
    const q = -0.5 + 0.62 * wob(x * 1.15 + y * 0.2, y * 1.25, z * 1.2) + 0.28 * wob(z * 2.3, x * 2.1, y * 2.4);
    return [(x + ox * q) * k, Math.max(0, (y + oy * q - h * 0.45) * (e === 0 ? 0 : 0.5 + k / 2) + h * 0.45) * (y < 0.01 ? 0 : 1), z + (e && e < 4 ? -sg * 0.35 * (1 + wob(x, y, z)) : 0)];
  }, false);
  paintBy(g, (x, y, z, nx, ny, nz, c) => ramp(LEAF, 0.2 + 0.32 * y / h + 0.3 * Math.max(0, ny) + 0.16 * wob(x * 1.15 + y * 0.2, y * 1.25, z * 1.2) + 0.08 * wob(z * 2.3, x * 2.1, y * 2.4), c));
  const P = new Pile().add(g, null), R = lcg(Math.round(L)), p = g.attributes.position, N = g.attributes.normal, leaf = (n) => { // young leaves catching the light
    const q = new THREE.Vector3().fromBufferAttribute(p, n), o = new THREE.Vector3().fromBufferAttribute(N, n), t = new THREE.Vector3(speck(R, -1, 1), speck(R, -0.2, 1), speck(R, -1, 1)).cross(o).normalize(), b = o.clone().cross(t);
    if (q.y < 1.5) return;
    for (const a of [-0.8, 0.8]) { const d = t.clone().multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a)), e = o.clone().cross(d), at = (l, w, h) => q.clone().addScaledVector(d, l).addScaledVector(e, w).addScaledVector(o, h).toArray(); P.quad(at(0, 0, 0.02), at(0.6, -0.34, 0.16), at(1.25, 0, 0.22), at(0.6, 0.34, 0.16), '#4c9c38', null, '#a2d65a'); }
  };
  for (let k = 0; k < L * 0.8; k++) leaf(Math.floor(R() * p.count));
  g = P.geo();
  return turn ? g.rotateY(Math.PI / 2) : g;
}

// ---------------------------------------------------------------- the picnic
// A slab with the outline of a soft square (a slice of bread, of cheese): profile of [how wide 0..1, height].
// Its corners are spread along the edge by length and by how much it bends there (turns: how much that counts),
// so its sides have some to spare for a frill and its corners come out round.
const slab = (hw, prof, n, warp = null, turns = 1, e = 0.24, hd = hw) => {
  const M = 720, at = (a) => { const c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** e, -Math.sign(s) * Math.abs(s) ** e]; }, L = [0], A = []; let q = at(0), b = -Math.PI / 2, len = 0;
  for (let i = 1; i <= M; i++) { const p = at(i / M * TAU), d = Math.hypot(p[0] - q[0], p[1] - q[1]), w = Math.atan2(p[1] - q[1], p[0] - q[0]); let t = Math.abs(w - b); if (t > Math.PI) t = TAU - t; L.push(len += d / 7.4 + turns * t / TAU); q = p; b = w; }
  for (let i = 0, k = 0; i < n; i++) { const w = i / n * len; while (L[k + 1] <= w) k++; A.push(at((k + (w - L[k]) / (L[k + 1] - L[k])) / M * TAU)); }
  return skin(n, prof.length - 1, (u, v, i, j) => { const k = prof[j][0], p = [A[i][0] * k * hw, prof[j][1], A[i][1] * k * hd]; return warp ? warp(p, u * TAU, k, i, j) : p; });
};
function sandwichLayer(kind, h, y, x, z, gloss, matte) {
  if (kind === '#e9c27a') { // bread: a baked crust round a pale crumb, toasted in the middle
    const top = y > F, g = slab(11, [...(top ? [[0.45, 0]] : []), [0.92, 0], [0.98, 0.14], [1, 0.6], [1, h - 0.6], [0.98, h - 0.14], [0.92, h], ...(top ? [[0.6, h], [0, h]] : [[0.5, h]])], 32, null, 2.2);
    matte.add(g, (px, py, pz, nx, ny, nz, c) => {
      const q = (Math.abs(px / 11) ** 8.3 + Math.abs(pz / 11) ** 8.3) ** 0.12, w = wob(px * 0.7, 3, pz * 0.7); // (how far out, along its own outline)
      if (q > 0.915 || (py > 0.3 && py < h - 0.3)) ramp(['#8f4a1c', '#b56a2a', '#cf8a3e'], 0.45 + 0.3 * ny + 0.25 * wob(px * 0.5, py, pz * 0.5), c); else ramp(['#f3dfb4', '#edcf92', '#dda75a'], (top ? 0.75 : 0.5) * step(0.95, 0.3, q) + 0.25 * w, c);
    }, x, y, z);
  } else if (kind === '#6cc04a') { // lettuce: a frill all round
    const g = slab(11, [[0.8, 0.02], [1.0, 0.3], [1.075, 0.5], [1.08, 0.62], [1.0, 0.7], [0.8, h - 0.02]], 76, (p, a, k) => { const f = step(0.85, 1.05, k), s = Math.sin(a * 17 + 1.4 * Math.sin(a * 4)) * (0.8 + 0.2 * Math.sin(a * 3 + 1)); return [p[0] * (1 + 0.012 * f * Math.sin(a * 13)), p[1] + f * 0.72 * s, p[2] * (1 + 0.012 * f * Math.cos(a * 11))]; }, 0.5);
    gloss.add(g, (px, py, pz, nx, ny, nz, c) => ramp(['#3f8f2c', '#66b83a', '#a8dc62'], (Math.max(Math.abs(px), Math.abs(pz)) / 11 - 0.85) * 3 + 0.3 * (py - 0.5), c), x, y, z);
  } else if (kind === '#ffd23f') { // cheese, its corners sagging
    const g = slab(11.25, [[0.97, 0.05], [1, 0.3], [1, h - 0.3], [0.97, h - 0.05], [0.88, h]], 28, (p) => { const r = Math.hypot(p[0], p[2]) / 11, d = 1.5 * step(1.05, 1.4, r); return [p[0], p[1] - d, p[2]]; }, 2.2);
    gloss.add(g, (px, py, pz, nx, ny, nz, c) => ramp(['#f2a51c', '#ffc632', '#ffd95a'], 0.3 + py * 0.6, c), x, y, z);
  } else for (const [a, b] of [[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]]) { // four slices of tomato
    gloss.add(turned([[4.9, 0], [5.4, 0.35], [5.4, h - 0.35], [4.9, h]], 18), (px, py, pz, nx, ny, nz, c) => c.set(Math.abs(ny) > 0.8 ? '#ee6a4a' : '#d6281e'), x + a, y, z + b);
  }
}
function cracker(W, x, z) { // 4 x 4.7 m, 0.75 thick: a scalloped edge, a browned rim, nine holes
  const P = new Pile(), h = 0.74;
  P.add(slab(2, [[0.98, 0.02], [1.04, 0.2], [1.03, 0.48], [0.92, 0.7], [0, h]], 20, (p, a, k, i, j) => (j < 4 ? [p[0] * (1 - 0.035 * (i % 2)), p[1], p[2] * (1 - 0.035 * (i % 2))] : p), 1.6, 0.34, 2.35), (px, py, pz, nx, ny, nz, c) => { const q = Math.max(Math.abs(px) / 2, Math.abs(pz) / 2.35); ramp(['#f0cf8e', '#e6b768', '#c9883c'], step(0.3, 1, q) * 0.8 + 0.1 * wob(px * 2, 1, pz * 2) + (py < h - 0.02 ? 0.25 : 0), c); }, x, 0.04, z);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) P.add(new THREE.CircleGeometry(0.14, 4).rotateX(-Math.PI / 2), '#9a6428', x + i * 1.05, h + 0.05, z + j * 1.25);
  W._mesh(P.geo(), W.mats.foodMatte, 0, 0, 0);
}
function cupcake(x, z, gloss, matte) {
  // the paper case: forty pleats, striped; a rim of sponge
  const CASE = [[10, 0.02], [12.05, 9], [11.6, 9.15], [10.4, 8.4]];
  for (let k = 0; k < 20; k++) matte.add(skin(4, 3, (u, v, i, j) => { const a = (k + u) * TAU / 20, r = CASE[j][0] * (i % 2 ? 0.982 : 1.01); return [r * Math.cos(a), CASE[j][1], -r * Math.sin(a)]; }, false), (px, py, pz, nx, ny, nz, c) => c.set(k % 2 ? '#38aaa4' : '#f3ebdd').multiplyScalar((0.9 + 0.1 * Math.cos(Math.atan2(-pz, px) * 40)) * (0.92 + py / 90)), x, F, z);
  matte.add(turned([[11.5, 8.7], [11.75, 9.5], [11, 10.2], [9, 10.4]], 24), (px, py, pz, nx, ny, nz, c) => ramp(['#a8622a', '#d08c42', '#e3a95c'], 0.5 + 0.5 * wob(px, py, pz), c), x, F, z);
  // piped frosting: one rope winding up to a peak
  const surf = (u, t) => { const y = 9.3 + 15.2 * t, a = u * TAU, ph = ((t * 3.6 - u) % 1 + 1) % 1, l = Math.sqrt(Math.sin(Math.PI * ph)), fl = 0.012 * Math.sin(a * 26 + t * 30), R = (12.0 - 11.4 * t ** 0.92) * (0.84 + 0.18 * l + fl) + 0.45 * l * (1 - t); return [R * Math.cos(a), y + 0.8 * l * (1 - t), -R * Math.sin(a), l]; };
  matte.add(skin(28, 14, (u, v, i, j) => { if (j === 14) return [0, 24.6, 0]; if (!j) return [8.6 * Math.cos(u * TAU), 9.5, -8.6 * Math.sin(u * TAU)]; return surf(u, (j - 1) / 13).slice(0, 3); }), (px, py, pz, nx, ny, nz, c) => { const u = ((Math.atan2(-pz, px) / TAU) + 1) % 1, R = Math.hypot(px, pz); ramp(['#e07ba0', '#f4a4bf', '#fcc9d8', '#ffe6ea'], 0.42 + 0.5 * ny + 0.12 * Math.cos(u * TAU * 3 + py) - (R < 1 ? 0.1 : 0), c); if (ny < -0.15) c.set('#ffb0d2'); }, x, F, z); // (paler underneath, where little light reaches)
  const R = lcg(61), cols = ['#ffd23f', '#3fb2d6', '#f3ece0', '#e8432f', '#7ac74a'];
  const rod = new THREE.CylinderGeometry(0.2, 0.2, 0.75, 4, 1, true); { const p = rod.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 1.3); }
  for (let k = 0; k < 32; k++) { // sprinkles
    const u = R(), t = 0.06 + 0.72 * R() ** 1.2, p = surf(u, t); if (p[3] < 0.75) continue;
    gloss.add(rod, cols[k % 5], x + p[0], F + p[1], z + p[2], { rx: R() * 3, ry: R() * 6, rz: R() * 3 });
  }
  const ch = ball(2.4, 12, 8), p = ch.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); if (p.getY(i) > 0) p.setY(i, p.getY(i) - 0.7 * Math.exp(-((r / 0.7) ** 2))); } ch.computeVertexNormals();
  gloss.add(ch, (px, py, pz, nx, ny, nz, c) => ramp(['#7c0a1c', '#b81226', '#dc2434'], 0.55 + 0.4 * ny, c), x, F + 24.4, z);
  gloss.add(bar([[0, 1.5, 0], [0.15, 2.6, 0], [0.7, 3.8, 0.2], [1.6, 4.6, 0.3]], (u) => 0.16 + 0.08 * u, 5, 5), '#5f8a34', x, F + 24.4, z);
}
function cornCob(x, y, z, gloss) {
  // plump kernels in twelve rows, every other row half a kernel on: each a cushion of its own with its light set by hand
  // (over a folded skin they read as paper), shorter towards a round tip
  const rows = 12, L = 14, ker = 10, tip = (px) => 4 * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (px - 4.6) / 9.45) ** 2.9)), PX = (t) => { const q = Math.min(1, Math.max(0, t)); return -10.6 + 24.4 * (1.16 * q - 0.16 * q * q * q); };
  { const P = [], N = [], C = [];
    const at = (px, a, up, tx, ta) => { // a corner over the cob, up from it, its light leaning by tx along and ta round
      const r = tip(px), sl = (tip(px + 0.05) - tip(px - 0.05)) / 0.1, l = Math.hypot(1, sl), nx = -sl / l, nr = 1 / l, X = px + nx * up, r1 = r + nr * up, ca = Math.cos(a), sa = Math.sin(a);
      let vx = nx + tx * nr, vr = nr - tx * nx; const vy = vr * ca - ta * sa, vz = vr * sa + ta * ca, m = Math.hypot(vx, vy, vz); return [[Math.min(L, X), r1 * ca, r1 * sa], [vx / m, vy / m, vz / m]]; };
    for (let i = 0; i < rows; i++) for (let j = 0; j < ker; j++) {
      const a = (i + 0.5) / rows * TAU, h = TAU / rows / 2, o = i % 2 ? 0.5 : 0, x0 = PX((j + o) / ker), x1 = PX((j + 1 + o) / ker); if (x1 - x0 < 0.3 || Math.cos(a) < -0.9) continue; // (none under it: it lies on the rug)
      const m = Math.min(0.5, (x1 - x0) * 0.24), Z = [], tone = 0.5 + 0.24 * Math.sin(i * 2.3 + j * 1.7);
      for (const [sx, sa] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Z.push(at(sx < 0 ? x0 : x1, a + sa * h, -0.6, sx * 0.72, sa * 0.72));
      for (const [sx, sa] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Z.push(at(sx < 0 ? x0 + m : x1 - m, a + sa * h * 0.62, 0, sx * 0.34, sa * 0.34));
      const tri = (...q) => { for (const k of q) { P.push(...Z[k][0]); N.push(...Z[k][1]); ramp(['#e08a0c', '#fbb91f', '#ffd84c', '#ffe98a'], k < 4 ? 0.05 : tone, _c); C.push(_c.r, _c.g, _c.b); } };
      for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; tri(k, 4 + n, n); tri(k, 4 + k, 4 + n); } tri(4, 6, 5); tri(4, 7, 6);
    }
    const g = new THREE.BufferGeometry(); for (const [n, q] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(q), 3)); gloss.add(g, null, x, y, z);
    gloss.add(turned([[2.4, -11], [3.38, -9], [3.38, 5], [2.95, 9.4], [2.2, 11.6], [1.1, 13], [0, 13.5]], 12), '#e8950f', x, y, z, { rz: -Math.PI / 2 }); // the cob between them
    gloss.quad([x - 9, y - 3.94, z - 1.4], [x + 11, y - 3.94, z - 1.4], [x + 11, y - 3.94, z + 1.4], [x - 9, y - 3.94, z + 1.4], '#e8950f'); // (what it lies on: its soft shadow is measured there)
  }
  // (0.94) the husk: two cups of pointed leaves, one in the other, each lying on what is under it and tucked in at its edge
  for (const [n, r0, base, long, ph, tones] of [[5, 4.14, -9.6, 7.2, 0.2, ['#5f9f38', '#93c653', '#d3e28c']], [5, 4.42, -11.2, 6.2, 0.83, ['#357a2c', '#5fa83c', '#a9d066']]]) {
    const R = [[-13.7, 1.3], [-13.3, 2.6], [-11.6, 3.98], [null, 0.5], [null, 1], [null, 1]];
    gloss.add(skin(n * 4, R.length - 1, (u, v, i, j) => {
      const a = u * TAU, w = Math.abs(((u * n + 1) % 1) * 2 - 1), leaf = 1 - w ** 1.5, end = base + long * leaf * (1 + 0.16 * Math.sin(Math.floor(u * n) * 2.6 + ph)), rib = 0.05 * Math.cos(w * Math.PI) - 0.05 * (w > 0.9 ? 1 : 0);
      const [px, q] = R[j], X = px ?? -11.6 + (end + 11.6) * q, r = px !== null ? q * (r0 / 4.14) + rib * (j > 1 ? 1 : 0) : j === 5 ? 3.4 : r0 + rib + (j === 4 ? 0.03 : 0.1 * Math.sin(q * 2.5));
      return [X, Math.max(-3.93, r * Math.cos(a + ph)), r * Math.sin(a + ph)];
    }), (px, py, pz, nx, ny, nz, c) => { const w = Math.abs((((Math.atan2(pz, py) - ph) / TAU * n + n * 2 + 1) % 1) * 2 - 1); ramp(tones, 0.1 + (px + 13) / 13 + 0.3 * (1 - step(0, 0.16, w)) + 0.07 * Math.cos(w * 28), c); }, x, y, z);
  }
  gloss.add(turned([[0, -1.6], [1.25, -1.6], [1.5, -1.3], [1.42, 0], [1.6, 1]], 10), '#a9c468', x - 13.6, y, z, { rz: -Math.PI / 2 });
  gloss.add(ball(1, 12, 5), '#ffd94e', x + 1.6, y + 3.75, z, { sx: 2.7, sy: 0.4, sz: 2.2 }); gloss.add(plank(2.6, 0.9, 2.4, 0.24), '#ffe787', x + 1.6, y + 4.25, z, { rz: 0.06, ry: 0.3 }); // a pat of butter
}
function melonSlice(x, y, z, gloss) {
  const T = [[0, 1.93], [0.84, 1.95], [0.865, 1.94], [0.935, 1.92], [0.97, 1.8], [1, 1.2], [1, -1.2], [0.97, -1.8], [0.935, -1.92], [0.865, -1.94], [0.84, -1.95], [0, -1.93]];
  gloss.add(skin(36, T.length - 1, (u, v, i, j) => { const a = Math.PI * (1 - u), r = 14 * T[j][0]; return [r * Math.cos(a), r * Math.sin(a), T[j][1]]; }, false), (px, py, pz, nx, ny, nz, c) => {
    const d = Math.hypot(px, py) / 14, a = Math.atan2(py, px);
    if (d > 0.95) ramp(['#1c5c2c', '#2f8a3a', '#7cc05a'], 0.42 + 0.5 * Math.sin(a * 21 + 0.8 * Math.sin(pz * 2 + a * 9)), c); else if (d > 0.9) c.set('#8cc968'); else if (d > 0.85) c.set('#eaf2c8'); else ramp(['#d81f3c', '#ee3c50', '#f9707a'], d * 1.05 + 0.1 * wob(px * 0.6, py * 0.6, 1), c);
  }, x, y, z);
  const seed = new THREE.CircleGeometry(1, 9), N = seed.attributes.normal; // (flat, lit as if it bulged)
  for (let i = 1; i < N.count; i++) { _v.set(seed.attributes.position.getX(i), seed.attributes.position.getY(i), 0.55).normalize(); N.setXYZ(i, _v.x, _v.y, _v.z); }
  for (const [r, n, o] of [[5.4, 4, 0.5], [8.8, 7, 0.5]]) for (let k = 0; k < n; k++) { const a = Math.PI * (k + o) / n + 0.06 * Math.sin(k * 5 + r); for (const s of [-1, 1]) gloss.add(seed, '#2c1a22', x + r * Math.cos(a), y + r * Math.sin(a), z + s * 1.985, { ry: s > 0 ? 0 : Math.PI, rz: s * (a - Math.PI / 2), sx: 0.42, sy: 0.72 }); }
}
function paperCup(x, z, gloss) {
  const teal = x < 25, A = teal ? '#e9694a' : '#3f8fd0';
  gloss.add(turned([[2.9, 0], [3.05, 0.4], [3.34, 3.7], [3.36, 3.8], [3.6, 6.6], [3.62, 6.7], [3.9, 10.5], [4.2, 10.75], [4.22, 11.1], [4.05, 11.3], [3.8, 11], [3.6, 9.01], [0, 9]], 18), (px, py, pz, nx, ny, nz, c) => {
    const r = Math.hypot(px, pz); if (py > 8.95 && r < 3.6) { ramp(['#ffef9a', '#f7d64a'], r / 3.6, c); return; }
    c.set('#f1eadf'); if (r > 3.85 && py > 10.55) c.set('#f6f0e6'); else if (py < 3.75 || (py > 6.65 && py < 10.6 && r > 3.6)) c.set(A); 
  }, x, F, z);
  for (let k = 0; k < 9; k++) gloss.add(skin(2, 1, (u, v) => { const a = (k + u * 0.5) * TAU / 9, r = 3.4 + 0.24 * v; return [r * Math.cos(a), 3.85 + 2.7 * v, -r * Math.sin(a)]; }, false), '#f7cf5c', x, F, z);
  gloss.add(turned([[1.95, 0.05], [1.95, 0.3], [1.55, 0.37], [0, 0.36]], 12), (px, py, pz, nx, ny, nz, c) => { const r = Math.hypot(px, pz); c.set(r > 1.6 ? '#ffd23a' : r > 1.5 || r < 0.35 || Math.abs(Math.sin(Math.atan2(pz, px) * 4)) < 0.2 ? '#fff6cf' : '#ffe062'); }, x - 0.9, F + 8.95, z + 0.7, { rz: 0.05 }); // a slice of lemon
  gloss.add(plank(1.7, 1.7, 1.7, 0.32), '#eef8f4', x + 1.7, F + 8.75, z - 1, { rx: 0.4, rz: 0.5 });
}
function gnome(W, m, x, z) {
  const P = new Pile(), Q = new Pile(), COAT = ['#1f4694', '#2f63c4', '#5a8ce6'];
  P.add(turned([[1.5, 1.1], [3.2, 1.1], [3.7, 1.4], [3.85, 2.2], [3.72, 3.6], [3.5, 4.2], [3.45, 5], [3.4, 6.5], [3.05, 8.4], [2.5, 9.8]], 16, (a, y) => 1 + (y < 3 ? 0.02 * Math.cos(a * 9) : 0)), (px, py, pz, nx, ny, nz, c) => { ramp(COAT, 0.4 + 0.4 * ny + py / 30, c); if (py < 1.9) c.set('#e6dcc8'); });
  P.add(new THREE.TorusGeometry(3.42, 0.42, 4, 14).rotateX(Math.PI / 2), '#4a2c1e', 0, 4.6, 0, { sy: 1.25 }); P.add(plank(1.7, 1.5, 0.5, 0.2), '#f0b83a', 0, 4.6, 3.62); P.add(plank(0.8, 0.7, 0.3, 0.1), '#4a2c1e', 0, 4.6, 3.82);
  for (const s of [-1, 1]) {
    P.add(ball(1, 9, 5), '#5b3a26', s * 1.65, 0.85, 1.7, { sx: 1.45, sy: 0.95, sz: 2.2 });
    P.add(bar([[s * 2.1, 8.9, 0], [s * 3.0, 7.4, 0.5], [s * 2.8, 6.1, 1.9], [s * 1.5, 5.9, 3]], (u) => 1.02 - 0.12 * u, 5, 7), (px, py, pz, nx, ny, nz, c) => ramp(COAT, 0.55 + 0.4 * ny, c));
    P.add(ball(0.85, 8, 5), '#f0b98c', s * 1.05, 5.95, 3.25); // hands folded on his belly
    P.add(ball(0.34, 7, 4), '#2a1d24', s * 1.02, 12.75, 2.72, { sz: 0.6 }); P.add(ball(0.1, 4, 3), '#ffffff', s * 1.02 + 0.12, 12.88, 2.93);
    P.add(ball(0.75, 8, 4), '#ee8f78', s * 1.75, 11.9, 2.05, { sz: 0.5, ry: s * 0.7 });
    Q.add(bar([[s * 0.55, 13.45, 2.75], [s * 1.1, 13.62, 2.6], [s * 1.7, 13.35, 2.25]], 0.26, 2, 5), '#f3ece0');
    Q.add(bar([[0.05 * s, 11.35, 3.15], [s * 1.0, 11.0, 3.2], [s * 1.9, 11.1, 2.6], [s * 2.5, 11.6, 2.0]], (u) => 0.62 - 0.35 * u, 5, 6), '#f6f0e6');
  }
  P.add(ball(2.9, 14, 8), (px, py, pz, nx, ny, nz, c) => ramp(['#dc9a70', '#f0b98c', '#f7caa2'], 0.5 + 0.4 * ny, c), 0, 12, 0); P.add(ball(0.82, 9, 5), '#ee9a7c', 0, 12, 3.1);
  { // the beard: a soft fork of white, combed in waves
    const g = skin(22, 6, (u, v) => { const a = -u * TAU, t = v, w = 2.75 * Math.sin(Math.PI * Math.min(1, 0.34 + 0.66 * t)) ** 0.75 * (1 + 0.035 * Math.sin(a * 11)); return [w * Math.cos(a), 11.7 - 5.6 * t, 1.35 + 1.75 * Math.sin(Math.min(1, t * 1.6) * 1.57) + w * 0.42 * Math.sin(a)]; });
    const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } g.computeVertexNormals();
    Q.add(g, (px, py, pz, nx, ny, nz, c) => ramp(['#cfc6bd', '#f1ebe1', '#fbf7ee'], 0.6 + 0.25 * nz + 0.3 * Math.sin(Math.atan2(pz - 2.6, px) * 11), c));
  }
  P.add(skin(16, 6, (u, v, i, j) => { const a = u * TAU, t = Math.max(0, (j - 1) / 5), y = 13.5 + 7.6 * t, r = j === 0 ? 0 : 3.35 * (1 - t) ** 0.92 * (1 + 0.03 * Math.sin(t * 16)) + 0.3 * (1 - t) * 0.3 + 0.28 * t; return [r * Math.cos(a) + 0.7 * t * t, y, -r * Math.sin(a) - 0.3 * t * t]; }), (px, py, pz, nx, ny, nz, c) => ramp(['#8e1018', '#cc241c', '#e8432f'], 0.45 + 0.3 * ny + 0.2 * Math.sin(py * 2.2), c));
  P.add(new THREE.TorusGeometry(3.05, 0.55, 4, 16).rotateX(Math.PI / 2), '#e23a28', 0, 13.7, 0); P.add(ball(0.75, 7, 4), '#f6f0e6', 0.75, 21.2, -0.3);
  W._mesh(P.geo(), m.food, x, F, z); W._mesh(Q.geo(), m.foodMatte, x, F, z);
}

// ---------------------------------------------------------------- grass, daisies and clover: only where nobody fights
// (along the fence, round the feet of things), under 0.8 m tall, nothing solid. Fat toy blades of one triangle each;
// one draw per stretch of fence and kind.
function greenery(W, m) {
  const R = lcg(404), DEEP = '#357c33', MID = '#68b040', TIP = '#c0e66c', TIP2 = '#96d04e';
  const raw = (fn) => { const P = [], N = [], C = []; fn((a, b, c, n, ca, cb = ca, cc = cb) => { P.push(...a, ...b, ...c); for (const q of [ca, cb, cc]) { N.push(...n); _c.set(q); C.push(_c.r, _c.g, _c.b); } }); const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), 3)); return g; };
  const blade = (tri, x, z, h, w, a, out, tip = TIP) => { const s = Math.sin(a), c = Math.cos(a); tri([x - s * w, 0, z + c * w], [x + s * w, 0, z - c * w], [x + c * out, h, z + s * out], [c * 0.3, 0.92, s * 0.3], DEEP, h > 0.5 ? MID : DEEP, tip); };
  const tuft = raw((tri) => { for (let k = 0; k < 7; k++) { const a = k * 2.4, d = 0.34 * Math.sqrt(k / 7); blade(tri, Math.cos(a) * d, Math.sin(a) * d, 0.8 - 0.042 * k, 0.15, a, 0.1 + 0.05 * k); } });
  const turf = raw((tri) => { // one full clump, two and a half metres of it: tall in the middle, leaning out at its ends
    for (let k = 0; k < 11; k++) { const t = (k + 0.5) / 11 * 2 - 1, back = k % 2; blade(tri, 1.0 * t, 0.2 + 0.34 * back, (0.8 - 0.36 * t * t) * (back ? 1 : 0.8) * speck(R, 0.9, 1), 0.17, 1.57 - 1.2 * t, 0.12 + 0.42 * Math.abs(t), k % 3 ? TIP2 : TIP); }
  });
  const flower = (n, col, edge, r, h) => raw((tri) => { // stalk, two leaves, petals round an eye
    const tl = 0.42, Y = (q, b, y) => [Math.cos(b) * q, h + y - Math.sin(b) * q * tl, Math.sin(b) * q], up = [0, 0.93, 0.36], G = '#3c8a34';
    tri([-0.035, 0, 0], [0.035, 0, 0], [0, h, 0], [0, 0.6, 0.8], G); tri([0, 0, -0.035], [0, 0, 0.035], [0, h, 0], [0.8, 0.6, 0], G);
    for (const s of [1]) tri([0, h * 0.2, 0.05], [0, h * 0.24, -0.09], [s * 0.34, h * 0.45, 0], [0, 1, 0], G, G, '#6fb848');
    for (let k = 0; k < n; k++) { const a = k * TAU / n, w = Math.PI / n * 0.92, c0 = Y(r * 0.2, a, 0), c1 = Y(r * 0.82, a - w, 0.02), c2 = Y(r, a, 0.05), c3 = Y(r * 0.82, a + w, 0.02); tri(c0, c2, c1, up, edge, col); tri(c0, c3, c2, up, edge, col); }
    for (let k = 1; k < 4; k++) tri(Y(r * 0.38, 0, 0.05), Y(r * 0.38, (k + 1) * TAU / 5, 0.05), Y(r * 0.38, k * TAU / 5, 0.05), up, '#ffcf33', '#f5b41e');
  });
  const daisy = flower(6, '#f6f1e6', '#e6dfc8', 0.3, 0.58), pink = flower(5, '#e86a9a', '#b93f78', 0.28, 0.52);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, forceSinglePass: true });
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '')); }; // (a blade is lit from above whichever side you see)
  mat.customProgramCacheKey = () => 'blades';
  const plant = (geo, list) => {
    if (!list.length) return; const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, z, s, turn = R() * TAU, flip = 1], i) => { const t = R(); im.setMatrixAt(i, _m4.compose(_v.set(x, F, z), _qu.setFromEuler(_eu.set(0, turn, 0)), _w.set(s * 1.1 * flip, s, s * 1.1))); im.setColorAt(i, _c.setRGB(0.88 + 0.2 * t, 0.94 + 0.08 * t, 0.88)); });
    im.receiveShadow = true; im.userData.noStain = true; im.matrixAutoUpdate = false; W.scene.add(im);
  };
  const wet = W.waters, ok = ([x, z]) => !wet.some((w) => Math.hypot((x - w.x) / (w.rx + 1), (z - w.z) / (w.rz + 1)) < 1) && Math.abs(x) < 243 && z > -178 && z < 168;
  // the fence: full clumps, some wide, some narrow, two or three together and then a bare stretch; flowers among them
  for (const [x0, z0, dx, dz, len, turn, geo] of [[-242, -177.7, 1, 0, 484, 0, daisy], [242, 167.7, -1, 0, 484, Math.PI, pink], [-242.7, 167, 0, -1, 344, Math.PI / 2, pink], [242.7, -177, 0, 1, 344, -Math.PI / 2, daisy]]) {
    let T = [], B = []; const nx = Math.sin(turn), nz = Math.cos(turn), bed = () => { plant(turf, T.filter(ok)); plant(geo, B.filter(ok)); T = []; B = []; }; let next = 122;
    for (let t = 3; t < len - 4;) {
      if (t > next) { bed(); next += 122; } // (a stretch at a time: those out of sight aren't drawn)
      const n = 1 + Math.floor(R() * 3);
      for (let i = 0; i < n && t < len - 4; i++) { const w = speck(R, 0.7, 1.7); T.push([x0 + dx * t, z0 + dz * t, speck(R, 0.72, 1), turn, w * (R() < 0.5 ? -1 : 1)]); t += 1.3 * w + speck(R, 1.0, 1.7); }
      if (R() < 0.5) { const k = 1 + Math.floor(R() * 2.3); for (let i = 0; i < k; i++) { const o = speck(R, 0.8, 2.1), q = Math.max(1, t - speck(R, 0.5, 5)); B.push([x0 + dx * q + nx * o, z0 + dz * q + nz * o, speck(R, 0.9, 1.25)]); } }
      t += speck(R, 5, 20);
    }
    bed();
  }
  // round the feet of things
  const T = [], B = [], sow = (x, z) => { const n = 1 + Math.floor(R() * 1.8); for (let k = 0; k < n; k++) T.push([x + speck(R, -0.7, 0.7), z + speck(R, -0.7, 0.7), speck(R, 0.6, 1)]); if (R() < 0.16) B.push([x + speck(R, -0.8, 0.8), z + speck(R, -0.8, 0.8), speck(R, 0.9, 1.25)]); };
  const ring = (x, z, r, n) => { for (let k = 0; k < n; k++) { const a = k * TAU / n + speck(R, -0.2, 0.2), q = r + speck(R, 0, 0.7); sow(x + Math.cos(a) * q, z + Math.sin(a) * q); } };
  const row = (x0, x1, z0, z1, gap) => { const L = Math.hypot(x1 - x0, z1 - z0); for (let t = 0; t < L; t += speck(R, gap * 0.6, gap * 1.4)) sow(x0 + (x1 - x0) * t / L, z0 + (z1 - z0) * t / L); };
  ring(-200, -30, 9, 9); ring(205, 70, 10.2, 10); ring(120, 60, 4.5, 6); ring(-60, -130, 7.7, 7);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) ring(sx * 56, sz * 60, 3.2, 4);
  row(-221.4, -221.4, -150, -70, 5); row(221.4, 221.4, -40, 30, 5); row(-120, -40, 149.4, 149.4, 5); row(-168, -132, -112.6, -112.6, 6); row(-168.6, -168.6, -112, -88, 5); row(188.6, 188.6, -109, -85, 5); row(176, 188, -84.4, -84.4, 5);
  for (const s of [-1, 1]) for (const [g, L] of [[tuft, T], [daisy, B]]) plant(g, L.filter((q) => ok(q) && q[0] * s > 0)); // (half the garden at a time)
}
