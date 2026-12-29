// Super-move animations (0.90, much reworked in 0.91): your hands (and your Titan's whole body, for everyone
// else) act each super move out, animated the way a cartoon is: a wind-up first (anticipation), a strike that
// speeds up into the hit, a moment frozen on the impact (hit-stop), an overshoot and a settle, the fingers
// opening and closing, the wrists lagging behind the hands (see viewmodel.js), the food squashing and
// wobbling back.
// - Clap (Juice Ball, Berry Spiral, Ice Storm, Sugar Rush): both hands spread wide, fingers splayed, then
//   snap together and smash the food flat between your palms; two grinding strokes, and the hands spring apart
//   with strings of pulp between them (viewmodel.js), juice dripping off them.
// - Thrust (Tomato Dash): pulled back to the chest, then both palms shove it out hard. The Flamethrower's chili is
//   held out in both fists like a torch instead, bucking while it burns.
// - Slam (Melon Smash, Spike Line, Jump Pad): heaved up in both hands, the hands come over the top and smash it flat
//   on the ground in front of you, and press there. (A Melon Smash is held up high all the way down first.)
// - Lift (Teleport): the carrot thrust up, upright, pulsing faster as it charges; then thrown.
// - Shake (Mega Jump): the can driven down hard; it bucks and sprays, and gets crushed.
// Online, everyone sees the move (one small 'aa' message: which food).
import * as THREE from 'three';
import { PALETTE } from './fx.js';

export const ULT_ANIM = {
  grapes: 'clap', blueberry: 'clap', ice: 'clap', cookie: 'clap',
  tomato: 'thrust', chili: 'thrust',
  watermelon: 'slam', pineapple: 'slam', jelly: 'slam',
  carrot: 'lift', soda: 'shake',
};
// how long (s, the hit-stop not counted), when the hit lands, how long it freezes there
const DUR = { clap: 0.88, thrust: 0.6, slam: 0.72, lift: 1.72, shake: 0.72 };
const HIT = { clap: 0.13, thrust: 0.14, slam: 0.19, lift: -1, shake: 0.09 };
const STOP = { clap: 0.075, thrust: 0.05, slam: 0.075, lift: 0, shake: 0.03 };
export const LIFT_THROW = 1.4; // the teleport carrot leaves the hand (abilities.js: the channel's 1.4 s)
const HELD_UP = 0.12; // a slam: the food is up at the top (a Melon Smash waits here till you land)
// when the strike starts (a whoosh as the hands rush in)
export const STRIKE = { clap: 0.065, thrust: 0.08, slam: 0.125, lift: -1, shake: 0.03 };
// what bursts out where it's smashed: the burst (fx.burst), and the colours of the juice
export const ULT_BURST = {
  grapes: ['grape', PALETTE.juice], blueberry: ['berry', PALETTE.berry], ice: ['ice', PALETTE.ice], cookie: ['crumb', PALETTE.crumb],
  tomato: ['tomato', PALETTE.tomato], chili: ['fire', PALETTE.fire], watermelon: ['melon', PALETTE.melon.slice(0, 2)],
  pineapple: ['pine', PALETTE.pine], jelly: ['jelly', PALETTE.jelly], soda: ['soda', PALETTE.soda],
};

export function newUltAnim(id) {
  const kind = ULT_ANIM[id];
  if (!kind) return null;
  const stop = STOP[kind];
  return { kind, id, t: 0, dur: (id === 'chili' ? 1.8 : DUR[kind]) + stop, hitAt: HIT[kind], stop, hit: false, fpHit: false, whoosh: false };
}

// ---- easing
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const seg = (a, b, x) => clamp01((x - a) / (b - a));
const outCubic = (t) => 1 - (1 - t) ** 3;
const inCubic = (t) => t * t * t;
const inQuad = (t) => t * t;
const outBack = (t, s = 1.9) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2; // past the end and back
const wobble = (u, f = 30, d = 11) => Math.exp(-u * d) * Math.cos(u * f); // a damped spring's swing (1 at 0)

// The move's own clock: the real one, held still for the hit-stop.
export function ultTime(A) {
  const h = A.hitAt, s = A.stop || 0;
  if (h < 0 || A.t < h) return A.t;
  return A.t < h + s ? h : A.t - s;
}
// in the hit-stop right now (0..1 through it), or -1
export const inStop = (A) => (A.hitAt >= 0 && A.stop > 0 && A.t >= A.hitAt && A.t < A.hitAt + A.stop ? (A.t - A.hitAt) / A.stop : -1);

// how far the ult pose has taken over (in, then out at the end)
export const ultWeight = (A) => sstep(0, A.kind === 'clap' || A.kind === 'thrust' ? 0.045 : 0.09, A.t) * (1 - sstep(A.dur - (A.kind === 'clap' ? 0.24 : 0.2), A.dur, A.t));

// ---- (0.98) moves as lists of poses: rows of [time, numbers ...], run through smoothly (each number eased by its
// neighbours, still at the end). Into out.
export function play(K, t, out) {
  const n = K.length; let i = 0;
  while (i < n - 2 && t >= K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], h = b[0] - a[0], u = clamp01((t - a[0]) / h), z = i > 0 ? K[i - 1] : null, c = K[i + 2], u2 = u * u, u3 = u2 * u;
  for (let j = 1; j < a.length; j++) {
    const m0 = z ? (b[j] - z[j]) / (b[0] - z[0]) : (b[j] - a[j]) / h, m1 = c ? (c[j] - a[j]) / (c[0] - a[0]) : 0;
    out[j - 1] = (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * h * m0 + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * h * m1;
  }
  return out;
}
const REST7 = (t) => [t, 0, 0, 0, 0, 0, 0, 0], UP7 = (t) => [t, 0, 0.02, 0, 0.1, 0, 0, 0.12]; // (the hand back up with the next food, a little past)
// Your own hand's throws: x y z, turns about x y z, fingers, all on top of how it's held. wind: the wind-up at full charge.
// away: from when to when the hand is empty. two: how long the other hand is in it too. squeeze: the food is squeezed.
export const FP_THROW = {
  over: { wind: [0.05, 0.07, 0.2, 0.75, 0, -0.12], away: [0, 0.27], end: 0.52, r: [REST7(0), [0.045, -0.07, 0.1, -0.2, -0.45, 0, 0.12, -1], [0.11, -0.2, -0.02, -0.34, -1.15, 0.1, 0.35, -0.9], [0.2, -0.22, -0.34, -0.2, -1.3, 0.15, 0.5, -0.6], [0.29, -0.03, -0.5, 0.05, -0.2, 0, 0.1, -0.2], UP7(0.42), REST7(0.52)] },
  spin: { wind: [0.05, 0.06, 0.18, 0.5, 0, 0.75], away: [0, 0.27], end: 0.52, r: [REST7(0), [0.045, -0.06, 0.09, -0.22, -0.4, 0, -0.5, -1], [0.11, -0.18, 0, -0.34, -0.9, 0.1, -1.3, -0.9], [0.2, -0.2, -0.34, -0.2, -1.1, 0.1, -1.2, -0.6], [0.29, -0.03, -0.5, 0.05, -0.2, 0, -0.1, -0.2], UP7(0.42), REST7(0.52)] },
  side: { wind: [0.1, 0.02, 0.1, 0.1, -0.6, -0.3], away: [0, 0.3], end: 0.55, r: [REST7(0), [0.05, -0.1, 0.06, -0.16, -0.2, 0.5, 0.35, -0.9], [0.13, -0.42, 0.02, -0.2, -0.35, 1.2, 0.75, -1], [0.22, -0.62, -0.16, -0.05, -0.3, 1.4, 0.9, -0.8], [0.31, -0.2, -0.5, 0.05, 0, 0.3, 0.2, -0.2], UP7(0.45), REST7(0.55)] },
  dart: { wind: [-0.08, 0.1, 0.22, 0.1, 0, 0.05], away: [0, 0.28], end: 0.54, r: [REST7(0), [0.04, -0.06, 0.07, -0.34, -0.25, 0, 0.05, -1], [0.1, -0.09, 0.03, -0.4, -0.6, 0, 0.12, -1], [0.2, -0.06, -0.28, -0.16, -0.9, 0, 0.2, -0.5], [0.29, 0, -0.5, 0.05, 0, 0, 0, 0], UP7(0.44), REST7(0.54)] },
  heave: { wind: [-0.1, -0.05, 0.15, 0.3, 0, 0], away: [0, 0.36], end: 0.66, two: 0.26, r: [REST7(0), [0.06, -0.16, 0.2, -0.22, -0.35, 0, 0, -0.6], [0.14, -0.2, 0.1, -0.42, -0.9, 0, 0, -1], [0.24, -0.18, -0.2, -0.3, -1.1, 0, 0, -0.8], [0.36, 0, -0.55, 0.05, 0, 0, 0, -0.1], UP7(0.55), REST7(0.66)] },
  squeeze: { wind: [0, 0, 0, 0, 0, 0], end: 0.36, squeeze: 0.45, r: [REST7(0), [0.04, -0.03, 0.03, -0.12, -0.18, 0, 0.1, 1], [0.1, -0.02, 0, -0.06, 0, 0, -0.08, 0.9], [0.2, 0, -0.02, 0, 0.05, 0, 0, 0.3], REST7(0.36)] },
  flick: { wind: [0, 0, 0, 0, 0, 0], away: [0, 0.29], end: 0.55, r: [REST7(0), [0.06, -0.08, 0.14, -0.2, 0.45, 0, 0.1, -1], [0.14, -0.1, 0.16, -0.26, 0.7, 0, 0.2, -1], [0.23, -0.04, -0.28, -0.05, 0.2, 0, 0.1, -0.4], [0.31, 0, -0.5, 0, 0, 0, 0, 0], UP7(0.45), REST7(0.55)] },
  quick: { wind: [0.02, 0.02, 0.08, 0.2, 0, 0], away: [0, 0.06], end: 0.17, r: [REST7(0), [0.03, -0.04, 0.03, -0.17, -0.35, 0, 0.08, -0.7], [0.08, -0.05, -0.02, -0.12, -0.3, 0, 0.1, -0.4], REST7(0.17)] },
};
const STYLE = { soda: 'spin', banana: 'side', cookie: 'side', peel: 'flick', carrot: 'dart', chili: 'dart', cucumber: 'dart', watermelon: 'heave', cheese: 'heave', grapes: 'squeeze', blueberry: 'quick' };
export const throwStyle = (id) => STYLE[id] || 'over';
// The utensil in your other hand as it's used: x y z, turns about x y z.
const REST6 = (t) => [t, 0, 0, 0, 0, 0, 0];
export const FP_TOOL = {
  chop: { end: 0.34, l: [REST6(0), [0.04, 0.02, 0.1, 0.05, 0.6, 0, 0], [0.1, 0.08, -0.1, -0.2, -1, 0, 0.2], [0.18, 0.06, -0.12, -0.16, -0.9, 0, 0.2], REST6(0.34)] },
  swing: { end: 0.4, l: [REST6(0), [0.04, -0.08, 0.04, 0.04, 0, 0.3, 0.4], [0.11, 0.3, 0.04, -0.2, -0.3, -0.8, -0.7], [0.2, 0.34, -0.04, -0.1, -0.3, -1, -0.8], REST6(0.4)] },
  smack: { end: 0.46, l: [REST6(0), [0.05, -0.1, 0.1, 0.06, 0.15, 0.45, 0.55], [0.11, 0.14, 0.24, -0.12, -0.5, -0.1, -0.15], [0.16, 0.29, 0.2, -0.13, -0.6, -0.25, -0.5], [0.25, 0.32, 0.08, -0.08, -0.45, -0.35, -0.7], REST6(0.46)] }, // (1.2: the Pan, right across the front, its flat bottom first)
  pump: { end: 0.32, squash: 0.3, l: [REST6(0), [0.04, 0, -0.09, 0, 0.15, 0, 0], [0.1, 0, 0.05, -0.08, -0.3, 0, 0], REST6(0.32)] },
  punch: { end: 0.34, l: [REST6(0), [0.03, 0, 0, 0.07, 0.1, 0, 0], [0.09, 0.1, 0.07, -0.34, -0.35, 0, 0.1], [0.17, 0.08, 0.05, -0.28, -0.3, 0, 0.1], REST6(0.34)] },
};
const USE = { knife: 'chop', peeler: 'swing', spatula: 'swing', pan: 'smack', 'rolling-pin': 'swing', whisk: 'swing', spoon: 'swing', 'oven-mitt': 'punch', 'gold-mitt': 'punch', 'blow-torch': 'punch', 'gold-torch': 'punch', 'deep-fryer': 'punch', grater: 'punch', 'gold-grater': 'punch' };
export const toolUse = (id) => USE[id] || 'pump';

// (0.98) A Melon Smash holds the melon overhead until you land: the move's clock waits at the top.
export function ultHold(A, falling) { if (A.id === 'watermelon' && falling && A.t > HELD_UP && A.t < 0.6 && !(A.hold > 4)) { A.hold = (A.hold || 0) + A.t - HELD_UP; A.t = HELD_UP; } }

// how flat the food is squeezed, along the palm (1: not at all; over 1: stretched)
export function ultSquash(A) {
  const t = ultTime(A), h = A.hitAt;
  switch (A.kind) {
    case 'clap':
      if (t < h - 0.02) return 1 + 0.06 * seg(0, h, t); // (stretching as the hands close on it)
      if (t < h) return mix(1.06, 0.3, seg(h - 0.02, h, t));
      return mix(0.3, 0.13, seg(h, 0.36, t)) + 0.03 * Math.sin((t - h) * 55); // (ground flatter with each stroke)
    case 'thrust':
      if (t < h) return 1;
      if (A.id === 'chili') return 0.92 + 0.04 * Math.sin(t * 70);
      return 1 - 0.34 * wobble(t - h, 28, 9);
    case 'slam':
      if (t < HELD_UP) return 1 + 0.1 * Math.sin(seg(0.03, HELD_UP, t) * Math.PI); // (it stretches as it's heaved up)
      if (t < h - 0.012) return 1.04;
      return mix(0.62, 0.16, seg(h - 0.012, h + 0.05, t));
    case 'lift': { const u = Math.min(1, t / LIFT_THROW), w = Math.sin(t * t * 13); return 1 + (0.04 + 0.1 * u) * w * w * w; } // (it throbs, quicker and quicker)
    case 'shake':
      if (t < h) return 1;
      return mix(1 - 0.12 * Math.abs(Math.sin(t * 60)), 0.3, sstep(0.2, 0.42, t));
  }
  return 1;
}
// (0.98) Is there still food in the hands? (1: all of it .. 0: smashed, thrown or burnt up)
export function ultLeft(A) {
  const t = ultTime(A), h = A.hitAt;
  switch (A.kind) {
    case 'clap': return t < 0.36 ? 1 : 0; // (the hands part: what's left is the pulp strung between them)
    case 'slam': return 1 - seg(h + 0.1, h + 0.2, t);
    case 'thrust': return A.id === 'chili' ? 1 - 0.45 * seg(0.3, 1.7, t) : t < h + 0.06 ? 1 : 0; // (the chili burns down; the tomato leads your dash)
    case 'lift': return t < LIFT_THROW ? 1 : 0;
    case 'shake': return 1 - seg(0.5, 0.58, t);
  }
  return 1;
}
export const ultEmpty = (A) => A.t > 0.02 && ultLeft(A) <= 0;

// ---- first person: where the hands go, in the camera's space. Each forearm runs back from the hand to a
// point low and behind, off the bottom corners of the view (as your resting arm does), so it always leaves the
// view steeply from below, never crossing it or showing its end.
export const SHOULDER_R = new THREE.Vector3(0.4, -0.85, 0.15), SHOULDER_L = new THREE.Vector3(-0.4, -0.85, 0.15);
const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
// a frame from a palm normal and the way back up the arm (into m). The two are rarely quite square: keep says which one
// gives way (0: the arm bends off to suit the palm .. 1: the palm turns, the arm runs straight back to the shoulder)
export function basisInto(m, n, u, keep = 0) {
  _a.copy(n).normalize(); _b.copy(u).normalize();
  _b.addScaledVector(_a, -_a.dot(_b) * (1 - keep)).normalize(); _a.addScaledVector(_b, -_a.dot(_b)).normalize(); _c.crossVectors(_a, _b);
  return m.makeBasis(_a, _b, _c);
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

// Where both hands go at this moment (camera space), into D: C the food's centre (in the right palm), nR and nL which way
// the palms face, L the left palm (from: r the food's radius, k how squashed it is; by default right across the food),
// side: how far the right palm slides off the food's middle, fr and fl the fingers (-1 splayed, 0 the usual grip, 1 a
// fist), tw an extra tip of both hands about the camera's x, roll about its z. The hit-stop holds it still but for a shudder.
export const newHands = () => ({ C: new THREE.Vector3(), L: new THREE.Vector3(), nR: new THREE.Vector3(), nL: new THREE.Vector3(), side: 0, fr: 0, fl: 0, tw: 0, roll: 0, keep: 0 });
export function fpPlace(A, r, k, D) {
  const t = ultTime(A), h = A.hitAt, st = inStop(A), { C, L, nR, nL } = D;
  let tw = 0, roll = 0, at = true; // (at: the left palm goes right across the food from the right one)
  D.side = 0; D.keep = { clap: 0.3, thrust: A.id === 'chili' ? 0.8 : 0, slam: 0.85, lift: 0.7, shake: 0.4 }[A.kind];
  switch (A.kind) {
    case 'clap': {
      // the gap between the palms, and where the hands meet: spread wide and lifted, snapped shut, two grinding strokes
      let g, py, rub = 0; const pz = -0.66;
      nR.set(-1, 0.05, 0.15); nL.set(1, 0.05, 0.15);
      if (t < 0.065) { const u = outCubic(seg(0, 0.065, t)); g = mix(0.42, 0.86, u); py = mix(-0.24, -0.09, u); tw = -0.25 * u; roll = 0; D.fr = mix(-0.2, -1, u); D.fl = -1; }
      else if (t < h) { const u = inQuad(seg(0.065, h, t)); g = mix(0.86, 0, u); py = mix(-0.09, -0.2, u); tw = mix(-0.25, 0.1, u); D.fr = D.fl = mix(-1, -0.7, u); }
      else if (t < 0.36) { const u = seg(h, 0.36, t); g = 0; py = -0.2 - 0.015 * Math.sin(u * Math.PI); rub = 0.05 * Math.sin(u * Math.PI * 4) * (1 - 0.3 * u); tw = 0.1 * wobble(t - h, 14, 4); D.fr = D.fl = -0.7; }
      else { const u = seg(0.36, 0.56, t), v = t - 0.36; g = 0.46 * outBack(u, 1.7); py = -0.2 + 0.05 * outBack(u); roll = 0.3 * wobble(v, 40, 6.5); D.fr = D.fl = mix(-0.7, -1, u); } // (springing apart, shaking the juice off)
      C.set(0.02 + g / 2, py + rub, pz + rub * 0.4);
      L.set(0.02 - r * k - g / 2 - 0.008, py - rub - 0.012, pz + 0.012 - rub * 0.4); at = false;
      break;
    }
    case 'thrust': {
      if (A.id === 'chili') { // a torch: both fists round it, one behind the other, held out in front
        const u = outBack(seg(0, h, t), 1.6), b = t > h ? 1 : 0;
        nR.set(-1, 0.25, 0.05); nL.set(1, 0.3, 0.05); D.fr = 0.75; D.fl = 0.8;
        C.set(mix(0.4, 0.1, u) + 0.008 * b * Math.sin(t * 90), mix(-0.35, -0.2, u) + 0.008 * b * Math.sin(t * 77) + 0.012 * b * Math.sin(t * 9), mix(-0.8, -0.72, u) + 0.05 * wobble(Math.max(0, t - h), 30, 7) * b);
        L.set(C.x - 0.05, C.y - 0.05, C.z + 0.1); at = false; tw = 0.12 * wobble(Math.max(0, t - h), 26, 6) * b; roll = 0.05 * b * Math.sin(t * 61);
        break;
      }
      let z, y;
      nR.set(-0.1, 0.15, -1); nL.set(0.1, 0.15, -1); D.fr = t < h ? mix(0, -1, seg(0, 0.06, t)) : -1; D.fl = -1;
      if (t < 0.08) { const u = outCubic(seg(0, 0.08, t)); z = mix(-0.62, -0.54, u); y = mix(-0.27, -0.34, u); tw = 0.2 * u; } // (pulled back to the chest)
      else if (t < h) { const u = inCubic(seg(0.08, h, t)); z = mix(-0.54, -0.94, u); y = mix(-0.34, -0.15, u); tw = mix(0.2, -0.08, u); roll = 0.14 * Math.sin(u * Math.PI); } // (0.93: a twist into the shove)
      else { const u = t - h; z = -0.88 - 0.06 * wobble(u, 22, 8); y = -0.15 - 0.02 * Math.sin(u * 9); tw = -0.08 * wobble(u, 22, 8); }
      C.set(0.02, y, z);
      L.set(C.x - 0.17, C.y - 0.025, C.z + r * 0.9); at = false;
      break;
    }
    case 'slam': {
      let y, z, over = 0; // over: how far the hands have come over the top of it (palms from its sides to straight down)
      if (t < 0.03) { const u = sstep(0, 0.03, t); y = mix(-0.3, -0.36, u); z = -0.68; } // (a dip to lift from)
      else if (t < 0.125) { const u = outBack(seg(0.03, 0.115, t), 1.5); y = mix(-0.36, -0.02, u); z = mix(-0.68, -0.76, u); tw = -0.35 * u; if (A.hold) { y += 0.012 * Math.sin(A.hold * 45); z += 0.006 * Math.sin(A.hold * 57); } }
      else if (t < h) { const u = inQuad(seg(0.125, h, t)); y = mix(-0.02, -0.3, u); z = mix(-0.76, -0.8, u); tw = mix(-0.35, 0.1, u); over = u; }
      else { const u = seg(h + 0.02, h + 0.1, t); y = -0.3 - 0.025 * u + 0.02 * wobble(t - h, 26, 9) + 0.05 * sstep(0.45, 0.62, t); z = -0.8; tw = 0.1; over = 1; } // (pressing on it, then lifting off)
      nR.set(mix(-0.9, -0.12, over), mix(0.45, -1, over), 0.05); nL.set(-nR.x, nR.y, nR.z);
      D.side = 0.075 * over; D.fr = D.fl = mix(t < 0.03 ? 0 : 0.1, -0.85, over);
      C.set(0, y, z);
      break;
    }
    case 'lift': {
      const u = outBack(seg(0, 0.28, t), 1.6), e = Math.min(1, t / LIFT_THROW), tr = 0.002 + 0.01 * e * e, f = t > LIFT_THROW ? outCubic(seg(LIFT_THROW, LIFT_THROW + 0.07, t)) : 0, d = seg(LIFT_THROW + 0.1, LIFT_THROW + 0.3, t);
      nR.set(-0.9, 0.35, 0.1); nL.set(0.75, 0.5, 0.1); D.fr = f ? -1 : 0.7; D.fl = -1 + 0.12 * Math.sin(t * 7);
      const back = sstep(LIFT_THROW - 0.16, LIFT_THROW - 0.02, t) * (1 - f); // (drawn back just before the throw)
      C.set(mix(0.4, 0.13, u) + tr * Math.sin(t * 83) + 0.08 * back - 0.05 * f, mix(-0.4, -0.13, u) + tr * Math.sin(t * 67) + 0.05 * back + 0.04 * f - 0.4 * d, mix(-0.85, -0.68, u) + 0.14 * back - 0.34 * f);
      roll = 0.04 * Math.sin(t * 5); tw = 0.5 * back - 0.5 * f;
      L.set(mix(-0.32, -0.12, u) + 0.03 * e - 0.1 * f, mix(-0.5, -0.17, u) + 0.015 * Math.sin(t * 9) - 0.3 * f, -0.64); at = false;
      break;
    }
    case 'shake': {
      nR.set(-1, 0.1, 0.1); nL.set(1, 0.1, 0.1); D.fr = D.fl = mix(0.45, 0.85, sstep(0.2, 0.42, t));
      const buck = t > h ? 1 - sstep(0.3, 0.5, t) : 0;
      let y;
      if (t < 0.03) y = mix(-0.3, -0.13, outCubic(t / 0.03)); else if (t < h) y = mix(-0.13, -0.33, inQuad(seg(0.03, h, t))); else y = -0.33 + 0.13 * outCubic(seg(h, 0.22, t)) + 0.025 * buck * Math.sin(t * 74);
      if (t > 0.5) y -= 0.35 * seg(0.5, 0.7, t);
      C.set(0.03 + 0.014 * buck * Math.sin(t * 93), y, -0.68 + 0.01 * buck * Math.sin(t * 61));
      roll = 0.12 * buck * Math.sin(t * 57) + 0.5 * seg(0.42, 0.55, t); tw = 0.35 * sstep(0.03, h, t) * (1 - sstep(h, 0.25, t));
      break;
    }
  }
  if (at) L.copy(C).addScaledVector(_a.copy(nL).normalize(), -(r * Math.min(1, k) + 0.012));
  if (D.side) { L.x -= D.side; }
  if (st >= 0) { const j = 0.007 * (1 - st); C.x += j * Math.sin(A.t * 190); C.y += j * Math.sin(A.t * 230); L.x -= j * Math.sin(A.t * 210); } // (the impact shudders through)
  D.tw = tw; D.roll = roll;
  return D;
}

// ---- third person: the whole body (the pose's targets T, blended in by w); returns how far it crouches (m)
export function tpPose(T, A, w) {
  const t = ultTime(A), h = A.hitAt, B = (bone, i, v) => { T[bone][i] += (v - T[bone][i]) * w; };
  const st = inStop(A), jit = st >= 0 ? 0.06 * (1 - st) * Math.sin(A.t * 200) : 0;
  let crouch = 0; // (0.98: how far the body comes down; the knees bend to suit: human.js squat)
  const arms = (x, z, f, hx = 0) => { B('upperArmL', 0, x); B('upperArmL', 2, z); B('upperArmR', 0, x); B('upperArmR', 2, -z); B('foreArmL', 0, f); B('foreArmR', 0, f); B('handL', 0, hx); B('handR', 0, hx); };
  switch (A.kind) {
    case 'clap': {
      // 1: spread wide (wound up), 0: together; two grinding strokes; then flung apart
      const a = t < 0.065 ? mix(0.5, 1.25, outCubic(seg(0, 0.065, t))) : t < h ? mix(1.25, 0, inQuad(seg(0.065, h, t))) : t < 0.36 ? 0 : 0.8 * outBack(seg(0.36, 0.56, t), 1.7), k = Math.min(1, a);
      const hit = t >= h && t < 0.36 ? 1 : 0, rub = hit * Math.sin((t - h) * 55) * 0.13;
      arms(-1.32, mix(-0.5, 0.75, k), mix(-0.4, -0.75, k));
      T.upperArmL[0] += rub * w; T.upperArmR[0] -= rub * w;
      B('chest', 0, -0.22 * Math.max(0, a - 0.5) + 0.24 * hit + jit); B('spine', 0, 0.1 * hit - 0.06 * Math.max(0, a - 0.5)); B('head', 0, 0.14 * hit - 0.12 * Math.max(0, a - 0.5)); B('chest', 1, rub * 0.6); B('hips', 1, -rub * 0.5);
      crouch = 0.1 * hit + 0.03 * k;
      break;
    }
    case 'thrust': {
      if (A.id === 'chili') { // a torch: in both fists, pushed out in front, leaning back against the kick, swept a little from side to side
        const k = outBack(seg(0, 0.14, t), 1.8), b = 0.035 * Math.sin(t * 75), sw = Math.sin(t * 5.2) * seg(0.1, 0.5, t) * 0.12;
        arms(-1.28 * k + b, -0.33, -0.42 + b);
        B('chest', 0, -0.16 * k + b * 0.5); B('spine', 0, -0.05); B('chest', 1, sw); B('head', 1, -sw * 0.7); B('head', 0, 0.1);
        B('thighL', 0, -0.45); B('thighR', 0, 0.3); B('thighL', 2, 0.12); B('thighR', 2, -0.12); B('shinL', 0, 0.55); B('shinR', 0, 0.35); B('footL', 0, -0.1); B('footR', 0, -0.05);
        T.bobK = 0.07 * w;
        break;
      }
      const u = t < 0.08 ? -outCubic(seg(0, 0.08, t)) : t < h ? mix(-1, 1, inCubic(seg(0.08, h, t))) : 1; // -1 pulled back, 1 shoved out
      const out = Math.max(0, u), back = Math.max(0, -u);
      arms(-1.45 + 0.55 * back, -0.16, mix(-1.5, -0.05, out), -0.9 * out);
      B('chest', 0, 0.28 * out - 0.16 * back + jit); B('spine', 0, 0.18 * out); B('head', 0, -0.35 * out);
      B('thighR', 0, -0.75 * out); B('shinR', 0, 0.7 * out); B('thighL', 0, 0.55 * out); B('shinL', 0, 0.2 * out); B('footL', 0, 0.4 * out); // (a lunge)
      T.bobK = 0.1 * out * w;
      break;
    }
    case 'slam': {
      const up = outCubic(seg(0.01, HELD_UP, t)), down = inQuad(seg(0.125, h, t)), rec = sstep(0.42, 0.66, t);
      arms(mix(mix(-0.8, -2.95, up), -0.55, down), -0.2, mix(mix(-1.1, -0.35, up), -0.12, down), 0.5 * down);
      B('chest', 0, mix(-0.24 * up, 0.55, down) + jit); B('spine', 0, mix(-0.1 * up, 0.4, down)); B('head', 0, mix(-0.3 * up, 0.1, down));
      T.bobK = -0.05 * up * (1 - down) * w; B('footL', 0, 0.35 * up * (1 - down)); B('footR', 0, 0.35 * up * (1 - down)); // (up on its toes, then down hard)
      crouch = 0.3 * down * (1 - rec);
      break;
    }
    case 'lift': { // the carrot held up high, shaking harder as it charges, the other arm out in front; then thrown
      const u = outBack(seg(0, 0.28, t), 1.6), c = seg(0.2, LIFT_THROW, t), tr = 0.05 * c * Math.sin(t * 60), th = seg(LIFT_THROW, LIFT_THROW + 0.09, t), f = seg(LIFT_THROW + 0.05, LIFT_THROW + 0.28, t);
      B('upperArmR', 0, mix(mix(-0.4, -2.95, u) + tr, mix(-1.5, -0.4, f), th)); B('upperArmR', 2, mix(0.12, 0.3, th)); B('foreArmR', 0, mix(-0.12, -0.1, th));
      B('upperArmL', 0, mix(-1.5, 0.3, th)); B('upperArmL', 2, mix(-0.2, 0.35, th)); B('foreArmL', 0, -0.35 + tr);
      B('chest', 0, mix(-0.18 * u, 0.3, th)); B('chest', 1, mix(-0.3 * u, 0.7, th) * (1 - f * 0.6)); B('head', 0, mix(-0.35 * u, -0.2, th)); B('head', 1, mix(0.15, -0.5, th) * (1 - f * 0.6));
      crouch = 0.05 * c + 0.06 * th * (1 - f);
      break;
    }
    case 'shake': { // the can driven down between the knees, bucking and spraying; crushed; let go
      const down = inQuad(seg(0, h, t)), b = t > h && t < 0.42 ? Math.sin(t * 85) * 0.05 : 0, open = seg(0.44, 0.6, t);
      arms(mix(-1.5, -0.62, down) + b, mix(-0.42, 0.3, open), mix(-1.1, -0.35, down) + b, 0.3 * down);
      B('chest', 0, 0.4 * down * (1 - open) + b); B('spine', 0, 0.25 * down * (1 - open)); B('head', 0, -0.35 * down); B('hips', 2, b);
      crouch = 0.24 * down * (1 - open);
      break;
    }
  }
  return crouch * w;
}

// ---- (0.98) A Titan's body: throws and utensils, seen from outside.
// Throws: [time, right upper arm x z, forearm, hand, chest turn, spine, left upper arm x z, forearm, the step in]
const E = (t) => [t, -0.14, -0.44, -1.25, 0, 0, 0, 0, 0.12, -0.5, 0];
export const BODY_THROW = {
  over: [[0, -2.5, -0.1, -1, -0.3, -0.25, -0.05, -1, 0.1, -0.5, 0.3], [0.05, -1.75, 0.05, -0.1, 0.3, 0.5, 0.15, -0.3, 0.3, -0.8, 0.9], [0.14, -0.75, 0.4, -0.15, 0.35, 0.8, 0.28, 0.35, 0.35, -1, 1], [0.27, -0.15, 0.45, -0.45, 0.1, 0.5, 0.16, 0.3, 0.2, -0.8, 0.7], E(0.5)],
  side: [[0, -0.9, -1.25, -0.7, 0, -0.6, 0, -0.8, 0.3, -0.6, 0.2], [0.05, -1.35, -0.55, -0.1, 0, 0.3, 0.08, -0.2, 0.5, -0.8, 0.7], [0.13, -1.4, 0.35, -0.15, 0, 0.95, 0.12, 0.3, 0.7, -0.6, 1], [0.28, -0.9, 0.6, -0.7, 0, 0.6, 0.06, 0.2, 0.5, -0.6, 0.6], E(0.52)],
  dart: [[0, -1.7, -0.6, -1.9, 0, -0.35, 0, -1.4, 0.05, -0.2, 0.2], [0.04, -1.7, 0, -0.05, 0.2, 0.45, 0.1, -0.4, 0.3, -0.8, 0.8], [0.13, -1.25, 0.15, -0.05, 0.3, 0.65, 0.2, 0.2, 0.3, -1, 1], [0.28, -0.5, 0.25, -0.4, 0, 0.35, 0.1, 0.2, 0.2, -0.8, 0.5], E(0.5)],
  heave: [[0, -2.7, 0.12, -0.5, 0, 0, -0.15, -2.7, -0.12, -0.5, 0.2], [0.07, -1.9, 0.1, -0.05, 0.3, 0, 0.3, -1.9, -0.1, -0.05, 0.8], [0.17, -1, 0.05, -0.1, 0.4, 0, 0.5, -1, -0.05, -0.1, 1], [0.34, -0.5, 0, -0.5, 0, 0, 0.2, -0.5, 0, -0.5, 0.6], E(0.6)],
  squeeze: [[0, -0.9, 0.1, -1, 0, 0, 0, -0.2, 0.12, -0.6, 0], [0.05, -1.45, 0.15, -0.15, 0.2, 0.25, 0.08, 0.1, 0.2, -0.7, 0.4], [0.14, -1.3, 0.1, -0.35, 0, 0.15, 0.05, 0.05, 0.2, -0.7, 0.3], E(0.36)],
  flick: [[0, 0.5, -0.2, -0.2, 0, -0.3, 0.1, -0.3, 0.2, -0.6, 0.2], [0.07, -0.6, 0, -0.1, -0.3, 0.2, 0.12, 0.1, 0.25, -0.6, 0.7], [0.15, -1.4, 0.1, -0.15, -0.5, 0.35, 0, 0.2, 0.3, -0.6, 0.8], [0.3, -0.8, 0.05, -0.6, 0, 0.15, 0, 0.1, 0.2, -0.6, 0.4], E(0.5)],
};
BODY_THROW.spin = BODY_THROW.over;
// The utensil: [time, left upper arm x z, forearm, chest turn]
const U = (t) => [t, -0.32, 0.18, -1.15, 0];
export const BODY_USE = {
  chop: [[0, -2, 0.1, -1.2, 0.2], [0.05, -1.3, 0, -0.4, -0.15], [0.12, -0.7, -0.1, -0.3, -0.35], U(0.34)],
  swing: [[0, -1.2, 0.95, -0.5, 0.35], [0.06, -1.4, 0.1, -0.15, -0.2], [0.14, -1.3, -0.55, -0.4, -0.6], U(0.38)],
  smack: [[0, -1.3, 1.25, -0.35, 0.75], [0.07, -1.55, 0.3, -0.05, -0.1], [0.14, -1.5, -0.6, -0.1, -0.95], [0.24, -1.2, -0.75, -0.4, -1.05], U(0.4)],
  punch: [[0, -0.6, 0.25, -1.9, 0.3], [0.05, -1.5, -0.1, -0.05, -0.4], [0.14, -1.45, -0.1, -0.15, -0.35], U(0.36)],
  pump: [[0, -0.45, 0.22, -1.2, 0], [0.05, -0.75, 0.1, -1.55, 0], [0.12, -0.4, 0.22, -1.05, 0], U(0.3)],
};
