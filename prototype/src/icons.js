// The little pictures (0.99): foods, utensils and Locker outfits, drawn from the real 3D models.
//
// They used to be drawn before anything else at the start, all 70 of them, and for each outfit the graphics card had to
// build its shader again (it was thrown away with the outfit before): more than half of the whole loading time. Now the
// menu comes first and they are drawn behind it.
// (1.2) Nothing waits for them any more. Each one used to be read back at once, and the page stood still till the
// graphics card had got that far: whoever pressed Play right after opening the page got a freeze for every picture, for
// seconds. Now the game's own renderer draws them (no second one, with its own share of the memory), on a small picture
// of their own, and what's on it is fetched a few frames later, once it's there. One that's asked for sooner is next, and
// until then there's a dot in its colour, changed for the picture when it's done.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FOOD_IDS, makeFoodMesh } from './foods.js';
import { UTENSIL_IDS, UTENSIL_BY_ID, setUtensilIcons } from './utensils.js';
import { makeUtensilMesh } from './utensil-models.js';
import { SKINS, costume } from './skins.js';
import { titanPreview } from './actors.js';
import { envMaker } from './look.js';
import { oops } from './steady.js';

const POSE = { cucumber: [0.25, Math.PI / 2 + 0.45, 0.5], chili: [0.25, Math.PI / 2 + 0.45, 0.5], carrot: [0.2, Math.PI / 2 + 0.5, 0.6], banana: [0.3, 0, 0.2], cheese: [0.6, 0, 0.15], soda: [0.25, 0.4, -0.2], peel: [0.9, 0.3, 0], ice: [0.5, 0.6, 0] };
const DOT = { tomato: '#e2342a', banana: '#ffd83a', carrot: '#ff8f1f', ice: '#9fe0ff', soda: '#e04050', cheese: '#ffc02e', grapes: '#9a4fd0', chili: '#e8321e', cookie: '#c98a4a', watermelon: '#3fa84a', pineapple: '#f2c230', jelly: '#63d95c', blueberry: '#5a6fe0', cucumber: '#6cbf48' };
const AHEAD = 3; // how many may be on their way at once
const dot = (id) => (`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" id="${id}" viewBox="0 0 32 32"><circle cx="16" cy="16" r="9" fill="${id.startsWith('ut:') ? UTENSIL_BY_ID[id.slice(3)].color : DOT[id] || '#cdb9c9'}" opacity=".75"/></svg>`)}`);

// (1.2) Moves the camera so the thing fills its picture (it was a small thing in the middle: the room was for its box's corners).
const _p = new THREE.Vector3(), _q = new THREE.Vector3();
function fill(j, cam) {
  for (let k = 0; k < 2; k++) {
    cam.position.copy(j.eye); cam.lookAt(j.at); cam.updateMatrixWorld();
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    j.o.traverse((o) => {
      const P = o.isMesh && o.visible && o.geometry?.attributes.position; if (!P) return;
      for (let i = 0, d = Math.max(1, (P.count / 500) | 0); i < P.count; i += d) { _p.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).project(cam); x0 = Math.min(x0, _p.x); x1 = Math.max(x1, _p.x); y0 = Math.min(y0, _p.y); y1 = Math.max(y1, _p.y); }
    });
    if (x1 <= x0 || y1 <= y0) return;
    const far = j.eye.distanceTo(j.at), half = far * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), m = cam.matrixWorld.elements;
    _p.set(m[0], m[1], m[2]).multiplyScalar(((x0 + x1) / 2) * half).add(_q.set(m[4], m[5], m[6]).multiplyScalar(((y0 + y1) / 2) * half));
    j.eye.add(_p); j.at.add(_p);
    j.eye.sub(j.at).multiplyScalar(Math.max(x1 - x0, y1 - y0) / 2 / 0.93).add(j.at);
  }
}

export class Icons {
  constructor(renderer) {
    this.r = renderer; this.done = {}; this.soon = {}; this.off = false;
    this.todo = [...FOOD_IDS, 'peel', ...UTENSIL_IDS.map((id) => `ut:${id}`), ...SKINS.map((s) => `skin:${s.id}`)];
    this.total = this.todo.length;
    this.jobs = []; this.trash = []; this.asked = new Set(); this.life = 0;
    // `all[id]`: a picture as an <img> address: a dot for as long as it isn't drawn
    this.all = {};
    for (const id of this.todo) Object.defineProperty(this.all, id, { enumerable: true, get: () => this.get(id) });
    this.waiting = {};
    setUtensilIcons((id) => this.get(`ut:${id}`), (id, fn) => { if (this.done[`ut:${id}`] !== undefined) fn(); else (this.waiting[`ut:${id}`] ||= []).push(fn); });
  }

  // For the menus' pages: the <img>'s src if it's drawn, else a mark that has it filled in once it is.
  pic(id) { return this.done[id] ? `src="${this.done[id]}"` : `data-pic="${id}"`; }

  get(id) {
    if (this.done[id] !== undefined) return this.done[id];
    if (!this.asked.has(id)) { this.asked.add(id); const i = this.todo.indexOf(id); if (i > 0) { this.todo.splice(i, 1); this.todo.unshift(id); } } // (it's the next)
    return (this.soon[id] ||= dot(id));
  }

  // Is a page that's open waiting for one? Then that one is the next.
  wanted() {
    let i = -1; // (1.3.7: past those that are on their way already; 1.4: an opened box first)
    for (const im of document.querySelectorAll(document.querySelector('.box-open:not([hidden]) img[data-pic]') ? '.box-open img[data-pic]' : '.reel:not([hidden]) img[data-pic], .screen:not([hidden]) img[data-pic], #loadout:not([hidden]) img[data-pic], #sandbox:not([hidden]) img[data-pic]')) if ((i = this.todo.indexOf(im.dataset.pic)) >= 0) break;
    if (i > 0) this.todo.unshift(...this.todo.splice(i, 1));
    return i >= 0;
  }

  // Once a frame: a bit more of them. start: begin another one too ('any', or only one that's 'asked' for). False: all done.
  run(start = 'any') {
    this.worked = false; if (this.off) return false;
    try {
      for (const j of this.jobs) if (!j.drawn && this._there(j.wait, j.t)) { this.worked = true; this._draw(j); break; } // (one a frame)
      if (start && !this.worked && this.jobs.length < AHEAD && (start === 'any' ? this.todo.length : this.asked.has(this.todo[0]))) { this.worked = true; if (this._room() && this._dressed(this.todo[0])) this._begin(this.todo.shift()); }
    } catch (e) { oops('icons', e); this._stop(); return false; }
    if (this.todo.length || this.jobs.length) return true;
    this._end(); return false;
  }

  // (1.3.5) An outfit is made a bit each frame, before it's put on for its picture.
  _dressed(id) { return !id.startsWith('skin:') || costume(id.slice(5)).step(3); }

  // The room they stand in: first its shaders, then, once those are there, its picture. True: ready.
  _room() {
    if (this.scene) return true;
    const r = this.r;
    if (!this.room) {
      const c = new THREE.PerspectiveCamera(90, 1, 0.1, 100), rt = r.getRenderTarget(), t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
      this.room = new RoomEnvironment(); this.t0 = performance.now();
      try { r.setRenderTarget(t); this.wait = this._asks(() => r.compile(this.room, c)); } finally { r.setRenderTarget(rt); t.dispose(); }
      return false;
    }
    if (!this._there(this.wait, this.t0)) return false;
    this._start(); return false; // (the pictures from the next frame on)
  }
  // The shaders that fn asks for, and whether they're there yet.
  // (Where the browser can't say so of a shader, it can of a mark set after them: a fence.)
  _asks(fn) {
    const P = this.r.info.programs, gl = this.r.getContext(), had = new Set(P); fn();
    const wait = P.filter((p) => !had.has(p)); if (wait.length && gl.fenceSync) { wait.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
    return wait;
  }
  _there(wait, t) {
    const gl = this.r.getContext(), late = performance.now() - t > 5000;
    if (wait.fence) { if (!late && gl.getSyncParameter(wait.fence, gl.SYNC_STATUS) !== gl.SIGNALED) return false; gl.deleteSync(wait.fence); wait.fence = null; }
    while (wait.length && (late || wait[0].isReady())) wait.shift();
    return !wait.length;
  }

  _start() {
    const r = this.r, s = this.scene = new THREE.Scene(), pm = envMaker(r, true);
    this.env = pm.m.fromScene(this.room, 0.04); s.environment = this.env.texture; pm.done(); this.room.dispose(); this.room = null;
    s.add(new THREE.HemisphereLight('#fff3e0', '#6b4a2e', 1.2));
    const key = new THREE.DirectionalLight('#ffffff', 2.4); key.position.set(2, 3, 4); s.add(key);
    this.rim = new THREE.DirectionalLight('#bfe0ff', 1.4); this.rim.position.set(-3, 2, -3); // (the outfits only)
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    this.sheet = {}; // a picture of each size to draw on, written just as the screen is (its colours and tone)
    for (const n of [128, 192]) {
      const t = this.sheet[n] = new THREE.WebGLRenderTarget(n, n, { samples: 4, stencilBuffer: false, colorSpace: THREE.SRGBColorSpace });
      t.texture.internalFormat = 'RGBA8'; t.texture.generateMipmaps = false; t.isXRRenderTarget = true;
    }
  }

  // fn with one thing on the stage, and the game's renderer as it was afterwards
  _stage(j, fn) {
    const r = this.r, rt = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(), s = this.scene, info = r.info.autoReset;
    if (j.skin) s.add(this.rim); else this.rim.removeFromParent();
    s.add(j.o); this.cam.position.copy(j.eye); this.cam.lookAt(j.at); this.cam.updateMatrixWorld();
    try { r.info.autoReset = false; r.setRenderTarget(this.sheet[j.size]); r.setClearColor(0, 0); return fn(r, s); } finally { s.remove(j.o); r.setRenderTarget(rt); r.setClearColor(c, a); r.info.autoReset = info; }
  }

  _begin(id) {
    const [kind, of] = id.includes(':') ? id.split(':') : ['food', id], j = { id, skin: kind === 'skin', eye: new THREE.Vector3(), at: new THREE.Vector3(0, 1, 0), t: performance.now() };
    j.size = j.skin ? 192 : 128; // (2x, for sharp cards)
    if (j.skin) {
      const rig = j.rig = titanPreview(of); j.o = rig.object; j.o.rotation.y = 0.42; this.trash.push(rig.material); // (its shader is every outfit's: thrown away with the last)
      const top = rig.tall + 0.04, low = 0.98, half = Math.max(0.6, (top - low) / 2); // (1.3: from the waist up, so you see their face; hats and all)
      j.at.set(0, low + half, 0); j.eye.set(0, low + half + 0.12, half / Math.tan(THREE.MathUtils.degToRad(15)) + 0.15);
    } else {
      j.o = kind === 'ut' ? makeUtensilMesh(of) : makeFoodMesh(of);
      const p = kind === 'ut' ? [0.25, -0.5, -0.5] : POSE[of] || [0.3, 0.4, 0]; j.o.rotation.set(p[0], p[1], p[2]);
      const b = new THREE.Box3().setFromObject(j.o).getBoundingSphere(new THREE.Sphere()), up = kind === 'ut' ? 0.3 : 0.4, off = kind === 'ut' ? 3.7 : 3.9;
      j.at.copy(b.center); j.eye.set(b.center.x, b.center.y + b.radius * up, b.center.z + b.radius * off); fill(j, this.cam);
    }
    // what only this picture needs goes again once it's drawn (a shape the game had on the card already stays)
    j.mine = []; j.o.traverse((o) => { const g = o.geometry; if (g && !g._listeners?.dispose?.length) j.mine.push(g); });
    j.wait = this._stage(j, (r, s) => this._asks(() => r.compile(j.o, this.cam, s))); // (its shaders are built on the side)
    this.jobs.push(j);
  }


  _draw(j) {
    const n = j.size, life = this.life, px = new Uint8Array(n * n * 4);
    j.drawn = true;
    const got = this._stage(j, (r, s) => { r.render(s, this.cam); return r.readRenderTargetPixelsAsync(this.sheet[n], 0, 0, n, n, px); });
    if (j.skin) { for (const g of j.mine) g.dispose(); j.rig.skeleton.dispose(); }
    const over = (url) => { if (life !== this.life) return; this.jobs.splice(this.jobs.indexOf(j), 1); this._has(j.id, url); };
    got.then(() => this._png(px, n)).then(over).catch((e) => { if (life === this.life) { oops('icon', e); over(''); } }); // (no picture: the dot stays)
  }

  // The dots as the graphics card had them (bottom row first, colours already dimmed by how see-through they are) as a PNG.
  _png(px, n) {
    let c = this.paper; if (!c) { c = this.paper = document.createElement('canvas'); c.getContext('2d', { willReadFrequently: true }); }
    if (c.width !== n) c.width = c.height = n;
    const x = c.getContext('2d'), im = x.createImageData(n, n), d = im.data;
    for (let y = 0; y < n; y++) for (let i = (n - 1 - y) * n * 4, o = y * n * 4, e = o + n * 4; o < e; i += 4, o += 4) {
      const a = px[i + 3]; if (!a) continue;
      const k = 255 / a; d[o] = px[i] * k; d[o + 1] = px[i + 1] * k; d[o + 2] = px[i + 2] * k; d[o + 3] = a;
    }
    x.putImageData(im, 0, 0);
    return new Promise((ok, no) => c.toBlob((b) => { if (!b) { no(new Error('no picture')); return; } const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); }, 'image/png'));
  }

  _has(id, url) {
    const was = this.soon[id] ||= dot(id); this.done[id] = url || was;
    for (const im of document.querySelectorAll(`img[data-pic="${id}"]`)) { im.src = this.done[id]; im.removeAttribute('data-pic'); }
    if (url) for (const im of document.images) if (im.getAttribute('src') === was) im.src = url; // (a dot shown meanwhile)
    this.waiting[id]?.forEach((f) => f()); delete this.waiting[id];
  }

  // (1.1) The graphics were taken away and given back: those on their way start again.
  again() {
    this.life++; for (const j of this.jobs) this.todo.unshift(j.id); this.jobs.length = 0;
    this.scene = this.env = this.sheet = this.room = null;
  }
  _stop() { this.off = true; this.life++; for (const id of [...this.jobs.map((j) => j.id), ...this.todo]) this._has(id, ''); this.jobs.length = this.todo.length = 0; this._end(); }
  _end() {
    if (!this.scene) return;
    for (const m of this.trash) m.dispose();
    this.env.dispose(); for (const t of Object.values(this.sheet)) t.dispose();
    this.scene = this.env = this.sheet = this.rim = this.cam = this.paper = null; this.trash.length = 0;
  }
}
