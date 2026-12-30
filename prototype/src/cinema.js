// The picture of the highlight reels (1.0), as if through a film camera: what the shot is about is sharp, the rest soft;
// richer colours, darker corners, a rush toward the middle on an impact, and everything but the star dimmed while the
// world stands still. Drawn instead of the match's own last steps while a reel plays (not on Low, nor where it's too slow).
//
// Every shader in the scene is written for where it draws to: straight to the screen (Medium), or to a picture with
// finer colours that is finished later (High's glow). Drawing to a picture of the other sort would have them all built
// again, a freeze of seconds. So this one's is of the sort the match uses: `linear` as High's, else like the screen itself.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Glow } from './glow.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// how blurred a point is: 0 in focus, up to 1; less than 0 when it's nearer than what's in focus
const BLUR = `
  uniform sampler2D tDepth; uniform float uNear, uFar, uFocus, uDeep, uBlur;
  float soft(vec2 uv) {
    float z = uNear * uFar / (uFar - texture2D(tDepth, uv).x * (uFar - uNear)), d = z - uFocus;
    return sign(d) * clamp(max(0.0, abs(d) - uDeep) / z * uBlur, 0.0, 1.0);
  }`;

export class Cinema {
  constructor(renderer) {
    this.renderer = renderer;
    this.quad = new FullScreenQuad();
    this.size = new THREE.Vector2(); this.slow = 0; this.off = false; this.force = false;
    // what the reel asks for (director.js): how far off what's sharp is, how deep that is, how soft the rest; how dim and
    // how grey the rest; the rush (and its middle, on screen), the flash
    // (1.3.5) and who it's about: the star, who it's for, the food between them (things to draw), and how much they stand out
    this.look = { focus: 6, deep: 1.1, blur: 0, dim: 0, grey: 0, rush: 0, x: 0.5, y: 0.5, flash: 0, dark: 0, cast: [[], [], []], spot: 0 };
    this.stage = new THREE.Scene(); this.stage.matrixWorldAutoUpdate = false;
    // their shapes, each in a plain colour of its own (red: the star, green: who it's for, blue: the food); fainter behind something
    this.see = { tSee: { value: null }, uSee: { value: new THREE.Vector2(1, 1) } };
    this.shape = ['#f00', '#0f0', '#00f'].map((color) => {
      const m = new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false, side: THREE.DoubleSide });
      m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, this.see); sh.fragmentShader = `uniform sampler2D tSee; uniform vec2 uSee;\n${sh.fragmentShader}`.replace('#include <opaque_fragment>', 'gl_FragColor = vec4(diffuseColor.rgb, gl_FragCoord.z < texture2D(tSee, gl_FragCoord.xy / uSee).x + 0.0004 ? 1.0 : 0.0);'); };
      m.customProgramCacheKey = () => 'reel-shape'; return m;
    });
    const d = { tDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 100 }, uFocus: { value: 6 }, uDeep: { value: 1 }, uBlur: { value: 0 } };
    this.d = d;
    const mat = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    // 1: half size, with how blurred each point is beside its colour
    this.half = mat(`varying vec2 vUv; uniform sampler2D tPic; uniform vec2 uPx; ${BLUR}
      void main() {
        vec3 c = texture2D(tPic, vUv + uPx * vec2(-0.5, -0.5)).rgb + texture2D(tPic, vUv + uPx * vec2(0.5, -0.5)).rgb + texture2D(tPic, vUv + uPx * vec2(-0.5, 0.5)).rgb + texture2D(tPic, vUv + uPx * vec2(0.5, 0.5)).rgb;
        gl_FragColor = vec4(min(c * 0.25, vec3(6.0)), soft(vUv) * 0.5 + 0.5);
      }`, { tPic: { value: null }, uPx: { value: new THREE.Vector2() }, ...d });
    // 2: each point the mean of the points whose blur reaches it (a sharp one never smears over a soft one behind it)
    this.gather = mat(`varying vec2 vUv; uniform sampler2D tHalf; uniform vec2 uR;
      void main() {
        vec4 c0 = texture2D(tHalf, vUv); float b0 = c0.a * 2.0 - 1.0, tot = 1.0, near = 0.0; vec3 c = c0.rgb;
        for (int i = 0; i < 30; i++) {
          float r = sqrt((float(i) + 0.5) / 30.0), a = float(i) * 2.39996;
          vec4 s = texture2D(tHalf, vUv + vec2(cos(a), sin(a)) * r * uR); float b = s.a * 2.0 - 1.0, w = abs(b);
          if (b > b0) w = min(w, abs(b0) * 1.6);
          float m = smoothstep(r - 0.12, r + 0.06, w);
          c += mix(c / tot, s.rgb, m); tot += 1.0;
          near += b < -0.03 ? m : 0.0;
        }
        gl_FragColor = vec4(c / tot, clamp(near / 14.0, 0.0, 1.0));
      }`, { tHalf: { value: null }, uR: { value: new THREE.Vector2() } });
    // 3: sharp and soft together, then the colours
    const last = (linear) => mat(`varying vec2 vUv; uniform sampler2D tPic, tSoft, tGlow, tWho; uniform vec2 uMid, uEdge; uniform float uSpot, uAspect, uRush, uDim, uGrey, uFlash, uDark, uGlow, uT; ${BLUR}
      vec3 at(vec2 uv, out float k) {
        vec4 s = texture2D(tSoft, uv), w = texture2D(tWho, uv); k = max(smoothstep(0.03, 0.3, abs(soft(uv))), s.a);
        k *= 1.0 - uSpot * w.a * max(w.r, max(w.g, w.b)); // (the two it's about: always sharp)
        return mix(texture2D(tPic, uv).rgb, s.rgb, k);
      }
      void main() {
        float k; vec3 c = at(vUv, k);
        vec2 v = vUv - uMid; float r = length(v * vec2(uAspect, 1.0));
        if (uRush > 0.004) {
          vec3 q = c; float o;
          for (int i = 1; i < 9; i++) q += texture2D(tPic, vUv - v * uRush * float(i) / 8.0).rgb;
          c = mix(c, q / 9.0, smoothstep(0.12, 0.5, r));
        }
        ${linear ? 'if (uGlow > 0.0) c += texture2D(tGlow, vUv).rgb; c = toneMapping(c); c = linearToOutputTexel(vec4(c, 1.0)).rgb;' : ''}
        c = clamp(c, 0.0, 1.0);
        if (uSpot > 0.01) { // (1.3.5) the world a little quieter and darker, the two and the food as bright as ever, a line round each
          vec4 w = texture2D(tWho, vUv); vec3 o = vec3(0.0); float in1 = max(w.r, max(w.g, w.b)), me = in1 * w.a;
          for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; o = max(o, texture2D(tWho, vUv + vec2(cos(a), sin(a)) * uEdge).rgb); }
          float g = dot(c, vec3(0.3, 0.59, 0.11));
          c = mix(c, mix(vec3(g), c, 0.62) * 0.7, uSpot * (1.0 - me));
          o *= uSpot * (1.0 - in1);
          c = mix(c, vec3(1.0, 1.0, 0.94), smoothstep(0.2, 0.75, o.b)); c = mix(c, vec3(1.0, 0.27, 0.2), smoothstep(0.2, 0.75, o.g)); c = mix(c, vec3(1.0, 0.82, 0.16), smoothstep(0.2, 0.75, o.r));
        }
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);                          // a little more contrast
        float l = dot(c, vec3(0.3, 0.59, 0.11));
        c = mix(vec3(l), c, 1.1 * (1.0 - uGrey * k));                       // richer; greyer behind the star
        c += mix(vec3(-0.012, 0.0, 0.022), vec3(0.018, 0.006, -0.02), l);   // cool shadows, warm lights
        c *= 1.0 - uDim * k;
        vec2 e = vUv - 0.5; c *= 1.0 - 0.42 * smoothstep(0.3, 0.95, length(e * vec2(uAspect * 0.62, 1.0)) * 1.3);
        c = mix(c, vec3(1.0, 0.97, 0.88), uFlash * exp(-r * r * 3.2));
        c *= 1.0 - uDark;
        float n = fract(sin(dot(vUv * 913.7 + uT, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(c + (n - 0.5) * 0.022, 1.0);
      }`, { tPic: { value: null }, tSoft: { value: null }, tGlow: { value: null }, tWho: { value: null }, uEdge: { value: new THREE.Vector2() }, uSpot: { value: 0 }, uMid: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 }, uRush: { value: 0 }, uDim: { value: 0 }, uGrey: { value: 0 }, uFlash: { value: 0 }, uDark: { value: 0 }, uGlow: { value: 0 }, uT: { value: 0 }, ...d }, { toneMapped: linear });
    this.last = { true: last(true), false: last(false) };
  }

  _targets(linear, bloom) {
    // (1.1) no bigger than it needs to be: at full size on a sharp screen it took up to 190 MB, enough to have a tablet close the page
    const S = this.renderer.getDrawingBufferSize(this.size), few = this.small ? 1.0e6 : 2.3e6, q = Math.min(1, Math.sqrt(few / (S.x * S.y))), w = Math.max(2, Math.round(S.x * q)), h = Math.max(2, Math.round(S.y * q));
    if (this.pic && this.linear === linear && this.pic.width === w && this.pic.height === h) return;
    this.dispose();
    this.linear = linear;
    this.pic = new THREE.WebGLRenderTarget(w, h, { type: linear ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: this.small ? 2 : 4, depthTexture: new THREE.DepthTexture(w, h), resolveDepthBuffer: true, storeMultisampledDepthBuffer: true });
    if (!linear) { // (three.js then writes the shaders as for the screen: finished colours, kept as they come)
      this.pic.isXRRenderTarget = true; this.pic.texture.colorSpace = this.renderer.outputColorSpace; this.pic.texture.internalFormat = 'RGBA8';
    }
    const W = Math.max(2, w >> 1), H = Math.max(2, h >> 1), o = { type: linear ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false };
    const q2 = this.small ? 0.6 : 1; this.who = new THREE.WebGLRenderTarget(Math.round(w * q2), Math.round(h * q2), { samples: this.small ? 0 : 4 });
    this.h1 = new THREE.WebGLRenderTarget(W, H, o); this.h2 = new THREE.WebGLRenderTarget(W, H, o);
    if (linear && bloom) this.glow = new Glow(new THREE.Vector2(W, H), 0.2, 0.3, 1.9);
    this.glow?.setSize(w, h);
  }
  dispose() {
    this.pic?.depthTexture?.dispose(); this.pic?.dispose(); this.h1?.dispose(); this.h2?.dispose(); this.who?.dispose(); this.glow?.dispose();
    this.pic = this.h1 = this.h2 = this.who = this.glow = null;
  }
  // The shaders built ahead (warmup.js), one a call; false: no more.
  warm(linear) {
    const M = [this.half, this.gather, this.last[linear]], m = M[this.warmed = this.warmed || 0];
    if (!m && this.warmed++ === 3) { this._warmShapes(linear); return true; }
    if (!m) return false;
    this.warmed++;
    this._targets(linear, false);
    const R = this.renderer, was = R.getRenderTarget();
    R.setRenderTarget(m === M[2] ? null : this.h1);
    R.compile(new THREE.Mesh(this.quad._mesh?.geometry || new THREE.PlaneGeometry(2, 2), m), new THREE.OrthographicCamera());
    R.setRenderTarget(was);
    if (this.warmed === 3) this.dispose(); // (the pictures themselves only while a reel plays)
    return true;
  }
  _warmShapes(linear) { // (on a body with bones, and on plain food)
    this._targets(linear, false);
    const R = this.renderer, was = R.getRenderTarget(), g = new THREE.BoxGeometry(), bone = new THREE.Bone(), n = g.attributes.position.count, s = new THREE.Scene();
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).fill(0.25), 4));
    const b = new THREE.SkinnedMesh(g, this.shape[0]); b.add(bone); b.bind(new THREE.Skeleton([bone])); s.add(b, new THREE.Mesh(g, this.shape[0]));
    R.setRenderTarget(this.who); R.compile(s, new THREE.PerspectiveCamera()); R.setRenderTarget(was); this.dispose(); g.dispose();
  }
  // The shapes of those the shot is about, by themselves.
  _who(camera) {
    const R = this.renderer, C = this.look.cast, col = R.getClearColor(new THREE.Color()), al = R.getClearAlpha(), info = R.info.autoReset;
    this.see.tSee.value = this.pic.depthTexture; this.see.uSee.value.set(this.who.width, this.who.height);
    R.info.autoReset = false; R.setRenderTarget(this.who); R.setClearColor(0, 0); R.clear();
    if (this.look.spot > 0.01) for (let i = 0; i < 3; i++) if (C[i].length) { this.stage.children = C[i]; this.stage.overrideMaterial = this.shape[i]; R.render(this.stage, camera); }
    this.stage.children = []; R.setClearColor(col, al); R.info.autoReset = info;
  }
  // Is it worth it here? Too slow for a second: never mind, the plain picture from now on.
  ok(ms) {
    if (this.force) return true;
    if (this.off) return false;
    this.slow = ms > 42 ? this.slow + Math.min(ms, 90) : Math.max(0, this.slow - ms * 2); // (one long stop, a tab left and come back to, isn't slowness)
    if (this.slow > 1100) { this.off = true; this.dispose(); }
    return !this.off;
  }

  draw(scene, camera, linear, bloom, t) {
    this._targets(linear, bloom);
    const R = this.renderer, L = this.look, d = this.d, Q = this.quad, auto = R.autoClear;
    R.setRenderTarget(this.pic);
    R.render(scene, camera);
    const pass = (m, to) => { Q.material = m; R.setRenderTarget(to); Q.render(R); };
    R.autoClear = false;
    d.tDepth.value = this.pic.depthTexture; d.uNear.value = camera.near; d.uFar.value = camera.far;
    d.uFocus.value = L.focus; d.uDeep.value = L.deep; d.uBlur.value = L.blur;
    this._who(camera);
    const a = this.half.uniforms, b = this.gather.uniforms, w = this.pic.width, h = this.pic.height;
    a.tPic.value = this.pic.texture; a.uPx.value.set(1 / w, 1 / h);
    pass(this.half, this.h1);
    b.tHalf.value = this.h1.texture; b.uR.value.set(0.017 * h / w, 0.017);
    pass(this.gather, this.h2);
    if (this.glow) this.glow.render(R, null, this.pic);
    const m = this.last[linear], u = m.uniforms;
    u.tPic.value = this.pic.texture; u.tSoft.value = this.h2.texture; u.tGlow.value = this.glow?.picture || null; u.uGlow.value = this.glow ? 1 : 0;
    u.tWho.value = this.who.texture; u.uSpot.value = L.spot; const e = Math.max(1.6, h * 0.0031); u.uEdge.value.set(e / w, e / h);
    u.uMid.value.set(L.x, L.y); u.uAspect.value = w / h; u.uRush.value = L.rush; u.uDim.value = L.dim; u.uGrey.value = L.grey; u.uFlash.value = L.flash; u.uDark.value = L.dark; u.uT.value = t % 7;
    pass(m, null);
    R.autoClear = auto;
  }
}
