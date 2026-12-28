// (0.95) What a moment feels like: every hit, hurt, blast, splat and callout comes through here, and
// this file decides what you see, hear and feel of it (numbers, the hit marker, sounds, hit-stop, slow
// motion, the camera). The game only says what happened. Moved here from game.js and abilities.js.
//  - hit: your food (or your fire) hurt someone      - hurt: something hurt you
//  - blast: an explosion, anywhere                   - splat: you splatted someone
//  - down: you were splatted                         - event: something for the whole screen
//  - punch: your own super move                      - assist, combo, yum: rewards and callouts
//  - marker: something to point at (nothing yet)
import * as THREE from 'three';
import { clamp, lerp } from './core.js';

const ENV = new Set(['burner', 'burning', 'tide']);
const _p = new THREE.Vector3();
// Hit-stop (offline): the match holds its breath for a solid hit, longer for a harder one; never for berries,
// grapes, flames or fire, and not more than four times a second.
const STREAM = new Set(['blueberry', 'grapes', 'flames', 'burning', 'storm']);
const STOP_GAP = 250;

// A name colour that reads on a dark card: a dark one is lifted toward white (as on the winner screen).
export function readable(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return '#ffd447';
  const n = parseInt(hex.slice(1), 16), rgb = [n >> 16, (n >> 8) & 255, n & 255], lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  if (lum >= 0.5) return hex;
  const k = Math.min(0.75, (0.6 - lum) / (1 - lum));
  return `#${rgb.map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('')}`;
}

export class Feel {
  constructor(game) {
    this.g = game;
    const css = document.createElement('style'); // (fire's own number colour; the '!' or '?' over a bot that has seen or lost you)
    css.textContent = `.floater.burn { color: #ff9a3c; font-size: 20px; }
      .plate .tell { display: none; font-size: 30px; line-height: 0.9; font-weight: 900; color: #ffd447; -webkit-text-stroke: 5px #22142a; paint-order: stroke fill; }
      .plate .tell.on { display: block; animation: tell-in 0.22s cubic-bezier(0.2, 1.8, 0.5, 1); } .plate .tell.lost { color: #fff4e2; font-size: 26px; }
      @keyframes tell-in { from { transform: translateY(8px) scale(0.3); } }`;
    document.head.append(css);
    this.reset();
  }
  // A fresh match: no slow motion or hit-stop left over.
  reset() { this.yumF = null; this.yumN = 0; this.stopUntil = 0; this.stopAt = -1e9; this.slowUntil = 0; this.slowLen = 1; this.slowMin = 1; }
  // Once a frame, before the HUD.
  update(realDt) { // eslint-disable-line no-unused-vars
    if (this._yumUp()) this._placeYum();
  }
  // How fast the match runs at this moment (1: full speed): the hit-stop of a heavy hit first, then slow motion.
  timeScale(nowMs) {
    if (nowMs < this.stopUntil) return 0.08;
    if (nowMs < this.slowUntil) { const k = 1 - (this.slowUntil - nowMs) / this.slowLen; return lerp(this.slowMin, 1, k * k); } // (0.86) easing back to full speed
    return 1;
  }
  // (0.86) A moment of slow motion: `len` seconds of real time, from `min` of full speed easing back up.
  // Only offline (online the match goes on without you).
  slowMo(len, min) {
    if (this.g.online) return;
    this.slowUntil = performance.now() + len * 1000; this.slowLen = len * 1000; this.slowMin = min;
  }
  _stop(ms) {
    if (this.g.online) return; // (online the match goes on without you)
    const now = performance.now();
    this.stopUntil = Math.max(this.stopUntil, now + ms); this.stopAt = now;
  }
  // The view shakes (0..1), whoever it's for.
  shake(amt) { this.g.fx.shake(amt); }

  // ---- fighting
  // Your food (or fire: dot) hurt someone. killed: it splatted them (that has its own moment: splat).
  hit({ target, amt, foodId, head = false, killed = false, dot = false }) {
    const g = this.g;
    if (dot) { // your fire: only its number, in orange
      g.hud.float(target.headPos(_p).setY(target.pos.y + 2.3), Math.round(amt), 'burn');
      if (killed) { g.hud.hitmarker(false, true); g.sfx.play('hit', null, 0.9); }
      return;
    }
    g.hud.float(target.headPos(_p).setY(target.pos.y + 2.3), Math.round(amt), head ? 'crit' : 'dmg');
    g.hud.hitmarker(head, killed);
    g.sfx.play(head ? 'headshot' : 'hit', null, 0.9);
    if (amt >= 20 && !STREAM.has(foodId) && performance.now() - this.stopAt >= STOP_GAP) this._stop(clamp(18 + 0.7 * amt, 30, 80));
    if (!killed) g.camfx.hitConfirm(amt, head);
  }
  // Something hurt you.
  hurt({ attacker, amt, foodId }) {
    const g = this.g;
    g.hud.hurt();
    if (ENV.has(foodId) && amt <= 4) return;
    g.fx.shake(Math.min(0.45, amt / 70));
    g.camfx.hurt(amt, attacker && attacker !== g.player ? attacker.pos : null); // (0.86) knocked away from the thrower
  }
  // Food on a Rotten Titan (Gone Rotten): it can't be splatted.
  bonk({ target }) {
    const g = this.g;
    g.hud.hitmarker(false, false); g.floatText(target, 'BONK!', 'immune'); g.sfx.play('boing', target.pos, 0.6);
  }
  // An explosion somewhere (strength: how hard it shakes you; your own may be softer).
  blast({ point, strength = 1, r }) {
    const g = this.g, camD = g.camera.position.distanceTo(point);
    g.fx.shake(clamp(0.6 - camD / 60, 0, 0.6) * strength);
    if (g.player?.alive) g.camfx.blast(point, clamp(1 - camD / 22, 0, 1) * Math.min(1, r / 4) * strength); // (0.86) pushed away from it
  }
  // Your own super move: a kick of the lens, a shake, a hit-stop, a coloured flash, its name.
  punch({ fov = 0, shake = 0, stop = 0, flash = null, call = null } = {}) {
    const g = this.g;
    if (fov) g.fovKick = clamp((g.fovKick || 0) + fov, -14, 22);
    if (shake) g.fx.shake(shake);
    if (stop) this._stop(stop);
    if (flash) g.hud.ultFlash?.(flash);
    if (call) g.hud.ultCall?.(call, flash);
  }

  // ---- splats
  // You splatted someone. note: what it means for them (HTML; null: say nothing); left: Titans (or teams)
  // still in; streak: splats in a row; call: its name (with revenge: they had splatted you); bonus: coins
  // for it; last: it won the match; dist: how far; bank: wall bounces on the way.
  splat({ victim, note = null, left = null, streak = 1, call = null, revenge = false, bonus = 0, last = false }) {
    const g = this.g;
    if (victim.isRemote) g.sfx.play('headshot', null, 0.8);
    if (call) {
      g.hud.ultCall?.(bonus > 0 ? `${call} +${bonus} coins` : call, revenge ? '#ff6f91' : streak >= 4 ? '#ff7bd5' : '#ffd447');
      g.sfx.streakN = Math.max(2, streak); g.sfx.play('streak', null, 0.9);
    }
    g.camfx.splat(last); // (0.86) the lens punches in, and offline the moment slows down (the last one longest)
    this.slowMo(last ? 0.9 : 0.4, last ? 0.2 : 0.35);
    if (note != null) g.hud.banner('Splat!', left == null ? note : `${note} · ${left} left`, g.arena.active && !victim.isRemote ? 1.4 : 1.6);
  }
  // You were splatted.
  down({ killer, foodId }) { // eslint-disable-line no-unused-vars
    if (!this.g.sandbox.active) this.slowMo(0.6, 0.3);
  }

  // ---- rewards and callouts
  // Someone else finished a Titan you had worn down.
  assist({ victim, coins }) {
    const g = this.g;
    g.hud.float(victim.headPos(_p).setY(victim.pos.y + 3.3), `Assist! +${coins} coins`, 'crit');
    g.sfx.play('pickup', null, 0.8);
  }
  // Two foods worked together (combat.js): yours big, under the crosshair; someone else's over the Titan it hit.
  combo({ id, label, color, target, byPlayer }) { // eslint-disable-line no-unused-vars
    const g = this.g;
    if (!byPlayer) { g.floatText(target, label, 'crit'); return; }
    g.hud.ultCall?.(label, color);
    g.sfx.play('combo', null, 0.9); // (a sound to come: an unknown name is silent)
  }
  // Health for a splat: a green number just under the crosshair, above the call. It stays there while you turn and
  // run, and a second one that comes while the first is still up adds to it.
  yum(amount) {
    const g = this.g, up = this._yumUp();
    this.yumN = (up ? this.yumN : 0) + Math.round(amount); this.yumText = `Yum! +${this.yumN}`;
    if (up) { this.yumF.el.textContent = this.yumText; this.yumF.life = 0.9; } else {
      g.hud.float(g.camBase.position, this.yumText, 'heal');
      this.yumF = g.hud.floaters.find((f) => f.life > 0 && f.el.textContent === this.yumText) || null;
    }
    if (this.yumF) this._placeYum();
    g.sfx.play('eat', null, 0.8);
  }
  _yumUp() { const f = this.yumF; return !!f && f.life > 0 && f.el.textContent === this.yumText; } // (still that one: the HUD uses its labels again)
  _placeYum() { // 48 px under the middle, drifting up a little
    const f = this.yumF, c = this.g.camBase, d = 2.6;
    const y = (48 - (0.9 - f.life) * 12) / (innerHeight / 2) * d * Math.tan(this.g.camera.fov * Math.PI / 360);
    f.pos.set(0, -y, -d).applyQuaternion(c.quaternion).add(c.position);
  }
  // Something for the whole screen (id: what it is). Title and sub are HTML.
  event(id, { title, sub = '', dur = 2.4 }) { this.g.hud.banner(title, sub, dur); }
  // Something to point at in the world: null takes it off again. (Nothing is drawn yet.)
  marker(id, m) {} // eslint-disable-line no-unused-vars
}
