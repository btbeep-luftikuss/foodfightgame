// The little pictures (0.99): foods, utensils and Locker outfits, drawn from the real 3D models.
//
// They used to be drawn before anything else at the start, all 70 of them, and for each outfit the graphics card had to
// build its shader again (it was thrown away with the outfit before): more than half of the whole loading time. Now the
// menu comes first. They are drawn one at a time behind it, with the shaders kept until the last one, and one that's
// needed sooner is drawn the moment it's asked for.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FOOD_IDS, makeFoodMesh } from './foods.js';
import { UTENSIL_IDS, setUtensilIcons } from './utensils.js';
import { makeUtensilMesh } from './utensil-models.js';
import { SKINS } from './skins.js';
import { titanPreview } from './actors.js';

const POSE = { cucumber: [0.25, Math.PI / 2 + 0.45, 0.5], chili: [0.25, Math.PI / 2 + 0.45, 0.5], carrot: [0.2, Math.PI / 2 + 0.5, 0.6], banana: [0.3, 0, 0.2], cheese: [0.6, 0, 0.15], soda: [0.25, 0.4, -0.2], peel: [0.9, 0.3, 0], ice: [0.5, 0.6, 0] };

export class Icons {
  constructor() {
    this.done = {}; this.trash = []; this.r = null; this.off = false;
    this.todo = [...FOOD_IDS, 'peel', ...UTENSIL_IDS.map((id) => `ut:${id}`), ...SKINS.map((s) => `skin:${s.id}`)];
    this.total = this.todo.length;
    // `all[id]`: a picture as an <img> address, drawn now if it isn't yet
    this.all = {};
    for (const id of this.todo) Object.defineProperty(this.all, id, { enumerable: true, get: () => this.get(id) });
    this.waiting = {};
    setUtensilIcons((id) => this.get(`ut:${id}`), (id, fn) => { if (this.done[`ut:${id}`] !== undefined) fn(); else (this.waiting[`ut:${id}`] ||= []).push(fn); });
  }

  // For the menus' pages: the <img>'s src if it's drawn, else a mark that has it filled in once it is.
  pic(id) { return this.done[id] ? `src="${this.done[id]}"` : `data-pic="${id}"`; }

  get(id) {
    if (this.done[id] === undefined && this.todo.includes(id)) { this._draw(id); this.todo.splice(this.todo.indexOf(id), 1); this.waiting[id]?.forEach((f) => f()); if (!this.todo.length) this._end(); }
    return this.done[id] || '';
  }

  // Is a page that's open waiting for one? Then that one is the next.
  wanted() {
    const id = document.querySelector('.screen:not([hidden]) img[data-pic], #loadout:not([hidden]) img[data-pic], #sandbox:not([hidden]) img[data-pic]')?.dataset.pic, i = id ? this.todo.indexOf(id) : -1;
    if (i > 0) { this.todo.splice(i, 1); this.todo.unshift(id); }
    return i >= 0;
  }

  // The next one, and more for up to `ms` (the first also waits for whatever the graphics card is at). False: all done.
  run(ms) {
    let end = 0;
    while (this.todo.length) { this.get(this.todo[0]); if (performance.now() >= (end ||= performance.now() + ms)) break; this.wanted(); }
    return this.todo.length > 0;
  }

  _start() {
    let r;
    try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { this.off = true; return; }
    r.debug.checkShaderErrors = false;
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping;
    const s = this.scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(r);
    s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    s.add(new THREE.HemisphereLight('#fff3e0', '#6b4a2e', 1.2));
    const key = new THREE.DirectionalLight('#ffffff', 2.4); key.position.set(2, 3, 4); s.add(key);
    this.rim = new THREE.DirectionalLight('#bfe0ff', 1.4); this.rim.position.set(-3, 2, -3); // (the outfits only)
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    this.r = r; this.size = 0;
  }

  _draw(id) {
    if (!this.r && !this.off) this._start();
    this.done[id] = '';
    if (this.off) return;
    const { r, scene, cam } = this, [kind, of] = id.includes(':') ? id.split(':') : ['food', id], skin = kind === 'skin', size = skin ? 192 : 128; // (2x, for sharp cards)
    if (size !== this.size) { this.size = size; r.setSize(size, size, false); }
    let o;
    if (skin) {
      const rig = titanPreview(of); o = rig.object; o.rotation.y = 0.42; this.trash.push(rig.material); // (its shader is every outfit's: thrown away with the last)
      cam.position.set(0, 1.08, 4.35); cam.lookAt(0, 1, 0); scene.add(this.rim);
    } else {
      o = kind === 'ut' ? makeUtensilMesh(of) : makeFoodMesh(of);
      const p = kind === 'ut' ? [0.25, -0.5, -0.5] : POSE[of] || [0.3, 0.4, 0]; o.rotation.set(p[0], p[1], p[2]); this.rim.removeFromParent();
      scene.add(o);
      const b = new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere()), up = kind === 'ut' ? 0.3 : 0.4, off = kind === 'ut' ? 3.7 : 3.9;
      cam.position.set(b.center.x, b.center.y + b.radius * up, b.center.z + b.radius * off); cam.lookAt(b.center);
    }
    scene.add(o);
    r.render(scene, cam);
    const url = this.done[id] = r.domElement.toDataURL('image/png');
    scene.remove(o);
    for (const im of document.querySelectorAll(`img[data-pic="${id}"]`)) { im.src = url; im.removeAttribute('data-pic'); }
  }

  _end() {
    if (!this.r) return;
    for (const m of this.trash) m.dispose();
    this.scene.environment?.dispose(); this.r.dispose(); this.r.forceContextLoss?.();
    this.r = this.scene = this.rim = this.cam = null; this.trash.length = 0;
  }
}
