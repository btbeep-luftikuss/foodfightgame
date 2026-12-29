// First-person viewmodel: your arm and the food you're holding, attached to the camera.
import * as THREE from 'three';
import { clamp, damp, lerp as mix } from './core.js';
import { makeFoodMesh, BAT_T } from './foods.js';
import { fpArmGeometry, FP_ARM_UP, FP_PALM_N, GRIP } from './human.js';
import { makeUtensilMesh, utensilHold } from './utensil-models.js';
import { fpPlace, ultWeight, ultSquash, ultLeft, newHands, ULT_BURST, SHOULDER_R, SHOULDER_L, basisInto, play, FP_THROW, FP_TOOL, throwStyle, toolUse } from './ultanim.js';
import { PALETTE } from './fx.js';
import { Pounce } from './pounce.js';

// (0.91) Fingers that move: the hand is one shape with two others blended into it (morph targets: the same
// hand with its fingers splayed wide open, and curled into a fist), so the fingers open and close smoothly.
function withFingers(g) {
  const open = fpArmGeometry(0.0, 0.02), fist = fpArmGeometry(1.3, 0.95), claw = fpArmGeometry(0.3, 0.3, 1); // (1.3.2: ... and one with its claws out)
  g.morphAttributes.position = [open.attributes.position, fist.attributes.position, claw.attributes.position];
  g.morphAttributes.normal = [open.attributes.normal, fist.attributes.normal, claw.attributes.normal];
  return g;
}
// -1 splayed open .. 0 the grip .. 1 a fist; claw: 0 .. 1 bared (1.3.2)
function setFingers(mesh, c, claw = 0) {
  const inf = mesh.morphTargetInfluences;
  if (!inf || inf.length < 2) return;
  inf[0] = Math.max(0, -c); inf[1] = Math.max(0, c); if (inf.length > 2) inf[2] = claw;
}
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const outCubic = (t) => 1 - (1 - t) ** 3;
const outBack = (t, s = 1.7) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
// The cucumber bat (time 0..1 through the swing): where the hands are, and which way it points (turns about x, y, z).
const BAT = [[0, 0.4, -0.32, -0.78, 0.5, 0.35, 0], [0.17, 0.34, -0.1, -0.6, 1.75, -0.55, -0.2], [0.33, 0.08, -0.2, -0.8, 0.2, 0.1, 0], [0.5, -0.3, -0.2, -0.72, 0.1, 1.45, 0], [0.7, -0.4, -0.12, -0.6, 0.55, 2.1, 0.1], [1, 0.38, -0.36, -0.8, 0.5, 0.35, 0]];
// The left hand in a two-handed throw: where the palm is, how far it's tipped (3), and its fingers (6).
const HEAVE_L = [[0, -0.1, -0.36, -0.8, 0, 0, 0, -0.4], [0.06, -0.1, -0.08, -1.0, -0.2, 0, 0, -0.8], [0.14, -0.13, -0.12, -1.2, -0.5, 0, 0, -1], [0.26, -0.2, -0.45, -1.0, -0.6, 0, 0, -0.8], [0.36, -0.3, -0.85, -0.8, 0, 0, 0, -0.4]];
// a soft round glow, for the impact's flash (made from numbers: no canvas)
let _glow = null;
function glowTexture() {
  if (_glow) return _glow;
  const N = 64, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.hypot(x - 31.5, y - 31.5) / 32, a = Math.max(0, 1 - r) ** 2, o = (y * N + x) * 4; d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = a * 255; }
  _glow = new THREE.DataTexture(d, N, N); _glow.magFilter = _glow.minFilter = THREE.LinearFilter; _glow.needsUpdate = true;
  return _glow;
}

export const HELD_SCALE = { cheese: 0.55, watermelon: 0.5, carrot: 0.75, banana: 0.8, grapes: 0.7, blueberry: 0.8, pineapple: 0.7, cucumber: 0.65 };
export const heldScale = (id) => (HELD_SCALE[id] || 0.9) * 0.42;
// (0.98) How each food sits in your hand: the way the palm faces (gripped from its side, with the thumb and the fingers
// showing round it, or from below), how curled the fingers are, and how the food is turned (it no longer turns by itself).
const SIDEWAYS = [-0.94, -0.12, 0.05], UNDER = [-0.8, 0.5, 0.05];
const HOW = {
  tomato: [SIDEWAYS, 0, [0.35, 0.5, 0.1]], ice: [SIDEWAYS, 0, [0.3, 0.5, 0.12]], jelly: [SIDEWAYS, 0, [0.25, 0.45, 0.08]], pineapple: [SIDEWAYS, 0, [0.2, 0.3, 0.12]],
  soda: [SIDEWAYS, 0.1, [0.12, 0.6, 0.1]], cookie: [SIDEWAYS, 0.1, [0.9, 0.2, 0.35]], blueberry: [SIDEWAYS, 0.05, [0.2, 0.3, 0]], grapes: [UNDER, 0.05, [0.1, 0.4, 0.1]],
  watermelon: [UNDER, -0.25, [0.1, 0.5, 0.12]], cheese: [UNDER, -0.25, [0.35, -0.5, 0.1]], banana: [SIDEWAYS, 0.4, [0.3, 0.5, 0.2]], peel: [UNDER, 0.1, [0.1, 0.4, 0]],
  carrot: [SIDEWAYS, 0.55, [0.14, 0.14, 0]], chili: [SIDEWAYS, 0.6, [0.18, 0.16, 0]], cucumber: [SIDEWAYS, 0.5, [0.5, 0.35, 0]],
};
const how = (id) => HOW[id] || [SIDEWAYS, 0, [0.2, 0.4, 0]];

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
    this.arm = new THREE.Mesh(withFingers(fpArmGeometry()), new THREE.MeshStandardMaterial()); // (0.98: it runs on far past the elbow: no cut end in view, however far you reach)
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
    // grip frame of fpArmGeometry: palm normal and the direction back up the arm (0.98: the palm's way is the food's: HOW)
    this.palmN = new THREE.Vector3(); this.armUp = FP_ARM_UP; this.fits = new Map();
    this.srcR = new THREE.Matrix4(); this.armFrame = basisInto(new THREE.Matrix4(), FP_PALM_N, FP_ARM_UP).transpose();
    this._grip(null);
    this.heldId = null; this.held = null;
    this.t = 0;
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
    this.palmNL = m(FP_PALM_N); this.armUpL = m(this.armUp);
    // the fist: wrist just below and behind the grip; where its hollow is and which way the knuckles run
    this.fistPos = this.handL.position.clone().addScaledVector(this.palmNL, -0.045).addScaledVector(this.armUpL, 0.095);
    const G = GRIP.fp, Zp = new THREE.Vector3().crossVectors(this.palmN, this.armUp);
    const q = this.palmN.clone().multiplyScalar(G.m).addScaledVector(this.armUp, -G.d).addScaledVector(Zp, G.f);
    this.fistHollow = this.fistPos.clone().add(q.multiply(new THREE.Vector3(-1.3, 1.3, 1.3)));
    this.fistAxis = Zp.clone().setX(-Zp.x).normalize(); // along the knuckles, out past the thumb
    this.armL.position.copy(this.fistPos);
    this.toolId = null; this.tool = null; this.toolIn = 0; this.borrowed = false; // (borrowed: the left hand is busy with something else, its utensil put away)
    this.bpL = new THREE.Vector3(); this.brL = new THREE.Euler();
    // (0.90) the arms' own frames (palm, arm), undone: a super move's hand turns from these to its own
    this.srcL = basisInto(new THREE.Matrix4(), this.palmNL, this.armUpL).transpose();
    this.D = newHands(); this.gone = 0; this.took = 9; this.count = 0; this.stillT = 0; this.tossAt = 5; this.winW = 0; this.shW = 0; this.jolt = 9; this.shHp = 0; this.fired = 9; this.shot = null; this.bit = 0;
    // (0.91) the everyday moves: a throw's follow-through, a new food tossed up and caught, the fingers, the
    // hands lagging behind a fast turn of the view and behind their own moves
    this.swapT = 9; this.rise = 0.5; this.fR = 0; this.fL = 0;
    this.lag = new THREE.Vector2(); this.lagL = new THREE.Vector2(); this.prevH = new THREE.Vector3(); this.prevHL = new THREE.Vector3();
    this.look = new THREE.Vector2(); this.prevYaw = null; this.prevPitch = 0;
    this.fxT = 9; this.dripT = 0; this.dripAcc = 0; this.dripCols = null;
    this.pounce = new Pounce(camera); this.clawed = false; // (1.3.2: Gone Rotten: your pounce)
    this.cn = new THREE.Vector3(); this.cr = new THREE.Vector3(); // (0.93: what both hands do together this frame)
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  }


  // (0.98) an upright phone sees less to the sides: the shield is smaller and lower there, or it hid half the screen
  _slim() { return Math.min(1, Math.max(0.66, 0.42 + 0.58 * this.camera.aspect)); }
  // How a food sits in the hand (worked out once for each): how far its surface is from its middle towards the palm, and
  // the mean half-size of its box (a hand clapping it meets it there).
  _fit(id) {
    let f = this.fits.get(id);
    if (f) return f;
    const [n, , rot] = how(id), o = makeFoodMesh(id), N = new THREE.Vector3(...n), v = new THREE.Vector3(), b = new THREE.Box3();
    N.addScaledVector(this.armUp, -N.dot(this.armUp)).normalize();
    o.scale.setScalar(heldScale(id)); o.rotation.set(...rot); o.updateMatrixWorld(true);
    // (only what the palm covers counts: a leaf or a stalk past the hand doesn't hold it off)
    let lo = 0;
    o.traverse((m) => {
      const pos = m.isMesh && m.geometry?.attributes?.position;
      if (!pos) return;
      for (let i = 0, step = Math.max(1, Math.floor(pos.count / 900)); i < pos.count; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); b.expandByPoint(v); const d = v.dot(N), off = v.lengthSq() - d * d; if (off < 0.0036) lo = Math.min(lo, d); }
    });
    const z = b.getSize(v);
    f = { n: N, reach: Math.max(0.014, -lo + 0.004), r: Math.min((z.x + z.y + z.z) / 6 * 0.9, 0.16), R: Math.max(z.x, z.y, z.z) / 2 };
    this.fits.set(id, f);
    return f;
  }
  // Put the palm to the food: wrist = food centre - palm normal * reach, back up the arm to the palm's middle.
  _grip(id) {
    const s = this.arm.scale.x, f = id ? this._fit(id) : null;
    this.palmN.copy(f ? f.n : FP_PALM_N); this.foodR = f ? f.r : 0.05; this.curl = id ? how(id)[1] : 0.3;
    this.srcR.copy(basisInto(_m, this.palmN, this.armUp)).transpose();
    this.arm.quaternion.setFromRotationMatrix(basisInto(_m, this.palmN, this.armUp).multiply(this.armFrame));
    this.arm.position.copy(this.hand.position).addScaledVector(this.palmN, -((f ? f.reach : 0.06) + 0.012 * s)).addScaledVector(this.armUp, 0.07 * s);
    this.gripPos = this.arm.position.clone();
  }
  _take(id) { // this food into the hand
    if (this.held) this.held.parent?.remove(this.held);
    this.held = id ? makeFoodMesh(id) : null;
    if (this.held) {
      this.held.scale.setScalar(heldScale(id)); this.bites = 1;
      this.held.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      this.squashG.add(this.held);
    }
    this._grip(id);
    this.heldId = id; this.gone = 0;
  }

  // (0.93) What both hands do together: lift and tip back as you jump, float up a touch as you fall, drop
  // with the knees on a landing and come back up, jolt when you're hit. Shaped curves (not smoothed). (0.98: more of it)
  _common(player) {
    const n = this.cn.set(0, 0, 0), r = this.cr.set(0, 0, 0);
    if (player.jumpT < 0.34) { const u = player.jumpT / 0.34, e = Math.sin(Math.min(1, u) * Math.PI); n.y += 0.075 * e - 0.05 * Math.exp(-u * 9); r.x -= 0.34 * e; r.z -= 0.08 * e; }
    if (player.flipT < 0.42) { const u = player.flipT / 0.42, e = Math.sin(u * Math.PI); n.y -= 0.1 * e; n.x -= 0.09 * e; n.z += 0.08 * e; r.x += 0.75 * e; r.z += 0.35 * e; } // (tucked in for the somersault)
    if (!player.onGround) { const f = clamp(-player.vel.y / 16, 0, 1), w = Math.sin(this.t * 17) * f * f; n.y += 0.045 * f + 0.006 * w; n.x += 0.035 * f; r.x -= 0.16 * f; r.z -= 0.2 * f + 0.03 * w; } // (out to the sides, to balance)
    if (player.landT < 0.46 && player.onGround) { const u = player.landT / 0.46, lk = player.landK * (Math.exp(-u * 4.2) * Math.sin(Math.min(1, u * 1.25) * Math.PI) * 1.75); n.y -= 0.12 * lk; n.z += 0.04 * lk; r.x += 0.42 * lk; r.z += 0.08 * lk; }
    if (player.hitT < 0.45) { const e = player.hitK * Math.exp(-player.hitT * 7) * Math.min(1, player.hitT / 0.03) * Math.cos(player.hitT * 19); n.y += 0.06 * e; n.x -= 0.05 * e * player.hitSide; n.z += 0.06 * e; r.x -= 0.32 * e; r.z += 0.26 * e * player.hitSide; }
    if (player.launchT < 1.2) { const e = Math.exp(-player.launchT * 1.6) * Math.min(1, player.launchT / 0.06); n.y += (0.05 + 0.03 * Math.sin(this.t * 21)) * e; r.z += 0.25 * Math.sin(this.t * 15) * e; } // (sent flying: waving about)
  }

  update(dt, player, visible) {
    this.dtNow = dt;
    const pn = this.pounce; pn.step(dt, player, visible); // (1.3.2)
    this.root.visible = visible;
    const A = player.ultA && player.ultA.t < player.ultA.dur ? player.ultA : null, uw = A ? ultWeight(A) : 0;
    this.took += dt;
    if (!visible) { this.rootL.visible = false; if (this.borrowed) this._giveBack(); this._fx(dt, player, 0); return; }
    this._common(player);
    this._zoom();
    if (player.rig && this.arm.material !== player.rig.material) this.arm.material = this.armL.material = player.rig.material; // your skin's colours
    this._left(dt, player);
    const slot = player.selected(), id = slot ? slot.id : null;
    // ---- a throw (0.98): each food has its own way (ultanim.js: FP_THROW); the hand comes back up with the next one
    if (player.thrT < this.fired) {
      const rapid = !!(player.game?.utensils?.rapid?.(player, player.thrId) || player.selectedFood()?.auto);
      this.shot = this.heldId || player.thrId ? { id: player.thrId || this.heldId, tr: FP_THROW[rapid ? 'quick' : throwStyle(player.thrId || this.heldId)] } : null;
      if (A && A.t > (A.hitAt > 0 ? A.hitAt + 0.15 : 0.2) && A.kind !== 'lift') A.t = Math.max(A.t, A.dur - 0.12); // (throwing again already: the super move's end gives way)
    }
    this.fired = player.thrT;
    const S = this.shot && player.thrT < this.shot.tr.end ? this.shot : null, st = player.thrT;
    const away = S && S.tr.away && st > S.tr.away[0] && st < S.tr.away[1];
    // ---- what's in the hand: the old food stays till it's thrown, or smashed in a super move
    const keep = (A && this.heldId && ultLeft(A) > 0 && (A.id === this.heldId || uw > 0.5)) || (S && st < (S.tr.away ? S.tr.away[1] - 0.02 : 0));
    if (id !== this.heldId && !keep) {
      const again = S || (A && uw > 0); // (up with the next one: no toss)
      this._take(id); this.swapT = again ? 9 : 0; this.rise = 0.5;
      this.count = slot ? slot.count : 0;
    } else if (id === this.heldId && slot) { // (0.98) more of the same picked up: a grab
      if (slot.count > this.count && !slot.inf) this.took = 0;
      this.count = slot.count;
    }
    this.t += dt; this.swapT += dt;
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const walking = player.onGround && speed > 0.5;
    // (0.93) the gait: the hands trace a figure of eight (down with each step, side to side once a stride) and
    // roll a little with it; still, they drift with your breathing. (0.98: sprinting, the arm really pumps)
    const gait = walking ? Math.min(1.5, speed / 6) : 0, ph = player.walkPhase, run = walking ? clamp01((speed - 6.2) / 2) : 0;
    const bob = -Math.abs(Math.sin(ph + 0.6)) * (0.02 + 0.012 * run) * gait + (walking ? 0 : Math.sin(this.t * 1.5) * 0.005);
    let x = Math.sin(ph) * (0.016 + 0.014 * run) * gait, y = bob - 0.02 * run, z = -Math.sin(ph) * 0.05 * run, rx = -0.04 + 0.12 * run + Math.sin(ph) * 0.16 * run, ry = 0, rz = -Math.sin(ph) * (0.04 + 0.03 * run) * gait, fing = this.held ? this.curl : 0.3;
    const an = _an.copy(this.cn), ar = _ar.copy(this.cr); // (the quick moves: shaped curves, not smoothed like the rest, or they'd lose their snap)
    let toss = 0, catchK = 1, spin = 0;
    if (A && ultLeft(A) <= 0) { const u = clamp01((A.t - A.dur + 0.24) / 0.24); an.y -= 0.36 * u; ar.x += 0.4 * u; this.wasUlt = true; } else if (this.wasUlt && !A) { this.wasUlt = false; this.riseT = 0; } // (0.98: the hand goes down after a super move, and comes up again with the next food)
    if (pn.off > 0 && pn.on) { if (!this.pounced) { this.pounced = true; this.riseT = 0; if (this.tool) this.toolIn = 0; } } else this.pounced = false; // (1.3.2: after a pounce what you held comes back up from below)
    this.riseT = (this.riseT ?? 9) + dt;
    if (this.riseT < 0.26 && this.swapT > 0.5) { const u = 1 - outBack(clamp01(this.riseT / 0.26), 1.5); an.y -= 0.36 * u; ar.x += 0.4 * u; }
    if (player.charging && this.held) { // wind up, each food its own way; a tremble once it's fully charged
      const c = clamp(player.chargeT / Math.max(0.2, player.selectedFood()?.charge || 1), 0, 1), W = FP_THROW[throwStyle(id)].wind, tr = c > 0.9 ? 0.0035 * Math.sin(this.t * 70) : 0, e = c * (2 - c);
      x += W[0] * e + tr; y += W[1] * e + tr; z += W[2] * e; rx += W[3] * e; ry += W[4] * e; rz += W[5] * e; fing += 0.25 * e;
    }
    if (S) { play(S.tr.r, st, _p); an.x += _p[0]; an.y += _p[1]; an.z += _p[2]; ar.x += _p[3]; ar.y += _p[4]; ar.z += _p[5]; fing += _p[6]; if (S.tr.squeeze) catchK *= 1 - S.tr.squeeze * Math.exp(-st * 9); }
    if (this.swapT < 0.5) { // up from below with a little overshoot; then the food tossed off the palm and caught
      const u = this.swapT / 0.5;
      an.y -= 0.34 * (1 - outBack(clamp01(u / 0.4), 1.6)); ar.x += 0.5 * (1 - outCubic(clamp01(u / 0.4)));
      if (u > 0.4 && u < 0.78) { const v = (u - 0.4) / 0.38; toss = 0.075 * Math.sin(v * Math.PI); spin = v; fing = -0.55; ar.x -= 0.12 * Math.sin(v * Math.PI); }
      else if (u >= 0.78) { const v = (u - 0.78) / 0.22; catchK *= 1 - 0.22 * Math.exp(-v * 4) * Math.cos(v * 9); fing += 0.3 * (1 - v); an.y -= 0.025 * Math.sin(v * Math.PI); } // (it lands: squash, a dip)
    } else if (this.took < 0.3 && this.held) { // (0.98) a grab: the hand dips for it and closes
      const u = this.took / 0.3, e = Math.sin(Math.min(1, u) * Math.PI); an.y -= 0.07 * e; an.z -= 0.04 * e; ar.x += 0.2 * e; fing += u < 0.35 ? -0.8 : 0.35 * (1 - u); catchK *= 1 + 0.12 * Math.sin(u * 9) * (1 - u);
    }
    // (0.98) standing still for a while: the food tossed up and caught; now and then a look at it
    this.stillT = !walking && player.onGround && !player.charging && !S && !A && !player.eat && !player.shieldUp && this.swapT > 1 && Math.abs(this.look.x) < 0.01 ? this.stillT + dt : 0;
    if (this.stillT > 2.5 && this.held) {
      const u = this.stillT - 2.5 - this.tossAt * 0.5, big = this.heldId === 'watermelon' || this.heldId === 'cheese';
      if (u > 0 && u < 0.62 && !big) { const v = u / 0.62; if (v < 0.18) { an.y -= 0.04 * Math.sin((v / 0.18) * Math.PI / 2); } else if (v < 0.8) { const w = (v - 0.18) / 0.62; toss = 0.55 * w * (1 - w); spin = w; an.y -= 0.04 * (1 - w) * (1 - w); fing = -0.6; } else { const w = (v - 0.8) / 0.2; an.y -= 0.045 * Math.sin(w * Math.PI); catchK *= 1 - 0.18 * (1 - w); fing += 0.25 * (1 - w); } }
      else if (u > 2.4 && u < 4.2) { const e = Math.sin(((u - 2.4) / 1.8) * Math.PI); x -= 0.1 * e; y += 0.05 * e; ry += 0.55 * e; rz += 0.35 * e; } // (turned in the hand, looked at)
      else if (u > 5) { this.stillT = 2.5; this.tossAt = 2 + Math.random() * 5; }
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
    if (player.eat) { // (0.98) three bites: up to the mouth, a bite out of it, and a chew
      const E = player.eat, k = clamp((player.game.time - E.t0) / Math.max(0.1, E.end - E.t0), 0, 0.999), n = Math.floor(k * 3), v = k * 3 - n;
      const up = v < 0.36 ? outCubic(v / 0.36) : v < 0.5 ? 1 : 1 - (v - 0.5) / 0.5 * 0.45, chew = v > 0.46 ? Math.sin((v - 0.46) * 28) * (1 - v) : 0;
      x -= 0.3 * up; y += 0.02 + 0.09 * up + 0.014 * chew; z += 0.34 * up; rx += 0.5 * up + 0.12 * chew; rz += 0.3 * up;
      bites = 1 - 0.27 * (n + (v > 0.42 ? 1 : 0));
      if (v > 0.42 && this.bit !== n + 1) { this.bit = n + 1; this._crumbs(player, id); an.z += 0.03; }
    } else this.bit = 0;
    if (player.dashT > 0 && !pn.on) { rz -= 0.45; z += 0.16; y -= 0.1; x += 0.03; rx += 0.45; } // (0.87: the arm pumps back and down with the burst)
    const bp = this.bp, br = this.br, q = player.eat || S ? 20 : 16;
    bp.set(damp(bp.x, x, q, dt), damp(bp.y, y, q, dt), damp(bp.z, z, q, dt));
    br.set(damp(br.x, rx, q, dt), damp(br.y, ry, 12, dt), damp(br.z, rz, player.eat ? 16 : 10, dt));
    this.sway.position.copy(bp).add(an); this.sway.rotation.set(br.x + ar.x, br.y + ar.y, br.z + ar.z);
    if (S) { // (the forearm keeps running back to your shoulder, wherever the hand goes; the rest is the wrist)
      const e = clamp01(st / 0.05) * clamp01((S.tr.end - st) / 0.14) * 0.8;
      _u.copy(this.armUp).applyQuaternion(this.sway.quaternion); _v.set(0.86, -0.97, 0.02).sub(this.root.position).sub(this.sway.position).normalize();
      this.sway.quaternion.premultiply(_q.identity().slerp(_qx.setFromUnitVectors(_u, _v), e));
    }
    this.fR = S || this.swapT < 0.5 ? fing : damp(this.fR, fing, 22, dt);
    this.catchK = catchK;
    // ---- moves of both hands: a super move, the bat, the shield, a two-handed throw, a win
    const g = player.game;
    this.shW = damp(this.shW, player.shieldUp && this.heldId === 'cheese' ? 1 : 0, 16, dt); if (this.shW < 0.004) this.shW = 0;
    this.winW = damp(this.winW, player.winT >= 0 ? 1 : 0, 9, dt); if (this.winW < 0.004) this.winW = 0;
    const heave = S && S.tr.two ? 1 - clamp01((st - S.tr.two) / 0.1) : 0;
    let w = 0, how2 = null;
    if (pn.w > 0.001) { w = pn.w; how2 = 'pounce'; } else if (uw > 0.001) { w = uw; how2 = 'ult'; } else if (player.batT > 0) { const k = 1 - player.batT / BAT_T; w = clamp01(k / 0.08) * clamp01((1 - k) / 0.2); how2 = 'bat'; } else if (this.shW > 0) { w = this.shW; how2 = 'shield'; } else if (heave > 0) { w = heave; how2 = 'heave'; } else if (this.winW > 0) { w = this.winW; how2 = 'win'; } else if (pn.stalk > 0 && !this.tool) { w = pn.stalk; how2 = 'prowl'; }
    if (how2) this._two(how2, w, A, player, dt); else { if (this.borrowed) this._giveBack(); this._squash(catchK); this.arm.position.copy(this.gripPos); setFingers(this.arm, this.fR); }
    this.rootL.visible = (!!this.tool && this.toolIn > 0.02 && !this.borrowed) || (this.borrowed && w > 0.01);
    this._lag();
    if (A && A.hitAt > 0 && A.t >= A.hitAt && !A.fpHit) { A.fpHit = true; this._smack(A, this.foodR, ultSquash(A), player); }
    if (pn.hit) { // (1.3.2) your claws shut on someone: a flash and a ring of air between them
      pn.hit = false; this._fxInit(); this.fxT = 0; this.fxKind = 'clap'; this.flash.material.color.set('#e6ff9a'); this.ring.material.color.set('#e6ff9a');
      _w.copy(this.D.C).add(this.D.L).multiplyScalar(0.5); this.flash.position.copy(_w); this.ring.position.copy(_w); this.ring.rotation.set(0, 0, 0);
    }
    this._fx(dt, player, A && A.kind === 'clap' ? A : null);
    if (this.held) {
      const left = A && A.id === this.heldId ? ultLeft(A) : 1, sz = heldScale(this.heldId) * bites * (how2 === 'shield' ? mix(1, 2.1 * this._slim(), w) : 1) * Math.max(0.001, left > 0 ? 0.4 + 0.6 * left : 0);
      if (sz !== this.held.scale.x) this.held.scale.setScalar(sz);
      this.held.visible = !away && left > 0 && !(how2 === 'pounce' && w > 0.3); // (1.3.2: a pounce: out of your claws)
      const rot = how(this.heldId)[2];
      this.held.rotation.set(rot[0] + spin * 6.283, rot[1], rot[2]);
      if (this.face) this.held.quaternion.slerp(_q.copy(this.sway.quaternion).invert().multiply(this.face), this.faceW); // (a super move, the shield: turned a certain way to you, whatever the hand does)
      this.held.position.set(0, toss, 0); if (toss) this.held.position.applyQuaternion(_q.copy(this.sway.quaternion).invert());
      if (bites < 1) this.held.position.addScaledVector(this.palmN, -this._fit(this.heldId).reach * (1 - bites)); // (what's left of it stays in your fingers)
    }
  }
  // (0.98) Aiming zooms the lens in: the hands come in with it, so they look just the same (your hand used to slide out of
  // view as a carrot charged); and on a tall narrow screen they sit nearer the middle.
  _zoom() {
    const c = this.camera, k = Math.min(1, Math.tan(c.fov * 0.00872665) / 0.72), n = Math.min(1, Math.max(0.5, c.aspect / 1.15));
    this.k = k;
    this.root.position.set(0.46 * k * n, -0.35 * k, -0.92); this.root.scale.set(k, k, 1);
    this.rootL.position.set(-0.5 * k * n, -0.44 * k, -0.92); this.rootL.scale.set(k, k, 1);
  }
  _crumbs(player, id) {
    const fx = player.game?.fx, B = ULT_BURST[id], cols = B ? B[1] : PALETTE[id] || PALETTE.crumb;
    if (!fx || !cols) return;
    this.hand.getWorldPosition(_w); _fw.setFromMatrixColumn(this.camera.matrixWorld, 2).negate();
    for (let i = 0; i < fx.n(7); i++) fx.blobs.spawn(_w.x + (Math.random() - 0.5) * 0.08, _w.y + 0.03, _w.z + (Math.random() - 0.5) * 0.08, _fw.x * 0.5 + (Math.random() - 0.5) * 1.1, 0.4 + Math.random() * 0.7, _fw.z * 0.5 + (Math.random() - 0.5) * 1.1, 0.5, 0.008 + Math.random() * 0.01, cols[(Math.random() * cols.length) | 0], 1.2, 0.8);
  }

  // Put the utensil in the left hand: a handle through the hollow of the fist (along the knuckles,
  // the business end out past the thumb, its face toward you), or a gadget resting on the open palm.
  _holdTool(id) {
    const t = this.tool;
    t.scale.setScalar(0.5); this.toolS = 0.5;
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
    if (this.borrowed) { t.visible = false; this.armL.geometry = this.palmGeo; } // (picked up mid-move: away until it's done)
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
    if (!this.tool) { this.toolIn = 0; this.swayL.position.set(0, -0.55, 0.1); this.swayL.rotation.set(0, 0, 0); return; }
    // (0.98) used: a chop, a swing across, a pump or a punch, whichever suits the utensil; while you charge it stirs or
    // trembles; a Legendary's stream shakes the whole arm
    const speed = Math.hypot(player.vel.x, player.vel.z), use = toolUse(id), T = FP_TOOL[use];
    const gait = player.onGround && speed > 0.5 ? Math.min(1.5, speed / 6) : 0, ph = player.walkPhase, run = gait ? clamp01((speed - 6.2) / 2) : 0;
    const bob = -Math.abs(Math.sin(ph + 0.6 + Math.PI)) * (0.02 + 0.012 * run) * gait + (gait ? 0 : Math.sin(this.t * 1.5 + 1) * 0.005);
    let x = Math.sin(ph) * (0.016 + 0.014 * run) * gait, y = bob - (1 - this.toolIn) * 0.45, z = Math.sin(ph) * 0.05 * run, rx = 0.1 * run, rz = (player.dashT > 0 ? 0.35 : 0) - Math.sin(ph) * (0.035 + 0.03 * run) * gait;
    if (player.charging) { const c = clamp(player.chargeT / Math.max(0.3, player.chargeLen || 1), 0, 1), a = this.t * (use === 'swing' ? 13 : 55), k = use === 'swing' ? 0.022 : 0.003 + 0.003 * c; y -= 0.02; x += k * Math.cos(a) * c; y += k * Math.sin(a) * c; if (use === 'swing') rz += 0.12 * Math.cos(a) * c; }
    const bp = this.bpL, br = this.brL;
    bp.set(damp(bp.x, x, 16, dt), damp(bp.y, y, 16, dt), damp(bp.z, z + (player.dashT > 0 ? 0.1 : 0), 16, dt));
    br.x = damp(br.x, rx, 16, dt);
    br.z = damp(br.z, rz, 10, dt);
    const cn = this.cn, cr = this.cr; // (0.93: the jump, landing and flinch, with the right hand)
    this.swayL.position.set(bp.x - cn.x, bp.y + cn.y, bp.z + cn.z); this.swayL.rotation.set(br.x + cr.x, br.y, br.z - cr.z);
    let sq = 1;
    if (player.useT < T.end) { play(T.l, player.useT, _p); this.swayL.position.x += _p[0]; this.swayL.position.y += _p[1]; this.swayL.position.z += _p[2]; this.swayL.rotation.x += _p[3]; this.swayL.rotation.y += _p[4]; this.swayL.rotation.z += _p[5]; if (T.squash) sq = 1 - T.squash * Math.exp(-player.useT * 9) * Math.cos(player.useT * 32); }
    if (player.streamOn) { const a = this.t; this.swayL.position.x += 0.006 * Math.sin(a * 83); this.swayL.position.y += 0.006 * Math.sin(a * 97); this.swayL.position.z += 0.03 + 0.008 * Math.sin(a * 71); this.swayL.rotation.x += 0.02 * Math.sin(a * 89); }
    if (this.toolS) this.tool.scale.set(this.toolS / Math.sqrt(sq), this.toolS * sq, this.toolS / Math.sqrt(sq));
  }

  // (0.90) A move of both hands: where they go (into D), blended over the arms' own pose by `w`. The left hand comes in as
  // an open palm; a utensil in it is put away for the moment.
  _two(kind, w, A, player, dt) {
    const D = this.D; D.cR = D.cL = 0; let k = 1, r = this.foodR, face = null, chase = false;
    if (kind === 'ult') {
      k = ultSquash(A); fpPlace(A, r, k, D);
      if (A.kind === 'lift') face = _face.setFromEuler(_e.set(1.45 - D.tw * 1.6, 0, 0.12 + D.roll)); // (upright, tip to the ceiling)
      else if (A.id === 'chili') face = _face.setFromEuler(_e.set(0.35 + D.tw, -0.12, 0));
      else if (A.kind === 'shake') face = _face.setFromEuler(_e.set(0.1 + D.tw, 0.5, D.roll));
    } else if (kind === 'shield') { D.keep = 0.45; // (0.98) the wheel held up in both palms, its face to you; it jolts when it's hit, and sinks and trembles as it wears out
      const hp = player.shieldHp ?? 100; if (hp < this.shHp - 0.5) this.jolt = 0; this.shHp = hp; this.jolt += dt;
      const j = Math.exp(-this.jolt * 8) * Math.cos(this.jolt * 34), worn = 1 - clamp01(hp / 60); const sl = this._slim(); r = this._fit('cheese').R * 2.02 * sl;
      D.C.set(0.02 + 0.004 * worn * Math.sin(this.t * 40) + this.bp.x * 0.6, -0.4 - (1 - sl) * 0.42 + this.bp.y + this.cn.y - 0.03 * worn, -0.86 + 0.1 * j + this.cn.z); D.nR.set(-1, 0.2, -0.12); D.nL.set(1, 0.2, -0.12); D.fr = D.fl = 0; D.tw = 0.14 * j + this.cr.x * 0.5; D.roll = this.look.x + 0.05 * j;
      D.side = 0; D.L.copy(D.C); D.L.x -= r + 0.012;
      face = _face.setFromEuler(_e.set(Math.PI / 2 - 0.12 + D.tw, 0, 0.3)); face.premultiply(_qx.setFromEuler(_e.set(0, 0, D.roll)));
    } else if (kind === 'bat') { D.keep = 0.8; // both fists on the cucumber, wound up over the right shoulder, swung level through the front, and round
      play(BAT, 1 - player.batT / BAT_T, _p); D.C.set(_p[0], _p[1], _p[2]); D.nR.set(-0.8, 0.4, -0.3); D.nL.set(0.8, 0.4, -0.3); D.fr = D.fl = 0.75; D.tw = 0; D.roll = 0; D.side = 0;
      face = _face.setFromEuler(_e.set(_p[3], _p[4], _p[5], 'YXZ')); D.L.set(0, -0.02, 0.13).applyQuaternion(face).add(D.C); D.L.x -= 0.03;
    } else if (kind === 'heave') { D.keep = 0.85; // a big one: the left hand pushes along with the right, on its other side
      play(HEAVE_L, player.thrT, _p); D.L.set(_p[0], _p[1], _p[2]); D.nL.set(0.8, 0.45, -0.4); D.fl = _p[6]; D.tw = _p[3]; D.roll = 0; chase = true;
    } else if (kind === 'pounce') { this.pounce.hands(D); r = 0; // (1.3.2) both hands, claws out (pounce.js)
    } else if (kind === 'prowl') { this.pounce.prowl(D, this.bp.y * 0.6 + this.cn.y); chase = true;
    } else { D.keep = 0.8; // (0.98) you've won: fists pumping
      const t = this.t * 7.2, a = Math.abs(Math.sin(t)); D.nR.set(-0.4, 0.1, 1); D.nL.set(0.4, 0.1, 1); D.C.set(0.27, -0.3 + 0.16 * a, -0.62); D.L.set(-0.3, -0.36 + 0.16 * Math.abs(Math.sin(t + 0.5)), -0.62); D.fr = D.fl = 1; D.tw = -0.35 * a; D.roll = 0; D.side = 0;
    }
    if (!this.borrowed) {
      this.borrowed = true;
      this.savedL = { geo: this.armL.geometry, pos: this.armL.position.clone() };
      this.armL.geometry = this.palmGeo; this.armL.updateMorphTargets();
      this.armL.position.copy(this.handL.position).addScaledVector(this.palmNL, -0.012 * 1.3).addScaledVector(this.armUpL, 0.07 * 1.3);
      if (this.tool) this.tool.visible = false;
      this.prevHL.set(1e9, 0, 0); // (no lag from where it was)
    }
    const K = this.k; // (zoomed in: see _zoom)
    _e.set(D.tw, 0, D.roll, 'XYZ'); _qx.setFromEuler(_e);
    if (!chase) {
      // right: the palm turned the move's way, the arm back to the shoulder; placed so the food's centre is at C
      _q.setFromRotationMatrix(basisInto(_m, _n.copy(D.nR).applyQuaternion(_qx), _u.subVectors(SHOULDER_R, D.C), D.keep).multiply(this.srcR));
      _w.copy(this.hand.position).applyQuaternion(_q);
      _v.copy(D.C); _v.x *= K; _v.y *= K; _v.sub(this.root.position); _v.x /= K; _v.y /= K; _v.sub(_w);
      this.sway.position.lerp(_v, w);
      this.sway.quaternion.slerp(_q, w);
      // and the palm closes in on the food (it's held loosely from below the rest of the time)
      _v.copy(this.hand.position).addScaledVector(this.palmN, -(r * Math.min(1, k) + 0.012 * 1.3)).addScaledVector(this.armUp, 0.07 * 1.3);
      if (D.side) _v.add(_n.set(D.side, 0, 0).applyQuaternion(_q.invert()));
      this.arm.position.lerpVectors(this.gripPos, _v, w); // (pressing in as it squashes)
      this._squash(mix(1, k, w) * this.catchK);
      setFingers(this.arm, mix(this.fR, D.fr, w), D.cR * w);
    } else { this._squash(this.catchK); this.arm.position.copy(this.gripPos); setFingers(this.arm, this.fR); }
    // left: the palm at L (from the left arm's own pose: out of view below, if it has no utensil)
    if (!this.tool) { this.bpL.set(0, -0.55, 0.1); this.brL.set(0, 0, 0); this.swayL.position.copy(this.bpL); this.swayL.rotation.copy(this.brL); }
    _q.setFromRotationMatrix(basisInto(_m, _n.copy(D.nL).applyQuaternion(_qx), _u.subVectors(SHOULDER_L, D.L), D.keep).multiply(this.srcL));
    _v.copy(D.L); _v.x *= K; _v.y *= K; _v.sub(this.rootL.position); _v.x /= K; _v.y /= K;
    this.swayL.position.lerp(_v, w);
    this.swayL.quaternion.slerp(_q, w);
    setFingers(this.armL, D.fl, D.cL);
    this.face = face; this.faceW = w;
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
  _giveBack() {
    this.borrowed = false; this.face = null;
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
    const C = this.D.C, at = _w.copy(C);
    if (kind === 'clap') at.x -= r * k; else if (kind === 'thrust') at.z -= r; else if (kind === 'slam') at.y -= r;
    cam.localToWorld(at);
    const ax = _ax.setFromMatrixColumn(cam.matrixWorld, 0), up = _up.setFromMatrixColumn(cam.matrixWorld, 1), fw = _fw.setFromMatrixColumn(cam.matrixWorld, 2).negate();
    const n = fx.n(kind === 'clap' ? 64 : kind === 'slam' ? 46 : 28), a0 = Math.random() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.28 + (Math.random() - 0.5) * 0.4, sp = 1.8 + Math.random() * (i % 3 ? 2.4 : 4.2); // (0.98: more of it, some right up and across your view)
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
    const c = cols[0], lit = _col.copy(c).lerp(_white, 0.35); // (0.98: its own colour more than white)
    this.flash.material.color.copy(lit); this.ring.material.color.copy(lit);
    _w.copy(C); if (kind === 'clap') _w.x -= r * k; else if (kind === 'thrust') _w.z -= r * 1.1; else if (kind === 'slam') _w.y -= r * 0.9;
    this.flash.position.copy(_w); this.ring.position.copy(_w);
    this.ring.rotation.set(kind === 'slam' ? -Math.PI / 2.6 : 0, 0, 0); // (facing you; a slam's lying down, toward you)
    g.camfx?.ultKick?.(kind);
    fx.star?.(at, c, kind === 'slam' ? 0.75 : 0.55); // (0.93: a cartoon's spiky flash)
    if (kind === 'clap') this._strings(cols);
    if (kind === 'clap' || kind === 'thrust' || kind === 'slam') { this.dripT = kind === 'clap' ? 0.75 : 0.4; this.dripCols = cols; }
    const lv = g.camfx ? g.camfx.level : 1;
    if (lv > 0 && (kind === 'clap' || kind === 'slam')) this._lens(cols, Math.round((kind === 'clap' ? 6 : 3) * Math.min(1, lv)));
  }
  _fxInit() {
    if (this.flash) return;
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false }));
    for (const o of [this.flash, this.ring]) { o.visible = false; o.renderOrder = 999; o.frustumCulled = false; this.camera.add(o); }
  }
  // (0.98) What's left of the smashed food: strings of pulp between your palms as the hands spring apart. They stretch,
  // sag and thin, and snap in the middle one after another, the ends pulled back to the hands.
  _strings(cols) {
    if (!this.pulp) {
      const N = 6, R = 11, S = 6, idx = [];
      for (let k = 0; k < N; k++) for (let i = 0; i < R - 1; i++) for (let j = 0; j < S; j++) { const a = (k * R + i) * S, b = a + S, q = (j + 1) % S; idx.push(a + j, b + j, a + q, a + q, b + j, b + q); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * R * S * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * R * S * 3), 3)); g.setIndex(idx);
      this.pulp = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.22, side: THREE.DoubleSide })); this.pulp.frustumCulled = false; this.camera.add(this.pulp);
      this.strand = Array.from({ length: N }, () => ({}));
    }
    this.pulp.material.color.copy(cols[0]); this.pulp.material.emissive.copy(cols[0]).multiplyScalar(0.12);
    this.strand.forEach((s, k) => { s.y = (k / 5 - 0.5) * 0.11 + (Math.random() - 0.5) * 0.02; s.z = (Math.random() - 0.5) * 0.07; s.y2 = s.y + (Math.random() - 0.5) * 0.04; s.r = 0.012 + Math.random() * 0.012; s.snap = 0.26 + Math.random() * 0.26; s.sag = 0.25 + Math.random() * 0.4; s.at = undefined; });
  }
  _stringsAt(A) {
    const m = this.pulp; if (!m) return;
    const t = A ? A.t - A.hitAt - A.stop : -1, L = this.D.L, C = this.D.C, gap = C.x - L.x;
    m.visible = !!A && A.fpHit && t > 0.2 && t < 0.62 && gap > 0.03;
    if (!m.visible) return;
    const P = m.geometry.attributes.position, Q = m.geometry.attributes.normal, R = 11, S = 6, age = t - 0.23, cr = Math.cos(this.D.roll), sr = Math.sin(this.D.roll); let v = 0;
    for (const s of this.strand) {
      const broke = gap > s.snap ? (s.at ??= t, (t - s.at) / 0.12) : 0, thin = Math.min(1, 0.09 / Math.max(0.09, gap)) * Math.max(0, 1 - Math.max(0, age - 0.2) * 5);
      for (let i = 0; i < R; i++) {
        let u = i / (R - 1); const e = Math.abs(2 * u - 1); // (1 at the hands .. 0 in the middle)
        if (broke > 0) u = u < 0.5 ? u * Math.max(0.05, 1 - broke) : 1 - (1 - u) * Math.max(0.05, 1 - broke); // (snapped: each half back to its hand)
        const y0 = s.y * (1 - u) + s.y2 * u, sg = -4 * u * (1 - u) * s.sag * (gap * 0.35 + age * 0.5), r = s.r * (0.22 + 0.9 * e * e + 0.25 * Math.max(0, 1 - Math.abs(u - 0.5) * 6)) * (broke > 0 && i > 3 && i < 7 ? 0.05 : 1) * (0.35 + 0.65 * thin) * (thin > 0 ? 1 : 0);
        const x = L.x + gap * u, y = (L.y * (1 - u) + C.y * u) + y0 * cr + sg, z = (L.z * (1 - u) + C.z * u) + s.z;
        for (let j = 0; j < S; j++, v++) { const a = (j / S) * 6.283, c = Math.cos(a), q = Math.sin(a); P.setXYZ(v, x - r * c * sr, y + r * c, z + r * q); Q.setXYZ(v, 0, c, q); }
      }
    }
    P.needsUpdate = Q.needsUpdate = true;
  }
  // the flash and ring growing and fading; drops falling off your hands
  _fx(dt, player, A) {
    this._stringsAt(A);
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

const _p = [], _face = new THREE.Quaternion();
const _an = new THREE.Vector3(), _ar = new THREE.Vector3(), _ql = new THREE.Quaternion(), _el = new THREE.Euler(), _col = new THREE.Color(), _white = new THREE.Color(1, 1, 1);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _qx = new THREE.Quaternion(), _e = new THREE.Euler();
const _ax = new THREE.Vector3(), _up = new THREE.Vector3(), _fw = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4();
