// The shared look (0.94): what makes simple shapes read as rich ones, without a single image file.
//  - makeEnv: what shiny things reflect, a small painted room of its own for each map
//  - detailed: fine grain, weave, speckle or grass over a surface, the same size everywhere (from world position)
//  - juicy: fruit that glows a little where the light turns to shade, and a soft light along its upper edge
//  - rbox, paintBy, shadeHex: rounded boxes and painted shading
//  - bakeAO and contactShadows: scenery darkens towards its foot and sits in a soft shadow (every graphics tier)
// Nothing here uses Math.random: maps are built from a seed that every player online shares (world.js).
import * as THREE from 'three';
import { groundHeight, groundCollider } from './core.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// ---------------------------------------------------------------- reflections
const ENVS = {
  // fill: how much plain light lite.js puts in its place; sky, horizon, ground (as painted), then glowing panels [x, y, z, width, height, colour, strength]
  kitchen: { fill: 0.72, sky: '#f2ebe0', mid: '#a2968c', low: '#5e5354', panels: [[-7, 3.5, -6, 7, 5, '#fff6e2', 9], [5, 8, 2, 5, 2.4, '#fff1d6', 6], [8, 2, 5, 2.4, 5, '#cfe2f2', 2.2]] },
  backyard: { fill: 0.8, sky: '#6fb2e6', mid: '#dcebf2', low: '#6d9150', panels: [[6, 9, 5, 2.6, 2.6, '#fff4d8', 26], [-6, 6, -5, 7, 2.4, '#ffffff', 2.2]] },
  restaurant: { fill: 0.4, sky: '#7a6052', mid: '#a5836a', low: '#4e3a3a', panels: [[-6, 6, -3, 1.2, 1.2, '#ffc772', 22], [5, 7, -5, 1.2, 1.2, '#ffc772', 22], [2, 7, 6, 1.2, 1.2, '#ffc772', 22], [-3, 7.5, 5, 1.2, 1.2, '#ffd08a', 20], [7, 5, 2, 1.0, 1.0, '#ffc06a', 18], [-8, 3, 6, 3, 4, '#7f93d8', 2.4], [0, 8.5, 0, 6, 3, '#ffe2b4', 3.2]] },
  studio: { fill: 0.8, sky: '#eef1f5', mid: '#c4ccd6', low: '#8d97a6', panels: [[-5, 7, 5, 5, 4, '#ffffff', 7], [7, 3, 4, 2.4, 6, '#ffffff', 4], [0, 4, -8, 8, 2, '#dfeaff', 3]] },
};
export function makeEnv(renderer, kind = 'kitchen') {
  const E = ENVS[kind] || ENVS.kitchen, s = new THREE.Scene(), trash = [];
  const g = new THREE.SphereGeometry(14, 32, 20), p = g.attributes.position, c = new Float32Array(p.count * 3);
  const sky = new THREE.Color(E.sky), mid = new THREE.Color(E.mid), low = new THREE.Color(E.low), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / 14;
    if (h >= 0) t.copy(mid).lerp(sky, smooth(0, 0.6, h)); else t.copy(mid).lerp(low, smooth(0, 0.35, -h));
    c[i * 3] = t.r; c[i * 3 + 1] = t.g; c[i * 3 + 2] = t.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const dome = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  s.add(new THREE.Mesh(g, dome)); trash.push(g, dome);
  for (const [x, y, z, w, h, col, k] of E.panels) {
    const pg = new THREE.PlaneGeometry(w, h), pm = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide });
    const m = new THREE.Mesh(pg, pm); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); trash.push(pg, pm);
  }
  const pmrem = new THREE.PMREMGenerator(renderer), rt = pmrem.fromScene(s, 0.03), tex = rt.texture;
  pmrem.dispose(); trash.forEach((o) => o.dispose());
  tex.addEventListener('dispose', () => rt.dispose()); // (the picture lives in its render target: throwing away the texture alone left it on the graphics card)
  tex.userData.fill = E.fill; tex.userData.sh = softLight(renderer, tex);
  return tex;
}

// (0.98) The soft light such a room gives a matte surface, by which way it faces: nine colours say it as well as the
// picture does (spherical harmonics), and working them out is less for each point than looking the picture up (lite.js).
// Fitted to the picture itself: its softest level looked up in 32 x 16 directions. Null: it can't be read here (then
// it is looked up as before).
function softLight(renderer, tex) {
  const W = 32, H = 16, px = new Uint8Array(W * H * 4), was = renderer.getRenderTarget(), high = tex.image?.height || 0; if (!high) return null;
  const top = Math.log2(high) - 2, rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), g = new THREE.PlaneGeometry(2, 2);
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { envMap: { value: tex } },
    defines: { ENVMAP_TYPE_CUBE_UV: '', CUBEUV_TEXEL_WIDTH: (1 / (3 * Math.max(2 ** top, 112))).toFixed(12), CUBEUV_TEXEL_HEIGHT: (1 / high).toFixed(12), CUBEUV_MAX_MIP: top.toFixed(1) },
    vertexShader: 'varying vec2 q; void main() { q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D envMap; varying vec2 q;
#include <common>
#include <cube_uv_reflection_fragment>
void main() { float a = q.x * 6.2831853, b = q.y * 3.14159265; gl_FragColor = vec4(sqrt(textureCubeUV(envMap, vec3(sin(b) * cos(a), cos(b), sin(b) * sin(a)), 1.0).rgb / 8.0), 1.0); }` }); // (square root: finer steps where it is dark)
  const scene = new THREE.Scene(); scene.add(new THREE.Mesh(g, m)); scene.children[0].frustumCulled = false;
  renderer.setRenderTarget(rt); renderer.render(scene, new THREE.Camera()); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(was);
  rt.dispose(); g.dispose(); m.dispose();
  const sh = new THREE.SphericalHarmonics3(), C = sh.coefficients, y = new Array(9), d = new THREE.Vector3(); let sum = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = ((i + 0.5) / W) * Math.PI * 2, b = ((j + 0.5) / H) * Math.PI, o = (j * W + i) * 4, w = 8 * Math.sin(b) * (Math.PI / H) * ((Math.PI * 2) / W);
    THREE.SphericalHarmonics3.getBasisAt(d.set(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)), y);
    const R = (px[o] / 255) ** 2 * w, G = (px[o + 1] / 255) ** 2 * w, B = (px[o + 2] / 255) ** 2 * w; sum += R + G + B;
    for (let k = 0; k < 9; k++) { const v = y[k] * (k ? (k < 4 ? 1.5 : 4) : 1); C[k].x += R * v; C[k].y += G * v; C[k].z += B * v; }
  }
  return sum > 0.05 ? sh : null;
}

// ---------------------------------------------------------------- fine surface detail
// One 256 px tiling picture with four greys in its channels, each averaging one half:
// r wood grain (long along v), g woven cloth, b fine speckle (stone, glaze, paint), a grass and fibres.
let detailTex = null;
function detailMap() {
  if (detailTex) return detailTex;
  const N = 256, d = new Uint8Array(N * N * 4), R = lcg(9417);
  const noise = (nx, ny) => { // smooth value noise that tiles
    const v = Array.from({ length: nx * ny }, R);
    return (x, y) => {
      const fx = (x / N) * nx, fy = (y / N) * ny, ix = Math.floor(fx), iy = Math.floor(fy);
      const u = smooth(0, 1, fx - ix), w = smooth(0, 1, fy - iy), at = (a, b) => v[((b % ny) + ny) % ny * nx + ((a % nx) + nx) % nx];
      return (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - w) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * w;
    };
  };
  const g1 = noise(64, 4), g2 = noise(24, 3), g3 = noise(128, 10), s1 = noise(128, 128), s2 = noise(32, 32), s3 = noise(10, 10), b1 = noise(110, 22), b2 = noise(40, 40), b3 = noise(12, 12);
  const ch = [0, 1, 2, 3].map(() => new Float32Array(N * N));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const ring = Math.sin((x / N) * Math.PI * 2 * 9 + (g2(x, y) - 0.5) * 9); // (flowing lines, as a plank's)
    ch[0][i] = 0.42 * g1(x, y) + 0.22 * g3(x, y) + 0.2 * (0.5 + 0.5 * ring) + 0.16 * g2(x, y);
    const a = Math.sin((x / N) * Math.PI * 2 * 32), b = Math.sin((y / N) * Math.PI * 2 * 32);
    ch[1][i] = 0.36 * (0.5 + 0.5 * a * b) + 0.3 * (0.5 + 0.25 * (Math.abs(a) + Math.abs(b)) - 0.3) + 0.2 * s1(x, y) + 0.14 * s2(x, y);
    ch[2][i] = 0.45 * s1(x, y) + 0.3 * s2(x, y) + 0.25 * s3(x, y);
    ch[3][i] = 0.5 * b1(x, y) + 0.28 * b2(x, y) + 0.22 * b3(x, y);
  }
  ch.forEach((v, k) => { // each stretched to the same spread round one half
    let m = 0, q = 0; for (const x of v) m += x; m /= v.length;
    for (const x of v) q += (x - m) ** 2; q = Math.sqrt(q / v.length);
    for (let i = 0; i < v.length; i++) d[i * 4 + k] = Math.round(Math.min(1, Math.max(0, 0.5 + ((v[i] - m) / q) * 0.19)) * 255);
  });
  detailTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  detailTex.magFilter = THREE.LinearFilter; detailTex.minFilter = THREE.LinearMipmapLinearFilter;
  detailTex.generateMipmaps = true; detailTex.anisotropy = 1; detailTex.needsUpdate = true;
  detailTex.userData = { shared: true };
  return detailTex;
}
const CHANNEL = { grain: 'r', weave: 'g', speckle: 'b', grass: 'a' };
// Multiply a surface's colour by fine detail, laid on by world position, so it is as sharp on a 440 m counter as on
// a book. size: metres one repeat covers. amount: how strong (0.1 subtle, 0.25 clear). macro: slow, wide variation
// (keeps big floors from looking stamped). along: the way wood grain runs, 'x' | 'y' | 'z'; stretch: how much longer
// than wide it is. Works on Standard, Physical, Phong and Lambert materials (lite.js copies it to its stand-ins).
// Every one of them is the same shader program (0.94): what differs is handed over as numbers.
export function detailed(mat, { kind = 'speckle', size = 6, amount = 0.14, macro = 0.05, along = 'x', stretch = kind === 'grain' ? 5 : 1 } = {}) {
  const K = new THREE.Vector4(1 / size, 1 / size / stretch, amount * 2.6, macro), C = new THREE.Vector4(...['r', 'g', 'b', 'a'].map((c) => +(c === (CHANNEL[kind] || 'b'))));
  const A = new THREE.Vector2(along === 'x' ? 1 : 0, along === 'y' ? 1 : 0);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLook: { value: detailMap() }, uLookK: { value: K }, uLookC: { value: C }, uLookA: { value: A } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLookP;\nvarying vec3 vLookN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 lkP = vec4(transformed, 1.0); vec3 lkN = objectNormal;
  #ifdef USE_INSTANCING
    lkP = instanceMatrix * lkP; lkN = mat3(instanceMatrix) * lkN;
  #endif
    vLookP = (modelMatrix * lkP).xyz; vLookN = mat3(modelMatrix) * lkN; }`);
    // across, then along the grain: for a face looking up, along z, along x
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLook;\nuniform vec4 uLookK;\nuniform vec4 uLookC;\nuniform vec2 uLookA;\nvarying vec3 vLookP;\nvarying vec3 vLookN;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  { vec3 p = vLookP, n = abs(vLookN);
    vec2 u = n.y >= n.x && n.y >= n.z ? mix(p.xz, p.zx, uLookA.x) : n.z >= n.x ? mix(p.xy, p.yx, uLookA.x) : mix(p.yz, p.zy, uLookA.y);
    u *= uLookK.xy;
    float d = dot(texture2D(uLook, u), uLookC) - 0.5; // (one look-up: this runs for nearly every pixel, and a second one could not be seen)
    float w = sin(p.x * 0.17 + 1.7 * sin(p.z * 0.071)) * sin(p.z * 0.139 + 1.3 * sin(p.x * 0.053 + p.y * 0.09));
    diffuseColor.rgb *= max(0.0, 1.0 + d * uLookK.z + w * uLookK.w); }`);
  };
  mat.customProgramCacheKey = () => 'look';
  mat.userData.look = true; // (world.js: the lowest tiers may drop it)
  return mat;
}

// ---------------------------------------------------------------- food that looks good enough to eat
// glow: how much light seems to come through (0.15 a crust, 0.5 a grape, 0.8 jelly). rim: a soft light on the upper
// edge, which keeps food readable against any floor. Low's cheapest (matte) shading leaves both out.
export function juicy(mat, { glow = 0.35, rim = 0.4 } = {}) {
  const K = new THREE.Vector2(glow, rim); // (numbers, not text: every juicy material is one shader program)
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uJuicy = { value: K };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uJuicy;').replace('#include <opaque_fragment>', `
  #ifndef LAMBERT
  { vec3 jN = normalize(normal), jV = normalize(vViewPosition), jA = diffuseColor.rgb;
    vec3 jS = jA * jA / max(max(jA.r, max(jA.g, jA.b)), 0.05); // (its own colour, deeper)
    vec3 jUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    float up = dot(jN, jUp);
    #if NUM_DIR_LIGHTS > 0
      vec3 jL = directionalLights[0].direction; float nl = dot(jN, jL);
      outgoingLight += jS * uJuicy.x * (0.85 * smoothstep(-0.65, 0.0, nl) * (1.0 - smoothstep(0.0, 0.6, nl)) + 1.1 * pow(max(0.0, dot(jV, -normalize(jL + jN * 0.25))), 3.0));
    #endif
    outgoingLight *= mix(vec3(1.0), vec3(0.86, 0.79, 0.9), smoothstep(0.1, 0.9, -up));
    float jR = pow(1.0 - clamp(dot(jN, jV), 0.0, 1.0), 3.0);
    outgoingLight += mix(jA, vec3(1.0), 0.35) * jR * smoothstep(-0.2, 0.8, up) * uJuicy.y; }
  #endif
  #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'juicy';
  return mat;
}
// Keep a shader patch (either of the above) when a material is cloned: three.js leaves it behind.
export function cloneMat(m) {
  const c = m.clone();
  if (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; }
  return c;
}

// ---------------------------------------------------------------- shapes and paint
// A box with rounded edges, its faces exactly where a plain box's are (so it still fills its solid shape). r: how
// round (metres); seg: 1 a plain bevel (108 triangles), 2 rounder (300). UVs run 0..1 across each face, as a box's.
export function rbox(w, h, d, r = null, seg = 1) {
  const R = Math.min(r ?? Math.min(0.8, Math.max(0.12, 0.05 * Math.min(w, h, d))), w * 0.499, h * 0.499, d * 0.499);
  const n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed();
  const p = g.attributes.position, N = g.attributes.normal, uv = g.attributes.uv;
  const H = [w / 2, h / 2, d / 2], inner = H.map((v) => v - R), q = [0, 0, 0], s = [0, 0, 0], o = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    const c = [p.getX(i), p.getY(i), p.getZ(i)], fn = [N.getX(i), N.getY(i), N.getZ(i)];
    for (let k = 0; k < 3; k++) {
      const j = Math.round((c[k] + 0.5) * n), low = j <= seg; // the grid line: the first ones round one edge, the last the other
      s[k] = (low ? -1 : 1) * inner[k];
      const a = low ? -(1 - j / seg) : (j - seg - 1) / seg; // -1..1 over the rounded part
      o[k] = Math.tan(a * Math.PI / 4);
      if (fn[k]) o[k] = fn[k];
    }
    const l = Math.hypot(o[0], o[1], o[2]) || 1;
    for (let k = 0; k < 3; k++) q[k] = s[k] + (o[k] / l) * R;
    p.setXYZ(i, q[0], q[1], q[2]); N.setXYZ(i, o[0] / l, o[1] / l, o[2] / l);
    const ax = fn[0] ? [2, 1, -fn[0]] : fn[1] ? [0, 2, 1] : [0, 1, fn[2]]; // which way u and v run on this face
    uv.setXY(i, 0.5 + (ax[2] * q[ax[0]]) / (2 * H[ax[0]]), fn[1] ? 0.5 - (fn[1] * q[2]) / (2 * H[2]) : 0.5 + q[1] / (2 * H[1]));
  }
  g.parameters = undefined; g.type = 'BufferGeometry';
  return g;
}
// Paint every corner of a shape: fn(x, y, z, nx, ny, nz, colour) sets the colour. (Use with vertexColors: true.)
const _pc = new THREE.Color();
export function paintBy(geo, fn) {
  const p = geo.attributes.position, n = geo.attributes.normal, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    _pc.setRGB(1, 1, 1);
    fn(p.getX(i), p.getY(i), p.getZ(i), n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0, _pc);
    a[i * 3] = _pc.r; a[i * 3 + 1] = _pc.g; a[i * 3 + 2] = _pc.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
// Between any number of colours, t from 0 to 1 (blended as light, so no muddy middles).
const _ra = new THREE.Color(), _rb = new THREE.Color();
export function ramp(stops, t, out = new THREE.Color()) {
  const u = Math.min(0.99999, Math.max(0, t)) * (stops.length - 1), i = Math.floor(u);
  return out.copy(_ra.set(stops[i])).lerp(_rb.set(stops[i + 1]), u - i);
}

// ---------------------------------------------------------------- grounding: baked shade and contact shadows
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
const plainSolid = (o) => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.userData.world && !o.userData.dyn && !o.userData.noShade && !Array.isArray(o.material) && o.visible
  && o.material.isMeshStandardMaterial && !o.material.transparent && o.geometry.attributes.position && o.geometry.attributes.normal;
const glows = (m) => m.emissive.r + m.emissive.g + m.emissive.b > 0.004; // (these change as the game runs: left alone)

// Cut a shape's triangles along level lines (world heights), so shade painted on its corners has corners to sit on.
function slice(geo, mw, levels) {
  const src = geo.index ? geo.toNonIndexed() : geo, names = Object.keys(src.attributes).filter((n) => ['position', 'normal', 'uv', 'color'].includes(n));
  const off = {}; let S = 0; for (const n of names) { off[n] = S; S += src.attributes[n].itemSize; }
  let tris = [];
  const P = src.attributes.position;
  const e = mw.elements, wy = (v) => e[1] * v[0] + e[5] * v[1] + e[9] * v[2] + e[13];
  for (let i = 0; i < P.count; i += 3) {
    const t = [];
    for (let k = 0; k < 3; k++) { const v = new Array(S); for (const n of names) { const a = src.attributes[n]; for (let c = 0; c < a.itemSize; c++) v[off[n] + c] = a.array[(i + k) * a.itemSize + c]; } t.push(v); }
    tris.push(t);
  }
  const mix = (a, b, u) => a.map((x, i) => x + (b[i] - x) * u);
  for (const L of levels) {
    const out = [];
    for (const t of tris) {
      const h = t.map((v) => wy(v) - L), up = h.map((x) => x > 1e-3), dn = h.map((x) => x < -1e-3);
      if (!up.some(Boolean) || !dn.some(Boolean)) { out.push(t); continue; }
      const poly = [[], []]; // above, below
      for (let k = 0; k < 3; k++) {
        const a = t[k], b = t[(k + 1) % 3], ha = h[k], hb = h[(k + 1) % 3];
        if (ha >= 0) poly[0].push(a); if (ha <= 0) poly[1].push(a);
        if ((ha > 0 && hb < 0) || (ha < 0 && hb > 0)) { const m = mix(a, b, ha / (ha - hb)); poly[0].push(m); poly[1].push(m); }
      }
      for (const q of poly) for (let k = 1; k + 1 < q.length; k++) out.push([q[0], q[k], q[k + 1]]);
    }
    tris = out;
  }
  const g = new THREE.BufferGeometry();
  for (const n of names) {
    const s = src.attributes[n].itemSize, a = new Float32Array(tris.length * 3 * s); let j = 0;
    for (const t of tris) for (const v of t) for (let c = 0; c < s; c++) a[j++] = v[off[n] + c];
    g.setAttribute(n, new THREE.BufferAttribute(a, s));
  }
  return g;
}

// Where a piece of scenery stands: its lowest height and the surface right under it (null: it hangs or floats).
function footing(o) {
  const p = o.geometry.attributes.position; let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < p.count; i++) { const y = _v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).y; if (y < lo) lo = y; if (y > hi) hi = y; }
  const band = lo + Math.max(0.12, Math.min(1.2, (hi - lo) * 0.12)), pts = []; let cx = 0, cz = 0;
  for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (_v.y <= band) { pts.push([_v.x, _v.z]); cx += _v.x; cz += _v.z; } }
  cx /= pts.length; cz /= pts.length;
  const s = groundHeight(cx, cz, lo + 0.45, 0, 0);
  return { lo, hi, pts, cx, cz, ground: Math.abs(lo - s) < 0.6 ? s : null };
}

// Darken scenery towards the surface it stands on, and underneath: painted into its corners once, free afterwards.
export function bakeAO(root) {
  const swap = new Map();
  for (const o of root.children) {
    if (!plainSolid(o) || glows(o.material)) continue;
    const F = o.userData.footing = footing(o), tall = F.hi - F.lo;
    if (tall < 0.35) continue; // (floors, rugs, plates)
    const H = F.ground === null ? 0 : Math.min(6, Math.max(0.5, tall * 0.4));
    let g = o.geometry;
    if (H) {
      // only shapes with long upright edges need cutting; fine meshes already have corners enough
      const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
      g = tris < 260 && tall > 2.5 ? slice(g, o.matrixWorld, tall > 9 ? [F.ground + H * 0.3, F.ground + H] : [F.ground + H * 0.5]) : g.clone(); // (small things: their own corners do)
    } else g = g.clone();
    const p = g.attributes.position, n = g.attributes.normal, had = o.material.vertexColors && g.attributes.color;
    const c = had ? g.attributes.color : new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3);
    _nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      const y = _v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).y;
      const ny = _n.fromBufferAttribute(n, i).applyMatrix3(_nm).normalize().y;
      let k = H ? 0.62 + 0.38 * Math.sqrt(smooth(-0.1 * H, H, y - F.ground)) : 1;
      if (ny > 0.7) k = Math.max(k, 0.9);
      if (ny < -0.4) k *= 0.76;
      const d = 1 - k; // the shade leans to plum, not to grey
      c.setXYZ(i, c.getX(i) * (1 - d * 0.96), c.getY(i) * (1 - d * 1.08), c.getZ(i) * (1 - d * 0.86));
    }
    g.setAttribute('color', c);
    if (o.geometry.parameters && g !== o.geometry) { g.parameters = o.geometry.parameters; g.type = o.geometry.type; } // (world.js _twoSided looks at them)
    o.geometry = g;
    if (!had) { if (!swap.has(o.material)) { const m = cloneMat(o.material); m.vertexColors = true; swap.set(o.material, m); } o.material = swap.get(o.material); }
  }
}

function hull(pts, most) {
  const P = pts.map((p) => [Math.round(p[0] * 20) / 20, Math.round(p[1] * 20) / 20]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const X = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (L) => { const h = []; for (const p of L) { while (h.length > 1 && X(h[h.length - 2], h[h.length - 1], p) <= 1e-6) h.pop(); h.push(p); } h.pop(); return h; };
  let H = [...half(P), ...half(P.slice().reverse())];
  while (H.length > most) { // drop the corner that says least
    let bi = 0, bv = Infinity;
    for (let i = 0; i < H.length; i++) { const v = Math.abs(X(H[(i + H.length - 1) % H.length], H[i], H[(i + 1) % H.length])); if (v < bv) { bv = v; bi = i; } }
    H.splice(bi, 1);
  }
  return H;
}
// A soft dark patch on the surface round the foot of everything that stands on it: one shape, one draw, under the splats.
export function contactShadows(root, { color = '#2a1830', strength = 0.5 } = {}) {
  const pos = [], col = [], c = new THREE.Color(color);
  const items = root.children.filter((o) => plainSolid(o) || (o.isMesh && o.userData.world && !o.userData.dyn && !o.isInstancedMesh && Array.isArray(o.material)));
  for (const o of items) {
    const F = o.userData.footing || footing(o);
    if (F.ground === null || F.hi - F.lo < 0.15) continue;
    let H = hull(F.pts, 10); if (H.length < 3) continue;
    let w = 0; for (const a of H) for (const b of H) w = Math.max(w, Math.hypot(a[0] - b[0], a[1] - b[1]));
    if (w < 1 || w > 700) continue;
    const small = w < 7; if (small) H = hull(H, 6); // (a small thing's shadow: fewer corners, fewer rings)
    const spread = Math.min(5, Math.max(0.5, 0.35 * Math.min(w, (F.hi - F.lo) * 1.6))), A = strength * Math.min(1, 0.45 + (F.hi - F.lo) * 0.12);
    const S = groundCollider(F.cx, F.cz, F.ground);
    const clampTo = (x, z) => { // never past the edge of what it stands on
      if (!S || S.top < -35) return [x, z];
      if (S.type === 'box') return [Math.min(S.maxX - 0.02, Math.max(S.minX + 0.02, x)), Math.min(S.maxZ - 0.02, Math.max(S.minZ + 0.02, z))];
      const dx = x - S.x, dz = z - S.z, d = Math.hypot(dx, dz), r = S.r - 0.05;
      return d > r ? [S.x + (dx / d) * r, S.z + (dz / d) * r] : [x, z];
    };
    const n = H.length, dir = H.map((p, i) => { // outward at each corner
      const a = H[(i + n - 1) % n], b = H[(i + 1) % n], e1 = [p[1] - a[1], a[0] - p[0]], e2 = [b[1] - p[1], p[0] - b[0]];
      const l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1; let x = e1[0] / l1 + e2[0] / l2, z = e1[1] / l1 + e2[1] / l2; const l = Math.hypot(x, z) || 1;
      return [x / l, z / l];
    });
    const y = F.ground + 0.035, rings = (small ? [[-0.1, 0.9], [0.4, 0.32], [1, 0]] : [[-0.25, 1], [0.12, 0.72], [0.42, 0.28], [1, 0]]).map(([k, a]) => [H.map((p, i) => clampTo(p[0] + dir[i][0] * spread * k, p[1] + dir[i][1] * spread * k)), a * A]);
    const put = (p, a) => { pos.push(p[0], y, p[1]); col.push(c.r, c.g, c.b, a); };
    const base = rings[0][0]; for (let i = 1; i + 1 < n; i++) { put(base[0], rings[0][1]); put(base[i + 1], rings[0][1]); put(base[i], rings[0][1]); }
    for (let r = 0; r < rings.length - 1; r++) {
      const [a, aa] = rings[r], [b, ba] = rings[r + 1];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; put(a[i], aa); put(a[j], aa); put(b[j], ba); put(a[i], aa); put(b[j], ba); put(b[i], ba); }
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 4));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  m.renderOrder = 0.5; m.name = 'contact'; m.userData.noStain = true; m.matrixAutoUpdate = false;
  root.add(m);
  return m;
}

// ---------------------------------------------------------------- corners shared
// A shape with an index: corners that are the same in every way (bit for bit) become one, so the graphics card works
// each out once. (A shape that has an index already keeps it.)
export function weld(g) {
  if (g.index) return g;
  const names = Object.keys(g.attributes), A = names.map((k) => g.attributes[k]), n = g.attributes.position.count;
  if (A.some((a) => !(a.array instanceof Float32Array) || a.isInterleavedBufferAttribute)) { g.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1)); return g; }
  const S = A.reduce((q, a) => q + a.itemSize, 0), V = new Int32Array(n * S); let off = 0;
  for (const a of A) {
    const b = new Int32Array(a.array.buffer, a.array.byteOffset, a.array.length), z = a.itemSize;
    for (let i = 0; i < n; i++) for (let c = 0; c < z; c++) { const v = b[i * z + c]; V[i * S + off + c] = v === -2147483648 ? 0 : v; } // (minus nought is nought)
    off += z;
  }
  let cap = 1; while (cap < n * 2) cap <<= 1;
  const T = new Int32Array(cap).fill(-1), I = new Uint32Array(n), keep = new Uint32Array(n); let m = 0;
  for (let i = 0; i < n; i++) {
    let h = 17; const p = i * S; for (let c = 0; c < S; c++) { h = Math.imul(h ^ V[p + c], 0x5bd1e995); h ^= h >>> 15; }
    for (h &= cap - 1; ; h = (h + 1) & (cap - 1)) {
      const j = T[h]; if (j < 0) { T[h] = m; keep[m] = i; I[i] = m++; break; }
      const q = keep[j] * S; let c = 0; while (c < S && V[p + c] === V[q + c]) c++;
      if (c === S) { I[i] = j; break; }
    }
  }
  A.forEach((a, k) => { const z = a.itemSize, o = new Float32Array(m * z); for (let i = 0; i < m; i++) for (let c = 0; c < z; c++) o[i * z + c] = a.array[keep[i] * z + c]; g.setAttribute(names[k], new THREE.BufferAttribute(o, z)); });
  g.setIndex(new THREE.BufferAttribute(I, 1));
  return g;
}
