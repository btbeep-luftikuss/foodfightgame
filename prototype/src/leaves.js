// (1.9) The modes for a few (Save the Cake, Last Crumb) have a bigger table: a leaf folds out along each of its long sides, DEEP
// metres, with a little to hide behind on it. In every other mode they're away and the map is as it was. Made the first time a map
// needs them; the solid shapes, the bots' map, the splats and the spectator's map know whether they're out.
import * as THREE from 'three';
import { addBox, addCyl, withSeed } from './core.js';
import { bakeAO, contactShadows } from './look.js';
import { chip, paint, plank, join, turn, slab, jarGeo, mugGeo, plateGeo } from './world.js';

export const DEEP = 12;
// the table of each map: how far it reaches from the middle, how long a leaf is (half of it), how thick
const TABLES = { kitchen: { z: 32, x: 55, t: 2.2 }, backyard: { z: 34, x: 66, t: 3 }, restaurant: { z: 31, x: 66, t: 1.5 } };
const OAK = ['#d59a58', '#c98c4c', '#dda563', '#c58646'];

function make(W) {
  const T = TABLES[W.mapId], m = W._kit(), L = { meshes: [], cols: [], slabs: [], on: false, past(on) { for (const c of this.slabs) c.enabled = !on; } } /* (past, 1.9.2: flung up by a launch pad you go through them from below: you bumped your head and fell back on the pad) */, tmp = new THREE.Group();
  const put = (g, mat, x, y, z, cast = true) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; o.userData.world = o.userData.leaf = true; tmp.add(o); return o; };
  const solid = (c) => { L.cols.push(c); return c; };
  for (const s of [-1, 1]) {
    const z0 = T.z - 0.25, d = DEEP + 0.25, zc = s * (z0 + d / 2), w = T.x * 2;
    L.slabs.push(solid(addBox(-T.x, T.x, Math.min(s * (T.z - 1), s * (T.z + DEEP)), Math.max(s * (T.z - 1), s * (T.z + DEEP)), -T.t, 0, { surface: 'wood', counter: true })));
    if (W.mapId === 'kitchen') put(plank(chip(w, T.t, d, 0.5, 2), '#f2dcc0', { ox: 23, oz: s * 9 }), m.wood, 0, -T.t / 2, zc);
    else if (W.mapId === 'backyard') for (let i = 0; i < 2; i++) {
      const pw = d / 2, c = OAK[i + (s > 0 ? 2 : 0)];
      put(paint(chip(w, T.t, pw - 0.3, 0.34), c), m.wood, 0, -T.t / 2, s * (z0 + (i + 0.5) * pw));
    } else { // a cloth like the buffet's: ivory, a burgundy band, gold at its edge
      put(paint(chip(w, T.t, d, 0.35, 2), '#f1e6d2'), m.cloth, 0, -T.t / 2, zc);
      const band = []; for (const [k, c, h] of [[1.1, '#c79c55', 0.03], [1.5, '#8a2330', 0.034], [2.3, '#c79c55', 0.03]]) { const q = k === 1.5 ? 0.7 : 0.25; band.push(slab(w - 2.2, h, q, c).translate(0, h / 2, s * (d / 2 - k))); }
      put(join(band), m.cloth, 0, 0, zc, false);
    }
    // hinges over the join, and brackets that hold it up from below
    const H = [], B = [];
    for (let x = -T.x + 11; x <= T.x - 10; x += (T.x * 2 - 22) / 4) {
      H.push(slab(3.2, 0.05, 1.5, '#d9a84e').translate(x, 0.045, s * T.z));
      B.push(paint(chip(1.5, 1.5, 15.5, 0.25).rotateX(s * 0.82).translate(x, -T.t - 5.6, s * (T.z + 3.4)), W.mapId === 'kitchen' ? '#7f9a86' : '#9a6a3c'));
    }
    put(join(H), m.kMetal, 0, 0, 0, false); put(join(B), m.kGloss, 0, 0, 0, false);
  }
  // something to hide behind: a jar, a mug and a pile of plates on one leaf, the same the other way round on the other
  for (const s of [-1, 1]) {
    const z = s * (T.z + DEEP * 0.52), at = (x, r, h, g, y = 0) => { put(g, m.kGloss, x * s, y, z); solid(addCyl(x * s, z, r, 0, h, { surface: 'ceramic' })); };
    at(-34, 3.1, 8.2, jarGeo(3.1, 8, s > 0 ? '#c9563f' : '#7fa534', '#e0b04a', 26));
    at(4, 3.3, 6.2, mugGeo(3.3, 6.2, s > 0 ? '#e2b04c' : '#5b9aa8', 26));
    at(38, 5, 1.7, join([0, 1, 2].map((i) => plateGeo(5, 0.7, ['#4f93a0', '#d9705a', '#e0ad4a'][i], 32, i < 2).translate(0, i * 0.5, 0))));
  }
  tmp.updateMatrixWorld(true);
  bakeAO(tmp); contactShadows(tmp);
  for (const o of [...tmp.children]) { o.userData.leaf = true; o.updateMatrix(); o.matrixAutoUpdate = false; W.scene.add(o); o.updateMatrixWorld(true); L.meshes.push(o); }
  W.stains.extend(L.meshes);
  const R = W.regions[W.playerRegion], out = T.z + DEEP - 2;
  L.home = W.regions; L.wide = { ...W.regions, [W.playerRegion]: { ...R, minZ: -out, maxZ: out } };
  return L;
}

// Out with them, or away.
export function setLeaves(W, on) {
  if (!W || !TABLES[W.mapId] || (!on && !W.leaves) || (W.leaves?.on || false) === on) return;
  const L = W.leaves ||= withSeed(1, () => make(W));
  L.on = on; W.regions = on ? L.wide : L.home;
  for (const c of L.cols) c.enabled = on;
  for (const o of L.meshes) o.visible = on;
  W.stains.extra = on; W.shadowDirty = true;
  W.nav?.refresh?.();
}
