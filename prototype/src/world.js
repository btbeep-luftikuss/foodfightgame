// The Grand Kitchen at 1:40 scale (GDD 2.2, 9): the island, the back counter with sink,
// stove and fridge, the dining table and the whole floor are playable.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, COUNTER, FLOOR_Y, addBox, addCyl, clearColliders, setStep, groundHeight, rand, clamp, withSeed, table } from './core.js';
import { Stains, setSoap } from './stains.js';
import { DATA } from './crumb/data.js';
import { buildCrumb } from './crumb/build.js';
import { makeEnv, weld as indexed, cloneMat, bakeAO, contactShadows, detailed, juicy, ramp, rbox as softBox } from './look.js';
import { buildBackyard, BACKYARD_REGIONS } from './map-backyard.js';
import { buildTestWorld, TEST_REGIONS } from './map-test.js';
import { buildRestaurant, RESTAURANT_REGIONS } from './map-restaurant.js';

// ---------------------------------------------------------------------------
// Procedural textures (no image files).
export function canvasTex(w, h, draw, { repeat = null, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

// (0.94) The kitchen's planks: ten strips to 40 m, 80 m along the grain (plankUV lays it on by the metre).
// Calm honey tones; the fine grain on top is look.js `detailed`.
function butcherBlock(ctx, w, h) {
  const strips = 10, sh = h / strips;
  for (let i = 0; i < strips; i++) {
    const y = i * sh;
    let x = Math.random() * w * 0.4;
    const end = x + w;
    while (x < end - 1) { // staves, end to end
      const len = Math.min(end - x, w * (0.3 + Math.random() * 0.35)), l = end - x - len < w * 0.18 ? end - x : len;
      const hue = 32 + Math.random() * 5, sat = 38 + Math.random() * 7, li = 62 + Math.random() * 7;
      const lines = Array.from({ length: 9 }, () => [Math.random(), 1 + Math.random() * 3, 0.03 + Math.random() * 0.06, Math.random() * 6, 1 + Math.floor(Math.random() * 3)]);
      for (const ox of [0, -w]) { // (twice, so it runs on over the picture's edge)
        const g = ctx.createLinearGradient(0, y, 0, y + sh);
        g.addColorStop(0, `hsl(${hue},${sat}%,${li + 2}%)`); g.addColorStop(0.5, `hsl(${hue},${sat}%,${li}%)`); g.addColorStop(1, `hsl(${hue - 1},${sat + 2}%,${li - 3}%)`);
        ctx.fillStyle = g; ctx.fillRect(x + ox, y, l + 1, sh + 1);
        ctx.save(); ctx.beginPath(); ctx.rect(x + ox, y, l, sh); ctx.clip();
        for (const [v, lw, al, ph, k] of lines) { // long lazy grain
          ctx.strokeStyle = `rgba(122,66,24,${al})`; ctx.lineWidth = lw; ctx.beginPath();
          for (let q = -8; q <= l + 8; q += 16) ctx.lineTo(x + ox + q, y + v * sh + Math.sin(q * 0.012 * k + ph) * sh * 0.07);
          ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = 'rgba(96,50,18,0.5)'; ctx.fillRect(x + ox, y, 1.6, sh); // the joint, and light on the next edge
        ctx.fillStyle = 'rgba(255,238,205,0.3)'; ctx.fillRect(x + ox + 1.6, y, 1.6, sh);
      }
      x += l;
    }
    ctx.fillStyle = 'rgba(92,46,16,0.55)'; ctx.fillRect(0, y, w, 2);
    ctx.fillStyle = 'rgba(255,238,205,0.32)'; ctx.fillRect(0, y + 2, w, 2);
    ctx.fillStyle = 'rgba(92,46,16,0.12)'; ctx.fillRect(0, y + sh - 4, w, 4);
  }
}

// Four by four glazed tiles, 8 m each: cream and a soft teal, each a touch different, with a rounded lip.
function floorTiles(ctx, w, h) {
  const n = 4, s = w / n, g = s * 0.011;
  ctx.fillStyle = '#a8a294'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const light = (i + j) % 2, d = Math.random() * 5 - 2.5, x = i * s + g, y = j * s + g, q = s - g * 2;
    ctx.fillStyle = light ? `hsl(${37 + d},${36 + d}%,${77 + d * 0.6}%)` : `hsl(${184 + d * 1.5},${17 + d * 0.5}%,${41 + d * 0.9}%)`;
    ctx.beginPath(); ctx.roundRect(x, y, q, q, s * 0.035); ctx.fill();
    ctx.save(); ctx.clip();
    const cx = x + q * (0.3 + Math.random() * 0.4), cy = y + q * (0.3 + Math.random() * 0.4), gl = ctx.createRadialGradient(cx, cy, 0, cx, cy, q * 0.75);
    gl.addColorStop(0, light ? 'rgba(255,252,240,0.35)' : 'rgba(190,220,216,0.16)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl; ctx.fillRect(x, y, q, q);
    for (let k = 0; k < 4; k++) { // a drift of glaze
      ctx.strokeStyle = light ? 'rgba(170,140,100,0.07)' : 'rgba(225,240,236,0.06)'; ctx.lineWidth = 4 + Math.random() * 12;
      const a = Math.random() * q, b = Math.random() * q; ctx.beginPath(); ctx.moveTo(x - 10, y + a); ctx.bezierCurveTo(x + q * 0.3, y + a + 40, x + q * 0.6, y + b - 40, x + q + 10, y + b); ctx.stroke();
    }
    ctx.lineWidth = s * 0.022; // the lip: lit on two sides, in shade on the others
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.moveTo(x, y + q); ctx.lineTo(x, y); ctx.lineTo(x + q, y); ctx.stroke();
    ctx.strokeStyle = 'rgba(50,50,60,0.2)'; ctx.beginPath(); ctx.moveTo(x + q, y); ctx.lineTo(x + q, y + q); ctx.lineTo(x, y + q); ctx.stroke();
    ctx.restore();
  }
}

// Glazed brick tiles, 8 x 4 m, two across and four up.
function subwayTiles(ctx, w, h) {
  ctx.fillStyle = '#cfc8b8'; ctx.fillRect(0, 0, w, h);
  const tw = w / 2, th = h / 4, g = 3;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
    const li = 90 + Math.random() * 3.5, x0 = c * tw + (r % 2 ? tw / 2 : 0);
    for (const x of [x0, x0 - w]) {
      const G = ctx.createLinearGradient(0, r * th, 0, r * th + th);
      G.addColorStop(0, `hsl(42,38%,${li + 3}%)`); G.addColorStop(0.14, `hsl(42,32%,${li}%)`); G.addColorStop(0.86, `hsl(40,28%,${li - 1.5}%)`); G.addColorStop(1, `hsl(36,24%,${li - 9}%)`);
      ctx.fillStyle = G; ctx.beginPath(); ctx.roundRect(x + g, r * th + g, tw - g * 2, th - g * 2, 9); ctx.fill();
    }
  }
}

// The garden outside: sky, clouds, far hills, trees, a hedge and flower beds.
function gardenView(x, w, h) {
  const g = x.createLinearGradient(0, 0, 0, h * 0.66);
  g.addColorStop(0, '#5fb0ea'); g.addColorStop(0.7, '#b7def4'); g.addColorStop(1, '#f7efd2');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const blob = (cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  const sun = x.createRadialGradient(w * 0.2, h * 0.16, 0, w * 0.2, h * 0.16, h * 0.4);
  sun.addColorStop(0, 'rgba(255,250,220,1)'); sun.addColorStop(0.16, 'rgba(255,246,205,0.85)'); sun.addColorStop(1, 'rgba(255,240,190,0)');
  x.fillStyle = sun; x.fillRect(0, 0, w, h);
  for (const [cx, cy, s] of [[0.5, 0.17, 1], [0.8, 0.27, 0.75], [0.3, 0.36, 0.5]]) { // clouds, shaded underneath
    for (const [col, dy] of [['#cfe0ec', 0.018], ['#ffffff', 0]]) for (const [ox, oy, r] of [[-0.09, 0.02, 0.04], [-0.045, -0.015, 0.055], [0.01, -0.03, 0.065], [0.06, 0, 0.052], [0.1, 0.022, 0.034]]) blob(w * (cx + ox * s), h * (cy + oy * s + dy * s) , w * r * s * 0.72, col);
  }
  const hill = (y, amp, f, ph, c0, c1) => {
    const G = x.createLinearGradient(0, h * (y - amp), 0, h * (y + 0.2)); G.addColorStop(0, c0); G.addColorStop(1, c1); x.fillStyle = G;
    x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 60; i++) x.lineTo((i / 60) * w, h * (y - amp * Math.sin((i / 60) * f + ph))); x.lineTo(w, h); x.fill();
  };
  hill(0.62, 0.07, 5, 0.4, '#8fc0b4', '#a9cfae'); hill(0.69, 0.06, 4, 2.4, '#86bf72', '#a5cd77'); hill(0.77, 0.03, 6, 1, '#79b84f', '#98cc5c');
  const tree = (cx, by, s, c) => {
    x.fillStyle = '#8a5a34'; x.fillRect(cx - s * 0.08, by - s * 0.7, s * 0.16, s * 0.72);
    for (const [ox, oy, r] of [[-0.32, -0.85, 0.36], [0.32, -0.88, 0.36], [0, -1.2, 0.44], [0, -0.8, 0.4]]) blob(cx + ox * s, by + oy * s, r * s, c[0]);
    for (const [ox, oy, r] of [[-0.36, -0.95, 0.22], [0.2, -1.0, 0.2], [-0.08, -1.32, 0.26]]) blob(cx + ox * s, by + oy * s, r * s, c[1]);
  };
  tree(w * 0.12, h * 0.8, h * 0.3, ['#4f9a3e', '#76bd52']); tree(w * 0.88, h * 0.82, h * 0.36, ['#428c44', '#69b457']); tree(w * 0.67, h * 0.75, h * 0.17, ['#5aa648', '#86c960']);
  x.fillStyle = '#fbf6ea'; // a white fence
  for (let i = 0; i < 26; i++) { const fx = (i / 26) * w; x.beginPath(); x.moveTo(fx + 6, h * 0.86); x.lineTo(fx + 6, h * 0.75); x.lineTo(fx + w * 0.013, h * 0.735); x.lineTo(fx + w * 0.026 - 6, h * 0.75); x.lineTo(fx + w * 0.026 - 6, h * 0.86); x.fill(); }
  x.fillRect(0, h * 0.775, w, h * 0.014); x.fillRect(0, h * 0.825, w, h * 0.014);
  for (let i = 0; i < 70; i++) blob(Math.random() * w, h * (0.875 + Math.random() * 0.04), h * (0.025 + Math.random() * 0.02), ['#3f8a3c', '#4f9d42', '#62b04c'][i % 3]);
  x.fillStyle = '#5aa648'; x.fillRect(0, h * 0.9, w, h * 0.1);
  for (let i = 0; i < 120; i++) { // flowers
    const fx = Math.random() * w, fy = h * (0.86 + Math.random() * 0.13), r = h * 0.009 * (0.8 + Math.random() * 0.7), c = ['#ff7f6b', '#ffd55a', '#ffffff', '#f59ac0', '#a98be0'][i % 5];
    for (let k = 0; k < 5; k++) blob(fx + Math.cos(k * 1.257) * r, fy + Math.sin(k * 1.257) * r, r * 0.72, c);
    blob(fx, fy, r * 0.6, i % 5 === 1 ? '#c8791c' : '#ffdf6b');
  }
}

// Everything printed in the kitchen shares one picture, so all the labels are one material: [x, y, w, h] in it.
const PRINT = {
  cereal: [0, 0, 360, 576], cerealSide: [364, 0, 144, 576], milk: [512, 0, 256, 480], milkSide: [772, 0, 252, 480],
  can: [0, 580, 640, 220], pickle: [0, 804, 640, 130], jam: [644, 484, 380, 150], clock: [644, 640, 180, 180],
  art1: [828, 640, 196, 180], art2: [644, 824, 180, 196], note: [828, 824, 196, 196], butter: [0, 938, 320, 82],
  spice0: [324, 938, 60, 82], spice1: [387, 938, 60, 82], spice2: [450, 938, 60, 82], spice3: [513, 938, 60, 82], spice4: [576, 938, 60, 82],
};
function printSheet(ctx) {
  const FONT = '"Bagel Fat One", "Arial Black", sans-serif';
  const on = (k, fn) => { const [x, y, w, h] = PRINT[k]; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y); fn(ctx, w, h); ctx.restore(); };
  const grad = (x, y0, y1, ...c) => { const g = x.createLinearGradient(0, y0, 0, y1); c.forEach((k, i) => g.addColorStop(i / (c.length - 1), k)); return g; };
  const word = (x, t, cx, cy, size, fill, edge = null, lw = 0) => {
    x.font = `900 ${size}px ${FONT}`; x.textAlign = 'center'; x.lineJoin = 'round';
    if (edge) { x.strokeStyle = edge; x.lineWidth = lw || size * 0.2; x.strokeText(t, cx, cy); }
    x.fillStyle = fill; x.fillText(t, cx, cy);
  };
  const disc = (x, cx, cy, r, c, sy = 1) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, r, r * sy, 0, 0, 7); x.fill(); };
  const hoop = (x, cx, cy, r) => { // one cereal ring
    x.lineWidth = r * 0.72; x.strokeStyle = '#b8641c'; x.beginPath(); x.arc(cx, cy + r * 0.12, r, 0, 7); x.stroke();
    x.strokeStyle = '#f0a83c'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke();
    x.lineWidth = r * 0.2; x.strokeStyle = '#ffd98a'; x.beginPath(); x.arc(cx, cy, r * 1.05, 3.5, 5.2); x.stroke();
  };
  ctx.fillStyle = '#f4eee0'; ctx.fillRect(0, 0, 1024, 1024);
  on('cereal', (x, w, h) => {
    x.fillStyle = grad(x, 0, h, '#ffd23f', '#ffb21f', '#f98a1c'); x.fillRect(0, 0, w, h);
    x.save(); x.translate(w / 2, h * 0.62); // rays
    for (let i = 0; i < 18; i++) { x.rotate(Math.PI / 9); x.fillStyle = 'rgba(255,240,170,0.38)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-w * 0.1, -h); x.lineTo(w * 0.1, -h); x.fill(); }
    x.restore();
    x.fillStyle = '#d9281e'; x.beginPath(); x.moveTo(0, h * 0.07); x.quadraticCurveTo(w / 2, h * 0.015, w, h * 0.07); x.lineTo(w, h * 0.29); x.quadraticCurveTo(w / 2, h * 0.35, 0, h * 0.29); x.fill();
    x.fillStyle = '#a81620'; x.beginPath(); x.moveTo(0, h * 0.27); x.quadraticCurveTo(w / 2, h * 0.33, w, h * 0.27); x.lineTo(w, h * 0.29); x.quadraticCurveTo(w / 2, h * 0.35, 0, h * 0.29); x.fill();
    word(x, 'CRUNCH', w / 2, h * 0.215, w * 0.205, '#fff8ea', '#7c0f16', w * 0.035);
    word(x, "O's", w / 2, h * 0.43, w * 0.25, '#ffffff', '#c23a12', w * 0.05);
    const by = h * 0.72;
    disc(x, w / 2, h * 0.93, w * 0.34, 'rgba(160,60,0,0.28)', 0.16);
    x.fillStyle = grad(x, by, h * 0.94, '#3aa0b8', '#1d6d8e'); x.beginPath(); x.moveTo(w * 0.1, by); x.bezierCurveTo(w * 0.13, h * 0.9, w * 0.32, h * 0.94, w / 2, h * 0.94); x.bezierCurveTo(w * 0.68, h * 0.94, w * 0.87, h * 0.9, w * 0.9, by); x.fill();
    disc(x, w / 2, by, w * 0.4, '#5cc0d2', 0.23); disc(x, w / 2, by, w * 0.365, '#fffaf0', 0.21);
    for (let i = 0; i < 17; i++) { const a = i * 2.4, r = Math.sqrt((i + 0.5) / 17) * w * 0.29; hoop(x, w / 2 + Math.cos(a) * r, by - h * 0.012 + Math.sin(a) * r * 0.42, w * 0.043); }
    for (const [ox, oy] of [[0.24, 0.55], [0.76, 0.52], [0.62, 0.59], [0.38, 0.5]]) hoop(x, w * ox, h * oy, w * 0.045);
    x.fillStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.ellipse(w * 0.25, h * 0.82, w * 0.025, h * 0.045, 0.5, 0, 7); x.fill();
    disc(x, w * 0.83, h * 0.37, w * 0.1, '#2f9a57'); word(x, 'NEW', w * 0.83, h * 0.38, w * 0.066, '#fff');
  });
  on('cerealSide', (x, w, h) => {
    x.fillStyle = grad(x, 0, h, '#ffc933', '#f98a1c'); x.fillRect(0, 0, w, h);
    x.fillStyle = '#d9281e'; x.fillRect(0, h * 0.07, w, h * 0.22);
    x.save(); x.translate(w * 0.62, h * 0.18); x.scale(0.62, 1); word(x, 'CRUNCH', -w * 0.18, h * 0.02, w * 0.36, '#fff8ea'); x.restore();
    x.fillStyle = '#fff6e2'; x.beginPath(); x.roundRect(w * 0.12, h * 0.38, w * 0.76, h * 0.5, 8); x.fill();
    x.fillStyle = '#5a3a24'; x.fillRect(w * 0.2, h * 0.41, w * 0.6, 12);
    for (let i = 0; i < 11; i++) { x.fillRect(w * 0.2, h * (0.46 + i * 0.036), w * (0.26 + 0.1 * Math.sin(i * 5)), 5); x.fillRect(w * 0.66, h * (0.46 + i * 0.036), w * 0.14, 5); }
    for (const oy of [0.33, 0.94]) hoop(x, w / 2, h * oy, w * 0.09);
  });
  const drops = (x, w, h) => { x.fillStyle = grad(x, h * 0.5, h, '#4fa3dc', '#2566ad'); x.beginPath(); x.moveTo(0, h * 0.6); for (let i = 0; i <= 24; i++) x.lineTo((i / 24) * w, h * (0.6 + 0.035 * Math.sin((i / 24) * Math.PI * 4))); x.lineTo(w, h); x.lineTo(0, h); x.fill(); };
  on('milk', (x, w, h) => {
    x.fillStyle = '#f6f4ec'; x.fillRect(0, 0, w, h); drops(x, w, h);
    word(x, 'MILK', w / 2, h * 0.27, w * 0.31, '#2566ad');
    word(x, 'FRESH & COLD', w / 2, h * 0.35, w * 0.085, '#6fb4de');
    x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(w * 0.36, h * 0.6); x.lineTo(w * 0.64, h * 0.6); x.lineTo(w * 0.6, h * 0.87); x.quadraticCurveTo(w / 2, h * 0.895, w * 0.4, h * 0.87); x.fill(); // a glass of it
    x.fillStyle = 'rgba(150,200,235,0.6)'; x.fillRect(w * 0.355, h * 0.53, w * 0.29, h * 0.07); disc(x, w / 2, h * 0.6, w * 0.14, '#e8f3fa', 0.2);
    for (const [a, b, r] of [[0.2, 0.7, 0.035], [0.82, 0.68, 0.045], [0.16, 0.86, 0.05], [0.86, 0.85, 0.03]]) disc(x, w * a, h * b, w * r, '#ffffff');
  });
  on('milkSide', (x, w, h) => {
    x.fillStyle = '#f6f4ec'; x.fillRect(0, 0, w, h); drops(x, w, h);
    x.fillStyle = '#9dbbd2'; for (let i = 0; i < 9; i++) x.fillRect(w * 0.16, h * (0.14 + i * 0.045), w * (0.5 + 0.17 * Math.sin(i * 3)), 6);
    word(x, '1 L', w / 2, h * 0.8, w * 0.2, '#ffffff');
  });
  on('can', (x, w, h) => {
    x.fillStyle = grad(x, 0, h, '#d33a2c', '#b8231f'); x.fillRect(0, 0, w, h);
    x.fillStyle = '#f3c14b'; x.fillRect(0, 0, w, h * 0.05); x.fillRect(0, h * 0.95, w, h * 0.05);
    for (const c of [0.25, 0.75]) {
      disc(x, w * c, h * 0.5, h * 0.43, '#f3c14b'); disc(x, w * c, h * 0.5, h * 0.395, '#fbf0d6');
      word(x, 'BEANS', w * c, h * 0.47, h * 0.2, '#9c1d1b');
      for (let i = 0; i < 7; i++) { x.save(); x.translate(w * c + (i - 3) * h * 0.078, h * (0.66 + 0.035 * Math.sin(i * 2.4))); x.rotate(i * 1.1); disc(x, 0, 0, h * 0.054, '#8f3a1c', 0.62); disc(x, -h * 0.014, -h * 0.01, h * 0.018, '#d98a5a', 0.6); x.restore(); }
    }
    for (const c of [0, 0.5, 1]) for (const [dy, r] of [[0.32, 0.05], [0.5, 0.07], [0.68, 0.05]]) disc(x, w * c, h * dy, h * r, '#f3c14b');
  });
  on('pickle', (x, w, h) => {
    x.fillStyle = '#f7efd6'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#3f8a3a'; x.fillRect(0, 0, w, 15); x.fillRect(0, h - 15, w, 15);
    x.fillStyle = '#8fc25a'; x.fillRect(0, 18, w, 4); x.fillRect(0, h - 22, w, 4);
    for (const c of [0.25, 0.75]) word(x, 'PICKLES', w * c, h * 0.66, h * 0.42, '#2f7434');
    for (const c of [0, 0.5, 1]) { x.save(); x.translate(w * c, h / 2); x.rotate(-0.5); disc(x, 0, 0, h * 0.26, '#6fa83e', 0.45); disc(x, -4, -5, h * 0.17, '#a4cf66', 0.3); x.restore(); }
  });
  on('jam', (x, w, h) => { // (0.94: one label, laid twice round the jar: twice as sharp as two in the same space)
    x.fillStyle = '#fbf3e2'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#c8324a'; x.lineWidth = 6; x.strokeRect(w * 0.045, h * 0.075, w * 0.91, h * 0.85);
    word(x, 'JAM', w * 0.61, h * 0.68, h * 0.5, '#a3163a');
    x.save(); x.translate(w * 0.27, h * 0.28); x.scale(1.6, 1.6);
    x.fillStyle = '#d9283a'; x.beginPath(); x.moveTo(0, h * 0.34); x.bezierCurveTo(-h * 0.27, h * 0.12, -h * 0.2, -h * 0.04, 0, 0); x.bezierCurveTo(h * 0.2, -h * 0.04, h * 0.27, h * 0.12, 0, h * 0.34); x.fill();
    x.fillStyle = '#4a9a3c'; for (let i = 0; i < 5; i++) { x.save(); x.rotate((i - 2) * 0.62); x.beginPath(); x.ellipse(0, -h * 0.035, h * 0.028, h * 0.06, 0, 0, 7); x.fill(); x.restore(); }
    for (const [a, b] of [[-0.09, 0.09], [0.09, 0.09], [0, 0.13], [-0.05, 0.21], [0.06, 0.2]]) disc(x, h * a, h * b, 2, '#ffe39a');
    x.restore();
  });
  on('clock', (x, w, h) => {
    const c = w / 2; disc(x, c, c, c, '#fbf5e6'); x.fillStyle = '#fbf5e6'; x.fillRect(0, 0, w, h);
    x.save(); x.translate(c, c);
    for (let i = 0; i < 60; i++) { x.save(); x.rotate((i / 60) * Math.PI * 2); x.fillStyle = i % 5 ? '#b9ad98' : '#3d6f6a'; x.fillRect(-(i % 5 ? 1 : 2.5), -c * 0.9, i % 5 ? 2 : 5, c * (i % 5 ? 0.06 : 0.13)); x.restore(); }
    [[12, 0, -1], [3, 1, 0], [6, 0, 1], [9, -1, 0]].forEach(([n, a, b]) => word(x, String(n), a * c * 0.6, b * c * 0.6 + c * 0.1, c * 0.27, '#3d6f6a'));
    x.lineCap = 'round'; x.strokeStyle = '#33424a'; x.lineWidth = 7; x.beginPath(); x.moveTo(0, 0); x.lineTo(c * 0.42, -c * 0.25); x.stroke(); x.lineWidth = 5; x.beginPath(); x.moveTo(0, 0); x.lineTo(-c * 0.2, -c * 0.7); x.stroke();
    x.strokeStyle = '#d6402f'; x.lineWidth = 2; x.beginPath(); x.moveTo(-c * 0.12, -c * 0.14); x.lineTo(c * 0.55, c * 0.62); x.stroke(); disc(x, 0, 0, 7, '#d6402f'); x.restore();
  });
  on('art1', (x, w, h) => { // a still life: two pears
    x.fillStyle = '#8fb9b4'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8cfa0'; x.fillRect(0, h * 0.68, w, h);
    for (const [cx, s, c, d] of [[0.36, 1, '#c9c04a', '#a59a2c'], [0.64, 0.86, '#dd8a3c', '#b8622a']]) {
      disc(x, w * cx, h * 0.83, w * 0.17 * s, 'rgba(90,60,40,0.25)', 0.22);
      disc(x, w * cx, h * 0.66, w * 0.155 * s, d); disc(x, w * cx, h * 0.45, w * 0.09 * s, d); disc(x, w * cx - 5, h * 0.64, w * 0.135 * s, c); disc(x, w * cx - 4, h * 0.44, w * 0.075 * s, c);
      x.strokeStyle = '#6b4424'; x.lineWidth = 5; x.beginPath(); x.moveTo(w * cx, h * 0.38); x.lineTo(w * cx + 6, h * 0.24); x.stroke();
    }
  });
  on('art2', (x, w, h) => { // a sprig of herbs
    x.fillStyle = '#f6ead0'; x.fillRect(0, 0, w, h); x.strokeStyle = '#4f7f4a'; x.lineWidth = 5; x.beginPath(); x.moveTo(w * 0.5, h * 0.9); x.quadraticCurveTo(w * 0.42, h * 0.5, w * 0.55, h * 0.12); x.stroke();
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const u = i / 9, cy = h * (0.82 - u * 0.68), cx = w * (0.485 + 0.05 * Math.sin(u * 3 + 2)); x.save(); x.translate(cx, cy); x.rotate(s * (1.0 - u * 0.4)); x.fillStyle = s > 0 ? '#6fa85a' : '#558f4c'; x.beginPath(); x.ellipse(0, -w * 0.12, w * 0.05, w * 0.125 * (1 - u * 0.4), 0, 0, 7); x.fill(); x.restore(); }
  });
  on('note', (x, w, h) => { // a child's drawing, for the fridge
    x.fillStyle = '#fdfaf0'; x.fillRect(0, 0, w, h); x.fillStyle = '#9fd4ee'; x.fillRect(8, 8, w - 16, h * 0.5); x.fillStyle = '#8fcf5e'; x.fillRect(8, h * 0.7, w - 16, h * 0.26);
    disc(x, w * 0.2, h * 0.2, 17, '#ffd23f'); x.strokeStyle = '#ffd23f'; x.lineWidth = 5; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(w * 0.2 + Math.cos(i * 0.785) * 23, h * 0.2 + Math.sin(i * 0.785) * 23); x.lineTo(w * 0.2 + Math.cos(i * 0.785) * 33, h * 0.2 + Math.sin(i * 0.785) * 33); x.stroke(); }
    x.fillStyle = '#f07a5a'; x.fillRect(w * 0.45, h * 0.46, w * 0.36, h * 0.3); x.fillStyle = '#b5443a'; x.beginPath(); x.moveTo(w * 0.4, h * 0.48); x.lineTo(w * 0.63, h * 0.24); x.lineTo(w * 0.86, h * 0.48); x.fill();
    x.fillStyle = '#6b4424'; x.fillRect(w * 0.58, h * 0.6, w * 0.1, h * 0.16);
  });
  on('butter', (x, w, h) => {
    x.fillStyle = '#f8f1dc'; x.fillRect(0, 0, w, h); x.fillStyle = '#3f86b8'; x.fillRect(0, 0, w, h * 0.13); x.fillRect(0, h * 0.87, w, h * 0.13);
    word(x, 'BUTTER', w / 2, h * 0.68, h * 0.5, '#2f6f9f');
  });
  [['#b5471b', 'PAPRIKA'], ['#c98d14', 'CURRY'], ['#6b8e23', 'BASIL'], ['#7a3b1b', 'CLOVE'], ['#c2410c', 'CHILI']].forEach(([c, t], i) => on('spice' + i, (x, w, h) => {
    x.fillStyle = '#fbf5e6'; x.fillRect(0, 0, w, h); x.fillStyle = c; x.fillRect(0, 0, w, h * 0.16); x.fillRect(0, h * 0.84, w, h * 0.16); disc(x, w / 2, h * 0.38, w * 0.17, c); word(x, t, w / 2, h * 0.7, w * 0.17, '#4a3a2c');
  }));
}

function softSpot(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

function shaftTex(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,240,205,0.9)'); g.addColorStop(1, 'rgba(255,240,205,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const s = ctx.createLinearGradient(0, 0, w, 0);
  s.addColorStop(0, 'rgba(0,0,0,1)'); s.addColorStop(0.2, 'rgba(0,0,0,0)'); s.addColorStop(0.8, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = s; ctx.fillRect(0, 0, w, h);
}

export const SOFT_SPOT = () => canvasTex(64, 64, softSpot, { srgb: false });

// Bake a colour (or a colour picked per vertex position) into a geometry for the vertex-coloured
// giant-food materials, so every giant food merges into a couple of draw calls.
const _col = new THREE.Color(), _col2 = new THREE.Color(), _gv = new THREE.Vector3();
export function paint(geo, color) {
  const pos = geo.attributes.position, n = pos.count, arr = new Float32Array(n * 3);
  const fn = typeof color === 'function' ? color : null, P = pos.isInterleavedBufferAttribute ? null : pos.array;
  if (!fn) _col.set(color);
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    if (fn) { if (P) fn(P[j], P[j + 1], P[j + 2], _col); else fn(pos.getX(i), pos.getY(i), pos.getZ(i), _col); }
    arr[j] = _col.r; arr[j + 1] = _col.g; arr[j + 2] = _col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
// A colour by its name, read once (painting asks for the same few colours a hundred thousand times).
const HUES = new Map();
const hue = (name) => { let c = HUES.get(name); if (!c) HUES.set(name, c = new THREE.Color(name)); return c; };
export const mixHex = (a, b, t, out) => out.copy(hue(a)).lerp(hue(b), clamp(t, 0, 1));
// Deterministic bumpiness from a position (same point, same bump), for lumpy fruit and florets.
const bump = (x, y, z) => Math.sin(x * 3.1 + y * 1.7) * Math.sin(y * 2.3 - z * 2.9) * Math.sin(z * 1.9 + x * 2.2);
export function lumpy(geo, amount) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _gv.fromBufferAttribute(p, i);
    _gv.multiplyScalar(1 + amount * bump(_gv.x, _gv.y, _gv.z));
    p.setXYZ(i, _gv.x, _gv.y, _gv.z);
  }
  return smoothNormals(geo); // (0.94: no facets, no seam)
}
// (0.52) A tube along a curve that tapers shut at both ends (a banana, a croissant): an open tube's
// ends were holes you could see into. `shape` is how fast it fattens from the tips.
export function closedTube(points, radius, segs = 36, radial = 14, shape = 0.6) {
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, segs, radius, radial, false);
  const pos = g.attributes.position;
  for (let i = 0, c; i < pos.count; i++) {
    const u = Math.floor(i / (radial + 1)) / segs;
    const taper = u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** shape;
    if (i % (radial + 1) === 0) c = curve.getPointAt(clamp(u, 0, 1));
    pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * taper, c.y + (pos.getY(i) - c.y) * taper, c.z + (pos.getZ(i) - c.z) * taper);
  }
  g.computeVertexNormals();
  return g;
}
// ---------------------------------------------------------------------------
// (0.94) What the kitchen is built from: painted shapes for a handful of shared materials.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rgb = (c) => (Array.isArray(c) ? c : [hue(c).r, hue(c).g, hue(c).b]); // as light
// A closed shape: drawn from outside only (_twoSided looks at the type three.js gives a shape).
const solid = (g) => { g.type = 'BufferGeometry'; g.parameters = undefined; return g; };
const place = (g, x = 0, y = 0, z = 0, ry = 0) => { if (ry) g.rotateY(ry); return g.translate(x, y, z); };
// A shape made here. Turning, moving, copying and measuring it are plain sums over its numbers: a map puts a few
// hundred thousand corners in place as it loads, and three.js goes corner by corner.
class Geo extends THREE.BufferGeometry {
  applyMatrix4(M) {
    const e = M.elements, P = this.attributes.position.array, N = this.attributes.normal?.array, n = P.length;
    for (let i = 0; i < n; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      P[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    if (N && !(e[0] === 1 && e[5] === 1 && e[10] === 1)) {
      const m = _m3.getNormalMatrix(M).elements;
      for (let i = 0; i < n; i += 3) {
        const x = N[i], y = N[i + 1], z = N[i + 2], a = m[0] * x + m[3] * y + m[6] * z, b = m[1] * x + m[4] * y + m[7] * z, c = m[2] * x + m[5] * y + m[8] * z, l = Math.sqrt(a * a + b * b + c * c) || 1;
        N[i] = a / l; N[i + 1] = b / l; N[i + 2] = c / l;
      }
    }
    this.boundingBox = this.boundingSphere = null;
    return this;
  }
  translate(x, y, z) {
    const P = this.attributes.position.array;
    for (let i = 0; i < P.length; i += 3) { P[i] += x; P[i + 1] += y; P[i + 2] += z; }
    this.boundingBox = this.boundingSphere = null;
    return this;
  }
  toNonIndexed() {
    if (!this.index) return this;
    const I = this.index.array, n = I.length, g = new Geo();
    for (const k in this.attributes) {
      const { array: A, itemSize: s } = this.attributes[k], B = new Float32Array(n * s);
      for (let i = 0, j = 0; i < n; i++) for (let c = 0, q = I[i] * s; c < s; c++) B[j++] = A[q++];
      g.setAttribute(k, new THREE.BufferAttribute(B, s));
    }
    return g;
  }
  computeBoundingBox() {
    const P = this.attributes.position.array; let a = Infinity, b = Infinity, c = Infinity, d = -Infinity, e = -Infinity, f = -Infinity;
    for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; if (z < c) c = z; if (z > f) f = z; }
    this.boundingBox ??= new THREE.Box3(); this.boundingBox.min.set(a, b, c); this.boundingBox.max.set(d, e, f);
  }
  computeBoundingSphere() {
    if (!this.boundingBox) this.computeBoundingBox();
    const P = this.attributes.position.array, s = this.boundingSphere ??= new THREE.Sphere(), { x, y, z } = this.boundingBox.getCenter(s.center); let r = 0;
    for (let i = 0; i < P.length; i += 3) { const a = P[i] - x, b = P[i + 1] - y, c = P[i + 2] - z, q = a * a + b * b + c * c; if (q > r) r = q; }
    s.radius = Math.sqrt(r);
  }
}
const _m3 = new THREE.Matrix3();
const blank = (n, tris = 0) => { // n corners; tris: how many triangles share them (0: three corners each)
  const g = new Geo();
  for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
  if (tris) g.setIndex(new THREE.BufferAttribute(new Uint32Array(tris * 3), 1));
  return g;
};
const triangles = () => ({ P: [], N: [], C: [], U: [] });
function fromTris(T) {
  const g = blank(T.P.length / 3), A = g.attributes;
  A.position.array.set(T.P); A.normal.array.set(T.N); A.uv.array.set(T.U); A.color.array.set(T.C);
  return g;
}
// Several painted shapes as one (corners without a colour are white).
export function join(list) {
  list = list.flat(Infinity);
  let n = 0, t = 0; for (const g of list) { const m = g.attributes.position.count; n += m; t += g.index ? g.index.count : m; }
  const out = blank(n, t / 3), I = out.index.array, to = ['position', 'normal', 'uv', 'color'].map((k) => [k, out.attributes[k].array, out.attributes[k].itemSize]);
  n = t = 0;
  for (const g of list) {
    const m = g.attributes.position.count, ix = g.index?.array;
    if (ix) for (let i = 0; i < ix.length; i++) I[t++] = ix[i] + n; else for (let i = 0; i < m; i++) I[t++] = n + i;
    for (const [k, A, s] of to) { const B = g.attributes[k]?.array; if (B) A.set(B, n * s); else if (k === 'color') A.fill(1, n * s, (n + m) * s); }
    n += m;
  }
  return out;
}
// look.js's rounded box, stretched from one that is kept: the same corners, a tenth of the sums.
const _soft = {};
function rbox(w, h, d, r = null, seg = 1) {
  const T = _soft[seg] ||= (() => { // (each face a grid of its own corners, in a box's order of faces)
    const g = softBox(4, 4, 4, 1, seg), P = g.attributes.position.array, M = g.attributes.normal.array, at = new Map(), N = [], S = [], I = [], per = P.length / 18;
    for (let i = 0; i < P.length / 3; i++) {
      const k = [Math.floor(i / per), ...[0, 1, 2].map((c) => Math.round(P[i * 3 + c] * 1e4))].join();
      if (!at.has(k)) { at.set(k, N.length / 3); for (let c = 0; c < 3; c++) { N.push(M[i * 3 + c]); S.push(Math.sign(P[i * 3 + c] - M[i * 3 + c])); } }
      I.push(at.get(k));
    }
    return { N, S, I };
  })();
  const R = Math.min(r ?? Math.min(0.8, Math.max(0.12, 0.05 * Math.min(w, h, d))), w * 0.499, h * 0.499, d * 0.499);
  const n = T.N.length / 3, g = blank(n, T.I.length / 3), P = g.attributes.position.array, U = g.attributes.uv.array, H = [w / 2, h / 2, d / 2], per = n / 6;
  g.attributes.normal.array.set(T.N); g.attributes.color.array.fill(1); g.index.array.set(T.I);
  for (let i = 0; i < n; i++) {
    const j = i * 3, f = Math.floor(i / per); // (faces: +x -x +y -y +z -z)
    for (let k = 0; k < 3; k++) P[j + k] = T.S[j + k] * (H[k] - R) + T.N[j + k] * R;
    const a = f < 2 ? 2 : 0, q = f === 0 || f === 5 ? -1 : 1;
    U[i * 2] = 0.5 + (q * P[j + a]) / (2 * H[a]); U[i * 2 + 1] = f === 2 ? 0.5 - P[j + 2] / (2 * H[2]) : f === 3 ? 0.5 + P[j + 2] / (2 * H[2]) : 0.5 + P[j + 1] / (2 * H[1]);
  }
  return g;
}
// The same box with nothing spent on its flat sides: k 1 one slanted strip an edge (44 triangles), 2 two (92), 3 (156),
// shaded round. For everything that needs no picture on its faces (its u and v are only roughly laid).
const _chips = {};
export function chip(w, h, d, r = null, k = 1) {
  const T = _chips[k] ||= (() => {
    const N = [], S = [], I = [], id = new Map();
    const at = (q, u) => { const key = `${q}|${u}`; if (!id.has(key)) { id.set(key, N.length / 3); const m = u.map((v, i) => q[i] * Math.sin((v / k) * Math.PI / 2)), l = Math.hypot(...m); N.push(...m.map((v) => v / l)); S.push(...q); } return id.get(key); };
    const tri = (...c) => { // wound to face outwards
      const [p, q, o] = c.map((i) => [0, 1, 2].map((j) => S[i * 3 + j] + N[i * 3 + j] * 0.3)), u = q.map((v, i) => v - p[i]), v = o.map((x, i) => x - p[i]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      I.push(...(f[0] * p[0] + f[1] * p[1] + f[2] * p[2] > 0 ? c : [c[0], c[2], c[1]]));
    };
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3, c = (a + 2) % 3, set = (x, y, z) => { const q = [0, 0, 0]; q[a] = x; q[b] = y; q[c] = z; return q; };
      for (const f of [-1, 1]) { const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([y, z]) => at(set(f, y, z), set(k, 0, 0))); tri(e[0], e[1], e[2]); tri(e[0], e[2], e[3]); }
      for (const y of [-1, 1]) for (const z of [-1, 1]) for (let i = 0; i < k; i++) { const e = [[-1, i], [1, i], [1, i + 1], [-1, i + 1]].map(([x, j]) => at(set(x, y, z), set(0, k - j, j))); tri(e[0], e[1], e[2]); tri(e[0], e[2], e[3]); }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let i = 0; i < k; i++) for (let j = 0; j < k - i; j++) {
      const g = (u, v) => at([x, y, z], [u, v, k - u - v]); tri(g(i, j), g(i + 1, j), g(i, j + 1)); if (i + j < k - 1) tri(g(i + 1, j), g(i + 1, j + 1), g(i, j + 1));
    }
    return { N, S, I };
  })();
  const R = Math.min(r ?? Math.min(0.8, Math.max(0.12, 0.05 * Math.min(w, h, d))), w * 0.499, h * 0.499, d * 0.499), n = T.N.length / 3;
  const g = blank(n, T.I.length / 3), P = g.attributes.position.array, U = g.attributes.uv.array, H = [w / 2, h / 2, d / 2];
  g.attributes.normal.array.set(T.N); g.attributes.color.array.fill(1); g.index.array.set(T.I);
  for (let i = 0; i < n; i++) {
    for (let c = 0, j = i * 3; c < 3; c++, j++) P[j] = T.S[j] * (H[c] - R) + T.N[j] * R;
    const up = Math.abs(T.N[i * 3 + 1]) > 0.6, a = Math.abs(T.N[i * 3]) > 0.6 ? 2 : 0, b = up ? 2 : 1; U[i * 2] = 0.5 + P[i * 3 + a] / (2 * H[a]); U[i * 2 + 1] = 0.5 + P[i * 3 + b] / (2 * H[b]);
  }
  return g;
}
// Leave out the triangles nobody can see: gone(x, y, z) says whether a corner is out of sight; all three, and it goes.
// (So do triangles squashed to nothing.)
function trim(g, gone) {
  const P = g.attributes.position.array, I = g.index.array, off = new Uint8Array(P.length / 3), J = [];
  for (let i = 0; i < off.length; i++) off[i] = gone && gone(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) ? 1 : 0;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i], b = I[i + 1], c = I[i + 2]; if (off[a] && off[b] && off[c]) continue;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    if ((uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2 < 1e-9) continue;
    J.push(a, b, c);
  }
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(J), 1));
  return g;
}
// Turned on a lathe: pts [radius, height, colour] go up the outside, over the top and down the inside. Corners
// sharper than 40 degrees stay crisp; the same point twice in two colours makes a clean band.
export function turn(pts, n = 32) {
  const segs = [];
  let last = hue(pts.find((p) => p[2])?.[2] || '#ffffff'), len = 0, count = 0;
  const Q = pts.map((p) => { if (p[2]) last = hue(p[2]); return [p[0], p[1], last]; });
  for (let i = 0; i + 1 < Q.length; i++) {
    const a = Q[i], b = Q[i + 1], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy);
    if (l > 1e-5) { segs.push({ a, b, n: [dy / l, -dr / l], v0: len, v1: len + l }); len += l; count += (a[0] > 1e-5) + (b[0] > 1e-5); }
  }
  const soft = (s, t) => { if (!t || s.n[0] * t.n[0] + s.n[1] * t.n[1] < 0.76) return s.n; const x = s.n[0] + t.n[0], y = s.n[1] + t.n[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  const C = new Float32Array(n + 1), S = new Float32Array(n + 1); for (let i = 0; i <= n; i++) { const a = ((i % n) / n) * Math.PI * 2; C[i] = Math.cos(a); S[i] = Math.sin(a); }
  const g = blank(segs.length * 2 * (n + 1), count * n), P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, K = g.attributes.color.array, I = g.index.array; let v = 0, t = 0;
  segs.forEach((s, i) => {
    for (const [p, m, w] of [[s.a, soft(s, segs[i - 1]), s.v0], [s.b, soft(s, segs[i + 1]), s.v1]]) for (let k = 0; k <= n; k++, v++) {
      const j = v * 3, c = C[k], q = S[k], h = p[2];
      P[j] = p[0] * c; P[j + 1] = p[1]; P[j + 2] = p[0] * q; N[j] = m[0] * c; N[j + 1] = m[1]; N[j + 2] = m[0] * q; K[j] = h.r; K[j + 1] = h.g; K[j + 2] = h.b;
      U[v * 2] = 1 - k / n; U[v * 2 + 1] = w / len;
    }
    const a = v - 2 * (n + 1), b = v - n - 1;
    for (let k = 0; k < n; k++) {
      if (s.a[0] > 1e-5) { I[t++] = a + k; I[t++] = b + k; I[t++] = a + k + 1; }
      if (s.b[0] > 1e-5) { I[t++] = a + k + 1; I[t++] = b + k; I[t++] = b + k + 1; }
    }
  });
  return g;
}
// A flat front built inwards from its edge: rings [inset, depth, colour] (a cupboard door, a picture frame, a
// wall panel), facing +z round the origin. open: leave the middle out.
function panel(w, h, rings, open = false) {
  const quads = (rings.length - 1) * 4 + (open ? 0 : 1), g = blank(quads * 4, quads * 2), P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, K = g.attributes.color.array, I = g.index.array; let v = 0;
  const put = ([i, z, c], k, nx, ny, nz) => {
    const j = v * 3, x = (k === 1 || k === 2 ? 1 : -1) * (w / 2 - i), y = (k > 1 ? 1 : -1) * (h / 2 - i), q = hue(c), d = ny < -0.4 ? 0.8 : 1; // (darker underneath)
    P[j] = x; P[j + 1] = y; P[j + 2] = z; N[j] = nx; N[j + 1] = ny; N[j + 2] = nz; K[j] = q.r * d; K[j + 1] = q.g * d; K[j + 2] = q.b * d; U[v * 2] = 0.5 + x / w; U[v * 2 + 1] = 0.5 + y / h; v++;
  };
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < 4; k++) {
    const a = rings[i], b = rings[i + 1], q = (k + 1) % 4, dz = b[1] - a[1], di = b[0] - a[0], l = Math.hypot(dz, di) || 1;
    const nx = k === 1 ? dz / l : k === 3 ? -dz / l : 0, ny = k === 2 ? dz / l : k === 0 ? -dz / l : 0, nz = di / l; // (which way the step faces)
    put(a, k, nx, ny, nz); put(a, q, nx, ny, nz); put(b, q, nx, ny, nz); put(b, k, nx, ny, nz);
  }
  if (!open) for (let k = 0; k < 4; k++) put(rings[rings.length - 1], k, 0, 0, 1);
  for (let i = 0; i < quads; i++) I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  return g;
}
// A round bar on two short posts, standing out from +z: a cupboard's handle. (along y; `flat` lays it along x)
function handle(len, r, out, color, flat = false) {
  const g = join([paint(new THREE.CapsuleGeometry(r, len - r * 2, 1, 5).translate(0, 0, out), color),
    ...[-1, 1].map((s) => paint(new THREE.CylinderGeometry(r * 0.7, r * 0.9, out, 4, 1, true).rotateX(Math.PI / 2).translate(0, s * (len / 2 - r * 2.4), out / 2), color))]);
  return flat ? g.rotateZ(Math.PI / 2) : g;
}
// A curve followed from point to point, without first measuring how long it is.
class Bend extends THREE.CatmullRomCurve3 {
  getPointAt(u, to) { return this.getPoint(u, to); }
  getTangentAt(u, to) { return this.getTangent(u, to); }
}
// A bent wire with round ends: hooks, arms, cooling racks.
function wire(points, r, color, segs = 14, radial = 6) {
  const c = new Bend(points), ends = [points[0], points[points.length - 1]];
  return paint(join([new THREE.TubeGeometry(c, segs, r, radial, false), ...ends.map((e) => new THREE.SphereGeometry(r, radial, 2).translate(e.x, e.y, e.z))]), color);
}
// A square post with its four long edges rounded off (an eighth of rbox's triangles: legs, rails).
function post(w, h, d, r, color) {
  const X = w / 2, Z = d / 2, q = [[X, Z - r, 1, 0], [X, r - Z, 1, 0], [X - r, -Z, 0, -1], [r - X, -Z, 0, -1], [-X, r - Z, -1, 0], [-X, Z - r, -1, 0], [r - X, Z, 0, 1], [X - r, Z, 0, 1]];
  const T = triangles(), put = ([x, z, a, b], y, up = 0) => { T.P.push(x, y, z); T.N.push(up ? 0 : a, up, up ? 0 : b); T.C.push(1, 1, 1); T.U.push(0, 0); }, H = h / 2;
  for (let i = 0; i < 8; i++) { const a = q[i], b = q[(i + 1) % 8]; put(a, -H); put(b, -H); put(b, H); put(a, -H); put(b, H); put(a, H); }
  for (let i = 1; i < 7; i++) { put(q[0], H, 1); put(q[i], H, 1); put(q[i + 1], H, 1); put(q[0], -H, -1); put(q[i + 1], -H, -1); put(q[i], -H, -1); }
  return paint(fromTris(T), color);
}
// A burner's long coil: a flat spiral from q0 out to q1, domed at both ends and open underneath, where nobody looks.
function coilGeo(q0, q1, turns, tube, n, sides) {
  const g = new THREE.BufferGeometry(), P = [], N = [], U = [], I = [], W = sides + 1, A = turns * Math.PI * 2, rows = [];
  for (const [u, k] of [[0, 1], [0, 0.72], [0, 0.35]]) rows.push([u, -k]);
  for (let i = 0; i <= n; i++) rows.push([i / n, 0]);
  for (const k of [0.35, 0.72, 1]) rows.push([1, k]);
  for (const [u, e] of rows) {
    const a = u * A, q = q0 + (q1 - q0) * u, c = Math.cos(a), d = Math.sin(a), k = (q1 - q0) / A;
    let tx = k * c - q * d, tz = k * d + q * c; const l = Math.hypot(tx, tz); tx /= l; tz /= l; // which way it runs here
    const s = Math.sqrt(1 - e * e);
    for (let j = 0; j <= sides; j++) {
      const f = -0.8 + (j / sides) * (Math.PI + 1.6), o = Math.cos(f) * s, y = Math.sin(f) * s; // across, up
      const nx = tz * o + tx * e, nz = -tx * o + tz * e;
      P.push(c * q + nx * tube, y * tube, d * q + nz * tube); N.push(nx, y, nz); U.push(0.5 + 0.48 * y, 0.5); // (u: from its underside to its top: how it glows)
    }
  }
  for (let r = 0; r + 1 < rows.length; r++) for (let j = 0; j < sides; j++) { const a = r * W + j, b = a + W; I.push(a, a + 1, b, a + 1, b + 1, b); }
  g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return join([g]);
}
// How red-hot metal glows (0.94): deep red underneath, orange along the top; as it heats up its own grey goes (what it
// reflected on top of the glow washed it out to salmon pink).
let glowTex = null;
function hotMap() {
  if (glowTex) return glowTex;
  const d = new Uint8Array(16 * 4), c = new THREE.Color();
  for (let i = 0; i < 16; i++) { ramp(['#520400', '#8c0f02', '#c22b04', '#e85208', '#ff7a1a'], i / 15, c).convertLinearToSRGB(); d.set([c.r * 255, c.g * 255, c.b * 255, 255], i * 4); }
  glowTex = new THREE.DataTexture(d, 16, 1); glowTex.colorSpace = THREE.SRGBColorSpace; glowTex.magFilter = glowTex.minFilter = THREE.LinearFilter; glowTex.needsUpdate = true; glowTex.userData = { shared: true };
  return glowTex;
}
const COLD = new THREE.Color('#45424a'), HOT = new THREE.Color('#0c0302');
// Every map is drawn from one stream of random numbers that all players share. A piece the maps have in common takes
// the same count from it as it always did (n), however it is modelled now: nothing else in a map moves.
function steady(n, fn) {
  for (let i = 1; i < n; i++) Math.random();
  return withSeed(Math.floor(Math.random() * 4294967296), fn);
}
const block = (w, h, d, r, color, seg = 1) => paint(chip(w, h, d, r, seg), color);
export const slab = (w, h, d, color) => paint(new THREE.BoxGeometry(w, h, d), color); // (plain: for small or far things)
// Butcher block laid on by the metre, wrapping over the edges of the top as real strips do. tint: a deeper wood.
export function plank(geo, tint = '#ffffff', { across = 40, along = 80, ox = 0, oz = 0, turn: q = false } = {}) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv; geo.computeBoundingBox();
  const T = geo.boundingBox.max.y;
  for (let i = 0; i < p.count; i++) {
    const dy = T - p.getY(i), nx = n.getX(i), nz = n.getZ(i), x = p.getX(i) + ox + (Math.abs(nx) > 0.05 ? Math.sign(nx) * dy : 0), z = p.getZ(i) + oz + (Math.abs(nz) > 0.05 ? Math.sign(nz) * dy : 0);
    if (q) uv.setXY(i, z / along, x / across); else uv.setXY(i, x / along, z / across);
  }
  return paint(geo, tint);
}
// Lay a shape's own 0..1 picture coordinates on one of the printed pictures.
function printOn(geo, key, u0 = 0, u1 = 1) {
  const [x, y, w, h] = PRINT[key], uv = geo.attributes.uv, e = 1.5; // (a hair inside, so the next picture never shows)
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + e + (u0 + uv.getX(i) * (u1 - u0)) * (w - e * 2)) / 1024, 1 - (y + e + (1 - uv.getY(i)) * (h - e * 2)) / 1024);
  return paint(geo, '#ffffff');
}
// A printed carton: front and back, two sides, plain ends.
function carton(w, h, d, front, side, r = 0.22, end = null) { // end: [from, to] up the front picture, for its top and bottom
  const g = rbox(w, h, d, r), uv = g.attributes.uv, per = uv.count / 6;
  for (let f = 0; f < 6; f++) { // (rbox keeps a box's face order: +x -x +y -y +z -z)
    const [x, y, W, H] = PRINT[f < 2 || (f < 4 && !end) ? side : front];
    for (let i = f * per; i < (f + 1) * per; i++) {
      const v = f !== 2 && f !== 3 ? uv.getY(i) : end ? end[0] + uv.getY(i) * (end[1] - end[0]) : 0.985;
      uv.setXY(i, (x + 2 + uv.getX(i) * (W - 4)) / 1024, 1 - (y + 2 + (1 - v) * (H - 4)) / 1024);
    }
  }
  return paint(g, '#ffffff');
}
// One smooth normal for all corners in the same place (three.js leaves facets and seams).
function smoothNormals(geo) {
  const P = geo.attributes.position.array, ix = geo.index?.array, n = P.length / 3, at = new Int32Array(n), size = 1 << Math.ceil(Math.log2(n * 2 + 2)), slot = new Int32Array(size).fill(-1), first = new Int32Array(n);
  let used = 0;
  for (let i = 0; i < n; i++) { // corners closer than 2.5 mm are one
    const a = Math.round(P[i * 3] * 400), b = Math.round(P[i * 3 + 1] * 400), c = Math.round(P[i * 3 + 2] * 400);
    let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (size - 1), q;
    while ((q = slot[h]) >= 0) { const f = first[q] * 3; if (Math.round(P[f] * 400) === a && Math.round(P[f + 1] * 400) === b && Math.round(P[f + 2] * 400) === c) break; h = (h + 1) & (size - 1); }
    if (q < 0) { q = slot[h] = used++; first[q] = i; }
    at[i] = q;
  }
  const S = new Float32Array(used * 3), N = new Float32Array(n * 3), m = ix ? ix.length : n;
  for (let t = 0; t < m; t += 3) {
    const i = ix ? ix[t] : t, j = ix ? ix[t + 1] : t + 1, k = ix ? ix[t + 2] : t + 2, ax = P[i * 3], ay = P[i * 3 + 1], az = P[i * 3 + 2];
    const ux = P[j * 3] - ax, uy = P[j * 3 + 1] - ay, uz = P[j * 3 + 2] - az, vx = P[k * 3] - ax, vy = P[k * 3 + 1] - ay, vz = P[k * 3 + 2] - az, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const c of [at[i] * 3, at[j] * 3, at[k] * 3]) { S[c] += x; S[c + 1] += y; S[c + 2] += z; }
  }
  for (let i = 0; i < n; i++) { const q = at[i] * 3, l = Math.sqrt(S[q] ** 2 + S[q + 1] ** 2 + S[q + 2] ** 2) || 1; N[i * 3] = S[q] / l; N[i * 3 + 1] = S[q + 1] / l; N[i * 3 + 2] = S[q + 2] / l; }
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return geo;
}
const _balls = {};
const ball = (r, k = 2) => (_balls[k] ||= weld(new THREE.IcosahedronGeometry(1, k))).clone().scale(r, r, r); // (even triangles, for lumpy things)
// The same shape with one corner where several met in one place (for smooth shapes without a picture).
function weld(geo) {
  const P = geo.attributes.position.array, at = new Map(), Q = [], I = [];
  for (let i = 0; i < P.length; i += 3) {
    const k = `${Math.round(P[i] * 1e4)},${Math.round(P[i + 1] * 1e4)},${Math.round(P[i + 2] * 1e4)}`; let q = at.get(k);
    if (q === undefined) { at.set(k, q = Q.length / 3); Q.push(P[i], P[i + 1], P[i + 2]); }
    I.push(q);
  }
  const g = blank(Q.length / 3, I.length / 3); g.attributes.position.array.set(Q); g.attributes.normal.array.set(Q); g.attributes.color.array.fill(1); g.index.array.set(I);
  return g;
}
// Move every corner of a shape: fn(vector) changes it in place.
function shape(geo, fn) {
  const P = geo.attributes.position.array;
  for (let i = 0; i < P.length; i += 3) { _gv.set(P[i], P[i + 1], P[i + 2]); fn(_gv); P[i] = _gv.x; P[i + 1] = _gv.y; P[i + 2] = _gv.z; }
  return smoothNormals(geo);
}
// A curled leaf from the origin along +z: len long, w wide, rising `up` then falling `down`.
function leafGeo(len, w, up, down, c0 = '#6fb944', c1 = '#2f7a38', fold = 0.15, k0 = 6) {
  const g = new THREE.PlaneGeometry(1, 1, 2, k0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getY(i) + 0.5, s = p.getX(i) * 2, k = w * Math.sin(Math.PI * Math.min(1, u * 0.84 + 0.16)) ** 0.8 * (1 - u * 0.2);
    p.setXYZ(i, s * k * 0.5, up * Math.sin(u * 1.9) - down * u * u + Math.abs(s) * fold * k, u * len);
  }
  g.computeVertexNormals();
  return paint(g, (x, y, z, c) => { c.set(c0).lerp(hue(c1), clamp(z / len, 0, 1) * 0.75 + (Math.abs(x) < w * 0.05 ? -0.0 : 0.18)); });
}
const doorRings = (e, c = SAGE) => [[0, 0, c.deep], [0, 0.42, c.mid], [0.2, 0.62, c.lit], [e, 0.62, c.mid], [e + 0.42, 0.2, c.deep], [e + 1.4, 0.45, c.mid]];
const SAGE = { lit: '#9dc0b4', mid: '#7fa99c', deep: '#4d756c' }, CREAM = { lit: '#fbf4e4', mid: '#efe5cf', deep: '#bfae90' }, MINT = { lit: '#cfdccb', mid: '#bccdbb', deep: '#92a793' };
const STEEL = '#cdd4da', BRASS = '#d8ac52', COPPER = '#cf8256', IRON = '#34323a', WALNUT = '#9a6238', WALNUT2 = '#7d4a28';
// Crockery and tools, each one painted shape standing on (or hanging from) y 0.
const CHINA = '#f3ece0';
// far: a simple one, for a shelf or the top of a stack; under: one with another plate on top of it.
export function plateGeo(r, h, band = '#5b9aa8', n = 40, far = false, under = false, back = CHINA) { // (back: its glaze underneath)
  if (under) return turn([[r * 0.7, h * 0.08, back], [r * 0.99, h * 0.78], [r, h, band], [r * 0.93, h * 0.95, band], [r * 0.68, h * 0.66, back]], n); // (0.94: closed inwards too: between two rims you saw right through the stack)
  if (far) return turn([[r * 0.64, 0, back], [r * 0.99, h * 0.78], [r, h, band], [r * 0.9, h * 0.94, band], [r * 0.9, h * 0.94, CHINA], [r * 0.66, h * 0.68], [0, h * 0.68]], n);
  return turn([[r * 0.62, 0, CHINA], [r * 0.66, h * 0.12], [r * 0.985, h * 0.7], [r, h * 0.9], [r * 0.985, h, band], [r * 0.955, h * 0.99, band], [r * 0.955, h * 0.99, CHINA], [r * 0.88, h * 0.94, CHINA], [r * 0.88, h * 0.94, band], [r * 0.865, h * 0.93, band], [r * 0.865, h * 0.93, CHINA], [r * 0.7, h * 0.74], [r * 0.64, h * 0.68], [0, h * 0.68]], n);
}
export function mugGeo(r, h, c, n = 12) { // (few sides: a small one, far off)
  return join([turn([[r * 0.86, 0, c], [r, h * 0.12], [r, h * 0.94], [r * 0.96, h, CHINA], [r * 0.86, h * 0.95, '#d9cfbf'], [0, h * 0.7, '#cfc3b0']], n), paint(new THREE.TorusGeometry(h * 0.27, r * 0.15, n < 8 ? 3 : 4, n < 8 ? 5 : 7, Math.PI * 1.2).rotateZ(-Math.PI * 0.6).translate(r + h * 0.04, h * 0.52, 0), c)]);
}
export function jarGeo(r, h, c, lid, n = 14) {
  return turn([[r * 0.92, 0, c], [r, h * 0.06], [r, h * 0.68], [r * 0.86, h * 0.77], [r * 0.96, h * 0.78, lid], [r * 0.95, h * 0.9, lid], [r * 0.45, h * 0.97], [0, h * 1.03]], n);
}
// A tool hung by its handle from (0, 0, 0): len long in all, flat enough to lie along a wall.
function toolGeo(kind, len, k = 0.5) {
  const grip = '#3f6f6c', neck = len * 0.36, out = [
    paint(new THREE.CylinderGeometry(k * 1.05, k * 0.8, neck, 8), grip).translate(0, -neck / 2, 0), paint(new THREE.CylinderGeometry(k * 0.5, k * 0.5, len * 0.4, 4, 1, true), STEEL).translate(0, -neck - len * 0.19, 0)];
  const y = -len * 0.74, R = len * 0.15;
  if (kind === 'ladle' || kind === 'spoon') { const s = kind === 'ladle' ? 1 : 0.8; out.push(turn([[0, 0, STEEL], [R * 0.6, R * 0.12], [R * 0.95, R * 0.5], [R * 1.02, R * 0.75], [R * 0.93, R * 0.74, '#eef2f5'], [R * 0.9, R * 0.66, '#8f99a3'], [R * 0.55, R * 0.3, '#aab3bb'], [0, R * 0.2, '#cdd4da']], 10).rotateX(Math.PI / 2).scale(s, 1.2, 1).translate(0, y - R, -R * 0.3)); }
  else if (kind === 'turner') out.push(...[-1.5, -0.5, 0.5, 1.5].map((i) => slab(R * 0.42, len * 0.24, k * 0.5, STEEL).translate(i * R * 0.52, y - len * 0.12, 0)), slab(R * 2, len * 0.045, k * 0.5, STEEL).translate(0, y, 0), slab(R * 2, len * 0.045, k * 0.5, STEEL).translate(0, y - len * 0.24, 0));
  else if (kind === 'fork') out.push(...[-1, 0, 1].map((i) => slab(k * 0.8, len * 0.2, k * 0.6, STEEL).translate(i * R * 0.6, y - len * 0.13, 0)), slab(R * 1.55, len * 0.06, k * 0.6, STEEL).translate(0, y - len * 0.02, 0));
  else if (kind === 'masher') out.push(...[-1.5, -0.5, 0.5, 1.5].map((i) => slab(k * 0.9, len * 0.05, R * 1.1, STEEL).translate(i * R * 0.6, y - len * 0.2, 0)), wire([V(-R * 0.9, y - len * 0.2, 0), V(-R * 0.75, y - len * 0.06, 0), V(0, y + len * 0.01, 0), V(R * 0.75, y - len * 0.06, 0), V(R * 0.9, y - len * 0.2, 0)], k * 0.4, STEEL, 6, 3));
  else { // the whisk: three loops, crossed
    const loop = paint(solid(new THREE.TubeGeometry(new Bend([V(0, y + len * 0.02, 0), V(R * 0.5, y - len * 0.05, 0), V(R * 0.8, y - len * 0.16, 0), V(0, y - len * 0.26, 0), V(-R * 0.8, y - len * 0.16, 0), V(-R * 0.5, y - len * 0.05, 0), V(0, y + len * 0.02, 0)]), 9, k * 0.24, 3, false)), STEEL);
    for (let i = 0; i < 3; i++) out.push(loop.clone().rotateY((i / 3) * Math.PI));
  }
  return join(out);
}
// Fruit used more than once. An apple: dimpled top and foot, five soft shoulders, streaked skin.
function appleGeo(R, skin, gold, n = 20, k = 11) {
  return paint(shape(new THREE.SphereGeometry(R, n, k), (v) => {
    const r = Math.hypot(v.x, v.z) / R, h = v.y / R, w = (1 + 0.03 * Math.cos(Math.atan2(v.z, v.x) * 5) * (0.3 - h * 0.7)) * (1 - 0.13 * Math.max(0, -h) ** 1.4);
    v.x *= w; v.z *= w; v.y = v.y * 0.9 + 0.03 * R - R * 0.34 * Math.exp(-((r / 0.3) ** 2)) * Math.max(0, h) + R * 0.16 * Math.exp(-((r / 0.24) ** 2)) * Math.max(0, -h);
  }), (x, y, z, c) => {
    const h = y / R, a = Math.atan2(z, x), streak = 0.5 + 0.5 * Math.sin(a * 23 + 2 * Math.sin(a * 7)) * Math.sin(a * 9 + h);
    c.copy(hue(skin[0])).lerp(hue(skin[1]), clamp(0.35 + h * 0.5 + streak * 0.35, 0, 1)).lerp(hue(skin[2]), streak * clamp(h + 0.2, 0, 1) * 0.55);
    c.lerp(hue(gold), clamp(1 - Math.hypot(x, z) / R / 0.42, 0, 1) * (h > 0 ? 0.8 : 0.4));
  });
}
const orangeGeo = (R, k = 4) => paint(shape(ball(R, k), (v) => { const h = v.y / R, r = Math.hypot(v.x, v.z) / R; v.y = v.y * 0.95 - R * 0.09 * Math.exp(-((r / 0.2) ** 2)) * Math.max(0, h); v.multiplyScalar(1 + 0.006 * Math.sin(v.x * 9 / R * 2) * Math.sin(v.y * 9 / R * 2) * Math.sin(v.z * 9 / R * 2)); }),
  (x, y, z, c) => { c.copy(hue('#ee6d08')).lerp(hue('#ffa32a'), clamp(0.5 + y / R * 0.45 + 0.1 * bump(x * 4, y * 4, z * 4), 0, 1)); });
// A fruit's stalk: a little bent, wider at the cut end.
function stalkGeo(r, len, lean) {
  const c = new THREE.CatmullRomCurve3([V(0, 0, 0), V(lean * 0.15, len * 0.5, 0), V(lean, len, 0)]), g = new THREE.TubeGeometry(c, 5, r, 6, false), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = Math.floor(i / 7) / 5, q = c.getPointAt(u), k = 0.8 + 0.6 * u * u; p.setXYZ(i, q.x + (p.getX(i) - q.x) * k, q.y + (p.getY(i) - q.y) * k, q.z + (p.getZ(i) - q.z) * k); }
  return paint(join([g, new THREE.SphereGeometry(r * 1.4, 6, 3).scale(1, 0.4, 1).rotateZ(-0.35).translate(lean, len, 0)]), (x, y, z, col) => col.copy(hue('#6b4a26')).lerp(hue('#a8854e'), clamp(y / len * 1.4 - 0.6, 0, 1)));
}
// A banana: closed at both ends, five soft ridges, a squared neck and a dark nib (0.94).
function bananaGeo(points, radius, segs = 28, radial = 15) { // (radial: ten or fifteen, so the ridges fall on corners)
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, segs, radius, radial, false);
  const pos = g.attributes.position, cols = new Float32Array(pos.count * 3), W = radial + 1;
  const girth = (u) => (u <= 0 || u >= 1 ? 0 : u < 0.13 ? 0.27 + 0.45 * (u / 0.13) ** 2.2 : u > 0.92 ? 0.22 + 0.5 * ((1 - u) / 0.08) ** 0.7 : 0.72 + 0.28 * Math.sin(Math.PI * clamp((u - 0.13) / 0.79, 0, 1)) ** 0.6);
  for (let i = 0, c, q; i < pos.count; i++) {
    const ring = Math.floor(i / W), u = ring === 0 ? 0 : ring === 1 ? 0.004 : ring === segs - 1 ? 0.994 : ring / segs, a = ((i % W) / radial) * Math.PI * 2;
    const ridge = Math.cos(a * 5) * 0.5 + 0.5, k = girth(u) * (0.93 + 0.07 * ridge ** 2);
    if (i % W === 0) { c = curve.getPointAt(clamp(ring / segs, 0, 1)); q = curve.getPointAt(clamp(u, 0, 1)); }
    pos.setXYZ(i, q.x + (pos.getX(i) - c.x) * k, q.y + (pos.getY(i) - c.y) * k, q.z + (pos.getZ(i) - c.z) * k);
    _col.copy(hue('#ffd83a')).lerp(hue('#f0a81c'), ridge ** 6 * 0.55 + 0.12 * Math.sin(u * 13 + a * 2));
    _col.lerp(hue('#a9b83a'), clamp(1 - u / 0.17, 0, 0.8)); if (u > 0.9) _col.lerp(hue('#7a5420'), clamp((u - 0.9) * 14, 0, 1));
    if (u < 0.02 || u > 0.965) _col.copy(hue('#4e3319'));
    if (Math.sin(u * 61 + a * 7) * Math.sin(a * 3 + u * 23) > 0.93) _col.lerp(hue('#a8691c'), 0.5); // freckles
    cols[i * 3] = _col.r; cols[i * 3 + 1] = _col.g; cols[i * 3 + 2] = _col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return solid(smoothNormals(g));
}

// ---------------------------------------------------------------------------
// The playable Grand Kitchen, all at 1:40 scale (GDD 2.2, 9.1). Walkable levels:
//   floor (y -36), island counter and back counter (y 0), dining table (y -6).
export const F = FLOOR_Y;
// (0.94) What the kitchen's layout is drawn from: each part has its own numbers, so a new model never moves a crumb.
const LAYOUT = { burner1: -440373601, burner2: -636442695, burner3: 243581463, cereal: 2082654201, crumbs: -167109497, spawns: -379245897 };
export const REGIONS = {
  island: { minX: -58, maxX: 58, minZ: -30, maxZ: 30, top: 0, weight: 0.34 },
  floor: { minX: -225, maxX: 225, minZ: -125, maxZ: 155, top: F, weight: 0.36 },
  back: { minX: -190, maxX: 230, minZ: -170, maxZ: -150, top: 0, weight: 0.18 },
  table: { minX: -56, maxX: 56, minZ: 85, maxZ: 125, top: -6, weight: 0.12 },
};

// The maps you can pick. All three share the same frame (floor at FLOOR_Y, the same footprint), so the
// physics, bots, Soap Tide and online clamps work the same on either.
export const MAPS = table({
  kitchen: { name: 'The Grand Kitchen', blurb: 'Counters, a sink and stove, a dining table to hide under and a floor the size of a town.' },
  backyard: { name: 'The Backyard BBQ', blurb: 'A picnic table on the lawn, a smoking grill, a cooler, a kiddie pool and a picnic spread under the open sky.' },
  restaurant: { name: 'Chez Titan, the Restaurant', blurb: 'A candle-lit restaurant: a long buffet with a cake to climb, the bar and its stools, a sizzling kitchen pass, booths, round tables and a grand piano on the stage.' },
  ...Object.fromEntries(Object.entries(DATA).map(([id, d]) => [id, { name: d.name, blurb: d.line, crumb: true }])), // (2.0: Last Crumb only)
  test: { name: 'The Test World', blurb: 'A huge white box to try things in: spawn dummies, walls and anything else.', hidden: true }, // (0.55: Test World only)
});

const _gone = new THREE.Matrix4().makeScale(0, 0, 0), _ride = new THREE.Vector3(), NO_TOMATO = { alive: true, growT: 1, flash: 0 };
export class World {
  constructor(scene, renderer, quality, mapId = 'kitchen') {
    // Everything the map builds goes into one group, so a map can be taken down and another built.
    this.real = scene;
    this.scene = new THREE.Group();
    this.scene.name = 'world';
    scene.add(this.scene);
    this.mapId = MAPS[mapId] ? mapId : 'kitchen';
    this.renderer = renderer;
    this.quality = quality;
    clearColliders(); setStep(0.6);
    this.mats = { rim: new THREE.MeshStandardMaterial({ color: '#eef7ff', roughness: 0.15, metalness: 0.1 }) }; // (0.35) glass rims, every map
    this.burners = []; this.waters = []; this.honeys = []; this.pads = [];
    this.slickSpots = []; // permanent slippery patches (the egg white), re-stamped by the game
    this.shadowDirty = true;
    // (0.44) built from a fixed seed: online every player gets the same crumbs, food spots and burner
    // timings (they used to be random per computer, so obstacles stood in different places)
    withSeed(`map:${this.mapId}`, () => this._build(renderer));
    this.drawCallsBefore = this._countMeshes();
    this.scene.updateMatrixWorld(true);
    bakeAO(this.scene); // (0.94, look.js: scenery darkens towards its foot, and sits in a soft shadow)
    this._feet();
    contactShadows(this.scene);
    this._mergeStatic();
    // food stains on every surface (built after all colliders exist)
    this.stains = new Stains(this.scene, this.quality);
    if (this.riding) this.rideStains = new Stains(this.riding, this.quality, 60000);
  }

  // (0.94) What each piece stands on, as a plain outline: a box with rounded edges stands on its four corners. The
  // soft shadow is drawn inwards from this outline, and the short sides of a rounded corner would cross over there.
  _feet() {
    const turnOf = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    for (const o of this.scene.children) {
      const f = o.userData.footing;
      if (!f || f.ground === null || f.pts.length < 3) continue;
      const P = f.pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const half = (L) => { const h = []; for (const p of L) { while (h.length > 1 && turnOf(h[h.length - 2], h[h.length - 1], p) <= 1e-4) h.pop(); h.push(p); } h.pop(); return h; };
      const H = [...half(P), ...half(P.slice().reverse())];
      let w = 0; for (const a of H) for (const b of H) w = Math.max(w, Math.hypot(a[0] - b[0], a[1] - b[1]));
      const inset = 0.3 * Math.min(5, Math.max(0.5, 0.35 * Math.min(w, (f.hi - f.lo) * 1.6))); // (look.js contactShadows goes in 0.25 of its spread)
      for (let guard = 0; H.length > 4 && guard < 200; guard++) { // the side that would vanish first: its neighbours meet instead
        const n = H.length, dir = (i) => { const a = H[i], b = H[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
        let at = -1, worst = 0;
        for (let i = 0; i < n; i++) {
          const p = dir((i + n - 1) % n), d = dir(i), q = dir((i + 1) % n), half = (u, v) => Math.sqrt(Math.max(0, (1 - u[0] * v[0] - u[1] * v[1]) / 2)); // sine of half the bend
          const need = inset * (half(p, d) + half(d, q)) * 1.1 - d[2];
          if (need > worst) { worst = need; at = i; }
        }
        if (at < 0) break;
        const a = H[at], j = (at + 1) % n, b = H[j], p = dir((at + n - 1) % n), q = dir(j), k = p[0] * q[1] - p[1] * q[0];
        let m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (k > 0.2) { const t = ((b[0] - a[0]) * q[1] - (b[1] - a[1]) * q[0]) / k; if (t >= 0 && t < inset * 2) m = [a[0] + p[0] * t, a[1] + p[1] * t]; }
        H[at] = m; H.splice(j, 1);
      }
      f.pts = H;
    }
  }

  _build(renderer) {
    if (this.mapId === 'backyard') {
      this.regions = BACKYARD_REGIONS; this.playerRegion = 'table';
      buildBackyard(this);
    } else if (MAPS[this.mapId].crumb) { // (2.0: the small maps of Last Crumb: src/crumb)
      buildCrumb(this);
      this.camBox = { minX: -75, maxX: 75, minZ: -75, maxZ: 75, maxY: 52 }; return;
    } else if (this.mapId === 'test') {
      this.regions = TEST_REGIONS; this.playerRegion = 'floor';
      buildTestWorld(this);
    } else if (this.mapId === 'restaurant') {
      this.regions = RESTAURANT_REGIONS; this.playerRegion = 'buffet';
      buildRestaurant(this);
    } else {
      this.regions = REGIONS; this.playerRegion = 'island';
      this._lights(renderer);
      this._materials();
      this._room();
      this._island();
      this._backCounter();
      this._dining();
      this._obstacles();
      this._giants();
      this._floorClutter();
      this._pads();
      this._landmark();
      this._tide();
      this._atmosphere();
      withSeed(LAYOUT.spawns, () => this._spawns());
    }
    // where a spectator camera may go: inside the walls (or the fence) and under the kitchen ceiling
    this.camBox = this.mapId === 'backyard' ? { minX: -239, maxX: 239, minZ: -175, maxZ: 165, maxY: F + 220 }
      : { minX: -242, maxX: 242, minZ: -175, maxZ: 167, maxY: F + 104 };
  }

  // ------------------------------------------------------------------ lighting and materials
  _lights(renderer) {
    const s = this.scene;
    const R = this.real;
    R.background = new THREE.Color('#e8d6bd');
    R.fog = new THREE.Fog('#e8d6bd', 240, 720);
    R.environment?.dispose();
    R.environment = makeEnv(renderer, 'kitchen');
    R.environmentIntensity = 0.85;
    s.add(new THREE.HemisphereLight('#fff8ee', '#9a8794', 1.25));
    const sun = new THREE.DirectionalLight('#ffeed6', 2.6);
    sun.position.set(-110, 190, -120); // pouring in through the window over the sink
    sun.target.position.set(0, -20, 0);
    s.add(sun, sun.target);
    { // shadow settings are always prepared so the graphics setting can switch them live
      sun.castShadow = !!this.quality.shadows;
      sun.shadow.mapSize.set(this.quality.shadows || 2048, this.quality.shadows || 2048);
      const cam = sun.shadow.camera;
      cam.left = -270; cam.right = 270; cam.top = 230; cam.bottom = -230; cam.near = 20; cam.far = 620;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.6;
    }
    this.sun = sun;
    const fill = new THREE.DirectionalLight('#cfe3ff', 0.55);
    fill.position.set(120, 80, 140);
    s.add(fill);
  }

  // (0.94) Materials the shared pieces (burners, pads) and the kitchen are made of. Colours are painted on the
  // corners, so a few materials do for everything and most of it merges.
  _kit() {
    const m = this.mats;
    if (m.kMetal) return m;
    m.kMetal = detailed(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.88, roughness: 0.27 }), { kind: 'grain', size: 5, amount: 0.07, macro: 0.02, stretch: 9 }); // brushed steel, copper, brass
    m.kGloss = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.1 }); // enamel, glazed china
    return m;
  }

  _materials() {
    const m = this._kit();
    const wood = canvasTex(1024, 1024, butcherBlock, { repeat: [1, 1] }), tiles = canvasTex(1024, 1024, floorTiles, { repeat: [1, 1] });
    wood.anisotropy = tiles.anisotropy = 8;
    m.wood = detailed(new THREE.MeshStandardMaterial({ map: wood, vertexColors: true, roughness: 0.5 }), { kind: 'grain', size: 4, amount: 0.085, macro: 0.035 });
    m.timber = detailed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48 }), { kind: 'grain', size: 5, amount: 0.15, along: 'y' }); // furniture (the grain runs up)
    m.satin = detailed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.44 }), { size: 9, amount: 0.022, macro: 0.02 }); // painted cupboards and panelling
    m.matte = detailed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), { size: 3, amount: 0.07, macro: 0.02 }); // plaster, card, crumbs, cloth
    m.cloth = detailed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8 }), { kind: 'weave', size: 7, amount: 0.13, macro: 0.03 }); // the rug and place mats
    m.floor = detailed(new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.3 }), { size: 7, amount: 0.05, macro: 0.03 });
    m.wall = new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, subwayTiles, { repeat: [1, 1] }), roughness: 0.34 });
    m.print = new THREE.MeshStandardMaterial({ map: canvasTex(1024, 1024, printSheet), vertexColors: true, roughness: 0.5 }); // every label and picture
    m.glass = new THREE.MeshPhysicalMaterial({ color: '#d8ecff', roughness: 0.05, transparent: true, opacity: 0.68, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }); // (0.40) mostly solid, from both sides (it was 0.36: you saw straight through)
    m.glassFull = new THREE.MeshPhysicalMaterial({ color: '#e6f3ff', roughness: 0.04, transparent: true, opacity: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false }); // (0.94) glass with something in it: you see what
    m.jam = juicy(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.06 }), { glow: 0.55, rim: 0.3 }); // jam, juice, coffee, soup
    m.ceiling = new THREE.MeshStandardMaterial({ color: '#f6f0e6', roughness: 0.9, emissive: '#ffedd2', emissiveIntensity: 0.42 }); // (light bounced up from the floor)
    m.lamp = new THREE.MeshBasicMaterial({ vertexColors: true });
    m.water = new THREE.MeshPhysicalMaterial({ color: '#b9e2ff', roughness: 0.03, transparent: true, opacity: 0.82, clearcoat: 1, depthWrite: false }); // (0.40) 0.55 before
    m.food = juicy(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.14 }), { glow: 0.4, rim: 0.35 });
    m.foodMatte = juicy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), { glow: 0.2, rim: 0.28 });
    m.leaf = juicy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), { glow: 0.4, rim: 0.3 });
    for (const k of ['jam', 'food', 'foodMatte', 'leaf']) m[k].userData.look = true; // (_buildBatches: the lowest tiers may leave the glow out)
  }

  // Every scenery mesh goes through here. Static ones are merged later to cut draw calls.
  _mesh(geo, mat, x, y, z, { cast = true, receive = true, dyn = false, shade = true } = {}) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;       // only matters while the renderer's shadows are on
    mesh.receiveShadow = receive;
    mesh.userData.world = true;
    mesh.userData.dyn = dyn;
    if (!shade) mesh.userData.noShade = true; // (0.94) hung on a wall or tiny: no shade to bake into it
    this.scene.add(mesh);
    return mesh;
  }
  _box(minX, maxX, minZ, maxZ, bottom, top, mat, opts) {
    return this._mesh(new THREE.BoxGeometry(maxX - minX, top - bottom, maxZ - minZ), mat, (minX + maxX) / 2, (bottom + top) / 2, (minZ + maxZ) / 2, opts);
  }

  // ------------------------------------------------------------------ the room
  _room() {
    const m = this.mats, base = { cast: false }, still = { cast: false, shade: false }, bare = { cast: false, receive: false, shade: false };
    // a plane whose picture covers `tile` metres, wherever it hangs
    const plane = (w, h, tile, mat, x, y, z, ry = 0) => {
      const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
      if (tile) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile);
      if (mat.vertexColors) paint(g, tile ? '#ffffff' : '#efe1c6');
      return this._mesh(ry === null ? g.rotateX(-Math.PI / 2) : g.rotateY(ry), mat, x, y, z, base);
    };
    plane(520, 384, 32, m.floor, 0, F, -5, null);
    plane(520, 110, 16, m.wall, 0, F + 55, -178);
    this._mesh(new THREE.PlaneGeometry(520, 380).rotateX(Math.PI / 2), m.ceiling, 0, F + 110, -5, still);
    for (const x of [-225, -75, 75, 225]) this._mesh(chip(9, 5, 348, 0.7), m.ceiling, x, F + 107.4, -4, still); // beams
    // The other three walls: panelling below, warm plaster above, a rail between and one for pictures. Everything on
    // them is flatter than the 4 m strip along the wall that nobody can stand in.
    const WALLS = { front: [490, Math.PI, (u) => [-u, 170]], left: [348, Math.PI / 2, (u) => [-245, -4 - u]], right: [348, -Math.PI / 2, (u) => [245, -4 + u]] };
    const hang = (side, u, y, geo, mat, out = 0, how = mat === m.satin || mat === m.matte ? base : still) => { // built facing +z; u runs to the right as you look at the wall
      const [, ry, at] = WALLS[side], [x, z] = at(u);
      return this._mesh(geo.translate(0, 0, out).rotateY(ry), mat, x, y, z, how);
    };
    for (const side in WALLS) {
      const [len] = WALLS[side], n = Math.round(len / 24.5), step = len / n;
      const dado = panel(step - 4.5, 29, [[0, 0.02, MINT.deep], [0.25, 0.7, MINT.lit], [1.1, 0.75, MINT.lit], [1.8, 0.08, MINT.deep], [4.1, 0.5, MINT.mid]]);
      hang(side, 0, F + 75, paint(new THREE.PlaneGeometry(len, 70), '#efe1c6'), m.matte);
      hang(side, 0, F + 20, paint(new THREE.PlaneGeometry(len, 40), MINT.mid), m.satin);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) * step - len / 2;
        if (side === 'front' && Math.abs(u - 140) < 34) continue; // the door
        hang(side, u, F + 22, dado.clone(), m.satin, 0, still);
      }
      for (const [y, h, d, c] of [[F + 2.4, 4.8, 1.5, MINT.lit], [F + 41, 1.6, 2.2, CREAM.lit], [F + 39.4, 1.6, 1.2, CREAM.mid], [F + 94, 1.3, 1.1, CREAM.lit], [F + 107.4, 5.2, 3, CREAM.lit]]) hang(side, 0, y, block(len, h, d, 0.45, c), m.satin, d / 2);
    }
    // the door to the hall
    hang('front', 140, F + 43, join([
      panel(58, 87, [[0, 0, CREAM.deep], [0, 1.6, CREAM.lit], [1, 2.2, CREAM.lit], [4.4, 2.2, CREAM.mid], [5.2, 1.2, CREAM.deep]], true),
      panel(47.6, 82, [[0, 0.9, SAGE.deep], [0.3, 1.3, SAGE.mid], [1, 1.3, SAGE.mid]]).translate(0, -2.4, 0),
      ...[[-11, 18, 34], [11, 18, 34], [-11, -21, 32], [11, -21, 32]].map(([x, y, h]) => panel(18, h, doorRings(1)).translate(x, y - 2.4, 1.25)),
    ]), m.satin);
    hang('front', 159, F + 40, turn([[0, 0, BRASS], [2, 0], [2, 0.3], [0.8, 0.6], [0.7, 1.4], [1.7, 1.9], [1.9, 2.7], [1.3, 3.4], [0, 3.6]], 12).rotateX(Math.PI / 2), m.kMetal, 1.3);
    // a clock, pictures, a shelf of china and a board of tools
    hang('front', 26, 32, turn([[15, 0, SAGE.deep], [15, 1.4, SAGE.mid], [14, 2.2, SAGE.lit], [13, 2, SAGE.mid], [12.6, 1.2, SAGE.deep]], 32).rotateX(Math.PI / 2), m.kGloss);
    hang('front', 26, 32, printOn(new THREE.CircleGeometry(12.8, 32), 'clock'), m.print, 1.3);
    const picture = (side, u, y, w, h, key, c) => {
      hang(side, u, y, panel(w + 7, h + 7, [[0, 0, c.deep], [0, 1.2, c.mid], [0.7, 1.7, c.lit], [2.4, 1.3, c.mid], [2.7, 0.7, '#fbf6ea'], [3.4, 0.7, '#fbf6ea']], true), m.satin);
      hang(side, u, y, printOn(new THREE.PlaneGeometry(w + 0.4, h + 0.4), key), m.print, 0.68);
    };
    const OAK = { lit: '#d9a56a', mid: '#bd8449', deep: '#80522a' };
    picture('left', -48, 34, 34, 31, 'art1', OAK); picture('left', -100, 34, 28, 31, 'art2', OAK); picture('right', -92, 34, 28, 31, 'art2', OAK); picture('right', 118, 34, 34, 31, 'art1', OAK);
    const china = (side, u, y, w) => {
      hang(side, u, y, plank(chip(w, 1.4, 3.6, 0.35), '#e2b98a'), m.wood, 1.9);
      const set = [];
      for (let i = 0, x = -w / 2 + 6; x < w / 2 - 5; i++, x += 10.5) {
        if (i % 3 === 0) set.push(plateGeo(5, 0.7, ['#d9705a', '#4f93a0', '#e0ad4a'][(i / 3) % 3 | 0], 12, true).rotateX(Math.PI / 2 - 0.12).translate(x, 5.8, 0.6));
        else if (i % 3 === 1) set.push(mugGeo(1.6, 3.8, ['#e2b04c', '#5b9aa8'][(i / 3 | 0) % 2], 7).translate(x - 1, 0.7, 2));
        else set.push(jarGeo(1.7, 7, '#efe5cf', '#c98a56', 7).translate(x, 0.7, 1.9));
      }
      hang(side, u, y, join(set), m.kGloss);
    };
    china('front', -120, 26, 92); china('front', -120, 43, 92); china('left', 30, 30, 70);
    hang('right', 14, 33, join([panel(84, 42, [[0, 0, OAK.deep], [0, 0.9, OAK.mid], [0.5, 1.2, OAK.lit], [1.8, 1.2, OAK.mid], [2, 0.8, OAK.deep], [2.1, 0.8, '#d9c39a']])]), m.satin);
    ['ladle', 'whisk', 'turner', 'spoon', 'masher', 'fork', 'turner'].forEach((k, i) => hang('right', -22 + i * 12, 51, toolGeo(k, 26 + (i % 3) * 3, 0.55), m.kMetal, 2));

    // the window over the sink: the garden, a deep frame, a sill of herbs and a gathered curtain
    const winX = -100, winY = 35, winW = 78, winH = 46;
    const view = this._mesh(new THREE.PlaneGeometry(winW, winH), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 604, gardenView), fog: false }), winX, winY, -177.8, bare);
    view.userData.noStain = true;
    this._mesh(join([
      panel(winW + 8, winH + 8, [[0, 0, CREAM.deep], [0, 2.2, CREAM.lit], [0.8, 2.8, CREAM.lit], [3.4, 2.8, CREAM.mid], [4.2, 1.2, CREAM.lit], [5.4, 1.2, CREAM.mid], [5.6, 0.3, CREAM.deep]], true),
      block(2.6, winH - 2, 1.5, 0.4, CREAM.lit).translate(0, 0, 0.9), block(winW - 2, 1.6, 1.2, 0.35, CREAM.lit).translate(0, 7, 0.8),
      block(winW + 14, 1.8, 6, 0.5, CREAM.lit).translate(0, -winH / 2 - 4.4, 2.6), block(winW + 9, 2.4, 1.6, 0.4, CREAM.mid).translate(0, -winH / 2 - 6.4, 0.8),
    ]), m.satin, winX, winY, -178, still);
    const frill = (w, h, folds, amp, hem, c0, c1) => { // cloth hung in folds, its hem in scallops
      const n = folds * (w > 40 ? 4 : 6), g = new THREE.PlaneGeometry(w, h, n, w > 40 ? 1 : 4).toNonIndexed();
      shape(g, (v) => { const u = (v.x / w + 0.5) * folds * Math.PI * 2, d = 0.5 - v.y / h; v.z = Math.cos(u) * amp * (0.35 + 0.65 * d); v.y += d * hem * Math.cos(u); });
      return paint(g, (x, y, z, c) => c.set(c0).lerp(hue(c1), clamp(0.5 - z / amp * 0.5, 0, 1)));
    };
    const curtain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    const sway = (s) => shape(frill(17, 44, 5, 0.8, 0, '#f7ead0', '#d8b98e'), (v) => { const d = 0.5 - v.y / 44, k = 1 - 0.62 * Math.exp(-(((d - 0.62) / 0.2) ** 2)); v.x = s * 8.5 + (v.x - s * 8.5) * k; });
    this._mesh(join([frill(winW + 10, 9, 21, 0.9, 0.9, '#e9836a', '#b8503f').translate(0, 21.5, 1), sway(-1).translate(-winW / 2 + 5, -1, 0), sway(1).translate(winW / 2 - 5, -1, 0)]), curtain, winX, winY, -174.6, still);
    this._mesh(join([wire([V(-46, 0, 0), V(0, 0, 0), V(46, 0, 0)], 0.55, BRASS, 2, 8), ...[-1, 1].map((s) => turn([[0, -1.3, BRASS], [1, -0.9], [1.3, 0], [1, 0.9], [0, 1.3]], 12).translate(s * 46.5, 0, 0))]), m.kMetal, winX, winY + 26, -174.6, still);
    const herbs = [], tubs = [];
    for (const [x, s, n, c] of [[-24, 1, 15, '#5fae45'], [-8, 0.85, 12, '#7cbf5a'], [19, 0.95, 14, '#4f9f58']]) {
      tubs.push(turn([[1.5, 0, '#b95f3c'], [2, 3, '#d07a50'], [2.4, 3, '#dd8a5e'], [2.4, 3.9], [2.05, 3.9, '#8a4a30'], [2, 3.4, '#4a3226'], [0, 3.5, '#4a3226']], 11).scale(s, s, s).translate(x, 0, 0));
      for (let i = 0; i < n; i++) herbs.push(leafGeo((3 + (i % 3)) * s, 1.5 * s, (3.6 - (i % 4) * 0.7) * s, 1.4 * s, c, '#2d7a3c', 0.15, 3).rotateY(i * 2.4).translate(x, 3.2 * s, 0));
    }
    this._mesh(join(tubs), m.matte, winX, winY - 26.5, -175.4, still);
    this._mesh(join(herbs), m.leaf, winX, winY - 26.5, -175.4, still);

    // ceiling lights: opal glass in a brass ring
    for (const [x, z] of [[-150, -60], [0, -60], [150, -60], [-150, 90], [0, 90], [150, 90]]) {
      this._mesh(turn([[8, -2.2, BRASS], [9.4, -1.8], [9.8, 0]], 16), m.kMetal, x, F + 110, z, still);
      this._mesh(paint(new THREE.SphereGeometry(8, 16, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.62, 1), (px, py, pz, c) => c.copy(hue('#ffd08a')).lerp(hue('#fffdf4'), clamp(-py / 4, 0, 1))), m.lamp, x, F + 108.2, z, bare);
    }
    // two enamel lamps over the dining table
    for (const x of [-30, 30]) {
      this._mesh(turn([[9.4, 0.1, '#e8b04a'], [9.7, -0.35, '#e8b04a'], [10, 0, '#e8b04a'], [9.2, 3, '#4f9490'], [6.4, 6, '#5fa6a0'], [2.4, 7.8, '#4f9490'], [2, 9.6, '#3d7a78'], [0, 9.8, '#3d7a78']], 22), m.kGloss, x, 34, 105, still);
      this._mesh(turn([[0, 7.3, '#fff6d8'], [2.2, 7.1, '#fff0c4'], [5.9, 5.5, '#fbdf9f'], [8.8, 2.6, '#efc277'], [9.4, 0.1, '#d79f52']], 22), m.lamp, x, 34, 105, bare); // (0.94: its lit inside is what you see from the table)
      this._mesh(paint(new THREE.CylinderGeometry(0.28, 0.28, 31, 6), '#4a4640'), m.satin, x, 59, 105, still);
      this._mesh(paint(new THREE.SphereGeometry(2.6, 12, 8), (px, py, pz, c) => c.copy(hue('#ffdf9a')).lerp(hue('#fffdf2'), clamp(0.5 - py / 4, 0, 1))), m.lamp, x, 36.4, 105, bare);
    }

    // pot rack hanging over the island (GDD "Skyhooks"): pans by their handles, a colander and tools
    const rack = [wire([V(-65, 68, 0), V(0, 68, 0), V(65, 68, 0)], 0.85, STEEL, 2, 7)];
    for (const s of [-1, 1]) rack.push(turn([[0, -1.5, BRASS], [1.2, -1], [1.5, 0], [1.2, 1], [0, 1.5]], 14).translate(s * 65.5, 68, 0), paint(new THREE.CylinderGeometry(0.35, 0.35, 6, 8), STEEL).translate(s * 55, 71, 0));
    const crook = wire([V(0, 69.2, 0.9), V(0, 69.3, -0.4), V(0, 68, -1.1), V(0, 66.6, -0.6), V(0, 65.6, 0.3), V(0, 66, 1)], 0.22, STEEL, 6, 3), hook = (x) => crook.clone().translate(x, 0, 0);
    const pan = (r, d, out, inn, len) => join([ // hung by a long handle, its bottom to one side
      turn([[0, 0, COPPER], [r * 0.86, 0, COPPER], [r * 0.95, d * 0.12, out], [r, d, out], [r * 1.03, d * 1.03, inn], [r * 0.97, d * 1.03, inn], [r * 0.9, d * 0.2, inn], [0, d * 0.1, inn]], 26).rotateX(Math.PI / 2).translate(0, -len - r, -d / 2),
      slab(1.7, len + 1.2, 0.7, IRON).translate(0, -len / 2 + 0.6, 0), paint(new THREE.TorusGeometry(0.8, 0.28, 4, 9), STEEL).translate(0, 1.2, 0)]);
    for (const [x, r, d, len, a, c, q] of [[-40, 9.5, 4.2, 9, 0.35, COPPER, '#e8ddd2'], [-12, 7.5, 6, 8, -0.3, STEEL, '#e4e8ec'], [16, 10.5, 3.4, 10, 0.25, '#3a3b42', '#4a4b53'], [44, 6.5, 6, 7, -0.4, COPPER, '#e8ddd2']]) {
      rack.push(hook(x)); this._mesh(pan(r, d, c, q, len).rotateY(a), m.kMetal, x, 64.6, 0);
    }
    for (const [x, k, l, a] of [[-54, 'ladle', 20, 0.4], [-26.5, 'whisk', 17, 0], [2, 'turner', 19, 0.5], [31, 'spoon', 17, -0.5], [54, 'masher', 18, 0.2]]) rack.push(hook(x), toolGeo(k, l, 0.5).rotateY(a).translate(x, 66, 0));
    this._mesh(join(rack), m.kMetal, 0, 0, 0, still);
  }

  // ------------------------------------------------------------------ the island (original arena)
  _island() {
    const { minX, maxX, minZ, maxZ } = COUNTER;
    const w = maxX - minX, d = maxZ - minZ, h = -F;
    const m = this.mats;
    this._mesh(block(w - 4, h - 1.6, d - 4, 0.6, SAGE.mid), m.satin, 0, F + (h - 1.6) / 2, 0);
    this._mesh(plank(chip(w, 2.2, d, 0.55, 2)), m.wood, 0, -1.1, 0);
    this._mesh(join([block(w - 3.4, 3, d - 3.4, 0.35, SAGE.deep).translate(0, 1.5, 0), block(w - 2.6, 1.1, d - 2.6, 0.4, SAGE.lit).translate(0, h - 2.75, 0)]), m.satin, 0, F, 0, { cast: false });
    // a drawer over a cupboard, all the way round
    const front = join([panel(17, 18.6, doorRings(2.4)).translate(0, -3.7, 0), panel(17, 6.4, doorRings(1.1)).translate(0, 9.8, 0)]), grip = handle(6.6, 0.38, 0.95, BRASS);
    const bars = [-1, 1].map((s) => join([grip.clone().translate(s * 6.6, 0.6, 0.5), grip.clone().rotateZ(Math.PI / 2).translate(0, 9.8, 0.4)]));
    const unit = (x, z, ry, side) => {
      this._mesh(front.clone().rotateY(ry), m.satin, x, F + 17, z, { cast: false, shade: false });
      this._mesh(bars[side > 0 ? 1 : 0].clone().rotateY(ry), m.kMetal, x, F + 17, z, { cast: false, shade: false });
    };
    for (let x = minX + 10, i = 0; x < maxX; x += 20, i++) for (const s of [1, -1]) unit(x, s * (maxZ - 2), s > 0 ? 0 : Math.PI, i % 2 ? -s : s);
    for (let z = minZ + 12, i = 0; z < maxZ; z += 20, i++) for (const s of [1, -1]) unit(s * (maxX - 2), z, s * Math.PI / 2, i % 2 ? -1 : 1);
    addBox(minX + 1.6, maxX - 1.6, minZ + 1.6, maxZ - 1.6, F, -2.2, { surface: 'wood', counter: true }); // (0.35) the cupboards, then the top that overhangs them
    addBox(minX, maxX, minZ, maxZ, -2.2, 0, { surface: 'wood', counter: true });


    // props (same layout as the first prototype)
    const shadowy = {};
    this._mesh(carton(10, 16, 4, 'cereal', 'cerealSide', 0.22, [0.7, 0.93]), m.print, -29, 8, -22, shadowy);
    addBox(-34, -24, -24, -20, 0, 16, { surface: 'cardboard' });
    this._mesh(carton(10, 16, 4, 'cereal', 'cerealSide', 0.22, [0.7, 0.93]).rotateY(Math.PI / 2), m.print, 42, 8, 15, shadowy);
    addBox(40, 44, 10, 20, 0, 16, { surface: 'cardboard' });
    // a jar of jam: you see the jam, its label and a cloth cap (0.94)
    this._mesh(turn([[0, 0.25, '#4a0416'], [3.2, 0.25], [3.65, 0.8, '#5e0719'], [3.72, 2, '#74091f'], [3.72, 6.6, '#8c0d24'], [3.6, 8.2, '#a3142a'], [3.35, 8.7, '#b42034'], [0, 8.6, '#9c1428']], 30), m.jam, -6, 0, 22, shadowy);
    this._mesh(turn([[0, 0.02], [3.4, 0.02], [3.85, 0.25], [4, 0.9], [4, 7.6], [3.8, 8.6], [3.5, 9.2], [3.5, 9.7]], 30), m.glassFull, -6, 0, 22, { cast: false });
    this._mesh(join([0, Math.PI].map((a) => printOn(new THREE.CylinderGeometry(4.03, 4.03, 4.7, 16, 1, true, a, Math.PI), 'jam'))).rotateY(Math.PI / 2), m.print, -6, 4.1, 22, { cast: false });
    this._mesh(join([this._gingham(3.8, 9.5, 11, 4.55, 7.9, 24), paint(new THREE.TorusGeometry(3.82, 0.17, 4, 24).rotateX(Math.PI / 2), '#f0d9a0').translate(0, 9.45, 0), turn([[3.6, 8.7, BRASS], [3.72, 8.8], [3.72, 9.8]], 24)]), m.matte, -6, 0, 22, shadowy);
    addCyl(-6, 22, 4, 0, 11, { surface: 'glass' });
    this._mesh(join([turn([[0, 0, '#2a6d97'], [3.3, 0], [3.65, 0.3], [3.92, 1.4, '#2f7dab'], [4.12, 5.6, '#3a8dba'], [4.12, 5.6, CHINA], [4.15, 7.2, CHINA], [4.15, 7.2, '#3a8dba'], [4.2, 8.5, '#3a8dba'], [4.12, 8.92, '#5aa6cc'], [3.9, 9.02, '#5aa6cc'], [3.72, 8.8, CHINA], [3.68, 8.1, CHINA], [3.6, 7, '#d6ccbb']], 38),
      paint(new THREE.TorusGeometry(2.4, 0.6, 8, 22), '#3a8dba').translate(4.5, 4.8, 0)]), m.kGloss, 14, 0, -16, shadowy); // (0.35) the handle sticks out (it faced sideways)
    this._mesh(turn([[3.7, 8.66, '#e0b27c'], [3.4, 8.7, '#c98f52'], [2.6, 8.7, '#7d4a22'], [2, 8.7, '#8d5628'], [1.7, 8.7, '#e8c492'], [0.9, 8.7, '#efd2a6'], [0, 8.7, '#8d5628']], 26), m.jam, 14, 0, -16, { cast: false }); // coffee in it
    addCyl(14, -16, 4.1, 0, 9, { surface: 'ceramic' });
    for (let i = 0; i < 6; i++) { // the handle: solid along its arc
      const a0 = -Math.PI / 2 + (i / 6) * Math.PI, a1 = -Math.PI / 2 + ((i + 1) / 6) * Math.PI;
      this._rod(new THREE.Vector3(18.5 + 2.4 * Math.cos(a0), 4.8 + 2.4 * Math.sin(a0), -16), new THREE.Vector3(18.5 + 2.4 * Math.cos(a1), 4.8 + 2.4 * Math.sin(a1), -16), 0.6, 1, { surface: 'ceramic' });
    }
    // the chopping board: end-grain walnut and maple, a hole to hang it by
    this._mesh(plank(chip(24, 1, 14, 0.38, 3), '#b0948a', { across: 16, along: 34, turn: true, ox: 3 }), m.wood, 0, 0.5, -1, shadowy);
    this._mesh(join([turn([[1.55, 0, '#7a4a28'], [1.55, 0.035, '#8d5832'], [1.15, 0.035, '#5a3218'], [1.15, 0.02, '#4a2a16'], [0, 0.02, '#4a2a16']], 18)]), m.matte, 10, 1, -1, { cast: false });
    addBox(-12, 12, -8, 6, 0, 1, { surface: 'wood' });
    this._mesh(plateGeo(8, 0.57, '#4f93a0', 44), m.kGloss, 30, 0, 0, shadowy);
    addCyl(30, 0, 8, 0, 0.55, { surface: 'ceramic' });
    // the toaster: cream enamel, steel ends, two slots with toast in them
    this._mesh(join([block(9.4, 8.4, 7.9, 1.5, '#f3e7cd', 3).translate(0, 4.7, 0), ...[1, -1].flatMap((s) => [slab(8.4, 1.5, 0.12, '#4f93a0').translate(0, 5.2, s * 3.93), slab(8.4, 0.35, 0.12, '#e0a94a').translate(0, 4, s * 3.93)])]), m.kGloss, 32, 0, -26, shadowy);
    this._mesh(join([...[-1, 1].map((s) => block(1.9, 8.7, 8, 0.9, STEEL, 2).translate(s * 5.05, 4.65, 0)), ...[-1.6, 1.6].map((z) => panel(7.6, 1.9, [[0, 0, STEEL], [0.06, 0.1, '#eef2f5'], [0.3, 0.1, '#eef2f5'], [0.42, 0, IRON]], true).rotateX(-Math.PI / 2).translate(0, 8.9, z)),
      turn([[1.1, 0, STEEL], [1.1, 0.35], [0.8, 0.5], [0, 0.5]], 14).rotateX(Math.PI / 2).translate(2.6, 2.2, 3.9), wire([V(-4, 1.1, 3.98), V(0, 1.1, 3.98), V(4, 1.1, 3.98)], 0.14, STEEL, 2, 6)]), m.kMetal, 32, 0, -26, shadowy);
    this._mesh(join([...[-1.6, 1.6].map((z) => panel(7, 1.3, [[0, 0, '#241f22'], [0.1, 0, '#17151a']]).rotateX(-Math.PI / 2).translate(0, 8.93, z)), block(0.5, 5.4, 0.7, 0.2, '#241f22').translate(6.03, 5, 0), block(1, 2.4, 1.4, 0.4, '#c9563f', 2).translate(6.4, 6, 0), ...[-4, 4].flatMap((x) => [-2.8, 2.8].map((z) => block(1.6, 0.6, 1.6, 0.2, '#2f2b30').translate(x, 0.3, z)))]), m.satin, 32, 0, -26, { cast: false });
    this._mesh(join([-1.6, 1.6].map((z) => paint(chip(6, 1, 0.85, 0.36, 2), (x, y, q, c) => c.copy(hue('#b06a2c')).lerp(hue('#e3a85c'), Math.abs(q) > 0.3 ? 0.8 : 0.1)).translate(0, 8.82, z))), m.foodMatte, 32, 0, -26, { cast: false });
    addBox(37.9, 38.9, -26.7, -25.3, 4.8, 7.2, { surface: 'steel' }); // the toaster's lever
    addBox(26, 38, -30, -22, 0, 9, { surface: 'steel' });
    for (const [x, z, c, c2, dots] of [[-50, -18, '#f4eee2', '#5b9aa8', 7], [-45, -23, '#3d3b44', '#e0ad4a', 5]]) { // salt and pepper
      this._mesh(turn([[0, 0, c], [1.6, 0], [1.88, 0.25], [1.9, 1], [1.72, 2.9], [1.5, 4.1], [1.5, 4.1, c2], [1.46, 4.6, c2], [1.46, 4.6, c], [1.62, 5.9]], 20), m.kGloss, x, 0, z, shadowy);
      this._mesh(join([turn([[1.72, 5.7, STEEL], [1.8, 5.8], [1.8, 6.15], [1.7, 6.3], [1.6, 6.8], [1.2, 7.3], [0.6, 7.56], [0, 7.62]], 20), ...Array.from({ length: dots }, (_, i) => { const a = (i / (dots - 1)) * Math.PI * 2, r = i ? 0.75 : 0; return paint(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 6), '#2c2a30').translate(Math.cos(a) * r, i ? 7.47 : 7.62, Math.sin(a) * r); })]), m.kMetal, x, 0, z, shadowy);
      addCyl(x, z, 1.9, 0, 7.5, { surface: 'ceramic' });
    }
    withSeed(LAYOUT.burner1, () => this._burner(-44, 0, 14, 7, true));
    this._water(47, 0, -10, 9, 6.5);
    this._honey(22, 0, 22, 3.2);
  }
  // A cloth cap tied over a jar: checked, with a frilled skirt.
  _gingham(r, y0, y1, skirt, yHem, n) {
    const T = triangles(), rings = [[0, y1 + 0.02], [r * 0.34, y1], [r * 0.67, y1], [r * 0.97, y1 - 0.12], [r * 1.02, y1 - 0.75], [r * 1.0, y0 - 0.1], [skirt, yHem]], N = n * 2;
    const at = (i, k) => { const [q, y] = rings[i], a = (k / N) * Math.PI * 2, f = i === 6 ? 1 + 0.045 * Math.cos(k * Math.PI * 0.5) : 1; return [Math.cos(a) * q * f, y + (i === 6 ? 0.16 * Math.sin(k * Math.PI * 0.5) : 0), Math.sin(a) * q * f]; };
    const e1 = V(), e2 = V();
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < N; k++) {
      const p = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)], a = Math.floor(k / 2) % 2, b = i % 2, col = rgb(a && b ? '#c93a3a' : a || b ? '#ea9a8c' : '#fbf1e2');
      for (const [x, y, z] of i === 5 ? [[0, 2, 3], [0, 1, 2], [0, 3, 2], [0, 2, 1]] : [[0, 2, 3], [0, 1, 2]]) { // (the skirt has an inside)
        e1.fromArray(p[y]).sub(e2.fromArray(p[x])); const e3 = V(...p[z]).sub(e2); e1.cross(e3); if (e1.lengthSq() < 1e-9) continue; e1.normalize(); 
        for (const q of [x, y, z]) { T.P.push(...p[q]); T.N.push(e1.x, e1.y, e1.z); T.C.push(...col); T.U.push(0, 0); }
      }
    }
    return fromTris(T);
  }

  // ------------------------------------------------------------------ back counter: sink, stove, fridge
  _backCounter() {
    const m = this.mats, still = { cast: false }, hung = { cast: false, shade: false };
    const minX = -200, maxX = 240, minZ = -178, maxZ = -146;
    this._mesh(block(maxX - minX, -2 - F + 0.4, maxZ - minZ - 4, 0.5, SAGE.mid), m.satin, (minX + maxX) / 2, (F - 1.6) / 2, (minZ + maxZ) / 2);
    this._mesh(plank(chip(maxX - minX, 2, maxZ - minZ, 0.5, 2), '#ffffff', { ox: 31, oz: 6 }), m.wood, (minX + maxX) / 2, -1, (minZ + maxZ) / 2);
    this._mesh(join([block(maxX - minX, 3, 1, 0.3, SAGE.deep).translate(0, 1.5, 0), block(maxX - minX, 1.1, 1.2, 0.4, SAGE.lit).translate(0, -F - 2.6, 0)]), m.satin, (minX + maxX) / 2, F, maxZ - 1.9, still);
    const face = maxZ - 2;
    const kinds = [0, 1, 2].map((k) => {
      const fronts = k === 1 ? [[7.4, 22.6], [8.6, 13.9], [8.6, 4.6]] : [[6.6, 23], [18.6, 9.6]]; // [height, centre] of drawers and doors
      const two = k === 2, bars = [], flat = handle(7.4, 0.4, 0.95, BRASS, true), tall = handle(6.8, 0.4, 0.95, BRASS);
      const P = fronts.flatMap(([h, y]) => { const drawer = h < 10; if (!drawer && two) return [-1, 1].map((s) => panel(9.3, h, doorRings(1.5)).translate(s * 4.85, y, 0)); return [panel(19, h, doorRings(drawer ? 1.2 : 2.4)).translate(0, y, 0)]; });
      for (const [h, y] of fronts) { if (h < 10) bars.push(flat.clone().translate(0, y, 0.45)); else for (const s of two ? [-1, 1] : [1]) bars.push(tall.clone().translate(two ? s * 1.5 : 7.8, y + 4.4, 0.5)); }
      return [join(P), join(bars)];
    });
    for (let x = minX + 11, i = 0; x < maxX - 5; x += 22, i++) {
      if (x > 64 && x < 130) continue; // the oven
      this._mesh(kinds[i % 3][0].clone(), m.satin, x, F + 4, face, hung); this._mesh(kinds[i % 3][1].clone(), m.kMetal, x, F + 4, face, hung);
    }
    // the oven under the hob: enamel, a dark window with its racks, a long bar and a row of knobs
    this._mesh(join([
      panel(65.4, 6.4, [[0, 0, CREAM.deep], [0, 0.5, CREAM.mid], [0.3, 0.7, CREAM.lit], [1, 0.7, CREAM.lit]]).translate(0, 29.4, 0),
      panel(65.4, 19.6, [[0, 0, CREAM.deep], [0, 0.6, CREAM.mid], [0.35, 0.85, CREAM.lit], [5, 0.85, CREAM.mid], [5.6, 0.5, '#5a5048'], [6.2, 0.5, '#2a2a32'], [9, 0.52, '#38302e']]).translate(0, 15.8, 0),
      panel(65.4, 4.4, [[0, 0, CREAM.deep], [0, 0.5, CREAM.mid], [0.3, 0.7, CREAM.lit], [1, 0.7, CREAM.lit]]).translate(0, 3.4, 0),
      ...[13.2, 17.4].map((y) => slab(52, 0.35, 0.2, '#77706a').translate(0, y, 0.55)),
    ]), m.kGloss, 97, F, face, still);
    this._mesh(join([handle(50, 0.62, 1.15, STEEL, true).translate(0, 23.4, 0.7), handle(20, 0.45, 1, STEEL, true).translate(0, 4.2, 0.6),
      ...[-26, -18, -10, 10, 18, 26].map((x, i) => join([turn([[2, 0, STEEL], [2, 0.3], [1.5, 0.5], [1.4, 1.4], [0, 1.5]], 11), slab(0.35, 0.1, 1.1, IRON).translate(0, 1.52, 0.6)]).rotateX(Math.PI / 2).rotateZ(i * 0.7).translate(x, 29.4, 0.6))]), m.kMetal, 97, F, face, hung);
    this._mesh(join([block(9, 2.6, 0.2, 0.1, '#20242a').translate(0, 29.4, 0.72), ...[-2.4, -0.8, 1.2, 2.8].map((x) => slab(0.8, 1.5, 0.1, '#8fe6cf').translate(x, 29.4, 0.84))]), m.kGloss, 97, F, face, still);
    addBox(minX, maxX, minZ, maxZ - 1.4, F, -2, { surface: 'wood', counter: true }); // (0.35) the cupboards, then the top that overhangs them
    addBox(minX, maxX, minZ, maxZ, -2, 0, { surface: 'wood', counter: true });
    // upper cupboards (overhead, out of reach), clear of the window and the hood; one run is open shelves
    const pull = handle(7.4, 0.42, 1, BRASS);
    const cupboards = (x0, x1, n) => {
      const w = x1 - x0, cx = (x0 + x1) / 2, dw = (w - 0.6) / n;
      this._mesh(block(w, 32, 14, 0.5, SAGE.mid), m.satin, cx, 38, -171, still);
      this._mesh(join([block(w + 1.6, 1.4, 15, 0.5, SAGE.lit).translate(0, 16.4, 0.4), block(w + 2.8, 1.4, 16, 0.6, SAGE.lit).translate(0, 17.6, 0.8), block(w - 0.4, 1.4, 1, 0.3, SAGE.deep).translate(0, -16.4, 6.2)]), m.satin, cx, 38, -171, still);
      const door = panel(dw - 0.7, 30.6, doorRings(2.4));
      for (let i = 0; i < n; i++) {
        const x = x0 + 0.3 + (i + 0.5) * dw;
        this._mesh(door.clone(), m.satin, x, 38, -164, hung);
        this._mesh(pull.clone(), m.kMetal, x + (i % 2 ? -1 : 1) * (dw / 2 - 1.8), 29, -163.4, hung);
      }
    };
    cupboards(-198, -146, 3); cupboards(-54, 16, 4); cupboards(134, 240, 6);
    for (const y of [22.6, 37.6, 53.6]) this._mesh(plank(chip(38, 1.5, 13, 0.4), '#d9ac7c', { ox: y }), m.wood, 36, y, -171.5, still);
    this._mesh(join([block(1.4, 32, 13, 0.4, SAGE.mid).translate(18.2, 0, 0), ...[-9, 0, 9].map((x) => block(1.4, 32, 0.6, 0.2, SAGE.lit).translate(x, 0, -6.2))]), m.satin, 36, 38, -171.5, still);
    const row = [];
    for (let i = 0; i < 6; i++) row.push(plateGeo(5 - (i > 3 ? 1 : 0), 0.9, i % 2 ? '#5b9aa8' : '#d9705a', 14, true, i < 5).translate(-11, 0.75 + i * 0.95, 0));
    row.push(mugGeo(2.3, 5.4, '#e2b04c').rotateY(-0.6).translate(0, 0.75, 0.5), mugGeo(2.3, 5.4, '#d9705a').rotateY(-0.9).translate(7.4, 0.75, 1), mugGeo(2.3, 5.4, '#5b9aa8').rotateY(-0.5).translate(13.4, 0.75, -0.6));
    for (const [x, r, h, c, l] of [[-13, 2.7, 10, '#e9d9b6', '#c98a56'], [-6.4, 2.7, 8, '#c9703f', '#c98a56'], [0, 2.5, 11.5, '#93ab6a', '#c98a56'], [8.6, 4.6, 9, '#f0e6d4', '#5b9aa8']]) row.push(jarGeo(r, h, c, l, 11).translate(x, 15.75, 0));
    this._mesh(join(row), m.kGloss, 36, 22.6, -171.5, hung);
    // up on the cupboards: a teapot, copper, a big bowl, a fern
    this._mesh(join([
      turn([[0, 0, '#d9705a'], [3.4, 0], [3.6, 0.5], [5.6, 2.6, '#e07f66'], [6.2, 5], [5.6, 7.4], [3.4, 9], [3, 9.2, CHINA], [3.2, 9.6, CHINA], [2, 10.6, '#e07f66'], [0.6, 11], [0.6, 11, CHINA], [1.1, 11.9, CHINA], [0, 12.6, CHINA]], 16),
      closedTube([V(5, 3.4, 0), V(8, 5, 0), V(9.4, 8, 0), V(11, 9, 0)], 1, 10, 8, 0.25), wire([V(-5.4, 7.4, 0), V(-9.2, 8, 0), V(-9.4, 4.4, 0), V(-5.6, 3, 0)], 0.6, '#d9705a', 10, 6)].map((g, i) => (i === 1 ? paint(g, '#d9705a') : g))), m.kGloss, -18, 56.3, -170, hung);
    this._mesh(join([turn([[0, 0, '#e2b04c'], [4, 0], [4.4, 0.8], [8, 4.6, '#e9bc5e'], [9.6, 7.6], [9.3, 7.8, CHINA], [7.6, 4.8, CHINA], [0, 2, CHINA]], 20).translate(0, 0, 0), jarGeo(3.4, 12, '#6fa3a6', '#4f8488', 12).translate(-20, 0, 0), jarGeo(2.7, 8.6, '#6fa3a6', '#4f8488', 12).translate(-27.5, 0, 0)]), m.kGloss, 190, 56.3, -170, hung);
    this._mesh(join([0, 1, 2].map((i) => turn([[0, 0, COPPER], [6.4 - i, 0], [6.8 - i, 0.4], [6.8 - i, 3.4], [7.2 - i, 3.5], [7, 3.9], [6.2 - i, 3.9, '#eddccb'], [0, 3.7, '#eddccb']], 14).translate(0, i * 3.8, 0))), m.kMetal, -178, 56.3, -170, hung);
    this._mesh(turn([[0, 0, '#f0e6d4'], [3, 0], [4.2, 5], [4.5, 6], [3.9, 6, '#5a4030'], [0, 6, '#5a4030']], 14), m.kGloss, 4, 56.3, -170, hung);
    this._mesh(join(Array.from({ length: 15 }, (_, i) => leafGeo(7 + (i % 4) * 1.6, 2.2, 6.5 - (i % 3) * 1.8, 5 + (i % 5), '#7cc05a', '#2f7f45', 0.15, 4).rotateY(i * 2.4).translate(4, 5.8, 0))), m.leaf, 0, 56.3, -170, hung);
    // a rail of tools under the cupboards, flat against the tiles
    this._mesh(join([wire([V(-52, 18.6, 0), V(0, 18.6, 0), V(54, 18.6, 0)], 0.42, STEEL, 2, 8), ...[-50, 0, 52].map((x) => turn([[1, -0.9, STEEL], [1, -0.5], [0.4, -0.3], [0.4, 0]], 12).rotateX(Math.PI / 2).translate(x, 18.6, 0)),
      ...['ladle', 'turner', 'whisk', 'spoon', 'masher', 'fork', 'turner', 'ladle'].map((k, i) => toolGeo(k, 11.5 + (i % 3) * 1.2, 0.34).scale(1, 1, 0.42).translate(-42 + i * 12, 18.2, 0.4))]), m.kMetal, 0, 0, -177, hung);
    // fridge tower: two rounded doors, long bars, a drawing held up by magnets
    this._mesh(block(41.6, 77.6, 33.6, 1.4, '#8dbcc6', 2), m.kGloss, -221, F + 38.9, -161.2);
    this._mesh(join([ // the side you walk past: a pressed panel between two seams, and a badge of vents
      panel(25.6, 72, [[0, 0.02, '#5d919d'], [0.3, 0.02, '#5d919d'], [0.5, 0.16, '#b4dce3'], [2.6, 0.16, '#97c6d0'], [2.9, 0.02, '#6fa3ae'], [3.4, 0.02, '#8dbcc6']]).rotateY(Math.PI / 2).translate(20.86, 0.4, -1.4),
      ...[0, 1, 2, 3].map((i) => block(0.24, 0.8, 11, 0.1, '#6fa3ae').translate(20.95, 27 - i * 1.9, -1.4))]), m.kGloss, -221, F + 38.9, -161.2, { cast: false });
    this._mesh(join([block(42, 49.4, 6.4, 1.9, '#a9d6de', 2).translate(0, 25.6, 0), block(42, 26, 6.4, 1.9, '#a9d6de', 2).translate(0, 64.6, 0)]), m.kGloss, -221, F, -141.2);
    this._mesh(join([handle(20, 0.75, 1.5, STEEL).translate(17.4, 38, 0), handle(11, 0.75, 1.5, STEEL).translate(17.4, 58.8, 0), block(9, 1.7, 0.3, 0.14, BRASS).translate(-12, 72.6, 0), block(41.6, 1.4, 1, 0.3, STEEL).translate(0, 1, -0.6)]), m.kMetal, -221, F, -138, hung);
    this._mesh(printOn(new THREE.PlaneGeometry(13, 13), 'note').rotateZ(-0.06), m.print, -226, F + 36, -137.94, still);
    this._mesh(join([['#e0533f', -226.5, 42], ['#f0b93a', -212, 30], ['#5b9aa8', -209, 41], ['#6fae52', -236, 27]].map(([c, x, y]) => turn([[1, 0, c], [1, 0.3], [0.8, 0.45], [0, 0.45]], 16).rotateX(Math.PI / 2).translate(x, F + y, 0))), m.kGloss, 0, 0, -137.95, still);
    addBox(-242, -200, -178, -138, F, F + 78, { surface: 'steel' });
    // sink with a faucet (the basin is filled with water: makes you Wet)
    this._mesh(join([panel(40, 22, [[0, -0.4, STEEL], [0, 0.12, STEEL], [0.25, 0.3, '#eef2f5'], [1.5, 0.3, STEEL], [2, 0.12, '#9aa5ae'], [3, 0.02, '#b4c4cf'], [6, 0.02, '#c4d4de']]).rotateX(-Math.PI / 2), ...[-19, 19].map((x) => turn([[0.5, 0.3, STEEL], [0.45, 0.42], [0, 0.44]], 10).translate(x, 0, -10))]), m.kMetal, -100, 0, -161, hung);
    this._water(-100, 0.35, -161, 17, 9);
    this._mesh(join([turn([[2.35, 0, STEEL], [2.35, 0.4], [1.9, 0.9], [1.6, 1.3], [1.45, 2.4], [1.45, 11.4], [1.95, 11.8, BRASS], [1.95, 12.8, BRASS], [1.5, 13.2, STEEL], [1.2, 14.2], [1.1, 16]], 16),
      solid(paint(new THREE.TorusGeometry(5, 1.1, 8, 14, Math.PI), STEEL).rotateY(Math.PI / 2)).translate(0, 16, 5),
      turn([[0.8, 0, '#5a636b'], [1.35, 0, STEEL], [1.45, 0.4], [1.45, 1.7], [1.1, 2.3]], 16).translate(0, 13.9, 10),
      wire([V(1, 12.3, 0), V(3, 12.6, 0), V(5.2, 14.4, 0)], 0.42, STEEL, 5, 6)]), m.kMetal, -100, 0, -174);
    addCyl(-100, -174, 2, 0, 18, { surface: 'steel' });
    for (let i = 0; i < 10; i++) { // the faucet's arch (0.35: solid along the arch, not a bar under it)
      const t0 = (i / 10) * Math.PI, t1 = ((i + 1) / 10) * Math.PI;
      this._rod(new THREE.Vector3(-100, 16 + 5 * Math.sin(t0), -169 - 5 * Math.cos(t0)), new THREE.Vector3(-100, 16 + 5 * Math.sin(t1), -169 - 5 * Math.cos(t1)), 1.1, 1, { surface: 'steel' });
    }
    // stove: two burners that cycle, a big stock pot and a range hood
    this._mesh(block(74, 0.6, 28, 0.22, '#2c2e36', 2), m.satin, 95, 0.3, -162, still);
    this._mesh(block(75, 0.3, 29, 0.14, STEEL), m.kMetal, 95, 0.15, -162, hung);
    { // printed on the glass: a fine border, a ring round each zone and the touch keys
      const line = '#767b84', T = [panel(71, 25, [[0, 0, line], [0.12, 0, line]], true).rotateX(-Math.PI / 2)];
      for (const x of [-17, 17]) for (const r of [9.4, 10.2]) T.push(turn([[r, 0, r > 10 ? line : '#c8553c'], [r - 0.2, 0]], 44).translate(x, 0, 0));
      for (let i = 0; i < 5; i++) T.push(turn([[0.7, 0, line], [0.55, 0]], 14).translate(-4.4 + i * 2.2, 0, 9.6));
      T.push(slab(0.9, 0.001, 0.18, '#d9dde2').translate(-4.4, 0, 9.6), slab(0.9, 0.001, 0.18, '#d9dde2').translate(4.4, 0, 9.6), slab(0.18, 0.001, 0.9, '#d9dde2').translate(4.4, 0, 9.6));
      this._mesh(join(T), m.cloth, 95, 0.612, -162, hung);
    }
    withSeed(LAYOUT.burner2, () => this._burner(78, 0.6, -162, 7, false));
    withSeed(LAYOUT.burner3, () => this._burner(112, 0.6, -162, 7, false));
    this._mesh(join([this._hoodGeo(), block(76, 5.4, 29, 0.8, CREAM.lit, 2).translate(0, 38.7, -163.4)]), m.kGloss, 95, 0, 0, still);
    this._mesh(join([block(76.6, 0.9, 1, 0.3, COPPER).translate(0, 36.6, -149), block(76.6, 0.9, 1, 0.3, COPPER).translate(0, 41, -149), ...[-38, 38].flatMap((x) => [36.6, 41].map((y) => slab(0.6, 0.9, 29, COPPER).translate(x, y, -163.4))), block(35, 1.2, 17.6, 0.4, COPPER).translate(0, 63, -169.2),
      ...[-18, 18].map((x) => panel(35, 25, [[0, 0, STEEL], [0.8, 0.2, STEEL], [1.4, -0.3, '#7d858c'], [2.4, -0.3, '#6b7278']]).rotateX(Math.PI / 2).translate(x, 35.9, -163.4))]), m.kMetal, 95, 0, 0, hung);
    // a stock pot of soup
    const loop = (s) => wire([V(s * 11.4, 11.5, -3), V(s * 13.6, 12, -2.4), V(s * 14.4, 12.2, 0), V(s * 13.6, 12, 2.4), V(s * 11.4, 11.5, 3)], 0.55, STEEL, 9, 6);
    this._mesh(join([turn([[0, 0, STEEL], [10.6, 0], [11.3, 0.5], [11.3, 0.5, COPPER], [11.36, 2.2, COPPER], [11.36, 2.2, STEEL], [11.6, 8], [11.7, 15.4], [12.1, 15.7], [12.1, 16.1], [11.7, 16.25], [11.3, 16.1], [11.2, 15.2, '#aab3bb']], 44), loop(1), loop(-1)]), m.kMetal, 170, 0, -162);
    this._mesh(turn([[11.3, 15.75, '#e0702a'], [10.6, 15.85, '#c94a1e'], [0, 15.85, '#d65a22']], 30), m.jam, 170, 0, -162, hung);
    this._mesh(join(Array.from({ length: 13 }, (_, i) => { const a = i * 2.4, r = Math.sqrt((i + 0.5) / 13) * 9.6, x = Math.cos(a) * r, z = Math.sin(a) * r;
      return (i % 3 === 0 ? turn([[1.55, 0, '#f08a2a'], [1.6, 0.2], [1.5, 0.36, '#ffb04a'], [0, 0.38, '#ff9a34']], 12) : i % 3 === 1 ? paint(new THREE.SphereGeometry(0.62, 6, 4), '#7cbf45') : leafGeo(2.4, 1.2, 0.3, 0.2, '#6fb944', '#3f8f3a', 0.15, 3)).translate(x, 15.82, z); })), m.leaf, 170, 0, -162, still);
    addCyl(170, -162, 11.3, 0, 8, { surface: 'steel' });
    addCyl(170, -162, 12, 8, 16, { surface: 'steel' });
    // coffee maker (tall cover)
    this._mesh(join([block(26, 26, 15.4, 1.6, '#3b3f49', 2).translate(0, 13, -0.3), panel(16, 12.6, [[0, 0, '#23252c'], [0.5, 0.2, '#4a4e5a'], [1.1, 0.2, '#4a4e5a'], [1.7, -0.05, '#17181d'], [3, -0.02, '#202229']]).translate(0, 7, 7.5), block(6, 2.6, 2.6, 0.6, '#23252c', 2).translate(0, 14.6, 8),
      block(12, 3.6, 0.5, 0.2, '#17181d').translate(-3.4, 22, 7.5), ...[-7.4, -5.6, -3, -1.2].map((x) => slab(1.1, 2.1, 0.1, '#8fe6cf').translate(x, 22, 7.8))]), m.kGloss, -165, 0, -168);
    this._mesh(join([block(26.3, 1.1, 15.8, 0.4, STEEL).translate(0, 17.8, -0.2), block(26.3, 0.9, 15.8, 0.4, STEEL).translate(0, 1.2, -0.2), ...[6, 9.6].map((x) => turn([[1.4, 0, STEEL], [1.4, 0.4], [1.1, 0.6], [0, 0.6]], 18).rotateX(Math.PI / 2).translate(x, 22, 7.6))]), m.kMetal, -165, 0, -168);
    this._mesh(turn([[0, 0.3, '#2c1409'], [5.4, 0.3], [6, 1.2, '#3a1c0c'], [6.05, 4, '#4a240f'], [5.8, 5.9, '#6b3a1a'], [0, 5.9, '#5a2f14']], 26), m.jam, -165, 0, -158); // (0.35) coffee in the pot
    this._mesh(turn([[0, 0.05], [5.6, 0.05], [6.2, 0.9], [6.28, 4], [5.9, 6.6], [4.6, 8.6], [4.5, 9.6]], 26), m.glassFull, -165, 0, -158, still);
    this._mesh(join([turn([[4.65, 9, STEEL], [4.85, 9.1], [4.85, 9.9], [4.5, 10.1]], 24), turn([[6.32, 3.8, STEEL], [6.36, 3.9], [6.26, 4.6], [6.2, 4.6]], 26)]), m.kMetal, -165, 0, -158, hung);
    this._mesh(turn([[0, 9.7, '#1d1f25'], [4.5, 9.7], [4.6, 9.9, '#2b2d35'], [4.6, 10.4], [3.4, 10.9], [0.9, 11], [0.9, 11.5], [0, 11.6]], 24), m.kGloss, -165, 0, -158, still);
    addBox(-178, -152, -176, -160, 0, 26, { surface: 'steel' }); // (0.35) the machine, and the pot in front of it (not a block above it)
    addCyl(-165, -158, 6.3, 0, 11, { surface: 'glass' });
    this._honey(20, 0, -160, 3.2);
  }
  // The range hood's slope and chimney.
  _hoodGeo() {
    const T = triangles(), ring = (x, z0, z1, y) => [[-x, y, z1], [x, y, z1], [x, y, z0], [-x, y, z0]], R = [ring(36.5, -178, -150.5, 41), ring(24, -178, -156, 50), ring(17, -178, -161, 62), ring(17, -178, -161, 74)];
    const a = V(), b = V(), c = V();
    for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) {
      const p = [R[i][k], R[i][(k + 1) % 4], R[i + 1][(k + 1) % 4], R[i + 1][k]]; a.fromArray(p[0]); b.fromArray(p[1]).sub(a); c.fromArray(p[2]).sub(a); b.cross(c).normalize();
      for (const q of [0, 1, 2, 0, 2, 3]) { T.P.push(...p[q]); T.N.push(b.x, b.y, b.z); T.C.push(...rgb(CREAM.mid)); T.U.push(0, 0); }
    }
    return fromTris(T);
  }

  // ------------------------------------------------------------------ dining area
  // The rug, drawn as shapes so its edges stay crisp under your feet: a banded border round a field of diamonds.
  _rug(cx, cz, w, d) {
    const T = triangles(), C = { red: '#4b6480', deep: '#384a64', cream: '#e2d2ae', teal: '#984a3c', gold: '#c39248' };
    const tri = (a, b, c, col) => { for (const p of [a, b, c]) { T.P.push(p[0], 0, p[1]); T.N.push(0, 1, 0); T.C.push(...rgb(col)); T.U.push(0, 0); } };
    const quad = (a, b, c, e, col) => { tri(a, b, c, col); tri(a, c, e, col); }; // corners go anticlockwise seen from above
    const X = w / 2, Z = d / 2, frame = (i, j, col) => {
      const o = [[-X + i, Z - i], [X - i, Z - i], [X - i, -Z + i], [-X + i, -Z + i]], n = [[-X + j, Z - j], [X - j, Z - j], [X - j, -Z + j], [-X + j, -Z + j]];
      for (let k = 0; k < 4; k++) quad(o[k], o[(k + 1) % 4], n[(k + 1) % 4], n[k], col);
    };
    frame(0, 2.2, C.deep); frame(2.2, 3.2, C.cream); frame(9.6, 10.6, C.cream); frame(10.6, 12, C.deep);
    const band = (len, put, i0, i1) => { const n = Math.round(len / 6.2), s = len / n; for (let i = 0; i < n; i++) { const a = -len / 2 + i * s, b = a + s, c = (a + b) / 2; put([[a, i0], [b, i0], [c, i1]], C.teal); put([[a, i0], [c, i1], [a, i1]], C.gold); put([[b, i0], [b, i1], [c, i1]], C.gold); } };
    for (const s of [1, -1]) { // teeth all round, between the cream lines
      band(w - 19.2, (p, col) => tri(...p.map(([u, i]) => [u * s, (Z - i) * s]), col), 3.2, 9.6);
      band(d - 19.2, (p, col) => tri(...p.map(([u, i]) => [(X - i) * s, -u * s]), col), 3.2, 9.6);
      for (const q of [1, -1]) { const x0 = X - 9.6, x1 = X - 3.2, z0 = Z - 9.6, z1 = Z - 3.2, p = [[x0 * s, z1 * q], [x1 * s, z1 * q], [x1 * s, z0 * q], [x0 * s, z0 * q]]; if (s * q < 0) p.reverse(); quad(...p, C.red); }
    }
    const fw = w - 24, fd = d - 24, nx = 9, nz = 5, sx = fw / nx, sz = fd / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = -fw / 2 + (i + 0.5) * sx, z = -fd / 2 + (j + 0.5) * sz, a = sx / 2, b = sz / 2, k = (i + j) % 2;
      const dia = (q) => [[x, z + b * q], [x + a * q, z], [x, z - b * q], [x - a * q, z]], box = [[x - a, z + b], [x + a, z + b], [x + a, z - b], [x - a, z - b]], D = dia(0.84), E = dia(0.62), I = dia(0.3);
      for (let q = 0; q < 4; q++) { const n = (q + 1) % 4; // (diamond point q faces the cell's side from corner q to n)
        tri(box[q], box[n], D[q], C.red); tri(D[q], box[n], D[n], C.red);
        quad(D[q], D[n], E[n], E[q], k ? C.cream : C.deep); quad(E[q], E[n], I[n], I[q], k ? C.teal : C.red); }
      quad(...I, k ? C.gold : C.cream);
    }
    this._mesh(fromTris(T), this.mats.cloth, cx, F + 0.02, cz, { cast: false });
    for (const k in T) T[k].length = 0;
    // the fringe (0.94): plump twisted tassels lying on the floor, bound at the neck, their threads parting at the end
    const face = (list) => { // [place, colour, which way it faces] for each corner, shaded round
      for (let i = 1; i + 1 < list.length; i++) {
        const q = [list[0], list[i], list[i + 1]], [a, b, c] = q.map((e) => e[0]); if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0) q.reverse();
        for (const [p, col, n] of q) { T.P.push(...p); T.N.push(...n); T.C.push(...rgb(col)); T.U.push(0, 0); }
      }
    };
    const TW = d / 42;
    for (const s of [1, -1]) for (let i = 0; i < 42; i++) {
      const z = -Z + (i + 0.5) * TW, len = 3 + 0.25 * Math.sin(i * 2.7), lean = 0.14 * Math.sin(i * 1.9), lit = i % 2 ? '#edca86' : '#e2ba72', low = i % 2 ? '#a9742f' : '#9a6828';
      // rings along it: [out from the rug, half as wide, how high its back is]
      const L = [0, 0.5, -0.86], O = [0, 1, 0], Q = [0, 0.5, 0.86], tie = '#8a5520', dark = '#8d5c22'; // (its two sides roll down to the floor)
      const R = [[0, 0.6, 0.24, low, lit], [0.55, 0.72, 0.44, low, lit], [0.9, 0.46, 0.27, dark, tie], [len - 0.1, 0.98, 0.34, low, lit]].map(([x, h, y, c0, c1]) => { const c = z + (lean * x) / len, q = s * (X + x); return [[[q, 0, c - h], c0, L], [[q, y, c], c1, O], [[q, 0, c + h], c0, Q]]; });
      for (let k = 0; k + 1 < R.length; k++) for (const e of [0, 1]) face([R[k][e], R[k][e + 1], R[k + 1][e + 1], R[k + 1][e]]);
      const E = R[3], cz = z + lean, out = s * (X + len - 0.1), cut = [-0.36, 0.4].map((o) => [[out, 0.24, cz + o], lit, O]), mid = [E[0], cut[0], cut[1], E[2]];
      [-0.8, 0.02, 0.78].forEach((o, k) => face([mid[k], ...(k === 1 ? [E[1]] : []), mid[k + 1], [[s * (X + len + [0.05, 0.14, 0.08][k]), 0.02, cz + o], lit, O]])); // (three locks of thread)
    }
    this._mesh(fromTris(T), this.mats.cloth, cx, F + 0.02, cz, { cast: false, shade: false });
  }
  // A dining chair in its own frame: standing on y 0, its back at +z. [shape, material] pairs.
  _chairLook() {
    if (this.chair) return this.chair.map(([g, mat]) => [g.clone(), mat]);
    const m = this.mats, top = 17.5, W = WALNUT, leg = [[0, 0, WALNUT2], [0.6, 0], [0.72, 0.16], [0.86, 2.2, W], [1, 2.7], [0.82, 3.6], [1, 15.6]];
    const slats = panel(4, 12.2, [[0, 0, WALNUT2], [0.45, 0.42, W], [1, 0.42, '#a9713f']]);
    this.chair = [[join([
      ...[[-7.5, -6.5], [7.5, -6.5], [-7.5, 6.5], [7.5, 6.5]].map(([x, z]) => turn(leg, 9).translate(x, 0, z)),
      block(18, 1.2, 16, 0.5, W).translate(0, top - 1.4, 0), slab(14, 1.9, 0.9, WALNUT2).translate(0, top - 2.9, -6.6), slab(14, 1.9, 0.9, WALNUT2).translate(0, top - 2.9, 6.6), ...[-7.6, 7.6].map((x) => slab(0.9, 1.9, 12, WALNUT2).translate(x, top - 2.9, 0)),
      ...[-7.9, 7.9].map((x) => post(2.2, 20, 2, 0.6, W).translate(x, top + 10, 7.5)), block(17.8, 4.6, 2, 0.8, W).translate(0, top + 17.6, 7.5), slab(14, 2.4, 1.7, W).translate(0, top + 1.6, 7.5),
      slab(14.6, 12.6, 0.9, WALNUT2).translate(0, top + 9, 7.5), ...[1, -1].flatMap((s) => [-4.6, 0, 4.6].map((x) => slats.clone().rotateY(s > 0 ? 0 : Math.PI).translate(x, top + 8.9, 7.5 + s * 0.45))),
    ]), m.timber], [this._cushion(17.2, 1.7, 15.2).translate(0, top - 0.86, -0.2), m.cloth]];
    return this._chairLook();
  }
  // (0.94) A seat pad: woven cloth, quilted three by three with a button where the seams cross, dark piping round its edge.
  _cushion(w, h, d) {
    const n = 9, g = blank((n + 1) * (n + 1), n * n * 2), P = g.attributes.position.array, I = g.index.array, bite = (u) => (Math.round(u * n) % 3 ? 1 : 0.12); let k = 0;
    const line = (i) => (i / n - 0.5) * 0.965; // (three steps to a square of the quilt)
    for (let j = 0, q = 0; j <= n; j++) for (let i = 0; i <= n; i++, q += 3) {
      const u = i / n, v = j / n, rim = Math.min(1, 8 * Math.min(u, 1 - u, v, 1 - v));
      P[q] = line(i) * w; P[q + 1] = h * (0.16 + 0.34 * rim * (0.35 + 0.65 * Math.sqrt(bite(u) * bite(v)))); P[q + 2] = line(j) * d;
      if (i < n && j < n) { const a = j * (n + 1) + i, b = a + n + 1; I.set([a, b, a + 1, a + 1, b, b + 1], k); k += 6; }
    }
    paint(smoothNormals(g), (x, y, z, c) => c.copy(hue('#984638')).lerp(hue('#cc7a62'), clamp((y / h - 0.2) / 0.24, 0, 1)));
    const pipe = block(w, h * 0.62, d, h * 0.3, '#8f3f36').translate(0, -h * 0.16, 0);
    const buttons = []; for (const x of [0, 1]) for (const z of [0, 1]) buttons.push(turn([[0.55, 0, '#e8b98f'], [0.36, 0.2], [0, 0.24]], 7).translate((x - 0.5) * w * 0.322, h * 0.26, (z - 0.5) * d * 0.322));
    return join([g, pipe, buttons]);
  }
  _dining() {
    const m = this.mats;
    const tTop = -6, tBot = -8.5;
    // rug under the table
    this._rug(0, 105, 190, 110);
    // the table: walnut planks between two end boards, a moulded apron and turned legs
    this._mesh(plank(chip(112, tTop - tBot, 50, 0.5, 2), '#977c67', { ox: 11, oz: 21 }), m.wood, 0, (tTop + tBot) / 2, 105);
    for (const s of [-1, 1]) this._mesh(plank(chip(6.1, tTop - tBot, 50, 0.5, 2), '#836a58', { turn: true, ox: 2 + s }), m.wood, s * 58.95, (tTop + tBot) / 2, 105);
    addBox(-62, 62, 80, 130, tBot, tTop, { surface: 'wood' });
    this._mesh(join([...[-20.6, 20.6].map((z) => block(110, 3.4, 1.4, 0.4, WALNUT2).translate(0, 0, z)), ...[-56.4, 56.4].map((x) => block(1.4, 3.4, 39, 0.4, WALNUT2).translate(x, 0, 0))]), m.timber, 0, tBot - 1.6, 105, { cast: false });
    for (const [x, z] of [[-56, 85], [56, 85], [-56, 125], [56, 125]]) {
      this._mesh(turn([[1.5, 0, WALNUT2], [2.1, 1], [1.6, 2.6, WALNUT], [2.5, 12.5], [2.2, 16.4], [1.75, 17.2, WALNUT2], [2.3, 17.8], [2.3, 18.7], [1.8, 19.4, WALNUT], [2.6, 22], [2.6, 27.5]], 17), m.timber, x, F, z);
      addCyl(x, z, 2.6, F, tBot, { surface: 'wood' });
    }
    // chairs: you can walk under them and use the seats as cover
    for (const [x, z, s] of [[-32, 70, -1], [32, 70, -1], [-32, 140, 1], [32, 140, 1]]) {
      const seatTop = F + 17.5;
      for (const [g, mat] of this._chairLook()) this._mesh(s > 0 ? g : g.rotateY(Math.PI), mat, x, F, z);
      addBox(x - 9, x + 9, z - 8, z + 8, seatTop - 2, seatTop, { surface: 'wood' });
      for (const [lx, lz] of [[-7.5, -6.5], [7.5, -6.5], [-7.5, 6.5], [7.5, 6.5]]) {
        addCyl(x + lx, z + lz, 1, F, seatTop - 2, { surface: 'wood' });
      }
      const bz = z + s * 7.5;
      addBox(x - 9, x + 9, bz - 1, bz + 1, seatTop, seatTop + 20, { surface: 'wood' });
    }
    // on the table: plates on striped mats with a fork and knife, glasses, a fruit bowl
    const cutlery = [];
    for (const [x, z] of [[-32, 94], [32, 94], [-32, 118], [32, 118]]) {
      const mat = []; // stripes side by side: one flat cloth
      for (const [a, b, c] of [[-13, -11.6, '#4f8184'], [-11.6, -10.9, '#f0e4c8'], [-10.9, 10.9, '#7fa8a4'], [10.9, 11.6, '#f0e4c8'], [11.6, 13, '#4f8184']]) mat.push(paint(new THREE.PlaneGeometry(b - a, 17).rotateX(-Math.PI / 2), c).translate((a + b) / 2, 0, 0));
      this._mesh(join(mat), m.cloth, x, tTop + 0.02, z, { cast: false });
      const s = z < 105 ? 1 : -1;
      cutlery.push(place(join([paint(closedTube([V(0, 0, -6.6), V(0, 0, -2), V(0, 0, 1.6)], 0.62, 6, 6, 0.4), '#d6dde2').scale(1, 0.32, 1).translate(0, 0.2, 0), block(1.9, 0.26, 1.7, 0.12, '#d6dde2').translate(0, 0.2, 2), ...[-0.72, 0, 0.72].map((q) => post(0.4, 4.2, 0.24, 0.11, '#d6dde2').rotateX(Math.PI / 2).translate(q, 0.2, 4.6))]), 0, 0, 0, Math.PI).translate(x - s * 9.2, tTop + 0.03, z));
      cutlery.push(join([paint(closedTube([V(0, 0, -0.6), V(0, 0, 3), V(0, 0, 6.6)], 0.66, 6, 6, 0.35), '#d6dde2').scale(1, 0.34, 1).translate(0, 0.21, 0), slab(1.5, 0.16, 7.4, '#e4eaee').translate(0.15, 0.2, -3.8)]).translate(x + s * 9.2, tTop + 0.03, z));
      this._mesh(plateGeo(7, 0.52, '#c9705a', 32), m.kGloss, x, tTop, z);
      addCyl(x, z, 7, tTop, tTop + 0.5, { surface: 'ceramic' });
    }
    this._mesh(join(cutlery), m.kMetal, 0, 0, 0, { cast: false });
    for (const [x, z] of [[-14, 90], [16, 124]]) {
      this._mesh(turn([[2.62, 8.3], [2.8, 11]], 22), m.glass, x, tTop, z, { cast: false }); // (0.94) solid-looking where it's empty, clear where there's juice
      this._mesh(turn([[0, 0.02], [2.2, 0.02], [2.42, 0.4], [2.65, 8.3]], 22), m.glassFull, x, tTop, z, { cast: false });
      this._glassRim(x, tTop + 10.9, z, 2.8);
      this._mesh(join([turn([[0, 0.7, '#f07a1c'], [2.15, 0.7], [2.5, 8.2, '#ffa53a'], [2.42, 8.4, '#ffc56a'], [0, 8.4, '#ffb14a']], 22), turn([[0, 0, '#ffb23c'], [1.7, 0], [1.75, 0.18, '#ff8f1f'], [1.7, 0.36], [1.5, 0.36, '#fff0c9'], [1.4, 0.37, '#ffb84a'], [0, 0.37, '#ffcf7a']], 22).rotateX(1.15).rotateY(x * 0.1).translate(1.1, 10.2, 1)]), m.jam, x, tTop, z);
      this._mesh(wire([V(-1.4, 1, -0.6), V(0.2, 9, 0.2), V(0.9, 12.6, 0.5), V(2.2, 13.6, 1)], 0.22, x < 0 ? '#e0533f' : '#4f93a0', 9, 6), m.matte, x, tTop, z, { cast: false });
      addCyl(x, z, 2.6, tTop, tTop + 8.6, { surface: 'glass' }); // (0.35) solid up to the juice, then the glass's wall
      this._ring(x, z, 2.8, 0.5, tTop + 8.6, tTop + 11, 8, { surface: 'glass' });
    }
    // (0.35) a blue bowl with a cream inside: its top no longer shows the table through it
    this._mesh(turn([[0, 0.02, '#2f6f9f'], [5.2, 0.02], [5.6, 0.45], [6.55, 0.75], [7.05, 1.4, '#3a86b4'], [7.45, 2.2], [7.8, 3.3], [7.8, 3.3, CHINA], [7.93, 4.2, CHINA], [7.93, 4.2, '#3a86b4'], [8.02, 4.9], [7.9, 5.12, '#5aa6cc'], [7.6, 5, CHINA], [7, 2.8, CHINA], [5, 1.4, '#e5dac6'], [0, 1.1]], 38), m.kGloss, 0, tTop, 106);
    this._roundCols(0, 106, tTop, tTop + 5, 3, (y) => Math.sqrt(Math.max(0, 64 - (tTop + 5 - y) ** 2)), { surface: 'ceramic' });
    this._honey(46, tTop, 106, 3);
  }

  // ------------------------------------------------------------------ obstacles (0.4): cover and things to climb
  // With the double jump a Titan reaches about 9.5 m, so sugar cubes, plates and the colander are climbable.
  _obstacles() {
    const m = this.mats;
    // a tin: pressed ribs over and under its label, a rolled rim at each end (0.94)
    const tin = (h) => turn([[0, 0.3, '#9aa3ab'], [5.4, 0.3], [5.6, 0], [6.02, 0.2, STEEL], [5.72, 0.75], [5.9, 1.15], [5.72, 1.5], [5.72, h - 1.5], [5.9, h - 1.15], [5.72, h - 0.75], [6.02, h - 0.2, '#eef2f5'], [5.6, h], [5.4, h - 0.3, '#b9c2ca'], [0, h - 0.3]], 22);
    const wrap = (h) => printOn(new THREE.CylinderGeometry(5.86, 5.86, h - 2.8, 30, 1, true), 'can');
    const standingCan = (x, z) => {
      this._mesh(tin(16), m.kMetal, x, F, z);
      this._mesh(wrap(16), m.print, x, F + 8, z);
      addCyl(x, z, 6, F, F + 16, { surface: 'steel' });
    };
    standingCan(-120, -60);
    standingCan(170, 90);
    // a can lying on its side
    this._mesh(tin(16).rotateZ(-Math.PI / 2), m.kMetal, 102, F + 6, -80);
    this._mesh(wrap(16).rotateY(1.1).rotateZ(-Math.PI / 2), m.print, 110, F + 6, -80);
    this._lyingCyl('x', 102, 118, F + 6, -80, 6, { surface: 'steel' }); // (0.35) round, not a crate

    // rolling pin (low wall you can hop onto)
    const BEECH = '#e3b67c', BEECH2 = '#c08a52';
    this._mesh(join([turn([[0, -20, BEECH2], [1.6, -20], [2.35, -19.7, BEECH], [2.6, -18.9], [2.6, 18.9], [2.35, 19.7], [1.6, 20, BEECH2], [0, 20]], 22),
      ...[-1, 1].map((s) => { const g = turn([[0.7, 19.6, STEEL], [0.7, 20.6, STEEL], [0.95, 20.6, '#b5503c'], [1.25, 21.4], [1.05, 23], [1.3, 26.5], [1.25, 28.8], [0.8, 29.8], [0, 30]], 12); return s > 0 ? g : g.rotateX(Math.PI); })].map((g) => { const p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const k = 0.95 + 0.07 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 17 + 1) * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 5); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k * k, c.getZ(i) * k * k); } return g; })).rotateX(Math.PI / 2), m.matte, -150, F + 2.6, 120);
    this._lyingCyl('z', 100, 140, F + 2.6, -150, 2.6, { surface: 'wood' }); // (0.35) the pin, then its thinner handles
    for (const [z0, z1] of [[90, 100], [140, 150]]) this._lyingCyl('z', z0, z1, F + 2.6, -150, 1.2, { surface: 'wood' });

    // colander dome: pierced in rings, its foot on top
    const dome = [], hole = new THREE.CircleGeometry(0.44, 7), up = V(0, 0, 1), nrm = V();
    for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; dome.push([Math.max(0, 10 * Math.cos(a)), 10 * Math.sin(a), i % 6 ? '#dfe5ea' : STEEL]); }
    const holes = [];
    for (const [a, n] of [[0.3, 26], [0.48, 23], [0.66, 20], [0.84, 15], [1.02, 10]]) for (let i = 0; i < n; i++) {
      const t = ((i + (n % 2) * 0.5) / n) * Math.PI * 2; nrm.set(Math.cos(a) * Math.cos(t), Math.sin(a), Math.cos(a) * Math.sin(t));
      holes.push(paint(hole.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, nrm)), '#3a4148').translate(nrm.x * 10.02, nrm.y * 10.02, nrm.z * 10.02));
    }
    const grip = (s) => wire([V(s * 9.9, 1, -3.4), V(s * 12, 1, -2.6), V(s * 12.6, 1, 0), V(s * 12, 1, 2.6), V(s * 9.9, 1, 3.4)], 0.42, STEEL, 8, 6);
    this._mesh(join([turn([[9.6, 0.05, STEEL], [10.9, 0.05], [11.1, 0.4], [10, 0.8]], 32), turn(dome, 32), turn([[4, 9.1, STEEL], [4.1, 10], [3.8, 10.2], [3.6, 9.2]], 18), ...holes, grip(1), grip(-1)]), m.kMetal, 180, F, -40);
    this._roundCols(180, -40, F, F + 9.6, 4, (y) => Math.sqrt(Math.max(0, 100 - (y - F) ** 2)), { surface: 'steel' }); // (0.35) a dome, not a drum

    // sugar cubes: stacked steps
    const sugar = (s) => paint(chip(s, s, s, s * 0.1, 2), (x, y, z, c) => c.copy(hue('#f8f0e0')).lerp(hue('#ffffff'), 0.5 + 0.5 * bump(x * 3, y * 3, z * 3)));
    const cube = (x, z, s, level = 0) => {
      const y0 = F + level * s;
      this._mesh(sugar(s), m.matte, x, y0 + s / 2, z);
      addBox(x - s / 2, x + s / 2, z - s / 2, z + s / 2, y0, y0 + s, { surface: 'sugar' });
    };
    cube(-100, -30, 4.5); cube(-100, -30, 4.5, 1); cube(-94, -24, 4.5); cube(-104.5, -20.5, 4.5);
    cube(100, -20, 4.5); cube(100, -20, 4.5, 1); cube(106, -14, 4.5);
    cube(30, 150, 4.5); cube(36, 146, 4.5);

    // a stack of plates
    this._mesh(join(Array.from({ length: 6 }, (_, i) => plateGeo(9 - (i % 2) * 0.35, 0.92, CHINA, 34, true, i < 5, ['#4f93a0', '#d9705a', '#e8b84f'][i % 3]).translate(0, i * 0.92, 0))), m.kGloss, -190, F, 20);
    addCyl(-190, 20, 9, F, F + 5.5, { surface: 'ceramic' });

    // milk carton (tall cover): its gable folded to a crimp
    this._mesh(carton(12, 20, 12, 'milk', 'milkSide', 0.3), m.print, 200, F + 10, 140);
    {
      const T = triangles(), e = 5.95, r = 0.35, tri = (p, c) => { const a = V(...p[0]), n = V(...p[1]).sub(a).cross(V(...p[2]).sub(a)).normalize(); for (const q of p) { T.P.push(...q); T.N.push(n.x, n.y, n.z); T.C.push(...rgb(c)); T.U.push(0, 0); } };
      const A = [-e, 0, e], B = [e, 0, e], C = [e, 0, -e], D = [-e, 0, -e], P = [-e, 4.8, r], Q = [e, 4.8, r], R = [e, 4.8, -r], O = [-e, 4.8, -r], blue = '#3a7fc0', pale = '#f0eee4', fold = '#d5dbe0';
      tri([A, B, Q], blue); tri([A, Q, P], blue); tri([C, D, O], blue); tri([C, O, R], blue); // the two slopes
      for (const s of [1, -1]) { const a = s > 0 ? B : D, b = s > 0 ? C : A, c = s > 0 ? Q : O, d = s > 0 ? R : P, k = [s * (e - 1.5), 2.9, 0]; tri([a, b, k], fold); tri([a, k, c], '#ffffff'); tri([b, d, k], '#ffffff'); } // and the tucked-in ends
      this._mesh(join([fromTris(T), block(12, 1.7, 0.75, 0.15, '#f0eee4').translate(0, 5.5, 0), turn([[1.5, 0, '#d9483a'], [1.5, 0.9], [1.3, 1.1], [0, 1.1]], 20).rotateX(0.9).translate(0, 2.4, 3.3)]), m.matte, 200, F + 19.95, 140);
    }
    addBox(194, 206, 134, 146, F, F + 26, { surface: 'cardboard' });

    // lemons
    const lemonGeo = () => shape(new THREE.SphereGeometry(3.5, 20, 12), (v) => { const u = v.x / 3.5, nib = Math.max(0, Math.abs(u) - 0.86) / 0.14; v.x *= 1.24 + 0.14 * nib; v.y *= 1 + 0.02 * nib; });
    for (const [x, z, a] of [[-75, 60, 0.4], [150, -10, 1.2]]) {
      this._mesh(paint(lemonGeo(), (px, py, pz, c) => { mixHex('#f0b81c', '#ffe04a', 0.55 + py / 7 + 0.12 * bump(px * 5, py * 5, pz * 5), c); if (Math.abs(px) > 4.4) c.lerp(hue('#b9b53a'), 0.55); }), m.food, x, F + 3.4, z).rotation.y = a;
      addCyl(x, z, 3.8, F, F + 6.8, { surface: 'fruit' });
    }

    // island: a stick of butter, half out of its wrapper, and a sugar cube
    this._mesh(paint(chip(6.9, 2.44, 2.94, 0.3, 2), (x, y, z, c) => c.copy(hue('#f5d673')).lerp(hue('#ffedaa'), clamp(0.5 + y * 0.45, 0, 1))), m.food, -36.5, 1.24, 6.5);
    {
      const g = rbox(3.9, 2.56, 3.06, 0.28), uv = g.attributes.uv, per = uv.count / 6;
      for (let i = 0; i < uv.count; i++) if (i < 2 * per) uv.setXY(i, uv.getX(i) * 0.1, 0.5); else if (i >= 2 * per && i < 4 * per) uv.setY(i, 1 - uv.getY(i));
      this._mesh(printOn(g, 'butter'), m.print, -38.08, 1.28, 6.5);
      const crease = []; for (let i = 0; i < 9; i++) crease.push(slab(0.5, 0.05, 0.36, '#e9e2d0').rotateZ(0.25).rotateY(i % 2 ? 0.3 : -0.25).translate(-36.1, 0.03, 4.9 + i * 0.4));
      this._mesh(join(crease), m.matte, 0, 0, 0, { cast: false });
    }
    addBox(-40, -33, 5, 8, 0, 2.5, { surface: 'butter' });
    this._mesh(sugar(3), m.matte, 52, 1.5, 4);
    addBox(50.5, 53.5, 2.5, 5.5, 0, 3, { surface: 'sugar' });

    // back counter: a stack of bowls and a row of spice jars
    // (0.35) teal with a cream inside, so the top bowl doesn't blend into the wooden counter
    const bowls = [];
    for (let i = 0; i < 3; i++) {
      const c = ['#2f8f9d', '#e0a94a', '#d9705a'][i], r = 7 - i * 0.2;
      bowls.push(turn([[0, 0, c], [4.3, 0], [4.5, 0.35], [5.4, 0.8], [6.3, 1.5], [r * 0.985, 2.1], [r * 0.985, 2.1, CHINA], [r, 2.36, CHINA], [r * 0.97, 2.46, CHINA], [r * 0.93, 2.3], ...(i < 2 ? [] : [[5.9, 1.45], [4.6, 1.02, '#e8dfcd'], [0, 1]])], 26).translate(0, i * 1.6, 0));
      addCyl(-15, -163, 5.2, i * 1.6, i * 1.6 + 1.2, { surface: 'ceramic' });
      addCyl(-15, -163, 6.4 - i * 0.2, i * 1.6 + 1.2, i * 1.6 + 2.4, { surface: 'ceramic' });
    }
    this._mesh(join(bowls), m.kGloss, -15, 0, -163);
    const spices = ['#b5471b', '#d9a21b', '#6b8e23', '#7a3b1b', '#c2410c'], fill = [], jars = [], caps = [], names = [];
    spices.forEach((col, i) => {
      const x = 190 + i * 8;
      fill.push(paint(new THREE.CylinderGeometry(1.7, 1.7, 4.9, 14), (px, py, pz, c) => c.set(col).multiplyScalar(0.92 + 0.16 * bump(px * 6 + i, py * 6, pz * 6))).translate(x, 2.6, 0));
      jars.push(turn([[0, 0.02], [1.6, 0.02], [1.8, 0.25], [1.8, 5.2], [1.6, 5.8]], 14).translate(x, 0, 0));
      names.push(printOn(new THREE.CylinderGeometry(1.83, 1.83, 3, 10, 1, true, -1.05, 2.1), 'spice' + i).translate(x, 2.7, 0));
      caps.push(turn([[1.6, 5.7, BRASS], [1.9, 5.8], [1.9, 6.9], [1.75, 7.1], [1.6, 7.15], [0, 7.08]], 14).translate(x, 0, 0));
      addCyl(x, -171, 1.9, 0, 7.2, { surface: 'glass' });
    });
    this._mesh(join(fill), m.matte, 0, 0, -171); this._mesh(join(caps), m.kMetal, 0, 0, -171);
    this._mesh(join(names), m.print, 0, 0, -171, { cast: false }); this._mesh(join(jars), m.glassFull, 0, 0, -171, { cast: false });

    // table: a pepper mill and a napkin holder
    this._mesh(turn([[0, 0, WALNUT2], [1.9, 0], [2, 0.4], [2, 1.3], [1.75, 1.8, WALNUT], [1.45, 3.4], [1.35, 5], [1.55, 6.6], [1.85, 7.6], [1.85, 8.3], [1.5, 8.6, WALNUT2], [1.2, 8.7]], 20), m.timber, -8, -6, 124);
    this._mesh(turn([[1.25, 8.6, BRASS], [1.3, 8.8], [1.2, 9], [1.5, 9.5, STEEL], [1.45, 10.1], [0.9, 10.45], [0.35, 10.5], [0.45, 10.8, BRASS], [0, 11]], 16), m.kMetal, -8, -6, 124);
    addCyl(-8, 124, 2, -6, 4.5, { surface: 'wood' });
    this._mesh(join([...[-0.86, 0.86].map((z) => wire([V(-2.8, 0.3, z), V(-2.9, 4, z), V(-1.6, 6.5, z), V(0, 6.9, z), V(1.6, 6.5, z), V(2.9, 4, z), V(2.8, 0.3, z)], 0.17, STEEL, 12, 4)), block(6, 0.4, 2, 0.15, STEEL).translate(0, 0.22, 0)]), m.kMetal, 10, -6, 92);
    this._mesh(join(Array.from({ length: 5 }, (_, i) => block(4.7 - (i % 2) * 0.12, 7.6 - (i % 3) * 0.14, 0.24, 0.1, i === 2 ? '#e9a08c' : '#fbf5e8').translate(0, 4.1, (i - 2) * 0.28))), m.matte, 10, -6, 92);
    addBox(7.6, 12.4, 91.3, 92.7, -6, 2, { surface: 'ceramic' }); // (0.52) solid
    addBox(7, 13, 91, 93, -6, 1, { surface: 'steel' });
  }

  // ------------------------------------------------------------------ giant foods and knocked-over chairs (0.16)
  // More cover and more to climb, all over the kitchen. Giant foods are vertex-coloured with two
  // shared materials, so all of them together cost two draw calls.
  _giants() {
    const m = this.mats;
    const food = (geo, color, x, y, z, matte = false) => this._mesh(color ? paint(geo, color) : geo, matte ? m.foodMatte : m.food, x, y, z);
    const fruit = { surface: 'fruit' };

    // --- floor: an apple that rolled away
    {
      const x = 62, z = -88, R = 4.5;
      const cy = F + 0.86 * R;
      food(appleGeo(R, ['#a5121c', '#d3241f', '#ee5a2e'], '#f2c24a', 35, 18), null, x, cy, z);
      food(stalkGeo(0.24, 2.2, 0.5), null, x, cy + R * 0.6, z, true);
      this._mesh(leafGeo(3.6, 1.9, 1.1, 0.9).rotateY(0.9), m.leaf, x + 0.2, cy + R * 0.82, z + 0.1);
      addCyl(x, z, R * 0.93, F, cy + R * 0.9, fruit);
    }

    // --- floor: a whole watermelon on its side
    {
      const x = -185, z = -80;
      // nine dark stripes, their wavy edges lying along the shape's own edges so they stay crisp up close
      const TONE = [0.85, 1, 0.85, 0.08, 0, 0.08], cols = 54, rows = 22, rind = new THREE.SphereGeometry(1, cols, rows), P = rind.attributes.position.array, dark = [];
      const edge = (k, px) => { k %= 9; const mid = 0.12 * Math.sin(px * 0.8 + k * 1.7), half = 0.23 + 0.075 * Math.sin(px * 2.3 + k * 2.1) + 0.035 * Math.sin(px * 3.9 + k * 4.7); return [0.25 + mid - half, 0.25 + mid + half]; };
      for (let q = 0, j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++, q += 3) {
        const k = Math.floor(i / 6), px = Math.cos((j / rows) * Math.PI) * 11, r = Math.sin((j / rows) * Math.PI), [l, h] = edge(k, px), n = edge(k + 1, px)[0] + 1;
        const a = ((k + [l, (l + h) / 2, h, h + 0.07, (h + n) / 2, n - 0.07][i % 6]) / 9) * Math.PI * 2;
        P[q] = -Math.cos(a) * r; P[q + 2] = Math.sin(a) * r; dark.push(TONE[i % 6]);
      }
      let at = 0;
      food(smoothNormals(paint(rind.rotateZ(Math.PI / 2).scale(11, 7.4, 7.6), (px, py, pz, c) => {
        const t = dark[at++]; if (t > 0.5) mixHex('#2a7d3c', '#14552c', (t - 0.85) / 0.15, c); else mixHex('#b4dc7c', '#7fc255', t / 0.08, c);
        c.lerp(hue('#d6cf7a'), clamp((-py - 5.2) / 1.6, 0, 0.75)); // the pale spot it grew on
        c.lerp(hue('#c9b96a'), clamp((Math.abs(px) - 10.7) * 4, 0, 0.8));
      })), null, x, F + 7.1, z);
      food(stalkGeo(0.42, 2.6, 1.4).rotateZ(-1.25), null, x + 10.7, F + 7.2, z, true);
      for (let i = 0; i < 6; i++) { // (0.35) six slices along its length, each round in cross-section
        const a = -11 + (22 * i) / 6, b = -11 + (22 * (i + 1)) / 6, k = Math.sqrt(1 - (((a + b) / 2) / 11) ** 2);
        for (const [w, h] of [[0.95, 0.3], [0.7, 0.7], [0.3, 0.95]]) addBox(x + a, x + b, z - 7.6 * k * w, z + 7.6 * k * w, F + 7.1 - 7.4 * k * h, F + 7.1 + 7.4 * k * h, fruit);
      }
    }

    // --- floor: a broccoli tree you can hide under
    {
      const x = -30, z = -92;
      food(shape(new THREE.CylinderGeometry(2.3, 3, 10, 18, 4), (v) => { const a = Math.atan2(v.z, v.x), u = v.y / 10 + 0.5, k = 1 + 0.07 * Math.cos(a * 6) - 0.14 * Math.sin(u * Math.PI); v.x *= k; v.z *= k; }), (px, py, pz, c) => mixHex('#dcecae', '#8dbd57', (py + 5) / 10, c), x, F + 5, z, true);
      const limbs = [];
      for (let i = 0; i < 7; i++) limbs.push(new THREE.CylinderGeometry(0.75, 1.4, 7, 7, 1, true).translate(0, 3.5, 0).rotateZ(0.8).rotateY((i / 7) * Math.PI * 2));
      food(join(limbs), '#a6cf6c', x, F + 8.2, z, true);
      const florets = [[0, 1.4, 0, 4.4]];
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; florets.push([Math.cos(a) * 4.4, 0.4, Math.sin(a) * 4.4, 3.4]); }
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.3; florets.push([Math.cos(a) * 7.4, -1.8, Math.sin(a) * 7.4, 2.8]); }
      const buds = (n) => Array.from({ length: n }, (_, i) => { const y = 1 - ((i + 0.5) / n) * 1.9, q = Math.sqrt(1 - y * y); return [Math.cos(i * 2.39996) * q, y, Math.sin(i * 2.39996) * q]; });
      const big = buds(46), small = buds(27), heads = [];
      for (const [ox, oy, oz, s] of florets) { // each a cluster of tight round buds, pale at the tips and dark in between
        const B = s > 4 ? big : small, g = ball(1, s > 4 ? 5 : 4), P = g.attributes.position.array, tips = [];
        for (let i = 0; i < P.length; i += 3) {
          let m = -1; for (const b of B) { const d = b[0] * P[i] + b[1] * P[i + 1] + b[2] * P[i + 2]; if (d > m) m = d; }
          const t = clamp((m - (s > 4 ? 0.945 : 0.9)) * (s > 4 ? 20 : 12), 0, 1), k = s * (0.86 + 0.17 * Math.sqrt(t) + 0.03 * bump(P[i] * 2 + ox, P[i + 1] * 2, P[i + 2] * 2 + oz));
          tips.push(t * (0.8 + 0.2 * P[i + 1])); // (buds show from underneath too)
          P[i] *= k; P[i + 1] *= k * 0.94; P[i + 2] *= k;
        }
        smoothNormals(g); let i = 0;
        paint(g, (px, py, pz, c) => mixHex('#145230', '#7cc648', 0.06 + 0.94 * tips[i++], c)).translate(ox, oy, oz);
        heads.push(trim(g, (px, py, pz) => florets.some(([a, b, c, q]) => (a !== ox || c !== oz) && Math.hypot(px - a, (py - b) / 0.94, pz - c) < q * 0.9))); // (what is buried in its neighbours)
      }
      food(join(heads), null, x, F + 13, z, true);
      addCyl(x, z, 3, F, F + 10, fruit);
      addCyl(x, z, 8.6, F + 9.4, F + 12.5, fruit); // (0.35) the crown narrows toward the top
      addCyl(x, z, 7.2, F + 12.5, F + 15.2, fruit);
      addCyl(x, z, 4.6, F + 15.2, F + 17.6, fruit);
    }

    // --- floor: a dropped donut (stand in the hole)
    {
      const x = 172, z = 122, R = 5.5, r = 2.3;
      food(trim(new THREE.TorusGeometry(R, r, 14, 34).rotateX(Math.PI / 2), (px, py) => py > 1), (px, py, pz, c) => { mixHex('#eebd76', '#b8743a', Math.abs(py / r - 0.05) * 1.1, c); if (Math.abs(py) < 0.35) c.lerp(hue('#f8dca4'), 0.6); }, x, F + r, z, true);
      const ice = new THREE.TorusGeometry(R, r + 0.16, 14, 50).rotateX(Math.PI / 2); // icing: a skin over the top, running down in drips
      shape(ice, (v) => {
        const a = Math.atan2(v.z, v.x), q = Math.hypot(v.x, v.z) - R, hem = 0.1 + 0.7 * Math.sin(a * 7 + 1) * Math.sin(a * 3) + 0.14 * Math.sin(a * 11);
        if (v.y < hem) { const s = Math.sign(q) || 1, w = Math.sqrt(Math.max(0, (r - 0.05) ** 2 - hem * hem)); v.y = hem - 0.05; const n = R + s * w; v.x = Math.cos(a) * n; v.z = Math.sin(a) * n; }
      });
      food(trim(ice), (px, py, pz, c) => mixHex('#ec5f9c', '#ff9cc6', 0.35 + py / 3.4, c), x, F + r, z);
      const sprinkle = ['#fff6e6', '#5fd3ff', '#ffd23a', '#7ae05a', '#b98cff'], bits = [];
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2 + Math.sin(i * 7.3) * 0.3, off = Math.sin(i * 3.7) * r * 0.74;
        const h = Math.sqrt(Math.max(0, (r + 0.16) ** 2 - off * off));
        bits.push(paint(new THREE.CapsuleGeometry(0.2, 0.9, 1, 4).rotateZ(Math.PI / 2).rotateY(i * 1.3).rotateX(Math.sin(a) * off / r * 0.9).rotateZ(-Math.cos(a) * off / r * 0.9), sprinkle[i % sprinkle.length]).translate(Math.cos(a) * (R + off), h + 0.06, Math.sin(a) * (R + off)));
      }
      food(join(bits), null, x, F + r, z);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        addCyl(x + Math.cos(a) * R, z + Math.sin(a) * R, r * 0.95, F, F + r * 2 - 0.1, fruit);
      }
    }

    // --- floor: a carrot lying along the back of the room
    {
      const x = 65, z = -118, L = 38, R = 3.3;
      const prof = [[0, 0], [0.7, 0.05], [1.9, 0.5], [2.8, 1.5], [3.22, 3], [3.2, 4.6]]; // a rounded shoulder, then rings all the way to the tip
      for (let y = 5.6; y < 37; y += 1.4) prof.push([Math.max(0.16, 3.3 * (1 - y / 38.6)) * (1 - 0.055 * Math.max(0, Math.sin(y * 2.6 + Math.sin(y)) - 0.55) / 0.45), y]);
      prof.push([0.1, 37.6], [0, 38]);
      food(turn(prof.map(([r, y]) => [r, -y]).reverse(), 16).rotateZ(Math.PI / 2).rotateZ(-0.085).translate(-L / 2, 1.55, 0), (px, py, pz, c) => { // tip toward +x, resting on the floor
        const u = (px + L / 2) / L; mixHex('#ff9a2c', '#ee5f12', u * 1.1, c); if (Math.sin(px * 2.9 + Math.sin(px)) > 0.86) c.lerp(hue('#c94a10'), 0.45); c.lerp(hue('#8f9a3a'), clamp(0.35 - u * 9, 0, 0.5));
      }, x, F + R, z);
      const top = [];
      for (let i = 0; i < 9; i++) top.push(leafGeo(8 + (i % 3) * 1.6, 1.9, 2.6 * Math.sin(i * 2.1) + 1.2, 2.6, '#6fbb45', '#2f7f3a', 0.3).rotateY(-Math.PI / 2 + Math.sin(i * 1.7) * 0.75));
      this._mesh(join(top), m.leaf, x - L / 2 + 0.4, F + R + 1.6, z);
      for (let i = 0; i < 6; i++) { // (0.35) round, narrowing to the tip
        const a = x - L / 2 + (L * i) / 6, b = x - L / 2 + (L * (i + 1)) / 6, m = (a + b) / 2, rr = R * (1 - (m - (x - L / 2)) / L);
        this._lyingCyl('x', a, b, F + R - (m - x) * 0.085, z, rr, fruit); // (its tip dips toward the floor)
      }
    }

    // --- floor: a giant banana curled on its side
    {
      const pts = [[-135, -114], [-126, -104], [-116, -100.5], [-106, -103.5], [-99, -112]].map(([px, pz]) => new THREE.Vector3(px, 0, pz));
      this._mesh(bananaGeo(pts, 2.7, 24, 15), m.food, 0, F + 2.5, 0);
      this._bananaCols(pts, 2.7, F + 2.5, fruit); // (0.35) solid along the banana, tapered ends too
    }

    // --- floor: a red pepper and an orange
    {
      const x = 205, z = -100;
      const pep = shape(new THREE.SphereGeometry(4.4, 35, 13), (v) => {
        const a = Math.atan2(v.z, v.x), h = v.y / 4.4, rr = Math.hypot(v.x, v.z), crease = Math.abs(Math.cos(a * 2.5 + 0.5)) ** 0.7, lobe = (0.92 + 0.12 * crease * Math.min(1, rr / 1.4)) * Math.max(0.3, rr / 4.4) ** -0.3, taper = 1 - 0.24 * clamp(0.35 - h, 0, 1.2) ** 1.2; // five lobes, square shoulders, a narrow foot
        v.x *= lobe * taper; v.z *= lobe * taper; v.y = v.y * 1.16 - 0.7 * (1 - crease) * Math.max(0, h) - 1.7 * Math.exp(-((rr / 1.7) ** 2)) * Math.max(0, h) + 0.8 * Math.exp(-((rr / 1.3) ** 2)) * Math.max(0, -h);
      });
      food(pep, (px, py, pz, c) => { mixHex('#94081a', '#ee3a26', 0.1 + 0.85 * Math.abs(Math.cos(Math.atan2(pz, px) * 2.5 + 0.5)) ** 0.5 + py * 0.04, c); if (py > 2.6) c.lerp(hue('#ff8a3a'), 0.25 * Math.max(0, 1 - Math.hypot(px, pz) / 2.6)); }, x, F + 4.6, z);
      food(join([turn([[2.1, 0.1, '#3f8f3a'], [1.7, 0.35, '#5aa845'], [0.95, 0.5], [0.7, 1.1], [0.55, 2.2], [0.6, 3, '#77bd55'], [0.78, 3.3, '#a5cf7a'], [0, 3.35, '#cfe0a5']], 16)].map((g) => shape(g, (v) => { v.x += 0.1 * Math.max(0, v.y - 0.6) ** 2; }))), null, x, F + 7.7, z, true);
      addCyl(x, z, 4.6, F, F + 9.4, fruit);
    }
    {
      const x = 205, z = 32;
      food(orangeGeo(4), null, x, F + 3.9, z);
      food(turn([[0.85, 0, '#8a9a3a'], [0.6, 0.14, '#6f8a36'], [0.3, 0.16], [0.25, 0.4, '#8a7040'], [0, 0.42]], 10), null, x, F + 7.55, z, true); // where it hung
      addCyl(x, z, 3.9, F, F + 7.9, fruit);
    }

    // --- floor: a block of Swiss cheese
    {
      const x = -205, z = 118, w = 14, h = 9, d = 11;
      food(paint(chip(w, h, d, 0.55, 2), (px, py, pz, c) => { mixHex('#f2b431', '#ffdc62', 0.55 + py / h, c); if (Math.abs(pz) > d / 2 - 0.3 && py > h / 2 - 1.2) c.copy(hue('#ffe58a')); }), null, x, F + h / 2, z);
      const holes = [];
      const hole = (r, px, py, pz, rot) => { // a dished hollow: dark under its upper lip, light where it catches the sun
        const g = turn([[r, 0], [r * 0.93, 0.02], [r * 0.6, 0.02], [0, 0.02]].reverse(), 13).rotateX(-Math.PI / 2);
        paint(g, (gx, gy, gz, c) => { const q = Math.hypot(gx, gy) / r; mixHex('#c9780f', '#eaa625', 0.5 - (gy / r) * 0.75, c); if (q > 0.97) c.copy(hue('#ffe58a')); });
        const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getZ(i)));
        const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -p.getX(i) / r * 0.7, -p.getY(i) / r * 0.7, 0.7);
        if (rot === 'x') g.rotateY(Math.PI / 2);
        if (rot === 'y') g.rotateX(-Math.PI / 2);
        if (rot === '-z') g.rotateY(Math.PI);
        holes.push(g.translate(px, py, pz));
      };
      for (const [r, oy, oz] of [[1.6, 2, -2], [1.1, -2.2, 2.6], [0.8, 1.4, 3.6], [1.3, -1.2, -3.4]]) hole(r, x + w / 2 + 0.01, F + h / 2 + oy, z + oz, 'x');
      for (const [r, ox, oy] of [[1.4, -3, 1.6], [1, 3.4, -1.8], [0.7, 5, 2.4]]) { hole(r, x + ox, F + h / 2 + oy, z + d / 2 + 0.01, 'z'); hole(r * 0.9, x - ox, F + h / 2 - oy, z - d / 2 - 0.01, '-z'); }
      for (const [r, ox, oz] of [[1.2, -3.5, -2], [0.9, 2.5, 2.4], [0.6, 4.8, -3.6]]) hole(r, x + ox, F + h + 0.01, z + oz, 'y');
      this._mesh(join(holes), m.leaf, 0, 0, 0, { cast: false });
      addBox(x - w / 2, x + w / 2, z - d / 2, z + d / 2, F, F + h, { surface: 'cheese' });
    }

    // --- floor: a cracked egg, its slippery white spilling out
    {
      const x = 32, z = -98;
      const edge = (a) => 1 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5) , white = turn([[1, 0, '#efe9dc'], [0.98, 0.05, '#fffdf6'], [0.9, 0.12], [0.6, 0.16], [0, 0.18]], 36);
      shape(white, (v) => { const a = Math.atan2(v.z, v.x), k = edge(a); v.x *= 6.5 * k; v.z *= 5 * k; v.y *= 1; });
      food(white, null, x, F + 0.03, z);
      this.slickSpots.push({ x, y: F, z, r: 5.2 });
      food(new THREE.SphereGeometry(2.5, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2 + 0.1).scale(1, 0.56, 1), (px, py, pz, c) => mixHex('#f58a0c', '#ffc62e', py / 1.4 + 0.25, c), x + 1, F + 0.12, z + 0.5);
      addCyl(x + 1, z + 0.5, 2.4, F, F + 1.3, fruit);
      // two half shells: a thick lathe profile with a jagged rim
      const R = 3.2, H = 4.2, t = 0.28, prof = [];
      for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; prof.push([R * Math.sin(a), -H * Math.cos(a), i > 4 ? '#ecd2b4' : '#e3bf9a']); }
      for (let i = 4; i >= 0; i--) { const a = (i / 4) * Math.PI / 2; prof.push([(R - t) * Math.sin(a), -(H - t) * Math.cos(a), '#fdf8ee']); }
      const shell = () => {
        const g = turn(prof, 27), q = g.attributes.position;
        for (let i = 0; i < q.count; i++) if (q.getY(i) > -0.05) { const a = Math.atan2(q.getZ(i), q.getX(i)); q.setY(i, 0.55 * Math.abs(Math.sin(a * 4.5) + 0.3 * Math.sin(a * 10)) ** 0.8); }
        return smoothNormals(g);
      };
      food(shell(), null, x - 7, F + H, z + 2, true);                                 // a cup, open side up
      food(shell().rotateX(Math.PI), null, x + 8, F, z - 3, true);                    // a cap, open side down
      // (0.35) the cup: solid at the bottom, a thin wall above (you can stand in it); the cap: a dome
      this._roundCols(x - 7, z + 2, F, F + 1.4, 2, (y) => R * Math.sqrt(Math.max(0, 1 - (1 - (y - F) / H) ** 2)), fruit);
      this._ring(x - 7, z + 2, R, 0.6, F + 1.4, F + H, 10, fruit);
      this._roundCols(x + 8, z - 3, F, F + H, 4, (y) => R * Math.sqrt(Math.max(0, 1 - ((y - F) / H) ** 2)), fruit);
    }

    // --- floor: a glass pickle jar on its side: walk in at the open end
    {
      const x = -150, z = -10, R = 7, L = 26;
      const jarGlass = new THREE.MeshPhysicalMaterial({ color: '#d6f0dc', roughness: 0.05, transparent: true, opacity: 0.6, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide });
      this._mesh(join([turn([[R - 0.6, 0], [R, 0.8], [R, L - 2.6], [R - 0.35, L - 1.8], [R - 0.1, L - 1.6], [R + 0.45, L - 1.2], [R + 0.45, L - 0.5], [R - 0.1, L], [R - 0.4, L - 0.6]], 34)]).rotateZ(-Math.PI / 2), jarGlass, x - L / 2, F + R, z, { cast: false });
      this._mesh(printOn(new THREE.CylinderGeometry(R + 0.06, R + 0.06, 9, 34, 1, true), 'pickle').rotateY(2.3).rotateZ(Math.PI / 2), m.print, x - 3, F + R, z);
      this._mesh(shape(turn([[0, -1.3, BRASS], [R - 0.8, -1.3], [R, -1.1], [R + 0.4, -0.7], [R + 0.4, 0.7], [R + 0.1, 0.9], [0, 0.6]], 56), (v) => { const q = Math.hypot(v.x, v.z); if (q > R + 0.3) { const k = 1 + (Math.round(Math.atan2(v.z, v.x) / (Math.PI / 28)) % 2 ? 0.02 : 0); v.x *= k; v.z *= k; } }).rotateZ(-Math.PI / 2), m.kMetal, x - L / 2 - 0.1, F + R, z);
      for (const [px, pz, a] of [[-6, -2.4, 0.2], [-1, 2.2, -0.4], [4, -1, 1.2]]) {
        const wart = (qx, qy, qz) => Math.max(0, Math.sin(qx * 3.3) * Math.sin(Math.atan2(qz, qy) * 6 + qx)) ** 3;
        food(shape(new THREE.CapsuleGeometry(1.1, 5, 3, 14, 7).rotateZ(Math.PI / 2), (v) => { const k = 1 + 0.13 * wart(v.x, v.y, v.z); v.y = v.y * k + 0.02 * v.x * v.x; v.z *= k; }).rotateY(a), (qx, qy, qz, c) => mixHex('#3f7a2c', '#a5c455', 0.35 + 0.35 * Math.sin(Math.atan2(qz, qy) * 9) + 0.18 * qy, c), x + px, F + 1.1, z + pz);
        addBox(x + px - 3, x + px + 3, z + pz - 1.4, z + pz + 1.4, F, F + 2.2, fruit);
      }
      addBox(x - L / 2 - 1.3, x + L / 2, z - R - 0.3, z - R + 1.4, F, F + 11, { surface: 'glass' });
      addBox(x - L / 2 - 1.3, x + L / 2, z + R - 1.4, z + R + 0.3, F, F + 11, { surface: 'glass' });
      addBox(x - L / 2 - 1.3, x + L / 2, z - R + 1.4, z + R - 1.4, F + 11, F + 2 * R + 0.2, { surface: 'glass' });
      addBox(x - L / 2 - 1.3, x - L / 2 + 0.1, z - R, z + R, F, F + 2 * R, { surface: 'steel' });
    }

    // --- knocked-over dining chairs
    this._fallenChair(-88, 66, 'side', 0);
    this._fallenChair(98, 60, 'back', 1);
    this._fallenChair(180, -82, 'back', 2);

    // --- spilled cereal round the fallen cereal box
    {
      const n = 46;
      const rings = new THREE.InstancedMesh(paint(new THREE.TorusGeometry(1.1, 0.42, 5, 10), (px, py, pz, c) => c.copy(hue('#ffffff')).lerp(hue('#c98a4e'), clamp(Math.abs(pz) * 0.9 - 0.12 + 0.3 * bump(px * 4, py * 4, pz * 4), 0, 0.6))), withSeed(1, () => cloneMat(m.foodMatte)), n); // (1.3.5: a material of its own: shared with things drawn one by one, its shader was looked up again at every change over)
      const o = new THREE.Object3D(), tones = ['#ffbc4e', '#f0913a', '#ffd873'];
      withSeed(LAYOUT.cereal, () => {
        for (let i = 0, k = 0; i < n && k < 600; k++) {
          const px = rand(106, 170), pz = rand(16, 58);
          if (px > 117 && px < 155 && pz > 25 && pz < 47) continue; // not inside the box
          o.position.set(px, F + 0.42, pz);
          o.rotation.set(Math.PI / 2 + rand(-0.3, 0.3), rand(-0.3, 0.3), rand(0, Math.PI));
          o.updateMatrix();
          rings.setMatrixAt(i, o.matrix);
          rings.setColorAt(i, new THREE.Color(tones[i % 3]));
          i++;
        }
      });
      rings.castShadow = rings.receiveShadow = rings.userData.each = true;
      this.scene.add(rings);
    }

    // --- the dining table: fruit piled high in the bowl
    {
      const tTop = -6, bx = 0, bz = 106;
      food(appleGeo(2.7, ['#a5121c', '#d3241f', '#ee5a2e'], '#f2c24a'), null, bx - 3, tTop + 5.6, bz - 1.5);
      food(appleGeo(2.5, ['#5f9f2c', '#8cc63f', '#b5df62'], '#e6e07a'), null, bx + 0.5, tTop + 5.2, bz - 4.5);
      food(join([[-3, 5.6, -1.5, 2.7], [0.5, 5.2, -4.5, 2.5]].map(([x, y, z, r]) => stalkGeo(0.15, r * 0.5, 0.3).translate(x, y + r * 0.62, z))), null, bx, tTop, bz, true);
      food(orangeGeo(2.6, 3), null, bx + 2.8, tTop + 5.4, bz + 1.5);
      for (const [dz, dy] of [[0, 0], [1.6, 0.5]]) {
        this._mesh(bananaGeo([new THREE.Vector3(-6, 0.4, 4 + dz), new THREE.Vector3(-2, -0.6, 2.5 + dz), new THREE.Vector3(2.5, 0, 0.5 + dz), new THREE.Vector3(6, 1.4, -1.5 + dz)], 1.05, 16, 10), m.food, bx, tTop + 7.4 + dy, bz);
      }
      const bunch = [];
      for (let i = 0; i < 17; i++) { // a bunch of grapes on top
        const a = i * 2.39, r = 0.35 + (i % 5) * 0.45;
        bunch.push(paint(new THREE.SphereGeometry(0.85, 7, 5).scale(1, 1.08, 1), (px, py, pz, c) => mixHex('#4a1a6e', '#9a4cc0', 0.45 + py * 0.55 + 0.1 * Math.sin(i * 5), c)).translate(-1 + Math.cos(a) * r, 9 - (i % 5) * 0.5, 3 + Math.sin(a) * r));
      }
      food(join(bunch), null, bx, tTop, bz);
      food(stalkGeo(0.16, 1.5, 0.6), null, bx - 1, tTop + 9.5, bz + 3, true);
      addCyl(bx, bz, 4.2, tTop + 5, tTop + 8.8, fruit); // (0.35) the fruit pile, on the bowl (the bowl is solid below it)
    }

    // --- the back counter: a loaf of bread, a pineapple and a bunch of bananas
    {
      const x = 40, z = -163;
      const cut = (px, pz) => { const u = (px + pz * 0.7) / 4.4, k = Math.round(u); return Math.abs(k) > 2 ? 9 : Math.abs(u - k) * 4.4; }; // how far from the nearest slash
      food(trim(shape(new THREE.CapsuleGeometry(5.2, 14, 5, 22, 31).rotateZ(Math.PI / 2).scale(1, 0.85, 1), (v) => {
        const d = cut(v.x, v.z); if (v.y > 0.4) v.y += (0.34 * Math.exp(-((d - 1) ** 2) * 3) - 0.4 * Math.exp(-d * d * 5)) * clamp((v.y - 0.4) / 1.6, 0, 1);
        if (v.y < -3.6) v.y = -3.6 + (v.y + 3.6) * 0.25; v.y += 0.09 * bump(v.x, v.y, v.z);
      }), (px, py) => py < -3.45), (px, py, pz, c) => {
        const d = cut(px, pz), t = clamp((py - 0.6) / 1.2, 0, 1);
        mixHex('#d08c3c', '#8a4518', clamp(py / 3.6 + 0.12 * bump(px * 2, py * 2, pz * 2), 0, 1), c);
        c.lerp(hue('#ffe3ae'), t * clamp(1.25 - d * 1.0, 0, 1)); c.lerp(hue('#6a3210'), t * 0.5 * Math.exp(-((d - 1.25) ** 2) * 6)); // pale where it split, dark along the lip
        if (py > 3.4) c.lerp(hue('#fff1d6'), 0.16 + 0.16 * bump(px * 5, py, pz * 5)); // a dusting of flour
      }, x, 4, z, true);
      this._lyingCyl('x', x - 7, x + 7, 4, z, 5.2, { surface: 'bread' }, 4.4); // (0.35) round, with rounded ends
      this._lyingCyl('x', x - 11, x + 11, 4, z, 3.6, { surface: 'bread' }, 3.1);
    }
    {
      const x = 146, z = -165;
      // its skin, eye by eye: rows of cushions, each set between the two below it, with a dry little point
      const T = triangles(), n = 12, rows = 10, at = (a, v, k) => { const f = clamp(v, -1, 1) * 1.36, q = Math.cos(f) ** 0.86 * 4.15 * k; return [Math.cos(a) * q, Math.sin(f) * 5.62 * (0.4 + 0.6 * k), Math.sin(a) * q]; };
      const put = (p, col) => { T.P.push(...p); T.N.push(0, 1, 0); T.C.push(col.r, col.g, col.b); T.U.push(0, 0); }, up = new THREE.Color(), hi = new THREE.Color(), seam = hue('#8f4f12'), dot = hue('#6b4a1a');
      for (let j = 0; j <= rows; j++) for (let i = 0; i < n; i++) {
        const v = (j / rows) * 2 - 1, dv = 2 / rows, a = ((i + (j % 2) * 0.5) / n) * Math.PI * 2, da = Math.PI / n, u = (v + 1) / 2;
        up.copy(hue('#f39a1e')).lerp(hue('#c9a52c'), clamp(u * 1.5 - 0.75, 0, 0.8)); hi.copy(hue('#ffd257')).lerp(hue('#c8d060'), clamp(u * 1.5 - 0.75, 0, 0.8));
        const D = [[da, 0], [0, dv], [-da, 0], [0, -dv]], O = D.map(([x, y]) => at(a + x, v + y, 0.9)), M = D.map(([x, y]) => at(a + x * 0.62, v + y * 0.62, 1)), S = D.map(([x, y]) => at(a + x * 0.17, v + y * 0.17, 1.035)), C = at(a, v + dv * 0.12, 1.09);
        for (let k = 0; k < 4; k++) {
          const m = (k + 1) % 4;
          put(O[k], seam); put(M[m], up); put(O[m], seam); put(O[k], seam); put(M[k], up); put(M[m], up);
          put(M[k], up); put(S[m], hi); put(M[m], up); put(M[k], up); put(S[k], hi); put(S[m], hi); if (k % 2) continue; put(S[k], dot); put(C, dot); put(S[m], dot);
        }
      }
      food(smoothNormals(fromTris(T)), null, x, 5.4, z);
      const crown = [];
      for (let i = 0; i < 20; i++) { const u = i / 20; crown.push(leafGeo(5.2 + (i % 3) * 0.8 - u * 0.6, 1.7, (4.6 + u * 5), 2.6 * (1 - u), i % 2 ? '#7cc05a' : '#5aa84a', '#2a7446', 0.3).scale(1, 1, 0.35 + 0.55 * (1 - u)).rotateY(i * 2.4)); }
      this._mesh(join(crown), m.leaf, x, 10.3, z);
      addCyl(x, z, 4.1, 0, 11, fruit);
    }
    {
      const s = new THREE.Vector3(-36, 2.2, -164);
      for (const tip of [[-53, 2.6, -170], [-55, 2.8, -163.5], [-53, 3, -158]]) {
        const t = new THREE.Vector3(...tip);
        const mid = s.clone().lerp(t, 0.5).setY(1.5);
        this._mesh(bananaGeo([s.clone(), mid, t], 1.6, 18, 10), m.food, 0, 0, 0);
        this._bananaCols([s.clone(), mid, t], 1.6, 0, fruit); // (0.35) each banana solid, not one block
      }
      food(turn([[0, -1.3, '#8f8a34'], [0.95, -1.1], [0.95, 0.4, '#7a5a26'], [0.7, 1.2, '#5a3a1e'], [0, 1.3, '#4a2e18']], 12).rotateZ(-Math.PI / 2), null, s.x + 0.6, s.y, s.z, true);
    }

    // --- the island: a strawberry
    {
      const x = -4, z = -15;
      const R = (y) => { const u = (y + 2.95) / 6.3; return 2.98 * Math.sin(Math.PI * Math.min(1, u ** 0.72 * 0.93 + 0.07)) ** 0.72 * (1 - 0.1 * u); }, prof = [[0, -2.95]];
      for (let i = 1; i < 15; i++) { const y = -2.95 + 6.3 * (i / 15); prof.push([R(y), y]); } prof.push([0, 3.36]);
      const pits = []; // seeds sit in dimples all over it
      for (let i = 0; i < 58; i++) { const y = -2.2 + (i / 58) * 5.1, a = i * 2.39996, r = R(y), s = (R(y + 0.05) - R(y - 0.05)) / 0.1; pits.push([V(Math.cos(a) * r, y, Math.sin(a) * r), V(Math.cos(a), -s, Math.sin(a)).normalize()]); }
      food(shape(turn(prof, 32), (v) => { let k = 0; for (const [p] of pits) { const d = p.distanceToSquared(v); if (d < 0.4) k += Math.exp(-d * 14); } const q = 1 - 0.055 * Math.min(1, k); v.x *= q; v.z *= q; }), (px, py, pz, c) => { mixHex('#c10d1c', '#ee2f22', 0.3 + (py + 3) / 8, c); if (py < -2) c.lerp(hue('#ffb08a'), clamp((-py - 2) * 0.55, 0, 0.5)); }, x, 2.95, z);
      food(join(pits.map(([p, n]) => paint(new THREE.OctahedronGeometry(0.17, 0).scale(0.8, 1.45, 0.5), '#ffd873').applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n)).translate(p.x * 0.985, p.y, p.z * 0.985))), null, x, 2.95, z, true);
      const calyx = [];
      for (let i = 0; i < 9; i++) calyx.push(leafGeo(3.9 + (i % 2) * 0.5, 1.7, 0.55, 0.5, '#6fb944', '#2f7f38', 0.12).rotateY((i / 9) * Math.PI * 2));
      this._mesh(join(calyx), m.leaf, x, 0.12, z);
      addCyl(x, z, 2.8, 0, 6.3, fruit);
    }
  }

  // A dining chair knocked over: 'side' (lying on its side) or 'back' (fallen backwards),
  // turned by `q` quarter turns. Its seat, backrest and legs become walls, ledges and hurdles.
  _fallenChair(x, z, mode, q) {
    const seatTop = 17.5;
    const R = mode === 'side' ? new THREE.Matrix4().makeRotationZ(Math.PI / 2) : new THREE.Matrix4().makeRotationX(Math.PI / 2);
    const lift = mode === 'side' ? 9 : 8.5;
    const M = new THREE.Matrix4().makeTranslation(x, F + lift, z).multiply(new THREE.Matrix4().makeRotationY((q * Math.PI) / 2)).multiply(R);
    for (const [g, mat] of this._chairLook()) this._mesh(g.applyMatrix4(M), mat, 0, 0, 0);
    const part = (geo) => { // (0.94) these plain shapes are only what's solid; the chair you see is _chairLook
      geo.applyMatrix4(M);
      geo.computeBoundingBox();
      const b = geo.boundingBox;
      addBox(b.min.x, b.max.x, b.min.z, b.max.z, b.min.y, b.max.y, { surface: 'wood' });
    };
    part(new THREE.BoxGeometry(18, 2, 16).translate(0, seatTop - 1, 0));
    part(new THREE.BoxGeometry(18, 20, 2).translate(0, seatTop + 10, 7.5));
    for (const [lx, lz] of [[-7.5, -6.5], [7.5, -6.5], [-7.5, 6.5], [7.5, 6.5]]) {
      part(new THREE.CylinderGeometry(0.9, 1, seatTop - 2, 10).translate(lx, (seatTop - 2) / 2, lz));
    }
  }

  // ------------------------------------------------------------------ floor cover
  _floorClutter() {
    const m = this.mats;
    const spots = [], crumbs = [];
    withSeed(LAYOUT.crumbs, () => {
      for (let i = 0; i < 30; i++) {
        let x, z;
        for (let k = 0; k < 40; k++) {
          x = rand(-215, 215); z = rand(-120, 150);
          const inIsland = Math.abs(x) < 72 && Math.abs(z) < 44;
          const nearTable = Math.abs(x) < 80 && z > 55 && z < 155;
          const clear = groundHeight(x, z, 500, 0, 5) < F + 0.5; // keep clear of the bigger obstacles
          if (!inIsland && !nearTable && clear && spots.every(([a, b]) => Math.hypot(a - x, b - z) > 18)) break;
        }
        spots.push([x, z]);
        const r = rand(1.4, 3.4);
        for (let k = 0; k < 8; k++) Math.random(); // (the draws three.js used to take for a crumb's ids: they keep the crumbs where they were)
        crumbs.push([x, z, r, rand(0, 3), rand(0, 3)]);
        addCyl(x, z, r * 0.85, F, F + r * 1.2, { surface: 'crumb' });
      }
    });
    this.crumbSpots = spots;
    for (const [x, z, r, a, b] of crumbs) { // torn bread: a crusty side and a soft, pitted one
      const g = shape(ball(r, r > 2 ? 4 : 3), (v) => { const q = v.clone().multiplyScalar(1 / r); v.multiplyScalar(1 + 0.17 * bump(q.x * 1.5 + x, q.y * 1.5, q.z * 1.5 + z) + (q.y < 0.35 ? 0.045 : 0.012) * bump(q.x * 3.4, q.y * 3.4 + x, q.z * 3.4)); if (v.y > r * 0.72) v.y = r * 0.72 + (v.y - r * 0.72) * 0.4; });
      paint(g, (px, py, pz, c) => { const u = py / r; mixHex('#f2d59e', '#dcae6a', 0.45 + 0.9 * bump(px * 4.6 / r, py * 4.6 / r + x, pz * 4.6 / r), c); mixHex('#c9813a', '#a65f26', 0.5 + 0.7 * bump(px * 2, py * 2, pz * 2) + (u - 0.6), _col2); c.lerp(_col2, clamp((u - 0.22) / 0.26, 0, 1)); }); // (0.94: the crust browns into the crumb, no hard line)
      this._mesh(trim(g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a, b, 0))), (px, py) => py < -r * 0.62), m.foodMatte, x, F + r * 0.6, z);
    }
    // a fallen cereal box and a dropped wooden spoon
    this._mesh(carton(16, 32, 10, 'cereal', 'cerealSide', 0.35, [0.7, 0.935]).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), m.print, 136, F + 5, 36);
    addBox(120, 152, 28, 44, F, F + 10, { surface: 'cardboard' });
    const bowl = shape(new THREE.SphereGeometry(8, 22, 9).scale(1, 0.3, 0.7), (v) => { v.x += v.x < -5.5 ? (v.x + 5.5) * 0.3 : 0; if (v.y < -1.3) v.y = -1.3 + (v.y + 1.3) * 0.14; }); // (it rests flat)
    this._mesh(join([paint(shape(chip(60, 1.95, 3.9, 0.95, 3), (v) => { const u = v.x / 60 + 0.5, k = 0.78 + 0.22 * Math.abs(u * 2 - 0.9); v.z *= k; }), (x, y, z, c) => c.copy(hue('#dba76a')).lerp(hue('#b9793f'), x < -27 ? 0.7 : 0)).translate(-145, 1, 42), paint(bowl, (x, y, z, c) => c.copy(hue('#e3b278')).lerp(hue('#b9793f'), clamp(-y * 0.4 + 0.25 * Math.sin(z * 2.6 + 0.4 * Math.sin(x * 0.7)), 0, 0.8))).translate(-107, 1.5, 42)]), m.matte, 0, F, 0);
    addBox(-175, -115, 40, 44, F, F + 2, { surface: 'wood' });
    addBox(-114, -100, 38.5, 45.5, F, F + 3.2, { surface: 'wood' }); // (0.35) the spoon's oval bowl
    addBox(-111.5, -102.5, 37, 47, F, F + 3.2, { surface: 'wood' });
  }

  // ------------------------------------------------------------------ hazards
  _burner(x, y, z, r, withLight) {
    if (this.mapId !== 'kitchen') for (let i = withLight ? 44 : 36; i > 0; i--) Math.random(); // (the count its shapes always took from the map's stream)
    const first = rand(4, 12), off = rand(9, 13);
    const coilMat = withSeed(Math.floor(first * 1e8), () => this._burnerLook(x, y, z, r, withLight));
    // (0.94) one lamp a map, however many burners light up what's round them: it goes to the nearest that is hot (update).
    // Every lamp more is another set of shaders to compile and more work for every pixel.
    if (withLight && !this.burnerLight) {
      this.burnerLight = withSeed(Math.floor(first * 1e8) + 1, () => new THREE.PointLight('#ff4a10', 0, 34, 1.6));
      this.scene.add(this.burnerLight);
    }
    this.burners.push({ x, y, z, r, coilMat, light: !!withLight, state: 'off', first, off }); // (0.44) a fixed timetable: see update
  }
  _burnerLook(x, y, z, r, big) {
    const m = this._kit();
    // an iron plate in a steel ring, and one long coil wound outwards (0.94)
    this._mesh(join([turn([[r + 1.4, 0, STEEL], [r + 1.4, 0.16], [r + 1.25, 0.36], [r + 0.8, 0.5, '#eef2f5'], [r + 0.55, 0.46, STEEL], [r + 0.55, 0.46, '#55565f'], [r * 0.92, 0.24, '#3b3c45'], [0, 0.2, '#30313a']], 44),
      ...[0.5, 2.6, 4.7].map((a) => block(r * 0.7, 0.24, 0.5, 0.11, '#50545d').translate(r * 0.43, 0.3, 0).rotateY(a)), turn([[r * 0.13, 0.2, '#5d626b'], [r * 0.13, 0.42], [r * 0.1, 0.5, '#7a808a'], [0, 0.52]], 14)]), m.kMetal, x, y, z, { cast: false });
    const coilMat = new THREE.MeshStandardMaterial({ color: '#45424a', roughness: 0.42, metalness: 0.55, emissive: '#aaaaaa', emissiveMap: hotMap(), emissiveIntensity: 0 });
    this._mesh(coilGeo(r * 0.23, r * 0.89, 2.75, r * 0.056, big ? 84 : 72, big ? 6 : 5), coilMat, x, y + 0.53, z, { cast: false });
    return coilMat;
  }
  // ------------------------------------------------------------------ (0.35) solid shapes that match what you see
  // A Titan is under a metre wide, so a solid box a metre or two bigger than the thing drawn is an
  // invisible wall. These helpers fit the solid shapes to round and tilted things.
  // A tilted rod (a leg, a spout) from a to b: short boxes that follow it.
  _rod(a, b, r, segs, props) {
    const d = b.clone().sub(a).normalize(); // its thickness reaches out across the rod, not past its ends
    const ex = r * Math.sqrt(1 - d.x * d.x), ey = r * Math.sqrt(1 - d.y * d.y), ez = r * Math.sqrt(1 - d.z * d.z);
    for (let i = 0; i < segs; i++) {
      const p = a.clone().lerp(b, i / segs), q = a.clone().lerp(b, (i + 1) / segs);
      addBox(Math.min(p.x, q.x) - ex, Math.max(p.x, q.x) + ex, Math.min(p.z, q.z) - ez, Math.max(p.z, q.z) + ez, Math.min(p.y, q.y) - ey, Math.max(p.y, q.y) + ey, props);
    }
  }
  // The same, for a mesh made from a geometry along y of this length (its rotation and position applied).
  _rodOf(mesh, len, r, segs, props) {
    mesh.updateMatrix();
    this._rod(new THREE.Vector3(0, -len / 2, 0).applyMatrix4(mesh.matrix), new THREE.Vector3(0, len / 2, 0).applyMatrix4(mesh.matrix), r, segs, props);
  }
  // Something round about a vertical axis (a dome, a bowl, a tapered trunk): n stacked cylinders, each as
  // wide as the outline halfway up it. radiusAt(y) gives the outline's radius at height y.
  _roundCols(x, z, y0, y1, n, radiusAt, props) {
    for (let i = 0; i < n; i++) {
      const a = y0 + ((y1 - y0) * i) / n, b = y0 + ((y1 - y0) * (i + 1)) / n, r = radiusAt((a + b) / 2);
      if (r > 0.1) addCyl(x, z, r, a, b, props);
    }
  }
  // Something round lying along x or z (a can on its side, a rolling pin, a bottle): its circle
  // (radius r round (cy, c)) as three boxes, wide-and-flat, square and narrow-and-tall.
  _lyingCyl(axis, a0, a1, cy, c, r, props, ry = r) {
    for (const [w, h] of [[0.95, 0.3], [0.7, 0.7], [0.3, 0.95]]) {
      if (axis === 'x') addBox(a0, a1, c - r * w, c + r * w, cy - ry * h, cy + ry * h, props);
      else addBox(c - r * w, c + r * w, a0, a1, cy - ry * h, cy + ry * h, props);
    }
  }
  // A banana (bananaGeo's curve and taper), offset by (0, dy, 0): rods along it.
  _bananaCols(points, radius, dy, props) {
    const curve = new THREE.CatmullRomCurve3(points), n = Math.max(6, Math.ceil(curve.getLength() / 1.4));
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, r = radius * (0.3 + 0.7 * Math.sin(Math.PI * u) ** 0.6) * 0.92;
      const a = curve.getPointAt(i / n).add(new THREE.Vector3(0, dy, 0)), b = curve.getPointAt((i + 1) / n).add(new THREE.Vector3(0, dy, 0));
      this._rod(a, b, r, 1, props);
    }
  }
  // A thin round wall (a cup or a glass above its drink): n short boxes round a circle.
  _ring(x, z, r, t, y0, y1, n, props) {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2, cx = x + Math.cos(a) * (r - t / 2), cz = z + Math.sin(a) * (r - t / 2);
      const half = Math.max(t, (Math.PI * r) / n) / 2;
      addBox(cx - half, cx + half, cz - half, cz + half, y0, y1, props);
    }
  }
  // (0.35) A bowl: the outside, an inside of its own colour (its top never shows the table through it)
  // and a rim. Its centre is at (x, y, z); it reaches r below that.
  _bowl(x, y, z, r, outMat, inside) {
    const arc = (k) => Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI / 2; return [r * k * Math.sin(a), -r * k * Math.cos(a)]; });
    steady(28, () => {
      this._mesh(turn([...arc(1), [r * 1.012, r * 0.02], [r * 0.985, r * 0.035], [r * 0.955, r * 0.01]], 48), outMat, x, y, z);
      this._mesh(turn(arc(0.955).reverse(), 48), new THREE.MeshStandardMaterial({ color: inside, roughness: 0.3 }), x, y, z, { cast: false });
    });
  }
  // (0.35) The rim of a glass: an opaque ring so the glass reads from anywhere.
  _glassRim(x, y, z, r) {
    this._mesh(solid(new THREE.TorusGeometry(r, Math.max(0.12, r * 0.05), 5, 24).rotateX(Math.PI / 2)), this.mats.rim, x, y, z, { cast: false });
  }

  // (0.94) A pool: a swelling edge that catches the light, deeper colour towards the middle. One metre across, laid
  // out by its scale, its rim exactly where the wet starts.
  _poolGeo(edge, mid, deep, h) {
    return turn([[1, 0, mid], [0.99, h * 0.5, edge], [0.975, h * 0.9, edge], [0.955, h, mid], [0.6, h, deep], [0, h, deep]], 44);
  }
  _water(x, y, z, rx, rz) {
    const m = this.mats, w = steady(8, () => {
      if (!m.kWater) { m.kWater = m.water.clone(); m.kWater.vertexColors = true; m.kWater.color.set('#ffffff'); m.kWater.emissive.set('#2288b4'); m.kWater.emissiveIntensity = 0.55; }
      return this._mesh(this._poolGeo('#eafaff', '#8fdaf8', '#52c0ee', 0.05), m.kWater, x, y + 0.03, z, { cast: false, dyn: true });
    });
    w.scale.set(rx, 1, rz);
    this.waters.push({ x, y, z, rx, rz });
  }
  _honey(x, y, z, r) {
    const mesh = steady(12, () => {
      const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, emissive: '#5a2a00', emissiveIntensity: 0.4, transparent: true, opacity: 0.94 });
      const g = shape(turn([[1, 0, '#a24a00'], [0.985, 0.1, '#c86a02'], [0.94, 0.2, '#f59a0a'], [0.84, 0.25, '#e07c04'], [0.5, 0.26, '#c25f02'], [0, 0.26, '#b05200']], 30), (v) => {
        const a = Math.atan2(v.z, v.x), k = Math.hypot(v.x, v.z) > 0.9 ? 1 + 0.02 * Math.sin(a * 5) + 0.015 * Math.sin(a * 3 + 1) : 1; v.x *= k; v.z *= k;
      });
      const coil = []; for (let i = 0; i <= 24; i++) { const u = i / 24, a = u * Math.PI * 5; coil.push(V(Math.cos(a) * (0.05 + 0.4 * u), 0.27 - 0.05 * u, Math.sin(a) * (0.05 + 0.4 * u))); } // a ribbon still sinking in, coiled on top
      return this._mesh(join([g, wire(coil, 0.05, '#ffb52e', 36, 3)]), mat, x, y + 0.05, z, { cast: false, dyn: true });
    });
    this.honeys.push({ x, y, z, r, cap: 150, max: 150, mesh });
  }

  _pads(list = null) {
    // Spatula launch pads on the floor fling you up onto the counters and the table.
    const pads = list || [
      [0, 46, 0, 0, 18], [0, -46, 0, 0, -16], [-76, 0, -48, 0, -4], [76, 0, 50, 0, 4], [-52, 44, -30, 0, 16], [52, -46, 18, 0, -22],
      [-150, -124, -140, 0, -158], [-40, -124, -40, 0, -158], [140, -124, 150, 0, -156],
      [0, 64, 0, -6, 98], [-92, 104, -40, -6, 104], [92, 104, 40, -6, 104],
    ];
    this.padList = pads; steady(36, () => this._padLook(pads));
    for (const [x, z, tx, ty, tz] of pads) this.pads.push({ x, z, target: new THREE.Vector3(tx, ty, tz), pulse: 0 });
  }
  _padLook(pads) {
    const padMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    const ringMat = new THREE.MeshBasicMaterial({ color: '#ffd447', transparent: true, opacity: 0.8 });
    const arrowMat = new THREE.MeshStandardMaterial({ color: '#fff6e6', roughness: 0.4, emissive: '#ffb52e', emissiveIntensity: 0.12 });
    // a bouncy cushion on a dark foot, a target painted on it, and a rounded arrow (0.94)
    const baseG = turn([[3.62, -0.4, '#3a3540'], [3.42, -0.08, '#3a3540'], [3.42, -0.08, '#d8392f'], [3.5, 0.12, '#ee5043'], [3.28, 0.33, '#f2604f'], [2.62, 0.4, '#ea4a3c'], [2.62, 0.4, '#fff3dc'], [2.02, 0.42, '#fff3dc'], [2.02, 0.42, '#ea4a3c'], [1.3, 0.42, '#ea4a3c'], [1.3, 0.42, '#ffd25a'], [0, 0.48, '#ffe08a']], 22);
    const ringG = new THREE.TorusGeometry(3.6, 0.25, 4, 24).rotateX(Math.PI / 2), S = new THREE.Shape();
    [[0, 1.35], [1.25, 0.05], [0.5, 0.05], [0.5, -1.1], [-0.5, -1.1], [-0.5, 0.05], [-1.25, 0.05]].forEach(([x, y], i) => (i ? S.lineTo(x, y) : S.moveTo(x, y)));
    const arrowG = new THREE.ExtrudeGeometry(S, { depth: 0.4, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.16, bevelSegments: 1, steps: 1 }).translate(0, 0, -0.2);
    // All pads share three instanced meshes (3 draw calls instead of 36), animated per instance.
    const mk = (g, mat) => {
      const im = new THREE.InstancedMesh(g, mat, pads.length);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false; im.receiveShadow = true; im.userData.each = true; // (only those in view are drawn: lite.js)
      this.scene.add(im);
      return im;
    };
    this.padMeshes = { base: mk(baseG, padMat), ring: mk(ringG, ringMat), arrow: mk(arrowG, arrowMat) };
  }

  launchVelocity(pad, from) {
    const apex = Math.max(pad.target.y, from.y) + 14;
    const vy = Math.sqrt(2 * G * (apex - from.y));
    const T = vy / G + Math.sqrt((2 * (apex - pad.target.y)) / G);
    return new THREE.Vector3((pad.target.x - from.x) / T, vy, (pad.target.z - from.z) / T);
  }

  _landmark(x = -18, z = 20) { // the giant tomato, sitting on the main raised level (y 0)
    const r = 6, { group, body } = steady(76, () => this._tomatoLook(r));
    group.position.set(x, r * 0.88, z);
    group.userData.noStain = true; // (0.92: it's smashed and grows back: stains on it would hang in the air)
    this.scene.add(group);
    const collider = addCyl(x, z, r * 0.9, 0, r * 1.7, { surface: 'tomato' });
    this.landmark = { x, z, r, y: r * 0.88, group, body, collider, hp: 120, maxHp: 120, alive: true, regrowAt: 0, flash: 0, growT: 1 };
  }
  _tomatoLook(r) {
    const group = new THREE.Group();
    // (0.94) soft lobes, a dimple for the stalk, a blush round it, curled leaves: the tomato you throw, grown up
    const skin = shape(new THREE.SphereGeometry(r, 45, 22), (v) => {
      const h = v.y / r, q = Math.hypot(v.x, v.z) / r, k = 1 + 0.032 * Math.cos(Math.atan2(v.z, v.x) * 5) * Math.min(1, q / 0.45) * (0.55 + 0.45 * h);
      v.x *= k; v.z *= k; v.y -= r * (0.2 * Math.exp(-((q / 0.3) ** 2)) * Math.max(0, Math.sign(h)) - 0.05 * Math.exp(-((q / 0.3) ** 2)) * Math.max(0, -Math.sign(h)));
    });
    paint(skin, (px, py, pz, c) => {
      const h = py / r, q = Math.hypot(px, pz) / r, a = Math.atan2(pz, px);
      c.copy(hue('#a80f1c')).lerp(hue('#e0201b'), clamp(h * 0.7 + 0.6, 0, 1)); c.lerp(hue('#f23a22'), clamp(h, 0, 1) * 0.6);
      if (h > 0.3) c.lerp(hue('#ff8432'), 0.6 * clamp(1 - q / (0.56 + 0.08 * Math.sin(a * 6)), 0, 1)); // paler round the stalk
      c.multiplyScalar(0.95 + 0.05 * Math.cos(a * 5));
    });
    const body = new THREE.Mesh(skin, juicy(new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08,
    }), { glow: 0.45, rim: 0.35 }));
    body.scale.set(1, 0.88, 1);
    body.castShadow = body.receiveShadow = true;
    group.add(body);
    const leafMat = juicy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), { glow: 0.4, rim: 0.3 });
    const star = [];
    for (let i = 0; i < 6; i++) star.push(leafGeo(4.1 + 0.5 * Math.sin(i * 2.3), 1.9, 1.15, 1.7, '#79bf48', '#2f7f38', 0.18).translate(0, 0, 0.25).rotateY((i / 6) * Math.PI * 2 + 0.2 * Math.sin(i * 5)));
    const leaves = new THREE.Mesh(join([...star, turn([[0.95, -0.35, '#4f9a3a'], [0.62, 0.1, '#5fae42'], [0.42, 0.8], [0.44, 1.5, '#8cc65c'], [0.62, 1.75, '#b9d98a'], [0, 1.85, '#cfe3a5']], 11)]), leafMat);
    leaves.position.y = r * 0.775; leaves.castShadow = true;
    group.add(leaves);
    return { group, body };
  }

  _tide() {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 160, 1, true);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uRadius: { value: 100 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uTime; uniform float uRadius; varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        // one layer of bubbles, s metres apart: x its skin, y its glint, z how far across it you are
        vec3 bubbles(float s, float rise, float seed){
          float n = max(3.0, floor(uRadius * 6.2831 / s)); // (a whole number round the ring: no seam)
          vec2 g = vec2(vUv.x * n, vUv.y * 60.0 / s - uTime * rise), id = floor(g), f = fract(g) - 0.5;
          id.x = mod(id.x, n) + seed;
          float r = 0.16 + 0.27 * hash(id);
          vec2 c = f - (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.3;
          c.x += 0.03 * sin(uTime * 1.7 + hash(id) * 40.0);
          float d = length(c);
          float skin = smoothstep(r, r - 0.03, d) * (0.18 + 0.82 * smoothstep(r - 0.17, r - 0.02, d));
          float glint = smoothstep(0.07, 0.0, length((c - vec2(-r, r) * 0.45) * vec2(1.0, 1.5))) + 0.5 * smoothstep(0.04, 0.0, length(c - vec2(r, -r) * 0.5));
          return vec3(skin, glint, d / r);
        }
        void main(){
          float h = vUv.y;
          vec3 a1 = bubbles(4.6, 0.32, 0.0), a2 = bubbles(1.9, 0.75, 51.0);
          float skin = max(a1.x, a2.x * 0.7), glint = max(a1.y, a2.y * 0.8);
          // (0.94) soap colours that slide round each bubble and drift over the film
          vec3 rainbow = 0.62 + 0.38 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + a1.z * 0.8 + h * 1.4 + 0.12 * sin(vUv.x * 60.0 + uTime)));
          vec3 col = mix(vec3(0.74, 0.89, 1.0), rainbow, 0.25 + 0.45 * skin);
          col = mix(col, vec3(1.0), clamp(glint, 0.0, 1.0));
          float a = 0.08 + 0.04 * sin(vUv.x * 80.0 + uTime * 2.0) + skin * 0.34 + glint * 0.6;
          a *= smoothstep(1.0, 0.45, h);
          a += smoothstep(0.62, 0.58, h) * 0.08;
          float foam = smoothstep(0.05 + 0.018 * sin(vUv.x * 160.0 + uTime * 1.3) + 0.012 * sin(vUv.x * 377.0 - uTime), 0.0, h); // suds piled along its foot
          col = mix(col, vec3(0.97, 0.99, 1.0), foam); a = max(a, foam * 0.85);
          gl_FragColor = vec4(col, min(a, 0.92));
        }`,
    });
    this.tideMesh = new THREE.Mesh(geo, mat);
    this.tideMesh.renderOrder = 5;
    this.tideMesh.frustumCulled = false;
    this.scene.add(this.tideMesh);
    this.setTide(0, 0, 330);
  }

  setTide(x, z, r) {
    this.tideMesh.position.set(x, F + 30, z);
    this.tideMesh.scale.set(Math.max(r, 0.1), 60, Math.max(r, 0.1));
    this.tideMesh.material.uniforms.uRadius.value = r;
    this.tideMesh.visible = r < 300;
    setSoap(x, z, r); // (0.86) the stains and puddles it covers are washed off, to the pixel
  }

  // Sunbeam through the window and floating dust (Medium and High only).
  setAtmosphere(on) { if (this.shaft) { this.shaft.visible = on; this.motes.visible = on; } }
  _atmosphere() {
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(70, 190), new THREE.MeshBasicMaterial({
      map: canvasTex(64, 256, shaftTex), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    shaft.position.set(-80, -2, -105);
    shaft.rotation.set(-0.95, 0.12, 0);
    shaft.renderOrder = 6;
    this.scene.add(shaft);
    this.shaft = shaft;
    const n = 420, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = rand(-140, -40); pos[i * 3 + 1] = rand(F + 2, 50); pos[i * 3 + 2] = rand(-170, -30);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.35, map: SOFT_SPOT(), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, color: '#fff2d0',
    }));
    this.motes.frustumCulled = false;
    this.scene.add(this.motes);
    this.setAtmosphere(this.quality.name !== 'Low');
  }

  // ------------------------------------------------------------------ spawning
  _spawns() {
    const pts = [
      [-52, -4], [-40, -8], [-34, 26], [-54, 26], [-28, -10], [-20, 4], [-20, -26], [-8, -20],
      [0, 12], [2, -1], [8, 26], [22, 8], [24, -10], [40, 24], [52, 18], [54, -24],
      [16, -28], [-2, -28], [36, -12], [-14, 28],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z));
    for (const x of [-185, -140, -60, -30, 0, 45, 95, 140, 200, 225]) pts.push(new THREE.Vector3(x, 0, -152));
    for (const [x, z] of [[-48, 100], [-16, 112], [16, 98], [48, 120], [-48, 124], [0, 88]]) pts.push(new THREE.Vector3(x, -6, z));
    for (let i = 0; i < 26; i++) pts.push(this.randomOpenSpot('floor', 4));
    this.spawnPoints = pts;
  }

  // Random standing spot on a walkable level, clear of tall props and hazards.
  randomOpenSpot(regionName = null, margin = 5) {
    let name = regionName;
    if (name && typeof name === 'object') { const R = name; name = null; return this._openSpotIn(R, margin); }
    if (!name) {
      let r = Math.random();
      for (const [k, v] of Object.entries(this.regions)) { r -= v.weight; if (r <= 0) { name = k; break; } }
      name ||= 'floor';
    }
    return this._openSpotIn(this.regions[name] || this.regions.floor, margin);
  }
  _openSpotIn(R, margin) {
    for (let i = 0; i < 120; i++) {
      const x = rand(R.minX + margin, R.maxX - margin), z = rand(R.minZ + margin, R.maxZ - margin);
      const h = groundHeight(x, z, R.top + 0.5, 0.6, 1.2);
      if (Math.abs(h - R.top) > 0.7) continue;                       // not on this level
      if (groundHeight(x, z, 500, 0, 1.5) > R.top + 0.7) continue;    // under or next to something tall
      if (this.burners.some((b) => Math.hypot(x - b.x, z - b.z) < b.r + 3)) continue;
      return new THREE.Vector3(x, h, z);
    }
    return new THREE.Vector3(0, 0, 0);
  }

  // What these were drawn with, given back.
  _letGo(...roots) {
    const seen = new Set(), old = [];
    for (const r of roots) r.traverse((o) => {
      if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
      for (const m of [].concat(o.material || [])) {
        if (seen.has(m)) continue;
        seen.add(m);
        for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) if (m[k] && !m[k].userData?.shared && !seen.has(m[k])) { seen.add(m[k]); m[k].dispose(); }
        old.push(m);
      }
    });
    setTimeout(() => old.forEach((m) => m.dispose()), 4000);
  }
  // Take the whole map down (before building another): meshes, materials, textures, lights. (0.94) Its materials go a
  // little later: the next map uses most of the same shaders, and those nobody uses are thrown away and compiled again.
  dispose() {
    this.real.remove(this.scene); this._letGo(this.scene);
    this.sun?.dispose(); // (0.94: with its shadow map: every map played used to leave one on the graphics card)
    clearColliders();
  }

  // ------------------------------------------------------------------ food stains (see stains.js)
  // (2.0: what turns has stains of its own, which turn with it: rideStains, at home in its group)
  paintSplat(x, y, z, radius, kind) {
    this.stains?.paint(x, y, z, radius, kind); this.prop?.paintSplat(x, y, z, radius, kind); const R = this.rideStains; if (!R) return; // (prop, 2.1: a map in the Test World)
    const p = R.scene.worldToLocal(_ride.set(x, y, z)); R.paint(p.x, p.y, p.z, radius, kind);
  }
  clearSplats() { this.stains?.clear(); this.rideStains?.clear(); this.prop?.clearSplats(); }
  seeStains(c) { this.rideStains?.see(c); this.stains?.see(c); this.prop?.seeStains(c); }

  // ------------------------------------------------------------------ optimisation: merge static scenery
  _countMeshes() { let n = 0; this.scene.traverse((o) => { if (o.isMesh) n++; }); return n; }

  // Scenery never moves, so meshes that share a material are merged into one draw call
  // (GDD 11.7). Transparent and multi-material meshes are left alone.
  // (0.40) An open shape (a plane, a disc, a ring, an open-ended cylinder or cone, part of a sphere, a
  // lathe) drawn from one side only is see-through from the other: a lamp shade from below, a
  // tablecloth's skirt from under the table, the grill's lid from inside. The opaque ones are drawn
  // from both sides (glass and water stay see-through).
  _twoSided() {
    const swap = new Map();
    const open = (geo) => {
      const P = geo.parameters || {}, t = geo.type;
      return t === 'PlaneGeometry' || t === 'CircleGeometry' || t === 'RingGeometry' || t === 'ShapeGeometry' || t === 'LatheGeometry'
        || ((t === 'CylinderGeometry' || t === 'ConeGeometry') && P.openEnded)
        || (t === 'SphereGeometry' && ((P.phiLength ?? 7) < 6.28 || (P.thetaLength ?? 4) < 3.14))
        || (t === 'TorusGeometry' && (P.arc ?? 7) < 6.28) || t === 'TubeGeometry'; // (0.52) part-rings (handles) and tubes have open ends too
    };
    this.scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
      const m = o.material;
      if (m.side !== THREE.FrontSide || m.transparent || !open(o.geometry)) return;
      if (!swap.has(m)) { const c = cloneMat(m); c.side = THREE.DoubleSide; swap.set(m, c); }
      o.material = swap.get(m);
    });
  }

  _mergeStatic() {
    this._twoSided();
    this.scene.updateMatrixWorld(true);
    // (0.37) the outline (a box) of every scenery piece up to 30 m across, for the highlight reels'
    // camera: some decorations have no solid shape, so raycasts against the solid ones go through them
    const sight = [], box = new THREE.Box3();
    for (const o of this.scene.children) {
      if (!o.isMesh || !o.userData.world || o.userData.dyn || o.material?.transparent) continue;
      box.setFromObject(o);
      const sx = box.max.x - box.min.x, sy = box.max.y - box.min.y, sz = box.max.z - box.min.z;
      if (Math.max(sx, sy, sz) > 30 || Math.min(sx, sy, sz) < 0.05) continue;
      sight.push(box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z);
    }
    this.sightBoxes = new Float32Array(sight);
    const groups = new Map();
    // (0.53; 0.94: 80 m, it was 120) merged in squares of the map, CHUNK m across, so what's behind the camera isn't drawn (one piece
    // per material across the whole kitchen was drawn whole wherever you looked)
    const CHUNK = 80, cen = new THREE.Vector3();
    for (const o of [...this.scene.children]) {
      if (!o.isMesh || !o.userData.world || o.userData.dyn || Array.isArray(o.material) || o.material.transparent) continue;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      cen.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld);
      const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}|${Math.floor(cen.x / CHUNK)},${Math.floor(cen.z / CHUNK)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    }
    for (const list of groups.values()) {
      if (list.length < 2) { indexed(list[0].geometry); continue; }
      const vc = !!list[0].material.vertexColors;
      const keep = vc ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv'];
      const geos = list.map((o) => {
        const g = indexed(o.geometry.clone()); // (0.94: shared corners stay shared: a quarter of the corners for the graphics card to work out)
        for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name);
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        if (vc && !g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
        g.morphAttributes = {};
        g.clearGroups();
        return g.applyMatrix4(o.matrixWorld);
      });
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, list[0].material);
      mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow;
      mesh.userData.merged = true;
      this.scene.add(mesh);
      for (const o of list) this.scene.remove(o);
      geos.forEach((g) => g.dispose());
    }
    this.drawCallsAfter = this._countMeshes();
    // Scenery never moves: freeze its matrices so three.js skips recomputing them every frame.
    for (const o of this.scene.children) {
      if (o.isMesh && !o.userData.dyn && (o.userData.world || o.userData.merged)) { o.updateMatrix(); o.matrixAutoUpdate = false; }
    }
  }

  // (0.53) The governor's lowest tiers draw everything matte (lite shading, Lambert), where a material is
  // just its colour. There, the plain scenery (not see-through, not textured, not glowing, never changing) of
  // each 60 m square goes into one shape with each piece's colour on its corners: one draw instead of dozens
  // (each draw costs a weak device as much as thousands of triangles). Built the first time it's needed; the
  // originals are hidden while it's on and shown again after.
  liteBatch(on) {
    if (on === !!this.batchOn) return;
    if (on) while (this.batchStep());
    this.batchOn = on;
    for (const o of this.batched) o.visible = !on;
    for (const b of this.batches) b.visible = on;
  }
  // (1.1) The graphics came back after being lost: what was only on the graphics card, again (the light of the room, its
  // shadows, the scenery in one piece, whose copy here is let go of).
  again() {
    const R = this.scene, E = R.environment;
    if (E?.userData.kind) { R.environment = makeEnv(this.renderer, E.userData.kind); E.dispose(); }
    const S = this.sun?.shadow; if (S?.map) { S.map.depthTexture?.dispose(); S.map.dispose(); S.map = null; } this.shadowDirty = true;
    if (this.batches) { this.liteBatch(false); for (const b of this.batches) { R.remove(b); b.geometry.dispose(); } }
    this.batched = []; this.batches = []; this.batchReady = false; this.batchJob = null;
  }
  // (0.98) Made ready a square at a time, before it's needed (main.js changeTier): true while there is more to do.
  batchStep() { if (this.batchReady) return false; if ((this.batchJob ||= this._buildBatches()).next().done) { this.batchReady = true; this.batchJob = null; } return !this.batchReady; }
  * _buildBatches() {
    const CH = 60, groups = new Map(), cen = new THREE.Vector3(), col = new THREE.Color();
    this.batched = []; this.batches = [];
    this.scene.updateMatrixWorld(true);
    for (const o of this.scene.children) {
      if (!o.isMesh || o.isInstancedMesh || !(o.userData.world || o.userData.merged) || o.userData.dyn || o.userData.leaf || !o.visible) continue; // (1.9: the table's leaves come and go)
      const m = o.material;
      if (Array.isArray(m) || !m.isMeshStandardMaterial || m.transparent || m.map || m.alphaMap || (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile && !m.userData.look)) continue; // (0.94: fine surface detail is dropped there)
      if (m.emissive.r + m.emissive.g + m.emissive.b > 0.004) continue; // (glows, or will: 0.94: a burner that was cold just then stayed grey for good)
      const g = o.geometry;
      if (!g.attributes.position || !g.attributes.normal) continue;
      if (!g.boundingSphere) g.computeBoundingSphere();
      cen.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
      const key = `${m.side === THREE.DoubleSide ? 2 : 1}|${Math.floor(cen.x / CH)},${Math.floor(cen.z / CH)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    }
    for (const [key, list] of groups) {
      if (list.length < 2) continue;
      let n = 0, t = 0;
      const parts = list.map((o) => { const g = indexed(o.geometry); n += g.attributes.position.count; t += g.index.count; return [o, g]; });
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), I = new Uint32Array(t);
      const nm = new THREE.Matrix3();
      let at = 0, it = 0;
      for (const [o, g] of parts) {
        const m = o.material, pos = g.attributes.position.array, nor = g.attributes.normal.array, vc = m.vertexColors && g.attributes.color?.array, ix = g.index.array, e = o.matrixWorld.elements, q = nm.getNormalMatrix(o.matrixWorld).elements;
        col.copy(m.color); if (m.metalness > 0.5) col.multiplyScalar(0.45); // (as lite.js draws it)
        for (let i = 0; i < ix.length; i++) I[it++] = ix[i] + at / 3;
        for (let i = 0; i < pos.length; i += 3, at += 3) {
          const x = pos[i], y = pos[i + 1], z = pos[i + 2], a = nor[i], b = nor[i + 1], c = nor[i + 2];
          P[at] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[at + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[at + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          const u = q[0] * a + q[3] * b + q[6] * c, v = q[1] * a + q[4] * b + q[7] * c, w = q[2] * a + q[5] * b + q[8] * c, l = Math.sqrt(u * u + v * v + w * w) || 1;
          N[at] = u / l; N[at + 1] = v / l; N[at + 2] = w / l;
          C[at] = col.r * (vc ? vc[i] : 1); C[at + 1] = col.g * (vc ? vc[i + 1] : 1); C[at + 2] = col.b * (vc ? vc[i + 2] : 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
      geo.setIndex(new THREE.BufferAttribute(I, 1));
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      const free = function () { this.array = null; }; // (once on the GPU the copy here isn't needed: memory is short on such devices)
      for (const a of [...Object.values(geo.attributes), geo.index]) a.onUpload(free);
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: key[0] === '2' ? THREE.DoubleSide : THREE.FrontSide }));
      mesh.userData.liteBatch = true; mesh.matrixAutoUpdate = false; mesh.visible = false;
      this.scene.add(mesh);
      this.batches.push(mesh);
      for (const [o] of parts) this.batched.push(o);
      yield;
    }
  }

  // ------------------------------------------------------------------ per-frame
  // clock: seconds into the round (online the host's round clock, so every game's burners agree)
  // (1.0) For a highlight reel's camera: without the bounce pads' arrows that `hide` says are in its way (null: all back).
  film(hide) {
    const M = this.padMeshes?.arrow; if (!M || (!hide && !this._padHid)) return; this._padHid = !!hide;
    this.pads.forEach((p, i) => (hide?.(p, F + 1.9) ? M.setMatrixAt(i, _gone) : this._padArrow(M, p, i))); // (1.9.2: all of them, each time: lite.js changes their places in the list, so the wrong one went)
    M.instanceMatrix.needsUpdate = true;
  }
  _padArrow(M, p, i) {
    const t = this._padT || 0, q = this._aq ||= new THREE.Quaternion(), v = this._av ||= new THREE.Vector3(), s = this._as ||= new THREE.Vector3(1, 1, 1), up = this._up ||= new THREE.Vector3(0, 1, 0);
    M.setMatrixAt(i, (this._am ||= new THREE.Matrix4()).compose(v.set(p.x, F + 1.8 + Math.sin(t * 3 + p.x) * 0.3, p.z), q.setFromAxisAngle(up, t + p.x), s));
  }
  update(dt, now, fx, sfx, clock = null) {
    this.clock = clock ?? (this.clock || 0) + dt;
    let lit = null, near = Infinity; const eye = (this.cam ||= this.real.children.find((o) => o.isCamera))?.position;
    for (const b of this.burners) {
      // (0.44) each burner keeps a timetable from the round's start: off, 2 s warning, 8 s on, off again
      let st = 'off';
      if (this.clock >= b.first) { const u = (this.clock - b.first) % (b.off + 10); st = u < 2 ? 'warn' : u < 10 ? 'on' : 'off'; }
      if (st !== b.state) {
        b.state = st;
        if (st === 'on') sfx.play('sizzle', new THREE.Vector3(b.x, b.y + 1, b.z), 1.4);
      }
      b.hot = b.state === 'on';
      const target = b.state === 'on' ? 2.6 : b.state === 'warn' ? 0.6 + 0.6 * Math.sin(now * 16) : 0;
      b.coilMat.emissiveIntensity += (target - b.coilMat.emissiveIntensity) * Math.min(1, dt * 6);
      b.coilMat.color.copy(COLD).lerp(HOT, Math.min(1, b.coilMat.emissiveIntensity / 1.6));
      if (b.light) {
        const d = eye ? Math.hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z) : 0, k = b.coilMat.emissiveIntensity;
        if (k > 0.01 && d < near) { near = d; lit = b; }
      }
      if (b.hot && Math.random() < dt * 20) {
        const a = rand(0, 6.28), d = rand(0, b.r * 0.9);
        fx.burst('ember', new THREE.Vector3(b.x + Math.cos(a) * d, b.y + 0.8, b.z + Math.sin(a) * d));
      }
    }
    if (this.burnerLight) { this.burnerLight.intensity = lit ? lit.coilMat.emissiveIntensity * 60 : 0; if (lit) this.burnerLight.position.set(lit.x, lit.y + 3, lit.z); }
    for (const h of this.honeys) {
      h.cap = Math.min(h.max, h.cap + dt * 4);
      const hs = h.r * (0.4 + 0.6 * (h.cap / h.max));
      h.mesh.scale.set(hs, 1, hs);
      if (Math.random() < dt * 1.5) fx.burst('honey', new THREE.Vector3(h.x + rand(-1, 1), h.y + 0.3, h.z + rand(-1, 1)));
    }
    const PM = this.padMeshes, m4 = this._pm ||= new THREE.Matrix4(), q = this._pq ||= new THREE.Quaternion(), v = this._pv ||= new THREE.Vector3(), s = this._ps ||= new THREE.Vector3();
    this._padT = now;
    this.pads.forEach((p, i) => {
      p.pulse = Math.max(0, p.pulse - dt * 3);
      q.identity();
      PM.base.setMatrixAt(i, m4.compose(v.set(p.x, F + 0.4, p.z), q, s.set(1, 1 - p.pulse * 0.5, 1)));
      const rs = 1 + 0.08 * Math.sin(now * 4) + p.pulse * 0.4;
      PM.ring.setMatrixAt(i, m4.compose(v.set(p.x, F + 0.9, p.z), q, s.set(rs, rs, rs)));
      this._padArrow(PM.arrow, p, i);
    });
    for (const k in PM) PM[k].instanceMatrix.needsUpdate = true;
    const L = this.landmark || NO_TOMATO; // (2.0: the small maps have none)
    if (!L.alive && now >= L.regrowAt) { L.alive = true; L.hp = L.maxHp; L.group.visible = true; L.growT = 0; }
    if (L.alive && L.growT < 1) {
      L.growT = Math.min(1, L.growT + dt / 3);
      const k = 0.1 + 0.9 * L.growT;
      L.group.scale.setScalar(k); L.group.position.y = L.y * k; // (0.94: it swells up from the counter it stands on)
      L.collider.enabled = L.growT > 0.6;
      if (L.growT >= 1) this.shadowDirty = true;
    }
    L.flash = Math.max(0, L.flash - dt * 4);
    L.body?.material.emissive.setRGB(L.flash * 0.6, L.flash * 0.1, 0);
    this.tideMesh.material.uniforms.uTime.value = now;
    if (this.motes) { this.motes.rotation.y = Math.sin(now * 0.05) * 0.02; this.motes.position.y = Math.sin(now * 0.3) * 0.8; }
    for (const S of [this.stains, this.rideStains, this.prop?.stains, this.prop?.rideStains]) S?.update(dt);
  }

  resetRound() {
    this.clearSplats();
    const L = this.landmark;
    if (L) {
      Object.assign(L, { alive: true, hp: L.maxHp, growT: 1 });
      L.group.visible = true; L.group.scale.setScalar(1); L.group.position.y = L.y; L.collider.enabled = true;
    }
    for (const h of this.honeys) h.cap = h.max;
    for (const b of this.burners) b.state = 'off';
    this.clock = 0;
    this.shadowDirty = true;
  }

  inWater(p) {
    for (const w of this.waters) {
      if (Math.abs(p.y - w.y) > 1.2) continue;
      const dx = (p.x - w.x) / w.rx, dz = (p.z - w.z) / w.rz;
      if (dx * dx + dz * dz < 1) return true;
    }
    return false;
  }
  onBurner(p) {
    for (const b of this.burners) if (b.hot && Math.abs(p.y - b.y - 0.5) < 1.2 && Math.hypot(p.x - b.x, p.z - b.z) < b.r) return true;
    return false;
  }
  inHoney(p) {
    for (const h of this.honeys) {
      if (Math.abs(p.y - h.y) < 1.2 && Math.hypot(p.x - h.x, p.z - h.z) < h.r * clamp(0.4 + 0.6 * h.cap / h.max, 0.4, 1)) return h;
    }
    return null;
  }
  nearestHoney(p) {
    let best = null, bd = Infinity;
    for (const h of this.honeys) {
      if (Math.abs(p.y - h.y) > 3) continue;
      const d = Math.hypot(p.x - h.x, p.z - h.z);
      if (d < bd) { bd = d; best = h; }
    }
    return best ? { h: best, d: bd } : null;
  }
}
export { block, wire, handle, ball, post, panel, shape, rbox, leafGeo, orangeGeo, appleGeo, stalkGeo }; // (2.0: the small maps build with them too: crumb/)
