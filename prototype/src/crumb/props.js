// What stands on the small maps' tables (2.0): jars, tins, cartons, mugs, fruit. Each takes a piece of the plan (its place
// and its size, see data.js) and fills exactly that, so what you see is what you bump into: flat on top where you can stand.
import * as THREE from 'three';
import { chip, turn, paint, join, closedTube, block, wire, ball, shape, mixHex, orangeGeo } from '../world.js';
import { clamp } from '../core.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
export const sides = (r) => Math.min(60, 18 + Math.round(r * 9));
const FONT = '"Arial Rounded MT Bold","Trebuchet MS",Verdana,sans-serif';

// One printed sheet a map: every label and picture on it, so they're all one draw.
export class Sheet {
  constructor(size = 1024) {
    const c = this.c = document.createElement('canvas'); c.width = c.height = this.size = size; this.p = c.getContext('2d'); this.x = this.y = this.row = 2;
    const t = this.tex = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    this.mat = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.52 });
  }
  cell(w, h, draw) {
    if (this.x + w + 2 > this.size) { this.x = 2; this.y += this.row + 4; this.row = 0; }
    const c = { x: this.x, y: this.y, w, h }, p = this.p; if (c.y + h > this.size) console.warn('the sheet is full');
    p.save(); p.translate(c.x, c.y); p.beginPath(); p.rect(-2, -2, w + 4, h + 4); p.clip(); draw(p, w, h); p.restore(); this.x += w + 6; this.row = Math.max(this.row, h); return c;
  }
  // A shape's own 0..1 picture coordinates, laid on a cell.
  lay(geo, c, u0 = 0, u1 = 1) {
    const uv = geo.attributes.uv, S = this.size; if (!c) return geo;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (c.x + 1 + (u0 + uv.getX(i) * (u1 - u0)) * (c.w - 2)) / S, 1 - (c.y + 1 + (1 - uv.getY(i)) * (c.h - 2)) / S);
    return geo.attributes.color ? geo : paint(geo, '#ffffff');
  }
}
// Words that fit, in the middle of (x, y).
export function word(p, s, x, y, size, color, { max = 999, line = null, lw = 0, weight = 900, align = 'center', turn: a = 0 } = {}) {
  p.save(); p.translate(x, y); if (a) p.rotate(a); p.textAlign = align; p.textBaseline = 'middle';
  let n = size; do { p.font = `${weight} ${n}px ${FONT}`; n -= 1; } while (p.measureText(s).width > max && n > 6);
  if (line) { p.lineJoin = 'round'; p.lineWidth = lw || size * 0.22; p.strokeStyle = line; p.strokeText(s, 0, 0); } p.fillStyle = color; p.fillText(s, 0, 0); p.restore();
}
const disc = (p, x, y, r, c) => { p.fillStyle = c; p.beginPath(); p.arc(x, y, r, 0, TAU); p.fill(); };
const oval = (p, x, y, a, b, c, t = 0) => { p.fillStyle = c; p.beginPath(); p.ellipse(x, y, a, b, t, 0, TAU); p.fill(); };
// Little pictures for the labels, s big.
export const PIC = {
  sun(p, x, y, s, c = '#ffb91f') { p.save(); p.translate(x, y); p.fillStyle = c; for (let i = 0; i < 12; i++) { p.rotate(TAU / 12); p.beginPath(); p.moveTo(-s * 0.09, -s * 0.36); p.lineTo(s * 0.09, -s * 0.36); p.lineTo(0, -s * 0.52); p.fill(); } disc(p, 0, 0, s * 0.3, c); disc(p, 0, 0, s * 0.24, '#ffe38a'); p.restore(); },
  berry(p, x, y, s, c = '#d3263c') { p.save(); p.translate(x, y); p.fillStyle = c; p.beginPath(); p.moveTo(0, s * 0.45); p.bezierCurveTo(-s * 0.5, s * 0.1, -s * 0.45, -s * 0.35, 0, -s * 0.25); p.bezierCurveTo(s * 0.45, -s * 0.35, s * 0.5, s * 0.1, 0, s * 0.45); p.fill(); for (const [a, b] of [[-0.2, -0.05], [0.02, 0.05], [0.2, -0.05], [-0.1, 0.18], [0.12, 0.2], [0, -0.14]]) oval(p, a * s, b * s, s * 0.02, s * 0.034, '#ffe28a'); oval(p, -s * 0.12, -s * 0.28, s * 0.17, s * 0.07, '#4f9a3a', 0.4); oval(p, s * 0.12, -s * 0.28, s * 0.17, s * 0.07, '#4f9a3a', -0.4); p.restore(); },
  orange(p, x, y, s, c = '#ff8a1e') { disc(p, x, y, s * 0.42, c); disc(p, x, y, s * 0.36, '#ffe9bd'); p.fillStyle = c; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; p.beginPath(); p.moveTo(x + Math.cos(a) * s * 0.05, y + Math.sin(a) * s * 0.05); p.arc(x, y, s * 0.32, a + 0.07, a + TAU / 8 - 0.07); p.fill(); } },
  bean(p, x, y, s, c = '#5a3420') { for (const [dx, dy, t] of [[-0.18, 0.05, 0.5], [0.18, -0.06, -0.6]]) { oval(p, x + dx * s, y + dy * s, s * 0.17, s * 0.27, c, t); p.strokeStyle = '#2c170c'; p.lineWidth = s * 0.04; p.beginPath(); p.ellipse(x + dx * s, y + dy * s, s * 0.05, s * 0.2, t, -1.3, 1.6); p.stroke(); } },
  leaf(p, x, y, s, c = '#4f9a3a') { for (const t of [-0.7, 0, 0.7]) { p.save(); p.translate(x, y + s * 0.3); p.rotate(t); p.fillStyle = c; p.beginPath(); p.moveTo(0, 0); p.quadraticCurveTo(-s * 0.24, -s * 0.34, 0, -s * 0.68); p.quadraticCurveTo(s * 0.24, -s * 0.34, 0, 0); p.fill(); p.strokeStyle = 'rgba(255,255,255,.55)'; p.lineWidth = s * 0.025; p.beginPath(); p.moveTo(0, 0); p.lineTo(0, -s * 0.55); p.stroke(); p.restore(); } },
  tomato(p, x, y, s, c = '#e03a26') { oval(p, x, y + s * 0.04, s * 0.42, s * 0.37, c); oval(p, x - s * 0.16, y - s * 0.08, s * 0.1, s * 0.06, 'rgba(255,255,255,.5)', -0.5); p.fillStyle = '#3f8a35'; p.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r = i % 2 ? 0.07 : 0.22; p.lineTo(x + Math.cos(a) * r * s, y - s * 0.28 + Math.sin(a) * r * s * 0.5); } p.fill(); },
  toast(p, x, y, s, c = '#8a4f1c') { const f = (k, q) => { p.fillStyle = q; p.beginPath(); p.moveTo(x - k * 0.34, y + k * 0.4); p.lineTo(x - k * 0.34, y - k * 0.08); p.bezierCurveTo(x - k * 0.52, y - k * 0.2, x - k * 0.44, y - k * 0.44, x - k * 0.2, y - k * 0.42); p.lineTo(x + k * 0.2, y - k * 0.42); p.bezierCurveTo(x + k * 0.44, y - k * 0.44, x + k * 0.52, y - k * 0.2, x + k * 0.34, y - k * 0.08); p.lineTo(x + k * 0.34, y + k * 0.4); p.closePath(); p.fill(); }; f(s, c); f(s * 0.84, '#f0c37c'); },
  cow(p, x, y, s, c = '#2e5fa8') { oval(p, x, y, s * 0.3, s * 0.34, '#fff'); oval(p, x - s * 0.14, y - s * 0.12, s * 0.13, s * 0.16, c, 0.3); oval(p, x - s * 0.36, y - s * 0.16, s * 0.13, s * 0.06, c, 0.4); oval(p, x + s * 0.36, y - s * 0.16, s * 0.13, s * 0.06, c, -0.4); oval(p, x, y + s * 0.18, s * 0.24, s * 0.14, '#ffb9c2'); for (const k of [-1, 1]) { disc(p, x + k * s * 0.12, y - s * 0.06, s * 0.045, '#26221f'); disc(p, x + k * s * 0.09, y + s * 0.18, s * 0.035, '#c9707c'); } },
  fish(p, x, y, s, c = '#3d7fa8') { oval(p, x - s * 0.06, y, s * 0.34, s * 0.19, c); p.fillStyle = c; p.beginPath(); p.moveTo(x + s * 0.2, y); p.lineTo(x + s * 0.48, y - s * 0.2); p.lineTo(x + s * 0.4, y); p.lineTo(x + s * 0.48, y + s * 0.2); p.fill(); disc(p, x - s * 0.24, y - s * 0.04, s * 0.045, '#fff'); disc(p, x - s * 0.24, y - s * 0.04, s * 0.022, '#15202a'); },
  grape(p, x, y, s, c = '#7b3fa0') { for (const [a, b] of [[-0.2, -0.14], [0, -0.16], [0.2, -0.14], [-0.1, 0.02], [0.1, 0.02], [0, 0.2]]) { disc(p, x + a * s, y + b * s, s * 0.12, c); disc(p, x + a * s - s * 0.035, y + b * s - s * 0.04, s * 0.03, 'rgba(255,255,255,.6)'); } oval(p, x + s * 0.06, y - s * 0.32, s * 0.15, s * 0.07, '#4f9a3a', -0.4); },
  star(p, x, y, s, c = '#ffd23f') { p.fillStyle = c; p.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 0.2 : 0.46; p.lineTo(x + Math.cos(a) * r * s, y + Math.sin(a) * r * s); } p.fill(); },
  wheat(p, x, y, s, c = '#c98a2e') { p.strokeStyle = c; p.lineWidth = s * 0.05; p.beginPath(); p.moveTo(x, y + s * 0.45); p.lineTo(x, y - s * 0.3); p.stroke(); for (let i = 0; i < 4; i++) for (const k of [-1, 1]) oval(p, x + k * s * 0.13, y - s * 0.3 + i * s * 0.17, s * 0.06, s * 0.13, c, k * 0.55); oval(p, x, y - s * 0.42, s * 0.06, s * 0.13, c); },
};
// A label: a coloured ground with a lighter plate on it, a picture, a name, a small line.
export function label(p, w, h, { bg = '#fff6e0', band = '#d8402f', name = '', sub = '', pic = 'star', col, ink = '#3a2a22', n = 1 } = {}) {
  p.fillStyle = bg; p.fillRect(-2, -2, w + 4, h + 4); p.fillStyle = band; p.fillRect(-2, -2, w + 4, h * 0.13); p.fillRect(-2, h * 0.87, w + 4, h * 0.13 + 2); p.fillStyle = 'rgba(255,255,255,.55)'; p.fillRect(-2, h * 0.155, w + 4, h * 0.02); p.fillRect(-2, h * 0.825, w + 4, h * 0.02);
  for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n) * w, W = w / n; PIC[pic](p, x, h * 0.37, Math.min(h * 0.4, W * 0.7), col); word(p, name, x, h * 0.66, h * 0.17, ink, { max: W * 0.86 }); if (sub) word(p, sub, x, h * 0.78, h * 0.075, ink, { max: W * 0.8, weight: 700 }); }
}

// ---------------------------------------------------------------- pieces
const get = (K, o) => (typeof o === 'string' ? K.o(o) : o);
// A ribbed ring: screw lids, paper cases.
export function gear(r0, r1, h, c, n = 26) {
  const g = new THREE.CylinderGeometry(1, 1, h, n * 2, 1, true), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const k = i % (n * 2 + 1), r = k % 2 ? r1 : r0; P.setX(i, P.getX(i) * r); P.setZ(i, P.getZ(i) * r); } g.computeVertexNormals(); return paint(g, c);
}
// A label round something: r out, from y0 to y1, arc of it seen from angle a.
export const wrap = (S, cell, r, y0, y1, { arc = TAU, a = 0, n = 0 } = {}) => S.lay(new THREE.CylinderGeometry(r, r, y1 - y0, n || Math.max(8, Math.round(sides(r) * arc / TAU)), 1, true, a - arc / 2, arc).translate(0, (y0 + y1) / 2, 0), cell);
const lidGeo = (r, y, h, c, c2 = c) => join([gear(r * 0.965, r, h - 0.07, c), turn([[r * 0.965, h / 2 - 0.07, c], [r * 0.93, h / 2], [r * 0.72, h / 2], [r * 0.7, h / 2 - 0.035, c2], [0, h / 2 - 0.035, c2]], 30), turn([[0, -h / 2 + 0.02, c], [r * 0.95, -h / 2 + 0.02]], 30)]).translate(0, y + h / 2, 0);

export function jar(K, o, { fill = ['#5e0719', '#a3142a'], lid = '#f3ece0', lid2, cell, metal = false } = {}) {
  o = get(K, o); const { r, h } = o, n = sides(r), H = Math.min(0.62, h * 0.18), L = h - H;
  K.on(o, turn([[0, 0.1, fill[0]], [r * 0.84, 0.1], [r * 0.93, 0.3], [r * 0.93, L * 0.84, fill[1]], [r * 0.85, L * 0.96, fill[1]], [r * 0.85, L + 0.04, fill[1]]], n), 'jam');
  K.on(o, turn([[0, 0.01, '#ffffff'], [r * 0.9, 0.01], [r * 0.985, 0.16], [r * 0.985, L * 0.84], [r * 0.88, L * 0.97], [r * 0.88, L + 0.05]], n), 'glassFull', { cast: false });
  K.on(o, lidGeo(r, L, H, lid, lid2), metal ? 'kMetal' : 'satin'); if (cell) K.on(o, wrap(K.sheet, cell, r * 0.995, L * 0.2, L * 0.72), K.sheet.mat, { cast: false });
}
// A tin: steel rims, its paper round it, rings pressed into the top.
export function tin(K, o, { cell, body = '#c9d0d6', lid = '#d5dbe0', plastic = false, ribs = false } = {}) {
  o = get(K, o); const { r, h } = o, n = sides(r), e = Math.min(0.14, h * 0.05), pts = [[0, 0, lid], [r * 0.97, 0], [r, e * 0.5], [r, e], [r * 0.965, e * 1.4]];
  if (ribs) for (let i = 1; i < 9; i++) { const y = e * 1.4 + (h - e * 2.8) * i / 9; pts.push([r * (i % 2 ? 0.945 : 0.965), y, body]); }
  pts.push([r * 0.965, h - e * 1.4, lid], [r, h - e], [r, h - e * 0.4], [r * 0.96, h]); if (plastic) pts.push([0, h]); else pts.push([r * 0.9, h - 0.02], [r * 0.88, h - 0.05], [r * 0.62, h - 0.05], [r * 0.6, h - 0.02], [r * 0.34, h - 0.02], [r * 0.32, h - 0.05], [0, h - 0.05]);
  K.on(o, turn(pts, n), plastic ? 'satin' : 'kMetal'); if (cell) K.on(o, wrap(K.sheet, cell, r * 0.975, e * 1.5, h - e * 1.5), K.sheet.mat, { cast: false });
}
// A mug, filled nearly to the brim. a: where its handle points.
export function mug(K, o, { c = '#3c78c8', drink = ['#7a4a26', '#5a3218'], a = 0.6, band = null } = {}) {
  o = get(K, o); const { r, h } = o, n = sides(r), b = band || c;
  K.on(o, join([turn([[0, 0, c], [r * 0.8, 0], [r * 0.9, 0.1], [r * 0.97, h * 0.2], [r, h * 0.6, c], [r, h * 0.6, b], [r, h * 0.82, b], [r, h * 0.82, c], [r, h - 0.08], [r * 0.95, h, '#fbf6ec'], [r * 0.86, h - 0.06, '#fbf6ec'], [r * 0.85, h - 0.3, '#e6dccb']], n),
    paint(new THREE.TorusGeometry(h * 0.28, r * 0.15, 8, 20, Math.PI * 1.24).rotateZ(-Math.PI * 0.62).translate(r * 0.9, h * 0.5, 0), c).rotateY(a)]), 'kGloss');
  K.on(o, turn([[r * 0.87, h - 0.2, drink[0]], [r * 0.7, h - 0.19, drink[0]], [r * 0.5, h - 0.19, drink[1]], [0, h - 0.19, drink[1]]], n), 'jam', { cast: false });
}
// Plates (or bowls) piled up; the top one's rim is where you stand.
export function pile(K, o, { n = 5, c = '#fbf6ec', bands = ['#3c78c8', '#d8402f'], deep = false } = {}) {
  o = get(K, o); const { r, h } = o, s = sides(r), q = h / n, L = [];
  for (let i = 0; i < n; i++) { const y = i * q, b = bands[i % bands.length], k = 1 - (i % 3) * 0.018, top = i === n - 1; L.push(turn([[0, 0, c], [r * 0.5 * k, 0], [r * 0.56 * k, q * 0.16], [r * (deep ? 0.86 : 0.93) * k, q * 0.6], [r * 0.99 * k, q * 0.84], [r * 0.99 * k, q * 0.84, b], [r * 0.985 * k, q, b], [r * 0.9 * k, q, b], [r * 0.9 * k, q, c], ...(top ? [[r * 0.66, q * 0.86], [0, q * 0.86]] : [[r * 0.62, q * 0.8]])], s).rotateY(i * 0.7).translate((i % 2) * 0.03, y, ((i * 7) % 3 - 1) * 0.03)); }
  K.on(o, join(L), 'kGloss');
}
// A printed carton; a gable on top is left out: its top is flat, with a fold and a cap.
export function carton(K, o, front, side, { top = '#f4f1e8', cap = null, r = 0.1 } = {}) {
  o = get(K, o); const { w, h, d } = o, S = K.sheet; K.on(o, chip(w, h, d, r, 2), 'satin', { dy: h / 2, cast: true }); const g = (W, c) => S.lay(new THREE.PlaneGeometry(W, h - r * 1.4), c), e = 0.008;
  K.on(o, join([g(w - r * 1.4, front).translate(0, h / 2, d / 2 + e), g(w - r * 1.4, front).rotateY(Math.PI).translate(0, h / 2, -d / 2 - e), g(d - r * 1.4, side).rotateY(Math.PI / 2).translate(w / 2 + e, h / 2, 0), g(d - r * 1.4, side).rotateY(-Math.PI / 2).translate(-w / 2 - e, h / 2, 0)]), S.mat, { cast: false });
  const L = [block(w - 0.1, 0.05, 0.1, 0.02, top)]; if (cap) L.push(gear(w * 0.2, w * 0.215, 0.12, cap, 12).translate(w * 0.18, 0, d * 0.14), turn([[w * 0.2, 0.06, cap], [0, 0.06]], 14).translate(w * 0.18, 0, d * 0.14)); K.on(o, join(L), 'satin', { dy: h - (cap ? 0.06 : 0.025), cast: false });
}
// Sugar cubes: a neat block of them, each a hair askew.
export function cubes(K, o) {
  o = get(K, o); const { w, h, d } = o, ny = Math.max(1, Math.round(h)), q = h / ny, L = [];
  for (let y = 0; y < ny; y++) for (let x = 0; x < 2; x++) for (let z = 0; z < 2; z++) { const k = (x * 5 + z * 3 + y * 7) % 4; L.push(block(w / 2 - 0.03, q - 0.01, d / 2 - 0.03, 0.09, ['#ffffff', '#fbfaf6', '#f6f3ee', '#fffdf8'][k], 2).rotateY((k - 1.5) * 0.02).translate((x - 0.5) * w / 2, (y + 0.5) * q, (z - 0.5) * d / 2)); }
  K.on(o, join(L), 'foodMatte');
}
// A round fruit with a flat cut on top: you see its flesh.
export function halved(K, o, { skin = ['#ee6d08', '#ffa32a'], pith = '#fff0d0', flesh = '#ff9a2b', n = 10 } = {}) {
  o = get(K, o); const { r, h } = o, L = [], R = r * 0.96;
  L.push(paint(shape(new THREE.SphereGeometry(1, 32, 16), (v) => { const y = Math.min(0.78, v.y); const k = v.y > 0.78 ? Math.sqrt(1 - 0.78 * 0.78) * (v.y >= 1 ? 0 : Math.sqrt((1 - v.y) / 0.22)) : Math.hypot(v.x, v.z), l = Math.hypot(v.x, v.z) || 1; v.set(v.x / l * k * r, (y + 1) / 1.78 * h, v.z / l * k * r); }), (x, y, z, c) => mixHex(skin[0], skin[1], clamp(y / h + 0.1 * Math.sin(x * 9) * Math.sin(z * 8), 0, 1), c)));
  const t = R * 0.66; L.push(turn([[t, h - 0.02, skin[1]], [t, h + 0.004, pith], [0, h + 0.004, pith]], 30)); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, s = new THREE.CircleGeometry(t * 0.84, 5, a + 0.06, TAU / n - 0.12).rotateX(-Math.PI / 2).translate(0, h + 0.012, 0); L.push(paint(s, flesh)); }
  K.on(o, join(L), 'food');
}
// A croissant, plump, its ridges browned.
export function croissant(K, o, { c0 = '#8f4f17', c1 = '#eeb662' } = {}) {
  o = get(K, o); const { w, h, d } = o, long = Math.max(w, d), wide = Math.min(w, d), R = h * 0.56, N = 40, g = closedTube([V(-long * 0.46, R * 0.5, wide * 0.24), V(-long * 0.26, R * 0.8, -wide * 0.06), V(0, R * 0.9, -wide * 0.16), V(long * 0.26, R * 0.8, -wide * 0.06), V(long * 0.46, R * 0.5, wide * 0.24)], R, N, 16, 0.75);
  shape(g, (v) => { const u = v.x / long, k = 1 + 0.1 * Math.sin(u * 46 + v.z * 1.4); v.y *= k; v.z = v.z * (1 + 0.06 * Math.sin(u * 46)); v.y = clamp(v.y, 0.02, h); });
  paint(g, (x, y, z, c) => mixHex(c0, c1, clamp(0.35 + 0.65 * (0.5 + 0.5 * Math.sin((x / long) * 46 + z * 1.4)) * clamp(y / h + 0.25, 0, 1), 0, 1), c)); K.on(o, d > w ? g.rotateY(Math.PI / 2) : g, 'foodMatte');
}
// A bottle with a cap: body, shoulder, neck. (o.h in all)
export function bottle(K, o, { glass = '#2f6b3a', fill = null, cap = '#e0b64a', cell, neck = 0.34, at = 0.62 } = {}) {
  o = get(K, o); const { r, h } = o, n = sides(r), b = h * at;
  K.on(o, turn([[0, 0.02, glass], [r * 0.9, 0.02], [r, 0.16], [r, b], [r * 0.86, b + h * 0.06], [r * neck * 1.1, b + h * 0.18], [r * neck, h - h * 0.1]], n), fill ? 'jam' : 'kGloss');
  K.on(o, join([turn([[r * neck * 1.05, h * 0.89, cap], [r * neck * 1.3, h * 0.9], [r * neck * 1.3, h - 0.03], [r * neck * 1.2, h], [0, h]], 18)]), 'kMetal'); if (cell) K.on(o, wrap(K.sheet, cell, r * 1.03, b * 0.16, b * 0.86), K.sheet.mat, { cast: false });
}
// Crumbs, hoops and sprinkles lying about: [x, z] each, y up.
export function litter(K, list, y, make, mat) { const L = list.map(([x, z], i) => make(i).rotateY(i * 2.4).translate(x, y, z)); K.put(join(L), mat, 0, 0, 0, { cast: false }); }
export const crumb = (i, c = ['#c98a45', '#a8652a', '#e3b063']) => block(0.1 + (i % 3) * 0.05, 0.07, 0.09 + (i % 2) * 0.05, 0.03, c[i % c.length]).translate(0, 0.035, 0);
export const hoop = (i, c = ['#e9a13b', '#d8402f', '#3fae9b', '#ffd23f']) => paint(new THREE.TorusGeometry(0.17, 0.075, 6, 12).rotateX(Math.PI / 2), c[i % c.length]).translate(0, 0.075, 0);
// A plain wall made of a picture: [x, y, z] of its middle, turned by ry.
export const sign = (K, cell, w, h, x, y, z, ry = 0, rx = 0) => { const m = K.put(K.sheet.lay(new THREE.PlaneGeometry(w, h).rotateX(rx), cell), K.sheet.mat, x, y, z, { cast: false, shade: false }); m.rotation.y = ry; return m; };
// A floor with a pattern (drawn with p: [w, h] metres are [W, H] dots), lying on a piece of the plan.
export function inlay(K, o, px, draw, { inset = 0.3, lit = true } = {}) { o = get(K, o); return K.decal(o.w - inset * 2, o.d - inset * 2, px, (p, W, H) => draw(p, W, H, W / (o.w - inset * 2)), o.x, o.top, o.z, { lit }); }
// A checked cloth's pattern, to draw.
export const gingham = (c, c2, n = 8) => (p, W, H) => { const q = W / n; p.fillStyle = '#fffaf0'; p.fillRect(0, 0, W, H); for (let j = 0; j * q < H; j++) for (let i = 0; i < n; i++) { const k = (i % 2) + (j % 2); if (k) { p.fillStyle = k > 1 ? c : c2; p.fillRect(i * q, j * q, q + 1, q + 1); } } p.strokeStyle = c; p.lineWidth = q * 0.18; p.strokeRect(q * 0.1, q * 0.1, W - q * 0.2, H - q * 0.2); };
// A slice of bread, standing: its crust round it, the crumb on both faces (w wide, h high, d thick).
export const bread = (crust, lit, w, h, d) => join([paint(chip(w, h, d, Math.min(0.38, d * 0.3), 3), (x, y, z, c) => mixHex(crust, lit, clamp(0.14 + 0.1 * Math.sin(x * 5) * Math.sin(z * 4), 0, 1), c)), ...[1, -1].map((q) => { const e = Math.min(0.42, w * 0.09), g = new THREE.PlaneGeometry(w - e * 2, h - e * 2, 8, 5); paint(g, (x, y, z, c) => mixHex(crust, lit, clamp(0.5 + Math.min(w / 2 - e - Math.abs(x), h / 2 - e - Math.abs(y)) * 0.9 + 0.08 * Math.sin(x * 4.1) * Math.sin(y * 5.3), 0, 1), c)); return (q < 0 ? g.rotateY(Math.PI) : g).translate(0, 0, q * (d / 2 + 0.006)); })]);
export { V, TAU, disc, oval, ball, orangeGeo };
