// What the food models share (0.94): one set of materials, so foods look like one family and cost few draws.
//
// Paint a shape's corners (paintBy, ramp in look.js) and give it one of these skins. bakeFood (foods.js) merges
// everything with the same skin into one draw. Colours live in the corners, so there are no textures to load and
// Low's cheap shading shows them too.
import * as THREE from 'three';
import { juicy } from './look.js';

export const geo = {}, mat = {};
export function once(store, k, make) { return store[k] || (store[k] = make()); }

const skin = (k, P, J) => () => once(mat, k, () => juicy(new THREE.MeshPhysicalMaterial({ vertexColors: true, ...P }), J));
export const SKIN = {
  wet: skin('wet', { roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06 }, { glow: 0.5, rim: 0.45 }),     // tomato, chili, grape, cherry: tight bright shine, light through it
  wax: skin('wax', { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 }, { glow: 0.28, rim: 0.4 }),  // banana, melon rind, cucumber, cheese rind, carrot: a broad soft shine
  flesh: skin('flesh', { roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.3 }, { glow: 0.55, rim: 0.3 }), // the juicy inside of cut fruit
  crust: skin('crust', { roughness: 0.82 }, { glow: 0.14, rim: 0.3 }),                                         // cookie, leaves, stems, seeds: matte
  leaf: () => once(mat, 'leafSkin', () => juicy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), { glow: 0.4, rim: 0.3 })), // thin leaves, seen from both sides
  metal: skin('metal', { roughness: 0.22, metalness: 0.9 }, { glow: 0, rim: 0.15 }),
};
// One painted piece: geometry (already painted) + skin name.
export const part = (g, s) => new THREE.Mesh(g, SKIN[s]());

// Join corners that are the same in every way (bit for bit), so the GPU works each out once: the same picture, a third
// of the corners or fewer. Leaves it alone where there is little to join.
export function weld(g) {
  if (g.index) return g;
  const names = Object.keys(g.attributes), A = names.map((k) => g.attributes[k]), n = A[0].count;
  if (A.some((a) => !(a.array instanceof Float32Array))) return g;
  const S = A.reduce((s, a) => s + a.itemSize, 0), V = new Int32Array(n * S); let off = 0; // every corner's numbers side by side, as bits
  for (const a of A) {
    const b = new Int32Array(a.array.buffer, a.array.byteOffset, a.array.length), z = a.itemSize;
    for (let i = 0; i < n; i++) for (let c = 0; c < z; c++) { const v = b[i * z + c]; V[i * S + off + c] = v === -2147483648 ? 0 : v; } // (-0 is 0)
    off += z;
  }
  let cap = 1; while (cap < n * 2) cap <<= 1;
  const T = new Int32Array(cap).fill(-1), idx = new Uint32Array(n), keep = new Uint32Array(n); let m = 0;
  for (let i = 0; i < n; i++) {
    const p = i * S; let h = 17; for (let c = 0; c < S; c++) { h = Math.imul(h ^ V[p + c], 0x5bd1e995); h ^= h >>> 15; }
    for (h &= cap - 1; ; h = (h + 1) & (cap - 1)) {
      const j = T[h]; if (j < 0) { T[h] = m; keep[m] = i; idx[i] = m++; break; }
      const q = keep[j] * S; let c = 0; while (c < S && V[p + c] === V[q + c]) c++;
      if (c === S) { idx[i] = j; break; }
    }
  }
  if (m > n * 0.9) return g;
  A.forEach((a, k) => { const z = a.itemSize, o = new Float32Array(m * z); for (let i = 0; i < m; i++) for (let c = 0; c < z; c++) o[i * z + c] = a.array[keep[i] * z + c]; g.setAttribute(names[k], new THREE.BufferAttribute(o, z)); });
  g.setIndex(new THREE.BufferAttribute(m > 65535 ? idx : new Uint16Array(idx), 1));
  return g;
}
