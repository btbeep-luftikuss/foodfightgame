// (1.6) The bugs of Save the Cake: what they look like. Each kind is one shape, painted on its corners and drawn many at
// once (bugs.js). Legs and wings move in the shader: every corner knows how far down a leg it is (anim.x), which leg's
// turn it is (anim.y) and how far out on a wing (anim.z). They look down -z, like the Titans, feet at y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paintBy, juicy, rbox } from './look.js';

const PI = Math.PI;
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
const hues = new Map();
const hue = (h) => { let c = hues.get(h); if (!c) hues.set(h, c = new THREE.Color(h)); return c; };
const mix = (out, a, b, t) => out.copy(hue(a)).lerp(hue(b), Math.min(1, Math.max(0, t)));
// lighter on top, darker below: reads as round in any light
const round = (a, b, lo = -0.6, hi = 0.8) => (x, y, z, nx, ny, nz, c) => mix(c, a, b, (ny - lo) / (hi - lo));

// One piece: painted, turned, put in place; leg / wing: how much each corner moves (a number or a function of x, y, z).
function put(L, g, { c = '#ffffff', at = null, rx = 0, ry = 0, rz = 0, s = null, leg = 0, ph = 0, wing = 0 } = {}) {
  if (g.index === null) { const n = g.attributes.position.count, ix = new Uint16Array(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); }
  g.deleteAttribute('uv');
  paintBy(g, typeof c === 'function' ? c : (x, y, z, nx, ny, nz, o) => o.copy(hue(c)));
  if (s) g.scale(s[0], s[1], s[2]);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
  if (at) g.translate(at[0], at[1], at[2]);
  const P = g.attributes.position, n = P.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    a[i * 3] = typeof leg === 'function' ? leg(x, y, z) : leg; a[i * 3 + 1] = ph; a[i * 3 + 2] = typeof wing === 'function' ? wing(x, y, z) : wing;
  }
  g.setAttribute('anim', new THREE.BufferAttribute(a, 3));
  L.push(g); return g;
}
const ball = (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
// A tube through a few points, thinner toward its end.
function tube(pts, r0, r1, seg = 6, rad = 5) {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.35);
  const g = new THREE.TubeGeometry(cv, seg, 1, rad, false), P = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    cv.getPointAt(i / seg, v); const r = r0 + (r1 - r0) * (i / seg);
    for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; P.setXYZ(k, v.x + (P.getX(k) - v.x) * r, v.y + (P.getY(k) - v.y) * r, v.z + (P.getZ(k) - v.z) * r); }
  }
  g.computeVertexNormals();
  return g;
}
// Six legs in two threes, as insects walk. zs: where along the body; hip, knee, foot: [x, y] from the middle.
function legs(L, { zs = [-0.28, 0, 0.28], hip = [0.16, 0.42], knee = [0.52, 0.62], foot = [0.78, 0], fan = 1.5, r = 0.05, c = '#3a1c18', tip = null }) {
  zs.forEach((z, i) => [-1, 1].forEach((sd) => {
    const y0 = hip[1];
    put(L, tube([[sd * hip[0], hip[1], z * 0.7], [sd * knee[0], knee[1], z * fan], [sd * foot[0], foot[1] + r * 0.6, z * fan * 1.35]], r, r * 0.6), {
      c: tip ? (x, y, zz, nx, ny, nz, o) => mix(o, tip, c, y / (y0 * 0.55)) : c,
      leg: (x, y) => Math.min(1, Math.max(0, (Math.abs(x) - hip[0]) / (foot[0] - hip[0]))), ph: ((i + (sd > 0 ? 1 : 0)) % 2) * PI + i * 0.35,
    });
  }));
}
// Two big round eyes with lids that make them look up to no good.
function eyes(L, { x = 0.15, y, z, r = 0.14, look = 0, lid = null, mad = 0.45, white = '#fffdf4', pupil = '#1b1216', big = 0.62, out = 0.2 }) {
  for (const sd of [-1, 1]) {
    put(L, ball(r, 10, 8), { c: white, at: [sd * x, y, z] });
    put(L, ball(r * big, 8, 6), { c: pupil, at: [sd * (x + r * out * 0.4), y + r * look, z - r * (1.045 - big * 0.8)], s: [1, 1.12, 0.8] });
    put(L, ball(r * 0.2, 6, 4), { c: '#ffffff', at: [sd * x + r * 0.22, y + r * (look + 0.36), z - r * 1.0] });
    if (lid) put(L, new THREE.SphereGeometry(r * 1.1, 10, 4, 0, PI * 2, 0, PI * 0.42), { c: lid, rz: sd * mad, at: [sd * x, y + r * 0.02, z], rx: 0 });
  }
}
const antennae = (L, { x = 0.1, y, z, up = 0.42, fwd = 0.3, c = '#3a1c18', knob = null, r = 0.028 }) => {
  for (const sd of [-1, 1]) {
    put(L, tube([[sd * x, y, z], [sd * (x + 0.1), y + up * 0.8, z - fwd * 0.3], [sd * (x + 0.16), y + up, z - fwd]], r, r * 0.7, 5, 4), { c });
    put(L, ball(r * 2.1, 6, 5), { c: knob || c, at: [sd * (x + 0.16), y + up, z - fwd] });
  }
};
const done = (L) => { const g = mergeGeometries(L); g.computeBoundingSphere(); g.computeBoundingBox(); return g; };

// ---------------------------------------------------------------- the bugs
const MAKE = {
  // A jam-red ant: three round parts, stripes on its behind, a cheeky look.
  ant(dark = '#7d2032', lit = '#e2574c', leg = '#4a1626', jaw = 1, band = '#ffd9a0', lidC = '#a52c3c') {
    const L = [];
    put(L, ball(0.36, 14, 10), { s: [0.92, 0.86, 1.18], at: [0, 0.5, 0.52], rx: -0.18, c: (x, y, z, nx, ny, nz, o) => { mix(o, dark, lit, (ny + 0.5) / 1.3); if (z > 0.02 && Math.sin(z * 26) > 0.45) o.lerp(hue(band), 0.75); } });
    put(L, ball(0.2, 10, 8), { s: [0.95, 0.9, 1.15], at: [0, 0.44, 0.08], c: round(dark, lit) });
    put(L, ball(0.31, 14, 10), { s: [1.05, 0.92, 0.92], at: [0, 0.6, -0.38], c: round(dark, lit) });
    eyes(L, { x: 0.15, y: 0.7, z: -0.56, r: 0.13, lid: lidC, mad: jaw > 1 ? 0.75 : 0.5 });
    for (const sd of [-1, 1]) put(L, new THREE.ConeGeometry(0.05 * jaw, 0.2 * jaw, 6), { c: '#ffe0b0', rx: -PI / 2, rz: 0, ry: sd * (jaw > 1 ? -0.35 : 0.5), at: [sd * 0.1 * jaw, 0.45, -0.68 - (jaw - 1) * 0.1] });
    antennae(L, { x: 0.1, y: 0.86, z: -0.44, c: leg, knob: lit });
    legs(L, { zs: [-0.2, 0.06, 0.3], hip: [0.12, 0.42], knee: [0.46, 0.66], foot: [0.72, 0], c: leg });
    return done(L);
  },
  // A fire ant: bigger, dark violet, with jaws. It comes for you, not for the cake.
  soldier() { return MAKE.ant('#3a2166', '#8a5cf0', '#26143f', 1.9, '#ff9a3a', '#2b1650'); },
  // A fruit fly: a fat blue body, huge orange eyes, two pairs of wings that blur.
  fly() {
    const L = [], dark = '#1d4e78', lit = '#46b4d8';
    put(L, ball(0.36, 14, 10), { s: [0.95, 0.92, 1.25], at: [0, 0.55, 0.3], rx: 0.2, c: (x, y, z, nx, ny, nz, o) => { mix(o, dark, lit, (ny + 0.5) / 1.3); if (z > 0.05 && Math.sin(z * 22 + 0.6) > 0.5) o.lerp(hue('#103350'), 0.7); } });
    put(L, ball(0.3, 12, 9), { s: [1.1, 0.95, 0.9], at: [0, 0.64, -0.24], c: round(dark, lit) });
    for (const sd of [-1, 1]) {
      put(L, ball(0.22, 12, 9), { s: [0.85, 1.05, 0.9], at: [sd * 0.2, 0.76, -0.42], c: (x, y, z, nx, ny, nz, o) => { mix(o, '#b8321e', '#ff9b3d', (ny + 0.6) / 1.4); if (Math.sin(y * 60) * Math.sin(x * 60) > 0.55) o.multiplyScalar(0.8); } });
      put(L, ball(0.05, 6, 5), { c: '#ffffff', at: [sd * 0.2 + 0.05, 0.9, -0.58] });
      for (const [z, len, w, tilt] of [[-0.02, 0.98, 0.34, 0.1], [0.26, 0.7, 0.26, -0.35]]) {
        put(L, ball(1, 10, 4), { s: [len / 2, 0.018, w / 2], ry: sd * -tilt, at: [sd * (0.16 + len / 2), 0.9, z], c: (x, y, zz, nx, ny, nz, o) => mix(o, '#ffffff', '#a9dcf2', Math.abs(zz) * 1.1), wing: (x) => sd * Math.max(0, Math.abs(x) - 0.14) });
      }
    }
    put(L, tube([[0, 0.56, -0.46], [0, 0.42, -0.6], [0, 0.34, -0.72]], 0.05, 0.07, 4, 6), { c: '#17364f' });
    legs(L, { zs: [-0.12, 0.08, 0.26], hip: [0.12, 0.42], knee: [0.34, 0.34], foot: [0.36, 0.08], fan: 1.3, r: 0.032, c: '#17364f' });
    return done(L);
  },
  // A corn kernel on legs: hit it and it goes pop.
  kernel() {
    const L = [], lit = '#ffd84a', dark = '#e09410';
    put(L, ball(0.46, 16, 12), { s: [0.94, 1.12, 0.84], at: [0, 0.72, 0], c: (x, y, z, nx, ny, nz, o) => { mix(o, dark, lit, (y + 0.4) / 0.75); if (y < -0.2) o.lerp(hue('#fff3cf'), Math.min(1, (-0.2 - y) * 5)); if (ny > 0.55 && nz < 0.4) o.lerp(hue('#ffef9c'), 0.5); } });
    put(L, new THREE.ConeGeometry(0.13, 0.2, 8), { c: '#fff3cf', at: [0, 1.28, 0.02], rz: 0.2 });
    eyes(L, { x: 0.17, y: 0.82, z: -0.33, r: 0.15, big: 0.45, out: 0.1 });
    put(L, ball(0.09, 8, 6), { s: [1.2, 0.8, 0.5], c: '#6b1f12', at: [0, 0.56, -0.38] }); // (its mouth: an oh-no)
    for (const sd of [-1, 1]) put(L, ball(0.07, 6, 5), { s: [1, 0.6, 0.4], c: '#ff9c6a', at: [sd * 0.3, 0.66, -0.31] });
    legs(L, { zs: [-0.14, 0.02, 0.18], hip: [0.2, 0.36], knee: [0.46, 0.44], foot: [0.6, 0], r: 0.05, c: '#a8640c' });
    return done(L);
  },
  // A beetle behind a bottle cap: nothing gets through from the front.
  beetle() {
    const L = [], dark = '#14603e', lit = '#4fcf7a';
    put(L, ball(0.62, 16, 10), { s: [0.95, 0.78, 1.1], at: [0, 0.62, 0.24], c: (x, y, z, nx, ny, nz, o) => { mix(o, dark, lit, (ny + 0.4) / 1.3); if (Math.abs(x) < 0.035 && ny > -0.1) o.copy(hue('#0b3a26')); const d = Math.hypot(Math.abs(x) - 0.3, (z - 0.12) * 0.9); if (d < 0.13 && ny > 0) o.copy(hue('#f7e36b')); } });
    put(L, ball(0.36, 12, 9), { s: [1.05, 0.85, 0.8], at: [0, 0.6, -0.46], c: round('#0d3b28', '#2f9e60') });
    eyes(L, { x: 0.19, y: 0.84, z: -0.62, r: 0.15, lid: '#1c7a4c', mad: 0.55 });
    legs(L, { zs: [-0.32, 0.08, 0.44], hip: [0.36, 0.44], knee: [0.8, 0.58], foot: [1.02, 0], fan: 1.35, r: 0.075, c: '#0d3b28' });
    return done(L);
  },
  // The bottle cap (a thing of its own: it comes off when the beetle tips over).
  cap() {
    const L = [], R = 0.82, n = 21;
    put(L, new THREE.CylinderGeometry(R * 0.86, R * 0.9, 0.1, 28, 1), { rx: PI / 2, c: (x, y, z, nx, ny, nz, o) => { const d = Math.hypot(x, z); o.copy(hue(d < R * 0.3 ? '#fff4dc' : d < R * 0.42 ? '#c81f2c' : d < R * 0.62 ? '#fff4dc' : '#e23b3b')); }, at: [0, 0, -0.05] });
    // the face again as rings, so the paint has corners to sit on
    for (const [r0, r1, c] of [[0, 0.26, '#fff4dc'], [0.26, 0.36, '#c81f2c'], [0.36, 0.55, '#fff4dc'], [0.55, 0.72, '#e23b3b']]) put(L, new THREE.RingGeometry(r0, r1, 28), { ry: PI, at: [0, 0, -0.106], c });
    const rim = new THREE.CylinderGeometry(R * 0.9, R * 1.06, 0.26, n * 4, 1, true), P = rim.attributes.position;
    for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), k = P.getY(i) < 0 ? 1 + 0.055 * Math.cos(a * n) : 1; P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); }
    rim.computeVertexNormals();
    put(L, rim, { rx: PI / 2 + PI, c: (x, y, z, nx, ny, nz, o) => mix(o, '#b51a24', '#ff6a5e', y * 3 + 0.5), at: [0, 0, 0.06] });
    put(L, new THREE.CircleGeometry(R * 0.95, 24), { at: [0, 0, 0.03], c: '#c9ced6' });
    return done(L);
  },
  // A stink bug with full cheeks: it spits from far away.
  spitter() {
    const L = [], dark = '#4d7a1c', lit = '#b9e04c';
    put(L, ball(0.5, 14, 10), { s: [1.05, 0.78, 1.15], at: [0, 0.56, 0.3], c: (x, y, z, nx, ny, nz, o) => { mix(o, dark, lit, (ny + 0.5) / 1.3); const s = Math.sin(x * 11 + 0.8) * Math.sin(z * 9 + 0.4); if (s > 0.52 && ny > 0) o.copy(hue('#8b4fc0')); } });
    put(L, ball(0.36, 14, 10), { s: [1.1, 0.95, 0.95], at: [0, 0.68, -0.36], c: round(dark, lit) });
    for (const sd of [-1, 1]) put(L, ball(0.2, 10, 8), { at: [sd * 0.26, 0.56, -0.52], c: round('#86b52c', '#e4f58e') }); // cheeks
    put(L, new THREE.CylinderGeometry(0.13, 0.1, 0.3, 12, 1, true), { rx: PI / 2 + 0.25, at: [0, 0.66, -0.78], c: '#6fa024' });
    put(L, new THREE.TorusGeometry(0.13, 0.04, 6, 12), { rx: 0.25, at: [0, 0.7, -0.92], c: '#d9f07c' });
    put(L, new THREE.CircleGeometry(0.115, 10), { ry: PI, rx: 0, at: [0, 0.695, -0.9], c: '#4a2560' });
    eyes(L, { x: 0.19, y: 0.96, z: -0.48, r: 0.14, lid: '#7fae2a', mad: 0.35 });
    antennae(L, { x: 0.1, y: 1.0, z: -0.3, up: 0.36, fwd: 0.12, c: '#3d5e18', knob: '#8b4fc0', r: 0.032 });
    legs(L, { zs: [-0.3, 0.06, 0.4], hip: [0.28, 0.42], knee: [0.66, 0.6], foot: [0.9, 0], fan: 1.35, r: 0.06, c: '#3d5e18' });
    return done(L);
  },
  // A snail that lives in a cinnamon bun. Slow, thick-shelled; its soft head is where it hurts.
  snail() {
    const L = [], skin = '#f0b7a0', skinHi = '#ffe3d0';
    // its foot: long and low
    put(L, ball(0.5, 14, 8), { s: [0.9, 0.36, 2.0], at: [0, 0.17, 0.05], c: round('#d98f7c', skin) });
    put(L, tube([[0, 0.3, -0.55], [0, 0.72, -0.85], [0, 1.16, -1.02]], 0.36, 0.3, 6, 10), { c: round('#e09f8a', skinHi) });
    put(L, ball(0.38, 14, 10), { s: [1, 0.95, 1], at: [0, 1.28, -1.08], c: round('#e8a892', skinHi) });
    for (const sd of [-1, 1]) {
      put(L, tube([[sd * 0.16, 1.5, -1.12], [sd * 0.22, 1.8, -1.18], [sd * 0.25, 2.02, -1.24]], 0.07, 0.06, 4, 6), { c: '#e8a892' });
      put(L, ball(0.17, 10, 8), { c: '#fffdf4', at: [sd * 0.25, 2.1, -1.26] });
      put(L, ball(0.1, 8, 6), { c: '#2a1520', at: [sd * 0.26, 2.1, -1.37] });
      put(L, ball(0.032, 5, 4), { c: '#ffffff', at: [sd * 0.26 + 0.04, 2.15, -1.45] });
      put(L, new THREE.SphereGeometry(0.185, 10, 4, 0, PI * 2, 0, PI * 0.45), { c: '#e8a892', rz: sd * 0.4, at: [sd * 0.25, 2.12, -1.26] });
    }
    put(L, tube([[-0.16, 1.16, -1.42], [0, 1.1, -1.47], [0.16, 1.16, -1.42]], 0.03, 0.03, 5, 4), { c: '#8c3b34' });
    // the bun: a roll of dough wound round itself, cinnamon between the turns, icing on top
    const N = 64, RAD = 9, pts = []; for (let i = 0; i <= N; i++) { const t = i / N, a = t * PI * 2 * 2.6 + 0.6, r = 0.16 + 0.78 * t; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); }
    const cv = new THREE.CatmullRomCurve3(pts), roll = new THREE.TubeGeometry(cv, N * 2, 0.2, RAD, false);
    { const P = roll.attributes.position; for (let i = 0; i < P.count; i++) { const k = Math.floor(i / (RAD + 1)) / (N * 2); P.setZ(i, P.getZ(i) * (2.9 - 1.0 * k)); } roll.computeVertexNormals(); }
    put(L, roll, { ry: PI / 2, at: [0, 1.16, 0.42], c: (x, y, z, nx, ny, nz, o) => { const out = (nx * x + ny * y) / (Math.hypot(x, y) || 1); mix(o, '#9a4f1c', '#f0b765', (out + 0.7) / 1.3); if (Math.abs(nz) > 0.72) o.lerp(hue('#c87a34'), 0.35); if (ny > 0.35 && y > 0.25 && Math.sin(x * 9 + z * 5) > -0.35) o.lerp(hue('#fffaf0'), 0.92); } });
    put(L, new THREE.CylinderGeometry(0.9, 0.9, 0.62, 24), { rz: PI / 2, at: [0, 1.16, 0.42], c: '#7a3a12' });
    return done(L);
  },
  // A wasp with a cocktail stick for a sting.
  wasp() {
    const L = [], y1 = '#ffd02e', bk = '#2a1c22';
    put(L, ball(0.36, 14, 12), { s: [0.95, 0.9, 1.45], at: [0, 0.62, 0.5], rx: 0.3, c: (x, y, z, nx, ny, nz, o) => { const on = Math.sin(z * 21 + 0.9) > 0; o.copy(hue(on ? y1 : bk)); o.multiplyScalar(0.72 + 0.38 * Math.max(0, ny + 0.4)); } });
    put(L, ball(0.24, 12, 9), { s: [1, 0.95, 1.1], at: [0, 0.78, -0.04], c: round('#1c1218', '#5b4048') });
    put(L, ball(0.27, 12, 9), { s: [1.1, 0.95, 0.9], at: [0, 0.8, -0.42], c: round('#e0930f', '#ffdf52') });
    eyes(L, { x: 0.15, y: 0.9, z: -0.58, r: 0.13, lid: bk, mad: 0.62 });
    put(L, new THREE.CylinderGeometry(0.035, 0.008, 0.72, 7), { rx: -PI / 2 + 0.42, at: [0, 0.34, 1.22], c: '#e9c98d' });
    put(L, ball(0.1, 8, 6), { c: '#d8342c', at: [0, 0.46, 0.98] });
    antennae(L, { x: 0.09, y: 1.0, z: -0.5, up: 0.3, fwd: 0.3, c: bk, r: 0.028 });
    for (const sd of [-1, 1]) for (const [z, len, w, tilt] of [[-0.04, 1.15, 0.34, 0.25], [0.2, 0.8, 0.26, -0.1]]) {
      put(L, ball(1, 10, 4), { s: [len / 2, 0.018, w / 2], ry: sd * -tilt, at: [sd * (0.14 + len / 2), 0.98, z], c: (x, y, zz, nx, ny, nz, o) => mix(o, '#ffffff', '#ffe6a8', Math.abs(zz)), wing: (x) => sd * Math.max(0, Math.abs(x) - 0.12) });
    }
    legs(L, { zs: [-0.1, 0.06, 0.22], hip: [0.1, 0.6], knee: [0.3, 0.44], foot: [0.26, 0.16], fan: 1.3, r: 0.03, c: bk });
    return done(L);
  },
  // A chocolate beetle in gold foil: hit it and coins fly.
  gold() {
    const L = [], lit = '#fff0a0', dark = '#d98a10';
    put(L, ball(0.56, 18, 12), { s: [0.95, 0.85, 1.12], at: [0, 0.62, 0.16], c: (x, y, z, nx, ny, nz, o) => { mix(o, dark, lit, (ny + 0.35) / 1.25); const f = Math.sin(Math.atan2(x, z) * 9 + y * 7); if (f > 0.5) o.lerp(hue('#fffbe0'), 0.5); else if (f < -0.7) o.multiplyScalar(0.82); } });
    for (const sd of [-1, 1]) put(L, new THREE.ConeGeometry(0.34, 0.4, 9, 1, true), { rz: sd * PI / 2, s: null, at: [sd * 0.72, 0.68, 0.18], c: (x, y, z, nx, ny, nz, o) => mix(o, '#c8780a', '#ffe98c', 0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 9)) });
    put(L, ball(0.32, 12, 9), { s: [1.05, 0.9, 0.85], at: [0, 0.68, -0.46], c: round('#c8780a', '#ffe98c') });
    eyes(L, { x: 0.17, y: 0.84, z: -0.62, r: 0.15, lid: '#e9a51e', mad: 0.15 });
    antennae(L, { x: 0.1, y: 0.94, z: -0.46, c: '#a8640c', knob: '#fff0a0' });
    legs(L, { zs: [-0.26, 0.06, 0.36], hip: [0.3, 0.42], knee: [0.66, 0.58], foot: [0.88, 0], fan: 1.35, r: 0.06, c: '#a8640c' });
    return done(L);
  },
  // A roly-poly: plates like an orange's, a soft orange belly. It rolls up and comes at you.
  roller() {
    const L = [], dark = '#2b3f6b', lit = '#7f9fe0', edge = '#dbe6ff';
    put(L, ball(0.5, 14, 9), { s: [0.94, 0.62, 1.3], at: [0, 0.34, 0.06], c: round('#d9702a', '#ffb964') });
    for (let i = 0; i < 6; i++) {
      const z = -0.5 + i * 0.235, k = [0.8, 0.97, 1.06, 1.04, 0.93, 0.7][i];
      put(L, new THREE.SphereGeometry(0.62 * k, 16, 8, 0, PI * 2, 0, PI * 0.56), { s: [1, 0.98, 0.42], at: [0, 0.36, z], rx: 0.16, c: (x, y, zz, nx, ny, nz, o) => { mix(o, dark, lit, (ny + 0.25) / 1.15); if (zz > 0.33 * k) o.copy(hue(edge)); } });
    }
    put(L, ball(0.27, 12, 9), { s: [1.15, 0.92, 0.85], at: [0, 0.42, -0.7], c: round('#c9612a', '#ffc27a') });
    eyes(L, { x: 0.15, y: 0.54, z: -0.86, r: 0.13, lid: '#33497c', mad: 0.5 });
    antennae(L, { x: 0.1, y: 0.62, z: -0.74, up: 0.3, fwd: 0.34, c: '#22335a', knob: '#ffb964', r: 0.026 });
    legs(L, { zs: [-0.4, -0.14, 0.12, 0.38], hip: [0.34, 0.3], knee: [0.62, 0.34], foot: [0.74, 0], fan: 1.15, r: 0.046, c: '#c9612a' });
    return done(L);
  },
  // The same, rolled up.
  rollball() {
    const L = [], dark = '#2b3f6b', lit = '#7f9fe0';
    put(L, ball(0.74, 40, 26), { rz: PI / 2, at: [0, 0.74, 0], c: (x, y, z, nx, ny, nz, o) => { const side = Math.abs(ny), a = Math.atan2(nx, nz) * 9, w = Math.sin(a); // (rz: the poles are its sides)
      if (side > 0.86) { mix(o, '#d9702a', '#ffb964', (side - 0.86) * 7); return; } mix(o, dark, lit, 0.55 + 0.45 * Math.cos(a / 2 + 0.7) * (1 - side)); if (w > 0.74) o.copy(hue('#dbe6ff')); else if (w < -0.86) o.copy(hue('#1c2a4c')); } });
    return done(L);
  },
  // A gumdrop on legs: splat it and it's three small ones.
  gum(lit = '#ff9ed2', dark = '#d8327f', leg = '#8c1f55', N = 24) {
    const L = [], pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, a = t * PI * 0.5; pts.push(new THREE.Vector2(0.66 * Math.cos(a) ** 0.72 * (1 - 0.12 * t) + 0.0001, 0.98 * Math.sin(a))); }
    pts.unshift(new THREE.Vector2(0.0001, -0.08), new THREE.Vector2(0.52, -0.08));
    const g = new THREE.LatheGeometry(pts, N); g.computeVertexNormals();
    put(L, g, { at: [0, 0.32, 0], c: (x, y, z, nx, ny, nz, o) => { mix(o, dark, lit, y / 0.95 + 0.12 * ny); const s = Math.sin(x * 37 + y * 21) * Math.sin(z * 41 - y * 33); if (s > 0.5) o.lerp(hue('#ffffff'), 0.75); } });
    for (let i = 0; i < N; i++) { const a = i * 2.4, t = 0.08 + (i / N) * 0.8, r = 0.66 * Math.cos(t * PI / 2) ** 0.72; put(L, new THREE.BoxGeometry(0.075, 0.075, 0.075), { rx: i, ry: i * 2, at: [Math.sin(a) * r, 0.32 + 0.98 * Math.sin(t * PI / 2), Math.cos(a) * r], c: '#ffffff' }); } // (sugar)
    eyes(L, { x: 0.2, y: 0.72, z: -0.5, r: 0.17, big: 0.5, out: 0.1 });
    put(L, tube([[-0.13, 0.5, -0.6], [0, 0.44, -0.64], [0.13, 0.5, -0.6]], 0.03, 0.03, 5, 4), { c: '#6d1440' });
    legs(L, { zs: [-0.2, 0.04, 0.28], hip: [0.34, 0.3], knee: [0.66, 0.34], foot: [0.78, 0], r: 0.06, c: leg });
    return done(L);
  },
  mini() { return MAKE.gum('#fff08a', '#e8a51c', '#9c6410', 15); },
  // A ladybird that looks after the others: hearts on its back, a little white cap.
  nurse() {
    const L = [];
    put(L, ball(0.62, 26, 16), { s: [0.98, 0.76, 1.08], at: [0, 0.56, 0.2], c: (x, y, z, nx, ny, nz, o) => { mix(o, '#d7506f', '#ff9db4', (ny + 0.35) / 1.25); if (Math.abs(x) < 0.03 && ny > -0.05) o.copy(hue('#a02c4a')); } });
    for (const [x, y, z, k, rx, rz] of [[0.27, 0.93, -0.02, 1, 0, -0.5], [-0.27, 0.93, -0.02, 1, 0, 0.5], [0.25, 0.9, 0.46, 0.85, 0.5, -0.45], [-0.25, 0.9, 0.46, 0.85, 0.5, 0.45]]) { // (hearts)
      const h = new THREE.Shape(); h.moveTo(0, -0.17); h.bezierCurveTo(-0.24, 0.02, -0.17, 0.2, 0, 0.09); h.bezierCurveTo(0.17, 0.2, 0.24, 0.02, 0, -0.17);
      put(L, new THREE.ExtrudeGeometry(h, { depth: 0.05, bevelEnabled: false, curveSegments: 8 }).rotateX(-PI / 2), { s: [k, 1, k], rx, rz, at: [x, y, z], c: '#ffffff' });
    }
    put(L, ball(0.34, 14, 10), { s: [1.1, 0.92, 0.88], at: [0, 0.62, -0.5], c: round('#5fbfa8', '#c9fff0') });
    eyes(L, { x: 0.17, y: 0.7, z: -0.72, r: 0.15, big: 0.56 });
    put(L, new THREE.CylinderGeometry(0.27, 0.22, 0.2, 14), { rx: -0.14, at: [0, 0.99, -0.48], c: '#ffffff' });
    put(L, ball(0.075, 8, 6), { s: [1, 1, 0.5], at: [-0.045, 1.02, -0.72], c: '#ff4f7f' }); put(L, ball(0.075, 8, 6), { s: [1, 1, 0.5], at: [0.045, 1.02, -0.72], c: '#ff4f7f' }); put(L, new THREE.ConeGeometry(0.105, 0.13, 6), { rx: PI, s: [1, 1, 0.5], at: [0, 0.94, -0.72], c: '#ff4f7f' });
    antennae(L, { x: 0.18, y: 0.86, z: -0.56, up: 0.3, fwd: 0.2, c: '#3d8f7c', knob: '#ff9db4', r: 0.026 });
    legs(L, { zs: [-0.28, 0.04, 0.36], hip: [0.32, 0.4], knee: [0.7, 0.52], foot: [0.88, 0], fan: 1.3, r: 0.055, c: '#3d8f7c' });
    return done(L);
  },
  // An ant's egg: it wobbles, then there are ants.
  egg() {
    const L = []; put(L, ball(0.5, 18, 14), { s: [0.94, 1.28, 0.94], at: [0, 0.62, 0], c: (x, y, z, nx, ny, nz, o) => { mix(o, '#e3c39a', '#fff7e6', (ny + 0.6) / 1.4); if (Math.sin(x * 13 + 1) * Math.sin(y * 11 + 2) * Math.sin(z * 12 + 0.6) > 0.32) o.copy(hue('#ff7a94')); } });
    put(L, new THREE.TorusGeometry(0.34, 0.12, 6, 14), { rx: PI / 2, at: [0, 0.08, 0], c: '#d9b98c' });
    return done(L);
  },
  // What a champion wears.
  crown() {
    const L = [], gold = '#ffcf3a', hi = '#fff0a0';
    put(L, new THREE.CylinderGeometry(0.4, 0.35, 0.22, 20, 1, true), { at: [0, 0.11, 0], c: (x, y, z, nx, ny, nz, o) => mix(o, '#d98a10', gold, y * 5 + 0.5) }); put(L, new THREE.CylinderGeometry(0.36, 0.31, 0.22, 20, 1, true).scale(-1, 1, 1), { at: [0, 0.11, 0], c: '#c97c0c' });
    for (let i = 0; i < 5; i++) { const a = i * 1.2566, x = Math.sin(a) * 0.385, z = Math.cos(a) * 0.385; put(L, new THREE.ConeGeometry(0.13, 0.34, 5), { at: [x, 0.36, z], c: gold }); put(L, ball(0.075, 8, 6), { at: [x, 0.56, z], c: hi }); put(L, ball(0.065, 7, 5), { at: [Math.sin(a + 0.628) * 0.4, 0.11, Math.cos(a + 0.628) * 0.4], c: i % 2 ? '#ff4f7f' : '#4fc3ff' }); }
    return done(L);
  },
};
export { put, ball, tube, done, round, mix, hue, eyes };

// ---------------------------------------------------------------- the Ant Queen
// Two parts, so her big behind can swell: that's where the eggs come from, and where it hurts. (bosses.js)
let QUEEN = null;
export function queenParts() {
  if (QUEEN) return QUEEN;
  const P = {}, dark = '#7c1f5e', lit = '#e463b4', leg = '#4c1240', gold = '#ffcf3a', wing = (sd) => (x) => sd * Math.max(0, Math.abs(x) - 0.14) * 0.5;
  {
    const L = [];
    put(L, ball(0.27, 14, 10), { s: [1, 1.02, 1.35], at: [0, 0.6, 0.02], rx: 0.1, c: round(dark, lit) });
    put(L, tube([[0, 0.68, -0.22], [0, 0.88, -0.34], [0, 1.02, -0.42]], 0.13, 0.12, 4, 8), { c: dark });
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; put(L, ball(0.1, 7, 5), { at: [Math.sin(a) * 0.26, 0.92 + Math.cos(a) * 0.1, -0.34 + Math.cos(a) * 0.2], c: i % 2 ? '#ffffff' : '#ffe6f4' }); } // (a ruff)
    put(L, ball(0.36, 18, 12), { s: [1.04, 0.94, 0.96], at: [0, 1.22, -0.5], c: round(dark, lit) });
    eyes(L, { x: 0.17, y: 1.3, z: -0.74, r: 0.15, lid: '#c23f93', mad: 0.35 });
    for (const sd of [-1, 1]) { for (const k of [0, 1, 2]) put(L, tube([[sd * (0.24 + k * 0.05), 1.38 - k * 0.04, -0.82 + k * 0.05], [sd * (0.34 + k * 0.07), 1.45 - k * 0.05, -0.9 + k * 0.05]], 0.018, 0.008, 3, 4), { c: '#22101e' }); put(L, ball(0.07, 7, 5), { s: [1, 0.6, 0.5], at: [sd * 0.27, 1.14, -0.76], c: '#ff9ed2' }); put(L, new THREE.ConeGeometry(0.055, 0.22, 6), { c: '#ffe0b0', rx: -PI / 2, ry: sd * 0.45, at: [sd * 0.12, 1.02, -0.84] }); }
    put(L, tube([[-0.07, 1.1, -0.85], [0, 1.07, -0.87], [0.07, 1.1, -0.85]], 0.024, 0.024, 4, 4), { c: '#ff2f6a' });
    antennae(L, { x: 0.12, y: 1.48, z: -0.56, up: 0.34, fwd: 0.3, c: leg, knob: gold });
    { const R = 0.27; put(L, new THREE.CylinderGeometry(R * 1.1, R, 0.16, 18), { at: [0, 1.6, -0.44], rx: 0.1, c: gold }); for (let i = 0; i < 6; i++) { const a = i * PI / 3; put(L, new THREE.ConeGeometry(0.085, 0.3, 5), { at: [Math.sin(a) * R, 1.8, -0.42 + Math.cos(a) * R], c: gold }); put(L, ball(0.055, 7, 5), { at: [Math.sin(a) * R, 1.96, -0.42 + Math.cos(a) * R], c: i % 2 ? '#ff4f7f' : '#8fe8ff' }); } put(L, ball(0.09, 8, 6), { at: [0, 1.6, -0.73], c: '#ff2f5a' }); }
    for (const sd of [-1, 1]) for (const [z, len, w, tilt] of [[0.02, 1.35, 0.42, 0.42], [0.2, 0.95, 0.32, 0.75]]) put(L, ball(1, 10, 4), { s: [len / 2, 0.016, w / 2], ry: sd * -tilt, at: [sd * (0.12 + len / 2 * Math.cos(tilt)), 0.92, z + len / 2 * Math.sin(tilt)], c: (x, y, zz, nx, ny, nz, o) => mix(o, '#ffffff', '#ffc2ea', Math.abs(zz) * 1.1), wing: wing(sd) });
    legs(L, { zs: [-0.2, 0.06, 0.3], hip: [0.14, 0.52], knee: [0.54, 0.8], foot: [0.86, 0], r: 0.055, c: leg, tip: gold });
    P.front = done(L);
  }
  { // from where it joins: striped, and a sore spot that glows
    const L = []; put(L, ball(0.62, 26, 18), { s: [1.02, 0.94, 1.32], at: [0, 0, 0.72], c: (x, y, z, nx, ny, nz, o) => { mix(o, dark, lit, (ny + 0.5) / 1.3); if (Math.sin(z * 13 + 0.4) > 0.35) o.lerp(hue('#ffe3a8'), 0.85); } });
    for (const [x, y, z, r] of [[0, 0.1, 1.52, 0.24], [0.36, 0.3, 1.16, 0.15], [-0.36, 0.3, 1.16, 0.15]]) put(L, ball(r, 12, 9), { s: [1, 1, 0.6], at: [x, y, z], c: round('#ff2f5a', '#ffd0da', -0.4, 0.9) });
    P.back = done(L);
  }
  return (QUEEN = P);
}
// ---------------------------------------------------------------- Big Roly's hat: a colander
let COLANDER = null;
export function colander() {
  if (COLANDER) return COLANDER; const L = [];
  put(L, new THREE.SphereGeometry(0.42, 30, 14, 0, PI * 2, 0, PI * 0.5), { s: [1, 0.86, 1], c: (x, y, z, nx, ny, nz, o) => { mix(o, '#8d9bb0', '#f4f8ff', (ny + 0.3) / 1.2); const a = Math.atan2(x, z) * 7, r = Math.acos(Math.min(1, Math.max(0, ny))) * 9; if (Math.sin(a) > 0.35 && Math.sin(r) > 0.35 && ny < 0.93) o.copy(hue('#3b4560')); } });
  put(L, new THREE.TorusGeometry(0.42, 0.045, 6, 26), { rx: PI / 2, c: '#dfe7f2' });
  for (const sd of [-1, 1]) put(L, new THREE.TorusGeometry(0.11, 0.03, 5, 10), { ry: PI / 2, at: [sd * 0.5, 0.02, 0], rz: PI / 2, c: '#c3cede' });
  return (COLANDER = done(L));
}

// ---------------------------------------------------------------- the Big Cheese
// A mouse three times a Titan's height, a wedge of cheese for a hat and a napkin round its neck. In parts, so it can sit up,
// spin, squash and lose its hat (mouse.js). Each part's middle is where it turns; feet at y = 0, looking down -z.
let MOUSE = null;
export const MOUSE_TAIL = { n: 16, r: 7 }; // rings along the tail, corners round it
export function mouseParts() {
  if (MOUSE) return MOUSE;
  const fur = '#5f5790', furHi = '#b6abe6', soft = '#cdbff0', softHi = '#fbf4ff', pink = '#ff9fb8', pinkLo = '#d9607f', P = {};
  { // the body: a pear, a pale belly, big haunches, and the napkin
    const L = [];
    put(L, ball(1, 26, 18), { s: [1.85, 1.8, 2.35], at: [0, 1.95, 0.55], c: round(fur, furHi, -0.5, 0.9) });
    put(L, ball(1, 20, 14), { s: [1.42, 1.5, 1.55], at: [0, 1.72, -0.55], c: round(soft, softHi, -0.7, 0.5) });
    for (const sd of [-1, 1]) put(L, ball(1, 16, 12), { s: [0.78, 1.2, 1.3], at: [sd * 1.42, 1.22, 1.3], c: round(fur, furHi, -0.5, 0.9) });
    const N = 9, M = 6, f = (u, v) => { const a = (u - 0.5) * 2.3 * (1 - v * 0.82), y = 0.62 - 1.32 * v, r = Math.sqrt(Math.max(0.05, 1 - y * y * 0.72)); return [Math.sin(a) * 1.5 * r, 1.78 + y * 1.5, -0.58 - Math.cos(a) * 1.64 * r]; };
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { // (square by square: sharp edges)
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...f(i / N, j / M), ...f((i + 1) / N, j / M), ...f(i / N, (j + 1) / M), ...f((i + 1) / N, (j + 1) / M)], 3)); g.setIndex([0, 1, 2, 1, 3, 2, 0, 2, 1, 1, 2, 3]); g.computeVertexNormals();
      { const q = g.attributes.normal, p = g.attributes.position; for (let k = 0; k < 4; k++) { const x = p.getX(k), y = p.getY(k) - 1.78, z = p.getZ(k) + 0.58, l = Math.hypot(x, y, z) || 1; q.setXYZ(k, x / l, y / l + 0.2, z / l); } }
      put(L, g, { c: (i + j) % 2 ? '#ffffff' : '#ee3f4d' });
    }
    P.body = done(L);
  }
  { // the head, from the neck
    const L = [];
    put(L, ball(1, 24, 18), { s: [1.32, 1.22, 1.42], at: [0, 0.12, -0.5], c: round(fur, furHi, -0.5, 0.9) });
    put(L, ball(1, 20, 14), { s: [0.8, 0.62, 1.05], at: [0, -0.2, -1.62], c: (x, y, z, nx, ny, nz, o) => mix(o, soft, ny > 0.2 ? furHi : softHi, (ny + 0.7) / 1.4) });
    for (const sd of [-1, 1]) {
      put(L, ball(1, 14, 10), { s: [0.52, 0.46, 0.52], at: [sd * 0.4, -0.42, -1.92], c: round(soft, softHi, -0.7, 0.4) });
      put(L, ball(1, 10, 8), { s: [0.26, 0.2, 0.1], at: [sd * 1.0, -0.22, -1.35], ry: sd * 0.75, c: '#ff9fb8' });
      put(L, rbox(0.27, 0.5, 0.12, 0.05, 1), { c: '#fffdf0', at: [sd * 0.145, -0.86, -2.22] });
      for (const [y, dy] of [[-0.24, 0.42], [-0.36, 0.02], [-0.48, -0.36]]) put(L, tube([[sd * 0.62, y, -2.1], [sd * 1.35, y + dy * 0.55, -2.3], [sd * 2.1, y + dy, -2.15]], 0.028, 0.012, 5, 4), { c: '#3a3350' });
    }
    put(L, ball(1, 14, 10), { s: [0.4, 0.34, 0.42], at: [0, -0.74, -1.72], c: '#5a1f33' });
    put(L, ball(1, 10, 8), { s: [0.24, 0.1, 0.32], at: [0, -0.92, -1.84], c: '#ff7a92' });
    eyes(L, { x: 0.56, y: 0.4, z: -1.52, r: 0.37, lid: '#8a7fc0', mad: 0.42, big: 0.6, out: 0.1 });
    P.head = done(L);
  }
  { const L = []; put(L, ball(0.36, 16, 12), { c: round('#e23a63', '#ff8fa6', -0.5, 0.7) }); put(L, ball(0.09, 8, 6), { at: [0.12, 0.18, -0.26], c: '#ffffff' }); P.nose = done(L); }
  { // an ear, from where it joins
    const L = []; put(L, ball(1, 22, 14), { s: [1.12, 1.18, 0.22], at: [0, 0.95, 0], c: round(fur, furHi, -0.6, 0.9) }); put(L, ball(1, 20, 12), { s: [0.84, 0.9, 0.16], at: [0, 0.92, -0.12], c: (x, y, z, nx, ny, nz, o) => mix(o, pinkLo, pink, 0.35 + Math.hypot(x, y) * 0.75) }); P.ear = done(L);
  }
  { // an arm, from the shoulder
    const L = []; put(L, tube([[0, 0, 0], [0, -0.4, -0.55], [0, -0.62, -1.15]], 0.4, 0.25, 6, 9), { c: round(fur, furHi, -0.5, 0.9) }); put(L, ball(0.32, 12, 9), { at: [0, -0.66, -1.3], s: [1, 0.85, 1.1], c: round(pinkLo, pink) });
    for (const x of [-0.2, 0, 0.2]) put(L, ball(0.12, 8, 6), { at: [x, -0.72, -1.6], s: [0.9, 0.8, 1.5], c: round(pinkLo, '#ffc2d1') }); P.arm = done(L);
  }
  { // a foot, from the ankle
    const L = []; put(L, ball(1, 16, 10), { s: [0.5, 0.27, 1.05], at: [0, 0.24, -0.4], c: round(pinkLo, pink) }); for (const x of [-0.28, 0, 0.28]) put(L, ball(0.19, 10, 8), { at: [x, 0.2, -1.38 + Math.abs(x) * 0.5], s: [1, 0.9, 1.3], c: round(pinkLo, '#ffc2d1') }); P.foot = done(L);
  }
  { // the hat: a wedge of cheese with holes
    const L = [], sh = new THREE.Shape(); sh.moveTo(-1.05, 0.85); sh.lineTo(1.05, 0.85); sh.lineTo(0, -1.45); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.09, bevelSegments: 2 }); g.rotateX(-PI / 2);
    put(L, g, { c: (x, y, z, nx, ny, nz, o) => { if (ny > 0.6) o.copy(hue('#ffe06a')); else if (ny < -0.6) o.copy(hue('#e8a21c')); else o.copy(hue('#ffc92e')); } });
    for (const [x, y, z, r, nx, ny, nz] of [[-0.35, 0.8, -0.35, 0.26, 0, 1, 0], [0.42, 0.8, -0.5, 0.17, 0, 1, 0], [0.02, 0.8, 0.45, 0.2, 0, 1, 0], [0.5, 0.4, -0.94, 0.24, 0, 0, -1], [-0.5, 0.3, -0.94, 0.17, 0, 0, -1], [0.66, 0.36, 0.28, 0.24, 0.91, 0, 0.42], [-0.66, 0.42, 0.28, 0.2, -0.91, 0, 0.42], [-0.92, 0.3, -0.34, 0.15, -0.91, 0, 0.42], [0.9, 0.5, -0.36, 0.13, 0.91, 0, 0.42]]) {
      const d = new THREE.SphereGeometry(r, 12, 6, 0, PI * 2, 0, PI / 2); d.scale(1, 0.22, 1); d.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, ny, nz).normalize())); put(L, d, { at: [x, y, z], c: '#d98a12' });
    }
    P.hat = done(L);
  }
  { // what's under it: a bump with a plaster, where it hurts
    const L = []; put(L, ball(0.52, 14, 10), { s: [1, 0.9, 1], at: [0, 0.1, 0], c: round('#d9405c', '#ff9aa6', -0.4, 0.8) });
    for (const r of [0.78, -0.78]) put(L, rbox(0.78, 0.1, 0.24, 0.04, 1), { at: [0, 0.55, -0.08], ry: r, c: '#ffe0bd' }); P.bump = done(L);
  }
  { const L = []; for (const sd of [-1, 1]) put(L, tube([[sd * 0.12, 0.5, -1.98], [sd * 0.55, 0.78, -1.92], [sd * 0.98, 1.06, -1.68]], 0.12, 0.08, 4, 6), { c: '#2d2547' }); P.brows = done(L); } // (cross)
  { // the tail: a tube that's bent again every frame
    const { n, r } = MOUSE_TAIL, g = new THREE.CylinderGeometry(1, 1, 1, r, n - 1, true); g.deleteAttribute('uv');
    paintBy(g, (x, y, z, nx, ny, nz, o) => mix(o, pinkLo, pink, (nz + 0.8) / 1.5)); g.setAttribute('anim', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)); P.tail = g;
  }
  { // a star, for when it's dizzy
    const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * PI / 5 + PI / 2, q = i % 2 ? 0.2 : 0.46; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } P.star = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
  }
  return (MOUSE = P);
}

const cache = {};
export function bugGeometry(kind) { return cache[kind] ||= MAKE[kind](); }

// ---------------------------------------------------------------- how they're drawn
// One material for all of them. iGait: x where the legs are in their step, y how big the steps are, z how fast the wings beat.
// iTint: a colour over all of it, and how much (white: just hit; pale blue: frozen).
let MAT = null;
export const bugTime = { value: 0 };
export function bugMaterial() {
  if (MAT) return MAT;
  MAT = juicy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0, envMapIntensity: 0.9 }), { glow: 0.25, rim: 0.35 });
  const shine = MAT.onBeforeCompile;
  MAT.onBeforeCompile = (sh, r) => {
    shine(sh, r);
    sh.uniforms.uBugT = bugTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 anim;\nattribute vec3 iGait;\nattribute vec4 iTint;\nvarying vec4 vBugTint;\nuniform float uBugT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vBugTint = iTint;
  { float st = iGait.x + anim.y;
    transformed.z += sin(st) * anim.x * iGait.y * 0.34;
    transformed.y += max(0.0, cos(st)) * anim.x * iGait.y * 0.2;
    float fl = sin(uBugT * iGait.z + iGait.x * 3.0);
    transformed.y += abs(anim.z) * fl * 0.85; transformed.x -= anim.z * (1.0 - cos(fl * 0.85)) * 0.8; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vBugTint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vBugTint.rgb, vBugTint.a);');
  };
  MAT.customProgramCacheKey = () => 'bugs';
  MAT.userData.shared = true;
  return MAT;
}
