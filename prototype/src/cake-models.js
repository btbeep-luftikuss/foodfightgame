// (1.6) What Save the Cake is about, to look at: the cake and its slices, its stand and candle, the jelly a knocked-out
// Titan sits in, and the toaster that guards the cake. Painted shapes, no pictures.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paintBy, juicy, rbox } from './look.js';

const C = (h) => new THREE.Color(h);
const PINK = C('#ff7fb4'), PINK2 = C('#e2508f'), CREAM = C('#fff3e2'), CREAM2 = C('#ecd2bd'), SPONGE = C('#ffd98c'), SPONGE2 = C('#e9b25f'), JAM = C('#e23a56');
const SPRINKLE = ['#ff4f9a', '#ffd23c', '#4fc3ff', '#6fdc7f', '#ffffff', '#ff8a34'].map(C);
export const CAKE_R = 2.55, CAKE_H = 2.1, STAND_H = 0.95, SLICES = 10;
const WEDGE = (Math.PI * 2) / SLICES;

function put(L, g, fn, M = null) {
  if (g.index === null) { const n = g.attributes.position.count, ix = new Uint16Array(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); }
  g.deleteAttribute('uv'); paintBy(g, typeof fn === 'function' ? fn : (x, y, z, nx, ny, nz, c) => c.copy(fn)); if (M) g.applyMatrix4(M); L.push(g); return g;
}
const at = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
// A sheet of quads: f(u, v) gives the point; du, dv steps.
function sheet(nu, nv, f, flip = false) {
  const p = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) ix.push(a, c, b, b, c, d); else ix.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

// One slice, its point at the middle of the cake, its round side toward +z; the middle of the slice at the origin's angle.
let slice = null;
export function sliceGeometry() {
  if (slice) return slice;
  const L = [], a0 = -WEDGE / 2 + 0.012, a1 = WEDGE / 2 - 0.012, R = CAKE_R, H = CAKE_H, e = 0.2;
  const on = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
  const drip = (a) => H - 0.42 - 0.26 * Math.abs(Math.sin(a * 7.5 + 0.6)) - 0.12 * Math.sin(a * 19);
  // the side: cream; and the pink icing over it, rounded at the top and running down in drips
  put(L, sheet(8, 3, (u, v) => on(a0 + (a1 - a0) * u, R, v * (H - e))), (x, y, z, nx, ny, nz, c) => c.copy(CREAM2).lerp(CREAM, 0.35 + 0.65 * y / H));
  put(L, sheet(26, 6, (u, v) => {
    const a = a0 + (a1 - a0) * u, y0 = drip(a); if (v < 0.5) { const k = v / 0.5; return on(a, R + 0.05 * Math.sin(Math.min(1, k * 2.2) * Math.PI / 2), y0 + (H - e - y0) * k); } const k = (v - 0.5) / 0.5 * Math.PI / 2; return on(a, R + 0.05 - e + Math.cos(k) * e, H - e + 0.02 + Math.sin(k) * e);
  }), (x, y, z, nx, ny, nz, c) => c.copy(PINK2).lerp(PINK, 0.3 + 0.7 * Math.min(1, Math.max(0, (y - H + 1) + ny * 0.5))));
  // the top
  put(L, sheet(10, 6, (u, v) => { const a = a0 + (a1 - a0) * u, r = (R - e) * v; return on(a, Math.max(0.02, r), H + 0.03 * Math.sin(v * 9) * (1 - v)); }), PINK, null);
  L[L.length - 1].index.array.reverse(); L[L.length - 1].computeVertexNormals();
  // the two cut sides: sponge, cream and jam in layers
  for (const [a, fl] of [[a0, false], [a1, true]]) {
    const IN = R - 0.15, bands = [[0, 0.28, SPONGE], [0.28, 0.35, CREAM], [0.35, 0.41, JAM], [0.41, 0.63, SPONGE], [0.63, 0.7, CREAM], [0.7, 0.76, JAM], [0.76, 0.94, SPONGE], [0.94, 1, PINK]];
    for (const [v0, v1, col] of bands) put(L, sheet(6, col === SPONGE ? 2 : 1, (u, v) => on(a, 0.02 + (IN - 0.02) * u, (v0 + (v1 - v0) * v) * H), fl), (x, y, z, nx, ny, nz, c) => { c.copy(col); if (col === SPONGE) c.lerp(SPONGE2, 0.45 * Math.abs(Math.sin(x * 31 + y * 23 + z * 17))); });
    put(L, sheet(1, 5, (u, v) => on(a, IN + (R - IN) * u, v * (u ? H - e * 0.6 : H)), fl), (x, y, z, nx, ny, nz, c) => c.copy(y > H - 0.34 ? PINK : CREAM)); // (the icing round the outside)
  }
  // a swirl of cream with a strawberry on it
  const cx = 0, cz = R * 0.7;
  for (const [y, r, h] of [[0.06, 0.36, 0.17], [0.25, 0.27, 0.15], [0.41, 0.17, 0.13]]) put(L, new THREE.TorusGeometry(r * 0.62, r * 0.5, 7, 12).rotateX(Math.PI / 2).scale(1, h / (r * 0.5), 1), (x, yy, z, nx, ny, nz, c) => c.copy(CREAM2).lerp(CREAM, 0.6 + 0.4 * ny + 0.25 * Math.sin(Math.atan2(x, z) * 6)), at(cx, H + y, cz));
  { const b = new THREE.SphereGeometry(0.24, 11, 9), P = b.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 0.24, k = 1 - 0.42 * Math.max(0, y) ** 1.3; P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); P.setY(i, P.getY(i) * 1.18); } b.computeVertexNormals(); const red = C('#c4142c'), hi = C('#ff4a50'), seed = C('#ffe08a'); put(L, b, (x, y, z, nx, ny, nz, c) => c.copy(red).lerp(hi, 0.5 + 0.5 * ny), at(cx, H + 0.72, cz, 0, 0.12));
    for (let i = 0; i < 12; i++) { const y = -0.12 + 0.055 * (i % 6), an = i * 2.4, k = 0.243 * Math.sqrt(1 - (y / 0.26) ** 2) * (1 - 0.42 * Math.max(0, y / 0.24) ** 1.3); put(L, new THREE.SphereGeometry(0.022, 4, 3), seed, at(cx + Math.sin(an) * k, H + 0.72 + y * 1.18, cz + Math.cos(an) * k)); }
    for (let i = 0; i < 5; i++) put(L, new THREE.ConeGeometry(0.055, 0.17, 4), C('#4fae3c'), at(cx + Math.sin(i * 1.257) * 0.09, H + 0.52, cz + Math.cos(i * 1.257) * 0.09, i * 1.257, 1.9)); }
  // sprinkles
  const S = 11; for (let i = 0; i < S; i++) { const u = (i * 0.618) % 1, v = (i * 0.382 + 0.13) % 1, a = a0 + 0.05 + (a1 - a0 - 0.1) * u, r = 0.5 + (R - 0.85) * Math.sqrt(v); if (Math.hypot(Math.sin(a) * r - cx, Math.cos(a) * r - cz) < 0.42) continue; put(L, new THREE.CapsuleGeometry(0.035, 0.12, 2, 5), SPRINKLE[i % 6], at(Math.sin(a) * r, H + 0.05, Math.cos(a) * r, i * 1.7, 0, Math.PI / 2)); }
  const g = mergeGeometries(L); g.computeBoundingSphere(); g.computeBoundingBox();
  return (slice = g);
}
let MAT = null;
export const cakeMaterial = () => (MAT ||= Object.assign(juicy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.8, side: THREE.DoubleSide }), { glow: 0.3, rim: 0.3 }), {}));

// The stand: a plate on a foot, with a gold rim and dots, and the candle that burns as long as there's cake.
export function makeStand() {
  const L = [], teal = C('#5fc9c4'), pale = C('#d9fbf4'), gold = C('#ffcf5a'), white = C('#ffffff');
  const pts = [[0, 0], [1.7, 0], [1.75, 0.08], [1.3, 0.2], [0.62, 0.34], [0.5, 0.55], [0.75, 0.72], [2.6, 0.8], [3.15, 0.92], [3.2, 1.0], [3.1, 1.02], [2.9, STAND_H], [0, STAND_H]].map(([x, y]) => new THREE.Vector2(x, y));
  put(L, new THREE.LatheGeometry(pts, 48), (x, y, z, nx, ny, nz, c) => { const r = Math.hypot(x, z); c.copy(teal).lerp(pale, 0.35 + 0.5 * Math.max(0, ny)); if (r > 3.05 && y > 0.85) c.copy(gold); });
  for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283; put(L, new THREE.SphereGeometry(0.11, 8, 6), i % 2 ? white : C('#ff9ec8'), at(Math.sin(a) * 2.95, 0.84, Math.cos(a) * 2.95)); }
  // the candle: pink and white, round and round
  const wax = C('#fff7ea'), red = C('#ff4f86'), tall = CAKE_H + 1.35;
  for (let k = 0; k < 6; k++) put(L, sheet(2, 16, (u, v) => { const a = (k + u) * 1.0472 + v * 7; return [Math.sin(a) * 0.21, STAND_H + v * tall, Math.cos(a) * 0.21]; }), k % 2 ? wax : red);
  put(L, new THREE.CircleGeometry(0.21, 12).rotateX(-Math.PI / 2), wax, at(0, STAND_H + tall, 0));
  put(L, new THREE.CylinderGeometry(0.025, 0.03, 0.2, 5), C('#3a2a24'), at(0, STAND_H + CAKE_H + 1.44, 0));
  const g = new THREE.Group(), body = new THREE.Mesh(mergeGeometries(L), cakeMaterial()); body.castShadow = body.receiveShadow = true; g.add(body);
  const fl = new THREE.SphereGeometry(0.2, 10, 10), P = fl.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 0.2; if (y > 0) { const k = 1 - 0.85 * y ** 1.2; P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); P.setY(i, P.getY(i) * 2.3); } }
  const flame = new THREE.Group(), out = new THREE.Mesh(fl, new THREE.MeshBasicMaterial({ color: '#ff9a2a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })), inn = new THREE.Mesh(fl, new THREE.MeshBasicMaterial({ color: '#fff2b0', toneMapped: false }));
  inn.scale.setScalar(0.55); inn.position.y = -0.03; flame.add(out, inn); flame.position.y = STAND_H + CAKE_H + 1.66; g.add(flame);
  g.userData = { flame };
  return g;
}

// The jelly a knocked-out Titan sits in: a wobbling see-through cube.
let JGEO = null;
export function makeJelly(color) {
  if (!JGEO) { JGEO = rbox(1.9, 2.25, 1.9, 0.42, 2); JGEO.translate(0, 1.12, 0); }
  const m = new THREE.Mesh(JGEO, new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.6, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.1, emissive: new THREE.Color(color).multiplyScalar(0.4), depthWrite: false }));
  m.renderOrder = 3; m.frustumCulled = false;
  const g = new THREE.Group(); g.add(m); g.userData = { body: m }; return g;
}

// A toaster with a face that shoots toast.
export function makeToaster() {
  const L = [], red = C('#e2463f'), red2 = C('#a82a2c'), steel = C('#dfe6ee'), dark = C('#2a2026');
  put(L, rbox(1.25, 0.86, 0.72, 0.22, 2), (x, y, z, nx, ny, nz, c) => c.copy(red2).lerp(red, 0.55 + 0.45 * ny + 0.2 * nz), at(0, 0.53, 0));
  put(L, rbox(1.32, 0.14, 0.8, 0.06, 1), steel, at(0, 0.12, 0)); put(L, rbox(1.0, 0.05, 0.13, 0.02, 1), dark, at(0, 0.97, -0.15)); put(L, rbox(1.0, 0.05, 0.13, 0.02, 1), dark, at(0, 0.97, 0.15));
  for (const s of [-1, 1]) { put(L, new THREE.SphereGeometry(0.15, 10, 8), C('#ffffff'), at(s * 0.24, 0.66, -0.33)); put(L, new THREE.SphereGeometry(0.075, 8, 6), dark, at(s * 0.23, 0.67, -0.45)); put(L, new THREE.CylinderGeometry(0.05, 0.05, 0.1, 6), dark, at(s * 0.5, 0.03, 0)); }
  put(L, new THREE.TorusGeometry(0.13, 0.03, 5, 10, Math.PI), dark, at(0, 0.42, -0.37, 0, 0, Math.PI));
  put(L, rbox(0.1, 0.12, 0.2, 0.03, 1), dark, at(0.68, 0.72, 0));
  const m = new THREE.Mesh(mergeGeometries(L), cakeMaterial()); m.castShadow = true; return m;
}
let TOAST = null;
export function toastGeometry() {
  if (TOAST) return TOAST; const L = [], crust = C('#a9642a'), crumb = C('#ffdf9e');
  put(L, rbox(0.62, 0.6, 0.16, 0.12, 1), (x, y, z, nx, ny, nz, c) => c.copy(Math.abs(nz) > 0.6 && Math.hypot(x, y) < 0.27 ? crumb : crust));
  return (TOAST = mergeGeometries(L));
}
