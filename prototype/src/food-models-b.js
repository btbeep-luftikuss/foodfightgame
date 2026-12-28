// Food models, part two: ice, jelly, soda, cheese, grapes, melon, pineapple, berries, and the pieces cut from them.
import * as THREE from 'three';
import { geo, mat, once, SKIN, part } from './food-kit.js';
import { paintBy, ramp, rbox, juicy } from './look.js';

function canLabel() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#d7263d'; x.fillRect(0, 0, 256, 128);
  x.fillStyle = '#fff6e6';
  x.beginPath(); x.moveTo(0, 90); x.bezierCurveTo(80, 60, 170, 120, 256, 80); x.lineTo(256, 128); x.lineTo(0, 128); x.fill();
  x.font = '900 52px "Bagel Fat One", "Arial Black", sans-serif';
  x.textAlign = 'center'; x.fillText('FIZZ', 128, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function swissTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#ffcf40'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) {
    const r = 6 + Math.random() * 14;
    x.fillStyle = '#e6a91c';
    x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, r, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#f7bd2c';
    x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, r * 0.5, 0, Math.PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const FOODS_B = {
  ice() {
    return new THREE.Mesh(once(geo, 'ice', () => {
      const b = new THREE.BoxGeometry(0.6, 0.6, 0.6, 2, 2, 2);
      const p = b.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { // round the corners a bit
        v.fromBufferAttribute(p, i);
        v.lerp(v.clone().normalize().multiplyScalar(0.42), 0.35);
        p.setXYZ(i, v.x, v.y, v.z);
      }
      b.computeVertexNormals();
      return b;
    }), once(mat, 'ice', () => new THREE.MeshPhysicalMaterial({
      color: '#dff4ff', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.78, clearcoat: 1, ior: 1.31, emissive: '#1b3a4a', emissiveIntensity: 0.3,
    })));
  },
  soda() {
    const g = new THREE.Group();
    const label = once(mat, 'can', () => new THREE.MeshStandardMaterial({ map: canLabel(), metalness: 0.6, roughness: 0.28 }));
    const alu = once(mat, 'alu', () => new THREE.MeshStandardMaterial({ color: '#d9dde2', metalness: 1, roughness: 0.2 }));
    const body = new THREE.Mesh(once(geo, 'can', () => new THREE.CylinderGeometry(0.26, 0.26, 0.66, 24, 1, true)), label);
    const top = new THREE.Mesh(once(geo, 'canTop', () => new THREE.CylinderGeometry(0.22, 0.26, 0.08, 24)), alu);
    top.position.y = 0.37;
    const bot = new THREE.Mesh(once(geo, 'canBot', () => new THREE.CylinderGeometry(0.26, 0.22, 0.06, 24)), alu);
    bot.position.y = -0.36;
    g.add(body, top, bot);
    return g;
  },
  cheese() {
    const side = once(mat, 'cheeseRind', () => new THREE.MeshStandardMaterial({ color: '#f2b52a', roughness: 0.6 }));
    const face = once(mat, 'cheeseFace', () => new THREE.MeshStandardMaterial({ map: swissTex(), roughness: 0.55 }));
    const m = new THREE.Mesh(once(geo, 'cheese', () => new THREE.CylinderGeometry(0.75, 0.75, 0.46, 32)), [side, face, face]);
    return m;
  },
  grapes() {
    const g = new THREE.Group();
    const gm = once(mat, 'grape', () => new THREE.MeshPhysicalMaterial({ color: '#6b2a86', roughness: 0.3, clearcoat: 0.8, sheen: 0.6, sheenColor: new THREE.Color('#c9a4e0') }));
    const gg = once(geo, 'grape', () => new THREE.SphereGeometry(0.16, 12, 10));
    const rows = [[0.35, 1], [0.2, 3], [0.03, 4], [-0.14, 3], [-0.3, 2], [-0.44, 1]];
    for (const [y, n] of rows) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + y * 3, r = n > 1 ? 0.07 + n * 0.035 : 0;
        const s = new THREE.Mesh(gg, gm);
        s.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        g.add(s);
      }
    }
    const stem = new THREE.Mesh(once(geo, 'stem', () => new THREE.CylinderGeometry(0.025, 0.035, 0.25, 6)), once(mat, 'stem', () => new THREE.MeshStandardMaterial({ color: '#5a4a1a', roughness: 0.8 })));
    stem.position.y = 0.55;
    g.add(stem);
    return g;
  },
  grape() {
    return new THREE.Mesh(once(geo, 'grape', () => new THREE.SphereGeometry(0.16, 12, 10)),
      once(mat, 'grape', () => new THREE.MeshPhysicalMaterial({ color: '#6b2a86', roughness: 0.3, clearcoat: 0.8, sheen: 0.6, sheenColor: new THREE.Color('#c9a4e0') })));
  },
  watermelon() {
    return new THREE.Mesh(once(geo, 'melon', () => new THREE.SphereGeometry(0.8, 32, 20).scale(1, 0.88, 1.12)), once(mat, 'melon', () => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 128;
      const x = c.getContext('2d');
      x.fillStyle = '#3f8f3a'; x.fillRect(0, 0, 256, 128);
      x.fillStyle = '#1f5a24';
      for (let i = 0; i < 12; i++) { x.beginPath(); for (let y = 0; y <= 128; y += 8) x.lineTo(i * 21.3 + Math.sin(y * 0.2 + i) * 4, y); x.lineTo(i * 21.3 + 9, 128); x.lineTo(i * 21.3 + 9, 0); x.fill(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.35, clearcoat: 0.7 });
    }));
  },
  melonchunk() {
    const g = new THREE.Group();
    const flesh = new THREE.Mesh(once(geo, 'chunk', () => new THREE.CylinderGeometry(0.45, 0.45, 0.22, 12, 1, false, 0, Math.PI * 0.7)), [
      once(mat, 'rind', () => new THREE.MeshStandardMaterial({ color: '#2f7a30', roughness: 0.5 })),
      once(mat, 'pinkflesh', () => new THREE.MeshStandardMaterial({ color: '#f25a6a', roughness: 0.4 })),
      once(mat, 'pinkflesh', () => new THREE.MeshStandardMaterial({ color: '#f25a6a', roughness: 0.4 })),
    ]);
    g.add(flesh);
    return g;
  },
  cheesechunk() { // a little wedge of Swiss
    const side = once(mat, 'cheeseRind', () => new THREE.MeshStandardMaterial({ color: '#f2b52a', roughness: 0.6 }));
    const face = once(mat, 'cheeseFace', () => new THREE.MeshStandardMaterial({ map: swissTex(), roughness: 0.55 }));
    return new THREE.Mesh(once(geo, 'cheeseChunk', () => new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10, 1, false, 0, Math.PI * 0.45)), [side, face, face]);
  },
  pinechunk() { // a juicy pineapple chunk
    return new THREE.Mesh(once(geo, 'pineChunk', () => new THREE.BoxGeometry(0.36, 0.3, 0.3)),
      once(mat, 'pineFlesh', () => new THREE.MeshPhysicalMaterial({ color: '#ffd23a', roughness: 0.3, clearcoat: 0.6, emissive: '#5a3a00', emissiveIntensity: 0.15 })));
  },
  pineapple() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(once(geo, 'pine', () => new THREE.SphereGeometry(0.38, 16, 12).scale(1, 1.35, 1)), once(mat, 'pine', () => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d');
      x.fillStyle = '#d99a1e'; x.fillRect(0, 0, 128, 128);
      x.strokeStyle = '#8a5a10'; x.lineWidth = 3;
      for (let i = -128; i < 256; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 128, 128); x.stroke(); x.beginPath(); x.moveTo(i, 128); x.lineTo(i + 128, 0); x.stroke(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
    }));
    g.add(body);
    const leafM = once(mat, 'pineleaf', () => new THREE.MeshStandardMaterial({ color: '#4f9a3a', roughness: 0.6 }));
    const leafG = once(geo, 'pineleaf', () => new THREE.ConeGeometry(0.07, 0.5, 4));
    for (let i = 0; i < 7; i++) {
      const l = new THREE.Mesh(leafG, leafM);
      const a = (i / 7) * Math.PI * 2;
      l.position.set(Math.cos(a) * 0.06, 0.62, Math.sin(a) * 0.06);
      l.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
      g.add(l);
    }
    return g;
  },
  blueberry() { // a handful of blueberries
    const g = new THREE.Group();
    const bm = once(mat, 'berry', () => new THREE.MeshPhysicalMaterial({ color: '#3b4ea8', roughness: 0.35, sheen: 0.8, sheenColor: new THREE.Color('#aab8f0'), clearcoat: 0.3 }));
    const bg = once(geo, 'berryBig', () => new THREE.SphereGeometry(0.17, 12, 10));
    for (const [x, y, z] of [[0, 0, 0], [0.3, 0, 0.05], [-0.28, 0.02, 0.1], [0.05, 0.02, 0.3], [0.1, 0.26, 0.12], [-0.12, 0.02, -0.26]]) {
      const b = new THREE.Mesh(bg, bm); b.position.set(x, y, z); g.add(b);
    }
    return g;
  },
  berry() { // one blueberry in flight
    const g = new THREE.Group();
    g.add(new THREE.Mesh(once(geo, 'berry', () => new THREE.SphereGeometry(0.13, 10, 8)),
      once(mat, 'berry', () => new THREE.MeshPhysicalMaterial({ color: '#3b4ea8', roughness: 0.35, sheen: 0.8, sheenColor: new THREE.Color('#aab8f0'), clearcoat: 0.3 }))));
    const crown = new THREE.Mesh(once(geo, 'crown', () => new THREE.ConeGeometry(0.05, 0.05, 5)), once(mat, 'crown', () => new THREE.MeshStandardMaterial({ color: '#1d2340' })));
    crown.position.y = 0.13; crown.rotation.x = Math.PI;
    g.add(crown);
    return g;
  },
  icestorm() { // a snowball of ice cubes
    const g = new THREE.Group();
    const cube = FOODS_B.ice;
    const pts = [[0, 0, 0], [0.42, 0.1, 0.05], [-0.4, 0.05, 0.12], [0.05, 0.42, -0.1], [0.08, -0.38, 0.1], [0.1, 0.05, 0.42], [-0.05, 0.1, -0.42], [0.3, 0.3, 0.3], [-0.3, -0.25, -0.28]];
    pts.forEach(([x, y, z], i) => {
      const c = cube();
      c.position.set(x, y, z); c.rotation.set(i * 1.3, i * 0.7, i * 2.1); c.scale.setScalar(i ? 0.72 : 0.9);
      g.add(c);
    });
    const core = new THREE.Mesh(once(geo, 'stormCore', () => new THREE.SphereGeometry(0.42, 16, 12)), once(mat, 'stormCore', () => new THREE.MeshBasicMaterial({ color: '#c9f0ff' })));
    g.add(core);
    return g;
  },
  juiceball() { // a wobbling ball of grape juice with a few grapes caught in it
    const g = new THREE.Group();
    g.add(new THREE.Mesh(once(geo, 'juiceball', () => new THREE.SphereGeometry(0.8, 28, 20)),
      once(mat, 'juice', () => new THREE.MeshPhysicalMaterial({ color: '#7a2a9a', roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#2a0838', emissiveIntensity: 0.6, sheen: 0.5, sheenColor: new THREE.Color('#e6b8ff') }))));
    const gm = once(mat, 'grape', () => new THREE.MeshPhysicalMaterial({ color: '#6b2a86', roughness: 0.3, clearcoat: 0.8, sheen: 0.6, sheenColor: new THREE.Color('#c9a4e0') }));
    for (const [x, y, z] of [[0.55, 0.45, 0.2], [-0.5, 0.35, 0.4], [0.1, -0.6, 0.5], [-0.3, -0.4, -0.6], [0.45, 0.1, -0.6]]) {
      const b = new THREE.Mesh(once(geo, 'grape', () => new THREE.SphereGeometry(0.16, 12, 10)), gm);
      b.position.set(x, y, z);
      g.add(b);
    }
    return g;
  },
  jelly() {
    return new THREE.Mesh(once(geo, 'jelly', () => {
      const b = new THREE.BoxGeometry(0.62, 0.62, 0.62, 3, 3, 3);
      const p = b.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.lerp(v.clone().normalize().multiplyScalar(0.44), 0.4); p.setXYZ(i, v.x, v.y, v.z); }
      b.computeVertexNormals();
      return b;
    }), once(mat, 'jelly', () => new THREE.MeshPhysicalMaterial({ color: '#5fd35a', roughness: 0.08, transparent: true, opacity: 0.8, clearcoat: 1, emissive: '#1d5a18', emissiveIntensity: 0.35 })));
  },
};
