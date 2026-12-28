// The Restaurant, "Chez Titan" (0.31): the third map. A candle-lit dining room after closing time:
//   - a long skirted buffet in the middle (y 0, the main high ground) with chafing dishes, a tiered
//     wedding cake to climb, a punch bowl that gets you Wet, a cheese board with a hot warming plate
//     and the giant tomato;
//   - the bar along the back wall (y 0) with beer taps, an ice bucket, a mirror, shelves of bottles,
//     a neon sign and a row of tall bar stools in front of it;
//   - the open kitchen pass on the east wall (y 0) with a flat-top griddle (it heats up like the stove)
//     and plates waiting under the heat lamps;
//   - round tables (y -6) with chairs, red leather booths along the south wall, and a stage with a grand
//     piano you can stand on (y 0) or hide under;
//   - on the floor: a dropped olive, a champagne bottle on its side, a croissant, a spilled glass of
//     wine (slippery), a tipped-over mop bucket (wet), a fork, a dinner roll.
// (0.94) Dressed as an evening bistro: bottle-green damask and panelling, lamps whose light is painted on the wall, a
// coffered ceiling, folded linen, lit bottles, wine that fills its glass. What is solid did not change.
// It uses the kitchen's frame (floor at FLOOR_Y, the same footprint), so everything else just works.
import * as THREE from 'three';
import { makeEnv, paintBy, detailed, juicy } from './look.js';
import { addBox, addCyl, withSeed } from './core.js';
import { canvasTex, closedTube, F } from './world.js';

export const RESTAURANT_REGIONS = {
  buffet: { minX: -66, maxX: 66, minZ: -27, maxZ: 27, top: 0, weight: 0.3 },
  floor: { minX: -225, maxX: 225, minZ: -118, maxZ: 120, top: F, weight: 0.42 },
  bar: { minX: -205, maxX: 105, minZ: -168, maxZ: -147, top: 0, weight: 0.12 },
  pass: { minX: 201, maxX: 237, minZ: -110, maxZ: 70, top: 0, weight: 0.06 },
  tables: { minX: -222, maxX: 158, minZ: -72, maxZ: 166, top: -6, weight: 0.1 },
};
// (0.94) What 0.93 drew its burner times and food spots from: they have numbers of their own now, so a new model or
// texture never moves them (each shape and material made takes some from the map's stream).
const LAYOUT = { burner1: -1133880146, burner2: -1547832528, burner3: 1099816246, spawns: 1533753410 };

// ---------------------------------------------------------------- textures
function plankFloor(x, w, h) { // (0.94) each row goes round: its last plank runs on into its first, so the tile has no seam
  const rows = 8, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const from = -Math.random() * w * 0.3, cuts = [0];
    while (w - cuts.at(-1) > w * 0.62) cuts.push(cuts.at(-1) + w * (0.22 + Math.random() * 0.33));
    cuts.push(w);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const len = cuts[i + 1] - cuts[i], t = 116 + Math.random() * 30, grain = Array.from({ length: 7 }, () => [0.08 + Math.random() * 0.12, Math.random() * rh]);
      for (const px of [from + cuts[i], from + cuts[i] + w]) {
        x.fillStyle = `rgb(${t + 34},${t},${t - 36})`; x.fillRect(px, r * rh, len, rh);
        for (const [a, y] of grain) { x.fillStyle = `rgba(70,35,12,${a})`; x.fillRect(px, r * rh + y, len, 1); }
        x.fillStyle = 'rgba(38,16,6,0.6)'; x.fillRect(px, r * rh, 2, rh);
      }
    }
    x.fillStyle = 'rgba(38,16,6,0.55)'; x.fillRect(0, r * rh, w, 2);
  }
}
// A damask flower: a full bud held between two curling leaves. The wallpaper, the linen, the runner and the
// ceiling all use it.
function sprig(x, cx, cy, s, fill, line) {
  x.save(); x.translate(cx, cy); x.fillStyle = fill; x.strokeStyle = line; x.lineCap = 'round'; x.lineWidth = s * 0.05;
  const bud = (k, y) => { x.beginPath(); x.moveTo(0, y - s * 0.95 * k); x.bezierCurveTo(s * 0.52 * k, y - s * 0.5 * k, s * 0.5 * k, y + s * 0.2 * k, 0, y + s * 0.42 * k); x.bezierCurveTo(-s * 0.5 * k, y + s * 0.2 * k, -s * 0.52 * k, y - s * 0.5 * k, 0, y - s * 0.95 * k); };
  bud(1, 0); x.fill(); bud(0.66, -s * 0.04); x.stroke();
  x.fillStyle = line; bud(0.3, -s * 0.05); x.fill(); x.fillStyle = fill;
  for (const d of [-1, 1]) {
    x.beginPath(); x.moveTo(0, s * 0.56); x.bezierCurveTo(d * s * 0.62, s * 0.56, d * s * 0.92, s * 0.08, d * s * 0.6, -s * 0.42);
    x.bezierCurveTo(d * s * 0.66, s * 0.02, d * s * 0.42, s * 0.3, 0, s * 0.56); x.fill();
    x.beginPath(); x.ellipse(d * s * 0.34, s * 0.72, s * 0.2, s * 0.09, d * 0.5, 0, Math.PI * 2); x.fill();
  }
  x.beginPath(); x.ellipse(0, s * 0.82, s * 0.09, s * 0.18, 0, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.arc(0, -s * 1.1, s * 0.07, 0, Math.PI * 2); x.fill();
  x.restore();
}
// Bouquets in a wavy lattice; it tiles (half a step sideways every row).
function lattice(x, w, h, fill, line, lw) {
  x.strokeStyle = line; x.lineWidth = lw;
  for (const s of [0, 1]) for (let k = -1; k <= 1; k++) {
    x.beginPath();
    for (let i = 0; i <= 48; i++) { const t = i / 48, px = w * (0.5 * k + 0.25 + (s ? 0.23 : -0.23) * Math.cos(t * Math.PI * 2)) + w * 0.25; if (i) x.lineTo(px, t * h); else x.moveTo(px, 0); }
    x.stroke();
  }
  for (const [u, v] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]]) sprig(x, u * w, v * h, h * 0.19, fill, line);
}
function damask(x, w, h) { // (0.94) calm: two close tones and a hair of gold (it was loud and blurry)
  x.fillStyle = WALL.base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 4) { x.fillStyle = `rgba(0,0,0,${i % 8 ? 0.05 : 0})`; x.fillRect(i, 0, 4, h); } // (a silk's fine ribs)
  lattice(x, w, h, WALL.motif, WALL.line, 3);
}
function linen(x, w, h) { // white on white: a woven pattern that shows as the light moves over it
  x.fillStyle = '#f0f0f0'; x.fillRect(0, 0, w, h);
  lattice(x, w, h, '#ffffff', '#fbfbfb', 5);
  x.fillStyle = 'rgba(0,0,0,0.035)'; for (let i = 0; i < h; i += 4) x.fillRect(0, i, w, 2);
}
function runnerTex(x, w, h) { // the buffet's runner: a woven border and a row of bouquets
  x.fillStyle = '#7c1f2c'; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(0,0,0,0.07)'; for (let i = 0; i < h; i += 4) x.fillRect(0, i, w, 2);
  for (const [cx, big] of [[w * 0.25, 1], [w * 0.75, 1], [0, 0], [w * 0.5, 0], [w, 0]]) {
    if (big) { sprig(x, cx, h * 0.5 + 2, h * 0.21, '#94303b', '#c08f45'); continue; }
    x.fillStyle = '#c89a4c'; x.beginPath(); x.moveTo(cx, h * 0.4); x.lineTo(cx + h * 0.06, h * 0.5); x.lineTo(cx, h * 0.6); x.lineTo(cx - h * 0.06, h * 0.5); x.fill();
  }
  for (const s of [0, 1]) {
    const y = (v) => (s ? h - v : v), bar = (a, b, c) => { x.fillStyle = c; x.fillRect(0, Math.min(y(a), y(b)), w, b - a); };
    bar(0, 6, '#5a1420'); bar(6, 12, '#d3a656'); bar(12, 46, '#2f4a3f'); bar(46, 52, '#d3a656'); bar(58, 61, '#c08f45');
    x.fillStyle = '#d3a656';
    for (let i = 0; i < 16; i++) { const cx = (i + 0.5) * w / 16, cy = y(29); x.beginPath(); x.moveTo(cx, cy - 11); x.lineTo(cx + 12, cy); x.lineTo(cx, cy + 11); x.lineTo(cx - 12, cy); x.fill(); }
    x.fillStyle = '#8c2734';
    for (let i = 0; i < 16; i++) { const cx = (i + 0.5) * w / 16, cy = y(29); x.beginPath(); x.moveTo(cx, cy - 5); x.lineTo(cx + 5, cy); x.lineTo(cx, cy + 5); x.lineTo(cx - 5, cy); x.fill(); }
  }
}
function wainscot(x, w, h) { // two raised panels, their edges painted light above and dark below
  const g0 = x.createLinearGradient(0, 0, 0, h); g0.addColorStop(0, '#7a4a2c'); g0.addColorStop(1, '#5e3520');
  x.fillStyle = g0; x.fillRect(0, 0, w, h);
  const quad = (a, b, c, d, e, f, g, i2, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.lineTo(e, f); x.lineTo(g, i2); x.fill(); };
  for (let i = 0; i < 2; i++) {
    const a = (i * w) / 2 + w * 0.045, b = ((i + 1) * w) / 2 - w * 0.045, t = h * 0.13, u = h * 0.86, k = w * 0.022;
    x.fillStyle = '#3f2012'; x.fillRect(a - 3, t - 3, b - a + 6, u - t + 6);
    x.fillStyle = '#6d4027'; x.fillRect(a, t, b - a, u - t);
    quad(a, t, b, t, b - k, t + k, a + k, t + k, '#4d2a18'); quad(a, t, a + k, t + k, a + k, u - k, a, u, '#5a321d');
    quad(b, t, b, u, b - k, u - k, b - k, t + k, '#8d5a38'); quad(a, u, a + k, u - k, b - k, u - k, b, u, '#9a6540');
    const p = x.createLinearGradient(0, t, 0, u); p.addColorStop(0, '#825031'); p.addColorStop(1, '#6a3d25');
    x.fillStyle = p; x.fillRect(a + k, t + k, b - a - 2 * k, u - t - 2 * k);
    x.strokeStyle = 'rgba(225,175,95,0.55)'; x.lineWidth = 2; x.strokeRect(a + k * 2.2, t + k * 2.2, b - a - k * 4.4, u - t - k * 4.4);
    for (let j = 0; j < 9; j++) { x.fillStyle = `rgba(50,22,8,${0.05 + 0.05 * Math.abs(Math.sin(j * 5 + i))})`; x.fillRect(a + k + (b - a - 2 * k) * Math.abs(Math.sin(j * 2.7 + i)), t + k, 2, u - t - 2 * k); }
  }
}
function coffer(x, w, h) { // a quarter of one ceiling panel (it is mirrored): from the beam (0, 0) to its middle
  const step = (k, c) => { x.fillStyle = c; x.fillRect(w * k, h * k, w, h); };
  step(0, '#8a5c3a'); step(0.09, '#5d3821'); step(0.115, '#a9754a'); step(0.15, '#c08d5c'); step(0.19, '#6a4128'); step(0.205, '#d9a95a'); step(0.222, '#7c4f31');
  const g = x.createLinearGradient(w * 0.24, h * 0.24, w, h); g.addColorStop(0, '#96653f'); g.addColorStop(1, '#b98a5c');
  x.fillStyle = g; x.fillRect(w * 0.24, h * 0.24, w, h);
  x.strokeStyle = 'rgba(235,190,110,0.75)'; x.lineWidth = w * 0.009; x.strokeRect(w * 0.33, h * 0.33, w, h);
  sprig(x, w * 0.46, h * 0.47, w * 0.09, 'rgba(235,190,110,0.6)', 'rgba(235,190,110,0.6)');
}
function backsplash(x, w, h) { // the kitchen's tiles
  x.fillStyle = '#a99b86'; x.fillRect(0, 0, w, h);
  for (let r = 0; r < 4; r++) for (let c = -1; c < 3; c++) {
    const tw = w / 2, th = h / 4, px = c * tw + (r % 2 ? tw / 2 : 0), k = 0.5 + 0.5 * Math.sin(((c + 2) % 2) * 3 + r * 2.2);
    x.fillStyle = k > 0.5 ? '#ddd3c2' : '#d3c8b5'; x.fillRect(px + 2, r * th + 2, tw - 4, th - 4);
    x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(px + 4, r * th + 4, tw - 8, 3);
    x.fillStyle = 'rgba(90,70,50,0.2)'; x.fillRect(px + 2, (r + 1) * th - 6, tw - 4, 3);
  }
}
// The pictures on the walls, painted into one sheet of 4 x 2 (the last: the sheet music on the piano).
function pictures(x, w, h) {
  const cw = w / 4, ch = h / 2, dot = (a, b, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.fill(); };
  const cell = (i, sky, low, draw) => {
    x.save(); x.beginPath(); x.rect((i % 4) * cw, Math.floor(i / 4) * ch, cw, ch); x.clip(); x.translate((i % 4) * cw, Math.floor(i / 4) * ch);
    const g = x.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, sky); g.addColorStop(1, low); x.fillStyle = g; x.fillRect(0, 0, cw, ch);
    for (let k = 0; k < 60; k++) { x.fillStyle = k % 2 ? 'rgba(255,240,210,0.05)' : 'rgba(30,10,20,0.06)'; x.fillRect(cw * Math.abs(Math.sin(k * 12.9)), ch * Math.abs(Math.sin(k * 7.7)), 50, 5); } // (brush strokes)
    draw(); x.restore();
  };
  const fruit = (a, b, r, c, lit, dark) => { dot(a, b, r, dark); dot(a - r * 0.08, b - r * 0.08, r * 0.9, c); dot(a - r * 0.3, b - r * 0.34, r * 0.42, lit); dot(a - r * 0.38, b - r * 0.42, r * 0.13, '#fff3dc'); };
  const table = (c) => { x.fillStyle = c; x.fillRect(0, ch * 0.72, cw, ch); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, ch * 0.72, cw, 4); };
  cell(0, '#2d4a48', '#1c2f33', () => { table('#8a5a34'); fruit(92, 172, 46, '#d8301f', '#f2684a', '#8f1518'); fruit(172, 184, 34, '#e08a22', '#f7b85a', '#9a4c12'); fruit(134, 196, 24, '#7fa534', '#b4cf6a', '#466420'); x.strokeStyle = '#3f6a2c'; x.lineWidth = 7; x.beginPath(); x.moveTo(92, 130); x.lineTo(100, 108); x.stroke(); });
  cell(1, '#e2a45a', '#c4593a', () => { dot(172, 96, 32, '#ffe3a0'); for (const [y, c] of [[150, '#8a4a5a'], [180, '#5c3a58'], [214, '#34304e']]) { x.fillStyle = c; x.beginPath(); x.moveTo(0, ch); for (let i = 0; i <= 16; i++) x.lineTo((i / 16) * cw, y - 26 * Math.sin(i * 0.7 + y) - 12 * Math.sin(i * 1.9)); x.lineTo(cw, ch); x.fill(); } });
  cell(2, '#5a2438', '#33141f', () => { table('#b98a52'); x.fillStyle = '#2f5a3a'; x.fillRect(70, 84, 44, 104); x.fillRect(84, 40, 16, 50); x.fillStyle = '#eadfc4'; x.fillRect(70, 120, 44, 34); x.fillStyle = '#c8323a'; x.fillRect(82, 34, 20, 16); x.fillStyle = '#f0c14c'; x.beginPath(); x.moveTo(136, 190); x.lineTo(222, 190); x.lineTo(214, 144); x.fill(); for (const [a, b, r] of [[190, 176, 7], [205, 166, 5], [172, 182, 4]]) dot(a, b, r, '#c98a28'); });
  cell(3, '#b8c8b0', '#7f9a7a', () => { x.save(); x.translate(128, 132); x.rotate(0.5); x.fillStyle = '#e2742a'; x.beginPath(); x.moveTo(-26, -62); x.quadraticCurveTo(0, -84, 26, -62); x.lineTo(4, 92); x.lineTo(-4, 92); x.fill(); x.strokeStyle = '#b4501a'; x.lineWidth = 4; for (const k of [-30, 0, 32]) { x.beginPath(); x.moveTo(-14, k); x.lineTo(6, k + 3); x.stroke(); } x.strokeStyle = '#3c6a34'; x.lineWidth = 9; for (const k of [-0.5, 0, 0.5]) { x.beginPath(); x.moveTo(0, -68); x.lineTo(k * 60, -112); x.stroke(); } x.restore(); });
  cell(4, '#24324e', '#5a4a6a', () => { dot(186, 58, 22, '#f6ecc8'); dot(196, 52, 20, '#2c3a56'); x.fillStyle = '#1c2438'; x.fillRect(0, 176, cw, ch); for (let k = 0; k < 9; k++) { x.fillStyle = 'rgba(246,236,200,0.35)'; x.fillRect(150 + 20 * Math.sin(k * 3), 184 + k * 8, 60 - k * 4, 3); } x.fillStyle = '#e9dcc0'; x.beginPath(); x.moveTo(92, 70); x.lineTo(92, 164); x.lineTo(34, 164); x.fill(); x.beginPath(); x.moveTo(100, 60); x.lineTo(100, 164); x.lineTo(146, 164); x.fill(); x.fillStyle = '#7a3a2a'; x.beginPath(); x.moveTo(26, 170); x.lineTo(160, 170); x.lineTo(136, 196); x.lineTo(48, 196); x.fill(); });
  cell(5, '#e8d2b4', '#c69a7a', () => { table('#7a3b34'); for (const [y, a, c] of [[168, 74, '#fff1e2'], [122, 54, '#f8c9d2'], [84, 34, '#fff1e2']]) { x.fillStyle = 'rgba(70,20,20,0.3)'; x.fillRect(128 - a + 6, y - 22, a * 2, 46); x.fillStyle = c; x.fillRect(128 - a, y - 22, a * 2, 46); x.fillStyle = '#d9607a'; for (let k = 0; k < 7; k++) dot(128 - a + (k + 0.5) * a * 2 / 7, y - 20, a / 7, '#d9607a'); } fruit(128, 48, 15, '#d8301f', '#f2684a', '#8f1518'); });
  cell(6, '#6a2430', '#43151f', () => { x.fillStyle = '#e8c06a'; x.textAlign = 'center'; x.font = 'italic 700 40px Georgia, serif'; x.fillText('Bon', 128, 112); x.fillText('Appétit', 128, 160); x.strokeStyle = '#e8c06a'; x.lineWidth = 4; x.strokeRect(24, 24, cw - 48, ch - 48); x.fillRect(84, 184, 88, 3); });
  cell(7, '#f3ead4', '#e4d6b8', () => { x.strokeStyle = '#6a5a4a'; x.lineWidth = 1.6; for (let s = 0; s < 4; s++) for (let l = 0; l < 5; l++) { x.beginPath(); x.moveTo(14, 34 + s * 54 + l * 7); x.lineTo(cw - 14, 34 + s * 54 + l * 7); x.stroke(); } for (let s = 0; s < 4; s++) for (let k = 0; k < 10; k++) { const a = 34 + k * 22, b = 36 + s * 54 + 14 + 13 * Math.sin(k * 2.1 + s * 3); dot(a, b, 5, '#2b2226'); x.fillStyle = '#2b2226'; x.fillRect(a + 3, b - 22, 2.4, 22); } });
}
function nightWindow(x, w, h) {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#131c46'); g.addColorStop(0.55, '#3a2f68'); g.addColorStop(0.85, '#7a4660'); g.addColorStop(1, '#a8604e');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(255,255,240,${Math.random() * 0.8})`; x.fillRect(Math.random() * w, Math.random() * h * 0.5, 3, 3); }
  const halo = x.createRadialGradient(w * 0.7, h * 0.2, 0, w * 0.7, h * 0.2, w * 0.3); halo.addColorStop(0, 'rgba(255,240,205,0.45)'); halo.addColorStop(1, 'rgba(255,240,205,0)');
  x.fillStyle = halo; x.fillRect(0, 0, w, h);
  x.fillStyle = '#fff3d0'; x.beginPath(); x.arc(w * 0.7, h * 0.2, w * 0.085, 0, Math.PI * 2); x.fill(); // the moon
  x.fillStyle = 'rgba(214,190,150,0.5)'; for (const [a, b, r] of [[0.68, 0.19, 0.018], [0.73, 0.215, 0.024], [0.7, 0.235, 0.012]]) { x.beginPath(); x.arc(w * a, h * b, w * r, 0, Math.PI * 2); x.fill(); }
  for (let i = 0; i < 7; i++) { x.fillStyle = '#4a3a66'; x.fillRect((i / 7) * w, h * (0.6 - 0.09 * Math.abs(Math.sin(i * 2.3))), w / 7 + 1, h); } // far roofs
  for (let i = 0; i < 9; i++) { // the street across the way
    const bw = w * (0.1 + Math.random() * 0.14), bx = (i / 9) * w - bw * 0.3, bh = h * (0.25 + Math.random() * 0.3);
    x.fillStyle = i % 2 ? '#241a38' : '#2c2042'; x.fillRect(bx, h - bh, bw, bh); x.fillStyle = '#3c2c52'; x.fillRect(bx - 3, h - bh, bw + 6, 8);
    for (let k = 0; k < 14; k++) if (Math.random() < 0.55) {
      const c = Math.random() < 0.7 ? '#ffcf6a' : '#ffe9b8', a = bx + bw * 0.14 + (k % 3) * bw / 3.4, b = h - bh + 22 + Math.floor(k / 3) * 34;
      x.fillStyle = c; x.fillRect(a, b, bw / 6, 20); x.fillStyle = 'rgba(40,20,30,0.6)'; x.fillRect(a + bw / 12 - 1, b, 2, 20);
    }
  }
}
function neon(x, w, h) {
  x.clearRect(0, 0, w, h);
  x.font = `900 ${h * 0.62}px "Bagel Fat One", "Arial Black", sans-serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = '#ff4fa3'; x.shadowBlur = 28;
  x.fillStyle = '#ffd1ea'; x.fillText('CHEZ TITAN', w / 2, h * 0.55);
  x.shadowBlur = 12; x.fillText('CHEZ TITAN', w / 2, h * 0.55);
}
function chalkboard(x, w, h) {
  x.fillStyle = '#24332c'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 300; i++) { x.fillStyle = 'rgba(255,255,255,0.03)'; x.fillRect(Math.random() * w, Math.random() * h, 40, 3); }
  x.strokeStyle = 'rgba(242,239,230,0.7)'; x.lineWidth = 3; x.strokeRect(w * 0.045, h * 0.06, w * 0.91, h * 0.88);
  x.fillStyle = '#ffd98a'; x.textAlign = 'center';
  x.font = `900 ${h * 0.11}px "Bagel Fat One", "Arial Black", sans-serif`; x.fillText("TODAY'S SPECIALS", w / 2, h * 0.2);
  x.fillStyle = '#ffd98a'; x.fillRect(w * 0.24, h * 0.245, w * 0.52, 3);
  x.fillStyle = '#f2efe6'; x.font = `700 ${h * 0.065}px sans-serif`;
  ['Tomato Dash Soup', 'Ice Storm Sorbet', 'Melon Smash', 'Chili Flambé (careful!)', 'Berry Spiral Tart'].forEach((t, i) => x.fillText(t, w / 2, h * (0.36 + i * 0.125)));
}
function pianoKeys(x, w, h) {
  x.fillStyle = '#efe8da'; x.fillRect(0, 0, w, h);
  const n = 36, kw = w / n;
  x.strokeStyle = '#8f8676'; x.lineWidth = 1.5;
  for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * kw, 0); x.lineTo(i * kw, h); x.stroke(); }
}
function gingham(x, w, h) { // woven threads: the darker squares are where red crosses red
  x.fillStyle = '#eee5d8'; x.fillRect(0, 0, w, h);
  const n = 8, s = w / n;
  for (let i = 0; i < n; i += 2) { x.fillStyle = 'rgba(172,34,40,0.56)'; x.fillRect(i * s, 0, s, h); x.fillRect(0, i * s, w, s); }
  x.fillStyle = 'rgba(255,240,220,0.13)'; for (let i = 0; i < w; i += 4) { x.fillRect(i, 0, 1, h); x.fillRect(0, i, w, 1); }
}
function label(text, bg, fg) { // (0.94) printed twice round the bottle, so it reads from either side
  return canvasTex(1024, 352, (x, w, h) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.strokeStyle = fg; x.lineWidth = 9; x.strokeRect(-20, 20, w + 40, h - 40); x.lineWidth = 3; x.strokeRect(-20, 38, w + 40, h - 76);
    x.fillStyle = fg; x.textAlign = 'center';
    for (const cx of [w * 0.25, w * 0.75]) {
      x.font = `900 ${h * 0.135}px "Bagel Fat One", "Arial Black", sans-serif`; x.fillText(text, cx, h * 0.52, w * 0.44);
      x.font = `italic 700 ${h * 0.12}px Georgia, serif`; x.fillText('Grande Cuvée', cx, h * 0.68); x.fillRect(cx - 70, h * 0.75, 140, 4);
      x.beginPath(); x.moveTo(cx, h * 0.17); x.lineTo(cx + 16, h * 0.23); x.lineTo(cx, h * 0.29); x.lineTo(cx - 16, h * 0.23); x.fill();
    }
  });
}

// ---------------------------------------------------------------- shapes (0.94)
const WALL = { base: '#2f4a40', motif: '#39584b', line: '#5f6d48' }; // bottle green
const TAU = Math.PI * 2;
const soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const pt = new THREE.Color(), pt2 = new THREE.Color();
// A colour from its name, read once (a map paints a few hundred thousand corners, and reading '#8a2330' is slow).
const known = new Map(), ink = (h) => { let c = known.get(h); if (!c) known.set(h, (c = new THREE.Color(h))); return c; };
const ramp = (stops, t, out) => { const u = Math.min(0.99999, Math.max(0, t)) * (stops.length - 1), i = Math.floor(u); return out.copy(ink(stops[i])).lerp(ink(stops[i + 1]), u - i); }; // look.js's, with those
// A shape from its corners and which three make each triangle. Corners are shared wherever a colour or an edge allows:
// everything done to the map afterwards (shade, shadows, merging) goes corner by corner, so few of them load fast.
const shape = (P, N, C, U, I) => {
  const g = new THREE.BufferGeometry(), a = (v, n) => new THREE.BufferAttribute(v instanceof Float32Array ? v : new Float32Array(v), n), nv = P.length / 3;
  g.setAttribute('position', a(P, 3)); g.setAttribute('normal', a(N, 3)); g.setAttribute('uv', a(U, 2)); g.setAttribute('color', a(C, 3));
  g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1));
  return g;
};
// Something turned on a lathe. prof: [radius, height, colour(, colour at the far end)] from the bottom up; a colour
// holds for the stretch above its point, so bands stay crisp. Corners over 45 degrees stay sharp. wob(angle, y)
// swells or pinches the radius; tint(colour, angle, y) shades it. from, arc: only part of the way round.
function turn(prof, n = 16, { wob = null, tint = null, from = 0, arc = TAU } = {}) {
  const S = [], ca = new Float64Array(n + 1), sa = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) { ca[i] = Math.cos(from + (i / n) * arc); sa[i] = Math.sin(from + (i / n) * arc); }
  let col = '#ffffff', end = null;
  for (let j = 0; j + 1 < prof.length; j++) {
    const [r0, y0, c, c2] = prof[j], [r1, y1] = prof[j + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1;
    if (c) { col = c; end = c2 || null; }
    S.push({ r0, y0, r1, y1, nr: (y1 - y0) / l, ny: (r0 - r1) / l, a: ink(col), b: ink(end || col) });
  }
  const nv = S.length * 2 * (n + 1), P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = [];
  let at = 0;
  const ring = (r, y, nr, ny, c) => {
    const l = Math.hypot(nr, ny) || 1;
    for (let i = 0; i <= n; i++, at++) {
      const a = from + (i / n) * arc, o = at * 3, cs = ca[i], sn = sa[i];
      let k = 1, x = cs * nr / l, h = ny / l, z = sn * nr / l;
      if (wob) { // (which way a bump faces)
        k = wob(a, y, r); const t = (wob(a + 0.06, y, r) - wob(a - 0.06, y, r)) / (0.12 * k), q = Math.hypot(nr, nr * t, ny) || 1;
        x = ((cs + sn * t) * nr) / q; h = ny / q; z = ((sn - cs * t) * nr) / q;
      }
      P[o] = cs * r * k; P[o + 1] = y; P[o + 2] = sn * r * k; N[o] = x; N[o + 1] = h; N[o + 2] = z;
      if (tint) { pt.copy(c); tint(pt, a, y); C[o] = pt.r; C[o + 1] = pt.g; C[o + 2] = pt.b; } else { C[o] = c.r; C[o + 1] = c.g; C[o + 2] = c.b; }
      U[at * 2] = (a * r) / 16; U[at * 2 + 1] = y / 16;
    }
  };
  S.forEach((s, j) => {
    const join = (o) => (o && o.nr * s.nr + o.ny * s.ny > 0.7 ? [(o.nr + s.nr) / 2, (o.ny + s.ny) / 2] : [s.nr, s.ny]);
    const [n0, m0] = join(S[j - 1]), [n1, m1] = join(S[j + 1]), lo = at, hi = at + n + 1;
    ring(s.r0, s.y0, n0, m0, s.a); ring(s.r1, s.y1, n1, m1, s.b);
    for (let i = 0; i < n; i++) {
      if (s.r0 > 1e-6) I.push(lo + i, hi + i + (s.r1 > 1e-6 ? 1 : 0), lo + i + 1);
      if (s.r1 > 1e-6) I.push(lo + i, hi + i, hi + i + 1);
    }
  });
  return shape(P, N, C, U, I);
}
// A bent sheet (cloth, a wall, a table top) over lists of u and v. at(u, v) places a point; its front is along
// (u direction) x (v direction). col(colour, u, v, row) paints it: rows don't share corners, so hems are crisp.
function sheet(us, vs, at, col, uv = null) {
  const nu = us.length, nv = vs.length, pos = [], nor = [], nc = (nv - 1) * 2 * nu, P = new Float32Array(nc * 3), N = new Float32Array(nc * 3), C = new Float32Array(nc * 3), U = new Float32Array(nc * 2), I = [];
  for (const v of vs) for (const u of us) pos.push(at(u, v));
  const g = (i, j) => pos[j * nu + i], shut = Math.hypot(...[0, 1, 2].map((k) => g(0, 0)[k] - g(nu - 1, 0)[k])) < 1e-3;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = g(i ? i - 1 : shut ? nu - 2 : 0, j), b = g(i < nu - 1 ? i + 1 : shut ? 1 : i, j), c = g(i, Math.max(0, j - 1)), d = g(i, Math.min(nv - 1, j + 1));
    const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], bx = d[0] - c[0], by = d[1] - c[1], bz = d[2] - c[2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1; nor.push([x / l, y / l, z / l]);
  }
  let n = 0;
  for (let j = 0; j + 1 < nv; j++) {
    for (let i = 0; i + 1 < nu; i++) { const a = n + i, b = a + nu; I.push(a, a + 1, b + 1, a, b + 1, b); }
    for (const q of [j, j + 1]) for (let i = 0; i < nu; i++, n++) {
      const k = q * nu + i, p = pos[k], m = nor[k]; P.set(p, n * 3); N.set(m, n * 3);
      pt.setRGB(1, 1, 1); col(pt, us[i], vs[q], j); C[n * 3] = pt.r; C[n * 3 + 1] = pt.g; C[n * 3 + 2] = pt.b;
      const t = uv && uv(us[i], vs[q], p); U[n * 2] = t ? t[0] : us[i]; U[n * 2 + 1] = t ? t[1] : vs[q];
    }
  }
  return shape(P, N, C, U, I);
}
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
// Once round a rounded rectangle, s from 0 to 1: [x, z, outward x, outward z] (wound so a sheet up it faces outward).
function around(hx, hz, r) {
  const a = 2 * (hx - r), b = 2 * (hz - r), q = (Math.PI / 2) * r, L = 2 * (a + b + 2 * q);
  const f = (s) => {
    let d = (((s % 1) + 1) % 1) * L; const mir = d >= L / 2 ? -1 : 1; if (mir < 0) d -= L / 2;
    let o;
    if (d < a) o = [-hx + r + d, hz, 0, 1];
    else if (d < a + q) { const t = (d - a) / r; o = [hx - r + Math.sin(t) * r, hz - r + Math.cos(t) * r, Math.sin(t), Math.cos(t)]; } else if (d < a + q + b) o = [hx, hz - r - (d - a - q), 1, 0];
    else { const t = (d - a - q - b) / r; o = [hx - r + Math.cos(t) * r, -hz + r - Math.sin(t) * r, Math.cos(t), -Math.sin(t)]; }
    return o.map((v) => v * mir);
  };
  f.L = L; return f;
}
// Flat rings of a rectangle from the outside in: [half x, half z, colour] each (the last fills the middle), as a cloth's hems.
function rings(list, y, s = 16) {
  const P = [], N = [], C = [], U = [], I = [], put = (x, z) => { P.push(x, y, z); N.push(0, 1, 0); C.push(pt.r, pt.g, pt.b); U.push(x / s, z / s); };
  const quad = (q) => { const n = P.length / 3; for (const p of q) put(...p); I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  list.forEach(([a, b, c], i) => {
    pt.copy(ink(c)); const n = list[i + 1], o = [[-a, b], [a, b], [a, -b], [-a, -b]];
    if (!n) { quad(o); return; }
    const q = [[-n[0], n[1]], [n[0], n[1]], [n[0], -n[1]], [-n[0], -n[1]]];
    for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; quad([o[k], o[m], q[m], q[k]]); }
  });
  return shape(P, N, C, U, I);
}
// A box with rounded edges for 44 triangles (look.js rbox takes 108; a dining room has hundreds): one slanted strip an
// edge, shaded round because its corners keep the faces' own directions. Its faces lie where a plain box's do.
// r 0: sharp (12 triangles). hide: the sides nobody sees, left out ('x' the low x side, 'X' the high one, and so on).
let CHIP = null; // its 24 corners [signs, the face they lie on], and its triangles, which way each faces: the same for every size
function chip(w, h, d, r = null, hide = '') {
  if (!CHIP) {
    CHIP = { v: [], i: [], o: [] }; const id = new Map();
    const at = (s, k) => { const key = `${s}|${k}`; if (!id.has(key)) { id.set(key, CHIP.v.length); CHIP.v.push([s, k]); } return id.get(key); };
    const tri = (list, out) => { // wound to face `out`
      const [a, b, c] = list.map(([s, k]) => [0, 1, 2].map((i) => s[i] * (i === k ? 1 : 0.8))), u = [0, 1, 2].map((i) => b[i] - a[i]), v = [0, 1, 2].map((i) => c[i] - a[i]);
      const t = (u[1] * v[2] - u[2] * v[1]) * out[0] + (u[2] * v[0] - u[0] * v[2]) * out[1] + (u[0] * v[1] - u[1] * v[0]) * out[2];
      CHIP.o.push(out); (t > 0 ? list : [list[0], list[2], list[1]]).forEach(([s, k]) => CHIP.i.push(at(s, k)));
    };
    for (let k = 0; k < 3; k++) {
      const a = (k + 1) % 3, b = (k + 2) % 3, sg = (x, y, z) => { const s = [0, 0, 0]; s[k] = x; s[a] = y; s[b] = z; return s; };
      for (const f of [-1, 1]) { const o = sg(f, 0, 0), c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([y, z]) => [sg(f, y, z), k]); tri([c[0], c[1], c[2]], o); tri([c[0], c[2], c[3]], o); }
      for (const y of [-1, 1]) for (const z of [-1, 1]) { const o = sg(0, y, z), p = [sg(-1, y, z), a], p2 = [sg(1, y, z), a], t = [sg(-1, y, z), b], t2 = [sg(1, y, z), b]; tri([p, p2, t2], o); tri([p, t2, t], o); }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri([[[x, y, z], 0], [[x, y, z], 1], [[x, y, z], 2]], [x, y, z]);
  }
  const out = (i, s) => (r === 0 ? 1 : hide.includes('xyz'[i]) && s < 0 ? 1 : hide.includes('XYZ'[i]) && s > 0 ? 1 : 0), H = [w / 2, h / 2, d / 2], q = Math.min(r ?? 0.3, w * 0.45, h * 0.45, d * 0.45), P = new Float32Array(72), N = new Float32Array(72), U = new Float32Array(48);
  CHIP.v.forEach(([s, k], n) => {
    for (let i = 0; i < 3; i++) P[n * 3 + i] = s[i] * (H[i] - (i === k || out(i, s[i]) ? 0 : q)); N[n * 3 + k] = s[k];
    const a = k === 0 ? 2 : 0, b = k === 1 ? 2 : 1; U[n * 2] = 0.5 + P[n * 3 + a] / (2 * H[a]); U[n * 2 + 1] = 0.5 + P[n * 3 + b] / (2 * H[b]);
  });
  const I = !hide && r !== 0 ? CHIP.i : CHIP.i.filter((_, n) => { const o = CHIP.o[Math.floor(n / 3)]; return !(r === 0 && Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) > 1) && !o.some((s, i) => (s < 0 && hide.includes('xyz'[i])) || (s > 0 && hide.includes('XYZ'[i]))); });
  return shape(P, N, new Float32Array(72).fill(1), U, I);
}
const solidCol = (g, c) => {
  if (typeof c === 'function') return paintBy(g, c);
  const n = g.attributes.position.count, a = new Float32Array(n * 3), q = ink(c); for (let i = 0; i < n; i++) { a[i * 3] = q.r; a[i * 3 + 1] = q.g; a[i * 3 + 2] = q.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
};
const moved = (g, x, y, z) => g.translate(x, y, z);
// Several shapes as one, each perhaps moved: [shape, x, y, z]. (See-through things are drawn one at a time, so a glass
// should be one thing; and the fewer pieces a map is made of, the faster it loads.)
function fuse(list) {
  let nv = 0, ni = 0; for (const e of list) { const g = Array.isArray(e) ? e[0] : e, c = g.attributes.position.count; nv += c; ni += g.index ? g.index.count : c; if (!g.attributes.color) solidCol(g, '#ffffff'); }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, t = 0;
  for (const e of list) {
    const [g, x, y, z] = Array.isArray(e) ? e : [e, 0, 0, 0], A = g.attributes, c = A.position.count, p = A.position.array;
    for (let i = 0; i < c; i++) { const o = (v + i) * 3, q = i * 3; P[o] = p[q] + x; P[o + 1] = p[q + 1] + y; P[o + 2] = p[q + 2] + z; }
    N.set(A.normal.array, v * 3); C.set(A.color.array, v * 3); U.set(A.uv.array, v * 2);
    if (g.index) { const q = g.index.array; for (let i = 0; i < q.length; i++) I[t++] = q[i] + v; } else for (let i = 0; i < c; i++) I[t++] = v + i;
    v += c;
  }
  return shape(P, N, C, U, I);
}

export function buildRestaurant(W) {
  const S = W.scene, R = W.real, m = W.mats;
  // ---------------------------------------------------------------- evening light
  R.background = new THREE.Color('#3a281d'); // (0.94) the haze's own colour: on Low the far walls end in it, not in a dark hole;
  R.fog = new THREE.Fog('#3a281d', 260, 780);
  R.environment?.dispose();
  R.environment = makeEnv(W.renderer, 'restaurant');
  R.environmentIntensity = 1.05;
  S.add(new THREE.HemisphereLight('#fbf7f4', '#75606c', 1.6));
  const sun = new THREE.DirectionalLight('#fffaf5', 2.5); // the warm glow of the chandeliers, as one light
  sun.position.set(90, 210, 150);
  sun.target.position.set(0, -20, 0);
  S.add(sun, sun.target);
  sun.castShadow = !!W.quality.shadows;
  sun.shadow.mapSize.set(W.quality.shadows || 2048, W.quality.shadows || 2048);
  Object.assign(sun.shadow.camera, { left: -270, right: 270, top: 230, bottom: -230, near: 20, far: 640 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.6;
  W.sun = sun;
  const moon = new THREE.DirectionalLight('#9fb6ff', 0.4); // cool moonlight through the windows
  moon.position.set(-150, 90, 160);
  S.add(moon);

  // ---------------------------------------------------------------- materials
  // (0.94) Few materials, their colours painted into the corners of each shape: what shares one is one draw.
  const std = (o) => new THREE.MeshStandardMaterial(o), phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const vc = { vertexColors: true }, two = { side: THREE.DoubleSide };
  const wallTex = canvasTex(512, 512, damask, { repeat: [1, 1] }), linenTex = canvasTex(512, 512, linen, { repeat: [1, 1] });
  const cofferTex = canvasTex(512, 512, coffer, { repeat: [1, 1] }); cofferTex.wrapS = cofferTex.wrapT = THREE.MirroredRepeatWrapping; linenTex.anisotropy = 1; cofferTex.anisotropy = 2; // (white on white, and high up: sharper costs weak devices and shows nothing)
  m.floor = detailed(std({ map: canvasTex(512, 512, plankFloor, { repeat: [34, 26] }), roughness: 0.42 }), { kind: 'grain', size: 5, amount: 0.1, macro: 0.05, along: 'x' });
  m.wallpaper = std({ ...vc, map: wallTex, roughness: 0.85 });
  m.panel = detailed(std({ map: canvasTex(512, 256, wainscot, { repeat: [30, 1] }), roughness: 0.45 }), { kind: 'grain', size: 6, amount: 0.07, macro: 0.05, along: 'y' });
  m.wood = detailed(std({ ...vc, roughness: 0.4 }), { kind: 'grain', size: 5, amount: 0.15, along: 'y' });
  m.boards = detailed(std({ ...vc, roughness: 0.38 }), { kind: 'grain', size: 5, amount: 0.16, along: 'x' }); // the stage
  m.barTop = detailed(phys({ ...vc, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 }), { kind: 'grain', size: 7, amount: 0.2, along: 'x' });
  m.cloth = detailed(std({ ...vc, ...two, roughness: 0.92 }), { kind: 'weave', size: 5, amount: 0.12, macro: 0.03 });
  m.linen = std({ ...vc, ...two, map: linenTex, roughness: 0.92 }); // (0.94) what hangs down, with its woven pattern; flat cloth has the weave alone. (Both at once on everything were the dearest thing in the room.)
  m.redCloth = detailed(std({ map: canvasTex(512, 512, gingham, { repeat: [1, 1] }), roughness: 0.9, vertexColors: true, ...two }), { kind: 'weave', size: 4, amount: 0.12 });
  m.runner = detailed(std({ map: canvasTex(512, 256, runnerTex, { repeat: [1, 1] }), roughness: 0.85 }), { kind: 'weave', size: 4, amount: 0.16 });
  m.brass = m.chrome = std({ ...vc, metalness: 0.8, roughness: 0.2 }); // every metal, by its colour
  m.steel = detailed(std({ ...vc, metalness: 0.8, roughness: 0.34 }), { kind: 'grain', size: 6, amount: 0.07, macro: 0.03, along: 'z' });
  m.dark = std({ color: '#3a363c', roughness: 0.55 });
  m.glass = phys({ color: '#d8ecff', roughness: 0.05, transparent: true, opacity: 0.68, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }); // (0.40) mostly solid, from both sides (it was 0.36: you saw straight through)
  m.water = phys({ color: '#b9e2ff', roughness: 0.03, transparent: true, opacity: 0.82, clearcoat: 1, depthWrite: false }); // (0.40) 0.55 before
  m.glow = new THREE.MeshBasicMaterial({ ...vc }); // lit things: flames, bulbs, the lit wall behind the bottles
  m.art = std({ map: canvasTex(1024, 512, pictures), roughness: 0.55 });
  const wet = (o, j) => { const q = juicy(phys({ ...vc, ...o }), j); q.userData.look = true; return q; }; // (its glow may be dropped on the lowest tiers)
  m.gloss = m.ceramic = wet({ roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.06 }, { glow: 0.45, rim: 0.4 }); // china, wine, bottles, cherries
  m.piano = phys({ ...vc, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05 }); // (no soft edge light: black must stay black)
  m.food = wet({ roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.3 }, { glow: 0.3, rim: 0.35 });  // waxy: cheese, limes, leather
  m.foodMatte = wet({ roughness: 0.84 }, { glow: 0.16, rim: 0.25 });                                     // bread, icing, candle wax, plaster
  const BR = '#dcae52', BRL = '#f0cb78', BRD = '#a87a30', ST = '#d2d3d6', STL = '#eceef0', W1 = '#7a4628', W2 = '#5d331d', W3 = '#94603a', IVORY = '#e8e3da', WINE = '#8a2330';
  const fruit = { surface: 'fruit' };
  // put a shape made here (already painted, or painted now) into the room
  // (0.94) What needs no shade of its own (plain: out of reach, flat on a wall, lit) is gathered into one shape per
  // material and 40 m square and put in at the end: hundreds of small parts load as a few dozen.
  let bag = new Map();
  // (0.94) small things throw no shadow (they have a soft one, or lie flat), but for those whose material would need a
  // second draw for it.
  const put = (g, mat, x, y, z, col = null, o = undefined) => {
    if (o?.small && [m.food, m.steel, m.basket, m.boards, m.wine].includes(mat)) o = SH;
    if (col) solidCol(g, col);
    if (mat.transparent || !(bag.all || o?.plain)) { g.parameters = undefined; g.type = 'BufferGeometry'; return W._mesh(g, mat, x, y, z, o); }
    const p = g.attributes.position, cx = x + (p.getX(0) + p.getX(p.count >> 1)) / 2, cz = z + (p.getZ(0) + p.getZ(p.count >> 1)) / 2;
    const key = `${mat.uuid}|${o?.cast !== false}|${o?.receive !== false}|${bag.all ? '' : [Math.floor(cx / 40), Math.floor(cz / 40)]}`;
    if (!bag.has(key)) bag.set(key, { mat, o, list: [] });
    bag.get(key).list.push([g, x, y, z]); return null;
  };
  const empty = (b, plain) => { for (const { mat, o, list } of b.values()) W._mesh(fuse(list), mat, 0, 0, 0, o).userData.noShade = plain; };
  const whole = (fn) => { const was = bag; bag = new Map(); bag.all = true; fn(); const b = bag; bag = was; empty(b, false); }; // the parts of one thing, as one shape a material (shaded and shadowed together)
  const NC = { cast: false, plain: true }, LIT = { cast: false, receive: false, plain: true }, PL = { cast: false, plain: true, small: true }, SH = { plain: true }, less = (o, hide) => ({ ...o, hide }); // (SH throws a shadow; less: without the sides nobody sees)
  // a box with rounded edges between two corners, painted
  const block = (w, h, d, r, hide) => chip(w, h, d, r !== null && r < 0.16 ? 0 : r, hide); // (hairline trims need no rounding)
  const rb = (x0, x1, z0, z1, y0, y1, mat, col, r = null, o = undefined) => put(block(x1 - x0, y1 - y0, z1 - z0, r, o?.hide), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, col, o);
  const bx = (x0, x1, z0, z1, y0, y1, mat, col, o = undefined) => put(chip(x1 - x0, y1 - y0, z1 - z0, 0, o?.hide), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, col, o);
  const fade = (stops, h, y0 = -h / 2) => (x, y, z, nx, ny, nz, c) => ramp(stops, (y - y0) / h, c); // painted from the bottom up
  // (0.94) what stands here more than once is made once: spun is turn, remembering what it made; once, anything by name
  const kept = new Map(), once = (k, fn) => { let g = kept.get(k); if (!g) kept.set(k, (g = fn())); return g; };
  const spun = (prof, n) => once(JSON.stringify(prof) + n, () => turn(prof, n));
  // lights: what glows gets a soft halo that always faces you (all of them together are one draw)
  const halos = [], lamps = [];
  const halo = (x, y, z, size, col = '#ffb45a', k = 0.5) => halos.push([x, y, z, size, col, k]);
  const FLAME = [[0, 0, '#ff9a2e', '#ffe08a'], [0.42, 0.7, '#fff3c4', '#ffc85a'], [0.28, 1.5, '#ffc04a', '#ff8a24'], [0, 2.4]];
  const flame = (x, y, z, s = 1, n = 8) => { const g = once(`flame ${s} ${n}`, () => turn(n < 10 ? FLAME : [[0, 0, '#ff9a2e'], [0.2, 0.1, '#ffa63c', '#ffd880'], [0.36, 0.4, '#ffd880', '#fff3c4'], [0.43, 0.75, '#fff6d0'], [0.4, 1.05, '#fff3c4', '#ffd35a'], [0.28, 1.5, '#ffd35a', '#ffb040'], [0.13, 1.98, '#ffb040', '#ff8a24'], [0, 2.4]], n).scale(s, s, s)); put(g, m.glow, x, y, z, null, LIT); };

  // ---------------------------------------------------------------- the room
  W._mesh(new THREE.PlaneGeometry(520, 380).rotateX(-Math.PI / 2), m.floor, 0, F, -5, { cast: false });
  const PH = 30, TOP = F + 110; // wainscot height, the ceiling
  // wall lamps: [wall, along it, how much higher than the rest (over the kitchen's tiles)]; their light is painted on the wallpaper
  for (const q of [[ 'w', -112], ['w', -14], ['w', 62], ['w', 128], ['e', -128], ['e', -52, 14], ['e', 12, 14], ['e', 92], ['n', 132], ['n', 226], ['s', -226], ['s', -145], ['s', -55], ['s', 36]]) lamps.push(q);
  const wallPt = { n: (u, d) => [u, -178 + d], s: (u, d) => [u, 170 - d], w: (u, d) => [-245 + d, u], e: (u, d) => [245 - d, u] };
  for (const [side, u0, u1, dir] of [['n', -260, 260, 1], ['s', -260, 260, -1], ['w', -184, 176, -1], ['e', -184, 176, 1]]) {
    const L = lamps.filter((l) => l[0] === side).map((l) => [l[1], l[2] || 0]);
    const us = [...new Set([...steps(u0, u1, 22), ...L.flatMap(([l]) => [-24, -14, -7, 0, 7, 14, 24].map((d) => l + d))])].filter((u) => u >= u0 && u <= u1 && !(side === 's' && u > 62 && u < 232)).sort((a, b) => a - b); // (plain behind the stage curtain)
    const vs = [28, 40, 50, 58, 66, 74, 83, 91, 100, 110].map((v) => F + v);
    if (dir < 0) us.reverse();
    const warm = new THREE.Color();
    put(sheet(us, vs, (u, v) => { const [x, z] = wallPt[side](u, 0); return [x, v, z]; }, (c, u, v) => {
      const h = v - F; let k = 0;
      for (const [l, more] of L) { const d = u - l, up = h - 66 - more; k += Math.exp(-((d / (9 + 0.22 * Math.abs(up))) ** 2)) * Math.exp(-((up / (up > 0 ? 19 : 25)) ** 2)); }
      c.setScalar(0.98 - 0.3 * soft(70, 110, h)); warm.setRGB(2.35, 1.66, 0.95); c.lerp(warm, Math.min(1, k) * 0.85);
      if (side === 'n') { const q = Math.exp(-(((u + 50) / 62) ** 2) - (((h - 100) / 13) ** 2)); c.r += q * 1.5; c.g += q * 0.25; c.b += q * 0.8; } // (the neon sign's pink)
    }, (u, v) => [u / 23, v / 28]), m.wallpaper, 0, 0, 0, null, NC);
    // the panelling, its brass-capped rail, the gilt picture rail, the plaster cornice
    const w = u1 - u0, mid = (u0 + u1) / 2, [px, pz] = wallPt[side](mid, 0.4), ry = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[side];
    W._mesh(new THREE.PlaneGeometry(w, PH).rotateY(ry), m.panel, px, F + PH / 2, pz, { cast: false });
    const back = { n: 'z', s: 'Z', w: 'x', e: 'X' }[side], ends = { n: 'xX', s: '', w: 'zZ', e: 'zZ' }[side];
    const strip = (a, b, y0, y1, d, mat, col, r) => { const p = wallPt[side](a, 0), q = wallPt[side](b, d); rb(Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1]), F + y0, F + y1, mat, col, r, less(NC, back + ends)); };
    const runs = side === 's' ? [[-245, -221], [-159, -131], [-69, -41], [21, 57]] : side === 'e' || side === 'w' ? [[-178, 170]] : [[-245, 245]];
    for (const [a, b] of side === 's' ? [[-245, 59], [233, 245]] : side === 'n' ? [[-245, 245]] : [[-178, 170]]) { strip(a, b, 29.4, 31.4, 1, m.wood, W3, 0.4); strip(a, b, 31.4, 31.9, 0.7, m.brass, BR, 0.2); } // (not behind the stage curtain: it came through the folds)
    for (const [a, b] of runs) strip(a, b, 90.2, 92.4, 1, m.brass, (x, y, z, nx, ny, nz, c) => c.copy(ink(y > 0 ? BRL : BRD)), 0); // (one plain rail: from across the room two thin ones with round edges broke up into dots)
    strip(...(side === 'e' || side === 'w' ? [-178, 170] : [-245, 245]), 106, 110, 3, m.foodMatte, '#cda878', 1);
    strip(...(side === 'e' || side === 'w' ? [-178, 170] : [-245, 245]), 104.2, 106, 1.6, m.foodMatte, '#b08a5c', 0.6);
  }
  // the ceiling: painted coffers between the beams, warmer round each chandelier
  const CHAND = [[0, 0, 16], [-150, 10, 11], [150, -20, 11], [-60, 140, 9], [100, -140, 9]];
  {
    put(sheet(steps(-246, 246, 28), steps(-179, 171, 20), (x, z) => [x, TOP, z], (c, x, z) => {
      let k = 0; for (const [cx, cz, r] of CHAND) k += Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * 2.6) ** 2);
      c.setRGB(1.42 + 1.5 * k, 1.38 + 1.1 * k, 1.32 + 0.5 * k);
    }, (x, z) => [(x + 200) / 40, (z + 178) / 34.8]), (m.ceiling = std({ ...vc, map: cofferTex, roughness: 0.9 })), 0, 0, 0, null, NC);
    const beam = (x0, x1, z0, z1, y0, hide) => { // (sharp-edged: a round edge up there was a dotted dark line. Lit from below all over, or the low sun drew a white line along their sides.)
      const g = solidCol(chip(x1 - x0, F + 110 - y0, z1 - z0, 0, hide), (px, y, z, nx, ny, nz, c) => c.copy(ink(ny < -0.6 ? '#c08a5c' : '#8a5333'))), n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, -1, 0);
      put(g, m.wood, (x0 + x1) / 2, (y0 + F + 110) / 2, (z0 + z1) / 2, null, NC);
    };
    for (let x = -200; x <= 200; x += 80) beam(x - 2, x + 2, -178, 170, F + 104, 'YzZ');
    for (const z of [-108.4, -38.8, 30.8, 100.4]) beam(-245, 245, z - 1.5, z + 1.5, F + 105.5, 'YxX');
    for (const [x, z, r] of CHAND) { // plaster rosettes
      const R0 = r > 12 ? 18 : 14, P = 10, pet = (u) => Math.abs(Math.sin(u * Math.PI * P)); // ten carved petals inside a gilt ring, a scalloped edge
      put(sheet(steps(0, 1, P * 3), [0.02, 0.18, 0.44, 0.7, 0.78, 1], (u, v) => { const a = -u * TAU, k = pet(u), rr = R0 * (v === 0.7 ? 0.5 + 0.2 * k : v === 1 ? 0.95 + 0.05 * k : v); return [Math.cos(a) * rr, -(v < 0.1 ? 1.6 : v < 0.3 ? 0.5 : v < 0.6 ? 0.5 + 1.5 * k : v < 0.72 ? 0.35 : v < 0.8 ? 1.3 : 0.1), Math.sin(a) * rr]; },
        (c, u, v, j) => { const k = pet(u); if (j === 0) c.copy(ink('#e2ad4e')); else if (j === 3) c.copy(ink(v === 0.7 ? '#5a321c' : '#e2ad4e')); else if (j < 3) ramp(['#6d4026', '#d8a868', '#ffe9bf'], k * (v === 0.7 ? 0.75 : 1), c); else ramp(['#8a5a38', '#f0d6a6'], 0.3 + 0.4 * k, c); c.r *= 2.2; c.g *= 1.8; c.b *= 1.3; }), m.foodMatte, x, TOP - 0.1, z, null, NC);
    }
  }
  // skirting boards
  for (const [x0, x1, z0, z1] of [[-245, 245, 167, 170], [-245, -242, -178, 170], [242, 245, -178, 170]]) { rb(x0, x1, z0, z1, F, F + 4, m.wood, W2, 0.5, { cast: false }); }
  // tall windows onto the night street (south wall), with brass frames, a sill and drapes
  const winMat = new THREE.MeshBasicMaterial({ map: canvasTex(512, 768, nightWindow) });
  for (const x of [-190, -100, -10]) { // (over the booths; the stage curtain covers the east end)
    W._mesh(new THREE.PlaneGeometry(54, 70).rotateY(Math.PI), winMat, x, F + 72, 169.4, { cast: false, receive: false });
    rb(x - 29, x + 29, 168, 170, F + 35, F + 37, m.brass, BR, 0.4, less({ cast: false }, 'Z'));
    rb(x - 29, x + 29, 168, 170, F + 107, F + 109, m.brass, BR, 0.4, less({ cast: false }, 'Z'));
    for (const sx of [-1, 1]) rb(x + sx * 28 - 1, x + sx * 28 + 1, 168, 170, F + 36, F + 108, m.brass, BR, 0.4, less({ cast: false }, 'Z'));
    for (const dx of [-9, 9]) rb(x + dx - 0.6, x + dx + 0.6, 168.6, 169.6, F + 37, F + 107, m.wood, W2, 0.25, less(NC, 'Z'));
    for (const y of [60, 84]) rb(x - 27, x + 27, 168.7, 169.6, F + y - 0.6, F + y + 0.6, m.wood, W2, 0.25, less(NC, 'Z'));
    for (const s of [-1, 1]) { // drapes, drawn back and tied
      put(sheet(steps(1, 0, 18), [36, 57, 60, 75, 107], (u, h) => {
        const wd = 13 - 7.5 * Math.exp(-(((h - 59) / 9) ** 2)) - (h < 58 ? 1.5 : 0), px = 29.5 - u * wd;
        return [x + s * px, F + h, 167.3 + 0.85 * Math.cos(u * TAU * 4.5)];
      }, (c, u, h, j) => { if (j === 1) c.copy(ink('#dcae52')); else ramp(['#4c1018', '#9a2734', '#b8404a'], 0.5 - 0.5 * Math.cos(u * TAU * 4.5), c); }, (u, h) => [u * 0.8, h / 16]), m.cloth, 0, 0, 0, null, NC);
    }
    put(sheet(steps(1, 0, 40), [98, 99, 100.4, 109], (u, h) => { // the pelmet across the top
      const a = u * TAU * 3, y = h < 99 ? h - 3 * Math.abs(Math.sin(a / 2)) : h < 101 ? h - 3 * Math.abs(Math.sin(a / 2)) : h; return [x - 31 + 62 * u, F + y, 166.7 + 0.35 * Math.cos(u * TAU * 15)];
    }, (c, u, h, j) => { if (j < 2) c.set(j ? '#b98c3c' : '#e4bb62'); else ramp(['#5c141e', '#a52c38'], 0.5 - 0.5 * Math.cos(u * TAU * 15), c); }, (u, h) => [u * 4, h / 16]), m.cloth, 0, 0, 0, null, NC);
  }
  // wall lamps: a brass arm and a cream shade
  for (const [side, u, more = 0] of lamps) {
    const LAMP_Y = F + 66 + more;
    const [x, z] = wallPt[side](u, 2.6), [bx0, bz0] = wallPt[side](u, 0.3), arm = [new THREE.Vector3(bx0, LAMP_Y - 7, bz0), new THREE.Vector3((bx0 + x) / 2, LAMP_Y - 9, (bz0 + z) / 2), new THREE.Vector3(x, LAMP_Y - 6, z), new THREE.Vector3(x, LAMP_Y - 3, z)];
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arm), 5, 0.35, 4), m.brass, 0, 0, 0, BR, NC);
    const flat = side === 'n' || side === 's'; put(new THREE.SphereGeometry(1.7, 8, 5).scale(flat ? 1 : 0.35, 1.5, flat ? 0.35 : 1), m.brass, bx0, LAMP_Y - 7, bz0, BR, NC);
    put(spun([[2.6, -3.4, '#ffdca0', '#fff0cc'], [2.1, 0, '#fff0cc', '#ffd592'], [1.5, 3]], 14), m.glow, x, LAMP_Y, z, null, LIT);
    put(spun([[2.66, -3.7, BR], [2.6, -3.2]], 12), m.brass, x, LAMP_Y, z, null, NC); put(spun([[1.6, 2.8, BR], [1.2, 3.4], [0, 3.4]], 8), m.brass, x, LAMP_Y, z, null, NC);
    halo(x, LAMP_Y, z, 13, '#ffa848', 0.42);
  }
  // chandeliers: brass rings of glowing candles (out of reach, they only light the mood)
  for (const [x, z, r] of CHAND) {
    put(new THREE.CylinderGeometry(0.3, 0.3, 14, 6), m.brass, x, F + 103, z, BR, NC);
    put(turn([[0, 82, BR], [0.8, 82.7], [0.5, 83.7, BRL], [r * 0.21, 86.3, BR], [r * 0.25, 88.2], [0.9, 91.6, BRL], [1.3, 92.8, BR], [0, 97.4]].map((q) => [q[0], q[1] - 88, q[2]]), 14), m.brass, x, F + 88, z, null, NC);
    put(new THREE.TorusGeometry(r, 0.6, 4, 34).rotateX(Math.PI / 2), m.brass, x, F + 90, z, (a, b, c, nx, ny, nz, o) => o.copy(ink(ny > 0 ? BRL : BR)), NC);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), px = x + ca * r, pz = z + sa * r;
      if (i % 2 === 0) put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.9 / r, 91.9], [0.36, 95], [0.75, 91.5], [1, 90]].map(([k, y]) => new THREE.Vector3(ca * r * k, y, sa * r * k))), 6, 0.32, 4), m.brass, x, F, z, BR, NC);
      put(spun([[0.3, 90.2, '#a9782c', '#dcae52'], [1.45, 91.3, '#c8963e'], [0, 91.4]], 12), m.foodMatte, px, F, pz, null, NC); put(spun([[0.55, 91.3, '#fff0d2', '#ffd890'], [0.55, 93.6, '#ffd890'], [0, 93.6]], 7), m.foodMatte, px, F, pz, null, NC); // (0.94: a rounder dish, a plainer candle)
      flame(px, F + 93.4, pz, 0.85, 5); halo(px, F + 94.4, pz, 4.6, '#ffb050', 0.5);
    }
    halo(x, F + 92, z, r * 2.3, '#ff9c3c', 0.2);
  }
  // pictures in gilt frames, high on the walls
  const picture = (side, u, y, w, h, i) => {
    const [x, z] = wallPt[side](u, 0.62), ry = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[side], g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let k = 0; k < 4; k++) uv.setXY(k, (uv.getX(k) + (i % 4)) / 4, (uv.getY(k) + (i < 4 ? 1 : 0)) / 2);
    W._mesh(g.rotateY(ry), m.art, x, F + y, z, { cast: false });
    const flat = side === 'n' || side === 's', back = { n: 'z', s: 'Z', w: 'x', e: 'X' }[side], fr = (du, dy, a, b, d, col, r, hide = '') => { const [q, s] = wallPt[side](u + du, d / 2); put(chip(flat ? a : d, b, flat ? d : a, r, back + hide), m.brass, q, F + y + dy, s, col, NC); };
    for (const s of [-1, 1]) { fr(s * (w / 2 + 0.8), 0, 2, h + 3.6, 1.5, BR, 0.5, 'yY'); fr(0, s * (h / 2 + 0.8), w + 3.6, 2, 1.5, BR, 0.5); }
  };
  picture('w', -136, 66, 22, 24, 0); picture('w', 24, 66, 26, 26, 4); picture('w', 95, 66, 24, 28, 3); picture('w', 150, 66, 18, 20, 6);
  picture('e', -90, 80.6, 21, 16, 5); picture('e', -20, 80.6, 21, 16, 2); picture('e', 52, 80.6, 21, 16, 1); picture('e', 132, 66, 26, 28, 0);
  picture('n', 179, 66, 34, 32, 1);
  // the specials board (west wall)
  W._mesh(new THREE.PlaneGeometry(60, 45).rotateY(Math.PI / 2), std({ map: canvasTex(512, 384, chalkboard), roughness: 0.9 }), -244, F + 62, -60, { cast: false });
  for (const s of [-1, 1]) { rb(-245, -243.4, -60 + s * 30.6 - 1.4, -60 + s * 30.6 + 1.4, F + 38, F + 86, m.wood, W3, 0.5, less(NC, 'x')); rb(-245, -243.4, -91.5, -28.5, F + 62 + s * 23 - 1.4, F + 62 + s * 23 + 1.4, m.wood, W3, 0.5, less(NC, 'x')); }

  // ---------------------------------------------------------------- the bar (back wall, y 0)
  bx(-210, 110, -178, -148, F, -2.5, m.wood, (x, y, z, nx, ny, nz, c) => ramp([W2, '#6b3c22', '#8a5230'], (y + 17) / 34, c)); // (0.35) down to the wall (there was a hollow under the top)
  for (let x = -200; x < 110; x += 20) { // front panels, lit from under the counter's edge
    rb(x - 8, x + 8, -147.9, -147.4, F + 6, -8, m.wood, (px, y, z, nx, ny, nz, c) => { ramp(['#7a4627', '#93592f', '#c98544'], (y + 11) / 22, c); if (ny > 0.4) c.multiplyScalar(0.55); }, 0.24, less(PL, 'z'));
    rb(x - 5.6, x + 5.6, -147.6, -147.15, F + 9, -11, m.wood, (px, y, z, nx, ny, nz, c) => { ramp(['#8a5230', '#a96a3c', '#dd9a54'], (y + 8) / 16, c); if (Math.abs(nx) + Math.abs(ny) > 0.5 && nz < 0.9) c.multiplyScalar(ny < -0.3 ? 1.25 : 0.7); }, 0.22, less(PL, 'z'));
    rb(x + 9, x + 11, -148, -147.2, F, -3, m.wood, fade(['#4f2a17', '#7c4727', '#a96b3a'], 33), 0.3, less(PL, 'zyY'));
    rb(x + 8.7, x + 11.3, -148, -147, -5.4, -4.2, m.brass, BR, 0, less(PL, 'z')); rb(x + 8.7, x + 11.3, -148, -147, F, F + 2, m.brass, BRD, 0.3, less(PL, 'z'));
  }
  rb(-210, 110, -147.8, -147.2, -3.3, -2.6, m.glow, '#ffc676', 0.2, LIT); // the strip light under the edge
  rb(-212, 112, -178, -144, -2.5, 0, m.barTop, (x, y, z, nx, ny, nz, c) => { c.copy(ink(ny > 0.5 ? '#562c18' : '#8a4f2b')); }, 0.7);
  for (const [z0, z1] of [[-147, -146.6], [-146.3, -146.1]]) bx(-211, 111, z0, z1, -0.5, 0.025, m.brass, BRL, less(PL, 'y')); // an inlaid line along its edge
  rb(-212.1, 112.1, -144.4, -143.9, -1.7, -1.1, m.brass, BR, 0.2);
  addBox(-210, 110, -178, -147.4, F, -2.5, { surface: 'wood', counter: true }); // (0.35) the bar's front, then its top that overhangs it
  addBox(-212, 112, -178, -144, -2.5, 0, { surface: 'wood', counter: true });
  put(new THREE.CylinderGeometry(0.8, 0.8, 320, 8).rotateZ(Math.PI / 2), m.brass, -50, F + 5.8, -142.7, (x, y, z, nx, ny, nz, c) => c.copy(ink(ny > 0.3 ? BRL : BR))); // foot rail
  for (let x = -210; x <= 110; x += 40) { put(new THREE.CylinderGeometry(0.4, 0.4, 4.6, 6, 1, true).rotateX(Math.PI / 2), m.brass, x, F + 5.8, -145, BRD); put(new THREE.SphereGeometry(1.1, 8, 5), m.brass, x, F + 5.8, -142.7, BR); }
  // back shelves: a lit back wall, three shelves of bottles, the neon sign
  bx(-212, 112, -178, -175, 0, 52, m.wood, W1);
  addBox(-212, 112, -178, -175, 0, 52, { surface: 'wood' }); // (0.35) the back panel, the shelves and each bottle (it was one deep block)
  for (const y of [14, 30, 46]) addBox(-212, 112, -178, -171, y - 1, y, { surface: 'wood' });
  { // each bay glows from its shelf up, brighter between the uprights
    const us = steps(-208, 108, 32), lit = (u) => 0.72 + 0.28 * Math.cos((u + 50) * TAU / 39.5);
    for (const [y0, y1] of [[0.2, 13], [14, 29], [30, 45], [46, 49.6]]) put(sheet(us, [y0, y0 + (y1 - y0) * 0.22, y0 + (y1 - y0) * 0.55, y1], (u, v) => [u, v, -174.9], (c, u, v) => { ramp(['#ffbe62', '#e08f42', '#9c5226', '#5c2c16'], (v - y0) / (y1 - y0), c); c.multiplyScalar(lit(u)); }), m.glow, 0, 0, 0, null, LIT);
    for (let i = 0; i <= 8; i++) { const x = -208 + i * 39.5; rb(x - 1.1, x + 1.1, -175.2, -174.2, 0, 50, m.wood, W3, 0.35, less(PL, 'zyY')); rb(x - 1.5, x + 1.5, -175.2, -174, 48.4, 49.8, m.brass, BR, 0.3, less(PL, 'z')); }
    rb(-212, 112, -176, -174, 49.8, 52, m.wood, W1, 0.6); rb(-212, 112, -175, -173.8, 50.4, 51, m.brass, BR, 0.2, less(PL, 'zxX'));
  }
  for (const y of [14, 30, 46]) { bx(-212, 112, -178, -171, y - 1, y, m.wood, (x, py, z, nx, ny, nz, c) => c.copy(ink(ny > 0.5 ? '#a86a3a' : W1)), { hide: 'z' }); rb(-212, 112, -171.1, -170.8, y - 0.8, y - 0.2, m.brass, BR, 0.14, less(PL, 'zxX')); }
  // bottles: [glass, its lit tone, label, cap], in four shapes
  const bottleCols = [['#1f6a3c', '#58c06a', '#efe3c4', '#c8962e'], ['#8a4312', '#f0a03a', '#f3e6cc', '#2f2a2c'], ['#5fa6bd', '#b8e6ee', '#24506e', '#d9d9dd'], ['#7a1428', '#d8405a', '#f0e2c0', '#dcae52'], ['#c98216', '#ffcf5a', '#8a2330', '#8a2330'], ['#26497e', '#5f97dc', '#f3e6cc', '#dcae52']];
  const bottle = (h, k, [g, lit, lab, cap]) => {
    const u = (t) => h * t, A = [
      [[1.9, 0, lit, g], [2, u(0.24), lab], [2, u(0.6), lit, g], [1.7, u(0.84), g], [0.8, u(1), g], [0.7, h + 2.6, cap], [0.86, h + 4.5], [0, h + 4.6]],
      [[1.95, 0, lit, g], [2, u(0.3), lab], [2, u(0.72), lit, g], [1.9, u(0.92), g], [0.8, h + 0.4, g], [0.75, h + 1.8, cap], [1.15, h + 1.9], [1.1, h + 4.5], [0, h + 4.6]],
      [[1.35, 0, lit, g], [2, u(0.32), g, lit], [1.75, u(0.62), lit, g], [1, u(0.84), '#dcae52'], [0.9, u(0.88), g], [0.62, h + 2.4, cap], [1.05, h + 3.4], [0, h + 4.6]],
      [[2, 0, lit, g], [1.85, u(0.24), lab], [1.7, u(0.56), g, lit], [1.35, u(0.85), lit, g], [0.7, h, g], [0.62, h + 2.4, cap], [0.82, h + 2.4], [0, h + 4.6]],
    ];
    return turn(A[k], 6, { from: -TAU / 12, arc: TAU * 2 / 3 }); // (0.94) two thirds of the way round: its back is to the lit wall
  };
  for (const y of [14, 30, 46]) {
    for (let x = -200; x < 100; x += 9 + (Math.abs(Math.sin(x * 7.1 + y)) * 6 | 0)) {
      const h = 8 + Math.abs(Math.sin(x * 3.3 + y)) * 5, c = bottleCols[Math.abs(Math.round(x * 0.37 + y)) % bottleCols.length], z = -173.5;
      put(bottle(h, Math.abs(Math.round(x * 1.7 + y * 3)) % 4, c), m.gloss, x, y, z, null, PL);
      addCyl(x, z, 2, y, y + h, { surface: 'glass' });
      addCyl(x, z, 1.1, y + h, y + h + 4.6, { surface: 'glass' });
    }
  }
  const sign = W._mesh(new THREE.PlaneGeometry(120, 19), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 160, neon), transparent: true, depthWrite: false }), -50, 64, -175.5, { cast: false, receive: false, dyn: true });
  sign.renderOrder = 2;
  for (let i = 0; i < 5; i++) halo(-98 + i * 24, 64, -175, 20, '#ff3f98', 0.2);
  // on the bar: beer taps, an ice bucket (water on top: Wet), a bowl of limes, cocktail glasses, the till
  rb(-126, -114, -162, -154, 0, 18, m.chrome, (x, y, z, nx, ny, nz, c) => ramp(['#c9c2bb', STL], (y + 9) / 18, c), 0.8);
  for (const sx of [-126, -114]) rb(sx - 0.14, sx + 0.14, -160.6, -155.4, 4.6, 12, m.chrome, (x, y, z, nx, ny, nz, c) => { c.copy(ink('#b4aca4')); if (Math.abs(ny) + Math.abs(nz) > 0.5) c.multiplyScalar(ny < -0.5 ? 1.5 : 0.6); }, 0.13, PL);
  for (const y of [2.6, 13]) rb(-126.15, -113.85, -162.1, -153.85, y, y + 0.8, m.brass, BR, 0.3);
  put(turn([[2.9, 0, BRD], [2.95, 0.2, BR], [2.7, 0.36, BRL], [2.4, 0.36, BR], [2.35, 0.2, '#a02c3a', '#7a1a28'], [0, 0.26]], 24).rotateX(Math.PI / 2), m.ceramic, -120, 8.2, -154.05, null, PL); put(chip(1.7, 1.7, 0.2, 0.1).rotateZ(Math.PI / 4), m.brass, -120, 8.2, -153.76, BRL, PL); // the house badge
  for (const [dx, c, d] of [[-4, '#d62a1e', '#7d1016'], [0, '#f2c21c', '#b8720e'], [4, '#2f6fb0', '#17345f']]) {
    put(new THREE.CylinderGeometry(0.5, 0.5, 6, 10).rotateX(0.3), m.chrome, -120 + dx, 15, -152.5, STL);
    put(spun([[0, -2.6, d], [0.6, -2.5, BR], [0.75, -2], [0.55, -1.8, d, c], [1, 0.6, c], [1.05, 1.6], [0.75, 2.4], [0, 2.7]], 12), m.gloss, -120 + dx, 21, -153, null);
  }
  bx(-128, -112, -153.5, -147, 0, 0.12, m.steel, '#8f8c8c', { hide: 'y' }); for (let x = -127; x < -112; x += 1.5) bx(x, x + 0.5, -153.2, -147.3, 0.1, 0.2, m.steel, ST, less(PL, 'y')); // the drip tray
  addBox(-126, -114, -162, -154, 0, 18, { surface: 'steel' });
  put(turn([[6, 0, ST], [6.15, 0.8, BR, BRL], [6.32, 1.5, BR], [6.2, 1.65, '#b9b4b0', STL], [6.58, 6.6, BRL, BR], [6.8, 7.3, STL], [6.95, 9.2, BRL], [7.5, 10], [6.7, 10.3, '#9a9592'], [6.2, 8.6]], 32, { wob: (a, y) => 1 + (y > 1.64 && y < 6.5 ? 0.012 * Math.cos(a * 16) : 0), tint: (c, a, y) => { if (y > 1.64 && y < 6.61) c.multiplyScalar(0.86 + 0.2 * Math.cos(a * 16)); } }), m.chrome, -40, 0, -158);
  for (const s of [-1, 1]) put(new THREE.TorusGeometry(1.7, 0.32, 5, 12), m.brass, -40 + s * 6.9, 6.6, -158, BR);
  const ice = [];
  for (const [dx, dz, a] of [[-2, -2, 0.3], [2.5, 1, 1.1], [-1, 3, 2]]) {
    ice.push(moved(chip(3, 3, 3, 0.5).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a, a * 0.7, 0.3))), dx, 10.4, dz));
    addCyl(-40 + dx, -158 + dz, 2.2, 8.5, 12.5, { surface: 'ice' }); // (0.52) the ice sticking up out of the bucket is solid
  }
  W._mesh(fuse(ice), phys({ color: '#d9f1fb', roughness: 0.05, transparent: true, opacity: 0.9, clearcoat: 1 }), -40, 0, -158);
  W._water(-40, 10.05, -158, 6, 6);
  addCyl(-40, -158, 7, 0, 10, { surface: 'steel' });
  { // (0.35) a red bowl with a cream inside (its top showed the bar top through it)
    const at = (a, k = 8) => [k * Math.sin(a), 5.5 - k * Math.cos(a)], B = [0.82, 1, 1.19, 1.38, 1.57].map((a) => at(a)); B[0].push('#8c1f30', '#c7384a'); B[1].push('#c7384a');
    put(turn([...B, [8.1, 5.66, '#f6efe2'], [7.7, 5.7], ...[1.5, 1.2, 0.9].map((a) => at(a, 7.6)), [0, 0.9]], 36), m.gloss, -80, 0, -160);
  }
  whole(() => {
  for (const [dx, dz] of [[-2.5, -1], [2, 1.5], [0, -3], [3, -2.5], [-2, 3]]) { // limes, a nub at each end
    const g = new THREE.SphereGeometry(2.6, 12, 8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1.12 + 0.12 * soft(2.1, 2.6, Math.abs(p.getX(i)))));
    g.computeVertexNormals();
    put(g.rotateY(dx * 1.7 + dz), m.food, -80 + dx, 6.2, -160 + dz, (x, y, z, nx, ny, nz, c) => { ramp(['#2f7a1e', '#58ab2c', '#93d04a'], 0.5 + y / 5.2, c); c.multiplyScalar(0.95 + 0.05 * Math.sin(x * 9) * Math.sin(z * 8 + y * 7)); });
    }
  });
  W._roundCols(-80, -160, 0, 5.5, 3, (y) => Math.sqrt(Math.max(0, 64 - (5.5 - y) ** 2)), fruit);
  addCyl(-80, -160, 5, 5.5, 8, fruit); // the limes
  // (0.94) a drink fills its glass right out to the wall, so its own colour shows; the glass is what's above it
  const PALE = '#c3dbe6';
  for (const [x, z] of [[-172, -156], [-160, -151], [16, -154]]) { // martini glasses with an olive
    put(spun([[2.4, 0.04, '#e4f2f8', PALE], [0.36, 1.1]], 20), m.gloss, x, 0, z, null, SH); put(spun([[0.36, 1.05, PALE], [0.34, 6.6]], 6), m.gloss, x, 0, z, null, SH); put(spun([[0.3, 6.5, '#a9b45a', '#dbe08a'], [3.3, 11.1, '#eef0b0'], [0, 11.1]], 22), m.gloss, x, 0, z, null, SH); // (0.35) the drink
    put(spun([[3.3, 11.1], [4, 12]], 22), m.glass, x, 0, z, null, NC);
    put(new THREE.TorusGeometry(4, 0.13, 3, 22).rotateX(Math.PI / 2), m.ceramic, x, 12, z, '#e4f0f6');
    put(turn([[0, -0.95, '#5a7a1e', '#8aa83a'], [0.7, -0.62], [0.95, 0], [0.7, 0.62, '#9ab83f', '#d6283a'], [0.3, 0.92, '#e0392e'], [0, 1]], 10).rotateZ(0.9), m.gloss, x + 1.4, 11.3, z, null);
    put(new THREE.CylinderGeometry(0.1, 0.1, 6, 5).rotateZ(0.9), m.brass, x + 1.6, 11.9, z, BRL);
    // (0.35) solid where the glass is: its foot, its stem, its cone up to the drink, then its rim
    addCyl(x, z, 2.4, 0, 0.4, { surface: 'glass' });
    addCyl(x, z, 0.5, 0.4, 7, { surface: 'glass' });
    W._roundCols(x, z, 7, 11.1, 3, (y) => (4 * (y - 7)) / 5, { surface: 'glass' });
    W._ring(x, z, 4, 0.5, 11.1, 12, 10, { surface: 'glass' });
  }
  rb(60, 80, -166, -152, 0, 12, m.food, (x, y, z, nx, ny, nz, c) => ramp(['#5a1a22', '#8a2a34'], (y + 6) / 12, c), 0.6);
  for (const sx of [60, 80]) { // panels let into its sides, a brass stud in each corner
    rb(sx - 0.15, sx + 0.15, -164.4, -153.6, 3, 10.6, m.food, (x, y, z, nx, ny, nz, c) => { ramp(['#742029', '#b23a44'], (y + 4) / 8, c); if (Math.abs(ny) + Math.abs(nz) > 0.5) c.multiplyScalar(ny > 0.5 ? 1.35 : 0.6); }, 0.14, PL);
    for (const y of [4, 9.6]) for (const z of [-163.4, -154.6]) put(new THREE.SphereGeometry(0.34, 8, 6), m.brass, sx + Math.sign(sx - 70) * 0.12, y, z, BRL, PL);
  }
  rb(59.9, 80.1, -166.1, -151.9, 0.8, 1.6, m.brass, BR, 0.2); rb(62, 78, -152.2, -151.8, 2.4, 5.6, m.brass, BRD, 0.18); put(new THREE.SphereGeometry(0.55, 10, 8), m.brass, 70, 4, -151.8, BRL);
  for (let i = 0; i < 12; i++) rb(63 + (i % 6) * 2.4, 64.7 + (i % 6) * 2.4, -157 + Math.floor(i / 6) * 2.4, -155.3 + Math.floor(i / 6) * 2.4, 11.8, 12.3, m.ceramic, i % 6 > 4 ? '#5aa04a' : '#eadfca', 0.2, less(PL, 'y')); // its keys
  rb(61, 79, -167, -160, 12, 18, m.food, '#6a2029', 0.7);
  bx(62.4, 77.6, -160.05, -159.9, 13, 17.2, m.glow, '#1c4a34', LIT); for (const [a, b, y] of [[63.4, 70, 15.9], [63.4, 72, 14.9], [70.5, 76.6, 13.7]]) bx(a, b, -159.95, -159.8, y, y + 0.55, m.glow, '#7df0a4', LIT);
  addBox(60, 80, -166, -152, 0, 12, { surface: 'steel' }); // (0.35) the till, then its screen at the back
  addBox(61, 79, -167, -160, 12, 18, { surface: 'steel' });
  rb(-200, -190, -164, -156, 0, 8, m.chrome, STL, 0.5); // the napkin holder
  for (let i = 0; i < 5; i++) bx(-199, -191, -162.8 + i * 1.2, -161.8 + i * 1.2, 7, 9.5 - 0.25 * Math.abs(i - 2), m.cloth, i % 2 ? '#e2d9ca' : IVORY);
  addBox(-200, -190, -164, -156, 0, 9.5, { surface: 'steel' });
  W._honey(-5, 0, -158, 3);
  // bar stools (seats at y -12: too tall to jump onto, fine to drop onto from the bar)
  for (let x = -195; x <= 75; x += 30) whole(() => {
    put(once('stool', () => turn([[0, -14.7, '#6b3c22'], [6.3, -14.3, '#5a1420', '#9c2b38'], [6.45, -12.9, '#9c2b38', '#b33a46'], [5.7, -12.12, '#ac3440', '#8e2732'], [0, -12.05]], 20, { tint: (c, a, y) => { if (y > -13.7) c.multiplyScalar(0.9 + 0.1 * Math.cos(a * 10)); } })), m.food, x, 0, -128, null);
    put(spun([[5, -15, STL], [6.6, -14.75], [6.4, -14.2]], 20), m.chrome, x, 0, -128, null);
    put(spun([[5.4, F, ST, STL], [5.2, F + 0.7, STL], [2, F + 1.8], [1.2, F + 3.2]], 18), m.chrome, x, 0, -128, null); // (0.94: its foot, then its post, each as round as it needs)
    put(spun([[1.2, F + 3, ST, STL], [1.1, F + 9, BR], [1.5, F + 9.5], [1.5, F + 10.5], [1.1, F + 11, ST, STL], [1.1, -17.5, STL], [2.6, -14.9]], 8), m.chrome, x, 0, -128, null);
    put(new THREE.TorusGeometry(4.5, 0.4, 4, 16).rotateX(Math.PI / 2), m.chrome, x, F + 10, -128, STL);
    for (const r of [0, Math.PI / 2]) put(new THREE.CylinderGeometry(0.26, 0.26, 8.8, 5, 1, true).rotateX(Math.PI / 2).rotateY(r), m.chrome, x, F + 10, -128, ST);
    addCyl(x, -128, 6.5, -14.5, -12, { surface: 'wood' });
    addCyl(x, -128, 1.1, F, -14.5, { surface: 'steel' });
    addCyl(x, -128, 5.4, F, F + 1.2, { surface: 'steel' });
  });

  // ---------------------------------------------------------------- the buffet (the middle, y 0)
  // (0.94) a long linen skirt in deep folds, a scalloped cloth over it, hems woven in wine and gold
  const FOLD = ['#a98c88', '#d2c2b6', IVORY];
  {
    const P = around(70.05, 30.35, 1.2), n = 52, amp = (h) => 0.1 + 0.4 * soft(-2, -30, h), wave = (s) => { const a = s * TAU * n; return Math.cos(a) * 0.8 + 0.2 * Math.cos(a * 2 + 1.3 * Math.sin(s * TAU * 5)); };
    put(sheet(steps(0, 1, n * 4), [F + 0.04, F + 1.4, F + 2, F + 14, -4], (s, y) => { const [x, z, a, b] = P(s), d = wave(s) * amp(y); return [x + a * d, y, z + b * d]; },
      (c, s, y, j) => { ramp(FOLD, 0.5 + 0.5 * wave(s), c); const k = 0.66 + 0.34 * (0.5 + 0.5 * wave(s)); if (j === 0) c.copy(ink('#8a2330')).multiplyScalar(k); if (j === 1) c.copy(ink('#c99a48')).multiplyScalar(k); }, (s, y) => [(s * P.L) / 16, y / 16]), m.linen, 0, 0, 0, null);
    const Q = around(71, 31, 1), ns = 40, scal = (s) => { const t = (((s * ns) % 1) + 1) % 1; return Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)); };
    put(sheet([...Array.from({ length: ns }, (_, i) => [0, 0.05, 0.2, 0.5, 0.8, 0.95].map((t) => (i + t) / ns)).flat(), 1], [0, 0.13, 0.86, 0.94, 1].reverse(), (s, v) => {
      const [x, z, a, b] = Q(s), k = scal(s), drop = v < 0.14 ? 0 : (v - 0.13) / 0.87, lip = [[0, -0.5, 0], [0.13, -0.12, -0.14]][v === 0 ? 0 : 1];
      if (v < 0.14) return [x + a * lip[1], lip[2], z + b * lip[1]];
      const d = -0.02 - 0.12 * drop + 0.14 * k * drop; return [x + a * d, -0.45 - drop * (4.6 + 3 * k), z + b * d];
    }, (c, s, v, j) => { // j counts from the hem up
      const k = scal(s); if (j === 0) c.copy(ink('#b98838')).lerp(ink('#eac46e'), k); else if (j === 1) c.copy(ink('#74192a')).lerp(ink('#a22f3e'), k); else { ramp(['#b59a92', '#ddd0c3', IVORY], 0.25 + 0.9 * k, c); c.lerp(ink(IVORY), 1 - soft(0.1, 0.5, v)); }
    }, (s, v) => [(s * Q.L) / 16, -v * 0.5]), m.linen, 0, 0, 0, null);
    for (let i = 0; i < ns; i++) { const [x, z, a, b] = Q(i / ns); put(spun([[0, -1.7, '#b07a2c', '#f0cb78'], [0.42, -1.45], [0.32, -0.4, '#f0cb78'], [0, 0.2]], 5), m.foodMatte, x - a * 0.05, -5.3, z - b * 0.05, null, PL); } // a tassel at each point
    put(rings([[70.52, 30.52, IVORY], [68.6, 28.6, '#c79c55'], [68.25, 28.25, '#8a2330'], [67.35, 27.35, '#c79c55'], [67, 27, IVORY], [66, 26, '#d8cdbd'], [65.7, 25.7, IVORY]], 0), m.cloth, 0, 0, 0, null);
    bx(-70.6, 70.6, -30.6, 30.6, -1.5, -0.12, m.cloth, IVORY, { hide: 'Y' });
    const R1 = new THREE.PlaneGeometry(132, 12).rotateX(-Math.PI / 2), uv = R1.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) * 5.5);
    W._mesh(R1, m.runner, 0, 0.05, 0);
    { // its fringe: flat threads
      const T = []; for (const s of [-1, 1]) for (let i = 0; i < 44; i++) { const e = 1 + 0.22 * Math.sin(i * 2.3); T.push(moved(solidCol(new THREE.PlaneGeometry(e, 0.18).rotateX(-Math.PI / 2), ['#ecd6a0', '#d3a656', '#c08f45'][i % 3]), s * (66 + e / 2), 0.07, -5.9 + i * 0.272)); }
      put(fuse(T), m.foodMatte, 0, 0, 0, null, PL);
    }
  }
  addBox(-70.3, 70.3, -30.6, 30.6, F, -1.5, { surface: 'wood', counter: true }); // (0.35) the skirt, then the top that overhangs it
  addBox(-71, 71, -31, 31, -1.5, 0, { surface: 'wood', counter: true });
  for (const x of [-45, -18, 9]) { whole(() => { // chafing dishes: domes on stands
    put(spun([[7.4, 0, '#fff0cc', '#ffe2a0'], [7.55, 1.1, STL, ST], [7.95, 1.55, BRL, BR], [7.4, 2.05]], 32), m.chrome, x, 0, -14, null);
    const dome = [[7.62, 2, STL], [7.4, 2.5, '#b9b4b2', STL]]; for (let i = 1; i <= 6; i++) { const a = (i / 6) * Math.PI / 2 * 0.985; dome.push([7.4 * Math.cos(a), 2.4 + 5.6 * Math.sin(a), i === 2 ? BR : i === 3 ? STL : null]); } dome.push([0, 8.02]);
    put(spun(dome, 32), m.chrome, x, 0, -14, null);
    put(spun([[1.5, 7.8, BRD, BR], [0.6, 8.35], [0.55, 8.8, BRL], [1.1, 9.3], [1.1, 9.85], [0.7, 10.35], [0, 10.5]], 12), m.brass, x, 0, -14, null); });
    addCyl(x, -14, 7.8, 0, 2, { surface: 'steel' }); // (0.35) the pan, then the dome
    W._roundCols(x, -14, 2, 8, 4, (y) => 7.5 * Math.sqrt(Math.max(0, 1 - ((y - 2) / 6) ** 2)), { surface: 'steel' });
  }
  const berry = (x, y, z, s, a = 0) => { // a strawberry: seeds painted in, a leafy cap
    const g = turn([[0, -1.5, '#b00f1c', '#d8202a'], [1.05, -0.6, '#d8202a', '#ee3a34'], [1.32, 0.15], [1.2, 0.8, '#ee3a34', '#f6785a'], [0.7, 1.15], [0, 1.25]], 14, { tint: (c, t, h) => { if (Math.abs(h) < 1.2 && (Math.round(t / TAU * 14) + (Math.abs(h - 0.15) < 0.3 ? 1 : 0)) % 2 === 0) c.lerp(ink('#ffd27a'), 0.35); } });
    put(g.scale(s, s, s), m.gloss, x, y, z, null);
    const L = []; for (let k = 0; k < 6; k++) L.push(sheet([0, 0.5, 1], [0, 0.5, 1], (u, v) => [(u - 0.5) * 0.7 * Math.sin(Math.PI * Math.min(1, v * 0.75 + 0.25)), 1.3 + 0.3 * Math.sin(v * 2.4) - 0.5 * v * v, -v * 1.35], (c, u, v) => ramp(['#7cc043', '#2f7d33'], v, c)).rotateY(k * TAU / 6 + a));
    put(fuse(L).scale(s, s, s), m.leafy, x, y, z, null);
  };
  m.wine = std({ ...vc, roughness: 0.5 }); // spilled: dull enough to stay red from low down
  m.leafy = wet({ roughness: 0.6, ...two }, { glow: 0.4, rim: 0.3 });
  { // the wedding cake: three tiers to climb, strawberries on top
    const cx = 42, cz = 6;
    let y = 0, tier = 0;
    for (const [r, h] of [[13, 8], [9.5, 7], [6, 6]]) {
      // sponge covered in cream icing, a ribbon round its foot
      put(turn([[r, 0, '#d9607a', '#e8839a'], [r, h * 0.2, '#ebe0d4', '#f1eae1'], [r, h - 0.4, '#f1eae1'], [r - 0.5, h], [0, h]], 44, { tint: (c, a, q) => { if (q > h * 0.19 && q < h - 0.3 && c.g > 0.5) c.lerp(ink('#efb3ba'), 0.3 * (0.5 + 0.5 * Math.cos(a * 22))); } }), m.foodMatte, cx, y, cz, null);
      // pink icing running over the edge, in drips of different lengths
      const nd = Math.round(r * 1.35), len = (i) => 0.9 + (h * 0.4) * Math.abs(Math.sin(i * 2.4 + tier * 1.7));
      put(sheet([...Array.from({ length: nd }, (_, i) => [0.12, 0.14, 0.22, 0.35, 0.5, 0.65, 0.78, 0.86, 0.88].map((t) => (i + t) / nd)).flat(), 1 + 0.12 / nd], [0, 0.2, 0.86, 0.95, 1], (u, v) => {
        const a = -u * TAU, i = Math.floor(u * nd - 1e-6), t = u * nd - i, k = Math.sqrt(Math.max(0, 1 - ((t - 0.5) / 0.38) ** 2)), drop = 1 + len(((i % nd) + nd) % nd) * k; // (round-ended runs)
        if (v > 0.9) { const rr = r - (v - 0.95) * 20 * 0.9 - 0.4; return [Math.cos(a) * rr, h + 0.1 - (v > 0.99 ? 0.08 : 0), Math.sin(a) * rr]; }
        const f = 1 - v / 0.86, out = v === 0 ? 0.02 : 0.24 + 0.12 * k; return [Math.cos(a) * (r + (v > 0.8 ? 0.12 : out)), h - 0.12 - f * drop, Math.sin(a) * (r + (v > 0.8 ? 0.12 : out))];
      }, (c, u, v) => ramp(['#d2557a', '#f08aa6', '#f7a9bd'], v, c), (u, v) => [u, v]), m.gloss, cx, y, cz, null);
      { // piped shells (0.94: only what shows of them) round the foot of each tier
        const ns = Math.round(r * TAU / 2.8), k = (u) => 0.45 + 0.24 * Math.abs(Math.sin(u * Math.PI * ns)) ** 0.7;
        put(sheet(steps(0, 1, ns * 3), [-1, -0.35, 0.35, 1], (u, v) => { const a = -u * TAU, q = r + k(u) * Math.cos(v * 1.6); return [Math.cos(a) * q, k(u) * Math.sin(v * 1.6), Math.sin(a) * q]; }, (c, u, v) => ramp(['#cdb0a2', '#f1e8dc'], 0.2 + 0.4 * (v + 1) + 1.2 * (k(u) - 0.45), c)), m.foodMatte, cx, y + 0.42, cz, null, PL);
      }
      for (let i = 0; i < Math.round(r * 0.5); i++) { const a = (i + 0.5) / Math.round(r * 0.5) * TAU; put(new THREE.SphereGeometry(0.46, 9, 6), m.gloss, cx + Math.cos(a) * (r + 0.02), y + 2.2, cz + Math.sin(a) * (r + 0.02), i % 2 ? '#e8b84e' : '#e8839a', PL); } // sugar pearls
      addCyl(cx, cz, r, y, y + h, { surface: 'bread' });
      y += h; tier++;
    }
    [[-2, -1], [2, 1.5], [0.5, -2.5]].forEach(([dx, dz], i) => berry(cx + dx, y + 1.5, cz + dz, 1.15, i));
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; put(turn([[0.62, 0, '#ead9c8', '#f7eee2'], [0.5, 0.35], [0.22, 0.7], [0, 0.95]], 7, { wob: (t) => 1 + 0.12 * Math.cos(t * 4) }), m.foodMatte, cx + Math.cos(a) * 4.9, y, cz + Math.sin(a) * 4.9, null, PL); } // rosettes of cream
  }
  { // the punch bowl: wade in to get Wet
    const px = -48, pz = 14;
    put(turn([[7, 0, '#c3dbe6'], [7.15, 0.3, '#7c0f28', '#b8203e'], [7.75, 0.95, '#b8203e', '#dc4058'], [8.6, 1.75, '#dc4058', '#f07a86'], [9.4, 2.5]], 40, { tint: (c, a, y) => { if (y > 0.2) c.lerp(ink('#ffc4cb'), 0.42 * Math.max(0, Math.cos(a * 10 + (y > 0.9 && y < 1.2 ? Math.PI : 0)))); } }), m.gloss, px, 0, pz, null); // (0.94) cut glass, full to the brim: it shows the punch's own colour
    const punch = W._mesh(turn([[1, 0, '#e8788a', '#c42c48'], [0.95, 0, '#c42c48', '#a8183a'], [0.72, 0, '#a8183a', '#7c0c28'], [0, 0]], 40), new THREE.MeshPhysicalMaterial({ ...vc, roughness: 0.14, clearcoatRoughness: 0.12, transparent: true, opacity: 0.94, clearcoat: 1, depthWrite: false }), px, 2.45, pz, { cast: false, dyn: true }); // paler where it is shallow
    punch.scale.set(9.2, 1, 9.2);
    // (0.94) the bowl's own inside, so the cloth never shows through the punch: clear glass above it, deep red below
    put(spun([[9.45, 2.62, '#f3dfe2', '#ffd3d8'], [9.2, 2.46, '#e8566c', '#b8203e'], [8.4, 1.5, '#b8203e', '#7c0f28'], [6.6, 0.35, '#7c0f28', '#6a0c22'], [0, 0.3]], 40), m.gloss, px, 0, pz, null, PL);
    W.waters.push({ x: px, y: 2.4, z: pz, rx: 8.6, rz: 8.6 });
    for (const [dx, dz] of [[-3, 2], [4, -1], [1, 4]]) { // lemon slices: rind, pith, eight segments
      put(turn([[1.42, 0, '#e8a512', '#f7c524'], [1.45, 0.42, '#f8efc0'], [1.2, 0.5, '#ffd84a', '#ffe67e'], [0.2, 0.5, '#f8efc0'], [0, 0.5]], 24, { tint: (c, a, y) => { if (y > 0.45 && Math.round(a / TAU * 24) % 3 === 0) c.lerp(ink('#fbf3cc'), 0.75); } }), m.food, px + dx, 2.35, pz + dz, null, PL);
    }
    W._mesh(new THREE.TorusGeometry(9.4, 0.4, 5, 40).rotateX(Math.PI / 2), m.rim, px, 2.6, pz).userData.noShade = true; // (its soft shadow would lie across the punch)
    W._roundCols(px, pz, 0, 2.4, 2, (y) => 7 + (2.4 * y) / 2.6, { surface: 'glass' }); // (0.35) it widens to the rim
  }
  { // the cheese board (0.35: it was a roast): a big wheel of cheese, and a warming plate that heats up like a burner
    rb(4, 20, 10, 22, 0, 1, m.wood, (x, y, z, nx, ny, nz, c) => c.copy(ink(ny > 0.5 ? '#b57a45' : '#8a5530')), 0.3);
    addBox(4, 20, 10, 22, 0, 1, { surface: 'wood' });
    put(turn([[5.8, 0, '#b8741c', '#e0a032'], [6, 1, '#e0a032', '#efb845'], [6, 4.2, '#efb845', '#f6c658'], [5.45, 5, '#ffd767', '#ffdf80'], [0, 5]], 40, { tint: (c, a, y) => { if (y > 0.5 && y < 4.8) c.multiplyScalar(0.97 + 0.03 * Math.sin(a * 9 + y)); } }), m.food, 12, 1, 16, null);
    const hole = (r) => turn([[r, 0, '#d2952c', '#b8781c'], [r * 0.7, 0.01, '#b8781c', '#c98a26'], [0, 0.012]], 10, { tint: (c, a) => c.multiplyScalar(1 + 0.22 * Math.sin(a)) }); // a dimple: dark under its upper lip, lit below
    for (const [dx, dz, r] of [[-2, 1, 0.9], [1.5, -2, 0.7], [2.2, 2, 0.5], [-1.2, -3.2, 0.6], [-3.9, -0.8, 0.45], [0.4, 3.9, 0.7], [4.1, -0.6, 0.6]]) put(hole(r), m.food, 12 + dx, 6.02, 16 + dz, null, PL); // holes
    for (const [a, y, r] of [[0.4, 3.4, 0.8], [1.1, 4.6, 0.5], [1.7, 3, 0.65], [2.6, 4.2, 0.8], [3.3, 3.1, 0.5], [4.1, 4, 0.7], [5, 3.2, 0.8], [5.7, 4.5, 0.5]]) put(hole(r).rotateX(Math.PI / 2).rotateY(Math.PI / 2 - a), m.food, 12 + Math.cos(a) * 6.03, y, 16 + Math.sin(a) * 6.03, null, PL);
    W._roundCols(12, 16, 1, 6, 1, () => 5.8, { surface: 'cheese' });
    withSeed(LAYOUT.burner1, () => W._burner(-14, 0, 18, 5.5, true));
  }
  // a china plate: a gold line round the rim and a band of colour
  const plate = (r, h, band, n = 32) => spun([[r * 0.88, 0, '#ffe3b6', '#fff0d6'], [r * 0.985, h * 0.82, BR, BRL], [r * 0.955, h, band], [r * 0.85, h * 0.9, '#d6cec1', '#f0eae0'], [0, h * 0.66]], n); // (0.94) rounder, for half the triangles
  { // a fruit platter, a bread basket and a stack of plates
    put(plate(7.5, 0.6, '#2f5a4a', 36), m.ceramic, -60, 0, -14, null);
    const F9 = [['#9c1020', '#d8261f', '#f0563a'], ['#4e8f24', '#86bd3a', '#c0e06a'], ['#c85a10', '#f28a1e', '#ffb04a'], ['#3d1550', '#6b2a86', '#a35cc0']];
    whole(() => { for (let i = 0; i < 9; i++) {
      const a = i * 2.39, r = 1.5 + (i % 3) * 1.8, k = i % 4, g = new THREE.SphereGeometry(1.4, 11, 7), p = g.attributes.position;
      for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j), q = Math.hypot(x, z); if (k < 2) p.setXYZ(j, x * (1 + 0.05 * y), y - 0.42 * Math.exp(-((q / 0.45) ** 2)) * Math.sign(y) * (y > 0 ? 1 : 0.5), z * (1 + 0.05 * y)); }
      g.computeVertexNormals();
      put(g, k === 2 ? m.food : m.gloss, -60 + Math.cos(a) * r, 1.6, -14 + Math.sin(a) * r, (x, y, z, nx, ny, nz, c) => { ramp(F9[k], 0.5 + y / 2.8, c); if (k === 0) c.lerp(ink('#f7c04a'), 0.4 * soft(0.75, 0, Math.hypot(x, z)) * (y > 0 ? 1 : 0)); if (k === 2) c.multiplyScalar(0.95 + 0.06 * Math.sin(x * 17) * Math.sin(y * 19 + z * 13)); });
      if (k < 2) put(new THREE.CylinderGeometry(0.09, 0.12, 0.9, 5).rotateZ(0.25), m.foodMatte, -60 + Math.cos(a) * r, 2.95, -14 + Math.sin(a) * r, '#5a3a1e');
    } });
    addCyl(-60, -14, 7.2, 0, 0.6, fruit); // (0.35) the platter, then each fruit on it
    for (let i = 0; i < 9; i++) { const a = i * 2.39, r = 1.5 + (i % 3) * 1.8; addCyl(-60 + Math.cos(a) * r, -14 + Math.sin(a) * r, 1.3, 0.6, 3, fruit); }
    // the basket: willow woven over and under (0.35: its inside shows now)
    const N = 28, bar = (u, v) => ((Math.floor(u * N + 0.01) + Math.floor(v * 5 + 0.01)) % 2 ? 1 : 0);
    m.basket = std({ ...vc, ...two, roughness: 0.75 });
    { const P = [], cells = []; for (let j = 0; j < 5; j++) for (let i = 0; i < N; i++) { const o = bar(i / N, j / 5) ? 0.11 : -0.04, r0 = 5 + j / 5 + o, a0 = -(i / N) * TAU, a1 = -((i + 1) / N) * TAU, am = (a0 + a1) / 2, y0 = (j / 5) * 3.4, y1 = y0 + 3.4 / 5;
      cells.push(sheet([a0, am, a1], [y0, y1], (a, y) => { const e = a === am ? 0.16 : -0.08, rr = r0 + e; return [Math.cos(a) * rr, y, Math.sin(a) * rr]; }, (c, a, y) => ramp(['#7a4a22', '#c08a48', '#e0b06a'], (o > 0 ? 0.55 : 0.2) + (a === am ? 0.3 : 0), c))); }
      put(fuse(cells), m.basket, 30, 0, -18, null); }
    put(spun([[5.25, 0, '#c08a48'], [5.35, 0.3, '#8a5628'], [4.9, 0.4], [5.75, 3.3]], 24), m.basket, 30, 0, -18, null); // its foot, and the lining behind the weave
    put(turn([[5.7, 3.2, '#8a5628', '#d8a55e'], [6.35, 3.4, '#d8a55e'], [6, 3.8, '#a86f36'], [5.7, 3.5]], 32, { tint: (c, a) => { if (Math.round(a / TAU * 32) % 2) c.multiplyScalar(0.72); } }), m.basket, 30, 0, -18, null, PL);
    put(turn([[5.75, 3, '#c7a58e', '#e2cdb8'], [5.2, 2.6, '#e2cdb8', IVORY], [3.6, 2.9], [0, 3.2]], 24, { wob: (a, y) => 1 - 0.05 * Math.abs(Math.sin(a * 4)) * (y > 2.8 ? 0.4 : 1), tint: (c, a, y) => c.multiplyScalar(0.8 + 0.2 * Math.abs(Math.sin(a * 4 + y * 0.6))) }), m.cloth, 30, 0, -18, null, PL); // lined with a napkin, right up under the rolls
    const slash = (h, a) => Math.max(0, Math.cos(h * 2.2 + 1.1 * Math.sin(a))) ** 3;
    whole(() => { for (const a of [0.3, -0.4, 1.2]) { // rolls with a scored, floury crust
      const g = new THREE.CapsuleGeometry(1.3, 9, 3, 10, 14), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const h = p.getY(i), s = 1 - 0.12 * slash(h, Math.atan2(p.getZ(i), p.getX(i))); p.setXYZ(i, p.getX(i) * s, h, p.getZ(i) * s); }
      g.computeVertexNormals(); solidCol(g, (x, y, z, nx, ny, nz, c) => { ramp(['#a8601f', '#d98f38', '#efb961'], 0.5 + x / 2.6, c); c.lerp(ink('#fbe6bd'), 0.85 * slash(y, Math.atan2(z, x))); if (Math.abs(y) > 4.6) c.lerp(ink('#8a4a1a'), 0.35); });
      put(g.rotateZ(Math.PI / 2 - 0.4).rotateY(a), m.foodMatte, 30, 4.5, -18, null);
    } });
    addCyl(30, -18, 5.6, 0, 3.5, { surface: 'bread' }); // (0.35) the basket, then the rolls in it
    addCyl(30, -18, 3.4, 3.5, 5.8, { surface: 'bread' });
    { // a stack of plates: only their edges show, and the whole of the top one
      const P = []; for (let i = 0; i < 6; i++) { const y = i * 0.88, r = 7 - (i % 2) * 0.15; P.push([r * 0.92, y, '#e6dccd', '#fbf4e8'], [r * 0.985, y + 0.62, BR, i % 2 ? '#2f5a4a' : WINE]); if (i < 5) P.push([r * 0.975, y + 0.84, '#cfc7ba']); }
      put(turn([...P, [6.8, 5.26, '#efe9df'], [6.4, 5.24, '#2f5a4a'], [5.8, 5.2, '#d9d2c6', '#efe9df'], [0, 5.06]], 30), m.ceramic, 62, 0, 16, null);
    }
    addCyl(62, 16, 7, 0, 5.3, { surface: 'ceramic' });
  }
  W._honey(58, 0, -18, 3.2);

  // ---------------------------------------------------------------- the open kitchen pass (east wall, y 0)
  bx(198, 240, -112, 72, F, -1, m.food, (x, y, z, nx, ny, nz, c) => ramp(['#8f8377', '#d8cebf', '#e9e2d6'], (y + 17) / 34, c), { hide: 'yYX' }); // (0.94) cream enamel round the blue doors (it was one big grey face)
  for (let z = -100; z < 70; z += 24) { // enamelled cupboard doors with long brass handles
    rb(197.4, 198, z - 10, z + 10, F + 4, -6, m.food, (x, y, pz, nx, ny, nz, c) => { ramp(['#1b3a48', '#2a5767', '#3a7180'], (y + 13) / 26, c); if (Math.abs(nz) + Math.abs(ny) > 0.6) c.multiplyScalar(0.7); }, 0.28, { hide: 'X' });
    rb(197.2, 197.6, z - 7.6, z + 7.6, F + 6.6, -13, m.food, (x, y, pz, nx, ny, nz, c) => { ramp(['#214656', '#31606f'], (y + 8) / 16, c); if (Math.abs(nz) + Math.abs(ny) > 0.5) c.multiplyScalar(ny < -0.3 ? 1.4 : 0.6); }, 0.18, less(PL, 'X'));
    rb(196.8, 197.3, z - 7, z + 7, -10.2, -9, m.brass, BRL, 0.24, less(PL, 'X')); for (const d of [-6, 6]) rb(197, 197.6, z + d - 0.5, z + d + 0.5, -10, -9.2, m.brass, BR, 0, less(PL, 'X'));
  }
  rb(197, 241, -113, 73, -1, 0, m.steel, ST, 0.4, { hide: 'Y' });
  { // (0.94) its top: pale enamel that catches each heat lamp's light, a raised lip, a long chopping board down the front
    const zs = [-112.6, ...steps(-108, 68, 22), 72.6], hot = (x, z) => { let k = 0; for (let q = -100; q <= 60; q += 32) k += Math.exp(-(((x - 219) / 12) ** 2 + ((z - q) / 9) ** 2)); return Math.min(1, k); };
    put(sheet([197.4, 203.4, 208, 213.5, 219, 225, 231, 240.6], zs.reverse(), (x, z) => [x, 0, z], (c, x, z) => c.copy(ink('#a9b0b4')).lerp(ink('#f7d3a4'), 0.85 * hot(x, z))), m.food, 0, 0, 0, null);
    const P = []; for (let i = 0; i < 9; i++) P.push(moved(solidCol(chip(4.6, 0.14, 19.9, 0.05, 'y'), ['#b98350', '#c48f5b', '#ae7846', '#bf8a56'][(i * 3) % 4]), 200.8, 0, -100 + i * 20)); // (9 boards, end to end)
    put(fuse(P), m.boards, 0, 0, 0, null, PL);
    for (const [a, b] of [[198.1, 198.35], [203.25, 203.5]]) rb(a, b, -110, 70, -0.05, 0.1, m.brass, BRL, 0, less(PL, 'y'));
  }
  addBox(198, 240, -112, 72, F, -1, { surface: 'steel', counter: true }); // (0.35) the counter, then its top that overhangs it
  addBox(197, 241, -113, 73, -1, 0, { surface: 'steel', counter: true });
  { // a tiled wall behind it
    const g = new THREE.PlaneGeometry(184, 36.2).rotateY(-Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 11.5, uv.getY(i) * 3.5); // (down behind the counter: it stands a little off the wall)
    W._mesh(g, std({ map: canvasTex(256, 192, backsplash, { repeat: [1, 1] }), roughness: 0.25 }), 244.3, 12.9, -20);
    rb(243.6, 244.8, -112, 72, 31, 32.2, m.steel, ST, 0.3);
  }
  rb(205, 236, -93, -47, 0, 0.6, m.steel, (x, y, z, nx, ny, nz, c) => c.copy(ink(ny > 0.5 ? '#514a4e' : '#8f8a8c')), 0.25); // the flat-top griddle
  rb(204.4, 205, -93.2, -46.8, 0, 0.5, m.brass, BR, 0.2);
  addBox(205, 236, -93, -47, 0, 0.6, { surface: 'steel' });
  withSeed(LAYOUT.burner2, () => W._burner(220, 0.6, -82, 6.5, true));
  withSeed(LAYOUT.burner3, () => W._burner(220, 0.6, -58, 6.5, false));
  rb(210, 234, 8, 32, 0, 14, m.steel, (x, y, z, nx, ny, nz, c) => ramp(['#8f8c8e', '#c6c5c7', STL], (y + 7) / 14, c), 0.8); // the deep fryer
  rb(209.7, 210.1, 11, 29, 2, 8.6, m.steel, '#a9a6a8', 0.18); for (const [z, c] of [[14, '#c8323a'], [18, '#2b2a2e'], [22, '#2b2a2e']]) put(turn([[0.95, 0, c], [0.95, 0.35], [0.7, 0.6], [0, 0.6]], 14).rotateZ(Math.PI / 2), m.food, 210, 11, z, null); put(new THREE.SphereGeometry(0.45, 8, 6), m.glow, 209.9, 11, 26, '#ff7a3a', LIT);
  for (const z of [8, 32]) for (let i = 0; i < 5; i++) rb(214, 230, z - 0.16, z + 0.16, 3 + i * 1.7, 3.8 + i * 1.7, m.steel, '#7f7c80', 0.14, PL); // cooling slots
  put(sheet(steps(211, 233, 7), steps(31, 9, 7), (x, z) => [x, 14.05, z], (c, x, z) => { ramp(['#b8690e', '#e09a26', '#ffcf5c'], 0.5 + 0.35 * Math.sin(x * 1.9 + z * 0.7) * Math.sin(z * 1.6 - x * 0.4), c); if (x < 212 || x > 232 || z < 10 || z > 30) c.copy(ink('#a3620f')); }), m.gloss, 0, 0, 0, null); // hot oil
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 1.5 + (i % 5) * 1.7; put(chip(0.8, 0.3, 4.6, 0.12, 'y').rotateY(i * 1.3), m.foodMatte, 222 + Math.cos(a) * r, 14.12, 20 + Math.sin(a) * r, (x, y, z, nx, ny, nz, c) => ramp(['#d8922e', '#ffd36a'], Math.abs(z) > 2 ? 0 : 0.8, c), PL); } // chips floating in it
  addBox(210, 234, 8, 32, 0, 14, { surface: 'steel' });
  for (const [x, z, kind] of [[214, -30, 0], [227, -14, 1], [214, 0, 2]]) { // plates waiting under the heat lamps
    put(plate(6.5, 0.6, kind === 1 ? '#2f5a4a' : WINE, 36), m.ceramic, x, 0, z, null);
    if (kind === 0) whole(() => { // spaghetti: strands wound into a nest
      put(turn([[3.5, 0, '#a86a16'], [3.3, 0.9, '#b87a1c'], [2, 1.7, '#c98c26'], [0, 2.1]], 20, { wob: (a, y) => 1 + 0.05 * Math.sin(a * 7 + y * 4) }), m.food, x, 0.5, z, null);
      for (let i = 0; i < 9; i++) { const c = [], r = 4 - i * 0.4, y0 = 0.8 + 1.95 * (i / 8) ** 0.75; for (let k = 0; k <= 10; k++) { const a = i * 1.9 + k * 0.62; c.push(new THREE.Vector3(Math.cos(a) * r * (1 + 0.07 * Math.sin(k * 2 + i)), y0 + 0.28 * Math.sin(k * 1.7 + i), Math.sin(a) * r)); } put(closedTube(c, 0.42, 14, 5, 0.12), m.food, x, 0, z, ['#f7d264', '#edbe48', '#ffe084'][i % 3]); }
      for (const [dx, dz] of [[-1, 1], [1.5, -0.5], [0, -1.6]]) put(new THREE.SphereGeometry(1, 12, 8), m.gloss, x + dx, 3, z + dz, (a, b, c, nx, ny, nz, o) => ramp(['#a00f1a', '#e0271c', '#ff6a3e'], 0.5 + b / 2, o)); // cherry tomatoes (0.35: they were meatballs)
      put(sheet([0, 0.5, 1], steps(0, 1, 4), (u, v) => [(u - 0.5) * 1.8 * Math.sin(Math.PI * (0.1 + 0.9 * v)), 0.35 * Math.sin(v * 3) + 0.25 * Math.abs(u - 0.5), 1.4 - v * 2.8], (c, u, v) => ramp(['#63b53c', '#2f8a34'], u === 0.5 ? 0 : 0.8, c)), m.leafy, x + 0.8, 3.7, z + 0.4, null); // a basil leaf
    });
    if (kind === 1) whole(() => { // a stack of pancakes with butter and syrup (0.35: it was a steak)
      for (let i = 0; i < 4; i++) put(spun([[4, -0.38, '#a55a1a', '#f0cd84'], [4.25, 0, '#f0cd84', '#d9983e'], [4, 0.35, '#b8691f', '#c67a2a'], ...(i > 2 ? [[0, 0.35]] : [])], 24), m.foodMatte, x + 0.12 * Math.sin(i * 4), 0.95 + i * 0.72, z + 0.12 * Math.cos(i * 5), null);
      const nd = 8; put(sheet(steps(0, 1, nd * 5), [0, 0.6, 1, 1.4], (u, v) => { // syrup, running down the side
        const a = -u * TAU, i = Math.floor(u * nd - 1e-6), t = u * nd - i, k = Math.sqrt(Math.max(0, 1 - ((t - 0.5) / 0.4) ** 2)) * (0.3 + 1.6 * Math.abs(Math.sin((((i % nd) + nd) % nd) * 2.7))), r = v > 1.2 ? 0.01 : v === 1 ? 3.7 : v < 0.05 ? 3.9 : 4.1 + 0.2 * Math.min(1, k);
        return [Math.cos(a) * r, v >= 1 ? 3.56 : 3.3 - (0.6 - v) / 0.6 * (0.1 + k), Math.sin(a) * r];
      }, (c, u, v) => ramp(['#7a3208', '#a8520f', '#c97018'], v / 1.4, c)), m.gloss, x, 0, z, null);
      put(chip(1.7, 0.75, 1.7, 0.2), m.food, x, 3.95, z, (a, b, c, nx, ny, nz, o) => o.copy(ink(ny > 0.5 ? '#ffe89a' : '#f2cc5c'))); // butter
    });
    if (kind === 2) whole(() => { // a salad: a bed of ruffled lettuce, tomatoes, cucumber, a few rings of red onion
      const leaf = (r, n, up, k) => sheet(steps(0, 1, n * 5), [1, 0.62, 0.02], (u, v) => { const t = -u * TAU, w = v * v * Math.sin(t * n + k), q = r * v * (1 + 0.07 * Math.cos(t * n + k) + 0.06 * Math.sin(t * 3 + k)); return [Math.cos(t) * q, up * v * v + 0.34 * w, Math.sin(t) * q]; }, (c, u, v) => { ramp(['#f4f7c6', '#cfe88a', '#8fcf4a', '#58ad38'], v, c); c.multiplyScalar(0.92 + 0.12 * Math.sin(-u * TAU * n + k)); });
      put(leaf(4.9, 11, 0.5, 0), m.leafy, x, 0.75, z, null); put(leaf(3.9, 9, 1.1, 2), m.leafy, x, 1.05, z, null); put(leaf(2.5, 7, 1.2, 4), m.leafy, x + 0.2, 1.55, z - 0.2, null);
      for (const [dx, y, dz] of [[1.9, 1.9, 0.7], [-1.5, 1.95, 1.3], [-0.3, 2.5, -1.5]]) put(new THREE.SphereGeometry(1.05, 12, 8), m.gloss, x + dx, y, z + dz, (px, py, pz, nx, ny, nz, o) => ramp(['#a00f1a', '#e0271c', '#ff6a3e'], 0.5 + py / 2.1, o));
      const cuke = once('cucumber', () => turn([[0.98, -0.14, '#2f7a34', '#3f9040'], [1.02, 0.12, '#d9efb0'], [0.55, 0.15, '#eef8d0', '#cfe8a0'], [0, 0.15]], 16)); // slices, tipped this way and that
      for (const [dx, y, dz, q, e] of [[0.4, 2.35, 1.9, 0.6, 0.1], [2.2, 1.95, -1.5, 0.3, -0.5], [-2.5, 1.9, -0.6, 0.1, 0.55], [-1.5, 2, -2.3, -0.4, 0.3], [0.7, 2.8, 0.1, 0.2, -0.2]]) put(cuke.clone().rotateX(q).rotateZ(e), m.foodMatte, x + dx, y, z + dz, null);
      for (const [dx, y, dz, q] of [[-0.7, 2.75, 0.5, 0.35], [1.4, 2.5, -0.6, -0.3]]) put(new THREE.TorusGeometry(0.85, 0.12, 4, 16).rotateX(Math.PI / 2 + q), m.gloss, x + dx, y, z + dz, '#b04a86');
    });
    addCyl(x, z, 6.2, 0, 0.6, fruit); // (0.35) the plate, then the food on it
    addCyl(x, z, kind === 1 ? 4.2 : 3.6, 0.6, kind === 1 ? 4.5 : kind === 2 ? 3.1 : 3.6, fruit);
  }
  rb(203, 239, -110, 70, 30, 32, m.steel, (x, y, z, nx, ny, nz, c) => c.copy(ink(ny < -0.5 ? '#c9a088' : ST)), 0.5); // the heat-lamp rail
  { // their glow on the rail's underside, painted (a halo there was cut off by the rail)
    const zs = [...new Set([-109.4, 69.4, ...[-100, -68, -36, -4, 28, 60].flatMap((z) => [-16, -9, -4, 0, 4, 9].map((d) => z + d))])].filter((z) => z >= -109.4 && z <= 69.4).sort((a, b) => a - b), hot = new THREE.Color(2.6, 0.95, 0.34);
    put(sheet([203.6, 211, 216, 220, 224, 229, 238.4], zs, (x, z) => [x, 29.97, z], (c, x, z) => {
      let k = 0; for (let q = -100; q <= 60; q += 32) k += Math.exp(-(((x - 220) ** 2 + (z - q) ** 2) / 52)); c.copy(ink('#5e4a40')).lerp(hot, Math.min(1, k * 0.9)); }), m.foodMatte, 0, 0, 0, null, NC);
  }
  addBox(203, 239, -110, 70, 30, 32, { surface: 'steel' }); // (0.52) solid, and its lamps
  for (let z = -100; z <= 60; z += 32) {
    addCyl(220, z, 3, 25.6, 30, { surface: 'steel' });
    put(spun([[3.05, 25.6, '#e08a58', '#c8683a'], [2.6, 27.4], [1.4, 28.8, '#9c4a26'], [0.9, 30]], 18), m.brass, 220, 0, z, null);
    put(spun([[0, 25.5, '#ffe9b0', '#ffb45a'], [1.7, 25.6, '#ffa045', '#c8481a'], [3.02, 25.6]], 18), m.glow, 220, 0, z, null, LIT); // the hot element, facing down
    halo(220, 25.4, z, 4.2, '#ff7a34', 0.7);
  }
  for (let i = 0; i < 7; i++) { const z = -88 + i * 21 + 3 * Math.sin(i * 5); bx(202.7, 202.85, z - 1.6, z + 1.6, 25.4 + (i % 3) * 0.6, 30.6, m.foodMatte, (x, y, pz, nx, ny, nz, c) => c.set(y > 1.6 ? '#c8323a' : i % 3 === 1 ? '#f0dc9a' : '#ece3d2'), PL); } // order slips on the rail

  // ---------------------------------------------------------------- round tables (y -6) with chairs
  const LEATHER = ['#5a1419', '#902428', '#aa3839'];
  const chair = (x, z, back) => { // (its legs are pieces of their own, so each stands in its own soft shadow)
    const hw = back === 'n' || back === 's' ? 7.5 : 6.5; for (const lx of [-hw, hw]) for (const lz of [hw - 14, 14 - hw]) put(spun([[0.66, 0, BRD], [0.78, 1.8, W2, W1], [0.98, 6, W1], [0.72, 12.8, W3], [1.15, 15.6]], 6), m.wood, x + lx, F, z + lz, null);
    whole(() => { // (velvet, so the moonlight doesn't turn it purple) back: the side the backrest is on ('n', 's', 'e' or 'w')
    const seatTop = F + 17.5, ns = back === 'n' || back === 's';
    const hx = ns ? 9 : 8, hz = ns ? 8 : 9;
    rb(x - hx, x + hx, z - hz, z + hz, seatTop - 2, seatTop, m.wood, fade([W2, W1], 2), 0.4, { hide: 'Y' });
    rb(x - hx + 0.5, x + hx - 0.5, z - hz + 0.5, z + hz - 0.5, seatTop - 0.4, seatTop + 0.8, m.foodMatte, (px, y, pz, nx, ny, nz, c) => ramp(LEATHER, ny > 0.5 ? 0.75 : 0.2 + 0.5 * (y + 0.6), c), 0.55, { hide: 'y' });
    addBox(x - hx, x + hx, z - hz, z + hz, seatTop - 2, seatTop + 0.8, { surface: 'wood' });
    for (const [lx, lz] of [[-hx + 1.5, -hz + 1.5], [hx - 1.5, -hz + 1.5], [-hx + 1.5, hz - 1.5], [hx - 1.5, hz - 1.5]]) {
      addCyl(x + lx, z + lz, 1, F, seatTop - 2, { surface: 'wood' });
    }
    const bx0 = back === 'e' ? x + hx - 2 : back === 'w' ? x - hx : x - hx, bx1 = back === 'e' ? x + hx : back === 'w' ? x - hx + 2 : x + hx;
    const bz0 = back === 's' ? z + hz - 2 : back === 'n' ? z - hz : z - hz, bz1 = back === 's' ? z + hz : back === 'n' ? z - hz + 2 : z + hz;
    { // the back: two posts, a curved crest rail, a padded panel between them
      const bar = (a, b, y0, y1, t, mat, col, r, hide) => { const g = block(b - a, y1 - y0, t, r, hide); if (!ns) g.rotateY(Math.PI / 2); put(g, mat, (bx0 + bx1) / 2 + (ns ? (a + b) / 2 : 0), seatTop + (y0 + y1) / 2, (bz0 + bz1) / 2 + (ns ? 0 : -(a + b) / 2), col); };
      for (const s of [-1, 1]) bar(s * 8 - 1, s * 8 + 1, 0, 17, 2, m.wood, fade([W2, W1, W3], 18), 0.5, 'yY');
      bar(-7.2, 7.2, 0, 16.6, 1.5, m.foodMatte, (px, y, pz, nx, ny, nz, c) => { ramp(LEATHER, 0.35 + 0.35 * (y / 8), c); if (Math.abs(nz) < 0.8) c.multiplyScalar(0.8); }, 0, 'xXyY');
      const crest = chip(18, 3.6, 2, 0.6), p = crest.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) - 1.5 * (p.getX(i) / 9) ** 2); crest.computeVertexNormals();
      if (!ns) crest.rotateY(Math.PI / 2); put(crest, m.wood, (bx0 + bx1) / 2, seatTop + 18.2, (bz0 + bz1) / 2, (px, y, pz, nx, ny, nz, c) => ramp([W1, W3], 0.5 + y / 3, c));
      bar(-7, 7, 15.9, 16.3, 1.7, m.brass, BR, 0, 'xX');
    }
    addBox(bx0, bx1, bz0, bz1, seatTop, seatTop + 20, { surface: 'wood' });
    });
  };
  // knives and forks, lying on the cloth. Stations along one: [z, left, right, top]; its edges roll down to the cloth.
  const along = (st, col, vs = [-1, -0.5, 0.5, 1]) => sheet(st.map((q, i) => i).reverse(), vs, (i, v) => { const [z, l, r, t] = st[i]; return [v < 0 ? v * l : v * r, Math.abs(v) === 1 ? -0.09 : v ? t : t + 0.05, z]; }, col);
  const EDGE = ['#8b8f9a', '#f4f5f7'], shine = (c, i, v, j) => { if (j !== 1) ramp(EDGE, Math.abs(v) === 1 ? 0 : 0.75, c); else ramp(['#c3c6cd', '#ffffff'], v < 0 ? 0.45 : 1, c); };
  const HANDLE = [[4.95, 0.06, 0.06, 0], [4.6, 0.48, 0.48, 0.2], [3.2, 0.45, 0.45, 0.22], [0.5, 0.25, 0.25, 0.2]];
  const cutlery = (x, z, a, knife) => { // flat on the cloth beside a plate
    const g = once(`cutlery ${knife} ${a}`, () => fuse([
      along(HANDLE, shine), along([[0.52, 0.36, 0.36, 0.24], [0.1, 0.36, 0.36, 0.24]], (c, i, v) => ramp([BR, '#ffe6a0'], v < 0 ? 0.4 : 1, c)),
      ...(knife ? [along([[0.4, 0.25, 0.25, 0.16], [-0.2, 0.3, 0.3, 0.13], [-0.5, 0.6, 0.3, 0.12], [-3.6, 0.6, 0.36, 0.11], [-4.85, -0.1, 0.26, 0]], (c, i, v, j) => { if (j === 0) ramp(['#ffffff', '#dfe2e8'], v === -1 ? 0 : 1, c); else shine(c, i, v, j); })]
        : [along([[0.4, 0.25, 0.25, 0.18], [-0.3, 0.24, 0.24, 0.18], [-1.3, 0.78, 0.78, 0.12], [-2.3, 0.8, 0.8, 0]], shine),
          ...[-0.64, -0.21, 0.21, 0.64].map((d) => moved(along([[-1.9, 0.15, 0.15, 0.1], [-3.4, 0.14, 0.14, 0.18], [-4.8, 0.04, 0.04, -0.02]], shine, [-1, 0, 1]), d, 0, 0))]),
    ]).rotateY(a));
    put(g, m.chrome, x, -5.9, z, null, PL);
  };
  const roundTable = (x, z) => {
    const top = -6, r = 22;
    // the cloth: a warm pool under the candle, a hem, then its drop in soft folds
    put(once('table cloth', () => sheet(steps(0, 1, 48), [r + 0.55, 21.2, 20.8, 19.7, 9, 0.001], (u, q) => { const a = -u * TAU; return [Math.cos(a) * q, 0, Math.sin(a) * q]; }, (c, u, q, j) => {
      c.copy(ink(IVORY)); if (j === 1) c.copy(ink('#c79c55')); if (j === 2) c.copy(ink(WINE)); if (j > 3) c.lerp(ink('#ffd9a0'), 0.45 * soft(9, 1, q));
    }, (u, q, p) => [p[0] / 16, p[2] / 16])), m.cloth, x, top, z, null);
    const n = 18, wave = (u) => Math.cos(u * TAU * n + 1.1 * Math.sin(u * TAU * 3)), len = (u) => 7.6 + 1.1 * Math.cos(u * TAU * 4) + 0.35 * wave(u);
    put(once('table drop', () => sheet(steps(0, 1, n * 4), [1, 0.92, 0.84, 0, -1], (u, v) => { const a = -u * TAU, q = v < 0 ? r + 0.5 : r + 0.8 + v * (0.7 + 0.55 * wave(u)); return [Math.cos(a) * q, v < 0 ? 0 : -0.4 - v * len(u), Math.sin(a) * q]; }, (c, u, v, j) => {
      const k = 0.5 + 0.5 * wave(u); if (j === 0) ramp(['#9c6e2c', '#e4bb62'], k, c); else if (j === 1) ramp(['#5c1420', '#9c2c3a'], k, c); else { ramp(FOLD, k, c); c.lerp(ink(IVORY), 1 - soft(0, 0.5, v)); }
    }, (u, v) => [(u * TAU * r) / 16, -v * 0.5])), m.linen, x, top, z, null);
    { // a square runner laid across, with a woven border
      const g = rings([[14.2, 14.2, '#c79c55'], [13.8, 13.8, '#6d1a28'], [12.4, 12.4, '#d3a656'], [12.1, 12.1, '#31493f'], [11.2, 11.2, '#c79c55'], [10.9, 10.9, '#8a2632']], 0).rotateY(Math.PI / 4);
      put(g, m.cloth, x, top + 0.04, z, null);
    }
    put(turn([[r + 0.6, -1.6, '#8a5a38'], [0, -1.6]].reverse(), 32), m.wood, x, top, z, (px, y, pz, nx, ny, nz, c) => c.copy(ink('#8a5a38'))); // the table under it
    put(spun([[10.9, 0, W2, W1], [10.4, 1, W3], [5, 1.8, W1], [3.6, 3, W3], [2.5, 6, W2, W1], [3.4, 14, W1], [2.7, 19.8, BR, BRL], [3.2, 20.8, W1], [2.7, 22, W1, W2], [6, 28.2]], 18), m.wood, x, F, z, null);
    addCyl(x, z, r + 0.8, top - 2.5, top, { surface: 'wood' });
    addCyl(x, z, 3.5, F, top - 2.5, { surface: 'wood' });
    addCyl(x, z, 10.5, F, F + 1.5, { surface: 'wood' });
    for (const [dx, dz] of [[13, 0], [-13, 0], [0, 13], [0, -13]]) { // place settings
      put(plate(6, 0.5, '#2f5a4a'), m.ceramic, x + dx, top, z + dz, null);
      const a = Math.atan2(dx, dz), c = Math.cos(a), s = Math.sin(a); // (away from the middle: s, c)
      for (const d of [-1, 1]) cutlery(x + dx * 1.163 + c * d * 7.2, z + dz * 1.163 - s * d * 7.2, a, d > 0); // (clear of the glasses' feet)
      addCyl(x + dx, z + dz, 6, top, top + 0.5, { surface: 'ceramic' });
    }
    for (const [dx, dz] of [[8, 8], [-8, -8]]) { // wine glasses
      put(spun([[1.8, 0.04, '#e4f2f8', PALE], [0.32, 1.1]], 16), m.gloss, x + dx, top, z + dz, null, SH); put(spun([[0.32, 1.05, PALE], [0.3, 5.4]], 6), m.gloss, x + dx, top, z + dz, null, SH);
      put(spun([[0.3, 5.3, '#d5e6ee', '#4a0716'], [1.5, 6.1, '#4a0716', '#8a1230'], [2.3, 7.4, '#8a1230', '#ae2240'], [2.6, 9.35, '#8e1530', '#a81e3c'], [0, 9.4]], 18), m.gloss, x + dx, top, z + dz, null, SH);
      put(spun([[2.61, 9.3], [2.5, 11]], 20), m.glass, x + dx, top, z + dz, null, NC);
      put(new THREE.TorusGeometry(2.5, 0.13, 3, 20).rotateX(Math.PI / 2), m.ceramic, x + dx, top + 11, z + dz, '#e4f0f6');
      // (0.35) solid where the glass is: foot, stem, the bowl up to the wine, then its rim
      addCyl(x + dx, z + dz, 1.8, top, top + 0.3, { surface: 'glass' });
      addCyl(x + dx, z + dz, 0.45, top + 0.3, top + 6, { surface: 'glass' });
      addCyl(x + dx, z + dz, 2.2, top + 6, top + 9.4, { surface: 'glass' });
      W._ring(x + dx, z + dz, 2.6, 0.45, top + 9.4, top + 11, 8, { surface: 'glass' });
    }
    // the candle: wax run down its sides, lit through near the flame, on a brass dish
    put(once('candle', () => {
      const L = [turn([[1.3, 0.3, '#cdb08a', '#f0d098'], [1.27, 3.6, '#f0d098', '#ffb95a'], [1.29, 5.2, '#ffc266', '#ffdc98'], [1.4, 5.75, '#ffe6b0'], [1.2, 6, '#ffe2a0', '#ffb84e'], [0, 5.55]], 18, { wob: (a, y) => 1 + (y > 5.2 ? 0.035 * Math.sin(a * 3 + 1) + 0.025 * Math.sin(a * 5) : 0) })];
      for (const [a, low, w] of [[0.2, 3.1, 1.1], [1.1, 4.4, 0.95], [1.9, 2, 1.2], [3.1, 2.7, 1.1], [4.3, 1.4, 1.15], [5.4, 3.8, 1]]) // each run a drip that ends in a round bead
        L.push([turn([[0, low - 0.34, '#fff3da'], [0.22, low - 0.24], [0.29, low + 0.04, '#fff0d0', '#ffe4b4'], [0.16, low + 0.7, '#ffe4b4'], [0.1, 5.88]].map(([q, y, ...c]) => [q * w, y, ...c]), 6), Math.cos(a) * 1.29, 0, Math.sin(a) * 1.29]);
      return fuse(L);
    }), m.foodMatte, x, top, z, null, SH);
    put(once('candle dish', () => turn([[2.55, 0.03, '#a8701f', '#f3c75e'], [3, 0.55, '#ffe7a4', '#f0c05a'], [2.72, 0.6, '#c98c30', '#a86c20'], [1.7, 0.3, '#a8701f', '#f6cd68'], [1.74, 1.24, '#ffe7a4', '#f0c05a'], [1.3, 1.26]], 30)), m.gloss, x, top, z, null); // a polished dish
    put(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 4, 1, true), m.foodMatte, x, top + 5.9, z, '#3a2a22');
    flame(x, top + 6.05, z, 1.05, 10); halo(x, top + 7, z, 6.5, '#ffb050', 0.55);
    addCyl(x, z, 1.6, top, top + 6, { surface: 'ceramic' });
    chair(x + 31, z, 'e'); chair(x - 31, z, 'w'); chair(x, z + 31, 's'); chair(x, z - 31, 'n');
  };
  roundTable(-165, -45); roundTable(-165, 55); roundTable(130, -60); roundTable(130, 40);
  W._honey(139, -6, 31, 3);

  // ---------------------------------------------------------------- booths (south wall)
  const booth = (x0, x1) => {
    const z0 = 128, z1 = 166;
    for (const [bx0, bx1, backX0, backX1] of [[x0 + 3, x0 + 14, x0, x0 + 3], [x1 - 14, x1 - 3, x1 - 3, x1]]) whole(() => {
      rb(bx0, bx1, z0, z1, F, -21, m.wood, fade([W2, W1], 15), 0.3, { hide: 'Y' });
      const inset = (x, y, z, nx, ny, nz, c) => { ramp(['#7c4727', '#9c6238'], (y + 5) / 10, c); if (ny > 0.5) c.multiplyScalar(1.3); else if (Math.abs(nx) + Math.abs(nz) > 0.5 && ny < -0.5) c.multiplyScalar(0.5); };
      rb(bx0 + 1.6, bx1 - 1.6, z0 - 0.16, z0 + 0.1, F + 3, -23, m.wood, inset, 0.17, { hide: 'Z' }); rb(bx0 + 1, bx1 - 1, z0 - 0.1, z0 + 0.1, -22.3, -21.9, m.brass, BR, 0.1, { hide: 'Z' });
      const sx = backX0 < bx0 ? bx1 : bx0; for (let i = 0; i < 3; i++) rb(sx - 0.16, sx + 0.16, z0 + 2 + i * 12, z0 + 12.4 + i * 12, F + 3, -23, m.wood, inset, 0.17, { hide: backX0 < bx0 ? 'x' : 'X' }); // panels let into its end and its front
      rb(bx0, bx1, z0, z1, -21, -18, m.food, (x, y, z, nx, ny, nz, c) => { ramp(LEATHER, ny > 0.5 ? 0.72 : 0.15 + 0.3 * (y + 1.5), c); }, 1, { hide: 'y' });
      for (let z = z0 + 9.5; z < z1; z += 9.5) rb(bx0 + 1, bx1 - 1, z - 0.12, z + 0.12, -18.3, -17.97, m.food, '#5a1420', 0.1, less(PL, 'y')); // seams
      // the back, padded in upright channels on both sides
      const nch = 7, zz = steps(z0 + 0.2, z1, nch * 3), dip = (z) => 0.55 * (1 - Math.abs(Math.sin(((z - z0) / (z1 - z0)) * Math.PI * nch)) ** 0.6);
      for (const s of [-1, 1]) put(sheet(s > 0 ? zz.slice().reverse() : zz, [F, F + 2, -20, -3], (z, y) => [(s > 0 ? backX1 : backX0) - s * dip(z), y, z], (c, z, y, j) => { if (j === 0) { c.copy(ink(W2)); return; } ramp(LEATHER, 0.95 - 1.5 * dip(z), c); c.multiplyScalar(0.7 + 0.3 * soft(F, -6, y)); }), m.food, 0, 0, 0, null);
      put(sheet([backX1, (backX0 + backX1) / 2, backX0], [F, -20, -3], (x, y) => [x, y, z0 + 0.2], (c) => c.copy(ink('#7d2230'))), m.food, 0, 0, 0, null);
      rb(backX0 - 0.2, backX1 + 0.2, z0 - 0.2, z1, -3, -1.6, m.wood, (x, y, z, nx, ny, nz, c) => c.copy(ink(ny > 0.5 ? W3 : W1)), 0.45, { hide: 'y' });
      rb(backX0 - 0.25, backX1 + 0.25, z0 - 0.25, z1, -3.5, -3.05, m.brass, BR, 0, { hide: 'Y' });
      addBox(bx0, bx1, z0, z1, F, -18, { surface: 'wood' });
      addBox(backX0, backX1, z0, z1, F, -1.6, { surface: 'wood' });
    });
    const tx0 = x0 + 16, tx1 = x1 - 16, tz0 = 136;
    rb(tx0, tx1, tz0, z1, -8.5, -6.03, m.wood, (x, y, z, nx, ny, nz, c) => c.copy(ink(W1)), 0.4);
    { // the checked cloth: its top, and its drop over the three open sides
      const uv = (x, z) => [x / 9, z / 9], hem = '#8a2330';
      put(sheet([tx0 - 0.1, tx1 + 0.1], [z1, tz0 - 0.1], (x, z) => [x, -5.96, z], (c) => c.copy(ink('#ffffff')), uv), m.redCloth, 0, 0, 0, null);
      const drop = (us, at, q) => put(sheet(us, [1, 0.93, 0.88, 0], (u, v) => { const [x, z, a, b] = at(u), k = 0.16 * v * Math.cos(u * 1.25); return [x + a * (0.1 + 0.1 * v + k), -5.96 - v * 3.2, z + b * (0.1 + 0.1 * v + k)]; }, (c, u, v, j) => { if (j === 0 || j === 2) c.copy(ink('#d98a86')); else if (j === 1) c.copy(ink('#ffffff')); c.multiplyScalar(0.82 + 0.13 * Math.cos(u * 1.25) + (v === 0 ? 0.1 : 0)); }, (u, v) => [u / 9, q + v * 0.36]), m.redCloth, 0, 0, 0, null);
      drop(steps(tx0 - 0.1, tx1 + 0.1, 22).reverse(), (x) => [x, tz0, 0, -1], tz0 / 9); drop(steps(tz0 - 0.1, z1, 24), (z) => [tx0, z, -1, 0], 0); drop(steps(tz0 - 0.1, z1, 24).reverse(), (z) => [tx1, z, 1, 0], 0);
    }
    put(spun([[3, 0, W2, W1], [2.3, 1.8, W3, W1], [1.9, 6, W1], [2.5, 13], [2, 20, W3], [2.4, 21.4, W1], [2.4, 27.4]], 14), m.wood, (tx0 + tx1) / 2, F, (tz0 + z1) / 2, null);
    addBox(tx0, tx1, tz0, z1, -8.5, -6, { surface: 'wood' });
    addCyl((tx0 + tx1) / 2, (tz0 + z1) / 2, 3, F, -8.5, { surface: 'wood' });
    const cx = (tx0 + tx1) / 2;
    put(plate(5.5, 0.5, '#2f5a4a', 40), m.ceramic, cx, -6, 158, null); // a plate with a slice of pie
    const pie = new THREE.CylinderGeometry(3.6, 3.6, 2, 3, 1, false, 0, Math.PI * 0.5).rotateY(0.6);
    pie.computeBoundingBox(); const pc = pie.boundingBox.getCenter(new THREE.Vector3()); // (0.35) where the slice really is
    { // (0.94) a real slice: crust under and behind, dark cherry filling, a lattice on top, a curl of cream
      const A0 = 0.6, A1 = 0.6 + Math.PI / 2, on = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r], as = steps(A0, A1, 10), ys = [-1, -0.7, 0.45, 0.8], T = '#e8b25a', lay = (c, y, j) => { if (j === 0) c.copy(ink('#c98a3a')); else if (j === 1) ramp(['#5c0a1c', '#9c1830'], (y + 0.7) / 1.2, c); else c.copy(ink(T)); };
      const P = [sheet([3.4, 1.8, 0.02], ys, (r, y) => on(A1, r, y), (c, r, y, j) => lay(c, y, j)), sheet([0.02, 1.8, 3.4], ys, (r, y) => on(A0, r, y), (c, r, y, j) => lay(c, y, j)),
        sheet(as, [-1, -0.2, 0.6, 1], (a, y) => on(a, 3.4 + 0.18 * (y + 1), y), (c, a, y) => ramp(['#a8682a', '#e3aa52'], (y + 1) / 2, c)),
        sheet(as, [3.72, 3.6, 3.2, 2.9, 0.02], (a, r) => on(a, r, r > 3.7 ? 1 : r > 3.4 ? 1.25 + 0.09 * Math.cos(a * 26) : r > 3 ? 1.2 : 0.8), (c, a, r) => { c.set(r > 2.95 ? '#d99a44' : '#8e1a30'); if (r < 3) { const q = on(a, r, 0), k = Math.abs(Math.sin(q[0] * 2.1)) > 0.8; if (k) c.copy(ink(T)); } })];
      put(fuse(P), m.food, cx, -4.5, 158, null);
      const mid = (A0 + A1) / 2; for (const [r, w] of [[1.2, 0.2], [2.1, 0.22]]) { const q = on(mid, r, 0.86); put(chip(r * 1.5, 0.2, 0.5, 0.09).rotateY(mid), m.foodMatte, cx + q[0], -4.5 + q[1], 158 + q[2], '#eab75e', PL); }
      const q = on(mid, 1.9, 0.9); put(turn([[0.75, 0, '#e6dacb', '#f8f0e4'], [0.8, 0.35], [0.5, 0.75], [0.2, 1.1], [0, 1.35]], 12, { wob: (a, y) => 1 + 0.12 * Math.cos(a * 5 + y * 4) }), m.foodMatte, cx + q[0], -4.5 + q[1], 158 + q[2], null, PL);
    }
    addCyl(cx, 158, 5.3, -6, -5.5, fruit); // (0.35) the plate, then the slice of pie on it
    addCyl(cx + pc.x, 158 + pc.z, 1.4, -5.5, -3.5, fruit);
    put(new THREE.CylinderGeometry(0.2, 0.2, 40, 6), m.brass, cx, F + 92, 150, BR); // a pendant lamp
    put(spun([[4.2, 68, '#1f4438', '#2f5a4a'], [3.6, 70.4, '#2f5a4a'], [2, 72, BR], [0.95, 73], [0, 73.8]], 22), m.food, cx, F, 150, null);
    put(spun([[3.9, 0, '#ffe2a6'], [1.6, 3, '#ffc061'], [0, 3.2]].reverse(), 20), m.glow, cx, F + 68.1, 150, null, LIT);
    put(new THREE.SphereGeometry(1.5, 10, 6), m.glow, cx, F + 68.9, 150, '#fff0c8', { cast: false, receive: false });
    halo(cx, F + 67.6, 150, 12, '#ffa848', 0.5);
  };
  booth(-225, -165); booth(-155, -95); booth(-85, -25);

  // ---------------------------------------------------------------- the stage and the grand piano
  { // boards laid along it, a rounded lip, a row of bulbs
    const P = []; for (let i = 0; i < 12; i++) { const z = 105.4 + i * 5.05; P.push(moved(solidCol(chip(171.6, 0.1, 4.9, 0, 'y'), ['#a9693a', '#b87642', '#9c5f34', '#b06e3e'][(i * 7) % 4]), 146, F + 7.95, z + 2.5)); }
    bx(60, 232, 105, 166, F, F + 7.92, m.wood, (x, y, z, nx, ny, nz, c) => c.copy(ink(ny > 0.5 ? '#5a3420' : W1)));
    put(fuse(P), m.boards, 0, 0, 0, null);
    rb(60, 232, 104.4, 105.4, F + 6.4, F + 8, m.wood, W3, 0.4); rb(60, 232, 104.4, 105, F + 1, F + 1.8, m.brass, BR, 0.25); rb(60, 232, 104.4, 105, F + 5.4, F + 6.2, m.brass, BR, 0.25);
    for (let x = 64; x < 232; x += 8.2) { put(new THREE.SphereGeometry(0.62, 6, 4), m.glow, x, F + 3.6, 104.75, (px, py, pz, nx, ny, nz, c) => ramp(['#ffb850', '#fff2c8'], -nz, c), LIT); halo(x, F + 3.6, 104.4, 2.6, '#ffb050', 0.42); }
  }
  addBox(60, 232, 105, 166, F, F + 8, { surface: 'wood' });
  { // a red velvet curtain behind it: real folds, a gold hem, a swagged pelmet with a fringe
    const n = 24, fold = (u) => 0.8 * Math.cos(u * TAU * n + 1.2 * Math.sin(u * 17)), V = ['#3f0a12', '#8c1722', '#c22e36'];
    const us = []; for (let k = 0; k <= n * 4; k++) { let u = 0; for (let i = 0; i < 12; i++) u = (k / 4 - (1.2 * Math.sin(u * 17)) / TAU) / n; if (u < 0.998) us.push(u); } us.push(1); // (0.94) its corners sit on each fold's crest and trough, so half as many do
    put(sheet(us.reverse(), [4.6, 9.4, 11, 15, 40, 106], (u, h) => [58 + 176 * u, F + h, 168.05 - fold(u) * (0.55 + 0.45 * (h < 60 ? 1 : 0.7))], (c, u, h, j) => { // (its hem hangs down behind the boards, so no wall shows under it)
      ramp(V, 0.5 + 0.62 * fold(u), c); c.multiplyScalar((0.72 + 0.28 * soft(110, 40, h)) * (0.62 + 0.38 * soft(7, 24, h))); if (j === 1) c.copy(ink('#e8bf62')).multiplyScalar(0.72 + 0.34 * fold(u)); if (j === 0) c.copy(ink('#7a4a18')).multiplyScalar(0.8 + 0.2 * fold(u)); }, (u, h) => [u * 11, h / 16]), m.cloth, 0, 0, 0, null);
    const sw = 7, sg = (u) => Math.abs(Math.sin(u * Math.PI * sw));
    put(sheet(steps(1, 0, sw * 8), [0, 0.1, 0.16, 0.5, 1], (u, v) => [57 + 178 * u, F + 106 - (1 - v) * (9 + 9 * sg(u) ** 0.8), 166.6 - 0.5 * Math.sin(v * Math.PI) * sg(u)], (c, u, v, j) => { if (j === 0) ramp(['#a87630', '#f0cb78'], 0.5 + 0.5 * Math.cos(u * TAU * sw * 4), c); else if (j === 1) c.copy(ink('#8a5f22')); else ramp(V, 0.35 + 0.6 * Math.abs(Math.cos(v * 9 + sg(u) * 2)) * (0.4 + 0.6 * sg(u)), c); }, (u, v) => [u * 11, v]), m.cloth, 0, 0, 0, null);
    rb(56, 236, 166, 170, F + 104, F + 110, m.brass, (x, y, z, nx, ny, nz, c) => ramp([BRD, BR, BRL], (y + 3) / 6, c), 0.9);
    for (let i = 0; i <= sw; i++) put(new THREE.SphereGeometry(1.9, 10, 6), m.brass, 57 + (178 * i) / sw, F + 105, 165.9, BRL);
  }
  { // the grand piano: stand on its lid (y 0) or hide under it
    const s = F + 8, INK = ['#0e0b10', '#1f1a22'], black = (x, y, z, nx, ny, nz, c) => c.copy(ink(ny > 0.5 ? '#2a2028' : '#1d171e'));
    rb(110, 190, 118, 158, F + 22, F + 34.5, m.piano, black, 1.2);
    rb(109.5, 190.5, 117.5, 158.5, F + 34.5, F + 36, m.piano, black, 0.6);
    { // its underside, for whoever hides there: a honey-coloured soundboard in a gilt frame, braced with ribs
      const cx = 150, cz = 138, warm = (x, z) => 1 - 0.55 * Math.min(1, Math.hypot((x - cx) / 44, (z - cz) / 24));
      put(sheet([111.4, 112, 113, 120, 130, 140, 150, 160, 170, 180, 187, 188, 188.6], [119.4, 120, 121, 128, 138, 148, 155, 156, 156.6], (x, z) => [x, F + 21.96, z], (c, x, z) => {
        const e = Math.min(x - 111.4, 188.6 - x, z - 119.4, 156.6 - z); c.copy(ink(e < 0.7 ? '#e2ad4e' : e < 1.7 ? '#6d3a1e' : '#c8854a')).multiplyScalar((e < 1.7 ? 0.9 : 0.85) + 1.25 * warm(x, z)); }), m.boards, 0, 0, 0, null, NC);
      for (let i = 0; i < 6; i++) { const x = 120.5 + i * 11.8; put(chip(1.7, 0.7, 35, 0.22), m.wood, x, F + 21.95, cz, (px, y, z, nx, ny, nz, c) => c.copy(ink(ny < -0.5 ? '#a8683a' : '#7a4426')).multiplyScalar(0.7 + 1.1 * warm(x, cz + z)), NC); }
    }
    for (const y of [23.6, 33.6]) { rb(110.9, 189.1, 117.9, 118.3, F + y, F + y + 0.35, m.brass, BR, 0.12, PL); for (const x of [109.95, 189.75]) rb(x, x + 0.3, 119, 157, F + y, F + y + 0.35, m.brass, BR, 0.12, PL); } // gold lines
    put(rings([[38.6, 18.6, '#dcae52'], [38.3, 18.3, '#33211f']], 0), m.wood, 150, F + 36.02, 138, null);
    for (const x of [122, 150, 178]) rb(x - 2.4, x + 2.4, 117.3, 117.7, F + 34, F + 35.2, m.brass, BRL, 0.15, PL);
    rb(110, 190, 112, 118, F + 22, F + 25.5, m.piano, black, 0.5);
    W._mesh(new THREE.PlaneGeometry(78, 5.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: canvasTex(512, 64, pianoKeys), roughness: 0.3 }), 150, F + 25.55, 115);
    { const K = [], kw = 78 / 36; for (let i = 0; i < 36; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) K.push(moved(chip(kw * 0.56, 0.5, 3.4, 0.14, 'yZ'), 189 - (i + 1) * kw, 0, 0)); put(solidCol(fuse(K), '#221b22'), m.piano, 0, F + 25.75, 116.1, null); } // the black keys stand up
    rb(110.6, 189.4, 117.5, 118.2, F + 25.5, F + 27, m.cloth, WINE, 0.3); // the red felt behind the keys
    for (const [x, z] of [[116, 124], [184, 124], [150, 154]]) {
      const H = F + 22 - s; put(spun([[1.1, 1.6, INK[1]], [1.4, 3], [1.2, 4], [2, H * 0.74], [2.2, H * 0.8, BR], [2.2, H * 0.86, INK[1]], [2.7, H]], 14), m.piano, x, s, z, null);
      put(new THREE.SphereGeometry(1.1, 10, 7), m.brass, x, s + 1.05, z, BR, PL);
      addCyl(x, z, 2.2, s, F + 22, { surface: 'wood' });
    }
    rb(147, 153, 120, 122, s + 1, F + 22, m.piano, black, 0.6); // the pedal lyre
    for (const x of [148, 150, 152]) rb(x - 0.45, x + 0.45, 117.6, 120.4, s + 1.4, s + 1.9, m.brass, BRL, 0.2);
    addBox(110, 190, 118, 158, F + 22, F + 36, { surface: 'wood' });
    addBox(110, 190, 112, 118, F + 22, F + 25.5, { surface: 'wood' });
    rb(160, 176, 150, 151, F + 36, F + 46, m.piano, black, 0.4); // a music stand with a sheet of music
    { const g = new THREE.PlaneGeometry(14, 9).rotateY(Math.PI), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, 0.75 + uv.getX(i) / 4, uv.getY(i) / 2); W._mesh(g, m.art, 168, F + 41, 149.9); }
    // the piano bench, on the stage in front of the keys
    rb(135, 165, 105.5, 110.5, s + 9, s + 12, m.food, (x, y, z, nx, ny, nz, c) => { ramp(LEATHER, ny > 0.5 ? 0.75 : 0.25, c); }, 0.9);
    rb(135, 165, 105.5, 110.5, s + 8.6, s + 9.4, m.piano, INK[1], 0.3);
    for (const [x, z] of [[137, 106.5], [163, 106.5], [137, 109.5], [163, 109.5]]) put(spun([[0.5, 0, BR], [0.55, 0.9, INK[1]], [0.8, 8], [0.8, 9]], 6), m.piano, x, s, z, null);
    addBox(135, 165, 105.5, 110.5, s + 9, s + 12, { surface: 'wood' });
    for (const [x, z] of [[137, 106.5], [163, 106.5], [137, 109.5], [163, 109.5]]) addCyl(x, z, 0.8, s, s + 9, { surface: 'wood' });
  }
  for (const x of [72, 220]) { // speakers: walnut cabinets, two cones with brass rings
    rb(x - 8, x + 8, 140, 156, F + 8, F + 32, m.wood, fade([W2, W1], 24), 0.8);
    rb(x - 7, x + 7, 139.7, 140.2, F + 9.2, F + 30.8, m.foodMatte, '#3a3238', 0.2);
    for (const [y, r] of [[F + 15.4, 5], [F + 26, 3.6]]) {
      put(turn([[r, 0, BR], [r, 0.4, BRL], [r - 0.5, 0.45]], 22).rotateX(-Math.PI / 2), m.brass, x, y, 139.7, null);
      put(turn([[r - 0.45, 0.42, '#2c262c', '#4a4048'], [r * 0.36, 0.1, '#7a6a5a', '#94826e'], [0, 0.4]], 22).rotateX(-Math.PI / 2), m.food, x, y, 139.7, null);
    }
    addBox(x - 8, x + 8, 140, 156, F + 8, F + 32, { surface: 'plastic' });
  }
  put(spun([[2.6, 0, '#4a464c'], [2.4, 0.4], [0.45, 0.9, STL], [0.4, 18, BR], [0.6, 18.3], [0.6, 19.4, STL], [0.36, 19.7], [0.36, 28], [0.8, 28.9]], 12), m.chrome, 92, F + 8, 122, null); // the microphone
  put(turn([[0, -1.6, '#6a6a70'], [0.9, -1.35], [1.5, -0.5, '#8d8d93'], [1.62, -0.15, BR], [1.62, 0.15, '#8d8d93'], [1.5, 0.5], [0.9, 1.35], [0, 1.6]], 14, { tint: (c, a, y) => c.multiplyScalar(Math.round(a / TAU * 16) % 2 ? 1.1 : 0.7) }), m.chrome, 92, F + 38.5, 122, null);
  addCyl(92, 122, 0.5, F + 8, F + 37, { surface: 'steel' }); // (0.35) as thin as the stand
  addCyl(92, 122, 1.6, F + 37, F + 40, { surface: 'steel' });

  // ---------------------------------------------------------------- dropped on the floor
  { // a giant green olive with its red pimento (0.35: it was a meatball)
    const g = new THREE.SphereGeometry(1, 24, 16).rotateZ(-Math.PI / 2).scale(5.8, 4.2, 4.2), p = g.attributes.position; // (its poles at the ends)
    for (let i = 0; i < p.count; i++) { const q = Math.hypot(p.getY(i), p.getZ(i)); if (p.getX(i) > 0) p.setX(i, p.getX(i) - 0.5 * Math.exp(-((q / 1.5) ** 2))); }
    g.computeVertexNormals();
    put(g, m.gloss, -40, F + 4.2, 72, (px, py, pz, nx, ny, nz, c) => { ramp(['#4a661a', '#7f9e2e', '#b5cb58'], 0.5 + py / 8.4, c); const q = Math.hypot(py, pz); if (px > 4 && q < 1.75) c.set(q < 1.45 ? '#d6283a' : '#4a5a1a'); c.multiplyScalar(0.96 + 0.05 * Math.sin(px * 5 + py * 3) * Math.sin(pz * 5)); });
    put(new THREE.SphereGeometry(1.5, 12, 7).scale(0.45, 1, 1), m.gloss, -40 + 5.1, F + 4.2, 72, (x, y, z, nx, ny, nz, c) => ramp(['#a81424', '#e63a34', '#ff7a5a'], 0.5 + y / 3, c));
    for (let i = 0; i < 4; i++) { // slices along it, each round in cross-section
      const a = -5.8 + (11.6 * i) / 4, b = -5.8 + (11.6 * (i + 1)) / 4, k = Math.sqrt(1 - (((a + b) / 2) / 5.8) ** 2);
      W._lyingCyl('x', -40 + a, -40 + b, F + 4.2, 72, 4.2 * k, fruit);
    }
  }
  { // a glass of wine knocked over: a slippery red puddle
    const k = (a) => 1 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5) + 0.03 * Math.sin(a * 9 + 2);
    put(sheet(steps(0, 1, 36), [1, 0.93, 0.001], (u, v) => { const a = -u * TAU, q = v * k(a); return [Math.cos(a) * 7.5 * q, v < 0.95 ? 0.1 : 0.03, Math.sin(a) * 5.5 * q]; }, (c, u, v) => ramp(['#4a0616', '#5c0a1e', '#74102a', '#8a1c34'], v, c)), m.wine, 40, F, 76, null);
    for (const [x, z, r] of [[49.5, 79, 0.9], [47.6, 71.6, 0.6], [33, 82, 0.7]]) put(spun([[r, 0.02, '#74102a', '#5c0a1e'], [r * 0.8, 0.09], [0, 0.1]], 14), m.wine, x, F, z, null, PL);
    W.slickSpots.push({ x: 40, y: F, z: 76, r: 6 });
    // (0.35) its mouth toward the spill, its stem and foot behind (the stem stuck out of its mouth)
    put(turn([[0, 0], [1.8, 0.05], [0.9, 0.5], [0.32, 1.2], [0.3, 5.2], [1.6, 6.3], [2.2, 7.2], [2.6, 9.4], [2.5, 11.2]], 20).rotateZ(-Math.PI / 2), m.glass, 21.3, F + 2.6, 70, null, NC);
    W._mesh(new THREE.TorusGeometry(2.5, 0.14, 5, 24).rotateY(Math.PI / 2), m.rim, 32.5, F + 2.6, 70);
    W._lyingCyl('x', 27.5, 30, F + 2.6, 70, 2.2, { surface: 'glass' }); // (0.52) as wide as it looks, widening to its mouth
    W._lyingCyl('x', 30, 32.7, F + 2.6, 70, 2.65, { surface: 'glass' });
    addBox(21.6, 27.5, 69.6, 70.4, F + 2.2, F + 3, { surface: 'glass' });
    addBox(21.3, 21.7, 68.4, 71.6, F + 1, F + 4.2, { surface: 'glass' });
  }
  { // a champagne bottle on its side
    const x = -80, z = -88, G1 = '#123a20', G2 = '#2f7a42';
    put(turn([[0, 0.9, '#0f2f1a'], [4.3, 0, G1], [5, 0.7, G1], [5, 24, G1, G2], [4.75, 27.4, G2, G1], [3.9, 30.4, G2, G1], [2.6, 33, '#c8962e', '#e8bf62'], [1.92, 34.8, '#e8bf62'], [1.9, 38.5, '#a87a30'], [2.15, 38.8, '#e8bf62'], [1.9, 40.2], [0, 40.6]], 32).rotateZ(-Math.PI / 2), m.gloss, x - 13, F + 5, z, null);
    W._mesh(new THREE.CylinderGeometry(5.06, 5.06, 11, 32, 1, true).rotateY(Math.PI / 2).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ map: label('CHAMPAGNE', '#efe2c2', '#8a6a1a'), roughness: 0.6 }), x - 1, F + 5, z);
    put(new THREE.TorusGeometry(2.05, 0.13, 4, 16).rotateY(Math.PI / 2), m.brass, x + 24, F + 5, z, BRL); // the wire
    W._lyingCyl('x', x - 13, x + 13, F + 5, z, 5, { surface: 'glass' }); // (0.35) round: body, neck, cork
    W._lyingCyl('x', x + 13, x + 16.5, F + 5, z, 4, { surface: 'glass' });
    W._lyingCyl('x', x + 16.5, x + 21, F + 5, z, 2.5, { surface: 'glass' });
    W._lyingCyl('x', x + 21, x + 27, F + 5, z, 1.9, { surface: 'glass' });
  }
  { // a croissant
    // (0.52) one tube along the crescent, plump in the middle and tapering shut at its tips (it was an open
    // torus with a ball on each end, smaller than the tube: you could see in round them)
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const t = -0.12 * Math.PI + (i / 14) * Math.PI * 1.39, cx = 7 * Math.cos(t), cz = 7 * Math.sin(t);
      pts.push(new THREE.Vector3(cx * Math.cos(0.4) - cz * Math.sin(0.4), 0, cx * Math.sin(0.4) + cz * Math.cos(0.4)));
    }
    // (0.94) rolled layers: each turn of the dough laps over the next, lighter where it was stretched
    const g = closedTube(pts, 3.4, 66, 10, 0.66), p = g.attributes.position, curve = new THREE.CatmullRomCurve3(pts), hue = [];
    for (let i = 0; i < p.count; i++) {
      const u = Math.floor(i / 11) / 66, c = curve.getPointAt(Math.min(1, u)), dy = p.getY(i), lean = 0.3 * (dy / 3.3), mid = Math.abs(u - 0.5) * 2; // (the turns run from both tips to the middle)
      const t = mid * 4.6 + 0.5 + lean, f = t - Math.floor(t), k = (0.7 + 0.3 * soft(-0.25, 0.7, f)) * (1 - 0.24 * soft(0.88, 1, f));
      hue.push(f); p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, dy * k, c.z + (p.getZ(i) - c.z) * k);
    }
    g.computeVertexNormals(); let at = 0;
    put(g, m.food, 70, F + 3, -92, (px, py, pz, nx, ny, nz, c) => { const f = hue[at++]; ramp(['#6e340e', '#cf8630', '#f6cb7e', '#efb45a', '#d98a30', '#a65a1c', '#7c3e12'], f, c); c.multiplyScalar(0.88 + 0.12 * Math.cos(f * TAU * 3)); c.multiplyScalar(0.93 + 0.07 * Math.sin(Math.atan2(py, Math.hypot(px, pz) - 7) * 9)); if (py < -1.2) c.lerp(ink('#9c5a20'), 0.45); });
    const arc = []; // (0.35) solid along the crescent (it was a block, empty in its middle)
    for (let i = 0; i <= 12; i++) {
      const t = (i / 12) * Math.PI * 1.15, cx = 7 * Math.cos(t), cz = 7 * Math.sin(t);
      arc.push(new THREE.Vector3(70 + cx * Math.cos(0.4) - cz * Math.sin(0.4), F + 3, -92 + cx * Math.sin(0.4) + cz * Math.cos(0.4)));
    }
    for (let i = 0; i < 12; i++) W._rod(arc[i], arc[i + 1], 2.7, 1, { surface: 'bread' });
  }
  { // a mop bucket tipped over, its water across the floor
    W._water(-100, F, 100, 10, 7);
    // (0.35) its mouth toward the spill and its bottom closed (it was the other way round, open at the back);
    // solid and round
    const Y = '#f0bd1c', Y2 = '#c98c0e';
    put(turn([[0, 0.1, Y2], [6.2, 0.1, Y2, Y], [6.75, 2.6, Y2], [6.95, 3.5, Y], [7.6, 10.4, Y2], [7.8, 11.3, Y], [8, 13.4], [8.5, 13.5, '#ffd84a'], [8.55, 14.3], [7.7, 14.4, '#b97a0c', '#a86a0a'], [6.2, 0.8, '#a86a0a'], [0, 0.7]], 28).rotateZ(-Math.PI / 2), m.food, -127, F + 8, 98, null);
    put(new THREE.TorusGeometry(8.1, 0.22, 4, 18, Math.PI).rotateY(Math.PI / 2).rotateZ(-1.2), m.chrome, -113.6, F + 8, 98, STL);
    W._lyingCyl('x', -127, -120, F + 8, 98, 6.8, { surface: 'plastic' });
    W._lyingCyl('x', -120, -114.5, F + 8, 98, 7.6, { surface: 'plastic' });
    W._lyingCyl('x', -114.5, -112.4, F + 8, 98, 8.5, { surface: 'plastic' }); // (0.52) its rim
  }
  { // a fork: a shaped handle with a raised edge, a neck, four rounded tines
    // (0.94) cast in one piece: rolled edges, a sunken panel with a gold line round it, tines that narrow to their tips.
    // stations [x, middle z, half width, height]
    const bar = (st, V, Y, col) => sheet(st.map((q, i) => i), V.slice().reverse(), (i, v) => { const [x, z, w, h] = st[i]; return [x, h * Y[V.indexOf(v)], z + v * w]; }, col);
    const rolled = (st) => bar(st, [-1, -0.94, -0.7, 0, 0.7, 0.94, 1], [0, 0.6, 0.94, 1, 0.94, 0.6, 0], (c, i, v) => ramp(['#747883', '#b9bcc4', '#f1f2f5'], v < -0.9 ? 0.15 : v > 0.9 ? 0.45 : v < 0 ? 0.75 : v ? 0.9 : 1, c));
    const H = [[130, 0.4, 0], [130.02, 0.5, 0.5], [130.2, 0.95, 0.95], [130.7, 1.3, 1.1], [131.6, 1.48, 1.2], [140, 1.5, 1.2], [156, 1.4, 1.2], [165, 1.25, 1.2], [168.5, 1.3, 1.1]].map(([x, w, h]) => [x, -106.5, w, h]);
    put(fuse([
      bar(H, [-1, -0.94, -0.76, -0.58, -0.5, -0.46, 0.46, 0.5, 0.58, 0.76, 0.94, 1], [0, 0.62, 0.97, 1, 1, 0.92, 0.92, 1, 1, 0.97, 0.62, 0], (c, i, v, j) => { const a = Math.abs(v); if (j === 3 || j === 7) c.copy(ink(BRL)); else ramp(['#747883', '#c3c6cd', '#ffffff'], a > 0.9 ? 0.25 : a > 0.6 ? 0.8 : a > 0.48 ? 1 : 0.42 + 0.02 * i, c); }),
      rolled([[166.6, -106.5, 1.2, 0.9], [167.4, -106.45, 2.1, 1.02], [168.2, -106.4, 3.2, 1.05], [169.2, -106.3, 3.9, 1.05], [170.4, -106.25, 4.1, 1.05], [171.6, -106.2, 4.1, 1.03], [171.9, -106.2, 4, 0]]),
      ...[0, 1, 2, 3].map((i) => rolled([[171, 0.5, 0.9], [173, 0.5, 1], [178.5, 0.5, 1], [180.6, 0.42, 0.95], [181.6, 0.28, 0.75], [182, 0.1, 0.4], [182.05, 0.02, 0]].map(([x, w, h]) => [x, -109.5 + i * 2.2, w, h]))),
    ]), m.chrome, 0, F, 0, null);
    addBox(130, 170, -108, -105, F, F + 1.2, { surface: 'steel' }); // (0.35) the handle, then the tines
    for (let i = 0; i < 4; i++) addBox(170, 182, -110 + i * 2.2, -109 + i * 2.2, F, F + 1, { surface: 'steel' });
  }
  { // a dinner roll, scored across and dusted with flour
    const g = new THREE.SphereGeometry(4, 28, 14).scale(1.4, 0.8, 1), p = g.attributes.position; // (three slanting slashes that opened in the oven)
    const cut = (x, z) => { let k = 0; for (const q of [-2.5, 0, 2.5]) k = Math.max(k, soft(0.85, 0.15, Math.abs(x + z * 0.45 - q)) * soft(3.4, 2.4, Math.abs(z))); return k; };
    const lip = (x, z) => { let k = 0; for (const q of [-2.5, 0, 2.5]) k = Math.max(k, Math.exp(-(((Math.abs(x + z * 0.45 - q) - 0.85) / 0.28) ** 2)) * soft(3.4, 2.4, Math.abs(z))); return k; };
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setY(i, y > 0 ? y * (1 - 0.14 * cut(x, z) + 0.03 * lip(x, z)) : y * 0.94); }
    g.computeVertexNormals();
    put(g, m.foodMatte, 100, F + 3, 86, (x, y, z, nx, ny, nz, c) => { ramp(['#7a3c14', '#b5661f', '#d08a34'], 0.5 + y / 6.4, c); c.multiplyScalar(0.95 + 0.07 * Math.sin(x * 3.1 + z * 2) * Math.sin(z * 3.7 - x)); if (y > 0.4) { c.lerp(ink('#8a4716'), 0.5 * lip(x, z)); c.lerp(ink('#f8e4ba'), 0.92 * cut(x, z)); } });
    addBox(95, 105, 83.4, 88.6, F, F + 4.6, { surface: 'bread' }); // (0.35) an oval roll
    addBox(96.7, 103.3, 82.3, 89.7, F, F + 4.6, { surface: 'bread' });
    addBox(96.5, 103.5, 83.5, 88.5, F + 4.6, F + 5.9, { surface: 'bread' });
  }
  { // a napkin dropped by the west wall, folded in layers, and a cork
    for (const [y0, y1, d] of [[0, 0.36, 0], [0.33, 0.68, 0.35], [0.65, 1, 0.15]]) rb(-215 + d, -195 - d, -112 + d, -94 - d, F + y0, F + y1, m.cloth, d ? '#a02c3a' : '#8a2330', 0.16);
    put(rings([[9, 8.2, '#dcae52'], [8.7, 7.9, '#8a2330'], [8.1, 7.3, '#dcae52'], [7.95, 7.15, '#96293a']], 0), m.cloth, -205, F + 1.02, -103, null);
    addBox(-215, -195, -112, -94, F, F + 1, { surface: 'cardboard' });
    put(turn([[0, 0, '#b98a52'], [2, 0], [2.2, 0.25, '#b98a52', '#d0a468'], [2.35, 3, '#d0a468', '#dcb47c'], [2.6, 4.2], [2.45, 4.5, '#a8434e', '#7a1a30'], [1.6, 4.52, '#7a1a30', '#8c2a3c'], [0, 4.52]], 20, { tint: (c, a, y) => c.multiplyScalar(0.9 + 0.12 * Math.sin(a * 7 + y * 5) * Math.sin(a * 3 - y * 9)) }).rotateZ(Math.PI / 2), m.foodMatte, 177.25, F + 2.3, -30, null);
    W._lyingCyl('x', 172.75, 177.25, F + 2.3, -30, 2.4, { surface: 'wood' }); // (0.35) round
  }

  empty(bag, true);
  // every halo in the room, as one shape: each a square that turns to face you, bright in its middle
  {
    const P = [], C = [], O = [], c = new THREE.Color();
    for (const [x, y, z, s, col, k] of halos) { c.set(col).multiplyScalar(k); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { P.push(x, y, z); C.push(c.r, c.g, c.b); O.push(a, b, s); } }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3)); g.setAttribute('halo', new THREE.BufferAttribute(new Float32Array(O), 3));
    const hm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    hm.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 halo;\nvarying vec3 vHalo;')
        .replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);\nvHalo = vec3(halo.xy, smoothstep(halo.z * 0.8, halo.z * 3.0, -mvPosition.z));\nmvPosition.xy += halo.xy * halo.z; mvPosition.z += min(halo.z * 0.25, -mvPosition.z * 0.3);\ngl_Position = projectionMatrix * mvPosition;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHalo;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n{ float q = max(0.0, 1.0 - length(vHalo.xy)); diffuseColor.a *= vHalo.z * q * q * (0.55 + 0.45 * q); }');
    };
    hm.customProgramCacheKey = () => 'restaurant-halo';
    W._mesh(g, hm, 0, 0, 0, LIT).renderOrder = 3;
  }

  // ---------------------------------------------------------------- pads, the giant tomato, the tide, spawns
  W._pads([ // (each pad sits far enough back for the arc to clear the edge it lands you over)
    [-82, 0, -58, 0, -1], [82, 0, 58, 0, -4], [0, 42, 0, 0, 24], [0, -42, -4, 0, -25], // onto the buffet
    [-150, -130, -150, 0, -153], [-30, -130, -30, 0, -153], [93, -130, 95, 0, -153], // the bar (between the stools)
    [180, -100, 210, 0, -104], [178, 62, 210, 0, 56], // the kitchen pass
    [-135.3, -74.7, -156, -6, -54], [-135.3, 25.3, -156, -6, 46], [100.3, -89.7, 121, -6, -69], [100.3, 10.3, 121, -6, 31], // the round tables (between the chairs)
    [-195, 122, -195, -6, 146], [-125, 122, -125, -6, 146], [-55, 122, -55, -6, 146], // the booth tables
    [150, 100.5, 150, 0, 126], // the piano
  ]);
  W._landmark(-28, 18);
  W._tide();
  // (0.94) from numbers of their own (LAYOUT above): the same spots as in 0.93, whatever the room is made of
  const pts = withSeed(LAYOUT.spawns, () => {
    const p = [], add = (n, where, margin) => { for (let i = 0; i < n; i++) p.push(W.randomOpenSpot(where, margin)); };
    add(18, 'buffet', 3); add(8, 'bar', 3); add(4, 'pass', 3); add(8, 'tables', 3);
    p.push(new THREE.Vector3(140, 0, 136), new THREE.Vector3(170, 0, 128)); add(28, 'floor', 4);
    return p;
  });
  // the kitchen pass has the heat lamps' rail over all of it, so no open spot was ever found there and its four foods lay in
  // a heap at (0, 0, 0), inside each other: they have fixed places between the plates and the hot plate now
  [[222, -102], [226, -33], [207, -14], [216, 46]].forEach(([x, z], i) => pts[26 + i].set(x, 0, z));
  W.spawnPoints = pts;
}
