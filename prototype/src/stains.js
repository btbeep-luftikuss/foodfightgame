// Food stains on every surface (0.19): splats are decals cut out of the real scenery triangles, so
// they wrap over counter edges, run up walls, curl around the giant fruit, cans and chair legs, and
// land on anything static (floor, walls, counters, props, giant food, fallen chairs).
//
// How it works:
// - At start-up every static scenery triangle (about 60k) goes into a grid on the floor plan.
// - A splat finds the nearest surface to where it landed and takes that surface's normal. It then
//   collects the triangles inside a box around it (as wide as the splat, as deep as it is wide), clips
//   them to the box, and maps the splat picture onto them "unfolded": the further a point lies below
//   or above the splat's plane, the further out in the picture it is, so a splat bends over an edge
//   instead of stretching down it. Triangles facing away, or hidden under the surface that was hit
//   (a table's legs under its top), are skipped.
// - The pictures are drawn once into one atlas (two looks per kind), and every splat's triangles go
//   into one ring buffer, so all the stains in the kitchen are a single draw call. When the buffer is
//   full the oldest stains are painted over.
// (0.92) On every surface (several materials, glass, props built as groups, repeated decorations), flat (no bump
// map), and fading out round curves instead of being cut off or squeezed (see _write).
// (0.94) A surface counts as round by how tightly it bends, however finely it is cut (before, a smooth mug counted as
// flat and only its foot as round); the softened edge of a box is a fold, not a curve, so the splat runs over it in one
// piece. And cutting is quicker: what covers what is looked up in a small grid laid over the splat (_covered).
// (0.90) The pictures are goo now (see splatart.js: splash fingers, drops, seeds and pulp, thick and dark in the
// middle, see-through at the edges), with a bump map so the light catches them, glossy like the food (a tomato
// shines, a chili's scorch doesn't) and drying to dull over the next half minute. A new splat spreads out
// where it lands: it starts at a quarter of its size and splashes out to full (and a touch over) in a moment.
import * as THREE from 'three';
import { groundHeight } from './core.js';
import { STYLE, KINDS, VARIANTS, GRID, REACH, splatAtlas } from './splatart.js';
import { StainView } from './stainview.js';

// (0.86) The Soap Tide washes food off where it covers it, to the pixel: the part of a stain (or a puddle)
// outside the safe circle isn't drawn, so a splat half under the soap is half gone, cut along the soap's
// edge. The circles only shrink, each inside the last, so what's washed stays washed until the next round's
// clean kitchen (a highlight reel shows the tide, and so the stains, of the moment it replays).
// x, z: the circle's centre; y: its radius (huge: no tide).
export const SOAP = { value: new THREE.Vector3(0, 0, 1e5) };
export function setSoap(x, z, r) { SOAP.value.set(x, z, r >= 300 ? 1e5 : Math.max(0, r)); }
export const inSoap = (x, z) => SOAP.value.z < 1e4 && Math.hypot(x - SOAP.value.x, z - SOAP.value.y) > SOAP.value.z;
// Patch a lit material (Standard/Physical, and the Phong/Lambert stand-ins of the low settings) to wash out.
export function soapClip(mat, key = 'soap') {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSoap = SOAP;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSoapXZ;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vSoapXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSoap;\nvarying vec2 vSoapXZ;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  { float e = uSoap.z - length(vSoapXZ - uSoap.xy); // metres inside the safe circle (below 0: under the soap)
    diffuseColor.a *= clamp(e / max(fwidth(e), 1e-4) + 0.5, 0.0, 1.0); // a clean cut, smooth to the pixel
    if (diffuseColor.a < 0.003) discard; }`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
const CELL = 6;          // floor-plan grid cell for the triangle lookup, metres
const CAP = 210000;      // ring buffer size in vertices (70k triangles of stain)
const ATTRS = [['position', 3], ['normal', 3], ['uv', 2], ['splat', 4], ['sfade', 1]];

// closest point on triangle (a, b, c) to p (Ericson, Real-Time Collision Detection 5.1.5)
const _ab = new THREE.Vector3(), _ac = new THREE.Vector3(), _ap = new THREE.Vector3(), _bp = new THREE.Vector3(), _cp = new THREE.Vector3();
function closestOnTri(p, a, b, c, out) {
  _ab.subVectors(b, a); _ac.subVectors(c, a); _ap.subVectors(p, a);
  const d1 = _ab.dot(_ap), d2 = _ac.dot(_ap);
  if (d1 <= 0 && d2 <= 0) return out.copy(a);
  _bp.subVectors(p, b);
  const d3 = _ab.dot(_bp), d4 = _ac.dot(_bp);
  if (d3 >= 0 && d4 <= d3) return out.copy(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return out.copy(a).addScaledVector(_ab, d1 / (d1 - d3));
  _cp.subVectors(p, c);
  const d5 = _ab.dot(_cp), d6 = _ac.dot(_cp);
  if (d6 >= 0 && d5 <= d6) return out.copy(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return out.copy(a).addScaledVector(_ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return out.copy(b).addScaledVector(_bp.subVectors(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6)));
  const den = 1 / (va + vb + vc);
  return out.copy(a).addScaledVector(_ab, vb * den).addScaledVector(_ac, vc * den);
}

const _back = new THREE.Matrix4(), SEER = { matrixWorld: new THREE.Matrix4(), matrixWorldInverse: new THREE.Matrix4() };
export class Stains {
  constructor(scene, quality, cap = CAP) {
    this.scene = scene; this.cap = cap;
    this._collect(scene);
    this.stamp = new Uint32Array(this.count); this.stampN = 0;
    // one ring buffer of stain triangles, one material, one draw call
    const g = new THREE.BufferGeometry();
    const attr = (n) => new THREE.BufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
    for (const [name, n] of ATTRS) g.setAttribute(name, attr(n)); // (splat: when it landed, its picture's centre, how glossy)
    this.geo = g;
    this.view = new StainView(g, cap); // (0.98: only those in view are drawn; main.js asks before each draw)
    const art = splatAtlas(THREE, (quality.splatRes || 1536) <= 1024 ? 192 : 256);
    this.atlas = art.map;
    this.time = 0; this.timeU = { value: 0 };
    const mat = new THREE.MeshStandardMaterial({ map: art.map, transparent: true, roughness: 0.3, // (0.92: flat: no bump map)
      envMapIntensity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    soapClip(mat, 'soap-stains3');
    const soap = mat.onBeforeCompile, timeU = this.timeU, half = (0.5 / GRID) * 0.985;
    mat.onBeforeCompile = (sh, r) => {
      soap(sh, r);
      sh.uniforms.uSplatTime = timeU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 splat;\nattribute float sfade;\nvarying vec4 vSplat;\nvarying float vSFade;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vSplat = splat; vSFade = sfade;');
      // the picture, grown from its centre: a new splat spreads out where it lands (and a little over)
      const grow = `uniform float uSplatTime;\nvarying vec4 vSplat;\nvarying float vSFade;`;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${grow}`)
        // (0.90b) sampled with its own gradients, nothing cut away before it (a discard ahead of a texture read
        // leaves some GPUs guessing the blur level: whole tiles of the atlas showed as coloured squares), and
        // never blurrier than a sixteenth of its tile (further mips mix the tile's background in)
        .replace('#include <map_fragment>', `float sAge = uSplatTime - vSplat.x;
  float sK = clamp(sAge / 0.17, 0.0, 1.0);
  float sGrow = 0.22 + 0.78 * (1.0 - pow(1.0 - sK, 3.0)) + 0.07 * sin(sK * 3.14159);
  vec2 sOff = (vMapUv - vSplat.yz) / sGrow;
  float sIn = step(max(abs(sOff.x), abs(sOff.y)), ${half.toFixed(5)});
  vec2 sUv = vSplat.yz + clamp(sOff, vec2(-${half.toFixed(5)}), vec2(${half.toFixed(5)}));
  vec2 sDx = dFdx(vMapUv) / sGrow, sDy = dFdy(vMapUv) / sGrow;
  float sFoot = max(max(length(sDx), length(sDy)), 1e-7);
  float sCap = min(1.0, ${(1 / GRID / 16).toFixed(6)} / sFoot);
  sDx *= sCap; sDy *= sCap;
  ${THREE.ShaderChunk.map_fragment.replaceAll('texture2D( map, vMapUv )', 'textureGrad( map, sUv, sDx, sDy )')}
  diffuseColor.a *= sIn * vSFade; // (0.92: fading out where it wraps round a curve, or runs too deep)`)
        // glossy while it's wet, by the food; dull once it's dried (half a minute)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(vSplat.w, max(vSplat.w, 0.62), smoothstep(5.0, 35.0, sAge));');
    };
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = false;
    scene.add(this.mesh);
    this.head = 0; this.used = 0; this.dirtyFrom = Infinity; this.dirtyTo = -1; this.wrapped = false; this.flushT = 0;
    this.queue = []; this.budget = 1.5;
  }

  // Every static scenery triangle in world space, with vertex normals, in a floor-plan grid. (0.92) Every
  // surface now: not only the merged scenery but boxes printed on every side (several materials), glass,
  // the props built as groups, and every copy of a repeated decoration (the spice jars, the plate rims).
  // Left out: what moves or goes (the jump pads, water, a smashable landmark: flagged noStain or dyn), and
  // what isn't a surface (unlit see-through glows).
  _collect(scene) {
    scene.updateMatrixWorld(true);
    const jobs = [], IM = new THREE.Matrix4(); let total = 0;
    const out = (o) => { for (let p = o; p && p !== scene; p = p.parent) if (p.userData.dyn || p.userData.noStain || !p.visible) return true; return false; };
    const add = (o, mw) => {
      const g = o.geometry, pos = g?.attributes.position, nor = g?.attributes.normal;
      if (!pos?.array || !nor?.array) return;
      const n = g.index ? g.index.count : pos.count;
      jobs.push([pos, nor, g.index, n, mw]); total += n;
    };
    let copies = 0;
    scene.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || out(o)) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.every((m) => !m || (m.transparent && m.isMeshBasicMaterial))) return; // (unlit see-through glows and signs: not surfaces; glass is)
      if (o.isInstancedMesh) {
        if (o.instanceMatrix.usage === THREE.DynamicDrawUsage) return; // (moving)
        const tris = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
        for (let i = 0; i < o.count && (copies += tris) < 80000; i++) { o.getMatrixAt(i, IM); add(o, new THREE.Matrix4().multiplyMatrices(o.matrixWorld, IM)); }
        return;
      }
      add(o, o.matrixWorld);
    });
    this.cells = new Map(); this._lay(jobs, total);
    this.own = this.count; this.extra = false; // (1.9: what extend() adds comes after these)
  }
  // (1.9) More scenery, which may come and go (the table's leaves): splats stick to it only while `extra` is on.
  extend(meshes) {
    const jobs = []; let total = 0;
    for (const o of meshes) { const g = o.geometry; if (o.userData.noStain) continue; const n = g.index ? g.index.count : g.attributes.position.count; jobs.push([g.attributes.position, g.attributes.normal, g.index, n, o.matrixWorld]); total += n; }
    this._lay(jobs, total); this.stamp = new Uint32Array(this.count); this.stampN = 0;
  }
  // The triangles of these, after those there are, into the grid.
  _lay(jobs, total) {
    const nm = new THREE.Matrix3(), P0 = this.P, N0 = this.N, F0 = this.F, had = P0 ? this.count : 0;
    const P = this.P = new Float32Array(had * 9 + total * 3), N = this.N = new Float32Array(had * 9 + total * 3); let at = had * 9;
    if (had) { P.set(P0); N.set(N0); }
    for (const [pos, nor, idx, n, mw] of jobs) {
      const e = mw.elements, q = nm.getNormalMatrix(mw).elements;
      for (let i = 0; i < n; i++, at += 3) {
        const k = idx ? idx.getX(i) : i, x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k), a = nor.getX(k), b = nor.getY(k), c = nor.getZ(k);
        P[at] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[at + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[at + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const u = q[0] * a + q[3] * b + q[6] * c, v = q[1] * a + q[4] * b + q[7] * c, w = q[2] * a + q[5] * b + q[8] * c, l = Math.sqrt(u * u + v * v + w * w) || 1;
        N[at] = u / l; N[at + 1] = v / l; N[at + 2] = w / l;
      }
    }
    this.count = had + total / 3;
    const F = this.F = new Float32Array(this.count * 3); if (had) F.set(F0); // face normals
    const cells = new Map();
    for (let t = had; t < this.count; t++) {
      const o = t * 9, ax = P[o], ay = P[o + 1], az = P[o + 2], bx = P[o + 3], by = P[o + 4], bz = P[o + 5], cx = P[o + 6], cy = P[o + 7], cz = P[o + 8];
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx, l = Math.sqrt(fx * fx + fy * fy + fz * fz);
      if (l < 1e-8) continue; // degenerate
      F[t * 3] = fx / l; F[t * 3 + 1] = fy / l; F[t * 3 + 2] = fz / l;
      const x0 = Math.floor(Math.min(ax, bx, cx) / CELL), x1 = Math.floor(Math.max(ax, bx, cx) / CELL);
      const z0 = Math.floor(Math.min(az, bz, cz) / CELL), z1 = Math.floor(Math.max(az, bz, cz) / CELL);
      for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
        const key = (ix + 2048) * 4096 + iz + 2048;
        let list = cells.get(key);
        if (!list) cells.set(key, list = []);
        list.push(t);
      }
    }
    for (const [k, list] of cells) { const was = this.cells.get(k); this.cells.set(k, Int32Array.from(was ? [...was, ...list] : list)); }
  }
  _tri(t, a, b, c) {
    const P = this.P, o = t * 9;
    a.set(P[o], P[o + 1], P[o + 2]); b.set(P[o + 3], P[o + 4], P[o + 5]); c.set(P[o + 6], P[o + 7], P[o + 8]);
  }
  // triangles whose grid cells overlap a square around (x, z); each listed once
  _near(x, z, rad, out) {
    out.length = 0;
    const s = ++this.stampN, end = this.extra ? Infinity : this.own;
    const x0 = Math.floor((x - rad) / CELL), x1 = Math.floor((x + rad) / CELL), z0 = Math.floor((z - rad) / CELL), z1 = Math.floor((z + rad) / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const list = this.cells.get((ix + 2048) * 4096 + iz + 2048);
      if (!list) continue;
      for (let i = 0; i < list.length; i++) { const t = list[i]; if (t < end && this.stamp[t] !== s) { this.stamp[t] = s; out.push(t); } }
    }
    return out;
  }
  // the closest surface point to p within rad: { point, tri } or null
  _surface(p, rad) {
    let best = null, bd = rad * rad;
    const near = this._near(p.x, p.z, rad, _list);
    for (let i = 0; i < near.length; i++) {
      const t = near[i];
      if (this.F[t * 3] === 0 && this.F[t * 3 + 1] === 0 && this.F[t * 3 + 2] === 0) continue;
      this._tri(t, _a, _b, _c);
      closestOnTri(p, _a, _b, _c, _q);
      const d = _q.distanceToSquared(p);
      if (d < bd) { bd = d; best = _hit; _hit.point.copy(_q); _hit.tri = t; }
    }
    return best;
  }
  // (0.94) Is there scenery right over a point of the splat? In the splat's own frame (x, y across it, z out of the
  // surface), from (x, y, z) up to len above it. The triangles round the splat (this.Q, nine numbers each) are sorted
  // once a splat into a 12 x 12 grid over it, so each question looks at a handful.
  _covered(x, y, z, len, S, count) {
    const Q = this.Q, G = 12, k = G / (2 * S);
    if (!this.binned) {
      this.binned = true; const bins = this.bins ||= Array.from({ length: G * G }, () => []); for (const l of bins) l.length = 0;
      const cl = (v) => Math.min(G - 1, Math.max(0, Math.floor((v + S) * k)));
      for (let i = 0; i < count; i++) {
        const o = i * 9, i0 = cl(Math.min(Q[o], Q[o + 3], Q[o + 6])), i1 = cl(Math.max(Q[o], Q[o + 3], Q[o + 6])), j0 = cl(Math.min(Q[o + 1], Q[o + 4], Q[o + 7])), j1 = cl(Math.max(Q[o + 1], Q[o + 4], Q[o + 7]));
        for (let q = i0; q <= i1; q++) for (let w = j0; w <= j1; w++) bins[w * G + q].push(o);
      }
    }
    const list = this.bins[Math.min(G - 1, Math.max(0, Math.floor((y + S) * k))) * G + Math.min(G - 1, Math.max(0, Math.floor((x + S) * k)))];
    for (let i = 0; i < list.length; i++) {
      const o = list[i], ax = Q[o], ay = Q[o + 1], ux = Q[o + 3] - ax, uy = Q[o + 4] - ay, vx = Q[o + 6] - ax, vy = Q[o + 7] - ay, det = ux * vy - uy * vx;
      if (Math.abs(det) < 1e-9) continue; // (edge on)
      const px = x - ax, py = y - ay, u = (px * vy - py * vx) / det; if (u < 0 || u > 1) continue;
      const v = (ux * py - uy * px) / det; if (v < 0 || u + v > 1) continue;
      const d = Q[o + 2] + u * (Q[o + 5] - Q[o + 2]) + v * (Q[o + 8] - Q[o + 2]) - z;
      if (d > 0.02 && d < len) return true;
    }
    return false;
  }

  // Stain whatever surface is at (x, y, z), radius r.
  // (0.53) A splat waits its turn: each one cuts its stain out of the scenery (heavy), so a burst of them
  // (a grape volley, a blender jet) is spread over the next frames, a little time each (`budget` ms)
  // instead of all at once in one long frame.
  paint(x, y, z, r, kind) {
    if (!STYLE[kind] || r <= 0) return;
    if (this.queue.length >= 40) this.queue.shift(); // (a flood: the oldest waiting ones go)
    this.queue.push([x, y, z, r, kind]);
  }
  _paintNow(x, y, z, r, kind) {
    const p = _p.set(x, y, z);
    let hit = this._surface(p, Math.max(1.2, r * 0.6));
    if (!hit) { // e.g. a Titan was hit mid-air: the juice lands on the ground below, if it's close
      const gy = groundHeight(x, z, y + 0.5);
      if (y - gy < 3.5) { p.y = gy; hit = this._surface(p, 1.2); }
    }
    if (!hit) return;
    const t = hit.tri, c = hit.point;
    const n = _n.set(this.F[t * 3], this.F[t * 3 + 1], this.F[t * 3 + 2]);
    // the picture's axes, turned at random on the surface
    const t1 = _t1.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize();
    const t2 = _t2.crossVectors(n, t1);
    const ang = Math.random() * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
    _t3.copy(t1).multiplyScalar(ca).addScaledVector(t2, sa); t2.multiplyScalar(ca).addScaledVector(t1, -sa); t1.copy(_t3);
    const S = r * REACH, D = Math.max(0.5, r * 0.9);
    const cellI = KINDS.indexOf(kind) * VARIANTS + ((Math.random() * VARIANTS) | 0);
    const cu = (cellI % GRID) / GRID, cv = Math.floor(cellI / GRID) / GRID;
    const near = this._near(c.x, c.z, S + D, _list3), P = this.P, N = this.N, F = this.F, E = S + 0.1; let count = 0, nv = 0; // (nv: corners so far, W numbers each in VB: 0.98, see below)
    if (!this.Q || this.Q.length < near.length * 9) { this.Q = new Float32Array(near.length * 18); this.QT = new Int32Array(near.length * 2); }
    const Q = this.Q, QT = this.QT; this.binned = false;
    for (let i = 0; i < near.length; i++) { // to the splat's frame: x, y across the picture, z along the normal; what's outside its box goes
      const tt = near[i], q = count * 9; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z1 = -1e9;
      for (let k = 0; k < 9; k += 3) {
        const vx = P[tt * 9 + k] - c.x, vy = P[tt * 9 + k + 1] - c.y, vz = P[tt * 9 + k + 2] - c.z, x = vx * t1.x + vy * t1.y + vz * t1.z, y = vx * t2.x + vy * t2.y + vz * t2.z, z = vx * n.x + vy * n.y + vz * n.z;
        Q[q + k] = x; Q[q + k + 1] = y; Q[q + k + 2] = z;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z > z1) z1 = z;
      }
      if (x0 > E || x1 < -E || y0 > E || y1 < -E || z1 < -D - 0.1) continue;
      QT[count++] = tt;
    }
    let leanAll = 0, leanIn = 0;
    for (let i = 0; i < count; i++) {
      const tt = QT[i], q = i * 9, fx = F[tt * 3], fy = F[tt * 3 + 1], fz = F[tt * 3 + 2];
      if ((fx === 0 && fy === 0 && fz === 0) || fx * n.x + fy * n.y + fz * n.z < -0.15) continue; // facing away from the splat
      if ((Q[q + 2] > D && Q[q + 5] > D && Q[q + 8] > D) || (Q[q + 2] < -D && Q[q + 5] < -D && Q[q + 8] < -D)) continue;
      // (0.92) on a curved surface (a can, a leg, a fruit) the splat fades out as the surface turns away, instead of
      // being cut off where it does; a flat face's edge still folds it over, down a counter's side. (0.94) How round:
      // the tightest bend along its sides, in metres (length over turn). 0 flat, 1 round, 2 only a softened edge.
      let bend = 1e9;
      for (let k = 0, o = tt * 9; k < 9; k += 3) {
        const m = (k + 3) % 9, turn = len3(N[o + k] - N[o + m], N[o + k + 1] - N[o + m + 1], N[o + k + 2] - N[o + m + 2]);
        if (turn > 0.004) bend = Math.min(bend, len3(Q[q + k] - Q[q + m], Q[q + k + 1] - Q[q + m + 1], Q[q + k + 2] - Q[q + m + 2]) / turn);
      }
      const curve = bend > 60 ? 0 : bend < r * 0.3 ? 2 : 1;
      for (let k = 0, w = 0; k < 9; k += 3, w += W) { PO[w] = Q[q + k]; PO[w + 1] = Q[q + k + 1]; PO[w + 2] = Q[q + k + 2]; PO[w + 3] = N[tt * 9 + k]; PO[w + 4] = N[tt * 9 + k + 1]; PO[w + 5] = N[tt * 9 + k + 2]; PO[w + 6] = curve; }
      const pn = clipBox(3, S, D);
      if (pn < 3) continue;
      if (curve) { // which way does it lean, seen from the splat's middle: away from it (a can, a leg) or back towards it?
        const lx = fx * t1.x + fy * t1.y + fz * t1.z, ly = fx * t2.x + fy * t2.y + fz * t2.z; let x = 0, y = 0, z = 0, w = 0;
        for (let k = W; k < (pn - 1) * W; k += W) w += Math.abs((PO[k] - PO[0]) * (PO[k + W + 1] - PO[1]) - (PO[k + 1] - PO[1]) * (PO[k + W] - PO[0]));
        for (let k = 0; k < pn * W; k += W) { x += PO[k]; y += PO[k + 1]; z += PO[k + 2] / pn; }
        w *= Math.hypot(lx, ly); leanAll += w;
        if (x * lx + y * ly < 0 && Math.abs(z) < S * 0.3 && fx * n.x + fy * n.y + fz * n.z > 0.25) leanIn += w; // (a fold is shallow: a dome or mug standing beside the splat is none)
      }
      const from = nv; vN = nv;
      for (let k = 1; k < pn - 1; k++) { for (let w = 0; w < W; w++) { SP[w] = PO[w]; SP[W + w] = PO[k * W + w]; SP[2 * W + w] = PO[(k + 1) * W + w]; } split(0, W, 2 * W, S * 0.32, 10); }
      nv = vN;
      // below the hit surface: only where nothing covers it (wrapping over an edge, not painting a table's legs).
      // (0.94) asked of each small piece, and one that peeps out keeps: asked once of the whole face, a counter lost
      // all of a splat that ran down onto it from a chopping board
      const ox = 0.06 * (fx * t1.x + fy * t1.y + fz * t1.z), oy = 0.06 * (fx * t2.x + fy * t2.y + fz * t2.z), oz = 0.06 * (fx * n.x + fy * n.y + fz * n.z); // (from a little off the face)
      let to = from;
      for (let k = from; k < nv; k += 3) {
        const a = k * W, b = a + W, e = b + W, z = (VB[a + 2] + VB[b + 2] + VB[e + 2]) / 3;
        if (z < -0.08 && this._covered((VB[a] + VB[b] + VB[e]) / 3 + ox, (VB[a + 1] + VB[b + 1] + VB[e + 1]) / 3 + oy, z + oz, 0.4 - z, E, count)
          && this._covered(VB[a] + ox, VB[a + 1] + oy, VB[a + 2] + oz, 0.4 - VB[a + 2], E, count) && this._covered(VB[b] + ox, VB[b + 1] + oy, VB[b + 2] + oz, 0.4 - VB[b + 2], E, count)
          && this._covered(VB[e] + ox, VB[e + 1] + oy, VB[e + 2] + oz, 0.4 - VB[e + 2], E, count)) continue;
        if (to !== k) VB.copyWithin(to * W, a, a + 3 * W);
        to += 3;
      }
      nv = to;
    }
    if (!nv) return;
    // (0.94) cloth in folds leans both ways: there the picture is laid straight on, as thrown, not unrolled round each fold
    this._write(nv, c, t1, t2, n, S, D, cu, cv, STYLE[kind].rough, leanIn > leanAll * 0.25);
  }

  // (0.98) A splat cut out somewhere on the scenery (flat, round, over an edge) and rubbed out before it's ever drawn: practice (see warmup.js), so the browser
  // has the cutting up to speed before the first real one. False: not now (the ring is full of real ones).
  practise(i) {
    if (this.wrapped || this.head > this.cap / 2 || !this.count) return false;
    const { head, used, dirtyFrom, dirtyTo } = this, t = ((i * 7919 + 13) % this.count) * 9;
    this.trying = true; this._paintNow(this.P[t], this.P[t + 1], this.P[t + 2], 1.6 + (i % 4) * 0.5, KINDS[i % KINDS.length]); this.trying = false;
    Object.assign(this, { head, used, dirtyFrom, dirtyTo });
    return true;
  }

  _write(count, c, t1, t2, n, S, D, cu, cv, rough, folds = false) {
    if (count > this.cap) return;
    if (this.head + count > this.cap) { this.head = 0; this.wrapped = true; }
    const pos = this.geo.attributes.position.array, nor = this.geo.attributes.normal.array, uv = this.geo.attributes.uv.array, sp = this.geo.attributes.splat.array, fa = this.geo.attributes.sfade.array;
    const g = 1 / GRID, m = 0.5 / GRID * 0.985, mu = cu + g / 2, mv = 1 - (cv + g / 2);
    for (let i = 0; i < count; i++) {
      const w = i * W, x = VB[w], y = VB[w + 1], z = VB[w + 2], nx = VB[w + 3], ny = VB[w + 4], nz = VB[w + 5], curve = VB[w + 6], j = this.head + i;
      // unfold: points below/above the splat's plane sit further out in the picture. (0.92) As far out as the
      // way round the surface to them, measured along the way the surface turns there (where its normal leans):
      // round a curve, its arc (from how far it has turned); past an edge, the drop beyond what a curve would
      // explain, folded out. Across the turn nothing changes (a can curves round, not up). (Adding all of the
      // depth in every direction, as before, squeezed a splat on a can or a leg into a narrow strip.)
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, ct = Math.max(-1, Math.min(1, (nx * n.x + ny * n.y + nz * n.z) / nl)), az = Math.abs(z);
      const vx = (nx * t1.x + ny * t1.y + nz * t1.z) / nl, vy = (nx * t2.x + ny * t2.y + nz * t2.z) / nl, vl = Math.sqrt(vx * vx + vy * vy);
      const th = Math.acos(ct), d = Math.sqrt(x * x + y * y);
      let px = x, py = y, faces = 0;
      if (folds && curve) { /* straight on */ } else if (curve === 1 && vl > 0.02 && x * vx + y * vy < -0.02 * d * vl && z > 0) {
        // something round standing on what was hit (a dome, a mug): the splat runs up it as up a wall. (Laid out as an
        // arc, it was the same strip of picture all the way up: a pale smear with straight sides.)
        faces = smooth(0.02, 0.35, -(x * vx + y * vy) / (d * vl)); // (how squarely it faces the splat's middle)
        const k = (0.9 * z) / d; px = x * (1 + k); py = y * (1 + k);
      } else if (curve === 1 && vl > 0.02 && th > 0.02) { // (round a curve; a flat face past an edge is folded out)
        const dx = vx / vl, dy = vy / vl, q = x * dx + y * dy, st = Math.max(0.2, Math.sin(th));
        const arc = (Math.abs(q) * th) / st, deep = (Math.abs(q) * (1 - ct)) / st, q2 = (q >= 0 ? 1 : -1) * (arc + Math.max(0, az - deep) * 0.9);
        px = x + (q2 - q) * dx; py = y + (q2 - q) * dy;
      } else if (vl > 0.3) { // (0.94: folded out square to the edge, the softened edge and the side beyond it alike, so they meet)
        const dx = vx / vl, dy = vy / vl, k = (x * dx + y * dy >= 0 ? 0.9 : -0.9) * az; px = x + dx * k; py = y + dy * k;
      } else if (d > 1e-5) { const k = (d + az * 0.9) / d; px = x * k; py = y * k; }
      const u = Math.max(-3, Math.min(3, px / S)), v = Math.max(-3, Math.min(3, py / S)); // (past the picture's edge nothing is drawn: sIn. Held at the edge, its last bit was stretched into bars)
      // how much of it shows: fading out round a curve as the surface turns away (over a softened edge only as it
      // turns under), and near the box's depth
      fa[j] = (curve === 1 ? Math.max(faces, smooth(0.05, 0.45, ct)) : curve === 2 ? smooth(-0.15, -0.02, ct) : 1) * (1 - smooth(0.6 * D, D, az));
      const lift = 0.02;
      pos[j * 3] = c.x + t1.x * x + t2.x * y + n.x * z + nx * lift;
      pos[j * 3 + 1] = c.y + t1.y * x + t2.y * y + n.y * z + ny * lift;
      pos[j * 3 + 2] = c.z + t1.z * x + t2.z * y + n.z * z + nz * lift;
      nor[j * 3] = nx; nor[j * 3 + 1] = ny; nor[j * 3 + 2] = nz;
      uv[j * 2] = mu + u * m; uv[j * 2 + 1] = mv - v * m;
      sp[j * 4] = this.time; sp[j * 4 + 1] = mu; sp[j * 4 + 2] = mv; sp[j * 4 + 3] = Math.max(0.26, rough); // (0.90b: never mirror-like: it washed out pale)
    }
    if (!this.trying) this.view.put(this.head, count);
    this.dirtyFrom = Math.min(this.dirtyFrom, this.head); this.dirtyTo = Math.max(this.dirtyTo, this.head + count);
    this.head += count;
    this.used = this.wrapped ? this.cap : Math.max(this.used, this.head);
  }

  see(camera) {
    if (!this.scene.userData.rides) return this.view.see(camera);
    _back.copy(this.scene.matrixWorld).invert(); // (2.0: these turn with what they're on: seen from a camera turned back as far)
    SEER.isPerspectiveCamera = camera.isPerspectiveCamera; SEER.projectionMatrix = camera.projectionMatrix;
    SEER.matrixWorld.multiplyMatrices(_back, camera.matrixWorld); SEER.matrixWorldInverse.multiplyMatrices(camera.matrixWorldInverse, this.scene.matrixWorld);
    this.view.see(SEER);
  }

  update(dt) {
    this.time += dt; this.timeU.value = this.time;
    if (this.queue.length) { // at least one a frame, then more while there's time
      const end = performance.now() + this.budget;
      do { this._paintNow(...this.queue.shift()); } while (this.queue.length && performance.now() < end);
    }
    this.flushT += dt;
    if (this.dirtyTo < 0 || this.flushT < 0.05) return;
    for (const [name, n] of ATTRS) {
      const a = this.geo.attributes[name], R = a.updateRanges;
      // (0.86) added to what's waiting to go up, not instead of it (three.js clears the list once it has
      // uploaded): a slow device runs up to 3 steps a drawn frame, and a second flush before the draw used
      // to drop the first one's stains, which then never showed. (Many waiting: one span covers them.)
      if (R.length >= 16) {
        let lo = Infinity, hi = -1;
        for (const r of R) { lo = Math.min(lo, r.start); hi = Math.max(hi, r.start + r.count); }
        a.clearUpdateRanges(); a.addUpdateRange(lo, hi - lo);
      }
      a.addUpdateRange(this.dirtyFrom * n, (this.dirtyTo - this.dirtyFrom) * n);
      a.needsUpdate = true;
    }
    this.view.send();
    this.dirtyFrom = Infinity; this.dirtyTo = -1; this.flushT = 0;
  }
  clear() {
    this.queue.length = 0;
    for (const [name] of ATTRS) this.geo.attributes[name].clearUpdateRanges();
    this.head = 0; this.used = 0; this.wrapped = false; this.view.clear();
    this.geo.setDrawRange(0, 0);
    this.dirtyFrom = Infinity; this.dirtyTo = -1;
  }
}

// Where a triangle leaves the splat's plane (over an edge, round a curve) the picture is unfolded,
// which isn't linear across a big triangle: cut those into small ones. Flat parts stay as they are.
// (0.98) All of this in plain lists of numbers kept from splat to splat (it used to make an array per corner and per
// cut: a fifth of all the game's rubbish). A corner is W numbers: x, y, z, its normal, how its surface curves.
const W = 7;
let VB = new Float64Array(3000 * W), vN = 0; // the pieces: three corners each (vN: corners so far)
let PO = new Float64Array(12 * W), PO2 = new Float64Array(12 * W); // the triangle being clipped to the splat's box
const SP = new Float64Array(16 * W); // the corners of the triangle being cut up: its three, and one more per halving
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
const d2 = (a, b) => { const x = SP[a] - SP[b], y = SP[a + 1] - SP[b + 1], z = SP[a + 2] - SP[b + 2]; return x * x + y * y + z * z; };
function piece(a) { for (let k = 0, o = vN++ * W; k < W; k++) VB[o + k] = SP[a + k]; }
function split(a, b, c, maxLen, depth) {
  const bent = Math.max(Math.abs(SP[a + 2]), Math.abs(SP[b + 2]), Math.abs(SP[c + 2])) > 0.03;
  const ab = d2(a, b), bc = d2(b, c), L2 = Math.max(ab, bc, d2(c, a));
  if (!bent || depth <= 0 || L2 <= maxLen * maxLen) {
    if ((vN + 3) * W > VB.length) { const v = new Float64Array(VB.length * 2); v.set(VB); VB = v; }
    piece(a); piece(b); piece(c); return;
  }
  // halve the longest edge (long thin slivers don't get over-cut)
  const m = (13 - depth) * W, p = L2 === ab ? a : L2 === bc ? b : c, q = L2 === ab ? b : L2 === bc ? c : a;
  for (let k = 0; k < W; k++) SP[m + k] = (SP[p + k] + SP[q + k]) / 2;
  if (L2 === ab) { split(a, m, c, maxLen, depth - 1); split(m, b, c, maxLen, depth - 1); }
  else if (L2 === bc) { split(a, b, m, maxLen, depth - 1); split(a, m, c, maxLen, depth - 1); }
  else { split(a, b, m, maxLen, depth - 1); split(m, b, c, maxLen, depth - 1); }
}

// Sutherland-Hodgman against the sides of the splat's box, one at a time (PO, n corners): how many corners are left
function clipBox(n, S, D) {
  for (let f = 0; f < 6 && n >= 3; f++) {
    const axis = f >> 1, sign = f & 1 ? -1 : 1, lim = axis === 2 ? D : S;
    let out = false; for (let i = 0; i < n; i++) if (PO[i * W + axis] * sign > lim) { out = true; break; }
    if (!out) continue;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const a = i * W, b = ((i + 1) % n) * W, da = PO[a + axis] * sign - lim, db = PO[b + axis] * sign - lim;
      if (da <= 0) { for (let w = 0; w < W; w++) PO2[k * W + w] = PO[a + w]; k++; }
      if ((da <= 0) !== (db <= 0)) { const t = da / (da - db); for (let w = 0; w < W; w++) PO2[k * W + w] = PO[a + w] + (PO[b + w] - PO[a + w]) * t; k++; }
    }
    const x = PO; PO = PO2; PO2 = x; n = k;
  }
  return n;
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _n = new THREE.Vector3(), _v = new THREE.Vector3();
const _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3(), _t3 = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _list = [], _list3 = [], _hit = { point: new THREE.Vector3(), tri: 0 };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
