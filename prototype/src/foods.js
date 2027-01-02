// The six prototype foods (GDD section 6.2): Tomato, Banana (+ Peel), Carrot, Ice Cube,
// Soda Can and Cheese Wheel. Values follow the GDD's Fresh-tier numbers.
import * as THREE from 'three';
import { FOODS_A } from './food-models-a.js';
import { FOODS_B } from './food-models-b.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weld } from './food-kit.js';
import { launched } from './combat.js';
import { G, groundHeight, rand, forwardOf, raycastWorld, solidAt, table } from './core.js';

// The models themselves (0.94: food-models-a.js, food-models-b.js), one Object3D per use.
const MAKERS = { ...FOODS_A, ...FOODS_B };

// ---------------------------------------------------------------------------
const UP_BIAS = new THREE.Vector3(0, 0.1, 0);
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _s = new THREE.Vector3();
const CUKE_JUICE = [new THREE.Color('#7cc24a'), new THREE.Color('#a8dc6a'), new THREE.Color('#cdeea0')]; // (0.83, 0.84: the Cucumber)
const CUKE_MIST = [new THREE.Color('#dff4c8'), new THREE.Color('#eefbe0')];
const SWING = [new THREE.Color('#ffffff'), new THREE.Color('#e9f8d8')];
export const BAT_T = 0.42; // (0.85) seconds a bat swing takes: wind, swing through, follow round

// (0.49) A carrot that hits a wall, a table or the floor sinks its tip in where it really met the
// surface (the impact is found a step late, up to 0.45 m past or short of it), pointing the way it flew.
function stickIn(p, hit) {
  const m = p.mesh, d = _s.copy(p.vel);
  if (d.lengthSq() < 1e-6) return;
  d.normalize();
  const at = _v2.copy(hit.point);
  if (hit.from) {
    const max = hit.from.distanceTo(p.pos) + 1.5, t = raycastWorld(hit.from, d, max);
    if (t < max) at.copy(hit.from).addScaledVector(d, t);
  }
  const len = 0.65 * (m.scale.z || 1); // half the carrot (its tip is 0.65 m ahead of its middle)
  m.position.copy(at).addScaledVector(d, 0.3 * (m.scale.z || 1) - len); // the tip 0.3 m in
  p.inside = solidAt(at.copy(m.position).addScaledVector(d, len - 0.1), 0.05)?.collider || null; // what it's stuck in
  m.lookAt(at.copy(m.position).sub(d));
}

// Launch speed for a charge fraction c (0..1). Shared with the aim-preview arc.
export function lobSpeed(id, c) {
  const f = FOODS[id];
  return id === 'soda' ? f.speed * (0.75 + 0.25 * c) : f.speed * (0.6 + 0.4 * c); // tomato, ice, jelly, pineapple
}

export function lobDir(actor, out = new THREE.Vector3()) {
  out.copy(actor.aimDir);
  if (!actor.isBot) out.add(UP_BIAS).normalize();
  return out;
}

function lobVel(actor, speed) {
  return lobDir(actor).multiplyScalar(speed);
}

function stampAtGround(game, p, radius, state, dur, opts) {
  const gy = groundHeight(p.x, p.z, p.y + 0.5);
  if (p.y - gy > 2.5) return false;
  game.surface.stamp(p.x, gy, p.z, radius, state, dur, game.time, opts);
  return gy;
}

export const FOODS = table({
  tomato: {
    name: 'Tomato', role: 'Splash · slows', maxStack: 4, give: 2, weight: 36, // (0.95: a little rarer, was 42: with armed bots a fifth of all food damage was tomatoes)
    // (0.95) a little slower to throw again (was 0.22): it beat every rarer food; the cucumber, chili and cookie quicker
    profile: 'lob', charge: 0.25, speed: 30, recovery: 0.28, radius: 0.4, dmg: 25, verb: "tomato'd",
    hint: 'Hold to power up, release to lob. Victims drip a slick trail.',
    altName: 'Tomato Dash', altLabel: 'Tomato Dash: tackle forward for half a dash\'s stamina; hit a Titan or a wall and a second tomato bursts in a big splat (3 s)', altCd: 3,
    alt(a, game) { return game.abilities.tomatoDash(a); },
    release(a, c, game) {
      game.projectiles.launch({ food: 'tomato', owner: a, pos: a.handPos(), vel: lobVel(a, lobSpeed('tomato', c)), spin: 8 });
      a.consume(1);
      game.sfx.play('throw', a.pos);
    },
    impact(p, hit, game) {
      const pt = hit.point;
      if (hit.actor) {
        game.damage(hit.actor, 25, p.owner, 'tomato');
        hit.actor.addSticky(0.2, 3); hit.actor.juice(5);
      }
      game.splash(pt, 4, 10, p.owner, 'tomato', {
        exclude: hit.actor || hit.blockedBy,
        onHit: (act) => { if (act !== p.owner) { act.addSticky(0.2, 3); act.juice(3); } },
      });
      game.world.paintSplat(pt.x, pt.y, pt.z, 4.2, 'tomato'); // big juicy splat
      stampAtGround(game, pt, 3, 'slick', 5);
      if (game.world.onBurner(pt)) game.sfx.play('sizzle', pt);
      game.fx.burst('tomato', pt, 1.5);
      game.sfx.play('splat', pt);
      return true;
    },
  },

  banana: {
    name: 'Banana', role: 'Boomerang · heal', maxStack: 2, give: 1, weight: 18,
    // (0.58) a real boomerang: fast, a long way out almost dead straight (a slight drift), slowing at the far end,
    // then straight back to your hand. reach: how far out, in seconds of its starting speed (38 m/s: about 42 m)
    profile: 'return', charge: 0, speed: 38, curve: 0.12, reach: 1.1, recovery: 0.7, radius: 0.4, pierce: true, verb: 'boomeranged',
    altLabel: 'Eat: +30 HP, keep the peel',
    hint: 'Flies fast and far, almost straight, and comes back. Catch it to throw again (it bruises: 3 throws max).',
    release(a, c, game) {
      const dir = a.isBot ? a.aimDir.clone() : _v.subVectors(a.aimPoint, a.handPos()).normalize().clone();
      dir.y = Math.max(-0.08, Math.min(0.25, dir.y)); // boomerangs fly flat
      dir.normalize();
      const curve = this.curve;
      const slot = a.selected();
      const bruise = (slot && slot.bruise) || 0;
      game.projectiles.launch({ food: 'banana', owner: a, pos: a.handPos(), vel: dir.multiplyScalar(this.speed), gravity: 0, life: 4.5, curve, spin: 18, bruise });
      a.consume(1);
      game.sfx.play('whirr', a.pos);
    },
    impact(p, hit, game) {
      if (hit.actor) {
        const out = p.phase === 'out';
        game.damage(hit.actor, out ? 22 : 12, p.owner, 'banana');
        hit.actor.knock(_v2.copy(p.vel).setY(0).normalize().multiplyScalar(4).setY(2));
        game.fx.burst('banana', hit.point);
        game.sfx.play('thud', hit.point, 0.8);
        return false; // keeps flying
      }
      if (hit.world && hit.top) { // skim off floors and tabletops instead of stopping (a little slower each time)
        p.pos.y = hit.point.y + 0.5;
        p.vel.y = Math.abs(p.vel.y) * 0.4 + 1;
        p.speed *= 0.95;
        return false;
      }
      // (0.58) a wall: it bounces off and heads home, a third slower each time (out or back: on the way home a
      // wall in the way can bounce it back and forth). Its third bounce, or too slow to fly: it drops below
      // as a pickup anyone can grab.
      p.bounceN = (p.bounceN || 0) + 1; p.speed *= 0.65;
      if (p.bounceN < 3 && p.speed >= 12) {
        if (p.phase === 'out') { p.phase = 'back'; p.hitSet.clear(); }
        if (hit.from) p.pos.copy(hit.from);
        p.vel.multiplyScalar(-1).setLength(p.speed * 0.6);
        game.fx.burst('banana', hit.point, 0.5); game.sfx.play('thud', hit.point, 0.6);
        return false;
      }
      game.items.share(p.owner, 'banana', 1, hit.point);
      game.sfx.play('thud', hit.point, 0.6);
      return true;
    },
    alt(a, game) {
      a.startEat(1.0, () => {
        a.heal(30);
        a.consume(1);
        a.give('peel', 1);
        game.sfx.play('eat', a.pos);
      });
    },
  },

  peel: {
    name: 'Banana Peel', role: 'Trip trap', maxStack: 2, give: 1, weight: 0,
    profile: 'place', charge: 0, recovery: 0.4, verb: 'slipped up',
    hint: 'Click to drop it at your feet. Enemies who step on it slip.',
    release(a, c, game) {
      const f = forwardOf(a.yaw, _v);
      let pos = a.pos.clone().addScaledVector(f, 1.6);
      pos.y = groundHeight(pos.x, pos.z, a.pos.y + 0.6);
      pos = game.utensils?.trap(a, pos) || pos; // a utensil may throw it further or add a zone
      game.items.addTrap(a, pos);
      a.consume(1);
      game.sfx.play('thud', pos, 0.4);
    },
  },

  carrot: {
    name: 'Carrot', role: 'Sniper', maxStack: 4, give: 2, weight: 28,
    profile: 'line', charge: 1.6, speed: 210, recovery: 0.9, radius: 0.18, verb: 'sniped', zoom: 1, chargeSlow: 0.6, // (0.85: zoom and slow while charging: the carrot all the way, the cucumber a little)
    hint: 'Hold to zoom and charge. Face hits deal x1.75. Your glint gives you away.',
    altName: 'Teleport', altLabel: 'Teleport: wind up (a hit cancels it), then throw a slow carrot and warp to where it lands (uses 3, 6 s)', altCd: 6,
    alt(a, game) { return game.abilities.teleportStart(a); },
    release(a, c, game) {
      const from = a.handPos();
      const dir = a.isBot ? a.aimDir.clone() : _v.subVectors(a.aimPoint, from).normalize().clone();
      const speed = this.speed * (0.28 + 0.72 * c * c); // a full charge is much faster than a quick flick
      game.projectiles.launch({ food: 'carrot', owner: a, pos: from, vel: dir.multiplyScalar(speed), gravity: 0.3, radius: 0.18, charge: c, orient: true, life: 4 });
      a.consume(1);
      game.sfx.play('throw', a.pos, 1.2);
    },
    impact(p, hit, game) {
      if (hit.actor) {
        const dmg = Math.round(55 * (0.6 + 0.4 * p.charge) * (hit.head ? 1.75 : 1));
        game.damage(hit.actor, dmg, p.owner, 'carrot', { head: hit.head, shot: true });
        game.fx.burst('carrot', hit.point);
        game.sfx.play('crunch', hit.point);
        return true;
      }
      game.fx.burst('carrot', hit.point);
      game.sfx.play('crunch', hit.point, 0.6);
      if (hit.world) {
        stickIn(p, hit);
        game.items.stickDecor(p, 8);
        p.keepMesh = true;
      }
      return true;
    },
  },

  ice: {
    name: 'Ice Cube', role: 'Freeze · rink', maxStack: 3, give: 2, weight: 15,
    profile: 'lob', charge: 0.2, speed: 26, recovery: 0.3, radius: 0.35, verb: 'iced',
    hint: 'Direct hit freezes (longer if Wet). Ground hit makes an ice rink.',
    altName: 'Ice Storm', altLabel: 'Ice Storm: throw a ball of 3 ice cubes; a whirlwind pulls enemies in and slows them (uses 3, 8 s)', altCd: 8,
    alt(a, game) { return game.abilities.iceStorm(a); },
    release(a, c, game) {
      game.projectiles.launch({ food: 'ice', owner: a, pos: a.handPos(), vel: lobVel(a, lobSpeed('ice', c)), spin: 6 });
      a.consume(1);
      game.sfx.play('throw', a.pos);
    },
    impact(p, hit, game) {
      const pt = hit.point;
      game.fx.burst('ice', pt);
      if (hit.actor) {
        game.damage(hit.actor, 10, p.owner, 'ice');
        if (hit.actor.alive) {
          const dur = hit.actor.isWet() ? 1.8 : 1.2;
          if (hit.actor.applyHardCC('frozen', dur)) game.sfx.play('freeze', pt);
        }
        return true;
      }
      if (game.world.onBurner(pt)) { // Fire + Ice = steam
        game.fx.burst('steam', pt);
        game.sfx.play('sizzle', pt, 1.3);
        return true;
      }
      if (hit.world && hit.top) {
        stampAtGround(game, pt, 6, 'ice', 8, { visual: 'ice', owner: p.owner });
      }
      game.sfx.play('shatter', pt, 0.7);
      return true;
    },
  },

  soda: {
    name: 'Soda Can', role: 'Blast · rocket jump', maxStack: 2, give: 1, weight: 14,
    profile: 'lob', charge: 1.2, speed: 24, recovery: 0.35, radius: 0.3, verb: 'fizzed',
    altName: 'Mega Jump', altLabel: 'Mega Jump: from the ground, rocket sky-high and blast everyone close by (uses 1, 5 s)', altCd: 5,
    hint: 'Hold to shake: a longer shake means a bigger blast. Blasts knock you back too.',
    release(a, c, game) {
      game.projectiles.launch({ food: 'soda', owner: a, pos: a.handPos(), vel: lobVel(a, lobSpeed('soda', c)), spin: 10, charge: c });
      a.consume(1);
      game.sfx.play('throw', a.pos);
    },
    impact(p, hit, game) {
      const pt = hit.point, c = p.charge;
      const dmg = 20 + 20 * c, r = 3 + 1.5 * c, force = 12 + 8 * c;
      game.explode(pt, r, dmg, p.owner, 'soda', force); // (0.86: it passed the Titan it hit as the shake, which broke screen shake for good)
      stampAtGround(game, pt, 5.5, 'sticky', 6, { slow: 0.3, visual: 'soda' });
      game.world.paintSplat(pt.x, pt.y, pt.z, 5, 'soda');
      game.fx.burst('soda', pt, 0.8 + 0.5 * c);
      game.sfx.play('boom', pt, 0.8 + 0.4 * c);
      game.sfx.play('fizz', pt);
      return true;
    },
    alt(a, game) { return game.abilities.megaJump(a); },
  },

  cheese: {
    name: 'Cheese Wheel', role: 'Shield · ram', maxStack: 1, give: 1, weight: 13, heavy: true,
    profile: 'roll', charge: 0, speed: 22, recovery: 0.8, radius: 0.75, pierce: true, verb: 'rolled over',
    shieldHp: 150, shieldCost: 25,
    altLabel: 'Raise the 150 HP shield (25 stamina) or lower it',
    hint: 'Right-click to push it as a shield. Click to launch it as a rolling ram.',
    release(a, c, game) {
      const d = a.aimDir.clone().setY(0);
      if (d.lengthSq() < 1e-4) forwardOf(a.yaw, d);
      d.normalize();
      const pos = a.pos.clone().addScaledVector(d, 1.4);
      pos.y += 0.8;
      game.projectiles.launch({ food: 'cheese', owner: a, pos, vel: d.multiplyScalar(this.speed).setY(1), gravity: 1, radius: 0.75, life: 7, roll: true });
      a.shieldUp = false;
      a.consume(1);
      game.sfx.play('thud', a.pos);
    },
    impact(p, hit, game) {
      if (hit.actor) {
        game.damage(hit.actor, 40, p.owner, 'cheese');
        const s = p.x?.mb ? 0.35 : 1; // a Knife-diced cheese ball
        const k = _v2.copy(p.vel).setY(0).normalize().multiplyScalar(14 * s).setY(6 * s);
        hit.actor.knock(k); if (hit.actor !== p.owner) launched(hit.actor, k.y, game.time, 'cheese'); // (0.95)
        game.fx.burst('cheese', hit.point, 0.6);
        game.sfx.play('thud', hit.point, 1.3);
        return false;
      }
      return false;
    },
    expire(p, game) {
      const s = p.x?.mb ? 0.45 : 1; // a Knife-diced cheese ball melts a smaller puddle
      game.fx.burst('cheese', p.pos, s);
      stampAtGround(game, p.pos, 2.5 * s, 'sticky', 4, { slow: 0.35, visual: 'melt' });
      game.world.paintSplat(p.pos.x, p.pos.y - 0.75 * s, p.pos.z, 2 * s, 'cheese');
      game.sfx.play('thud', p.pos, 0.6);
    },
    alt(a, game) {
      if (a.shieldUp) { a.shieldUp = false; game.sfx.play('shield', a.pos, 0.4); return; }
      if (game.time < a.shieldBrokenUntil) { // a melted shield needs a moment before the next one goes up
        if (!a.isBot) game.hud.toast(`Shield ready in ${Math.ceil(a.shieldBrokenUntil - game.time)} s`);
        return;
      }
      if (!a.spendStamina(this.shieldCost)) { if (!a.isBot) game.hud.toast('Too tired to raise the shield'); return; }
      a.shieldUp = true;
      game.sfx.play('shield', a.pos, 0.6);
    },
  },
  // ---------------------------------------------------------------- added in prototype 0.6
  blueberry: {
    name: 'Blueberries', role: 'Rapid fire', maxStack: 240, give: 40, weight: 26,
    profile: 'auto', auto: true, charge: 0, speed: 75, gravity: 0.25, recovery: 1 / 12, radius: 0.13, dmg: 5, verb: 'berry-blasted',
    hint: 'Hold to fire about 12 berries a second. Aim drifts the longer you hold, so fire in bursts.',
    altName: 'Berry Spiral', altLabel: 'Berry Spiral: 2 s of berries spiralling out in every direction (uses 30, 7 s)', altCd: 7,
    alt(a, game) { return game.abilities.berrySpiral(a); },
    ammo: () => rollAmmo() * 6, // they come by the handful: 24-90 berries per pickup
    release(a, c, game) {
      const from = a.handPos();
      const dir = a.isBot ? a.aimDir.clone() : _v.subVectors(a.aimPoint, from).normalize().clone();
      // spray grows while the trigger is held and settles when you let go
      const t = game.time;
      a.berryHeat = Math.min(1, Math.max(0, (a.berryHeat || 0) - (t - (a.berryLast || 0)) * 2) + 0.12);
      a.berryLast = t;
      const s = 0.012 + 0.05 * a.berryHeat;
      dir.x += rand(-s, s); dir.y += rand(-s, s); dir.z += rand(-s, s);
      dir.normalize();
      game.projectiles.launch({ food: 'berry', owner: a, pos: from, vel: dir.multiplyScalar(this.speed), gravity: 0.25, radius: 0.13, life: 2.5, orient: false, spin: 12 });
      a.consume(1);
      if (Math.random() < 0.5) game.sfx.play('berry', a.pos, a === game.player ? 0.6 : 0.4);
    },
  },
  berry: { // one blueberry in flight (not a pickup)
    name: 'Blueberry', hidden: true, profile: 'line', radius: 0.13, dmg: 5, verb: 'berry-blasted',
    impact(p, hit, game) {
      if (hit.actor) {
        game.damage(hit.actor, 5, p.owner, 'blueberry', { head: hit.head, shot: true });
        game.fx.burst('berry', hit.point, 0.5);
        return true;
      }
      game.world.paintSplat(hit.point.x, hit.point.y, hit.point.z, 0.5, 'berry');
      game.fx.burst('berry', hit.point, 0.3);
      return true;
    },
  },

  // ---------------------------------------------------------------- added in prototype 0.2
  grapes: {
    name: 'Grapes', role: 'Scatter shot · juice', maxStack: 2, give: 1, weight: 10,
    profile: 'spray', charge: 0, speed: 45, gravity: 0.6, recovery: 0.4, radius: 0.16, dmg: 7, verb: 'grape-shot',
    altName: 'Juice Ball', altLabel: 'Juice Ball: throw a giant ball of juice; its puddle slows everyone in it (uses 1, 4 s)', altCd: 4,
    hint: 'Fires 8 bouncing grapes in a cone. Deadly up close.',
    release(a, c, game) {
      const from = a.handPos();
      const base = a.isBot ? a.aimDir.clone() : _v.subVectors(a.aimPoint, from).normalize().clone();
      for (let i = 0; i < 8; i++) {
        const d = base.clone();
        d.x += rand(-0.1, 0.1); d.y += rand(-0.07, 0.07); d.z += rand(-0.1, 0.1);
        d.normalize().multiplyScalar(this.speed * rand(0.9, 1.05));
        game.projectiles.launch({ food: 'grape', owner: a, pos: from, vel: d, gravity: 0.6, radius: 0.16, life: 2, bounces: 1, spin: 6 });
      }
      a.consume(1);
      game.sfx.play('throw', a.pos, 1.1);
    },
    alt(a, game) { return game.abilities.juiceBall(a); },
  },
  grape: { // a single grape pellet (not a pickup)
    name: 'Grape', hidden: true, profile: 'spray', radius: 0.16, dmg: 7, verb: 'grape-shot',
    impact(p, hit, game) {
      if (hit.actor) {
        game.damage(hit.actor, 7, p.owner, 'grapes', { shot: true });
        if (hit.actor.slowAmount() < 0.3) hit.actor.addSticky(0.1, 1.5); // grape splats stack to 30%
        game.fx.burst('grape', hit.point, 0.4);
        game.sfx.play('hit', hit.point, 0.3);
        return true;
      }
      if (hit.world && hit.top && p.bounces > 0) {
        p.bounces--;
        p.pos.y = hit.point.y + 0.2;
        p.vel.y = Math.abs(p.vel.y) * 0.5 + 2; p.vel.x *= 0.7; p.vel.z *= 0.7;
        return false;
      }
      game.world.paintSplat(hit.point.x, hit.point.y, hit.point.z, 1.1, 'grape');
      game.fx.burst('grape', hit.point, 0.3);
      return true;
    },
  },

  chili: {
    name: 'Chili Pepper', role: 'Homing · burn', maxStack: 3, give: 2, weight: 9,
    profile: 'seek', charge: 0, speed: 32, recovery: 1.32, radius: 0.25, dmg: 7, verb: 'torched',
    hint: 'Locks onto the Titan nearest your crosshair and sets them on fire. Water puts it out. Careful: 3 in 10 are so hot you catch fire too.',
    altName: 'Flamethrower', altLabel: 'Flamethrower: very close range; the flames stay burning on the ground (uses 1, 7 s)', altCd: 7,
    alt(a, game) { return game.abilities.flamethrower(a); },
    release(a, c, game) {
      const target = a.isBot ? a.botTarget : game.lockTarget(a);
      const dir = a.isBot ? a.aimDir.clone() : _v.subVectors(a.aimPoint, a.handPos()).normalize().clone();
      game.projectiles.launch({ food: 'chili', owner: a, pos: a.handPos(), vel: dir.multiplyScalar(this.speed), gravity: 0, life: 3, orient: true, seek: target || null, turn: 1.5 });
      a.consume(1);
      game.sfx.play('whirr', a.pos);
      game.abilities.spicy(a); // 30%: too hot to handle
    },
    impact(p, hit, game) {
      if (hit.actor) {
        game.damage(hit.actor, 7, p.owner, 'chili'); // (0.83: was 15)
        hit.actor.burn(4, p.owner, 'chili');
        game.sfx.play('sizzle', hit.point);
      }
      game.fx.burst('fire', hit.point);
      game.world.paintSplat(hit.point.x, hit.point.y, hit.point.z, 1.2, 'chili');
      return true;
    },
  },

  cookie: {
    name: 'Cookie', role: 'Auto-seeker', maxStack: 3, give: 2, weight: 9,
    profile: 'seek', charge: 0, speed: 13, recovery: 0.85, radius: 0.4, dmg: 18, verb: 'cookied',
    hint: 'Hunts the nearest enemy on its own. Any food thrown at it knocks it out of the air.',
    altName: 'Sugar Rush', altLabel: 'Sugar Rush: refill your stamina (uses 1, 12 s)', altCd: 12,
    alt(a, game) {
      a.stamina = 100; a.staminaFlash = 0;
      a.consume(1);
      if (!(a === game.player && game.firstPerson)) game.fx.burst('crumb', a.center(_v)); // (0.98: in your own view they burst from between your palms: viewmodel.js)
      game.sfx.play('crunch', a.pos, 0.8);
      if (!a.isBot) game.hud.toast('Sugar rush: stamina full');
    },
    release(a, c, game) {
      const mine = game.projectiles.list.filter((p) => p.food === 'cookie' && p.owner === a && !p.done);
      const cake = game.arena.cakeMode; // (1.6: quicker, and more of them, after the bugs)
      if (mine.length >= (cake ? 6 : 2)) { mine[0].done = true; game.fx.burst('crumb', mine[0].pos); if (game.online) game.net?.event('ck', mine[0].ck, ...(a === game.player ? [] : [a.id])); } // max 2 cookies in the air (1.9.2: the others are told)
      const dir = a.aimDir.clone(); dir.y = Math.max(dir.y, 0.15); dir.normalize();
      game.projectiles.launch({ food: 'cookie', owner: a, pos: a.handPos(), vel: dir.multiplyScalar(this.speed * (cake ? 1.7 : 1)), gravity: 0, life: 12, spin: 5, seek: game.nearestEnemy(a, 30), turn: cake ? 5 : 1.6, retarget: 30, shootable: !cake });
      a.consume(1);
      game.sfx.play('throw', a.pos);
    },
    impact(p, hit, game) {
      if (hit.actor) game.damage(hit.actor, 18, p.owner, 'cookie');
      stampAtGround(game, hit.point, 3, 'sticky', 4, { slow: 0.2, visual: 'crumbs' });
      game.fx.burst('crumb', hit.point);
      game.sfx.play('crunch', hit.point);
      return true;
    },
  },

  watermelon: {
    name: 'Watermelon', role: 'Heavy rolling bomb', maxStack: 1, give: 1, weight: 6, heavy: true,
    profile: 'roll', charge: 0, speed: 19, recovery: 1.0, radius: 0.8, pierce: true, dmg: 50, verb: 'flattened',
    hint: 'Heavy to carry. Roll it at Titans: it crushes them and bursts into bouncing chunks.',
    altName: 'Melon Smash', altLabel: 'Melon Smash: in mid-air, slam down; the higher you fall from, the bigger the hit (uses 1, 3 s)', altCd: 3,
    alt(a, game) { return game.abilities.melonSmash(a); },
    release(a, c, game) {
      const d = a.aimDir.clone().setY(0);
      if (d.lengthSq() < 1e-4) forwardOf(a.yaw, d);
      d.normalize();
      const pos = a.pos.clone().addScaledVector(d, 1.6); pos.y += 0.9;
      game.projectiles.launch({ food: 'watermelon', owner: a, pos, vel: d.multiplyScalar(this.speed).setY(1), gravity: 1, radius: 0.8, life: 7, roll: true });
      a.consume(1);
      game.sfx.play('thud', a.pos, 1.3);
    },
    impact(p, hit, game) {
      if (!hit.actor) return false;
      const sp = Math.hypot(p.vel.x, p.vel.z);
      game.damage(hit.actor, sp > 6 ? 50 : 25, p.owner, 'watermelon');
      const k = p.x?.mb ? 0.35 : 1; // a Knife-diced mini melon
      hit.actor.knock(_v2.copy(p.vel).setY(0).normalize().multiplyScalar(16 * k).setY(7 * k)); if (hit.actor !== p.owner) launched(hit.actor, 7 * k, game.time, 'watermelon'); // (0.95)
      this.split(p, game);
      return true;
    },
    expire(p, game) { this.split(p, game); },
    split(p, game) {
      const mini = !!p.x?.mb; // a Knife-diced mini melon just bursts
      game.fx.burst('melon', p.pos, mini ? 0.5 : 1.4);
      game.world.paintSplat(p.pos.x, p.pos.y - 0.8 * (mini ? 0.4 : 1), p.pos.z, mini ? 2 : 5.5, 'melon');
      stampAtGround(game, p.pos, mini ? 1.3 : 3, 'slick', 5);
      game.sfx.play('splat', p.pos, mini ? 0.7 : 1.5);
      if (mini) return;
      game.sfx.play('thud', p.pos, 1.2);
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + rand(-0.4, 0.4);
        game.projectiles.launch({ food: 'melonchunk', owner: p.owner, local: true, ...(game.arena.perks ? { turret: p.turret, big: p.big } : {}), pos: p.pos.clone().setY(p.pos.y + 0.3), vel: new THREE.Vector3(Math.cos(ang) * 9, 8, Math.sin(ang) * 9), gravity: 1, radius: 0.35, life: 3, spin: 9, bounces: 1 });
      }
    },
  },
  melonchunk: {
    name: 'Melon chunk', hidden: true, profile: 'lob', radius: 0.35, dmg: 15, verb: 'flattened',
    impact(p, hit, game) {
      if (hit.actor) { game.damage(hit.actor, 15, p.owner, 'watermelon'); game.fx.burst('melon', hit.point, 0.4); return true; }
      if (hit.world && hit.top && p.bounces > 0) { p.bounces--; p.pos.y = hit.point.y + 0.4; p.vel.y = Math.abs(p.vel.y) * 0.45 + 2; return false; }
      game.fx.burst('melon', hit.point, 0.3);
      return true;
    },
  },

  cheesechunk: { // a utensil-cut piece of cheese wheel (not a pickup)
    name: 'Cheese chunk', hidden: true, profile: 'lob', radius: 0.32, dmg: 14, verb: 'rolled over',
    impact(p, hit, game) {
      if (hit.actor) {
        game.damage(hit.actor, 14, p.owner, 'cheese');
        hit.actor.addSticky(0.15, 1.5);
        game.fx.burst('cheese', hit.point, 0.5);
        game.sfx.play('thud', hit.point, 0.6);
        return true;
      }
      if (hit.world && hit.top) stampAtGround(game, hit.point, 1.6, 'sticky', 3, { slow: 0.25, visual: 'melt' });
      game.world.paintSplat(hit.point.x, hit.point.y, hit.point.z, 1.2, 'cheese');
      game.fx.burst('cheese', hit.point, 0.3);
      return true;
    },
  },
  bananaslice: { // a utensil-cut slice of banana (not a pickup)
    name: 'Banana slice', hidden: true, profile: 'line', radius: 0.22, dmg: 9, verb: 'boomeranged',
    impact(p, hit, game) {
      if (hit.actor) {
        game.damage(hit.actor, 9, p.owner, 'banana');
        hit.actor.knock(_v2.copy(p.vel).setY(0).normalize().multiplyScalar(2.5).setY(1));
        game.fx.burst('banana', hit.point, 0.4);
        game.sfx.play('thud', hit.point, 0.5);
        return true;
      }
      if (hit.world && hit.top) stampAtGround(game, hit.point, 1.3, 'slick', 3); // squashed banana is slippery
      game.world.paintSplat(hit.point.x, hit.point.y, hit.point.z, 0.9, 'banana');
      game.fx.burst('banana', hit.point, 0.3);
      return true;
    },
  },
  cukeslice: { // (0.84) a utensil-cut slice of cucumber (not a pickup): a hit and a small pop of juice, no rocket
    name: 'Cucumber slice', hidden: true, profile: 'line', radius: 0.2, dmg: 9, verb: 'cucumbered',
    impact(p, hit, game) {
      const pt = hit.point;
      if (hit.actor) {
        game.damage(hit.actor, 9, p.owner, 'cucumber');
        hit.actor.knock(_v2.copy(p.vel).setY(0).normalize().multiplyScalar(3).setY(1.2));
        game.sfx.play('splat', pt, 0.5);
      } else game.world.paintSplat(pt.x, pt.y, pt.z, 1, 'cucumber');
      game.fx.burst('cukeslice', pt, 1);
      return true;
    },
  },
  pinechunk: { // a utensil-cut chunk of pineapple (not a pickup)
    name: 'Pineapple chunk', hidden: true, profile: 'lob', radius: 0.3, dmg: 12, verb: 'spiked',
    impact(p, hit, game) {
      if (hit.actor) {
        game.damage(hit.actor, 12, p.owner, 'pineapple');
        game.fx.burst('pine', hit.point, 0.5);
        game.sfx.play('hit', hit.point, 0.5);
        return true;
      }
      // every other chunk leaves a little patch of spikes
      if (hit.world && hit.top && p.x?.sp) {
        const gy = groundHeight(hit.point.x, hit.point.z, hit.point.y + 0.5);
        game.addSpikeField(new THREE.Vector3(hit.point.x, gy, hit.point.z), 1.8, 3, 6, p.owner);
      }
      game.world.paintSplat(hit.point.x, hit.point.y, hit.point.z, 0.9, 'banana');
      game.fx.burst('pine', hit.point, 0.4);
      return true;
    },
  },

  // ---------------------------------------------------------------- ability foods (0.31), never pickups
  icestorm: { // the Ice Storm ball: a whirlwind where it lands
    name: 'Ice Storm', hidden: true, profile: 'lob', radius: 0.75, dmg: 18, verb: 'iced',
    fly(p, game, dt) {
      if (Math.random() < dt * 40) game.fx.spray('chunks', p.pos, 1, { speed: 2, up: 1, colors: [new THREE.Color('#e8f8ff'), new THREE.Color('#aee4ff')], size: 0.12, life: 0.5 });
    },
    impact(p, hit, game) {
      if (hit.actor) game.damage(hit.actor, 18, p.owner, 'storm');
      const pt = hit.point, gy = groundHeight(pt.x, pt.z, pt.y + 1);
      game.abilities.addVortex(new THREE.Vector3(pt.x, gy, pt.z), p.owner);
      game.sfx.play('shatter', pt, 1.4);
      return true;
    },
  },
  juiceball: { // the Juice Ball: a big slowing puddle
    name: 'Juice Ball', hidden: true, profile: 'lob', radius: 0.8, dmg: 20, verb: 'juiced',
    fly(p, game, dt) {
      if (Math.random() < dt * 30) game.fx.spray('blobs', p.pos, 1, { speed: 1, up: 0.5, colors: [new THREE.Color('#7a2a9a'), new THREE.Color('#b05be0')], size: 0.14, life: 0.6 });
    },
    impact(p, hit, game) {
      if (hit.actor) { game.damage(hit.actor, 20, p.owner, 'juice'); hit.actor.addSticky(0.3, 3); }
      game.abilities.juicePuddle(hit, p.owner);
      return true;
    },
  },
  tpcarrot: { // the Teleport carrot: its thrower warps to where it lands
    name: 'Teleport Carrot', hidden: true, profile: 'line', radius: 0.24, dmg: 18, verb: 'carrot-warped',
    fly(p, game, dt) {
      if (Math.random() < dt * 50) game.fx.spray('blobs', p.pos, 1, { speed: 1.5, up: 0.5, colors: [new THREE.Color('#c77dff'), new THREE.Color('#f3c4ff')], size: 0.1, life: 0.5, grav: -0.2 });
    },
    impact(p, hit, game) {
      if (hit.actor) game.damage(hit.actor, 18, p.owner, 'warp');
      game.abilities.teleportTo(p, hit);
      return true;
    },
    expire(p, game) { game.abilities.teleportTo(p, null); },
  },

  pineapple: {
    name: 'Pineapple', role: 'Sticky spike grenade', maxStack: 1, give: 1, weight: 6,
    profile: 'lob', charge: 0.25, speed: 26, recovery: 0.45, radius: 0.45, dmg: 35, verb: 'spiked',
    hint: 'Sticks to whatever it hits, then bursts into a spike field. Dash or get wet to shake it off.',
    altName: 'Spike Line', altLabel: 'Spike Line: giant spikes burst up one by one ahead of you; one coming up under a Titan throws them (uses 1, 6 s)', altCd: 6,
    alt(a, game) { return game.abilities.spikeLine(a); },
    release(a, c, game) {
      game.projectiles.launch({ food: 'pineapple', owner: a, pos: a.handPos(), vel: lobVel(a, lobSpeed('pineapple', c)), spin: 7, fuse: 2 });
      a.consume(1);
      game.sfx.play('throw', a.pos);
    },
    impact(p, hit, game) {
      // stick to a Titan or a surface; the projectile system runs the fuse
      if (hit.actor) { p.attached = hit.actor; game.floatText(hit.actor, 'PINEAPPLE!', 'slip'); }
      else { p.stuck = true; p.pos.copy(hit.point); if (hit.top) p.pos.y += 0.4; }
      p.vel.set(0, 0, 0);
      game.sfx.play('thud', hit.point, 0.7);
      return false;
    },
    detonate(p, game) {
      const pt = p.pos.clone();
      game.explode(pt, 3, 35, p.owner, 'pineapple', 7);
      const gy = groundHeight(pt.x, pt.z, pt.y + 0.5);
      game.addSpikeField(new THREE.Vector3(pt.x, gy, pt.z), 5, 5, 8, p.owner);
      game.fx.burst('pine', pt);
      game.sfx.play('boom', pt, 0.9);
    },
  },

  // (0.83, 0.84) The Cucumber: a rocket launcher. It flies straight (a touch of drop) at a medium speed, twisting
  // like a dart and spraying a fine trail of cucumber juice, and bursts big wherever it hits: a pickle-juice
  // blast that hurts and throws everyone in it, you too if you're in it (half the damage: rocket jumps
  // hurt). Cut up by a utensil it's slices, not more rockets (cukeslice). Its alt is a baseball-bat swing:
  // whoever is right in front of you takes a hit and flies.
  cucumber: {
    name: 'Cucumber', role: 'Rocket launcher · bat', maxStack: 4, give: 2, weight: 7,
    profile: 'line', charge: 1, speed: 52, gravity: 0, recovery: 0.75, radius: 0.28, dmg: 30, verb: 'cucumbered', zoom: 0.4, chargeSlow: 0.75,
    ammo: () => 2 + Math.floor(Math.random() * 3),
    hint: 'Hold to charge, like the carrot: a full charge flies fast and blasts big. The farther it flies, the bigger it gets: more damage, a wider blast. It flies dead straight, and its blast hurts you too if you\'re close.',
    altName: 'Bat Swing', altLabel: 'Bat Swing: swing it like a baseball bat: whoever is right in front of you takes a hit and goes flying (3 s)', altCd: 3,
    // (0.85) a quick flick is a slow rocket and a small blast; a full charge (1 s) a fast one and the full blast
    // (1.2) and it swells as it flies: after 60 m the blast is 75% wider (k: 0 at the hand, 1 there)
    // (1.2.2) A full hit does 38 up close and 53 from 60 m, next to the carrot's 55 (it was 55 and 101: half a Titan's health, in a blast nobody could get out of)
    far: (p) => Math.min(1, (p.flown || 0) / 60),
    blast: (c, k = 0) => ({ r: (3.5 + 2 * c) * (1 + 0.75 * k), dmg: (16 + 14 * c) * (1 + 0.4 * k), force: (11 + 6 * c) * (1 + 0.3 * k), self: 0.5 }),
    release(a, c, game) {
      const from = a.handPos();
      const dir = a.isBot ? a.aimDir.clone() : _v.subVectors(a.aimPoint, from).normalize().clone();
      const speed = this.speed * (0.35 + 0.65 * c * c); // (18 m/s flicked, 52 m/s fully charged)
      game.projectiles.launch({ food: 'cucumber', owner: a, pos: from, vel: dir.multiplyScalar(speed), gravity: 0, radius: 0.28, orient: true, spin: 14, life: 6, charge: c }); // (dead straight)
      a.consume(1);
      game.sfx.play('whirr', a.pos, 0.8 + 0.4 * c); game.sfx.play('fizz', a.pos, 0.35);
      game.fx.spray('blobs', from, 5, { speed: 2.5, up: 1, colors: CUKE_JUICE, size: 0.07, life: 0.35 }); // (a little squirt as it leaves)
    },
    fly(p, game, dt) { // a fine trail of juice droplets and a pale green mist
      const k = this.far(p);
      if (Math.random() < dt * 40) game.fx.spray('blobs', p.pos, 1, { speed: 0.8 + k, up: 0.4, colors: CUKE_JUICE, size: 0.08 + 0.09 * k, life: 0.5 });
      if (Math.random() < dt * (14 + 22 * k)) game.fx.spray('puffs', p.pos, 1, { speed: 0.3, up: 0.2, colors: CUKE_MIST, size: 0.16 + 0.3 * k, life: 0.55, grav: -0.05, drag: 2, grow: 0.9 });
      if (!p.grow) { p.size0 ??= p.mesh.scale.x; p.fat0 ??= p.radius; p.mesh.scale.setScalar(p.size0 * (1 + 1.1 * k)); p.radius = p.fat0 * (1 + 0.6 * k); } // (you can see it coming)
    },
    impact(p, hit, game) {
      const c = p.charge ?? 1, k = this.far(p), B = this.blast(c, k), pt = hit.point, me = p.owner === game.player;
      const far = me && k > 0.6 ? game.targets.find((a) => a.alive && a !== p.owner && !game.teammates(p.owner, a) && a.center(_v).distanceTo(pt) < B.r) : null;
      if (far) game.hud.call('LONG SHOT!', '#9be15d', 0.8);
      if (hit.actor) game.damage(hit.actor, (4 + 4 * c) * (1 + 0.4 * k), p.owner, 'cucumber'); // (a direct hit: a little extra)
      game.explode(pt, B.r, B.dmg, p.owner, 'cucumber', B.force, 1, B.self);
      game.fx.burst('cucumber', pt, (1.3 + 0.8 * c) * (1 + 0.45 * k)); game.fx.burst('jump', pt, (2 + c) * (1 + 0.6 * k));
      game.world.paintSplat(pt.x, pt.y, pt.z, (3 + 2 * c) * (1 + 0.6 * k), 'cucumber');
      game.abilities.wave?.(pt, B.r + 1, '#9be15d');
      game.sfx.play('splat', pt, 1.2); game.sfx.play('boom', pt, 1 + 0.5 * k); game.sfx.play('fizz', pt, 0.6);
      return true;
    },
    alt(a, game) {
      if (!a.canControl?.()) return false;
      const fwd = (a.isBot || !a.aimDir ? forwardOf(a.yaw, _s) : _s.set(a.aimDir.x, 0, a.aimDir.z)).normalize();
      let hits = 0;
      for (const o of game.targetsFor(a)) {
        if (o === a || !o.alive || game.teammates(a, o)) continue;
        _v.subVectors(o.pos, a.pos);
        const dy = _v.y; _v.y = 0;
        const d = _v.length();
        if (d > 3.6 || Math.abs(dy) > 2.2 || (d > 0.7 && _v.normalize().dot(fwd) < 0.3)) continue;
        hits++;
        if (o.isRemote) { // online: their game takes the hit (and shows it)
          if (game.net) game.abilities.send(a, 'bt', [game.net._peerOf(o), Math.round(fwd.x * 100) / 100, Math.round(fwd.z * 100) / 100]);
        } else game.abilities.batHit(a, o, fwd);
        game.fx.burst('jump', o.center(_v), 1.4);
      }
      // the swing: a sweep of air in front of you
      for (let i = 0; i < 7; i++) {
        const ang = -0.9 + i * 0.3, x = fwd.x * Math.cos(ang) - fwd.z * Math.sin(ang), z = fwd.z * Math.cos(ang) + fwd.x * Math.sin(ang);
        game.fx.spray('puffs', _v.set(a.pos.x + x * 2, a.pos.y + 1.2, a.pos.z + z * 2), 1, { speed: 1, up: 0.2, colors: SWING, size: 0.3, life: 0.28, grav: 0, drag: 4, grow: 0.8 });
        game.fx.spray('blobs', _v, 1, { speed: 2, up: 0.5, colors: CUKE_JUICE, size: 0.06, life: 0.3 }); // (juice off the bat)
      }
      a.batT = BAT_T; // (0.85) the swing, in your hands and on your Titan
      if (game.net) game.abilities.send(a, 'bw'); // (everyone else sees it swing)
      game.sfx.play('whirr', a.pos, 1.2);
      if (hits) { game.sfx.play('thud', a.pos, 1); game.sfx.play('boing', a.pos, 0.8); }
      game.abilities.punch(a, { fov: hits ? 9 : 4, shake: hits ? 0.18 : 0.04, stop: hits ? 70 : 0, flash: hits ? '#7cd23a' : null, call: hits ? 'HOME RUN!' : null });
      return true;
    },
  },

  jelly: {
    name: 'Jelly Cube', role: 'Root · trampoline', maxStack: 2, give: 1, weight: 8,
    profile: 'lob', charge: 0.2, speed: 24, recovery: 0.3, radius: 0.35, dmg: 12, verb: 'jellied',
    altName: 'Jump Pad', altLabel: 'Jump Pad: place a pad that bounces anyone sky-high, good for 6 bounces (uses 1, 2 s)', altCd: 2,
    hint: 'Bounces off walls and roots whoever it hits. Place it as a trampoline to reach high places.',
    release(a, c, game) {
      game.projectiles.launch({ food: 'jelly', owner: a, pos: a.handPos(), vel: lobVel(a, lobSpeed('jelly', c)), spin: 5, bounces: 4, life: 5 });
      a.consume(1);
      game.sfx.play('throw', a.pos);
    },
    impact(p, hit, game) {
      if (hit.actor) {
        game.damage(hit.actor, 12, p.owner, 'jelly');
        if (hit.actor.alive && hit.actor.applyHardCC('rooted', 1.0)) hit.actor.addSticky(0.3, 2);
        game.fx.burst('jelly', hit.point);
        game.sfx.play('boing', hit.point, 0.8);
        return true;
      }
      if (p.bounces > 0) {
        p.bounces--;
        if (hit.top) { p.pos.y = hit.point.y + 0.4; p.vel.y = Math.abs(p.vel.y) * 0.72 + 1; }
        else { p.pos.copy(hit.point); p.vel.x *= -0.75; p.vel.z *= -0.75; }
        game.sfx.play('boing', hit.point, 0.35);
        return false;
      }
      game.fx.burst('jelly', hit.point);
      game.world.paintSplat(hit.point.x, hit.point.y, hit.point.z, 2.4, 'jelly');
      return true;
    },
    alt(a, game) { return game.abilities.jumpPad(a); },
  },
});

// Every food pickup holds a random 4-15 of that food; a slot stacks up to 30.
export const AMMO_MIN = 4, AMMO_MAX = 15, STACK_MAX = 99; // (0.28: stacks up to 99, blueberries 600)
export const pickupAmmo = (id) => (FOODS[id].ammo ? FOODS[id].ammo() : rollAmmo());
export const rollAmmo = () => AMMO_MIN + Math.floor(Math.random() * (AMMO_MAX - AMMO_MIN + 1));
export const FOOD_IDS = ['tomato', 'banana', 'carrot', 'ice', 'soda', 'cheese', 'grapes', 'chili', 'cookie', 'watermelon', 'pineapple', 'jelly', 'blueberry', 'cucumber']; // (0.83: the Cucumber, last so the others keep their numbers)

// Food casts real shadows only when the shadow map updates every frame (High).
let FOOD_SHADOWS = true;
export function setFoodShadows(on) { FOOD_SHADOWS = on; }

// Each food model is built once, merged into one geometry per material, and shared by every
// copy (pickups, held food, projectiles). A bunch of grapes goes from 17 draw calls to 2.
const MERGED = {};
function bakeFood(id) {
  const src = MAKERS[id]();
  src.updateMatrixWorld(true);
  const byMat = new Map(), parts = [];
  src.traverse((o) => {
    if (!o.isMesh) return;
    const g = (Array.isArray(o.material) ? o.geometry.clone() : (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone())).applyMatrix4(o.matrixWorld);
    if (Array.isArray(o.material)) { parts.push([g, o.material]); return; } // multi-material: keep its groups
    const vc = o.material.vertexColors; // (0.94) painted shading is kept
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name) && !(vc && name === 'color')) g.deleteAttribute(name);
    if (vc && !g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g);
  });
  for (const [m, gs] of byMat) parts.push([weld(gs.length > 1 ? mergeGeometries(gs) : gs[0]), m]);
  return parts;
}
// The merged [geometry, material] parts of a food, for instanced drawing.
export function foodParts(id) { return (MERGED[id] ||= bakeFood(id)); }

export function makeFoodMesh(id) {
  MERGED[id] ||= bakeFood(id);
  const grp = new THREE.Group();
  for (const [g, m] of MERGED[id]) {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = FOOD_SHADOWS;
    grp.add(mesh);
  }
  return grp;
}

// The most of one food a Titan carries. Last Crumb (2.0): pockets go along from round to round, so they are smaller there.
export const stackMax = (id, game) => (game?.arena?.crumbMode ? (id === 'blueberry' ? 150 : 30) : FOODS[id].maxStack);
for (const id of FOOD_IDS) FOODS[id].maxStack = id === 'blueberry' ? 600 : STACK_MAX;

// (0.48) Online, the thrower's game decides whether these hit: they're fast and thin (a carrot flies at
// up to 210 m/s, 0.18 m wide), so judged where the target really was (a moment ahead of where the thrower
// saw them) they would nearly always miss someone moving. Its game sends the hit; the target's applies it.
export const SHOOTER_DECIDES = new Set(['carrot', 'blueberry', 'grapes']);
export const SHOOTER_SHOTS = new Set(['carrot', 'berry', 'grape']); // (the same, as the food that flies)

export function randomFoodId() {
  let total = 0;
  for (const id of FOOD_IDS) total += FOODS[id].weight;
  let r = rand(0, total);
  for (const id of FOOD_IDS) { r -= FOODS[id].weight; if (r <= 0) return id; }
  return 'tomato';
}

export const FEED_VERB = {
  bite: 'caught', stink: 'stank out', // (0.97: Gone Rotten)
  tomato: "tomato'd", banana: 'boomeranged', peel: 'slipped up', carrot: 'sniped', ice: 'iced',
  soda: 'fizzed', cheese: 'rolled over', landmark: 'buried', grapes: 'grape-shot', chili: 'torched',
  cookie: 'cookied', watermelon: 'flattened', pineapple: 'spiked', jelly: 'jellied', blueberry: 'berry-blasted', cucumber: 'rocketed', bat: 'home-run batted', pan: 'panned',
  // the ultimate alts (0.31)
  tslam: 'tomato-slammed', storm: 'blizzarded', smash: 'melon-smashed', megajump: 'fizz-launched', juice: 'juiced',
  roast: 'roasted', // (0.95: by a fire they lit)
  spikes: 'skewered', flames: 'flame-grilled', warp: 'carrot-warped',
};
