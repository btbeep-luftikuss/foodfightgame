// Shadows on High for a fraction of the work (0.98).
// The shadow map covers the whole map at 4096 x 4096 and is drawn again 30 times a second, because Titans and flying
// food move. Everything else in it (all the scenery, the bigger part by far) never does. So the scenery's shadows are
// drawn once and kept in a second picture; each refresh puts back the kept picture where something stood last time
// and draws only what moves, and of that only what could throw a shadow into view.
// Medium (shadows drawn once) goes through here too, for the leaner shadow map: the grey picture three.js keeps
// beside the depth, which nothing reads, is one byte a point instead of four.
import * as THREE from 'three';

const N = 32; // the map in N x N squares: which of them something moving was drawn into
const FAR_DROP = 60; // how far down a shadow is followed (m): from the ceiling lamps' height to the floor
const WIDE = 0.22, SLACK = 2; // room at the picture's edges (radians, metres): the shadows drawn now are shown for two frames
const _c = new THREE.Vector3(), _l = new THREE.Vector3(), _dir = new THREE.Vector3(), _e = new THREE.Vector3(), _m = new THREE.Matrix4(), _vp = new THREE.Matrix4(), _fr = new THREE.Frustum(), _s = new THREE.Sphere();

export class ShadowKeeper {
  // game: for its world and settings; lite: things it left out of the view must still throw their shadows (lite.js)
  constructor(renderer, game, lite) {
    this.r = renderer; this.game = game; this.lite = lite;
    this.kept = null;      // a second shadow map, with the scenery's shadows alone
    this.of = null; this.world = null; this.sig = 0; // the shadow map, the map (world) and the scenery the kept picture belongs to
    this.at = new Float64Array(16);  // ... and where the sun stood
    this.moving = []; this.off = []; // casters this time: what moves; what's left out of this draw (its castShadow is put back after)
    this.was = new Uint8Array(N * N); this.now = new Uint8Array(N * N);
    this.whole = true;     // (the whole kept picture is due)
    this.on = true;        // (off: as three.js does it, for tests)
    this.stats = { baked: 0, moved: 0, casters: 0, left: 0 };
    const SM = renderer.shadowMap, draw = SM.render, me = this;
    this.draw = (lights, scene, camera) => { SM.needsUpdate = true; draw.call(SM, lights, scene, camera); };
    SM.render = function (lights, scene, camera) {
      if (!SM.enabled || (!SM.autoUpdate && !SM.needsUpdate) || !lights.length) return;
      me.render(lights, scene, camera);
    };
  }

  render(lights, scene, camera) {
    const W = this.game.world, sun = lights[0];
    this.lite.all(true);
    try {
      if (lights.length !== 1 || !sun.isDirectionalLight || sun !== W.sun || !scene.isScene) { this.draw(lights, scene, camera); return; }
      this._map(sun);
      if (!this.on || !this.game.quality.dynamicShadows) { this.whole = true; this.of = null; this.draw(lights, scene, camera); return; }
      this._refresh(lights, scene, camera, W, sun);
    } finally { this.lite.all(false); }
  }

  // The shadow map as three.js would make it, but one byte a point beside the depth.
  _make(w, h) {
    const t = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, generateMipmaps: false });
    const d = t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    d.format = THREE.DepthFormat; d.compareFunction = this.r.state.buffers.depth.getReversed() ? THREE.GreaterEqualCompare : THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    return t;
  }
  _map(sun) {
    const S = sun.shadow, max = this.r.capabilities.maxTextureSize, w = Math.min(max, S.mapSize.x), h = Math.min(max, S.mapSize.y);
    if (S.map && (S.map.width !== w || S.map.height !== h)) { S.map.depthTexture?.dispose(); S.map.dispose(); S.map = null; }
    if (!S.map) { S.map = this._make(w, h); S.map.depthTexture.name = 'sun.shadowMap'; S.camera.updateProjectionMatrix(); }
  }
  make(sun) { if (sun.shadow.map) return; this._map(sun); this.r.initRenderTarget(sun.shadow.map); } // (1.2: before the first draw)
  drop() { if (this.kept) { this.kept.depthTexture?.dispose(); this.kept.dispose(); this.kept = null; } this.of = null; }

  _refresh(lights, scene, camera, W, sun) {
    const S = sun.shadow, SM = this.r.shadowMap, mv = this.moving, off = this.off;
    // what throws shadows: scenery that stands still, and the rest
    mv.length = off.length = 0; let sig = 0, n = 0; this.fixed ||= []; const fx = this.fixed; fx.length = 0;
    const root = W.scene;
    scene.traverseVisible((o) => {
      if (!o.castShadow || !o.isMesh) return;
      if (!o.matrixAutoUpdate && !o.userData.dyn && (o.userData.world || o.userData.merged) && o.parent === root) { fx.push(o); sig = (sig * 31 + o.id) | 0; n++; } else mv.push(o);
    });
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    S.updateMatrices(sun, camera);
    const E = S.camera.matrixWorldInverse.elements; let moved = false;
    for (let i = 0; i < 16; i++) if (Math.abs(this.at[i] - E[i]) > 1e-6) { moved = true; this.at[i] = E[i]; }
    if (this.of !== S.map || this.world !== W || this.sig !== sig || W.shadowDirty || moved) { // the kept picture is of something else: again
      if (this.kept && (this.kept.width !== S.map.width || this.kept.height !== S.map.height)) this.drop();
      if (!this.kept) { this.kept = this._make(S.map.width, S.map.height); this.kept.depthTexture.name = 'sun.shadowsKept'; }
      this.of = S.map; this.world = W; this.sig = sig; W.shadowDirty = false; this.whole = true; this.stats.baked++;
      const map = S.map; S.map = this.kept;
      for (const o of mv) o.castShadow = false;
      try { this.draw(lights, scene, camera); } finally { S.map = map; for (const o of mv) o.castShadow = true; }
    }
    // of what moves, only what could throw a shadow into the picture
    _vp.multiplyMatrices(S.camera.projectionMatrix, S.camera.matrixWorldInverse);
    _dir.setFromMatrixPosition(sun.target.matrixWorld).sub(_c.setFromMatrixPosition(sun.matrixWorld)).normalize();
    const see = this._view(camera), now = this.now, k = 0.5 * S.camera.projectionMatrix.elements[0], q = 0.5 * S.camera.projectionMatrix.elements[5]; now.fill(0);
    let drawn = 0;
    for (const o of mv) {
      if (!this._balls(o, see, k, q)) { off.push(o); continue; }
      drawn++;
    }
    for (const o of fx) off.push(o);
    for (const o of off) o.castShadow = false;
    const r = this.r, clear = r.clear;
    r.clear = () => this._back(S.map); // (three.js wipes the map before it draws: put the kept picture back instead)
    try { this.draw(lights, scene, camera); } finally { r.clear = clear; for (const o of off) o.castShadow = true; }
    const t = this.was; this.was = now; this.now = t; this.whole = false;
    const st = this.stats; st.moved++; st.casters = drawn; st.left = mv.length - drawn; st.fixed = n;
    mv.length = off.length = fx.length = 0; SM.needsUpdate = false;
  }

  // The view, with some room round it; null: anything might be in it.
  _view(cam) {
    if (!cam?.isPerspectiveCamera) return null;
    _m.copy(cam.projectionMatrix); const e = _m.elements;
    e[0] = 1 / Math.tan(Math.min(1.5, Math.atan(1 / e[0]) + WIDE)); e[5] = 1 / Math.tan(Math.min(1.5, Math.atan(1 / e[5]) + WIDE));
    return _fr.setFromProjectionMatrix(_m.multiply(cam.matrixWorldInverse));
  }
  // Could it throw a shadow into view? If so its squares of the map are marked. (Seen as a ball, a generous one for a
  // body, whose arms and legs reach out of the shape it was made in; a list of copies ball by ball.)
  _balls(o, see, k, q) {
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    const n = o.isInstancedMesh ? o.count : 1; let any = false;
    for (let i = 0; i < n; i++) {
      _s.copy(g.boundingSphere);
      if (o.isInstancedMesh) { o.getMatrixAt(i, _m); _s.applyMatrix4(_m); }
      _s.applyMatrix4(o.matrixWorld);
      if (o.isSkinnedMesh) _s.radius = _s.radius * 1.5 + 1;
      if (see && !this._casts(_s, see)) continue;
      any = true;
      if (o.isInstancedMesh && n > 200) { this.now.fill(1); return true; }
      _c.copy(_s.center).applyMatrix4(_vp); // (-1 .. 1 across the map)
      const u = _c.x * 0.5 + 0.5, v = _c.y * 0.5 + 0.5, a = (_s.radius + 0.3) * k, b = (_s.radius + 0.3) * q;
      const x0 = Math.max(0, Math.floor((u - a) * N)), x1 = Math.min(N - 1, Math.floor((u + a) * N)), y0 = Math.max(0, Math.floor((v - b) * N)), y1 = Math.min(N - 1, Math.floor((v + b) * N));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.now[y * N + x] = 1;
    }
    return any;
  }
  // The ball, and the way its shadow falls: is any of it on the seen side of every edge of the view?
  _casts(s, fr) {
    const drop = FAR_DROP / Math.max(0.2, Math.abs(_dir.y));
    _e.copy(s.center).addScaledVector(_dir, drop);
    for (const p of fr.planes) { const r = -s.radius - SLACK; if (p.distanceToPoint(s.center) < r && p.distanceToPoint(_e) < r) return false; }
    return true;
  }

  // The kept picture back into the map: all of it, or the squares something was drawn into last time.
  _back(map) {
    const r = this.r, gl = r.getContext(), P = r.properties, T = r.state; let a = P.get(this.kept).__webglFramebuffer; const b = P.get(map).__webglFramebuffer;
    if (!a) { r.initRenderTarget(this.kept); a = P.get(this.kept).__webglFramebuffer; }
    T.bindFramebuffer(gl.READ_FRAMEBUFFER, a); T.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b);
    const w = map.width, h = map.height, copy = (x0, y0, x1, y1) => gl.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    if (this.whole) copy(0, 0, w, h);
    else for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!this.was[y * N + x]) continue;
      const from = x; while (x < N && this.was[y * N + x]) x++;
      copy(Math.floor((from * w) / N), Math.floor((y * h) / N), Math.floor((x * w) / N), Math.floor(((y + 1) * h) / N));
    }
    T.bindFramebuffer(gl.READ_FRAMEBUFFER, null); T.bindFramebuffer(gl.FRAMEBUFFER, b);
  }
}
