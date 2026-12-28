// Lite shading (0.53): for slow devices, cheaper materials that look much the same.
//
// The game's materials are physically based (MeshStandardMaterial / MeshPhysicalMaterial, lit partly by
// the room's environment map). On a weak GPU those shaders are most of the frame: measured on a
// software-rendered GPU, a kitchen frame took 237 ms as it is, 96 ms with Phong materials and 77 ms with
// Lambert ones. Lite shading draws every such material as
//   level 1: Phong (keeps the shine of glossy things as highlights from the lights),
//   level 2: Lambert (matte, cheapest),
// without the environment map, and makes up the light it gave with an even fill (an ambient light) and a
// brighter sky/ground light, so the picture keeps its brightness.
//
// The game's code only ever sees its own materials: just around each draw (renderer.render), every visible
// mesh's material is swapped for its lite stand-in, kept in step with it (colour, flash, fade, maps), and
// swapped back afterwards. So a hit flash or a fading web still shows, and switching back is instant.
//
// Detail culling, in the same pass (any level): a mesh that would be drawn smaller than `cullPx` pixels
// across (a far Titan's hair and buttons, a far crumb) is skipped for that frame. Each costs a draw call and
// its triangles for nothing you can see. (Not the merged scenery, nor what's drawn wherever it is.)
// (0.94) The merged scenery is tested against the view by its box: three.js goes by a ball round it, and the ball
// round a wide flat square of the map pokes into the picture long after the square itself is behind you. Things drawn
// in one go but spread over the map (the food on the floor, the launch pads; flagged userData.each) are tested one by
// one: those in view are moved to the front of the list, and only they are drawn.
import * as THREE from 'three';
const _sph = new THREE.Vector3(), _fr = new THREE.Frustum(), _pv = new THREE.Matrix4(), _im = new THREE.Matrix4(), _ball = new THREE.Sphere();

// what a stand-in copies from its material: every frame (cheap) / when the material changes (its version)
const LIVE = ['opacity', 'transparent', 'visible', 'emissiveIntensity', 'alphaTest', 'depthWrite', 'side'];
const ONCE = ['depthTest', 'blending', 'vertexColors', 'fog', 'toneMapped', 'colorWrite', 'polygonOffset', 'polygonOffsetFactor',
  'polygonOffsetUnits', 'flatShading', 'wireframe', 'premultipliedAlpha', 'alphaToCoverage', 'dithering', 'name'];
const MAPS = ['map', 'alphaMap', 'emissiveMap', 'aoMap', 'aoMapIntensity', 'lightMap', 'lightMapIntensity', 'normalMap', 'normalScale', 'bumpMap', 'bumpScale'];
const baseCompile = THREE.Material.prototype.onBeforeCompile;
const SHINE_ONLY = /^(juicy|look$|utensil-glass)/; // (0.94) shader patches that do nothing to matte shading, or that it does without (the fine grain of a surface): there they all share the plain program (fewer to compile as the tier changes)

// The copies of an instanced mesh that the camera can see, to the front of its list: returns how many.
function packSeen(o) {
  const g = o.geometry, A = o.instanceMatrix.array, C = o.instanceColor?.array; let n = 0, moved = false;
  if (!g.boundingSphere) g.computeBoundingSphere();
  for (let i = 0; i < o.count; i++) {
    _ball.copy(g.boundingSphere).applyMatrix4(_im.fromArray(A, i * 16)); _ball.applyMatrix4(o.matrixWorld);
    if (!_fr.intersectsSphere(_ball)) continue;
    if (i !== n) {
      for (let k = 0; k < 16; k++) { const t = A[n * 16 + k]; A[n * 16 + k] = A[i * 16 + k]; A[i * 16 + k] = t; }
      if (C) for (let k = 0; k < 3; k++) { const t = C[n * 3 + k]; C[n * 3 + k] = C[i * 3 + k]; C[i * 3 + k] = t; }
      moved = true;
    }
    n++;
  }
  if (moved) { o.instanceMatrix.needsUpdate = true; if (C) o.instanceColor.needsUpdate = true; }
  return n;
}

export class LiteShading {
  constructor() {
    this.level = 0;
    this.stand = new WeakMap(); // material -> [Phong, Lambert] (forgotten with the material: a map taken down)
    this.swapped = [];
    this.lights = [];
    this.packed = []; // instanced meshes drawing fewer copies than they have, and how many they have
    this.fill = new THREE.AmbientLight('#fff4e8', 0); // added to the scene while it draws
    this.cullPx = 0; this.hidden = []; this.culled = 0;
  }
  setLevel(level) { this.level = level; }

  // Around a draw of `scene`: in (swap), out (swap back).
  begin(scene, camera, heightPx, casting = false) { // casting: this draw also redraws the shadows, which need what's behind you too
    if (this.swapped.length || this.hidden.length || this.packed.length) return;
    const lite = this.level > 0, cull = this.cullPx > 0 && camera?.isPerspectiveCamera;
    if (!lite && !cull) return;
    const env = scene.environment ? (scene.environmentIntensity ?? 1) * (scene.environment.userData.fill ?? 1) : 0;
    if (lite) {
      this.fill.intensity = 0.95 * env; // the light the environment map gave: an even fill ...
      scene.add(this.fill);
    }
    const boost = 0.42 * env; // ... and a brighter sky/ground light
    const sw = this.swapped, lights = this.lights, hid = this.hidden;
    // pixels across per metre of size at a metre away: half the drawing height over tan(half the field of view)
    const k = cull ? heightPx / Math.tan((camera.fov * Math.PI) / 360) / (this.cullPx * (camera.zoom || 1)) : 0, cp = camera?.position;
    const boxes = cull && !casting;
    if (boxes) { camera.updateWorldMatrix(true, false); _fr.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
    scene.traverseVisible((o) => {
      if (boxes && o.isMesh && !o.matrixAutoUpdate && (o.userData.merged || o.userData.liteBatch || (o.userData.world && !o.userData.dyn))) { // (scenery, frozen in place: world.js)
        let q = o.userData.box;
        if (!q) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); q = o.userData.box = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); }
        if (!_fr.intersectsBox(q)) { o.visible = false; hid.push(o); return; }
      }
      if (boxes && o.isInstancedMesh && o.userData.each && o.count) {
        const n = packSeen(o); if (!n) { o.visible = false; hid.push(o); return; }
        if (n < o.count) { this.packed.push(o, o.count); o.count = n; }
      }
      if (cull && o.isMesh && !o.isInstancedMesh && o.frustumCulled && !o.userData.merged) {
        const g = o.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        const r = g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis(), d = _sph.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld).distanceTo(cp);
        if (r * k < d - r && r > 0) { o.visible = false; hid.push(o); return; } // (smaller than cullPx on screen)
      }
      const m = o.material;
      // a see-through two-sided material is drawn twice a frame by three.js (back, then front), recompiling
      // its program choice each time; for an additive one (glows, beams, rings) the order makes no difference
      if (m && m.transparent && m.side === THREE.DoubleSide && m.blending === THREE.AdditiveBlending && !m.forceSinglePass) m.forceSinglePass = true;
      if (!lite) return;
      if (o.isHemisphereLight) { lights.push(o, o.intensity); o.intensity += boost; return; }
      if (!m || Array.isArray(m) || !m.isMeshStandardMaterial) return;
      const l = this._stand(m);
      sw.push(o, m);
      o.material = l;
    });
  }
  end(scene) {
    const hid = this.hidden;
    this.culled = hid.length;
    for (let i = 0; i < hid.length; i++) hid[i].visible = true;
    hid.length = 0;
    const sw = this.swapped;
    for (let i = 0; i < sw.length; i += 2) sw[i].material = sw[i + 1];
    sw.length = 0;
    const pk = this.packed;
    for (let i = 0; i < pk.length; i += 2) pk[i].count = pk[i + 1];
    pk.length = 0;
    const L = this.lights;
    for (let i = 0; i < L.length; i += 2) L[i].intensity = L[i + 1];
    L.length = 0;
    if (this.fill.parent) scene.remove(this.fill);
  }

  _stand(m) {
    let pair = this.stand.get(m);
    if (!pair) this.stand.set(m, (pair = [null, null]));
    const k = this.level === 2 ? 1 : 0;
    let l = pair[k];
    if (!l) {
      l = pair[k] = k ? new THREE.MeshLambertMaterial() : new THREE.MeshPhongMaterial();
      l.userData.src = -1;
      l.forceSinglePass = true; // (see-through glass in one pass, not two)
      const key = m.onBeforeCompile === baseCompile ? null : m.customProgramCacheKey();
      if (key !== null && !(k && SHINE_ONLY.test(key))) { // (the Titans' palette shader patch works on these too)
        l.onBeforeCompile = m.onBeforeCompile;
        l.customProgramCacheKey = () => `${key}|lite${k}`;
      }
    }
    if (l.userData.src !== m.version) { // made, or the material changed: copy it all, recompile
      l.userData.src = m.version;
      for (const p of ONCE) if (p in l) l[p] = m[p];
      for (const p of MAPS) if (p in l && m[p] !== undefined) { if (m[p]?.isVector2) l[p].copy(m[p]); else l[p] = m[p]; }
      if (!k) { // Phong: its shine from how glossy the material is (and the colour of a metal's)
        const gloss = 1 - (m.roughness ?? 1), cc = m.clearcoat || 0, metal = m.metalness || 0;
        l.shininess = 6 + 140 * gloss * gloss + 60 * cc;
        if (metal > 0.5) l.specular.copy(m.color).multiplyScalar(0.25 + 0.6 * gloss);
        else l.specular.setScalar(0.03 + 0.45 * gloss * gloss + 0.3 * cc);
      }
      l.needsUpdate = true;
    }
    for (const p of LIVE) l[p] = m[p];
    l.color.copy(m.color);
    if (m.metalness > 0.5) l.color.multiplyScalar(k ? 0.45 : 0.42); // (a metal was mostly its reflection; 0.94: 0.62 made china of it)
    l.emissive.copy(m.emissive);
    l.map = m.map;
    return l;
  }

}
