// The small maps of Last Crumb (2.0). Each is a table (or two) high up in a room, with nothing round it: off the edge means
// out of the round. Its shapes, food spots and numbers are in data.js (made from the plans by scripts/crumb-data.mjs), its
// looks and its gimmick in a file of its own (toast.js, susan.js, sushi.js), which gives:
//   { env, light, sky(x, w, h), ground or floor(x, w, h), look(K), Gimmick }
// The table's top is y = 0, its middle (0, 0), like the counters of the big maps; the room's floor is F, far below.
import * as THREE from 'three';
import { makeEnv } from '../look.js';
import { clamp, setStep, addBox, addCyl, FLOOR_Y } from '../core.js';
import { canvasTex, paint, mixHex, F } from '../world.js';
import { Kit, BIG, real } from './base.js';
import { Sheet } from './props.js';
import { DATA } from './data.js';
import { toast } from './toast.js';
import { susan } from './susan.js';
import { sushi } from './sushi.js';

export const LOOKS = { toast, susan, sushi };

// What holds each table up, and what stands round it: solid as well (2.1 in the Test World, 2.2
// everywhere). Nothing of it reaches out from under the edge: whoever falls, falls.
const WOOD = { surface: 'wood', counter: true }, B = BIG, L = FLOOR_Y / BIG;
const box = (x0, x1, z0, z1, y0, y1, o) => addBox(x0 * B, x1 * B, z0 * B, z1 * B, y0 * B, y1 * B, o), cyl = (x, z, r, y0, y1, o) => addCyl(x * B, z * B, r * B, y0 * B, y1 * B, o);
const UNDER = {
  toast: () => {
    for (const s of [-1, 1]) box(s * 18 - 9.75, s * 18 + 9.75, -23.75, 23.75, L, -2.2, WOOD);
    for (const x of [-3.3, 3.3]) for (const z of [-17, 17]) cyl(x, z, 2.5, L, -0.5, { surface: 'metal' });
    cyl(0, 0, 5.3, -2.5, -1, WOOD); for (let i = 0; i < 4; i++) for (let y = -2.5; y > L; y -= 4) { const a = (i + 0.5) * Math.PI / 2, d = 3.2 - y * 0.1; cyl(Math.cos(a) * d, -Math.sin(a) * d, 0.8, Math.max(L, y - 4), y, WOOD); } // (the stool under the plate)
    for (let i = 0; i < 16; i++) cyl(Math.cos(i * Math.PI / 8) * 4.6, Math.sin(i * Math.PI / 8) * 4.6, 0.9, -18.3, -17.7, WOOD);
  },
  susan: () => {
    for (const [r, a, b] of [[9, 0, 1.1], [8.2, 1.1, 1.9], [6.5, 1.9, 2.4], [3.4, 2.4, 16], [4.4, 16, 18], [6, 18, 20], [8, 20, -2 - L]]) cyl(0, 0, r, L + a, L + b, { surface: 'wood' });
    for (const [x, z] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { // the chairs: four legs, the seat, the back
      const a = Math.atan2(x, z), s = Math.sin(a), c = Math.cos(a), at = (px, pz) => [s * 49 + px * c + pz * s, c * 49 - px * s + pz * c];
      for (const [px, pz] of [[-7.6, -6.6], [7.6, -6.6], [-7.6, 6.6], [7.6, 6.6]]) cyl(...at(px, pz), 1, L, -14.5, { surface: 'wood' });
      for (const px of [-4, 4]) for (const pz of [-3.4, 3.4]) cyl(...at(px, pz), 4.9, -14.5, -10.7, { surface: 'cloth' });
      for (const px of [-7.2, 7.2]) for (const pz of [-6.2, 6.2]) cyl(...at(px, pz), 1.5, -14.5, -10.7, { surface: 'cloth' });
      for (let px = -7.5; px <= 7.6; px += 2.5) cyl(...at(px, 7.2), 1.4, -10.7, 13.5, { surface: 'cloth' });
    }
  },
  sushi: (visit) => {
    for (const k of [-1, 1]) { box(-21, 21, k * 18.3 - 3.7, k * 18.3 + 3.7, L, -1.6, WOOD); box(k * 21.6 - 7.4, k * 21.6 + 7.4, -14, 14, L, -1.6, WOOD); } box(-14.2, 14.2, -11, 11, L, -1.6, WOOD);
    if (visit) box(-14.2, 14.2, -14.6, 14.6, L, -1.6, WOOD); // (the two slits by the belt are open all the way down; in the Test World, where a fall isn't the end, they're a step deep)
    for (const x of [-21, 21]) for (const z of [-14, 14]) cyl(x, z, 7.6, L, -1.6, WOOD);
    for (const [x, z] of [[-15, 33], [0, 33], [15, 33], [-15, -33], [0, -33], [15, -33], [40, 8], [40, -8], [-40, 8], [-40, -8]]) { cyl(x, z, 5, -13, -10.7, { surface: 'metal' }); cyl(x, z, 4.4, L, L + 0.9, { surface: 'metal' }); cyl(x, z, 0.9, L, -13, { surface: 'metal' }); cyl(x, z, 4.4, L, L + 0.5, { surface: 'metal' }); }
  },
};

// The table itself: its solid shapes, its looks and its gimmick, built in the plan's metres in a group that makes them
// bigger (base.js BIG). What stands still is then hung in the world itself, for its shade and to be drawn in one piece.
export function table(W) {
  const D = DATA[W.mapId], L = LOOKS[W.mapId], K = new Kit(W, D, W.small), scene = W.scene, root = new THREE.Group(); root.scale.setScalar(BIG); scene.add(root);
  W.kit = K; K.hang = scene; K.sheet = new Sheet(L.sheet || 1024); W.scene = root; let gim; setStep(0.6 * BIG);
  try { L.look(K); K.rest(); gim = new L.Gimmick(K); UNDER[W.mapId](W.visit); } finally { W.scene = scene; }
  for (const o of [...root.children]) if (o.isMesh && o.userData.world && !o.userData.dyn) { o.position.multiplyScalar(BIG); o.scale.multiplyScalar(BIG); scene.add(o); }
  root.userData.dyn = true; return gim;
}

export function buildCrumb(W) {
  const D = DATA[W.mapId], L = LOOKS[W.mapId], R = W.real, q = W.quality;
  const S = W.small = real(W.mapId, D), B2 = 40 * BIG; W.plan = { cell: 1.25, minX: -B2, maxX: B2, minZ: -B2, maxZ: B2 }; // (nav.js)
  W.regions = { table: { minX: -30 * BIG, maxX: 30 * BIG, minZ: -26 * BIG, maxZ: 26 * BIG, top: 0, weight: 1 } }; W.regions.floor = W.regions.table; W.playerRegion = 'table';
  // the light: soft, from above, with the sun's shadows only over the table (so they're sharp)
  const B = L.light || {};
  R.background = new THREE.Color(D.back); R.fog = new THREE.Fog(D.back, 240, 720);
  R.environment?.dispose(); R.environment = makeEnv(W.renderer, L.env || 'kitchen'); R.environmentIntensity = B.env ?? 0.8;
  W.scene.add(new THREE.HemisphereLight(B.up || '#fff8ee', B.down || '#9a8794', B.soft ?? 1.25));
  const sun = new THREE.DirectionalLight(B.sun || '#ffeed6', B.power ?? 2.5); sun.position.set(...(B.from || [-38, 80, -42])); sun.target.position.set(0, 0, 0);
  W.scene.add(sun, sun.target); sun.castShadow = !!q.shadows; sun.shadow.mapSize.set(q.shadows || 2048, q.shadows || 2048);
  Object.assign(sun.shadow.camera, { left: -46 * BIG, right: 46 * BIG, top: 46 * BIG, bottom: -46 * BIG, near: 10, far: 220 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.2; W.sun = sun;
  const fill = new THREE.DirectionalLight(B.fill || '#cfe3ff', B.fillPower ?? 0.55); fill.position.set(40, 30, 50); W.scene.add(fill);
  // the room round it, out of focus: one soft picture on a dome, and the floor far below
  const far = { cast: false, receive: false, shade: false }, blur = (x, w, h) => {
    const c = document.createElement('canvas'), d = document.createElement('canvas'); c.width = w; c.height = h; d.width = w / 4; d.height = h / 4; const p = c.getContext('2d'), e = d.getContext('2d');
    L.sky(p, w, h); e.imageSmoothingQuality = x.imageSmoothingQuality = 'high'; e.drawImage(c, 0, 0, w / 4, h / 4); x.drawImage(d, 0, 0, w, h);
  };
  const dome = W._mesh(new THREE.SphereGeometry(300, 40, 24), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 512, blur), side: THREE.BackSide, fog: false, depthWrite: false }), 0, 0, 0, far); dome.renderOrder = -2; dome.userData.dyn = dome.userData.noStain = true;
  const G = L.ground || ['#4a3a34', '#8a7666']; // [under the table, out in the room]
  const fl = new THREE.RingGeometry(0, 290, 48, 10).rotateX(-Math.PI / 2), FL = L.floor; paint(fl, (x, y, z, c) => (FL ? c.set('#ffffff') : mixHex(G[0], G[1], clamp((Math.hypot(x, z) - 20) / 120, 0, 1), c)));
  if (FL) { const u = fl.attributes.uv, q = fl.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5 + q.getX(i) / 600, 0.5 - q.getZ(i) / 600); } // (a picture 600 m across)
  const ft = FL && canvasTex(1024, 1024, FL); if (ft) { ft.wrapS = ft.wrapT = THREE.MirroredRepeatWrapping; ft.anisotropy = 8; }
  const low = W._mesh(fl, new THREE.MeshBasicMaterial({ vertexColors: true, fog: !!FL, map: ft || null }), 0, F, 0, far); low.userData.dyn = low.userData.noStain = true;

  const gim = table(W);
  W._tide();
  W.spawnPoints = S.food.map((f) => new THREE.Vector3(...f.at));
  W.gim = gim; W.gim.begin(1, 4);
}
