// The support utensils as 3D models, in the same style as the food: rounded shapes, glossy plastic,
// polished steel, glass and wood, no outlines. Every model is merged into one geometry per material
// (vertex-coloured), so a utensil costs at most four draw calls wherever it appears.
// (0.94) Each is painted in two or three tones of its colour (deep below, light above), its patterns are
// built or cut along real edges (wires, teeth, stripes, quilting) so they stay sharp, at most 1600 triangles.
//
// Two ways to hold one (HOLD):
//  - 'grip' (knife, spoon, whisk...): the handle runs along +y through the origin, where the fist
//    closes. Handles are thin (HANDLE_R) so they fit the hollow inside the fist (GRIP in human.js)
//    and the fingers wrap round them instead of through them; the business end points up (+y).
//  - 'palm' (the gadgets: toaster, blender...): no handle; the gadget rests on the open
//    palm, its bottom on the hand, like food in the right hand.
// The front faces +z. Models are about 0.7 tall.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { juicy, rbox } from './look.js';

// Clear plastic and glass: see-through in the middle, denser along its edge, its shine as bright as on anything else.
function glassy(m) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
  #ifndef LAMBERT
  { float gF = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.0);
    float gL = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) - max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
    diffuseColor.a = clamp(diffuseColor.a + gF * 0.55 + smoothstep(0.3, 1.4, gL) * 0.6, 0.0, 1.0); }
  #endif
  #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'utensil-glass';
  return m;
}
// Steel keeps at least half of its painted brightness, so a blade in the shade is still steel and not grey.
function steely(m) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.6);\n  #include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'utensil-steel';
  return m;
}
const MATS = {}; // shared by every utensil
function mat(kind) {
  if (MATS[kind]) return MATS[kind];
  const m = {
    gloss: () => juicy(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.12 }), { glow: 0.22, rim: 0.35 }),
    metal: () => steely(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.42, roughness: 0.2 })), // (0.94: painted light and dark, so it reads as steel whatever it reflects)
    matte: () => juicy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), { glow: 0.2, rim: 0.3 }),
    glow: () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    glass: () => glassy(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.1, depthWrite: false })),
  }[kind]();
  return (MATS[kind] = m);
}

// ---------------------------------------------------------------- colours, each [deep, middle, light]
const STEEL = ['#5d7099', '#b4c2d8', '#f4f8ff'], BRASS = ['#8f5410', '#e2a52a', '#ffe596'], DARK = ['#1d1b2a', '#383449', '#6a6484'];
const CREAM = ['#e3c9a4', '#fbeed8', '#fffaf0'], INK = '#262335';
const RED = ['#a00f33', '#e62a38', '#ff5f4c'], TEAL = ['#056f7c', '#12b5aa', '#46e2c6'], MINT = ['#148f86', '#3fd2b2', '#86efcf'], PURPLE = ['#4a22b0', '#8a55f2', '#b48cff'];
const ORANGE = ['#c93a10', '#ff7426', '#ffb45c'], BLUE = ['#1550b8', '#2f8ff0', '#8fd0ff'], PINK = ['#c81f78', '#ff62ac', '#ffb0d6'];
const _cols = {}, col = (h) => (_cols[h] ||= new THREE.Color(h)), _mix = new THREE.Color();
// between any number of colours, t from 0 to 1
function mix(stops, t) {
  const u = Math.min(0.99999, Math.max(0, t)) * (stops.length - 1), i = Math.floor(u);
  return _mix.copy(col(stops[i])).lerp(col(stops[i + 1]), u - i);
}
// (0.54) Legendary: whatever was steel or dark turns lime, the body teal, both from deep to bright; pale for the trim
const LEGEND = { lime: ['#1c7a1e', '#58c516', '#a8ee1f', '#eeff9a'], teal: ['#05486e', '#0893ae', '#22d8d0', '#b4fff0'], pale: ['#7fd8c8', '#dcffe6', '#fbfff0'] };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _hsl = {};

// A model under construction: a list of painted, placed parts grouped by material.
class Kit {
  constructor() { this.parts = { gloss: [], metal: [], matte: [], glow: [], glass: [] }; this.solid = []; this.legend = false; }
  // paint: a hex string; a list of colours, bottom to top of the part; or fn(x, y, z, n, c) -> hex or colour, in the
  // part's own space. n: the way that corner faces. c: the middle of its triangle (c.x, c.y, c.z), so a pattern can end
  // on an edge and stay sharp, and what the shape itself knows (c.i, c.j: which row and column of a loft; c.t).
  // grip: this part is the handle (or on it): the fist may close round it. L: which Legendary colour it takes
  add(geo, paint, kind = 'gloss', { p = [0, 0, 0], r = [0, 0, 0], s = 1, grip = false, L = null } = {}) {
    const g0 = geo.index ? geo.toNonIndexed() : geo, P = g0.attributes.position, N = g0.attributes.normal, F = g0.attributes.face, T = g0.attributes.aux;
    const pos = [], nor = [], cols = [];
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < P.count; i++) { lo = Math.min(lo, P.getY(i)); hi = Math.max(hi, P.getY(i)); }
    const c = { x: 0, y: 0, z: 0, i: 0, j: 0, t: 0 }, { grid, rows, round } = geo.userData;
    for (let i = 0; i < P.count; i += 3) {
      _a.fromBufferAttribute(P, i); _b.fromBufferAttribute(P, i + 1); _d.fromBufferAttribute(P, i + 2);
      if (_n.subVectors(_b, _a).cross(_p.subVectors(_d, _a)).lengthSq() < 1e-16) continue; // (a lathe's empty triangles)
      c.x = (_a.x + _b.x + _d.x) / 3; c.y = (_a.y + _b.y + _d.y) / 3; c.z = (_a.z + _b.z + _d.z) / 3;
      if (grid) { // (made of four-sided cells: the middle of the cell, halfway along the cut across it, so both its halves agree)
        const u = _a.distanceToSquared(_b), v = _b.distanceToSquared(_d), w = _d.distanceToSquared(_a), [e, f] = u >= v && u >= w ? [_a, _b] : v >= w ? [_b, _d] : [_d, _a];
        c.x = (e.x + f.x) / 2; c.y = (e.y + f.y) / 2; c.z = (e.z + f.z) / 2;
        if (rows) c.j = Math.floor(i / 6) % rows; // (on a lathe: which step of the profile)
        if (round) c.i = Math.floor(i / 6 / round); // (on a wire: which step along it)
      }
      for (let k = i; k < i + 3; k++) {
        const x = P.getX(k), y = P.getY(k), z = P.getZ(k), h = (y - lo) / Math.max(1e-6, hi - lo);
        _n.fromBufferAttribute(N, k);
        if (F) { c.i = F.getX(k); c.j = F.getY(k); } if (T) c.t = T.getX(k);
        const v = typeof paint === 'function' ? paint(x, y, z, _n, c) : Array.isArray(paint) ? mix(paint, h) : paint;
        _c.copy(typeof v === 'string' ? col(v) : v);
        if (this.legend && L !== 'keep') {
          const l = _c.getHSL(_hsl, THREE.SRGBColorSpace).l;
          _c.copy(mix(LEGEND[L || (kind === 'metal' || l < 0.32 ? 'lime' : 'teal')], (l - 0.2) / 0.75 + (h - 0.5) * 0.22));
        }
        pos.push(x, y, z); nor.push(_n.x, _n.y, _n.z); cols.push(_c.r, _c.g, _c.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const sv = Array.isArray(s) ? s : [s, s, s];
    g.applyMatrix4(_m.compose(_p.set(...p), _q.setFromEuler(_e.set(r[0], r[1], r[2], r[3] || 'XYZ')), _s.set(...sv)));
    this.parts[kind].push(g);
    if (!grip) this.solid.push(g);
    return this;
  }
  bake() {
    const out = [];
    for (const [kind, gs] of Object.entries(this.parts)) if (gs.length) out.push([gs.length > 1 ? mergeGeometries(gs) : gs[0], mat(kind)]);
    return out;
  }
}

// ---------------------------------------------------------------- shape helpers
const PI = Math.PI, sq = (x) => x * x, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i) => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
const cells = (g, rows = 0) => { g.userData = { grid: true, rows }; return g; };
const ball = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
const dome = (r, w = 8, h = 3) => new THREE.SphereGeometry(r, w, h, 0, PI * 2, 0, PI / 2);
const ring = (R, r, n = 24, m = 6, arc = PI * 2) => cells(new THREE.TorusGeometry(R, r, m, n, arc));
// turned on a lathe: the profile runs bottom, out, up, in again
const lathe = (pts, n = 20, a0 = 0, a1 = PI * 2) => cells(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n, a0, a1), pts.length - 1);
const button = (r, h, n = 12) => lathe([[0, 0], [r, 0], [r, h * 0.6], [r * 0.8, h], [0, h]], n);
const wire = (pts, r, seg = 12, n = 6, closed = false) => { const g = cells(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), closed), seg, r, n, closed)); g.userData.round = n; return g; };
// a box so rounded it is nearly an egg (e: 1 an egg, 0.3 a cushion)
function pill(w, h, d, e = 0.5, ws = 18, hs = 12) {
  const g = new THREE.SphereGeometry(1, ws, hs), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2];
  for (let i = 0; i < p.count; i++) {
    const u = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => (Math.abs(v) < 1e-6 ? 0 : v));
    const q = u.map((v) => Math.sign(v) * Math.abs(v) ** e);
    p.setXYZ(i, q[0] * H[0], q[1] * H[1], q[2] * H[2]);
    _n.set(...q.map((v, k) => (Math.sign(v) * Math.abs(v) ** (2 / e - 1)) / H[k])).normalize();
    n.setXYZ(i, _n.x, _n.y, _n.z);
  }
  const o = g.toNonIndexed(), v = o.attributes.uv, f = new Float32Array(v.count * 2); // (c.j: which row, from the bottom)
  for (let i = 0; i < v.count; i += 3) f[i * 2 + 1] = f[i * 2 + 3] = f[i * 2 + 5] = Math.floor(((v.getY(i) + v.getY(i + 1) + v.getY(i + 2)) / 3) * hs);
  o.setAttribute('face', new THREE.BufferAttribute(f, 2));
  return o;
}
// a skin over a stack of closed outlines with the same number of points each (both ends closed; caps 'far': only the
// last). flat: every face its own; crease: sharp along its length, smooth from one outline to the next
function loft(loops, { flat = false, caps = true, crease = false } = {}) {
  const n = loops[0].length, pos = [], idx = [], ids = [];
  for (const l of loops) for (const q of l) pos.push(...q);
  const mid = (l) => l.reduce((a, q) => [a[0] + q[0] / n, a[1] + q[1] / n, a[2] + q[2] / n], [0, 0, 0]);
  const last = loops.length - 1, tris = [];
  for (let i = 0; i < last; i++) for (let j = 0; j < n; j++) {
    const k = (j + 1) % n, a = loops[i][j], b = loops[i][k], c = loops[i + 1][k], d = loops[i + 1][j];
    tris.push([a, d, b, i, j], [b, d, c, i, j]); idx.push(i * n + j, (i + 1) * n + j, i * n + k, i * n + k, (i + 1) * n + j, (i + 1) * n + k); ids.push([i, j], [i, j]);
  }
  const m0 = mid(loops[0]), m1 = mid(loops[last]), ends = [];
  if (caps) for (let j = 0; j < n; j++) { const k = (j + 1) % n; if (caps !== 'far') ends.push([m0, loops[0][j], loops[0][k], -1, j]); ends.push([m1, loops[last][k], loops[last][j], last, j]); }
  let vol = 0; // which way round it was given
  for (const [a, b, c] of [...tris, ...ends]) vol += (a[0] - m0[0]) * ((b[1] - m0[1]) * (c[2] - m0[2]) - (b[2] - m0[2]) * (c[1] - m0[1])) - (a[1] - m0[1]) * ((b[0] - m0[0]) * (c[2] - m0[2]) - (b[2] - m0[2]) * (c[0] - m0[0])) + (a[2] - m0[2]) * ((b[0] - m0[0]) * (c[1] - m0[1]) - (b[1] - m0[1]) * (c[0] - m0[0]));
  const soup = (T) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T.flatMap(([a, b, c]) => (vol < 0 ? [...a, ...c, ...b] : [...a, ...b, ...c])), 3)); g.computeVertexNormals(); return g; };
  let g;
  if (flat) g = soup([...tris, ...ends]);
  else {
    let s = new THREE.BufferGeometry();
    if (crease) { // (each side has corners of its own)
      pos.length = idx.length = 0;
      for (const l of loops) for (let j = 0; j < n; j++) pos.push(...l[j], ...l[(j + 1) % n]);
      for (let i = 0; i < last; i++) for (let j = 0; j < n; j++) { const a = (i * n + j) * 2, d = a + n * 2; idx.push(a, d, a + 1, a + 1, d, d + 1); }
    }
    s.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    s.setIndex(idx); s.computeVertexNormals(); s = s.toNonIndexed();
    g = ends.length ? mergeGeometries([s, soup(ends)]) : s;
  }
  g.setAttribute('face', new THREE.Float32BufferAttribute([...tris, ...ends].flatMap((t) => [t[3], t[4], t[3], t[4], t[3], t[4]]), 2));
  return g;
}
// outlines for loft: an oval, a square with round corners (both lying flat at height y)
const oval = (rx, rz, y, n = 12, cx = 0, cz = 0) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * PI * 2), y, cz + rz * Math.sin((i / n) * PI * 2)]);
function rsq(hx, hz, r, y, seg = 3) {
  const o = [];
  for (let q = 0; q < 4; q++) for (let i = 0; i <= seg; i++) {
    const a = (q + i / seg) * PI / 2, sx = q === 0 || q === 3 ? 1 : -1, sz = q < 2 ? 1 : -1;
    o.push([sx * (hx - r) + r * Math.cos(a), y, sz * (hz - r) + r * Math.sin(a)]);
  }
  return o;
}
// a flat shape facing +z: its outline [x, y], then layers [how big, how far forward]
const plate = (outline, layers, opt) => loft(layers.map(([k, z]) => outline.map(([x, y]) => [x * k, y * k, z])), opt);
// quilting: a surface P(u, v) -> [x, y, z] (u round it, v up it) puffed up in diamonds between its stitches. c.t: 1 middle, 0 stitch
function quilt(P, nu, nv, puff, tilt = 0.6) {
  const V = [], pos = [], nor = [], aux = [], v3 = (u, v) => new THREE.Vector3(...P(u, v));
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
    const u = i / nu, v = j / nv, q = v3(u, v), e = 0.004, v0 = Math.max(0, v - e), v1 = Math.min(1 - 1e-3, v + e);
    const n = v3(u, v1).sub(v3(u, v0)).cross(v3(u + e, Math.min(v, 0.97)).sub(v3(u - e, Math.min(v, 0.97)))).normalize(), mid = (i + j) % 2 === 0;
    V.push({ q: mid ? q.addScaledVector(n, puff) : q, n, mid });
  }
  const at = (i, j) => V[j * nu + (i % nu)], tri = (...t) => {
    const m = t.find((w) => w.mid);
    for (const w of t) {
      pos.push(w.q.x, w.q.y, w.q.z); aux.push(w.mid ? 1 : 0);
      const n = w.mid ? w.n : _d.subVectors(w.q, m.q).normalize().multiplyScalar(tilt).add(w.n).normalize();
      nor.push(n.x, n.y, n.z);
    }
  };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    if (a.mid) { tri(a, d, b); tri(b, d, c); } else { tri(a, d, c); tri(a, c, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 1));
  return g;
}
// a cone of soft cream, wound up in one thick ribbon: each turn bulges over the one below. c.t: 1 on the bulge, 0 in the fold
function swirl(R0, y0, y1, fat, turns, n0, n1) {
  const m = 4, at = (s, p) => {
    const k = Math.min(1, (s + 0.5 - 0.5 * Math.cos(PI * p)) / turns), a = s * PI * 2; // (below nought it sinks out of sight, so it meets the wafer in a clean line)
    const r = Math.max(0.001, (R0 * Math.min(1, 1 - k) ** 0.9 + fat * (1 - 0.5 * Math.max(0, k)) * Math.sin(PI * p ** 0.85)) * (1 + 1.6 * Math.min(0, k)) - (p > 0.99 ? 0.008 : 0));
    return new THREE.Vector3(Math.cos(a) * r, y0 + (y1 - y0) * k + (p > 0.99 ? 0.004 : 0), Math.sin(a) * r);
  };
  const S = [], pos = [], nor = [], aux = [];
  for (let s = -1; s < turns; s += 1 / (n0 + (n1 - n0) * Math.max(0, s / turns))) S.push(s);
  S.push(turns);
  const rows = S.map((s) => Array.from({ length: m + 1 }, (_, i) => { const p = i / m, e = Math.min(0.95, Math.max(0.03, p)); return { q: at(s, p), n: at(s, e + 0.03).sub(at(s, e - 0.03)).cross(at(s + 0.01, e).sub(at(s - 0.01, e))).normalize(), t: Math.sin(PI * p) }; }));
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < m; j++) for (const t of [[rows[i][j], rows[i][j + 1], rows[i + 1][j]], [rows[i + 1][j], rows[i][j + 1], rows[i + 1][j + 1]]]) if (t.some((w) => w.q.y > y0 - 0.004)) for (const w of t) { pos.push(w.q.x, w.q.y, w.q.z); nor.push(w.n.x, w.n.y, w.n.z); aux.push(w.t); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 1));
  return g;
}
// A heap of popcorn: every kernel five round puffs grown out of one middle. What is buried (in another puff, or
// under the bed: below(x, z)) is left out. The one in front is the roundest. c.t: 0 deep in the folds, 1 on the crest of a puff; c.i: which kernel
function popcorn(kernels, below) {
  const PUFFS = [[0, 1, 0, 0.6], [0.92, 0.25, 0.1, 0.55], [-0.3, 0.3, 0.88, 0.58], [-0.72, 0.36, -0.5, 0.52], [0.36, 0.12, -0.86, 0.5]], balls = [], pos = [], nor = [], aux = [], id = [];
  kernels.forEach(([x, y, z, s, turn, lean], i) => {
    _q.setFromEuler(_e.set(lean, turn, lean * 0.7));
    PUFFS.forEach(([a, b, c, r], j) => { const o = new THREE.Vector3(a, b, c).normalize().applyQuaternion(_q); balls.push({ i, o, r: s * r * (1 + 0.12 * Math.sin(i * 5 + j * 3)), k: new THREE.Vector3(x, y, z), c: new THREE.Vector3(x, y, z).addScaledVector(o, s * 0.5), s }); });
  });
  for (const b of balls) {
    const g = new THREE.SphereGeometry(b.r, ...(b.i === 1 ? [10, 5] : b.i > 3 ? [7, 4] : [8, 4])).toNonIndexed(), P = g.attributes.position, N = g.attributes.normal, up = new THREE.Vector3(0, 1, 0);
    _q.setFromUnitVectors(up, b.o);
    for (let i = 0; i < P.count; i += 3) {
      const v = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(P, i + j).applyQuaternion(_q).add(b.c));
      if (v[0].distanceTo(v[1]) < 1e-6 || v[1].distanceTo(v[2]) < 1e-6 || v[2].distanceTo(v[0]) < 1e-6) continue;
      if (v.every((w) => w.y < below(w.x, w.z)) || balls.some((o) => o !== b && v.every((w) => w.distanceTo(o.c) < o.r * 0.985))) continue;
      v.forEach((w, j) => { _n.fromBufferAttribute(N, i + j).applyQuaternion(_q); pos.push(w.x, w.y, w.z); nor.push(_n.x, _n.y, _n.z); aux.push(ss(0.68, 1.04, w.distanceTo(b.k) / b.s)); id.push(b.i, 0); });
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 1)); g.setAttribute('face', new THREE.Float32BufferAttribute(id, 2));
  return g;
}
// a long thin mark, pointed at both ends, on an upright round body: R(y) its radius there, a the way round, w half its width
function streak(R, a, y0, y1, w, wave = 0) {
  const v = [], n = [], at = (t, side) => { const b = a + side * w * Math.sin(PI * (0.06 + 0.88 * t)) + wave * Math.sin(t * 5 + a * 3), y = y0 + (y1 - y0) * t; return [Math.sin(b) * R(y), y, Math.cos(b) * R(y)]; };
  for (let s = 0; s < 4; s++) for (const q of [at(s / 4, -1), at(s / 4, 1), at((s + 1) / 4, 1), at(s / 4, -1), at((s + 1) / 4, 1), at((s + 1) / 4, -1)]) { v.push(...q); const l = Math.hypot(q[0], q[2]); n.push(q[0] / l, 0, q[2] / l); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  return g;
}
const turnTo = (a) => (Math.atan2(a.z, a.x) / (PI * 2) + 1) % 1; // which way round a point is, 0 to 1
const stripe = (n, c) => Math.floor(turnTo(c) * n) % 2; // n upright stripes
const outlineStar = (R, k = 0.46, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const a = PI / 2 + (i / (n * 2)) * PI * 2, r = i % 2 ? R * k : R; return [Math.cos(a) * r, Math.sin(a) * r]; });
const HEART = [[0, -1], [0.5, -0.5], [0.92, 0.02], [0.96, 0.44], [0.66, 0.78], [0.3, 0.72], [0, 0.4], [-0.3, 0.72], [-0.66, 0.78], [-0.96, 0.44], [-0.92, 0.02], [-0.5, -0.5]];

export const HANDLE_R = 0.021;
const G = { grip: true };
// A slim handle centred on the grip: an end cap below the fist, two rings, a collar above it.
function grip(k, tones, trim, top = 0.168) {
  const R = HANDLE_R;
  k.add(lathe([[0, -0.15], [0.017, -0.149], [0.0245, -0.142], [0.0245, -0.13], [R, -0.123], [R, -0.095], [R, -0.083], [R, 0.083], [R, 0.095], [R, 0.123], [0.031, 0.135], [0.031, top - 0.012], [0.026, top], [0, top]], 11),
    (x, y, z, n, c) => { const b = Math.abs(c.y), t = (y + 0.15) / 0.32; return b > 0.123 || (b > 0.084 && b < 0.094) ? mix(trim, c.y > 0 ? (y - 0.11) / 0.06 : 0.35 + n.y * 0.4) : mix(tones, 0.1 + 0.8 * t); }, 'gloss', G);
}
// The mark of a Legendary: a bright star on a round badge.
function badge(k, p, r = 0.03, rot = [0, 0, 0]) {
  const face = [PI / 2 + rot[0], rot[1], rot[2]];
  k.add(lathe([[0, 0], [r * 1.25, 0], [r * 1.25, r * 0.16], [r * 1.08, r * 0.26], [r * 1.0, r * 0.16], [0, r * 0.16]].slice(1), 14), (x, y, z, n, c) => (Math.hypot(c.x, c.z) > r * 0.95 ? '#eaff70' : '#0a5a78'), 'gloss', { p, r: face, L: 'keep' });
  k.add(plate(outlineStar(r * 0.95), [[1, r * 0.18], [0.02, r * 0.52]], { flat: true, caps: false }), (x, y, z, n, c) => (c.j % 2 ? '#fff9b0' : '#c6f520'), 'gloss', { p, r: rot, L: 'keep' });
}
const neon = (x, y, z, n) => mix(['#6fe000', '#c8ff2a', '#fbffc0'], 0.5 + n.y * 0.35 + n.z * 0.3); // (a Legendary's bright rims: lit from inside)
const FIST = { y: 0.12, r: 0.06 }; // where the fingers wrap a handle, in model units

// ---------------------------------------------------------------- the utensils
// How each utensil is held (see the top of this file).
export const HOLD = {
  knife: 'grip', spoon: 'grip', 'blow-torch': 'grip', whisk: 'grip', 'rolling-pin': 'grip', spatula: 'grip',
  'deep-fryer': 'grip', peeler: 'grip', pan: 'grip',
  'ice-cream-machine': 'palm', blender: 'palm', grater: 'palm', 'mortar-and-pestle': 'palm',
  toaster: 'palm', 'cotton-candy-machine': 'palm', 'popcorn-popper': 'palm', mixer: 'palm', 'oven-mitt': 'palm',
};
// The knife's blade: a dark spine, a flat face with a slanting gleam, and a bright ground edge.
function blade() {
  const bez = (a, b, c, s) => (1 - s) * (1 - s) * a + 2 * (1 - s) * s * b + s * s * c, H = 0.46;
  const at = (y, x0, y0, cx, cy) => { if (y <= y0) return x0; let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (bez(y0, cy, H, m) < y) a = m; else b = m; } return bez(x0, cx, 0, a); };
  const N = 15, loops = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, yS = H * Math.min(1, t + 0.13 * Math.sin(PI * t)), yE = H * t, S = [at(yS, -0.055, 0.1, -0.054, 0.31), yS], E = [at(yE, 0.06, 0, 0.075, 0.25), yE];
    const w = Math.hypot(E[0] - S[0], E[1] - S[1]), th = Math.min(1, 0.12 + w / 0.07), pt = (f, z) => [S[0] + (E[0] - S[0]) * f, S[1] + (E[1] - S[1]) * f, z * th];
    const g = 1 - Math.min(0.34, 0.021 / Math.max(w, 1e-4)), h = Math.min(0.25, 0.012 / Math.max(w, 1e-4));
    loops.push([pt(1, 0.0012), pt(g, 0.0078), pt(h, 0.0095), pt(0, 0.0055), pt(0, -0.0055), pt(h, -0.0095), pt(g, -0.0078), pt(1, -0.0012)]);
  }
  return loft(loops, { crease: true });
}
const bread = (w, h) => [[-0.4, 0], [0.4, 0], [0.44, 0.06], [0.42, 0.5], [0.5, 0.68], [0.47, 0.86], [0.32, 0.97], [0.1, 1], [-0.1, 1], [-0.32, 0.97], [-0.47, 0.86], [-0.5, 0.68], [-0.42, 0.5], [-0.44, 0.06]].map(([x, y]) => [x * w, (y - 0.5) * h]);

const MAKERS = {
  knife(k) {
    grip(k, RED, STEEL);
    for (const y of [-0.045, 0.045]) k.add(dome(0.0095, 10, 2), STEEL[2], 'metal', { p: [0, y, HANDLE_R * 0.93], r: [PI / 2, 0, 0], ...G });
    k.add(rbox(0.112, 0.038, 0.042, 0.013), (x, y, z, n) => mix(STEEL, 0.5 + n.y * 0.4 + n.z * 0.2), 'metal', { p: [-0.001, 0.188, 0] });
    k.add(blade(), (x, y, z, n, c) => {
      const m = c.j === 1 || c.j === 5, b = c.j === 0 || c.j === 6 || c.j === 7;
      if (b) return mix(['#dfe8f5', '#ffffff'], y / 0.46);
      if (!m) return c.j === 3 ? '#4d5c7c' : '#7f8fac';
      return c.i === 4 || c.i === 5 || c.i === 7 ? '#ffffff' : mix(['#a3b8da', '#d5e2f4'], (y / 0.46) * 0.8 + (c.i > 7 ? 0.25 : 0));
    }, 'metal', { p: [0, 0.205, 0] });
  },
  'ice-cream-machine'(k) { // a soft-serve machine: body, nozzle, a waffle cup and a big swirl (rests on the palm)
    k.add(pill(0.3, 0.25, 0.26, 0.5, 18, 9), (x, y, z, n, c) => (c.j < 3 ? mix(CREAM, (y + 0.13) * 9) : mix(MINT, 0.15 + (y + 0.09) * 3.6)), 'gloss', { p: [0, 0.125, 0] });
    k.add(lathe([[0.057, 0], [0.057, 0.014], [0.042, 0.024], [0.04, 0.05], [0.047, 0.058], [0.046, 0.074], [0.03, 0.076], [0.026, 0.05]], 12), (x, y, z, n, c) => (Math.hypot(c.x, c.z) < 0.033 ? INK : mix(STEEL, 0.55 + n.z * -0.45)), 'metal', { p: [0, 0.13, 0.122], r: [PI / 2, 0, 0] });
    k.add(ball(0.027, 7, 4), CREAM[1], 'matte', { p: [0, 0.13, 0.18], s: [1, 1, 0.8] });
    if (!k.legend) for (const x of [-0.085, 0.085]) k.add(button(0.018, 0.014, 8), x < 0 ? '#ff5c9a' : '#ffd23c', 'gloss', { p: [x, 0.14, 0.116], r: [PI / 2 - 0.1, 0, 0] });
    const cup = (u, v) => { const r = 0.088 + 0.034 * v; return [r * Math.cos(u * PI * 2), 0.236 + 0.084 * v, r * Math.sin(u * PI * 2)]; };
    k.add(quilt(cup, 20, 3, 0.006), (x, y, z, n, c) => mix(['#a4541a', '#f3b35a'], c.t), 'matte', { L: 'lime' });
    k.add(ring(0.122, 0.0095, 20, 4), k.legend ? neon : '#ffd084', k.legend ? 'glow' : 'matte', { p: [0, 0.32, 0], r: [PI / 2, 0, 0], L: 'keep' });
    k.add(lathe([[0.122, 0.321], [0.07, 0.334]], 20), k.legend ? '#5fc916' : '#e39a48', 'matte', { L: 'keep' }); // (the wafer inside the rim, under the cream)
    k.add(swirl(0.083, 0.32, 0.5, 0.037, 3.1, 18, 9), (x, y, z, n, c) => mix(k.legend ? ['#0a94a8', '#4fd8d0', '#e2fff2', '#fbfff0'] : ['#e04f80', '#ff9db0', '#fff1e2', '#fffaf2'], c.t * 0.72 + n.y * 0.25), 'matte', { L: 'keep' });
    k.add(ball(0.028, 9, 4), '#fff6ea', 'matte', { p: [0, 0.486, 0], L: 'pale' });
    k.add(ball(0.027, 9, 6), ['#a80f3a', '#ff2f5c', '#ff7f94'], 'gloss', { p: [0, 0.517, 0], L: 'lime' });
    if (k.legend) { badge(k, [0, 0.207, 0.107], 0.026, [-0.45, 0, 0]); }
  },
  spoon(k) {
    grip(k, BLUE, STEEL);
    k.add(loft([oval(0.018, 0.013, 0.16, 10), oval(0.012, 0.009, 0.2, 10), oval(0.012, 0.0075, 0.27, 10), oval(0.02, 0.007, 0.3, 10, 0, 0.004), oval(0.03, 0.005, 0.318, 10, 0, 0.004)]), (x, y, z, n) => mix(STEEL, 0.45 + n.z * 0.45), 'metal');
    // a real bowl, hollow towards you, narrower at the tip
    const g = lathe([[0, -0.038], [0.04, -0.034], [0.072, -0.018], [0.094, 0.006], [0.102, 0.022], [0.1, 0.028], [0.094, 0.027], [0.084, 0.012], [0.064, -0.008], [0.036, -0.021], [0, -0.026]], 24).rotateX(PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 0.102; p.setX(i, p.getX(i) * (0.98 - 0.1 * y)); }
    k.add(g, (x, y, z, n, c) => (c.j === 4 || c.j === 5 ? '#ffffff' : c.j > 5 ? mix(['#e9f1fb', '#b7c5da', '#6d7fa2'], 0.5 + y / 0.2) : mix(STEEL, 0.55 + n.y * 0.4)), 'metal', { p: [0, 0.42, 0.01], s: [1, 1.33, 1] });
  },
  'blow-torch'(k) { // a slim gas bottle in the fist, the torch head above
    grip(k, ORANGE, CREAM);
    k.add(lathe([[0, 0], [0.03, 0], [0.045, 0.01], [0.05, 0.026], [0.05, 0.04], [0.05, 0.07], [0.043, 0.09], [0.034, 0.104], [0, 0.104]], 18), (x, y, z, n, c) => (c.y > 0.04 && c.y < 0.07 ? mix(ORANGE, 0.55) : mix(CREAM, 0.1 + y * 9)), 'gloss', { p: [0, 0.168, 0] });
    k.add(lathe([[0.034, 0], [0.043, 0.006], [0.043, 0.018], [0.035, 0.022], [0.035, 0.028], [0.048, 0.036], [0.05, 0.048], [0.043, 0.06], [0, 0.062]], 16), (x, y, z, n) => mix(BRASS, 0.5 + n.y * 0.5), 'metal', { p: [0, 0.268, 0] });
    k.add(button(0.026, 0.03, 8), (x, y, z, n, c) => (c.y > 0.029 ? RED[2] : stripe(16, c) ? RED[0] : RED[1]), 'gloss', { p: [0.049, 0.302, 0], r: [0, 0, -PI / 2] });
    const aim = [0.9, 0, 0];
    k.add(lathe([[0.019, -0.09], [0.019, 0.0], [0.027, 0.004], [0.027, 0.018], [0.019, 0.022], [0.019, 0.045], [0.0235, 0.05], [0.0235, 0.074], [0.03, 0.08], [0.031, 0.098], [0.024, 0.1], [0.018, 0.07]], 14),
      (x, y, z, n, c) => (c.y > 0.05 && c.y < 0.074 && Math.hypot(c.x, c.z) > 0.0215 ? (stripe(14, c) ? INK : STEEL[1]) : c.y > 0.075 && Math.hypot(c.x, c.z) < 0.0245 ? '#7a3a1c' : c.y > 0.004 && c.y < 0.02 ? BRASS[1] : mix(STEEL, 0.55 - n.z * 0.45)), 'metal', { p: [0, 0.37, 0.07], r: aim });
    k.add(lathe([[0, 0], [0.02, 0.003], [0.031, 0.024], [0.03, 0.044], [0.021, 0.074], [0.009, 0.1], [0, 0.122]], 12), (x, y) => mix(['#ffffff', '#b9f2ff', '#3fb0ff', '#2a5cff'], y / 0.115), 'glow', { p: [0, 0.4115, 0.1315], r: aim });
    if (k.legend) { badge(k, [0, 0.223, 0.047], 0.026); k.add(ring(0.049, 0.007, 22, 5), neon, 'glow', { p: [0, 0.262, 0], r: [PI / 2, 0, 0], L: 'keep' }); }
  },
  whisk(k) {
    grip(k, PINK, CREAM);
    k.add(lathe([[0.024, 0], [0.034, 0.006], [0.034, 0.016], [0.027, 0.02], [0.034, 0.024], [0.034, 0.034], [0.027, 0.038], [0.03, 0.05], [0.022, 0.06], [0, 0.06]], 14), (x, y, z, n) => mix(STEEL, 0.5 + n.y * 0.5), 'metal', { p: [0, 0.163, 0] });
    for (let i = 0; i < 4; i++) { // eight wires, bellied like a balloon, crossing at the top
      const up = i * 0.0045, half = [[0.014, 0.205], [0.033, 0.27], [0.071, 0.35], [0.097, 0.44], [0.098, 0.525], [0.074, 0.595], [0.038, 0.632]];
      k.add(wire([...half.map(([x, y]) => [x, y, 0]), [0, 0.641 + up, 0], ...half.slice().reverse().map(([x, y]) => [-x, y, 0])], 0.0074, 32, 4), (x, y, z, n) => mix(STEEL, (y - 0.2) * 1.5 + 0.15 + n.y * 0.25), 'metal', { r: [0, (i / 4) * PI + 0.2, 0] });
    }
  },
  blender(k) { // motor base, a clear jug with fruit and smoothie in it (rests on the palm)
    k.add(loft([rsq(0.08, 0.08, 0.045, 0.138), rsq(0.092, 0.092, 0.04, 0.122), rsq(0.104, 0.104, 0.036, 0.075), rsq(0.109, 0.109, 0.034, 0.026), rsq(0.106, 0.106, 0.034, 0)], { caps: 'far' }), (x, y, z, n, c) => (c.y < 0.026 ? INK : mix(RED, (y - 0.01) * 7.5)), 'gloss');
    k.add(button(0.03, 0.016, 12), (x, y, z, n, c) => (c.y > 0.0155 ? CREAM[2] : CREAM[0]), 'gloss', { p: [0, 0.074, 0.103], r: [PI / 2 - 0.12, 0, 0], L: 'pale' });
    k.add(new THREE.BoxGeometry(0.007, 0.024, 0.006), RED[1], 'gloss', { p: [0, 0.084, 0.121], r: [-0.12, 0, 0] });
    if (!k.legend) for (const x of [-0.062, 0.062]) k.add(button(0.012, 0.01, 7), x < 0 ? '#ffd23c' : '#5fe08a', 'gloss', { p: [x, 0.074, 0.103], r: [PI / 2 - 0.12, 0, 0] });
    if (!k.legend) k.add(lathe([[0.08, 0], [0.093, 0.004], [0.093, 0.014], [0.084, 0.018]], 18), (x, y, z, n) => mix(STEEL, 0.6 + n.z * 0.35), 'metal', { p: [0, 0.134, 0] });
    k.add(lathe([[0.07, 0.15], [0.079, 0.153], [0.0975, 0.33], [0.092, 0.34], [0.055, 0.335], [0, 0.345]].slice(1), 16), (x, y, z, n, c) => (c.y > 0.331 ? '#ffc0cc' : mix(['#f0164f', '#ff3a70', '#ff7b98'], (y - 0.15) / 0.17)), 'gloss');
    // what's going in next: strawberries, blueberries, a slice of banana, a slice of orange
    const berry = lathe([[0, -0.034], [0.014, -0.028], [0.028, -0.004], [0.026, 0.014], [0.012, 0.022], [0, 0.02]], 9);
    for (const [x, y, z, a, b] of [[0.03, 0.35, 0.06, 0.4, -0.5], [-0.055, 0.36, -0.045, -0.5, 0.6]].slice(0, k.legend ? 1 : 2)) {
      k.add(berry, ['#ff5a48', '#e01f35', '#b30f2c'], 'gloss', { p: [x, y, z], r: [a, 0, b], s: 1.15, L: 'lime' });
      k.add(plate(outlineStar(0.026, 0.4), [[1, 0], [0.02, 0.009]], { caps: false }), '#3fb24a', 'gloss', { p: [x - Math.sin(b) * 0.026, y + Math.cos(b) * 0.024, z + Math.sin(a) * 0.024], r: [a - PI / 2, 0, b], L: 'pale' });
    }
    for (const [x, y, z] of [[-0.047, 0.346, 0.064], [-0.008, 0.348, 0.077], [0.075, 0.344, 0.01]].slice(0, k.legend ? 2 : 3)) k.add(ball(0.02, 8, 5), ['#1f2f8f', '#4b66d8', '#93a6ff'], 'gloss', { p: [x, y, z] });
    if (!k.legend) k.add(lathe([[0, 0], [0.028, 0], [0.034, 0], [0.034, 0.012], [0.028, 0.012], [0, 0.012]], 12), (x, y, z, n, c) => (Math.hypot(c.x, c.z) < 0.027 ? '#ffb63a' : '#ff7a14'), 'gloss', { p: [-0.066, 0.36, 0.024], r: [1.35, 0.2, 0.7], L: 'lime' });
    k.add(lathe([[0.078, 0.15], [0.086, 0.154], [0.111, 0.44]], 20), (x, y) => mix(['#9fdcf2', '#e6f8ff'], (y - 0.15) * 3.5), 'glass', { L: 'teal' });
    for (const [a, y0, y1, w] of [[0.72, 0.176, 0.315, 0.075], [0.92, 0.2, 0.27, 0.045], [-2.3, 0.176, 0.315, 0.075]]) k.add(streak((y) => 0.0888 + (y - 0.154) * 0.0874, a, y0, y1, w), k.legend ? '#c9fff2' : '#ffd3de', 'gloss', { L: 'keep' }); // (light on the glass)
    for (let i = 0; i < 3; i++) k.add(new THREE.PlaneGeometry(i % 2 ? 0.018 : 0.03, 0.006), '#ffffff', 'gloss', { p: [-0.034 + (i % 2 ? -0.006 : 0), 0.21 + i * 0.05, 0.0855 + i * 0.0043], r: [-0.087, -0.36, 0], L: 'pale' }); // (how full)
    k.add(lathe([[0, 0.438], [0.112, 0.438], [0.12, 0.446], [0.12, 0.466], [0.108, 0.48], [0.062, 0.484], [0.045, 0.485], [0.042, 0.505], [0.034, 0.518], [0, 0.52]], 20), (x, y, z, n, c) => (c.y > 0.486 ? CREAM[2] : c.y > 0.446 && c.y < 0.466 ? RED[0] : c.j === 5 ? '#c4142f' : mix(RED, 0.3 + n.y * 0.25)), 'gloss');
    k.add(wire([[0.1, 0.447, 0], [0.124, 0.43, 0], [0.139, 0.37, 0], [0.134, 0.25, 0], [0.118, 0.185, 0], [0.086, 0.145, 0]], 0.0125, 10, 6), RED, 'gloss'); // (from under the lid down into the collar: no end shows through the glass)
    if (k.legend) { badge(k, [0, 0.262, 0.1], 0.03, [-0.09, 0, 0]); k.add(ring(0.114, 0.0085, 20, 4), neon, 'glow', { p: [0, 0.438, 0], r: [PI / 2, 0, 0], L: 'keep' }); k.add(ring(0.09, 0.009, 16, 4), neon, 'glow', { p: [0, 0.146, 0], r: [PI / 2, 0, 0], L: 'keep' }); }
  },
  'rolling-pin'(k) {
    const R = HANDLE_R, wood = ['#cf8f4e', '#f0bf80', '#ffe0ae'], line = '#b06a30';
    k.add(lathe([[0, -0.121], [0.016, -0.12], [0.0245, -0.112], [0.0245, -0.098], [R, -0.09], [R, 0.12], [R, 0.172]], 12), (x, y) => mix(RED, 0.15 + (y + 0.12) * 2.6), 'gloss', G);
    for (const y of [0.1605, 0.6195]) k.add(lathe([[0, 0], [0.028, 0], [0.034, 0.006], [0.034, 0.014], [0.028, 0.02], [0, 0.02]], 14), (x, yy, z, n) => mix(BRASS, 0.5 + n.y * 0.5), 'metal', { p: [0, y, 0] });
    k.add(lathe([[0.02, 0.178], [0.045, 0.178], [0.066, 0.179], [0.083, 0.185], [0.09, 0.199], [0.09, 0.222], [0.09, 0.232], [0.09, 0.4], [0.09, 0.568], [0.09, 0.578], [0.09, 0.601], [0.083, 0.615], [0.066, 0.621], [0.045, 0.622], [0.02, 0.622]], 24),
      (x, y, z, n, c) => { const r = Math.hypot(c.x, c.z), e = Math.abs(c.y - 0.4); if (r < 0.062) return r > 0.045 && r < 0.056 ? line : wood[1]; if (e > 0.168 && e < 0.178) return '#8a4a1e'; return mix(wood, 0.5 + 0.3 * Math.sin(turnTo({ x, z }) * 44) + 0.2 * Math.sin(turnTo({ x, z }) * 19 + y * 6)); }, 'matte');
    for (let i = 0; i < 15; i++) { // the grain: long thin darker streaks, pointed at both ends
      const g = streak(() => 0.0912, (i + hash(i) * 0.5) / 15 * PI * 2, 0.245 + hash(i + 20) * 0.1, 0.555 - hash(i + 40) * 0.12, 0.032 + hash(i + 60) * 0.03, 0.05);
      k.add(g, i % 3 ? '#cb8a48' : '#b06a30', 'matte');
    }
    k.add(lathe([[0.017, 0.64], [0.019, 0.655], [0.025, 0.69], [0.028, 0.725], [0.026, 0.752], [0.017, 0.773], [0, 0.781]], 14), (x, y) => mix(RED, 0.2 + (y - 0.64) * 5), 'gloss');
  },
  grater(k) { // a box grater with a handle on top (rests on the palm)
    const half = (y) => 0.0884 - 0.0708 * y, lean = Math.atan(0.0708);
    k.add(loft([rsq(half(0.02), half(0.02), 0.016, 0.02, 2), rsq(half(0.21), half(0.21), 0.014, 0.21, 2), rsq(half(0.4), half(0.4), 0.012, 0.4, 2)], { caps: false }), (x, y, z, n) => mix(STEEL, 0.5 + y * 1.1 - Math.abs(n.x) * 0.2), 'metal');
    // raised teeth: a bright scoop over a dark mouth
    const tooth = (r, h, m = 7) => { const v = [], o = Array.from({ length: m }, (_, i) => [Math.cos((i / m) * PI * 2) * r, Math.sin((i / m) * PI * 2) * r, 0]), top = [0, -r * 0.45, h]; o.forEach((q, i) => v.push(...q, ...o[(i + 1) % m], ...top)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; };
    const big = tooth(0.0135, 0.012), small = tooth(0.008, 0.009, 4);
    const bite = (x, y, z, n, c) => (c.y < -0.003 ? INK : mix(STEEL, 0.9 + c.y * 20));
    for (let j = 0; j < 7; j++) { const y = 0.075 + j * 0.047, m = j % 2 ? 3 : 4; for (let i = 0; i < m; i++) k.add(big, bite, 'metal', { p: [(i - (m - 1) / 2) * 0.034 * (half(y) / 0.0746), y, half(y) + 0.0004], r: [-lean, 0, 0] }); }
    for (let j = 0; j < 7; j++) { const y = 0.075 + j * 0.047; for (let i = 0; i < 4; i++) k.add(small, bite, 'metal', { p: [(i - 1.5) * 0.03 * (half(y) / 0.0746), y, -half(y) - 0.0004], r: [lean, PI, 0] }); }
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) { // slicing slots down the sides
      const y = 0.09 + j * 0.085, w = half(y) * 1.24;
      k.add(new THREE.PlaneGeometry(w, 0.022), INK, 'metal', { p: [s * (half(y) + 0.0012), y - 0.003, 0], r: [0, s * PI / 2, 0] });
      k.add(plate([[-w / 2, 0.009], [w / 2, 0.009], [w / 2, -0.009], [-w / 2, -0.009]], [[1, 0], [0.9, 0.009]], { caps: 'far', flat: true }), (x, yy, z, n) => mix(STEEL, 0.7 + n.y * 0.3), 'metal', { p: [s * (half(y) + 0.0005), y + 0.014, 0], r: [0, s * PI / 2, 0] });
    }
    k.add(loft([rsq(0.085, 0.085, 0.014, 0, 2), rsq(0.092, 0.092, 0.018, 0.007, 2), rsq(0.092, 0.092, 0.018, 0.028, 2), rsq(0.086, 0.086, 0.016, 0.037, 2)]), TEAL, 'gloss');
    k.add(loft([rsq(0.062, 0.062, 0.012, 0.385, 2), rsq(0.068, 0.068, 0.014, 0.392, 2), rsq(0.068, 0.068, 0.014, 0.412, 2), rsq(0.058, 0.058, 0.014, 0.422, 2)]), TEAL, 'gloss');
    k.add(wire([[-0.05, 0.41, 0], [-0.054, 0.445, 0], [-0.034, 0.477, 0], [0, 0.483, 0], [0.034, 0.477, 0], [0.054, 0.445, 0], [0.05, 0.41, 0]], 0.0165, 14, 7), TEAL, 'gloss');
    if (k.legend) { badge(k, [0, 0.43, 0.052], 0.026, [-0.5, 0, 0]); for (const [h, y] of [[0.0905, 0.034], [0.066, 0.388]]) k.add(ring(h * 1.33, 0.007, 4, 5).rotateZ(PI / 4), neon, 'glow', { p: [0, y, 0], r: [PI / 2, 0, 0], L: 'keep' }); }
  },
  spatula(k) {
    grip(k, TEAL, CREAM);
    k.add(loft([oval(0.02, 0.013, 0.162, 10), oval(0.0135, 0.009, 0.19, 10), oval(0.0135, 0.008, 0.29, 10), oval(0.034, 0.0075, 0.335, 10, 0, 0.004), oval(0.036, 0.006, 0.362, 10, 0, 0.004)]), (x, y, z, n) => mix(STEEL, 0.4 + n.z * 0.4 + (y - 0.2) * 0.8), 'metal');
    const s = new THREE.Shape();
    s.moveTo(-0.095, 0); s.lineTo(0.095, 0); s.quadraticCurveTo(0.112, 0.002, 0.113, 0.02); s.lineTo(0.119, 0.218); s.quadraticCurveTo(0.12, 0.241, 0.097, 0.245); s.quadraticCurveTo(0, 0.264, -0.097, 0.245); s.quadraticCurveTo(-0.12, 0.241, -0.119, 0.218); s.lineTo(-0.113, 0.02); s.quadraticCurveTo(-0.112, 0.002, -0.095, 0);
    for (const x of [-0.064, 0, 0.064]) { const h = new THREE.Path(), w = 0.0125, a = 0.062, b = 0.2; h.moveTo(x - w, a); h.quadraticCurveTo(x, a - 0.014, x + w, a); h.lineTo(x + w, b); h.quadraticCurveTo(x, b + 0.014, x - w, b); h.lineTo(x - w, a); s.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, -0.006), at = { p: [0, 0.32, 0], r: [-0.15, 0, 0] };
    k.add(g, (x, y, z, n, c) => (Math.abs(n.z) > 0.95 ? mix(TEAL, 0.2 + y * 2.9) : Math.abs(n.z) > 0.3 ? '#a8fbe8' : mix(TEAL, 0.1 + y * 1.5)), 'gloss', at);
    for (const x of [-0.017, 0.017]) k.add(dome(0.0085, 8, 2), STEEL[2], 'metal', { p: [x, 0.35, 0.008], r: [PI / 2, 0, 0] });
  },
  'deep-fryer'(k) { // a wire basket of chips on a long handle
    grip(k, DARK, ORANGE);
    k.add(loft([oval(0.017, 0.015, 0.16, 8), oval(0.011, 0.011, 0.19, 8), oval(0.011, 0.011, 0.325, 8)]), STEEL, 'metal');
    const R = (y) => 0.108 + 0.042 * Math.sin((y / 0.2) * PI / 2), up = (x, y, z, n) => mix(STEEL, 0.35 + n.y * 0.4 + n.z * 0.2);
    for (const y of [0, 0.05, 0.1, 0.15]) k.add(ring(R(y), 0.0068, 18, 3), (x, yy, z) => mix(STEEL, 0.55 + z * -40 + y), 'metal', { p: [0, 0.332 + y, 0], r: [PI / 2, 0, 0] });
    k.add(ring(0.15, 0.0125, 24, 5), (x, y, z) => mix(STEEL, 0.7 + z * -34), 'metal', { p: [0, 0.53, 0], r: [PI / 2, 0, 0] });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2, c = Math.cos(a), s = Math.sin(a), q = (y) => [c * R(y), 0.332 + y, s * R(y)]; k.add(wire([q(0), q(0.09), q(0.198)], 0.006, 2, 3), up, 'metal'); }
    for (const x of [-0.055, 0, 0.055]) for (const r of [0, PI / 2]) k.add(new THREE.CylinderGeometry(0.006, 0.006, Math.sqrt(0.011664 - x * x) * 2, 3, 1, true), STEEL[1], 'metal', { p: r ? [x, 0.332, 0] : [0, 0.332, x], r: r ? [PI / 2, 0, 0] : [0, 0, PI / 2] });
    const w = 0.0165, chip = loft([rsq(w, w, 0.006, 0, 1), rsq(w, w, 0.006, 0.193, 1), rsq(w * 0.8, w * 0.8, 0.005, 0.2, 1)], { caps: 'far' });
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4, r = 0.012 + 0.084 * Math.sqrt(i / 10), h = 0.86 + hash(i) * 0.2;
      k.add(chip, (x, y, z, n, c) => (c.i > 0 ? '#e8981a' : mix(['#d57a0c', '#f5ad1c', '#ffd640', '#fff0a0'], [0.95, 0.75, 0.6, 0.2, 0.05, 0.1, 0.35, 0.7][(c.j + i * 2) % 8] + y * 0.6 - 0.05)), 'matte', { p: [Math.cos(a) * r, 0.342, Math.sin(a) * r], r: [Math.sin(a) * 0.24, a, -Math.cos(a) * 0.24], s: [1, h, 1] });
    }
  },
  'mortar-and-pestle'(k) { // the stone bowl rests on the palm
    const stone = ['#4d5c86', '#8496bd', '#c2cfe8'], n = 24, out = [[0, 0], [0.1, 0], [0.105, 0.012], [0.102, 0.026], [0.085, 0.044], [0.128, 0.072], [0.158, 0.11], [0.171, 0.15], [0.171, 0.184], [0.18, 0.222], [0.175, 0.241], [0.158, 0.243], [0.143, 0.19]];
    k.add(lathe(out, n), (x, y, z, nn, c) => (c.y > 0.15 && c.y < 0.184 ? '#5a6ca6' : c.y > 0.23 ? '#e6eefc' : mix(stone, 0.12 + y * 3 + nn.y * 0.15)), 'matte');
    for (let i = 0; i < 26; i++) { // flecks in the stone
      const a = i * 2.399, t = 0.08 + 0.82 * hash(i + 5), y = 0.066 + (0.142 - 0.066) * t, r = 0.115 + (0.169 - 0.115) * Math.sin(t * PI / 2) ** 0.9 + 0.0035, s = 0.005 + hash(i + 9) * 0.007;
      k.add(new THREE.CircleGeometry(1, 5), i % 3 ? '#dbe6fb' : '#3b4870', 'matte', { p: [Math.sin(a) * r, y, Math.cos(a) * r], r: [0.75 * (1 - t) + 0.12, a, 0, 'YXZ'], s });
    }
    const top = (r) => 0.197 + 0.06 * Math.cos(Math.min(1, r / 0.146) * PI / 2) ** 1.2, on = (r, a, up = 0) => [Math.cos(a) * r, top(r) + up, Math.sin(a) * r];
    k.add(lathe([0.146, 0.12, 0.092, 0.06, 0.03, 0].map((r) => [r, top(r)]), 18), (x, y, z) => mix(['#c23c14', '#f7791f', '#ffb23a', '#ffd76a'], (y - 0.197) * 15 + 0.1 * Math.sin(Math.atan2(z, x) * 5 + y * 90)), 'matte'); // a heap of spice, coarse grains on it
    for (let i = 0; i < 22; i++) { const r = 0.02 + 0.112 * Math.sqrt(hash(i + 30)), a = i * 2.4 + 1; k.add(new THREE.ConeGeometry(0.0062, 0.009, 4, 1, true), i % 3 ? '#ffe08a' : '#a82a10', 'matte', { p: on(r, a, 0.0025), r: [0, i, 0.3] }); }
    for (let i = 0; i < 5; i++) k.add(ball(0.0135, 7, 4), i % 2 ? '#4a9a34' : '#8f1f2b', 'gloss', { p: on(0.075 + 0.045 * hash(i), i * 1.35 + 0.5, 0.005) });
    for (const [r, a, t] of [[0.078, 2.55, 0.5], [0.09, 1.85, -0.35]]) k.add(plate([[0, -0.036], [0.013, -0.016], [0.0165, 0.004], [0.01, 0.022], [0, 0.038], [-0.01, 0.022], [-0.0165, 0.004], [-0.013, -0.016]], [[1, 0], [0.05, 0.007]], { caps: false }), (x, y, z, nn, c) => (c.j < 4 ? '#2f9a3c' : '#5cc94e'), 'gloss', { p: on(r, a, 0.011), r: [-PI / 2 + 0.35, -0.25, t], s: 1.25 });
    k.add(lathe([[0.05, -0.146], [0.034, -0.11], [0.025, -0.05], [0.024, 0.05], [0.028, 0.09], [0.034, 0.096], [0.034, 0.112], [0.028, 0.118], [0.034, 0.134], [0.037, 0.149], [0.034, 0.167], [0.023, 0.181], [0, 0.187]], 14), (x, y, z, nn, c) => (c.y > 0.094 && c.y < 0.112 ? '#4f74d8' : mix(['#b7a78e', '#f4e8d2', '#fffaf0'], 0.35 + (y + 0.2) * 1.6)), 'gloss', { p: [0.06, 0.3, 0.02], r: [0, 0, -0.45] });
  },
  toaster(k) { // two golden slices standing in the slots
    k.add(loft([rsq(0.158, 0.09, 0.05, 0.044), rsq(0.166, 0.096, 0.05, 0.034), rsq(0.166, 0.096, 0.05, 0.01), rsq(0.15, 0.08, 0.04, 0)], { caps: 'far' }), ORANGE, 'gloss');
    k.add(loft([rsq(0.155, 0.087, 0.05, 0.04), rsq(0.161, 0.092, 0.052, 0.07), rsq(0.161, 0.092, 0.052, 0.15), rsq(0.155, 0.088, 0.055, 0.195), rsq(0.14, 0.076, 0.055, 0.224), rsq(0.118, 0.06, 0.05, 0.238)], { caps: 'far' }), (x, y, z, n) => mix(['#5f7196', '#c9d4e4', '#93a4c0', '#ffffff'], (y - 0.04) / 0.19), 'metal');
    k.add(loft([rsq(0.1632, 0.0942, 0.052, 0.096), rsq(0.1648, 0.0958, 0.052, 0.1), rsq(0.1648, 0.0958, 0.052, 0.112), rsq(0.1632, 0.0942, 0.052, 0.116)], { caps: false }), ORANGE[1], 'gloss');
    for (const z of [-0.036, 0.036]) {
      k.add(loft([rsq(0.108, 0.022, 0.02, 0.234, 2), rsq(0.106, 0.02, 0.018, 0.2415, 2)], { caps: 'far' }), INK, 'gloss', { p: [0, 0, z] });
      k.add(plate(bread(0.185, 0.17), [[0.93, -0.0145], [1, -0.009], [1, 0.009], [0.93, 0.0145], [0.86, 0.0135], [0.5, 0.0145]]), (x, y, zz, n, c) => (c.i >= 0 && c.i < 4 ? mix(['#8a4312', '#b8641f'], y * 6 + 0.5) : c.i === 5 || c.i === -1 ? mix(['#e89c3a', '#f7c266'], 0.6) : mix(['#ffe0a0', '#f7bd5e'], y > 0.05 || Math.abs(x) > 0.06 ? 0 : 0.5)), 'matte', { p: [z * 0.25, 0.258, z], r: [0, z < 0 ? PI : 0, z < 0 ? 0.05 : -0.04] }); // (each shows its toasted face outwards)
    }
    k.add(new THREE.BoxGeometry(0.012, 0.09, 0.016), INK, 'gloss', { p: [0.158, 0.155, 0] });
    k.add(rbox(0.034, 0.024, 0.056, 0.01), ORANGE, 'gloss', { p: [0.178, 0.178, 0] });
    k.add(button(0.024, 0.018, 14), (x, y, z, n, c) => (c.y > 0.0175 ? CREAM[2] : CREAM[0]), 'gloss', { p: [0.085, 0.072, 0.09], r: [PI / 2, 0, 0] });
    k.add(new THREE.BoxGeometry(0.006, 0.02, 0.006), ORANGE[1], 'gloss', { p: [0.089, 0.079, 0.109], r: [0, 0, -0.5] });
  },
  'cotton-candy-machine'(k) { // a striped tub with a cloud of spun sugar
    k.add(lathe([[0, 0], [0.112, 0], [0.124, 0.008], [0.128, 0.022], [0.146, 0.09], [0.151, 0.108]], 24), (x, y, z, n, c) => (c.y < 0.022 ? PINK[0] : stripe(12, c) ? mix(CREAM, 0.2 + y * 7) : mix(['#d42a7c', '#ff5fa6', '#ff8cc2'], y * 9)), 'gloss');
    k.add(ring(0.152, 0.0115, 24, 6), (x, y, z) => mix(STEEL, 0.6 + z * -40), 'metal', { p: [0, 0.11, 0], r: [PI / 2, 0, 0] });
    k.add(lathe([[0.15, 0.108], [0.1, 0.125], [0, 0.13]], 16), '#f58abf', 'matte');
    // the floss: one round cloud wound up in six soft folds, pink and sky blue by turns
    const loops = [], N = 36, J = 11, row = (j) => -0.93 + (j / J) * 1.915;
    for (let j = 0; j <= J; j++) {
      const t = row(j), base = t > 0 ? Math.sqrt(1 - t * t) * (1 - 0.1 * t) : Math.sqrt(1 - t ** 8), l = [];
      for (let i = 0; i < N; i++) { const f = Math.abs(Math.sin((i / 6) * PI)), R = 0.165 * base * (0.83 + 0.17 * f ** 0.8 * (0.86 + 0.14 * Math.cos(j * 1.57 + Math.floor(i / 6) * 2.1))), a = ((i + j) / N) * PI * 2; l.push([Math.cos(a) * R, 0.24 + t * (t > 0 ? 0.166 : 0.13), Math.sin(a) * R]); }
      loops.push(l);
    }
    k.add(loft(loops), (x, y, z, n, c) => {
      const t = (y - 0.24) / (y > 0.24 ? 0.166 : 0.13), j = ((t + 0.93) / 1.915) * J, f = Math.abs(Math.sin(((turnTo({ x, z }) * N - j) / 6) * PI));
      return mix(Math.floor(c.j / 6) % 2 ? ['#3f86dc', '#7cc4ff', '#c4eaff', '#eefaff'] : ['#cf3a8c', '#ff7dbd', '#ffbadc', '#ffe6f2'], 0.1 + f * 0.45 + (y - 0.12) * 1.6);
    }, 'matte');
  },
  'popcorn-popper'(k) {
    k.add(lathe([[0, 0], [0.104, 0], [0.11, 0.006], [0.147, 0.268]], 24), (x, y, z, n, c) => (stripe(12, c) ? mix(['#e9cfae', '#fdf0dc', '#fffaf0'], y * 4) : mix(RED, 0.08 + y * 2.4)), 'gloss');
    k.add(lathe([[0.1452, 0.2605], [0.1565, 0.269], [0.1475, 0.28], [0.1365, 0.268]], 24), k.legend ? neon : CREAM[2], k.legend ? 'glow' : 'gloss', { L: 'keep' }); // (its rolled rim)
    k.add(lathe([[0.143, 0.262], [0.12, 0.29], [0.06, 0.31], [0, 0.315]], k.legend ? 10 : 12), ['#e09a30', '#ffd070'], 'matte', { L: 'lime' });
    for (const [a, r, q, t] of [[0.68, 0.112, 0.036, 0], [-0.52, 0.114, 0.035, 0], [1.92, 0.112, 0.037, 1], [-1.85, 0.112, 0.037, 0], [3.1, 0.112, 0.036, 1], [0.1, 0.122, 0.026, 0], [-1.05, 0.124, 0.025, 1]].slice(0, k.legend ? 5 : 7)) // loose puffs in the gaps, so the tub is full to its rim
      k.add(dome(q, 7, 2), (x, y, z) => mix(k.legend ? ['#5cb80e', '#c4f23a', '#fdffe2'] : t ? ['#d97f10', '#ffc23a', '#fff0a0'] : ['#e0962a', '#ffdf9c', '#fffaf0'], y / q), 'matte', { p: [Math.sin(a) * r, 0.283, Math.cos(a) * r], r: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3], s: [1, 0.95, 1], L: 'keep' });
    const heap = [[0.0, 0.35, 0.004, 0.064, 0.3, 0.1], [0.012, 0.312, 0.093, 0.058, 2.6, 0.4], [0.087, 0.314, 0.026, 0.06, 1.4, -0.35], [-0.083, 0.316, 0.034, 0.062, 0.9, 0.3], [-0.056, 0.314, -0.073, 0.06, 2.0, -0.3], [0.048, 0.314, -0.078, 0.062, 3.3, -0.4]];
    k.add(popcorn(heap, (x, z) => 0.313 - 0.9 * sq(Math.hypot(x, z)) - 40 * Math.hypot(x, z) ** 5), (x, y, z, n, c) => mix(k.legend ? (c.i % 2 ? ['#1fa8a0', '#9af0dc', '#e6fff4', '#fbfff0'] : ['#5cb80e', '#c4f23a', '#f2ffac', '#fdffe2']) : c.i % 3 === 1 ? ['#c25c04', '#ffa81a', '#ffd84e', '#fff0a0'] : ['#d07a10', '#ffca5a', '#fff3d6', '#fffdf6'], c.t * 0.82 + n.y * 0.18), 'matte', { L: 'keep' });
    if (k.legend) { badge(k, [0, 0.15, 0.134], 0.042, [-0.12, 0, 0]); }
    else k.add(plate(outlineStar(0.042, 0.5), [[1, 0], [0.03, 0.017]], { flat: true, caps: false }), (x, y, z, n, c) => (c.j % 2 ? '#ffe56a' : '#f2a916'), 'gloss', { p: [0, 0.15, 0.129], r: [-0.12, 0, 0] });
  },
  peeler(k) { // a Y peeler with a curl of carrot peel coming off it
    grip(k, PURPLE, CREAM);
    k.add(wire([[-0.086, 0.392, 0], [-0.086, 0.345, 0], [-0.07, 0.285, 0], [-0.032, 0.225, 0], [0, 0.2, 0], [0.032, 0.225, 0], [0.07, 0.285, 0], [0.086, 0.345, 0], [0.086, 0.392, 0]], 0.0135, 26, 7), PURPLE, 'gloss');
    k.add(ball(0.0195, 12, 6), (x, y) => mix(PURPLE, 0.42 + y * 6), 'gloss', { p: [0, 0.21, 0], s: [1.5, 1, 0.82] });
    k.add(loft([oval(0.024, 0.017, 0.162, 10), oval(0.017, 0.015, 0.182, 10), oval(0.019, 0.0135, 0.2, 10)], { caps: false }), PURPLE[1], 'gloss');
    for (const x of [-0.086, 0.086]) k.add(ball(0.018, 10, 7), CREAM, 'gloss', { p: [x, 0.391, 0] });
    // the blade: two bars with a slit between them, the lower one sharpened
    const bar = (y0, y1, z0, z1, edge) => loft(Array.from({ length: 7 }, (_, i) => { const x = -0.082 + (i / 6) * 0.164, a = 0.006 * (1 - sq(x / 0.082)); return [[x, y0, z0 + a], [x, y1, z1 + a], [x, y1 + edge, z1 + a - 0.004], [x, y0, z0 + a - 0.006]]; }), { crease: true });
    k.add(bar(0.379, 0.402, 0.008, 0.001, 0), (x, y, z, n, c) => (c.j === 2 ? '#ffffff' : mix(STEEL, 0.62 + (y - 0.39) * 14)), 'metal');
    k.add(bar(0.369, 0.35, 0.013, 0.004, -0.002), (x, y, z, n, c) => mix(STEEL, y > 0.362 ? 1 : 0.4), 'metal');
    const N = 34, w = 0.0135, curl = (i) => { const t = i / N, a = 0.2 + t * 11, q = 0.027 * (1 - 0.25 * t), x = -0.03 + 0.062 * t; return [x, 0.349 + Math.cos(a) * q, 0.034 - Math.sin(a) * q * 0.9, Math.cos(a), -Math.sin(a)]; };
    k.add(loft(Array.from({ length: N + 1 }, (_, i) => { const [x, y, z, ny, nz] = curl(i), h = w * (i === N ? 0.3 : 1), d = 0.0032; return [[x - h, y, z], [x + h, y, z], [x + h, y - ny * d, z - nz * d], [x - h, y - ny * d, z - nz * d]]; }), { crease: true }), (x, y, z, n, c) => (c.j === 0 ? '#ff7a12' : c.j === 2 ? '#ffb765' : '#ffa03c'), 'matte');
  },
  mixer(k) { // a hand mixer with a loop handle on top, beaters out in front (rests on the palm)
    k.add(pill(0.28, 0.156, 0.2, 0.55, 18, 10), (x, y, z, n, c) => (c.j < 4 ? mix(CREAM, 0.3 + (y + 0.08) * 12) : mix(MINT, 0.15 + (y + 0.03) * 8)), 'gloss', { p: [0, 0.08, 0] });
    k.add(wire([[-0.09, 0.13, 0], [-0.088, 0.185, 0], [-0.055, 0.236, 0], [0, 0.243, 0], [0.055, 0.236, 0], [0.088, 0.185, 0], [0.09, 0.13, 0]], 0.021, 18, 7), (x, y, z, n, c) => (c.i > 4 && c.i < 13 ? mix(DARK, 0.5 + n.y * 0.4) : mix(MINT, (y - 0.13) * 8)), 'gloss');
    k.add(button(0.028, 0.02, 12), (x, y, z, n, c) => (c.y > 0.0195 ? ORANGE[1] : ORANGE[0]), 'gloss', { p: [0, 0.148, 0.02] });
    for (const x of [-0.102, 0.102]) for (let i = 0; i < 3; i++) k.add(new THREE.BoxGeometry(0.012, 0.007, 0.07 - i * 0.008), INK, 'gloss', { p: [x * 1.32, 0.084 + i * 0.015, 0] });
    for (const x of [-0.05, 0.05]) {
      k.add(lathe([[0.022, 0], [0.022, 0.014], [0.014, 0.02], [0.0075, 0.022], [0.0075, 0.12]], 10), (a, y, z, n) => mix(STEEL, 0.6 - n.z * 0.4), 'metal', { p: [x, 0.08, 0.09], r: [PI / 2, 0, 0] });
      for (let i = 0; i < 2; i++) k.add(wire([[0.007, 0.0, 0], [0.034, 0.03, 0], [0.036, 0.075, 0], [0.018, 0.112, 0], [0, 0.117, 0], [-0.018, 0.112, 0], [-0.036, 0.075, 0], [-0.034, 0.03, 0], [-0.007, 0.0, 0]], 0.0064, 22, 4), (a, y, z, n) => mix(STEEL, 0.45 + y * 4 - n.z * 0.2), 'metal', { p: [x, 0.08, 0.195], r: [PI / 2, i * PI / 2 + 0.6, 0], s: [1, 1, 1.6] });
    }
  },
  'oven-mitt'(k) { // a quilted mitt with a piped cuff, standing on the palm
    const cloth = (x, y, z, n, c) => (c.t > 0.5 ? mix(['#d9263a', '#fb4a48', '#ff6f5c'], y * 2.4) : mix(['#a5142f', '#d32c3e'], y * 2.4));
    const sock = (r0, r1, L, fl) => (u, v) => { const s = v * (L + r1 * PI / 2), a = Math.max(0, (s - L) / r1), r = s < L ? r0 + (r1 - r0) * ss(0, 1, s / L) : r1 * Math.cos(a), y = s < L ? s : L + r1 * Math.sin(a); return [r * Math.cos(u * PI * 2), y, r * fl * Math.sin(u * PI * 2)]; };
    const bent = (P) => (u, v) => { const q = P(u, v); q[2] -= 0.62 * sq(Math.max(0, q[1] - 0.04)); return q; }, body = bent(sock(0.084, 0.106, 0.26, 0.6)); // (leaning back a little, as a hand rests)
    k.add(quilt(body, 14, 8, 0.007, 0.42), cloth, 'matte', { p: [0, 0.077, 0], L: 'teal' });
    // a smooth thumb, and cream piping along the seam: up one side, over the top and down the other
    const thumb = { p: [0.05, 0.115, 0], r: [0, 0, -0.74], L: 'teal' }, at = sock(0.044, 0.046, 0.118, 0.82), seam = (P, n, u0, m) => Array.from({ length: n * 2 - 1 }, (_, i) => { const q = P(i < n ? u0 : u0 + 0.5, i < n ? i / (n - 1) * 0.999 : (2 * n - 2 - i) / (n - 1) * 0.999); return [q[0] * m, q[1] + 0.003, q[2]]; });
    k.add(loft(Array.from({ length: 7 }, (_, j) => Array.from({ length: 12 }, (_, i) => at(i / 12, Math.min(0.985, j / 6))))), (x, y) => mix(['#b81a33', '#f03e44', '#ff6f5c'], y * 6), 'matte', thumb);
    k.add(wire(seam(body, 7, 0, 1.03), 0.0068, 26, 5), CREAM[1], 'matte', { p: [0, 0.077, 0], L: 'lime' });
    k.add(wire(seam(at, 5, 0, 1.02), 0.0055, 14, 4), CREAM[1], 'matte', { ...thumb, L: 'lime' });
    k.add(lathe([[0, 0], [0.09, 0], [0.099, 0.012], [0.096, 0.04], [0.099, 0.066], [0.092, 0.082], [0.083, 0.084], [0.08, 0.072], [0, 0.07]], 20), (x, y, z, n, c) => (Math.hypot(c.x, c.z) < 0.082 ? '#7c0d26' : mix(['#dcc09a', '#fbeedb', '#fffaf0'], y * 11)), 'matte', { s: [1, 1, 0.76], L: 'pale' });
    for (const [y, R] of [[0.012, 0.0985], [0.078, 0.095]]) k.add(ring(R, 0.0085, 20, 4), k.legend ? neon : ['#d02238', '#ff5a50'], k.legend ? 'glow' : 'gloss', { p: [0, y, 0], r: [PI / 2, 0, 0], s: [1, 0.76, 1], L: 'keep' });
    k.add(ring(0.02, 0.006, 10, 4), RED[1], 'gloss', { p: [-0.108, 0.045, 0], r: [0, 0, 0], L: 'lime' });
    if (k.legend) badge(k, [0, 0.3, 0.046], 0.046, [-0.22, 0, 0]);
    else k.add(plate(HEART, [[1, 0], [1, 0.16], [0.86, 0.3], [0.4, 0.4]], { caps: 'far' }), CREAM[1], 'matte', { p: [0, 0.3, 0.042], r: [-0.22, 0, 0], s: 0.05 });
  },
  pan(k) { // an egg frying in it
    grip(k, DARK, ['#6a5ac0', '#a493f0', '#d9cfff'], 0.166);
    k.add(loft([oval(0.02, 0.013, 0.16, 10), oval(0.0145, 0.01, 0.185, 10), oval(0.018, 0.009, 0.222, 10), oval(0.04, 0.008, 0.25, 10, 0, 0.002), oval(0.042, 0.007, 0.264, 10, 0, 0.004)]), (x, y, z, n) => mix(STEEL, 0.5 + n.z * 0.45), 'metal');
    const at = { p: [0, 0.46, -0.02], r: [PI / 2, 0, 0] };
    k.add(lathe([[0, 0], [0.172, 0], [0.188, 0.006], [0.199, 0.02], [0.212, 0.05]], 32), (x, y, z, n) => mix(['#4d3fa0', '#8a78e0', '#b8a8ff'], y * 16 + 0.1), 'gloss', at);
    k.add(lathe([[0.2115, 0.048], [0.2185, 0.054], [0.2185, 0.0595], [0.209, 0.0615], [0.204, 0.055]], 32), (x, y, z) => mix(STEEL, 0.75 - z * 2), 'metal', at);
    k.add(lathe([[0.2045, 0.056], [0.194, 0.034], [0.184, 0.019], [0.17, 0.013], [0.14, 0.012], [0.134, 0.012], [0, 0.012]], 32), (x, y, z, n, c) => { const r = Math.hypot(c.x, c.z); return r > 0.134 && r < 0.14 ? '#6f678c' : r > 0.17 ? mix(['#2a2638', '#565072'], y * 18) : mix(['#4c4664', '#37324a'], 0.5 + z * 3); }, 'gloss', at);
    const egg = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * PI * 2, r = 0.104 * (1 + 0.13 * Math.sin(a * 3 + 0.6) + 0.07 * Math.sin(a * 5 + 2)); return [Math.cos(a) * r, Math.sin(a) * r]; });
    k.add(plate(egg, [[1, 0], [0.99, 0.004], [0.9, 0.01]], { caps: 'far' }), (x, y, z, n, c) => (c.i < 1 ? '#e8b266' : c.i === 1 && z < 0.006 ? '#f9e2ba' : '#fffaf0'), 'gloss', { p: [0.012, 0.465, -0.008] });
    k.add(dome(0.045, 16, 5), (x, y, z, n) => mix(['#ff8a0a', '#ffb81c', '#ffd84a'], 0.3 + n.z * -0.5 + y * 10), 'gloss', { p: [0.002, 0.478, 0.001], r: [PI / 2, 0, 0], s: [1, 0.68, 1] });
  },
};
// (0.54) The Legendary utensils: their everyday utensil in lime green and teal blue, (0.94) shaded from deep to
// bright, with glowing rims and a star.
const LEGEND_BASE = { 'gold-torch': 'blow-torch', 'gold-blender': 'blender', 'gold-grater': 'grater', 'gold-mitt': 'oven-mitt', 'gold-cream': 'ice-cream-machine', 'gold-popper': 'popcorn-popper' };
for (const [id, base] of Object.entries(LEGEND_BASE)) {
  HOLD[id] = HOLD[base];
  MAKERS[id] = (k) => { k.legend = true; MAKERS[base](k); };
}
export const utensilHold = (id) => HOLD[id] || 'palm';

// How many points of a utensil's non-handle parts are inside the fist (0 = nothing clips the hand).
export function fistClearance(id) {
  if (HOLD[id] !== 'grip') return { points: 0, depth: 0 }; // a gadget on the palm has no fist round it
  const k = new Kit();
  MAKERS[id](k);
  let n = 0, worst = 0;
  const v = new THREE.Vector3();
  const test = () => {
    const d = FIST.r - Math.hypot(v.x, v.z);
    if (Math.abs(v.y) < FIST.y && d > 0) { n++; worst = Math.max(worst, d); }
  };
  for (const g of k.solid) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); test(); }
    for (let i = 0; i + 2 < pos.count; i += 3) { // triangle middles too (big faces)
      v.set(0, 0, 0);
      for (let j = 0; j < 3; j++) { v.x += pos.getX(i + j) / 3; v.y += pos.getY(i + j) / 3; v.z += pos.getZ(i + j) / 3; }
      test();
    }
  }
  return { points: n, depth: +worst.toFixed(3) };
}
export const UTENSIL_MODEL_IDS = () => Object.keys(MAKERS);

const BAKED = {};
export function utensilParts(id) {
  if (BAKED[id]) return BAKED[id];
  const k = new Kit();
  (MAKERS[id] || MAKERS.spoon)(k);
  return (BAKED[id] = k.bake());
}

// A fresh mesh group for a utensil (geometry and materials are shared).
export function makeUtensilMesh(id, shadows = false) {
  const g = new THREE.Group();
  for (const [geo, m] of utensilParts(id)) {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = shadows;
    g.add(mesh);
  }
  return g;
}
