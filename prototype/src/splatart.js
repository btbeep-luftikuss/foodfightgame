// Splat pictures (0.90): every kind of food's splat painted once at start-up into an atlas (two looks each),
// with a matching bump map so the light plays on it like wet food.
// - The shape is goo: a "metaball" field (a sum of soft circles: a core, lobes round it, a few thick splash
//   arms with a round bulb at the end, and droplets) cut at one level, so neighbouring blobs melt into one
//   another with smooth necks. (0.90b) It splashes out more to one side, like food thrown at a surface, its
//   outline wobbled by a slow noise, so splats are irregular blobs, not stars.
// - How thick it is (the shape blurred) colours it: deep where it's thick, lighter and a little see-through at
//   the thin edges. A soft sheen on the thick middle, never a hard line at the edge (they piled up into
//   crumpled-looking white lines where splats overlapped).
// - Each food adds its own bits: tomato seeds and pulp, watermelon pips, blueberry and cucumber seeds,
//   carrot chunks, banana mush, soda froth, a chili's scorch with embers.
// - The bump map is the thickness turned into gentle slopes (the edges round off in the light).
import { hashStr, seededRandom } from './core.js';

// thick / thin colour, opacity in the middle / at the edge, glossiness (roughness), bumpiness, and the shape
export const STYLE = {
  tomato: { thick: [168, 16, 10], thin: [232, 56, 34], a: [0.97, 0.84], rough: 0.16, depth: 1, arms: [5, 8], drops: [8, 14], lobes: [4, 7], seeds: 'tomato', pulp: 0.18 },
  drip: { thick: [170, 20, 12], thin: [225, 56, 36], a: [0.92, 0.7], rough: 0.14, depth: 0.8, arms: [0, 1], drops: [1, 3], lobes: [1, 2], small: true },
  soda: { thick: [84, 38, 14], thin: [140, 78, 36], a: [0.7, 0.38], rough: 0.08, depth: 0.4, arms: [6, 9], drops: [10, 16], lobes: [5, 8], foam: true, wide: true },
  cheese: { thick: [232, 152, 12], thin: [255, 212, 88], a: [1, 0.95], rough: 0.32, depth: 1.4, arms: [2, 4], drops: [3, 6], lobes: [5, 8], goo: true },
  carrot: { thick: [214, 92, 10], thin: [255, 156, 58], a: [0.96, 0.8], rough: 0.28, depth: 1, arms: [4, 6], drops: [6, 11], lobes: [4, 7], chunks: [196, 74, 6] },
  banana: { thick: [226, 186, 44], thin: [255, 238, 160], a: [0.97, 0.86], rough: 0.42, depth: 1.2, arms: [2, 4], drops: [3, 7], lobes: [5, 8], mush: true },
  grape: { thick: [78, 16, 104], thin: [150, 72, 190], a: [0.94, 0.7], rough: 0.12, depth: 0.8, arms: [5, 8], drops: [9, 15], lobes: [4, 7], skins: [92, 44, 120] },
  melon: { thick: [212, 34, 58], thin: [252, 118, 130], a: [0.96, 0.78], rough: 0.14, depth: 0.9, arms: [5, 8], drops: [8, 13], lobes: [4, 7], seeds: 'melon', pulp: 0.16 },
  jelly: { thick: [44, 156, 48], thin: [146, 232, 136], a: [0.86, 0.58], rough: 0.05, depth: 1.5, arms: [2, 3], drops: [2, 5], lobes: [4, 7], goo: true },
  berry: { thick: [30, 34, 118], thin: [96, 102, 200], a: [0.95, 0.72], rough: 0.14, depth: 0.8, arms: [5, 8], drops: [8, 13], lobes: [4, 7], seeds: 'berry' },
  chili: { thick: [38, 16, 8], thin: [96, 46, 20], a: [0.72, 0.34], rough: 0.95, depth: 0.25, arms: [6, 9], drops: [6, 11], lobes: [5, 8], scorch: true },
  cucumber: { thick: [86, 152, 42], thin: [178, 222, 120], a: [0.9, 0.62], rough: 0.12, depth: 0.7, arms: [5, 8], drops: [7, 12], lobes: [4, 7], seeds: 'cuke' },
};
export const KINDS = Object.keys(STYLE);
export const VARIANTS = 2;
export const GRID = 5;         // atlas cells per side (25 >= 12 kinds x 2 looks)
export const REACH = 1.9;      // a splat of radius r reaches 1.9 r with its fingers and drops
const WD = 256;                // each picture is 256 x 256 (192 on Low)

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
function noise2(seed, G = 32) {
  const R = seededRandom(seed), v = new Float32Array(G * G);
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
  const prims = []; // [x, y, r] in -1..1 (the cell)
  const sc = S.small ? 0.45 : S.wide ? 1.08 : 1, a0 = rr(0, 6.283); // (a0: the way it splashes out)
  const side = () => a0 + (R() < 0.8 ? (rr(-1, 1) + rr(-1, 1)) * 0.75 : rr(0, 6.283)); // (mostly that way, now and then anywhere)
  prims.push([rr(-0.05, 0.05), rr(-0.05, 0.05), 0.33 * sc]); // the core, and lobes round it
  for (let i = 0, n = ri(S.lobes); i < n; i++) { const a = R() < 0.6 ? side() : rr(0, 6.283), d = rr(0.12, 0.32) * sc; prims.push([Math.cos(a) * d, Math.sin(a) * d, rr(0.1, S.goo ? 0.22 : 0.18) * sc]); }
  // splash arms, all round but unevenly spaced and of very different lengths (the longest out the splash's
  // way), narrowing to a rounded tip (not a needle: evenly spaced needles read as a star), now and then a bead
  // or two beyond it
  for (let i = 0, n = ri(S.arms); i < n; i++) {
    const a = R() < 0.45 ? side() : rr(0, 6.283), toward = Math.max(0, Math.cos(a - a0));
    const L = (rr(0.46, 0.68) + 0.2 * toward * R()) * (S.goo ? 0.75 : 1) * (S.small ? 0.6 : 1) * (S.wide ? 1.06 : 1);
    const r0 = rr(0.045, 0.072) * (S.goo ? 1.35 : 1), r1 = Math.max(0.018, r0 * rr(0.32, 0.45)), bend = rr(-0.2, 0.2);
    for (let t = 0.22; t < L; t += 0.02) { const k = (t - 0.22) / Math.max(0.01, L - 0.22), r = mix(r0, r1, Math.pow(k, 0.7)), b = a + bend * k * k; prims.push([Math.cos(b) * t, Math.sin(b) * t, r]); }
    const b = a + bend; prims.push([Math.cos(b) * L, Math.sin(b) * L, r1 * rr(1.3, 1.7)]);
    if (R() < 0.5) for (let j = 0, m = 1 + (R() < 0.4 ? 1 : 0); j < m; j++) { const t = L + rr(0.07, 0.12) * (j + 1); prims.push([Math.cos(b) * t, Math.sin(b) * t, rr(0.016, 0.03) / (j + 1)]); }
  }
  for (let i = 0, n = ri(S.drops); i < n; i++) { const a = side(), d = rr(0.42, 0.88) * (S.small ? 0.7 : 1); prims.push([Math.cos(a) * d, Math.sin(a) * d, rr(0.014, 0.045) * (1.15 - d * 0.5)]); }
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
  const wob = noise2(hashStr(`wobble:${kind}:${variant}`), 7); // (a slow wobble of the outline)
  const scorchN = S.scorch ? noise2(hashStr(`scorch:${kind}:${variant}`)) : null;
  for (let i = 0; i < W * W; i++) {
    const u = (i % W) / W, v = Math.floor(i / W) / W;
    F[i] *= 0.82 + 0.36 * wob(u, v);
    if (scorchN) F[i] *= 0.7 + 0.6 * scorchN(u, v); // (a ragged burnt edge)
  }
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
  if (S.seeds === 'tomato') scatter(9, 0.4, (x, y) => [x, y, 0.024, 0.014, rr(0, 3.14), [243, 222, 150], 0.95, 0.5]);
  if (S.seeds === 'melon') scatter(9, 0.45, (x, y) => [x, y, 0.028, 0.015, rr(0, 3.14), [28, 18, 18], 1, 0.7]);
  if (S.seeds === 'berry') scatter(12, 0.42, (x, y) => [x, y, 0.009, 0.007, 0, [20, 16, 40], 0.9, 0.3]);
  if (S.seeds === 'cuke') scatter(10, 0.4, (x, y) => [x, y, 0.026, 0.012, rr(0, 3.14), [236, 240, 205], 0.9, 0.45]);
  if (S.chunks) scatter(7, 0.44, (x, y) => [x, y, rr(0.025, 0.05), rr(0.02, 0.04), rr(0, 3.14), S.chunks, 1, 0.9]);
  if (S.skins) scatter(6, 0.45, (x, y) => [x, y, rr(0.04, 0.07), rr(0.025, 0.045), rr(0, 3.14), S.skins, 0.95, 0.6]);
  if (S.scorch) scatter(14, 0.6, (x, y) => [x, y, 0.012, 0.012, 0, [255, rr(90, 170) | 0, 20], 0.95, 0.2]);
  // soft lighter lumps of pulp / mush, and soda's froth (bubbles where it's thin, round the edge)
  const lit = (c, k) => c.map((v) => Math.min(255, v * k + 40));
  if (S.pulp) scatter(16, 0.42, (x, y) => [x, y, rr(0.03, 0.08), rr(0.02, 0.05), rr(0, 3.14), lit(S.thick, 1.45), S.pulp, 0.3, true]);
  if (S.mush) { scatter(16, 0.45, (x, y) => [x, y, rr(0.04, 0.09), rr(0.03, 0.06), rr(0, 3.14), [252, 240, 186], 0.75, 0.55, true]); scatter(14, 0.4, (x, y) => [x, y, 0.008, 0.008, 0, [96, 66, 30], 0.85, 0.1]); }
  if (S.foam) {
    for (let n = 0, tries = 0; n < 40 && tries < 900; tries++) {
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
    const dk = 1 - rim * (S.goo || S.mush ? 0.06 : 0.12);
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
  // a soft sheen (it reads as wet in any light): the thick middle a touch lighter toward the light (up and to
  // the left) and darker away from it, with a gentle glossy glow inside it; nothing at the thin edges (no lines)
  const Lx = -0.6, Ly = -0.8, gloss = 1 - S.rough;
  for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, m = M[i];
    if (m <= 0) continue;
    const gx = (H[i + 1] - H[i - 1]) / 2, gy = (H[i + W] - H[i - W]) / 2;
    const face = (-(gx * Lx + gy * Ly) * 14) / px1, inner = smooth(0.35, 0.8, H[i]); // (face > 0: toward the light)
    const o = i * 4, lit = 1 + Math.max(-0.1, Math.min(0.1, face * 0.25)) * inner;
    const hi = smooth(0.15, 0.7, face) * gloss * 0.28 * inner;
    for (let c = 0; c < 3; c++) rgba[o + c] = mix(rgba[o + c] * lit, 255, hi);
  }
  // the bump map: slopes of the height, steeper for a thicker food
  const k = (3.5 * S.depth) / px1; // (gentle: a stronger bump looked embossed)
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

// Both atlases, straight from the pixels (0.90b: no canvas in between: copying pictures through a canvas is
// where some browsers went wrong), each tile `W` pixels, so GRID x W square. Made once per size and kept: a new
// map doesn't paint them again. Rows bottom up (a data texture isn't flipped): the top of a picture at the top.
const cache = new Map();
export function splatAtlas(THREE, W) {
  if (cache.has(W)) return cache.get(W);
  const N = GRID * W, map = new Uint8Array(N * N * 4), nrm = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { nrm[i * 4] = 128; nrm[i * 4 + 1] = 128; nrm[i * 4 + 2] = 255; nrm[i * 4 + 3] = 255; } // (flat everywhere else)
  KINDS.forEach((kind, ki) => {
    for (let v = 0; v < VARIANTS; v++) {
      const i = ki * VARIANTS + v, gx = i % GRID, gy = Math.floor(i / GRID), cell = paintSplat(kind, v, W);
      for (let y = 0; y < W; y++) {
        const at = ((N - 1 - (gy * W + y)) * N + gx * W) * 4;
        map.set(cell.rgba.subarray(y * W * 4, (y + 1) * W * 4), at);
        nrm.set(cell.nrm.subarray(y * W * 4, (y + 1) * W * 4), at);
      }
    }
  });
  const tex = (data, cs) => {
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    t.colorSpace = cs; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  };
  const out = { map: tex(map, THREE.SRGBColorSpace), normal: tex(nrm, THREE.NoColorSpace) };
  cache.set(W, out);
  return out;
}
