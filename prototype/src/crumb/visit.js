// (2.1) A small map of Last Crumb, set down in the middle of the Test World: its table with everything on it, solid and
// with its gimmick working, standing on the white floor; and taken away again. It is built the way the map itself is, but
// with a stand-in for the world (the same world with a scene, materials and lists of its own), so the Test World keeps
// its floor, its walls and its light. world.prop is the stand-in, world.gim and world.cover are the map's.
import * as THREE from 'three';
import { addBox, addCyl, colliders, dropColliders, groundHeight, solidAt, withSeed } from '../core.js';
import { bakeAO, contactShadows } from '../look.js';
import { Stains } from '../stains.js';
import { F, paint } from '../world.js';
import { DATA } from './data.js';
import { table, LOOKS } from './build.js';

// What holds each table up (on the map itself nobody gets down there), and the launch pads back up to it:
// [x, z, where it lands you: x, y, z].
const WOOD = { surface: 'wood', counter: true };
const UNDER = {
  toast: () => {
    for (const s of [-1, 1]) addBox(s * 18 - 8.5, s * 18 + 8.5, -22.5, 22.5, F, -2.2, WOOD);
    for (const x of [-3.3, 3.3]) for (const z of [-17, 17]) addCyl(x, z, 2.5, F, 0.5, { surface: 'metal' });
  },
  susan: (T) => {
    for (const [r, a, b] of [[9, 0, 1], [6.5, 1, 2.4], [3.4, 2.4, 24], [8, 24, -2 - F]]) addCyl(0, 0, r, F + a, F + b, { surface: 'wood' });
    for (const [x, z] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { // the chairs: four legs, the seat, the back
      const a = Math.atan2(x, z), s = Math.sin(a), c = Math.cos(a), at = (px, pz) => [s * 49 + px * c + pz * s, c * 49 - px * s + pz * c];
      for (const [px, pz] of [[-7.6, -6.6], [7.6, -6.6], [-7.6, 6.6], [7.6, 6.6]]) addCyl(...at(px, pz), 1, F, -14.5, { surface: 'wood' });
      for (const px of [-4, 4]) for (const pz of [-3.4, 3.4]) addCyl(...at(px, pz), 4.9, -14.5, -10.7, { surface: 'cloth' });
      for (let px = -7.5; px <= 7.6; px += 2.5) addCyl(...at(px, 7.2), 1.4, -10.7, 13.5, { surface: 'cloth' });
    }
    T._mesh(new THREE.CylinderGeometry(29.5, 29.5, 0.8, 48), T.kit.m.timber, 0, -1.6, 0, { shade: false }); paint(T.scene.children.at(-1).geometry, '#6e3626'); // (the table top under its cloth, seen from below; it casts the shadow)
  },
  sushi: () => {
    addBox(-29, 29, -22, 22, F, -1.6, WOOD);
    for (const [x, z] of [[-15, 33], [0, 33], [15, 33], [-15, -33], [0, -33], [15, -33], [40, 8], [40, -8], [-40, 8], [-40, -8]]) { addCyl(x, z, 5, -13, -10.7, { surface: 'metal' }); addCyl(x, z, 0.9, F, -13, { surface: 'metal' }); addCyl(x, z, 4.4, F, F + 0.5, { surface: 'metal' }); }
  },
};
const PADS = {
  toast: [[39.5, 10.5, 23.5, 0, 10.5], [-39.5, -10.5, -23.5, 0, -10.5]],
  susan: [[0, 42, 0, 0.05, 26], [0, -42, 0, 0.05, -26]],
  sushi: [[41, 19.5, 25, 0, 15.5], [-41, -19.5, -25, 0, -15.5]],
};

function setPads(W, list) {
  for (const m of Object.values(W.padMeshes || {})) { W.scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose?.(); }
  W.pads.length = 0; W._pads(list);
}

export function putTable(W, id) {
  takeTable(W);
  const n = colliders.length, T = Object.create(W), S = new THREE.Group();
  S.name = `prop:${id}`; Object.assign(T, { mapId: id, scene: S, small: DATA[id], prop: null, gim: null, riding: null, stains: null, rideStains: null, mats: { rim: W.mats.rim }, burners: [], waters: [], honeys: [], pads: [] });
  const gim = withSeed(`map:${id}`, () => new LOOKS[id].Gimmick(table(T)));
  UNDER[id](T);
  S.updateMatrixWorld(true); bakeAO(S); T._feet(); contactShadows(S); T._mergeStatic();
  T.stains = new Stains(S, W.quality, 60000); if (T.riding) T.rideStains = new Stains(T.riding, W.quality, 60000);
  T.solids = colliders.slice(n);
  W.scene.add(S);
  W.prop = T; W.gim = gim; W.cover = T.cover; gim.begin(1, 4, true);
  T.padsWere = W.padList; setPads(W, [...W.padList, ...PADS[id]]);
  // the sun's shadows only round the table, so that they're sharp
  const sh = W.sun.shadow, C = sh.camera; T.sunWas = { left: C.left, right: C.right, top: C.top, bottom: C.bottom, normalBias: sh.normalBias };
  Object.assign(C, { left: -95, right: 95, top: 95, bottom: -95 }); C.updateProjectionMatrix(); sh.normalBias = 0.25;
  W.nav = null; W.shadowDirty = true; // (the bots' map: made again when one of them needs it)
  return T;
}

export function takeTable(W) {
  const T = W.prop; if (!T) return false;
  W.prop = W.gim = null; W.cover = undefined;
  W.scene.remove(T.scene); W._letGo(T.scene); dropColliders(T.solids); setPads(W, T.padsWere);
  const { normalBias, ...box } = T.sunWas; Object.assign(W.sun.shadow.camera, box); W.sun.shadow.camera.updateProjectionMatrix(); W.sun.shadow.normalBias = normalBias;
  W.nav = null; W.shadowDirty = true; return true;
}

// Is it on (or over) the table? p: a place. And: would it be in the way of one on the white floor?
export const onTable = (p) => p.y > F + 3 && Math.abs(p.x) < 46 && Math.abs(p.z) < 46;
export const inTheWay = (p) => p.y < F + 3 && Math.abs(p.x) < 47 && Math.abs(p.z) < 47;
// The nearest free place on the white floor, straight out from the middle.
export function outside(p, out) {
  const l = Math.hypot(p.x, p.z), dx = l > 0.5 ? p.x / l : 0, dz = l > 0.5 ? p.z / l : 1; out.set(p.x, F, p.z);
  for (let r = l; r < 80; r += 3) { out.set(dx * r, F, dz * r); if (groundHeight(out.x, out.z, -3) < F + 0.1 && !solidAt(out.clone().setY(F + 1), 1)) break; }
  return out;
}
