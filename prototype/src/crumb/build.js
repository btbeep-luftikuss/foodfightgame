// The small maps of Last Crumb (2.0). Each is a table (or two) high up in a room, with nothing round it: off the edge means
// out of the round. Its shapes, food spots and numbers are in data.js (made from the plans by scripts/crumb-data.mjs), its
// looks and its gimmick in a file of its own (toast.js, susan.js, sushi.js), which gives:
//   { env, light, sky(x, w, h), ground or floor(x, w, h), look(K), Gimmick }
// The table's top is y = 0, its middle (0, 0), like the counters of the big maps; the room's floor is F, far below.
import * as THREE from 'three';
import { makeEnv } from '../look.js';
import { clamp } from '../core.js';
import { canvasTex, paint, mixHex, F } from '../world.js';
import { Kit } from './base.js';
import { Sheet } from './props.js';
import { DATA } from './data.js';
import { toast } from './toast.js';
import { susan } from './susan.js';
import { sushi } from './sushi.js';

export const LOOKS = { toast, susan, sushi };

// The table itself: its solid shapes, its looks and what hides you.
export function table(W) {
  const D = DATA[W.mapId], L = LOOKS[W.mapId], K = new Kit(W, D); W.kit = K; W.cover = []; K.sheet = new Sheet(L.sheet || 1024);
  L.look(K); K.rest();
  for (const c of D.cover) { const [id, round, x, z, w, d, y, h] = c, hw = round ? w : w / 2, hd = round ? w : d / 2; W.cover.push({ id, x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd, y0: y, y1: y + h }); }
  return K;
}

export function buildCrumb(W) {
  const D = DATA[W.mapId], L = LOOKS[W.mapId], R = W.real, q = W.quality;
  W.small = D; W.plan = { cell: 1, minX: -40, maxX: 40, minZ: -40, maxZ: 40 }; // (nav.js)
  W.regions = { table: { minX: -30, maxX: 30, minZ: -26, maxZ: 26, top: 0, weight: 1 } }; W.regions.floor = W.regions.table; W.playerRegion = 'table';
  // the light: soft, from above, with the sun's shadows only over the table (so they're sharp)
  const B = L.light || {};
  R.background = new THREE.Color(D.back); R.fog = new THREE.Fog(D.back, 240, 720);
  R.environment?.dispose(); R.environment = makeEnv(W.renderer, L.env || 'kitchen'); R.environmentIntensity = B.env ?? 0.8;
  W.scene.add(new THREE.HemisphereLight(B.up || '#fff8ee', B.down || '#9a8794', B.soft ?? 1.25));
  const sun = new THREE.DirectionalLight(B.sun || '#ffeed6', B.power ?? 2.5); sun.position.set(...(B.from || [-38, 80, -42])); sun.target.position.set(0, 0, 0);
  W.scene.add(sun, sun.target); sun.castShadow = !!q.shadows; sun.shadow.mapSize.set(q.shadows || 2048, q.shadows || 2048);
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 20, far: 190 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.14; W.sun = sun;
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

  const K = table(W);
  W._tide();
  W.spawnPoints = D.food.map((f) => new THREE.Vector3(...f.at));
  W.gim = new L.Gimmick(K); W.gim.begin(1, 4);
}
