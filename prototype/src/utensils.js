// Support utensils (0.15, widened in 0.16): twenty food buffers. You carry one utensil at a
// time; it changes how every food you throw behaves, but the food always stays the projectile,
// keeps its own effect, and gets one boost at one cost. Art and copy match docs/utensils.
//
// How it plugs in:
//  - Actor._release() wraps each throw in beginRelease()/endRelease() (costs, heat, recovery).
//  - Projectiles.launch() asks transform() to rewrite the launch (split into pieces, speed up,
//    flatten, ...). Rewritten launches carry `u` (utensil id) and `x` (small numbers) so online
//    players see the same projectile.
//  - Projectiles call pre()/post() around a food's own impact, and step()/expire()/end().
//  - Zones (whisk vortex, mortar cloud, fryer fire, candy web), delivery boxes and loose
//    utensils lying on the floor live here too.
//
// Foods come in four shapes as far as utensils care:
//  - single: one food in flight (tomato, carrot, ice, soda, chili, jelly, cookie, pineapple, banana)
//  - roll:   rolled along the ground (cheese wheel, watermelon)
//  - pellet: volleys (a bunch of grapes is 8 pellets; blueberries fire 12 a second). Zone and
//            status effects ride on one pellet per throw (one blueberry in six) so a volley
//            isn't eight vortexes; plain boosts (speed, damage, bounces) apply to every pellet.
//  - peel:   the banana-peel trap. A few utensils change where it lands or what it leaves.
import * as THREE from 'three';
import { G, groundHeight, rand, clamp, forwardOf, raycastWorld, segPointDist2, table } from './core.js';

const r2 = (v) => Math.round(v * 100) / 100;
import { FOODS, makeFoodMesh } from './foods.js';
import { makeUtensilMesh } from './utensil-models.js';
import { Lunchbox } from './lunchbox.js';
import { Legends, BAL, streamVisuals, rootOf, mittFood } from './legendary.js';

const SINGLE = ['tomato', 'carrot', 'ice', 'soda', 'chili', 'jelly', 'cookie', 'pineapple', 'banana', 'cucumber'];
const ROLL = ['cheese', 'watermelon'];
const PELLET = ['grape', 'berry']; // projectile ids of the volley foods
const THROWN = [...SINGLE, ...ROLL, 'grapes', 'blueberry']; // everything you throw, by hotbar id
const WITH_PEEL = [...THROWN, 'peel'];
// (0.49) Firm foods (cut clean, grate into shreds, bonk off a spoon) and soft ones (squash and splat):
// the Knife, Spoon and Grater treat them differently. Everything else counts as soft.
const FIRM = new Set(['carrot', 'cheese', 'cookie', 'ice', 'pineapple', 'chili', 'cucumber']);
// projectile id -> hotbar food
const ROOT = { grape: 'grapes', berry: 'blueberry', melonchunk: 'watermelon', cheesechunk: 'cheese', bananaslice: 'banana', pinechunk: 'pineapple', cukeslice: 'cucumber' };
// Whole foods that are cut into a different kind of piece (a wheel can't be cut into wheels)
const PIECE = { cheese: 'cheesechunk', watermelon: 'melonchunk', banana: 'bananaslice', pineapple: 'pinechunk', cucumber: 'cukeslice' }; // (0.84: a cut cucumber is slices, not more rockets)
const FX_OF = { cucumber: 'cucumber', cukeslice: 'cukeslice', tomato: 'tomato', carrot: 'carrot', ice: 'ice', soda: 'soda', chili: 'fire', jelly: 'jelly', cookie: 'crumb', pineapple: 'pine', banana: 'banana', cheese: 'cheese', watermelon: 'melon', melonchunk: 'melon', grape: 'grape', berry: 'berry', cheesechunk: 'cheese', bananaslice: 'banana', pinechunk: 'pine' };
const TINT = { cucumber: '#7cc24a', cukeslice: '#7cc24a', tomato: '#e8321f', carrot: '#ff8a1c', ice: '#bfe9ff', soda: '#8a4a22', chili: '#ff3d00', jelly: '#5fd35a', cookie: '#c98a4c', pineapple: '#f2c230', banana: '#ffe14a', cheese: '#ffc93c', watermelon: '#f25a6a', melonchunk: '#f25a6a', grape: '#8e3fae', berry: '#4a52c8', cheesechunk: '#ffc93c', bananaslice: '#ffe14a', pinechunk: '#f2c230' };
// Mixer: which projectile's impact a second food adds
const MIX_IMPACT = { cucumber: 'cukeslice', tomato: 'tomato', carrot: 'carrot', ice: 'ice', soda: 'soda', chili: 'chili', cookie: 'cookie', jelly: 'jelly', grapes: 'grape', blueberry: 'berry', watermelon: 'melonchunk', cheese: 'cheesechunk', banana: 'bananaslice', pineapple: 'pinechunk' };

export const UTENSILS = [
  { id: 'knife', tip: '3 slices · hold to keep throwing · cuts through cheese shields', name: 'Knife', role: 'Rapid-Fire Chopper', color: '#ff5a3c', works: THROWN,
    buff: 'Slices your food into a fan of 3 that flies far and cuts straight through cheese shields. Firm foods (carrot, cookie, ice, chili, pineapple, cheese) cut clean and hit harder. A cheese wheel or watermelon is diced into 5 mini balls that roll out in a spread (grapes and berries split in two). Hold to keep throwing: fast with most foods, a full charge each time with a carrot.', trade: 'Uses 1 extra food per throw, each slice hits softer than a whole food, and the third slice into the same Titan hits softest.' },
  { id: 'ice-cream-machine', tip: 'Freezes on hit · leaves an ice patch', peelTip: 'Your peel lands on an ice patch', name: 'Ice Cream Machine', role: 'Cryo Converter', color: '#7fe3cf', works: WITH_PEEL,
    buff: 'Coats your food in soft-serve: it freezes whoever it hits and leaves an ice patch. A dropped peel gets an ice patch too.', trade: 'Takes half a second to churn, and the frozen shot flies slowly.' },
  { id: 'spoon', tip: '5-scoop cone · soft splats slow, firm bonks shove', name: 'Spoon', role: 'Shotgun Burst', color: '#8f9cff', works: THROWN,
    buff: 'Flings a heaped scoop as a tight cone of 5 dollops. Soft foods (tomato, jelly, soda, banana, melon, grapes, berries) splat and stick, slowing whoever they hit; firm foods bonk them and shove them back.', trade: 'Uses 1 extra food, and the dollops only fly a short way.' },
  { id: 'blow-torch', tip: 'Hold the throw 1 s to ignite', name: 'Blow Torch', role: 'Incendiary Charge', color: '#ff8a2a', works: THROWN,
    buff: 'Hold the throw for 1 s to set your food ablaze: a much harder hit plus 3 s of burning. Blueberries catch fire after 1 s of steady fire.', trade: 'You move at half speed while charging, and the torched food burns up 1 extra.' },
  { id: 'whisk', tip: 'Vortex where it lands', peelTip: 'Your peel gets a vortex that pulls enemies onto it', name: 'Whisk', role: 'Vortex Spinner', color: '#b98cff', works: WITH_PEEL,
    buff: 'Whips your food into a vortex where it lands that pulls enemies in and keeps hitting. Around a dropped peel, it drags them onto it.', trade: 'The throw flies slower and the vortex fades after 3 s.' },
  { id: 'blender', tip: 'A crooked juicy stream · slows you', name: 'Blender', role: 'Particle Stream', color: '#ff6a78', works: THROWN,
    buff: 'Purees your food into a stream of 7 droplets that slick the floor; every grape and blueberry splits into 3 droplets.', trade: 'It sprays crooked, more so the faster you throw: get close. You slow down while spraying, and it uses 1 extra food.' },
  { id: 'rolling-pin', tip: 'Bounces off walls · hits harder after a bounce', name: 'Rolling Pin', role: 'Kinetic Disc Ricochet', color: '#d9a464', works: THROWN,
    buff: 'Flattens your food into a fast disc that bounces off up to 2 walls and knocks back; after a bounce it hits 40% harder. Wheels and melons roll out faster.', trade: 'Hits a touch softer straight on, and after a bounce the disc can hit you too.' },
  { id: 'grater', tip: '8 shreds up close · cheese, ice, chili shreds bite', name: 'Grater', role: 'Flechette Cloud', color: '#ff9d3a', works: THROWN,
    buff: 'Shreds firm food into a fast, dense cloud of 8 shreds up close. Grated cheese sticks and slows, grated ice is a snow blast that chills (slows) on top of its freeze, grated chili burns. Soft food is too squishy to grate: it mushes into 5 blobs that leave slippery splats.', trade: 'Shreds fall apart after a few metres, and it uses 1 extra food.' },
  { id: 'spatula', tip: 'Every hit crits · harder off a wall', name: 'Spatula', role: 'Ricochet Crit', color: '#3fd0bf', works: THROWN,
    buff: 'Every hit is a critical hit (x1.5), and thrown food banks off one wall: then it hits for x1.75.', trade: 'A smaller hitbox and a slower throw: you have to aim it.' },
  { id: 'deep-fryer', tip: 'Sets targets on fire', peelTip: 'Your peel lands in an oil slick', name: 'Deep Fryer', role: 'Napalm Coater', color: '#ffb12a', works: WITH_PEEL,
    buff: 'Coats your food in hot oil: it sets targets on fire and leaves a burning slick. A dropped peel sits in an oil slick.', trade: 'The slick is slippery for you too, and frying too fast overheats it for 5 s.' },
  { id: 'mortar-and-pestle', tip: 'Lands right on your aim point', peelTip: 'Your peel lands on your aim point', name: 'Mortar & Pestle', role: 'Powder Mortar', color: '#9fc4e6', works: WITH_PEEL.filter((f) => f !== 'banana'),
    buff: 'Lobs your food high onto your aim point; it bursts into a lingering cloud of its effect. It even lobs a peel trap.', trade: 'The shell is slow to land, homing food stops homing, and the wind blows the cloud away.' },
  { id: 'toaster', tip: 'Bounces twice · pops you back', name: 'Toaster', role: 'Scorched Bounce', color: '#ff7a3a', works: THROWN,
    buff: 'Toasts your food crispy: it bounces twice, splashing and scorching each time. Rolled food leaves a scorched trail and burns. Every throw pops you back like toast out of a toaster: a hop backward, away from trouble.', trade: 'Each hit is softer, it stops after 2 bounces, and the pop back can throw you off a ledge.' },
  { id: 'cotton-candy-machine', tip: 'Sticky web where it lands', peelTip: 'Your peel lands in a sticky web', name: 'Cotton Candy Machine', role: 'Sticky Web', color: '#ff8fc8', works: WITH_PEEL,
    buff: 'Spins a sticky web where your food lands that slows and traps enemies; direct hits root. Works around a dropped peel too.', trade: 'The web takes a moment to set, and fire or water destroys it.' },
  { id: 'popcorn-popper', tip: 'Pops into pieces mid-air', name: 'Popcorn Popper', role: 'Cluster Burst', color: '#ffd23a', works: THROWN,
    buff: 'Your food pops mid-flight into 5 exploding pieces; a rolling wheel or melon pops into chunks.', trade: 'The fuse is short and the pieces scatter in random directions.' },
  { id: 'peeler', tip: 'Hit the same Titan again and again', name: 'Peeler', role: 'Layered Multi-Stage', color: '#9a6ef0', works: THROWN,
    buff: 'Each hit on the same Titan peels a layer: x0.7, x1.15, x1.6, then x2.1 damage (volleys peel a layer every 6 hits).', trade: 'Weak first hits, and after the last layer it needs 5 s to reset.' },
  { id: 'mixer', tip: 'Blends in a second food', name: 'Mixer', role: 'Hybrid Combiner', color: '#3fc9a8', works: THROWN,
    buff: 'Blends a second food from your hotbar into the throw: it lands with both effects. Any two foods mix.', trade: 'Uses 1 of the second food too, and takes longer to prep.' },
  { id: 'oven-mitt', tip: 'Power throw ready', peelTip: 'Hurls your peel far ahead', name: 'Oven Mitt', role: 'Power Throw', color: '#ff6f6f', works: WITH_PEEL,
    buff: 'Hurls your food 70% faster and further, straight through cheese shields. It can even throw a peel trap 18 m.', trade: 'Only every 3.5 s, and quick throws overheat it for 6 s.' },
  { id: 'pan', tip: 'Throw = swing: hits food back', name: 'Pan', role: 'Hits Food Back', color: '#a49bc4', works: WITH_PEEL, // (1.2: was: a slam that fired the alt)
    buff: 'Every throw also swings the Pan. Food flying at you is hit straight back at whoever threw it, 50% harder, and a Titan right in front of you is smacked away. It works with empty hands too: just press throw.', trade: 'It only guards your front, just as you swing, and needs 0.9 s between swings.' },
  // (0.54) The Legendary utensils: King of the Utensil puts two of them in the middle of the map.
  // Each is far stronger than any utensil above, and each rules a different part of a fight (see
  // legendary.js for the numbers and how they are kept even): area burn, melting one Titan, freezing
  // whoever is on the ground, chain explosions, (0.57) rain clouds over where it lands, a sniper shot. They still only buffer
  // the food in them: it's always that food that flies, splats and does what it does.
  { id: 'gold-torch', base: 'blow-torch', legendary: true, tip: 'Hold: a spiral cone of flame and food', name: 'Legendary Blow Torch', role: 'Spiral Flame Cone', color: '#7cf03a', works: THROWN,
    buff: 'Hold the throw for a spiralling cone of flame: everyone in it burns, while pieces of your food fly out along the spiral and hit as that food does. Mid-range, many Titans at once.', trade: 'The cone only reaches 11 m and is narrow: keep it on them. It burns a food every second.' },
  { id: 'gold-blender', base: 'blender', legendary: true, tip: 'Hold: a laser of liquefied food that ramps up', name: 'Legendary Blender', role: 'Ramping Juice Laser', color: '#19c8d6', works: THROWN,
    buff: 'Hold the throw for a laser of your food, liquefied. The longer it stays on the same Titan, the harder it hits: 14, then 40, then 120 damage a second. Melts the toughest Titan. One food lasts 3.5 s.', trade: 'A thin beam: it only hurts the Titan it touches, and the ramp starts over the moment it slips off.' },
  { id: 'gold-grater', base: 'grater', legendary: true, tip: 'A rain cloud of your food where it lands', name: 'Legendary Grater', role: 'Food Rain Clouds', color: '#7cf03a', works: THROWN,
    buff: 'Where your food lands or hits a Titan, a cloud of its colour gathers overhead and rains that food down for 3.5 s. A cloud goes after the Titan it hit, or the nearest one within 7 m, faster than they can walk, and every drop slows them a little. Up to 3 clouds at once.', trade: 'The rain is little pieces, spread over a 10 m circle, and a cloud is slower than a sprint: run out from under it. It reloads for 0.9 s.' },
  { id: 'gold-cream', base: 'ice-cream-machine', legendary: true, tip: 'Freeze wave where your food lands · jump it!', name: 'Legendary Ice Cream Machine', role: 'Freeze Shockwave', color: '#19c8d6', works: THROWN,
    buff: 'Every food you throw lands with a ring of ice that rolls out 9 m across the floor: everyone it catches on the ground is frozen solid.', trade: 'Only the wave freezes (not the food in the air), and a jump at the right moment clears it.' },
  { id: 'gold-mitt', base: 'oven-mitt', legendary: true, tip: 'Charge once, then 4 dead-straight shots (each food its own)', name: 'Legendary Oven Mitt', role: 'Charged Straight Shots', color: '#19c8d6', works: THROWN,
    buff: 'A click charges it for 0.8 s and loads 4 shots: the charge fires the first, then each click fires the next at once. Your food flies dead straight at 120 m/s, with no drop, until it hits something: 1.35 times the damage, and a shove. Each food shoots its own way: 14 rapid blueberries, 4 grape triple shots, 3 carrots that pierce, 2 heavy cheese or melon shots, 5 ice shots, 3 boomerang bananas.', trade: 'After the last shot it cools down for 2.2 s, then needs charging again: one Titan a shot, so make them count.' },
  { id: 'gold-popper', base: 'popcorn-popper', legendary: true, tip: 'Giant food · bursts 5 times over', name: 'Legendary Popcorn Popper', role: '5-Stage Cluster Cascade', color: '#7cf03a', works: THROWN,
    buff: 'Your food flies twice as big and bursts where it lands into mini versions of itself, which burst again, and again: five ever-faster rounds of explosions spreading out.', trade: 'The giant food is easy to see coming, it reloads for 1.1 s, and the outer rings take a moment: quick Titans get out.' },
];
export const UTENSIL_BY_ID = table(Object.fromEntries(UTENSILS.map((u) => [u.id, u])));
export const UTENSIL_IDS = UTENSILS.map((u) => u.id); // (the Legendary ones last: online kit codes count on the order)
export const LEGENDARY_IDS = UTENSILS.filter((u) => u.legendary).map((u) => u.id);
export const isLegendary = (id) => !!UTENSIL_BY_ID[id]?.legendary;
export const NORMAL_IDS = UTENSIL_IDS.filter((id) => !isLegendary(id)); // (what delivery boxes, loadouts and bots get)
export const KIT = 3; // utensils a Titan can carry
const REACH = 3.1; // metres: how near a utensil must be to pick it up (2.1)
export const FREE = KIT; // (0.71) the hand with no utensil in it: just your food (key 9, the plate's empty place)
export const utensilHeat = (id) => RULES[id]?.heat || null; // heat limits, for the HUD
export const randomUtensilId = () => NORMAL_IDS[(Math.random() * NORMAL_IDS.length) | 0];

// A utensil's picture as an <img> address (HUD, menus, box labels): of its 3D model, drawn by icons.js; until that's
// there a dot in its colour (1.2: it was the design sheet's flat drawing, with the old shapes and old abilities on it).
let drawIcon = null, whenDrawn = null;
export function setUtensilIcons(draw, when) { drawIcon = draw; whenDrawn = when; } // (when: call this once it's drawn, no hurry)
export const utensilIcon = (id) => drawIcon?.(id) || '';
const imgCache = {};
export function withArt(id, draw) { // draws the utensil art once it has loaded
  let e = imgCache[id];
  if (!e) {
    e = imgCache[id] = { img: new Image(), ready: false, waiting: [] };
    e.img.onload = () => { e.ready = true; for (const f of e.waiting) f(e.img); e.waiting.length = 0; };
    if (whenDrawn) whenDrawn(id, () => { e.img.src = utensilIcon(id); }); else e.img.src = utensilIcon(id);
  }
  if (e.ready) draw(e.img); else e.waiting.push(draw);
}
// ---------------------------------------------------------------------------- shared visuals
const SPHERE = new THREE.SphereGeometry(1, 16, 12);
const TORUS = new THREE.TorusGeometry(1, 0.32, 8, 22);
const ICO = new THREE.IcosahedronGeometry(1, 1);
const MAT = {
  cream: new THREE.MeshStandardMaterial({ color: '#fffaf2', roughness: 0.45, emissive: '#d8f3ff', emissiveIntensity: 0.25 }),
  flame: new THREE.MeshBasicMaterial({ color: '#ff6a1f', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
  oil: new THREE.MeshStandardMaterial({ color: '#ffc23a', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.4, depthWrite: false }),
  shield: new THREE.MeshBasicMaterial({ color: '#9fe8ff', transparent: true, opacity: 0.22, depthWrite: false }),
  hex: new THREE.MeshBasicMaterial({ color: '#6fd8f0', wireframe: true, transparent: true, opacity: 0.6 }),
  vortex: new THREE.MeshBasicMaterial({ color: '#b98cff', transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }),
  gold: new THREE.MeshBasicMaterial({ color: '#5ff0b0', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }), // (0.54) a Legendary's glow (0.55: lime and teal)
};
const col = (hex) => new THREE.Color(hex);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

function webTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.translate(128, 128);
  x.strokeStyle = 'rgba(214,240,255,0.95)'; x.lineWidth = 5; x.lineCap = 'round';
  x.shadowColor = 'rgba(159,214,255,0.9)'; x.shadowBlur = 8;
  const spokes = 10;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * 124, Math.sin(a) * 124); x.stroke();
  }
  for (const r of [30, 58, 86, 114]) {
    x.beginPath();
    for (let i = 0; i <= spokes; i++) {
      const a = (i / spokes) * Math.PI * 2, a0 = ((i - 0.5) / spokes) * Math.PI * 2;
      if (!i) x.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else x.quadraticCurveTo(Math.cos(a0) * r * 0.82, Math.sin(a0) * r * 0.82, Math.cos(a) * r, Math.sin(a) * r);
    }
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let WEB_MAT = null;

// ---------------------------------------------------------------------------- launch helpers
const clone = (o) => ({ ...o, pos: o.pos.clone(), vel: o.vel.clone() });
const radiusOf = (o) => o.radius ?? FOODS[o.food]?.radius ?? 0.35;
// (0.83) The Blender's spread: a crooked shot now and then (chance: base, else min), plus a bloom that grows
// by `step` with each shot in quick succession (up to max), and drains `decay` shots' worth a second.
// Angles in radians (0.15 is 9 degrees; max 0.45, 26). (0.88: more crooked: most shots now, further off,
// and the bloom builds faster and settles slower; it was 1 in 3 at up to 4 degrees, max 17)
export const BLOOM = { chance: 0.75, base: 0.15, min: 0.035, step: 0.07, max: 0.45, decay: 2, auto: 0.3 };
function jitter(v, s) {
  const L = v.length();
  v.x += rand(-s, s) * L; v.y += rand(-s, s) * L * 0.6; v.z += rand(-s, s) * L;
  return v.setLength(L);
}
// On a volley, only the lead pellet carries zone and status effects ("nf": no effect).
const lead = (q, I) => { if (I.kind === 'pellet' && !I.lead) q.x.nf = 1; return q; };
const isPellet = (p) => PELLET.includes(p.food);
function aimOf(a) {
  const d = a.aimDir.clone();
  if (d.lengthSq() < 1e-4) forwardOf(a.yaw, d);
  return d.normalize();
}
// (1.9.1) What an upgrade gave a throw (perks.js) stays with its pieces: a cut banana, cucumber, melon, cheese or pineapple lost it.
const UPS = ['kp', 'big', 'turret', 'more', 'quiet', 'bn', 'px', 'home', 'pin', 'bomb'];
// One piece of a cut-up food. Wheels, melons, bananas and pineapples become chunks thrown
// along the aim like any other food (a melon can't be cut into little rolling melons).
function piece(o, a, opts) {
  const pf = PIECE[o.food];
  let q;
  if (pf) {
    const dir = aimOf(a); dir.y += 0.08; dir.normalize();
    q = { food: pf, owner: o.owner, pos: a.handPos(), vel: dir.multiplyScalar(26), gravity: pf === 'bananaslice' ? 0.35 : 1, radius: FOODS[pf].radius, life: 4, spin: 9 };
    for (const k of UPS) if (o[k] !== undefined) q[k] = o[k];
  } else q = clone(o);
  if (opts.speed) q.vel.multiplyScalar(opts.speed);
  if (opts.jit) jitter(q.vel, opts.jit);
  if (opts.grav !== undefined) q.gravity = (q.gravity ?? 1) * opts.grav;
  q.radius = (q.radius ?? radiusOf(o)) * (opts.r ?? 0.75);
  if (opts.life) q.life = opts.life;
  q.delay = opts.delay || 0;
  q.x = { m: opts.m, sc: pf ? Math.min(1, opts.sc * 1.6) : opts.sc, pi: 1, ...(opts.x || {}) };
  return q;
}
function pieces(o, a, n, opts) {
  return Array.from({ length: n }, (_, i) => {
    const q = piece(o, a, { ...opts, delay: (opts.delay || 0) * i });
    if (q.food === 'pinechunk' && i % 2 === 0) q.x.sp = 1; // every other pineapple chunk plants spikes
    return q;
  });
}
// A high arc that comes down on `tgt` (Mortar & Pestle).
function arcTo(from, tgt, grav) {
  const g = G * grav;
  const dx = tgt.x - from.x, dz = tgt.z - from.z, dy = tgt.y - from.y;
  const h = Math.hypot(dx, dz), D = Math.min(70, h);
  const T = clamp(0.9 + D / 22, 1, 2.6);
  const k = D / Math.max(1e-3, h);
  return new THREE.Vector3((dx * k) / T, (dy + 0.5 * g * T * T) / T, (dz * k) / T);
}

// ---------------------------------------------------------------------------- per-utensil rules
// Each rule may define:
//  charge(a, food, U): { need, auto, over, slow } extra hold time for the throw
//  launch(o, a, rel, I): launch options (with `delay` for later pieces), or null for a plain throw.
//      I = { kind: 'single' | 'roll' | 'pellet', k: launch index in this throw, lead }
//  cost: extra food per boosted throw; rec: recovery multiplier; heat: overheating
//  released(a, U, rel): after a boosted throw (recoil, self-slow)
//  pre(p, hit, U): before the food's impact (return true to skip the food's own impact)
//  post(p, hit, U): after it; step(p, dt, U): every frame; expire(p, U): flight or roll ended
//  trap(a, pos, U): a banana peel is being dropped; may return a new spot for it
//  trapFx(a, pos, U): what the peel leaves where it lands (an ice patch, a vortex...): online it runs on
//    every game (the peel's 'p' event names the utensil)
const TORCH_HOLD = 1; // (0.95) the Blow Torch: seconds to set a food ablaze (at 1.6 a tomato still did half of what bare hands do)
const RULES = {
  // (0.54) The Legendary utensils (legendary.js does the work). lockFor: seconds before the next throw
  // (lockAuto: for rapid fire too); stream: held, not thrown (the torch and the blender).
  'gold-torch': {
    stream: true,
    post(p, hit) { if (p.x.tf && hit.actor?.alive) hit.actor.burn(1.5, p.owner, rootOf(p.food)); }, // (its flying pieces are on fire too)
  },
  'gold-blender': { stream: true },
  'gold-grater': { // (0.57) a rain cloud where the food lands (legendary.js)
    lockFor: BAL.grater.lock,
    launch(o, a, rel, I) {
      let gc = I.k === 0 && !rel.auto; // (a volley: its first piece makes the cloud)
      if (rel.auto) { const s = a.uState, t = a.game.time; if (t - (s.cloudAt ?? -9) >= BAL.grater.autoEvery) { s.cloudAt = t; gc = true; } } // (blueberries: one cloud-maker every 1.2 s)
      return [{ ...clone(o), x: gc ? { gc: 1 } : {} }];
    },
    pre(p, hit, U) { // a raindrop on the floor or a wall: a light splash
      if (!p.x.cr || !hit.world) return false;
      U.legend.drip(p, hit.point); p.done = true;
      return true;
    },
    post(p, hit, U) {
      if (p.x.gc) U.once(p, 'cloud', () => U.legend.cloud(hit.point, p.owner, rootOf(p.food), hit.actor));
      if (p.x.cr && hit.actor?.alive) hit.actor.addSticky(...BAL.grater.soak); // (0.67: soaked: a little slower under the rain)
    },
    expire(p, U) { if (p.x.gc) U.once(p, 'cloud', () => U.legend.cloud(p.pos, p.owner, rootOf(p.food), null)); },
  },
  'gold-mitt': { // (0.57) charge, then dead-straight shots (legendary.js). (0.61) A charge loads 3 shots: the
    // charge fires the first, then each click fires the next straight away (no charge); after the third it
    // cools down, and the next click charges it again.
    // (0.62) 4 shots a charge, or the food's own (MITT_FOOD: 14 rapid blueberries, 4 grape triple shots, 3 piercing
    // carrots, 2 heavy cheeses...). Loaded with one food: change food and the next click charges it afresh.
    charge: (a) => (a.uState.mittAmmo > 0 && a.uState.mittFood === rootOf(a.selected()?.id) ? null : { need: BAL.mitt.charge, auto: true }),
    lockFor: (a) => (a.uState.mittAmmo > 0 ? mittFood(a.uState.mittFood).gap : BAL.mitt.cd), lockAuto: true,
    launch(o, a, rel, I) {
      if (I.k > 0) return []; // (a volley of grapes: one shot, of its own pellets)
      const s = a.uState, root = rootOf(o.food);
      if (s.mittAmmo > 0 && s.mittFood === root) s.mittAmmo--;
      else { s.mittFood = root; s.mittAmmo = mittFood(root).shots - 1; }
      return a.game.utensils.legend.mittShots(o, a);
    },
    step(p, dt, U) { if (p.x.ms) U.legend.mittTrail(p, dt); },
    post(p, hit, U) { if (p.x.ms) U.once(p, 'hit', () => U.legend.mittHit(p, hit.point, hit.actor)); },
  },
  'gold-cream': {
    lockFor: BAL.cream.lock,
    launch: (o, a, rel, I) => [lead({ ...clone(o), vel: o.vel.clone().multiplyScalar(0.92), x: { lw: 1 } }, I)],
    post(p, hit, U) { if (!p.x.nf) U.once(p, 'wave', () => U.legend.wave(hit.point, p.owner, rootOf(p.food), isPellet(p) ? BAL.cream.pelletR : BAL.cream.r)); },
    expire(p, U) { if (!p.x.nf) U.once(p, 'wave', () => U.legend.wave(p.pos, p.owner, rootOf(p.food), isPellet(p) ? BAL.cream.pelletR : BAL.cream.r)); },
  },
  'gold-popper': {
    lockFor: BAL.popper.lock,
    launch(o, a, rel, I) {
      if (I.k > 0 && !rel.auto) return []; // (a volley is one giant grape)
      if (rel.auto) { const s = a.uState, t = a.game.time; if (t - (s.popAt ?? -9) < 0.6) return []; s.popAt = t; } // (blueberries: one giant every 0.6 s)
      const v = o.vel.clone().multiplyScalar(BAL.popper.speed); // (0.55: the food's own speed)
      const q = { ...clone(o), vel: v, radius: radiusOf(o) * BAL.popper.size, x: { cs: 0, sc: BAL.popper.size } };
      if (q.seek) q.turn = (q.turn || 1) * 0.6; // (a giant chili turns slowly)
      return [q];
    },
    // (0.62) a mini that hits a wall drops down it to the floor (it only ever bursts on the floor)
    pre(p, hit) {
      if (!p.x.cs || !hit.world || hit.top) return false;
      if (hit.from) p.pos.copy(hit.from);
      p.vel.x *= -0.15; p.vel.z *= -0.15;
      return true;
    },
    // the giant (or a mini, on the floor) bursts where it lands: the food's own splat first, then the blast and the next round
    post(p, hit, U) {
      U.once(p, 'pop', () => { if (!p.x.cs && FOODS[p.food].detonate) FOODS[p.food].detonate(p, U.game); U.legend.cascade(p, hit.point); });
      p.done = true;
    },
    expire(p, U) { U.once(p, 'pop', () => U.legend.cascade(p, p.pos)); },
  },
  knife: {
    cost: 1, rec: 0.8,
    // (0.95) three slices into one Titan at once: the third does 0.4 (counted on them, so it holds whoever throws)
    pre(p, hit, U) {
      const t = hit.actor;
      if (!t || !p.x.pi) return false;
      const now = U.game.time, L = t.sliced;
      if (!L || L.by !== p.owner || now - L.at > 0.15) t.sliced = { by: p.owner, at: now, n: 1 };
      else if (++L.n >= 3) U.game.dmgScale *= 0.4;
      return false;
    },
    launch(o, a, rel, I) {
      if (I.kind === 'pellet') return [0, 1].map(() => ({ ...clone(o), vel: jitter(o.vel.clone(), 0.035), x: { m: 0.6, sc: 0.8 } }));
      if (I.kind === 'roll') { // diced: a spread of mini cheese balls or mini melons rolling out along the floor
        const n = 5;
        return Array.from({ length: n }, (_, i) => {
          const q = clone(o), ang = (i - (n - 1) / 2) * 0.17;
          q.vel.applyAxisAngle(_up, ang).multiplyScalar(rand(0.95, 1.12));
          q.radius = (o.radius ?? 0.75) * 0.42; q.life = 4.5; q.delay = Math.abs(i - (n - 1) / 2) * 0.04;
          q.x = { m: 0.32, sc: 0.42, mb: 1 };
          return q;
        });
      }
      // sliced: three pieces fanned out side to side (the Blender fires a straight jet instead); firm food
      // cuts clean and hits harder. Every slice cuts through a cheese shield (see Projectiles._collide).
      const firm = FIRM.has(o.food);
      return pieces(o, a, 3, { m: firm ? 0.5 : 0.36, sc: 0.62, delay: 0.03 }).map((q, i) => { q.vel.applyAxisAngle(_up, (i - 1) * 0.11); return q; });
    },
  },
  'ice-cream-machine': {
    charge: () => ({ need: 0.5, auto: true }),
    launch: (o, a, rel, I) => [lead({ ...clone(o), vel: o.vel.clone().multiplyScalar(0.72), gravity: (o.gravity ?? 1) * 0.85, x: {} }, I)],
    post(p, hit, U) {
      if (p.x.nf) return;
      if (hit.actor?.alive) hit.actor.applyHardCC('frozen', 0.8);
      U.once(p, 'ice', () => U.icePatch(hit.point, p.owner, 5));
    },
    expire(p, U) { if (p.roll && !p.x.nf) U.once(p, 'ice', () => U.icePatch(p.pos, p.owner, 5)); },
    trapFx(a, pos, U) { U.icePatch(pos, a, 8); },
  },
  spoon: {
    cost: 1,
    launch(o, a, rel, I) {
      if (I.kind === 'pellet') { // a fuller, tighter spray along the aim
        const n = rel.auto || I.k % 2 === 0 ? 2 : 1, L = o.vel.length();
        return Array.from({ length: n }, () => ({ ...clone(o), vel: jitter(aimOf(a).setLength(L), 0.05), x: { m: 0.7, sc: 0.9, gl: 1 } }));
      }
      // soft food splats and sticks (slows), firm food bonks (a shove)
      return pieces(o, a, 5, { m: 0.4, sc: 0.55, jit: 0.11, life: 0.75, speed: 1.05, r: 0.7, x: FIRM.has(o.food) ? { wk: 1 } : { gl: 1 } });
    },
    post(p, hit) {
      const t = hit.actor;
      if (!t?.alive) return;
      if (p.x.gl) t.addSticky(isPellet(p) ? 0.04 : 0.09, 1.6); // (all slows together stop at 50%)
      if (p.x.wk) t.knock(_v.copy(p.vel).setY(0).normalize().multiplyScalar(2.6).setY(1.2)); // 5 bonks: about 13 m/s
    },
  },
  'blow-torch': {
    cost: 1,
    charge: () => ({ need: TORCH_HOLD, auto: false, slow: 0.5 }), // (0.95: was 3 s for x1.3: a quarter of bare hands)
    launch(o, a, rel) {
      const lit = rel.auto ? a.uState.fire >= TORCH_HOLD : rel.t >= TORCH_HOLD; // blueberries: after a second of steady fire
      return lit ? [{ ...clone(o), x: { m: rel.auto ? 1.1 : o.food === 'carrot' ? 1.8 : 2 } }] : null;
    },
    post(p, hit, U) {
      const g = U.game, pel = isPellet(p);
      if (hit.actor) hit.actor.burn(pel ? 1.5 : 3, p.owner, rootOf(p.food));
      g.fx.burst('fire', hit.point, pel ? 0.4 : 1.4);
      if (pel) return;
      if (!hit.actor) g.world.paintSplat(hit.point.x, hit.point.y, hit.point.z, 1.6, 'chili');
      g.sfx.play('sizzle', hit.point, 1.1);
    },
    expire(p, U) { if (p.roll) U.game.fx.burst('fire', p.pos, 1.2); },
  },
  whisk: {
    launch: (o, a, rel, I) => [lead({ ...clone(o), vel: o.vel.clone().multiplyScalar(0.78), x: {} }, I)],
    post(p, hit, U) { if (!p.x.nf) U.once(p, 'vortex', () => U.addZone('vortex', hit.point, p, 3, 5.5)); },
    expire(p, U) { if (p.roll && !p.x.nf) U.once(p, 'vortex', () => U.addZone('vortex', p.pos, p, 3, 5.5)); },
    trapFx(a, pos, U) { U.addZone('vortex', pos, { owner: a, food: 'banana' }, 3.5, 6.5); },
  },
  blender: {
    cost: 1,
    launch(o, a, rel, I) {
      // (0.83) not dead-on any more: some shots go a little crooked, and shots in quick succession more and
      // more so (the bloom builds with each, and settles when you stop for a moment): close up it still
      // hits, at mid range it sprays
      const s = a.uState, t = a.game.time;
      if (I.k === 0 || rel.auto) {
        s.bloom = Math.max(0, (s.bloom || 0) - (t - (s.bloomAt ?? t)) * BLOOM.decay) + (rel.auto ? BLOOM.auto : 1);
        s.bloomAt = t;
        const k = (Math.random() < BLOOM.chance ? BLOOM.base : BLOOM.min) + Math.min(BLOOM.max, Math.max(0, s.bloom - 1) * BLOOM.step);
        s.crook = [(Math.random() * 2 - 1) * k, (Math.random() * 2 - 1) * k * 0.45];
      }
      const bend = (list) => { const [yw, pt] = s.crook || [0, 0]; for (const q of list) { q.vel.applyAxisAngle(_up, yw); q.vel.y += Math.hypot(q.vel.x, q.vel.z) * pt; } return list; };
      if (I.kind === 'pellet') { // a juice jet
        // (0.95) 3 droplets a berry, a little apart round the same crooked aim (one missed far more often than not;
        // grapes, 8 at once, half as hard each: at 0.8 a bunch up close took two thirds of a Titan).
        // Online two of them are drawn here only: this game decides what a berry or a grape hits anyway (SHOOTER_DECIDES)
        return bend([0, 1, 2].map((i) => ({ ...clone(o), vel: jitter(aimOf(a).setLength(o.vel.length() * 1.1), i ? 0.05 : 0), delay: rel.auto ? 0 : I.k * 0.045, ...(i && a.game.online ? { local: true } : {}), x: { m: rel.auto ? 0.8 : 0.5, sc: 0.75, ...(I.lead && !i ? { sl: 1 } : {}) } })));
      }
      return bend(pieces(o, a, 7, { m: 0.25, sc: 0.45, jit: 0.025, delay: 0.055, speed: 1.15, grav: 0.7, r: 0.6, x: { sl: 1 } }));
    },
    released(a, U) { a.surfaceSlow = 0.4; a.surfaceSlowUntil = U.game.time + 0.8; },
    post(p, hit, U) { if (p.x.sl && hit.world && hit.top) U.stampGround(hit.point, 1.6, 'slick', 3); },
  },
  'rolling-pin': {
    launch(o, a, rel, I) {
      if (I.kind === 'roll') return [{ ...clone(o), vel: o.vel.clone().multiplyScalar(1.35), x: { m: 0.95, kb: 1 } }];
      if (I.kind === 'pellet') return [{ ...clone(o), vel: o.vel.clone().multiplyScalar(1.2), spin: 0, x: { m: 0.95, sc: [1.4, 0.45, 1.4], wb: 1, fl: 1 } }];
      return [{ ...clone(o), vel: o.vel.clone().multiplyScalar(1.35), gravity: (o.gravity ?? 1) * 0.45, spin: 0, x: { m: 0.95, sc: [1.5, 0.38, 1.5], wb: 2, fl: 1, kb: 1 } }];
    },
    post(p, hit) {
      if (hit.actor && p.x.kb) hit.actor.knock(_v.copy(p.vel).setY(0).normalize().multiplyScalar(8).setY(3));
    },
  },
  grater: {
    cost: 1,
    launch(o, a, rel, I) {
      if (I.kind === 'pellet') return [0, 1].map(() => ({ ...clone(o), vel: jitter(o.vel.clone().multiplyScalar(1.3), 0.12), life: 0.4, x: { m: 0.5, sc: 0.6, ...(I.lead ? { sl: 1 } : {}) } }));
      // soft food can't be grated: it squishes through as 5 slower blobs that leave slippery splats
      if (!FIRM.has(o.food)) return pieces(o, a, 5, { m: 0.36, sc: 0.5, jit: 0.13, life: 0.55, speed: 1.1, grav: 0.8, r: 0.65, x: { sl: 1 } });
      return pieces(o, a, 8, { m: 0.27, sc: 0.38, jit: 0.17, life: 0.34, speed: 1.5, grav: 0.4, r: 0.6, x: { gr: 1 } });
    },
    post(p, hit, U) {
      if (p.x.sl && hit.world && hit.top) U.stampGround(hit.point, 1.1, 'slick', 3);
      const t = hit.actor;
      if (!p.x.gr || !t?.alive) return;
      const root = ROOT[p.food] || p.food;
      if (root === 'cheese') t.addSticky(0.07, 2); // grated cheese clings
      else if (root === 'chili') t.burn(1.2, p.owner, root); // spicy dust
      else if (root === 'ice') t.addSticky(0.05, 1.5); // a snow blast chills (each shred still freezes, or shatters a freeze, as ice does)
    },
  },
  spatula: {
    rec: 1.3,
    launch(o, a, rel, I) {
      if (I.kind === 'roll') return [{ ...clone(o), x: { m: 1 } }];
      return [{ ...clone(o), radius: radiusOf(o) * 0.6, x: { m: 1, wb: 1 } }];
    },
    pre(p, hit, U) {
      if (!hit.actor) return false;
      U.game.dmgScale *= p.banked ? 1.75 : 1.5;
      if (!isPellet(p) || Math.random() < 0.3) U.game.floatText(hit.actor, 'CRIT!', 'crit');
      return false;
    },
  },
  'deep-fryer': {
    heat: { per: 1, perAuto: 0.15, max: 4, decay: 2.5, lock: 5 },
    launch: (o, a, rel, I) => (a.game.time < a.uState.overUntil ? null : [{ ...clone(o), x: I.kind === 'pellet' && !I.lead ? { ns: 1 } : {} }]),
    post(p, hit, U) {
      if (hit.actor) { hit.actor.burn(isPellet(p) ? 1.2 : 2, p.owner, rootOf(p.food)); return; }
      if (!p.x.ns) U.once(p, 'fire', () => U.fireSlick(hit.point, p));
    },
    expire(p, U) { if (p.roll) U.once(p, 'fire', () => U.fireSlick(p.pos, p)); },
    trapFx(a, pos, U) {
      if (U.stampGround(pos, 3.2, 'slick', 8) !== false) U.game.world.paintSplat(pos.x, pos.y, pos.z, 2.8, 'cheese');
      U.game.fx.spray('blobs', pos, 10, { speed: 3, up: 3, colors: [col('#ffc23a'), col('#ffe08a')], size: 0.12, life: 0.5 });
      U.game.sfx.play('sizzle', pos, 0.7);
    },
  },
  'mortar-and-pestle': {
    launch(o, a, rel, I) {
      const tgt = a.aimPoint.clone();
      if (I.kind === 'pellet') { tgt.x += rand(-1.8, 1.8); tgt.z += rand(-1.8, 1.8); }
      const grav = (o.gravity || 1) * 0.75;
      return [lead({ ...clone(o), vel: arcTo(o.pos, tgt, grav), gravity: grav, seek: null, turn: 0, retarget: 0, x: {} }, I)];
    },
    post(p, hit, U) { if (!p.x.nf) U.once(p, 'cloud', () => U.addZone('cloud', hit.point, p, 4, 3.5)); },
    expire(p, U) { if (p.roll && !p.x.nf) U.once(p, 'cloud', () => U.addZone('cloud', p.pos, p, 4, 3.5)); },
    trap(a, pos, U) { // lob the peel onto the aim point (up to 45 m away)
      const t = a.aimPoint, dx = t.x - a.pos.x, dz = t.z - a.pos.z, d = Math.hypot(dx, dz);
      const k = Math.min(1, 45 / Math.max(d, 1e-3));
      const x = a.pos.x + dx * k, z = a.pos.z + dz * k;
      const at = new THREE.Vector3(x, groundHeight(x, z, Math.max(t.y, a.pos.y) + 1), z);
      U.game.fx.spray('puffs', at, 8, { speed: 2, up: 1, colors: [col('#e3f6ff'), col('#ffffff')], size: 0.8, life: 0.6, grav: 0, grow: 1.2 });
      U.game.sfx.play('whirr', a.pos, 0.6);
      return at;
    },
  },
  toaster: {
    launch(o, a, rel, I) {
      if (I.kind === 'roll') return [{ ...clone(o), x: { m: 0.9, tr: 1 } }];
      return [{ ...clone(o), x: { m: 0.85, fb: 2, ...(I.kind === 'pellet' ? { ps: 1 } : {}) } }];
    },
    pre(p, hit, U) {
      const jel = p.food === 'jelly' && !(p.x.fb > 0) && p.bounces > 0; // (1.6.1: jelly keeps bouncing after those two: a splash each time)
      if (!(hit.world && hit.top && (p.x.fb > 0 || jel))) return false;
      const g = U.game, pt = hit.point;
      if (jel) p.bounces--; else p.x.fb--;
      g.splash(pt, 2.4, p.x.ps ? 3 : 12, p.owner, ROOT[p.food] || p.food, {});
      if (!p.x.ps || Math.random() < 0.3) g.world.paintSplat(pt.x, pt.y, pt.z, 1.4, 'soda');
      g.fx.burst('ember', pt, p.x.ps ? 0.4 : 1); if (!p.x.ps) g.fx.burst('dust', pt, 0.6);
      if (!p.x.ps) g.sfx.play('sizzle', pt, 0.6);
      p.pos.y = pt.y + p.radius + 0.05;
      p.vel.y = Math.abs(p.vel.y) * 0.55 + 5;
      p.x.m *= 0.85;
      return true; // keeps flying
    },
    post(p, hit) { if (hit.actor && p.x.tr) hit.actor.burn(1.5, p.owner, rootOf(p.food)); },
    // (0.63, from the old Colander's recoil) a throw pops you back: a hop backward, away from where you aim.
    // (0.64) It never stacks: a pop only tops your backward speed up to 7 m/s (with a little hop from the
    // ground), at most one every 0.5 s; rapid fire is a gentle drift (up to 2.5 m/s back).
    released(a, U, rel) {
      const g = U.game, s = a.uState, back = _w.copy(a.aimDir).setY(0);
      if (back.lengthSq() < 1e-4) forwardOf(a.yaw, back);
      back.normalize().negate();
      const along = a.vel.x * back.x + a.vel.z * back.z; // (how fast you're already going backward)
      if (rel.auto) {
        const k = Math.min(1, 2.5 - along);
        if (k > 0.05) a.knock(back.multiplyScalar(k).setY(0));
        return;
      }
      if (g.time < (s.popAt || 0)) return;
      s.popAt = g.time + 0.5;
      const add = 7 - Math.max(0, along);
      if (add <= 0.5) return;
      a.knock(back.multiplyScalar(add).setY(a.onGround ? 3.5 : 0));
      g.fx.burst('ember', a.pos, 0.4); g.sfx.play('dodge', a.pos, 0.5);
    },
    step(p, dt, U) { // a toasted wheel scorches the floor it rolls over
      if (!p.x.tr || !p.roll) return;
      p.uScorch = (p.uScorch || 0) - dt;
      if (p.uScorch > 0) return;
      p.uScorch = 0.22;
      const gy = groundHeight(p.pos.x, p.pos.z, p.pos.y);
      U.game.world.paintSplat(p.pos.x, gy, p.pos.z, p.radius * 1.3, 'soda');
      U.game.fx.burst('ember', _v.set(p.pos.x, gy + 0.2, p.pos.z), 0.5);
    },
  },
  'cotton-candy-machine': {
    launch: (o, a, rel, I) => [lead({ ...clone(o), x: {} }, I)],
    post(p, hit, U) {
      if (p.x.nf) return;
      if (hit.actor?.alive) hit.actor.applyHardCC('rooted', 0.8);
      U.once(p, 'web', () => U.addZone('web', hit.point, p, 5.5, 3.2));
    },
    expire(p, U) { if (p.roll && !p.x.nf) U.once(p, 'web', () => U.addZone('web', p.pos, p, 5.5, 3.2)); },
    trapFx(a, pos, U) { U.addZone('web', pos, { owner: a, food: 'banana' }, 8, 3.4); },
  },
  'popcorn-popper': {
    launch(o, a, rel, I) {
      if (I.kind === 'pellet' && !I.lead) return null;
      return [{ ...clone(o), x: { pa: rand(0.4, 0.6) } }];
    },
    step(p, dt, U) { if (p.x.pa && p.life >= p.x.pa) U.pop(p); },
    post(p, hit, U) {
      if (!p.x.pp) return;
      U.game.explode(hit.point, 1.8, 6, p.owner, ROOT[p.food] || p.food, 4);
      U.game.fx.burst('fire', hit.point, 0.4);
    },
  },
  peeler: {
    launch: (o, a, rel, I) => [{ ...clone(o), x: I.kind === 'pellet' ? { pe: 1 } : {} }],
    pre(p, hit, U) {
      if (!hit.actor) return false;
      const g = U.game, pl = p.owner.uState.peel, t = g.time;
      if (t < pl.cdUntil) { g.dmgScale *= 0.7; return false; }
      let up = false;
      if (pl.target !== hit.actor || t > pl.until) { pl.target = hit.actor; pl.layer = 0; pl.hits = 0; }
      else if (!p.x.pe || ++pl.hits >= 6) { pl.layer++; pl.hits = 0; up = true; } // a volley peels a layer every 6 hits
      pl.until = t + 6;
      g.dmgScale *= [0.7, 1.15, 1.6, 2.1][pl.layer];
      if (up) g.floatText(hit.actor, pl.layer === 3 ? 'PEELED!' : `LAYER ${pl.layer + 1}`, 'crit');
      if (pl.layer >= 3) { pl.cdUntil = t + 5; pl.target = null; pl.layer = 0; }
      return false;
    },
  },
  mixer: {
    charge: (a, food, U) => (U.mixSlot(a) >= 0 ? { need: 0.7, auto: true } : null),
    launch(o, a, rel, I) {
      if (!rel.mx || (I.kind === 'pellet' && !I.lead)) return null;
      return [{ ...clone(o), x: { mx: rel.mx } }];
    },
    post(p, hit, U) {
      const mx = p.x.mx;
      if (!mx || !FOODS[mx]?.impact) return;
      U.once(p, 'mix', () => {
        if (p.uAgain) U.game.dmgScale *= 0.5; // (1.6.1: jelly's later bounces: the second food again, half as hard)
        if (mx === 'carrot' && !hit.actor) { U.game.fx.burst('carrot', hit.point); return; } // carrots stick in walls: skip the decor
        const q = { ...p, food: mx, hitSet: new Set(), x: {}, u: '', charge: 1, bounces: 0, phase: 'out', mesh: p.mesh };
        FOODS[mx].impact(q, { ...hit, point: hit.point.clone() }, U.game);
      });
    },
  },
  'oven-mitt': {
    heat: { per: 1, perAuto: 0.08, max: 3, decay: 7, lock: 6, cd: 3.5 },
    launch(o, a, rel) {
      const s = a.uState, t = a.game.time;
      if (t < s.overUntil) return null;
      if (rel.auto) return [{ ...clone(o), vel: o.vel.clone().multiplyScalar(1.5), x: { m: 1 } }];
      if (t < s.cdUntil) return null;
      return [{ ...clone(o), vel: o.vel.clone().multiplyScalar(1.7), gravity: (o.gravity ?? 1) * 0.55, x: { m: 1.1 } }];
    },
    trap(a, pos, U) { // hurl the peel up to 18 m ahead
      const s = a.uState, t = U.game.time;
      if (t < s.overUntil || t < s.cdUntil) return pos;
      const f = forwardOf(a.yaw, new THREE.Vector3());
      const d = Math.max(1.6, Math.min(18, raycastWorld(_c.set(a.pos.x, a.pos.y + 1, a.pos.z), f, 18) - 1));
      const x = a.pos.x + f.x * d, z = a.pos.z + f.z * d;
      s.cdUntil = t + 3.5;
      U.game.sfx.play('throw', a.pos, 1.2);
      return new THREE.Vector3(x, groundHeight(x, z, a.pos.y + 1), z);
    },
  },
  pan: {}, // (panSwing)
};
// again: s between swings; window: s it meets food for; guard, reach: m; cone: how far to the side (cosine)
const PAN = { again: 0.9, window: 0.4, guard: 2, reach: 3.4, cone: 0.3, dmg: 24, shove: 19, back: 1.5 };
const FOOD_OF = (id) => ROOT[id] || id, _pf = new THREE.Vector3();

// ---------------------------------------------------------------------------- delivery boxes
const BOX_W = 2.4, BOX_H = 1.9, MAX_BOXES = 6, DROP_FROM = 55, FALL_SPEED = 7;
let BOX_GEO = null, CHUTE_GEO = null, CHUTE_MAT = null, STRING_MAT = null, BEAM_GEO = null, BOX_TOP = null, BOX_TAPE = null;
const boxSides = {};
function cardboard(x, w, h) {
  x.fillStyle = '#c8955a'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { // fibres
    x.fillStyle = Math.random() < 0.5 ? 'rgba(120,80,40,0.10)' : 'rgba(255,230,190,0.10)';
    x.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 1);
  }
  x.strokeStyle = 'rgba(90,55,25,0.55)'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6);
}
function boxSide(id) { // cardboard with packing tape and a label showing the utensil inside
  if (boxSides[id]) return boxSides[id];
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  cardboard(x, 256, 256);
  x.fillStyle = 'rgba(214,176,112,0.85)'; x.fillRect(0, 0, 256, 34); // tape over the lid edge
  x.fillStyle = '#fffaf0';
  x.beginPath(); if (x.roundRect) x.roundRect(46, 52, 164, 174, 14); else x.rect(46, 52, 164, 174); x.fill();
  x.strokeStyle = UTENSIL_BY_ID[id].color; x.lineWidth = 6; x.stroke();
  x.fillStyle = '#2b1633'; x.font = '900 17px "Bagel Fat One", "Arial Black", sans-serif'; x.textAlign = 'center';
  x.fillText('SPECIAL DELIVERY', 128, 214);
  x.fillStyle = '#2b1633'; // "this way up" arrows
  for (const ax of [18, 238]) { x.beginPath(); x.moveTo(ax, 70); x.lineTo(ax - 10, 86); x.lineTo(ax + 10, 86); x.fill(); x.fillRect(ax - 3, 86, 6, 16); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  withArt(id, (img) => { x.drawImage(img, 60, 50, 136, 136); tex.needsUpdate = true; });
  return (boxSides[id] = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
}
function boxTop() {
  if (BOX_TOP) return BOX_TOP;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  cardboard(x, 128, 128);
  x.fillStyle = 'rgba(214,176,112,0.9)'; x.fillRect(48, 0, 32, 128);
  x.strokeStyle = 'rgba(90,55,25,0.6)'; x.lineWidth = 2; x.beginPath(); x.moveTo(64, 0); x.lineTo(64, 128); x.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (BOX_TOP = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
}
function chuteMat() {
  if (CHUTE_MAT) return CHUTE_MAT;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const x = c.getContext('2d');
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#fffaf2' : '#e2483a'; x.fillRect(i * 16, 0, 16, 32); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (CHUTE_MAT = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide }));
}

// ---------------------------------------------------------------------------- the manager
export class Utensils {
  constructor(game) {
    this.game = game;
    this.pickups = []; this.zones = []; this.pending = []; this.boxes = [];
    this.nextDrop = 0;
    this.attachPool = {};
    this.legend = new Legends(this); // (0.54) the Legendary utensils' streams, waves and cascades
    this.lunch = new Lunchbox(this); // (0.95) the Golden Lunchbox, and the clock on what's in it
  }

  // (0.95) The Golden Lunchbox on the map: { pos, falling, lands, holder, progress }, or null.
  get goldBox() { return this.lunch.box; }

  // ------------------------------------------------------------------ actors
  static freshState() {
    return { heat: 0, overUntil: 0, cdUntil: 0, fire: 0, autoAt: -9, shots: 0, lastOrb: 0, peel: { target: null, layer: 0, hits: 0, until: 0, cdUntil: 0 } };
  }

  static FREE_SLOT = FREE;
  // A Titan carries up to KIT utensils; `a.utensil` / `a.uState` are always the one in hand.
  static emptyKit(a) {
    a.utensils = new Array(KIT).fill(null);
    a.uStates = [...a.utensils, null].map(() => Utensils.freshState()); // (0.71: and one for food only)
    a.uSel = 0; a.utensil = null; a.uState = a.uStates[0]; a.uLast = 0;
  }

  // Take a utensil in hand (an empty slot just shows empty hands; 0.71: FREE puts them all away: food only).
  select(a, i) {
    if (!a.utensils || i < 0 || i > FREE || i === a.uSel) return;
    const was = a.utensil;
    if (a.uSel < KIT && a.utensils[a.uSel]) a.uLast = a.uSel; // (the last one you held)
    a.uStates[i] ||= Utensils.freshState();
    a.uSel = i; a.utensil = i === FREE ? null : a.utensils[i]; a.uState = a.uStates[i];
    if (was !== a.utensil && a.charging) { a.charging = false; a.chargeT = 0; } // no carrying a charge over to another utensil
    if (i === FREE && was && a === this.game.player) this.game.hud.toast('Food only: no utensil');
  }
  // R: the next utensil you carry, then food only, then round again
  cycle(a, dir) {
    if (!a.utensils) return;
    const order = [...a.utensils.map((id, i) => (id ? i : -1)).filter((i) => i >= 0), FREE];
    if (order.length < 2) return;
    const cur = order.indexOf(a.uSel);
    this.select(a, order[cur < 0 ? (dir > 0 ? 0 : order.length - 1) : (cur + dir + order.length) % order.length]);
  }

  // Add a utensil to the kit: an empty slot first (taken in hand if the hand is empty), otherwise
  // it swaps out the one in hand. Returns the swapped-out id, null, or false if already carried.
  give(a, id) {
    if (!UTENSIL_BY_ID[id]) return false;
    if (!a.utensils) Utensils.emptyKit(a);
    if (a.utensils.includes(id)) return false;
    if (isLegendary(id) && a.utensils.some(isLegendary)) return false; // (0.54) one Legendary at a time
    // (0.71) food only: a new utensil goes in an empty slot and stays put away; the kit full, only a Legendary
    // gets a place (the one you held last, which drops)
    const free = a.uSel === FREE;
    let i = free ? a.utensils.indexOf(null) : a.utensils[a.uSel] ? a.utensils.indexOf(null) : a.uSel;
    if (free && i < 0) { if (!isLegendary(id)) return false; i = a.uLast ?? 0; }
    const swap = (!free && i < 0) || (free && !!a.utensils[i]);
    if (!free && i < 0) i = a.uSel;
    if (swap && isLegendary(a.utensils[i]) && this.lunch.timed) i = a.utensils.findIndex((u) => !isLegendary(u)); // (0.95: the Legendary stays: it's on the clock)
    const old = a.utensils[i];
    a.utensils[i] = id; a.uStates[i] = Utensils.freshState();
    if (isLegendary(id)) this.lunch.lend(a, i, this.unboxing); // (0.95)
    if (i === a.uSel) { a.utensil = id; a.uState = a.uStates[i]; a.charging = false; }
    else if (isLegendary(id)) this.select(a, i); // (0.54) a Legendary goes straight into your hand
    if (a === this.game.player) {
      const u = UTENSIL_BY_ID[id];
      const how = i === a.uSel ? u.role : this.game.input?.isTouch ? 'turn the utensil plate to use it' : `press ${i + 6} to use it`;
      this.game.hud.toast(`${u.name}: ${how}`);
    }
    return swap ? old : null;
  }

  // (0.73) The aim preview: how the utensil in hand changes the flight of a throw `o` (the food's own, before the
  // utensil), with no side effects (no ammo, no cooldowns, no sounds). The same rules as the launches above:
  // [{ pos, vel, gravity, life, wb (wall bounces), fb (floor bounces) }], one per path worth drawing.
  previewPaths(a, o) {
    const id = a.utensil, root = ROOT[o.food] || o.food, g = this.game, t = g.time, s = a.uState || {};
    const base = { pos: o.pos.clone(), vel: o.vel.clone(), gravity: o.gravity ?? 1, life: o.life ?? 6, wb: 0, fb: 0 };
    const R = id && RULES[id];
    if (!R || R.stream || !UTENSIL_BY_ID[id].works.includes(root)) return [base];
    const kind = ROLL.includes(o.food) ? 'roll' : PELLET.includes(o.food) ? 'pellet' : 'single';
    const v = base.vel, scale = (k, gk = 1) => { v.multiplyScalar(k); base.gravity *= gk; return [base]; };
    const asPiece = (opts) => { // what pieces() makes of it (a wheel or melon: its chunks), without the jitter
      const pf = PIECE[o.food];
      const q = pf ? { ...base, pos: a.handPos(), vel: (() => { const d = aimOf(a); d.y += 0.08; return d.normalize().multiplyScalar(26); })(), gravity: pf === 'bananaslice' ? 0.35 : 1, life: 4 } : { ...base, vel: base.vel.clone() };
      if (opts.speed) q.vel.multiplyScalar(opts.speed);
      if (opts.grav !== undefined) q.gravity *= opts.grav;
      if (opts.life) q.life = opts.life;
      return q;
    };
    switch (id) {
      case 'gold-mitt': { // dead straight, at the aim point
        const d = a.aimPoint && a.aimPoint.distanceToSquared(base.pos) > 1 ? a.aimPoint.clone().sub(base.pos).normalize() : aimOf(a);
        return [{ ...base, vel: d.multiplyScalar(BAL.mitt.speed), gravity: 0, life: BAL.mitt.life }];
      }
      case 'gold-cream': return scale(0.92);
      case 'gold-popper': return scale(BAL.popper.speed);
      case 'ice-cream-machine': return scale(0.72, 0.85);
      case 'whisk': return scale(0.78);
      case 'oven-mitt':
        if (t < (s.overUntil || 0)) return [base];
        if (o.auto) return scale(1.5);
        return t < (s.cdUntil || 0) ? [base] : scale(1.7, 0.55);
      case 'rolling-pin':
        if (kind === 'roll') return scale(1.35);
        if (kind === 'pellet') { v.multiplyScalar(1.2); base.wb = 1; return [base]; }
        v.multiplyScalar(1.35); base.gravity *= 0.45; base.wb = 2; return [base];
      case 'spatula': if (kind !== 'roll') base.wb = 1; return [base];
      case 'toaster': if (kind !== 'roll') base.fb = 2; return [base];
      case 'mortar-and-pestle': { // a high lob that comes down on the aim point
        const tgt = a.aimPoint ? a.aimPoint.clone() : base.pos.clone().addScaledVector(aimOf(a), 20);
        base.gravity *= 0.75; base.vel = arcTo(base.pos, tgt, base.gravity); return [base];
      }
      case 'blender':
        if (kind === 'pellet') return [{ ...base, vel: aimOf(a).setLength(v.length() * 1.1) }];
        return [asPiece({ speed: 1.15, grav: 0.7 })];
      case 'knife':
        if (kind === 'pellet') return [base];
        if (kind === 'roll') return [-2, 0, 2].map((k) => ({ ...base, vel: v.clone().applyAxisAngle(_up, k * 0.17).multiplyScalar(1.03), life: 4.5 }));
        return [-1, 0, 1].map((k) => { const q = asPiece({}); q.vel.applyAxisAngle(_up, k * 0.11); return q; }); // a fan of 3
      case 'spoon':
        if (kind === 'pellet') return [{ ...base, vel: aimOf(a).setLength(v.length()) }];
        return [asPiece({ speed: 1.05, life: 0.75 })]; // (a scoop: it falls apart after 0.75 s)
      case 'grater':
        if (kind === 'pellet') return [{ ...base, vel: v.multiplyScalar(1.3), life: 0.4 }];
        return [FIRM.has(o.food) ? asPiece({ speed: 1.5, grav: 0.4, life: 0.34 }) : asPiece({ speed: 1.1, grav: 0.8, life: 0.55 })];
      case 'popcorn-popper': base.life = Math.min(base.life, 0.5); return [base]; // (it pops in mid-air)
      default: return [base];
    }
  }

  // (0.83) the Knife: hold to rapid-fire (not a peel; 0.95: nor a carrot, which charges up in full each time)
  rapid(a, foodId) { return a.utensil === 'knife' && foodId !== 'peel' && !this.autoCharge(a, foodId) && this.works(a, foodId); }
  // (0.95) Held, it charges in full, throws by itself and charges again (the Knife with a carrot: actors.js)
  autoCharge(a, foodId) { return a.utensil === 'knife' && foodId === 'carrot'; }
  works(a, foodId) {
    const u = a.utensil && UTENSIL_BY_ID[a.utensil];
    return !!u && u.works.includes(foodId);
  }

  // What the HUD says under the utensil name.
  status(a) {
    const u = a.utensil && UTENSIL_BY_ID[a.utensil];
    if (!u) return '';
    const t = this.game.time, s = a.uState, slot = a.selected();
    if (t < s.overUntil) return `Overheated: ${Math.ceil(s.overUntil - t)} s`;
    if (u.id === 'pan') return u.tip;
    if (!slot) return u.tip;
    if (!u.works.includes(slot.id)) return `No effect on ${FOODS[slot.id].name}`;
    if (slot.id === 'peel') return u.peelTip || u.tip;
    const food = FOODS[slot.id];
    if (u.legendary) { const s = this._legendStatus(a, u, food, false) || u.tip, n = this.lunch.left(a); return n ? `${Math.ceil(n)} s left · ${s}` : s; }
    const firing = t - s.autoAt < 0.3;
    if (food.auto && u.id === 'blow-torch') return firing && s.fire >= TORCH_HOLD ? 'Berries ablaze!' : firing ? `Keep firing: ${s.fire.toFixed(1)} / ${TORCH_HOLD} s` : `Keep firing ${TORCH_HOLD} s to ignite`;
    if (u.id === 'oven-mitt' && !food.auto && t < s.cdUntil) return `Power throw in ${Math.ceil(s.cdUntil - t)} s`;
    if (u.id === 'peeler' && t < s.peel.cdUntil) return `Re-peel in ${Math.ceil(s.peel.cdUntil - t)} s`;
    if (u.id === 'mixer') { const i = this.mixSlot(a); return i < 0 ? 'Carry a second food to mix' : `Mixing in ${FOODS[a.inv[i].id].name}`; }
    const R = RULES[u.id];
    if (R.heat) return `${u.tip} · heat ${'●'.repeat(Math.round(s.heat))}${'○'.repeat(Math.max(0, R.heat.max - Math.round(s.heat)))}`;
    const c = this.chargeRule(a, food);
    if (c && a.charging) {
      if (c.over && a.chargeT > c.need) return a.chargeT > c.over - 0.5 ? 'Let go! About to pop' : 'Charged: let go';
      return a.chargeT >= c.need ? 'Charged: let go' : `Charging ${a.chargeT.toFixed(1)} / ${c.need} s`;
    }
    return u.tip || u.role;
  }

  // The in-play HUD's short version: only what needs attention right now (null: nothing to say).
  brief(a) {
    const u = a.utensil && UTENSIL_BY_ID[a.utensil];
    if (!u) return null;
    const t = this.game.time, s = a.uState, slot = a.selected();
    if (t < s.overUntil) return { text: `Overheated ${Math.ceil(s.overUntil - t)}`, warn: true };
    if (u.id === 'pan') return slot ? null : { text: 'throw = swing' }; // (1.2)
    if (!slot) return null;
    if (!u.works.includes(slot.id)) return { text: 'No effect', warn: true };
    const food = FOODS[slot.id];
    if (u.legendary) { // (0.95: and how long it still has)
      const s = this._legendStatus(a, u, food, true), n = Math.ceil(this.lunch.left(a));
      return n ? { text: s ? `${n} s · ${s}` : `${n} s left`, warn: n <= 5 } : s ? { text: s } : null;
    }
    if (food.auto && u.id === 'blow-torch' && t - s.autoAt < 0.3) { const k = Math.floor((s.fire / TORCH_HOLD) * 3); return k >= 3 ? { text: 'Ablaze!' } : { text: `Ignite ${'●'.repeat(k)}${'○'.repeat(3 - k)}` }; }
    if (u.id === 'oven-mitt' && !food.auto && t < s.cdUntil) return { text: `Mitt ${Math.ceil(s.cdUntil - t)}` };
    if (u.id === 'peeler' && t < s.peel.cdUntil) return { text: `Re-peel ${Math.ceil(s.peel.cdUntil - t)}` };
    if (u.id === 'mixer' && this.mixSlot(a) < 0) return { text: 'Needs a 2nd food', warn: true };
    const R = RULES[u.id];
    if (R.heat && s.heat >= 0.5) return { text: `${'●'.repeat(Math.round(s.heat))}${'○'.repeat(Math.max(0, R.heat.max - Math.round(s.heat)))}`, warn: s.heat > R.heat.max - 1 };
    const c = this.chargeRule(a, food);
    if (c && a.charging && c.over && a.chargeT > c.over - 0.5) return { text: 'Let go!', warn: true };
    return null;
  }

  // Extra hold time the utensil asks for (null: none).
  chargeRule(a, food) {
    const id = a.utensil;
    if (!id || !food || food.auto) return null;
    const slot = a.selected();
    if (!slot || slot.id === 'peel' || !UTENSIL_BY_ID[id].works.includes(slot.id)) return null;
    const r = RULES[id].charge;
    return r ? r(a, food, this) : null;
  }

  // Called every frame while the throw is held.
  whileCharging(a, food, c) {
    if (a.utensil === 'gold-mitt' && c) this.legend.mittCharge(a, clamp(a.chargeT / c.need, 0, 1)); // (0.57: the Mitt's charge gathers in the hand)
    if (!c?.over || a.chargeT < c.over) return false;
    const g = this.game; // overcharged: it pops in your hand
    g.damage(a, 20, a, ROOT[a.selected()?.id] || a.selected()?.id || 'soda');
    a.knock(_v.set(rand(-3, 3), 6, rand(-3, 3)));
    g.fx.burst('fire', a.handPos(_c), 1.2);
    g.fx.spray('puffs', _c, 10, { speed: 4, up: 3, colors: [col('#fff3a8'), col('#ffd23a')], size: 0.8, life: 0.5, grav: 0, grow: 1.6 });
    g.sfx.play('boom', a.pos, 0.7);
    g.floatText(a, 'OVERCHARGED!', 'slip');
    a.consume(1);
    a.charging = false; a.chargeT = 0;
    a.recoverUntil = g.time + 0.8;
    return true;
  }

  // How long a bot should hold the throw so its utensil does something.
  botHold(a, food) {
    const c = this.chargeRule(a, food);
    if (!c) return 0;
    return c.over ? c.need + 0.4 : c.need + 0.07;
  }

  mixSlot(a) {
    const sel = a.selected();
    if (!sel) return -1;
    for (let i = 0; i < a.inv.length; i++) {
      const s = a.inv[i];
      if (i !== a.sel && s && s.id !== sel.id && MIX_IMPACT[s.id] && (s.inf || s.count > 0)) return i;
    }
    return -1;
  }

  beginRelease(a, food, chargeT) {
    const slot = a.selected(), s = a.uState, t = this.game.time;
    const rel = { t: chargeT, used: false, mx: null, mxSlot: -1, food: slot?.id, k: 0, auto: !!food.auto, lead: true };
    if (food.auto && s) { // blueberries: track steady fire and pick the lead berry (one in six)
      if (t - s.autoAt < 0.25) s.fire += t - s.autoAt; else { s.fire = 0; s.lastOrb = 0; }
      s.autoAt = t;
      s.shots = (s.shots + 1) % 6;
      rel.lead = s.shots === 1;
    }
    if (a.utensil === 'mixer') { const i = this.mixSlot(a); if (i >= 0) { rel.mxSlot = i; rel.mx = MIX_IMPACT[a.inv[i].id]; } }
    a.uRel = rel;
  }

  // Returns the recovery multiplier for this throw.
  endRelease(a) {
    const rel = a.uRel;
    a.uRel = null;
    if (!rel || !rel.used) return 1;
    const R = RULES[a.utensil], s = a.uState, t = this.game.time;
    const cost = typeof R.cost === 'function' ? R.cost(a, rel) : R.cost;
    if (cost) a.consume(cost);
    const lock = typeof R.lockFor === 'function' ? R.lockFor(a, rel) : R.lockFor;
    a.uLock = lock && (!rel.auto || R.lockAuto) ? lock : 0; // (Actor._release waits this long for the next throw)
    if (a.uLock) s.cdUntil = t + a.uLock;
    if (R.released) R.released(a, this, rel);
    if (rel.mxSlot >= 0) {
      const m = a.inv[rel.mxSlot];
      if (m && !m.inf) { m.count--; if (m.count <= 0) a.inv[rel.mxSlot] = null; }
    }
    if (R.heat) {
      s.heat = Math.min(R.heat.max, s.heat + (rel.auto ? R.heat.perAuto ?? R.heat.per : R.heat.per));
      if (R.heat.cd && !rel.auto) s.cdUntil = t + R.heat.cd;
      if (s.heat >= R.heat.max) {
        s.overUntil = t + R.heat.lock; s.heat = 0;
        if (a === this.game.player) this.game.hud.toast(`${UTENSIL_BY_ID[a.utensil].name} overheated!`);
        this.game.fx.burst('steam', a.center(_c));
        this.game.sfx.play('sizzle', a.pos, 0.8);
      }
    }
    return R.rec || 1;
  }

  // Projectiles.launch hands every new throw here first.
  transform(o) {
    const a = o.owner;
    if (!a || !a.utensil || !a.uRel || o.remote || o.local) return null;
    const root = ROOT[o.food] || o.food;
    if (!UTENSIL_BY_ID[a.utensil].works.includes(root)) return null;
    const R = RULES[a.utensil];
    if (!R.launch) return null;
    const rel = a.uRel;
    const kind = ROLL.includes(o.food) ? 'roll' : PELLET.includes(o.food) ? 'pellet' : 'single';
    const k = rel.k++;
    const I = { kind, k, lead: kind !== 'pellet' || (rel.auto ? rel.lead : k === 0) };
    const list = R.launch(o, a, rel, I);
    if (!list) return null;
    rel.used = true;
    for (const q of list) q.u = a.utensil;
    return list;
  }

  // A banana peel is being dropped: some utensils move it or add a zone around it.
  trap(a, pos) {
    const id = a.utensil;
    if (!id || !UTENSIL_BY_ID[id].works.includes('peel')) return pos;
    const R = RULES[id];
    const at = (R.trap && R.trap(a, pos, this)) || pos;
    R.trapFx?.(a, at, this);
    return at;
  }
  // Which utensil leaves something where this Titan's peel lands (for the room), and (from the room) leave it.
  trapFxOf(a) { const id = a.utensil; return id && UTENSIL_BY_ID[id].works.includes('peel') && RULES[id].trapFx ? id : null; }
  remoteTrapFx(id, a, pos) { if (UTENSIL_IDS.includes(id) && RULES[id].trapFx) RULES[id].trapFx(a, pos, this); }

  // Remote throws: only accept what we would send.
  sanitize(u, x) {
    if (!UTENSIL_IDS.includes(u) || !x || typeof x !== 'object') return null;
    const n = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : undefined);
    const out = {};
    if (x.m !== undefined) out.m = n(x.m, 0.1, 3);
    if (Array.isArray(x.sc)) out.sc = x.sc.slice(0, 3).map((v) => n(v, 0.2, 2) ?? 1);
    else if (x.sc !== undefined) out.sc = n(x.sc, 0.2, 2);
    for (const k of ['wb', 'fb', 'pc']) if (x[k] !== undefined) out[k] = n(x[k], 0, 5) | 0;
    if (x.pa !== undefined) out.pa = n(x.pa, 0, 2);
    for (const k of ['fl', 'pi', 'pp', 'nf', 'ns', 'sl', 'sp', 'sm', 'kb', 'tr', 'ps', 'pe', 'mb', 'gl', 'wk', 'gr', 'lw', 'tf', 'gc', 'ms']) if (x[k]) out[k] = 1;
    if (x.cs !== undefined) out.cs = n(x.cs, 0, 4) | 0; // (a Popper round)
    if (x.mp !== undefined) out.mp = n(x.mp, 0, 20); // (0.62: a Legendary Mitt shot's shove)
    if (typeof x.mx === 'string' && Object.values(MIX_IMPACT).includes(x.mx)) out.mx = x.mx;
    return out;
  }

  // ------------------------------------------------------------------ projectile hooks
  onLaunch(p) {
    if (!p.u) return;
    const x = p.x;
    if (Array.isArray(x.sc)) p.mesh.scale.set(x.sc[0], x.sc[1], x.sc[2]);
    else if (x.sc) p.mesh.scale.setScalar(x.sc);
    p.uAttach = this.attach(p.u, x, p.radius, p.pos);
  }
  // A utensil's coat on a flying food (soft-serve, flames, a plasma orb, oil, the mitt's bubble, the
  // Mixer's second food), from the pool. Also the highlight reels' (0.50), for a replayed throw.
  attach(u, x, r, pos) {
    const list = [];
    const add = (kind, geo, mat, s) => {
      const pool = (this.attachPool[kind] ||= []);
      let m = pool.pop();
      if (!m) { m = new THREE.Mesh(geo, mat); m.castShadow = false; m.userData.kind = kind; this.game.scene.add(m); }
      m.visible = true; m.scale.setScalar(s); m.userData.base = s;
      m.position.copy(pos);
      list.push(m);
      return m;
    };
    switch (u) {
      case 'ice-cream-machine': add('cream', TORUS, MAT.cream, Math.max(0.3, r * 1.25)); break;
      case 'blow-torch': add('flame', SPHERE, MAT.flame, Math.max(0.35, r * 1.9)); break;
      case 'deep-fryer': add('oil', SPHERE, MAT.oil, Math.max(0.28, r * 1.3)); break;
      case 'oven-mitt': add('shield', SPHERE, MAT.shield, Math.max(0.45, r * 2)); add('hex', ICO, MAT.hex, Math.max(0.46, r * 2.02)); break;
      case 'gold-cream': add('cream', TORUS, MAT.cream, Math.max(0.35, r * 1.4)); add('gold', SPHERE, MAT.gold, Math.max(0.3, r * 1.5)); break;
      case 'gold-torch': if (x.tf) add('flame', SPHERE, MAT.flame, Math.max(0.25, r * 1.8)); break;
      case 'gold-popper': if (!x.cs) add('gold', SPHERE, MAT.gold, Math.max(0.5, r * 1.35)); break;
      case 'mixer': if (x.mx) {
        const id = x.mx;
        const pool = (this.attachPool['mix:' + id] ||= []);
        let m = pool.pop();
        if (!m) { m = makeFoodMesh(id); m.userData.kind = 'mix:' + id; this.game.scene.add(m); }
        m.visible = true; m.scale.setScalar(0.55); m.userData.base = 0.55;
        list.push(m);
      } break;
    }
    return list;
  }
  releaseAttach(list) {
    for (const m of list || []) { m.visible = false; (this.attachPool[m.userData.kind] ||= []).push(m); }
  }
  // the coat follows the food (and wobbles, spins, orbits)
  poseAttach(list, pos, r, t, dt) {
    for (let i = 0; i < list.length; i++) {
      const m = list[i], k = m.userData.kind;
      m.position.copy(pos);
      if (k === 'cream') { m.rotation.x += 6 * dt; m.rotation.y += 4 * dt; }
      else if (k === 'plasma' || k === 'flame' || k === 'gold') m.scale.setScalar(m.userData.base * (1 + Math.sin(t * 30 + i) * 0.12));
      else if (k === 'hex') { m.rotation.y += 2 * dt; m.rotation.x += 1.3 * dt; }
      else if (k.startsWith('mix:')) {
        const a = t * 9;
        m.position.x += Math.cos(a) * (r + 0.3); m.position.z += Math.sin(a) * (r + 0.3); m.position.y += 0.15;
        m.rotation.y += 5 * dt;
      }
    }
  }

  step(p, dt) {
    if (!p.u || p.done) return;
    const R = RULES[p.u], g = this.game, t = g.time;
    if (R.step) { R.step(p, dt, this); if (p.done) return; }
    if (p.x.fl) { p.mesh.rotation.set(0, p.mesh.rotation.y + 14 * dt, 0); } // flat disc spins like a frisbee
    this.poseAttach(p.uAttach, p.pos, p.radius, t, dt);
    // trails
    p.uTrail = (p.uTrail || 0) - dt;
    if (p.uTrail > 0 || g.fx.scale <= 0) return;
    p.uTrail = isPellet(p) ? 0.09 : 0.045;
    this.trail(p.u, p.food, p.pos, p.x);
  }
  // A puff of a utensil's trail behind a flying food (also the highlight reels', for a replay).
  trail(u, food, pos, x = {}) {
    const P = this.game.fx, p = { pos, food, x };
    switch (u) {
      case 'blow-torch': case 'toaster': P.spray('blobs', p.pos, 2, { speed: 1, up: 1, colors: [col('#ff3d00'), col('#ffae00')], size: 0.1, life: 0.35, grav: -0.3 }); break;
      case 'ice-cream-machine': P.spray('puffs', p.pos, 1, { speed: 0.4, up: 0.2, colors: [col('#ffffff'), col('#dff6ff')], size: 0.3, life: 0.4, grav: 0.2, grow: 0.5 }); break;
      case 'deep-fryer': P.spray('blobs', p.pos, 1, { speed: 0.5, up: 0, colors: [col('#ffc23a')], size: 0.09, life: 0.5, grav: 1 }); break;
      case 'oven-mitt': P.spray('puffs', p.pos, 1, { speed: 0.3, up: 0.3, colors: [col('#ffffff')], size: 0.35, life: 0.3, grav: -0.2, grow: 0.8 }); break;
      case 'whisk': P.spray('puffs', p.pos, 1, { speed: 1.2, up: 0.4, colors: [col('#b98cff')], size: 0.25, life: 0.35, grav: 0, grow: 0.6 }); break;
      case 'cotton-candy-machine': P.spray('puffs', p.pos, 1, { speed: 0.4, up: 0.2, colors: [col('#ff8fc8'), col('#9fd6ff')], size: 0.3, life: 0.45, grav: 0, grow: 0.6 }); break;
      case 'mortar-and-pestle': P.spray('puffs', p.pos, 1, { speed: 0.4, up: 0.2, colors: [col(TINT[p.food] || '#ffffff')], size: 0.3, life: 0.5, grav: 0, grow: 0.8 }); break;
      case 'spatula': if (Math.random() < 0.5) P.spray('blobs', p.pos, 1, { speed: 1, up: 1, colors: [col('#fff6a8')], size: 0.07, life: 0.3, grav: 0 }); break;
      case 'popcorn-popper': if (!p.x.pp) P.spray('blobs', p.pos, 1, { speed: 1.5, up: 1.5, colors: [col('#fff3c0')], size: 0.08, life: 0.3, grav: 0.5 }); break;
      case 'gold-popper': if (!p.x.cs) P.spray('blobs', p.pos, 2, { speed: 2, up: 1.5, colors: [col('#ffd23a'), col('#fff3c0')], size: 0.12, life: 0.4, grav: 0.5 }); break;
      case 'gold-cream': P.spray('puffs', p.pos, 1, { speed: 0.5, up: 0.2, colors: [col('#ffffff'), col('#bff3ff')], size: 0.4, life: 0.45, grav: 0.2, grow: 0.5 }); break;
      case 'gold-torch': if (p.x.tf) P.spray('blobs', p.pos, 1, { speed: 1, up: 1, colors: [col('#ff3d00'), col('#ffae00')], size: 0.1, life: 0.3, grav: -0.3 }); break;
      case 'gold-grater': if (p.x.gc) P.spray('puffs', p.pos, 1, { speed: 0.3, up: 0.3, colors: [col(TINT[p.food] || '#ffffff'), col('#ffffff')], size: 0.3, life: 0.35, grav: -0.2, grow: 0.8 }); break;
    }
  }

  end(p) {
    if (!p.uAttach) return;
    this.releaseAttach(p.uAttach);
    p.uAttach = null;
  }

  // The flight ran out or a rolled food came to a stop.
  expire(p) {
    if (!p.u) return;
    RULES[p.u]?.expire?.(p, this);
    if (p.x.pi || p.x.pp) this.game.fx.burst(FX_OF[p.food] || 'dust', p.pos, 0.35); // cut pieces burst instead of vanishing
  }

  pre(p, hit) {
    const R = RULES[p.u];
    return R?.pre ? R.pre(p, hit, this) : false;
  }
  post(p, hit) {
    const R = RULES[p.u];
    if (!R?.post) return;
    // (1.6.1) jelly bounces: whatever the utensil leaves where food lands (a web, ice, a cloud, a vortex...), it leaves at every bounce
    if (p.food === 'jelly' && p.uOnce && p.life - (p.uOnceAt || 0) > 0.12) { p.uOnce = null; p.uAgain = true; }
    R.post(p, hit, this);
  }
  bounced(p) { // wall ricochet (Rolling Pin, Spatula)
    if (p.hl) p.hl.bank++; // (a bank shot, for the highlight reels)
    const g = this.game;
    g.sfx.play('boing', p.pos, isPellet(p) ? 0.2 : 0.5);
    g.fx.spray('blobs', p.pos, isPellet(p) ? 2 : 6, { speed: 4, up: 2, colors: [col('#fff6a8'), col('#ffd23a')], size: 0.08, life: 0.3, grav: 0 });
    if (p.u === 'rolling-pin' && !p.banked) p.x.m = (p.x.m ?? 1) * 1.4; // (0.95: off a wall it hits harder)
    p.banked = true;
    if (p.x.fl) { p.selfOk = true; p.selfAfter = p.life + 0.12; } // a ricocheting disc can come back at you
  }

  once(p, key, fn) {
    p.uOnce ||= {};
    if (p.uOnce[key]) return;
    p.uOnce[key] = true; p.uOnceAt = p.life;
    fn();
  }

  pop(p) { // Popcorn: the food bursts mid-air into exploding pieces
    const g = this.game;
    p.done = true;
    const pf = PIECE[p.food] || p.food, pel = isPellet(p);
    const up = g.arena.perks ? { turret: p.turret, big: p.big } : {}; // (1.9.1: an upgraded food's pieces are too)
    g.explode(p.pos, 2, (pel ? 4 : 8) * (up.turret || 1), p.owner, ROOT[p.food] || p.food, pel ? 3 : 5);
    g.fx.burst(FX_OF[p.food] || 'dust', p.pos, pel ? 0.5 : 1);
    g.fx.spray('puffs', p.pos, pel ? 4 : 8, { speed: 5, up: 3, colors: [col('#fff3c0'), col('#ffffff')], size: 0.5, life: 0.4, grav: 0.3, grow: 1.2 });
    g.sfx.play('boom', p.pos, pel ? 0.35 : 0.6);
    const n = pel ? 4 : 5;
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(8, 14);
      g.projectiles.launch({
        food: pf, owner: p.owner, local: true, ...up, u: 'popcorn-popper', x: { m: pel ? 0.6 : 0.4, sc: pf !== p.food ? 1 : 0.5, pp: 1, ...(pf === 'pinechunk' && i % 2 ? { sp: 1 } : {}) },
        pos: p.pos.clone(), vel: new THREE.Vector3(Math.cos(a) * s + p.vel.x * 0.3, rand(2, 8), Math.sin(a) * s + p.vel.z * 0.3),
        gravity: 1, radius: pf !== p.food ? FOODS[pf].radius : Math.max(0.12, p.radius * 0.6), life: 1.6, spin: 9, charge: p.charge, orient: pf === p.food && p.orient,
      });
    }
  }

  stampGround(pt, r, state, dur, opts) {
    const g = this.game;
    const gy = groundHeight(pt.x, pt.z, pt.y + 0.5);
    if (pt.y - gy > 2.5) return false;
    g.surface.stamp(pt.x, gy, pt.z, r, state, dur, g.time, opts);
    return gy;
  }
  icePatch(pt, owner, dur) {
    const g = this.game;
    this.stampGround(pt, 3.5, 'ice', dur, { visual: 'ice', owner });
    g.fx.burst('ice', pt, 1.2);
    g.sfx.play('freeze', pt, 0.6);
  }
  fireSlick(pt, p) {
    if (this.stampGround(pt, 3, 'slick', 6) === false) return;
    this.addZone('fire', pt, p, 6, 2.8);
    this.game.world.paintSplat(pt.x, pt.y, pt.z, 2.6, 'cheese');
  }

  // ------------------------------------------------------------------ zones
  addZone(kind, point, p, dur, r) {
    const g = this.game;
    const pos = point.clone();
    const gy = groundHeight(pos.x, pos.z, pos.y + 0.5);
    if (kind !== 'cloud' && kind !== 'vortex' && pos.y - gy > 2.5) return;
    if (kind !== 'cloud') pos.y = Math.min(pos.y, gy + 0.05);
    const z = { kind, pos, r, owner: p.owner, food: ROOT[p.food] || p.food, tint: TINT[p.food] || '#ffffff', t0: g.time, until: g.time + dur, tick: 0, mesh: null };
    if (kind === 'cloud') {
      const a = rand(0, Math.PI * 2);
      z.wind = new THREE.Vector3(Math.cos(a) * 1.3, 0, Math.sin(a) * 1.3);
      pos.y = Math.max(pos.y, gy + 1.2);
    }
    if (p.food === 'jelly') z.hits = p.zoneHits ||= new Map(); // (1.6.1: one cube's zones overlap: they hurt as one)
    this.zoneMesh(z);
    if (kind === 'vortex') g.sfx.play('whirr', pos, 1);
    if (kind === 'web') z.activeAt = g.time + 0.5;
    if (kind === 'fire') g.sfx.play('sizzle', pos, 1);
    this.zones.push(z);
    g.highlights?.onZone(z); // (0.50) the reels show it too
  }
  // A zone's own mesh (the vortex's rings, the web), if it has one. Also the highlight reels', for a replay.
  zoneMesh(z) {
    const g = this.game, { kind, pos, r } = z;
    if (kind === 'vortex') {
      const m = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 40, 1, 0, Math.PI * 1.5), MAT.vortex);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.15 + i * 0.6;
        ring.scale.setScalar(r * (1 - i * 0.28));
        m.add(ring);
      }
      m.position.copy(pos);
      g.scene.add(m);
      z.mesh = m;
    }
    if (kind === 'web') {
      WEB_MAT ||= new THREE.MeshBasicMaterial({ map: webTexture(), transparent: true, depthWrite: false, opacity: 0 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), WEB_MAT.clone());
      m.scale.setScalar(r);
      m.position.copy(pos).setY(pos.y + 0.07);
      m.renderOrder = 3;
      g.scene.add(m);
      z.mesh = m;
    }
  }
  // How a zone looks at time t (spinning rings, the web fading in and out, its particles). Also the reels'.
  zoneLook(z, t, dt) {
    const P = this.game.fx, life = (t - z.t0) / (z.until - z.t0);
    if (z.kind === 'vortex' && z.mesh) {
      z.mesh.children.forEach((ring, k) => { ring.rotation.z += dt * (5 + k * 2); });
      z.mesh.scale.setScalar(life < 0.85 ? 1 : 1 - (life - 0.85) / 0.15);
    }
    const on = z.t0 + 0.5;
    if (z.kind === 'web' && z.mesh) z.mesh.material.opacity = t < on ? 0.4 * (1 - (on - t) / 0.5) : life > 0.85 ? 0.9 * (1 - (life - 0.85) / 0.15) : 0.9;
    if (P.scale > 0 && Math.random() < dt * 14) {
      _v.set(z.pos.x + rand(-z.r, z.r) * 0.7, z.pos.y + 0.3, z.pos.z + rand(-z.r, z.r) * 0.7);
      if (z.kind === 'fire') P.burst('fire', _v, 0.3);
      else if (z.kind === 'cloud') P.spray('puffs', _v.setY(z.pos.y + rand(-0.6, 0.8)), 2, { speed: 0.6, up: 0.3, colors: [col(z.tint), col('#ffffff')], size: 1.1, life: 1.1, grav: 0, grow: 1.2 });
      else if (z.kind === 'vortex') {
        const a = rand(0, Math.PI * 2), rr = rand(0.5, z.r);
        _v.set(z.pos.x + Math.cos(a) * rr, z.pos.y + rand(0.2, 2), z.pos.z + Math.sin(a) * rr);
        _w.set(-Math.sin(a) * 9, 1, Math.cos(a) * 9);
        P.spray('puffs', _v, 1, { speed: 0.2, up: 0, colors: [col(z.tint), col('#b98cff')], size: 0.35, life: 0.5, grav: 0, drag: 1, dir: _w.multiplyScalar(0.6) });
      }
    }
  }

  _zones(dt) {
    const g = this.game, t = g.time;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      if (t > z.until) { if (z.hl) z.hl.end = Math.min(z.hl.end, t); this._dropZone(z); this.zones.splice(i, 1); continue; } // (a web burnt away early: the reels end it then too)
      z.tick -= dt;
      const tick = z.tick <= 0;
      if (tick) z.tick = z.kind === 'web' ? 0.3 : 0.5;
      if (z.kind === 'cloud') z.pos.addScaledVector(z.wind, dt);
      this.zoneLook(z, t, dt);
      if (t < (z.activeAt || 0)) continue;

      // effects on Titans
      for (const a of g.targetsFor(z.owner)) {
        if (!a.alive || a.isRemote) continue;
        const dx = a.pos.x - z.pos.x, dz = a.pos.z - z.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > z.r || Math.abs(a.pos.y + 0.9 - z.pos.y) > (z.kind === 'cloud' ? 2.6 : 2.2)) continue;
        const enemy = a !== z.owner && !g.spared(a, z.owner); // (1.4.5: your team too: pulled, slowed, burned, not hurt)
        const fresh = tick && !(z.hits && t - (z.hits.get(a) ?? -9) < 0.45);
        if (fresh && z.hits && enemy) z.hits.set(a, t);
        if (z.kind === 'vortex' && enemy) {
          const k = 16 * dt / Math.max(0.6, d);
          a.vel.x -= dx * k; a.vel.z -= dz * k;
          if (fresh) { g.damage(a, 4, z.owner, z.food); a.addSticky(0.1, 0.6); }
        } else if (z.kind === 'cloud' && enemy && fresh) {
          g.damage(a, 3, z.owner, z.food);
          a.addSticky(z.food === 'ice' ? 0.3 : 0.15, 1);
          if (z.food === 'chili') a.burn(1.5, z.owner, z.food);
        } else if (z.kind === 'fire' && enemy && tick) {
          a.burn(1.5, z.owner, z.food);
        } else if (z.kind === 'web') {
          if (a.isBurning() || a.isWet()) { // fire or water clears the web
            g.fx.spray('puffs', z.pos, 10, { speed: 3, up: 2, colors: [col('#ff8fc8'), col('#9fd6ff')], size: 0.6, life: 0.5, grav: 0, grow: 1 });
            if (a === g.player) g.hud.toast(a.isBurning() ? 'You burned through the web' : 'You washed off the web');
            z.until = t;
            break;
          }
          if (enemy && tick && a.slowAmount() < 0.45) a.addSticky(0.25, 0.4);
        }
      }
    }
  }

  _dropZone(z) {
    if (!z.mesh) return;
    this.game.scene.remove(z.mesh);
    z.mesh.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material !== MAT.vortex) o.material.dispose(); } });
  }

  // ------------------------------------------------------------------ Pan
  // (1.2) Every throw swings it, and so does a press with nothing in your hand. For a moment after (PAN.window), food coming
  // at your front goes back to whoever threw it, harder (projectiles.js asks panHits); a Titan right there is smacked away.
  // Online each game swings everyone's: it knocks its own Titans about, and takes the food out of the air; the one who swung sends it back.
  panSwing(a, from = null) {
    const g = this.game, t = g.time;
    if (!from) {
      if (a.utensil !== 'pan' || !a.alive || a.inTurret || a.rotten || t < a.uState.cdUntil || g.state === 'drop') return false;
      a.uState.cdUntil = t + PAN.again;
      g.abilities.send(a, 'pn', [r2(a.pos.x), r2(a.pos.y), r2(a.pos.z), r2(a.yaw)]);
    }
    const at = from ? from.at : a.pos, f = forwardOf(from ? from.yaw : a.yaw, _pf);
    a.panUntil = t + PAN.window; a.useT = 0; if (!from) a.noiseAt = t;
    g.sfx.play('whoosh', a === g.player ? null : a.pos, 0.7);
    let hits = 0;
    for (const b of g.targetsFor(a)) {
      if (!b.alive || b === a || g.teammates(a, b) || (from && b.isRemote)) continue;
      _v.subVectors(b.pos, at); const dy = _v.y, d = _v.setY(0).length();
      if (d > PAN.reach || Math.abs(dy) > 2 || (d > 0.8 && _v.dot(f) < d * PAN.cone)) continue;
      hits++;
      if (d > 0.1) _v.divideScalar(d).add(f).normalize(); else _v.copy(f);
      g.damage(b, PAN.dmg, a, 'pan');
      if (b.alive && t >= (b.spawnShieldUntil || 0)) { b.knock(_v.multiplyScalar(PAN.shove).setY(6)); g.floatText(b, 'CLANG!', 'crit'); }
    }
    if (hits) this._clang(a, _c.copy(at).addScaledVector(f, 2).setY(at.y + 1.3));
    return true;
  }
  _clang(a, pt) {
    const g = this.game, me = a === g.player;
    g.sfx.play('clang', me ? null : pt, 1);
    g.fx.spray('blobs', pt, 12, { speed: 9, up: 2, colors: [col('#fff6a8'), col('#ffffff'), col('#c9bfff')], size: 0.09, life: 0.32, grav: 0.4 });
    if (!me) g.fx.spray('puffs', pt, 3, { speed: 1.5, up: 0.5, colors: [col('#ffffff')], size: 0.5, life: 0.22, grav: 0, grow: 1.6 });
    if (me) { g.fx.shake(0.22); g.feel.clang?.(); }
  }
  // Is this food, coming down on Titan a's front, met by their swing? (true: it's out of the air)
  panHits(a, p) {
    const g = this.game;
    if (!(a.panUntil > g.time) || p.owner === a || p.done || g.teammates(a, p.owner)) return false;
    forwardOf(a.yaw, _pf); _c.copy(a.pos).addScaledVector(_pf, 0.9).setY(a.pos.y + 1.1);
    if (_c.distanceToSquared(p.pos) > (PAN.guard + p.radius) ** 2 || p.vel.x * _pf.x + p.vel.z * _pf.z > 0) return false;
    this._clang(a, p.pos);
    if (!a.isRemote) this._panBack(a, p);
    return true;
  }
  _panBack(a, p) {
    const g = this.game, o = p.owner, pos = p.pos.clone(), was = p.vel.length(), back = new THREE.Vector3(), speed = Math.max(was * (p.roll ? 1.15 : 1.35), p.roll ? 14 : 32), grav = p.roll ? p.gravity : p.gravity * 0.3;
    if (o && o !== a && o.alive && o.pos.distanceTo(pos) < 90) { // right back at them (a little ahead of a runner)
      o.center(back); const s = back.distanceTo(pos) / speed; back.addScaledVector(_v.copy(o.vel).setY(0), s * 0.7).sub(pos);
      if (p.roll) back.setY(0);
      back.setLength(speed); if (!p.roll) back.y += 0.5 * G * grav * s;
    } else { back.copy(p.vel).negate(); if (p.roll || back.y < 0) back.y = 0; back.setLength(speed); }
    const x = { m: Math.min(2.5, (p.x.m ?? 1) * (p.turret || 1) * PAN.back) }; if (p.x.sc) x.sc = p.x.sc; if (p.x.mx) x.mx = p.x.mx;
    g.projectiles.launch({
      food: p.food, owner: a, pos, vel: back, gravity: grav, radius: p.radius, life: p.maxLife, spin: Math.max(p.spin, p.orient || p.roll ? p.spin : 14), charge: p.charge, orient: p.orient, roll: p.roll,
      curve: 0, bounces: p.bounces, fuse: p.fuse, seek: p.seek !== null || p.retarget ? o : null, turn: p.turn, retarget: p.retarget, shootable: p.shootable, bruise: p.bruise, u: 'pan', x,
    });
    if (g.time - (a.panSaidAt ?? -9) > 0.4) { a.panSaidAt = g.time; g.floatText(a, 'RIGHT BACK!', 'crit'); if (a === g.player) g.hud.toast(`Hit ${o && o !== a ? `${o.name}'s` : 'the'} ${FOODS[FOOD_OF(p.food)]?.name || 'food'} right back!`); }
  }
  // A bot with a Pan sees food coming at its front: it swings in time, more or less often by how good it is.
  _panBot(a) {
    const g = this.game, t = g.time, B = g.brains.get(a);
    if (!B || t < a.uState.cdUntil || !a.canControl()) return;
    for (const p of g.projectiles.list) {
      if (p.done || p.owner === a || p.attached || p.stuck || p.panSeen === a || g.teammates(a, p.owner)) continue;
      const dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z, d = Math.hypot(dx, dz), v = Math.hypot(p.vel.x, p.vel.z);
      if (v < 4 || d > 3 + v * 0.14 || dx * p.vel.x + dz * p.vel.z < 0.8 * d * v || Math.abs(p.pos.y - a.pos.y - 1) > 3) continue;
      forwardOf(a.yaw, _pf); if (-dx * _pf.x - dz * _pf.z < 0.3 * d) continue; // (behind its back)
      p.panSeen = a;
      if (Math.random() < 0.25 + 0.5 * B.skill) { this.panSwing(a); return; }
    }
  }

  // ------------------------------------------------------------------ delayed pieces (Knife, Blender)
  schedule(o) { this.pending.push({ at: this.game.time + o.delay, o }); }
  _pending() {
    const g = this.game;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const e = this.pending[i];
      if (g.time < e.at) continue;
      this.pending.splice(i, 1);
      const a = e.o.owner;
      if (!a.alive) continue;
      const o = { ...e.o, delay: 0 };
      o.pos = a.handPos();
      g.projectiles.launch(o);
    }
  }

  // ------------------------------------------------------------------ delivery boxes
  // Utensils arrive in cardboard delivery boxes that parachute into the kitchen. Walk into a
  // box to open it and take the utensil, or splat it open with food from range: then the
  // utensil lies on the floor for whoever gets there first.
  // (0.44) Online the host delivers the boxes and tells the room ('ub'); the others get them from
  // there (given: its key, utensil and spot). Opening one tells the room too ('ug').
  // (0.95) A Legendary's box is the Golden Lunchbox (lunchbox.js), wherever it comes from. gold: the host drops one ({ id, pos }).
  _deliver(landed, given = null, gold = null) {
    const g = this.game;
    if (!given && g.online && !g.net?.isHost) return;
    let pos = (given || gold)?.pos || null;
    for (let k = 0; k < 12 && !pos; k++) {
      const p = g.world.randomOpenSpot(null, 6);
      if (this.boxes.every((b) => Math.hypot(b.pos.x - p.x, b.pos.z - p.z) > 30)) pos = p;
    }
    if (!pos) return;
    if (!given && g.online) pos.set(r2(pos.x), r2(pos.y), r2(pos.z)); // (as the room gets it)
    const id = (given || gold)?.id || randomUtensilId();
    if (isLegendary(id)) {
      const b = this.lunch.make(id, pos, landed, DROP_FROM);
      b.key = given?.key || null;
      this.boxes.push(b); this._tellBox(b, given, landed);
      return;
    }
    BOX_GEO ||= new THREE.BoxGeometry(BOX_W, BOX_H, BOX_W);
    const side = boxSide(id), top = boxTop();
    const grp = new THREE.Group();
    const box = new THREE.Mesh(BOX_GEO, [side, side, top, top, side, side]);
    box.castShadow = !!g.quality.dynamicShadows;
    grp.add(box);
    // napkin parachute with four strings
    CHUTE_GEO ||= new THREE.SphereGeometry(2.8, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1, 0.6, 1);
    const chute = new THREE.Group();
    chute.add(new THREE.Mesh(CHUTE_GEO, chuteMat()));
    STRING_MAT ||= new THREE.LineBasicMaterial({ color: '#5a4636' });
    const pts = [];
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) pts.push(new THREE.Vector3(sx * 2.3, 0.9, sz * 2.3), new THREE.Vector3(sx * BOX_W / 2, -2.6, sz * BOX_W / 2));
    chute.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), STRING_MAT));
    chute.position.y = BOX_H / 2 + 2.6;
    chute.visible = !landed;
    grp.add(chute);
    // landing ring and a light beam so it can be found across the kitchen
    const color = UTENSIL_BY_ID[id].color;
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.6, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }));
    ring.position.set(pos.x, pos.y + 0.08, pos.z);
    BEAM_GEO ||= new THREE.CylinderGeometry(0.45, 1.1, 36, 12, 1, true);
    const beam = new THREE.Mesh(BEAM_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(pos.x, pos.y + 18, pos.z);
    const y = landed ? pos.y : pos.y + DROP_FROM;
    grp.position.set(pos.x, y + BOX_H / 2, pos.z);
    grp.rotation.y = rand(0, Math.PI * 2);
    g.scene.add(grp, ring, beam);
    const b = { id, pos, y, grp, box, chute, ring, beam, falling: !landed, sway: rand(0, 6), wob: rand(1.5, 4), wig: 0, key: given?.key || null, born: g.time };
    this.boxes.push(b);
    this._tellBox(b, given, landed);
    if (!landed && g.player?.alive && g.state !== 'menu') g.hud.toast('A utensil delivery is parachuting in');
  }

  _tellBox(b, given, landed) { // (the host) to the room
    const g = this.game;
    if (given || !g.online) return;
    b.key = g.net.newKey();
    g.net.event('ub', g.round.id, b.key, b.id, r2(b.pos.x), r2(b.pos.y), r2(b.pos.z), landed ? 1 : 0);
  }

  _removeBox(b) {
    this.game.scene.remove(b.grp, b.ring, b.beam);
    b.ring.geometry.dispose(); b.ring.material.dispose(); b.beam.material.dispose();
    b.chute.children[1].geometry.dispose();
  }

  // Open a box: the opener takes the utensil (null: it was splatted open and lands on the floor).
  // remote: someone else's game opened it (from the room): it only goes.
  openBox(b, a = null, remote = false) {
    const g = this.game, i = this.boxes.indexOf(b);
    if (i < 0) return;
    this.boxes.splice(i, 1);
    this._removeBox(b);
    if (!remote && g.online && b.key) { g.net.event('ug', g.round.id, b.key); this.gone.add(b.key); this.took.add(b.key); } // (gone: a late copy from the room won't bring it back)
    const c = _c.set(b.pos.x, b.y + (b.h || BOX_H) / 2, b.pos.z);
    if (b.gold) this.lunch.opened(b, a);
    else g.fx.spray('chunks', c, 18, { speed: 7, up: 6, colors: [col('#c8955a'), col('#a87240'), col('#e8c48a')], size: 0.35, life: 0.9 });
    g.fx.spray('puffs', c, 10, { speed: 4, up: 3, colors: [col(UTENSIL_BY_ID[b.id].color), col('#ffffff')], size: 0.5, life: 0.6, grav: 0.2, grow: 1 });
    g.sfx.play('thud', c, a === g.player ? 1 : 0.5);
    if (remote) return;
    this.unboxing = !!b.gold;
    const got = a ? this.give(a, b.id) : false;
    this.unboxing = false;
    if (got === false) this.drop(b.id, c, a); // splatted open, or the opener already carries one
    else {
      if (got) this.drop(got, a.pos, a); // all slots full: leave the one in hand behind
      g.sfx.play('pickup', c, a === g.player ? 1.1 : 0.4);
    }
  }

  // A thrown food bursts open any box it passes through (the food keeps flying). Online the
  // thrower's game decides (and tells the room).
  hitBox(from, to, rad, owner = null) {
    if (!this.game.authFor(owner)) return false;
    for (const b of this.boxes) {
      if (b.gold) continue; // (0.95: not the Golden Lunchbox)
      _w.set(b.pos.x, b.y + BOX_H / 2, b.pos.z);
      if (segPointDist2(from, to, _w) < (1.5 + rad) ** 2) { this.openBox(b, null); return true; }
    }
    return false;
  }

  _deliveries(dt) {
    const g = this.game, t = g.time;
    if (t >= this.nextDrop && g.state !== 'over') {
      if (this.boxes.length < MAX_BOXES && g.mode !== 'king' && g.mode !== 'sandbox' && g.mode !== 'cake' && g.mode !== 'crumb') this._deliver(false); // (King of the Utensil: no utensil but the two Legendaries)
      this.nextDrop = t + rand(16, 24);
    }
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      const b = this.boxes[i];
      if (b.falling) {
        b.y -= FALL_SPEED * dt;
        const sw = Math.sin(t * 1.7 + b.sway);
        if (b.y <= b.pos.y) {
          b.y = b.pos.y; b.falling = false;
          b.chute.visible = false; b.grp.rotation.x = b.grp.rotation.z = 0;
          g.fx.burst('dust', _w.set(b.pos.x, b.pos.y + 0.2, b.pos.z), b.gold ? 2.4 : 1.3);
          g.sfx.play('thud', _w, b.gold ? 1.4 : 0.8);
        } else { b.grp.rotation.z = sw * 0.14; b.grp.rotation.x = Math.cos(t * 1.3 + b.sway) * 0.1; }
        b.grp.position.set(b.pos.x + (b.falling ? sw * 0.6 : 0), b.y + (b.h || BOX_H) / 2, b.pos.z);
      } else { // something inside wiggles now and then
        b.wob -= dt;
        if (b.wob <= 0) { b.wob = rand(2.5, 5); b.wig = 0.6; }
        if (b.wig > 0) { b.wig = Math.max(0, b.wig - dt); b.box.rotation.z = Math.sin(b.wig * 38) * 0.08 * b.wig; b.box.position.y = Math.abs(Math.sin(b.wig * 19)) * 0.15 * b.wig; }
      }
      if (b.gold) continue; // (0.95: its ring, its beam and its opening: lunchbox.js)
      b.ring.material.opacity = 0.55 + Math.sin(t * 4 + b.sway) * 0.3;
      b.beam.material.opacity = 0.16 + Math.sin(t * 2 + b.sway) * 0.06;
      for (const a of g.actors) { // walk into it to open it (2.1: bots; you take it with the alt: reach, take)
        if (!a.alive || a.isRemote || !this.grabs(a)) continue;
        if (a.isBot && a.utensil) continue; // bots keep the first utensil they find
        const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z;
        if (dx * dx + dz * dz > 2.4 * 2.4 || Math.abs(a.pos.y + 0.9 - (b.y + BOX_H / 2)) > 2.2) continue;
        this.openBox(b, a);
        break;
      }
    }
  }

  // The closest box or loose utensil a bot could walk to.
  nearestFor(a, maxD) {
    let best = null, bd = maxD;
    for (const b of this.boxes) {
      if (b.falling || b.gold || Math.abs(b.pos.y - a.pos.y) > 3) continue;
      const d = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
      if (d < bd) { bd = d; best = b; }
    }
    for (const it of this.pickups) {
      if (Math.abs(it.pos.y - a.pos.y) > 3) continue;
      const d = Math.hypot(it.pos.x - a.pos.x, it.pos.z - a.pos.z);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  // ------------------------------------------------------------------ loose utensils on the floor
  _offFloor(it) { this.game.scene.remove(it.model, it.ring, ...(it.extra || [])); it.ring.geometry.dispose(); it.ring.material.dispose(); for (const o of it.extra || []) o.material.dispose(); } // (1.9.2: its light beam was never given back, nor its ring between rounds)
  // Nothing of it left on the map.
  wipe() {
    const g = this.game;
    for (const it of this.pickups) this._offFloor(it);
    this.pickups.length = 0;
    for (const z of this.zones) this._dropZone(z);
    this.zones.length = 0;
    this.pending.length = 0;
    for (const b of this.boxes) { this._removeBox(b); if (b.gold) { g.scene.remove(b.fill); b.fill.material.dispose(); } }
    this.boxes.length = 0;
    this.lunch.reset();
  }
  reset() {
    const g = this.game;
    this.wipe();
    if (g.mode !== 'king' && g.mode !== 'sandbox' && g.mode !== 'cake' && g.mode !== 'crumb') for (let i = 0; i < 3; i++) this._deliver(true); // a few boxes are already waiting (0.54: none in King of the Utensil)
    this.nextDrop = g.time + rand(7, 10);
    this.legend.reset();
    this.gone = new Set(); // (online) keys of utensils or boxes someone took before they showed up here
    this.took = new Set(); // ... and of those my Titans took or opened (if the host still has one, it missed that)
  }

  // A loose utensil on the floor. Online whoever drops it tells the room ('ut'), unless it came from
  // there (key given).
  drop(id, pos, from = null, key = null) {
    const g = this.game;
    const gold = isLegendary(id);
    const model = makeUtensilMesh(id); // the real thing, big enough to spot, spinning over its ring
    model.scale.setScalar(gold ? 3.2 : 2.2);
    const ring = new THREE.Mesh(new THREE.RingGeometry(gold ? 1.5 : 1.0, gold ? 1.9 : 1.25, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: gold ? '#7cf03a' : UTENSIL_BY_ID[id].color, transparent: true, opacity: 0.9, depthWrite: false }));
    const p = pos.clone();
    p.y = groundHeight(p.x, p.z, p.y + 1);
    if (!key && g.online) p.set(r2(p.x), r2(p.y), r2(p.z)); // (as the room gets it)
    ring.position.copy(p).setY(p.y + 0.07);
    g.scene.add(model, ring);
    const extra = [];
    if (gold) { // (0.54) a Legendary on the floor: a beam of light to find it by, across the map (teal)
      BEAM_GEO ||= new THREE.CylinderGeometry(0.45, 1.1, 36, 12, 1, true);
      const beam = new THREE.Mesh(BEAM_GEO, new THREE.MeshBasicMaterial({ color: '#19c8d6', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
      beam.position.set(p.x, p.y + 18, p.z);
      g.scene.add(beam); extra.push(beam);
    }
    const it = { id, pos: p, model, ring, extra, phase: rand(0, 6), noPick: from, noPickUntil: g.time + (from ? 4 : 0), key, born: g.time };
    this.pickups.push(it);
    if (!key && g.online && g.net) { it.key = g.net.newKey(); g.net.event('ut', g.round.id, it.key, id, r2(p.x), r2(p.y), r2(p.z)); }
    return it;
  }
  // From the room: someone dropped a utensil, a box came down, or someone took one or opened one.
  remoteDrop(key, id, pos) {
    if (this.took?.has(key)) this.game.net?.event('ug', this.game.round.id, key); // (I took it: the host never heard)
    if (this.gone?.has(key) || this.pickups.some((x) => x.key === key)) return;
    this.drop(id, pos, null, key);
  }
  remoteBox(key, id, pos, landed) {
    if (this.took?.has(key)) this.game.net?.event('ug', this.game.round.id, key); // (I opened it: the host never heard)
    if (this.gone?.has(key) || this.boxes.some((x) => x.key === key)) return;
    this._deliver(landed, { key, id, pos });
  }
  floorKeys() { return [...this.boxes, ...this.pickups].filter((x) => x.key).map((x) => x.key); }
  keepOnly(keys, mine = () => true) { // (mine: the keys this list covers)
    const now = this.game.time;
    for (const b of [...this.boxes]) if (b.key && mine(b.key) && !keys.has(b.key) && now - (b.born ?? 0) > 3) this.openBox(b, null, true);
    for (const it of [...this.pickups]) if (it.key && mine(it.key) && !keys.has(it.key) && now - (it.born ?? 0) > 3) this.remoteTake(it.key);
  }
  // (host) The boxes and loose utensils, as the events that drop them.
  announceList() {
    const rid = this.game.round.id;
    return [
      ...this.boxes.filter((b) => b.key).map((b) => ['ub', rid, b.key, b.id, r2(b.pos.x), r2(b.pos.y), r2(b.pos.z), b.falling ? 0 : 1]),
      ...this.pickups.filter((it) => it.key).map((it) => ['ut', rid, it.key, it.id, r2(it.pos.x), r2(it.pos.y), r2(it.pos.z)]),
    ];
  }
  remoteTake(key) {
    const b = this.boxes.find((x) => x.key === key);
    if (b) { this.openBox(b, null, true); return; }
    const i = this.pickups.findIndex((x) => x.key === key);
    if (i < 0) { this.gone?.add(key); return; }
    const it = this.pickups[i];
    this._offFloor(it);
    this.pickups.splice(i, 1);
    this.game.fx.spray('puffs', _v.copy(it.pos).setY(it.pos.y + 1.4), 8, { speed: 3, up: 2, colors: [col(UTENSIL_BY_ID[it.id].color), col('#ffffff')], size: 0.4, life: 0.4, grav: 0, grow: 1 });
  }

  // A knocked-out Titan drops the utensil they carried.
  dropFrom(a) {
    // (online, other players' kits aren't sent: only the one in their hand is known)
    const ids = a.utensils && !a.isRemote ? a.utensils.filter((id) => id && (!isLegendary(id) || this.lunch.drops(a, id))) : a.utensil ? [a.utensil] : []; // (0.95: a Legendary with little time left crumbles)
    ids.forEach((id, i) => {
      const ang = (i / ids.length) * Math.PI * 2 + a.yaw;
      this.drop(id, ids.length > 1 ? _v.set(a.pos.x + Math.sin(ang) * 1.6, a.pos.y, a.pos.z + Math.cos(ang) * 1.6) : a.pos);
    });
    Utensils.emptyKit(a);
  }

  _pickups(dt) {
    const g = this.game, t = g.time;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const it = this.pickups[i];
      const bob = Math.sin(t * 2.4 + it.phase) * 0.18;
      it.model.position.set(it.pos.x, it.pos.y + 0.55 + bob, it.pos.z);
      it.model.rotation.set(0.25, t * 1.6 + it.phase, 0.15);
      it.ring.rotation.y += dt;
      it.ring.material.opacity = 0.6 + Math.sin(t * 4 + it.phase) * 0.3;
      for (const a of g.actors) {
        if (!a.alive || a.isRemote) continue;
        const dx = a.pos.x - it.pos.x, dz = a.pos.z - it.pos.z, near = dx * dx + dz * dz <= 2.3 * 2.3 && Math.abs(a.pos.y - it.pos.y) <= 2.2;
        if (a === it.noPick) { // the Titan who left it there must step away first (no swapping back and forth)
          if (near || t < it.noPickUntil) continue;
          it.noPick = null;
        }
        if (!near || a.utensils?.includes(it.id) || a.utensil === it.id) continue;
        const gold = isLegendary(it.id);
        if (!this.grabs(a) && !(a.uSel === FREE && !gold && a.utensils?.every(Boolean))) continue; // (2.1)
        if (gold && a.utensils?.some(isLegendary)) continue; // (0.54) one Legendary at a time
        if (a.isBot && a.utensil && !gold) continue; // bots keep the first utensil they find (a Legendary they always take)
        if (a.uSel === FREE && !gold && a.utensils?.every(Boolean)) { // (0.71) food only and the kit full: it stays on the floor
          if (a === g.player && t > (this.fullToldAt || 0)) { this.fullToldAt = t + 5; g.hud.toast('Your utensil kit is full: take one in hand (6, 7, 8) to swap it'); }
          continue;
        }
        this._grab(it, a);
        break;
      }
    }
  }
  // Off the floor, into a Titan's kit.
  _grab(it, a) {
    const g = this.game, i = this.pickups.indexOf(it); if (i < 0) return;
    this._offFloor(it);
    this.pickups.splice(i, 1);
    if (g.online && it.key) { g.net.event('ug', g.round.id, it.key); this.gone.add(it.key); this.took.add(it.key); }
    const old = this.give(a, it.id);
    if (old) this.drop(old, a.pos, a); // all slots full: leave the one in hand behind
    const k = a.utensils.indexOf(it.id); // (2.1: one put down by hand comes back as it was: as hot, and with as long to go)
    if (it.was && k >= 0) { if (it.by === a) { a.uStates[k] = it.was; if (a.uSel === k) a.uState = it.was; } if (it.left) a.uStates[k].goldUntil = g.time + it.left; }
    if (isLegendary(it.id)) this.onLegendTaken?.(a, it); // (King of the Utensil: say who has it)
    g.sfx.play('pickup', it.pos, a === g.player ? 1.1 : 0.4);
    g.fx.spray('puffs', _v.copy(it.pos).setY(it.pos.y + 1.4), 8, { speed: 3, up: 2, colors: [col(UTENSIL_BY_ID[it.id].color), col('#ffffff')], size: 0.4, life: 0.4, grav: 0, grow: 1 });
  }

  // (2.1) You pick a utensil up yourself: next to one (or to a delivery box) the alt does it, and says so. Bots take
  // what they walk over.
  grabs(a) { return a.isBot || this.game.brains.has(a); }
  // What a Titan could pick up right now: the nearest box or loose utensil that would go in their kit.
  reach(a) {
    if (!a?.alive || a.isRemote) return null;
    const K = a.utensils || [], full = a.uSel === FREE && K.length > 0 && K.every(Boolean); let best = null, bd = REACH * REACH;
    const look = (o, y) => { const dx = a.pos.x - o.pos.x, dz = a.pos.z - o.pos.z, d = dx * dx + dz * dz; if (d < bd && Math.abs(a.pos.y - y) <= 2.4) { bd = d; best = o; } };
    for (const b of this.boxes) if (!b.falling && !b.gold && !K.includes(b.id) && !full) look(b, b.y);
    for (const it of this.pickups) if (it.noPick !== a && !K.includes(it.id) && !(isLegendary(it.id) ? K.some(isLegendary) : full)) look(it, it.pos.y);
    return best;
  }
  take(a, o) { if (this.boxes.includes(o)) this.openBox(o, a); else this._grab(o, a); }
  // Put the one in hand down in front of you.
  dropHeld(a) {
    const g = this.game, id = a.utensil, i = a.uSel, me = a === g.player; if (!id || i >= KIT) return false;
    if (g.arena.king) { g.arena.dropKey(a); return true; }
    const s = a.uStates[i], left = s.goldUntil ? s.goldUntil - g.time : 0;
    if (s.goldUntil && !this.lunch.keeps(s)) { if (me) g.hud.toast(`Your ${UTENSIL_BY_ID[id].name} is about to crumble: use it!`); return false; }
    a.utensils[i] = null; a.uStates[i] = a.uState = Utensils.freshState(); a.utensil = null; a.streamOn = false; a.charging = false; a.chargeT = 0; a.releaseQueued = false;
    const at = _c.set(a.pos.x - Math.sin(a.yaw) * 1.4, a.pos.y, a.pos.z - Math.cos(a.yaw) * 1.4); if (groundHeight(at.x, at.z, at.y + 1) < a.pos.y - 3) at.copy(a.pos); // (not over an edge)
    const it = this.drop(id, at, a); it.noPickUntil = g.time + 0.3; it.was = s; it.by = a; it.left = left;
    g.sfx.play('thud', at, 0.5); if (me) g.hud.toast(`${UTENSIL_BY_ID[id].name} dropped`); return true;
  }

  update(dt) {
    this._pending();
    this.legend.update(dt);
    this._zones(dt);
    this._deliveries(dt);
    this.lunch.update(dt); // (0.95)
    this._pickups(dt);
    for (const a of this.game.actors) if (a.utensil === 'pan' && a.isBot && !a.isRemote && a.alive) this._panBot(a); // (1.2)
    for (const a of this.game.actors) { // heat cools down, in the hand and in the pocket
      if (!a.utensils) continue;
      for (let i = 0; i < KIT; i++) {
        const id = a.utensils[i], s = a.uStates[i];
        if (!id || !s.heat) continue;
        const h = RULES[id].heat;
        if (h) s.heat = Math.max(0, s.heat - dt / h.decay);
      }
    }
  }
  // (the utensil a Titan carries is drawn in their left hand: Actor._refreshUtensil; a Legendary torch's
  // or blender's stream from there: legendary.js)
  updateVisual(dt = 0) { streamVisuals(this.legend, dt); }

  // (0.54) What the HUD says about a Legendary in hand (brief: the short in-play version).
  _legendStatus(a, u, food, brief) {
    const t = this.game.time, s = a.uState;
    switch (u.id) {
      case 'gold-blender': {
        const st = this.legend.stage(a);
        if (!a.streamOn) return brief ? null : u.tip;
        return st < 0 ? 'Find a target' : `Ramp ${'●'.repeat(st + 1)}${'○'.repeat(2 - st)}`;
      }
      case 'gold-torch': return a.streamOn ? 'Flame cone!' : brief ? null : u.tip;
      case 'gold-mitt': {
        const n = s.mittAmmo || 0, M = mittFood(s.mittFood || food.id), N = M.shots;
        if (n > 0 && s.mittFood === rootOf(a.selected()?.id)) return N > 6 ? `Shots ${n}/${N}` : `Shots ${'●'.repeat(n)}${'○'.repeat(N - n)}`;
        return a.charging ? 'Charging…' : t < s.cdUntil ? `Recharge in ${Math.ceil(s.cdUntil - t)}` : brief ? null : `Click to charge: ${mittFood(a.selected()?.id).note}`;
      }
      case 'gold-grater': { const n = this.legend.clouds.filter((c) => c.owner === a).length; return n ? `Clouds ${'●'.repeat(n)}${'○'.repeat(Math.max(0, BAL.grater.max - n))}` : brief ? null : u.tip; }
      case 'gold-popper': case 'gold-cream': return t < s.cdUntil - 0.05 && !food.auto ? 'Reloading' : null;
      default: return null;
    }
  }
}
