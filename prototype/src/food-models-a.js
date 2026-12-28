// Food models, part one: tomato, banana, carrot, chili, cookie, cucumber, and the pieces cut from them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geo, mat, once, SKIN, part } from './food-kit.js';
import { paintBy, ramp, rbox, juicy } from './look.js';

const _c = new THREE.Color();

export const FOODS_A = {
  tomato() { // (0.94, the bar for the others) soft lobes, a dimple for the stalk, blush round it, a curled leafy star
    const g = new THREE.Group();
    g.add(part(once(geo, 'tomato', () => {
      const s = new THREE.SphereGeometry(0.42, 30, 18), p = s.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), h = y / 0.42;
        const lobe = 1 + 0.028 * Math.cos(a * 5) * Math.min(1, r / 0.2) * (0.55 + 0.45 * h);
        p.setXYZ(i, x * lobe, y * 0.86 - 0.085 * Math.exp(-((r / 0.13) ** 2)) * Math.sign(h) * (h > 0 ? 1 : 0.35), z * lobe);
      }
      s.computeVertexNormals();
      return paintBy(s, (x, y, z, nx, ny, nz, c) => {
        const r = Math.hypot(x, z), h = y / 0.36, crease = 0.5 + 0.5 * Math.cos(Math.atan2(z, x) * 5);
        ramp(['#a80f1c', '#d81a1a', '#ee2a1c'], h * 0.5 + 0.5, c);
        if (h > 0.4) c.lerp(_c.set('#ff7a2a'), 0.55 * Math.max(0, 1 - r / 0.24)); // paler round the stalk
        c.multiplyScalar(0.93 + 0.07 * crease);
      });
    }), 'wet'));
    g.add(part(once(geo, 'tomatoLeaf', () => {
      const L = [];
      for (let k = 0; k < 6; k++) { // six curled leaves
        const s = new THREE.PlaneGeometry(1, 1, 2, 5).toNonIndexed(), p = s.attributes.position, len = 0.27 + 0.04 * ((k * 7) % 3 - 1);
        for (let i = 0; i < p.count; i++) {
          const u = p.getY(i) + 0.5, side = p.getX(i) * 2, w = 0.062 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.2)) * (1 - u * 0.25);
          p.setXYZ(i, side * w, 0.025 + 0.05 * Math.sin(u * 2.6) - 0.1 * u * u + Math.abs(side) * 0.012, 0.02 + u * len);
        }
        s.rotateY((k / 6) * Math.PI * 2 + 0.2 * Math.sin(k * 5)); L.push(s);
      }
      const st = new THREE.CylinderGeometry(0.02, 0.034, 0.13, 7, 2).toNonIndexed(), sp = st.attributes.position;
      for (let i = 0; i < sp.count; i++) sp.setX(i, sp.getX(i) + 0.03 * Math.max(0, sp.getY(i) / 0.065) ** 2);
      st.translate(0, 0.08, 0); L.push(st);
      const m = mergeGeometries(L); m.translate(0, 0.285, 0); m.computeVertexNormals();
      return paintBy(m, (x, y, z, nx, ny, nz, c) => ramp(['#5fb03a', '#3f9434', '#2a7434'], Math.hypot(x, z) / 0.3, c));
    }), 'leaf'));
    return g;
  },
  banana() {
    const g = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.55, 0.25, 0), new THREE.Vector3(-0.3, 0.02, 0), new THREE.Vector3(0, -0.06, 0),
      new THREE.Vector3(0.3, 0.02, 0), new THREE.Vector3(0.55, 0.25, 0),
    ]);
    const body = new THREE.Mesh(once(geo, 'banana', () => {
      const tg = new THREE.TubeGeometry(curve, 24, 0.13, 10, false);
      const pos = tg.attributes.position;
      // taper the ends
      for (let i = 0; i < pos.count; i++) {
        const u = (i / 11 | 0) / 24;
        const taper = 0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, Math.max(0, u)));
        const p = curve.getPointAt(Math.min(1, u));
        pos.setXYZ(i, p.x + (pos.getX(i) - p.x) * taper, p.y + (pos.getY(i) - p.y) * taper, pos.getZ(i) * taper);
      }
      tg.computeVertexNormals();
      return tg;
    }), once(mat, 'banana', () => new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.45 })));
    const tip = new THREE.Mesh(once(geo, 'bananaTip', () => new THREE.SphereGeometry(0.06, 8, 6)),
      once(mat, 'bananaTip', () => new THREE.MeshStandardMaterial({ color: '#4a3419', roughness: 0.8 })));
    tip.position.set(0.55, 0.25, 0);
    g.add(body, tip);
    return g;
  },
  peel() {
    const g = new THREE.Group();
    const m = once(mat, 'peel', () => new THREE.MeshStandardMaterial({ color: '#f5cf2f', roughness: 0.5, side: THREE.DoubleSide }));
    const pg = once(geo, 'peel', () => new THREE.SphereGeometry(0.5, 12, 6, 0, 0.9, 0, Math.PI / 2).scale(1, 0.25, 1.6));
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Mesh(pg, m);
      p.rotation.y = (i / 4) * Math.PI * 2;
      g.add(p);
    }
    const nub = new THREE.Mesh(once(geo, 'nub', () => new THREE.CylinderGeometry(0.1, 0.14, 0.2, 8)), once(mat, 'bananaTip', () => new THREE.MeshStandardMaterial({ color: '#4a3419' })));
    nub.position.y = 0.12;
    g.add(nub);
    return g;
  },
  bananaslice() { // a coin of banana with a yellow rim
    return new THREE.Mesh(once(geo, 'bananaSlice', () => new THREE.CylinderGeometry(0.24, 0.24, 0.1, 16)), [
      once(mat, 'banana', () => new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.45 })),
      once(mat, 'bananaFlesh', () => new THREE.MeshStandardMaterial({ color: '#fff1bf', roughness: 0.5 })),
      once(mat, 'bananaFlesh', () => new THREE.MeshStandardMaterial({ color: '#fff1bf', roughness: 0.5 })),
    ]);
  },
  carrot() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(once(geo, 'carrot', () => new THREE.ConeGeometry(0.17, 1.3, 14).rotateX(-Math.PI / 2)),
      once(mat, 'carrot', () => new THREE.MeshStandardMaterial({ color: '#ff7f11', roughness: 0.55 })));
    const leafMat = once(mat, 'leaf', () => new THREE.MeshStandardMaterial({ color: '#3f8f2f', roughness: 0.6 }));
    for (let i = 0; i < 3; i++) {
      const leaf = new THREE.Mesh(once(geo, 'cleaf', () => new THREE.ConeGeometry(0.05, 0.45, 4)), leafMat);
      leaf.position.set((i - 1) * 0.06, 0, 0.75);
      leaf.rotation.set(Math.PI / 2 - 0.3 + i * 0.2, 0, (i - 1) * 0.4);
      g.add(leaf);
    }
    g.add(body);
    return g;
  },
  tpcarrot() { // a glowing purple carrot
    const g = new THREE.Group();
    g.add(new THREE.Mesh(once(geo, 'carrot', () => new THREE.ConeGeometry(0.17, 1.3, 14).rotateX(-Math.PI / 2)),
      once(mat, 'tpcarrot', () => new THREE.MeshStandardMaterial({ color: '#b26bff', roughness: 0.35, emissive: '#7a2ad6', emissiveIntensity: 1.1 }))));
    const leafMat = once(mat, 'tpleaf', () => new THREE.MeshStandardMaterial({ color: '#f3c4ff', roughness: 0.5, emissive: '#c77dff', emissiveIntensity: 0.8 }));
    for (let i = 0; i < 3; i++) {
      const leaf = new THREE.Mesh(once(geo, 'cleaf', () => new THREE.ConeGeometry(0.05, 0.45, 4)), leafMat);
      leaf.position.set((i - 1) * 0.06, 0, 0.75);
      leaf.rotation.set(Math.PI / 2 - 0.3 + i * 0.2, 0, (i - 1) * 0.4);
      g.add(leaf);
    }
    return g;
  },
  chili() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(once(geo, 'chili', () => {
      const c = new THREE.ConeGeometry(0.15, 0.85, 14, 6).rotateX(-Math.PI / 2);
      const p = c.attributes.position;
      for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setY(i, p.getY(i) - 0.25 * (z + 0.42) ** 2); } // curl the tip
      c.computeVertexNormals();
      return c;
    }), once(mat, 'chili', () => new THREE.MeshPhysicalMaterial({ color: '#d4140e', roughness: 0.22, clearcoat: 1 })));
    const cap = new THREE.Mesh(once(geo, 'chiliCap', () => new THREE.CylinderGeometry(0.1, 0.16, 0.12, 8).rotateX(Math.PI / 2)), once(mat, 'leaf', () => new THREE.MeshStandardMaterial({ color: '#3f8f2f', roughness: 0.6 })));
    cap.position.z = 0.45;
    g.add(body, cap);
    return g;
  },
  cookie() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(once(geo, 'cookie', () => new THREE.CylinderGeometry(0.45, 0.42, 0.14, 24)), once(mat, 'cookie', () => new THREE.MeshStandardMaterial({ color: '#c98b45', roughness: 0.85 })));
    g.add(body);
    const chipG = once(geo, 'chip', () => new THREE.SphereGeometry(0.06, 6, 5)), chipM = once(mat, 'chip', () => new THREE.MeshStandardMaterial({ color: '#3b2112', roughness: 0.5 }));
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, r = 0.1 + (i % 3) * 0.1;
      const c = new THREE.Mesh(chipG, chipM);
      c.position.set(Math.cos(a) * r, 0.07, Math.sin(a) * r);
      g.add(c);
    }
    return g;
  },
  cucumber() { // (0.85) like the other foods: a smooth, glossy, gently curved green cucumber (a tapered tube, as the
    // banana), a few soft bumps, the tomato's and carrot's leaf green at the stalk end, a little yellow flower at the other;
    // its length along z
    const g = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.05, -0.62), new THREE.Vector3(0, 0.02, -0.3), new THREE.Vector3(0, 0.05, 0), new THREE.Vector3(0, 0.02, 0.3), new THREE.Vector3(0, -0.05, 0.62),
    ]);
    const body = new THREE.Mesh(once(geo, 'cuke3', () => {
      const tg = new THREE.TubeGeometry(curve, 24, 0.19, 14, false);
      const pos = tg.attributes.position;
      for (let i = 0; i < pos.count; i++) { // round off the ends
        const u = Math.min(1, ((i / 15) | 0) / 24), taper = Math.pow(Math.sin(Math.PI * u), 0.42) * 0.97 + 0.03;
        const p = curve.getPointAt(u);
        pos.setXYZ(i, p.x + (pos.getX(i) - p.x) * taper, p.y + (pos.getY(i) - p.y) * taper, p.z + (pos.getZ(i) - p.z) * taper);
      }
      tg.computeVertexNormals();
      return tg;
    }), once(mat, 'cuke3', () => new THREE.MeshPhysicalMaterial({ color: '#2f8a2c', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 })));
    g.add(body);
    const bump = once(mat, 'cukeBump3', () => new THREE.MeshPhysicalMaterial({ color: '#45a83a', roughness: 0.3, clearcoat: 1 }));
    const bg = once(geo, 'cukeBump3', () => new THREE.SphereGeometry(0.035, 8, 6));
    [[0.4, -0.35], [2.2, -0.15], [4.1, 0.05], [1.2, 0.2], [3.2, 0.36], [5.3, -0.42], [0.1, 0.42], [2.8, -0.48]].forEach(([ang, z]) => {
      const p = curve.getPointAt((z + 0.62) / 1.24), r = 0.19 * Math.pow(Math.sin(Math.PI * ((z + 0.62) / 1.24)), 0.42);
      const b = new THREE.Mesh(bg, bump); b.position.set(p.x + Math.cos(ang) * r, p.y + Math.sin(ang) * r, z); b.scale.set(1, 1, 1.4); g.add(b);
    });
    const leaf = once(mat, 'leaf', () => new THREE.MeshStandardMaterial({ color: '#3f8f2f', roughness: 0.6 })); // (the tomato's and carrot's leaves)
    const stalk = new THREE.Mesh(once(geo, 'cukeStalk3', () => new THREE.CylinderGeometry(0.035, 0.05, 0.12, 6).rotateX(Math.PI / 2)), leaf);
    stalk.position.set(0, -0.05, -0.66); g.add(stalk);
    const calyx = new THREE.Mesh(once(geo, 'cukeCalyx', () => new THREE.ConeGeometry(0.13, 0.08, 5).rotateX(-Math.PI / 2)), leaf);
    calyx.position.set(0, -0.05, -0.6); g.add(calyx);
    const flower = new THREE.Mesh(once(geo, 'cukeFlower3', () => new THREE.SphereGeometry(0.05, 10, 8)), once(mat, 'cukeFlower3', () => new THREE.MeshStandardMaterial({ color: '#ffd84a', roughness: 0.5 })));
    flower.position.set(0, -0.05, 0.63); flower.scale.set(1, 1, 0.6); g.add(flower);
    return g;
  },
  cukeslice() { // (0.84) a coin of cucumber: dark rind round the edge, pale flesh with a ring of seeds
    const face = once(mat, 'cukeFace', () => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = '#cfe8a0'; x.fillRect(0, 0, 64, 64);
      const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, '#eaf6c8'); gr.addColorStop(0.55, '#d8eda8'); gr.addColorStop(0.85, '#b9dc80'); gr.addColorStop(1, '#3f8a34');
      x.fillStyle = gr; x.beginPath(); x.arc(32, 32, 31, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fbfbe8';
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; x.beginPath(); x.ellipse(32 + Math.cos(a) * 11, 32 + Math.sin(a) * 11, 2.6, 1.4, a, 0, Math.PI * 2); x.fill(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 });
    });
    return new THREE.Mesh(once(geo, 'cukeSlice', () => new THREE.CylinderGeometry(0.2, 0.2, 0.07, 18)), [once(mat, 'cukeRind', () => new THREE.MeshStandardMaterial({ color: '#2b6e2a', roughness: 0.45 })), face, face]);
  },
};
