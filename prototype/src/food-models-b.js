// Food models, part two: ice, jelly, soda, cheese, grapes, melon, pineapple, berries, and the pieces cut from them.
//
// (0.94) Everything is solid: a cut face is a real face, a hole in the cheese a real dish. Ice, jelly and the juice
// ball only look see-through: their shader follows the view into the food (see deep), so they hide what is behind
// them, sort like any other solid thing and cost no second pass.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geo, mat, once, SKIN, part } from './food-kit.js';
import { paintBy, ramp, rbox, juicy } from './look.js';

const TAU = Math.PI * 2, _c = new THREE.Color(), _d = new THREE.Color();
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const wob = (n) => Math.sin(n * 12.9898) * 0.5 + 0.5; // a fixed 0..1 for each number

// ---------------------------------------------------------------- shapes
// Many painted shapes as one.
function fuse(list) {
  return mergeGeometries(list.map((s) => {
    const g = s.index ? s.toNonIndexed() : s;
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(n)) g.deleteAttribute(n);
    return g;
  }));
}
function mesh(P, I, N = null) { // from corners, triangles (and normals)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  if (I) g.setIndex(I);
  if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); else g.computeVertexNormals();
  return g;
}
const flat = (g, color) => paintBy(g, (x, y, z, nx, ny, nz, c) => c.set(color));
// A thin leaf's other side.
function both(g) {
  const a = g.index ? g.toNonIndexed() : g, b = a.clone();
  for (const n of ['position', 'normal', 'color']) {
    const t = b.attributes[n]; if (!t) continue;
    for (let i = 0; i < t.count; i += 3) for (let k = 0; k < 3; k++) { const v = t.array[(i + 1) * 3 + k]; t.array[(i + 1) * 3 + k] = t.array[(i + 2) * 3 + k]; t.array[(i + 2) * 3 + k] = v; }
  }
  for (let i = 0; i < b.attributes.normal.array.length; i++) b.attributes.normal.array[i] *= -1;
  return mergeGeometries([a, b]);
}
// A leaf along +z from the origin: wide(u) half its width, rise(u) its height, fold: how much its sides lift.
function leaf(len, wide, rise, fold = 0.25, segs = 5) {
  const P = [], I = [];
  for (let i = 0; i <= segs; i++) { const u = i / segs, w = wide(u), y = rise(u); P.push(-w, y + w * fold, u * len, 0, y, u * len, w, y + w * fold, u * len); }
  for (let i = 0; i < segs; i++) { const a = i * 3, b = a + 3; I.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); }
  return mesh(P, I);
}
// A round rod along points, r(u) thick, closed at both ends.
function rod(pts, r, segs, sides = 6) {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), F = cv.computeFrenetFrames(segs, false), P = [], I = [], v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const c = cv.getPointAt(i / segs), R = r(i / segs);
    for (let k = 0; k < sides; k++) { const a = (k / sides) * TAU; v.copy(c).addScaledVector(F.normals[i], Math.cos(a) * R).addScaledVector(F.binormals[i], Math.sin(a) * R); P.push(v.x, v.y, v.z); }
  }
  for (let i = 0; i < segs; i++) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + (k + 1) % sides; I.push(a, b, a + sides, b, b + sides, a + sides); }
  const n = P.length / 3, A = cv.getPointAt(0), B = cv.getPointAt(1); P.push(A.x, A.y, A.z, B.x, B.y, B.z);
  for (let k = 0; k < sides; k++) { I.push(n, (k + 1) % sides, k, n + 1, segs * sides + k, segs * sides + (k + 1) % sides); }
  return mesh(P, I);
}
// An outline seen from above, its marked corners rounded by c: [x, z, normal x, normal z] going round.
function outline(pts, c) {
  const n = pts.length, out = [], N = (a, b) => { const x = b[1] - a[1], z = a[0] - b[0], l = Math.hypot(x, z); return [x / l, z / l]; };
  let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) pts = pts.slice().reverse();
  for (let i = 0; i < n; i++) {
    const A = pts[(i + n - 1) % n], p = pts[i], B = pts[(i + 1) % n], a = N(A, p), b = N(p, B), l = Math.hypot(a[0] + b[0], a[1] + b[1]), m = [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
    if (!p[2]) { out.push([p[0], p[1], ...m]); continue; }
    const to = (q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(0.45, c / L); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
    const q = to(A), r = to(B);
    out.push([...q, ...a], [(q[0] + r[0]) / 4 + p[0] / 2, (q[1] + r[1]) / 4 + p[1] / 2, ...m], [...r, ...b]);
  }
  return out;
}
// A flat face with round holes in it, in its own plane: [[u, v], ...] triangles.
function face(poly, holes, sides) {
  const s = new THREE.Shape(poly.map((p) => new THREE.Vector2(p[0], p[1])));
  for (const [x, y, r] of holes) s.holes.push(new THREE.Path(Array.from({ length: sides }, (_, i) => new THREE.Vector2(x + Math.cos((i / sides) * TAU) * r, y + Math.sin((i / sides) * TAU) * r))));
  const g = new THREE.ShapeGeometry(s).toNonIndexed(), p = g.attributes.position, T = [];
  for (let i = 0; i < p.count; i++) T.push([p.getX(i), p.getY(i)]);
  return T;
}
// The dish of a hole (x, y, r in the plane, z up out of it): a smooth hollow with a soft lip.
function dish([x, y, r], sides, deep = 0.62) {
  const P = [], N = [], I = [], R = [[1, 0, 0.45], [0.82, 0.62, 0.75], [0.45, 0.93, 0.35]];
  for (const [k, d, s] of R) for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU, l = Math.hypot(s, 0.75); P.push(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, -d * r * deep); N.push(-Math.cos(a) * s / l, -Math.sin(a) * s / l, 0.75 / l); }
  P.push(x, y, -r * deep); N.push(0, 0, 1);
  for (let j = 0; j < 2; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + (i + 1) % sides; I.push(a, b, a + sides, b, b + sides, a + sides); }
  for (let i = 0; i < sides; i++) I.push(2 * sides + i, 2 * sides + (i + 1) % sides, 3 * sides);
  return mesh(P, I, N);
}
// A slab h thick with that outline, its edges rounded by b. holes: { top, bottom: [[x, z, r]...], sides: the same for
// its long straight sides in turn ([along, up, r] from the side's middle), split: a wedge's faces are cut along these
// distances from its point, so colours can change there }. Gives [skin, dishes].
function slab(out, h, b, holes = {}, sides = 9) {
  const P = [], N = [], D = [], n = out.length, H = h / 2, tri = (p, q, r, a, c, d) => { P.push(...p, ...q, ...r); N.push(...a, ...c, ...d); };
  const inset = out.map(([x, z, nx, nz]) => [x - nx * b, z - nz * b]);
  for (const up of [1, -1]) {
    const hs = holes[up > 0 ? 'top' : 'bottom'] || [], T = [];
    if (holes.split) {
      const S = holes.split, tip = inset.filter((p) => Math.hypot(...p) < S[0]), rim = inset.filter((p) => Math.hypot(...p) >= S[0]), m = rim.length, e = Math.atan2(rim[0][1], rim[0][0]), f = Math.atan2(rim[m - 1][1], rim[m - 1][0]), s = f > e ? 1 : -1;
      const rows = S.map((d) => { const q = s > 0 ? Math.asin(b / d) : e - Math.asin(b / d) + Math.asin(b / Math.hypot(...rim[0])) , z = s > 0 ? f - Math.asin(b / d) + Math.asin(b / Math.hypot(...rim[m - 1])) : Math.asin(b / d); return rim.map((_, i) => { const t = q + (z - q) * i / (m - 1); return [Math.cos(t) * d, Math.sin(t) * d]; }); });
      T.push(...face([...tip, ...rows[0]], hs, sides));
      rows.push(rim);
      for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < m; i++) { const A = rows[j][i], B = rows[j][i + 1], C = rows[j + 1][i], D2 = rows[j + 1][i + 1]; if (s > 0) T.push(A, C, B, B, C, D2); else T.push(A, B, C, B, D2, C); }
    } else T.push(...face(inset, hs, sides));
    for (let i = 0; i < T.length; i += 3) { // (the plane is x, z: looking down flips it)
      const [p, q, r] = [T[i], T[i + 1], T[i + 2]].map((t) => [t[0], H * up, t[1]]), nn = [0, up, 0];
      if (up > 0) tri(p, r, q, nn, nn, nn); else tri(p, q, r, nn, nn, nn);
    }
    for (const o of hs) D.push(dish([o[0], -up * o[1], o[2]], sides).rotateX(-up * Math.PI / 2).translate(0, H * up, 0));
  }
  let long = 0;
  for (let i = 0; i < n; i++) {
    const [ax, az, anx, anz] = out[i], [bx, bz, bnx, bnz] = out[(i + 1) % n], A = inset[i], B = inset[(i + 1) % n], na = [anx, 0, anz], nb = [bnx, 0, bnz];
    for (const up of [1, -1]) {
      const y0 = H * up, y1 = (H - b) * up, u = [0, up, 0], q = [[A[0], y0, A[1]], [B[0], y0, B[1]], [bx, y1, bz], [ax, y1, az]];
      if (up > 0) { tri(q[0], q[1], q[2], u, u, nb); tri(q[0], q[2], q[3], u, nb, na); } else { tri(q[0], q[2], q[1], u, nb, u); tri(q[0], q[3], q[2], u, na, nb); }
    }
    const L = Math.hypot(bx - ax, bz - az), Y = H - b, hs = holes.sides && L > 0.15 ? holes.sides[long++] : null;
    if (!hs) { const q = [[ax, Y, az], [bx, Y, bz], [bx, -Y, bz], [ax, -Y, az]]; tri(q[0], q[1], q[2], na, nb, nb); tri(q[0], q[2], q[3], na, nb, na); continue; }
    // (the side's own plane: u along it, v up, w out of it)
    const U = [(bx - ax) / L, (bz - az) / L], mx = (ax + bx) / 2, mz = (az + bz) / 2, M = new THREE.Matrix4().makeBasis(new THREE.Vector3(-U[0], 0, -U[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(anx, 0, anz)).setPosition(mx, 0, mz), v = new THREE.Vector3();
    const T = face([[-L / 2, -Y], [L / 2, -Y], [L / 2, Y], [-L / 2, Y]], hs, sides).map((t) => { v.set(t[0], t[1], 0).applyMatrix4(M); return [v.x, v.y, v.z]; });
    for (let k = 0; k < T.length; k += 3) tri(T[k], T[k + 1], T[k + 2], na, na, na);
    for (const o of hs) D.push(dish(o, sides).applyMatrix4(M));
  }
  return [mesh(P, null, N), D];
}
// Cut a shape's triangles where f(x, y, z) crosses each level, then paint each piece by the band it lies in (so a
// colour can change on a crisp line without a texture): paint(f in the piece's middle, x, y, z, nx, ny, nz, colour).
function bands(g, f, levels, paint) {
  const s = g.index ? g.toNonIndexed() : g, p = s.attributes.position, n = s.attributes.normal; let T = [];
  for (let i = 0; i < p.count; i += 3) T.push([0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k), n.getX(i + k), n.getY(i + k), n.getZ(i + k)]));
  for (const L of levels) {
    const out = [];
    for (const t of T) {
      const h = t.map((v) => f(v[0], v[1], v[2]) - L);
      if (!h.some((x) => x > 1e-4) || !h.some((x) => x < -1e-4)) { out.push(t); continue; }
      const poly = [[], []];
      for (let k = 0; k < 3; k++) {
        const a = t[k], b = t[(k + 1) % 3], ha = h[k], hb = h[(k + 1) % 3];
        if (ha >= 0) poly[0].push(a); if (ha <= 0) poly[1].push(a);
        if ((ha > 0 && hb < 0) || (ha < 0 && hb > 0)) {
          let lo = 0, hi = 1, m; // (f may curve along the edge)
          for (let j = 0; j < 12; j++) { const u = (lo + hi) / 2; m = a.map((x, q) => x + (b[q] - x) * u); if ((f(m[0], m[1], m[2]) - L > 0) === (ha > 0)) lo = u; else hi = u; }
          poly[0].push(m); poly[1].push(m);
        }
      }
      for (const q of poly) for (let k = 1; k + 1 < q.length; k++) out.push([q[0], q[k], q[k + 1]]);
    }
    T = out;
  }
  const P = [], N = [], C = [];
  for (const t of T) {
    const m = f((t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3);
    for (const v of t) { _d.set('#ffffff'); paint(m, ...v, _d); P.push(v[0], v[1], v[2]); N.push(v[3], v[4], v[5]); C.push(_d.r, _d.g, _d.b); }
  }
  const r = mesh(P, null, N); r.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return r;
}
// Leave out triangles that lie wholly inside something else.
function without(g, inside) {
  const s = g.index ? g.toNonIndexed() : g, keep = [], p = s.attributes.position;
  for (let i = 0; i < p.count; i += 3) if (![0, 1, 2].every((k) => inside(p.getX(i + k), p.getY(i + k), p.getZ(i + k)))) keep.push(i, i + 1, i + 2);
  const out = new THREE.BufferGeometry();
  for (const n of Object.keys(s.attributes)) { const a = s.attributes[n], z = a.itemSize, A = new Float32Array(keep.length * z); keep.forEach((v, i) => { for (let c = 0; c < z; c++) A[i * z + c] = a.array[v * z + c]; }); out.setAttribute(n, new THREE.BufferAttribute(A, z)); }
  return out;
}

// ---------------------------------------------------------------- looking into it
// The food stays opaque; its colour is worked out along the line of sight inside it. shape: 'box' or 'ball', of half
// sizes `half`; the further the way through, the more of `tint` it takes on (dense: how fast). core: a cloudy white
// heart. bits: things caught inside, [x, y, z, r] (bubbles), or [x, y, z, r, colour] (solid, a grape or a berry).
// Low's matte shading leaves it out: the painted corners, tinted, stand in for it.
function deep(m, key, { shape = 'ball', half, tint, dense = 2, core = 0, edge = 0, bits = [], calm = 0 }) {
  const j = m.onBeforeCompile, jk = m.customProgramCacheKey, f = (n) => Number(n).toFixed(4), v3 = (a) => `vec3(${a.map(f).join(', ')})`, col = (h) => { _c.set(h); return v3([_c.r, _c.g, _c.b]); };
  m.onBeforeCompile = (sh) => {
    j.call(m, sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDeepP;\nvarying vec3 vDeepV;\nvarying vec3 vDeepN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  { mat4 dpM = modelViewMatrix;
  #ifdef USE_INSTANCING
    dpM = dpM * instanceMatrix;
  #endif
    vDeepP = transformed; vDeepN = objectNormal; vDeepV = inverse(mat3(dpM)) * mvPosition.xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDeepP;\nvarying vec3 vDeepV;\nvarying vec3 vDeepN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  #ifndef LAMBERT
  { vec3 dH = ${v3(half)}, dP = vDeepP, dR = refract(normalize(vDeepV), normalize(${calm ? `mix(normalize(vDeepN), normalize(vDeepP / (dH * dH)), ${f(calm)})` : 'vDeepN'}), 0.76);
    vec3 dC = diffuseColor.rgb;
    ${shape === 'box' ? `vec3 dT = (sign(dR) * dH - dP) / (dR + sign(dR) * 1e-4 + 1e-5); float dL = max(0.0, min(dT.x, min(dT.y, dT.z)));`
    : `vec3 dA = dP / dH, dB = dR / dH; float dq = dot(dB, dB), db = dot(dA, dB); float dL = max(0.0, (-db + sqrt(max(0.0, db * db - dq * (dot(dA, dA) - 1.0)))) / dq);`}
    float dK = 1.0 - exp(-dL * ${f(dense)});
    dC *= mix(vec3(1.0), ${col(tint)}, dK);
    ${core ? `{ float s = max(0.0, -dot(dP, dR)); float d = length(dP + dR * min(s, dL)) / ${f(core)}; dC = mix(dC, vec3(0.86, 0.94, 0.98), 0.55 * exp(-d * d)); }` : ''}
    ${edge ? `{ vec3 q = abs((dP + dR * dL) / dH); float e = q.x + q.y + q.z - max(q.x, max(q.y, q.z)) - min(q.x, min(q.y, q.z)); dC += vec3(0.75, 0.9, 1.0) * smoothstep(0.8, 1.0, e) * ${f(edge)}; }` : ''}
    ${bits.map(([x, y, z, r, c]) => `{ vec3 o = ${v3([x, y, z])} - dP; float s = dot(o, dR); float d = length(o - dR * s) / ${f(r)};
      if (s > 0.0 && s < dL + ${f(r)}) ${c ? `{ float k = sqrt(max(0.0, 1.0 - d * d)); dC = mix(dC, mix(${col(c)} * (0.4 + 0.75 * k), dC, 0.2 + 0.6 * (1.0 - exp(-s * ${f(dense)}))), smoothstep(1.0, 0.82, d)); }`
    : `{ dC = mix(dC, vec3(0.9, 0.97, 1.0), smoothstep(1.0, 0.8, d) * (0.16 + 0.44 * smoothstep(0.3, 0.9, d))); }`} }`).join('\n    ')}
    diffuseColor.rgb = dC; }
  #else
    diffuseColor.rgb *= mix(vec3(1.0), ${col(tint)}, 0.45);
  #endif`);
  };
  m.customProgramCacheKey = () => `${jk.call(m)}|deep-${key}`;
  return m;
}

// ---------------------------------------------------------------- pieces used more than once
function canLabel() { // the soda can's own paint: a cream wave that meets itself round the back, bubbles, the name three times (one is always in view)
  const c = document.createElement('canvas'), W = 512, H = 256;
  c.width = W; c.height = H;
  const x = c.getContext('2d'), wave = (y, a, p) => { x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 4) x.lineTo(i, y + Math.sin((i / W) * TAU * 2 + p) * a); x.lineTo(W, H); x.fill(); };
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f0303c'); g.addColorStop(0.55, '#d81a34'); g.addColorStop(1, '#a80f30');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#ffb52e'; wave(170, 17, 0.5);
  x.fillStyle = '#fff1da'; wave(186, 17, 0.75);
  x.fillStyle = '#d81a34'; wave(230, 9, 1.2);
  for (let i = 0; i < 26; i++) { // fizz rising
    const r = 2.5 + wob(i * 3.1) * 6; x.beginPath(); x.arc((i * 71.7) % W, 26 + wob(i * 7.7) * 134, r, 0, TAU);
    x.fillStyle = `rgba(255, 220, 200, ${0.16 + wob(i) * 0.16})`; x.fill();
  }
  x.font = '900 86px "Bagel Fat One", "Arial Black", sans-serif'; x.textAlign = 'center'; x.lineJoin = 'round';
  for (const u of [0, W / 3, W * 2 / 3, W]) { // (the first one crosses the seam)
    x.save(); x.translate(u, 122); x.rotate(-0.07); x.scale(Math.min(1, 150 / x.measureText('FIZZ').width), 1);
    x.lineWidth = 14; x.strokeStyle = '#8a0c28'; x.strokeText('FIZZ', 0, 5); x.fillStyle = '#fff6e6'; x.fillText('FIZZ', 0, 0); x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function melonRind() { // stripes from stalk to blossom end (up the picture), jagged, with pale veins between
  const c = document.createElement('canvas'), W = 512, H = 256;
  c.width = W; c.height = H;
  const x = c.getContext('2d'), n = 10;
  x.fillStyle = '#58b03c'; x.fillRect(0, 0, W, H);
  const stripe = (u, w, k, col) => {
    x.fillStyle = col; x.beginPath();
    for (const s of [1, -1]) for (let i = 0; i <= 64; i++) {
      const v = s > 0 ? i / 64 : 1 - i / 64, jag = Math.sin(v * 31 + k * 2.1 + s) * 0.3 + Math.sin(v * 67 + k * 5.3 - s) * 0.22 + Math.sin(v * 13 + k) * 0.25;
      x.lineTo(u + Math.sin(v * 9 + k * 1.7) * 5 + s * w * (1 + jag * 0.8), v * H);
    }
    x.fill();
  };
  for (let k = 0; k < n; k++) for (const o of [0, W, -W]) { const u = (k + 0.5) * W / n + o; stripe(u, 13.5, k, '#2f8a32'); stripe(u, 9.5, k, '#14602a'); }
  for (let k = 0; k < n; k++) for (const o of [0, W]) { const u = k * W / n + o; stripe(u, 1.6, k + 20, '#8ed058'); }
  for (const [v, h] of [[0, 14], [H, 10]]) { const g = x.createLinearGradient(0, v, 0, v ? v - h : h); g.addColorStop(0, '#b9b45a'); g.addColorStop(1, 'rgba(185,180,90,0)'); x.fillStyle = g; x.fillRect(0, v ? H - h : 0, W, h); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// One grape at the origin, dusty with bloom on top, deep and red below. near: other grapes (dark where they touch).
const GRAPE = ['#3a0f56', '#6a1f86', '#8c35a4'];
function grapeBall(r, w, h, at = [0, 0, 0], near = [], k = 0) {
  const g = new THREE.SphereGeometry(r, w, h).rotateZ(0.5 + k).rotateY(k * 2.4).translate(...at);
  return paintBy(g, (x, y, z, nx, ny, nz, c) => {
    ramp(GRAPE, 0.5 + 0.42 * ny + 0.15 * (wob(k + 3) - 0.5), c);
    c.lerp(_c.set('#b9a0dc'), 0.5 * smooth(0.35, 0.95, ny * 0.8 + nx * 0.35)); // the bloom
    c.lerp(_c.set('#a3245e'), 0.35 * smooth(0.2, 0.9, -ny) * wob(k * 1.7));
    let d = 9; for (const o of near) if (o !== at) d = Math.min(d, Math.hypot(x - o[0], y - o[1], z - o[2]) - r);
    if (near.length) c.lerp(_c.set(wob(k * 7.3) > 0.5 ? '#a02a78' : '#5a32a8'), 0.28 * wob(k * 3.9)); // (no two quite alike)
    c.multiplyScalar(0.42 + 0.58 * smooth(0, 0.09, d));
  });
}
// One blueberry at the origin: a five-pointed crown round a dark dimple, powdery blue bloom.
function berryBall(r, k = 0, near = [], at = [0, 0, 0], rows = 7) {
  const seg = 10, P = [], I = [], th = [[0.2, 0.8], [0.4, 0.9], [0.52, 1], [0.75, 1]];
  for (let i = 1; i < rows - 2; i++) th.push([0.75 + (Math.PI - 0.75) * (i / (rows - 2)), 1]);
  th.forEach(([t, m], j) => { for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU, up = j === 1 ? (i % 2 ? 0.99 : 1.2) : m, tt = j === 1 && !(i % 2) ? t + 0.09 : t; P.push(Math.sin(tt) * Math.cos(a) * r * up, Math.cos(tt) * r * up, Math.sin(tt) * Math.sin(a) * r * up); } });
  const R = th.length, top = P.length / 3; P.push(0, r * 0.76, 0, 0, -r, 0);
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg; I.push(a, b, a + seg, b, b + seg, a + seg); }
  for (let i = 0; i < seg; i++) I.push(top, (i + 1) % seg, i, top + 1, (R - 1) * seg + i, (R - 1) * seg + (i + 1) % seg);
  const g = mesh(P, I), J = (i) => (i < R * seg ? Math.floor(i / seg) : i === top ? -1 : R);
  let n = 0;
  paintBy(g, (x, y, z, nx, ny, nz, c) => {
    const j = J(n++);
    if (j < 1) { c.set(j < 0 ? '#20204a' : '#0f1030'); return; }
    ramp(['#1f2a78', '#3348a8', '#4a68c8'], 0.5 + 0.5 * y / r, c);
    if (j === 1) c.set('#7f96dc'); else c.lerp(_c.set('#9db4ee'), 0.42 * smooth(0.1, 0.9, y / r + 0.3 * x / r));
  });
  g.rotateZ(0.55 * (wob(k + 1) - 0.5) * 2).rotateX(0.7 * (wob(k * 2.3 + 5) - 0.35)).translate(...at);
  const p = g.attributes.position, col = g.attributes.color;
  for (let i = 0; i < p.count; i++) { let d = 9; for (const o of near) if (o !== at) d = Math.min(d, Math.hypot(p.getX(i) - o[0], p.getY(i) - o[1], p.getZ(i) - o[2]) - r); const s = 0.45 + 0.55 * smooth(0, 0.1, d); col.setXYZ(i, col.getX(i) * s, col.getY(i) * s, col.getZ(i) * s); }
  return g;
}
const inBalls = (list, r, me) => (x, y, z) => list.some((o) => o !== me && Math.hypot(x - o[0], y - o[1], z - o[2]) < r);
// An ice cube with worn corners: pale faces, white frosty edges. (The frost also shows on Low, which has no shader.)
function iceCube(s, seg) {
  const g = rbox(s, s, s, s * 0.2, seg), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * (1 + 0.1 * y) + 0.02 * Math.sin(y * 9), y * (1 - 0.06 * x + 0.05 * z), z * (1 - 0.07 * y)); }
  return paintBy(g, (x, y, z, nx, ny, nz, c) => {
    const e = 1 - Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz)); // 0 on a face, more round an edge
    c.set('#8fcdf2').lerp(_c.set('#eefaff'), smooth(0.02, 0.3, e));
  });
}
// A hole in the cheese: deeper gold the further down.
const cheeseDish = (g) => { const n = g.attributes.position.count, s = (n - 1) / 3; let i = 0; return paintBy(g, (x, y, z, nx, ny, nz, c) => ramp(['#f2bc2a', '#dc9a18', '#c48012'], Math.floor(i++ / s) / 3, c)); };

export const FOODS_B = {
  ice() { // solid, pale blue, frosty at the edges; a cloudy heart and a few bubbles to look in at
    return new THREE.Mesh(once(geo, 'ice', () => iceCube(0.64, 2)), once(mat, 'ice', () => deep(juicy(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03 }), { glow: 0.35, rim: 0.7 }), 'ice', {
      shape: 'box', half: [0.32, 0.32, 0.32], tint: '#5fb2ea', dense: 2.6, core: 0.15, edge: 0.3,
      bits: [[0.12, 0.1, 0.05, 0.035], [-0.15, -0.04, 0.12, 0.028], [0.02, 0.17, -0.14, 0.024], [-0.08, 0.14, 0.14, 0.018], [0.16, -0.14, 0.1, 0.022], [-0.02, -0.17, -0.1, 0.03]],
    })));
  },
  soda() {
    const g = new THREE.Group(), S = 22;
    const label = once(mat, 'can', () => juicy(new THREE.MeshPhysicalMaterial({ map: canLabel(), metalness: 0.25, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12 }), { glow: 0.15, rim: 0.35 }));
    g.add(new THREE.Mesh(once(geo, 'can', () => {
      const L = new THREE.LatheGeometry([[0.236, -0.335], [0.26, -0.3], [0.26, 0.25], [0.247, 0.295], [0.224, 0.338]].map((p) => new THREE.Vector2(...p)), S), p = L.attributes.position, u = L.attributes.uv;
      for (let i = 0; i < p.count; i++) u.setY(i, (p.getY(i) + 0.335) / 0.673);
      return L;
    }), label));
    g.add(part(once(geo, 'canMetal', () => {
      const lathe = (pts) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), S), M = [];
      M.push(paintBy(lathe([[0.224, 0.338], [0.214, 0.36], [0.226, 0.385], [0.213, 0.41], [0.2, 0.395], [0.188, 0.362], [0.172, 0.378], [0, 0.38]]), (x, y, z, nx, ny, nz, c) => c.set(y > 0.39 ? '#f4f6fa' : y < 0.37 ? '#8c98a8' : '#ccd4de')));
      M.push(paintBy(lathe([[0, -0.345], [0.14, -0.352], [0.185, -0.39], [0.2, -0.385], [0.236, -0.335]]), (x, y, z, nx, ny, nz, c) => c.set(y < -0.37 ? '#e8edf4' : '#a2acba')));
      const oval = (rx, rz, n, cx) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return [cx + Math.cos(a) * rx, Math.sin(a) * rz]; });
      const [lip] = slab(outline(oval(0.06, 0.05, 9, 0.095), 0), 0.006, 0.003); M.push(flat(lip.translate(0, 0.381, 0), '#5c6878')); // where it opens
      const [tab, eye] = slab(outline(oval(0.1, 0.056, 12, 0), 0), 0.018, 0.006, { top: [[-0.045, 0, 0.03]] }, 7); // the pull tab
      const T = [flat(tab, '#f6f8fc'), ...eye.map((e) => flat(e, '#4a5462'))]; for (const t of T) M.push(t.rotateZ(-0.09).translate(-0.028, 0.4, 0));
      M.push(flat(new THREE.CylinderGeometry(0.014, 0.018, 0.012, 7).translate(0.012, 0.409, 0), '#c0c8d4'));
      return fuse(M);
    }), 'metal'));
    return g;
  },
  cheese() { // a wheel in amber wax: a rounded raised rim, and real holes in both faces and its side
    return part(once(geo, 'cheese', () => {
      const N = 28, H = 0.212, M = [], ring = Array.from({ length: N }, (_, i) => { const a = (i / N) * TAU; return [Math.cos(a) * 0.668, Math.sin(a) * 0.668]; });
      const wax = (g) => paintBy(g, (x, y, z, nx, ny, nz, c) => { ramp(['#d08410', '#f2a81c', '#ffc93e'], 0.5 + y * 2, c); if (Math.hypot(x, z) < 0.67) c.set('#e0a024'); });
      const lathe = (pts) => M.push(wax(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), N)));
      lathe([[0.75, 0.165], [0.728, 0.222], [0.69, 0.23], [0.668, H]]); lathe([[0.668, -H], [0.69, -0.23], [0.728, -0.222], [0.75, -0.165]]);
      // the side: holes in it too, so it reads as cheese from the edge (in the hand, rolling). One each in five patches
      // of four facets, bent round with the wheel; plain facets between
      const P = [], n = [], R = 0.75, E = TAU * R / N, B = 0.165, bend = (x, y, z = 0) => [Math.sin(x / R) * (R + z), y, Math.cos(x / R) * (R + z)];
      const add = (T) => { for (const [x, y] of T) { P.push(...bend(x, y)); n.push(Math.sin(x / R), 0, Math.cos(x / R)); } };
      const spots = { 2: [0.02, 0.02, 0.105], 8: [0.05, -0.05, 0.075], 13: [-0.03, 0.03, 0.11], 19: [0.04, -0.03, 0.09], 24: [-0.04, 0.05, 0.07] };
      for (let i = 0; i < N; i++) {
        const q = spots[i], x = i * E; if (!q) { add([[x, -B], [x + E, -B], [x + E, B], [x, -B], [x + E, B], [x, B]]); continue; }
        const X = [0, 1, 2, 3, 4].map((k) => x + k * E), h = [X[2] + q[0], q[1], q[2]];
        add(face([...X.map((u) => [u, -B]), ...X.slice().reverse().map((u) => [u, B])], [h], 8));
        const d = cheeseDish(dish(h, 8, 0.7)), p = d.attributes.position, m = d.attributes.normal;
        for (let k = 0; k < p.count; k++) { const u = p.getX(k) / R, a = m.getX(k), c = m.getZ(k); p.setXYZ(k, ...bend(p.getX(k), p.getY(k), p.getZ(k))); m.setXYZ(k, a * Math.cos(u) + c * Math.sin(u), m.getY(k), c * Math.cos(u) - a * Math.sin(u)); }
        M.push(d); i += 3;
      }
      M.push(wax(mesh(P, null, n)));
      const holes = { 1: [[0.3, 0.24, 0.155], [-0.2, 0.38, 0.115], [-0.36, -0.1, 0.17], [0.1, -0.37, 0.145], [0.02, 0.05, 0.08]], '-1': [[-0.28, 0.26, 0.16], [0.22, 0.38, 0.11], [0.38, -0.1, 0.155], [-0.12, -0.36, 0.145], [0.04, 0.06, 0.075]] };
      for (const up of [1, -1]) {
        const T = face(ring, holes[up], 9), P = [], n = [];
        for (let i = 0; i < T.length; i += 3) for (const k of up > 0 ? [0, 2, 1] : [0, 1, 2]) { P.push(T[i + k][0], H * up, T[i + k][1]); n.push(0, up, 0); }
        M.push(flat(mesh(P, null, n), '#ffe86a'));
        for (const o of holes[up]) M.push(cheeseDish(dish([o[0], -up * o[1], o[2]], 9)).rotateX(-up * Math.PI / 2).translate(0, H * up, 0));
      }
      return fuse(M);
    }), 'wax');
  },
  cheesechunk() { // a wedge of it
    return part(once(geo, 'cheeseChunk', () => {
      const R = 0.42, a = Math.PI * 0.45, pts = [[0, 0, 1]]; for (let i = 0; i <= 6; i++) pts.push([Math.cos((i / 6) * a) * R, Math.sin((i / 6) * a) * R, i === 0 || i === 6]);
      const [body, D] = slab(outline(pts, 0.022), 0.3, 0.022, { split: [R - 0.038], top: [[0.2, 0.09, 0.05], [0.14, 0.23, 0.055], [0.29, 0.2, 0.038]], bottom: [[0.2, 0.2, 0.06]], sides: [[[0.08, 0.03, 0.062], [-0.08, -0.06, 0.04]], [[0.05, -0.04, 0.058], [-0.09, 0.05, 0.045]]] }, 8);
      const wax = (x, y, z) => Math.hypot(x, z);
      const m = fuse([bands(body, wax, [R - 0.038], (f, x, y, z, nx, ny, nz, c) => { if (f > R - 0.038) ramp(['#d08410', '#f2a81c', '#ffc93e'], 0.5 + y * 2.6, c); else c.set('#ffe96e').lerp(_c.set('#fbd23c'), smooth(0.1, -0.15, y)); }), ...D.map(cheeseDish)]);
      return m.translate(-0.2, 0, -0.17);
    }), 'wax');
  },
  grapes() {
    const g = new THREE.Group(), r = 0.158;
    const at = []; // rows of them, tapering
    for (const [y, n] of [[0.3, 3], [0.15, 5], [-0.02, 4], [-0.18, 3], [-0.33, 2], [-0.46, 1]]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + y * 5, q = n > 1 ? 0.075 + n * 0.031 : 0.01; at.push([Math.cos(a) * q, y + 0.03 * Math.sin(i * 2.6 + y * 9), Math.sin(a) * q]); }
    g.add(part(once(geo, 'grapes', () => fuse(at.map((p, i) => without(grapeBall(r, 10, 7, p, at, i * 0.37), inBalls(at, r * 1.0, p))))), 'wet'));
    g.add(part(once(geo, 'grapeStem', () => {
      const st = paintBy(rod([[0, 0.28, 0], [0.01, 0.46, 0.01], [0.05, 0.57, 0], [0.12, 0.63, -0.02]], (u) => 0.03 - 0.012 * u + 0.012 * smooth(0.8, 1, u), 5, 6), (x, y, z, nx, ny, nz, c) => ramp(['#6f7a2a', '#7a5626', '#5a3a1c'], (y - 0.3) / 0.3, c));
      const lf = leaf(0.5, (u) => 0.24 * Math.sin(Math.PI * Math.min(1, u * 0.84 + 0.12)) * (0.74 + 0.26 * Math.cos(u * 14)), (u) => 0.06 * Math.sin(u * 2.4) - 0.34 * u * u, 0.1, 8);
      paintBy(lf, (x, y, z, nx, ny, nz, c) => ramp(['#86b83c', '#4c9a34', '#2c7a30'], Math.min(1, Math.abs(x) / 0.07), c));
      return fuse([st, both(lf.rotateY(0.5).translate(0.01, 0.47, 0.0))]);
    }), 'crust'));
    return g;
  },
  grape() { return part(once(geo, 'grape', () => grapeBall(0.16, 12, 8)), 'wet'); },
  watermelon() {
    return new THREE.Mesh(once(geo, 'melon', () => {
      const b = new THREE.SphereGeometry(0.8, 30, 18), p = b.attributes.position; // stalk end up, then laid along z
      for (let i = 0; i < p.count; i++) { const y = p.getY(i), r = Math.hypot(p.getX(i), p.getZ(i)), k = 1 + 0.012 * Math.cos(Math.atan2(p.getZ(i), p.getX(i)) * 10) * Math.min(1, r / 0.3); p.setXYZ(i, p.getX(i) * k, y * 1.12 - Math.sign(y) * 0.05 * Math.exp(-((r / 0.12) ** 2)), p.getZ(i) * 0.88 * k); }
      b.computeVertexNormals();
      { const n = b.attributes.normal, w = 31; for (let j = 0; j <= 18; j++) { const a = j * w, e = a + 30; const v = new THREE.Vector3(n.getX(a) + n.getX(e), n.getY(a) + n.getY(e), n.getZ(a) + n.getZ(e)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(e, v.x, v.y, v.z); } } // (no crease at the seam)
      const st = rod([[0, 0.82, 0], [0.01, 0.9, 0], [0.05, 0.96, 0.02], [0.12, 0.97, 0.04]], (u) => 0.042 - 0.02 * u, 4, 6);
      st.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(st.attributes.position.count * 2).map((_, i) => (i % 2 ? 0.997 : 0.05)), 2));
      const m = mergeGeometries([b.toNonIndexed(), st.toNonIndexed()]);
      return m.rotateX(-Math.PI / 2);
    }), once(mat, 'melon', () => juicy(new THREE.MeshPhysicalMaterial({ map: melonRind(), roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12 }), { glow: 0.35, rim: 0.4 })));
  },
  melonchunk() { // a slice: green rind, a pale line, red flesh, seeds on every cut face
    return part(once(geo, 'chunk', () => {
      const R = 0.45, a = Math.PI * 0.7, pts = [[0, 0, 1]], H = 0.11; for (let i = 0; i <= 10; i++) pts.push([Math.cos((i / 10) * a) * R, Math.sin((i / 10) * a) * R, i === 0 || i === 10]);
      const [body] = slab(outline(pts, 0.022), H * 2, 0.022, { split: [0.36, 0.385, 0.412] }), rad = (x, y, z) => Math.hypot(x, z);
      const M = [bands(body, rad, [0.36, 0.385, 0.412], (f, x, y, z, nx, ny, nz, c) => {
        const r = Math.hypot(x, z);
        if (f > 0.412) c.set(ny * ny < 0.6 && Math.cos(Math.atan2(z, x) * 14.28) > 0 ? '#125424' : '#48a63c');
        else if (f > 0.385) c.set('#dff0a8'); else if (f > 0.36) c.set('#ffb8a4').lerp(_c.set('#f4f2c4'), smooth(0.36, 0.385, r));
        else ramp(['#d8142a', '#f02a38', '#ff5258'], r / 0.36, c);
      })];
      const seed = (m) => { // a teardrop, a little proud of the face
        const P = [0, 0, 0.016], I = []; for (let i = 0; i < 7; i++) { const t = (i / 7) * TAU, w = 0.021 * (1 - 0.35 * Math.cos(t)); P.push(Math.sin(t) * w, Math.cos(t) * 0.036, -0.002); I.push(0, 1 + (i + 1) % 7, 1 + i); }
        const s = mesh(P, I), C = s.attributes.normal; s.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: C.count }, (_, i) => (i ? [0.012, 0.006, 0.008] : [0.09, 0.05, 0.045])).flat(), 3));
        return s.applyMatrix4(m);
      };
      const m4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
      const put = (x, y, z, n, up) => { Z.set(...n); Y.set(...up).normalize(); X.crossVectors(Y, Z); M.push(seed(m4.makeBasis(X, Y, Z).setPosition(x, y, z))); };
      for (const s of [1, -1]) for (const [r, u] of [[0.29, 0.14], [0.3, 0.38], [0.28, 0.62], [0.3, 0.87], [0.18, 0.28], [0.17, 0.72]]) { const t = u * a, x = Math.cos(t), z = Math.sin(t); put(x * r, H * s, z * r, [0, s, 0], [-x, 0, -z]); }
      for (const r of [0.14, 0.24, 0.32]) { const y = r === 0.24 ? -0.035 : 0.03; put(r, y, 0, [0, 0, -1], [-1, 0, 0]); put(Math.cos(a) * r, -y, Math.sin(a) * r, [-Math.sin(a), 0, Math.cos(a)], [-Math.cos(a), 0, -Math.sin(a)]); }
      return fuse(M).translate(-0.1, 0, -0.2);
    }), 'flesh');
  },
  pinechunk() { // a piece of a pineapple ring: darker fibres running out from the core, a strip of brown rind left on
    return part(once(geo, 'pineChunk', () => {
      const a = 1.25, e = 0.09, w = 0.024, P = [], N = [], C = [], A = new THREE.Vector3(), B = new THREE.Vector3(), M = new THREE.Vector3();
      const ring = [[0.22, -0.12, 0, -1], [0.45, -0.12, 0, -1], [0.468, -0.12, 0, -1], [0.5, -0.088, 1, 0], [0.5, 0.088, 1, 0], [0.468, 0.12, 0, 1], [0.45, 0.12, 0, 1], [0.22, 0.12, 0, 1], [0.19, 0.09, -1, 0], [0.19, -0.09, -1, 0]]; // [how far out, up, and which way it faces]: 1 to 6 is rind
      const turn = (r, y, t, nr, ny, nt) => [r * Math.cos(t), y, r * Math.sin(t), nr * Math.cos(t) - nt * Math.sin(t), ny, nr * Math.sin(t) + nt * Math.cos(t), r];
      const at = (i, t) => { const [r, y, nr, ny] = ring[i]; return turn(r === 0.5 ? 0.5 - 0.02 * Math.cos(t * 10) ** 2 : r, y, t, nr, ny, 0); };
      const cut = (i, s) => { const [r, y] = ring[i]; return turn(0.345 + (r - 0.345) * 0.86 + (r === 0.45 ? 0.0147 : 0), y * 0.78, s > 0 ? a : 0, 0, 0, s); }; // (a cut end, its edges rounded)
      const tri = (p, q, r, paint) => {
        A.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).cross(B.set(r[0] - p[0], r[1] - p[1], r[2] - p[2])); M.set(p[3] + q[3] + r[3], p[4] + q[4] + r[4], p[5] + q[5] + r[5]);
        for (const v of A.dot(M) < 0 ? [p, r, q] : [p, q, r]) { P.push(v[0], v[1], v[2]); N.push(v[3], v[4], v[5]); paint(v, _d); C.push(_d.r, _d.g, _d.b); }
      };
      const quad = (p, q, r, s, paint) => { tri(p, q, r, paint); tri(p, r, s, paint); };
      const rind = (v, c) => ramp(['#6e4416', '#a8691c', '#a88430'], 0.5 + v[1] * 3.6, c), flesh = (v, c) => ramp(['#fff2a4', '#ffe545', '#fac81e'], (v[6] - 0.17) / 0.34, c), fibre = (v, c) => flesh(v, c).lerp(_c.set('#e08e10'), 0.5);
      const T = [e, ...[0.2, 0.41, 0.61, 0.81].flatMap((k) => [k * a - w, k * a + w]), a - e];
      for (let k = 0; k < 10; k++) {
        const j = (k + 1) % 10, skin = k > 0 && k < 6;
        for (let i = 0; i + 1 < T.length; i++) quad(at(k, T[i]), at(j, T[i]), at(j, T[i + 1]), at(k, T[i + 1]), skin ? rind : i % 2 ? fibre : flesh);
        for (const s of [-1, 1]) { const t = s > 0 ? a - e : e; quad(at(k, t), at(j, t), cut(j, s), cut(k, s), skin ? rind : flesh); }
      }
      for (const s of [-1, 1]) for (const [F, paint] of [[[1, 2, 3, 4, 5, 6], rind], [[6, 7, 8, 9, 0, 1], flesh]]) for (let k = 1; k < 5; k++) tri(cut(F[0], s), cut(F[k], s), cut(F[k + 1], s), paint);
      const g = mesh(P, null, N); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      return g.translate(-0.27, 0, -0.2);
    }), 'flesh');
  },
  pineapple() { // rows of plump diamond eyes winding round it, each with a dry brown point; a crown of curved leaves
    const g = new THREE.Group();
    g.add(part(once(geo, 'pine', () => {
      const cols = 10, K = 10, L = [], rad = (y) => 0.385 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y) / 0.535, 2.5)), 0.46);
      const at = (k, i, lift) => { // row k (0..K), column i: on the skin, raised by lift
        const y = -0.5 + (Math.min(K, Math.max(0, k)) / K) * 1.0, a = (i / cols) * TAU + 0.05 * k, r = rad(y), e = 0.02, ny = -(rad(y + e) - rad(y - e)) / (2 * e), l = Math.hypot(1, ny);
        return [Math.cos(a) * (r + lift / l), y + (lift * ny) / l, Math.sin(a) * (r + lift / l)];
      };
      for (let k = -1; k < K; k++) for (let c = 0; c < cols; c++) { // an eye from row k to k + 2 (half of one at each end)
        const i = c + (((k + 2) % 2) ? 0.5 : 0), m = k + 1, o = [[k, i], [m, i + 0.5], [k + 2, i], [m, i - 0.5]], t = clamp01(k / (K - 2)), P = [], I = [], end = k < 0 || k > K - 2;
        for (const [a, b] of o) P.push(...at(a, b, 0));
        if (end) { P.push(...at(k < 0 ? m + 0.4 : m - 0.4, i, 0.022)); for (let q = 0; q < 4; q++) I.push(q, 4, (q + 1) % 4); } else {
          for (const [a, b] of o) P.push(...at(m + (a - m) * 0.66, i + (b - i) * 0.66, 0.027));
          P.push(...at(m + 0.12, i, 0.052));
          for (let q = 0; q < 4; q++) { const w = (q + 1) % 4; I.push(q, q + 4, w, w, q + 4, w + 4, q + 4, 8, w + 4); }
        }
        let n = 0;
        L.push(paintBy(mesh(P, I), (x, y, z, nx, ny, nz, col) => { const j = n++; if (j < 4) col.set('#8a4a10').lerp(_c.set('#5f7a1e'), t * 0.7); else { ramp(['#ffb01e', '#ffc42e', '#dcc03c'], t, col); if (j === 8) col.set('#9a5210'); else if (j === 4) col.lerp(_c.set('#e07a12'), 0.45); } }));
      }
      L.push(flat(new THREE.CircleGeometry(rad(-0.5) + 0.012, 20).rotateX(Math.PI / 2).translate(0, -0.499, 0), '#a8752a'));
      L.push(flat(new THREE.CircleGeometry(rad(0.5) + 0.012, 20).rotateX(-Math.PI / 2).translate(0, 0.499, 0), '#4f7a2a'));
      return fuse(L);
    }), 'wax'));
    g.add(part(once(geo, 'pineleaf', () => {
      const L = [];
      for (const [n, tilt, len, r, turn, bend] of [[7, 0.95, 0.3, 0.09, 0, 0.55], [6, 0.55, 0.42, 0.06, 0.4, 0.5], [4, 0.2, 0.5, 0.03, 0.9, 0.3]]) for (let i = 0; i < n; i++) {
        const l = leaf(len, (u) => 0.052 * (0.7 + 0.6 * u * (1 - u) * 2) * (1 - u * u * u) + 0.002, (u) => -bend * len * u * u, 0.45, 4);
        paintBy(l, (x, y, z, nx, ny, nz, c) => ramp(['#8cbc4a', '#3f9a3a', '#2f8a4a', '#79c25a'], z / len, c));
        L.push(l.rotateX(-(Math.PI / 2 - tilt)).translate(0, 0, r).rotateY((i / n) * TAU + turn).translate(0, 0.47, 0));
      }
      return fuse(L);
    }), 'leaf'));
    return g;
  },
  blueberry() { // a handful of blueberries, two leaves
    return part(once(geo, 'berries', () => {
      const at = [[0, -0.02, 0], [0.29, 0, 0.07], [-0.27, 0.02, 0.12], [0.03, 0.0, 0.3], [0.09, 0.25, 0.1], [-0.14, 0.02, -0.25], [0.18, 0.03, -0.24], [-0.14, 0.25, -0.06]], r = 0.168;
      const L = at.map((p, i) => without(berryBall(r, i * 1.9, at, p), inBalls(at, r, p)));
      for (const [a, y, s] of [[-0.61, 0.37, 1], [2.53, 0.35, 0.85]]) { // (from between the top two)
        const l = leaf(0.46 * s, (u) => 0.1 * s * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(u, 1.25) * 0.97 + 0.02)), 0.7), (u) => 0.14 * Math.sin(u * 2.2) - 0.24 * u * u, 0.14, 7);
        paintBy(l, (x, yy, z, nx, ny, nz, c) => ramp(['#7fb440', '#45963a', '#2c7a34'], Math.min(1, Math.abs(x) / 0.06), c));
        L.push(both(l.rotateY(a).translate(0, y, 0)));
      }
      return fuse(L);
    }), 'wax');
  },
  berry() { return part(once(geo, 'berry', () => berryBall(0.135, 0.8)), 'wax'); }, // one blueberry in flight
  icestorm() { // a snowball bristling with ice cubes and shards
    return part(once(geo, 'storm', () => {
      const L = [], ball = new THREE.IcosahedronGeometry(0.52, 2), p = ball.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 1 + 0.07 * Math.sin(p.getX(i) * 11 + 1) * Math.sin(p.getY(i) * 9 + 2) * Math.sin(p.getZ(i) * 10); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
      L.push(paintBy(ball, (x, y, z, nx, ny, nz, c) => ramp(['#6cb6e6', '#bfe6fa', '#eefaff'], 0.5 + 0.9 * y, c)));
      const v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4();
      for (let i = 0; i < 18; i++) { // spread evenly over the ball
        const y = 1 - (2 * i + 1) / 18, r = Math.sqrt(1 - y * y), a = i * 2.39996; v.set(Math.cos(a) * r, y, Math.sin(a) * r);
        if (i % 2) { L.push(iceCube(0.42 + 0.1 * wob(i), 1).applyMatrix4(M.compose(v.multiplyScalar(0.52), q.setFromEuler(e.set(i * 1.3, i * 0.7, i * 2.1)), one))); continue; }
        const s = paintBy(new THREE.ConeGeometry(0.12, 0.4, 5, 1, true), (x, yy, z, nx, ny, nz, c) => ramp(['#6cc0f0', '#e8f8ff'], yy * 2 + 0.4, c));
        L.push(s.applyMatrix4(M.compose(v.multiplyScalar(0.68), q.setFromUnitVectors(up, v.clone().normalize()), one)));
      }
      return fuse(L);
    }), 'wet');
  },
  juiceball() { // a wobbling ball of grape juice: grapes and bubbles deep inside, a few poking out
    const g = new THREE.Group();
    g.add(new THREE.Mesh(once(geo, 'juiceball', () => {
      const b = new THREE.IcosahedronGeometry(0.8, 7), p = b.attributes.position, v = new THREE.Vector3(), n = new THREE.Vector3();
      const R = (d) => 0.8 * (1 + 0.035 * Math.sin(d.x * 4 + 1) * Math.sin(d.y * 5) + 0.03 * Math.sin(d.z * 6 + d.y * 3)), T = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); T[0].set(-v.z, 0.01, v.x).normalize(); T[1].crossVectors(v, T[0]); const r = R(v); n.copy(v); for (let k = 0; k < 2; k++) { T[2].copy(v).addScaledVector(T[k], 0.02).normalize(); n.addScaledVector(T[k], -(R(T[2]) - r) / 0.016); } n.normalize(); p.setXYZ(i, v.x * r, v.y * r, v.z * r); b.attributes.normal.setXYZ(i, n.x, n.y, n.z); }
      return paintBy(b, (x, y, z, nx, ny, nz, c) => ramp(['#8a1f9a', '#b040c8', '#d470e0'], 0.5 + y * 0.6, c));
    }), once(mat, 'juice', () => deep(juicy(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 }), { glow: 0.6, rim: 0.6 }), 'juice', {
      half: [0.8, 0.8, 0.8], tint: '#7a2aa0', dense: 1.1, calm: 0.6,
      bits: [[0.1, 0.15, 0.2, 0.17, '#5c1484'], [-0.32, -0.12, 0.1, 0.16, '#741a90'], [0.3, -0.28, -0.1, 0.16, '#5c1484'], [-0.1, 0.35, -0.25, 0.15, '#741a90'], [0.36, 0.3, 0.36, 0.05], [-0.4, 0.22, 0.36, 0.07], [-0.12, -0.42, 0.36, 0.045], [0.46, 0.02, -0.4, 0.06], [-0.3, -0.35, -0.4, 0.05]],
    }))));
    g.add(part(once(geo, 'juiceGrapes', () => fuse([[0.56, 0.45, 0.24], [-0.52, 0.36, 0.42], [0.1, -0.62, 0.5], [-0.3, -0.42, -0.62], [0.46, 0.1, -0.62]].map((p, i) => grapeBall(0.17, 10, 7, p, [], i)))), 'wet'));
    return g;
  },
  jelly() { // a fluted pudding out of its mould: a spreading foot, a waist, a smaller top with a dimple; bubbles caught in it
    return new THREE.Mesh(once(geo, 'jelly', () => {
      const F = 10, S = F * 4, prof = [[0, 0.292, 0], [0.075, 0.288, 0], [0.11, 0.318, 0.1], [0.155, 0.322, 0.5], [0.186, 0.29, 0.9], [0.2, 0.2, 1], [0.225, 0.155, 1], [0.275, 0.13, 1], [0.305, 0.06, 1], [0.325, -0.08, 1], [0.35, -0.21, 1], [0.385, -0.275, 0.6], [0.37, -0.31, 0.3], [0, -0.31, 0]];
      const flute = (a) => Math.pow(Math.abs(Math.cos(a * F / 2)), 0.65), P = [], I = [];
      for (const [r, y, k] of prof) for (let i = 0; i < S; i++) { const a = (i / S) * TAU, d = r * (1 + k * 0.1 * (flute(a) * 2 - 1.2)); P.push(Math.cos(a) * d, y, Math.sin(a) * d); }
      for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + (i + 1) % S; if (j) I.push(a, b, a + S); if (j < prof.length - 2) I.push(b, b + S, a + S); }
      return paintBy(mesh(P, I), (x, y, z, nx, ny, nz, c) => {
        ramp(['#9cea4c', '#58cc3c', '#6cd844', '#b4f268'], 0.5 + y * 1.65, c); if (y < 0.29 && y > -0.3) c.multiplyScalar(0.72 + 0.33 * flute(Math.atan2(z, x)));
      });
    }), once(mat, 'jelly', () => deep(juicy(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.04 }), { glow: 0.9, rim: 0.7 }), 'jelly', {
      half: [0.42, 0.36, 0.42], tint: '#1c9c46', dense: 2.2, calm: 0.6, core: 0,
      bits: [[0.2, 0.0, -0.05, 0.026], [-0.1, 0.06, 0.12, 0.034], [-0.2, -0.05, -0.12, 0.028], [0.05, -0.17, 0.2, 0.038], [0.02, 0.2, 0.03, 0.022], [0.09, -0.02, 0.14, 0.018], [-0.02, 0.0, -0.18, 0.03]],
    })));
  },
};
