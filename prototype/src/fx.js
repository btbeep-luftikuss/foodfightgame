// Visual and audio feedback: pooled instanced particles, synthesized sound, camera shake.
import * as THREE from 'three';
import { G, rand, clamp, sendFirst } from './core.js';

const _dk = new THREE.Vector3();

// ---------------------------------------------------------------------------
// Particles: one InstancedMesh per look, structure-of-arrays storage, swap-remove.
class ParticlePool {
  constructor(scene, geometry, material, capacity, stretch = false) {
    this.cap = capacity; this.stretch = stretch; this.long = this.fat = 1; this.mix = 0;
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.castShadow = false;
    scene.add(this.mesh);
    const n = capacity;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3);
    this.life = new Float32Array(n); this.max = new Float32Array(n);
    this.size = new Float32Array(n); this.grav = new Float32Array(n);
    this.drag = new Float32Array(n); this.grow = new Float32Array(n);
    this.rot = new Float32Array(n);
    this.count = 0;
  }
  spawn(px, py, pz, vx, vy, vz, life, size, color, grav = 1, drag = 0.3, grow = 0) {
    let i = this.count;
    if (i >= this.cap) i = (Math.random() * this.cap) | 0; // recycle a random live particle
    else this.count++;
    const i3 = i * 3;
    this.p[i3] = px; this.p[i3 + 1] = py; this.p[i3 + 2] = pz;
    this.v[i3] = vx; this.v[i3 + 1] = vy; this.v[i3 + 2] = vz;
    this.life[i] = life; this.max[i] = life; this.size[i] = size;
    this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow; this.rot[i] = Math.random() * 6.28;
    this.mesh.instanceColor.setXYZ(i, color.r, color.g, color.b);
  }
  update(dt) {
    const { p, v } = this;
    for (let i = 0; i < this.count; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this._kill(i); i--; continue; }
      const i3 = i * 3, k = Math.exp(-this.drag[i] * dt);
      v[i3] *= k; v[i3 + 1] = v[i3 + 1] * k - G * this.grav[i] * dt; v[i3 + 2] *= k;
      p[i3] += v[i3] * dt; p[i3 + 1] += v[i3 + 1] * dt; p[i3 + 2] += v[i3 + 2] * dt;
      this.rot[i] += dt * 4;
    }
    // (0.53) each particle's matrix written straight into the buffer: turned by rot about x then 0.7 rot about y
    // (as an Euler rotation, XYZ order), scaled, placed. The same numbers compose() makes, without the objects.
    const M = this.mesh.instanceMatrix.array;
    for (let i = 0; i < this.count; i++) {
      const t = this.life[i] / this.max[i];
      let s = this.fat * this.size[i] * (this.grow[i] ? 1 + this.grow[i] * (1 - t) : Math.min(1, t * 3));
      if (this.mix) { const h = (this.max[i] * 97.3) % 1; s *= 0.34 + 0.95 * h * h * h; } // (1.0: a few big drops and many fine ones)
      const o = i * 16;
      if (this.stretch) { // (0.90) a drop in flight: drawn out along where it's going, the faster the longer (as thin as it's long)
        const vx = v[i * 3], vy = v[i * 3 + 1], vz = v[i * 3 + 2], sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (sp > 0.5) {
          const yx = vx / sp, yy = vy / sp, yz = vz / sp, f = 1 + Math.min(2.2, sp * 0.075) * this.long, sl = s * f, sw = s / Math.sqrt(f);
          // x: across (y x world-up, or world-x when going straight up or down), z: the third
          let xx = yz, xy = 0, xz = -yx; let l = Math.sqrt(xx * xx + xz * xz);
          if (l < 1e-3) { xx = 0; xy = -yz; xz = yy; l = Math.sqrt(xy * xy + xz * xz); }
          xx /= l; xy /= l; xz /= l;
          const zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx;
          M[o] = xx * sw; M[o + 1] = xy * sw; M[o + 2] = xz * sw; M[o + 3] = 0;
          M[o + 4] = yx * sl; M[o + 5] = yy * sl; M[o + 6] = yz * sl; M[o + 7] = 0;
          M[o + 8] = zx * sw; M[o + 9] = zy * sw; M[o + 10] = zz * sw; M[o + 11] = 0;
          M[o + 12] = p[i * 3]; M[o + 13] = p[i * 3 + 1]; M[o + 14] = p[i * 3 + 2]; M[o + 15] = 1;
          continue;
        }
      }
      const a = this.rot[i], ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(a * 0.7), sb = Math.sin(a * 0.7);
      M[o] = cb * s; M[o + 1] = sa * sb * s; M[o + 2] = -ca * sb * s; M[o + 3] = 0;
      M[o + 4] = 0; M[o + 5] = ca * s; M[o + 6] = sa * s; M[o + 7] = 0;
      M[o + 8] = sb * s; M[o + 9] = -sa * cb * s; M[o + 10] = ca * cb * s; M[o + 11] = 0;
      M[o + 12] = p[i * 3]; M[o + 13] = p[i * 3 + 1]; M[o + 14] = p[i * 3 + 2]; M[o + 15] = 1;
    }
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    sendFirst(this.mesh.instanceMatrix, this.count); sendFirst(this.mesh.instanceColor, this.count); // (0.98)
  }
  _kill(i) {
    const last = --this.count;
    if (i === last) return;
    const i3 = i * 3, l3 = last * 3;
    for (let k = 0; k < 3; k++) { this.p[i3 + k] = this.p[l3 + k]; this.v[i3 + k] = this.v[l3 + k]; }
    this.life[i] = this.life[last]; this.max[i] = this.max[last]; this.size[i] = this.size[last];
    this.grav[i] = this.grav[last]; this.drag[i] = this.drag[last]; this.grow[i] = this.grow[last];
    this.rot[i] = this.rot[last];
    const c = this.mesh.instanceColor;
    c.setXYZ(i, c.getX(last), c.getY(last), c.getZ(last));
  }
  clear() { this.count = 0; this.mesh.count = 0; }
}

const C = (hex) => new THREE.Color(hex);
const _white = new THREE.Color(1, 1, 1);
// an 8-point spiky star, soft in the middle (made from numbers: no canvas)
let _starTex = null;
function starTexture() {
  if (_starTex) return _starTex;
  const N = 96, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (x + 0.5) / N - 0.5, dy = (y + 0.5) / N - 0.5, r = Math.hypot(dx, dy) * 2, a = Math.atan2(dy, dx);
    const spikes = Math.pow(Math.abs(Math.cos(a * 4)), 3) * 0.7 + Math.pow(Math.abs(Math.cos(a * 4 + Math.PI / 4)), 9) * 0.45; // (8 points: 4 long, 4 short)
    const edge = 0.22 + 0.78 * spikes, v = Math.max(0, 1 - r / edge), core = Math.max(0, 1 - r / 0.25);
    const al = Math.min(1, Math.pow(v, 0.8) + core), o = (y * N + x) * 4;
    d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = al * 255;
  }
  _starTex = new THREE.DataTexture(d, N, N); _starTex.magFilter = _starTex.minFilter = THREE.LinearFilter; _starTex.needsUpdate = true;
  return _starTex;
}
export const PALETTE = { // (also the highlight reels' knockout splash)
  tomato: [C('#d8231b'), C('#ff4a2e'), C('#b3120f')],
  seed: [C('#f3e3a0'), C('#e9d27a')],
  ice: [C('#dff6ff'), C('#aee4ff'), C('#ffffff')],
  soda: [C('#6b2f14'), C('#8a4a22'), C('#f6e7d0')],
  carrot: [C('#ff8a1c'), C('#f06f0a'), C('#ffb14d')],
  banana: [C('#ffe14a'), C('#f5d020'), C('#fff3a8')],
  cheese: [C('#ffc93c'), C('#f5b20f'), C('#ffe08a')],
  steam: [C('#ffffff'), C('#eef4f7')],
  foam: [C('#ffffff'), C('#e8f7ff'), C('#d7f0ff')],
  honey: [C('#ffb300'), C('#ffd35c')],
  ember: [C('#ff6a00'), C('#ffae00'), C('#ff3d00')],
  water: [C('#bfe8ff'), C('#8fd3ff'), C('#ffffff')],
  dust: [C('#d9c7a8'), C('#c9b490')],
  crumb: [C('#d4a15a'), C('#b98240'), C('#3b2112')],
  grape: [C('#6b2a86'), C('#8e3fae'), C('#c9a4e0')],
  berry: [C('#3b4ea8'), C('#5a3f9e'), C('#c7cff5')],
  melon: [C('#f25a6a'), C('#ff8a94'), C('#2f7a30'), C('#1d1616')],
  pine: [C('#f2c230'), C('#d99a1e'), C('#4f9a3a')],
  jelly: [C('#5fd35a'), C('#9cf09a'), C('#3fae3a')],
  cuke: [C('#7cc24a'), C('#a8dc6a'), C('#d8eda8'), C('#2b6e2a'), C('#fbfbe8'), C('#b4e07c')], // (0.84) juice, flesh, rind, seeds, mist
  fire: [C('#ff3d00'), C('#ff8a00'), C('#ffd000')],
  juice: [C('#6b2a86'), C('#9b3fc0'), C('#d9a8f0')],
  tele: [C('#c77dff'), C('#9d4edd'), C('#f3c4ff'), C('#ffffff')],
};

const KIND = { grapes: 'grape', blueberry: 'berry', watermelon: 'melon', pineapple: 'pine', cucumber: 'cuke', chili: 'fire', cookie: 'crumb' };
const _pale = C('#fff6dc');

export class FX {
  constructor(scene, quality) {
    this.scale = quality.particles;
    const glossy = new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0, envMapIntensity: 1.3 }); // (0.90: wetter)
    const matte = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0 });
    const puff = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false });
    const cap = 2400; // pools sized for High; lower settings just spawn fewer particles
    // (0.90) round, smooth drops (not 20-sided gems), stretched along their flight
    this.blobs = new ParticlePool(scene, new THREE.IcosahedronGeometry(1, 1), glossy, cap, true);
    this.chunks = new ParticlePool(scene, new THREE.BoxGeometry(1, 1, 1), matte, Math.round(cap * 0.6));
    this.puffs = new ParticlePool(scene, new THREE.IcosahedronGeometry(1, 1), puff, Math.round(cap * 0.5));
    // (0.56) tongues of fire (the Legendary Blow Torch): bright, not lit, see-through enough to layer, and not
    // added onto what's behind (that turns to white on a light wall), so the colours stay fire colours anywhere
    // (each a soft ball: solid in the middle, fading out to nothing at its edge, so they melt into each other)
    const flame = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { opacity: { value: 0.85 } },
      vertexShader: `varying vec3 vC; varying vec3 vN; varying vec3 vV;
        void main() {
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = -mv.xyz; vC = instanceColor;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float opacity; varying vec3 vC; varying vec3 vN; varying vec3 vV;
        void main() {
          float f = abs(dot(normalize(vN), normalize(vV)));
          gl_FragColor = vec4(vC, opacity * f * f);
          #include <colorspace_fragment>
        }`,
    });
    this.flames = new ParticlePool(scene, new THREE.IcosahedronGeometry(1, 1), flame, Math.round(cap * 0.4));
    this.shakeAmt = 0;
    // (0.93) impact stars: a cartoon's spiky flash at a smack, a few at a time, each gone in a tenth of a second
    this.stars = []; this.scene = scene;
  }
  star(pos, color, size = 0.6) {
    let S = this.stars.find((x) => x.life <= 0);
    if (!S) {
      if (this.stars.length >= 8) S = this.stars[0];
      else {
        const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        m.renderOrder = 998; m.frustumCulled = false; m.visible = false; this.scene.add(m);
        this.stars.push(S = { m, life: 0, size });
      }
    }
    S.life = 0.11; S.size = size; S.m.position.copy(pos); S.m.material.color.copy(color).lerp(_white, 0.5); S.m.material.rotation = Math.random() * 6.28; S.m.visible = true;
  }
  update(dt) {
    this.blobs.update(dt); this.chunks.update(dt); this.puffs.update(dt); this.flames.update(dt);
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.5);
    for (const S of this.stars) {
      if (S.life <= 0) continue;
      S.life -= dt;
      const u = 1 - Math.max(0, S.life) / 0.11, sc = S.size * (0.35 + 0.65 * (1 - (1 - u) ** 3));
      S.m.scale.set(sc, sc, 1); S.m.material.opacity = (1 - u) ** 1.2;
      if (S.life <= 0) S.m.visible = false;
    }
  }
  clear() { this.blobs.clear(); this.chunks.clear(); this.puffs.clear(); this.flames.clear(); }
  // (1.0) For a highlight reel's camera (null: it's over): in slow motion drops are round, not streaks; none right at the lens.
  film(cam) {
    this.blobs.long = cam ? 0.4 : 1; this.blobs.mix = cam ? 1 : 0; this.puffs.fat = cam ? 0.36 : 1; this.chunks.fat = cam ? 0.55 : 1; // (and puffs small: up close and slow a big one is a see-through ball)
    if (!cam) return;
    for (const P of [this.blobs, this.chunks, this.puffs, this.flames]) {
      const p = P.p, M = P.mesh.instanceMatrix.array;
      for (let i = 0; i < P.count; i++) {
        const dx = p[i * 3] - cam.x, dy = p[i * 3 + 1] - cam.y, dz = p[i * 3 + 2] - cam.z;
        if (dx * dx + dy * dy + dz * dz < (P === this.puffs ? 5 : 2.6)) { P.life[i] = 1e-6; for (let k = 0; k < 11; k++) M[i * 16 + k] = 0; }
      }
    }
  }
  shake(a) { if (a > 0) this.shakeAmt = Math.min(1.2, this.shakeAmt + a); } // (0.86: never a non-number)
  // (0.87) A dash kicking off: a gust blown back from the feet (against the dash), a quick ring of air, a
  // few white specks flung back
  dashKick(pos, dir) {
    const back = _dk.set(-dir.x, 0.08, -dir.z);
    this.spray('puffs', pos, 7, { speed: 4.5, up: 0.15, spread: 0.5, dir: back, colors: PALETTE.foam, size: 0.28, life: 0.3, grav: 0, drag: 7, grow: 1.3 }); // (0.88: lower and slower: it blew into a third-person camera)
    this.spray('puffs', pos, 8, { speed: 4.5, up: 0.05, spread: 1.4, colors: PALETTE.foam, size: 0.24, life: 0.28, grav: 0, drag: 7, grow: 1.2 });
    this.spray('blobs', pos, 6, { speed: 9, up: 1.2, spread: 0.35, dir: back, colors: PALETTE.foam, size: 0.06, life: 0.35, grav: 0.6, drag: 2 });
  }

  n(count) { return this.scale <= 0 ? 0 : Math.max(1, Math.round(count * this.scale)); } // Off: no particles at all

  spray(pool, pos, count, { speed = 8, up = 4, spread = 1, life = 0.8, size = 0.15, colors, grav = 1, drag = 0.4, grow = 0, dir = null }) {
    const P = this[pool];
    for (let i = 0; i < this.n(count); i++) {
      let vx = rand(-1, 1) * spread, vy = rand(0.2, 1), vz = rand(-1, 1) * spread;
      if (dir) { vx += dir.x * 1.5; vy += dir.y * 1.5; vz += dir.z * 1.5; }
      const sp = speed * rand(0.4, 1.1);
      const col = colors[(Math.random() * colors.length) | 0];
      P.spawn(pos.x, pos.y, pos.z, vx * sp, vy * up + rand(0, up * 0.5), vz * sp, life * rand(0.6, 1.2),
        size * rand(0.6, 1.3), col, grav, drag, grow);
    }
  }

  // (0.90) A crown: the ring of drops a liquid throws out sideways where it hits (evenly round, a little uneven),
  // with a fine mist of smaller ones under it
  crown(pos, colors, count = 16, { speed = 7, up = 5, size = 0.13, life = 0.7, mist = 0.5 } = {}) {
    const n = this.n(count), a0 = Math.random() * 6.283;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283 + rand(-0.12, 0.12), sp = speed * rand(0.75, 1.2);
      this.blobs.spawn(pos.x, pos.y + 0.05, pos.z, Math.cos(a) * sp, up * rand(0.7, 1.25), Math.sin(a) * sp, life * rand(0.7, 1.1), size * rand(0.7, 1.25), colors[(Math.random() * colors.length) | 0], 1.4, 0.6);
    }
    for (let i = 0, m = this.n(count * mist); i < m; i++) {
      const a = Math.random() * 6.283, sp = speed * rand(0.9, 1.7);
      this.blobs.spawn(pos.x, pos.y + 0.05, pos.z, Math.cos(a) * sp, up * rand(0.2, 0.6), Math.sin(a) * sp, life * rand(0.4, 0.7), size * rand(0.25, 0.45), colors[(Math.random() * colors.length) | 0], 1.2, 1.5);
    }
  }

  // (0.56) A jet at a steady rate (particles a second, at this quality), however long the frame was:
  // `swirl` (a vector) is added to every particle's velocity (the Legendary torch's spiral).
  jet(pool, pos, dir, rate, dt, { speed = 12, spread = 0.2, life = 0.5, size = 0.15, colors, grav = 0, drag = 0.5, grow = 0, jitter = 0.1, swirl = null, min = 0 }) {
    const want = rate * dt * (this.scale > 0 ? Math.max(min, this.scale) : 0); // (min: a look that has to stay full, even on Low)
    let n = Math.floor(want); if (Math.random() < want - n) n++;
    const P = this[pool];
    for (let i = 0; i < n; i++) {
      const sp = speed * rand(0.75, 1.15), f = Math.random();
      let vx = (dir.x + rand(-spread, spread)) * sp, vy = (dir.y + rand(-spread, spread)) * sp, vz = (dir.z + rand(-spread, spread)) * sp;
      if (swirl) { vx += swirl.x; vy += swirl.y; vz += swirl.z; }
      // (spread along the frame's travel, so a slow frame doesn't leave the jet in clumps)
      P.spawn(pos.x + rand(-jitter, jitter) + vx * dt * f, pos.y + rand(-jitter, jitter) + vy * dt * f, pos.z + rand(-jitter, jitter) + vz * dt * f,
        vx, vy, vz, life * rand(0.75, 1.2), size * rand(0.7, 1.3), colors[(Math.random() * colors.length) | 0], grav, drag, grow);
    }
  }

  // (0.96) The trail of food that's coming at you: wider than any other, in its colour, with a pale core. From the
  // pools that are already drawn. back: seconds along its flight (so a slow frame leaves no gaps).
  comet(pos, vel, food, radius = 0.3, back = 0) {
    if (this.scale <= 0) return;
    const c = PALETTE[KIND[food] || food] || PALETTE.tomato, w = Math.min(0.34, 0.12 + radius * 0.4) * 1.3;
    const x = pos.x - vel.x * back, y = pos.y - vel.y * back, z = pos.z - vel.z * back, k = 0.12;
    this.puffs.spawn(x, y, z, vel.x * k, vel.y * k, vel.z * k, 0.34, w, c[0], 0, 2, -0.7);
    this.blobs.spawn(x, y, z, vel.x * k, vel.y * k, vel.z * k, 0.26, w * 0.34, _pale, 0, 2);
  }

  // A jet of particles along `dir` (the flamethrower).
  stream(pool, pos, dir, count, { speed = 12, spread = 0.2, life = 0.5, size = 0.15, colors, grav = 0, drag = 0.5, grow = 0, jitter = 0.15 }) {
    const P = this[pool];
    for (let i = 0; i < this.n(count); i++) {
      const sp = speed * rand(0.7, 1.15);
      P.spawn(pos.x + rand(-jitter, jitter), pos.y + rand(-jitter, jitter), pos.z + rand(-jitter, jitter),
        (dir.x + rand(-spread, spread)) * sp, (dir.y + rand(-spread, spread)) * sp, (dir.z + rand(-spread, spread)) * sp,
        life * rand(0.7, 1.2), size * rand(0.7, 1.3), colors[(Math.random() * colors.length) | 0], grav, drag, grow);
    }
  }

  burst(kind, pos, power = 1) {
    const P = PALETTE;
    switch (kind) {
      case 'tomato':
        this.spray('blobs', pos, 34 * power, { speed: 9 * power, up: 7, colors: P.tomato, size: 0.2, life: 0.9 });
        this.spray('blobs', pos, 14 * power, { speed: 6, up: 5, colors: P.seed, size: 0.07, life: 1.1 });
        this.spray('puffs', pos, 6, { speed: 2, up: 1.5, colors: [P.tomato[1]], size: 0.6, life: 0.4, grav: 0, grow: 1.5 });
        this.crown(pos, P.tomato, 18 * power, { speed: 7 * Math.sqrt(power), up: 4.5, size: 0.13 });
        break;
      case 'ice':
        this.spray('chunks', pos, 26 * power, { speed: 8, up: 6, colors: P.ice, size: 0.18, life: 1.0 });
        this.spray('puffs', pos, 8, { speed: 3, up: 1, colors: P.steam, size: 0.5, life: 0.6, grav: -0.05, grow: 1.2 });
        break;
      case 'soda':
        this.spray('puffs', pos, 30 * power, { speed: 7 * power, up: 9, colors: P.foam, size: 0.55, life: 0.9, grav: 0.3, grow: 0.8 });
        this.spray('blobs', pos, 30 * power, { speed: 10 * power, up: 8, colors: P.soda, size: 0.16, life: 0.8 });
        this.crown(pos, [P.soda[0], P.soda[1], P.soda[2]], 20 * power, { speed: 8, up: 4, size: 0.11 });
        break;
      case 'geyser':
        this.spray('puffs', pos, 30, { speed: 2, up: 16, spread: 0.3, colors: P.foam, size: 0.5, life: 0.9, grav: 0.8, grow: 0.8 });
        this.spray('blobs', pos, 20, { speed: 3, up: 14, spread: 0.4, colors: P.soda, size: 0.14, life: 0.8 });
        break;
      case 'carrot':
        this.spray('chunks', pos, 14, { speed: 7, up: 5, colors: P.carrot, size: 0.14, life: 0.8 });
        break;
      case 'banana':
        this.spray('blobs', pos, 12, { speed: 5, up: 4, colors: P.banana, size: 0.14, life: 0.7 });
        break;
      case 'cheese':
        this.spray('chunks', pos, 22 * power, { speed: 7, up: 6, colors: P.cheese, size: 0.28, life: 1.1 });
        break;
      case 'steam':
        this.spray('puffs', pos, 26, { speed: 2.5, up: 3, colors: P.steam, size: 1.0, life: 2.2, grav: -0.12, drag: 1, grow: 2 });
        break;
      case 'honey':
        this.spray('blobs', pos, 3, { speed: 1, up: 3, colors: P.honey, size: 0.12, life: 0.7, grav: 0.4 });
        break;
      case 'ember':
        this.spray('blobs', pos, 2, { speed: 1.5, up: 3, colors: P.ember, size: 0.08, life: 0.7, grav: -0.3 });
        break;
      case 'water':
        this.spray('blobs', pos, 16, { speed: 5, up: 6, colors: P.water, size: 0.13, life: 0.6 });
        break;
      case 'dust':
        this.spray('puffs', pos, 10 * power, { speed: 4, up: 0.5, colors: P.dust, size: 0.35, life: 0.6, grav: 0, drag: 3, grow: 1.5 });
        break;
      case 'crumb':
        this.spray('chunks', pos, 16, { speed: 6, up: 5, colors: P.crumb, size: 0.18, life: 1 });
        break;
      case 'splat-out': {
        const cols = [C('#ffffff'), C('#ffd447'), C('#8fd8f0'), C('#f0503a'), C('#6ed3b0')];
        this.spray('chunks', pos, 60, { speed: 12, up: 12, colors: cols, size: 0.22, life: 1.8, grav: 0.6, drag: 1.2 });
        this.spray('puffs', pos, 5, { speed: 4, up: 3, colors: P.foam, size: 0.45, life: 0.35, grav: 0, grow: 1.4 }); // (0.93: a quick pop, not a cloud: the Titan tumbles off through it)
        break;
      }
      case 'grape':
        this.spray('blobs', pos, 14 * power, { speed: 5, up: 4, colors: P.grape, size: 0.12, life: 0.6 });
        this.crown(pos, P.grape, 10 * power + 4, { speed: 4.5, up: 3, size: 0.08, life: 0.5 });
        break;
      case 'melon':
        this.spray('blobs', pos, 40 * power, { speed: 10 * power, up: 8, colors: P.melon, size: 0.22, life: 1 });
        this.spray('chunks', pos, 10 * power, { speed: 8, up: 7, colors: [P.melon[2]], size: 0.25, life: 1.2 });
        this.crown(pos, [P.melon[0], P.melon[1]], 22 * power, { speed: 8 * Math.sqrt(power), up: 5, size: 0.15 });
        break;
      case 'pine':
        this.spray('chunks', pos, 40, { speed: 12, up: 8, colors: P.pine, size: 0.2, life: 1 });
        this.spray('puffs', pos, 10, { speed: 3, up: 2, colors: [P.pine[0]], size: 0.8, life: 0.5, grav: 0, grow: 1.5 });
        break;
      case 'jelly':
        this.spray('blobs', pos, 22, { speed: 6, up: 6, colors: P.jelly, size: 0.18, life: 0.8 });
        this.crown(pos, P.jelly, 12, { speed: 4, up: 4, size: 0.16, life: 0.6, mist: 0.2 });
        break;
      case 'cucumber': // (0.84) the Cucumber's blast: pickle juice everywhere, slices of rind and flesh, seeds, a pale green mist
        this.spray('blobs', pos, 60 * power, { speed: 11 * power, up: 8, colors: [P.cuke[0], P.cuke[0], P.cuke[1]], size: 0.27, life: 1.1 });
        this.spray('chunks', pos, 18 * power, { speed: 9, up: 8, colors: [P.cuke[2], P.cuke[3], P.cuke[2]], size: 0.26, life: 1.2 });
        this.spray('blobs', pos, 24 * power, { speed: 7, up: 6, colors: [P.cuke[4]], size: 0.06, life: 0.9 });
        this.crown(pos, [P.cuke[0], P.cuke[1]], 22 * power, { speed: 9, up: 5, size: 0.15 });
        this.spray('puffs', pos, 9 * power, { speed: 5 * power, up: 2.5, colors: [P.cuke[5], P.cuke[2], P.cuke[1]], size: 1.0, life: 0.7, grav: -0.2, drag: 2.5, grow: 2 });
        this.spray('puffs', pos, 4, { speed: 0.5, up: 0.5, colors: [P.cuke[1], P.cuke[5]], size: 1.6 * power, life: 0.25, grav: 0, drag: 6, grow: 1.5 }); // (a bright pop at the heart of it)
        break;
      case 'cukeslice': // a slice's little pop
        this.spray('blobs', pos, 9 * power, { speed: 4, up: 3, colors: [P.cuke[0], P.cuke[1]], size: 0.12, life: 0.5 });
        this.spray('chunks', pos, 3 * power, { speed: 3, up: 3, colors: [P.cuke[2], P.cuke[3]], size: 0.12, life: 0.6 });
        break;
      case 'fire':
        this.spray('blobs', pos, 20, { speed: 5, up: 6, colors: P.fire, size: 0.14, life: 0.6, grav: -0.2 });
        this.spray('puffs', pos, 6, { speed: 2, up: 3, colors: [P.fire[1]], size: 0.6, life: 0.4, grav: -0.1, grow: 1.4 });
        break;
      case 'berry':
        this.spray('blobs', pos, 8 * power, { speed: 5, up: 3, colors: P.berry, size: 0.09, life: 0.45 });
        this.crown(pos, P.berry, 8 * power + 3, { speed: 4, up: 2.5, size: 0.07, life: 0.45 });
        break;
      case 'leaf':
        this.spray('chunks', pos, 3, { speed: 3, up: 3, colors: [C('#4f9a3a'), C('#6fbf4a')], size: 0.14, life: 0.5 });
        break;
      case 'dash':
        this.spray('puffs', pos, 2, { speed: 0.6, up: 0.3, colors: P.foam, size: 0.35, life: 0.35, grav: 0, drag: 4, grow: 0.6 });
        break;
      case 'skid': // (0.87) a dash braking on the ground: a low scuff of dust
        this.spray('puffs', pos, 7 * power, { speed: 3.2, up: 0.15, spread: 1.2, colors: P.foam, size: 0.3, life: 0.32, grav: 0, drag: 6, grow: 1.1 });
        break;
      case 'jump':
        this.spray('puffs', pos, 12, { speed: 5, up: 0.2, spread: 1.4, colors: P.foam, size: 0.4, life: 0.4, grav: 0, drag: 5, grow: 1.2 });
        break;
      case 'bubbles':
        this.spray('puffs', pos, 2, { speed: 0.8, up: 2, colors: P.foam, size: 0.5, life: 1.4, grav: -0.1, drag: 0.8 });
        break;
      case 'juice': // the Juice Ball bursting
        this.spray('blobs', pos, 40 * power, { speed: 9 * power, up: 7, colors: P.juice, size: 0.22, life: 0.9 });
        this.spray('puffs', pos, 8, { speed: 3, up: 1.5, colors: [P.juice[1]], size: 0.8, life: 0.5, grav: 0, grow: 1.6 });
        this.crown(pos, P.juice, 22 * power, { speed: 8, up: 5, size: 0.14 });
        break;
      case 'tele': // a teleport: sparks and a soft flash
        this.spray('blobs', pos, 30 * power, { speed: 7, up: 4, colors: P.tele, size: 0.12, life: 0.7, grav: -0.25 });
        this.spray('puffs', pos, 8, { speed: 2, up: 2, colors: [P.tele[0], P.tele[2]], size: 0.7, life: 0.5, grav: -0.1, grow: 1.8 });
        break;
    }
  }
}

// ---------------------------------------------------------------------------
// Sound: everything is synthesized with WebAudio, no files needed.
// (0.96) How long each sound sounds (s): its voice is free again after that. The rest: 0.6.
const LEN = { gong: 1.7, hum: 0.95, berry: 0.1, hit: 0.15, headshot: 0.3, tick: 0.05, coin: 0.18, throw: 0.25, crunch: 0.15, thud: 0.2, squish: 0.24, slam: 0.32, shield: 0.14, dodge: 0.26, skid: 0.14, charge: 0.14,
  splat: 0.45, splatout: 0.55, shatter: 0.4, freeze: 0.55, boom: 0.8, fizz: 0.95, sniff: 0.9, slip: 0.65, whirr: 0.4, spike: 0.22, storm: 1, slosh: 0.45, flame: 0.45, tide: 1.45, tpcharge: 1.4, win: 0.9, streak: 0.7,
  boxrise: 1.1, boxburst: 0.7, climb: 0.55, tally: 0.09, levelup: 1.5, stamp: 0.3, fan1: 1, fan2: 1.1, fan3: 1.6, fan4: 2.1, fan5: 2.6, pickup: 0.15, ouch: 0.35, whizz: 0.24, beep: 0.09, heart: 0.42, splatme: 0.6, combo: 0.5, yum: 0.4, count: 0.35, go: 0.75, final: 1.5, growl: 0.6, snarl: 0.6, maul: 0.62, rake: 0.2, chomp: 0.3, gurgle: 0.9, lose: 1.3, lunch: 1.1, crumble: 0.75,
  bug: 0.24, spit: 0.24, popcorn: 0.4, tink: 0.22, buzz: 0.6, stolen: 0.45, home: 0.5, lost: 0.95, lift: 0.4, ting: 0.14, coins: 0.55, skitter: 0.7, toast: 0.2, jelly: 0.7, stomp: 0.3, party: 1.5, fanfare: 1.3, cards: 0.45, perk: 0.8, squeak: 0.6, stampede: 1.1, dizzy: 1.1, tailspin: 0.6,
  hiss: 0.7, grumble: 0.7, roll: 1.1, lay: 0.24, hatch: 0.35, heal: 0.55, curl: 0.8, flop: 0.45, zap: 0.24, treat: 0.6, present: 0.95, bubble: 0.34, freezeall: 1.1, cream: 0.8, magnet: 0.8, shuffle: 0.5, record: 1.6, spare: 0.9, whistle: 0.85, meat: 0.6, rare: 1.1, donut: 0.12 }; // (1.6: the bugs and the cake)
// Tunes: always at their pitch (every other sound comes out a little different each time).
const TUNE = new Set(['gong', 'hum', 'streak', 'win', 'coin', 'ready', 'headshot', 'boxrise', 'boxburst', 'climb', 'tally', 'levelup', 'stamp', 'fan1', 'fan2', 'fan3', 'fan4', 'fan5', 'splatme', 'combo', 'yum', 'count', 'go', 'final', 'lose', 'lunch', 'beep', 'heart', 'tick', 'charge', 'tpcharge', 'pickup', 'stolen', 'home', 'lost', 'ting', 'coins', 'party', 'fanfare', 'cards', 'perk', 'dizzy', 'heal', 'treat', 'present', 'record', 'spare', 'rare']);
// Once in a moment, whoever asks (the match and the feel of it may both).
const ONCE = new Set(['final', 'lose', 'lunch', 'go', 'win', 'crumble']);
// What a food sounds like when it lands.
const SPLAT = { tomato: 'wet', watermelon: 'wet', blueberry: 'wet', cucumber: 'crunchy', carrot: 'crunchy', cookie: 'crunchy', pineapple: 'crunchy', ice: 'icy', banana: 'soft', cheese: 'soft', jelly: 'soft', soda: 'fizzy', grapes: 'wet', chili: 'fizzy' };

export class Sfx {
  constructor() {
    this.ctx = null; this.master = null; this.voices = []; this.low = false; this.first = false; this.food = null; this.game = null; this.vary = 1; this.lastAt = {}; // (0.96)
    this.listener = new THREE.Vector3(); this.listenerRight = new THREE.Vector3(1, 0, 0);
    this.volume = 0.7;
  }
  unlock() {
    // (1.4.4) whatever stopped it: iPhones say 'interrupted' after a call or another app, and it stayed silent
    if (this.ctx) { if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume()?.catch?.(() => {}); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch { this.ctx = null; }
  }
  setListener(pos, right) { this.listener.copy(pos); this.listenerRight.copy(right); }

  // (0.96) Who gets a voice when a lot goes on. Yours always do: a sound with no place, one within 1.5 m of you or your
  // ears, or one the feel of the match asks for (first). Then what's near (25 m) or beside a Titan that's after you;
  // the rest quieter and muffled with distance, and only while there's room.
  _rank(pos) {
    if (!pos || this.first) return 0;
    const L = this.listener, g = this.game, me = g?.player?.alive ? g.player.pos : null, d2 = pos.distanceToSquared(L);
    if (d2 < 2.25 || (me && pos.distanceToSquared(me) < 2.25)) return 0;
    if (d2 < 625) return 1;
    if (me) for (const a of g.actors) if (a.alive && a.botTarget === g.player && a.pos.distanceToSquared(pos) < 9) return 1;
    return 2;
  }
  // How many voices are still sounding.
  _busy(now) {
    const V = this.voices;
    let n = 0;
    for (let i = 0; i < V.length; i++) if (V[i] > now) V[n++] = V[i];
    V.length = n;
    return n;
  }
  // Returns an output node positioned in stereo space, or null if it's too far off or there's no voice for it.
  _out(pos, gain = 1, dur = 0.6) {
    if (!this.ctx) return null;
    const now = this.ctx.currentTime, rank = this._rank(pos), n = this._busy(now);
    if (rank && n >= (rank === 1 ? (this.low ? 18 : 24) : (this.low ? 10 : 16))) return null;
    let g = gain, pan = 0, d = 0;
    if (pos) {
      const dx = pos.x - this.listener.x, dy = pos.y - this.listener.y, dz = pos.z - this.listener.z;
      d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      g *= 1 / (1 + d / 14);
      if (g < 0.02) return null;
      pan = clamp((dx * this.listenerRight.x + dz * this.listenerRight.z) / (d + 1), -0.9, 0.9);
    }
    const out = this.ctx.createGain();
    out.gain.value = rank === 2 ? g * 0.6 : g;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = pan;
    let last = out;
    if (rank === 2) { // (far off: dull)
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = clamp(9000 - d * 90, 900, 7000);
      last = out.connect(f);
    }
    last.connect(panner).connect(this.master);
    this.voices.push(now + dur);
    setTimeout(() => { out.disconnect(); panner.disconnect(); }, (dur + 0.25) * 1000);
    return out;
  }
  _noise(out, t0, dur, { type = 'lowpass', f0 = 1200, f1 = 300, q = 1, vol = 1 } = {}) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = rand(0.8, 1.2);
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0 * this.vary, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1 * this.vary), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.05);
  }
  _tone(out, t0, dur, { type = 'sine', f0 = 440, f1 = f0, vol = 0.5, attack = 0.005 } = {}) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0 * this.vary, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * this.vary), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(out);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  // (0.96) A landing splat, by food: wet (tomato, melon), crunchy (carrot, cookie), icy, soft (banana, cheese), fizzy (soda).
  _splat(o, t, food, vol = 1) {
    switch (SPLAT[food] || 'wet') {
      case 'crunchy':
        for (let i = 0; i < 4; i++) this._noise(o, t + i * 0.032, 0.05, { type: 'bandpass', f0: 1500 + (i % 2) * 500, f1: 900, q: 1.6, vol: 2 * vol });
        this._tone(o, t, 0.09, { type: 'triangle', f0: 420, f1: 170, vol: 0.35 * vol });
        break;
      case 'icy':
        for (let i = 0; i < 4; i++) this._tone(o, t + i * 0.026, 0.2, { type: 'sine', f0: 4200 + i * 900, f1: 3700 + i * 900, vol: 0.13 * vol });
        this._noise(o, t, 0.14, { type: 'highpass', f0: 7500, f1: 5500, vol: 0.55 * vol });
        break;
      case 'soft':
        this._noise(o, t, 0.24, { f0: 480, f1: 110, vol: 1.5 * vol });
        this._tone(o, t, 0.2, { f0: 210, f1: 70, vol: 0.75 * vol, attack: 0.012 });
        break;
      case 'fizzy':
        this._tone(o, t, 0.05, { f0: 500, f1: 1200, vol: 0.22 * vol });
        this._noise(o, t, 0.42, { type: 'bandpass', f0: 3600, f1: 5600, q: 0.9, vol: 0.95 * vol });
        break;
      default:
        this._noise(o, t, 0.28, { f0: 2400, f1: 250, vol: 0.9 * vol });
        this._tone(o, t, 0.16, { f0: 180, f1: 60, vol: 0.6 * vol });
    }
  }
  // A wooden note.
  _wood(o, t, f, vol = 0.4, dur = 0.34) {
    this._tone(o, t, dur, { type: 'sine', f0: f, vol });
    this._tone(o, t, 0.07, { type: 'sine', f0: f * 4, vol: vol * 0.35, attack: 0.002 });
  }

  // name: what; after a colon, how: 'splat:ice' (its food), 'hit:35' (how hard), 'splatme:2' (in a row), 'ouch:soda'.
  play(name, pos = null, gain = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, cut = name.indexOf(':'), arg = cut < 0 ? '' : name.slice(cut + 1);
    if (cut >= 0) name = name.slice(0, cut);
    if (ONCE.has(name)) { if (t - (this.lastAt[name] ?? -9) < 0.4) return; this.lastAt[name] = t; }
    const o = this._out(pos, gain, LEN[name] || 0.6);
    if (!o) return;
    this.vary = TUNE.has(name) ? 1 : rand(0.93, 1.07);
    switch (name) {
      case 'splat': this._splat(o, t, arg); break;
      case 'throw':
        this._noise(o, t, 0.22, { type: 'bandpass', f0: 500, f1: 2400, q: 1.4, vol: 0.5 });
        break;
      case 'crunch':
        for (let i = 0; i < 3; i++) this._noise(o, t + i * 0.035, 0.05, { type: 'highpass', f0: 2500, f1: 1500, vol: 0.8 });
        this._tone(o, t, 0.1, { f0: 300, f1: 120, vol: 0.4 });
        break;
      case 'freeze':
        this._tone(o, t, 0.5, { type: 'triangle', f0: 1800, f1: 2600, vol: 0.25 });
        this._tone(o, t + 0.02, 0.4, { type: 'sine', f0: 2900, f1: 3300, vol: 0.15 });
        this._noise(o, t, 0.3, { type: 'highpass', f0: 6000, f1: 3000, vol: 0.4 });
        break;
      case 'shatter':
        for (let i = 0; i < 4; i++) this._tone(o, t + i * 0.02, 0.25, { type: 'triangle', f0: rand(2000, 4000), f1: rand(1500, 3000), vol: 0.18 });
        this._noise(o, t, 0.2, { type: 'highpass', f0: 5000, f1: 2500, vol: 0.6 });
        break;
      case 'boom':
        this._noise(o, t, 0.7, { f0: 1600, f1: 80, vol: 1 });
        this._tone(o, t, 0.5, { f0: 120, f1: 35, vol: 0.9 });
        break;
      case 'fizz':
        this._noise(o, t, 0.9, { type: 'highpass', f0: 3000, f1: 7000, vol: 0.45 });
        break;
      case 'slip':
        this._tone(o, t, 0.25, { type: 'sine', f0: 500, f1: 1400, vol: 0.35 });
        this._tone(o, t + 0.25, 0.35, { type: 'sine', f0: 1400, f1: 300, vol: 0.35 });
        break;
      case 'berry':
        this._noise(o, t, 0.05, { type: 'bandpass', f0: 1800, f1: 900, q: 2, vol: 0.5 });
        this._tone(o, t, 0.05, { type: 'sine', f0: 420, f1: 260, vol: 0.2 });
        break;
      case 'sniff':
        this._noise(o, t, 0.18, { type: 'bandpass', f0: 900, f1: 2200, q: 3, vol: 0.5 });
        this._noise(o, t + 0.22, 0.18, { type: 'bandpass', f0: 900, f1: 2200, q: 3, vol: 0.5 });
        this._tone(o, t + 0.45, 0.4, { type: 'sine', f0: 660, f1: 990, vol: 0.2 });
        break;
      case 'boing':
        this._tone(o, t, 0.4, { type: 'sine', f0: 160, f1: 520, vol: 0.5 });
        break;
      case 'squish': // (0.90) food clapped flat between two hands: a wet smack, a squelch, a low thump
        this._noise(o, t, 0.07, { type: 'bandpass', f0: 1800, f1: 900, q: 0.8, vol: 1.1 });
        this._noise(o, t + 0.012, 0.22, { type: 'bandpass', f0: 500, f1: 2600, q: 3, vol: 0.55 });
        this._tone(o, t, 0.14, { f0: 150, f1: 55, vol: 0.55 });
        break;
      case 'slam': // (0.90) slammed down: a deep whump with a splatty top
        this._tone(o, t, 0.3, { f0: 90, f1: 32, vol: 0.9 });
        this._noise(o, t, 0.25, { f0: 1600, f1: 120, vol: 0.75 });
        break;
      case 'thud':
        this._tone(o, t, 0.2, { f0: 110, f1: 45, vol: 0.7 });
        this._noise(o, t, 0.12, { f0: 800, f1: 100, vol: 0.5 });
        break;
      case 'clang': // (1.2) a frying pan: a knock, and the pan ringing
        this._noise(o, t, 0.05, { type: 'highpass', f0: 2500, f1: 1500, vol: 0.5 });
        this._tone(o, t, 0.09, { f0: 240, f1: 120, vol: 0.6 });
        for (const [k, v, d] of [[1, 0.3, 0.5], [2.41, 0.2, 0.38], [3.9, 0.12, 0.25], [5.3, 0.07, 0.16]]) this._tone(o, t, d, { type: 'sine', f0: 620 * k, f1: 612 * k, vol: v, attack: 0.002 });
        break;
      case 'gong': { // (2.0) brass and silver dishes: a bumper, an empty dome (deep), one with somebody in it (dull)
        const f = arg === 'deep' ? 168 : arg === 'dull' ? 130 : arg === 'ding' ? 1175 : 392, L = arg === 'dull' ? 0.22 : arg === 'deep' ? 1.7 : 0.9;
        this._noise(o, t, 0.04, { type: 'bandpass', f0: 1800, f1: 900, q: 1, vol: 0.5 });
        for (const [k, v, d] of [[1, 0.4, 1], [1.51, 0.2, 0.8], [2.76, 0.16, 0.6], [4.07, 0.09, 0.4], [5.43, 0.05, 0.3]]) this._tone(o, t, L * d, { type: 'sine', f0: f * k, f1: f * k * 0.994, vol: v, attack: 0.003 });
        if (arg === 'dull') this._tone(o, t, 0.16, { f0: 120, f1: 50, vol: 0.6 });
        break;
      }
      case 'hum': { // (2.0) something big turning: soft, and it runs on (it is asked for again before it has faded)
        const f = +arg || 82; this._tone(o, t, 0.95, { type: 'sine', f0: f, vol: 0.1, attack: 0.3 }); this._tone(o, t, 0.95, { type: 'triangle', f0: f * 2, vol: 0.022, attack: 0.3 });
        break;
      }
      case 'whirr':
        this._noise(o, t, 0.35, { type: 'bandpass', f0: 900, f1: 700, q: 6, vol: 0.4 });
        break;
      case 'hit': { // (0.96) the harder, the deeper, with a thump under it
        const k = clamp((+arg || 8) / 60, 0, 1), f = 1350 - 850 * Math.sqrt(k);
        this._tone(o, t, 0.06 + 0.05 * k, { type: 'square', f0: f, f1: f * 0.82, vol: 0.12 + 0.05 * k });
        if (k > 0.25) this._tone(o, t, 0.13, { f0: 260 - 90 * k, f1: 70, vol: 0.55 * k + 0.1 });
        break;
      }
      // ---- (0.96) what happens to you, and what you did
      case 'ouch': // a wet thud, and the food's own splat on top
        this._tone(o, t, 0.16, { f0: 150, f1: 48, vol: 0.85 });
        this._noise(o, t, 0.12, { f0: 700, f1: 120, vol: 0.8 });
        this._splat(o, t + 0.01, arg, 0.55);
        break;
      case 'splatme': { // your splat: a wet pop, a low thump, two rising wooden notes (higher for a streak)
        const base = 523.25 * Math.pow(2, ((+arg || 1) - 1) * 2 / 12);
        this._tone(o, t, 0.06, { f0: 260, f1: 1100, vol: 0.5, attack: 0.003 });
        this._noise(o, t + 0.02, 0.2, { f0: 2600, f1: 260, vol: 0.75 });
        this._tone(o, t, 0.2, { f0: 120, f1: 42, vol: 0.8 });
        this._wood(o, t + 0.05, base, 0.42); this._wood(o, t + 0.16, base * 1.5, 0.48, 0.4);
        break;
      }
      case 'whizz': // food just past your ear: a rush that drops as it goes by
        this._noise(o, t, 0.2, { type: 'bandpass', f0: 3400, f1: 700, q: 2.2, vol: 3 });
        this._tone(o, t, 0.16, { type: 'triangle', f0: 1100, f1: 480, vol: 0.12 });
        break;
      case 'beep': // food homing in on you
        this._tone(o, t, 0.07, { type: 'square', f0: 1480, vol: 0.24, attack: 0.002 });
        break;
      // ---- (0.97) Gone Rotten
      case 'growl': // a throaty rasp, up and down again
        this._tone(o, t, 0.5, { type: 'sawtooth', f0: 95, f1: 62, vol: 0.4, attack: 0.03 });
        this._tone(o, t + 0.02, 0.4, { type: 'square', f0: 71, f1: 118, vol: 0.14, attack: 0.05 });
        this._noise(o, t, 0.45, { type: 'bandpass', f0: 380, f1: 820, q: 2.4, vol: 0.75 });
        break;
      case 'chomp': // teeth, then a squelch
        this._noise(o, t, 0.05, { type: 'highpass', f0: 2600, f1: 1500, vol: 0.9 });
        this._tone(o, t, 0.12, { f0: 210, f1: 60, vol: 0.8 });
        this._noise(o, t + 0.05, 0.2, { type: 'bandpass', f0: 420, f1: 1700, q: 2.6, vol: 0.7 });
        break;
      case 'snarl': // (1.3.2) your own pounce: a breath in, then a rising rasp in your throat, and the air rushing past
        this._noise(o, t, 0.07, { type: 'bandpass', f0: 700, f1: 1500, q: 1.4, vol: 0.5 });
        this._tone(o, t + 0.03, 0.42, { type: 'sawtooth', f0: 74, f1: 128, vol: 0.5, attack: 0.03 });
        this._tone(o, t + 0.03, 0.42, { type: 'square', f0: 79, f1: 121, vol: 0.2, attack: 0.03 });
        for (let i = 0; i < 6; i++) this._noise(o, t + 0.05 + i * 0.055, 0.06, { type: 'bandpass', f0: 520 + i * 110, f1: 900 + i * 90, q: 2.2, vol: 0.75 - i * 0.06 });
        this._noise(o, t + 0.05, 0.45, { type: 'bandpass', f0: 300, f1: 2400, q: 1, vol: 0.45 });
        break;
      case 'maul': // (1.3.2) your bite: a heavy thump and teeth meeting, then a wet rip to both sides
        this._tone(o, t, 0.2, { f0: 150, f1: 38, vol: 1.1, attack: 0.002 });
        this._noise(o, t, 0.045, { type: 'highpass', f0: 3200, f1: 1600, vol: 1 });
        this._noise(o, t + 0.03, 0.14, { type: 'bandpass', f0: 420, f1: 1500, q: 2.4, vol: 0.8 });
        this._tone(o, t + 0.02, 0.3, { type: 'sawtooth', f0: 120, f1: 66, vol: 0.32, attack: 0.02 });
        for (let i = 0; i < 5; i++) this._noise(o, t + 0.2 + i * 0.035, 0.06, { type: 'bandpass', f0: 900 + i * 420, f1: 700 + i * 260, q: 1.8, vol: 0.75 - i * 0.08 });
        break;
      case 'rake': // (1.3.2) claws through thin air
        this._noise(o, t, 0.13, { type: 'bandpass', f0: 1100, f1: 4200, q: 1.5, vol: 0.8 });
        this._noise(o, t + 0.05, 0.12, { type: 'bandpass', f0: 3600, f1: 900, q: 1.2, vol: 0.4 });
        break;
      case 'gurgle': // a stomach turning over: bubbles, each lower or higher than the last
        for (let i = 0; i < 6; i++) this._tone(o, t + i * 0.12 + rand(0, 0.03), 0.11, { type: 'sine', f0: rand(95, 170), f1: rand(210, 340), vol: 0.4, attack: 0.015 });
        this._noise(o, t, 0.7, { type: 'lowpass', f0: 420, f1: 160, vol: 0.4 });
        break;
      case 'heart':
        this._tone(o, t, 0.15, { f0: 72, f1: 44, vol: 0.75, attack: 0.02 });
        this._tone(o, t + 0.2, 0.18, { f0: 62, f1: 40, vol: 0.55, attack: 0.02 });
        break;
      case 'yum':
        this._tone(o, t, 0.12, { f0: 440, f1: 660, vol: 0.28, attack: 0.02 });
        this._tone(o, t + 0.13, 0.22, { f0: 660, f1: 990, vol: 0.28, attack: 0.02 });
        break;
      case 'combo':
        this._wood(o, t, 784, 0.35, 0.2); this._wood(o, t + 0.07, 1174.7, 0.4, 0.3);
        this._noise(o, t + 0.07, 0.3, { type: 'highpass', f0: 5000, f1: 8000, vol: 0.16 });
        break;
      case 'count': { // 3, 2, 1 (countN): a step higher each
        const f = [0, 587.33, 523.25, 440][+arg || this.countN] || 440;
        this._wood(o, t, f, 0.5, 0.3); this._tone(o, t, 0.14, { type: 'triangle', f0: f / 2, vol: 0.25 });
        break;
      }
      case 'go':
        for (const [f, d] of [[440, 0], [587.33, 0], [880, 0.02], [1174.7, 0.06]]) this._wood(o, t + d, f, 0.28, 0.6);
        this._tone(o, t, 0.25, { f0: 130, f1: 45, vol: 0.7 });
        this._noise(o, t, 0.35, { type: 'highpass', f0: 4000, f1: 7000, vol: 0.2 });
        break;
      case 'final': // two drum strokes, then a dark chord that swells
        this._tone(o, t, 0.3, { f0: 110, f1: 40, vol: 0.85 }); this._tone(o, t + 0.24, 0.4, { f0: 110, f1: 38, vol: 0.85 });
        this._noise(o, t + 0.24, 0.25, { f0: 900, f1: 100, vol: 0.4 });
        for (const f of [146.8, 220, 349.2, 440]) this._tone(o, t + 0.26, 1.15, { type: 'triangle', f0: f, vol: 0.15, attack: 0.12 });
        break;
      case 'lose': // a soft step down
        [[440, 0, 0.3], [392, 0.22, 0.3], [349.2, 0.44, 0.3], [293.7, 0.68, 0.55]].forEach(([f, d, l]) => { this._tone(o, t + d, l, { type: 'triangle', f0: f, vol: 0.28, attack: 0.02 }); this._tone(o, t + d, l, { f0: f / 2, vol: 0.2, attack: 0.02 }); });
        break;
      case 'lunch': // the Golden Lunchbox is on its way
        [784, 987.8, 1174.7, 1568].forEach((f, i) => this._wood(o, t + i * 0.09, f, 0.28, 0.5));
        this._noise(o, t + 0.27, 0.6, { type: 'highpass', f0: 6000, f1: 9000, vol: 0.1 });
        break;
      case 'crumble': // something precious falls to bits
        for (let i = 0; i < 6; i++) this._noise(o, t + i * 0.075 + rand(0, 0.02), 0.09, { type: 'bandpass', f0: 2600 - i * 320, f1: 900 - i * 90, q: 1.2, vol: 0.9 - i * 0.1 });
        this._tone(o, t, 0.6, { type: 'triangle', f0: 520, f1: 130, vol: 0.18 });
        break;
      case 'headshot':
        this._tone(o, t, 0.12, { type: 'triangle', f0: 1760, f1: 1760, vol: 0.3 });
        this._tone(o, t + 0.07, 0.2, { type: 'triangle', f0: 2640, f1: 2640, vol: 0.25 });
        break;
      case 'eat':
        this._noise(o, t, 0.08, { type: 'highpass', f0: 2000, f1: 1000, vol: 0.6 });
        this._noise(o, t + 0.15, 0.08, { type: 'highpass', f0: 2000, f1: 1000, vol: 0.6 });
        this._tone(o, t + 0.3, 0.3, { f0: 520, f1: 880, vol: 0.25 });
        break;
      case 'pickup':
        this._tone(o, t, 0.12, { type: 'triangle', f0: 660, f1: 990, vol: 0.25 });
        break;
      case 'tick': // a dial clicking past a slot
        this._tone(o, t, 0.035, { type: 'triangle', f0: 1900, f1: 1300, vol: 0.14, attack: 0.002 });
        break;
      case 'sizzle':
        this._noise(o, t, 0.6, { type: 'highpass', f0: 4000, f1: 5000, vol: 0.35 });
        break;
      case 'glaze':
        this._tone(o, t, 0.25, { type: 'sine', f0: 880, f1: 1320, vol: 0.2 });
        break;
      case 'charge':
        this._tone(o, t, 0.12, { type: 'sine', f0: 1500, f1: 1500, vol: 0.12 });
        break;
      case 'splatout':
        if (arg) this._splat(o, t, arg, 0.6);
        this._tone(o, t, 0.5, { type: 'sawtooth', f0: 600, f1: 90, vol: 0.25 });
        this._noise(o, t, 0.5, { f0: 3000, f1: 200, vol: 0.8 });
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => this._tone(o, t + i * 0.12, 0.35, { type: 'triangle', f0: f, f1: f, vol: 0.3 }));
        break;
      // (0.77) opening a skin box: it lands, cracks (higher each time), a riser for a big one, the burst, a fanfare by rarity
      case 'boxdrop':
        this._tone(o, t, 0.25, { f0: 140, f1: 50, vol: 0.8 });
        this._noise(o, t, 0.15, { f0: 900, f1: 120, vol: 0.6 });
        break;
      case 'crack1': case 'crack2': case 'crack3': case 'crack4': case 'crack5': case 'crack6': { // (1.4: up to six)
        const k = +name[5];
        for (let i = 0; i < 2 + k; i++) this._noise(o, t + i * 0.025, 0.06, { type: 'highpass', f0: 3000 + k * 600, f1: 1800, vol: 0.7 });
        this._tone(o, t, 0.18, { type: 'triangle', f0: 260 * k, f1: 380 * k, vol: 0.35 });
        this._tone(o, t, 0.12, { f0: 120, f1: 60, vol: 0.5 });
        break;
      }
      case 'climb': { // (1.4) the light in the cracks goes up a rarity (climbN: 1..5): two notes, higher each time, with a shimmer
        const n = this.climbN || 1, f = 392 * Math.pow(2, [0, 4, 7, 12, 16][n - 1] / 12);
        this._tone(o, t + 0.03, 0.14, { type: 'triangle', f0: f, f1: f, vol: 0.3 });
        this._tone(o, t + 0.11, 0.4, { type: 'triangle', f0: f * 1.5, f1: f * 1.5, vol: 0.3 });
        for (let i = 0; i < n; i++) this._tone(o, t + 0.13 + i * 0.035, 0.25, { type: 'sine', f0: f * (3 + i), f1: f * (3 + i), vol: 0.06 });
        break;
      }
      case 'tally': { // (1.4) coins counting up (tallyK: 0..1 of the way): a tick that climbs
        const f = 700 * Math.pow(2, this.tallyK || 0);
        this._tone(o, t, 0.06, { type: 'triangle', f0: f, f1: f, vol: 0.16 });
        break;
      }
      case 'stamp': // (1.4) a stamp on the gift card
        this._tone(o, t, 0.14, { f0: 190, f1: 60, vol: 0.7 });
        this._noise(o, t, 0.08, { f0: 1800, f1: 300, vol: 0.5 });
        break;
      case 'levelup': // (1.4) a run up and a held chord
        [392, 523, 659, 784].forEach((f, i) => this._tone(o, t + i * 0.07, 0.2, { type: 'triangle', f0: f, f1: f, vol: 0.24 }));
        [523, 659, 784, 1047].forEach((f) => this._tone(o, t + 0.3, 1.1, { type: 'triangle', f0: f, f1: f, vol: 0.13 }));
        for (let i = 0; i < 6; i++) this._tone(o, t + 0.35 + i * 0.05, 0.25, { type: 'sine', f0: 1568 + i * 262, f1: 1568 + i * 262, vol: 0.05 });
        break;
      case 'boxrise':
        this._tone(o, t, 1.0, { type: 'sawtooth', f0: 160, f1: 1100, vol: 0.12, attack: 0.6 });
        this._tone(o, t, 1.0, { type: 'sine', f0: 320, f1: 2200, vol: 0.18, attack: 0.6 });
        this._noise(o, t, 1.0, { type: 'bandpass', f0: 400, f1: 6000, q: 2, vol: 0.35 });
        break;
      case 'boxburst':
        this._noise(o, t, 0.6, { f0: 3000, f1: 100, vol: 1 });
        this._tone(o, t, 0.4, { f0: 160, f1: 40, vol: 0.9 });
        for (let i = 0; i < 6; i++) this._tone(o, t + 0.05 + i * 0.04, 0.35, { type: 'sine', f0: 1800 + i * 420, f1: 2400 + i * 420, vol: 0.08 });
        break;
      case 'fan1': case 'fan2': case 'fan3': case 'fan4': case 'fan5': {
        const r = +name[3], notes = [[523, 784], [523, 659, 784], [523, 659, 784, 1047], [392, 523, 659, 784, 1047, 1319], [523, 659, 784, 1047, 1319, 1568, 2093]][r - 1];
        notes.forEach((f, i) => this._tone(o, t + i * 0.085, 0.5 + r * 0.08, { type: 'triangle', f0: f, f1: f, vol: 0.26 }));
        if (r >= 3) notes.forEach((f) => this._tone(o, t + notes.length * 0.085, 0.9 + r * 0.15, { type: 'sine', f0: f, f1: f, vol: 0.12 })); // the chord, held
        if (r >= 4) this._tone(o, t, 1.2, { type: 'sine', f0: 98, f1: 98, vol: 0.4 });
        if (r >= 5) for (let i = 0; i < 10; i++) this._tone(o, t + 0.7 + i * 0.05, 0.3, { type: 'sine', f0: 2093 + i * 260, f1: 2093 + i * 260, vol: 0.06 });
        break;
      }
      case 'coin':
        this._tone(o, t, 0.06, { type: 'square', f0: 1320, f1: 1320, vol: 0.08 });
        this._tone(o, t + 0.05, 0.12, { type: 'square', f0: 1980, f1: 1980, vol: 0.08 });
        break;
      case 'tide':
        this._noise(o, t, 1.4, { f0: 500, f1: 900, vol: 0.4 });
        break;
      case 'streak': { // (0.89) splats in a row: a rising fanfare (higher for a longer streak) and a sparkle
        const base = 523.25 * Math.pow(2, ((this.streakN || 2) - 2) * 2 / 12);
        [0, 4, 7, 12].forEach((st, i) => this._tone(o, t + i * 0.075, i === 3 ? 0.42 : 0.16, { type: 'square', f0: base * Math.pow(2, st / 12), vol: i === 3 ? 0.2 : 0.16 }));
        this._tone(o, t + 0.225, 0.42, { type: 'triangle', f0: base * 2, vol: 0.18 });
        this._noise(o, t + 0.25, 0.35, { type: 'highpass', f0: 7000, f1: 3500, vol: 0.12 });
        break;
      }
      case 'dodge': // (0.87) a kick-off thump under a whoosh that sweeps past, and a little swish on top
        this._tone(o, t, 0.11, { type: 'sine', f0: 150, f1: 52, vol: 0.45 });
        this._noise(o, t, 0.24, { type: 'bandpass', f0: 2600, f1: 420, q: 1.1, vol: 0.62 });
        this._noise(o, t + 0.015, 0.07, { type: 'highpass', f0: 5200, f1: 2600, vol: 0.18 });
        break;
      case 'skid': // (0.87) a dash braking: a short scuff
        this._noise(o, t, 0.12, { type: 'lowpass', f0: 1400, f1: 300, vol: 0.32 });
        break;
      case 'shield':
        this._tone(o, t, 0.12, { f0: 240, f1: 180, vol: 0.4 });
        this._noise(o, t, 0.1, { f0: 1500, f1: 400, vol: 0.5 });
        break;
      // ---- the ultimate alts (0.31)
      case 'whoosh':
        this._noise(o, t, 0.35, { type: 'bandpass', f0: 400, f1: 2600, q: 1.2, vol: 0.75 });
        this._noise(o, t + 0.06, 0.3, { type: 'bandpass', f0: 2400, f1: 500, q: 1, vol: 0.4 });
        break;
      case 'swish': // (1.0) the reels: paint across the lens
        this._noise(o, t, 0.24, { type: 'bandpass', f0: 300, f1: 3200, q: 0.9, vol: 0.9 });
        this._noise(o, t + 0.17, 0.3, { f0: 2600, f1: 200, vol: 1 });
        this._tone(o, t + 0.17, 0.18, { f0: 170, f1: 55, vol: 0.6 });
        break;
      case 'storm':
        this._noise(o, t, 0.95, { type: 'bandpass', f0: 280, f1: 720, q: 2, vol: 0.65 });
        this._noise(o, t + 0.2, 0.7, { type: 'bandpass', f0: 1100, f1: 420, q: 3, vol: 0.35 });
        this._tone(o, t, 0.8, { type: 'sine', f0: 140, f1: 190, vol: 0.15, attack: 0.2 });
        break;
      case 'spike':
        this._noise(o, t, 0.12, { type: 'highpass', f0: 3200, f1: 1200, vol: 0.6 });
        this._tone(o, t, 0.2, { type: 'triangle', f0: 280, f1: 85, vol: 0.55 });
        break;
      case 'slosh':
        this._noise(o, t, 0.4, { type: 'lowpass', f0: 900, f1: 180, q: 4, vol: 0.75 });
        this._tone(o, t, 0.3, { type: 'sine', f0: 230, f1: 110, vol: 0.3 });
        break;
      case 'tpcharge':
        this._tone(o, t, 1.35, { type: 'sine', f0: 220, f1: 1400, vol: 0.22, attack: 0.3 });
        this._tone(o, t, 1.35, { type: 'triangle', f0: 330, f1: 2100, vol: 0.1, attack: 0.3 });
        break;
      case 'teleport':
        this._tone(o, t, 0.45, { type: 'sine', f0: 1900, f1: 190, vol: 0.35 });
        this._noise(o, t, 0.3, { type: 'bandpass', f0: 4200, f1: 700, q: 2, vol: 0.5 });
        [1568, 2093, 2637].forEach((f, i) => this._tone(o, t + 0.05 + i * 0.05, 0.25, { type: 'triangle', f0: f, f1: f, vol: 0.1 }));
        break;
      case 'flame':
        this._noise(o, t, 0.42, { type: 'bandpass', f0: 650, f1: 330, q: 0.7, vol: 0.85 });
        this._noise(o, t, 0.42, { type: 'lowpass', f0: 320, f1: 110, vol: 0.6 });
        break;
      // ---- (1.6) Save the Cake
      case 'bug': { // a bug splatted: a juicy pop and a tiny squeal; mine in a row climb a scale (the number)
        const n = +arg || 0, f = 523.25 * Math.pow(2, (12 * ((n / 5) | 0) + [0, 2, 4, 7, 9][n % 5]) / 12);
        this._tone(o, t, 0.055, { f0: 230, f1: 980, vol: 0.6, attack: 0.003 });
        this._noise(o, t + 0.012, 0.15, { f0: 3000, f1: 320, vol: 0.95 });
        this._tone(o, t, 0.1, { f0: 150, f1: 58, vol: 0.55 });
        this._tone(o, t + 0.02, 0.12, { type: 'triangle', f0: rand(1500, 2100), f1: 900, vol: 0.08 });
        if (n) { this._tone(o, t + 0.03, 0.2, { type: 'triangle', f0: f, vol: 0.2 }); this._tone(o, t + 0.03, 0.09, { f0: f * 4, vol: 0.06, attack: 0.002 }); }
        break;
      }
      case 'spit': // ptooey
        this._noise(o, t, 0.07, { type: 'bandpass', f0: 2200, f1: 900, q: 1.4, vol: 0.9 });
        this._tone(o, t + 0.03, 0.18, { type: 'sine', f0: 190, f1: 520, vol: 0.45 });
        this._noise(o, t + 0.04, 0.16, { type: 'bandpass', f0: 600, f1: 1500, q: 3, vol: 0.6 });
        break;
      case 'popcorn': // a bang, then a handful of small ones
        this._noise(o, t, 0.16, { f0: 5200, f1: 380, vol: 1.1 });
        this._tone(o, t, 0.14, { f0: 260, f1: 70, vol: 0.8, attack: 0.002 });
        for (let i = 0; i < 5; i++) this._noise(o, t + 0.05 + i * rand(0.03, 0.06), 0.04, { type: 'bandpass', f0: rand(1600, 3600), f1: 1100, q: 1.4, vol: 0.8 });
        break;
      case 'tink': // food on a bottle cap
        for (const [f, v, d] of [[2349, 0.24, 0.2], [3951, 0.14, 0.14], [6271, 0.08, 0.08]]) this._tone(o, t, d, { f0: f, f1: f * 0.99, vol: v, attack: 0.001 });
        this._noise(o, t, 0.03, { type: 'highpass', f0: 5000, f1: 3500, vol: 0.5 });
        break;
      case 'buzz': // a wasp making up its mind
        for (const k of [1, 1.03, 2.01]) this._tone(o, t, 0.55, { type: 'sawtooth', f0: 150 * k, f1: 300 * k, vol: k > 1.5 ? 0.07 : 0.17, attack: 0.05 });
        this._noise(o, t, 0.5, { type: 'bandpass', f0: 500, f1: 1100, q: 5, vol: 0.5 });
        break;
      case 'stolen': // uh-oh
        this._wood(o, t, 587.33, 0.38, 0.2); this._wood(o, t + 0.13, 440, 0.42, 0.3);
        this._noise(o, t, 0.1, { type: 'bandpass', f0: 900, f1: 2200, q: 1.2, vol: 0.5 });
        break;
      case 'home': // a slice lands back in its place
        this._tone(o, t, 0.12, { f0: 200, f1: 80, vol: 0.6 }); this._noise(o, t, 0.12, { f0: 700, f1: 160, vol: 0.8 });
        this._wood(o, t + 0.05, 783.99, 0.34, 0.25); this._wood(o, t + 0.14, 1174.7, 0.38, 0.35);
        break;
      case 'lift': // and on its way there
        this._tone(o, t, 0.36, { f0: 520, f1: 1560, vol: 0.16, attack: 0.04 });
        for (let i = 0; i < 4; i++) this._tone(o, t + 0.05 + i * 0.055, 0.14, { f0: 1568 + i * 392, vol: 0.07 });
        break;
      case 'lost': // gone for good
        [[392, 0], [349.2, 0.18], [261.6, 0.38]].forEach(([f, d], i) => { this._tone(o, t + d, i === 2 ? 0.5 : 0.24, { type: 'triangle', f0: f, f1: f * (i === 2 ? 0.94 : 1), vol: 0.3, attack: 0.015 }); this._tone(o, t + d, 0.2, { f0: f / 2, vol: 0.24 }); });
        break;
      case 'ting': { // candy caught (tingN: how many in a row): up a scale
        const n = this.tingN || 0, f = 1046.5 * Math.pow(2, (12 * ((n / 5) | 0) + [0, 2, 4, 7, 9][n % 5]) / 12);
        this._tone(o, t, 0.11, { f0: f, vol: 0.26, attack: 0.002 }); this._tone(o, t, 0.05, { f0: f * 3, vol: 0.06, attack: 0.001 });
        break;
      }
      case 'coins':
        [1046.5, 1318.5, 1568, 2093].forEach((f, i) => { this._tone(o, t + i * 0.06, 0.07, { type: 'square', f0: f, vol: 0.09 }); this._tone(o, t + i * 0.06 + 0.02, 0.22, { f0: f * 2, vol: 0.12 }); });
        break;
      case 'skitter': // a lot of little feet
        for (let i = 0; i < 16; i++) this._noise(o, t + i * 0.036 + rand(0, 0.014), 0.022, { type: 'bandpass', f0: rand(2200, 4200), f1: 1800, q: 2.4, vol: 0.3 + 0.5 * Math.sin(i / 15 * Math.PI) });
        break;
      case 'toast':
        this._noise(o, t, 0.03, { type: 'highpass', f0: 3400, f1: 2200, vol: 0.7 });
        this._tone(o, t + 0.01, 0.13, { type: 'triangle', f0: 330, f1: 880, vol: 0.4 });
        break;
      case 'jelly': // sealed in: a deep wobble
        this._noise(o, t, 0.2, { type: 'bandpass', f0: 380, f1: 1300, q: 2.6, vol: 0.9 });
        for (let i = 0; i < 4; i++) this._tone(o, t + i * 0.12, 0.15, { f0: 250 - i * 34, f1: 120 - i * 14, vol: 0.5 - i * 0.09, attack: 0.02 });
        break;
      case 'stomp': // feet first
        this._tone(o, t, 0.14, { f0: 140, f1: 48, vol: 0.8 }); this._noise(o, t, 0.13, { f0: 1500, f1: 200, vol: 0.8 });
        this._tone(o, t + 0.05, 0.22, { f0: 230, f1: 760, vol: 0.34, attack: 0.01 });
        break;
      case 'party': // Party Time: a run up into a big bright chord
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this._tone(o, t + i * 0.055, 0.14, { type: 'square', f0: f, vol: 0.13 }));
        for (const f of [523.25, 659.25, 783.99, 1046.5]) this._tone(o, t + 0.29, 1.05, { type: 'sawtooth', f0: f, f1: f, vol: 0.075, attack: 0.02 });
        for (const f of [1568, 2093, 2637]) this._tone(o, t + 0.29, 0.9, { f0: f, vol: 0.07 });
        this._tone(o, t + 0.28, 0.4, { f0: 120, f1: 42, vol: 0.9 });
        this._noise(o, t, 0.3, { type: 'bandpass', f0: 500, f1: 6000, q: 1.2, vol: 0.5 }); this._noise(o, t + 0.28, 0.7, { type: 'highpass', f0: 5000, f1: 8000, vol: 0.22 });
        break;
      case 'fanfare': // a wave is done
        [[523.25, 0, 0.1], [523.25, 0.11, 0.1], [523.25, 0.22, 0.1], [698.46, 0.33, 0.22], [659.25, 0.53, 0.12], [783.99, 0.65, 0.6]].forEach(([f, d, l]) => { this._tone(o, t + d, l, { type: 'square', f0: f, vol: 0.12, attack: 0.008 }); this._tone(o, t + d, l + 0.05, { type: 'triangle', f0: f / 2, vol: 0.24, attack: 0.008 }); });
        for (const f of [1046.5, 1318.5, 1568]) this._tone(o, t + 0.65, 0.6, { f0: f, vol: 0.09 });
        break;
      case 'cards': // three cards dealt
        for (let i = 0; i < 3; i++) { this._noise(o, t + i * 0.09, 0.07, { type: 'bandpass', f0: 1500, f1: 3800, q: 1, vol: 0.75 }); this._wood(o, t + i * 0.09 + 0.02, [523.25, 659.25, 783.99][i], 0.2, 0.2); }
        break;
      case 'perk': // one of them is mine
        [659.25, 880, 1108.7, 1318.5].forEach((f, i) => this._wood(o, t + i * 0.055, f, 0.3, 0.42));
        this._tone(o, t, 0.4, { f0: 220, f1: 880, vol: 0.16, attack: 0.05 }); this._noise(o, t + 0.16, 0.5, { type: 'highpass', f0: 6000, f1: 9000, vol: 0.16 });
        break;
      case 'squeak': // the Big Cheese speaks
        this._tone(o, t, 0.16, { type: 'triangle', f0: 900, f1: 2300, vol: 0.6, attack: 0.02 }); this._tone(o, t + 0.15, 0.32, { type: 'triangle', f0: 2400, f1: 1150, vol: 0.6, attack: 0.01 });
        this._tone(o, t, 0.45, { type: 'sawtooth', f0: 450, f1: 640, vol: 0.12, attack: 0.03 }); this._noise(o, t + 0.05, 0.35, { type: 'bandpass', f0: 2600, f1: 1700, q: 4, vol: 0.6 });
        break;
      case 'stampede': // it comes running
        for (let i = 0; i < 9; i++) { this._tone(o, t + i * 0.11, 0.12, { f0: 120 + (i % 2) * 24, f1: 44, vol: 0.8 }); this._noise(o, t + i * 0.11, 0.07, { f0: 900, f1: 140, vol: 0.55 }); }
        break;
      case 'dizzy': // little birds
        for (let i = 0; i < 6; i++) this._tone(o, t + i * 0.15, 0.13, { f0: i % 2 ? 1318.5 : 1760, f1: i % 2 ? 1480 : 1568, vol: 0.2, attack: 0.02 });
        break;
      case 'hiss': // the Ant Queen speaks
        this._noise(o, t, 0.6, { type: 'bandpass', f0: 2600, f1: 5200, q: 2.2, vol: 1 });
        for (const k of [1, 1.5]) this._tone(o, t, 0.5, { type: 'sawtooth', f0: 320 * k, f1: 520 * k, vol: 0.12, attack: 0.04 });
        this._tone(o, t + 0.05, 0.4, { type: 'square', f0: 660, f1: 980, vol: 0.08, attack: 0.05 });
        break;
      case 'grumble': // Big Roly speaks
        for (let i = 0; i < 4; i++) this._tone(o, t + i * 0.12, 0.16, { type: 'sawtooth', f0: 130 - i * 9, f1: 80, vol: 0.32, attack: 0.02 });
        this._noise(o, t, 0.5, { type: 'bandpass', f0: 420, f1: 200, q: 3, vol: 0.9 });
        break;
      case 'roll': // a big ball coming down the counter
        this._noise(o, t, 1, { f0: 420, f1: 240, vol: 1.2 });
        for (let i = 0; i < 8; i++) this._tone(o, t + i * 0.12, 0.13, { f0: 96 + (i % 2) * 26, f1: 50, vol: 0.6 });
        break;
      case 'lay': // plop
        this._tone(o, t, 0.13, { f0: 260, f1: 760, vol: 0.55, attack: 0.004 }); this._noise(o, t + 0.05, 0.1, { type: 'bandpass', f0: 900, f1: 400, q: 2, vol: 0.6 });
        break;
      case 'hatch': // an eggshell gives way
        for (let i = 0; i < 6; i++) this._noise(o, t + i * 0.03, 0.03, { type: 'bandpass', f0: rand(2600, 5200), f1: 2200, q: 2, vol: 0.9 });
        this._tone(o, t + 0.14, 0.14, { type: 'triangle', f0: 1300, f1: 2100, vol: 0.2 });
        break;
      case 'heal': // the nurse's care
        [880, 1108.7, 1318.5].forEach((f, i) => { this._tone(o, t + i * 0.08, 0.26, { f0: f, vol: 0.2, attack: 0.02 }); this._tone(o, t + i * 0.08, 0.12, { f0: f * 2, vol: 0.06 }); });
        break;
      case 'curl': // winding itself up
        this._noise(o, t, 0.75, { type: 'bandpass', f0: 260, f1: 1500, q: 1.6, vol: 1 }); this._tone(o, t, 0.75, { type: 'triangle', f0: 120, f1: 420, vol: 0.4, attack: 0.05 });
        break;
      case 'flop': // on its back
        this._tone(o, t, 0.15, { f0: 180, f1: 60, vol: 0.8 }); this._noise(o, t, 0.12, { f0: 900, f1: 160, vol: 0.8 }); this._tone(o, t + 0.16, 0.22, { type: 'triangle', f0: 620, f1: 300, vol: 0.22 });
        break;
      case 'zap':
        for (let i = 0; i < 4; i++) this._noise(o, t + i * 0.035, 0.03, { type: 'highpass', f0: 4200, f1: 2600, vol: 0.8 }); this._tone(o, t, 0.14, { type: 'sawtooth', f0: 1900, f1: 300, vol: 0.2, attack: 0.001 });
        break;
      case 'treat': // something nice is lying there; and then it's yours
        [783.99, 1046.5, 1318.5, 1568].forEach((f, i) => this._wood(o, t + i * 0.07, f, 0.26, 0.3));
        break;
      case 'present': // paper off, and out it comes
        this._noise(o, t, 0.18, { type: 'bandpass', f0: 1800, f1: 4200, q: 1, vol: 0.9 });
        [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => { this._wood(o, t + 0.12 + i * 0.06, f, 0.26, 0.4); }); this._noise(o, t + 0.4, 0.5, { type: 'highpass', f0: 6000, f1: 9000, vol: 0.14 });
        break;
      case 'bubble': // it bursts, and you're fine
        this._tone(o, t, 0.09, { f0: 480, f1: 1500, vol: 0.5, attack: 0.002 }); this._noise(o, t + 0.05, 0.1, { type: 'highpass', f0: 3000, f1: 6000, vol: 0.5 }); this._tone(o, t + 0.09, 0.2, { f0: 1760, f1: 1240, vol: 0.12 });
        break;
      case 'freezeall': // everything stands still
        for (let i = 0; i < 9; i++) this._tone(o, t + i * 0.045, 0.5, { f0: 3200 - i * 190 + rand(-60, 60), vol: 0.1 }); this._noise(o, t, 0.8, { type: 'highpass', f0: 7000, f1: 2500, vol: 0.45 }); this._tone(o, t, 0.7, { f0: 660, f1: 130, vol: 0.24 });
        break;
      case 'cream':
        this._noise(o, t, 0.5, { f0: 2600, f1: 240, vol: 1.3 }); this._tone(o, t, 0.4, { f0: 160, f1: 46, vol: 0.9 }); for (let i = 0; i < 5; i++) this._noise(o, t + 0.12 + i * 0.07, 0.09, { type: 'bandpass', f0: 700, f1: 300, q: 1.4, vol: 0.7 });
        break;
      case 'magnet':
        for (const k of [1, 1.01, 2]) this._tone(o, t, 0.6, { type: 'triangle', f0: 180 * k, f1: 720 * k, vol: 0.2, attack: 0.08 }); this._wood(o, t + 0.55, 1174.7, 0.34, 0.3);
        break;
      case 'shuffle': // three new cards
        for (let i = 0; i < 7; i++) this._noise(o, t + i * 0.038, 0.035, { type: 'bandpass', f0: 1700 + i * 260, f1: 2600, q: 1.4, vol: 0.7 }); this._wood(o, t + 0.3, 880, 0.24, 0.2);
        break;
      case 'record': // further than ever
        [[659.25, 0, 0.12], [783.99, 0.12, 0.12], [1046.5, 0.24, 0.12], [1318.5, 0.36, 0.3], [1174.7, 0.62, 0.12], [1318.5, 0.76, 0.75]].forEach(([f, d, l]) => { this._tone(o, t + d, l, { type: 'square', f0: f, vol: 0.12, attack: 0.008 }); this._tone(o, t + d, l + 0.06, { type: 'triangle', f0: f / 2, vol: 0.26, attack: 0.008 }); });
        for (const f of [1568, 2093, 2637]) this._tone(o, t + 0.76, 0.75, { f0: f, vol: 0.08 }); this._noise(o, t + 0.74, 0.7, { type: 'highpass', f0: 5000, f1: 9000, vol: 0.2 });
        break;
      case 'spare': // up again
        this._tone(o, t, 0.45, { f0: 160, f1: 900, vol: 0.4, attack: 0.03 }); [587.33, 880, 1174.7, 1760].forEach((f, i) => this._wood(o, t + 0.28 + i * 0.07, f, 0.3, 0.4));
        break;
      case 'whistle': // something big is on its way down
        this._tone(o, t, 0.8, { f0: 1700, f1: 420, vol: 0.2, attack: 0.05 }); this._tone(o, t, 0.8, { type: 'triangle', f0: 1705, f1: 425, vol: 0.1, attack: 0.05 });
        break;
      case 'meat': // and here it is
        this._tone(o, t, 0.4, { f0: 120, f1: 34, vol: 1.1, attack: 0.002 }); this._noise(o, t, 0.3, { f0: 1600, f1: 120, vol: 1.2 }); this._noise(o, t + 0.06, 0.24, { type: 'bandpass', f0: 700, f1: 260, q: 1.6, vol: 0.9 });
        break;
      case 'rare': { // a better hand than usual (how good: the number)
        const k = Math.pow(2, ((+arg || 1) - 1) * 2 / 12); [523.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => { this._tone(o, t + i * 0.075, 0.5, { type: 'triangle', f0: f * k, vol: 0.2, attack: 0.01 }); this._tone(o, t + i * 0.075, 0.3, { f0: f * 2 * k, vol: 0.08 }); }); this._noise(o, t + 0.3, 0.7, { type: 'highpass', f0: 5000, f1: 9000, vol: 0.12 + 0.05 * (+arg || 1) });
        break;
      }
      case 'donut':
        this._tone(o, t, 0.08, { f0: 330, f1: 180, vol: 0.4 }); this._noise(o, t, 0.06, { f0: 1500, f1: 400, vol: 0.6 });
        break;
      case 'tailspin': // a heavy tail through the air
        this._noise(o, t, 0.26, { type: 'bandpass', f0: 220, f1: 1500, q: 1.4, vol: 1.2 }); this._noise(o, t + 0.22, 0.3, { type: 'bandpass', f0: 1500, f1: 240, q: 1.4, vol: 1 });
        this._tone(o, t, 0.5, { f0: 90, f1: 150, vol: 0.3, attack: 0.1 });
        break;
      case 'ready': // an alt is ready again
        this._tone(o, t, 0.14, { type: 'triangle', f0: 1320, f1: 1320, vol: 0.1 });
        this._tone(o, t + 0.08, 0.2, { type: 'triangle', f0: 1760, f1: 1760, vol: 0.09 });
        break;
    }
  }
}
