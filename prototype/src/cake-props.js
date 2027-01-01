// (1.6) Save the Cake's small things: the treats bugs drop, the present a champion carries, and what the power-ups put
// into the game (donuts, a gingerbread friend, gumdrops, meatballs). Each kind is one painted shape, drawn many at once.
import * as THREE from 'three';
import { sendFirst } from './core.js';
import { rbox } from './look.js';
import { cakeMaterial } from './cake-models.js';
import { put, ball, tube, done, round, mix, hue } from './bug-models.js';

const PI = Math.PI, SPR = ['#ff4f9a', '#ffd23c', '#4fc3ff', '#6fdc7f', '#ffffff', '#ff8a34'];
const MAKE = {
  donut() {
    const L = [];
    put(L, new THREE.TorusGeometry(0.36, 0.19, 12, 26), { rx: PI / 2, c: (x, y, z, nx, ny, nz, o) => mix(o, '#b9743a', '#f0bd74', (nz + 0.6) / 1.4) });
    put(L, new THREE.TorusGeometry(0.36, 0.2, 10, 30), { rx: PI / 2, at: [0, 0.035, 0], s: [1, 1, 0.94], c: (x, y, z, nx, ny, nz, o) => { const a = Math.atan2(x, y); if (nz > -0.62 + 0.3 * Math.sin(a * 7)) o.copy(hue('#d8a05c')); else mix(o, '#ff8fc4', '#ff5fa8', nz + 1); } });
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.28 + (i % 3) * 0.08; put(L, new THREE.CapsuleGeometry(0.02, 0.07, 2, 4), { rx: PI / 2, ry: i, at: [Math.sin(a) * r, 0.235 - Math.abs(r - 0.36) * 0.3, Math.cos(a) * r], c: SPR[i % 6] }); }
    return done(L);
  },
  buddy() { // a gingerbread friend
    const L = [], b = round('#9a5526', '#d98b4a', -0.6, 0.8), ice = '#fff8ee';
    put(L, ball(0.36, 16, 12), { s: [1, 0.98, 0.5], at: [0, 1.2, 0], c: b }); put(L, ball(0.36, 16, 12), { s: [0.96, 1.2, 0.5], at: [0, 0.68, 0], c: b });
    for (const sd of [-1, 1]) {
      put(L, tube([[sd * 0.2, 0.84, 0], [sd * 0.46, 0.8, -0.04], [sd * 0.64, 0.92, -0.08]], 0.14, 0.13, 5, 8), { c: b }); put(L, ball(0.14, 10, 8), { s: [1, 1, 0.9], at: [sd * 0.66, 0.93, -0.08], c: b });
      put(L, tube([[sd * 0.14, 0.42, 0], [sd * 0.2, 0.22, 0], [sd * 0.24, 0.1, -0.02]], 0.16, 0.15, 5, 8), { c: b }); put(L, ball(0.16, 10, 8), { s: [1, 0.8, 1.1], at: [sd * 0.24, 0.12, -0.04], c: b });
      put(L, new THREE.TorusGeometry(0.145, 0.028, 5, 12), { ry: PI / 2, rz: sd * 0.3, at: [sd * 0.54, 0.86, -0.06], c: ice }); put(L, new THREE.TorusGeometry(0.17, 0.028, 5, 12), { rx: PI / 2, at: [sd * 0.22, 0.22, 0], c: ice });
      put(L, ball(0.055, 8, 6), { at: [sd * 0.13, 1.27, -0.17], c: '#2a1520' }); put(L, ball(0.05, 7, 5), { s: [1, 0.7, 0.5], at: [sd * 0.22, 1.14, -0.15], c: '#ff8fa0' });
    }
    put(L, tube([[-0.13, 1.1, -0.17], [0, 1.03, -0.19], [0.13, 1.1, -0.17]], 0.024, 0.024, 6, 5), { c: ice });
    for (const [y, c] of [[0.86, '#ff4f7f'], [0.7, '#4fc3ff'], [0.54, '#6fdc7f']]) put(L, ball(0.055, 8, 6), { at: [0, y, -0.185], c });
    return done(L);
  },
  mine() { // a gumdrop with a fuse
    const L = [], pts = [[0.0001, 0], [0.42, 0]]; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI / 2; pts.push([0.45 * Math.cos(a) ** 0.8 + 0.0001, 0.06 + 0.56 * Math.sin(a)]); }
    put(L, new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 18), { c: (x, y, z, nx, ny, nz, o) => { mix(o, '#b31232', '#ff5f78', y * 1.6); if (Math.sin(x * 41 + y * 23) * Math.sin(z * 43 - y * 31) > 0.45) o.lerp(hue('#ffffff'), 0.75); } });
    put(L, tube([[0, 0.6, 0], [0.04, 0.72, 0.02], [0.12, 0.8, 0]], 0.03, 0.025, 4, 5), { c: '#fff3cf' }); put(L, ball(0.07, 7, 5), { at: [0.13, 0.82, 0], c: '#ffd447' });
    return done(L);
  },
  meatball() {
    const L = [], g = new THREE.SphereGeometry(1, 30, 20), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.045 * Math.sin(x * 9 + 1) * Math.sin(y * 8 + 2) + 0.04 * Math.sin(z * 11 + y * 5) + (y > 0.35 + 0.16 * Math.sin(Math.atan2(x, z) * 5) ? 0.05 : 0); P.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals();
    put(L, g, { c: (x, y, z, nx, ny, nz, o) => { if (y > 0.35 + 0.16 * Math.sin(Math.atan2(x, z) * 5)) mix(o, '#c01f18', '#ff5a3c', (ny + 0.1) / 1.1); else mix(o, '#5f2f18', '#a8643a', (ny + 0.7) / 1.5 + 0.18 * Math.sin(x * 17) * Math.sin(z * 19 + y * 7)); } });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.18 + 0.08 * i; put(L, ball(0.055, 5, 4), { s: [1.4, 0.5, 1], ry: i, at: [Math.sin(a) * r * 0.8, Math.sqrt(1.12 - r * r * 0.64), Math.cos(a) * r * 0.8], c: '#5fae3c' }); }
    return done(L);
  },
  gift() { // what a champion carries
    const L = [], box = '#3ec6b8', rib = '#ff5fa8';
    put(L, rbox(1.0, 0.72, 1.0, 0.08, 1), { at: [0, 0.38, 0], c: (x, y, z, nx, ny, nz, o) => { mix(o, '#1f8f88', box, (ny + 0.5) / 1.2 + y * 0.5); } });
    put(L, rbox(1.12, 0.2, 1.12, 0.06, 1), { at: [0, 0.8, 0], c: round('#2aa89c', '#7df0e2') });
    for (const r of [0, PI / 2]) { put(L, rbox(0.2, 0.74, 1.03, 0.03, 1), { ry: r, at: [0, 0.38, 0], c: rib }); put(L, rbox(0.22, 0.22, 1.15, 0.03, 1), { ry: r, at: [0, 0.8, 0], c: '#ff8fc4' }); }
    for (const sd of [-1, 1]) put(L, new THREE.TorusGeometry(0.19, 0.075, 8, 14), { s: [1.25, 0.9, 1], rz: sd * 0.45, at: [sd * 0.24, 1.06, 0], c: round('#e03f8c', '#ff9ed0') }); put(L, ball(0.12, 10, 8), { at: [0, 0.99, 0], c: '#ff8fc4' });
    return done(L);
  },
  freeze() { // an ice lolly
    const L = []; put(L, rbox(0.62, 1.0, 0.3, 0.14, 2), { at: [0, 0.98, 0], c: (x, y, z, nx, ny, nz, o) => { mix(o, '#3f9fe0', '#c8f1ff', y + 0.5 + nx * 0.2); if (y > 0.22) o.lerp(hue('#ffffff'), 0.7); } });
    put(L, rbox(0.15, 0.5, 0.09, 0.04, 1), { at: [0, 0.28, 0], c: '#e8c48a' }); for (const x of [-0.14, 0.14]) put(L, rbox(0.06, 0.6, 0.34, 0.03, 1), { at: [x, 0.9, 0], c: '#9fe0ff' });
    return done(L);
  },
  cookie() { // what the buddies throw
    const L = []; put(L, new THREE.CylinderGeometry(0.24, 0.26, 0.11, 14), { c: (x, y, z, nx, ny, nz, o) => mix(o, '#a8682e', '#e0a868', 0.5 + 0.5 * ny) });
    for (let i = 0; i < 6; i++) { const a = i * 2.4, r = 0.06 + 0.024 * i; for (const s of [-1, 1]) put(L, ball(0.036, 5, 4), { at: [Math.sin(a) * r, s * 0.055, Math.cos(a) * r], c: '#4a2614' }); }
    return done(L);
  },
  cream() { // a cream pie
    const L = []; put(L, new THREE.CylinderGeometry(0.62, 0.46, 0.26, 22), { at: [0, 0.4, 0], c: (x, y, z, nx, ny, nz, o) => { mix(o, '#b9743a', '#f0bd74', 0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 22)); } });
    for (const [y, r] of [[0.62, 0.5], [0.8, 0.36], [0.96, 0.2]]) put(L, new THREE.TorusGeometry(r * 0.62, r * 0.46, 8, 16), { rx: PI / 2, at: [0, y, 0], c: (x, yy, z, nx, ny, nz, o) => mix(o, '#ecd2bd', '#ffffff', 0.6 - nz * 0.5) });
    put(L, ball(0.14, 10, 8), { at: [0, 1.16, 0], c: round('#b3122a', '#ff5a6e') });
    return done(L);
  },
  party() { // a party popper
    const L = []; put(L, new THREE.CylinderGeometry(0.36, 0.09, 0.8, 18, 5), { rz: -0.35, at: [0.02, 0.62, 0], c: (x, y, z, nx, ny, nz, o) => o.copy(hue(Math.sin(y * 17 + Math.atan2(x, z) * 2) > 0 ? '#ff5fa8' : '#ffd447')) });
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.1 + 0.03 * i; put(L, i % 2 ? ball(0.065, 6, 5) : rbox(0.13, 0.05, 0.09, 0.01, 1), { rx: i, ry: i * 2, at: [0.2 + Math.sin(a) * r, 1.12 + 0.03 * i * Math.abs(Math.sin(i)), Math.cos(a) * r], c: SPR[i % 6] }); }
    return done(L);
  },
  magnet() { // it pulls the cake back
    const L = [], red = '#e8323f'; put(L, new THREE.TorusGeometry(0.36, 0.15, 10, 20, PI), { rz: PI, at: [0, 0.62, 0], c: round('#a81a2a', '#ff6a6a', -0.8, 0.8) });
    for (const sd of [-1, 1]) { put(L, new THREE.CylinderGeometry(0.15, 0.15, 0.3, 12), { at: [sd * 0.36, 0.76, 0], c: red }); put(L, new THREE.CylinderGeometry(0.155, 0.155, 0.2, 12), { at: [sd * 0.36, 1.0, 0], c: '#eef3fa' }); }
    for (const sd of [-1, 1]) put(L, tube([[sd * 0.36, 1.2, 0], [sd * 0.3, 1.32, 0], [sd * 0.42, 1.4, 0], [sd * 0.34, 1.52, 0]], 0.035, 0.03, 6, 5), { c: '#ffe04a' });
    return done(L);
  },
  feast() { // a roast leg
    const L = []; put(L, ball(0.42, 16, 12), { s: [1, 1.12, 1], at: [0.1, 0.92, 0], rz: 0.5, c: (x, y, z, nx, ny, nz, o) => mix(o, '#8c3f16', '#f0a04a', (ny + 0.5) / 1.3 + 0.1 * Math.sin(x * 15)) });
    put(L, tube([[-0.06, 0.66, 0], [-0.22, 0.42, 0], [-0.32, 0.26, 0]], 0.24, 0.09, 5, 9), { c: round('#8c3f16', '#e08f3e') }); put(L, tube([[-0.28, 0.32, 0], [-0.44, 0.1, 0]], 0.075, 0.07, 3, 7), { c: '#fff3dc' });
    for (const [x, y] of [[-0.52, 0.12], [-0.42, 0.02]]) put(L, ball(0.1, 8, 6), { at: [x, y + 0.02, 0], c: '#fff8ea' });
    return done(L);
  },
};
export const PROP_KINDS = Object.keys(MAKE);
const cache = {}, CAP = { donut: 34, buddy: 16, mine: 30, meatball: 10, cookie: 16 };
export const propGeometry = (k) => (cache[k] ||= MAKE[k]());
const _o = new THREE.Object3D();

// All of them, put out again every frame.
export class Props {
  constructor(scene) { this.scene = scene; this.M = {}; }
  add(kind, x, y, z, ry = 0, s = 1, rx = 0, rz = 0, sy = s) {
    let m = this.M[kind];
    if (!m) { const im = new THREE.InstancedMesh(propGeometry(kind), cakeMaterial(), CAP[kind] || 6); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.castShadow = kind === 'meatball'; im.count = 0; im.userData.noStain = true; this.scene.add(im); m = this.M[kind] = { im, n: 0 }; }
    if (m.n >= m.im.instanceMatrix.count) return;
    _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz, 'YXZ'); _o.scale.set(s, sy, s); _o.updateMatrix(); m.im.setMatrixAt(m.n++, _o.matrix);
  }
  flush() { for (const k in this.M) { const m = this.M[k], n = m.n; m.n = 0; m.im.count = n; m.im.visible = n > 0; if (n) sendFirst(m.im.instanceMatrix, n); } }
  clear() { for (const k in this.M) { this.M[k].n = 0; this.M[k].im.count = 0; this.M[k].im.visible = false; } }
}
