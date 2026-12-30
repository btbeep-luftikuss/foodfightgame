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
import { sendFirst } from './core.js';
const _sph = new THREE.Vector3(), _fr = new THREE.Frustum(), _pv = new THREE.Matrix4(), _im = new THREE.Matrix4(), _ball = new THREE.Sphere();

// what a stand-in copies from its material: every frame (cheap) / when the material changes (its version)
const LIVE = ['opacity', 'transparent', 'visible', 'emissiveIntensity', 'alphaTest', 'depthWrite', 'side'];
const ONCE = ['depthTest', 'blending', 'vertexColors', 'fog', 'toneMapped', 'colorWrite', 'polygonOffset', 'polygonOffsetFactor',
  'polygonOffsetUnits', 'flatShading', 'wireframe', 'premultipliedAlpha', 'alphaToCoverage', 'dithering', 'name'];
const MAPS = ['map', 'alphaMap', 'emissiveMap', 'aoMap', 'aoMapIntensity', 'lightMap', 'lightMapIntensity', 'normalMap', 'normalScale', 'bumpMap', 'bumpScale'];
const baseCompile = THREE.Material.prototype.onBeforeCompile;
const BOTH = [{ start: 0, count: Infinity, materialIndex: 0 }, { start: 0, count: Infinity, materialIndex: 1 }];
const SHINE_ONLY = /^(juicy|look$|utensil-glass)/; // (0.94) shader patches that do nothing to matte shading, or that it does without (the fine grain of a surface): there they all share the plain program (fewer to compile as the tier changes)

// (0.98) The full materials take that soft light from the nine colours too, and look the picture up for their shine alone.
{
  const C = THREE.ShaderChunk, swap = (k, a, b) => { if (!C[k].includes(a)) console.warn('lite: three.js has changed: ' + k); C[k] = C[k].replace(a, b); };
  swap('lights_pars_begin', 'vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );', `if ( ! ( dot( worldNormal, worldNormal ) > 0.5 ) ) worldNormal = vec3( 0.0, 1.0, 0.0 ); // (a sliver with no direction: "not a number", which the glow would spread over the whole screen)
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );`);
  swap('lights_fragment_begin', '#if defined( USE_LIGHT_PROBES )', '#if defined( USE_LIGHT_PROBES ) && ! ( defined( STANDARD ) && defined( USE_ENVMAP ) )');
  swap('lights_fragment_maps', 'iblIrradiance += getIBLIrradiance( geometryNormal );', `#if defined( USE_LIGHT_PROBES ) && defined( STANDARD )
				iblIrradiance += max( vec3( 0.0 ), getLightProbeIrradiance( lightProbe, geometryNormal ) );
			#else
				iblIrradiance += getIBLIrradiance( geometryNormal );
			#endif`);
}

// (0.98) Solid things nearest first, so what they cover is thrown away before it is worked out (three.js goes material
// by material, and all the merged scenery stood at the same distance to it: the lawn and the walls were often worked
// out in full, then painted over). In steps of distance, by material within a step: changing materials costs too.
// Something wide (a floor, a wall) counts as further off than its nearest edge: it lies behind what stands on it. The
// sky (renderOrder below 0) comes after everything solid. o.nearBy is set for each draw in begin(); things of other scenes don't have it.
export function nearFirst(a, b) {
  return (a.renderOrder < 0) - (b.renderOrder < 0) || a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || (a.object.nearBy || 0) - (b.object.nearBy || 0) || a.material.id - b.material.id || a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id;
}
const step = (d) => Math.round(2 * Math.log2(1 + Math.max(0, d) / 4)); // (0, 1, 2 ... at 0, 2, 4, 7, 12, 19, 28 m ...)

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
  if (moved) { sendFirst(o.instanceMatrix, o.count); if (C) sendFirst(o.instanceColor, o.count); }
  return n;
}

export class LiteShading {
  constructor() {
    this.level = 0;
    this.stand = new WeakMap(); // material -> [Phong, Lambert] (forgotten with the material: a map taken down)
    this.swapped = []; this.faces = new WeakMap(); this.cut = []; // (1.3.5) see _faces; the shapes drawn twice, and their own groups
    this.lights = [];
    this.packed = []; // instanced meshes drawing fewer copies than they have, and how many they have
    this.fill = new THREE.AmbientLight('#fff4e8', 0); // added to the scene while it draws
    this.cullPx = 0; this.hidden = []; this.culled = 0;
    this.probe = new THREE.LightProbe(); this.env = null; // (0.98) the soft light of the map's reflections as nine colours (look.js softLight): the picture itself is put aside while the stand-ins draw, they took nothing else from it
  }
  setLevel(level) { this.level = level; }
  // (0.98) For the shadows (shadows.js), which are drawn once the list of what's in view is made: everything that was
  // left out of it back for a moment (on), then away again.
  all(on) {
    for (const o of this.hidden) o.visible = on;
    const pk = this.packed; for (let i = 0; i < pk.length; i += 2) { const n = pk[i].count; pk[i].count = pk[i + 1]; pk[i + 1] = n; }
  }

  // Around a draw of `scene`: in (swap), out (swap back).
  begin(scene, camera, heightPx) {
    if (this.swapped.length || this.hidden.length || this.packed.length) return;
    const lite = this.level > 0, cull = this.cullPx > 0 && camera?.isPerspectiveCamera;
    this._soft(scene, lite);
    if (!lite && !cull) return;
    const E = this.probe.of, env = E ? (scene.environmentIntensity ?? 1) * (E.userData.fill ?? 1) : 0;
    if (lite) {
      this.fill.intensity = 0.95 * env; // the light the environment map gave: an even fill ...
      scene.add(this.fill);
    }
    const boost = 0.42 * env; // ... and a brighter sky/ground light
    const sw = this.swapped, lights = this.lights, hid = this.hidden;
    // pixels across per metre of size at a metre away: half the drawing height over tan(half the field of view)
    const k = cull ? heightPx / Math.tan((camera.fov * Math.PI) / 360) / (this.cullPx * (camera.zoom || 1)) : 0, cp = camera?.position;
    const boxes = cull;
    if (boxes) { camera.updateWorldMatrix(true, false); _fr.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
    scene.traverseVisible((o) => {
      if (boxes && o.isMesh && !o.matrixAutoUpdate && (o.userData.merged || o.userData.liteBatch || (o.userData.world && !o.userData.dyn))) { // (scenery, frozen in place: world.js)
        let q = o.userData.box;
        if (!q) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); q = o.userData.box = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); }
        if (!_fr.intersectsBox(q)) { o.visible = false; hid.push(o); return; }
        o.nearBy = step(q.distanceToPoint(cp) + 0.6 * Math.hypot(q.max.x - q.min.x, q.max.z - q.min.z));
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
        if (o.matrixAutoUpdate) o.nearBy = step(d - r);
      }
      const m = o.material;
      // a see-through two-sided material is drawn twice a frame by three.js (back, then front), recompiling
      // its program choice each time; for an additive one (glows, beams, rings) the order makes no difference
      if (m && m.transparent && m.side === THREE.DoubleSide && m.blending === THREE.AdditiveBlending && !m.forceSinglePass) m.forceSinglePass = true;
      if (m && m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass && o.isMesh && !(lite && m.isMeshStandardMaterial) && (m.isMeshStandardMaterial || m.isMeshBasicMaterial) && m.onBeforeCompile === baseCompile) {
        this.cut.push(o.geometry, o.geometry.groups); o.geometry.groups = BOTH;
        sw.push(o, m); o.material = this._faces(m); return;
      }
      if (!lite) return;
      if (o.isHemisphereLight) { lights.push(o, o.intensity); o.intensity += boost; return; }
      if (!m || Array.isArray(m) || !m.isMeshStandardMaterial) return;
      const l = this._stand(m, o.isInstancedMesh);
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
    const cut = this.cut; for (let i = cut.length - 2; i >= 0; i -= 2) cut[i].groups = cut[i + 1]; // (the last first: a shape may be there twice)
    cut.length = 0;
    const pk = this.packed;
    for (let i = 0; i < pk.length; i += 2) pk[i].count = pk[i + 1];
    pk.length = 0;
    const L = this.lights;
    for (let i = 0; i < L.length; i += 2) L[i].intensity = L[i + 1];
    L.length = 0;
    if (this.fill.parent) scene.remove(this.fill);
    if (this.env) { scene.environment = this.env; this.env = null; }
  }

  // (0.98) The probe, kept in step with the map's reflections; lite: their picture put aside until end().
  _soft(scene, lite) {
    const E = scene.environment, sh = E?.userData.sh;
    if (this.probe.of !== E) { this.probe.of = E; if (sh) { this.probe.sh.copy(sh); scene.add(this.probe); } else this.probe.removeFromParent(); }
    if (!sh) return;
    this.probe.intensity = scene.environmentIntensity ?? 1;
    if (lite) { this.env = E; scene.environment = null; }
  }
  // (0.98) Only the stand-ins, on these things alone, with the light that goes with them: to have their shaders built
  // before they are needed (main.js changeTier). end() undoes it.
  dress(scene, list) {
    if (this.swapped.length) return;
    if (!this.level) { this._soft(scene, false); return; } // (0.99: the probe counts as a light: a shader made without it isn't the one that's drawn with)
    this.fill.intensity = 1; scene.add(this.fill); this._soft(scene, true);
    for (const o of list) if (!Array.isArray(o.material) && o.material.isMeshStandardMaterial) { this.swapped.push(o, o.material); o.material = this._stand(o.material, o.isInstancedMesh); }
  }

  // (1.3.5) See-through things with two sides (the glasses, the jar) are drawn back first, then front. three.js does that
  // with the one material turned round and round again, and chooses its shader anew each time: a dozen glasses, 24 times a
  // frame. Here they have a material for each side for as long as they're drawn, and look just the same.
  _faces(m) {
    let p = this.faces.get(m);
    if (!p) { p = [m.clone(), m.clone()]; p.v = m.version; this.faces.set(m, p); }
    for (let i = 0; i < 2; i++) {
      const q = p[i]; if (p.v !== m.version) { q.copy(m); q.needsUpdate = true; }
      q.opacity = m.opacity; q.visible = m.visible; q.alphaTest = m.alphaTest; q.depthWrite = m.depthWrite; q.color.copy(m.color); q.map = m.map;
      if (m.emissive) { q.emissive.copy(m.emissive); q.emissiveIntensity = m.emissiveIntensity; }
      q.side = i ? THREE.FrontSide : THREE.BackSide;
    }
    p.v = m.version; return p;
  }

  // (1.2: another for things drawn many at once: with one for both, its shader was chosen anew at every change over, a few times a frame)
  _stand(m, many = false) {
    let pair = this.stand.get(m);
    if (!pair) this.stand.set(m, (pair = [null, null, null, null]));
    const k = this.level === 2 ? 1 : 0, at = k + (many ? 2 : 0);
    let l = pair[at];
    if (!l) {
      l = pair[at] = k ? new THREE.MeshLambertMaterial() : new THREE.MeshPhongMaterial();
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
