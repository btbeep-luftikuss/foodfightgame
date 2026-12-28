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
