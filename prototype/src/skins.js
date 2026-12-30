// Skins (0.10; made anew in 1.3): outfits with rarity tiers. All original designs; nobody carries a weapon, only
// clothes, hats, hoods, capes and things on their backs.
//
// A skin has three parts:
//  - colours for the body's palette (shirt, sleeves, gloves, trousers, boots, belt, shoes: human.js);
//  - cloth(p, q): what's painted on the clothes (cloth.js), q: this Titan's own colours;
//  - build(K): the pieces modelled on top (wardrobe.js), and their head (heads.js): one mesh that bends with the body,
//    one draw call.
// mats: the pieces' colours: name: [colour, roughness, metalness, glow]. In them M(...) places a piece on the body
// (feet at y 0, facing +z, chest front z 0.13, back -0.11), H(...) from the middle of the head.
import * as THREE from 'three';
import { BI as K_B } from './human.js';
import { clothFor, dark, light, mixHex } from './cloth.js';
import { Kit, M, H, V, hv, sstep, lerp, TAU, HALF, starShape, heartShape, shapeOf } from './wardrobe.js';
import { GLASS, around, fade, cuffs, gloveCuffs, beltBuckle, pouch, bow, dangle, scarfNeck, spark, sprinkle, S35, belly, openCoat, sash, torsoPt, legPt, legBone, skirtBones, leafy, lasso } from './trims.js';
import { HEADS } from './heads.js';
import { table } from './core.js';

export const RARITY = {
  common: { name: 'Common', color: '#9aa3ad' },
  uncommon: { name: 'Uncommon', color: '#5fce3e' },
  rare: { name: 'Rare', color: '#3fa9ff' },
  epic: { name: 'Epic', color: '#b760ff' },
  legendary: { name: 'Legendary', color: '#ff9b2e' },
  mythic: { name: 'Mythic', color: '#ff4fd8' }, // (0.76) the rarest drop in a box
};

const { cos, sin, abs, PI } = Math;

export const SKINS = [
  {
    id: 'chef', name: 'Head Chef', rarity: 'common', sleeves: 'short', gloves: '#fffdf8', desc: 'A ripe tomato in a big puffy hat, an apron and a neckerchief, in your own colour.',
    mats: { white: ['#fffdf8', 0.85], red: ['#e0352b', 0.7], wood: ['#c08a4e', 0.6] },
    cloth: (p, q) => {
      p.torso((g) => {
        p.poly(g, [[-0.085, 1.4], [0.085, 1.4], [0.1, 1.33], [0.19, 1.2], [0.2, 0.995], [-0.2, 0.995], [-0.19, 1.2], [-0.1, 1.33]], S35);
        p.poly(g, [[-0.08, 1.395], [0.08, 1.395], [0.093, 1.33], [0.18, 1.2], [0.19, 0.99], [-0.19, 0.99], [-0.18, 1.2], [-0.093, 1.33]], '#fffdf8');
        for (const s of [1, -1]) { p.line(g, [[0.075 * s, 1.385], [0.1 * s, 1.49]], '#fffdf8', 0.02); p.stitch(g, [[0.07 * s, 1.385], [0.084 * s, 1.325], [0.168 * s, 1.195], [0.178 * s, 1.0]], mixHex(q.shirt, '#ffffff', 0.2), 0.004); }
        p.line(g, [[-0.07, 1.384], [0.07, 1.384]], mixHex(q.shirt, '#ffffff', 0.2), 0.004);
        p.dot(g, 0, 1.24, 0.043, q.shirt); p.line(g, [[-0.016, 1.262], [-0.016, 1.215]], '#fffdf8', 0.007); p.line(g, [[0.016, 1.245], [0.016, 1.215]], '#fffdf8', 0.007); p.dot(g, 0.016, 1.254, 0.0095, '#fffdf8', 0.0125); for (const x of [-0.024, -0.016, -0.008]) p.line(g, [[x, 1.268], [x, 1.25]], '#fffdf8', 0.0035);
      });
      p.back((g) => { p.line(g, [[-0.09, 1.49], [0.06, 1.25], [0.2, 1.01]], '#fffdf8', 0.018); p.line(g, [[0.09, 1.49], [-0.06, 1.25], [-0.2, 1.01]], '#fffdf8', 0.018); });
    },
    build: (K) => {
      K.skirt({ c: 'white', sh: fade(0.66, 0.98, 0.86, 1.03) }, { y0: 1.0, y1: 0.66, a0: -1.25, a1: 1.25, r0: [0.186, 0.136], r1: [0.25, 0.225], folds: 3, amp: 0.008, stiff: 0.85 });
      K.block(M(0.02, 0.86, 0.194, -0.24), 0.12, 0.075, 0.012, { c: 'white', b: [['hips', 0.7], ['thighL', 0.15], ['thighR', 0.15]], sh: 0.95 }, null, 0.25);
      K.tube([[0.045, 0.87, 0.198], [0.05, 0.93, 0.19], [0.06, 0.965, 0.182]], 0.007, 'wood', 'hips'); K.ball(M(0.066, 0.985, 0.18, -0.1, 0, -0.25), [0.019, 0.027, 0.008], 'wood', 'hips');
      bow(K, M(0, 0.99, -0.128, 0, PI, 0), 0.055, 'white', null, 'hips'); for (const s of [1, -1]) dangle(K, 0.018 * s, 0.98, -0.128, 0.16, 0.028, 'white', 'tail', { tilt: 0.14 * s, sway: 0.01 });
      scarfNeck(K, 'red', 'red');
      K.both((s) => K.sleeve(s, { s0: 0.105, s1: 0.155, off: 0.02, n: 3 }, 'white'));
    },
  },
  {
    id: 'ninja', name: 'Nori Ninja', rarity: 'rare', desc: 'A rice ball in a nori mask, a red headband with long tails, a wrapped belt and crossed chopsticks.',
    color: '#34344a', belly: '#26263a', sleeves: 'long', gloves: '#1b1b28', boots: '#1f1f2e', soles: '#3a3a52', laces: '#1b1b28', belt: '#e0302a', buckle: '#e0302a', accent: '#1b1b28', collar: '#1b1b28',
    mats: { red: ['#f0342c', 0.7], cloth: ['#2c2c40', 0.85], wrap: ['#1d1d2b', 0.85], steel: ['#cfd6de', 0.3, 0.75], wood: ['#d9a45c', 0.55], band: ['#e9dcc0', 0.85] },
    cloth: (p, q) => {
      p.torso((g) => {
        p.poly(g, [[-0.075, 1.51], [0.075, 1.51], [0.0, 1.3]], '#1b1b28'); p.grid(g, -0.07, 0.07, 1.32, 1.5, 0.012, '#55556f', 0.003, true); p.poly(g, [[-0.08, 1.51], [-0.24, 1.51], [-0.24, 0.99], [0.13, 0.99], [0.075, 1.18]], q.shirt); p.poly(g, [[0.08, 1.51], [0.24, 1.51], [0.24, 0.99], [-0.13, 0.99], [-0.11, 1.12]], q.shirt);
        const lap = (pts) => { p.line(g, pts.map(([x, y]) => [x + 0.004, y - 0.006]), S35, 0.046); p.line(g, pts, '#e0302a', 0.04); p.line(g, pts, '#1b1b28', 0.028); }; lap([[-0.08, 1.52], [0.0, 1.3], [0.05, 1.17]]); p.poly(g, [[0.1, 1.52], [0.25, 1.52], [0.25, 0.99], [-0.12, 0.99], [-0.115, 1.1], [0.02, 1.32]], q.shirt); lap([[0.08, 1.52], [0.0, 1.3], [-0.12, 1.06], [-0.15, 0.98]]);
      });
      p.arm((g) => { p.rect(g, -0.3, 0.3, 0.6, 0.23, '#e9dcc0'); for (let i = -1; i < 7; i++) { p.line(g, [[-0.24, 0.31 + i * 0.036], [0.24, 0.345 + i * 0.036]], '#b9a888', 0.005); } });
      p.leg((g) => { p.rect(g, -0.3, 0.47, 0.6, 0.33, '#e9dcc0'); for (let i = -1; i < 10; i++) p.line(g, [[-0.28, 0.48 + i * 0.038], [0.28, 0.515 + i * 0.038]], '#b9a888', 0.005); });
    },
    build: (K) => {
      K.vest({ s0: 0.955, s1: 1.035, off: 0.018, n: 4 }, { c: 'red', sh: fade(0.95, 1.03, 0.82, 1.04) }); K.ball(M(0.07, 0.99, 0.13), [0.03, 0.026, 0.02], 'red', 'hips', { e: 0.75 });
      for (const [x, l, t] of [[0.06, 0.24, -0.08], [0.09, 0.19, 0.12]]) K.sheet(5, 2, (u, v, p) => p.set(x + (v - 0.5) * 0.045 + t * u * 0.4, 0.985 - u * l, 0.135 + 0.02 * u + 0.012 * sin(u * 5)), { c: 'red', b: (q) => [[K_B.hips, 1 - 0.7 * sstep(0.95, 0.75, q.y)], [K_B.thighL, 0.7 * sstep(0.95, 0.75, q.y)]] }, null, { th: 0.009 });
      for (const s of [1, -1]) { const m = M(0, 1.26, -0.15 - 0.012 * s, 0.04, 0, 0.62 * s); K.lathe([[0, -0.33], [0.007, -0.325], [0.012, 0.1], [0.015, 0.3], [0, 0.306]], m, 'wood', 'chest', { n: 8 }); for (const y of [0.19, 0.22, 0.25]) K.lathe([[0.0142, y], [0.0168, y + 0.004], [0.0168, y + 0.012], [0.0142, y + 0.016]], m, 'red', 'chest', { n: 8 }); }
      K.both((s) => K.sleeve(s, { s0: -0.02, s1: 0.1, a0: 0.1, a1: PI - 0.1, off: 0.02, n: 4 }, 'wrap'));
    },
  },
  {
    id: 'astro', name: 'Space Sprout', rarity: 'epic', desc: 'A leafy sprout in a bubble helmet, a puffy flight suit and an oxygen pack.',
    color: '#f3f5fa', belly: '#e6eaf2', sleeves: 'long', gloves: '#ff7a1a', accent: '#ff7a1a', collar: '#c9ced6', boots: '#eef1f6', soles: '#ff7a1a', laces: '#8a93a0', belt: '#5a6474', buckle: '#ff7a1a', socks: '#eef1f6',
    mats: { white: ['#f6f8fc', 0.6], orange: ['#ff7a1a', 0.5], steel: ['#aeb8c6', 0.35, 0.5], dark: ['#3a4254', 0.6], glow: ['#7df9ff', 0.4, 0, '#28b8d8'], red: ['#ff4a4a', 0.4, 0, '#a01010'], green: ['#6adf5a', 0.6], gold: ['#ffd447', 0.4, 0, '#805a00'] },
    cloth: (p, q) => {
      p.torso((g) => { for (const y of [1.08, 1.17, 1.44]) { p.line(g, [[-0.6, y], [0.6, y]], 'rgba(70,84,110,0.35)', 0.006); p.line(g, [[-0.6, y + 0.006], [0.6, y + 0.006]], 'rgba(255,255,255,0.8)', 0.004); } for (const s of [1, -1]) p.line(g, [[0.15 * s, 1.5], [0.165 * s, 1.0]], '#ff7a1a', 0.016); p.star(g, -0.105, 1.4, 0.022, '#ff7a1a'); p.dot(g, 0.108, 1.4, 0.022, '#3fa04a'); p.line(g, [[0.108, 1.385], [0.108, 1.405]], '#fff', 0.004); });
      p.arm((g) => { for (const s of [0.15, 0.2, 0.36, 0.42]) { p.line(g, [[-0.3, s], [0.3, s]], 'rgba(70,84,110,0.35)', 0.006); } p.rect(g, -0.3, 0.09, 0.6, 0.026, '#ff7a1a'); });
      p.leg((g) => { for (const s of [0.1, 0.32, 0.36, 0.49, 0.53]) p.line(g, [[-0.3, s], [0.3, s]], 'rgba(70,84,110,0.35)', 0.006); p.rect(g, 0.105, -0.1, 0.02, 0.55, '#ff7a1a'); p.rect(g, -0.3, 0.45, 0.6, 0.03, '#ff7a1a'); });
    },
    build: (K) => {
      K.clear('head', new THREE.SphereGeometry(0.256, 32, 22).applyMatrix4(H(0, 0.012, 0.0)), GLASS());
      K.lathe([[0.17, 0], [0.196, 0.006], [0.2, 0.03], [0.186, 0.045], [0.168, 0.045]], M(0, 1.5, -0.002, 0, 0, 0, 0.95, 1, 0.86), 'steel', 'chest', { crisp: true }); K.ring(M(0, 1.505, -0.002, HALF, 0, 0, 0.95, 0.86, 1), 0.195, 0.017, 'orange', 'chest');
      // the control box, the pack with two bottles, the hoses
      K.block(M(0, 1.265, 0.142, -0.03), 0.17, 0.115, 0.05, 'white', 'chest', 0.25); K.block(M(-0.032, 1.283, 0.168, -0.03), 0.075, 0.042, 0.01, 'glow', 'chest', 0.2); [['red', 0.03], ['gold', 0.06]].forEach(([c, x]) => K.ball(M(x, 1.284, 0.168), [0.011, 0.011, 0.008], c, 'chest')); for (const x of [-0.055, -0.02, 0.015, 0.05]) K.block(M(x, 1.235, 0.167, -0.03), 0.022, 0.018, 0.012, x < 0 ? 'orange' : 'dark', 'chest', 0.3);
      K.block(M(0, 1.255, -0.185), 0.3, 0.36, 0.13, { c: 'white', sh: fade(1.05, 1.4, 0.85, 1.04) }, 'chest', 0.3); K.both((s) => { K.lathe([[0, -0.15], [0.03, -0.14], [0.05, -0.115], [0.05, 0.115], [0.03, 0.14], [0, 0.15]], M(0.08 * s, 1.265, -0.265), { c: 'orange', sh: fade(1.1, 1.4, 0.85, 1.05) }, 'chest'); K.lathe([[0.052, -0.02], [0.054, -0.016], [0.054, 0.016], [0.052, 0.02]], M(0.08 * s, 1.31, -0.265), 'steel', 'chest'); K.cyl(M(0.08 * s, 1.41, -0.265), 0.016, 0.016, 0.03, 'steel', 'chest'); K.tube([[0.12 * s, 1.36, -0.2], [0.2 * s, 1.44, -0.14], [0.17 * s, 1.5, -0.02], [0.12 * s, 1.36, 0.13], [0.07 * s, 1.3, 0.155]], 0.012, 'dark', 'chest'); K.cyl(M(0.09 * s, 1.03, -0.19), 0.036, 0.028, 0.05, 'dark', 'chest'); });
      gloveCuffs(K, 'white', { s0: 0.455, s1: 0.545, off: 0.02, flare: 0.006 }); cuffs(K, 'white', { s: 0.6, w: 0.07, off: 0.022, flare: 0.004 }); K.both((s) => { K.sleeve(s, { s0: 0.0, s1: 0.085, off: (t) => 0.016 + 0.016 * sin(PI * t), n: 5 }, 'white'); K.leg(s, { s0: 0.36, s1: 0.45, a0: -1.0, a1: 1.0, off: 0.022, n: 4 }, 'orange'); });
      // the sprout: a little pot of green on top of the glass
      K.cyl(H(0, 0.245, 0), 0.03, 0.038, 0.03, 'orange', 'head'); K.tube([hv(0, 0.27, 0), hv(0.004, 0.31, 0.004), hv(-0.004, 0.345, 0)], 0.007, 'green', 'head'); K.leaf(H(-0.004, 0.335, 0, 0.2, 0.4, -1.0), 0.09, 0.052, 'green', 'head', { curl: 1.0 }); K.leaf(H(-0.004, 0.335, 0, 0.2, -0.4, 1.0), 0.075, 0.046, 'green', 'head', { curl: 1.0 });
      K.tube([hv(0.17, 0.17, -0.09), hv(0.185, 0.25, -0.1), hv(0.19, 0.31, -0.1)], 0.0045, 'steel', 'head'); K.ball(H(0.191, 0.32, -0.1), 0.014, 'red', 'head'); K.both((s) => K.cyl(H(0.242 * s, 0.0, 0, 0, 0, -HALF * s), 0.038, 0.03, 0.03, 'orange', 'head'));
    },
  },
  {
    id: 'knight', name: 'Sir Crumb', rarity: 'epic', desc: 'A steel helm with eyes that burn, shining armour, a tall red plume and a round back shield.',
    color: '#a2acb9', belly: '#6f7987', sleeves: 'long', gloves: '#8b95a3', boots: '#c4cdd8', belt: '#6b3a1e', buckle: '#f0c040', accent: '#5d6672', collar: '#5d6672', soles: '#4a525e', laces: '#8b95a1',
    rm: { shirt: [0.5, 0.3], midArm: [0.5, 0.3], forearm: [0.5, 0.3], pants: [0.6, 0.25], hands: [0.35, 0.5], lowerLeg: [0.3, 0.5], shoes: [0.3, 0.5] },
    mats: { steel: ['#e4ebf4', 0.26, 0.5], edge: ['#b4bfcd', 0.3, 0.55], red: ['#dc2a30', 0.7], plume: ['#ff3a3a', 0.8], gold: ['#ffcf4a', 0.28, 0.75], wood: ['#8a5630', 0.7], cream: ['#fff1d6', 0.8] },
    cloth: (p, q) => {
      const mail = (g, x0, x1, y0, y1, s = 0.0145) => { let r = 0; for (let y = y0; y < y1; y += s * 0.75, r++) for (let x = x0 + (r % 2) * s * 0.5; x < x1; x += s) p.ring(g, x, y, s * 0.42, r % 2 ? 'rgba(20,24,40,0.42)' : 'rgba(255,255,255,0.34)', s * 0.2); };
      p.torso((g) => mail(g, -0.52, 0.52, 1.0, 1.5)); p.arm((g) => mail(g, -0.22, 0.22, -0.05, 0.53)); p.leg((g) => { mail(g, -0.26, 0.26, -0.07, 0.45); p.line(g, [[0, 0.5], [0, 0.78]], 'rgba(255,255,255,0.6)', 0.006); p.line(g, [[0.006, 0.5], [0.006, 0.78]], S35, 0.004); });
    },
    build: (K) => {
      // the helmet: a dome with a brow, a nose guard, cheeks and a ridge
      // breastplate, shoulders in three plates, elbows, knees, a skirt of plates, a tabard
      K.vest({ s0: 1.13, s1: 1.475, off: (t, a) => 0.02 + 0.016 * sin(PI * t) * Math.max(0, cos(a)), n: 9 }, { c: 'steel', sh: fade(1.1, 1.45, 0.84, 1.06) }); K.tube([[0, 1.46, 0.128], [0, 1.36, 0.166], [0, 1.25, 0.166], [0, 1.14, 0.142]], 0.009, 'edge', 'chest'); K.vest({ s0: 1.108, s1: 1.15, off: 0.03, n: 3 }, 'edge');
      K.both((s) => { for (const [s0, s1, o] of [[-0.052, 0.045, 0.044], [0.02, 0.085, 0.034], [0.065, 0.12, 0.026]]) K.sleeve(s, { s0, s1, a0: -0.55, a1: PI + 0.55, off: (t) => o * (0.6 + 0.4 * t), n: 4, th: 0.02 }, { c: s0 < 0 ? 'steel' : 'edge' }); K.ball(new THREE.Matrix4().setPosition(V(0.268 * s, 1.41, 0.0)), 0.012, 'gold', s > 0 ? 'upperArmL' : 'upperArmR'); K.sleeve(s, { s0: 0.255, s1: 0.325, a0: 0.5, a1: PI + 0.6, off: (t) => 0.01 + 0.026 * sin(PI * t), n: 4 }, 'steel'); K.sleeve(s, { s0: 0.4, s1: 0.545, off: (t) => 0.014 + 0.018 * (1 - t), n: 4 }, 'steel'); K.leg(s, { s0: 0.37, s1: 0.48, a0: -1.2, a1: 1.2, off: (t) => 0.016 + 0.022 * sin(PI * t), n: 5 }, 'steel'); K.leg(s, { s0: 0.06, s1: 0.34, a0: -1.25, a1: 1.5, off: 0.016, n: 5 }, { c: 'steel', sh: 0.94 }); });
      K.skirt({ c: 'edge', sh: fade(0.8, 0.98, 0.84, 1.05) }, { y0: 1.02, y1: 0.86, r0: [0.18, 0.13], r1: [0.23, 0.18], folds: 9, amp: 0.012, sharp: 0.6 });
      K.sheet(9, 6, (u, v, p) => { const s = (v - 0.5) * 2, y = 1.125 - u * 0.44; return p.set(s * (0.07 + 0.028 * u), y - (u > 0.9 ? 0.05 * (1 - abs(s)) : 0), 0.178 - 0.012 * s * s + 0.085 * sstep(1.0, 0.7, y)); }, { c: 'red', b: (q) => { const k = 0.62 * sstep(0.97, 0.7, q.y), c = 0.4 * sstep(1.02, 1.13, q.y); return [[K_B.chest, c], [K_B.hips, (1 - k) * (1 - c)], [K_B.thighL, k * 0.5], [K_B.thighR, k * 0.5]]; } }, null, { th: 0.01, cols: [[0.9, 'red'], [1, 'gold']] });
      K.vest({ s0: 0.955, s1: 1.005, off: 0.046, n: 3 }, 'wood'); beltBuckle(K, 'gold', 'wood', { r: 0.036, z: 0.062 }); K.plate(shapeOf([[-0.03, -0.03], [0.03, -0.03], [0.036, 0.004], [0.022, 0.014], [0, 0.026], [-0.022, 0.014], [-0.036, 0.004]]), 0.012, M(0, 0.86, 0.216, -0.2), 'gold', 'hips', 0.004);
      // the back shield: planked, rimmed, a golden loaf-cross on it
      const S = M(0, 1.27, -0.175, 0.05, PI, 0); K.lathe([[0, 0.035], [0.1, 0.028], [0.175, 0.008], [0.18, 0], [0, 0]], S.clone().multiply(M(0, 0, 0, HALF)), { c: 'red' }, 'chest'); K.ring(S.clone().multiply(M(0, 0, 0.01)), 0.18, 0.014, 'edge', 'chest'); for (const r of [0, HALF]) K.block(S.clone().multiply(M(0, 0, 0.022, 0, 0, r)), 0.3, 0.036, 0.016, 'gold', 'chest', 0.3); K.ball(S.clone().multiply(M(0, 0, 0.034)), [0.046, 0.046, 0.022], 'steel', 'chest');
    },
  },
  {
    id: 'pirate', name: 'Captain Pickle', rarity: 'rare', desc: 'A knobbly pickle with an eyepatch, a gold tooth, a tricorn, a long coat and a parrot pal.',
    color: '#24406e', belly: '#4a3428', sleeves: 'long', boots: '#2c1e16', belt: '#7a4a26', buckle: '#ffcf4a', accent: '#f4e6c8', collar: '#fff8e8', soles: '#17100c',
    mats: { hat: ['#2a2430', 0.75], gold: ['#ffcf4a', 0.35, 0.55], coat: ['#24406e', 0.8], lining: ['#b8322a', 0.8], frill: ['#fff8e8', 0.85], sash: ['#d8342c', 0.75], leather: ['#4a2f20', 0.6], parrot: ['#ff3f34', 0.6], wing: ['#2f9fe8', 0.6], wing2: ['#ffd23a', 0.6], beak: ['#ffe9b0', 0.45], black: ['#17131a', 0.45], bone: ['#fff6e4', 0.6] },
    cloth: (p, q) => {
      openCoat(p, q, { coat: q.shirt, trim: '#ffcf4a', w: 0.048, w1: 0.075, inner: '#fff8e8' });
      p.torso((g) => { for (const s of [1, -1]) for (const y of [1.32, 1.24, 1.16, 1.08]) { p.line(g, [[s * 0.082, y], [s * 0.125, y]], '#ffcf4a', 0.005); p.button(g, s * 0.09, y, 0.0115, '#ffcf4a'); } });
      p.arm((g) => { for (const x of [-0.02, 0.02, 0.06]) p.button(g, x, 0.45, 0.009, '#ffcf4a'); });
      p.leg((g) => { p.bands(g, -0.3, 0.3, 0.2, 0.45, 0.028, ['#4a3428', '#5a4234']); });
      
    },
    build: (K) => {
      // the tricorn: a brim turned up on three sides
      const up = (a) => 0.5 + 0.5 * cos(3 * (a - PI)); // 1 at the points' middles, 0 at the corners
      // eyepatch, earring
      // frills, sash, coat tails, cuffs, boot tops
      for (let i = 0; i < 4; i++) K.sheet(2, 8, (u, v, p) => p.set((v - 0.5) * (0.08 + 0.012 * i), 1.475 - i * 0.036 - u * 0.045, 0.118 + 0.012 * u + 0.011 * cos(v * PI * 5) * u + i * 0.004), 'frill', 'chest', { th: 0.007 });
      K.vest({ s0: 0.95, s1: 1.045, off: 0.02, n: 4 }, { c: 'sash', sh: fade(0.95, 1.04, 0.82, 1.05) }); beltBuckle(K, 'gold', 'leather', { r: 0.036, y: 1.0 }); K.sheet(5, 3, (u, v, p) => p.set(-0.13 - u * 0.03 + (v - 0.5) * 0.075 * (0.7 + 0.6 * u), 0.98 - u * 0.27, 0.115 + 0.06 * u + 0.008 * cos(v * 9) * u), { c: 'sash', b: (q) => [[K_B.hips, 1 - 0.75 * sstep(0.95, 0.75, q.y)], [K_B.thighR, 0.75 * sstep(0.95, 0.75, q.y)]] }, null, { th: 0.01 });
      K.skirt({ c: 'coat', sh: fade(0.6, 0.98, 0.78, 1.05) }, { y0: 1.02, y1: 0.58, a0: 0.62, a1: TAU - 0.62, r0: [0.184, 0.13], r1: [0.3, 0.27], folds: 5, amp: 0.022, trim: 'gold', tw: 0.05, inside: 'lining' });
      K.both((s) => K.sleeve(s, { s0: 0.4, s1: 0.525, off: (t) => 0.02 + 0.026 * t, n: 4 }, { c: 'lining', sh: 0.98 })); K.both((s) => K.sleeve(s, { s0: 0.392, s1: 0.41, off: 0.024, n: 2 }, 'gold')); K.both((s) => K.sleeve(s, { s0: 0.52, s1: 0.56, off: (t) => 0.012 + 0.016 * t, n: 3 }, 'frill')); cuffs(K, { c: 'leather' }, { s: 0.43, w: 0.09, off: 0.024, flare: 0.022 });
      // the parrot on the shoulder
      const Q = M(0.225, 1.475, -0.02, 0, 0.35, -0.1); const q = (...a) => Q.clone().multiply(M(...a)); K.ball(q(0, 0.05, 0, -0.25), [0.042, 0.062, 0.044], 'parrot', 'chest'); K.ball(q(0, 0.125, 0.016), 0.038, 'parrot', 'chest'); K.both((s) => { K.ball(q(0.024 * s, 0.132, 0.036), 0.0125, 'bone', 'chest'); K.ball(q(0.029 * s, 0.132, 0.045), 0.0062, 'black', 'chest'); K.ball(q(0.036 * s, 0.05, -0.012, -0.35, 0, 0.12 * s), [0.013, 0.05, 0.03], 'wing', 'chest'); K.ball(q(0.038 * s, 0.02, -0.03, -0.5, 0, 0.12 * s), [0.01, 0.035, 0.018], 'wing2', 'chest'); }); K.tube([[0, 0.128, 0.046], [0, 0.122, 0.068], [0, 0.1, 0.07]].map((v) => V(...v).applyMatrix4(Q)), (t) => 0.0145 * (1 - 0.75 * t), 'beak', 'chest'); K.tuft(V(0, 0.155, 0.0).applyMatrix4(Q), [0, 1, -0.5], 0.05, 0.012, 'wing2', 'chest', { g: [0, -0.2, -0.4] }); for (const [c, x] of [['parrot', -0.01], ['wing', 0.012]]) K.tuft(V(x, 0.0, -0.03).applyMatrix4(Q), [x * 3, -0.8, -0.45], 0.12, 0.014, c, 'chest', { flat: 0.4 });
    },
  },
  {
    id: 'dino', name: 'Rex Hoodie', rarity: 'uncommon', desc: 'A whole dinosaur: a toothy grin, spikes down the back and a tail.',
    color: '#58c96a', belly: '#4fbd61', sleeves: 'long', accent: '#3da352', collar: '#3da352', shoes: '#ffd447', soles: '#fff3d6', laces: '#ff9a2e', belt: '#3da352', buckle: '#ffd447', gloves: '#58c96a',
    mats: { green: ['#5bcf6e', 0.85], dark: ['#3da352', 0.85], spike: ['#ffb52e', 0.7], white: ['#fffaf0', 0.4], black: ['#1d1620', 0.25], tummy: ['#ffe9a8', 0.85], pink: ['#ff8fa8', 0.8] },
    cloth: (p, q) => {
      belly(p, '#ffe9a8', { y0: 0.985, y1: 1.43, w: 0.125, bars: 6 });
      p.torso((g) => { for (const [x, y, r] of [[0.3, 1.35, 0.026], [0.37, 1.24, 0.034], [0.29, 1.12, 0.022], [-0.31, 1.3, 0.03], [-0.37, 1.16, 0.026], [-0.28, 1.07, 0.02], [0.42, 1.08, 0.024], [-0.43, 1.37, 0.022]]) p.dot(g, x, y, r, '#3da352'); });
      p.arm((g) => { for (const [x, s, r] of [[0, 0.1, 0.024], [0.07, 0.2, 0.018], [-0.05, 0.27, 0.02], [0.03, 0.38, 0.018]]) p.dot(g, x, s, r, '#3da352'); }); p.leg((g) => { for (const [x, s, r] of [[0.12, 0.1, 0.03], [0.16, 0.25, 0.022], [0.09, 0.36, 0.018], [0.13, 0.55, 0.024], [-0.1, 0.62, 0.018]]) p.dot(g, x, s, r, '#3da352'); });
    },
    build: (K) => {
      const sp = (m, r, h, b) => K.lathe([[0, 0], [r, 0.004], [r * 0.62, h * 0.5], [r * 0.16, h * 0.92], [0, h]], m.multiply(M(0, 0, 0, 0, 0, 0, 0.42, 1, 1)), { c: 'spike' }, b, { n: K.hi ? 12 : 6 });
      for (const [y, z, r, h] of [[1.42, -0.118, 0.042, 0.085], [1.31, -0.112, 0.046, 0.095], [1.2, -0.106, 0.044, 0.088], [1.09, -0.104, 0.04, 0.078]]) sp(M(0, y, z, -HALF), r, h, 'chest');
      K.tail([[0, 0.96, -0.08], [0, 0.9, -0.2], [0, 0.78, -0.33], [0, 0.7, -0.47], [0, 0.72, -0.6]], (t) => lerp(0.088, 0.012, Math.pow(t, 0.85)), { c: 'green', sh: fade(0.62, 0.92, 0.8, 1.06) }); for (const [y, z, r, rx] of [[0.985, -0.2, 0.034, -0.9], [0.87, -0.335, 0.03, -0.75], [0.77, -0.47, 0.024, -0.45], [0.745, -0.575, 0.017, 0]]) sp(M(0, y, z, rx), r, r * 1.9, 'tail');
      K.neck({ c: 'dark', sh: 0.95 }, { t: 0.024, R: 0.122, y: 1.482 }); K.both((s) => { K.sleeve(s, { s0: 0.49, s1: 0.555, off: 0.014, n: 3 }, 'dark'); K.leg(s, { s0: 0.7, s1: 0.785, off: (t) => 0.008 + 0.018 * sin(PI * t), n: 4 }, 'dark'); const x = 0.1 * s; for (const d of [-0.03, 0, 0.03]) K.cone(M(x + 0.012 * s + d, 0.052, 0.205 - abs(d) * 0.4, HALF + 0.2), 0.013, 0.04, 'white', s > 0 ? 'footL' : 'footR', 7); });
    },
  },
  {
    id: 'robot', name: 'Toastbot 3000', rarity: 'legendary', desc: 'A chrome toaster with a face of light, jet boosters and two slices ready to pop.',
    color: '#c2ccd9', belly: '#8d98a8', sleeves: 'long', gloves: '#3a4254', boots: '#4a5468', belt: '#2a3038', buckle: '#35e0ff', accent: '#ff7a2e', collar: '#3a4254',
    rm: { skin: [0.32, 0.35], shirt: [0.34, 0.35], midArm: [0.34, 0.35], forearm: [0.34, 0.35], pants: [0.4, 0.3], lowerLeg: [0.35, 0.35], hands: [0.4, 0.3], shoes: [0.35, 0.35] },
    mats: { chrome: ['#e6edf5', 0.22, 0.45], dark: ['#3a4254', 0.4, 0.3], orange: ['#ff7a2e', 0.45], glow: ['#58ecff', 0.3, 0, '#22c4e8'], toast: ['#e8a552', 0.8], crumb: ['#fbd9a0', 0.85], butter: ['#ffe27a', 0.4], flame: ['#ffb03a', 0.5, 0, '#ff7a10'], red: ['#ff5a4a', 0.4, 0, '#c02010'], white: ['#ffffff', 0.3, 0, '#a0a0a0'] },
    cloth: (p, q) => {
      p.torso((g) => { for (const y of [1.42, 1.13, 1.06]) { p.line(g, [[-0.6, y], [0.6, y]], 'rgba(20,24,40,0.55)', 0.006); p.line(g, [[-0.6, y - 0.006], [0.6, y - 0.006]], 'rgba(255,255,255,0.7)', 0.003); } for (let y = 1.0; y < 1.1; y += 0.016) p.line(g, [[-0.09, y], [0.09, y]], 'rgba(20,24,40,0.3)', 0.005); for (const s of [1, -1]) for (const y of [1.45, 1.1]) p.dot(g, 0.17 * s, y, 0.007, 'rgba(20,24,40,0.55)'); });
      p.arm((g) => { for (const s of [0.13, 0.22, 0.24, 0.26, 0.28, 0.3, 0.32, 0.34]) p.line(g, [[-0.3, s], [0.3, s]], s > 0.2 && s < 0.36 ? 'rgba(20,24,40,0.5)' : 'rgba(20,24,40,0.4)', 0.006); }); p.leg((g) => { for (const s of [0.05, 0.36, 0.38, 0.4, 0.42, 0.44]) p.line(g, [[-0.3, s], [0.3, s]], 'rgba(20,24,40,0.5)', 0.006); p.rect(g, -0.02, 0.1, 0.04, 0.2, '#ff7a2e'); });
      
    },
    build: (K) => {
      for (const y of [1.5, 1.525]) K.ring(M(0, y, -0.004, HALF, 0, 0, 1, 0.88, 1), 0.112 - (y - 1.5) * 0.5, 0.0085, 'chrome', 'neck');
      // the chest: a panel with a dial and lights
      K.vest({ s0: 1.15, s1: 1.45, a0: -1.0, a1: 1.0, off: 0.022, n: 5 }, { c: 'chrome', sh: fade(1.12, 1.45, 0.86, 1.05) }); K.cyl(M(0, 1.33, 0.142, HALF), 0.052, 0.05, 0.022, 'dark', 'chest'); K.cyl(M(0, 1.33, 0.156, HALF), 0.038, 0.036, 0.014, 'glow', 'chest'); K.block(M(0.012, 1.342, 0.172, 0, 0, -0.75), 0.006, 0.034, 0.005, 'orange', 'chest', 0.3); [['red', -0.06], ['butter', -0.02], ['glow', 0.02], ['orange', 0.06]].forEach(([c, x]) => K.ball(M(x, 1.225, 0.147), [0.012, 0.012, 0.008], c, 'chest'));
      K.both((s) => { K.sleeve(s, { s0: -0.05, s1: 0.1, off: (t) => 0.03 * (0.5 + 0.5 * t), n: 5 }, { c: 'chrome' }); K.sleeve(s, { s0: 0.085, s1: 0.112, off: 0.034, n: 2 }, 'orange'); K.sleeve(s, { s0: 0.37, s1: 0.54, off: (t) => 0.016 + 0.014 * t, n: 4 }, 'chrome'); K.sleeve(s, { s0: 0.5, s1: 0.525, off: 0.034, n: 2 }, 'orange'); K.leg(s, { s0: 0.36, s1: 0.47, a0: -1.1, a1: 1.1, off: (t) => 0.014 + 0.02 * sin(PI * t), n: 4 }, 'orange'); K.leg(s, { s0: 0.55, s1: 0.79, off: (t) => 0.012 + 0.026 * t, n: 4 }, 'chrome');
        K.lathe([[0, 0.17], [0.03, 0.155], [0.052, 0.11], [0.056, -0.08], [0.042, -0.12], [0.052, -0.15], [0.034, -0.15], [0, -0.13]], M(0.09 * s, 1.27, -0.175), { c: 'chrome', sh: fade(1.1, 1.42, 0.85, 1.05) }, 'chest'); K.lathe([[0.057, 0.0], [0.061, 0.004], [0.061, 0.03], [0.057, 0.034]], M(0.09 * s, 1.27, -0.175), 'orange', 'chest'); K.lathe([[0, 0], [0.034, -0.015], [0.03, -0.06], [0.014, -0.11], [0, -0.15]], M(0.09 * s, 1.128, -0.175), 'flame', 'chest'); });
      K.block(M(0, 1.29, -0.14), 0.14, 0.2, 0.06, 'dark', 'chest', 0.25);
    },
  },
  {
    id: 'wizard', name: 'Waffle Wizard', rarity: 'epic', desc: 'A golden waffle dripping with syrup, a tall bent hat, a starry robe and a long white beard.',
    color: '#5a3cd8', belly: '#3d2a9c', sleeves: 'long', accent: '#ffd447', collar: '#ffd447', belt: '#c98a4b', buckle: '#ffd447', shoes: '#3d2a9c', soles: '#ffd447', laces: '#ffd447',
    mats: { hat: ['#4a30c0', 0.8], robe: ['#5a3cd8', 0.8], star: ['#ffe066', 0.4, 0, '#a87000'], beard: ['#fbf9f4', 0.9], waffle: ['#e0a052', 0.65], syrup: ['#8a4a1c', 0.25], gold: ['#ffd447', 0.35, 0.45], lining: ['#7a56ee', 0.8] },
    cloth: (p, q) => {
      const st = (g, a) => { for (const [x, y, r] of a) p.star(g, x, y, r, '#ffe066', 5, 0.45, x * 9); };
      p.torso((g) => { p.poly(g, [[-0.045, 1.5], [0.045, 1.5], [0.03, 0.995], [-0.03, 0.995]], '#ffd447'); p.stitch(g, [[-0.034, 1.49], [-0.022, 1.0]], '#b8702e', 0.004); p.stitch(g, [[0.034, 1.49], [0.022, 1.0]], '#b8702e', 0.004); for (const y of [1.36, 1.28, 1.2, 1.12]) p.button(g, 0, y, 0.0125, '#5a3cd8'); st(g, [[0.14, 1.37, 0.02], [0.2, 1.2, 0.028], [0.11, 1.09, 0.016], [-0.13, 1.28, 0.026], [-0.2, 1.4, 0.016], [-0.17, 1.12, 0.02], [0.35, 1.3, 0.03], [-0.36, 1.33, 0.026], [0.42, 1.12, 0.022], [-0.42, 1.1, 0.03]]); });
      p.arm((g) => st(g, [[0, 0.08, 0.02], [0.05, 0.2, 0.014], [-0.03, 0.3, 0.02], [0.02, 0.42, 0.015]])); 
    },
    build: (K) => {
      // robe, sleeves, belt
      K.skirt({ c: 'robe', sh: fade(0.45, 0.98, 0.76, 1.05) }, { y0: 1.0, y1: 0.42, r0: [0.18, 0.13], r1: [0.29, 0.26], folds: 8, amp: 0.016, trim: 'gold', tw: 0.06, stiff: 0.85 }); K.sheet(8, 2, (u, v, p) => p.set((v - 0.5) * 0.06, 0.985 - u * 0.56, 0.134 + 0.146 * Math.pow(u, 0.85)), { c: 'gold', b: (q) => { const k = 0.85 * sstep(0.97, 0.7, q.y); return [[K_B.hips, 1 - k], [K_B.thighL, k / 2], [K_B.thighR, k / 2]]; } }, null, { th: 0.012 });
      K.both((s) => { K.sleeve(s, { s0: 0.3, s1: 0.53, off: (t, a) => 0.012 + (0.05 + 0.03 * Math.max(0, -sin(a))) * t * t, n: 6 }, { c: 'robe' }); K.sleeve(s, { s0: 0.505, s1: 0.54, off: (t, a) => 0.064 + 0.03 * Math.max(0, -sin(a)), n: 2 }, 'gold'); });
      K.vest({ s0: 0.955, s1: 1.005, off: 0.02, n: 3 }, 'waffle'); beltBuckle(K, 'gold', 'syrup'); pouch(K, 0.9, 'syrup', 'waffle', 0.94);
    },
  },
  {
    id: 'cat', name: 'Cool Cat', rarity: 'uncommon', desc: 'A big ginger cat with a sly grin, cool shades, a striped jacket and a curly tail.',
    color: '#ff9f3a', belly: '#33406e', sleeves: 'long', accent: '#33406e', collar: '#33406e', shoes: '#f4f1ea', soles: '#ff9f3a', laces: '#ff9f3a', belt: '#26304f', buckle: '#ffd447',
    mats: { fur: ['#ff9f3a', 0.9], stripe: ['#e2701e', 0.9], pink: ['#ffb0c4', 0.85], shades: ['#1b1b26', 0.25, 0.3], lens: ['#4a3aa8', 0.08, 0.4], gold: ['#ffd447', 0.3, 0.6], cream: ['#fff3e0', 0.9] },
    cloth: (p, q) => {
      p.torso((g) => { p.poly(g, [[-0.05, 1.5], [0.05, 1.5], [0.034, 1.0], [-0.034, 1.0]], '#fffaf0'); p.star(g, 0, 1.3, 0.001, '#fff'); for (const s of [1, -1]) { p.line(g, [[0.052 * s, 1.5], [0.036 * s, 1.0]], '#33406e', 0.01); p.stitch(g, [[0.052 * s, 1.5], [0.036 * s, 1.0]], '#ffd447', 0.004, 0.006); } p.rect(g, -0.6, 0.998, 1.2, 0.04, '#33406e'); for (let x = -0.5; x < 0.5; x += 0.012) p.line(g, [[x, 1.0], [x, 1.036]], 'rgba(255,255,255,0.12)', 0.004);
        // a paw on the chest
        p.dot(g, 0.115, 1.355, 0.02, '#fffaf0', 0.017); for (const [x, y] of [[0.089, 1.378], [0.106, 1.389], [0.125, 1.389], [0.142, 1.378]]) p.dot(g, x, y, 0.0075, '#fffaf0', 0.009); });
      p.back((g) => { for (const y of [1.4, 1.3, 1.2, 1.1]) for (const s of [1, -1]) p.poly(g, [[0.17 * s, y + 0.014], [0.17 * s, y - 0.014], [0.05 * s, y - 0.004]], '#e2701e'); });
      p.arm((g) => { for (const s of [0.06, 0.13, 0.2]) p.line(g, [[-0.06, s], [0.06, s]], '#fffaf0', 0.013); p.rect(g, -0.3, 0.47, 0.6, 0.06, '#33406e'); }); p.leg((g) => { p.rect(g, 0.1, -0.1, 0.018, 0.9, '#ff9f3a'); p.rect(g, 0.124, -0.1, 0.018, 0.9, '#fffaf0'); });
      
    },
    build: (K) => {
      K.neck({ c: 'cream', sh: (p) => 0.84 + 0.2 * sstep(1.45, 1.53, p.y) }, { y: 1.49, t: 0.036, R: 0.112, lumps: 13, lump: 0.16 }); K.tube([[-0.07, 1.47, 0.12], [0, 1.4, 0.15], [0.07, 1.47, 0.12]], 0.006, 'gold', 'chest'); K.cyl(M(0, 1.396, 0.152, HALF), 0.021, 0.021, 0.008, 'gold', 'chest');
      K.tail([[0, 0.96, -0.09], [0, 0.9, -0.2], [0, 0.92, -0.33], [0, 1.05, -0.4], [0, 1.19, -0.36], [0, 1.25, -0.27], [0, 1.2, -0.21]], (t) => 0.03 * (1 - 0.35 * t), { c: 'fur' }); for (const [y, z, rx] of [[0.905, -0.27, 1.5], [0.98, -0.383, 0.8], [1.12, -0.392, -0.12]]) K.ring(M(0, y, z, HALF + rx), 0.024, 0.0085, 'stripe', 'tail'); K.ball(M(0, 1.2, -0.205), [0.026, 0.032, 0.026], 'cream', 'tail');
      K.both((s) => K.sleeve(s, { s0: 0.48, s1: 0.55, off: (t) => 0.01 + 0.008 * sin(PI * t), n: 3 }, 'cream'));
    },
  },
  {
    id: 'hero', name: 'Super Spud', rarity: 'legendary', desc: 'A mighty potato in a mask, with a shining suit, a golden belt and a great red cape.',
    color: '#2f62f0', belly: '#2f62f0', sleeves: 'long', gloves: '#ec3038', boots: '#ec3038', belt: '#ffd447', buckle: '#ffd447', collar: '#2450cc', accent: '#ec3038', socks: '#ec3038',
    mats: { cape: ['#ec3038', 0.62], inside: ['#ffc23a', 0.7], gold: ['#ffd447', 0.28, 0.6], red: ['#ec3038', 0.5], blue: ['#1f46b8', 0.5], white: ['#fffaf0', 0.5] },
    cloth: (p, q) => {
      p.torso((g) => { // painted muscles, a gold badge with a star, red trunks
        for (const s of [1, -1]) { p.line(g, [[0.012 * s, 1.3], [0.07 * s, 1.275], [0.135 * s, 1.31]], 'rgba(14,20,70,0.35)', 0.008); p.line(g, [[0.04 * s, 1.23], [0.044 * s, 1.04]], 'rgba(14,20,70,0.22)', 0.006); } for (const y of [1.2, 1.14, 1.08]) p.line(g, [[-0.045, y], [0.045, y]], 'rgba(14,20,70,0.22)', 0.006);
        p.poly(g, [[-0.6, 0.965], [0.6, 0.965], [0.6, 0.86], [0.18, 0.89], [0.06, 0.8], [-0.06, 0.8], [-0.18, 0.89], [-0.6, 0.86]], '#ec3038');
        for (const s of [1, -1]) p.poly(g, [[0.215 * s, 1.5], [0.29 * s, 1.5], [0.235 * s, 1.0], [0.2 * s, 1.0]], '#1f46b8');
      });
      p.leg((g) => { p.poly(g, [[-0.3, -0.1], [0.3, -0.1], [0.3, 0.0], [0.05, 0.02], [-0.12, 0.06], [-0.3, 0.05]], '#ec3038'); }); p.arm((g) => p.rect(g, -0.012, -0.1, 0.05, 0.55, '#1f46b8')); 
    },
    build: (K) => {
      K.plate(shapeOf([[0, -0.085], [0.05, -0.045], [0.084, 0.02], [0.062, 0.062], [0, 0.07], [-0.062, 0.062], [-0.084, 0.02], [-0.05, -0.045]]), 0.02, M(0, 1.37, 0.138, -0.06), 'gold', 'chest', 0.006); K.plate(shapeOf([[0, -0.068], [0.04, -0.036], [0.066, 0.018], [0.05, 0.05], [0, 0.056], [-0.05, 0.05], [-0.066, 0.018], [-0.04, -0.036]]), 0.024, M(0, 1.37, 0.14, -0.06), 'red', 'chest', 0.004); K.plate(starShape(0.042), 0.026, M(0, 1.372, 0.143, -0.06), 'gold', 'chest', 0.004);
      K.cape({ c: 'cape', sh: (p) => 0.86 + 0.2 * sstep(-0.24, -0.15, p.z) }, { y0: 1.49, len: 0.86, w0: 0.16, w1: 0.37, folds: 4, amp: 0.026, inside: 'inside', trim: 'cape' }); K.neck({ c: 'cape', sh: (p) => 0.86 + 0.18 * sstep(1.46, 1.53, p.y) }, { y: 1.488, t: 0.028, R: 0.112, tall: 1.1 }); K.both((s) => { K.sheet(4, 5, (u, v, p) => p.set(s * lerp(0.05, 0.2, u), 1.5 - 0.02 * u + (v - 0.5) * 0.03 * 0, lerp(0.112, 0.02, u) - v * 0.12 * (1 - 0.2 * u)).setY(1.505 - 0.075 * u * u + 0.012 * sin(v * PI)), 'cape', 'chest', { th: 0.016 }); K.cyl(M(0.085 * s, 1.465, 0.118, HALF - 0.3), 0.022, 0.02, 0.014, 'gold', 'chest'); });
      gloveCuffs(K, 'red', { s0: 0.37, s1: 0.53, off: 0.012, flare: 0.034 }); cuffs(K, 'red', { s: 0.44, w: 0.1, off: 0.014, flare: 0.028 }); K.both((s) => { K.sleeve(s, { s0: 0.362, s1: 0.382, off: 0.046, n: 2 }, 'gold'); K.leg(s, { s0: 0.422, s1: 0.445, off: 0.043, n: 2 }, 'gold'); });
      K.vest({ s0: 0.955, s1: 1.005, off: 0.018, n: 3 }, 'gold'); K.cyl(M(0, 0.98, 0.122, HALF), 0.044, 0.04, 0.018, 'gold', 'hips'); K.plate(starShape(0.026), 0.012, M(0, 0.98, 0.142), 'red', 'hips'); for (const a of [0.8, 1.35, -0.8, -1.35]) pouch(K, a, 'gold', 'gold', 0.965, 0.05);
    },
  },
  {
    id: 'viking', name: 'Viking Veg', rarity: 'rare', desc: 'A fierce turnip in a horned helmet, with a thick fur mantle and a mighty braided beard.',
    color: '#a4633a', belly: '#54402f', sleeves: 'long', accent: '#6b4328', collar: '#6b4328', boots: '#6b4328', belt: '#3a2a1e', buckle: '#ffcf4a', gloves: '#6b4328', soles: '#2c1e16',
    mats: { steel: ['#dfe6ee', 0.28, 0.4], edge: ['#e2a83c', 0.35, 0.4], horn: ['#fff1d2', 0.5], beard: ['#ef7d2a', 0.8], fur: ['#d9c7a6', 0.95], tunic: ['#a4633a', 0.85], trim: ['#ffcf4a', 0.7], leather: ['#5b3a24', 0.65] },
    cloth: (p, q) => {
      p.torso((g) => { for (const s of [1, -1]) { p.line(g, [[-0.17 * s, 1.5], [0.19 * s, 1.0]], '#4a2f1e', 0.034); p.stitch(g, [[-0.158 * s, 1.5], [0.202 * s, 1.0]], '#e8c48a', 0.003); p.stitch(g, [[-0.182 * s, 1.5], [0.178 * s, 1.0]], '#e8c48a', 0.003); } p.dot(g, 0, 1.262, 0.042, '#4a2f1e'); p.dot(g, 0, 1.262, 0.034, '#ffcf4a'); p.star(g, 0, 1.262, 0.026, '#c07a1c', 4, 0.35); });
      p.arm((g) => { p.rect(g, -0.3, 0.33, 0.6, 0.2, '#5b3a24'); for (const s of [0.36, 0.41, 0.46, 0.51]) p.line(g, [[-0.3, s], [0.3, s]], '#e8c48a', 0.005); p.line(g, [[-0.3, 0.33], [0.3, 0.33]], '#ffcf4a', 0.012); });
      p.leg((g) => { for (let i = 0; i < 6; i++) { p.line(g, [[-0.26, 0.5 + i * 0.05], [0.26, 0.55 + i * 0.05]], '#c9a06a', 0.009); p.line(g, [[0.26, 0.5 + i * 0.05], [-0.26, 0.55 + i * 0.05]], '#c9a06a', 0.009); } }); 
    },
    build: (K) => {
      // the fur over the shoulders: two rows of tufts on a soft collar
      K.vest({ s0: 1.36, s1: 1.5, off: (t, a) => 0.03 + 0.012 * sin(a * 9), n: 5, th: 0.04 }, { c: 'fur', sh: fade(1.36, 1.48, 0.82, 1.04) }); for (const [n, y, l, ph] of [[K.hi ? 22 : 10, 1.375, 0.085, 0], [K.hi ? 20 : 0, 1.44, 0.08, 0.15]]) around(n, (a) => { const x = sin(a), z = cos(a); K.tuft([x * 0.232, y + 0.025, z * 0.142], [x * 0.75, -0.85, z * 0.75], l, 0.027, { c: 'fur', sh: 0.92 + 0.12 * (Math.round(a * 7) % 2), b: abs(x) > 0.75 ? [['chest', 0.5], [x > 0 ? 'upperArmL' : 'upperArmR', 0.5]] : [['chest', 1]] }, null, { flat: 0.6 }); }, ph);
      K.skirt({ c: 'tunic', sh: fade(0.74, 0.98, 0.78, 1.05) }, { y0: 1.0, y1: 0.76, r0: [0.18, 0.128], r1: [0.24, 0.205], folds: 6, amp: 0.012, trim: 'trim', tw: 0.12 }); K.vest({ s0: 0.95, s1: 1.01, off: 0.02, n: 3 }, 'leather'); K.cyl(M(0, 0.98, 0.124, HALF), 0.042, 0.038, 0.016, 'edge', 'hips'); K.ball(M(0, 0.98, 0.14), [0.02, 0.02, 0.012], 'steel', 'hips'); pouch(K, -0.95, 'leather', 'tunic', 0.94);
      K.both((s) => around(K.hi ? 11 : 6, (a) => { const q = s > 0 ? 0.0947 : -0.0947; K.tuft([q + sin(a) * 0.075, 0.5, cos(a) * 0.08], [sin(a) * 0.7, -1, cos(a) * 0.7], 0.075, 0.025, { c: 'fur', sh: 0.94 }, s > 0 ? 'shinL' : 'shinR', { flat: 0.6 }); }));
    },
  },
  {
    id: 'galaxy', name: 'Galaxy Glaze', rarity: 'legendary', desc: 'A ball of night sky dipped in pink glaze, star eyes, a golden halo and a planet of your own.',
    color: '#2c1c6e', belly: '#1f1452', glow: '#1c1058', sleeves: 'long', gloves: '#ffd85a', boots: '#ffd85a', soles: '#ffffff', laces: '#ffffff',
    accent: '#ffe27a', collar: '#ffe27a', belt: '#ffe27a', buckle: '#ffffff',
    mats: { halo: ['#ffe27a', 0.35, 0, '#c08a10'], star: ['#fff6c8', 0.3, 0, '#c8a850'], cape: ['#ffffff', 0.7, 0, '#0c0628'], inside: ['#ff7ad8', 0.6, 0, '#5a1050'], planet: ['#ff8a5a', 0.6, 0, '#501800'], ring: ['#7df0ff', 0.4, 0, '#107a90'], gold: ['#ffd85a', 0.35, 0.35] },
    cloth: (p, q) => { p.torso((g) => p.sky(g, -0.5, 0.5, 0.8, 1.494, 150, 3)); p.torso((g) => { p.rect(g, -0.6, 0.965, 1.2, 0.03, '#ffffff'); }); p.arm((g) => { p.sky(g, -0.21, 0.21, -0.06, 0.52, 60, 5); p.rect(g, -0.3, 0.5205, 0.6, 0.1, '#ffe27a'); }); p.leg((g) => { p.sky(g, -0.25, 0.25, -0.07, 0.45, 70, 8); for (let i = 0; i < 5; i++) p.star(g, -0.2 + i * 0.1, 0.55 + 0.07 * (i % 2), 0.018, '#ffffff'); }); p.more((g) => p.sky(g, 0, 1, 0, 1, 130, 11, 0.02)); },
    build: (K) => {
      K.cape({ c: 'cape', uv: (p) => [0.5 + p.x / 0.86, (p.y - 0.58) / 0.96] }, { y0: 1.49, len: 0.84, w0: 0.17, w1: 0.38, folds: 4, amp: 0.026, inside: 'inside', trim: 'gold', tw: 0.035, edge: (s) => -0.06 * abs(sin(s * PI * 2)) });
      around(9, (a) => { if (cos(a) < 0.95) { const q = V(sin(a) * 0.105, 1.5, cos(a) * 0.092 - 0.004); K.lathe([[0.03, 0], [0.027, 0.03], [0.012, 0.075], [0, 0.1]], M(q.x, q.y, q.z, 0.62 * cos(a), 0, -0.62 * sin(a), 1, 1, 1), 'gold', 'chest', { n: 6 }); } }); K.plate(starShape(0.045), 0.02, M(0, 1.45, 0.137, -0.1), 'star', 'chest');
      K.both((s) => { K.sleeve(s, { s0: -0.052, s1: 0.06, a0: -0.5, a1: PI + 0.5, off: 0.03, n: 5 }, 'gold'); K.plate(starShape(0.036), 0.016, M(0.298 * s, 1.388, 0.0, 0, HALF * s, 0), 'star', s > 0 ? 'upperArmL' : 'upperArmR'); }); gloveCuffs(K, 'gold', { s0: 0.42, off: 0.012, flare: 0.026 }); cuffs(K, 'gold', { off: 0.014, flare: 0.024, w: 0.07 });
      K.ball(M(0.36, 1.5, -0.1), 0.055, { c: 'planet', sh: (p) => 0.9 + 0.2 * sin(p.y * 160) }, 'chest'); K.ring(M(0.36, 1.5, -0.1, HALF - 0.4, 0.3), 0.085, 0.008, 'ring', 'chest', { flat: 0.4 }); for (const [x, y, z, r] of [[-0.36, 1.36, 0.02, 0.034], [-0.31, 1.62, -0.14, 0.022], [0.34, 1.16, 0.1, 0.026], [-0.33, 1.05, -0.08, 0.02]]) spark(K, x, y, z, r, 'star', 'chest', x * 3);
    },
  },
  {
    id: 'fruitpunch', name: 'Fruit Punch DJ', rarity: 'epic', desc: 'A juicy watermelon with big headphones, a splashy hoodie, a gold chain and a boombox.',
    color: '#ff4f9a', belly: '#2b2b45', sleeves: 'long', accent: '#39f0c8', collar: '#39f0c8', shoes: '#ffffff', soles: '#39f0c8', laces: '#ff4f9a', belt: '#2b2b45', buckle: '#39f0c8',
    mats: { phones: ['#2a2540', 0.35, 0.2], cup: ['#4dffd8', 0.35, 0, '#14a888'], pad: ['#ff7ab8', 0.8], hood: ['#ff4f9a', 0.85], lining: ['#39f0c8', 0.8], box: ['#3a3358', 0.5], speaker: ['#ffd447', 0.5], dark: ['#1c1830', 0.5], gold: ['#ffd447', 0.25, 0.55], white: ['#ffffff', 0.7], purple: ['#a05aff', 0.5, 0, '#30107a'] },
    cloth: (p, q) => {
      const splash = (g, x, y, r, c) => { p.dot(g, x, y, r, c); for (let i = 0; i < 9; i++) { const a = i * 0.7 + x * 20, d = r * (1.15 + 0.5 * abs(sin(i * 2.3))); p.line(g, [[x, y], [x + cos(a) * d, y + sin(a) * d]], c, r * 0.34); p.dot(g, x + cos(a) * d * 1.3, y + sin(a) * d * 1.3, r * 0.13, c); } };
      p.torso((g) => { splash(g, 0.13, 1.36, 0.045, '#ffd447'); splash(g, -0.15, 1.2, 0.05, '#39f0c8'); splash(g, 0.32, 1.2, 0.05, '#a05aff'); splash(g, -0.36, 1.36, 0.05, '#ffd447'); splash(g, 0.1, 1.04, 0.022, '#ffffff'); p.pocket(g, 0, 1.15, 0.2, 0.12, '#ee3f8a'); p.zip(g, 0, 1.49, 1.16, '#ffffff'); p.rect(g, -0.6, 0.996, 1.2, 0.035, '#39f0c8'); for (let x = -0.5; x < 0.5; x += 0.013) p.line(g, [[x, 0.996], [x, 1.03]], 'rgba(20,60,60,0.25)', 0.004); });
      p.arm((g) => { splash(g, 0.02, 0.1, 0.035, '#39f0c8'); splash(g, -0.03, 0.33, 0.03, '#ffd447'); p.rect(g, -0.3, 0.48, 0.6, 0.05, '#39f0c8'); }); p.leg((g) => { p.rect(g, 0.105, -0.1, 0.014, 0.9, '#39f0c8'); p.rect(g, 0.128, -0.1, 0.014, 0.9, '#ff4f9a'); p.pocket(g, 0.15, 0.24, 0.1, -0.11, '#38385a'); });
      
    },
    build: (K) => {
      K.hoodDown('hood', 'lining'); K.both((s) => { K.tube([[0.045 * s, 1.475, 0.125], [0.05 * s, 1.41, 0.146], [0.046 * s, 1.35, 0.15]], 0.0055, 'white', 'chest'); K.ball(M(0.046 * s, 1.343, 0.15), [0.0075, 0.012, 0.0075], 'lining', 'chest'); }); K.tube([[-0.09, 1.47, 0.105], [-0.05, 1.36, 0.15], [0, 1.315, 0.158], [0.05, 1.36, 0.15], [0.09, 1.47, 0.105]], 0.0075, 'gold', 'chest'); K.cyl(M(0, 1.29, 0.152, HALF), 0.032, 0.03, 0.012, 'gold', 'chest'); K.ring(M(0, 1.29, 0.166), 0.016, 0.004, 'speaker', 'chest');
      // the boombox
      const B = (x, y, z, ...r) => M(x, 1.245 + y, -0.195 + z, ...r); K.block(B(0, 0, 0), 0.38, 0.22, 0.11, { c: 'box', sh: fade(1.13, 1.35, 0.85, 1.12) }, 'chest', 0.2); K.block(B(0, 0.066, -0.058), 0.34, 0.052, 0.012, 'dark', 'chest', 0.3); K.both((s) => { K.cyl(B(0.112 * s, -0.026, -0.052, -HALF), 0.066, 0.063, 0.016, 'speaker', 'chest'); K.cyl(B(0.112 * s, -0.026, -0.066, -HALF), 0.052, 0.048, 0.01, 'dark', 'chest'); K.ball(B(0.112 * s, -0.026, -0.076), [0.024, 0.024, 0.012], 'pad', 'chest'); K.tube([[0.12 * s, 1.33, -0.14], [0.125 * s, 1.475, -0.07], [0.13 * s, 1.46, 0.09], [0.15 * s, 1.3, 0.12], [0.18 * s, 1.17, 0.02], [0.15 * s, 1.15, -0.13]], 0.0125, 'dark', 'chest', { flat: 0.5 }); }); K.block(B(0, -0.03, -0.055), 0.07, 0.075, 0.014, 'purple', 'chest', 0.25); for (let i = 0; i < 7; i++) K.block(B(-0.12 + i * 0.04, 0.066, -0.066), 0.02, 0.012 + 0.022 * abs(sin(i * 1.9)), 0.008, i % 2 ? 'cup' : 'pad', 'chest', 0.2); K.tube([[-0.13, 1.35, -0.195], [-0.12, 1.4, -0.2], [0.12, 1.4, -0.2], [0.13, 1.35, -0.195]], 0.011, 'dark', 'chest'); K.tube([[0.17, 1.34, -0.21], [0.23, 1.46, -0.22], [0.26, 1.54, -0.22]], 0.004, 'white', 'chest'); K.ball(M(0.262, 1.545, -0.22), 0.009, 'cup', 'chest');
    },
  },
  // ---- The Snack Box (0.30 the Snack Pack; 0.76 a box opened for a random skin, see coins.js).
  {
    id: 'burger', name: 'Burger Boss', rarity: 'rare', pack: 'snack', desc: 'A real double burger with a cheesy grin, a sharp ketchup suit and a box of fries on the back.',
    color: '#d8342c', belly: '#a8241f', sleeves: 'long', accent: '#ffd447', collar: '#fff8e8', belt: '#3a2a1e', buckle: '#ffd447', shoes: '#4a2c1a', soles: '#ffd447', laces: '#ffd447',
    mats: { bun: ['#eda24a', 0.55], bunl: ['#ffd9a0', 0.8], patty: ['#6b3a22', 0.85], cheese: ['#ffc928', 0.45], lettuce: ['#7ed04e', 0.6], tomato: ['#f0402e', 0.4], seed: ['#fff6dc', 0.6], red: ['#e23a30', 0.6], fry: ['#ffd65a', 0.7], white: ['#fff8e8', 0.8] },
    cloth: (p, q) => {
      openCoat(p, q, { coat: '#d8342c', trim: '#ffd447', w: 0.05, w1: 0.05, inner: '#fff8e8' });
      p.torso((g) => { p.poly(g, [[-0.05, 1.5], [0.05, 1.5], [0.012, 1.16], [-0.012, 1.16]], '#fff8e8'); p.poly(g, [[-0.02, 1.49], [0.02, 1.49], [0.013, 1.46], [0.028, 1.24], [0, 1.2], [-0.028, 1.24], [-0.013, 1.46]], '#ffc21e'); p.line(g, [[-0.02, 1.4], [0.02, 1.42]], '#e08a00', 0.007); p.line(g, [[-0.024, 1.34], [0.022, 1.36]], '#e08a00', 0.007); p.line(g, [[-0.026, 1.28], [0.024, 1.3]], '#e08a00', 0.007); p.line(g, [[0, 1.17], [0, 1.0]], S35, 0.004); for (const y of [1.14, 1.06]) p.button(g, 0.028, y, 0.0125, '#ffd447'); p.poly(g, [[0.11, 1.38], [0.165, 1.385], [0.165, 1.372], [0.11, 1.367]], S35); p.poly(g, [[0.115, 1.38], [0.13, 1.41], [0.142, 1.385], [0.155, 1.405], [0.16, 1.383]], '#7ed04e'); for (const s of [1, -1]) p.pocket(g, 0.15 * s, 1.1, 0.085, 0.07, '#c42a24', '#d8342c'); });
      p.leg((g) => { for (const x of [-0.12, -0.06, 0, 0.06, 0.12, 0.18]) p.line(g, [[x, -0.1], [x, 0.9]], 'rgba(255,212,71,0.35)', 0.003); });
      p.arm((g) => { for (const x of [-0.015, 0.02]) p.button(g, x, 0.49, 0.008, '#ffd447'); });
    },
    build: (K) => {
      // the fries: a red box on the back with a white band
      K.sheet(4, 12, (u, v, p) => { const s = (v - 0.5) * 2, w = lerp(0.092, 0.128, 1 - u); return p.set(-s * w, 1.4 - u * 0.27 - (1 - u) * 0.03 * (1 - s * s), -0.215 - 0.02 * (1 - s * s)); }, 'red', 'chest', { th: 0.02 }); K.block(M(0, 1.245, -0.165), 0.19, 0.24, 0.085, 'red', 'chest', 0.15); K.cyl(M(0, 1.26, -0.236, -HALF), 0.05, 0.05, 0.01, 'white', 'chest'); K.plate(heartShape(0.03), 0.01, M(0, 1.258, -0.25, 0, PI, 0), 'cheese', 'chest', 0.003); for (let i = 0; i < (K.hi ? 17 : 8); i++) { const x = -0.1 + (i % 9) * 0.025, z = -0.145 - 0.032 * ((i * 5) % 3) * 0.7, h = 0.1 + 0.055 * abs(sin(i * 2.1)); K.block(M(x, 1.375 + h * 0.32, z, 0.1 * sin(i), 0, -x * 1.8 + 0.12 * sin(i * 3)), 0.018, h + 0.06, 0.018, { c: 'fry', sh: 0.92 + 0.12 * (i % 3) * 0.5 }, 'chest', 0.15); }
      K.both((s) => { K.sleeve(s, { s0: 0.5, s1: 0.56, off: 0.012, n: 3 }, 'white'); });
    },
  },
  {
    id: 'donut', name: 'Donut Dynamo', rarity: 'rare', pack: 'snack', desc: 'A frosted donut for a head, singing through the hole, and a giant one round the waist.',
    color: '#fff3f8', belly: '#8a56c8', sleeves: 'short', accent: '#ff6fae', collar: '#ff6fae', shoes: '#ff8fc0', soles: '#ffffff', laces: '#ffffff', belt: '#8a56c8', buckle: '#ffe14f', gloves: null,
    mats: { dough: ['#e2a35a', 0.75], frost: ['#ff74b4', 0.25], s1: ['#4fd1ff', 0.4], s2: ['#ffe14f', 0.4], s3: ['#7cf06a', 0.4], s4: ['#ffffff', 0.4], purple: ['#8a56c8', 0.8] },
    cloth: (p, q) => {
      p.torso((g) => { p.bands(g, -0.52, 0.52, 1.0, 1.494, 0.036, ['#ff8fc0', null]); p.poly(g, [[-0.095, 1.36], [0.095, 1.36], [0.13, 1.18], [0.25, 1.1], [0.52, 1.1], [0.52, 0.99], [-0.52, 0.99], [-0.52, 1.1], [-0.25, 1.1], [-0.13, 1.18]], '#8a56c8'); p.stitch(g, [[-0.085, 1.35], [0.085, 1.35]], '#ffe14f', 0.004); for (const s of [1, -1]) { p.line(g, [[0.075 * s, 1.35], [0.1 * s, 1.5]], '#8a56c8', 0.026); p.button(g, 0.076 * s, 1.345, 0.015, '#ffe14f'); } p.pocket(g, 0, 1.31, 0.11, 0.09, '#9a68d6'); });
      p.back((g) => { p.line(g, [[-0.09, 1.5], [0.09, 1.08]], '#8a56c8', 0.028); p.line(g, [[0.09, 1.5], [-0.09, 1.08]], '#8a56c8', 0.028); }); p.arm((g) => p.bands(g, -0.3, 0.3, -0.06, 0.128, 0.036, ['#ff8fc0', null])); p.leg((g) => { p.rect(g, -0.3, 0.66, 0.6, 0.02, '#ffe14f'); for (let i = 0; i < 14; i++) { const x = -0.22 + ((i * 7) % 14) * 0.034, s = 0.05 + i * 0.043; p.line(g, [[x, s], [x + 0.014, s + 0.012]], ['#4fd1ff', '#ffe14f', '#ff8fc0'][i % 3], 0.008); } });
    },
    build: (K) => {
      const donut = (m, R, r, bone, n) => { // dough, frosting that runs over the edge, sprinkles; its hole along y
        const q = K.hi ? 10 : 6, ring = (r0, lo, hi, c, sh, edge) => K.sheet(q, K.hi ? (R > 0.1 ? 44 : 22) : 14, (u, v, p) => { const a = v * TAU, b = lerp(lo, hi, u) + (edge ? edge(a) * (u < 0.5 ? (0.5 - u) * 2 : -(u - 0.5) * 1.2) : 0), x = R + sin(b) * r0; return p.set(sin(a) * x, cos(b) * r0, cos(a) * x).applyMatrix4(m); }, { c, sh, b: bone }, null, { th: 0.002, loop: true });
        ring(r, PI * 2.0, 0, 'dough', (p) => 1); ring(r * 1.09, 1.75, -1.3, 'frost', (p) => 1, (a) => (R > 0.1 ? 0.28 * sin(a * 9) + 0.14 * sin(a * 5 + 1) : 0.25 * sin(a * 5)));
        for (let i = 0; i < n; i++) { const a = i * 2.399, b = -0.85 + ((i * 0.618) % 1) * 1.9, x = R + sin(b) * r * 1.13; sprinkle(K, m.clone().multiply(M(sin(a) * x, cos(b) * r * 1.13, cos(a) * x, 0, a, 0)).multiply(M(0, 0, 0, -b * 0, i * 1.3, 0)), `s${1 + (i % 4)}`, bone, R > 0.1 ? 1.25 : 0.7); }
      };
      donut(M(0, 1.005, 0, 0.06), 0.24, 0.088, 'hips', K.hi ? 46 : 0);
      K.both((s) => K.sleeve(s, { s0: 0.11, s1: 0.158, off: 0.018, n: 3 }, 'frost')); K.both((s) => K.leg(s, { s0: 0.7, s1: 0.785, off: 0.014, n: 3 }, 'purple'));
    },
  },
  {
    id: 'icecream', name: 'Ice Cream Ace', rarity: 'epic', pack: 'snack', desc: 'Three melting scoops in a waffle cup, a cherry on top and a waffle-cone jetpack.',
    color: '#ff9fc8', belly: '#e0a458', sleeves: 'long', gloves: '#fff8ec', accent: '#fff8ec', collar: '#fff8ec', boots: '#7a4a2a', belt: '#7a4a2a', buckle: '#ffe27a', soles: '#4a2a18', laces: '#fff8ec',
    mats: { straw: ['#ff9fc8', 0.5], mint: ['#93f0cc', 0.5], choc: ['#7a4628', 0.4], cherry: ['#f0182e', 0.15], waffle: ['#e0a458', 0.7], line: ['#b87830', 0.75], cream: ['#fffaf0', 0.45], s1: ['#4fd1ff', 0.4], s2: ['#ffe14f', 0.4], flame: ['#ffd23a', 0.4, 0, '#ff8a10'], stem: ['#5a8a2a', 0.6] },
    cloth: (p, q) => {
      p.torso((g) => { p.rect(g, -0.6, 0.7, 1.2, 0.265, '#e0a458'); p.grid(g, -0.52, 0.52, 0.8, 0.965, 0.036, '#b87830', 0.007, true); const q2 = [[-0.52, 1.52], [0.52, 1.52]]; for (let i = 26; i >= 0; i--) { const x = -0.52 + i * 0.04; q2.push([x, 1.33 + (i % 2 ? 0.045 : -0.02) + 0.018 * sin(i * 2.1)]); } p.poly(g, q2, '#fff8ec'); p.zip(g, 0, 1.49, 1.0, '#ffe27a'); for (const s of [1, -1]) p.pocket(g, 0.13 * s, 1.16, 0.08, 0.075, '#f288b6', '#ffb4d4'); p.dot(g, 0.12, 1.3, 0.02, '#93f0cc'); p.poly(g, [[0.101, 1.296], [0.139, 1.296], [0.12, 1.25]], '#e0a458'); });
      p.leg((g) => { p.rect(g, -0.3, -0.1, 0.6, 0.55, '#e0a458'); p.grid(g, -0.26, 0.26, -0.08, 0.45, 0.036, '#b87830', 0.007, true); }); p.arm((g) => { p.rect(g, -0.3, 0.47, 0.6, 0.05, '#fff8ec'); for (let i = 0; i < 9; i++) p.dot(g, -0.2 + i * 0.05, 0.47, 0.024, '#fff8ec', 0.016 + 0.014 * (i % 3)); for (const s of [0.08, 0.16, 0.24, 0.32]) p.line(g, [[(s * 37 % 0.1) - 0.05, s], [(s * 37 % 0.1) - 0.035, s + 0.012]], s > 0.2 ? '#4fd1ff' : '#ffe14f', 0.007); });
    },
    build: (K) => {
      // the jetpack: two cones full of ice cream
      K.both((s) => { const m = M(0.095 * s, 1.36, -0.195, 0.08, 0, 0.1 * s); K.lathe([[0.078, 0], [0.07, -0.03], [0.018, -0.29], [0, -0.3]], m, { c: 'waffle', sh: (p) => 0.96 + 0.16 * (abs(((p.y * 24 + Math.atan2(p.x - 0.095 * s, p.z + 0.195) * 1.6) % 1) - 0.5) > 0.3 ? -1 : 0.4) }, 'chest', { n: K.hi ? 24 : 8 }); K.lathe([[0.074, -0.014], [0.088, -0.008], [0.088, 0.012], [0.074, 0.016]], m, 'line', 'chest'); K.ball(m.clone().multiply(M(0, 0.05, 0)), [0.078, 0.066, 0.078], s > 0 ? 'mint' : 'straw', 'chest'); K.lathe([[0.07, 0.01], [0.088, 0.018], [0.08, 0.036]], m, s > 0 ? 'mint' : 'straw', 'chest', { wob: (a) => 1 + 0.05 * sin(a * 7) }); K.ball(m.clone().multiply(M(0, 0.122, 0)), 0.018, 'cherry', 'chest'); K.lathe([[0, -0.29], [0.026, -0.31], [0.02, -0.36], [0, -0.43]], m, 'flame', 'chest'); K.tube([[0.11 * s, 1.36, -0.13], [0.125 * s, 1.48, -0.06], [0.13 * s, 1.455, 0.09], [0.15 * s, 1.3, 0.125], [0.18 * s, 1.16, 0.02], [0.13 * s, 1.14, -0.13]], 0.0125, 'choc', 'chest', { flat: 0.5 }); });
      K.neck({ c: 'cream', sh: 1 }, { t: 0.032, lumps: 9, lump: 0.18, y: 1.492 }); cuffs(K, 'cream', { off: 0.018, flare: 0.012, w: 0.05 });
    },
  },
  {
    id: 'pizza', name: 'Pizza Pilot', rarity: 'legendary', pack: 'snack', desc: 'A cheesy slice in flying goggles, with a long scarf and two pizza wings.',
    color: '#8a5730', belly: '#c9b48a', sleeves: 'long', gloves: '#4a2f1e', boots: '#4a2f1e', belt: '#3a2618', buckle: '#ffcf4a', accent: '#6a4126', collar: '#fff1d6', soles: '#2a1a10', laces: '#c9a24a',
    mats: { leather: ['#7a4a2a', 0.55], fleece: ['#fff1d6', 0.95], brass: ['#ffcf4a', 0.28, 0.5], lens: ['#8fe4ff', 0.06, 0.15, '#0c5070'], scarf: ['#f03a2e', 0.75], stripe: ['#fff8ec', 0.75], cheese: ['#ffd04a', 0.4], crust: ['#dd9142', 0.75], pep: ['#d8301f', 0.45], herb: ['#4fae3a', 0.6], olive: ['#3a3050', 0.4] },
    cloth: (p, q) => {
      p.torso((g) => { p.zip(g, 0.03, 1.49, 1.0, '#ffcf4a'); p.line(g, [[-0.13, 1.4], [-0.115, 1.02]], S35, 0.004); p.line(g, [[0.155, 1.4], [0.14, 1.02]], S35, 0.004); p.pocket(g, -0.115, 1.13, 0.08, 0.08, '#7a4a28', '#8a5730'); p.pocket(g, 0.135, 1.13, 0.08, 0.08, '#7a4a28', '#8a5730'); p.poly(g, [[0.05, 1.375], [0.1, 1.392], [0.17, 1.375], [0.1, 1.362]], '#ffcf4a'); p.dot(g, 0.108, 1.377, 0.0165, '#d8301f'); });
      p.back((g) => { p.poly(g, [[-0.1, 1.42], [0.1, 1.42], [0, 1.2]], '#ffd04a'); p.line(g, [[-0.11, 1.425], [0.11, 1.425]], '#dd9142', 0.026); for (const [x, y] of [[-0.04, 1.38], [0.045, 1.375], [0.0, 1.31]]) p.dot(g, x, y, 0.017, '#d8301f'); }); p.arm((g) => { p.star(g, 0, 0.09, 0.026, '#ffcf4a'); p.line(g, [[-0.05, 0.13], [0, 0.145], [0.05, 0.13]], '#ffcf4a', 0.006); }); p.leg((g) => { p.pocket(g, 0.13, 0.22, 0.1, -0.1, '#bba578', null); p.line(g, [[-0.3, 0.44], [0.3, 0.44]], S35, 0.004); for (const s of [0.52, 0.6, 0.68]) { p.rect(g, -0.3, s, 0.6, 0.018, '#6a4428'); p.button(g, 0.1, s + 0.009, 0.01, '#ffcf4a'); } });
    },
    build: (K) => {
      K.neck({ c: 'fleece', sh: fade(1.45, 1.54, 0.86, 1.04) }, { y: 1.485, t: 0.034, R: 0.125, lumps: 15, lump: 0.12 }); K.neck({ c: 'scarf', sh: fade(1.47, 1.55, 0.84, 1.06) }, { y: 1.512, t: 0.034, R: 0.1, lumps: 4, lump: 0.12 }); for (const [x, l, k] of [[0.055, 0.62, 1], [-0.02, 0.5, -1]]) K.sheet(12, 2, (u, v, p) => p.set(x + (v - 0.5) * 0.085 + 0.05 * k * sin(u * 3), 1.505 - u * l, -0.115 - 0.09 * sstep(0, 0.35, u) - 0.05 * u - 0.026 * sin(u * 9) * u), { c: 'scarf', b: (q) => [[K_B.chest, 1 - sstep(1.48, 1.25, q.y)], [K_B.cape, sstep(1.48, 1.25, q.y)]] }, null, { th: 0.011, cols: [[0.68, 'scarf'], [0.76, 'stripe'], [0.86, 'scarf'], [0.94, 'stripe'], [1, 'scarf']] });
      // wings: two slices, points to the spine, crust along the top, cheese dripping
      K.both((s) => { const W = M(0.07 * s, 1.3, -0.165, 0.05, 0.38 * s, 0.32 * s), len = 0.46, hw = 0.19, w = (u) => hw * Math.pow(u, 0.9), P = (u, v, z = 0) => V(s * u * len, (v - 0.5) * 2 * w(u) + 0.05 * u, z - 0.05 * u * u).applyMatrix4(W);
        K.sheet(9, 10, (u, v, p) => { const U = lerp(0.03, 1, u), lo = v < 0.08 ? 0.05 * abs(sin(U * 13)) * U : 0; p.copy(P(U, v)); p.y -= lo * 1.1; return p; }, { c: 'cheese', sh: (p) => 0.97 + 0.07 * sin(p.x * 60) * sin(p.y * 70) }, 'chest', { th: 0.026 }); K.tube([0, 0.25, 0.5, 0.75, 1].map((v) => P(1.0 + 0.04 * sin(v * PI), v)), (t) => 0.032 + 0.005 * sin(t * 25), { c: 'crust', sh: 1 }, 'chest'); for (const z of [0.012, -0.012]) { for (const [u, v] of [[0.42, 0.5], [0.72, 0.26], [0.74, 0.72], [0.9, 0.48]]) K.ball(new THREE.Matrix4().setPosition(P(u, v, z)).multiply(new THREE.Matrix4().extractRotation(W)), [0.034, 0.034, 0.009], 'pep', 'chest', { e: 0.8 }); for (const [u, v, c] of [[0.58, 0.44, 'herb'], [0.86, 0.14, 'olive'], [0.58, 0.78, 'olive'], [0.88, 0.88, 'herb'], [0.27, 0.4, 'herb']]) K.ball(new THREE.Matrix4().setPosition(P(u, v, z)).multiply(new THREE.Matrix4().extractRotation(W)), c === 'herb' ? [0.02, 0.009, 0.007] : [0.012, 0.012, 0.007], c, 'chest'); } });
      gloveCuffs(K, 'fleece', { s0: 0.47, s1: 0.55, off: 0.018, flare: 0.006 }); cuffs(K, 'fleece', { off: 0.022, flare: 0.006, w: 0.05 }); K.both((s) => K.tube([[0.09 * s, 1.36, -0.12], [0.12 * s, 1.48, -0.05], [0.125 * s, 1.44, 0.1], [0.15 * s, 1.28, 0.125], [0.18 * s, 1.16, 0.02], [0.13 * s, 1.15, -0.11]], 0.012, 'leather', 'chest', { flat: 0.45 }));
    },
  },
  {
    id: 'broccoli', name: 'Broccoli Bandit', rarity: 'uncommon', pack: 'snack', desc: 'A bushy broccoli in a bandit mask, a striped jumper and a loot sack.',
    color: '#4aa53f', belly: '#2a3a2c', sleeves: 'long', gloves: '#241f28', accent: '#9be15d', collar: '#241f28', shoes: '#241f28', soles: '#9be15d', laces: '#9be15d', belt: '#241f28', buckle: '#ffd447',
    mats: { floret: ['#4fb545', 0.9], deep: ['#2f8436', 0.9], tip: ['#7fd860', 0.9], stem: ['#b8e08a', 0.8], mask: ['#241f28', 0.75], sack: ['#c49a62', 0.95], rope: ['#7a5a32', 0.9], coin: ['#ffd447', 0.3, 0.4] },
    cloth: (p, q) => { p.torso((g) => p.bands(g, -0.52, 0.52, 1.02, 1.49, 0.062, ['#241f28', null])); p.arm((g) => p.bands(g, -0.3, 0.3, 0.02, 0.5, 0.062, ['#241f28', null])); p.leg((g) => { p.poly(g, [[0.02, 0.33], [0.075, 0.33], [0.075, 0.39], [0.02, 0.39]], '#4aa53f'); p.stitch(g, [[0.02, 0.33], [0.075, 0.33], [0.075, 0.39], [0.02, 0.39], [0.02, 0.33]], '#9be15d', 0.004); }); },
    build: (K) => {
      // the sack over the shoulder, coins peeping out, a patch
      const S = M(0.03, 1.2, -0.235, 0, 0, 0.18); K.lathe([[0, -0.17], [0.09, -0.155], [0.14, -0.07], [0.138, 0.02], [0.09, 0.105], [0.036, 0.14], [0.045, 0.165], [0.068, 0.205], [0.04, 0.2], [0, 0.17]], S.clone().multiply(M(0, 0, 0, 0, 0, 0, 1.08, 1, 0.82)), { c: 'sack', sh: fade(1.05, 1.36, 0.84, 1.05) }, 'chest', { wob: (a, t) => 1 + 0.03 * sin(a * 5 + t * 4) + (t > 0.85 ? 0.12 * sin(a * 6) : 0) }); K.ring(S.clone().multiply(M(0, 0.142, 0, HALF)), 0.038, 0.011, 'rope', 'chest'); K.block(S.clone().multiply(M(-0.05, -0.05, -0.112, 0.12, 0.35, 0.2)), 0.07, 0.06, 0.012, 'mask', 'chest'); K.cyl(S.clone().multiply(M(0.035, 0.0, -0.11, -HALF)), 0.036, 0.036, 0.014, 'coin', 'chest'); K.plate(starShape(0.02), 0.01, S.clone().multiply(M(0.035, 0.0, -0.127, 0, PI, 0)), 'rope', 'chest', 0.003);
      K.tube([[0.055, 1.35, -0.225], [0.12, 1.49, -0.08], [0.115, 1.43, 0.115], [0.03, 1.28, 0.15], [-0.09, 1.12, 0.135], [-0.19, 1.04, 0.02], [-0.12, 1.06, -0.15]], 0.0125, 'rope', 'chest'); K.neck({ c: 'mask', sh: fade(1.46, 1.55, 0.95, 1.4) }, { t: 0.03, lumps: 5, lump: 0.12, y: 1.5 });
      K.leaf(M(0.13, 1.37, 0.12, 0.3, 0.3, -0.8), 0.07, 0.04, 'tip', 'chest'); K.both((s) => K.sleeve(s, { s0: 0.485, s1: 0.55, off: 0.014, n: 3 }, 'floret'));
    },
  },
  {
    id: 'taco', name: 'Taco Tumbler', rarity: 'uncommon', pack: 'snack', desc: 'A crunchy taco stuffed to the top, a woven poncho and a spare one on the back.',
    color: '#ffc04a', belly: '#2f6aa0', sleeves: 'short', accent: '#e8382e', collar: '#e8382e', shoes: '#f4f1ea', soles: '#e8382e', laces: '#e8382e', belt: '#7a4426', buckle: '#ffd447',
    mats: { shell: ['#f6c04c', 0.65], lettuce: ['#74cc48', 0.6], tomato: ['#ee3a2e', 0.4], meat: ['#7a4426', 0.9], cheese: ['#ffd84a', 0.45], lime: ['#a6e052', 0.45], rind: ['#4fa032', 0.5], pith: ['#f4ffd8', 0.7], poncho: ['#e8382e', 0.85], teal: ['#1fb5a5', 0.85], cream: ['#fff3d6', 0.85], gold: ['#ffc42e', 0.85] },
    cloth: (p, q) => { p.torso((g) => p.pocket(g, 0.1, 1.12, 0.08, 0.07, '#f0ac30')); p.leg((g) => { p.pocket(g, -0.03, 0.02, 0.085, 0.08, '#285c8c'); p.line(g, [[0.125, 0.0], [0.125, 0.76]], '#ffc04a', 0.005); }); },
    build: (K) => {
      // the taco: a folded shell, open upwards, filling piled high
      const T = M(0, 1.31, -0.235, -0.12, 0, 0), R = 0.215; for (const s of [1, -1]) K.sheet(6, K.hi ? 26 : 10, (u, v, p) => { const a = lerp(-0.12, PI + 0.12, v), r = u * R * (1 + 0.012 * sin(v * 40)); return p.set(cos(a) * r, -sin(a) * r * 0.98 + 0.05, s * (0.018 + 0.05 * (1 - Math.pow(Math.max(0, sin(a)) * u, 1.6)))).applyMatrix4(T); }, { c: 'shell', sh: (p) => 0.97 + 0.07 * sin(p.x * 90) * sin(p.y * 80) }, 'chest', { th: 0.017 });
      const F = (x, y, z) => T.clone().multiply(M(x, y, z)); for (let i = 0; i < (K.hi ? 9 : 5); i++) { const x = lerp(-0.17, 0.17, i / (K.hi ? 8 : 4)); K.ball(F(x, 0.045 - x * x * 0.8, 0), [0.036, 0.034, 0.045], { c: 'meat', sh: 0.95 + 0.1 * (i % 2) }, 'chest'); } K.sheet(3, K.hi ? 44 : 12, (u, v, p) => { const x = lerp(-0.195, 0.195, v); return p.set(x, 0.055 - x * x * 0.9 + 0.012 * sin(v * 44), lerp(-0.092, 0.092, u) + 0.012 * sin(v * 31)).applyMatrix4(T); }, 'lettuce', 'chest', { th: 0.014 });
      for (const [x, z, a] of [[-0.12, 0.03, 0.4], [-0.02, -0.03, 1.4], [0.075, 0.035, 2.3], [0.14, -0.02, 0.2]]) K.block(F(x, 0.09 - x * x, z).multiply(M(0, 0, 0, a, a, 0.4)), 0.042, 0.042, 0.042, 'tomato', 'chest', 0.3); for (let i = 0; i < (K.hi ? 14 : 0); i++) { const x = -0.16 + i * 0.024, m = F(x, 0.085 - x * x, 0.05 * sin(i * 2.2)); K.tube([V(-0.02, 0, 0), V(0, 0.012, 0), V(0.022, -0.002, 0.004)].map((q) => q.applyMatrix4(m.clone().multiply(M(0, 0, 0, 0, i * 1.1, 0)))), 0.0055, 'cheese', 'chest', { n: 3, m: 5 }); }
      K.both((s) => K.tube([[0.11 * s, 1.38, -0.15], [0.125 * s, 1.49, -0.06], [0.13 * s, 1.465, 0.09], [0.15 * s, 1.3, 0.128], [0.18 * s, 1.16, 0.02], [0.13 * s, 1.15, -0.14]], 0.0125, 'meat', 'chest', { flat: 0.5 }));
      // a short poncho, striped, with tassels, over the shoulders
      const pon = [[0.34, 'poncho'], [0.46, 'gold'], [0.6, 'teal'], [0.72, 'cream'], [1, 'poncho']]; K.sheet(K.hi ? 8 : 4, K.hi ? 44 : 14, (u, v, p) => { const a = (v * 2 - 1) * PI, dip = 0.055 * Math.pow(abs(cos(a)), 3), r = lerp(0.098, 0.262, Math.pow(u, 0.8)); return p.set(sin(a) * r, 1.522 - 0.052 * u - (0.1 + dip) * u * u, cos(a) * lerp(0.09, 0.182, Math.pow(u, 0.6)) - 0.004); }, { c: 'poncho', sh: fade(1.33, 1.5, 0.86, 1.05), b: (p) => { const k = 0.55 * sstep(0.16, 0.26, abs(p.x)); return [[K_B.chest, 1 - k], [p.x > 0 ? K_B.upperArmL : K_B.upperArmR, k]]; } }, null, { th: 0.014, loop: true, cols: pon }); if (K.hi) around(24, (a) => { const dip = 0.055 * Math.pow(abs(cos(a)), 3); K.tuft([sin(a) * 0.26, 1.372 - dip, cos(a) * 0.18 - 0.004], [sin(a) * 0.3, -1, cos(a) * 0.3], 0.036, 0.009, 'cream', 'chest'); });
      K.neck({ c: 'teal' }, { t: 0.02, y: 1.52, R: 0.095 });
    },
  },
  // ---- (0.76) The Garden Box: opened with coins for a random skin (coins.js BOXES), Blooket style.
  {
    id: 'carrotcap', name: 'Carrot Captain', rarity: 'uncommon', pack: 'garden', desc: 'A crunchy carrot in a captain\'s cap, a brass-buttoned jacket, a sash and a gold badge.',
    color: '#ff8a2a', belly: '#2f6b3a', sleeves: 'long', gloves: '#fff3d6', accent: '#2f6b3a', collar: '#2f6b3a', shoes: '#2f6b3a', soles: '#fff3d6', laces: '#ff8a2a', belt: '#1f4a28', buckle: '#ffd447',
    mats: { carrot: ['#ff7d1f', 0.55], ridge: ['#e0600f', 0.6], leaf: ['#5ccb42', 0.6], deep: ['#2f8f34', 0.6], sash: ['#fff3d6', 0.8], gold: ['#ffd447', 0.3, 0.45], peak: ['#24582e', 0.3] },
    cloth: (p, q) => {
      p.torso((g) => { p.line(g, [[0, 1.49], [0, 1.0]], S35, 0.004); for (const s of [1, -1]) for (const y of [1.42, 1.34, 1.26, 1.18, 1.1]) { p.line(g, [[0.018 * s, y], [0.075 * s, y + 0.012]], '#ffd447', 0.007); p.button(g, 0.08 * s, y + 0.012, 0.0125, '#ffd447'); } p.rect(g, -0.6, 0.996, 1.2, 0.022, '#2f6b3a'); }); p.leg((g) => { p.rect(g, 0.112, -0.1, 0.026, 0.9, '#ff8a2a'); }); p.arm((g) => { for (const s of [0.45, 0.475, 0.5]) p.line(g, [[-0.3, s], [0.3, s]], '#ffd447', 0.007); }); 
    },
    build: (K) => {
      // the cap: a carrot's shoulders with rings, a band, a shiny peak, leaves sprouting
      // the sash with a badge; shoulder boards with fringe
      sash(K, 'sash', { w: 0.034 }); K.plate(starShape(0.038), 0.014, M(0.085, 1.355, 0.152, -0.1, 0.3, 0), 'gold', 'chest'); K.block(M(0.085, 1.4, 0.142, -0.15, 0.3, 0), 0.038, 0.034, 0.008, 'leaf', 'chest');
      K.both((s) => { K.block(M(0.185 * s, 1.487, -0.004, 0, 0, -0.33 * s), 0.13, 0.018, 0.105, 'gold', 'chest', 0.3); around(K.hi ? 9 : 5, (a) => { if (sin(a) * s > -0.2) K.tuft([0.235 * s + 0.035 * sin(a) * 1, 1.468, cos(a) * 0.05], [s * 0.35, -1, cos(a) * 0.15], 0.05, 0.0095, 'gold', s > 0 ? 'upperArmL' : 'upperArmR', { tip: 0.5 }); }); }); K.neck({ c: 'peak', sh: 1.1 }, { t: 0.024, tall: 1.5, y: 1.5, R: 0.1 });
    },
  },
  {
    id: 'corncob', name: 'Corn Cob Kid', rarity: 'uncommon', pack: 'garden', desc: 'Golden corn peeking out of its husk, with silky tassels, and farm dungarees.',
    color: '#ffd84a', belly: '#3f7fc0', sleeves: 'short', accent: '#e0a81e', collar: '#fff3d6', shoes: '#7a4a2a', soles: '#4a2c1a', laces: '#ffd84a', belt: '#3f7fc0', buckle: '#3f7fc0',
    mats: { cob: ['#f0b524', 0.6], kernel: ['#ffe04e', 0.3], husk: ['#8ed454', 0.75], deep: ['#5aa83a', 0.75], silk: ['#fff0b0', 0.85], brass: ['#ffd447', 0.3, 0.45], denim: ['#3f7fc0', 0.85] },
    cloth: (p, q) => {
      p.torso((g) => { p.checks(g, -0.52, 0.52, 1.0, 1.49, 0.042, '#f2b52e'); p.poly(g, [[-0.1, 1.36], [0.1, 1.36], [0.12, 1.2], [0.52, 1.09], [0.52, 0.99], [-0.52, 0.99], [-0.52, 1.09], [-0.12, 1.2]], '#3f7fc0'); p.stitch(g, [[-0.09, 1.35], [0.09, 1.35], [0.112, 1.195], [0.5, 1.082]], '#ffe9a0', 0.004); p.stitch(g, [[-0.09, 1.35], [-0.112, 1.195], [-0.5, 1.082]], '#ffe9a0', 0.004); for (const s of [1, -1]) { p.line(g, [[0.08 * s, 1.35], [0.1 * s, 1.5]], '#3f7fc0', 0.03); p.button(g, 0.081 * s, 1.342, 0.0155, '#ffd447'); } p.pocket(g, 0, 1.31, 0.11, 0.085, '#376fa8'); p.line(g, [[0.02, 1.3], [0.034, 1.34]], '#5aa83a', 0.012); });
      p.back((g) => { p.line(g, [[-0.095, 1.5], [0.075, 1.08]], '#3f7fc0', 0.03); p.line(g, [[0.095, 1.5], [-0.075, 1.08]], '#3f7fc0', 0.03); }); p.arm((g) => p.checks(g, -0.21, 0.21, -0.06, 0.128, 0.042, '#f2b52e')); p.leg((g) => { p.line(g, [[-0.3, 0.7], [0.3, 0.7]], '#8fbfe8', 0.045); p.line(g, [[-0.3, 0.675], [0.3, 0.675]], S35, 0.004); p.poly(g, [[-0.05, 0.31], [0.04, 0.31], [0.04, 0.4], [-0.05, 0.4]], '#8ed454'); p.stitch(g, [[-0.05, 0.31], [0.04, 0.31], [0.04, 0.4], [-0.05, 0.4], [-0.05, 0.31]], '#fff', 0.004); }); 
    },
    build: (K) => {
      K.neck({ c: 'deep', sh: 1 }, { t: 0.018, y: 1.505, R: 0.1 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; K.leaf(M(sin(a) * 0.105, 1.505, cos(a) * 0.095, 0, a, 0).multiply(M(0, 0, 0, 2.05, 0, 0)).multiply(M(0, 0, 0, 0, PI, 0)), 0.13, 0.075, i % 2 ? 'husk' : 'deep', 'chest', { curl: 0.5, fold: -0.25 }); }
      K.both((s) => K.sleeve(s, { s0: 0.1, s1: 0.155, off: 0.018, n: 3 }, 'silk')); K.both((s) => K.leg(s, { s0: 0.69, s1: 0.785, off: 0.016, n: 3 }, { c: 'denim', sh: 1.25 }));
    },
  },
  {
    id: 'pumpkin', name: 'Pumpkin Patch', rarity: 'rare', pack: 'garden', desc: 'A carved pumpkin head with a warm glow inside, a curly vine and a ragged cloak.',
    color: '#6a4a8a', belly: '#33263f', sleeves: 'long', gloves: '#7ab04a', accent: '#ff8a1a', collar: '#ff8a1a', boots: '#5a3a24', soles: '#2a1a12', laces: '#ff8a1a', belt: '#7ab04a', buckle: '#ff8a1a',
    mats: { pump: ['#ff861f', 0.5], stem: ['#7a9a3a', 0.85], hole: ['#ffd84a', 0.6, 0, '#ffae1a'], cut: ['#ffc36a', 0.7], vine: ['#4fae3a', 0.7], leaf: ['#6cc84a', 0.7], cloak: ['#3c2a55', 0.9], inside: ['#ff8a26', 0.85], patch: ['#ff8a26', 0.9] },
    cloth: (p, q) => { p.torso((g) => { for (const [x, y, c, r] of [[0.11, 1.13, '#ff8a1a', 0.2], [-0.13, 1.28, '#7ab04a', -0.15]]) { g.save(); g.translate(x, y); g.rotate(r); p.rect(g, -0.036, -0.036, 0.072, 0.072, c); p.stitch(g, [[-0.036, -0.036], [0.036, -0.036], [0.036, 0.036], [-0.036, 0.036], [-0.036, -0.036]], '#fff3d6', 0.005); g.restore(); } for (const y of [1.4, 1.3, 1.2, 1.1]) p.button(g, 0, y, 0.0145, '#ff8a1a'); p.line(g, [[0.018, 1.49], [0.018, 1.0]], S35, 0.004); }); p.leg((g) => { p.rect(g, -0.06, 0.24, 0.07, 0.07, '#ff8a1a'); p.stitch(g, [[-0.06, 0.24], [0.01, 0.24], [0.01, 0.31], [-0.06, 0.31], [-0.06, 0.24]], '#fff3d6', 0.005); p.bands(g, -0.3, 0.3, 0.36, 0.45, 0.022, ['#ff8a1a', null]); }); p.arm((g) => p.bands(g, -0.3, 0.3, 0.4, 0.52, 0.03, ['#ff8a1a', null])); },
    build: (K) => {
      // the pumpkin: ten fat ribs, a face cut into it with light inside
      // the cloak: ragged, short in front, longer behind; vine round the neck
      const rag = (s) => 0.07 * Math.pow(abs(((s * 3.5 + 20) % 1) - 0.5) * 2, 1) - 0.03; K.cape({ c: 'cloak', sh: 1 }, { y0: 1.49, len: 0.6, w0: 0.17, w1: 0.31, folds: 3, inside: 'inside', edge: rag }); K.sheet(K.hi ? 6 : 3, K.hi ? 56 : 14, (u, v, p) => { const a = (v * 2 - 1) * PI, r = lerp(0.105, 0.25, Math.pow(u, 0.75)), z = 0.04 * u * abs(((v * 11) % 1) - 0.5) * 2; return p.set(sin(a) * r, 1.515 - 0.045 * u - (0.13 + z) * u * u, cos(a) * lerp(0.095, 0.172, Math.pow(u, 0.6)) - 0.004); }, { c: 'cloak', sh: fade(1.33, 1.5, 0.82, 1.08), b: (p) => { const k = 0.55 * sstep(0.16, 0.26, abs(p.x)); return [[K_B.chest, 1 - k], [p.x > 0 ? K_B.upperArmL : K_B.upperArmR, k]]; } }, null, { th: 0.012, loop: true, back: 'inside' });
      K.neck({ c: 'vine', sh: 1 }, { t: 0.021, y: 1.515, R: 0.108, lumps: 7, lump: 0.25 }); for (const [a, s] of [[0.5, 0.09], [-0.55, 0.075], [1.7, 0.08], [-1.8, 0.09]]) leafy(K, M(sin(a) * 0.13, 1.515, cos(a) * 0.115, 0, a, 0).multiply(M(0, 0, 0, 2.0, 0, 0)).multiply(M(0, 0, 0, 0, PI, 0)), s, 'leaf', 'vine', 'chest'); cuffs(K, 'cloak', { off: 0.02, flare: 0.014 });
    },
  },
  {
    id: 'mushroom', name: 'Mushroom Mage', rarity: 'epic', pack: 'garden', desc: 'A wise old toadstool with a wide spotted cap, a mossy robe, glowing spores and a tiny friend.',
    color: '#f6ead0', belly: '#8a5a38', sleeves: 'long', accent: '#e8382e', collar: '#e8382e', gloves: '#8a5a38', boots: '#6a4428', belt: '#6a4428', buckle: '#b8ff7a', soles: '#4a2c1a', laces: '#b8ff7a',
    mats: { cap: ['#ee3a30', 0.4], spot: ['#fffaf0', 0.65], gill: ['#ffe2b4', 0.9], stalk: ['#fff3dc', 0.8], spore: ['#c8ff8a', 0.4, 0, '#6ad020'], robe: ['#5f9a4a', 0.9], moss: ['#8cc85a', 0.95], black: ['#241a20', 0.3], pink: ['#ff8a9a', 0.7], leather: ['#6a4428', 0.7] },
    cloth: (p, q) => { p.torso((g) => { p.poly(g, [[-0.6, 1.5], [-0.05, 1.5], [-0.045, 0.99], [-0.6, 0.99]], '#5f9a4a'); p.poly(g, [[0.6, 1.5], [0.05, 1.5], [0.045, 0.99], [0.6, 0.99]], '#5f9a4a'); for (const s of [1, -1]) p.line(g, [[0.05 * s, 1.5], [0.045 * s, 0.99]], '#c8ff8a', 0.007); for (const y of [1.42, 1.34, 1.26, 1.18, 1.1]) { p.line(g, [[-0.045, y], [0.045, y + 0.03]], '#8a5a38', 0.006); p.line(g, [[0.045, y], [-0.045, y + 0.03]], '#8a5a38', 0.006); } for (const [x, y, r] of [[0.15, 1.36, 0.024], [0.19, 1.2, 0.03], [0.12, 1.09, 0.02], [-0.16, 1.3, 0.03], [-0.13, 1.14, 0.022], [0.36, 1.3, 0.034], [-0.38, 1.2, 0.034], [0.44, 1.12, 0.024], [-0.42, 1.38, 0.022]]) p.dot(g, x, y, r, '#78b45a'); }); p.arm((g) => { p.rect(g, -0.3, -0.1, 0.6, 0.38, '#5f9a4a'); p.line(g, [[-0.3, 0.28], [0.3, 0.28]], '#c8ff8a', 0.008); for (const [x, s, r] of [[0.02, 0.06, 0.026], [-0.05, 0.16, 0.02], [0.06, 0.22, 0.022]]) p.dot(g, x, s, r, '#78b45a'); }); },
    build: (K) => {
      K.neck({ c: 'moss', sh: fade(1.45, 1.54, 0.84, 1.06) }, { t: 0.034, y: 1.49, R: 0.112, lumps: 11, lump: 0.2 });
      K.skirt({ c: 'robe', sh: fade(0.58, 0.98, 0.78, 1.05) }, { y0: 1.0, y1: 0.6, a0: 0.28, a1: TAU - 0.28, r0: [0.18, 0.13], r1: [0.29, 0.26], folds: 6, amp: 0.018, trim: 'moss', tw: 0.09, inside: 'cap' }); K.vest({ s0: 0.955, s1: 1.01, off: 0.02, n: 3 }, 'leather'); K.ball(M(0, 0.983, 0.128), [0.03, 0.03, 0.016], 'spore', 'hips'); pouch(K, 0.95, 'leather', 'moss', 0.94); pouch(K, -0.95, 'leather', 'moss', 0.94);
      K.both((s) => { K.sleeve(s, { s0: 0.24, s1: 0.32, off: (t) => 0.014 + 0.03 * t * t, n: 4 }, 'robe'); K.sleeve(s, { s0: 0.3, s1: 0.335, off: 0.046, n: 2 }, 'moss'); }); cuffs(K, 'moss', { off: 0.02, flare: 0.012 });
      const shroom = (p, k, face, bone) => { const q = (...a) => p.clone().multiply(M(...a)); K.lathe([[0, 0], [0.03 * k, 0.004 * k], [0.026 * k, 0.03 * k], [0.022 * k, 0.075 * k], [0, 0.08 * k]], p, 'stalk', bone); K.lathe([[0.02 * k, 0.066 * k], [0.06 * k, 0.062 * k], [0.066 * k, 0.074 * k], [0.05 * k, 0.108 * k], [0.022 * k, 0.126 * k], [0, 0.128 * k]], p, 'cap', bone); for (const [a, r, y] of [[0.4, 0.045, 0.108], [2.3, 0.046, 0.107], [4.4, 0.044, 0.109]]) K.ball(q(sin(a) * r * k, y * k, cos(a) * r * k, 0.7 * cos(a), 0, -0.7 * sin(a)), [0.0135 * k, 0.006 * k, 0.0135 * k], 'spot', bone); if (face) for (const s of [1, -1]) { K.ball(q(0.0105 * s * k, 0.042 * k, 0.0245 * k), 0.0045 * k, 'black', bone); K.ball(q(0.0185 * s * k, 0.031 * k, 0.022 * k), [0.005 * k, 0.003 * k, 0.003 * k], 'pink', bone); } };
      shroom(M(0.212, 1.475, 0.012, 0, 0.3, -0.12), 1.35, true, 'chest'); shroom(M(-0.215, 1.462, -0.02, 0, 0, 0.3), 0.7, false, 'chest'); shroom(M(-0.17, 1.476, 0.035, 0.2, 0, 0.15), 0.5, false, 'chest');
      for (const [x, y, z, r] of [[0.37, 1.7, 0.14, 0.016], [-0.35, 1.78, 0.02, 0.013], [-0.33, 1.42, 0.17, 0.017], [0.33, 1.25, 0.14, 0.012], [-0.3, 1.13, -0.12, 0.014], [0.28, 1.95, -0.2, 0.012]]) { K.ball(M(x, y, z), r, 'spore', 'chest'); }
    },
  },
  {
    id: 'pineking', name: 'Pineapple King', rarity: 'legendary', pack: 'garden', desc: 'His Majesty the pineapple: a gold crown with rubies, a royal leaf cape and an ermine collar.',
    color: '#ffc93a', belly: '#8a5a1e', sleeves: 'long', gloves: '#fff7ec', accent: '#3f9a3a', collar: '#3f9a3a', boots: '#3f8a3a', soles: '#ffd447', laces: '#ffd447', belt: '#3f9a3a', buckle: '#ff3f6a',
    mats: { skin: ['#f0ac2a', 0.55], bump: ['#ffcf4a', 0.45], eye: ['#a8641a', 0.7], leaf: ['#4cb845', 0.55], deep: ['#2b8436', 0.6], gold: ['#ffd447', 0.22, 0.6], gem: ['#ff3f6a', 0.12, 0.1, '#8a0826'], gem2: ['#4fe0ff', 0.12, 0.1, '#085a80'], cape: ['#2f9a44', 0.7], lining: ['#ffd45a', 0.7], fur: ['#fffaf0', 0.95], spot: ['#3a2a30', 0.9] },
    cloth: (p, q) => { p.torso((g) => { p.grid(g, -0.52, 0.52, 1.0, 1.49, 0.07, '#d8902a', 0.008, true); p.dots(g, -0.52, 0.52, 1.0, 1.49, 0.035, 0.0055, '#b8701e'); p.poly(g, [[-0.034, 1.5], [0.034, 1.5], [0.034, 1.0], [-0.034, 1.0]], '#3f9a3a'); for (const s of [1, -1]) p.line(g, [[0.034 * s, 1.5], [0.034 * s, 1.0]], '#ffe27a', 0.007); for (const y of [1.36, 1.27, 1.18, 1.09]) p.button(g, 0, y, 0.0145, '#ffe27a'); }); p.arm((g) => { p.grid(g, -0.21, 0.21, -0.06, 0.52, 0.07, '#d8902a', 0.008, true); p.rect(g, -0.3, 0.44, 0.6, 0.1, '#3f9a3a'); p.line(g, [[-0.3, 0.44], [0.3, 0.44]], '#ffe27a', 0.008); }); p.leg((g) => { p.rect(g, 0.11, -0.1, 0.03, 0.55, '#ffd447'); }); },
    build: (K) => {
      // the cape: leaves overlapping at the hem, ermine at the neck
      K.cape({ c: 'cape' }, { y0: 1.48, len: 0.9, w0: 0.18, w1: 0.4, folds: 4, amp: 0.024, inside: 'lining', trim: 'gold', tw: 0.045, edge: (s) => -0.055 * abs(sin(s * PI * 2.5)) }); K.neck({ c: 'fur', sh: fade(1.43, 1.53, 0.84, 1.04) }, { y: 1.478, t: 0.05, R: 0.126, lumps: 14, lump: 0.08, tall: 0.95 }); around(12, (a, i) => K.ball(M(sin(a) * 0.2, 1.47 - 0.013 * cos(a) - (i % 2) * 0.012, cos(a) * 0.181, 0.5 * cos(a), 0, -0.5 * sin(a)), [0.0085, 0.019, 0.007], 'spot', 'chest'), 0.26); K.cyl(M(0, 1.415, 0.165, HALF - 0.1), 0.034, 0.03, 0.014, 'gold', 'chest'); K.ball(M(0, 1.417, 0.182), [0.02, 0.02, 0.012], 'gem', 'chest', { e: 0.85 });
      K.both((s) => { K.sleeve(s, { s0: 0.435, s1: 0.54, off: (t) => 0.014 + 0.024 * (1 - t), n: 3 }, 'fur'); K.sleeve(s, { s0: -0.05, s1: 0.05, a0: -0.4, a1: PI + 0.4, off: 0.03, n: 4 }, 'gold'); }); cuffs(K, 'fur', { off: 0.024, flare: 0.008, w: 0.055 }); K.vest({ s0: 0.955, s1: 1.01, off: 0.02, n: 3 }, 'gold'); K.ball(M(0, 0.982, 0.13), [0.028, 0.026, 0.016], 'gem', 'hips', { e: 0.8 });
    },
  },
  {
    id: 'rainbowroot', name: 'Rainbow Root', rarity: 'mythic', pack: 'garden', desc: 'A radish that shines: a gold crown, rainbow leaves and wings, and a shimmering suit.',
    color: '#ff5fd0', belly: '#7a3cff', glow: '#5a1080', sleeves: 'long', gloves: '#ffffff', boots: '#ffffff', accent: '#4ff0ff', collar: '#4ff0ff', shoes: '#ffffff', soles: '#ff4fd8', laces: '#4ff0ff', belt: '#ffffff', buckle: '#ffe14f',
    mats: { bulb: ['#ff4fb4', 0.25, 0, '#7a0a50'], root: ['#fff4fa', 0.4, 0, '#50303f'], r1: ['#ff5555', 0.4, 0, '#a01010'], r2: ['#ffa03a', 0.4, 0, '#a04a00'], r3: ['#ffe65a', 0.4, 0, '#907000'], r4: ['#6cf066', 0.4, 0, '#108010'], r5: ['#58c0ff', 0.4, 0, '#0a50a0'], r6: ['#b87aff', 0.4, 0, '#4a10a0'], spark: ['#ffffff', 0.3, 0, '#b0b0b0'], gold: ['#ffe27a', 0.25, 0.5, '#503a00'] },
    cloth: (p, q) => {
      const R = ['#ff5555', '#ffa03a', '#ffe65a', '#6cf066', '#58c0ff', '#b87aff'];
      p.torso((g) => { const f = g.createLinearGradient(0, 1.5, 0, 0.98); f.addColorStop(0, '#ff6fd0'); f.addColorStop(1, '#8a4cff'); g.fillStyle = f; g.fillRect(-0.6, 0.996, 1.2, 0.497); R.forEach((c, i) => { p.line(g, [[-0.52, 1.24 - i * 0.022], [-0.26, 1.3 - i * 0.022], [0, 1.12 - i * 0.022], [0.26, 1.3 - i * 0.022], [0.52, 1.24 - i * 0.022]], c, 0.0235); }); for (const [x, y, r] of [[0.13, 1.4, 0.02], [-0.1, 1.42, 0.014], [-0.16, 1.36, 0.02], [0.05, 1.05, 0.016], [0.34, 1.4, 0.022], [-0.36, 1.38, 0.02]]) p.star(g, x, y, r, '#ffffff', 4, 0.32); });
      p.arm((g) => { const f = g.createLinearGradient(0, 0, 0, 0.5); f.addColorStop(0, '#ff6fd0'); f.addColorStop(1, '#8a4cff'); g.fillStyle = f; g.fillRect(-0.3, -0.1, 0.6, 0.62); R.forEach((c, i) => p.rect(g, -0.3, 0.3 + i * 0.022, 0.6, 0.0225, c)); }); p.leg((g) => { const f = g.createLinearGradient(0, 0, 0, 0.45); f.addColorStop(0, '#7a3cff'); f.addColorStop(1, '#4f8bff'); g.fillStyle = f; g.fillRect(-0.3, -0.1, 0.6, 0.55); R.forEach((c, i) => p.rect(g, 0.075 + i * 0.0165, -0.1, 0.017, 0.55, c)); R.forEach((c, i) => p.rect(g, -0.3, 0.56 + i * 0.02, 0.6, 0.0205, c)); });
      
    },
    build: (K) => {
      // wings: six feathers of light a side
      K.both((s) => ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'].forEach((c, i) => { const t = i / 5, a = lerp(0.62, -0.75, t), l = lerp(0.5, 0.24, t); K.leaf(M(0.05 * s, 1.345 - t * 0.09, -0.15 - 0.008 * i, -0.18, 0.28 * s, 0).multiply(M(0, 0, 0, 0, 0, -(HALF - a) * s)), l, 0.105 - 0.03 * t, c, 'chest', { curl: 0.35, fold: 0.1, tip: 1.25 }); })); K.ball(M(0, 1.3, -0.145), [0.045, 0.06, 0.03], 'gold', 'chest'); K.plate(starShape(0.034), 0.014, M(0, 1.3, -0.178, 0, PI, 0), 'spark', 'chest');
      K.neck({ c: 'root', sh: 1 }, { t: 0.024, y: 1.5, R: 0.108 }); K.plate(starShape(0.05), 0.018, M(0, 1.405, 0.145, -0.14), 'gold', 'chest'); K.ball(M(0, 1.405, 0.156), [0.016, 0.016, 0.01], 'r5', 'chest'); gloveCuffs(K, 'root', { s0: 0.43, off: 0.014, flare: 0.026 }); cuffs(K, 'root', { off: 0.016, flare: 0.026, w: 0.07 }); K.both((s) => { K.sleeve(s, { s0: 0.425, s1: 0.44, off: 0.042, n: 2 }, 'gold'); K.leg(s, { s0: 0.43, s1: 0.448, off: 0.044, n: 2 }, 'gold'); });
      for (const [x, y, z, r] of [[0.36, 1.72, 0.06, 0.026], [-0.35, 1.9, -0.05, 0.022], [-0.34, 1.12, 0.12, 0.022], [0.33, 1.0, 0.1, 0.018]]) spark(K, x, y, z, r, 'spark', 'chest', x * 2);
    },
  },
  // ---- (0.76) The Bakery Box.
  {
    id: 'croissant', name: 'Croissant Cowboy', rarity: 'uncommon', pack: 'bakery', desc: 'A flaky croissant under a cowboy hat, a fringed waistcoat, chaps and a red bandana.',
    color: '#f0dcb4', belly: '#3f5f8c', sleeves: 'long', accent: '#c9a878', collar: '#f0dcb4', boots: '#7a4422', soles: '#3a2014', laces: '#e8b060', belt: '#5a3018', buckle: '#ffd447',
    mats: { hat: ['#a4683a', 0.8], band: ['#5a3018', 0.6], crust: ['#f0a848', 0.5], bake: ['#c8742a', 0.55], red: ['#ea3a30', 0.75], vest: ['#8a5028', 0.75], fringe: ['#c98a4e', 0.8], gold: ['#ffd447', 0.25, 0.55], silver: ['#e6ebf2', 0.3, 0.5] },
    cloth: (p, q) => { p.torso((g) => { p.checks(g, -0.52, 0.52, 1.0, 1.49, 0.026, '#e4c890'); for (const y of [1.4, 1.32, 1.24, 1.16, 1.08]) p.button(g, 0, y, 0.0095, '#fffaf0'); p.line(g, [[0.014, 1.49], [0.014, 1.0]], S35, 0.003); }); p.arm((g) => { p.checks(g, -0.21, 0.21, -0.06, 0.52, 0.026, '#e4c890'); p.pocket(g, 0, 0.45, 0.001, 0.001, '#fff'); }); p.leg((g) => { p.poly(g, [[0.0, -0.1], [0.3, -0.1], [0.3, 0.45], [-0.045, 0.45], [-0.03, 0.2]], '#8a5028'); p.poly(g, [[-0.3, -0.1], [-0.2, -0.1], [-0.2, 0.45], [-0.3, 0.45]], '#8a5028'); p.stitch(g, [[0.008, -0.08], [-0.02, 0.2], [-0.036, 0.44]], '#e8b878', 0.004); for (const s of [0.52, 0.6]) p.star(g, 0, s + 0.02, 0.018, '#e8b060'); }); },
    build: (K) => {
      // the hat: brim curled up at the sides, a pinched crown, a croissant for a band
      // bandana, waistcoat open in front with fringe along its hem, a sheriff's star
      scarfNeck(K, 'red', 'gold'); K.vest({ s0: 1.05, s1: 1.485, a0: 0.42, a1: TAU - 0.42, off: 0.02, n: 7, m: K.hi ? 26 : 10 }, { c: 'vest', sh: fade(1.05, 1.45, 0.86, 1.06) }); if (K.hi) for (let i = 0; i < 26; i++) { const a = lerp(0.5, TAU - 0.5, i / 25), q = torsoPt(1.06, a, 0.026); K.tuft(q, [sin(a) * 0.12, -1, cos(a) * 0.12], 0.06, 0.0095, 'fringe', 'hips', { flat: 0.5, tip: 0.55 }); } K.plate(starShape(0.04, 0.5, 5), 0.014, M(0.115, 1.36, 0.142, -0.1, 0.42, 0), 'gold', 'chest'); K.ball(M(0.117, 1.36, 0.151), [0.012, 0.012, 0.007], 'silver', 'chest'); K.block(M(-0.115, 1.33, 0.138, -0.06, -0.42, 0), 0.07, 0.055, 0.012, 'band', 'chest', 0.25);
      K.vest({ s0: 0.95, s1: 1.005, off: 0.02, n: 3 }, 'band'); K.ball(M(0, 0.978, 0.124), [0.052, 0.036, 0.014], 'gold', 'hips', { e: 0.75 }); for (let i = -2; i <= 2; i++) K.ball(M(i * 0.0125, 0.978 + 0.004 * (2 - abs(i)), 0.138), [0.008, 0.0145 - 0.003 * abs(i), 0.006], 'bake', 'hips');
      K.both((s) => { if (K.hi) for (let i = 0; i < 9; i++) { const y = 0.05 + i * 0.043; K.tuft(legPt(s, y, 1.5, 0.004), [s, -0.55, -0.1], 0.052, 0.009, 'fringe', legBone(y, s), { flat: 0.5, g: [0, -0.4, 0], tip: 0.5 }); } K.leg(s, { s0: (a) => 0.45 - 0.03 * cos(a * 2), s1: 0.5, off: 0.024, n: 3 }, 'vest'); K.ring(M(0.1 * s, 0.12, -0.085, 0, HALF, 0), 0.018, 0.005, 'gold', s > 0 ? 'footL' : 'footR'); K.plate(starShape(0.018, 0.4, 6), 0.006, M(0.1 * s, 0.118, -0.11, 0, HALF, 0), 'silver', s > 0 ? 'footL' : 'footR', 0.002); K.sleeve(s, { s0: 0.4, s1: 0.53, off: (t) => 0.012 + 0.012 * (1 - t), n: 3 }, 'vest'); });
      lasso(K, 'fringe');
    },
  },
  {
    id: 'cupcake', name: 'Cupcake Cutie', rarity: 'uncommon', pack: 'bakery', desc: 'A cupcake with a tower of pink frosting, sprinkles, a cherry, a big bow and a wrapper skirt.',
    color: '#fff0f7', belly: '#8fd8e8', sleeves: 'short', accent: '#ff7db4', collar: '#ff7db4', shoes: '#ff7db4', soles: '#fff8ec', laces: '#fff8ec', socks: '#ffffff', belt: '#ff7db4', buckle: '#ffe14f',
    mats: { frost: ['#ff94c2', 0.4], cream: ['#fff6e8', 0.45], cake: ['#c9803e', 0.85], wrap: ['#58c8dc', 0.7], wrap2: ['#b8f0f6', 0.7], cherry: ['#ec1a34', 0.12], stem: ['#5a8a2a', 0.6], s1: ['#4fd1ff', 0.4], s2: ['#ffe14f', 0.4], s3: ['#8af07a', 0.4], s4: ['#ffffff', 0.4], bow: ['#ff5fa4', 0.6] },
    cloth: (p, q) => { const C = ['#4fd1ff', '#ffc93a', '#7be06a', '#ff7db4', '#a878ff']; p.torso((g) => { for (let i = 0; i < 46; i++) { const x = -0.5 + ((i * 0.618) % 1), y = 1.03 + ((i * 0.377) % 1) * 0.44, a = i * 1.9; p.line(g, [[x - cos(a) * 0.009, y - sin(a) * 0.009], [x + cos(a) * 0.009, y + sin(a) * 0.009]], C[i % 5], 0.0085); } p.poly(g, [[-0.075, 1.5], [0.075, 1.5], [0.058, 1.4], [0.03, 1.375], [0, 1.4], [-0.03, 1.375], [-0.058, 1.4]], '#ff94c2'); }); p.leg((g) => { p.dots(g, -0.26, 0.26, -0.05, 0.7, 0.062, 0.011, '#ffffff'); p.rect(g, -0.3, 0.72, 0.6, 0.06, '#ffffff'); }); },
    build: (K) => {
      bow(K, M(0, 1.455, 0.13, -0.15), 0.05, 'bow', 's2', 'chest');
      // the wrapper: pleats, two blues, a rim of cake and frosting above it
      K.sheet(3, K.hi ? 96 : 24, (u, v, p) => { const a = (v * 2 - 1) * PI, f = 0.5 + 0.5 * sin(a * 24), rx = lerp(0.215, 0.315, Math.pow(1 - u, 1.0) * 0 + u * 0.95) + 0.016 * f, rz = lerp(0.165, 0.272, u) + 0.016 * f; return p.set(sin(a) * rx, 1.0 - u * 0.25 + 0.006 * f, cos(a) * rz - 0.004); }, { c: 'wrap', sh: (p) => lerp(0.86, 1.1, 0.5 + 0.5 * sin(Math.atan2(p.x / 0.27, p.z / 0.22) * 24)), b: skirtBones(0.62) }, null, { th: 0.01, loop: true, cols: [[0.12, 'wrap2'], [0.86, 'wrap'], [1, 'wrap2']] }); K.lathe([[0.17, 0.96], [0.215, 0.975], [0.232, 1.0], [0.222, 1.022], [0.18, 1.03]], M(0, 0, -0.004, 0, 0, 0, 1, 1, 0.78), 'cake', 'hips'); K.lathe([[0.17, 1.02], [0.226, 1.022], [0.236, 1.042], [0.215, 1.064], [0.168, 1.07]], M(0, 0, -0.004, 0, 0, 0, 1, 1, 0.76), 'frost', 'hips', { wob: (a) => 1 + 0.035 * sin(a * 11) }); if (K.hi) for (let i = 0; i < 18; i++) { const a = i * 0.349; sprinkle(K, M(sin(a) * 0.238, 1.05 + 0.008 * sin(i * 3), cos(a) * 0.181, 0, a, i * 1.3), `s${1 + (i % 4)}`, 'hips', 1.1); }
      K.both((s) => { K.sleeve(s, { s0: 0.0, s1: 0.13, off: (t, a) => 0.014 + 0.04 * sin(PI * Math.min(1, t * 1.05)) + 0.004 * sin(a * 10), n: 6 }, 'cream'); K.sleeve(s, { s0: 0.12, s1: 0.155, off: 0.02, n: 2 }, 'bow'); K.sleeve(s, { s0: 0.47, s1: 0.535, off: (t, a) => 0.012 + 0.01 * sin(PI * t), n: 3 }, 'cream'); K.leg(s, { s0: 0.7, s1: 0.78, off: (t, a) => 0.012 + 0.012 * sin(PI * t), n: 3 }, 'cream'); });
    },
  },
  {
    id: 'bagel', name: 'Bagel Baron', rarity: 'rare', pack: 'bakery', desc: 'A sesame bagel with a top hat, a gold monocle, a waxed moustache, a tailcoat and a velvet cape.',
    color: '#4a2350', belly: '#3a3442', sleeves: 'long', gloves: '#fffaf0', accent: '#fffaf0', collar: '#fffaf0', belt: '#2a1a30', buckle: '#ffd447', shoes: '#1d1520', soles: '#ffd447', laces: '#1d1520',
    mats: { hat: ['#2a2030', 0.45], band: ['#e8344a', 0.5], bagel: ['#dd9440', 0.5], under: ['#f6cf8a', 0.75], seed: ['#fff6dc', 0.6], poppy: ['#2a2230', 0.6], gold: ['#ffd447', 0.22, 0.6], glass: ['#e8faff', 0.05, 0.2, '#28505a'], red: ['#e8344a', 0.5], coat: ['#4a2350', 0.7], cape: ['#3a1a44', 0.8], inside: ['#e8344a', 0.6], wax: ['#3a2418', 0.5] },
    cloth: (p, q) => { openCoat(p, q, { coat: '#4a2350', trim: '#ffd447', w: 0.055, w1: 0.05, inner: '#fffaf0' }); p.torso((g) => { p.poly(g, [[-0.062, 1.33], [0, 1.24], [0.062, 1.33], [0.052, 1.04], [0, 1.0], [-0.052, 1.04]], '#d8a038'); p.grid(g, -0.05, 0.05, 1.04, 1.25, 0.022, 'rgba(120,70,10,0.35)', 0.003, true); for (const y of [1.2, 1.14, 1.08]) p.button(g, 0, y, 0.0095, '#fffaf0'); p.poly(g, [[0.115, 1.385], [0.165, 1.39], [0.155, 1.415], [0.14, 1.395], [0.13, 1.42]], '#e8344a'); }); p.leg((g) => { for (let x = -0.28; x < 0.3; x += 0.034) p.line(g, [[x, -0.1], [x, 0.78]], 'rgba(255,255,255,0.13)', 0.004); p.poly(g, [[-0.3, 0.7], [0.3, 0.7], [0.3, 0.79], [-0.3, 0.79]], '#fffaf0'); for (const s of [0.72, 0.745, 0.77]) p.button(g, 0.11, s, 0.007, '#2a2030'); }); p.arm((g) => { p.rect(g, -0.3, 0.5, 0.6, 0.05, '#fffaf0'); p.button(g, 0, 0.51, 0.009, '#ffd447'); }); },
    build: (K) => {
      K.neck({ c: 'seed', sh: 1 }, { t: 0.019, tall: 1.9, y: 1.505, R: 0.098 }); bow(K, M(0, 1.468, 0.125, -0.1), 0.056, 'red', 'gold', 'chest'); K.tube([[-0.05, 1.12, 0.145], [-0.085, 1.075, 0.148], [-0.13, 1.1, 0.13]], 0.0045, 'gold', 'chest');
      K.skirt({ c: 'coat', sh: fade(0.55, 0.98, 0.78, 1.05) }, { y0: 1.02, y1: 0.5, a0: 1.2, a1: TAU - 1.2, r0: [0.184, 0.13], r1: [0.23, 0.24], folds: 2, amp: 0.014, inside: 'inside', trim: 'gold', tw: 0.035, edge: (a) => 0.09 * abs(sin(a)) * -1 }); K.cape({ c: 'cape', sh: 1 }, { y0: 1.49, len: 0.56, w0: 0.18, w1: 0.31, folds: 3, inside: 'inside', trim: 'gold', tw: 0.06 }); K.both((s) => { K.sleeve(s, { s0: 0.435, s1: 0.5, off: 0.02, n: 3 }, 'coat'); K.sleeve(s, { s0: 0.428, s1: 0.442, off: 0.024, n: 2 }, 'gold'); K.cyl(M(0.095 * s, 1.475, 0.1, HALF - 0.4), 0.018, 0.016, 0.012, 'gold', 'chest'); });
    },
  },
  {
    id: 'ginger', name: 'Gingerbread Guard', rarity: 'epic', pack: 'bakery', desc: 'A gingerbread face piped with icing, a tall guard hat, gumdrop buttons and a candy cane.',
    color: '#e0392f', belly: '#c98544', sleeves: 'long', gloves: '#fffaf2', accent: '#fffaf2', collar: '#fffaf2', boots: '#7a3f1c', belt: '#fffaf2', buckle: '#ffd447', shoes: '#7a3f1c', soles: '#fffaf2', laces: '#fffaf2',
    mats: { hat: ['#7a4420', 0.95], tuft: ['#8a5228', 0.95], ice: ['#fffaf2', 0.4], red: ['#f04038', 0.25], gumg: ['#5fe05a', 0.2, 0, '#0a4a0a'], gumb: ['#4fb8ff', 0.2, 0, '#0a305a'], gumy: ['#ffd23a', 0.2, 0, '#5a3a00'], gold: ['#ffd447', 0.25, 0.55], choc: ['#5a3018', 0.5] },
    cloth: (p, q) => {
      const wav = (y, a, n) => Array.from({ length: 80 }, (_, i) => { const x = -0.52 + (i / 79) * 1.04; return [x, y + a * sin(x * n)]; }), I = '#fffaf2';
      p.torso((g) => { p.line(g, wav(1.045, 0.011, 70), I, 0.0115); for (const s of [1, -1]) { p.line(g, [[0.055 * s, 1.49], [0.075 * s, 1.36], [0.06 * s, 1.2], [0.075 * s, 1.07]], I, 0.01); p.line(g, [[0.19 * s, 1.46], [0.13 * s, 1.4], [0.19 * s, 1.34]], I, 0.008); } });
      const cookie = (g, x0, x1, y0, y1) => { for (let i = 0; i < 40; i++) p.dot(g, x0 + ((i * 0.618) % 1) * (x1 - x0), y0 + ((i * 0.377) % 1) * (y1 - y0), 0.004 + 0.003 * (i % 3), 'rgba(120,64,20,0.35)'); };
      p.leg((g) => { cookie(g, -0.25, 0.25, 0, 0.44); p.line(g, Array.from({ length: 60 }, (_, i) => [-0.27 + i * 0.0093, 0.4 + 0.013 * sin(i * 0.75)]), I, 0.012); p.line(g, Array.from({ length: 60 }, (_, i) => [-0.27 + i * 0.0093, 0.12 + 0.013 * sin(i * 0.75)]), I, 0.01); }); p.arm((g) => { p.line(g, Array.from({ length: 50 }, (_, i) => [-0.21 + i * 0.0086, 0.1 + 0.011 * sin(i * 0.8)]), I, 0.011); p.line(g, Array.from({ length: 50 }, (_, i) => [-0.21 + i * 0.0086, 0.43 + 0.011 * sin(i * 0.8)]), I, 0.011); });
      
    },
    build: (K) => {
      // the guard's hat: tall, furry, with icing dripping round its foot and a badge
      // gumdrops, shoulder boards of icing, a white cross-belt
      [['gumg', 1.38], ['gumy', 1.27], ['gumb', 1.16]].forEach(([c, y]) => K.lathe([[0.027, 0], [0.028, 0.008], [0.019, 0.026], [0, 0.034]], M(0, y, 0.134 - (y < 1.2 ? 0.012 : 0), HALF), c, 'chest')); K.both((s) => { K.sleeve(s, { s0: -0.05, s1: 0.052, a0: -0.5, a1: PI + 0.5, off: (t, a) => 0.026 + 0.006 * sin(a * 7), n: 4 }, 'ice'); K.ball(M(0.268 * s, 1.44, 0), 0.02, s > 0 ? 'gumb' : 'gumg', s > 0 ? 'upperArmL' : 'upperArmR'); }); K.vest({ s0: 0.95, s1: 1.01, off: 0.022, n: 3 }, 'ice'); beltBuckle(K, 'gold', 'red', { r: 0.032 });
      cuffs(K, 'ice', { off: 0.022, flare: 0.006, w: 0.045 }); K.neck({ c: 'ice', sh: 1 }, { t: 0.028, y: 1.5, R: 0.106, lumps: 11, lump: 0.14 }); K.skirt({ c: 'red', sh: 0.92 }, { y0: 1.0, y1: 0.86, a0: 0.12, a1: TAU - 0.12, r0: [0.178, 0.126], r1: [0.222, 0.172], trim: 'ice', tw: 0.2 });
      // the candy cane on the back
      const C = M(0.02, 1.22, -0.172, 0.03, 0, 0.62), line = Array.from({ length: 30 }, (_, i) => { const t = i / 29; if (t < 0.68) return V(0, -0.36 + (t / 0.68) * 0.62, 0); const a = ((t - 0.68) / 0.32) * 3.5; return V(0.066 - 0.066 * cos(a), 0.26 + 0.066 * sin(a), 0); }).map((v) => v.applyMatrix4(C)); K.tube(line, 0.0265, 'ice', 'chest', { n: K.hi ? 40 : 12 }); const cu = new THREE.CatmullRomCurve3(line), tw = Array.from({ length: K.hi ? 90 : 24 }, (_, i, n = K.hi ? 90 : 24) => { const t = 0.01 + (i / (n - 1)) * 0.98, c = cu.getPoint(t), d = cu.getTangent(t), u = V(0, 0, -1), w = V().crossVectors(d, u).normalize(), a = t * TAU * 7; return c.addScaledVector(u, cos(a) * 0.0195).addScaledVector(w, sin(a) * 0.0195); }); K.tube(tw, 0.0125, 'red', 'chest', { n: K.hi ? 150 : 30, m: 5 }); sash(K, 'ice', { w: 0.024, gem: null });
    },
  },
  {
    id: 'cakeroyale', name: 'Cake Royale', rarity: 'legendary', pack: 'bakery', desc: 'A birthday cake with its candles lit, drippy pink icing, a frosted gown-coat and a royal cape.',
    color: '#ff9ac4', belly: '#fff3e4', sleeves: 'long', gloves: '#fffaf6', accent: '#ffd447', collar: '#fffaf6', boots: '#ff7ab0', soles: '#ffd447', laces: '#fffaf6', belt: '#ffd447', buckle: '#ff4f7a',
    mats: { cake: ['#fff3e0', 0.7], pink: ['#ff8abc', 0.35], frost: ['#fffaf6', 0.35], gold: ['#ffd447', 0.22, 0.6], c1: ['#6ae0ff', 0.4], c2: ['#ff6aa8', 0.4], c3: ['#b88aff', 0.4], flame: ['#ffd84a', 0.3, 0, '#ffa010'], pearl: ['#fff8f0', 0.12, 0.05, '#403830'], cape: ['#ff6aa4', 0.6], inside: ['#ffe9a8', 0.6], berry: ['#f0243c', 0.2], leaf: ['#5fc84a', 0.6], coat: ['#ff9ac4', 0.7] },
    cloth: (p, q) => { p.torso((g) => { p.poly(g, [[-0.075, 1.5], [0.075, 1.5], [0.045, 1.2], [0.07, 0.99], [-0.07, 0.99], [-0.045, 1.2]], '#fffaf6'); for (let y = 1.46; y > 1.02; y -= 0.045) p.line(g, [[-0.036, y], [0, y - 0.018], [0.036, y]], '#ffd447', 0.0055); for (const s of [1, -1]) { p.line(g, [[0.076 * s, 1.5], [0.046 * s, 1.2], [0.071 * s, 0.99]], '#ffd447', 0.009); for (const [x, y] of [[0.15, 1.38], [0.19, 1.24], [0.13, 1.12], [0.36, 1.35], [0.42, 1.18], [0.32, 1.1]]) { p.star(g, x * s, y, 0.019, '#ffffff', 6, 0.5); p.dot(g, x * s, y, 0.0065, '#ffd447'); } } }); p.arm((g) => { for (const [x, s] of [[0, 0.09], [0.05, 0.2], [-0.04, 0.28]]) { p.star(g, x, s, 0.018, '#ffffff', 6, 0.5); p.dot(g, x, s, 0.006, '#ffd447'); } p.rect(g, -0.3, 0.4, 0.6, 0.014, '#ffd447'); }); p.leg((g) => { for (const s of [0.08, 0.2, 0.32]) for (const x of [-0.16, 0, 0.16]) p.star(g, x + (s === 0.2 ? 0.08 : 0), s, 0.014, '#ffd447', 4, 0.4); }); },
    build: (K) => {
      // the cape with a piped edge, a ruff of cream, the coat's skirt with a dripping hem
      K.cape({ c: 'cape' }, { y0: 1.48, len: 0.88, w0: 0.18, w1: 0.4, folds: 4, amp: 0.026, inside: 'inside', trim: 'frost', tw: 0.07, edge: (s) => -0.035 * abs(sin(s * PI * 3)) }); K.neck({ c: 'frost', sh: fade(1.44, 1.53, 0.88, 1.04) }, { y: 1.484, t: 0.046, R: 0.122, lumps: 12, lump: 0.2, tall: 0.9 }); K.cyl(M(0, 1.425, 0.162, HALF - 0.1), 0.032, 0.028, 0.014, 'gold', 'chest'); K.plate(heartShape(0.019), 0.012, M(0, 1.427, 0.18), 'berry', 'chest', 0.004);
      K.skirt({ c: 'coat', sh: fade(0.62, 0.98, 0.84, 1.05) }, { y0: 1.02, y1: 0.62, a0: 0.34, a1: TAU - 0.34, r0: [0.184, 0.13], r1: [0.315, 0.285], folds: 6, amp: 0.02, trim: 'frost', tw: 0.16, inside: 'inside', edge: (a) => 0.022 * sin(a * 12) }); K.vest({ s0: 0.955, s1: 1.01, off: 0.022, n: 3 }, 'gold'); K.plate(heartShape(0.032), 0.018, M(0, 0.986, 0.132), 'berry', 'hips');
      K.both((s) => { K.sleeve(s, { s0: -0.045, s1: 0.09, off: (t, a) => 0.012 + 0.04 * sin(PI * Math.min(1, t * 1.05)) + 0.004 * sin(a * 9), n: 6 }, 'pink'); K.sleeve(s, { s0: 0.082, s1: 0.108, off: 0.022, n: 2 }, 'gold'); K.sleeve(s, { s0: 0.42, s1: 0.545, off: (t, a) => 0.014 + 0.034 * t + 0.006 * sin(a * 7), n: 4 }, 'frost'); }); cuffs(K, 'frost', { off: 0.02, flare: 0.012, w: 0.05 });
    },
  },
  {
    id: 'cosmiccookie', name: 'Cosmic Cookie', rarity: 'mythic', pack: 'bakery', desc: 'A choc-chip cookie with a ring of its own, a starlit suit, golden armour and orbiting crumbs.',
    color: '#2a1f6a', belly: '#1d1650', glow: '#1a1060', sleeves: 'long', gloves: '#ffc65a', accent: '#ffc65a', collar: '#ffc65a', boots: '#ffc65a', soles: '#5ad8ff', laces: '#ffffff', belt: '#ffc65a', buckle: '#5ad8ff',
    mats: { dough: ['#eeae5e', 0.8], edge: ['#cf8438', 0.85], chip: ['#4f2a18', 0.35], ring: ['#ff8ae8', 0.3, 0, '#a02090'], ring2: ['#6ae8ff', 0.3, 0, '#0a6a90'], star: ['#fff6c8', 0.3, 0, '#c8a040'], gold: ['#ffc65a', 0.25, 0.5, '#402800'], cape: ['#ffffff', 0.7, 0, '#0a0628'], gem: ['#5ad8ff', 0.1, 0.1, '#0a6090'], inside: ['#ff7ad8', 0.6, 0, '#5a1050'] },
    cloth: (p, q) => { p.torso((g) => p.sky(g, -0.5, 0.5, 0.8, 1.494, 150, 21)); p.torso((g) => { p.rect(g, -0.6, 0.965, 1.2, 0.03, '#ffffff'); p.line(g, [[-0.52, 1.3], [-0.2, 1.2], [0.2, 1.36], [0.52, 1.3]], 'rgba(255,240,200,0.5)', 0.02); }); p.arm((g) => { p.sky(g, -0.21, 0.21, -0.06, 0.52, 60, 23); p.rect(g, -0.3, 0.5205, 0.6, 0.1, '#ffc65a'); }); p.leg((g) => { p.sky(g, -0.25, 0.25, -0.07, 0.45, 70, 27); }); p.more((g) => p.sky(g, 0, 1, 0, 1, 130, 31, 0.02)); },
    build: (K) => {
      // the cookie behind the head, ringed like a planet
      K.cape({ c: 'cape', uv: (p) => [0.5 + p.x / 0.9, (p.y - 0.56) / 0.98], sh: 1.05 }, { y0: 1.49, len: 0.88, w0: 0.18, w1: 0.41, folds: 4, amp: 0.026, inside: 'inside', trim: 'gold', tw: 0.035, edge: (s) => -0.075 * abs(s) }); K.neck({ c: 'gold', sh: 1 }, { t: 0.026, y: 1.498, R: 0.11, tall: 1.2 });
      // golden plates like cookies on the shoulders, a gem on the chest
      K.vest({ s0: (a) => 1.3 - 0.06 * cos(a), s1: 1.485, off: 0.018, n: 5 }, 'gold'); K.plate(starShape(0.062, 0.36, 4), 0.02, M(0, 1.36, 0.146, -0.08), 'star', 'chest'); K.ball(M(0, 1.36, 0.16), [0.022, 0.022, 0.014], 'gem', 'chest', { e: 0.85 }); K.both((s) => { for (const [s0, s1, o] of [[-0.052, 0.05, 0.042], [0.03, 0.095, 0.03]]) K.sleeve(s, { s0, s1, a0: -0.5, a1: PI + 0.5, off: (t) => o * (0.6 + 0.4 * t), n: 4 }, s0 < 0 ? 'dough' : 'gold'); for (const [x, y, z] of [[0.262, 1.445, 0.03], [0.27, 1.43, -0.04], [0.295, 1.4, 0.0]]) K.ball(M(x * s, y, z), [0.014, 0.012, 0.014], 'chip', s > 0 ? 'upperArmL' : 'upperArmR'); }); gloveCuffs(K, 'gold', { s0: 0.4, off: 0.012, flare: 0.03 }); cuffs(K, 'gold', { off: 0.014, flare: 0.028, w: 0.08 }); K.both((s) => K.ball(new THREE.Matrix4().setPosition(legPt(s, 0.5, 0, 0.034)), 0.015, 'gem', 'shin' + (s > 0 ? 'L' : 'R')));
      for (const [x, y, z, r] of [[0.38, 1.35, 0.06, 0.028], [-0.36, 1.18, 0.1, 0.024], [-0.38, 1.5, -0.1, 0.02], [0.35, 1.02, -0.05, 0.02]]) spark(K, x, y, z, r, 'star', 'chest', x * 3);
    },
  },
];
export const SKIN_BY_ID = table(Object.fromEntries(SKINS.map((s) => [s.id, s])));
// (0.76) Skin boxes, Blooket style: pay a box's price, get one of its skins at random (odds by rarity, in
// coins.js); a skin you already have pays some coins back. icon: a food whose picture is on the box.
export const PACKS = [
  { id: 'snack', name: 'Snack Box', price: 350, icon: 'cheese', color: '#ff8a3c', color2: '#c8281e', desc: 'Fast-food favourites.' },
  { id: 'garden', name: 'Garden Box', price: 400, icon: 'carrot', color: '#5fce3e', color2: '#1f6a2a', desc: 'Fresh from the veg patch, with a Mythic hiding in it.' },
  { id: 'bakery', name: 'Bakery Box', price: 400, icon: 'cookie', color: '#ff9fc4', color2: '#9a5a2a', desc: 'Warm from the oven, with a Mythic hiding in it.' },
];

// Their heads: the colours of the head's pieces come after the outfit's own.
for (const s of SKINS) { const h = HEADS[s.id]; s.tone = h.tone; s.head = h.build; s.mats = { ...s.mats, ...h.mats }; }

// Built once per skin, up close and for further off.
const COSTUMES = new Map();
export function costume(id, hat = true) {
  const key = hat ? id : `${id}|bare`;
  let c = COSTUMES.get(key);
  if (!c) {
    // (each only once somebody needs it: the menu is there sooner; see HumanRig.finish)
    const s = SKIN_BY_ID[id], got = {}; let part = null;
    const start = (hi, todo) => { const K = new Kit(hi, s.mats); K.hat = hat; K.todo = todo; s.head(K); s.build?.(K); return K; };
    const end = (K) => { K.todo = null; c.glass ||= K.glass; c.eyeY = K.eyeY; return K.done(); };
    COSTUMES.set(key, c = {
      get hi() { if (!got.hi && part) while (part.todo.length) part.next(); got.hi ||= end(part || start(true, null)); part = null; return got.hi; },
      get lo() { return (got.lo ||= end(start(false, null))); }, get ready() { return !!got.hi; }, glass: null, eyeY: 0,
      // (1.3.5) A bit more of the one for up close: about ms milliseconds of it. True: it's there.
      step(ms) {
        if (got.hi) return true;
        const t = performance.now() + ms; part ||= start(true, []);
        while (part.todo.length) { part.next(); if (performance.now() >= t) return false; }
        return !!c.hi;
      },
    });
  }
  return c;
}

// Dress a HumanRig: palette, painted clothes, head and costume.
// who: { shoes, baseColor }, and gone Rotten: { rotten: true, tone }.
export function dress(rig, id, who, paint = true) {
  const s = SKIN_BY_ID[id] || SKIN_BY_ID.chef;
  const shirt = s.color || who.baseColor, rot = who.rotten, own = (c) => (rot && c && c === s.tone ? who.tone : c); // (0.97: gone Rotten: green all over)
  const q = {
    tone: rot ? who.tone : s.tone, shirt: own(shirt), accent: s.accent || mixHex(shirt, '#000000', 0.22), collar: s.collar || s.accent || mixHex(shirt, '#000000', 0.22), sleeves: s.sleeves || 'short', gloves: own(s.gloves),
    pants: own(s.belly) || '#35486e', boots: s.boots,
  };
  const cloth = !paint ? null : clothFor([s.id, q.shirt, rot ? 'r' : ''].join('|'), (p) => { p.base(q); s.cloth?.(p, q); });
  // (1.3) gone Rotten, the food goes mouldy too, and the light in it a sickly yellow-green
  const mats = Object.entries(s.mats), extra = rot ? mats.map(([k, m]) => (k === 'hole' ? ['#e6ff5a', m[1], 0, '#a8d010'] : k === 'cut' ? ['#33401a', 0.8] : [mixHex(m[0], who.tone, 0.55), Math.min(1, m[1] + 0.2), (m[2] || 0) * 0.4])) : mats.map(([, m]) => m);
  const grime = rot ? (c) => c && mixHex(c, who.tone, 0.4) : (c) => c; // (and their clothes are filthy)
  rig.setLook({ ...q, gloves: grime(q.gloves), boots: grime(q.boots), cloth, tint: rot ? '#bccb8c' : null, belt: s.belt, buckle: s.buckle, shoes: grime(s.shoes || who.shoes), soles: s.soles, laces: s.laces, socks: s.socks, glow: s.glow, rm: s.rm, extra });
  rig.setOutfit(costume(s.id, !(rot && s.id === 'chef'))); // (gone Rotten: the chef's hat is lost)
  return shirt;
}

export function randomSkinId() { return SKINS[(Math.random() * SKINS.length) | 0].id; }
