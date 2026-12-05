// Splat pictures (0.90): every kind of food's splat painted once at start-up into an atlas (two looks each),
// with a matching bump map so the light plays on it like real wet food.
// - The shape is goo: a "metaball" field (a sum of soft circles: a core, lobes round it, splash fingers that
//   taper out to a drop at the tip, and loose droplets) cut at one level, so neighbouring blobs melt into one
//   another with smooth necks instead of being a stack of ellipses.
// - How thick it is (the shape blurred) colours it: deep and dark where it's thick, light and see-through at
//   the thin edges, with a slightly darker rim where the liquid's edge is (surface tension).
// - Each food adds its own bits: tomato seeds and pulp, watermelon pips, blueberry and cucumber seeds,
//   carrot chunks, banana mush, soda foam, a chili's scorch with embers, cheese and jelly thick and gooey.
// - The bump map is the thickness turned into slopes: the edges and the bits catch the light, the middle
//   is smooth and glossy (how glossy is the material's, per food, in the stains' shader).
import { hashStr, seededRandom } from './core.js';

// thick / thin colour, opacity in the middle / at the edge, glossiness (roughness), bumpiness, and the shape
export const STYLE = {
  tomato: { thick: [150, 12, 8], thin: [235, 52, 30], a: [0.97, 0.78], rough: 0.14, depth: 1, fingers: [8, 13], drops: [14, 24], lobes: [6, 9], seeds: 'tomato', pulp: 0.35 },
  drip: { thick: [165, 18, 12], thin: [225, 52, 34], a: [0.9, 0.6], rough: 0.12, depth: 0.8, fingers: [0, 1], drops: [2, 5], lobes: [1, 3], small: true },
  soda: { thick: [70, 30, 10], thin: [135, 72, 32], a: [0.66, 0.3], rough: 0.06, depth: 0.35, fingers: [11, 16], drops: [16, 28], lobes: [7, 10], foam: true, wide: true },
  cheese: { thick: [228, 146, 8], thin: [255, 214, 90], a: [1, 0.94], rough: 0.32, depth: 1.7, fingers: [3, 6], drops: [5, 10], lobes: [7, 10], goo: true },
  carrot: { thick: [212, 88, 8], thin: [255, 158, 58], a: [0.96, 0.76], rough: 0.28, depth: 1.1, fingers: [5, 9], drops: [10, 18], lobes: [5, 8], chunks: [196, 74, 6] },
  banana: { thick: [222, 182, 38], thin: [255, 242, 165], a: [0.97, 0.82], rough: 0.42, depth: 1.4, fingers: [3, 6], drops: [6, 10], lobes: [6, 9], mush: true },
  grape: { thick: [66, 12, 92], thin: [152, 72, 192], a: [0.94, 0.62], rough: 0.1, depth: 0.8, fingers: [9, 14], drops: [16, 26], lobes: [6, 9], skins: [92, 44, 120] },
  melon: { thick: [200, 28, 52], thin: [255, 122, 132], a: [0.96, 0.72], rough: 0.12, depth: 0.9, fingers: [8, 12], drops: [14, 22], lobes: [6, 9], seeds: 'melon', pulp: 0.3 },
  jelly: { thick: [36, 148, 42], thin: [150, 240, 140], a: [0.84, 0.5], rough: 0.04, depth: 1.9, fingers: [2, 4], drops: [4, 8], lobes: [5, 8], goo: true },
  berry: { thick: [24, 28, 108], thin: [96, 102, 206], a: [0.95, 0.66], rough: 0.12, depth: 0.8, fingers: [8, 12], drops: [14, 22], lobes: [6, 9], seeds: 'berry' },
  chili: { thick: [34, 14, 6], thin: [96, 46, 20], a: [0.72, 0.32], rough: 0.95, depth: 0.25, fingers: [10, 16], drops: [8, 14], lobes: [6, 9], scorch: true },
  cucumber: { thick: [78, 148, 38], thin: [182, 226, 122], a: [0.88, 0.55], rough: 0.1, depth: 0.7, fingers: [8, 12], drops: [12, 20], lobes: [6, 9], seeds: 'cuke' },
};
export const KINDS = Object.keys(STYLE);
export const VARIANTS = 2;
export const GRID = 5;         // atlas cells per side (25 >= 12 kinds x 2 looks)
export const REACH = 1.9;      // a splat of radius r reaches 1.9 r with its fingers and drops
const WD = 256;                // each picture is worked out at 256 x 256 (192 for a small atlas), then drawn into its cell

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// separable box blur of a W x W field, `r` pixels, in place (via tmp)
function blur(f, tmp, r, W) {
  const n = 2 * r + 1;
  for (let y = 0; y < W; y++) {
    let s = 0; const o = y * W;
    for (let x = -r; x <= r; x++) s += f[o + Math.min(W - 1, Math.max(0, x))];
    for (let x = 0; x < W; x++) { tmp[o + x] = s / n; s += f[o + Math.min(W - 1, x + r + 1)] - f[o + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < W; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(W - 1, Math.max(0, y)) * W + x];
    for (let y = 0; y < W; y++) { f[y * W + x] = s / n; s += tmp[Math.min(W - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x]; }
  }
}
// smooth value noise in [0, 1]
function noise2(seed) {
  const R = seededRandom(seed), G = 32, v = new Float32Array(G * G);
  for (let i = 0; i < v.length; i++) v[i] = R();
  return (x, y) => { // x, y in 0..1
    const fx = x * (G - 1), fy = y * (G - 1), ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const a = v[iy * G + ix], b = v[iy * G + Math.min(G - 1, ix + 1)], c = v[Math.min(G - 1, iy + 1) * G + ix], d = v[Math.min(G - 1, iy + 1) * G + Math.min(G - 1, ix + 1)];
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    return mix(mix(a, b, sx), mix(c, d, sx), sy);
  };
}

// One splat: RGBA picture and RGBA bump (normal) map, W x W.
export function paintSplat(kind, variant, W = WD) {
  const px1 = W / 256; // (pixel sizes below are for 256)
  const S = STYLE[kind], R = seededRandom(hashStr(`splat:${kind}:${variant}`));
  const rr = (a, b) => a + R() * (b - a), ri = ([a, b]) => Math.round(rr(a, b + 0.99) - 0.49);
  const prims = []; // [x, y, r] in -1..1 (the cell); the core
  const sc = S.small ? 0.45 : S.wide ? 1.08 : 1;
  prims.push([rr(-0.04, 0.04), rr(-0.04, 0.04), 0.34 * sc]);
  for (let i = 0, n = ri(S.lobes); i < n; i++) { const a = rr(0, 6.283), d = rr(0.16, 0.34) * sc; prims.push([Math.cos(a) * d, Math.sin(a) * d, rr(0.1, S.goo ? 0.24 : 0.19) * sc]); }
  // splash fingers: a chain of shrinking circles out from the core, a drop at the tip
  for (let i = 0, n = ri(S.fingers); i < n; i++) {
    const a = (i / Math.max(1, n)) * 6.283 + rr(-0.25, 0.25), L = rr(0.5, S.wide ? 0.84 : 0.8) * (S.goo ? 0.8 : 1), r0 = rr(0.045, 0.075) * (S.goo ? 1.3 : 1);
    const bend = rr(-0.18, 0.18);
    for (let t = 0.3; t < L; t += 0.025) { const k = (t - 0.3) / (L - 0.3), r = mix(r0, 0.013, Math.pow(k, 0.75)), b = a + bend * k * k; prims.push([Math.cos(b) * t, Math.sin(b) * t, r]); }
    if (R() < 0.8) { const t = L + rr(0.04, 0.08), b = a + bend; prims.push([Math.cos(b) * t, Math.sin(b) * t, rr(0.025, 0.045)]); }
  }
  for (let i = 0, n = ri(S.drops); i < n; i++) { const a = rr(0, 6.283), d = rr(0.45, 0.88) * (S.small ? 0.7 : 1); prims.push([Math.cos(a) * d, Math.sin(a) * d, rr(0.01, 0.034) * (1.2 - d * 0.6)]); }
  // the field (each circle fades smoothly to nothing a little way out), and the goo cut out of it
  const F = new Float32Array(W * W), M = new Float32Array(W * W), H = new Float32Array(W * W), E = new Float32Array(W * W), tmp = new Float32Array(W * W);
  const px = (v) => ((v * 0.96 + 1) / 2) * W; // -1..1 to pixels (a clear border)
  for (const [x, y, r] of prims) {
    const cx = px(x), cy = px(y), rp = (r * 0.96 * W) / 2, ext = rp * 3.2, e2 = ext * ext;
    const x0 = Math.max(0, Math.floor(cx - ext)), x1 = Math.min(W - 1, Math.ceil(cx + ext)), y0 = Math.max(0, Math.floor(cy - ext)), y1 = Math.min(W - 1, Math.ceil(cy + ext));
    const r2 = rp * rp;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const dx = xx + 0.5 - cx, dy = yy + 0.5 - cy, d2 = dx * dx + dy * dy;
      if (d2 < e2) { const w = 1 - d2 / e2; F[yy * W + xx] += (r2 / Math.max(d2, 0.25)) * w * w; }
    }
  }
  const scorchN = S.scorch ? noise2(hashStr(`scorch:${kind}:${variant}`)) : null;
  if (scorchN) for (let i = 0; i < W * W; i++) F[i] *= 0.7 + 0.6 * scorchN((i % W) / W, Math.floor(i / W) / W); // (a ragged burnt edge)
  // the edge, smooth over about a pixel whatever the size of the blob (how far the field is from 1, over its slope)
  for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, gx = (F[i + 1] - F[i - 1]) / 2, gy = (F[i + W] - F[i - W]) / 2, g = Math.max(1e-3, Math.hypot(gx, gy));
    M[i] = Math.min(1, Math.max(0, (F[i] - 1) / (g * 1.1) + 0.5));
  }
  for (let i = 0; i < W * W; i++) { H[i] = M[i]; E[i] = M[i]; }
  // a little border clear (so a neighbour's mip never bleeds in)
  for (let i = 0; i < W; i++) for (const j of [0, 1, W - 2, W - 1]) for (const A of [M, H, E]) { A[i * W + j] = 0; A[j * W + i] = 0; }
  const br = Math.round(W * 0.03);
  blur(H, tmp, br, W); blur(H, tmp, br, W); // how thick: the shape blurred (thin fingers and drops stay thin)
  blur(E, tmp, Math.max(1, Math.round(2 * px1)), W); // how near the edge
  for (let i = 0; i < W * W; i++) { H[i] = smooth(0.0, 0.85, H[i]) * M[i]; E[i] = M[i] * (1 - smooth(0.55, 0.97, E[i])); }
  // the food's own bits: [x, y, rx, ry, angle, rgb, alpha, height]
  const bits = [];
  const inside = (x, y) => { const X = Math.min(W - 1, Math.max(0, Math.round(px(x)))), Y = Math.min(W - 1, Math.max(0, Math.round(px(y)))); return M[Y * W + X] > 0.6; };
  const scatter = (n, rad, make) => { for (let i = 0, tries = 0; i < n && tries < n * 8; tries++) { const a = rr(0, 6.283), d = Math.sqrt(R()) * rad, x = Math.cos(a) * d, y = Math.sin(a) * d; if (inside(x, y)) { bits.push(make(x, y)); i++; } } };
  if (S.seeds === 'tomato') scatter(12, 0.42, (x, y) => [x, y, 0.024, 0.014, rr(0, 3.14), [243, 222, 150], 0.95, 0.5]);
  if (S.seeds === 'melon') scatter(9, 0.45, (x, y) => [x, y, 0.028, 0.015, rr(0, 3.14), [28, 18, 18], 1, 0.7]);
  if (S.seeds === 'berry') scatter(18, 0.45, (x, y) => [x, y, 0.009, 0.007, 0, [20, 16, 40], 0.9, 0.3]);
  if (S.seeds === 'cuke') scatter(10, 0.4, (x, y) => [x, y, 0.026, 0.012, rr(0, 3.14), [236, 240, 205], 0.9, 0.45]);
  if (S.chunks) scatter(10, 0.48, (x, y) => [x, y, rr(0.025, 0.05), rr(0.02, 0.04), rr(0, 3.14), S.chunks, 1, 0.9]);
  if (S.skins) scatter(6, 0.45, (x, y) => [x, y, rr(0.04, 0.07), rr(0.025, 0.045), rr(0, 3.14), S.skins, 0.95, 0.6]);
  if (S.scorch) scatter(14, 0.6, (x, y) => [x, y, 0.012, 0.012, 0, [255, rr(90, 170) | 0, 20], 0.95, 0.2]);
  // soft lighter lumps of pulp / mush, and soda's froth (bubbles where it's thin, round the edge)
  const lit = (c, k) => c.map((v) => Math.min(255, v * k + 40));
  if (S.pulp) scatter(26, 0.5, (x, y) => [x, y, rr(0.03, 0.08), rr(0.02, 0.05), rr(0, 3.14), lit(S.thick, 1.45), S.pulp, 0.3, true]);
  if (S.mush) { scatter(16, 0.45, (x, y) => [x, y, rr(0.04, 0.09), rr(0.03, 0.06), rr(0, 3.14), [252, 240, 186], 0.75, 0.55, true]); scatter(14, 0.4, (x, y) => [x, y, 0.008, 0.008, 0, [96, 66, 30], 0.85, 0.1]); }
  if (S.foam) {
    for (let n = 0, tries = 0; n < 70 && tries < 900; tries++) {
      const a = rr(0, 6.283), d = Math.sqrt(R()) * 0.9, x = Math.cos(a) * d, y = Math.sin(a) * d;
      const X = Math.round(px(x)), Y = Math.round(px(y)), j = Y * W + X;
      if (M[j] > 0.5 && H[j] < 0.45) { const r = rr(0.006, 0.022); bits.push([x, y, r, r, 0, [250, 244, 230], 0.9, 0.35, true]); n++; }
    }
  }
  // colour, opacity and height, pixel by pixel
  const rgba = new Uint8ClampedArray(W * W * 4), nrm = new Uint8ClampedArray(W * W * 4), hgt = new Float32Array(W * W);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, m = M[i], h = H[i];
    let t = smooth(0.0, 0.75, h), r = mix(S.thin[0], S.thick[0], t), g = mix(S.thin[1], S.thick[1], t), b = mix(S.thin[2], S.thick[2], t);
    const a = m * mix(S.a[1], S.a[0], smooth(0, 0.6, h)), hh = h;
    const rim = E[i]; // the darker edge of the liquid (where it dried first)
    const dk = 1 - rim * (S.goo || S.mush ? 0.12 : 0.28);
    r *= dk; g *= dk; b *= dk;
    const o = i * 4;
    rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = a * 255;
    hgt[i] = hh;
  }
  // the bits on top
  for (const [bx, by, rx, ry, ang, col, al, bh, soft] of bits) {
    const cx = px(bx), cy = px(by), Rx = rx * 0.48 * W, Ry = ry * 0.48 * W, ca = Math.cos(ang), sa = Math.sin(ang), ext = Math.max(Rx, Ry) + 2;
    for (let y = Math.max(0, Math.floor(cy - ext)); y <= Math.min(W - 1, Math.ceil(cy + ext)); y++) for (let x = Math.max(0, Math.floor(cx - ext)); x <= Math.min(W - 1, Math.ceil(cx + ext)); x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, lx = (dx * ca + dy * sa) / Rx, ly = (-dx * sa + dy * ca) / Ry, d = lx * lx + ly * ly;
      if (d > 1.2) continue;
      const k = (soft ? smooth(1.1, 0, d) : smooth(1.15, 0.75, d)) * al * (M[y * W + x] > 0.02 || !soft ? 1 : 0), i = y * W + x, o = i * 4;
      rgba[o] = mix(rgba[o], col[0], k); rgba[o + 1] = mix(rgba[o + 1], col[1], k); rgba[o + 2] = mix(rgba[o + 2], col[2], k);
      rgba[o + 3] = Math.max(rgba[o + 3], k * 255);
      hgt[i] += bh * k * (1 - d * 0.5);
    }
  }
  // the shine, painted in (it reads as wet from any angle, in any light): each blob and drop is a little dome,
  // lighter with a glossy highlight on the side towards the light (up and to the left), darker on the far side
  const D = Float32Array.from(M); blur(D, tmp, Math.max(2, Math.round(3 * px1)), W);
  const SH = new Float32Array(W * W);
  for (let i = 0; i < W * W; i++) SH[i] = 0.6 * D[i] + 0.4 * hgt[i];
  const Lx = -0.6, Ly = -0.8, gloss = 1 - S.rough;
  for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, m = M[i];
    if (m <= 0) continue;
    const gx = (SH[i + 1] - SH[i - 1]) / 2, gy = (SH[i + W] - SH[i - W]) / 2;
    const face = -(gx * Lx + gy * Ly) * 7 / px1; // > 0: facing the light
    const o = i * 4, lit = 1 + Math.max(-0.32, Math.min(0.22, face * 0.35));
    const hi = smooth(0.28, 0.75, face) * gloss * 0.95 * m;
    for (let c = 0; c < 3; c++) rgba[o + c] = mix(rgba[o + c] * lit, 255, hi);
    rgba[o + 3] = Math.max(rgba[o + 3], hi * 255);
  }
  // the bump map: slopes of the height, steeper for a thicker food
  const k = (9 * S.depth) / px1;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, o = i * 4;
    const gx = (hgt[y * W + Math.min(W - 1, x + 1)] - hgt[y * W + Math.max(0, x - 1)]) / 2;
    const gy = (hgt[Math.min(W - 1, y + 1) * W + x] - hgt[Math.max(0, y - 1) * W + x]) / 2;
    // tangent space: x along u (right), y along v (up the picture: canvas y runs down)
    let nx = -gx * k, ny = gy * k, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    nrm[o] = (nx * 0.5 + 0.5) * 255; nrm[o + 1] = (ny * 0.5 + 0.5) * 255; nrm[o + 2] = (nz * 0.5 + 0.5) * 255; nrm[o + 3] = 255;
  }
  return { rgba, nrm };
}

// Both atlases (made once per size and kept: a new map doesn't paint them again)
const cache = new Map();
export function splatAtlas(THREE, size) {
  if (cache.has(size)) return cache.get(size);
  const mk = (s) => { const c = document.createElement('canvas'); c.width = c.height = s; return c; };
  const W = size <= 1024 ? 192 : WD, map = mk(size), bump = mk(size / 2), cell = mk(W);
  const mx = map.getContext('2d'), bx = bump.getContext('2d'), cx = cell.getContext('2d');
  bx.fillStyle = 'rgb(128,128,255)'; bx.fillRect(0, 0, size / 2, size / 2); // (flat everywhere else)
  const cs = size / GRID, cb = size / 2 / GRID;
  KINDS.forEach((kind, ki) => {
    for (let v = 0; v < VARIANTS; v++) {
      const i = ki * VARIANTS + v, gx = i % GRID, gy = Math.floor(i / GRID), { rgba, nrm } = paintSplat(kind, v, W);
      cx.putImageData(new ImageData(rgba, W, W), 0, 0);
      mx.drawImage(cell, gx * cs, gy * cs, cs, cs);
      cx.putImageData(new ImageData(nrm, W, W), 0, 0);
      bx.drawImage(cell, gx * cb, gy * cb, cb, cb);
    }
  });
  const tex = new THREE.CanvasTexture(map);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const nt = new THREE.CanvasTexture(bump);
  nt.colorSpace = THREE.NoColorSpace;
  const out = { map: tex, normal: nt };
  cache.set(size, out);
  return out;
}
