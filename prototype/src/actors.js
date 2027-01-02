// Tiny Titans: shared by the player and bots. Movement kit, statuses and inventory follow
// GDD sections 4-5 (hard-CC diminishing returns, 50% slow cap, Wet cleansing, Glaze shield).
import * as THREE from 'three';
import {
  G, FLOOR_Y, STEP, clamp, rand, damp, angleLerp, forwardOf, rightOf,
  groundHeight, resolveHorizontal, ceilingAbove,
} from './core.js';
import { FOODS, makeFoodMesh, BAT_T, stackMax } from './foods.js';
import { dress } from './skins.js';
import { Utensils } from './utensils.js';
import { makeUtensilMesh, utensilHold } from './utensil-models.js';
import { HumanRig, SHOE_COLORS, pick } from './human.js';
import { clothSize } from './cloth.js';
import { newUltAnim, ultWeight, ultSquash, ultLeft, ultHold, throwStyle, toolUse, ULT_BURST, STRIKE, LIFT_THROW } from './ultanim.js';
import { STYLE } from './splatart.js';

const JUMP_V = Math.sqrt(2 * G * 5);   // 5 m jump: clears a sugar-cube step
const JUMP2_V = Math.sqrt(2 * G * 4.5); // double jump adds another 4.5 m (about 9.5 m in all)
const DASH_SPEED = 24, DASH_TIME = 0.2, DASH_COOLDOWN = 0.45;
// Stamina: jumping and dashing cost it; it refills after a short pause.
export const STAMINA_MAX = 100;
const COST_JUMP = 18, COST_DOUBLE = 24, COST_DASH = 30, REGEN = 30, REGEN_DELAY = 0.6;
export const MAX_HP = 200;
const RADIUS = 0.45, HEIGHT = 1.95;
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3();
const _dd = new THREE.Vector3(), _dc = new THREE.Vector3(), _pc = new THREE.Vector3();
const _UP = new THREE.Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2), _hq = new THREE.Quaternion(), _hr = new THREE.Quaternion(), _hm = new THREE.Vector3(), _hn = new THREE.Vector3(), sstep01 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const PAD_EASE = 0.15; // (0.88) seconds to ease a launch from the pad's rim onto its arc from the middle
const SQUASH_T = 0.16; // (0.95) seconds a solid hit squashes them for
const _poseSph = new THREE.Sphere(), _us = new THREE.Vector3();
const _bsd = new THREE.Vector3(), _bsp = new THREE.Vector3(), _bsv = new THREE.Vector3();
let _bsc = null;
// (0.92) which splat each food leaves on a Titan
const BODY_STAIN = { tomato: 'tomato', banana: 'banana', carrot: 'carrot', soda: 'soda', cheese: 'cheese', blueberry: 'berry', berry: 'berry', grapes: 'grape', grape: 'grape', chili: 'chili', watermelon: 'melon', melon: 'melon', cucumber: 'cucumber', cuke: 'cucumber', jelly: 'jelly', cookie: 'banana', pineapple: 'banana', juiceball: 'grape', ice: null };

function glintTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,230,1)'); g.addColorStop(0.25, 'rgba(255,190,80,0.8)'); g.addColorStop(1, 'rgba(255,140,20,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = 'rgba(255,255,240,0.9)';
  x.fillRect(0, 31, 64, 2); x.fillRect(31, 0, 2, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let GLINT_TEX = null;

// A standing Titan wearing a skin, for the Locker (thumbnails and the turntable).
const SHOWCASE = { shoes: SHOE_COLORS[0], baseColor: '#ff9a1f' };
export function titanPreview(skinId, who = SHOWCASE, cloth = 0.5) { // cloth: how finely the clothes are painted (1: up close)
  const rig = new HumanRig({ lod: false });
  clothSize.k = cloth; try { dress(rig, skinId, who); } finally { clothSize.k = 0.5; }
  rig.pose({ t: 0, onGround: true, snap: true }, 1 / 60);
  return rig;
}

export class Actor {
  constructor(game, { id, name, color, isBot }) {
    this.game = game;
    this.id = id; this.name = name; this.color = color; this.isBot = isBot;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.aimDir = new THREE.Vector3(0, 0, -1); this.aimPoint = new THREE.Vector3();
    this.extVel = new THREE.Vector3(); // pushed along by the world (an Ice Storm's pull), applied once per step
    this._buildMesh();
    this.reset();
  }

  reset() {
    this.rig?.clearSplats?.(); this.bodySplatAt = 0; // (0.92: a fresh Titan, clean)
    this.alive = true; this.maxHp = MAX_HP; this.hp = MAX_HP; this.glaze = 0; this.kills = 0; this.topChef = false; this.rotten = false; this.rotKind = 0;
    if (this.carryMesh) { this.root.remove(this.carryMesh); this.carryMesh = null; } // (1.4.2: a small pot stayed on their back in the next match)
    this.carry = null; this.respawnAt = 0; this.ladleT = 0; this.waiting = false; this.inTurret = null; this.netTurret = false;
    this.airJumps = 0; this.airDashes = 0; this.dashT = 0; this.wasDash = false; this.noiseAt = -99; this.fpCam = null; // (0.88: wasDash: no skid on a respawn)
    this.stamina = STAMINA_MAX; this.staminaUsedAt = -99; this.staminaFlash = 0;
    this.vel.set(0, 0, 0); this.yaw = 0; this.onGround = false; this.gliding = false;
    this.inv = [null, null, null, null, null]; this.sel = 0;
    this.sticky = []; this.surfaceSlow = 0; this.surfaceSlowUntil = 0;
    this.frozenUntil = 0; this.trippedUntil = 0; this.rootedUntil = 0; this.lastDodgeAt = -99; this.botTarget = null; this.wetUntil = 0; this.burnUntil = 0; this.juicedUntil = 0;
    this.knockUntil = 0; this.stunUntil = 0; this.ccLog = [];
    this.dodgeReadyAt = 0; this.recoverUntil = 0; this.swapLockUntil = 0;
    this.charging = false; this.chargeT = 0; this.primaryPrev = false;
    this.eat = null; this.shieldUp = false; this.shieldHp = 0;
    this.lastHitBy = null; this.lastHitFood = null; this.lastHitAt = -99;
    this.envAcc = 0; this.burnAcc = 0; this.tideAcc = 0; this.nextDrip = 0; this.honeySfxAt = 0;
    this.fallTop = 0; this.armT = 0; this.squash = 0; this.walkPhase = 0; this.hitFlash = 0;
    this.landT = 9; this.landK = 0; this.hitT = 9; this.hitK = 0; this.hitSide = 0; this.hitFront = 1; this.jumpT = 9; this.koT = 0; // (0.93: landings, flinches, jumps, the KO tumble)
    // (0.98) more clocks for the poses (s since): a throw and of what, the utensil used, a double jump, a slip, a Pan slam, sent flying, won (-1: no)
    this.thrT = 9; this.thrId = null; this.lastArm = 0; this.useT = 9; this.flipT = 9; this.slipT = 9; this.panUntil = -99; this.launchT = 9; this.winT = -1; this.blast = false; this.wasVy = 99; this.turnK = 0; this.wasYaw = 0; this.hipYaw = 0; this.back = false; this.tiltX = 0; this.tiltZ = 0; this.flipA = 0; this.pivK = 0;
    this.placement = 0; this.altReadyAt = {}; this.speedBoostUntil = 0; this.shieldBrokenUntil = 0;
    Utensils.emptyKit(this); this.uRel = null; this.chargeLen = 0; this.releaseQueued = false;
    this.tdash = null; this.smash = null; this.channel = null; this.extVel.set(0, 0, 0); this.ride = null; this.tpAim = null; // ultimate alts (abilities.js)
    this.padUntil = 0; // flying a launch pad's arc
    this.launchedAt = -99; this.launchedUntil = -99; this.launchedFood = null; this.comboAt = -99; // (0.95) sent flying by a blast; the last combo on them (combat.js)
    this.squashAt = -9; // (0.95) a solid hit squashed them
    this.dripAt = 0; this.burnBy = null; this.burnFood = null; // (0.95) who set them alight, with what ('burner': the stove)
    this.snackLeft = 0; this.snackRate = 0; this.snackDmg = 0; // (0.95) health still to come for a splat
    this.hitLog = []; // (0.95) what hit them in the last 10 s
    this.root.visible = true;
    this._refreshHeld();
  }

  // ------------------------------------------------------------------ mesh
  _buildMesh() {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    // Each Titan has shoes of their own and is a little taller or shorter; the skin they wear sets the rest: a head
    // made of food (1.3: heads.js), the clothes and costume. See human.js and skins.js.
    this.baseColor = this.color;
    this.who = { shoes: pick(SHOE_COLORS), baseColor: this.color };
    this.rig = new HumanRig({ lod: true });
    this.rig.object.scale.setScalar(rand(0.96, 1.04));
    body.add(this.rig.object);
    this.skinId = 'chef';
    dress(this.rig, 'chef', this.who, false); // (no paint yet: every Titan gets its own skin right after: applySkin)

    // napkin glider
    const napkinTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = '#fffaf2'; x.fillRect(0, 0, 64, 64);
      x.fillStyle = 'rgba(214,38,40,0.8)';
      for (let i = 0; i < 64; i += 16) { x.fillRect(i, 0, 8, 64); x.fillRect(0, i, 64, 8); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    this.napkin = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6, 6, 6), new THREE.MeshStandardMaterial({ map: napkinTex, side: THREE.DoubleSide, roughness: 0.9 }));
    const np = this.napkin.geometry.attributes.position;
    for (let i = 0; i < np.count; i++) np.setZ(i, -0.12 * (np.getX(i) ** 2 + np.getY(i) ** 2));
    this.napkin.geometry.computeVertexNormals();
    this.napkin.rotation.x = Math.PI / 2;
    this.napkin.position.y = 3.1;
    this.napkin.visible = false;
    root.add(this.napkin);

    // ice block shown while Frozen
    this.iceBlock = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 1.4), new THREE.MeshPhysicalMaterial({
      color: '#d4f1ff', transparent: true, opacity: 0.55, roughness: 0.05, clearcoat: 1, depthWrite: false,
    }));
    this.iceBlock.position.y = 1.1;
    this.iceBlock.visible = false;
    root.add(this.iceBlock);

    // carrot glint (GDD: the sniper's counterplay tell)
    GLINT_TEX ||= glintTexture();
    this.glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLINT_TEX, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.glint.visible = false;
    this.glint.renderOrder = 10;
    this.game.scene.add(this.glint);

    root.traverse((o) => { if (o.isMesh) { o.castShadow = !!this.game.quality.dynamicShadows; } });
    this.iceBlock.castShadow = false;
    this.rig.setShadows(!!this.game.quality.dynamicShadows);
    this.root = root; this.body = body;
    this.heldMesh = null; this.heldId = null;
    this.shieldMesh = makeFoodMesh('cheese');
    this.shieldMesh.scale.setScalar(2.1);
    this.shieldMesh.rotation.x = Math.PI / 2;
    this.shieldMesh.position.set(0, 1.0, 1.45);
    this.shieldMesh.visible = false;
    root.add(this.shieldMesh);
    this.game.scene.add(root);
  }

  spendStamina(n) {
    if (this.stamina < n) { this.staminaFlash = 0.4; return false; } // too tired
    this.stamina -= n; this.staminaUsedAt = this.game.time; return true;
  }
  speedBoost(dur) { this.speedBoostUntil = Math.max(this.speedBoostUntil, this.game.time + dur); }

  // Dress this Titan in a skin (see skins.js). 'chef' keeps the Titan's own colour.
  applySkin(id) {
    this.skinId = id;
    if (this.rotLook) { this.rotLook = -1; } // (0.97: Rotten: it's put on again over the new skin)
    this.color = dress(this.rig, id, this.who);
    this.rig.setShadows(!!this.game.quality.dynamicShadows);
  }

  _refreshHeld() {
    const slot = this.inv[this.sel];
    let id = slot ? slot.id : null;
    if (this.ultA && this.alive && this.ultA.kind !== 'lift' && ultLeft(this.ultA) > 0) id = this.ultA.id; // (0.98: used up already, but it's still in both hands till it's smashed)
    if (id === this.heldId) return;
    if (this.heldMesh) this.heldMesh.parent?.remove(this.heldMesh);
    this.heldMesh = null; this.heldId = id;
    if (id) {
      // held in the right palm, pushed out so the food sits in the hand instead of around it
      this.heldMesh = makeFoodMesh(id);
      const s = { cheese: 0.55, carrot: 0.7, banana: 0.75, watermelon: 0.55, pineapple: 0.6, cucumber: 0.65 }[id] || 0.7;
      this.heldMesh.scale.setScalar(s); this.heldS = s;
      if (id === 'carrot') this.heldMesh.rotation.x = Math.PI / 2;
      const r = new THREE.Box3().setFromObject(this.heldMesh).getBoundingSphere(new THREE.Sphere()).radius;
      this.heldMesh.position.set(r * 0.55, -r * 0.35, r * 0.35);
      this.rig.handAnchorR.add(this.heldMesh);
      this.heldMesh.traverse((o) => { if (o.isMesh) o.castShadow = !!this.game.quality.dynamicShadows; });
    }
  }

  // The utensil in hand, as a 3D model in the left fist (remote players' too, from their presence).
  _refreshUtensil() {
    const id = this.alive ? this.utensil : null;
    if (id === this.uMeshId) return;
    if (this.uMesh) this.uMesh.parent?.remove(this.uMesh);
    this.uMesh = null; this.uMeshId = id;
    if (!id) return;
    this.uMesh = makeUtensilMesh(id, !!this.game.quality.dynamicShadows);
    this.uMesh.scale.setScalar(0.75);
    this.uHold = utensilHold(id);
    if (this.uHold === 'grip') this.rig.handAnchorL.add(this.uMesh); // its handle through the fist
    else { // a gadget sits on the upturned palm, its bottom clear of the curled fingertips
      const box = new THREE.Box3().setFromObject(this.uMesh);
      this.uMesh.position.set(-(box.min.x + box.max.x) / 2, 0.075 - box.min.y, -(box.min.z + box.max.z) / 2);
      this.rig.palmAnchorL.add(this.uMesh);
    }
  }

  // ------------------------------------------------------------------ queries
  handPos(out = new THREE.Vector3()) {
    if (this.fpCam) { // first person: food leaves from the viewmodel hand, lower right of the view
      const c = this.fpCam;
      return out.set(0.48, -0.36, -1.0).applyQuaternion(c.quaternion).add(c.position);
    }
    forwardOf(this.yaw, _f); rightOf(this.yaw, _r);
    return out.copy(this.pos).addScaledVector(_r, 0.5).addScaledVector(_f, 0.45).setY(this.pos.y + 1.45);
  }
  center(out = new THREE.Vector3()) { return out.copy(this.pos).setY(this.pos.y + 0.95); }
  headPos(out = new THREE.Vector3()) { return out.copy(this.pos).setY(this.pos.y + 1.74); }
  isFrozen() { return this.game.time < this.frozenUntil; }
  isTripped() { return this.game.time < this.trippedUntil; }
  isWet() { return this.game.time < this.wetUntil; }
  isBurning() { return this.game.time < this.burnUntil; }
  canControl() { const t = this.game.time; return this.alive && t >= this.frozenUntil && t >= this.trippedUntil && t >= this.stunUntil; }
  selected() { return this.inv[this.sel]; }
  selectedFood() { const s = this.inv[this.sel]; return s ? FOODS[s.id] : null; }
  heavy() { return this.shieldUp || this.inv[this.sel]?.id === 'watermelon'; }
  isRooted() { return this.game.time < this.rootedUntil; }
  slowAmount() {
    const t = this.game.time;
    let s = 0;
    for (const e of this.sticky) if (e.until > t) s += e.amt;
    if (t < this.surfaceSlowUntil) s += this.surfaceSlow;
    return Math.min(0.5, s); // GDD: total slow capped at 50%
  }
  statusList() {
    const t = this.game.time, out = [];
    if (this.topChef) out.push(['top', '★ Top Chef']); // (1.3.6)
    if (this.isFrozen()) out.push(['frozen', 'Frozen']);
    if (this.isTripped()) out.push(['tripped', 'Slipped']);
    if (this.isRooted()) out.push(['rooted', 'Rooted']);
    if (t < this.juicedUntil) out.push(['juiced', 'Juiced']);
    if (t < this.speedBoostUntil) out.push(['fast', 'Hot Feet']);
    const slow = this.slowAmount();
    if (slow > 0.01) out.push(['sticky', `Sticky -${Math.round(slow * 100)}%`]);
    if (this.isBurning()) out.push(['burning', 'Burning']);
    if (this.isWet()) out.push(['wet', 'Wet']);
    if (this.onSlick) out.push(['slick', 'Slick']);
    if (this.shieldUp) out.push(['shield', `Cheese shield ${Math.ceil(this.shieldHp)}`]);
    return out;
  }

  // ------------------------------------------------------------------ effects
  takeDamage(amount) {
    let a = amount;
    if (this.glaze > 0) { const g = Math.min(this.glaze, a); this.glaze -= g; a -= g; }
    this.hp -= a;
    this.hitFlash = 1;
    this.noiseAt = this.game.time; // getting splatted is loud
    if (this.eat) this.eat.dmg += amount;
    if (this.snackLeft > 0 && (this.snackDmg += amount) >= 25) this.snackLeft = 0; // (0.95: a real fight ends the snack)
    return amount;
  }
  // (0.95) A splat's reward: n health over the next 2 s, and all your stamina. Returns how much of it you can use.
  snack(n) {
    this.stamina = STAMINA_MAX;
    this.snackLeft += n; this.snackRate = this.snackLeft / 2; this.snackDmg = 0;
    return Math.min(n, Math.max(0, this.maxHp - this.hp));
  }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }
  addSticky(amt, dur) {
    if (this.game.spared(this)) return false; // (1.4.2; the same in juice, burn, knock and applyHardCC)
    if (this.isRemote) { this.game.net?.noteStatus(this, { s: [amt, dur] }); return false; } if (this.game.inertHit) return false; // remote Titans are moved by their own player's game
    if (this.isWet()) return;
    this.sticky.push({ amt, until: this.game.time + dur });
  }
  juice(dur) { if (this.game.spared(this)) return false; if (this.isRemote) { this.game.net?.noteStatus(this, { j: dur }); return false; } if (this.game.inertHit) return false; if (!this.isWet()) this.juicedUntil = Math.max(this.juicedUntil, this.game.time + dur); }
  setWet(dur) {
    if (this.isRemote) { this.game.net?.noteStatus(this, { w: dur }); return false; } if (this.game.inertHit) return false; // remote Titans are moved by their own player's game
    const t = this.game.time;
    this.wetUntil = Math.max(this.wetUntil, t + dur);
    this.sticky.length = 0; this.juicedUntil = 0; this.burnUntil = 0; this.surfaceSlowUntil = 0;
    this.burnBy = null; this.burnFood = null;
  }
  // On fire. by: whoever lit it (0.95: its damage and the splat are theirs), with which food. Lit again while
  // still burning by nobody in particular: it stays the first one's fire.
  burn(dur, by = null, foodId = null) {
    if (this.game.spared(this, by || this.game.hitBy)) return false;
    if (by && this.game.teammates(this, by)) by = null; // (1.4.5: your own team's fire burns like the stove's: nobody's, so it never takes over an enemy's)
    if (this.isRemote) { this.game.net?.noteStatus(this, { b: dur }); return false; } if (this.game.inertHit) return false;
    if (this.isWet()) return;
    if (!this.isBurning()) { this.burnBy = null; this.burnFood = null; }
    if (by && by !== this) { this.burnBy = by; this.burnFood = foodId || 'chili'; } else if (foodId && !this.burnBy) this.burnFood = foodId;
    this.burnUntil = Math.max(this.burnUntil, this.game.time + dur);
  }
  knock(v) {
    if (this.game.spared(this)) return false;
    if (this.isRemote) { this.game.net?.noteStatus(this, { k: [v.x, v.y, v.z] }); return false; } if (this.game.inertHit) return false; // remote Titans are moved by their own player's game
    this.vel.add(v);
    if (v.y > 0) this.onGround = false;
    this.knockUntil = this.game.time + 0.45;
  }

  // Hard CC with shared diminishing returns: 2nd within 6 s is halved, 3rd is immune,
  // and no more than 2.5 s of hard CC in any 6 s window (GDD 5.4).
  applyHardCC(kind, dur) {
    if (this.game.spared(this)) return false;
    if (this.isRemote) { this.game.net?.noteStatus(this, { cc: [kind, dur] }); return false; } if (this.game.inertHit) return false; // remote Titans are moved by their own player's game
    const t = this.game.time;
    this.ccLog = this.ccLog.filter((e) => t - e.t < 6);
    const n = this.ccLog.length;
    if (n >= 2) { this.game.floatText(this, 'IMMUNE', 'immune'); return false; }
    if (n === 1) dur *= 0.5;
    const used = this.ccLog.reduce((s, e) => s + e.dur, 0);
    dur = Math.min(dur, 2.5 - used);
    if (dur < 0.1) { this.game.floatText(this, 'IMMUNE', 'immune'); return false; }
    this.ccLog.push({ t, dur });
    if (kind === 'frozen') this.frozenUntil = t + dur;
    if (kind === 'tripped') this.trippedUntil = t + dur;
    if (kind === 'rooted') { this.rootedUntil = t + dur; return true; } // rooted Titans can still throw
    this.charging = false; this.eat = null;
    return true;
  }

  trip(owner) {
    if (this.isRemote) return false; // remote Titans are moved by their own player's game
    if (!this.applyHardCC('tripped', 1.0)) return false;
    const h = _v.set(this.vel.x, 0, this.vel.z);
    if (h.lengthSq() < 1) forwardOf(this.yaw, h);
    h.normalize();
    this.vel.x = h.x * 12; this.vel.z = h.z * 12; this.vel.y = 3;
    this.onGround = false;
    if (!this.game.teammates(this, owner)) { this.lastHitBy = owner; this.lastHitFood = 'peel'; this.lastHitAt = this.game.time; } // (1.4.5: a teammate's peel is no hit: no splat for them)
    return true;
  }

  // ------------------------------------------------------------------ inventory
  give(id, count) {
    const max = stackMax(id, this.game);
    let left = count;
    for (const s of this.inv) {
      if (s && s.id === id && s.inf) { left = 0; break; } // Chef's Choice: bottomless already
      if (s && s.id === id && s.count < max) { const k = Math.min(left, max - s.count); s.count += k; left -= k; }
      if (!left) break;
    }
    const full = max < FOODS[id].maxStack && this.inv.some((s) => s && s.id === id); // (there: one pocket for each food)
    for (let i = 0; i < 5 && left > 0 && !full; i++) {
      if (!this.inv[i]) {
        const k = Math.min(left, max);
        this.inv[i] = { id, count: k };
        if (id === 'cheese') this.inv[i].hp = FOODS.cheese.shieldHp;
        left -= k;
      }
    }
    this._refreshHeld();
    return count - left;
  }
  consume(n) {
    const s = this.inv[this.sel];
    if (!s) return;
    if (s.inf) { if (s.id === 'cheese') s.hp = FOODS.cheese.shieldHp; this._refreshHeld(); return; } // Chef's Choice: never runs out
    s.count -= n;
    if (s.count <= 0) { this.inv[this.sel] = null; this.shieldUp = false; }
    else if (s.id === 'cheese') s.hp = FOODS.cheese.shieldHp; // the next wheel in the stack is a fresh shield
    this._refreshHeld();
  }
  // (2.1) All of the food in hand, tossed on the floor in front of you: for a friend, or to have your hand free.
  dropFood() {
    const g = this.game, s = this.inv[this.sel]; if (!s) return false;
    if (s.inf || g.endless) { if (this === g.player) g.hud.toast(`${FOODS[s.id].name} never runs out: nothing to drop`); return false; }
    const f = forwardOf(this.yaw, new THREE.Vector3()), at = this.center(new THREE.Vector3()).addScaledVector(f, 0.7), far = groundHeight(this.pos.x + f.x * 4, this.pos.z + f.z * 4, this.pos.y + 2) > this.pos.y - 3; // (not over the edge of a small table)
    const o = g.items.share(this, s.id, s.count, at, f.multiplyScalar(far ? 6 : 1).setY(5)); if (!o) return false;
    o.noPick = this; o.noPickUntil = g.time + 1.2; if (s.id === 'cheese') o.hp = s.hp;
    if (this === g.player) g.hud.toast(`${FOODS[s.id].name}${s.count > 1 ? ` ×${s.count}` : ''} dropped`);
    this.inv[this.sel] = null; this.charging = false; this.chargeT = 0; this.releaseQueued = false; this.shieldUp = false; this._refreshHeld(); g.sfx.play('throw', at, 0.6); return true;
  }
  select(i) {
    if (i === this.sel) return;
    const prev = this.inv[this.sel];
    this.sel = i;
    const next = this.inv[i];
    this.charging = false; this.eat = null; this.shieldUp = false;
    if (prev && next && prev.id !== next.id) this.swapLockUntil = this.game.time + 0.35; // GDD swap lockout
    this._refreshHeld();
  }
  // Chef's Choice: bottomless slots; food never heals there (green heal crosses on the map do).
  giveLoadout(ids) {
    this.inv = [null, null, null, null, null];
    ids.forEach((id, i) => { this.inv[i] = { id, count: FOODS[id].maxStack, inf: true }; if (id === 'cheese') this.inv[i].hp = FOODS.cheese.shieldHp; });
    this.sel = 0;
    this._refreshHeld();
  }
  startEat(dur, done) {
    if (this.game.endless) {
      if (!this.isBot) this.game.hud.toast(this.game.mode === 'chef' ? "No snacking in Chef's Choice: grab a green heal cross" : 'No snacking here: green crosses heal you');
      return;
    }
    this.eat = { end: this.game.time + dur, done, dmg: 0, t0: this.game.time }; // (0.93: t0, for the bites)
  }

  // ------------------------------------------------------------------ simulation
  update(dt, it) {
    if (!this.alive) return;
    if (this.inTurret && it) it = { ...it, moveX: 0, moveZ: 0, jump: false, dodge: false, sprint: false }; // sitting in a turret
    const g = this.game, now = g.time, W = g.world;
    this.sticky = this.sticky.filter((e) => e.until > now);

    // environment
    if (this.onGround && W.inWater(this.pos)) this.setWet(4);
    if (this.onGround && W.onBurner(this.pos)) {
      this.envAcc += 20 * dt; this.burn(3); if (this.isBurning()) { this.burnBy = null; this.burnFood = 'burner'; } // (0.95: the stove's fire now)
      if (this.envAcc >= 5) { g.damage(this, this.envAcc, null, 'burner'); this.envAcc = 0; }
    }
    if (this.isBurning()) {
      this.burnAcc += 4 * dt;
      if (this.burnAcc >= 2) { g.damage(this, this.burnAcc, this.burnBy, 'burning', { dot: true }); this.burnAcc = 0; }
      if (Math.random() < dt * 12) g.fx.burst('ember', this.center(_v));
    }
    if (this.snackLeft > 0) { // (0.95) a snack for a splat
      const n = Math.min(this.snackLeft, this.snackRate * dt);
      this.snackLeft -= n; this.heal(n);
    }
    const honey = this.onGround && this.glaze < 100 ? W.inHoney(this.pos) : null;
    if (honey && honey.cap > 0) {
      const gain = Math.min(30 * dt, 100 - this.glaze, honey.cap);
      this.glaze += gain; honey.cap -= gain;
      if (g.online && !g.net?.isHost) honey.owed = (honey.owed || 0) + gain; // (0.44) the host keeps the pools: tell it
      if (now > this.honeySfxAt) { g.sfx.play('glaze', this.pos, 0.6); this.honeySfxAt = now + 0.4; g.fx.burst('honey', this.center(_v)); }
    }
    const tide = g.tide;
    if (tide && Math.hypot(this.pos.x - tide.x, this.pos.z - tide.z) > tide.r) {
      this.tideAcc += tide.dps * (tide.phase >= tide.phases.length ? 2 : 1) * dt * (g.arena.crumbMode ? g.arena.crumb.soapK(this) : 1); this.setWet(2); // (0.95: twice as strong once the circle has closed: eating bananas could keep up with it for ever)
      if (this.tideAcc >= 3) { g.damage(this, this.tideAcc, null, 'tide'); this.tideAcc = 0; }
      if (Math.random() < dt * 8) g.fx.burst('bubbles', this.center(_v));
    }
    if (!this.alive) return;

    // surface state under the feet
    const cell = this.onGround ? g.surface.query(this.pos.x, this.pos.y, this.pos.z, now) : null;
    this.onSlick = !!cell && (cell.state === 'ice' || cell.state === 'slick');
    if (cell && cell.state === 'sticky' && !this.isWet()) { this.surfaceSlow = cell.slow; this.surfaceSlowUntil = now + 0.5; }

    const control = this.canControl() && !this.isRooted();
    const slow = this.slowAmount();
    let speed = (it.sprint && !this.heavy() ? 8.5 : 5.6) * (1 - slow); // walk 5.6 m/s, sprint 8.5 m/s
    if (now < this.speedBoostUntil) speed *= 1.35; // Hot Feet
    if (g.arena.rottenMode) speed *= g.arena.rot.speed(this); // (0.79: Gone Rotten: the Rotten are quicker; 0.97: each kind its own)
    const PK = g.arena.perks; if (PK) speed *= PK.speed(this); // (1.6: power-ups)
    if (this.shieldUp) speed *= 0.75;
    else if (this.heavy()) speed *= 0.85; // lugging a watermelon
    if (this.eat || this.channel) speed *= 0.5; // eating, or winding up a teleport
    if (this.charging && this.selectedFood()?.chargeSlow) speed *= this.selectedFood().chargeSlow; // (the carrot, 0.85: the cucumber)
    if (this.charging && this.chargeRule?.slow && this.chargeT > 0.25) speed *= this.chargeRule.slow; // Blow Torch: exposed while it heats up
    let accel = this.onGround ? 55 : 10;
    if (this.onSlick) { accel = 5; speed *= 1.3; }
    if (this.gliding) accel = 14;
    if (now < this.knockUntil) accel = Math.min(accel, 3);
    if (now < this.padUntil) accel = 0; // (0.31) riding a launch pad's arc all the way to where it aims

    const wx = control ? it.moveX * speed : 0, wz = control ? it.moveZ * speed : 0;
    let dx = wx - this.vel.x, dz = wz - this.vel.z;
    const dl = Math.hypot(dx, dz), maxd = accel * dt;
    if (dl > maxd) { dx *= maxd / dl; dz *= maxd / dl; }
    if (!control && this.onGround) { dx *= 0.3; dz *= 0.3; } // frozen/slipped: slide with little friction
    this.vel.x += dx; this.vel.z += dz;

    if (this.onGround) { this.airJumps = 0; this.airDashes = 0; }
    if (now - this.staminaUsedAt > REGEN_DELAY) this.stamina = Math.min(STAMINA_MAX, this.stamina + REGEN * dt);
    this.staminaFlash = Math.max(0, this.staminaFlash - dt);
    const spend = (n) => this.spendStamina(n);
    if (control && it.jump && !this.gliding) {
      if (this.onGround) {
        if (spend(COST_JUMP)) { this.vel.y = JUMP_V; this.onGround = false; this.jumpT = 0; }
      } else if (this.airJumps < 1 && spend(COST_DOUBLE)) { // double jump
        this.vel.y = Math.max(this.vel.y, JUMP2_V);
        this.airJumps++; this.flipT = 0;
        g.fx.burst('jump', this.pos);
        this.noiseAt = now;
        g.sfx.play('boing', this.pos, 0.35);
      }
    }
    // Dash: a quick burst in the move direction on a short cooldown; one per jump in the air.
    if (control && it.dodge && now >= this.dodgeReadyAt && !this.gliding && (this.onGround || this.airDashes < 1) && spend(COST_DASH * (PK ? PK.dashCool(this) : 1))) {
      const d = _v.set(it.moveX, 0, it.moveZ);
      const leap = this.rotten && g.arena.rottenMode; // (0.97) Gone Rotten: a Rotten Titan's Dash is a pounce, where it looks
      if (d.lengthSq() < 0.01 || (leap && !this.isBot)) forwardOf(this.yaw, d);
      d.normalize();
      if (!this.onGround) this.airDashes++;
      if (leap) g.arena.rot.pounce(this, d);
      else {
        this.vel.x = d.x * DASH_SPEED; this.vel.z = d.z * DASH_SPEED;
        if (!this.onGround) this.vel.y = Math.max(this.vel.y, 2);
        this.dodgeReadyAt = now + DASH_COOLDOWN * (PK ? PK.dashCool(this) : 1); this.knockUntil = now + DASH_TIME; this.dashT = DASH_TIME;
      }
      this.lastDodgeAt = now; this.noiseAt = now;
      for (const e of this.sticky) e.until -= 1; // dashing sheds 1 s of sticky
      if (this === g.player) g.stat('dashes'); // (0.89: the daily challenges)
    }
    if (this.dashT > 0) this.dashT -= dt; // (0.87: its look and sound: updateVisual, for every Titan's dash, online too)

    if (this.onGround && Math.hypot(this.vel.x, this.vel.z) > 8.5) this.noiseAt = now; // sprinting footsteps
    this.vel.y -= G * dt;
    if (this.gliding) this.vel.y = Math.max(this.vel.y, -7);
    if (this.onGround) this.fallTop = this.pos.y; else this.fallTop = Math.max(this.fallTop, this.pos.y);

    const prevY = this.pos.y;
    this.pos.addScaledVector(this.vel, dt);
    this.pos.addScaledVector(this.extVel, dt); this.extVel.set(0, 0, 0);
    if (this.padFix) { // (0.88) onto the pad's own arc
      const F = this.padFix, f = Math.min(dt, F.left) / PAD_EASE;
      this.pos.x += F.x * f; this.pos.z += F.z * f;
      if ((F.left -= dt) <= 0 || this.onGround) this.padFix = null;
    }
    // (0.31) falling fast, a step can pass right through a ledge's top: land on it, don't get shoved off its side
    if ((W.small || W.prop) && this.pos.y > prevY) { // (2.0) under a roof or a bridge a jump ends at it (the head used to go in, and you were shoved out sideways)
      const lid = ceilingAbove(this.pos.x, this.pos.z, prevY, HEIGHT, RADIUS * 0.7) - HEIGHT;
      if (this.pos.y > lid) { this.pos.y = Math.max(prevY, lid); this.vel.y = Math.min(0, this.vel.y); }
    }
    const past = W.leaves?.on && now < this.padUntil && this.vel.y > 0; if (past) W.leaves.past(true); // (1.9.2)
    const n = resolveHorizontal(this.pos, RADIUS, HEIGHT, STEP + Math.max(0, prevY - this.pos.y));
    if (n) {
      const d = this.vel.x * n.x + this.vel.z * n.z;
      if (this.tdash && d < -14) g.abilities.tomatoImpact(this, null, n); // a Tomato Dash into a wall: splat
      else if (d < 0) { this.vel.x -= n.x * d; this.vel.z -= n.z * d; }
    }

    const gh = groundHeight(this.pos.x, this.pos.z, Math.max(prevY, this.pos.y)); if (past) W.leaves.past(false);
    if (this.pos.y <= gh) {
      if (!this.onGround) this._land(this.fallTop - gh, gh);
      this.pos.y = gh; this.vel.y = Math.max(0, this.vel.y); this.onGround = true; this.padUntil = 0;
    } else if (this.onGround && this.pos.y - gh < 0.4 && this.vel.y <= 0) {
      this.pos.y = gh; this.vel.y = 0;
    } else {
      this.onGround = false;
    }

    // spatula launch pads on the floor
    if (this.onGround && this.pos.y < FLOOR_Y + 1.5) {
      for (const p of W.pads) {
        if (Math.hypot(this.pos.x - p.x, this.pos.z - p.z) < 3.4) {
          // (0.88) the arc from the pad's middle, whichever side you step on: from the rim nearest a ledge it
          // flew too low over the edge and fell back (two pads in the backyard, two in the restaurant). You're
          // eased onto that arc over the first moment of the flight.
          _pc.set(p.x, this.pos.y, p.z);
          this.vel.copy(W.launchVelocity(p, _pc));
          this.padFix = { x: p.x - this.pos.x, z: p.z - this.pos.z, left: PAD_EASE };
          this.padUntil = now + Math.hypot(p.target.x - p.x, p.target.z - p.z) / Math.max(0.5, Math.hypot(this.vel.x, this.vel.z));
          this.onGround = false; this.knockUntil = now + 2.5; p.pulse = 1;
          g.sfx.play('boing', this.pos, 1.2);
          g.fx.burst('dust', this.pos);
          break;
        }
      }
    }

    // juiced victims drip a slick red trail (GDD Tomato)
    if (now < this.juicedUntil && this.onGround && now > this.nextDrip) {
      g.surface.stamp(this.pos.x, this.pos.y, this.pos.z, 0.9, 'slick', 5, now);
      W.paintSplat(this.pos.x, this.pos.y, this.pos.z, 0.7, 'drip');
      this.nextDrip = now + 0.22;
    }

    this._items(dt, it);
  }

  _land(fall, gy) {
    const g = this.game;
    this.gliding = false; this.launchedUntil = -99; // (0.95: back on the ground: no longer sent flying)
    this.landT = 0; this.landK = clamp(0.3 + fall / 14, 0.3, 1); // (0.93) the knees give (more from higher)
    if (this.smash) { g.abilities.smashLand(this, gy); return; } // Melon Smash: no stun, just the shockwave
    if (fall > 6) { this.squash = Math.min(1, fall / 25); g.fx.burst('dust', this.pos, Math.min(2, fall / 15)); }
    if (fall > 40) { this.stunUntil = g.time + 0.6; g.sfx.play('thud', this.pos); } // splat landing (no fall damage)
  }

  _items(dt, it) {
    const g = this.game, now = g.time;
    if (it.ladle && g.pots.active) g.pots.ladle(this); // Cooking Pot Wars: set the pot down, or swing the ladle
    else if (it.ladle && g.arena.king) g.arena.dropKey(this); // (0.54) King of the Utensil: G drops the Legendary in hand
    if (it.turret && g.pots.active) g.pots.toggleTurret(this); // ... and climb in or out of your pot's turret
    if (it.slot >= 0) this.select(it.slot);
    if (it.uslot >= 0) g.utensils.select(this, it.uslot);
    if (it.ucycle) g.utensils.cycle(this, it.ucycle);
    if (it.cycle) {
      for (let k = 1; k <= 5; k++) {
        const i = (this.sel + it.cycle * k + 25) % 5;
        if (this.inv[i]) { this.select(i); break; }
      }
    }
    if ((it.dropFood || it.dropUt) && !this.eat && !this.channel && this.canControl()) { if (it.dropFood) this.dropFood(); if (it.dropUt) g.utensils.dropHeld(this); } // (2.1)
    if (it.alt && !g.utensils.grabs(this) && !this.eat && this.canControl()) { const o = g.utensils.reach(this); if (o) { g.utensils.take(this, o); it = { ...it, alt: false }; } } // (2.1: next to a utensil the alt picks it up)
    const slot = this.inv[this.sel];
    const food = slot ? FOODS[slot.id] : null;
    if (slot && slot.id === 'cheese') this.shieldHp = slot.hp;
    if (this.eat) {
      if (this.eat.dmg >= 25 || !this.canControl()) this.eat = null; // eating is interrupted by 25+ damage
      else if (now >= this.eat.end) { const d = this.eat.done; this.eat = null; d(); }
      this.primaryPrev = it.primary;
      return;
    }
    const ready = this.canControl() && now >= this.recoverUntil && now >= this.swapLockUntil;
    if (!food && it.primary && !this.primaryPrev && this.canControl()) g.utensils.panSwing(this); // (1.2: the Pan needs no food)
    if (!food || !this.canControl()) { this.charging = false; this.primaryPrev = it.primary; return; }
    if (this.channel) { this.charging = false; this.primaryPrev = it.primary; return; } // winding up a teleport: hands busy
    if (it.alt && ready && food.alt) {
      const readyAt = food.altCd ? this.altReadyAt[slot.id] || 0 : 0;
      if (now < readyAt) { if (!this.isBot) g.hud.toast(`${food.altName || 'Alt'} ready in ${Math.ceil(readyAt - now)} s`); }
      else if (food.alt(this, g) !== false && food.altCd) { this.altReadyAt[slot.id] = now + food.altCd * (this.soup || 1); // (1.6: soup, quick: Save the Cake's power-ups)
        if (this === g.player) g.stat('ults'); this.startUlt(slot.id, true); } // (0.89; 0.90: acted out)
    }
    // (0.54) a Legendary Blow Torch or Blender: held, not thrown (legendary.js)
    const L = g.utensils.legend;
    if (L.isStream(this) && g.utensils.works(this, slot.id)) {
      L.input(this, food, it.primary && now >= this.swapLockUntil, dt);
      this.charging = false; this.primaryPrev = it.primary;
      return;
    }
    if (!ready) { this.primaryPrev = it.primary; return; }
    // a utensil can ask for a longer hold (Blow Torch, Ice Cream Machine, Mixer, the Legendary Oven Mitt)
    const rule = this.chargeRule = g.utensils.chargeRule(this, food);
    const chargeLen = this.chargeLen = Math.max(food.charge, rule ? rule.need : 0);
    if (food.auto) { // rapid fire: keeps firing while held
      if (it.primary) this._release(food, 1);
    } else if (g.utensils.autoCharge?.(this, slot.id)) { // (0.95) the Knife with a carrot: hold, and it charges, lets go by itself when full, and charges again
      if (it.primary) {
        if (!this.charging) { this.charging = true; this.chargeT = 0; this.releaseQueued = false; }
        this.chargeT += dt * (this.quick || 1);
        if (this.chargeT >= chargeLen) this._release(food, 1);
      } else if (this.charging) this._release(food, food.charge > 0 ? clamp(this.chargeT / food.charge, 0, 1) : 1); // (let go early: a quick one)
    } else if (g.utensils.rapid(this, slot.id)) { // (0.83) the Knife: hold to rapid-fire (no charging up)
      this.charging = false;
      if (it.primary) { this._release(food, 0.7); this.recoverUntil = Math.max(this.recoverUntil, now + 0.22 / (this.quick || 1)); }
    } else if (chargeLen > 0) {
      if (it.primary && !this.charging && !this.primaryPrev) { this.charging = true; this.chargeT = 0; this.releaseQueued = false; }
      if (this.charging) {
        this.chargeT += dt * (this.quick || 1);
        if (g.utensils.whileCharging(this, food, rule)) { this.primaryPrev = it.primary; return; }
        const c = food.charge > 0 ? clamp(this.chargeT / food.charge, 0, 1) : 1;
        if (!it.primary || this.releaseQueued) {
          // churn-style utensils finish their prep on their own once you let go
          if (rule?.auto && this.chargeT < rule.need) this.releaseQueued = true;
          else this._release(food, c);
        }
      }
    } else if (it.primary && !this.primaryPrev) {
      this._release(food, 1);
    }
    this.primaryPrev = it.primary;
  }

  // (0.87) A dash, seen from anywhere (mine, the bots', and online everyone's, from their dash flag): a gust
  // kicked back from the feet, a whoosh and a squash as it starts; a trail of afterimages and puffs while it
  // lasts; a scuff of dust and a little squash when it brakes on the ground.
  _dashFx(dt, ghosts) {
    const g = this.game, dashing = this.dashT > 0, own = this === g.player && g.firstPerson && this.rotten; // (1.3.2: your own pounce through your own eyes: no smoke round your head)
    // (0.88) not while a highlight reel poses the Titans (it replays its own whooshes and puffs; the copies
    // froze or flickered) or the game is paused (copies and puffs piled up on real time)
    if (g.highlights.playing || g.paused) return;
    if (dashing !== !!this.wasDash) {
      this.wasDash = dashing;
      if (dashing) {
        const hs = Math.hypot(this.vel.x, this.vel.z);
        if (hs > 1) _dd.set(this.vel.x / hs, 0, this.vel.z / hs); else forwardOf(this.yaw, _dd);
        if (!this.rotten) g.fx.dashKick(this.pos, _dd); // (0.97: a pounce: rotten.js)
        g.sfx.play('dodge', this.pos, this === g.player ? 1 : 0.8);
        this.squash = Math.max(this.squash, 0.5);
        this.ghostT = 0; this.dashPuffT = 0;
      } else if (this.onGround && this.alive) {
        if (!own) g.fx.burst('skid', this.pos);
        g.sfx.play('skid', this.pos, 0.7);
        this.squash = Math.max(this.squash, 0.3);
      }
    }
    if (!dashing) return;
    if ((this.dashPuffT -= dt) <= 0) { this.dashPuffT = 0.03; if (own) { /* nothing */ } else if (this.rotten) g.arena.rot.trail(this.center(_dc)); else g.fx.burst('dash', this.center(_dc)); }
    if ((this.ghostT -= dt) <= 0 && ghosts && this.root.visible && this.alive) {
      this.ghostT = g.quality.name === 'Low' ? 0.08 : 0.04;
      g.ghosts.spawn(this);
    }
  }

  _release(food, c) {
    const U = this.game.utensils;
    U.beginRelease(this, food, this.chargeT);
    this.spawnShieldUntil = 0; // (0.54: throwing ends your spawn protection)
    const fid = this.inv[this.sel]?.id; // (before it's used up)
    this.thrId = fid || null;
    food.release(this, c, this.game);
    if (this === this.game.player && fid) { this.game.camfx.throwKick(fid, c, !!food.auto || U.rapid(this, fid)); this.game.stat('throws'); } // (0.86) the throw moves the view a little (0.89: and the tips know you've thrown)
    this.uLock = 0;
    const rec = U.endRelease(this);
    if (this.utensil === 'pan') U.panSwing(this); // (1.2)
    this.charging = false; this.chargeT = 0; this.releaseQueued = false;
    this.recoverUntil = this.game.time + Math.max(food.recovery * rec, this.uLock || 0) / (this.quick || 1); // (a Legendary may need a moment: the Mitt's 2.6 s)
    this.noiseAt = this.game.time; // throwing is loud
    this.armT = 0.3;
  }

  // (0.90) A super move, acted out (ultanim.js): your hands in first person, your Titan's arms for everyone else
  // (online too: `send`, one small message with the food)
  startUlt(id, send = false) {
    const A = newUltAnim(id);
    if (!A) return;
    this.ultA = A; this._refreshHeld();
    if (send) this.game.abilities?.send(this, 'aa', [id]);
    if (this === this.game.player) this.game.camfx?.ultWind?.(A.kind); // (0.91: leaning back into it)
  }
  _ultStep(dt) {
    const A = this.ultA;
    A.t += dt;
    if (A.kind === 'lift' && !this.isRemote && !this.channel && A.t > 0.05 && A.t < LIFT_THROW) A.t = A.t > LIFT_THROW - 0.25 ? LIFT_THROW : Math.max(A.t, A.dur - 0.2); // (the teleport went: the throw; or it was stopped: the hand comes back down)
    ultHold(A, this.smash || (this.isRemote && this.vel.y < -8)); // (0.98: a Melon Smash holds it up high till you land)
    if (!A.whoosh && STRIKE[A.kind] >= 0 && A.t >= STRIKE[A.kind]) { A.whoosh = true; this.game.sfx.play('whoosh', this === this.game.player ? null : this.pos, A.kind === 'slam' ? 0.8 : 0.55); } // (0.91: the hands rushing in)
    if (!A.hit && A.hitAt > 0 && A.t >= A.hitAt) { A.hit = true; this._ultSmack(A); }
    if (A.t >= A.dur || !this.alive) this.ultA = null;
    this._refreshHeld();
  }
  // the smack: a wet clap, a whump; the food bursting out of the Titan's hands (your own show it in first person)
  _ultSmack(A) {
    const g = this.game, me = this === g.player;
    const snd = { clap: 'squish', slam: 'slam', thrust: 'thud', shake: 'fizz' }[A.kind];
    if (snd) g.sfx.play(snd, me ? null : this.pos, 1);
    if (me && g.firstPerson) return;
    const B = ULT_BURST[A.id];
    if (!B) return;
    const p = _us.copy(this.pos).addScaledVector(forwardOf(this.yaw, _f), A.kind === 'thrust' ? 1.1 : 0.6);
    p.y += A.kind === 'slam' ? 0.5 : 1.35;
    // (juice and bits, not the big splat's mist: it's food bursting out of two hands)
    g.fx.spray('blobs', p, A.kind === 'clap' ? 16 : 12, { speed: 4, up: 3.5, colors: B[1], size: 0.07, life: 0.55 });
    if (A.id === 'ice' || A.id === 'cookie' || A.id === 'pineapple') g.fx.spray('chunks', p, 6, { speed: 3.5, up: 3, colors: B[1], size: 0.07, life: 0.6 });
    if (A.kind === 'clap') g.fx.crown(p, B[1], 12, { speed: 3.5, up: 2.5, size: 0.06, life: 0.45 });
    g.fx.star?.(p, B[1][0], A.kind === 'slam' ? 1.1 : 0.8); // (0.93)
  }

  // (0.98) The clocks the poses go by, from what every game knows of a Titan (so online Titans get theirs too).
  _clocks(dt) {
    this.thrT += dt; this.useT += dt; this.flipT += dt; this.launchT += dt;
    if (this.armT > this.lastArm + 0.02) { this.thrT = 0; if (this.isRemote || !this.thrId) this.thrId = this.heldId || this.thrId; if (this.utensil && this.uRel?.used !== false) this.useT = 0; }
    this.lastArm = Math.max(0, this.armT - dt);
    this.slipT = this.isTripped() ? (this.slipT > 8 ? 0 : this.slipT + dt) : this.slipT < 8 ? 8.5 : Math.min(9, this.slipT + dt); // (9: up; 8.5 .. 9: getting up)
    // in the air: off a launch pad (fast, up), or sent flying by a hit
    if (this.onGround || this.gliding || !this.alive) this.launchT = 9;
    else if (this.launchT > 8) {
      if (this.vel.y > 16 || this.game.time < this.padUntil) { this.launchT = 0; this.blast = false; }
      else if (this.vel.y > 5 && this.hitT < 0.3 && this.flipT > 0.5 && this.jumpT > 0.3) { this.launchT = 0; this.blast = true; }
    } else this.launchT = Math.min(5.9, this.launchT);
    // online, a double jump shows as a second push up in the air
    if (this.isRemote && !this.onGround && this.flipT > 0.6 && this.hitT > 0.4 && this.launchT > 8 && this.vel.y > this.wasVy + 4 && this.wasVy < 9) this.flipT = 0;
    this.wasVy = this.onGround ? 99 : this.vel.y;
    this.winT = this.game.state === 'over' && !this.game.highlights?.playing ? (this.winT >= 0 ? this.winT + dt : this._won() ? 0 : -1) : this.game.highlights?.playing?.cheer(this) ?? -1; // (1.0: or a reel's star)
    // turning on the spot: little steps
    const dy = Math.atan2(Math.sin(this.yaw - this.wasYaw), Math.cos(this.yaw - this.wasYaw)) / Math.max(1e-3, dt); this.wasYaw = this.yaw;
    this.turnK = damp(this.turnK, this.onGround ? clamp((Math.abs(dy) - 0.6) / 3, 0, 1) : 0, 9, dt);
  }
  _won() { // the match is over: is it mine (or my side's)?
    const A = this.game.arena;
    if (!this.alive) return false;
    if (!A?.active) return true; // (still standing at the end)
    if (A.rottenMode) return !!A.rot.winner && (A.rot.winner === 'fresh') === !this.rotten;
    if (A.cakeMode) return !!A.cake.result?.won;
    if (A.crumbMode) return A.crumb.champion === this;
    const r = A.ranking?.() || [];
    if (!r[0] || (r[1] && r[1].score === r[0].score)) return false;
    return A.squads ? r[0].team === this.team : r[0].actor === this;
  }

  // (0.93) A hit: a flinch away from where it came from (human.js pose), stronger for a bigger one.
  flinch(from, amt) {
    this.hitT = 0; this.hitK = clamp(0.35 + amt / 40, 0.35, 1);
    if (from && from !== this && from.pos) {
      const f = forwardOf(this.yaw, _f), r = rightOf(this.yaw, _r);
      _bsd.set(from.pos.x - this.pos.x, 0, from.pos.z - this.pos.z);
      if (_bsd.lengthSq() > 1e-4) { _bsd.normalize(); this.hitSide = clamp(_bsd.dot(r), -1, 1); this.hitFront = _bsd.dot(f) >= -0.2 ? 1 : -1; return; }
    }
    this.hitSide = rand(-0.6, 0.6); this.hitFront = 1;
  }
  // (0.93) Splatted: flung up and away from whoever did it, tumbling head over heels, flailing, shrinking to a
  // pop (actors.js _koStep); hidden when it's done. (Resets and round starts still hide at once.)
  splatOut(from) {
    this.koT = 0.001; this.koDur = 0.6;
    (this.koPos ||= new THREE.Vector3()).copy(this.pos);
    const d = (this.koDir ||= new THREE.Vector3());
    if (from && from !== this && from.pos) d.set(this.pos.x - from.pos.x, 0, this.pos.z - from.pos.z); else forwardOf(this.yaw, d).negate();
    if (d.lengthSq() < 1e-4) forwardOf(this.yaw, d).negate();
    d.normalize();
    this.koSpin = rand(-1.4, 1.4); this.koYaw = this.root.rotation.y;
    this.root.visible = true; this.glint.visible = false; this.shieldMesh.visible = false; this.iceBlock.visible = false;
  }
  _koStep(dt) {
    this.koT += dt;
    const u = Math.min(1, this.koT / this.koDur), r = this.root, b = this.body;
    r.position.copy(this.koPos).addScaledVector(this.koDir, 3.4 * u).setY(this.koPos.y + 6.5 * u - 6 * u * u);
    r.rotation.y = this.koYaw;
    b.rotation.x = -u * Math.PI * 2.2; b.rotation.z = this.koSpin * u * 2;
    const sc = u < 0.72 ? 1 + 0.12 * Math.sin((u / 0.72) * Math.PI) : Math.max(0.001, 1 - ((u - 0.72) / 0.28) ** 2);
    b.scale.setScalar(sc);
    this.rig.pose({ t: this.game.time, onGround: true, ko: u, snap: this.koT < 0.03 }, dt);
    if (this.heldMesh) this.heldMesh.visible = u < 0.5;
    if (u >= 1) { // the pop
      const g = this.game, c = r.position;
      g.fx.spray('puffs', c, 6, { speed: 2.5, up: 1.5, colors: [new THREE.Color('#ffffff')], size: 0.35, life: 0.3, grav: 0, drag: 5, grow: 1.8 });
      this.koT = 0; this.hide();
      b.rotation.set(0, 0, 0); b.scale.setScalar(1); this.tiltX = this.tiltZ = 0;
    }
  }

  // (0.92) Food that hits a Titan splats on them too, on the side it came from (see HumanRig.splat).
  bodySplat(foodId, from, big = false) {
    const kind = BODY_STAIN[foodId] || BODY_STAIN[foodId?.replace?.(/chunk|slice$/, '')];
    const g = this.game;
    if (!kind || !this.alive || !this.rig || g.time < (this.bodySplatAt || 0)) return;
    this.bodySplatAt = g.time + 0.12;
    const f = from && from !== this && from.pos ? _bsd.set(from.pos.x - this.pos.x, 0, from.pos.z - this.pos.z) : _bsd.set(rand(-1, 1), 0, rand(-1, 1));
    if (f.lengthSq() < 1e-4) f.set(0, 0, 1);
    f.normalize();
    const p = _bsp.copy(this.pos).addScaledVector(f, 0.5).add(_bsv.set(-f.z, 0, f.x).multiplyScalar(rand(-0.3, 0.3)));
    p.y += Math.random() < 0.12 ? rand(1.55, 1.75) : rand(0.5, 1.45); // (now and then the face)
    const S = STYLE[kind], c = (_bsc ||= new THREE.Color()).setRGB(S.thick[0] / 255, S.thick[1] / 255, S.thick[2] / 255, THREE.SRGBColorSpace);
    this.rig.splat(p, c, (big ? 0.2 : 0.12) * rand(0.85, 1.25));
  }

  // ------------------------------------------------------------------ visuals
  updateVisual(dt, camera) {
    const t = this.game.time;
    this.rig?.stepSplats?.(dt);
    if (this.batT > 0) this.batT = Math.max(0, this.batT - dt); // (0.85) a bat swing in progress
    if (this.ultA) this._ultStep(dt);
    const r = this.root;
    r.position.copy(this.pos);
    r.rotation.y = angleLerp(r.rotation.y, this.yaw + Math.PI, 1 - Math.exp(-18 * dt));
    this._refreshUtensil();
    if (!this.alive) { if (this.koT > 0) this._koStep(dt); return; }
    if (this.koT > 0) { this.koT = 0; this.tiltX = this.tiltZ = 0; this.body.rotation.set(0, 0, 0); this.body.scale.setScalar(1); } // (back before the tumble was done)
    this.landT += dt; this.hitT += dt; this.jumpT += dt;
    this._clocks(dt);
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const moving = this.onGround && speed > 0.5 && !this.isFrozen();
    this.squash = Math.max(0, this.squash - dt * 4);
    const sq = this.squash * 0.35;
    this.body.scale.set(1 + sq * 0.6, 1 - sq + (this.charging && this.selected()?.id === 'soda' ? Math.sin(t * 40) * 0.02 : 0), 1 + sq * 0.6);
    const hu = (t - this.squashAt) / SQUASH_T; // (0.95) a solid hit: flat and wide, then springing back past straight
    if (hu >= 0 && hu < 1) { const k = (1 - hu) ** 2 * Math.cos(hu * 4.6), s = this.body.scale; s.y *= 1 - 0.15 * k; s.x *= 1 + 0.12 * k; s.z *= 1 + 0.12 * k; }
    this.body.position.y = 0;

    // lean into movement, lie flat when slipped, tumble when dodging
    const fwd = forwardOf(this.yaw, _f), right = rightOf(this.yaw, _r);
    const vf = (this.vel.x * fwd.x + this.vel.z * fwd.z) / 8, vr = (this.vel.x * right.x + this.vel.z * right.z) / 8;
    let tiltX = clamp(vf, -1, 1) * 0.08, tiltZ = -clamp(vr, -1, 1) * 0.1;
    if (this.isTripped()) tiltX = -1.45;
    if (this.dashT > 0) { // lean hard into a dash (0.87: whichever way it goes, sideways too)
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (hs > 3) { tiltX = (this.rotten ? 0.85 : 0.45) * (this.vel.x * fwd.x + this.vel.z * fwd.z) / hs; tiltZ = -0.45 * (this.vel.x * right.x + this.vel.z * right.z) / hs; }
      else tiltX = 0.35;
    } else if (this.launchT < 1 && this.blast) tiltX = -0.55 * (this.hitFront ?? 1); // (0.98: blown over backwards, or forwards)
    this.tiltX = damp(this.tiltX, tiltX, this.dashT > 0 ? 30 : 12, dt); this.tiltZ = damp(this.tiltZ, tiltZ, this.dashT > 0 ? 30 : 12, dt);
    // (0.98) A double jump is a whole somersault, a launch pad a slow flip, both about its middle, not its feet; stopped
    // short (a landing, the napkin), what's left of the turn settles.
    let flip = -1;
    if (this.flipT < 0.46) { const u = this.flipT / 0.46; flip = (1 - (1 - u) ** 1.7) * Math.PI * 2; }
    else if (this.launchT < 1.3 && !this.blast && !this.rotten) flip = sstep01((this.launchT - 0.12) / 1.18) * Math.PI * 2;
    if (flip >= 0 && !this.onGround && !this.gliding && this.dashT <= 0) this.flipA = flip;
    else if (this.flipA) { this.tiltX += this.flipA > Math.PI ? this.flipA - Math.PI * 2 : this.flipA; this.flipA = 0; }
    this.pivK = damp(this.pivK, this.flipA ? 1 : 0, this.flipA ? 40 : 14, dt);
    const spin = this.tiltX + this.flipA;
    this.body.rotation.x = spin; this.body.rotation.z = this.tiltZ;
    if (this.pivK > 0.01) { this.body.position.y += (1 - Math.cos(spin)) * this.pivK; this.body.position.z = -Math.sin(spin) * this.pivK; } else this.body.position.z = 0;
    if (this.isTripped()) this.body.position.y += 0.35 + (this.slipT < 0.36 ? 0.55 * Math.sin((this.slipT / 0.36) * Math.PI) : this.slipT < 0.56 ? 0.1 * Math.sin(((this.slipT - 0.36) / 0.2) * Math.PI) : 0); // (0.98: up off its feet, down flat, a bounce)
    // (0.98) which way the legs run: turned to the way it goes (sideways too), and backwards when it backs up
    let hy = 0;
    if (moving) {
      let th = Math.atan2(vr, vf); this.back = Math.abs(th) > (this.back ? 1.45 : 1.95);
      if (this.back) th -= Math.sign(th) * Math.PI;
      hy = -clamp(th, -1.2, 1.2);
    }
    this.hipYaw = damp(this.hipYaw, hy, 11, dt);
    if (!this.isFrozen()) this.walkPhase += dt * (moving ? speed * 1.7 * (this.back ? -1 : 1) : this.turnK * 7);

    // Level of detail: the full model (fingers, eyelids, laces) up close, a 1.5k-vertex one further away.
    const d2 = camera.position.distanceToSquared(this.pos), lodR = this.game.quality.name === 'Low' ? 14 : 22; // (1.3: from 30: the heads and outfits have more to them)
    this.rig.setNear(d2 < lodR * lodR);
    this.armT = Math.max(0, this.armT - dt);
    const food = this.selectedFood();
    const pitch = this.isRemote ? (this.lookPitch || 0) : Math.asin(clamp(this.aimDir.y, -1, 1));
    // (0.53) the pose is worked out only for a Titan in view (the game's own view: game.poseCull, while it
    // draws the match), and further than 45 m only every other frame; a skipped one catches up when posed
    this.poseDt = Math.min(0.25, (this.poseDt || 0) + dt);
    const F = this.game.poseCull, me = this === this.game.player;
    const inView = me || !F || F.intersectsSphere(_poseSph.set(this.pos.x, this.pos.y + 1, this.pos.z, 2.4));
    const due = inView && (me || d2 < 45 * 45 || (this.poseOdd = !this.poseOdd));
    if ((d2 < 140 * 140 || me) && due) {
      const pdt = this.poseDt; this.poseDt = 0;
      this.rig.pose({
        t, phase: this.walkPhase, stride: moving ? clamp(speed / 7.7, 0, 1.3) : this.turnK * 0.3, sprint: speed > 7.3, onGround: this.onGround, vy: this.vel.y,
        gliding: this.gliding, dashing: this.dashT > 0, tripped: this.isTripped(), frozen: this.isFrozen(),
        charging: this.charging, charge: this.charging && food ? clamp(this.chargeT / Math.max(0.2, food.charge || 1), 0, 1) : 0,
        bat: this.batT > 0 ? 1 - this.batT / BAT_T : null, // (0.85: a Cucumber bat swing)
        ult: this.ultA, // (0.90: a super move)
        landT: this.landT, landK: this.landT < 0.45 ? this.landK : 0, hitT: this.hitT, hitK: this.hitK, hitSide: this.hitSide, hitFront: this.hitFront, seed: this.id * 1.73, // (0.93)
        rot: !!this.rotten, // (0.97: Gone Rotten: how the Rotten carry themselves)
        // (0.98)
        hipYaw: this.hipYaw, thrT: this.thrT, style: this.charging ? throwStyle(food?.id || this.heldId) : throwStyle(this.thrId), useT: this.useT, use: this.uMeshId ? toolUse(this.uMeshId) : '', flipT: this.flipT, launchT: this.launchT, blast: this.blast,
        slipT: this.slipT, burning: this.isBurning(), winT: this.winT, dance: this.id % 3, eatU: this._eatU(),
        auto: !!(food && food.auto && this.armT > 0), eating: !!this.eat, shield: this.shieldUp,
        heavy: this.heavy() && !this.shieldUp, holding: !!this.heldMesh, tool: !!this.uMesh && this.uHold === 'grip', toolPalm: !!this.uMesh && this.uHold !== 'grip', pitch: clamp(pitch, -1, 1), hit: this.hitFlash,
      }, pdt);
    }
    this._dashFx(dt, inView && d2 < 60 * 60 && !(me && this.game.firstPerson));
    this.napkin.visible = this.gliding;
    if (this.gliding) this.napkin.rotation.z = Math.sin(t * 3) * 0.08;
    const rooted = this.isRooted();
    this.iceBlock.visible = this.isFrozen() || rooted;
    if (this.iceBlock.visible) this.iceBlock.material.color.set(rooted && !this.isFrozen() ? '#7be07a' : '#d4f1ff');
    if (this.heldMesh) {
      // (0.98) thrown food is gone from the hand, and the next comes up a moment later; a bite is a bite out of it; a
      // super move holds it between both hands, and smashes it to nothing
      const A = this.ultA && this.ultA.id === this.heldId ? this.ultA : null, st = throwStyle(this.heldId), left = A ? ultLeft(A) : 1;
      const up = this.thrT < 0.45 && st !== 'squeeze' && st !== 'quick' && !this.charging && !food?.auto ? clamp((this.thrT - 0.25) / 0.14, 0, 1) : 1, eu = this.eat ? this._eatU() * 3 : 0;
      if (left <= 0) this.regrow = 0; else if (!A) this.regrow = Math.min(1, (this.regrow ?? 1) + dt * 6);
      const k = A ? 1 + (ultSquash(A) - 1) * ultWeight(A) * 0.8 : 1, s = (this.heldS || 0.7) * up * (A ? 1 : this.regrow ?? 1) * (1 - 0.26 * Math.floor(eu + 0.6)) * (this.winT >= 0 ? clamp(1 - this.winT * 5, 0, 1) : 1) * (A && left > 0 ? 0.5 + 0.5 * left : 1);
      this.heldMesh.visible = !this.shieldUp && s > 0.02 && left > 0;
      const o = 1 / Math.sqrt(k); this.heldMesh.scale.set(s * (A?.kind === 'clap' ? k : o), s * (A?.kind === 'clap' ? o : k), s * o); // (a clap flattens it from the sides, a slam from the top)
      const R = this.heldMesh.userData.at ||= this.heldMesh.position.clone(), Q = this.heldMesh.userData.turn ||= this.heldMesh.quaternion.clone(), w = A ? ultWeight(A) * clamp((A.t - 0.02) / 0.1, 0, 1) : 0, lift = A?.kind === 'lift';
      if (w > 0 && inView) { // between the hands: both of them
        this.rig.handAnchorL.updateWorldMatrix(true, false); this.rig.handAnchorR.updateWorldMatrix(true, false);
        _hm.setFromMatrixPosition(this.rig.handAnchorR.matrixWorld);
        if (lift) _hm.y += 0.32; else _hm.add(_hn.setFromMatrixPosition(this.rig.handAnchorL.matrixWorld)).multiplyScalar(0.5); // (a lifted one: up out of the raised fist)
        this.heldMesh.position.copy(R).lerp(this.rig.handAnchorR.worldToLocal(_hm), w);
        this.body.getWorldQuaternion(_hq); if (lift && A.id === 'carrot') _hq.multiply(_UP); this.rig.handAnchorR.getWorldQuaternion(_hr).invert().multiply(_hq); this.heldMesh.quaternion.copy(Q).slerp(_hr, w); // (square to the body; a lifted one tip up)
      } else { this.heldMesh.position.copy(R); this.heldMesh.quaternion.copy(Q); }
    }
    this.shieldMesh.visible = this.shieldUp;
    if (this.shieldUp) { // (0.98) swung up into both palms (it stood out of reach in front of them), and it jolts when it's hit
      this.shK = Math.min(1, (this.shK || 0) + dt * 7);
      if (this.shieldHp < (this.shWas ?? 0) - 0.5) this.shJolt = 1;
      this.shWas = this.shieldHp; this.shJolt = Math.max(0, (this.shJolt || 0) - dt * 6);
      const q = this.shK, u = 1 - (1 - q) ** 3 + 0.12 * Math.sin(Math.PI * q);
      this.shieldMesh.scale.setScalar(0.8 + 1.3 * u); this.shieldMesh.position.set(0, 0.7 + 0.3 * u, 0.75 + 0.42 * u - 0.12 * this.shJolt * Math.cos(this.shJolt * 9)); this.shieldMesh.rotation.z = (1 - u) * 1.2;
    } else this.shK = 0;

    this.hitFlash = Math.max(0, this.hitFlash - dt * 6);
    const burnGlow = this.isBurning() ? 0.25 + 0.15 * Math.sin(t * 20) : 0;
    const rot = this.rotten ? 0.1 + Math.sin(t * 3 + this.id) * 0.04 : 0; // (0.79: Gone Rotten: a mouldy green glow; 0.97: fainter, now their skin is green)
    this.rig.material.emissive.setRGB(this.hitFlash * 0.9 + burnGlow + rot * 0.45, this.hitFlash * 0.9 + burnGlow * 0.3 + rot, this.hitFlash * 0.9);

    // carrot glint while charging
    const glinting = this.charging && this.selected()?.id === 'carrot';
    this.glint.visible = glinting;
    if (glinting) {
      this.handPos(this.glint.position);
      const s = 0.8 + 0.6 * Math.min(1, this.chargeT) + Math.sin(t * 25) * 0.15;
      const d = camera.position.distanceTo(this.glint.position);
      this.glint.scale.setScalar(s * Math.max(1, d / 25));
    }
  }

  _eatU() { const E = this.eat; return E && E.end > E.t0 ? clamp((this.game.time - E.t0) / (E.end - E.t0), 0, 0.999) : 0; } // (how far through what it's eating)

  hide() {
    this.root.visible = false;
    this.glint.visible = false;
  }
}
