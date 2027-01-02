// Toast Launch (2.0): two kitchen counters with a drop between them, a breakfast plate in the middle, and on each counter a
// giant toaster that throws whoever stands on its toast over to the other side (the brown slice) or into the middle (the white one).
import * as THREE from 'three';
import { Gimmick, BIG, later } from './base.js';
import { jar, tin, mug, pile, carton, cubes, halved, croissant, gear, wrap, label, word, sign, inlay, litter, crumb, hoop, sides, disc, oval, PIC, V, TAU, gingham, bread } from './props.js';
import { chip, turn, paint, join, block, wire, ball, shape, panel, closedTube, leafGeo, mixHex, slab, canvasTex, lumpy } from '../world.js';
import { clamp, G as G0, FLOOR_Y } from '../core.js';

// ---------------------------------------------------------------- the numbers
const G = G0 / BIG, F = FLOOR_Y / BIG; // (2.2: in the plan's metres, see base.js)
const WARN = 1.8, REST = 5, FIRST = 5, FAR_LAST = later(19.5), LAST = later(31), TOP = 5.4, STAND = 0.4;
// The two toasters (0: red, east; 1: mint, west) and where each slice throws: how high over the slice, for how long.
const arc = (from, to, up) => { const vy = Math.sqrt(2 * G * up), T = vy / G + Math.sqrt(2 * (from[1] + up - to[1]) / G); return { from, to, vy, T, vx: (to[0] - from[0]) / T, vz: (to[2] - from[2]) / T }; };
const SIDE = [['E', 1, '#ff5a42'], ['W', -1, '#35c9a8']].map(([s, k, glow]) => ({ s, k, glow, x: 18.5 * k, z: 17 * k,
  far: arc([18.5 * k, TOP, 18.8 * k], [-17 * k, 4.2, 15.6 * k], 7.5), mid: arc([18.5 * k, TOP, 15.2 * k], [3.4 * k, 0, 3.2 * k], 2.6), cut: arc([18.5 * k, TOP, 18.8 * k], [3.4 * k, 0, 3.2 * k], 2.6) }));
const AIR = SIDE[0].far.T + 0.4; // (s: longer than any flight)
const at = (x, y, z) => _v.set(x * BIG, y * BIG, z * BIG);
// The ticks of its clock: faster and faster.
const TICKS = (() => { const L = []; let t = 0, d = 0.34; while (t < WARN - 0.05) { L.push(t); t += d; d = Math.max(0.06, d * 0.84); } return L; })();
const ease = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

// ---------------------------------------------------------------- the look
function sky(x, w, h) { // a bright kitchen in the morning, far off
  const g = x.createLinearGradient(0, 0, 0, h * 0.56); g.addColorStop(0, '#fff3df'); g.addColorStop(0.55, '#ffe3b8'); g.addColorStop(1, '#f2c48c'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  const R = (c, a, b, W, H) => { x.fillStyle = c; x.fillRect(a * w, b * h, W * w, H * h); };
  R('#e9b987', 0, 0.5, 1, 0.06); R('#8fc2b4', 0, 0.44, 0.3, 0.12); R('#8fc2b4', 0.62, 0.44, 0.38, 0.12); R('#6fa596', 0, 0.435, 0.3, 0.012); R('#6fa596', 0.62, 0.435, 0.38, 0.012); // cupboards, a worktop
  for (const a of [0.02, 0.09, 0.16, 0.23, 0.65, 0.72, 0.79, 0.86, 0.93]) R('#a6d3c6', a, 0.455, 0.055, 0.09);
  for (const [a, W] of [[0.36, 0.2], [0.86, 0.1]]) { R('#fffdf4', a - 0.008, 0.2, W + 0.016, 0.24); const s = x.createLinearGradient(0, 0.2 * h, 0, 0.44 * h); s.addColorStop(0, '#bfe6ff'); s.addColorStop(0.7, '#f4fbff'); s.addColorStop(1, '#d8f0b4'); x.fillStyle = s; x.fillRect(a * w, 0.215 * h, W * w, 0.21 * h); R('#fffdf4', a + W / 2 - 0.004, 0.2, 0.008, 0.24); R('#fffdf4', a, 0.315, W, 0.012); } // windows
  disc(x, 0.5 * w, 0.27 * h, 0.03 * h, '#fff6c9'); R('#ef6b52', 0.345, 0.19, 0.03, 0.27); R('#ef6b52', 0.56, 0.19, 0.03, 0.27); // curtains
  R('#b9793f', 0.04, 0.27, 0.22, 0.012); R('#b9793f', 0.66, 0.27, 0.16, 0.012); // shelves with pots
  for (const [a, c, r] of [[0.06, '#e2574a', 0.03], [0.1, '#f4c044', 0.024], [0.14, '#5aa39a', 0.034], [0.19, '#fff', 0.026], [0.23, '#d98a4a', 0.03], [0.68, '#5aa39a', 0.03], [0.72, '#f4c044', 0.026], [0.77, '#e2574a', 0.034]]) R(c, a, 0.27 - r, 0.022, r);
  for (const a of [0.12, 0.46, 0.8]) { R('#7a5a44', a - 0.001, 0, 0.002, 0.1); oval(x, a * w, 0.115 * h, 0.022 * w, 0.03 * h, '#d8402f'); oval(x, a * w, 0.14 * h, 0.012 * w, 0.016 * h, '#fff7d0'); } // lamps
}
function floor(x, w, h) { // tiles far below, in a soft check, and the shade of the counters
  const n = 26, q = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? '#ecc08c' : '#f6d9ac'; x.fillRect(i * q, j * q, q, q); } x.strokeStyle = 'rgba(150,96,52,.3)'; x.lineWidth = 1.5; for (let i = 0; i <= n; i++) { x.strokeRect(i * q, -5, 0, h + 10); x.strokeRect(-5, i * q, w + 10, 0); }
  const s = (a, b, W, H) => { const k = w / 600; x.save(); x.filter = 'blur(12px)'; x.fillStyle = 'rgba(70,36,18,.62)'; x.fillRect(w / 2 + (a - W / 2) * k, h / 2 + (b - H / 2) * k, W * k, H * k); x.restore(); }; s(18, 0, 30, 60); s(-18, 0, 30, 60); s(0, 0, 18, 18);
}
// A counter's top: pale stone with flecks, a band near its edge, a few crumbs and rings where cups stood.
const stone = (flecks, band, rings) => (p, W, H) => {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) { p.fillStyle = flecks[i % flecks.length]; p.globalAlpha = 0.16 + r() * 0.3; p.save(); p.translate(r() * W, r() * H); p.rotate(r() * 6.3); const a = 1.5 + r() * 5; p.beginPath(); p.moveTo(-a, 0); p.lineTo(0, -a * 0.6); p.lineTo(a, a * 0.2); p.lineTo(a * 0.1, a * 0.7); p.fill(); p.restore(); }
  p.globalAlpha = 0.85; p.strokeStyle = band; p.lineWidth = W * 0.011; p.strokeRect(W * 0.03, W * 0.03, W * 0.94, H - W * 0.06); p.globalAlpha = 0.5; p.lineWidth = W * 0.004; p.strokeRect(W * 0.05, W * 0.05, W * 0.9, H - W * 0.1);
  p.globalAlpha = 0.2; p.strokeStyle = '#6b3b1c'; for (const [a, b, q] of rings) { p.lineWidth = W * 0.008; p.beginPath(); p.arc(a * W, b * H, q * W, 0.4, 5.6); p.stroke(); } p.globalAlpha = 1;
};

function look(K) {
  const m = K.m, S = K.sheet, china = '#fbf6ec', quiet = { cast: false, shade: false };
  const ceramic = { surface: 'ceramic' }, glass = { surface: 'glass' }, steel = { surface: 'steel' }, wood = { surface: 'wood' }, card = { surface: 'cardboard' }, own = {};
  const set = (re, p) => { for (const o of K.all(re)) own[o.id] = p; };
  set(/^(counter|plate|cup|sugar|mug)/, ceramic); set(/^(rim|paper|carton|cereal)/, card); set(/^(bread|tray|shelf|pepper|bin|post|sheetW)/, wood); set(/^(tin|t[bcf]|rail|lever|coffee|tea1|pot|sheetE|rack|napkin|dial)/, steel); set(/^(honey|jam|berry|glass|shaker|potW)/, glass);
  K.solids(own);
  // (2.2) What sticks out of those: the slices hanging under a toaster, the bin's handle, pancakes, mug handles, a spout.
  for (const k of [1, -1]) { K.solid(0, 18.5 * k, 17 * k, 8.6, 5.9, 2.1, 2.9, steel); K.solid(0, 15.5 * k, 0.25 * k, 2, 0.5, 2.85, 3.15, wood); K.solid(1, 14.8 * k, -7.4 * k, 2.45, 0, 0, 4.4); }
  K.solid(1, 13.95, -20.5, 0.45, 0, 4.7, 6.5, ceramic); K.solid(1, 24, -20.3, 0.45, 0, 4.7, 6.5, ceramic); K.solid(1, 24, -4, 0.6, 0, 4.8, 6.2, steel);

  // the two counters: a rounded edge, a stone top, cupboards down to the floor
  for (const { s, k } of SIDE) {
    const E = k > 0, c = K.o('counter' + s), rim = K.o('rim' + s), a = E ? ['#fff3da', '#f2dcb4', '#d9b98a'] : ['#bfe0d4', '#9accbd', '#6fa596'], ry = E ? 0 : Math.PI;
    K.on(rim, chip(rim.w, rim.h, rim.d, 0.75, 3), 'satin', { dy: rim.h / 2 }).geometry; paint(K.W.scene.children[K.W.scene.children.length - 1].geometry, E ? '#ffcf3a' : '#ffd95e');
    K.on(c, block(c.w, 0.3, c.d, 0.12, c.color, 2), 'satin', { dy: c.h - 0.15 }); inlay(K, c, 1024, stone(E ? ['#c98a45', '#d8402f', '#8a6a4a', '#ffffff'] : ['#4f8f86', '#ffffff', '#2b7f71', '#e0a94a'], E ? '#e2a04a' : '#4f9f92', E ? [[0.3, 0.44, 0.05], [0.74, 0.62, 0.06]] : [[0.66, 0.4, 0.05], [0.25, 0.7, 0.06]]), { inset: 0.25 }).rotation.y = ry;
    K.put(block(c.w - 1.6, -2.2 - F, c.d - 1.6, 0.4, a[1]), 'satin', c.x, (F - 2.2) / 2, 0, { shade: false });
    const door = panel(8.4, 25, [[0, 0, a[2]], [0, 0.35, a[1]], [0.3, 0.5, a[0]], [1.4, 0.5, a[0]], [1.8, 0.2, a[2]], [2.6, 0.35, a[1]]]), draw = panel(8.4, 5.6, [[0, 0, a[2]], [0, 0.35, a[1]], [0.3, 0.5, a[0]], [0.9, 0.5, a[0]], [1.2, 0.3, a[1]]]), knob = ball(0.55, 2); paint(knob, E ? '#d8402f' : '#e0a94a');
    const unit = join([door.clone().translate(0, 0, 0), draw.clone().translate(0, 16, 0), knob.clone().translate(3, 9, 1), knob.clone().translate(0, 16, 1)]), L = [];
    for (let i = 0; i < 5; i++) for (const q of [-1, 1]) L.push(unit.clone().translate(0, 0, c.w / 2 - 0.8).rotateY(q * Math.PI / 2).translate(0, 0, (i - 2) * 8.8));
    for (let i = 0; i < 2; i++) for (const q of [0, Math.PI]) L.push(unit.clone().translate((i - 0.5) * 8.6, 0, c.d / 2 - 0.8).rotateY(q)); K.put(join(L), 'satin', c.x, -21, 0, quiet);
  }

  // the bridges: a folded newspaper, a bread board; the plate on a bar stool
  const news = S.cell(504, 140, (p, w, h) => {
    p.fillStyle = '#f1ece0'; p.fillRect(-2, -2, w + 4, h + 4); word(p, 'THE MORNING CRUMB', w * 0.5, 17, 24, '#2b2724', { max: w * 0.9 }); p.fillStyle = '#2b2724'; p.fillRect(8, 31, w - 16, 2); p.fillRect(8, 35, w - 16, 1);
    word(p, 'TOAST CAN FLY!', w * 0.3, 50, 20, '#2b2724', { max: w * 0.52 }); word(p, 'Experts: "It lands butter side down"', w * 0.3, 65, 9, '#55504a', { weight: 700, max: w * 0.52 });
    p.fillStyle = '#c9c1b2'; p.fillRect(w * 0.62, 42, w * 0.34, 60); PIC.toast(p, w * 0.72, 72, 46); PIC.toast(p, w * 0.86, 60, 30); p.fillStyle = '#8f897f'; for (let c = 0; c < 4; c++) for (let i = 0; i < 9; i++) if (!(c > 1 && i < 5)) p.fillRect(10 + c * (w * 0.245), 78 + i * 6.4, w * (i % 4 === 3 ? 0.13 : 0.22), 2.2);
  });
  const P = K.o('paper'); K.on(P, join([0, 1, 2, 3].map((i) => paint(chip(P.w - (i % 2) * 0.5, 0.26, P.d - (i % 2) * 0.16, 0.12, 2), ['#d9d2c3', '#efe9dc', '#cfc7b6', '#f1ece0'][i]).translate((i % 2) * 0.2, 0.13 + i * 0.243, 0))), 'matte');
  K.put(S.lay(new THREE.PlaneGeometry(P.w - 0.3, P.d - 0.25).rotateX(-Math.PI / 2), news), S.mat, 0, P.top + 0.008, P.z, { cast: false });
  const B = K.o('bread'); K.on(B, join([-2, -1, 0, 1, 2].map((i) => paint(chip(B.w, B.h, B.d / 5 - 0.01, i % 2 ? 0.04 : 0.05, 1), ['#b9783c', '#dba463', '#c98d4f', '#dba463', '#b9783c'][i + 2]).translate(0, B.h / 2, i * B.d / 5))), 'timber');
  K.put(join([turn([[0.62, 0, '#7c4b22'], [0.62, 0.02, '#7c4b22'], [0.46, 0.02, '#3c2210'], [0, 0.02, '#3c2210']], 22).translate(7.6, 0, 0), ...[[-5, 0.9, 0.4], [-2.6, -1.2, 0.2], [3.5, 0.5, -0.3], [5.6, -1.1, 0.35], [0.8, 1.5, -0.15]].map(([x, z, a]) => slab(2.2, 0.012, 0.06, '#8f5a2c').rotateY(a).translate(x, 0.008, z))]), 'matte', 0, B.top, B.z, quiet);
  litter(K, [[-6.2, -8.1], [-4.4, -10.3], [-1.6, -8], [1.9, -10.6], [3.3, -7.6], [5, -9.3], [-3.2, -9.1], [6.6, -7.4], [12.2, 7.9], [13.4, 11.2], [-12.4, -7.7], [-13.1, -11.3], [20.2, 5.8], [-20.4, -5.9], [16, 12.3], [-16.4, -12.1]], 0, crumb, 'matte');
  const D = K.o('plate'), r = D.r;
  K.on(D, turn([[0, 0, '#d9d2c4'], [r * 0.52, 0], [r * 0.6, 0.12], [r * 0.95, 0.74, china], [r * 0.995, 0.88], [r * 0.985, 0.985, '#3c78c8'], [r * 0.955, 1, '#3c78c8'], [r * 0.955, 1, china], [r * 0.9, 1, china], [r * 0.9, 1, '#3c78c8'], [r * 0.885, 1, '#3c78c8'], [r * 0.885, 1, china], [0, 1, '#fffdf7']], 72), 'kGloss');
  K.decal(r * 1.72, r * 1.72, 1024, (p, w) => { // the egg on it, painted flat: it never gets in your way
    const q = w / 2; p.translate(q, q); p.fillStyle = 'rgba(96,60,30,.18)'; const blob = (k, dx, dy) => { p.beginPath(); for (let i = 0; i <= 80; i++) { const a = (i / 80) * TAU, R = k * (1 + 0.11 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5 + 2) + 0.03 * Math.sin(a * 9)); p.lineTo(dx + Math.cos(a) * R, dy + Math.sin(a) * R * 0.94); } p.fill(); };
    blob(q * 0.74, 10, 14); p.fillStyle = '#e9c48a'; blob(q * 0.72, 0, 0); p.fillStyle = '#fffdf8'; blob(q * 0.69, 0, 0); p.fillStyle = 'rgba(214,196,160,.35)'; blob(q * 0.4, 12, 14); const g = p.createRadialGradient(-q * 0.08, -q * 0.1, q * 0.02, 0, 0, q * 0.3); g.addColorStop(0, '#ffe27a'); g.addColorStop(0.55, '#ffbd1f'); g.addColorStop(1, '#f08c12'); disc(p, 0, 0, q * 0.285, g); oval(p, -q * 0.1, -q * 0.13, q * 0.075, q * 0.04, 'rgba(255,255,255,.85)', -0.6);
    p.fillStyle = 'rgba(60,40,24,.6)'; for (let i = 0; i < 60; i++) { const a = i * 2.4, R = q * (0.1 + ((i * 37) % 60) / 100); p.fillRect(Math.cos(a) * R, Math.sin(a) * R, 3.4, 3.4); }
  }, 0, D.top, 0, { round: true });
  K.put(join([turn([[0, 0, '#a5642f'], [4.9, 0], [5.3, 0.3], [5.3, 1.1, '#c27c40'], [4.9, 1.4], [0, 1.4]], 40).translate(0, -2.45, 0), ...[0, 1, 2, 3].map((i) => new THREE.CylinderGeometry(0.55, 0.42, 34.4, 10).translate(0, -17, 0).rotateZ(0.1).rotateY(i * Math.PI / 2 + Math.PI / 4).translate(Math.cos(i * Math.PI / 2 + Math.PI / 4) * 3, -2.2, -Math.sin(i * Math.PI / 2 + Math.PI / 4) * 3)).map((g) => paint(g, '#b06f38')), paint(new THREE.TorusGeometry(4.6, 0.3, 8, 36).rotateX(Math.PI / 2), '#8f5527').translate(0, -18, 0)]), 'timberY', 0, 0, 0, { shade: false });

  // labels
  const L = (w, h, o) => S.cell(w, h, (p, W, H) => label(p, W, H, o)), lab = {
    honeyE: L(300, 96, { bg: '#fff3cf', band: '#e08a12', name: 'HONEY', sub: 'slow but golden', pic: 'sun', n: 2 }), honeyW: L(300, 96, { bg: '#fff0da', band: '#e9642a', name: 'MARMALADE', sub: 'with bits', pic: 'orange', n: 2 }),
    jamE: L(260, 84, { bg: '#fff1ee', band: '#b3213a', name: 'JAM', sub: 'strawberry', pic: 'berry', n: 2 }), jamW: L(260, 84, { bg: '#f3eefc', band: '#5a3a9c', name: 'BERRY', sub: 'very purple', pic: 'grape', n: 2 }),
    berryE: L(260, 88, { bg: '#fff8e6', band: '#7c9a3c', name: 'OATS', sub: 'rolled, then tumbled', pic: 'wheat', n: 2 }), berryW: L(260, 88, { bg: '#fff3d6', band: '#d8402f', name: 'LOOPS', sub: 'mostly holes', pic: 'sun', n: 2 }),
    coffeeE: L(330, 92, { bg: '#f3e4cf', band: '#6b3f25', name: 'COFFEE', sub: 'wide awake', pic: 'bean', n: 2 }), coffeeW: L(330, 92, { bg: '#fdf3dc', band: '#7c9a3c', name: 'OATS', sub: 'good morning', pic: 'wheat', n: 2 }),
    tinAE: L(330, 150, { bg: '#fff3e6', band: '#c8321f', name: 'TOMATOES', sub: 'whole & peeled', pic: 'tomato', n: 2 }), tinAW: L(330, 150, { bg: '#fff6de', band: '#e58a1f', name: 'PEACHES', sub: 'in syrup', pic: 'orange', col: '#f6a04a', n: 2 }),
    tinBE: L(330, 160, { bg: '#eaf6f2', band: '#2f6f67', name: 'SARDINES', sub: 'shoulder to shoulder', pic: 'fish', n: 2 }), tinBW: L(330, 160, { bg: '#f2f8ea', band: '#3f7d33', name: 'PEAS', sub: 'a great many', pic: 'leaf', n: 2 }),
    tea1E: L(200, 44, { bg: '#e8f0fb', band: '#2e5fa8', name: 'TEA', pic: 'leaf', n: 2 }), tea1W: L(200, 44, { bg: '#f6e7da', band: '#6b3a20', name: 'COCOA', pic: 'bean', n: 2 }),
    sugarW: L(260, 84, { bg: '#e6f2e6', band: '#274d37', name: 'GREEN TEA', sub: 'calm', pic: 'leaf', n: 2 }), shakerE: L(200, 60, { bg: '#ffffff', band: '#8fa3b0', name: 'SUGAR', pic: 'star', col: '#8fc6e6', n: 2 }), shakerW: L(200, 60, { bg: '#fbeadb', band: '#8a4422', name: 'CINNAMON', pic: 'sun', col: '#a5572c', n: 2 }),
    teaA: L(200, 46, { bg: '#fff5f7', band: '#ee7f9c', name: 'YOGHURT', pic: 'berry', n: 2 }), milk: L(110, 200, { bg: '#f8fcff', band: '#2e5fa8', name: 'MILK', sub: 'fresh today', pic: 'cow' }), juice: L(110, 200, { bg: '#fff6e0', band: '#ff8a1e', name: 'JUICE', sub: 'squeezed', pic: 'orange' }),
  };
  // round things with a label
  jar(K, 'honeyE', { fill: ['#c9780c', '#ffc23a'], lid: '#fff3cf', cell: lab.honeyE }); jar(K, 'honeyW', { fill: ['#c2500c', '#ff9a2e'], lid: '#ffe9d0', cell: lab.honeyW });
  jar(K, 'jamE', { lid: '#f3ece0', cell: lab.jamE }); jar(K, 'jamW', { fill: ['#2a1660', '#6a48b8'], lid: '#e9e2f7', cell: lab.jamW });
  jar(K, 'berryE', { fill: ['#c9a768', '#f0dcae'], lid: '#a8743f', cell: lab.berryE }); jar(K, 'berryW', { fill: ['#d98a26', '#ffd06a'], lid: '#d8402f', cell: lab.berryW });
  for (const s of 'EW') {
    const E = s === 'E', ry = E ? 0 : Math.PI;
    tin(K, 'tinA' + s, { cell: lab['tinA' + s] }); tin(K, 'tinB' + s, { cell: lab['tinB' + s] }); tin(K, 'coffee' + s, { cell: lab['coffee' + s], lid: E ? '#8a5a3a' : '#a8c48a', plastic: true }); tin(K, 'tea1' + s, { cell: lab['tea1' + s], lid: E ? '#4f83c4' : '#a5683f', plastic: true });
    for (const [id, n] of [['tinA', 5], ['tinB', 4]]) { const o = K.o(id + s); let y = o.y; const c = ['#d9a63a', '#5f9e52', '#4f8f86', '#d9503a', '#8a6ab0'], T = []; for (let i = 0; i < n && y > F + 1; i++) { const h = Math.min(7, y - F); T.push(turn([[0, 0, '#aab4bb'], [o.r, 0], [o.r, 0.3], [o.r * 0.97, 0.36, c[(i * 2 + (E ? 0 : 1)) % 5]], [o.r * 0.97, h * 0.36], [o.r * 0.97, h * 0.36, '#fff3dc'], [o.r * 0.97, h * 0.66, '#fff3dc'], [o.r * 0.97, h * 0.66, c[(i * 2 + (E ? 0 : 1)) % 5]], [o.r * 0.97, h - 0.36], [o.r, h - 0.3, '#aab4bb'], [o.r, h], [0, h]], 26).translate((i % 2) * 0.2, y - h - F, (i % 3) * 0.12)); y -= h; } K.put(join(T), 'satin', o.x, F, o.z, { shade: false }); } // the pile of tins under it
    // pepper and salt mills, turned
    { const o = K.o('pepper' + s), { r: q, h } = o, c = E ? ['#3a2217', '#5a3826', '#7a5136'] : ['#b9bfc4', '#dfe3e6', '#ffffff']; K.on(o, turn([[0, 0, c[0]], [q * 0.92, 0], [q, 0.18], [q * 0.98, 0.6, c[1]], [q * 0.66, h * 0.34], [q * 0.6, h * 0.45, c[2]], [q * 0.82, h * 0.62, c[1]], [q * 0.86, h * 0.68], [q * 0.86, h * 0.68, '#d8ac52'], [q * 0.86, h * 0.72, '#d8ac52'], [q * 0.86, h * 0.72, c[1]], [q, h * 0.84, c[2]], [q * 0.98, h * 0.93], [q * 0.86, h], [0, h]], 34), E ? 'satin' : 'kGloss'); }
    // the bread bin (or lunch box): a tunnel under a round lid
    { const c = E ? ['#c48d50', '#e0b378', '#8a5a2c'] : ['#5b79c4', '#8fb0f0', '#3c58a0']; for (const id of ['binN', 'binS']) { const o = K.o(id + s); K.on(o, join([paint(chip(o.w, o.h, o.d, 0.1, 2), c[1]).translate(0, o.h / 2, 0), ...(E ? [0.5, 1.1, 1.7, 2.3].map((y) => slab(o.w - 0.2, 0.05, o.d + 0.02, c[2]).translate(0, y, 0)) : [])]), E ? 'timber' : 'satin'); }
      const o = K.o('binR' + s); K.on(o, join([paint(chip(o.w, o.h, o.d, 0.26, 3), c[0]).translate(0, o.h / 2, 0), ...[-2.1, -1.26, -0.42, 0.42, 1.26, 2.1].map((z) => paint(chip(o.w - 0.5, 0.05, 0.7, 0.02, 1), c[1]).translate(0, o.h - 0.012, z))]), E ? 'timber' : 'satin'); K.put(wire([V(-0.9, 0, 0), V(-0.9, 0.25, 0), V(0.9, 0.25, 0), V(0.9, 0, 0)], 0.1, '#d8ac52', 16, 7).rotateX(Math.PI / 2).rotateY(E ? Math.PI : 0), 'kMetal', o.x, o.y + 0.3, o.z + (E ? -2.5 : 2.5), quiet);
      const b = K.o('binD' + s); K.on(b, paint(shape(new THREE.SphereGeometry(1, 26, 16), (v) => { v.set(v.x * b.w * 0.52, clamp((v.y + 0.75) / 1.65, 0, 1) * b.h, v.z * b.d * 0.54); }), (x, y, z, q) => mixHex('#8f5320', '#e0a860', clamp(0.35 + y / b.h * 0.3 + 0.35 * Math.sin(z * 7 + x * 2), 0, 1), q)), 'foodMatte'); }
    // butter dish / cream cheese
    { const o = K.o('butter' + s), q = E ? ['#ffd95a', '#ffeaa0'] : ['#f1eee6', '#ffffff']; K.on(o, join([block(o.w, 0.16, o.d, 0.07, E ? '#cfe3f2' : '#9fd0b8', 2).translate(0, 0.08, 0), paint(chip(o.w - 0.4, o.h - 0.16, o.d - 0.35, 0.16, 3), (x, y, z, c) => mixHex(q[0], q[1], clamp(y / o.h + 0.5, 0, 1), c)).translate(0.06, (o.h - 0.16) / 2 + 0.16, 0), block(0.28, o.h - 0.4, o.d - 0.4, 0.06, q[0], 2).rotateZ(0.5).translate(-o.w / 2 + 0.18, 0.5, 0)]), 'food'); }
    // the pot: a steel coffee maker, or a jug of orange juice
    { const o = K.o('pot' + s), t = K.o('potl' + s), q = o.r, h = o.h, n = 8;
      if (E) { K.on(o, join([new THREE.CylinderGeometry(q * 0.72, q, h * 0.5, n).translate(0, h * 0.25, 0), new THREE.CylinderGeometry(q * 0.98, q * 0.74, h * 0.46, n).translate(0, h * 0.77, 0), new THREE.CylinderGeometry(q * 0.8, q * 0.8, h * 0.08, 24).translate(0, h * 0.51, 0)].map((g) => { const f = g.toNonIndexed(); f.computeVertexNormals(); return paint(f, '#cfd7dd'); })), 'kMetal'); K.put(closedTube([V(0, 0, 0), V(0.9, 0.3, 0), V(1.5, 0.9, 0)], 0.5, 10, 8, 0.2), 'kMetal', o.x + q * 0.8, o.top - 1.5, o.z); }
      else { K.on(o, turn([[0, 0.12, '#f07a10'], [q * 0.8, 0.12], [q * 0.9, 0.5], [q * 0.93, h * 0.5, '#ff9d2e'], [q * 0.82, h * 0.78, '#ffb04a'], [0, h * 0.78, '#ffc56a']], 40), 'jam'); K.on(o, turn([[0, 0.02, '#fff'], [q * 0.86, 0.02], [q * 0.97, 0.4], [q * 0.99, h * 0.5], [q * 0.88, h * 0.82], [q * 0.94, h]], 40), 'glassFull', { cast: false }); K.put(join([0, 1, 2, 3].map((i) => turn([[0, 0, '#fff0c8'], [0.72, 0], [0.72, 0.16, '#ff8a1e'], [0, 0.17, '#ffd48a']], 20).rotateX(0.3 + i).rotateY(i * 1.7).translate(Math.cos(i * 1.7) * 1.1, h * 0.72 - i * 0.14, Math.sin(i * 1.7) * 1.1))), 'food', o.x, o.y, o.z, { cast: false }); }
      K.on(t, turn([[0, 0, t.color], [q, 0], [t.r, 0.14], [t.r * 0.98, 0.5], [t.r * 0.9, t.h], [0, t.h]], E ? 8 : 40), 'satin'); const H = K.o('poth' + s), d = E ? 1 : -1; K.on(H, join([block(H.w, 0.5, 0.9, 0.22, H.color, 3).translate(0, H.h - 0.25, 0), block(0.7, H.h, 0.9, 0.22, H.color, 3).translate(-d * (H.w / 2 - 0.35), H.h / 2, 0), block(H.w, 0.5, 0.9, 0.22, H.color, 3).translate(0, 0.25, 0)]), 'satin'); }
    // pancakes (or waffles), syrup running down, a pat of butter painted on top: you stand there
    { const a = K.o('pan0' + s), b = K.o('pan1' + s), y1 = b.top - a.y, N = 7, q = y1 / N, L2 = []; for (let i = 0; i < N; i++) { const R = a.r * (1 - 0.012 * i - (i % 2) * 0.02), top = i === N - 1; L2.push(turn([[0, 0, '#f3cf8c'], [R * 0.93, 0, '#f3cf8c'], [R, q * 0.35, '#f0c47a'], [R * 0.995, q * 0.65, '#e0a552'], [R * 0.93, q * 0.99, '#b9692a'], [R * 0.9, q, '#b9692a'], [R * (top ? 0.84 : 0.8), q, '#c67a34'], [0, q, '#d08a42']], 44).translate(((i * 7) % 3 - 1) * 0.06, i * q, ((i * 5) % 3 - 1) * 0.06)); }
      K.on(a, join(L2), 'foodMatte'); K.done(b.id); const Y = y1; K.put(join([turn([[0, 0.03, '#8a3d0c'], [a.r * 0.58, 0.03, '#a04c10'], [a.r * 0.66, 0, '#a04c10']], 30), ...[0.3, 1.5, 2.4, 3.7, 5.1].map((t, i) => closedTube([V(a.r * 0.5, 0.0, 0), V(a.r * 0.86, 0.02, 0), V(a.r * 1.0, -0.35, 0), V(a.r * 1.02, -1.1 - (i % 3) * 0.7, 0)], 0.15, 14, 7, 0.3).rotateY(t)).map((g) => paint(g, '#9a470e'))]), 'jam', a.x, a.y + Y, a.z, { cast: false }); K.put(block(1.1, 0.06, 1.1, 0.02, '#ffe27a', 2).rotateY(0.5), 'food', a.x + 0.3, a.y + Y + 0.04, a.z - 0.2, { cast: false });
      if (!E) { const g = []; for (let i = -3; i <= 3; i++) g.push(slab(a.r * 1.5, 0.05, 0.07, '#8a4f1c').translate(0, 0, i * 0.55), slab(0.07, 0.05, a.r * 1.5, '#8a4f1c').translate(i * 0.55, 0, 0)); K.put(join(g), 'matte', a.x, a.y + Y, a.z, quiet); } }
    // egg cup
    { const o = K.o('cup' + s), { r: q, h } = o, c = o.color; K.on(o, turn([[0, 0, c], [q * 0.8, 0], [q * 0.84, 0.1], [q * 0.4, h * 0.22], [q * 0.42, h * 0.34], [q * 0.95, h * 0.66], [q, h * 0.74], [q * 0.92, h * 0.76, '#fff7e8'], [q * 0.86, h * 0.7, '#f2c79a'], [q * 0.82, h * 0.92, '#f5d3ab'], [q * 0.7, h, '#fffdf8'], [q * 0.42, h, '#fffdf8'], [q * 0.42, h, '#ffb51f'], [0, h, '#ffc53a']], 30), 'kGloss'); }
    // sugar shaker / cinnamon jar
    { const o = K.o('shaker' + s); jar(K, o, { fill: E ? ['#e9eef2', '#ffffff'] : ['#7c3d1c', '#b5683a'], lid: E ? '#cfd6dc' : '#6b3a20', cell: lab['shaker' + s], metal: E }); K.put(join(Array.from({ length: 9 }, (_, i) => turn([[0.09, 0, '#2b2b30'], [0, 0.012, '#2b2b30']], 8).translate(i ? Math.cos(i * TAU / 8) * 0.5 : 0, 0, i ? Math.sin(i * TAU / 8) * 0.5 : 0))), 'matte', o.x, o.top - 0.02, o.z, quiet); }
    // the high shelf on its posts
    { const o = K.o('shelf' + s), c = E ? ['#b97b3f', '#e3b070'] : ['#4f8880', '#86bdb4']; K.on(o, join([-3, -2, -1, 0, 1, 2, 3].map((i) => paint(chip(o.w, o.h, o.d / 7 - 0.02, 0.06, 2), i % 2 ? c[1] : o.color).translate(0, o.h / 2, i * o.d / 7))), 'timber'); for (const p of ['post0', 'post1']) { const q = K.o(p + s); K.on(q, turn([[0, 0, q.color], [0.5, 0], [0.5, 0.25], [0.34, 0.4], [0.3, q.h * 0.5], [0.34, q.h - 0.4], [0.5, q.h - 0.2], [0.5, q.h]], 18), 'timberY'); }
      K.put(join([block(o.w, 0.34, 0.16, 0.06, c[0], 2)]), 'timber', o.x, o.y + 0.1, o.z + (E ? 4.02 : -4.02), { cast: false }); }
    // a baking sheet leaning at the back, a board on its side
    { const o = K.o('sheet' + s); if (E) K.on(o, join([paint(chip(o.w, o.h, 0.34, 0.12, 2), '#6f7880').translate(0, o.h / 2, 0), ...[[0, o.h - 0.12, o.w, 0.24], [0, 0.12, o.w, 0.24]].map(([x, y, w, h]) => block(w, h, o.d, 0.1, '#9aa4ab', 2).translate(x, y, 0)), ...[-1, 1].map((q) => block(0.24, o.h, o.d, 0.1, '#9aa4ab', 2).translate(q * (o.w / 2 - 0.12), o.h / 2, 0))]), 'kMetal'); else K.on(o, paint(chip(o.w, o.h, o.d, 0.24, 3), '#b98049').translate(0, o.h / 2, 0), 'timber'); }
    // sugar bowl / tea caddy
    { const o = K.o('sugar' + s), { r: q, h } = o; if (E) K.on(o, turn([[0, 0, '#fbf6ec'], [q * 0.7, 0], [q * 0.74, 0.14], [q * 0.95, h * 0.28, '#9fd0ea'], [q, h * 0.5], [q * 0.94, h * 0.7], [q * 0.94, h * 0.7, '#fbf6ec'], [q * 0.98, h * 0.73, '#fbf6ec'], [q * 0.9, h * 0.8], [q * 0.9, h * 0.8, '#9fd0ea'], [q * 0.86, h * 0.95, '#9fd0ea'], [q * 0.8, h, '#fbf6ec'], [0, h, '#fbf6ec']], 34), 'kGloss'); else tin(K, o, { cell: lab.sugarW, lid: '#d8ac52', plastic: true }); }
    // toast rack with a crust in it
    { const o = K.o('rack' + s), R = []; for (let i = 0; i < 4; i++) { const z = (i - 1.5) * o.d / 3.4; R.push(wire([V(-o.w * 0.44, 0.1, z), V(-o.w * 0.44, o.h * 0.7, z), V(0, o.h - 0.05, z), V(o.w * 0.44, o.h * 0.7, z), V(o.w * 0.44, 0.1, z)], 0.05, '#dfe6ea', 16, 6)); } R.push(...[-1, 1].map((q) => block(0.1, 0.1, o.d, 0.04, '#dfe6ea').translate(q * o.w * 0.44, 0.1, 0))); K.on(o, join(R), 'kMetal'); K.on(o, join([-1, 0, 1].map((i) => bread('#9a5a22', '#f0c684', o.w * 0.84, o.h * 0.92, 0.36).translate(0, o.h * 0.5, i * o.d / 3.4))), 'foodMatte'); }
    cubes(K, 'cube1' + s); cubes(K, 'cube2' + s);
    // yoghurt pots
    for (const id of ['teaA', 'teaB']) { const o = K.o(id + s), n = id === 'teaB' ? 2 : 1, q = o.h / n; K.on(o, join(Array.from({ length: n }, (_, i) => turn([[0, 0, '#fff7f9'], [o.r * 0.8, 0], [o.r * 0.84, 0.08], [o.r * 0.95, q - 0.16], [o.r, q - 0.14, '#ee7f9c'], [o.r, q - 0.02, '#ee7f9c'], [o.r * 0.9, q, '#ffd6e0'], [0, q, '#ffd6e0']], 28).translate((i % 2) * 0.05, i * q, 0))), 'satin'); for (let i = 0; i < n; i++) K.put(wrap(S, lab.teaA, o.r * 0.915, q * 0.2, q * 0.78), S.mat, o.x + (i % 2) * 0.05, o.y + i * q, o.z, { cast: false }); }
    // a slice dropped on its edge, a bite out of it
    { const o = K.o('crust' + s), B2 = new THREE.Shape(), w = o.d / 2 * 0.98, h = o.h; B2.moveTo(-w * 0.86, 0); B2.lineTo(w * 0.86, 0); B2.lineTo(w * 0.86, h * 0.55); B2.bezierCurveTo(w * 1.12, h * 0.68, w * 1.02, h, w * 0.62, h); B2.lineTo(w * 0.1, h); B2.quadraticCurveTo(0, h * 0.9, -w * 0.14, h * 0.93); B2.quadraticCurveTo(-w * 0.3, h * 0.84, -w * 0.42, h * 0.96); B2.quadraticCurveTo(-w * 0.56, h * 0.86, -w * 0.7, h * 0.95); B2.bezierCurveTo(-w * 1.06, h * 0.9, -w * 1.1, h * 0.66, -w * 0.86, h * 0.55); B2.closePath();
      const g = new THREE.ExtrudeGeometry(B2, { depth: o.w - 0.16, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2, curveSegments: 8 }).translate(0, 0, -(o.w - 0.16) / 2); paint(g, (x, y, z, c) => { const e = Math.min(w * 0.9 - Math.abs(x), y, h - y); mixHex('#8a4c18', '#f2c988', Math.abs(z) > o.w / 2 - 0.1 ? clamp(e * 1.7, 0.1, 1) : 0.05, c); }); const face = new THREE.ShapeGeometry(B2, 10).scale(0.86, 0.86, 1).translate(0, h * 0.06, 0); paint(face, '#f0c684'); const all = join([g, face.clone().translate(0, 0, o.w / 2 + 0.012), face.clone().rotateY(Math.PI).translate(0, 0, -o.w / 2 - 0.012)]); K.on(o, all.rotateY(Math.PI / 2), 'foodMatte'); litter(K, [[o.x + 0.9, o.z + 1], [o.x - 0.9, o.z - 1.3], [o.x + 0.8, o.z - 0.8], [o.x - 0.7, o.z + 1.7], [o.x + 1, o.z + 0.1]], 0, crumb, 'matte'); }
    // napkins in a steel holder
    { const o = K.o('napkin' + s); K.on(o, join([-1, 1].map((q) => wire([V(-o.w * 0.46, 0.05, 0), V(-o.w * 0.44, o.h * 0.62, 0), V(0, o.h - 0.08, 0), V(o.w * 0.44, o.h * 0.62, 0), V(o.w * 0.46, 0.05, 0), V(0, 0.07, 0), V(-o.w * 0.46, 0.05, 0)], 0.07, '#dfe6ea', 40, 7).translate(0, 0, q * 0.38))), 'kMetal'); K.on(o, join([-2, -1, 0, 1, 2].map((i) => paint(chip(o.w - 0.25, o.h - 0.1 - (i % 2 ? 0.14 : 0), 0.13, 0.05, 1), i % 2 ? (E ? '#f4b8ae' : '#b8e4da') : '#fffaf2').translate(i * 0.03, o.h / 2, i * 0.14))), 'cloth'); }
    halved(K, 'orange' + s, E ? { skin: ['#f0822e', '#ffc46a'], flesh: '#f2604e', pith: '#fff2dc' } : {}); croissant(K, 'croi' + s);
    { const o = K.o('pat' + s); K.on(o, join([paint(chip(o.w, o.h, o.d, 0.2, 3), (x, y, z, c) => mixHex('#f6c944', '#fff0a8', clamp(y / o.h + 0.5, 0, 1), c)).translate(0, o.h / 2, 0), block(o.w * 0.6, 0.03, 0.12, 0.01, '#e0b23a').rotateY(0.4).translate(0, o.h, 0)]), 'food'); }
    carton(K, 'carton' + s, E ? lab.milk : lab.juice, E ? lab.milk : lab.juice, { top: E ? '#dfeaf5' : '#ffd98a', cap: E ? '#2e5fa8' : '#ff8a1e' });
    K.on('tray' + s, (() => { const o = K.o('tray' + s), c = E ? ['#7c4b2c', '#a86c3e', '#c98a55'] : ['#456672', '#5d7f8c', '#8fb0bb']; return join([paint(chip(o.w, o.h * 0.94, o.d, 0.24, 3), c[1]).translate(0, o.h * 0.47, 0), ...[-1, 1].flatMap((q) => [block(o.w - 0.5, 0.05, 0.28, 0.02, c[2]).translate(0, o.h - 0.025, q * (o.d / 2 - 0.4)), block(0.28, 0.05, o.d - 0.5, 0.02, c[2]).translate(q * (o.w / 2 - 0.4), o.h - 0.025, 0)])]); })(), 'timber');
    K.on('coast' + s, turn([[0, 0.9, '#ffd23f'], [4.3, 0.9], [4.3, 1.0], [3.9, 1.005], [3.9, 1.005, '#fff3c4'], [3.6, 1.005, '#fff3c4'], [3.6, 1.005, '#ffd23f'], [0, 1.005, '#ffd94f']], 44), 'matte', { cast: false });
    // the slices' crumbs in the tray under the toaster
    litter(K, Array.from({ length: 16 }, (_, i) => [(18.5 + ((i * 37) % 17 - 8) * 0.55) * (E ? 1 : -1), (17 + ((i * 23) % 13 - 6) * 0.44) * (E ? 1 : -1)]), 0, crumb, 'matte');
    litter(K, [[0.5, 0.2], [1.1, -0.9], [-0.7, 0.8], [1.7, 0.5], [-1.3, -0.4], [0.2, 1.5], [-0.2, -1.4]].map(([a, b]) => [a + (E ? 23.6 : -23.6), b + (E ? -19.6 : 19.6)]), 4.2, hoop, 'satin');
  }
  mug(K, 'mugAE', { c: '#3c78c8', a: 2.6 }); mug(K, 'mugBE', { c: '#f08fb0', drink: ['#f6e2d0', '#e9cdb0'], a: 0.4, band: '#ffffff' }); pile(K, 'mugAW', { n: 8 }); pile(K, 'mugBW', { n: 5, c: '#ffe2a0', bands: ['#e9a13b', '#d8402f'], deep: true });
  { // the cereal box and the alarm clock
    const f = S.cell(150, 300, (p, w, h) => { const g = p.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffcf3a'); g.addColorStop(1, '#f08c1e'); p.fillStyle = g; p.fillRect(-2, -2, w + 4, h + 4); PIC.sun(p, w / 2, h * 0.3, w * 1.25, '#ff7a1e'); word(p, 'SUNNY', w / 2, h * 0.53, 42, '#fff', { line: '#c8321f', lw: 8, max: w * 0.84, turn: -0.06 }); word(p, 'BITS', w / 2, h * 0.64, 40, '#fff', { line: '#c8321f', lw: 8, turn: -0.06 }); oval(p, w / 2, h * 0.88, w * 0.44, h * 0.1, '#fff7e6'); for (let i = 0; i < 15; i++) { p.strokeStyle = ['#e9a13b', '#d8402f', '#3fae9b'][i % 3]; p.lineWidth = 5; p.beginPath(); p.arc(w * (0.2 + ((i * 29) % 60) / 100), h * (0.83 + ((i * 17) % 9) / 100), 7, 0, TAU); p.stroke(); } });
    const q = S.cell(74, 300, (p, w, h) => { p.fillStyle = '#f08c1e'; p.fillRect(-2, -2, w + 4, h + 4); p.fillStyle = '#fff7e6'; p.fillRect(8, 40, w - 16, h * 0.6); word(p, 'What is in it', w / 2, 54, 10, '#3a2a22', { max: w - 20 }); p.fillStyle = '#8a7a6a'; for (let i = 0; i < 16; i++) p.fillRect(13, 68 + i * 9, (w - 26) * (i % 3 === 2 ? 0.6 : 1), 2.4); PIC.sun(p, w / 2, h * 0.88, 46, '#ffe38a'); });
    carton(K, 'cerealE', f, q, { top: '#c96a12' });
    const o = K.o('cerealW'), face = S.cell(170, 170, (p, w) => { const c = w / 2; disc(p, c, c, c, '#fff'); disc(p, c, c, c * 0.97, '#fffaf0'); for (let i = 0; i < 12; i++) word(p, String(i || 12), c + Math.sin(i * TAU / 12) * c * 0.78, c - Math.cos(i * TAU / 12) * c * 0.78, 20, '#3a2a30'); p.lineCap = 'round'; p.strokeStyle = '#3a2a30'; const hand = (a, l, k) => { p.lineWidth = k; p.beginPath(); p.moveTo(c, c); p.lineTo(c + Math.sin(a) * l, c - Math.cos(a) * l); p.stroke(); }; hand(TAU * (7.983 / 12), c * 0.46, 8); hand(TAU * (59 / 60), c * 0.68, 5); p.strokeStyle = '#e5536b'; hand(TAU * 0.3, c * 0.7, 2.4); disc(p, c, c, 6, '#e5536b'); });
    K.on(o, join([paint(chip(o.w, o.h, o.d, 0.4, 3), '#e5536b').translate(0, o.h / 2, 0), block(o.w - 0.5, 0.12, o.d + 0.06, 0.05, '#ffc7d0').translate(0, 0.9, 0), block(o.w - 0.5, 0.12, o.d + 0.06, 0.05, '#ffc7d0').translate(0, o.h - 0.9, 0)]), 'kGloss'); for (const a of [0, Math.PI]) { const g = S.lay(new THREE.CircleGeometry(1.34, 40), face).translate(0, 0, 0.84).rotateY(a); K.put(g, S.mat, o.x, 4.6, o.z, quiet); K.put(paint(new THREE.TorusGeometry(1.38, 0.1, 8, 40), '#ffe7b0').translate(0, 0, 0.82).rotateY(a), 'kMetal', o.x, 4.6, o.z, quiet); }
  }
  { // a rolled magazine and a candle, the glass of milk and an egg
    const o = K.o('rollE'), c = S.cell(250, 120, (p, w, h) => { const g = p.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#2f9fb8'); g.addColorStop(1, '#7ed0c4'); p.fillStyle = g; p.fillRect(-2, -2, w + 4, h + 4); word(p, 'SNACK', w * 0.28, 26, 30, '#fff', { max: w * 0.46 }); word(p, '100 ways to butter it', w * 0.28, 48, 11, '#fff', { weight: 700, max: w * 0.46 }); PIC.toast(p, w * 0.28, 84, 56); word(p, 'WEEKLY', w * 0.76, 26, 24, '#ffe38a', { max: w * 0.4 }); PIC.orange(p, w * 0.76, 78, 62); });
    K.on(o, join([0, 1, 2].map((i) => turn([[o.r * (0.95 - i * 0.17), 0, '#fffaf0'], [o.r * (0.95 - i * 0.17), o.h], [o.r * (0.89 - i * 0.17), o.h], [o.r * (0.89 - i * 0.17), o.h - 0.5]], 30)).concat(turn([[0, o.h - 0.1, '#d9e6e6'], [o.r * 0.55, o.h - 0.1]].reverse(), 20))), 'matte'); K.on(o, wrap(S, c, o.r * 0.97, 0.02, o.h - 0.02), S.mat, { cast: false }); K.on(o, turn([[o.r * 0.99, o.h * 0.44, '#d8402f'], [o.r * 1.01, o.h * 0.44], [o.r * 1.01, o.h * 0.52], [o.r * 0.99, o.h * 0.52]], 26), 'satin', { cast: false });
    const q = K.o('rollW'); K.on(q, turn([[0, 0, '#d8ac52'], [q.r, 0], [q.r, 0.2], [q.r * 0.9, 0.3], [q.r * 0.88, 0.3, '#fff3d6'], [q.r * 0.88, q.h - 0.3, '#f6e0b0'], [q.r * 0.94, q.h - 0.12, '#fff3d6'], [q.r * 0.84, q.h], [0, q.h, '#ffe9b4']], 34), 'food'); K.put(join([1, 2.6, 4.4].map((a, i) => closedTube([V(q.r * 0.8, 0, 0), V(q.r * 0.93, -0.3, 0), V(q.r * 0.92, -1 - i * 0.4, 0)], 0.13, 10, 7, 0.3).rotateY(a)).map((g) => paint(g, '#fff3d6'))), 'food', q.x, q.top - 0.1, q.z, { cast: false });
    const g = K.o('glassE'); K.on(g, turn([[0, 0.25, '#f6f3ea'], [g.r * 0.86, 0.25], [g.r * 0.9, g.h - 0.35, '#ffffff'], [0, g.h - 0.35, '#ffffff']], 34), 'food'); K.on(g, turn([[0, 0, '#fff'], [g.r * 0.94, 0], [g.r * 0.98, 0.2], [g.r, g.h], [g.r * 0.95, g.h]], 34), 'glassFull', { cast: false }); K.on(g, turn([[0, g.h - 0.02, '#f2f8ff'], [g.r * 0.98, g.h - 0.02]].reverse(), 34), 'glass', { cast: false });
    const e = K.o('glassW'); K.on(e, turn([[0, 0, '#3fae9b'], [e.r * 0.78, 0], [e.r * 0.82, 0.14], [e.r * 0.5, e.h * 0.18], [e.r * 0.54, e.h * 0.26], [e.r * 0.98, e.h * 0.46], [e.r, e.h * 0.52], [e.r * 0.93, e.h * 0.53, '#d9f2ea'], [e.r * 0.9, e.h * 0.5, '#e8b887'], [e.r * 0.9, e.h * 0.66, '#f3c99a'], [e.r * 0.74, e.h * 0.9], [e.r * 0.62, e.h, '#f9dcb8'], [0, e.h, '#fbe3c4']], 34), 'kGloss');
    const u = K.o('sausE'), v = K.o('sausW'); K.on(u, turn([[0, 0, '#f6ecd8'], [u.r * 0.5, 0], [u.r * 0.44, u.h * 0.4], [u.r * 0.5, u.h * 0.46, '#c9a884'], [u.r, u.h * 0.5, '#b98f66'], [u.r, u.h * 0.66, '#d9bd97'], [u.r * 0.86, u.h * 0.92], [u.r * 0.6, u.h, '#e6cfae'], [0, u.h]], 30), 'foodMatte'); K.on(v, turn([[0, 0, '#7a2f1c'], [v.r * 0.9, 0], [v.r, 0.16, '#a5452c'], [v.r, v.h - 0.16, '#c25a3c'], [v.r * 0.9, v.h], [v.r * 0.86, v.h, '#e9a98a'], [0, v.h, '#f0b89a']], 28), 'food');
  }
  // cress in a tub: soft cover
  for (const k of [1, -1]) { const x = 28.1 * k, z = 2.6 * k, L2 = [], T2 = []; K.put(join([block(3.3, 0.5, 4.3, 0.18, k > 0 ? '#3c78c8' : '#e9642a', 2).translate(0, 0.25, 0), block(3, 0.06, 4, 0.02, '#4a3020').translate(0, 0.5, 0)]), 'satin', x, 0, z); for (let i = 0; i < 150; i++) { const a = ((i * 0.618) % 1 - 0.5) * 2.9, b = ((i * 0.7549) % 1 - 0.5) * 3.9, h = 1.05 + ((i * 37) % 10) * 0.12; T2.push(new THREE.CylinderGeometry(0.025, 0.035, h, 4, 1, true).translate(a, 0.5 + h / 2, b)); const s = 0.26 + (i % 4) * 0.03; for (const q of [0, 1]) L2.push(leafGeo(s, s * 0.8, 0.08, 0.02, '#8fd65a', '#3f9a36', 0.12, 2).rotateY(i * 1.3 + q * Math.PI).translate(a, 0.5 + h, b)); } K.put(join(T2.map((g) => paint(g, '#cfe8a0'))), 'leaf', x, 0, z, { cast: false }); K.put(join(L2), 'leaf', x, 0, z); }
  // place mats and a spoon or two
  for (const k of [1, -1]) { K.decal(8.6, 6.4, 430, gingham(k > 0 ? '#e0584a' : '#4f9fd0', k > 0 ? '#f6b4aa' : '#b4dcf0', 11), 17.6 * k, 0.004, -6.2 * k, { ry: k > 0 ? 0.08 : Math.PI + 0.08 }); K.decal(6.4, 5, 320, gingham(k > 0 ? '#ffc23a' : '#3fae9b', k > 0 ? '#ffe7a6' : '#b6e6da', 9), 22.4 * k, 0.004, 9.6 * k, { ry: k > 0 ? -0.1 : Math.PI - 0.1 }); }
  toasters(K);
}

// The toasters themselves: all that stands still of them.
function toasters(K) {
  const S = K.sheet, brand = S.cell(300, 70, (p, w, h) => { p.fillStyle = '#fff6e0'; p.beginPath(); p.roundRect(2, 2, w - 4, h - 4, 30); p.fill(); p.strokeStyle = '#26221f'; p.lineWidth = 4; p.stroke(); word(p, 'LIFT-OFF 2', w * 0.56, h * 0.52, 36, '#26221f', { max: w * 0.66 }); PIC.toast(p, w * 0.15, h * 0.52, 50); });
  for (const { s, k, x, z } of SIDE) {
    for (const id of ['tbody', 'tback', 'tf1', 'tf2', 'tcap', 'tcap2', 'rail0', 'rail1', 'rail2', 'toastF', 'toastP', 'lever']) K.done(id + s);
    const c = k > 0 ? ['#d8402f', '#b02c1e', '#f0674f'] : ['#3fae9b', '#2b8374', '#6fd0bd'], put = (g, m, o) => { const q = K.put(g, m, x, 0, z, o); if (k < 0) q.rotation.y = Math.PI; return q; }, steel = '#dfe5e9';
    put(join([paint(chip(10.3, 2.36, 8.06, 0.3, 3), c[0]).translate(0, 3.84, 0), ...[-3.72, 3.72].map((q) => paint(chip(10.3, 0.68, 0.64, 0.28, 3), c[2]).translate(0, 5.17, q)), paint(chip(4.1, 0.3, 0.5, 0.12, 2), c[1]).translate(0, 2.86, -3.72)]), 'kGloss', { shade: false });
    for (const [w, lx, lz, q] of [[4.04, -4, -3.7, 0], [4.04, 4, -3.7, 0], [12.04, 0, 3.7, 1]]) K.put(paint(chip(w, 3.3, 0.66, 0.22, 2), c[q]), 'kGloss', x + lx * k, 1.65, z + lz * k);
    put(join([...[-4, 4].map((q) => paint(chip(3.9, 0.26, 0.74, 0.1, 1), steel).translate(q, 0.62, -3.7)), paint(chip(11.9, 0.26, 0.74, 0.1, 1), steel).translate(0, 0.62, 3.7), paint(chip(10.2, 0.2, 8.2, 0.09, 1), steel).translate(0, 2.84, 0), ...[-3.42, 0, 3.42].map((q) => paint(chip(9.9, 0.5, q ? 0.24 : 0.68, 0.11, 2), '#eef2f5').translate(0, 5.25, q)), ...[-1.86, 1.86].map((q) => paint(chip(0.2, 0.52, 3.3, 0.08, 1), steel).translate(q > 0 ? 4.9 : -4.9, 5.24, q))]), 'kMetal', { shade: false });
    put(join([slab(9.9, 0.02, 7.1, '#15110f').translate(0, 5.015, 0), slab(9.9, 0.02, 7.6, '#3a2f2a').translate(0, 2.76, 0)]), 'matte', { cast: false });
    put(join([paint(chip(1.3, 2.75, 7.5, 0.5, 3), '#34383d').translate(-5.6, 4.15, 0), paint(chip(1.1, 2.75, 7.5, 0.5, 3), '#34383d').translate(5.5, 4.15, 0), ...[-5.6, 5.5].flatMap((q) => [-3.2, 3.2].map((w) => turn([[0.34, 0, '#1d1f22'], [0.34, 0.26], [0, 0.26]], 12).translate(q * 0.98, 0, w * 1.15)))]), 'satin', { shade: false });
    put(slab(0.06, 1.9, 0.5, '#120f0e').translate(-6.26, 4.3, 0), 'matte', { cast: false }); // the lever's slit
    sign(K, brand, 3.9, 0.92, x, 3.85, z - 4.06 * k, k > 0 ? Math.PI : 0); sign(K, brand, 3.9, 0.92, x, 3.85, z + 4.06 * k, k > 0 ? 0 : Math.PI);
  }
}

// ---------------------------------------------------------------- the gimmick
const _v = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
const SMOKE = ['#f4f1ec', '#d9d3ca', '#c2bab0'].map((c) => new THREE.Color(c)), BREAD = ['#c98a45', '#8a4f1c', '#f0c684', '#e3a65a'].map((c) => new THREE.Color(c));

class Toasters extends Gimmick {
  constructor(K) {
    super(K); const W = K.W; this.stood = new Map(); this.T = [];
    const arrow = canvasTex(512, 128, (p, w, h) => { p.fillStyle = '#3d1c08'; p.globalAlpha = 0.9; p.beginPath(); p.moveTo(18, h / 2); p.lineTo(120, 12); p.lineTo(120, 42); p.lineTo(w - 24, 42); p.lineTo(w - 24, h - 42); p.lineTo(120, h - 42); p.lineTo(120, h - 12); p.closePath(); p.fill(); }), dish = canvasTex(256, 256, (p, w) => { const c = w / 2; p.globalAlpha = 0.85; p.strokeStyle = '#3d1c08'; p.lineWidth = 20; p.beginPath(); p.arc(c, c, c * 0.8, 0, TAU); p.stroke(); p.lineWidth = 8; p.beginPath(); p.arc(c, c, c * 0.55, 0, TAU); p.stroke(); disc(p, c, c, c * 0.24, '#3d1c08'); });
    const mark = canvasTex(256, 256, (p, w) => { p.lineJoin = 'round'; const f = (k) => { const x = w / 2, y = w / 2 + 6; p.beginPath(); p.moveTo(x - k * 0.34, y + k * 0.4); p.lineTo(x - k * 0.34, y - k * 0.08); p.bezierCurveTo(x - k * 0.52, y - k * 0.2, x - k * 0.44, y - k * 0.44, x - k * 0.2, y - k * 0.42); p.lineTo(x + k * 0.2, y - k * 0.42); p.bezierCurveTo(x + k * 0.44, y - k * 0.44, x + k * 0.52, y - k * 0.2, x + k * 0.34, y - k * 0.08); p.lineTo(x + k * 0.34, y + k * 0.4); p.closePath(); }; f(w * 0.92); p.fillStyle = 'rgba(255,255,255,.28)'; p.fill(); p.strokeStyle = '#fff'; p.lineWidth = 15; p.stroke(); f(w * 0.5); p.lineWidth = 9; p.setLineDash([20, 15]); p.stroke(); });
    const pic = (map, w, d) => new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    for (const D of SIDE) {
      const k = D.k, far = K.group(D.x, TOP, 18.8 * k, [[bread('#7c4216', '#dfa45c', 8.5, 3.3, 2.14), 'foodMatte', 0, -1.65, 0]]), mid = K.group(D.x, TOP, 15.2 * k, [[bread('#d2934a', '#fbe3b4', 8.5, 3.3, 2.14), 'foodMatte', 0, -1.65, 0]]);
      const a = pic(arrow, 6.6, 1.65), b = pic(dish, 1.75, 1.75), c = pic(dish, 1.75, 1.75); a.position.y = b.position.y = c.position.y = 0.015; far.add(a, b); mid.add(c); if (k < 0) a.rotation.y = Math.PI;
      const own = (m, e) => { const q = K.m[m].clone(); q.emissive = new THREE.Color(e); q.emissiveIntensity = 0; q.userData = {}; return q; };
      const knob = K.group(11.9 * k, 3.85, 17 * k, [[join([paint(chip(1.15, 1.25, 2.35, 0.42, 3), '#ffcf33'), ...[-0.5, 0, 0.5].map((z) => paint(chip(0.1, 0.72, 0.2, 0.04, 1), '#c98a10').translate(-0.56 * k, 0, z))]), own('satin', '#ffb400')]]); knob.userData.noStain = true;
      const coil = new THREE.Mesh(join([-3.1, -0.5, 0.5, 3.1].map((z) => slab(9, 0.05, 0.1, '#ffffff').translate(0, 0, z))), new THREE.MeshBasicMaterial({ color: '#5a1a08' })); coil.position.set(D.x, 5.03, D.z); coil.userData.dyn = coil.userData.noStain = true; W.scene.add(coil);
      const marks = [D.far, D.mid].map((L, i) => { const R = i ? 2.2 : 2.6, q = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: mark, color: D.glow, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 })); q.position.set(L.to[0], L.to[1] + 0.03, L.to[2]); q.rotation.y = k > 0 ? 0.5 : Math.PI + 0.5; q.renderOrder = 1; q.userData.dyn = q.userData.noStain = true; W.scene.add(q); return q; });
      const fly = [['#7c4216', '#dfa45c'], ['#d2934a', '#fbe3b4']].map(([p, q]) => { const g = K.group(0, -99, 0, [[bread(p, q, 2.7, 2.7, 0.5).rotateX(-Math.PI / 2), 'foodMatte']]); g.visible = false; return g; });
      this.T.push({ ...D, top: TOP, slices: [far, mid], col: [K.o('toastF' + D.s).col, K.o('toastP' + D.s).col], knob, coil, marks, fly, arrow: a, folded: b });
      this.sw('toast', this.T.length - 1, 11.9 * k, 2.9, 17 * k, 1.35, 1.9);
    }
    // the dials: five strokes each that fill up as it gets ready; the dots of the arcs
    const face = join([turn([[1, 0, '#d8ac52'], [1, 0.12], [0.9, 0.14], [0.9, 0.12, '#fff6e0'], [0, 0.12, '#fff6e0']], 30).rotateX(Math.PI / 2)]); this.dials = [];
    SIDE.forEach((D, i) => { for (const [x, y, z, ry, r] of [[12.24 * D.k, 4.5, 14.75 * D.k, -Math.PI / 2 * D.k, 0.72], [12.24 * D.k, 4.5, 19.25 * D.k, -Math.PI / 2 * D.k, 0.72], [18.5 * D.k, 1.55, 20.34 * D.k, D.k > 0 ? Math.PI : 0, 1]]) { K.put(face.clone().scale(r, r, r).rotateY(ry), 'kGloss', x, y, z, { cast: false, shade: false }); for (let n = 0; n < 5; n++) { const a = (n - 2) * 0.62; _q.setFromEuler(new THREE.Euler(0, ry, -a)); _v.set(Math.sin(a) * 0.62 * r, Math.cos(a) * 0.62 * r, 0.16 * r).applyAxisAngle(_s.set(0, 1, 0), ry); this.dials.push({ i, n, m: new THREE.Matrix4().compose(new THREE.Vector3(x + _v.x, y + _v.y, z + _v.z), _q, new THREE.Vector3(r, r, r)) }); } } });
    const inst = (g, n) => { const o = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), n); o.frustumCulled = false; o.userData.dyn = o.userData.noStain = true; W.scene.add(o); return o; };
    this.ticks = inst(new THREE.BoxGeometry(0.17, 0.36, 0.06), this.dials.length); this.dials.forEach((d, n) => { this.ticks.setMatrixAt(n, d.m); this.ticks.setColorAt(n, _c.set('#ffffff')); });
    this.dots = inst(new THREE.IcosahedronGeometry(0.16, 1), 2 * 36); this.dots.material.transparent = true; this.dots.material.opacity = 0.85; for (let n = 0; n < 72; n++) this.dots.setColorAt(n, _c.set(SIDE[n < 36 ? 0 : 1].glow).lerp(new THREE.Color('#ffffff'), 0.1)); this.dots.count = 72; this.dots.visible = false;
  }
  fresh() { this.stood.clear(); this.linked = null; this.hitAt = new Map(); }
  last(i, t) { const L = this.log; for (let n = L.length - 1; n >= 0; n--) if (L[n][2] === i && L[n][1] <= t) return L[n][1]; return null; }
  get far() { return this.run?.endless ? Infinity : FAR_LAST; } get end() { return this.run?.endless ? Infinity : LAST; }
  allows(what, t, i) { if (what !== 'toast' || (i !== 0 && i !== 1) || t < FIRST || t > this.end) return false; const a = this.last(i, t + 0.02); return a == null || t >= a + WARN + REST; }
  way(i, n, t0) { const D = this.T[i]; return n ? D.mid : t0 <= this.far ? D.far : D.cut; } // (0: the brown slice, 1: the white one)
  // How far its slices stand out at t.
  lift(i, t) { const a = this.last(i, t); if (a == null) return 0; const s = t - a; if (s < WARN) return -0.3 * ease(s / 0.35); if (s < WARN + 0.4) return -0.3 + 2.3 * ease((s - WARN) / 0.4); return 2 * (1 - ease((s - WARN - 0.9) / (REST - 1.1))); }
  solid(t) { this.T.forEach((D, i) => { const y = this.lift(i, t); for (const c of D.col) { c.top = TOP + y; c.bottom = 2.9 + y; } }); }
  // Each slice's way is one the bots may take while the toaster is ready (nav.js).
  _links(t) {
    const nav = this.W.nav; if (!nav?.plan) return; const key = [0, 1].map((i) => { const a = this.last(i, t); return this.allows('toast', t, i) ? (t <= this.far ? 1 : 2) : a != null && t < a + WARN ? (a <= this.far ? 1 : 2) : 0; }).join(''); if (key === this.linked && nav === this.nav) return;
    this.linked = key; this.nav = nav; const L = []; [...key].forEach((c, i) => { if (+c) for (const n of [0, 1]) { const w = n ? this.T[i].mid : +c === 1 ? this.T[i].far : this.T[i].cut; L.push({ x: w.from[0] * BIG, y: TOP * BIG, z: w.from[2] * BIG, r: 1.1 * BIG, to: { x: w.to[0] * BIG, y: w.to[1] * BIG, z: w.to[2] * BIG } }); } }); nav.links(L);
  }
  step(dt, t, g) {
    super.step(dt, t, g); this._links(t);
    for (const a of g.actors) { // whoever stands on a slice a moment sets it off
      if (a.isRemote) continue; const s = a.alive && a.onGround ? this.over(a.pos) : null; if (!s) { this.stood.delete(a); continue; }
      const n = (this.stood.get(a) || 0) + dt; this.stood.set(a, n); if (n > STAND && this.allows('toast', t, s[0])) g.setOff('toast', s[0]);
    }
  }
  // Which slice is under p? [toaster, slice]
  over(q) { const p = _p.copy(q).divideScalar(BIG); for (let i = 0; i < 2; i++) { const D = this.T[i]; if (Math.abs(p.x - D.x) > 4.5) continue; for (const n of [0, 1]) if (Math.abs(p.z - D.slices[n].position.z) < 1.3 && Math.abs(p.y - D.col[n].top) < 0.5) return [i, n]; } return null; }
  play(from, to, g) {
    const now = (s) => s > from && s <= to, fx = g.fx;
    for (const [, t0, i] of this.log) {
      if (to < t0 || from > t0 + WARN + AIR) continue; const D = this.T[i]; at(D.x, TOP + 0.4, D.z);
      if (to < t0 + WARN) { for (let k = 0; k < TICKS.length; k++) if (now(t0 + TICKS[k])) { g.sfx.play('tick', _v, 1.5); break; } if (Math.floor(from * 9) !== Math.floor(to * 9)) { _v.x += (Math.random() - 0.5) * 7 * BIG; _v.z += (Math.random() < 0.5 ? -1 : 1) * 1.8 * BIG * D.k; fx.spray('puffs', _v, 1, { speed: 0.8, up: 2.4, colors: SMOKE, size: 0.42, life: 1.1, grav: -0.12, drag: 1, grow: 1.6 }); } }
      if (now(t0 + WARN)) { at(D.x, TOP + 0.5, D.z); g.sfx.play('boing', _v, 1.8); g.sfx.play('toast', _v, 1.6); ring(g, 5, _v, 1.3); for (const n of [0, 1]) { at(D.x, TOP + 0.4, D.slices[n].position.z); fx.spray('chunks', _v, 16, { speed: 6, up: 8, colors: BREAD, size: 0.16, life: 1 }); } fx.burst('dust', _v, 1.2); for (const a of g.actors) this._throw(a, i, t0, g); if (Math.hypot(g.player?.pos.x - D.x * BIG, g.player?.pos.z - D.z * BIG) < 14 * BIG) g.feel.shake(0.18); }
      for (const n of [0, 1]) { const L = this.way(i, n, t0), land = t0 + WARN + L.T; if (now(land)) this._lands(L, n, `${this.run.bout}:${t0}:${i}:${n}`, g); }
    }
    if (now(this.far)) for (const D of this.T) g.sfx.play('clang', at(D.x, TOP, D.z), 0.7); // (the arrow folds over)
    if (now(FIRST)) for (const D of this.T) ring(g, 2, at(D.x, TOP, D.z), 1);
  }
  // Up and away: whoever of mine stands on a slice when it pops.
  _throw(a, i, t0, g) {
    if (a.isRemote || !a.alive || !a.onGround) return; const s = this.over(a.pos); if (!s || s[0] !== i) return; const L = this.way(i, s[1], t0), dx = a.pos.x / BIG - L.from[0], dz = a.pos.z / BIG - L.from[2];
    a.vel.set(L.vx - dx * 0.7 / L.T, L.vy, L.vz - dz * 0.7 / L.T).multiplyScalar(BIG); a.pos.y += 0.06; a.onGround = false; a.ride = null; a.padFix = null; a.dashT = 0; a.airJumps = a.airDashes = 0; a.padUntil = g.time + L.T + 0.1; a.knockUntil = g.time + L.T + 0.3; a.toasted = `${this.run.bout}:${t0}:${i}:${s[1]}`; if (a === g.player) { g.sfx.play('whoosh', null, 0.8); fxKick(g); }
  }
  // The toast comes down on its mark: a burst of crumbs that hurts a little and pushes (never the one who rode it).
  _lands(L, n, key, g) {
    const [x, y, z] = L.to.map((v) => v * BIG), mid = y < 1; _v.set(x, y + 0.3, z); g.fx.spray('chunks', _v, 34, { speed: 9, up: 6, colors: BREAD, size: 0.2, life: 1 }); g.fx.burst('dust', _v, 1.4); g.fx.burst('crumb', _v); g.sfx.play('stomp', _v, 1.3); g.sfx.play('crunch', _v, 1.1);
    for (const a of g.actors) {
      if (a.isRemote || !a.alive || a.toasted === key || Math.abs(a.pos.y - y) > 1.6) continue; const dx = a.pos.x - x, dz = a.pos.z - z, d = Math.hypot(dx, dz); if (d > 3.2 * BIG || g.time < (this.hitAt.get(a) || 0)) continue; this.hitAt.set(a, g.time + 1);
      g.damage(a, 20, null, 'pop'); if (!a.alive) continue; const c = Math.hypot(a.pos.x, a.pos.z) || 1, k = mid ? -5.5 / c : 8.5 / (d || 1); a.knock(_v.set((mid ? a.pos.x : dx || 1) * k, 3.4, (mid ? a.pos.z : dz) * k)); _v.set(x, y + 0.3, z);
    }
  }
  pose(t) {
    const live = []; let dots = false; const on = _on, off = _off;
    this.T.forEach((D, i) => {
      const t0 = this.last(i, t), s = t0 == null ? 99 : t - t0, warn = s < WARN, y = this.lift(i, t), ready = this.allows('toast', t, i), sh = warn ? 0.05 * (0.3 + s / WARN) : 0;
      D.slices.forEach((q, n) => { q.position.y = TOP + y + (warn ? Math.sin(t * 61 + n) * sh * 0.5 : 0); q.position.x = D.x + (warn ? Math.sin(t * 53 + n * 2) * sh : 0); });
      D.knob.position.y = 3.85 + (s > WARN && s < WARN + REST ? clamp(y, 0, 2) * 0.3 : warn ? -0.3 + Math.sin(t * 50) * 0.03 : 0); D.knob.children[0].material.emissiveIntensity = ready ? 0.3 + 0.25 * Math.sin(t * 4) : 0;
      D.coil.material.color.copy(off.coil).lerp(on.coil, warn ? clamp(0.35 + s / WARN, 0, 1) : clamp(1 - (s - WARN) * 0.8, 0, 1) * (t0 == null ? 0 : 1));
      const u = clamp((t - this.far) / 0.45, 0, 1); D.arrow.visible = u < 0.5; D.folded.visible = u >= 0.5; D.arrow.scale.x = Math.max(0.02, 1 - u * 2); D.folded.scale.x = Math.max(0.02, u * 2 - 1); // (19.5 s: the arrow folds over into a plate)
      const cold = t > this.end && s > WARN + AIR; D.marks.forEach((q, n) => { const L = t0 != null && s < WARN + AIR ? this.way(i, n, t0) : null, hot = L && s < WARN + L.T, k = hot ? 0.5 + 0.5 * Math.sin(t * (8 + s * 9)) : 0; q.visible = !cold && (n === 1 || t <= this.far || (hot && L === D.far)); q.material.opacity = hot ? 0.65 + 0.35 * k : ready ? 0.4 : 0.16; q.scale.setScalar(hot ? 1.04 + 0.1 * k : 1); });
      D.fly.forEach((q, n) => { const L = t0 != null && s >= WARN ? this.way(i, n, t0) : null, f = L ? s - WARN : 9; q.visible = !!L && f < L.T; if (!q.visible) return; q.position.set(L.from[0] + L.vx * f, L.from[1] + L.vy * f - 0.5 * G * f * f - 0.3, L.from[2] + L.vz * f); q.rotation.set(0, Math.atan2(-L.vz, L.vx), 0); q.rotateZ(Math.atan2(L.vy - G * f, 60)); });
      const C = warn || s < WARN + 0.2; for (let n = 0; n < 36; n++) { const w = n < 22 ? 0 : 1, L = t0 != null && C ? this.way(i, w, t0) : null, id = i * 36 + n; if (!L) { _m.makeScale(0, 0, 0); } else { dots = true; const N = w ? 14 : 22, f = (((w ? n - 22 : n) + (t * 2.2) % 1) / N) * L.T, z = clamp(s * 4, 0, 1); _m.makeScale(z, z, z).setPosition(L.from[0] + L.vx * f, L.from[1] + L.vy * f - 0.5 * G * f * f + 0.3, L.from[2] + L.vz * f); } this.dots.setMatrixAt(id, _m); }
      live[i] = t < FIRST ? clamp(t / FIRST, 0, 0.99) * 5 : t > this.end ? 0 : ready ? 5 : warn ? 5 : clamp((s - WARN) / REST, 0, 0.99) * 5;
    });
    this.dots.visible = dots; if (dots) this.dots.instanceMatrix.needsUpdate = true;
    const key = live.map((v) => Math.floor(v)).join(); if (key !== this.lit) { this.lit = key; this.dials.forEach((d, n) => { const v = live[d.i]; this.ticks.setColorAt(n, _c.set(d.n < Math.floor(v) ? (v >= 5 ? '#2fbf5a' : '#ff9a1f') : '#d6c8ae')); }); this.ticks.instanceColor.needsUpdate = true; }
  }
  // (a bot) stands still on the slice until it goes off
  wait(b) { const o = b.ride && this.over(b.a.pos); return !!o && o[0] === b.ride.i && o[1] === b.ride.n; }
  // Where toast is about to come down.
  danger() { const L = []; for (const [, t0, i] of this.log) if (this.t >= t0 && this.t < t0 + WARN + AIR) for (const n of [0, 1]) { const w = this.way(i, n, t0); if (this.t < t0 + WARN + w.T) L.push({ x: w.to[0] * BIG, z: w.to[2] * BIG, r: 3.1 * BIG }); } return L; }
  // A bot with something to throw shoots the lever when somebody stands on the toast: they fly where it knows they will.
  think(b, now, bestD) {
    const a = b.a, g = b.game, R = b.ride; // (and it takes the toast itself: away when it's losing, over to somebody far off)
    if (R) { const s = this.last(R.i, this.t), on = this.over(a.pos); if (now > R.until || a.toasted !== R.was || b.goalKind === 'tide' || !(this.allows('toast', this.t + 1, R.i) || (s != null && this.t < s + WARN && on))) b.ride = null; else { const c = this.T[R.i].slices[R.n].position; (b.toastGoal ||= new THREE.Vector3()).set(c.x, TOP, c.z).multiplyScalar(BIG); b.goal = b.toastGoal; b.goalKind = 'toast'; return; } }
    if (now < (b.toastAt || 0) || a.charging) return; b.toastAt = now + 0.5;
    if (b.goalKind !== 'tide' && a.onGround && this.t > FIRST - 2) for (let i = 0; i < 2; i++) {
      const D = this.T[i], d = Math.hypot(a.pos.x - D.x * BIG, a.pos.z - D.z * BIG); if (d > 15 * BIG || !this.allows('toast', this.t + d / 6, i)) continue;
      const hurt = a.hp < a.maxHp * 0.5 && bestD < 15, far = !(bestD < 28); if (Math.random() > (hurt ? 0.45 : far ? 0.3 : 0.07) * (0.4 + b.skill * 0.6)) continue;
      const T = b.threat?.pos || b.target?.pos, room = this.ringAt(this.t + 6), ways = [0, 1].filter((n) => { const w = this.way(i, n, this.t + d / 6); return Math.hypot(w.to[0], w.to[2]) * BIG < room - 1; }); if (!ways.length) continue;
      const dist = (n) => { const w = this.way(i, n, this.t + d / 6).to; return T ? Math.hypot(w[0] * BIG - T.x, w[2] * BIG - T.z) : Math.random(); }; b.ride = { i, n: ways.reduce((p, n) => ((dist(n) > dist(p)) === hurt ? n : p)), until: now + 9, was: a.toasted }; return;
    }
    for (let i = 0; i < 2; i++) {
      if (!this.allows('toast', this.t, i)) continue; const s = this.switches[i], d = Math.hypot(s.x - a.pos.x, s.z - a.pos.z); if (d > 50 || d < 4) continue;
      const on = g.actors.some((o) => o !== a && o.alive && this.over(o.pos)?.[0] === i), near = g.actors.some((o) => o !== a && o.alive && Math.hypot(o.pos.x - 3.4 * BIG * SIDE[i].k, o.pos.z - 3.2 * BIG * SIDE[i].k) < 3 * BIG);
      if ((on && Math.random() < 0.3 + b.skill * 0.5) || (near && Math.random() < b.skill * 0.25)) { if (b.aimAt(s, now)) return; }
    }
  }
}
const _on = { coil: new THREE.Color('#ff7a1c') }, _off = { coil: new THREE.Color('#4a1608') };
const ring = (g, n, at, v) => { g.sfx.tingN = n; g.sfx.play('ting', at, v); };
const fxKick = (g) => g.camfx.fov.kick(4);

export const toast = { env: 'kitchen', sheet: 2048, light: { up: '#fff6e6', down: '#c99a74', sun: '#ffe9c4', power: 2.7, from: [-44, 78, 30], fill: '#d3ecff', fillPower: 0.6, soft: 1.2, env: 0.8 }, sky, floor, look, Gimmick: Toasters };
