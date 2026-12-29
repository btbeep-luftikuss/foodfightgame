// How a throw flew and what's in the way: read back by the highlight reels (highlights.js, director.js). (1.0: their own file)
import { clamp } from './core.js';

// ---------------------------------------------------------------------------------------------
// A flight path { s: [t, x, y, z, ...], orient, food }: the launch point, where the food was after
// every step, and where it hit. Read back as a smooth curve through them (for slow motion).
function pathIdx(s, t) {
  let lo = 0, hi = s.length / 4 - 1;
  if (t <= s[0]) return 0;
  if (t >= s[hi * 4]) return hi;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (s[mid * 4] <= t) lo = mid; else hi = mid; }
  return lo;
}
function slope(s, i, c, n) {
  const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
  return (s[b * 4 + c] - s[a * 4 + c]) / Math.max(1e-6, s[b * 4] - s[a * 4]);
}
export function pathAt(P, t, out, vel = null) {
  const s = P.s, n = s.length / 4;
  if (n < 2) { out.set(s[1], s[2], s[3]); vel?.set(0, 0, 0); return out; }
  const i = Math.min(pathIdx(s, t), n - 2), j = i + 1;
  const t0 = s[i * 4], h = Math.max(1e-6, s[j * 4] - t0);
  const u = clamp((t - t0) / h, 0, 1), u2 = u * u, u3 = u2 * u;
  for (let c = 1; c <= 3; c++) {
    const p0 = s[i * 4 + c], p1 = s[j * 4 + c], m0 = slope(s, i, c, n) * h, m1 = slope(s, j, c, n) * h;
    out.setComponent(c - 1, (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * p1 + (u3 - u2) * m1);
    if (vel) vel.setComponent(c - 1, ((6 * u2 - 6 * u) * p0 + (3 * u2 - 4 * u + 1) * m0 + (6 * u - 6 * u2) * p1 + (3 * u2 - 2 * u) * m1) / h);
  }
  return out;
}
export const pathEnd = (P) => P.s[P.s.length - 4];
// (0.40) How far a food has flown along its path by time t: every climb and every drop counts.
export function flownTo(P, t) {
  const s = P.s;
  let d = 0;
  for (let k = 4; k < s.length; k += 4) {
    const seg = Math.hypot(s[k + 1] - s[k - 3], s[k + 2] - s[k - 2], s[k + 3] - s[k - 1]);
    if (s[k] <= t) { d += seg; continue; }
    d += seg * clamp((t - s[k - 4]) / Math.max(1e-6, s[k] - s[k - 4]), 0, 1);
    break;
  }
  return d;
}

// The nearest scenery outline (the world's sightBoxes: min xyz, max xyz) along a ray, ignoring any it
// starts inside. Some decorations aren't solid, so a camera checking only raycastWorld sees through them.
export function boxHit(B, o, d, max) {
  let best = max;
  if (!B) return best;
  const ix = 1 / d.x, iy = 1 / d.y, iz = 1 / d.z;
  for (let i = 0; i < B.length; i += 6) {
    if (o.x >= B[i] && o.x <= B[i + 3] && o.y >= B[i + 1] && o.y <= B[i + 4] && o.z >= B[i + 2] && o.z <= B[i + 5]) continue;
    let t0 = (B[i] - o.x) * ix, t1 = (B[i + 3] - o.x) * ix;
    let lo = Math.min(t0, t1), hi = Math.max(t0, t1);
    t0 = (B[i + 1] - o.y) * iy; t1 = (B[i + 4] - o.y) * iy;
    lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
    t0 = (B[i + 2] - o.z) * iz; t1 = (B[i + 5] - o.z) * iz;
    lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
    if (hi >= lo && lo >= 0 && lo < best) best = lo;
  }
  return best;
}

// (1.0) When it still had `left` metres to go before time `ti` (bisected along its flight).
export function timeLeft(P, ti, left) {
  const goal = flownTo(P, ti) - left;
  let lo = P.s[0], hi = ti;
  if (goal <= 0) return lo;
  for (let k = 0; k < 22; k++) { const mid = (lo + hi) / 2; if (flownTo(P, mid) < goal) lo = mid; else hi = mid; }
  return hi;
}
