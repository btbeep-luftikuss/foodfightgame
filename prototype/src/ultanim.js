// Super-move animations (0.90): your hands (and your Titan's arms, for everyone else) act each super move out.
// - Clap (Juice Ball, Berry Spiral, Ice Storm, Sugar Rush): the other hand swoops in and claps the food flat
//   between your palms, juice and bits bursting out between them, a wet smack; a grind, and the hands spring
//   apart, the food wobbling back into shape.
// - Thrust (Tomato Dash, Flamethrower): both palms shove it forward hard (and hold it there while it burns).
// - Slam (Melon Smash, Spike Line, Jump Pad): both hands heave it up over your head and slam it down.
// - Lift (Teleport): the carrot held up high, trembling more as it charges, the other hand reaching to it.
// - Shake (Mega Jump): both hands shake the can like mad, then drive it down as you take off.
// Online, everyone sees the move (one small 'aa' message: which food).
import * as THREE from 'three';
import { PALETTE } from './fx.js';

export const ULT_ANIM = {
  grapes: 'clap', blueberry: 'clap', ice: 'clap', cookie: 'clap',
  tomato: 'thrust', chili: 'thrust',
  watermelon: 'slam', pineapple: 'slam', jelly: 'slam',
  carrot: 'lift', soda: 'shake',
};
const DUR = { clap: 0.62, thrust: 0.5, slam: 0.64, lift: 1.5, shake: 0.6 };
const HIT = { clap: 0.12, thrust: 0.12, slam: 0.27, lift: -1, shake: 0.42 }; // the moment of the smack (s)
// what bursts out where it's smashed: the burst (fx.burst), and the colours of the juice
export const ULT_BURST = {
  grapes: ['grape', PALETTE.juice], blueberry: ['berry', PALETTE.berry], ice: ['ice', PALETTE.ice], cookie: ['crumb', PALETTE.crumb],
  tomato: ['tomato', PALETTE.tomato], chili: ['fire', PALETTE.fire], watermelon: ['melon', PALETTE.melon.slice(0, 2)],
  pineapple: ['pine', PALETTE.pine], jelly: ['jelly', PALETTE.jelly], soda: ['soda', PALETTE.soda],
};

export function newUltAnim(id) {
  const kind = ULT_ANIM[id];
  return kind ? { kind, id, t: 0, dur: id === 'chili' ? 1.8 : DUR[kind], hitAt: HIT[kind], hit: false, fpHit: false } : null;
}

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
// how far the ult pose has taken over (in, then out at the end)
export const ultWeight = (A) => sstep(0, A.kind === 'clap' || A.kind === 'thrust' ? 0.06 : 0.12, A.t) * (1 - sstep(A.dur - (A.kind === 'clap' ? 0.2 : 0.18), A.dur, A.t));
// how flat the food is squeezed, along the palm (1: not at all)
export function ultSquash(A) {
  const t = A.t;
  if (A.kind === 'clap') {
    if (t < A.hitAt) return 1;
    if (t < A.hitAt + 0.03) return mix(1, 0.36, (t - A.hitAt) / 0.03);
    if (t < 0.28) return 0.36 + 0.04 * Math.sin(t * 60);
    const u = t - 0.28; return 1 - 0.64 * Math.exp(-u * 13) * Math.cos(u * 38); // springing back, a wobble
  }
  if (A.kind === 'thrust' && t >= A.hitAt) { const u = t - A.hitAt; return 1 - 0.3 * Math.exp(-u * 10) * Math.cos(u * 30); }
  if (A.kind === 'shake' && t < 0.4) return 0.93;
  return 1;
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

// Where the food's centre (C) and the left palm (L) go at this moment (camera space; r: the food's radius),
// and a little extra turn of both (twist, about the camera's x, and roll, about its z).
export function fpPlace(A, r, k, C, L) {
  const t = A.t;
  let twist = 0, roll = 0;
  switch (A.kind) {
    case 'clap': {
      const P = _p.set(0.02, -0.2, -0.62);
      let g; // the gap between the hands
      if (t < A.hitAt) { const u = t / A.hitAt; g = 0.62 * (1 - u * u); } // (speeding up into the smack)
      else if (t < 0.28) { g = 0; twist = 0.16 * Math.sin((t - A.hitAt) * 38); P.y += 0.012 * Math.sin(t * 70); } // (grinding it)
      else { const u = Math.min(1, (t - 0.28) / 0.14); g = 0.22 * (1 - (1 - u) * (1 - u)); }
      C.set(P.x + g / 2, P.y, P.z);
      L.set(P.x - r * k - g / 2 - 0.01, P.y - 0.01, P.z + 0.01);
      break;
    }
    case 'thrust': {
      const u = t < A.hitAt ? (t / A.hitAt) ** 2 : 1, back = sstep(0, 0.05, t) * (1 - u);
      C.set(mix(0.05, 0.0, u), mix(-0.25, -0.17, u), mix(-0.6, -0.85, u) + 0.08 * back);
      if (A.id === 'chili' && t > A.hitAt) { C.x += 0.006 * Math.sin(t * 90); C.y += 0.006 * Math.sin(t * 77); } // (it bucks as it burns)
      L.set(C.x - 0.17, C.y - 0.02, C.z + r * 0.9);
      break;
    }
    case 'slam': {
      const up = sstep(0, 0.2, t), down = t < 0.2 ? 0 : Math.min(1, ((t - 0.2) / (A.hitAt - 0.2)) ** 2);
      C.set(0, mix(mix(-0.3, 0.06, up), -0.5, down), mix(mix(-0.65, -0.75, up), -0.7, down)); // (heaved up high, then down hard)
      twist = -0.5 * up * (1 - down) + 0.6 * down; // (tipped back over your head, then forward with the slam)
      L.set(C.x - 0.78 * r - 0.01, C.y - 0.62 * r, C.z);
      break;
    }
    case 'lift': {
      const u = sstep(0, 0.25, t), tr = 0.004 + 0.01 * Math.min(1, t / A.dur);
      C.set(mix(0.4, 0.12, u) + tr * Math.sin(t * 83), mix(-0.4, 0.06, u) + tr * Math.sin(t * 67), mix(-0.85, -0.66, u));
      L.set(-0.17, -0.16 + 0.02 * Math.sin(t * 9), -0.62);
      break;
    }
    case 'shake': {
      const sh = t > 0.06 && t < 0.38 ? Math.sin((t - 0.06) * Math.PI * 2 * 9) : 0, down = sstep(0.38, A.hitAt, t);
      C.set(0.02, -0.2 + 0.07 * sh - 0.4 * down, -0.66);
      roll = 0.15 * sh;
      L.set(C.x - r * k - 0.01, C.y, C.z);
      break;
    }
  }
  return _tw.set(twist, roll);
}
const _p = new THREE.Vector3(), _tw = new THREE.Vector2();

// ---- third person: the arms (the pose's targets T, blended in by w)
export function tpPose(T, A, w) {
  const t = A.t, B = (bone, i, v) => { T[bone][i] += (v - T[bone][i]) * w; };
  switch (A.kind) {
    case 'clap': {
      const a = t < A.hitAt ? 1 - (t / A.hitAt) ** 2 : t < 0.28 ? 0 : sstep(0.28, 0.42, t) * 0.5; // 1: apart, 0: together
      B('upperArmL', 0, -1.3); B('upperArmL', 2, mix(-0.55, 0.45, a)); B('upperArmR', 0, -1.3); B('upperArmR', 2, mix(0.55, -0.45, a));
      B('foreArmL', 0, mix(-0.45, -1.0, a)); B('foreArmR', 0, mix(-0.45, -1.0, a));
      B('chest', 0, 0.12 * (1 - a));
      break;
    }
    case 'thrust': {
      const u = t < A.hitAt ? (t / A.hitAt) ** 2 : 1;
      B('upperArmL', 0, -1.45); B('upperArmL', 2, -0.12); B('upperArmR', 0, -1.45); B('upperArmR', 2, 0.12);
      B('foreArmL', 0, mix(-1.2, -0.08, u)); B('foreArmR', 0, mix(-1.2, -0.08, u));
      B('chest', 0, 0.18 * u); B('spine', 0, 0.1 * u);
      break;
    }
    case 'slam': {
      const up = sstep(0, 0.2, t), down = t < 0.2 ? 0 : Math.min(1, ((t - 0.2) / (A.hitAt - 0.2)) ** 2);
      const arm = mix(mix(-0.5, -2.9, up), -0.75, down);
      B('upperArmL', 0, arm); B('upperArmL', 2, -0.18); B('upperArmR', 0, arm); B('upperArmR', 2, 0.18);
      B('foreArmL', 0, mix(-0.5, -0.25, down)); B('foreArmR', 0, mix(-0.5, -0.25, down));
      B('chest', 0, mix(-0.15 * up, 0.35, down)); B('spine', 0, 0.2 * down);
      break;
    }
    case 'lift': {
      const tr = 0.03 * Math.min(1, t / A.dur) * Math.sin(t * 60);
      B('upperArmR', 0, -2.85 + tr); B('upperArmR', 2, 0.1); B('foreArmR', 0, -0.15);
      B('upperArmL', 0, -1.6); B('upperArmL', 2, -0.3); B('foreArmL', 0, -0.5 + tr);
      B('head', 0, -0.25);
      break;
    }
    case 'shake': {
      const sh = t < 0.38 ? Math.sin(t * Math.PI * 2 * 9) : 0, down = sstep(0.38, A.hitAt, t);
      B('upperArmL', 0, -1.1 + 0.25 * sh + 0.6 * down); B('upperArmL', 2, -0.35); B('upperArmR', 0, -1.1 + 0.25 * sh + 0.6 * down); B('upperArmR', 2, 0.35);
      B('foreArmL', 0, -1.1 + 0.2 * sh); B('foreArmR', 0, -1.1 + 0.2 * sh);
      break;
    }
  }
}
