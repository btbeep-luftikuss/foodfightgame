// Super-move animations (0.90, much reworked in 0.91): your hands (and your Titan's whole body, for everyone
// else) act each super move out, animated the way a cartoon is: a wind-up first (anticipation), a strike that
// speeds up into the hit, a moment frozen on the impact (hit-stop), an overshoot and a settle, the fingers
// opening and closing, the wrists lagging behind the hands (see viewmodel.js), the food squashing and
// wobbling back.
// - Clap (Juice Ball, Berry Spiral, Ice Storm, Sugar Rush): both hands spread wide, fingers splayed, then
//   snap together and smash the food flat between your palms; a flash, a ring of air, juice and bits bursting
//   out, drops on the lens; a grind, and the hands spring apart, juice dripping off them.
// - Thrust (Tomato Dash, Flamethrower): pulled back to the chest, then both palms shove it out hard (held out,
//   bucking, while a chili burns).
// - Slam (Melon Smash, Spike Line, Jump Pad): a dip, heaved up high over your head, slammed down.
// - Lift (Teleport): the carrot thrust up high, shaking more as it charges, the other hand splayed toward it.
// - Shake (Mega Jump): both hands round the can, shaking it faster and harder, then driving it down.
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
const DUR = { clap: 0.74, thrust: 0.56, slam: 0.74, lift: 1.5, shake: 0.62 };
const HIT = { clap: 0.13, thrust: 0.14, slam: 0.3, lift: -1, shake: 0.44 };
const STOP = { clap: 0.075, thrust: 0.05, slam: 0.07, lift: 0, shake: 0.04 };
// when the strike starts (a whoosh as the hands rush in)
export const STRIKE = { clap: 0.065, thrust: 0.08, slam: 0.2, lift: -1, shake: 0.38 };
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

// how flat the food is squeezed, along the palm (1: not at all; over 1: stretched)
export function ultSquash(A) {
  const t = ultTime(A), h = A.hitAt;
  switch (A.kind) {
    case 'clap':
      if (t < h - 0.02) return 1 + 0.06 * seg(0, h, t); // (stretching as the hands close on it)
      if (t < h) return mix(1.06, 0.3, seg(h - 0.02, h, t));
      if (t < 0.3) return 0.32 + 0.05 * Math.sin((t - h) * 55);
      return 1 - 0.68 * wobble(t - 0.3, 34, 9);
    case 'thrust':
      if (t < h) return 1;
      return 1 - 0.34 * wobble(t - h, 28, 9);
    case 'slam':
      if (t < 0.2) return 1 + 0.08 * Math.sin(seg(0.05, 0.2, t) * Math.PI); // (it stretches as it's heaved up)
      if (t < h) return 1;
      return 1 - 0.25 * wobble(t - h, 30, 10);
    case 'shake':
      return t < 0.4 ? 0.9 : 1 - 0.1 * wobble(t - 0.4, 30, 10);
  }
  return 1;
}
// the fingers: [right, left], -1 splayed wide open, 0 the usual grip, 1 a fist
export function fpFingers(A) {
  const t = ultTime(A), h = A.hitAt;
  switch (A.kind) {
    case 'clap': return t < 0.3 ? [mix(-0.2, -1, outCubic(seg(0, 0.07, t))), -1] : [mix(-1, -0.15, seg(0.3, 0.46, t)), mix(-1, -0.4, seg(0.3, 0.46, t))];
    case 'thrust': return t < h ? [mix(0, -1, seg(0, 0.06, t)), -1] : [-1, -1];
    case 'slam': return t < h ? [mix(0, 0.35, seg(0, 0.15, t)), mix(-0.6, 0.2, seg(0, 0.15, t))] : [0.45, 0.3];
    case 'lift': return [0.35, -1 + 0.1 * Math.sin(t * 7)];
    case 'shake': return [0.55, 0.55];
  }
  return [0, 0];
}

// ---- first person: where the hands go, in the camera's space. Each forearm runs back from the hand to a
// point low and behind, off the bottom corners of the view (as your resting arm does), so it always leaves the
// view steeply from below, never crossing it or showing its end.
export const SHOULDER_R = new THREE.Vector3(0.4, -0.85, 0.15), SHOULDER_L = new THREE.Vector3(-0.4, -0.85, 0.15);
const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
// which way each palm faces in each move: [right, left] (in a clap, toward each other)
export const PALMS = {
  clap: [V(-1, 0.05, 0.15), V(1, 0.05, 0.15)],
  shake: [V(-1, 0.1, 0.1), V(1, 0.1, 0.1)],
  thrust: [V(-0.1, 0.15, -1), V(0.1, 0.15, -1)],
  slam: [V(-0.75, 0.6, 0), V(0.75, 0.6, 0)],
  lift: [V(0, 1, 0.15), V(0.7, 0.6, 0.25)],
};
// a frame from a palm normal and the way back up the arm (into m)
export function basisInto(m, n, u) {
  _a.copy(n).normalize(); _b.copy(u).addScaledVector(_a, -u.dot(_a)).normalize(); _c.crossVectors(_a, _b);
  return m.makeBasis(_a, _b, _c);
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

// Where the food's centre (C) and the left palm (L) go at this moment (camera space; r: the food's radius,
// k: how squashed it is), and a little extra turn of both hands (x: tipped about the camera's x; y: rolled
// about its z). The hit-stop holds it all still but for a shudder.
export function fpPlace(A, r, k, C, L) {
  const t = ultTime(A), h = A.hitAt, st = inStop(A);
  let tw = 0, roll = 0;
  switch (A.kind) {
    case 'clap': {
      // the gap between the palms, and where the hands meet (P): spread wide and lifted, then snapped shut
      let g, py, pz = -0.62;
      if (t < 0.065) { const u = outCubic(seg(0, 0.065, t)); g = mix(0.42, 0.7, u); py = mix(-0.24, -0.13, u); tw = -0.2 * u; }
      else if (t < h) { const u = inQuad(seg(0.065, h, t)); g = mix(0.7, 0, u); py = mix(-0.13, -0.21, u); tw = mix(-0.2, 0.1, u); }
      else if (t < 0.3) { const u = t - h; g = 0; py = -0.21 - 0.02 * Math.sin(seg(h, 0.3, t) * Math.PI); tw = 0.1 * wobble(u, 14, 4) + 0.12 * Math.sin(u * 40) * (1 - seg(h, 0.3, t)); roll = 0.05 * Math.sin(u * 33); }
      else { const u = seg(0.3, 0.46, t), u2 = t - 0.3; g = 0.3 * outBack(u, 2.2); py = -0.21 + 0.04 * outBack(u); tw = 0.1 * (1 - u); roll = 0.28 * wobble(u2, 42, 7); } // (0.93: shaking the juice off)
      C.set(0.02 + g / 2, py, pz);
      L.set(0.02 - r * k - g / 2 - 0.008, py - 0.012, pz + 0.012);
      break;
    }
    case 'thrust': {
      let z, y;
      if (t < 0.08) { const u = outCubic(seg(0, 0.08, t)); z = mix(-0.62, -0.56, u); y = mix(-0.27, -0.32, u); tw = 0.15 * u; } // (pulled back to the chest)
      else if (t < h) { const u = inCubic(seg(0.08, h, t)); z = mix(-0.56, -0.92, u); y = mix(-0.32, -0.16, u); tw = mix(0.15, -0.08, u); roll = 0.14 * Math.sin(u * Math.PI); } // (0.93: a twist into the shove)
      else { const u = t - h; z = -0.86 - 0.06 * wobble(u, 22, 8); y = -0.16; tw = -0.08 * wobble(u, 22, 8); }
      C.set(0.02, y, z);
      if (A.id === 'chili' && t > h) { C.x += 0.007 * Math.sin(t * 90); C.y += 0.007 * Math.sin(t * 77); roll = 0.04 * Math.sin(t * 61); } // (it bucks as it burns)
      L.set(C.x - 0.16, C.y - 0.025, C.z + r * 0.9);
      break;
    }
    case 'slam': {
      let y, z;
      if (t < 0.05) { const u = sstep(0, 0.05, t); y = mix(-0.3, -0.37, u); z = -0.66; } // (a dip to lift from)
      else if (t < 0.2) { const u = outBack(seg(0.05, 0.2, t), 1.4); y = mix(-0.37, -0.05, u); z = mix(-0.66, -0.74, u); tw = -0.7 * u; } // (heaved up to eye level: any higher and the forearms cross the view)
      else if (t < h) { const u = inCubic(seg(0.2, h, t)); y = mix(-0.05, -0.52, u); z = mix(-0.74, -0.7, u); tw = mix(-0.7, 0.65, u); }
      else { const u = t - h; y = -0.52 + 0.07 * (1 - wobble(u, 18, 7)); z = -0.7; tw = 0.65 * wobble(u, 18, 6); }
      C.set(0, y, z);
      L.set(C.x - 0.78 * r - 0.01, C.y - 0.62 * r, C.z);
      break;
    }
    case 'lift': {
      const u = outBack(seg(0, 0.28, t), 1.6), tr = 0.003 + 0.012 * Math.min(1, t / A.dur);
      C.set(mix(0.4, 0.12, u) + tr * Math.sin(t * 83), mix(-0.4, 0.06, u) + tr * Math.sin(t * 67), mix(-0.85, -0.66, u));
      roll = 0.04 * Math.sin(t * 5);
      L.set(mix(-0.32, -0.15, u) + 0.02 * Math.min(1, t / A.dur), mix(-0.5, -0.12, u) + 0.015 * Math.sin(t * 9), -0.62);
      break;
    }
    case 'shake': {
      const f = mix(7, 12, seg(0.06, 0.38, t)), amp = mix(0.04, 0.085, seg(0.06, 0.38, t));
      const sh = t > 0.06 && t < 0.38 ? Math.sin((t - 0.06) * Math.PI * 2 * f) : 0, down = inCubic(seg(0.38, h, t));
      C.set(0.02 + 0.01 * sh, -0.2 + amp * sh - 0.42 * down + (t > h ? 0.04 * (1 - wobble(t - h, 18, 8)) : 0), -0.66);
      roll = 0.18 * sh; tw = 0.4 * down;
      L.set(C.x - r * k - 0.01, C.y, C.z);
      break;
    }
  }
  if (st >= 0) { const j = 0.006 * (1 - st); C.x += j * Math.sin(A.t * 190); C.y += j * Math.sin(A.t * 230); L.x -= j * Math.sin(A.t * 210); } // (the impact shudders through)
  return _tw.set(tw, roll);
}
const _tw = new THREE.Vector2();

// ---- third person: the whole body (the pose's targets T, blended in by w); returns how far it crouches (m)
export function tpPose(T, A, w) {
  const t = ultTime(A), h = A.hitAt, B = (bone, i, v) => { T[bone][i] += (v - T[bone][i]) * w; };
  const st = inStop(A), jit = st >= 0 ? 0.06 * (1 - st) * Math.sin(A.t * 200) : 0;
  let crouch = 0;
  const knees = (k) => { B('thighL', 0, -0.55 * k); B('thighR', 0, -0.55 * k); B('shinL', 0, 1.1 * k); B('shinR', 0, 1.1 * k); B('footL', 0, -0.5 * k); B('footR', 0, -0.5 * k); };
  switch (A.kind) {
    case 'clap': {
      // 1: spread wide (wound up), 0: together
      const a = t < 0.065 ? mix(0.5, 1.2, outCubic(seg(0, 0.065, t))) : t < h ? mix(1.2, 0, inQuad(seg(0.065, h, t))) : t < 0.3 ? 0 : 0.6 * outBack(seg(0.3, 0.46, t));
      B('upperArmL', 0, -1.3); B('upperArmL', 2, mix(-0.55, 0.45, Math.min(1, a))); B('upperArmR', 0, -1.3); B('upperArmR', 2, mix(0.55, -0.45, Math.min(1, a)));
      B('foreArmL', 0, mix(-0.45, -1.0, Math.min(1, a))); B('foreArmR', 0, mix(-0.45, -1.0, Math.min(1, a)));
      const hit = t >= h && t < 0.3 ? 1 : 0;
      B('chest', 0, -0.18 * Math.max(0, a - 0.5) + 0.2 * hit + jit); B('spine', 0, 0.08 * hit - 0.05 * Math.max(0, a - 0.5)); B('head', 0, 0.12 * hit - 0.1 * Math.max(0, a - 0.5)); B('hips', 1, 0.08 * Math.sin(t * 40) * hit);
      crouch = 0.1 * hit; knees(0.25 * hit);
      break;
    }
    case 'thrust': {
      const u = t < 0.08 ? -outCubic(seg(0, 0.08, t)) : t < h ? mix(-1, 1, inCubic(seg(0.08, h, t))) : 1; // -1 pulled back, 1 shoved out
      const out = Math.max(0, u), back = Math.max(0, -u);
      B('upperArmL', 0, -1.45 + 0.4 * back); B('upperArmL', 2, -0.12); B('upperArmR', 0, -1.45 + 0.4 * back); B('upperArmR', 2, 0.12);
      B('foreArmL', 0, mix(-1.4, -0.06, out)); B('foreArmR', 0, mix(-1.4, -0.06, out));
      B('chest', 0, 0.25 * out - 0.12 * back + jit); B('spine', 0, 0.15 * out);
      B('thighR', 0, -0.65 * out); B('shinR', 0, 0.55 * out); B('thighL', 0, 0.35 * out); B('shinL', 0, 0.2 * out); // (a lunge)
      crouch = 0.12 * out;
      break;
    }
    case 'slam': {
      const up = t < 0.05 ? -sstep(0, 0.05, t) : outCubic(seg(0.05, 0.2, t)), down = t < 0.2 ? 0 : inCubic(seg(0.2, h, t));
      const arm = mix(mix(-0.6, -2.95, Math.max(0, up)), -0.7, down);
      B('upperArmL', 0, arm); B('upperArmL', 2, -0.18); B('upperArmR', 0, arm); B('upperArmR', 2, 0.18);
      B('foreArmL', 0, mix(-0.5, -0.2, down)); B('foreArmR', 0, mix(-0.5, -0.2, down));
      B('chest', 0, mix(-0.2 * Math.max(0, up), 0.45, down) + jit); B('spine', 0, 0.25 * down); B('head', 0, -0.25 * Math.max(0, up) * (1 - down) + 0.15 * down);
      crouch = 0.08 * Math.max(0, -up) - 0.05 * Math.max(0, up) * (1 - down) + 0.28 * down; // (a dip, up on its toes, then down hard)
      knees(0.15 * Math.max(0, -up) + 0.6 * down);
      break;
    }
    case 'lift': {
      const u = outBack(seg(0, 0.28, t), 1.6), tr = 0.04 * Math.min(1, t / A.dur) * Math.sin(t * 60);
      B('upperArmR', 0, mix(-0.4, -2.9, u) + tr); B('upperArmR', 2, 0.1); B('foreArmR', 0, -0.12);
      B('upperArmL', 0, -1.55); B('upperArmL', 2, -0.35); B('foreArmL', 0, -0.45 + tr);
      B('chest', 0, -0.14 * u); B('head', 0, -0.3 * u);
      break;
    }
    case 'shake': {
      const f = mix(7, 12, seg(0.06, 0.38, t)), sh = t > 0.06 && t < 0.38 ? Math.sin((t - 0.06) * Math.PI * 2 * f) : 0, down = inCubic(seg(0.38, h, t));
      B('upperArmL', 0, -1.1 + 0.28 * sh + 0.7 * down); B('upperArmL', 2, -0.35); B('upperArmR', 0, -1.1 + 0.28 * sh + 0.7 * down); B('upperArmR', 2, 0.35);
      B('foreArmL', 0, -1.1 + 0.25 * sh); B('foreArmR', 0, -1.1 + 0.25 * sh);
      B('hips', 2, 0.05 * sh); B('chest', 1, 0.12 * sh); B('chest', 0, 0.2 * down); B('head', 2, -0.05 * sh);
      crouch = 0.06 + 0.2 * down; knees(0.25 + 0.4 * down);
      break;
    }
  }
  return crouch * w;
}
