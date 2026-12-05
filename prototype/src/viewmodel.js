// First-person viewmodel: your arm and the food you're holding, attached to the camera.
import * as THREE from 'three';
import { clamp, damp, lerp as mix } from './core.js';
import { makeFoodMesh, BAT_T } from './foods.js';
import { fpArmGeometry, FP_ARM_UP, FP_PALM_N, GRIP } from './human.js';
import { makeUtensilMesh, utensilHold } from './utensil-models.js';
import { fpPlace, ultWeight, ultSquash, ULT_BURST, PALMS, SHOULDER_R, SHOULDER_L, basisInto } from './ultanim.js';
import { PALETTE } from './fx.js';

const HELD_SCALE = { cheese: 0.55, watermelon: 0.5, carrot: 0.75, banana: 0.8, grapes: 0.7, blueberry: 0.8, pineapple: 0.7, cucumber: 0.65 };

export class ViewModel {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    this.root.position.set(0.48, -0.42, -0.95);
    camera.add(this.root);
    this.sway = new THREE.Group();
    this.root.add(this.sway);
    // Your own forearm and hand (same model and palette as your Titan: skin tone, sleeve, gloves),
    // curled into a grip around the food. The wrist sits at the arm mesh's origin.
    this.arm = new THREE.Mesh(fpArmGeometry(), new THREE.MeshStandardMaterial());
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
    this.palmGeo = fpArmGeometry(0.62, 0.35);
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

  update(dt, player, visible) {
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
        this.held.scale.setScalar((HELD_SCALE[id] || 0.9) * 0.42);
        if (id === 'carrot') this.held.rotation.y = 0.2;
        if (id === 'cucumber') this.held.rotation.set(0.5, 0.35, 0); // (0.85: held like a bat handle, tip up and out)
        this.held.traverse((o) => { if (o.isMesh) o.castShadow = false; });
        this.squashG.add(this.held);
      }
      this._grip(this.held ? new THREE.Box3().setFromObject(this.held).getBoundingSphere(new THREE.Sphere()).radius / Math.max(1e-3, this.root.matrixWorld.getMaxScaleOnAxis()) : 0.06);
      this.heldId = id;
      this.kick = -0.6; // swap: the new food comes up from below
    }
    this.t += dt;
    // throws kick the hand forward, rapid fire gives a small recoil
    if (player.armT > 0.25) this.kick = Math.min(1, this.kick + 1);
    this.kick = damp(this.kick, 0, 10, dt);
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const walking = player.onGround && speed > 0.5;
    const bob = walking ? Math.sin(player.walkPhase) * 0.02 * Math.min(1.5, speed / 6) : Math.sin(this.t * 1.5) * 0.004;
    let x = 0, y = bob, z = 0, rx = 0, rz = 0;
    if (player.charging) { // wind up: pull back and down
      const c = clamp(player.chargeT / Math.max(0.2, player.selectedFood()?.charge || 1), 0, 1);
      z += 0.14 * c; y -= 0.06 * c; rx += 0.35 * c;
    }
    if (this.kick > 0) { z -= 0.22 * this.kick; rx -= 0.4 * this.kick; }
    else { y += 0.25 * this.kick; } // coming up after a swap
    if (player.eat) { x -= 0.25; y += 0.12; z += 0.1; rx += 0.6; }
    if (player.shieldUp) { x -= 0.3; y += 0.05; z -= 0.1; }
    if (player.dashT > 0) { rz -= 0.3; z += 0.1; y -= 0.07; rx += 0.3; } // (0.87: the arm pumps back and down with the burst)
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
    this.sway.position.copy(bp); this.sway.rotation.copy(br);
    this._ult(A, uw, player);
    if (this.held) {
      if (id === 'cucumber') { // the bat: upright when wound up, swung level across the view through the hit
        const k = player.batT > 0 ? 1 - player.batT / BAT_T : 0, w = k < 0.18 ? -k / 0.18 : k < 0.5 ? -1 + 2 * ((k - 0.18) / 0.32) : 1 - (k - 0.5) / 0.5;
        this.held.rotation.set(0.5 - 0.9 * Math.max(0, -w) * (player.batT > 0 ? 1 : 0), 0.35 + 1.3 * Math.max(0, w) * (player.batT > 0 ? 1 : 0), 0);
      }
      else this.held.rotation.y += dt * (id === 'blueberry' ? 0 : 0.3);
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
    const bob = player.onGround && speed > 0.5 ? Math.sin(player.walkPhase + Math.PI) * 0.02 * Math.min(1.5, speed / 6) : Math.sin(this.t * 1.5 + 1) * 0.004;
    const y = bob - (1 - this.toolIn) * 0.45 + (player.charging ? -0.03 : 0);
    const z = -0.16 * this.kickL;
    const bp = this.bpL, br = this.brL;
    bp.set(damp(bp.x, 0, 16, dt), damp(bp.y, y, 16, dt), damp(bp.z, z, 16, dt));
    br.x = damp(br.x, -0.5 * this.kickL, 16, dt);
    br.z = damp(br.z, player.dashT > 0 ? 0.25 : 0, 10, dt);
    this.swayL.position.copy(bp); this.swayL.rotation.copy(br);
  }

  // (0.90) A super move: both hands act it out (see ultanim.js), blended over the arms' own pose by `w`.
  _ult(A, w, player) {
    if (!A || w <= 0.001) { if (this.ultOn) this._ultEnd(); this._squash(1); this.arm.position.copy(this.gripPos); return; }
    if (!this.ultOn) { // the left hand comes in as an open palm (a utensil in it is put away for the moment)
      this.ultOn = true;
      this.savedL = { geo: this.armL.geometry, pos: this.armL.position.clone() };
      this.armL.geometry = this.palmGeo;
      this.armL.position.copy(this.handL.position).addScaledVector(this.palmNL, -0.012 * 1.3).addScaledVector(this.armUpL, 0.07 * 1.3);
      if (this.tool) this.tool.visible = false;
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
    this.arm.position.lerpVectors(this.gripPos, _v.copy(this.hand.position).addScaledVector(this.palmN, -(r + 0.012 * 1.3)).addScaledVector(this.armUp, 0.07 * 1.3), w);
    // left: the palm at L (from the left arm's own pose: out of view below, if it has no utensil)
    if (!this.tool) { this.bpL.set(0, -0.55, 0.1); this.brL.set(0, 0, 0); }
    this.swayL.position.copy(this.bpL); this.swayL.rotation.copy(this.brL);
    _q.setFromRotationMatrix(basisInto(_m, _n.copy(nL).applyQuaternion(_qx), _u.subVectors(SHOULDER_L, _L)).multiply(this.srcL));
    _v.subVectors(_L, this.rootL.position);
    this.swayL.position.lerp(_v, w);
    this.swayL.quaternion.slerp(_q, w);
    this._squash(mix(1, k, w));
    if (A.hitAt > 0 && A.t >= A.hitAt && !A.fpHit) { A.fpHit = true; this._smack(A, r, k, player); }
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
    const M = this.squashG.matrix, n = this.palmN, a = 1 / Math.sqrt(k), d = k - a;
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
  }
}

const _C = new THREE.Vector3(), _L = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _qx = new THREE.Quaternion(), _e = new THREE.Euler();
const _ax = new THREE.Vector3(), _up = new THREE.Vector3(), _fw = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4();
