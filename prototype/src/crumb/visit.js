// (2.1) A small map of Last Crumb, set down in the middle of the Test World: its table with everything on it, solid and
// with its gimmick working, standing on the white floor; and taken away again. It is built the way the map itself is, but
// with a stand-in for the world (the same world with a scene, materials and lists of its own), so the Test World keeps
// its floor, its walls and its light. world.prop is the stand-in, world.gim the map's gimmick.
import * as THREE from 'three';
import { addBox, addCyl, colliders, dropColliders, groundHeight, solidAt, withSeed, setStep } from '../core.js';
import { bakeAO, contactShadows } from '../look.js';
import { Stains } from '../stains.js';
import { F, paint } from '../world.js';
import { DATA } from './data.js';
import { table } from './build.js';
import { BIG, real } from './base.js';

// The launch pads back up to the table: [x, z, where it lands you: x, y, z], in the plan's metres.
const B = BIG, PADS = {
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
  S.name = `prop:${id}`; Object.assign(T, { mapId: id, visit: true, scene: S, small: real(id, DATA[id]), prop: null, gim: null, riding: null, stains: null, rideStains: null, mats: { rim: W.mats.rim }, burners: [], waters: [], honeys: [], pads: [] });
  const gim = withSeed(`map:${id}`, () => table(T));
  S.updateMatrixWorld(true); bakeAO(S); T._feet(); contactShadows(S); T._mergeStatic();
  T.stains = new Stains(S, W.quality, 60000); if (T.riding) T.rideStains = new Stains(T.riding, W.quality, 60000);
  T.solids = colliders.slice(n);
  W.scene.add(S);
  W.prop = T; W.gim = gim; gim.begin(1, 4, true);
  T.padsWere = W.padList; setPads(W, [...W.padList, ...PADS[id].map((p) => p.map((q) => q * B))]);
  // the sun's shadows only round the table, so that they're sharp
  const sh = W.sun.shadow, C = sh.camera; T.sunWas = { left: C.left, right: C.right, top: C.top, bottom: C.bottom, normalBias: sh.normalBias };
  Object.assign(C, { left: -120, right: 120, top: 120, bottom: -120 }); C.updateProjectionMatrix(); sh.normalBias = 0.3;
  W.nav = null; W.shadowDirty = true; // (the bots' map: made again when one of them needs it)
  return T;
}

export function takeTable(W) {
  const T = W.prop; if (!T) return false;
  W.prop = W.gim = null; setStep(0.6);
  W.scene.remove(T.scene); W._letGo(T.scene); dropColliders(T.solids); setPads(W, T.padsWere);
  const { normalBias, ...box } = T.sunWas; Object.assign(W.sun.shadow.camera, box); W.sun.shadow.camera.updateProjectionMatrix(); W.sun.shadow.normalBias = normalBias;
  W.nav = null; W.shadowDirty = true; return true;
}

// Is it on (or over) the table? p: a place. And: would it be in the way of one on the white floor?
export const onTable = (p) => p.y > F + 3 && Math.abs(p.x) < 46 * B && Math.abs(p.z) < 46 * B;
export const inTheWay = (p) => p.y < F + 3 && Math.abs(p.x) < 47 * B && Math.abs(p.z) < 47 * B;
// The nearest free place on the white floor, straight out from the middle.
export function outside(p, out) {
  const l = Math.hypot(p.x, p.z), dx = l > 0.5 ? p.x / l : 0, dz = l > 0.5 ? p.z / l : 1; out.set(p.x, F, p.z);
  for (let r = l; r < 80 * B; r += 3) { out.set(dx * r, F, dz * r); if (groundHeight(out.x, out.z, -3) < F + 0.1 && !solidAt(out.clone().setY(F + 1), 1)) break; }
  return out;
}
