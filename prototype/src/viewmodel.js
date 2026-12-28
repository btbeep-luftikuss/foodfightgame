// First-person viewmodel: your arm and the food you're holding, attached to the camera.
import * as THREE from 'three';
import { clamp, damp, lerp as mix } from './core.js';
import { makeFoodMesh, BAT_T } from './foods.js';
import { fpArmGeometry, FP_ARM_UP, FP_PALM_N, GRIP } from './human.js';
import { makeUtensilMesh, utensilHold } from './utensil-models.js';
import { fpPlace, ultWeight, ultSquash, fpFingers, ULT_BURST, PALMS, SHOULDER_R, SHOULDER_L, basisInto } from './ultanim.js';
import { PALETTE } from './fx.js';

// (0.91) Fingers that move: the hand is one shape with two others blended into it (morph targets: the same
// hand with its fingers splayed wide open, and curled into a fist), so the fingers open and close smoothly.
function withFingers(g) {
  const open = fpArmGeometry(0.0, 0.02), fist = fpArmGeometry(1.3, 0.95);
  g.morphAttributes.position = [open.attributes.position, fist.attributes.position];
  g.morphAttributes.normal = [open.attributes.normal, fist.attributes.normal];
  return g;
}
// -1 splayed open .. 0 the grip .. 1 a fist
function setFingers(mesh, c) {
  const inf = mesh.morphTargetInfluences;
  if (!inf || inf.length < 2) return;
  inf[0] = Math.max(0, -c); inf[1] = Math.max(0, c);
}
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const outCubic = (t) => 1 - (1 - t) ** 3;
const outBack = (t, s = 1.7) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
// a soft round glow, for the impact's flash (made from numbers: no canvas)
let _glow = null;
function glowTexture() {
  if (_glow) return _glow;
  const N = 64, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.hypot(x - 31.5, y - 31.5) / 32, a = Math.max(0, 1 - r) ** 2, o = (y * N + x) * 4; d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = a * 255; }
  _glow = new THREE.DataTexture(d, N, N); _glow.magFilter = _glow.minFilter = THREE.LinearFilter; _glow.needsUpdate = true;
  return _glow;
}

const HELD_SCALE = { cheese: 0.55, watermelon: 0.5, carrot: 0.75, banana: 0.8, grapes: 0.7, blueberry: 0.8, pineapple: 0.7, cucumber: 0.65 };

export class ViewModel {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    this.root.position.set(0.46, -0.35, -0.92); // (0.93: a little higher: the hand cups the food now and sat mostly out of view)
    camera.add(this.root);
    this.sway = new THREE.Group();
    this.root.add(this.sway);
    // Your own forearm and hand (same model and palette as your Titan: skin tone, sleeve, gloves),
    // curled into a grip around the food. The wrist sits at the arm mesh's origin.
    this.arm = new THREE.Mesh(withFingers(fpArmGeometry()), new THREE.MeshStandardMaterial());
    this.arm.frustumCulled = false;
    this.arm.scale.setScalar(1.3); // first-person hands read better a little larger than life
    this.sway.add(this.arm);
    this.hand = new THREE.Group();
    this.hand.position.set(0, 0, -0.05);
    this.sway.add(this.hand);
    // (0.90) the food sits in a squash: flattened along the palm's normal when your hands clap it
    this.squashG = new THREE.Group(); this.squashG.matrixAutoUpdate = false;
    this.hand.add(this.squashG);
    this.bp = new THREE.Vector3(); this.br = new THREE.Euler(); // the arm's own (smoothed) pose, before a super move takes over
    // grip frame of fpArmGeometry: palm normal and the direction back up the arm
    this.palmN = FP_PALM_N;
    this.armUp = FP_ARM_UP;
    this._grip(0.06);
    this.heldId = null; this.held = null;
    this.kick = 0; this.t = 0;
    // Your left arm, a mirror image of the right, holding the utensil in hand (only while you have one).
    this.rootL = new THREE.Group();
    this.rootL.position.set(-0.5, -0.44, -0.92);
    camera.add(this.rootL);
    this.swayL = new THREE.Group();
    this.rootL.add(this.swayL);
    // two hands: a fist round a handle (its fingers curled to fit, see GRIP) and an open palm for gadgets
    this.fistGeo = fpArmGeometry(GRIP.fp.curl, GRIP.fp.thumb);
    this.palmGeo = this.arm.geometry; // (the same hand: 0.62, 0.35; 0.91: with its fingers that move)
    this.armL = new THREE.Mesh(this.fistGeo, this.arm.material);
    this.armL.frustumCulled = false;
    this.armL.scale.set(-1.3, 1.3, 1.3); // mirrored (three.js flips the face winding for a negative scale)
    this.swayL.add(this.armL);
    this.handL = new THREE.Group();
    this.swayL.add(this.handL);
    const m = (v) => v.clone().setX(-v.x);
    this.palmNL = m(this.palmN); this.armUpL = m(this.armUp);
    // the fist: wrist just below and behind the grip; where its hollow is and which way the knuckles run
    this.fistPos = this.handL.position.clone().addScaledVector(this.palmNL, -0.045).addScaledVector(this.armUpL, 0.095);
    const G = GRIP.fp, Zp = new THREE.Vector3().crossVectors(this.palmN, this.armUp);
    const q = this.palmN.clone().multiplyScalar(G.m).addScaledVector(this.armUp, -G.d).addScaledVector(Zp, G.f);
    this.fistHollow = this.fistPos.clone().add(q.multiply(new THREE.Vector3(-1.3, 1.3, 1.3)));
    this.fistAxis = Zp.clone().setX(-Zp.x).normalize(); // along the knuckles, out past the thumb
    this.armL.position.copy(this.fistPos);
    this.toolId = null; this.tool = null; this.kickL = 0; this.toolIn = 0;
    this.bpL = new THREE.Vector3(); this.brL = new THREE.Euler();
    // (0.90) the arms' own frames (palm, arm), undone: a super move's hand turns from these to its own
    this.srcR = basisInto(new THREE.Matrix4(), this.palmN, this.armUp).transpose(); this.srcL = basisInto(new THREE.Matrix4(), this.palmNL, this.armUpL).transpose();
    this.heldR = 0.06; this.foodR = 0.05; this.ultOn = false;
    // (0.91) the everyday moves: a throw's follow-through, a new food tossed up and caught, the fingers, the
    // hands lagging behind a fast turn of the view and behind their own moves
    this.thrT = 9; this.thrK = 1; this.lastArmT = 0; this.swapT = 9; this.fR = 0; this.fL = 0;
    this.lag = new THREE.Vector2(); this.lagL = new THREE.Vector2(); this.prevH = new THREE.Vector3(); this.prevHL = new THREE.Vector3();
    this.look = new THREE.Vector2(); this.prevYaw = null; this.prevPitch = 0;
    this.fxT = 9; this.dripT = 0; this.dripAcc = 0; this.dripCols = null;
    this.cn = new THREE.Vector3(); this.cr = new THREE.Vector3(); // (0.93: what both hands do together this frame)
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  }


  // Put the palm under the food: wrist = food centre - palm normal * reach, back up the arm to the palm's middle.
  _grip(r) {
    const s = this.arm.scale.x;
    this.heldR = r;
    this.arm.position.copy(this.hand.position).addScaledVector(this.palmN, -(r * 1.0 + 0.012 * s)).addScaledVector(this.armUp, 0.07 * s);
    this.gripPos = this.arm.position.clone();
    // (0.90) how far the food's surface really is from its centre (a hand clapping it meets it there): the
    // mean half-size of its box, in the hand's frame
    if (this.held) { const b = new THREE.Box3().setFromObject(this.held), z = b.getSize(new THREE.Vector3()); this.foodR = (z.x + z.y + z.z) / 6 * 0.9; }
    else this.foodR = 0.05;
  }

  // (0.91) How far below the food's centre its underside is, along the palm (the lowest of its points as it
  // turns in the hand): the palm cups it there, in view, rather than a loose box's size further down.
  _under() {
    const held = this.held, inv = new THREE.Matrix4(), M = new THREE.Matrix4(), v = new THREE.Vector3(), n = this.palmN, ry = held.rotation.y;
    let lo = Infinity;
    for (let k = 0; k < 8; k++) {
      held.rotation.y = ry + (k / 8) * Math.PI * 2;
      this.squashG.updateMatrixWorld(true);
      inv.copy(this.squashG.matrixWorld).invert();
      held.traverse((m) => {
        const pos = m.isMesh && m.geometry?.attributes?.position;
        if (!pos) return;
        M.multiplyMatrices(inv, m.matrixWorld);
        for (let i = 0, step = Math.max(1, Math.floor(pos.count / 600)); i < pos.count; i += step) lo = Math.min(lo, v.fromBufferAttribute(pos, i).applyMatrix4(M).dot(n));
      });
    }
    held.rotation.y = ry;
    return lo < Infinity ? Math.max(0.03, -lo + 0.006) : 0.06;
  }

  // (0.93) What both hands do together: lift and tip back as you jump, float up a touch as you fall, drop
  // with the knees on a landing and come back up, jolt when you're hit. Shaped curves (not smoothed).
  _common(player) {
    const n = this.cn.set(0, 0, 0), r = this.cr.set(0, 0, 0);
    if (player.jumpT < 0.3) { const e = Math.sin(Math.min(1, player.jumpT / 0.3) * Math.PI); n.y += 0.05 * e; r.x -= 0.22 * e; }
    if (!player.onGround) { const f = clamp(-player.vel.y / 16, 0, 1); n.y += 0.02 * f; r.x -= 0.08 * f; }
    if (player.landT < 0.42 && player.onGround) { const lk = player.landK * Math.pow(Math.sin((player.landT / 0.42) * Math.PI), 0.7); n.y -= 0.085 * lk; n.z += 0.03 * lk; r.x += 0.3 * lk; r.z += 0.05 * lk; }
    if (player.hitT < 0.4) { const e = player.hitK * Math.exp(-player.hitT * 8) * Math.min(1, player.hitT / 0.03) * Math.cos(player.hitT * 20); n.y += 0.04 * e; n.x -= 0.03 * e * player.hitSide; n.z += 0.03 * e; r.x -= 0.2 * e; r.z += 0.15 * e * player.hitSide; }
  }

  update(dt, player, visible) {
    this.dtNow = dt;
    this._common(player);
    this.root.visible = visible;
    const A = player.ultA && player.ultA.t < player.ultA.dur ? player.ultA : null, uw = A ? ultWeight(A) : 0;
    this.rootL.visible = visible && ((!!this.tool && this.toolIn > 0.02) || uw > 0.01);
    if (!visible) { if (this.ultOn) this._ultEnd(); return; }
    if (player.rig && this.arm.material !== player.rig.material) this.arm.material = this.armL.material = player.rig.material; // your skin's colours
    this._left(dt, player);
    const slot = player.selected();
    const id = slot ? slot.id : null;
    if (id !== this.heldId) {
      if (this.held) this.held.parent?.remove(this.held);
      this.held = id ? makeFoodMesh(id) : null;
      if (this.held) {
        this.held.scale.setScalar((HELD_SCALE[id] || 0.9) * 0.42); this.bites = 1;
        if (id === 'carrot') this.held.rotation.y = 0.2;
        if (id === 'cucumber') this.held.rotation.set(0.5, 0.35, 0); // (0.85: held like a bat handle, tip up and out)
        this.held.traverse((o) => { if (o.isMesh) o.castShadow = false; });
        this.squashG.add(this.held);
      }
      this._grip(this.held ? this._under() : 0.06);
      this.heldId = id;
      this.swapT = 0; // (0.91) swap: the hand comes up with the new food and tosses it, and catches it
    }
    this.t += dt;
    // (0.91) a throw: the hand drives forward and down, the wrist snapping over and the fingers flicking open,
    // then swings back past where it was and settles (rapid fire: a small recoil)
    if (player.armT > this.lastArmT + 0.02) { this.thrT = 0; this.thrK = player.selectedFood()?.auto ? 0.35 : 1; }
    this.lastArmT = player.armT;
    this.thrT += dt; this.swapT += dt;
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const walking = player.onGround && speed > 0.5;
    // (0.93) the gait: the hands trace a figure of eight (down with each step, side to side once a stride) and
    // roll a little with it; still, they drift with your breathing
    const gait = walking ? Math.min(1.5, speed / 6) : 0, ph = player.walkPhase;
    const bob = -Math.abs(Math.sin(ph + 0.6)) * 0.016 * gait + (walking ? 0 : Math.sin(this.t * 1.5) * 0.004);
    let x = Math.sin(ph) * 0.014 * gait, y = bob, z = 0, rx = -0.16, rz = -Math.sin(ph) * 0.035 * gait, fing = this.held ? 0 : 0.3; // (rx: tipped back a touch, so the fingers show round the food)
    if (player.charging) { // wind up: pull back and down, squeezing it; a tremble once it's fully charged
      const c = clamp(player.chargeT / Math.max(0.2, player.selectedFood()?.charge || 1), 0, 1), tr = c > 0.9 ? 0.0035 * Math.sin(this.t * 70) : 0;
      z += 0.16 * c; y -= 0.07 * c + tr; x += 0.03 * c + tr; rx += 0.42 * c; rz -= 0.12 * c; fing += 0.3 * c;
    }
    // (the quick moves: shaped curves, not smoothed like the rest, or they'd lose their snap)
    const an = _an.copy(this.cn), ar = _ar.copy(this.cr);
    if (this.thrT < 0.42) {
      const u = this.thrT / 0.42, a = (u < 0.24 ? outCubic(u / 0.24) : 1 - outBack((u - 0.24) / 0.76, 1.5)) * this.thrK;
      an.set(-0.05 * a, -0.07 * a, -0.3 * a); ar.set(-0.6 * a, 0, 0.18 * a);
      fing = Math.min(fing, -1 + clamp01((u - 0.3) / 0.5)); // (open as it leaves the hand, closing again)
    }
    let toss = 0, catchK = 1;
    if (this.swapT < 0.5) { // up from below with a little overshoot; then the food tossed off the palm and caught
      const u = this.swapT / 0.5;
      an.y -= 0.32 * (1 - outBack(clamp01(u / 0.4), 1.6)); ar.x += 0.3 * (1 - outCubic(clamp01(u / 0.4)));
      if (u > 0.4 && u < 0.78) { const v = (u - 0.4) / 0.38; toss = 0.075 * Math.sin(v * Math.PI); fing = -0.55; ar.x -= 0.12 * Math.sin(v * Math.PI); }
      else if (u >= 0.78) { const v = (u - 0.78) / 0.22; catchK = 1 - 0.22 * Math.exp(-v * 4) * Math.cos(v * 9); fing = 0.3 * (1 - v); an.y -= 0.025 * Math.sin(v * Math.PI); } // (it lands: squash, a dip)
    }
    // the view turning fast: the hands lag behind it, and roll into the turn
    if (this.prevYaw != null) {
      let dy = player.yaw - this.prevYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const pitch = player.aimDir ? Math.asin(clamp(player.aimDir.y, -1, 1)) : 0;
      this.look.set(damp(this.look.x, clamp(dy / Math.max(dt, 1e-3) * 0.012, -0.07, 0.07), 9, dt), damp(this.look.y, clamp((pitch - this.prevPitch) / Math.max(dt, 1e-3) * 0.01, -0.05, 0.05), 9, dt));
      this.prevPitch = pitch;
    }
    this.prevYaw = player.yaw;
    x += this.look.x; y -= this.look.y; rz += this.look.x * 2.2;
    let bites = 1;
    if (player.eat) { // (0.93) to the mouth, with a chew (a nod of the hand) each bite, and less of it each time
      const E = player.eat, k = clamp((player.game.time - E.t0) / Math.max(0.1, E.end - E.t0), 0, 1), chew = Math.sin(k * Math.PI * 7);
      x -= 0.25; y += 0.12 + 0.012 * chew; z += 0.1 - 0.01 * Math.abs(chew); rx += 0.6 + 0.1 * chew;
      bites = 1 - 0.55 * Math.floor(k * 3.5) / 3.5;
    }
    if (player.shieldUp) { x -= 0.3; y += 0.05; z -= 0.1; }
    if (player.dashT > 0 && player.rotten) { z -= 0.07; y += 0.035; x -= 0.05; rx -= 0.08; rz += 0.3; fing = Math.min(fing, -0.9); } // (0.97: Gone Rotten: a pounce: reaching out)
    else if (player.dashT > 0) { rz -= 0.3; z += 0.1; y -= 0.07; rx += 0.3; } // (0.87: the arm pumps back and down with the burst)
    const bp = this.bp, br = this.br;
    bp.set(damp(bp.x, x, 16, dt), damp(bp.y, y, 16, dt), damp(bp.z, z, 16, dt));
    br.x = damp(br.x, rx, 16, dt);
    br.z = damp(br.z, rz, 10, dt);
    br.y = damp(br.y, 0, 12, dt);
    if (player.batT > 0) { // (0.85) a bat swing: wound up to the right and raised, sweeping across to the left and round (not smoothed: it's quick)
      const k = 1 - player.batT / BAT_T, w = k < 0.18 ? -k / 0.18 : k < 0.5 ? -1 + 2 * ((k - 0.18) / 0.32) : 1 - (k - 0.5) / 0.5;
      const wound = Math.max(0, -w), through = Math.max(0, w);
      bp.set(0.12 * wound - 0.62 * through, 0.2 * wound + 0.06 * through, -0.05 * wound - 0.3 * through); // (right and up, then across to the left, out in front)
      br.set(-0.35 * wound, -0.5 * wound + 0.9 * through, -0.6 * wound + 0.45 * through);
    }
    this.sway.position.copy(bp).add(an); this.sway.rotation.set(br.x + ar.x, br.y + ar.y, br.z + ar.z);
    this.fR = damp(this.fR, fing, 22, dt);
    this.toss = toss; this.catchK = catchK;
    this._ult(A, uw, player);
    this._effects(dt, player);
    if (this.held) {
      if (id === 'cucumber') { // the bat: upright when wound up, swung level across the view through the hit
        const k = player.batT > 0 ? 1 - player.batT / BAT_T : 0, w = k < 0.18 ? -k / 0.18 : k < 0.5 ? -1 + 2 * ((k - 0.18) / 0.32) : 1 - (k - 0.5) / 0.5;
        this.held.rotation.set(0.5 - 0.9 * Math.max(0, -w) * (player.batT > 0 ? 1 : 0), 0.35 + 1.3 * Math.max(0, w) * (player.batT > 0 ? 1 : 0), 0);
      }
      else this.held.rotation.y += dt * (id === 'blueberry' ? 0 : 0.3) + (this.toss > 0.002 ? dt * 7 : 0); // (spun a little as it's tossed)
      this.held.position.copy(this.palmN).multiplyScalar(this.toss || 0);
      if (bites !== (this.bites || 1)) { this.bites = bites; this.held.scale.setScalar((HELD_SCALE[id] || 0.9) * 0.42 * bites); } // (eaten down, bite by bite)
    }
  }

  // Put the utensil in the left hand: a handle through the hollow of the fist (along the knuckles,
  // the business end out past the thumb, its face toward you), or a gadget resting on the open palm.
  _holdTool(id) {
    const t = this.tool;
    t.scale.setScalar(0.5);
    if (utensilHold(id) === 'grip') {
      this.armL.geometry = this.fistGeo;
      this.armL.position.copy(this.fistPos);
      const y = this.fistAxis, z = new THREE.Vector3(0, 0, 1).addScaledVector(y, -y.z).normalize(), x = new THREE.Vector3().crossVectors(y, z);
      t.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      t.position.copy(this.fistHollow);
      this.swayL.add(t);
      this._findTip();
    } else {
      this.armL.geometry = this.palmGeo;
      // like food in the right hand: centred over the palm, the palm one bounding radius below it
      const y = this.palmNL.clone().normalize(), z = new THREE.Vector3(0, 0, 1).addScaledVector(y, -y.z).normalize(), x = new THREE.Vector3().crossVectors(y, z);
      t.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      t.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(t), sph = box.getBoundingSphere(new THREE.Sphere());
      const c = sph.center.clone().sub(t.getWorldPosition(new THREE.Vector3()));
      t.position.copy(this.handL.position).sub(c);
      this.swayL.add(t);
      this._findTip();
      const r = sph.radius / Math.max(1e-3, t.parent.matrixWorld.getMaxScaleOnAxis());
      this.armL.position.copy(this.handL.position).addScaledVector(this.palmNL, -(r + 0.012 * 1.3)).addScaledVector(this.armUpL, 0.07 * 1.3);
    }
    this.toolArm = { geo: this.armL.geometry, pos: this.armL.position.clone() }; // (0.90: how it holds this one, after a super move)
    if (this.ultOn) { t.visible = false; this.armL.geometry = this.palmGeo; } // (picked up mid-move: away until it's done)
    this.armL.updateMorphTargets(); setFingers(this.armL, 0);
  }

  // (0.56) the utensil's business end: of all its points, the one furthest out in front of you (where a
  // Legendary torch's flame or blender's beam comes out, as you see it), kept in the hand's own frame
  _findTip() {
    const cam = this.camera, sw = this.swayL, v = new THREE.Vector3(), best = new THREE.Vector3();
    cam.updateMatrixWorld(true);
    const toCam = new THREE.Matrix4().copy(cam.matrixWorld).invert();
    let bz = Infinity;
    this.tool.traverse((m) => {
      const pos = m.geometry?.attributes?.position;
      if (!pos) return;
      for (let i = 0; i < pos.count; i += 3) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).applyMatrix4(toCam);
        if (v.z < bz) { bz = v.z; best.copy(v); }
      }
    });
    this.tipL = bz < Infinity ? sw.worldToLocal(best.applyMatrix4(cam.matrixWorld)) : null;
  }
  toolTip(out) {
    if (!this.tool || !this.tipL || this.toolIn < 0.6 || !this.rootL.visible) return null;
    this.swayL.updateWorldMatrix(true, false);
    return this.swayL.localToWorld(out.copy(this.tipL));
  }

  // The left hand: swaps utensils by dipping out of view and back, kicks forward when the utensil fires.
  _left(dt, player) {
    const id = player.alive ? player.utensil : null;
    if (id !== this.toolId) {
      if (this.toolIn > 0.05 && this.tool) { this.toolIn = Math.max(0, this.toolIn - dt * 7); } // lower the old one first
      else {
        if (this.tool) this.tool.parent?.remove(this.tool);
        this.tool = id ? makeUtensilMesh(id) : null;
        if (this.tool) this._holdTool(id);
        this.toolId = id;
      }
    } else this.toolIn = Math.min(1, this.toolIn + dt * (this.tool ? 5 : -7));
    if (!this.tool) { this.toolIn = 0; return; }
    if (player.armT > 0.25 && player.uRel?.used !== false) this.kickL = Math.min(1, this.kickL + 0.7);
    this.kickL = damp(this.kickL, 0, 9, dt);
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const gait = player.onGround && speed > 0.5 ? Math.min(1.5, speed / 6) : 0, ph = player.walkPhase;
    const bob = -Math.abs(Math.sin(ph + 0.6 + Math.PI)) * 0.016 * gait + (gait ? 0 : Math.sin(this.t * 1.5 + 1) * 0.004);
    const y = bob - (1 - this.toolIn) * 0.45 + (player.charging ? -0.03 : 0);
    const z = -0.16 * this.kickL;
    const bp = this.bpL, br = this.brL;
    bp.set(damp(bp.x, Math.sin(ph) * 0.014 * gait, 16, dt), damp(bp.y, y, 16, dt), damp(bp.z, z, 16, dt));
    br.x = damp(br.x, -0.5 * this.kickL, 16, dt);
    br.z = damp(br.z, (player.dashT > 0 ? 0.25 : 0) - Math.sin(ph) * 0.035 * gait, 10, dt);
    const cn = this.cn, cr = this.cr; // (0.93: the jump, landing and flinch, with the right hand)
    this.swayL.position.set(bp.x - cn.x, bp.y + cn.y, bp.z + cn.z); this.swayL.rotation.set(br.x + cr.x, br.y, br.z - cr.z);
  }

  // (0.90) A super move: both hands act it out (see ultanim.js), blended over the arms' own pose by `w`.
  _ult(A, w, player) {
    if (!A || w <= 0.001) { if (this.ultOn) this._ultEnd(); this._squash(this.catchK || 1); this.arm.position.copy(this.gripPos); setFingers(this.arm, this.fR); this._lag(); return; }
    if (!this.ultOn) { // the left hand comes in as an open palm (a utensil in it is put away for the moment)
      this.ultOn = true;
      this.savedL = { geo: this.armL.geometry, pos: this.armL.position.clone() };
      this.armL.geometry = this.palmGeo; this.armL.updateMorphTargets();
      this.armL.position.copy(this.handL.position).addScaledVector(this.palmNL, -0.012 * 1.3).addScaledVector(this.armUpL, 0.07 * 1.3);
      if (this.tool) this.tool.visible = false;
      this.prevHL.set(1e9, 0, 0); // (no lag from where it was)
    }
    const [nR, nL] = PALMS[A.kind], k = ultSquash(A), r = this.foodR;
    const tw = fpPlace(A, r, k, _C, _L);
    _e.set(tw.x, 0, tw.y);
    _qx.setFromEuler(_e);
    // right: the palm turned the move's way, the arm back to the shoulder; placed so the food's centre is at C
    _q.setFromRotationMatrix(basisInto(_m, _n.copy(nR).applyQuaternion(_qx), _u.subVectors(SHOULDER_R, _C)).multiply(this.srcR));
    _w.copy(this.hand.position).applyQuaternion(_q);
    _v.subVectors(_C, this.root.position).sub(_w);
    this.sway.position.lerp(_v, w);
    this.sway.quaternion.slerp(_q, w);
    // and the palm closes in on the food (it's held loosely from below the rest of the time)
    this.arm.position.lerpVectors(this.gripPos, _v.copy(this.hand.position).addScaledVector(this.palmN, -(r * Math.min(1, k) + 0.012 * 1.3)).addScaledVector(this.armUp, 0.07 * 1.3), w); // (pressing in as it squashes)
    // left: the palm at L (from the left arm's own pose: out of view below, if it has no utensil)
    if (!this.tool) { this.bpL.set(0, -0.55, 0.1); this.brL.set(0, 0, 0); }
    this.swayL.position.copy(this.bpL); this.swayL.rotation.copy(this.brL);
    _q.setFromRotationMatrix(basisInto(_m, _n.copy(nL).applyQuaternion(_qx), _u.subVectors(SHOULDER_L, _L)).multiply(this.srcL));
    _v.subVectors(_L, this.rootL.position);
    this.swayL.position.lerp(_v, w);
    this.swayL.quaternion.slerp(_q, w);
    this._squash(mix(1, k, w) * (this.catchK || 1));
    const [fr, fl] = fpFingers(A);
    setFingers(this.arm, mix(this.fR, fr, w)); setFingers(this.armL, fl);
    this._lag();
    if (A.hitAt > 0 && A.t >= A.hitAt && !A.fpHit) { A.fpHit = true; this._smack(A, r, k, player); }
  }
  // (0.91) the wrists drag behind fast moves: each hand tips back against the way it's moving, and swings
  // through as it stops (follow-through), on top of wherever it's been put this frame
  _lag() {
    const dt = Math.max(1 / 240, this.dtNow || 1 / 60);
    for (const [sw, root, hand, prev, lag] of [[this.sway, this.root, this.hand, this.prevH, this.lag], [this.swayL, this.rootL, this.handL, this.prevHL, this.lagL]]) {
      _v.copy(hand.position).applyQuaternion(sw.quaternion).add(sw.position).add(root.position);
      const jump = prev.x > 1e8 || _v.distanceTo(prev) > 0.4;
      const vx = jump ? 0 : (_v.x - prev.x) / dt, vy = jump ? 0 : (_v.y - prev.y) / dt;
      prev.copy(_v);
      lag.set(damp(lag.x, clamp(-vy * 0.045, -0.32, 0.32), 14, dt), damp(lag.y, clamp(vx * 0.045, -0.32, 0.32), 14, dt));
      sw.quaternion.premultiply(_ql.setFromEuler(_el.set(lag.x, 0, lag.y)));
    }
  }
  _ultEnd() {
    this.ultOn = false;
    const s = this.tool && this.toolArm ? this.toolArm : this.savedL;
    if (s) { this.armL.geometry = s.geo; this.armL.position.copy(s.pos); }
    this.savedL = null;
    if (this.tool) this.tool.visible = true;
  }
  // flatten the food along the palm's normal by k (and out the other ways, keeping its size)
  _squash(k) {
    const M = this.squashG.matrix, n = this.palmN, a = Math.pow(k, -0.35), d = k - a; // (bulging out the other ways, a bit less than its size would)
    M.set(a + d * n.x * n.x, d * n.x * n.y, d * n.x * n.z, 0, d * n.y * n.x, a + d * n.y * n.y, d * n.y * n.z, 0, d * n.z * n.x, d * n.z * n.y, a + d * n.z * n.z, 0, 0, 0, 0, 1);
    this.squashG.matrixWorldNeedsUpdate = true;
  }
  // the smack: juice and bits burst out between your hands (flung away from you), the view jolts
  _smack(A, r, k, player) {
    const g = player.game, fx = g?.fx;
    if (!fx) return;
    const cam = this.camera, kind = A.kind, B = ULT_BURST[A.id], cols = B ? B[1] : PALETTE.tomato;
    cam.updateMatrixWorld();
    const at = _w.copy(_C);
    if (kind === 'clap') at.x -= r * k; else if (kind === 'thrust') at.z -= r; else if (kind === 'slam') at.y -= r;
    cam.localToWorld(at);
    const ax = _ax.setFromMatrixColumn(cam.matrixWorld, 0), up = _up.setFromMatrixColumn(cam.matrixWorld, 1), fw = _fw.setFromMatrixColumn(cam.matrixWorld, 2).negate();
    const n = fx.n(kind === 'clap' ? 44 : 28), a0 = Math.random() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.28 + (Math.random() - 0.5) * 0.4, sp = 1.8 + Math.random() * 2.4;
      let dx, dy, dz;
      if (kind === 'clap') { // a ring round the line between the palms, thrown off away from you
        dx = up.x * Math.cos(a) + fw.x * Math.sin(a); dy = up.y * Math.cos(a) + fw.y * Math.sin(a); dz = up.z * Math.cos(a) + fw.z * Math.sin(a);
        dx += fw.x * 0.9; dy += fw.y * 0.9 + 0.3; dz += fw.z * 0.9;
      } else if (kind === 'thrust') { dx = fw.x * 2 + ax.x * Math.cos(a) + up.x * Math.sin(a); dy = fw.y * 2 + ax.y * Math.cos(a) + up.y * Math.sin(a) + 0.4; dz = fw.z * 2 + ax.z * Math.cos(a) + up.z * Math.sin(a); }
      else { dx = ax.x * Math.cos(a) + fw.x * (Math.sin(a) + 1.2); dy = 0.6 + Math.random(); dz = ax.z * Math.cos(a) + fw.z * (Math.sin(a) + 1.2); }
      const big = i % 4 === 0; // (a few fat drops among the spray)
      fx.blobs.spawn(at.x, at.y, at.z, dx * sp * (big ? 0.7 : 1), dy * sp * (big ? 0.7 : 1), dz * sp * (big ? 0.7 : 1), 0.45 + Math.random() * 0.35, big ? 0.032 + Math.random() * 0.018 : 0.011 + Math.random() * 0.017, cols[(Math.random() * cols.length) | 0], 1.2, 1.2);
    }
    if (A.id === 'ice' || A.id === 'cookie' || A.id === 'pineapple') for (let i = 0; i < fx.n(8); i++) fx.chunks.spawn(at.x, at.y, at.z, (fw.x + (Math.random() - 0.5) * 1.6) * 3, 1 + Math.random() * 2, (fw.z + (Math.random() - 0.5) * 1.6) * 3, 0.6, 0.015 + Math.random() * 0.015, cols[(Math.random() * cols.length) | 0], 1, 0.8);
    for (let i = 0; i < fx.n(2); i++) fx.puffs.spawn(at.x, at.y, at.z, fw.x * 1.2, 0.3, fw.z * 1.2, 0.22, 0.022, cols[(i + 1) % cols.length], 0, 3, 1.6); // (a misty puff of it)
    fx.shake(kind === 'slam' ? 0.22 : kind === 'clap' ? 0.14 : 0.1);
    // (0.91) a flash where it's smashed, a ring of air bursting out, the view punched; juice dripping off your
    // hands; a clap this close splashes the lens
    this._fxInit();
    this.fxT = 0; this.fxKind = kind;
    const c = cols[0], lit = _col.copy(c).lerp(_white, 0.55);
    this.flash.material.color.copy(lit); this.ring.material.color.copy(lit);
    _w.copy(_C); if (kind === 'clap') _w.x -= r * k; else if (kind === 'thrust') _w.z -= r * 1.1; else if (kind === 'slam') _w.y -= r * 0.9;
    this.flash.position.copy(_w); this.ring.position.copy(_w);
    this.ring.rotation.set(kind === 'slam' ? -Math.PI / 2.6 : 0, 0, 0); // (facing you; a slam's lying down, toward you)
    g.camfx?.ultKick?.(kind);
    fx.star?.(at, c, kind === 'slam' ? 0.75 : 0.55); // (0.93: a cartoon's spiky flash)
    if (kind === 'clap' || kind === 'thrust') { this.dripT = kind === 'clap' ? 0.75 : 0.4; this.dripCols = cols; }
    const lv = g.camfx ? g.camfx.level : 1;
    if (lv > 0 && (kind === 'clap' || kind === 'slam')) this._lens(cols, Math.round((kind === 'clap' ? 6 : 3) * Math.min(1, lv)));
  }
  _fxInit() {
    if (this.flash) return;
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false }));
    for (const o of [this.flash, this.ring]) { o.visible = false; o.renderOrder = 999; o.frustumCulled = false; this.camera.add(o); }
  }
  // the flash and ring growing and fading; drops falling off your hands
  _effects(dt, player) {
    this.fxT += dt;
    if (this.flash) {
      const u = this.fxT / 0.13, v = this.fxT / 0.26, big = this.fxKind === 'slam' ? 1.4 : 1;
      this.flash.visible = u < 1;
      if (u < 1) { this.flash.scale.setScalar((0.1 + 0.42 * outCubic(u)) * big); this.flash.material.opacity = (1 - u) ** 1.3; }
      this.ring.visible = v < 1;
      if (v < 1) { this.ring.scale.setScalar((0.04 + 0.36 * outCubic(v)) * big); this.ring.material.opacity = 0.85 * (1 - v) ** 1.6; }
    }
    if (this.dripT > 0 && player.game?.fx) {
      this.dripT -= dt; this.dripAcc += dt;
      const fx = player.game.fx, cols = this.dripCols || PALETTE.tomato;
      while (this.dripAcc > 0.045) {
        this.dripAcc -= 0.045;
        for (const h of [this.hand, this.handL]) {
          if (h === this.handL && !this.rootL.visible) continue;
          h.getWorldPosition(_w);
          fx.blobs.spawn(_w.x + (Math.random() - 0.5) * 0.06, _w.y - 0.03, _w.z + (Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.3, -0.4 - Math.random() * 0.6, (Math.random() - 0.5) * 0.3, 0.6, 0.009 + Math.random() * 0.01, cols[(Math.random() * cols.length) | 0], 1.3, 0.4);
        }
      }
    }
  }
  // juice on the lens: drops that splash on, run down a little and fade (over the view, under the HUD)
  _lens(cols, n) {
    if (typeof document === 'undefined') return;
    if (!this.lensEl) {
      const el = document.createElement('div');
      el.className = 'lens-drops';
      el.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;';
      const game = document.getElementById('game');
      if (game) game.after(el); else document.body.appendChild(el);
      this.lensEl = el;
    }
    const scale = Math.max(0.6, Math.min(innerWidth, innerHeight) / 800);
    for (let i = 0; i < n; i++) {
      const d = document.createElement('div'), hex = '#' + cols[(Math.random() * cols.length) | 0].getHexString();
      const sz = (16 + Math.random() * 46) * scale, x = 28 + Math.random() * 44, y = 30 + Math.random() * 42, run = (20 + Math.random() * 70) * scale;
      d.style.cssText = `position:absolute;left:${x}%;top:${y}%;width:${sz}px;height:${sz * (0.85 + Math.random() * 0.3)}px;border-radius:50%;opacity:0;`
        + `background:radial-gradient(circle at 34% 30%, rgba(255,255,255,.8) 0 8%, ${hex}f0 20%, ${hex}d0 60%, ${hex}00 72%);`;
      this.lensEl.appendChild(d);
      const a = d.animate([
        { transform: 'translate(-50%,-50%) scale(0.2)', opacity: 0.95 },
        { transform: 'translate(-50%,-50%) scale(1.08)', opacity: 0.95, offset: 0.06 },
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 0.9, offset: 0.12 },
        { transform: `translate(-50%, calc(-50% + ${run}px)) scale(0.85, 1.3)`, opacity: 0 },
      ], { duration: 1200 + Math.random() * 800, delay: 30 + Math.random() * 90, easing: 'cubic-bezier(.4,0,.7,1)', fill: 'both' });
      a.onfinish = () => d.remove();
    }
  }
}

const _an = new THREE.Vector3(), _ar = new THREE.Vector3(), _ql = new THREE.Quaternion(), _el = new THREE.Euler(), _col = new THREE.Color(), _white = new THREE.Color(1, 1, 1);
const _C = new THREE.Vector3(), _L = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _qx = new THREE.Quaternion(), _e = new THREE.Euler();
const _ax = new THREE.Vector3(), _up = new THREE.Vector3(), _fw = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4();
