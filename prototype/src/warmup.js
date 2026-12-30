// Getting ready while nothing much goes on (0.98): the menu, the glider drop, a round that's over.
//
// The first of anything is slow: the first dash, puddle or impact star had the graphics card build a new shader (a
// freeze of a tenth of a second or more on many devices), a food's chunks were modelled the first time one flew, the
// bots' map of the ways (nav.js) asks thousands of questions the first time they're needed, and the browser runs new
// code slowly until it has seen it a few times. Each of those was one long frame in the middle of the first fight.
// Here they are done ahead, a little each frame.
import * as THREE from 'three';
import { makeFoodMesh, FOOD_IDS } from './foods.js';
import { makeUtensilMesh } from './utensil-models.js';
import { UTENSIL_IDS } from './utensils.js';
import { soapClip } from './stains.js';
import { NavGrid } from './nav.js';
import { paintAtlas } from './splatart.js';
import { warmKinds } from './rotten.js';

const LATE = ['berry', 'cukeslice', 'bananaslice', 'pinechunk', 'cheesechunk', 'icestorm']; // foods that only turn up once a match is on
const PRACTICE = 40; // splats cut out to try, per visit

// One of each way an effect is drawn that nothing has on when the game starts (never seen: only for its shader).
// How a material is written depends on: its kind, its sides, a picture or none, fog, whether it goes through the
// picture's colour curve (toneMapped), what bends it (a skeleton). Not on its colour or how it is blended.
function effects(game) {
  const { FrontSide, BackSide, DoubleSide } = THREE, G = new THREE.PlaneGeometry(0.01, 0.01), out = [];
  const map = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); map.needsUpdate = true;
  const glow = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, forceSinglePass: true, ...o });
  const add = (f) => out.push(f), mesh = (o) => add(() => new THREE.Mesh(G, glow(o)));
  add(() => { // the copies a dash leaves behind (afterimage.js)
    const rig = game.actors[0]?.rig, src = rig?.lo || rig?.hi; if (!src) return null;
    const m = new THREE.SkinnedMesh(src.geometry, glow({})); m.skeleton = rig.skeleton; return m;
  });
  add(() => { const m = game.actors[0]?.rig?.material; return m ? new THREE.Mesh(G, m) : null; }); // hats and bags, the first Titan who wears one
  add(() => new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }))); // impact stars, flashes
  add(() => new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }))); // glints, a jump pad's meter
  for (const clearcoat of [1, 0]) add(() => new THREE.Mesh(G, soapClip(new THREE.MeshPhysicalMaterial({ transparent: true, depthWrite: false, clearcoat }), 'soap-puddle'))); // puddles
  for (const side of [FrontSide, BackSide, DoubleSide]) { mesh({ side }); mesh({ side, map }); } // rings, beams, storms, webs
  mesh({ side: DoubleSide, fog: false }); // the Golden Lunchbox's light
  mesh({ side: DoubleSide, toneMapped: false, fog: false }); // (1.0) the reels: a ring where it lands, the streak behind it
  add(() => { const g = G.clone(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(16), 4)); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false, fog: false })); });
  for (const side of [FrontSide, DoubleSide]) { mesh({ side, toneMapped: false }); mesh({ side, map, toneMapped: false }); } // Legendary flames and jets
  add(() => new THREE.Mesh(G, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.5, depthWrite: false }))); // the Deep Fryer's oil
  add(() => new THREE.Mesh(G, new THREE.MeshStandardMaterial({ map }))); // delivery boxes ...
  add(() => new THREE.LineSegments(G, new THREE.LineBasicMaterial())); // ... and their strings
  return out;
}

export class WarmUp {
  // show: (thing, scene and camera if not the game's) have its shader made.
  // icons: the menus' little pictures (icons.js). more(ms): the shaders of more things the scene holds; false: no more.
  constructor(game, show, icons, more) {
    this.icons = icons; this.more = more; this.game = game; this.pics = true; this.world = null; this.splats = 0; this.ways = 0;
    const size = (o) => { o.traverse((m) => { const g = m.geometry; if (g) { g.boundingBox || g.computeBoundingBox(); g.boundingSphere || g.computeBoundingSphere(); } }); return o; }; // (how big it is: worked out as somebody first held it)
    const jobs = effects(game).map((f) => () => { const o = f(); if (o) show(o); });
    for (const id of LATE) jobs.push(() => show(size(makeFoodMesh(id))));
    for (const id of UTENSIL_IDS) jobs.push(() => show(size(makeUtensilMesh(id))));
    jobs.push(() => { const L = game.camfx.lines; if (L?.scene) show(L.scene, L.cam); }); // the speed lines
    for (const id of FOOD_IDS) jobs.push(() => { size(makeFoodMesh(id)); game.viewModel?._fit?.(id); }); // how each food sits in your hand
    jobs.push(() => { game.fx.star?.(new THREE.Vector3(0, -900, 0), new THREE.Color('#ffffff'), 0.01); game.viewModel?._fxInit?.(); }); // (a star's picture is painted for the first one: this one is far under the floor)
    jobs.push(...warmKinds());
    for (let i = 0; i < 4; i++) jobs.push(() => game.highlights.cinema?.warm(!!game.perf?.composer)); // (1.0: the reels' film look)
    this.jobs = jobs.reverse();
  }
  // A new map: the bots' map of it is made with it, behind the same wait.
  map() { const W = this.game.world; W.nav ||= new NavGrid(W); }
  // Once a frame.
  step() {
    const g = this.game, W = g.world;
    if (!this.painted) { this.painted = paintAtlas(5); return; } // (0.99: the splats' pictures, whatever goes on)
    this.beat = (this.beat || 0) + 1;
    const fight = g.state === 'play' && g.player && !g.highlights.playing;
    if (this.pics) { // (0.99: what an open page waits for comes first; 1.2: a bit at a time, and in a fight only those you'd see, now and then; 1.3.7: the Test World's panel too, whose pictures stayed empty)
      const I = this.icons; this.pics = I.run(fight ? (this.beat % 5 ? '' : I.wanted() ? 'any' : 'asked') : I.wanted() || this.beat % (g.player ? 6 : 2) === 0 ? 'any' : '');
      if (I.worked) return;
    }
    if ((!fight || this.beat % 8 === 0) && this.more(fight ? 0 : 5)) return;
    if ((g.state === 'play' && g.player) || g.highlights.playing) return; // (behind the menu the bots' match goes on: no matter)
    if (this.jobs.length) { this.jobs.pop()(); return; }
    if (this.splats < PRACTICE && W.stains?.practise(this.splats)) { this.splats++; return; }
    if (this.world !== W && W.nav?.warm(2)) { this.world = W; this.ways = 0; }
    else if (this.world === W && this.ways < 24 && W.spawnPoints?.length) { const S = W.spawnPoints, n = this.ways++; W.nav.find(S[(n * 5) % S.length], S[(n * 11 + 3) % S.length]); } // (and a few ways across it)
  }
}
