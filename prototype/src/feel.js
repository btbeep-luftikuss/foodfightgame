// (0.95) What a moment feels like: every hit, hurt, blast, splat and callout comes through here, and
// this file decides what you see, hear and feel of it (numbers, the hit marker, sounds, hit-stop, slow
// motion, the camera). The game only says what happened. Moved here from game.js and abilities.js.
//  - hit: your food (or your fire) hurt someone      - hurt: something hurt you
//  - blast: an explosion, anywhere                   - splat: you splatted someone
//  - down: you were splatted                         - event: something for the whole screen
//  - punch: your own super move                      - assist, combo, yum: rewards and callouts
//  - marker: something to point at                   - whizz: food just missed you (projectiles.js)
// (0.96) More for more: a berry is a sound and a number; a solid hit squashes too; a heavy one stops the match for a
// blink; a splat has its chip and its sound; slow motion is only for the splat that wins, a triple, and a direct hit
// from over 30 m. What you see of it all is drawn by hud.js, one block near the crosshair at most.
import * as THREE from 'three';
import { clamp, lerp } from './core.js';
import { FOODS } from './foods.js';
import { foodRoot } from './challenges.js';
import { utensilIcon } from './utensils.js';
import { readable } from './hud.js';
export { readable }; // (main.js: the winner screen's names)

const ENV = new Set(['burner', 'burning', 'tide', 'edge', 'pop']);
const _p = new THREE.Vector3();
// Hit-stop (offline): the match holds its breath for a solid hit, longer for a harder one; never for berries,
// grapes, flames or fire, and not more than four times a second.
const STREAM = new Set(['blueberry', 'grapes', 'flames', 'burning', 'storm']);
const STOP_GAP = 250;
const OUCH_GAP = 120, WHIZZ_GAP = 120, SLOW_GAP = 8000; // ms between two of them
const FAR = 30;          // m: a splat from this far is a long one
const LOW = 0.3, FINE = 0.36, HINT_GAP = 20000; // of your health: under the first the edge glows and your heart beats, till you're over the second; ms between two hints
// (0.96) What each food's hits look like on the edge of your view (its colour), and the food behind the super moves.
const COLOR = { tomato: '#ff5238', banana: '#ffd935', carrot: '#ff8f24', ice: '#9fe6ff', soda: '#b06a3a', cheese: '#ffc02e', grapes: '#b06be0', chili: '#ff3b1c',
  cookie: '#d99a52', watermelon: '#ff5f74', pineapple: '#f2c230', jelly: '#63d95c', blueberry: '#6d86ff', cucumber: '#7fcf48' };
const FROM = { tslam: 'tomato', storm: 'ice', smash: 'watermelon', megajump: 'soda', juice: 'grapes', spikes: 'pineapple', flames: 'chili', warp: 'carrot', bat: 'cucumber', berry: 'blueberry', cheesechunk: 'cheese', bananaslice: 'banana', pinechunk: 'pineapple', roast: 'chili', burning: 'chili' };
const root = (id) => { const f = foodRoot(id); return FROM[f] || f; };

export class Feel {
  constructor(game) {
    this.g = game;
    game.sfx.game = game;
    this.tideMark = { pos: new THREE.Vector3(), color: '#8fd8f0', kind: 'soap', ring: true, near: 0, dist: 0 };
    this.homeMark = { pos: new THREE.Vector3(), color: '#ff4a3a', kind: 'danger', pulse: true, up: 1.4, near: 0, bare: true, icon: '' };
    this.holdMark = { pos: new THREE.Vector3(), color: '#ffc21e', edge: true, icon: '' };
    this.reset();
  }
  // A fresh match: no slow motion or hit-stop left over.
  reset() {
    if (this.g.highlights && !this.named) { // (0.96) a splat sounds like the food that makes it (projectiles.js says which is landing): its name goes along, so a highlight reel plays the same one
      const s = this.g.sfx, play = s.play;
      this.named = true;
      s.play = (name, pos, gain) => play.call(s, s.food && (name === 'splat' || name === 'splatout') ? `${name}:${s.food}` : name, pos, gain);
    }
    this.stopUntil = 0; this.stopAt = -1e9; this.slowUntil = 0; this.slowLen = 1; this.slowMin = 1; this.slowAt = -1e9;
    this.ouchAt = -1e9; this.whizzAt = -1e9; this.hintAt = -1e9; this.beatT = 0; this.beepT = 0; this.muffled = false;
    this.getIn = 0;       // metres to the safe side, while the top pill says so (hud.js)
    this.going = false;   // on the way to the next circle
    this.g.hud.fxReset?.();
    for (const id of ['tide', 'homing', 'holder']) this.g.hud.marker?.(id, null);
    this.g.music?.muffle?.(false);
  }
  // Once a frame, before the HUD.
  update(realDt) {
    const g = this.g, P = g.player, on = !!P && P.alive && g.state !== 'menu' && g.state !== 'lobby';
    g.sfx.low = (g.quality?.particles ?? 1) < 0.5; // (Low: fewer sounds at once)
    this._low(on && g.state !== 'over' && P.hp < (P.maxHp || 200) * (this.muffled ? FINE : LOW), realDt);
    this._tide(on);
    this._homing(on && !g.paused, realDt);
    this._holder(on);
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
    this.slowUntil = performance.now() + len * 1000; this.slowLen = len * 1000; this.slowMin = min; this.slowAt = performance.now();
  }
  _stop(ms) {
    if (this.g.online) return; // (online the match goes on without you)
    const now = performance.now();
    this.stopUntil = Math.max(this.stopUntil, now + ms); this.stopAt = now;
  }
  // The view shakes (0..1), whoever it's for.
  shake(amt) { this.g.fx.shake(amt); }
  // A sound that's about you: it always plays.
  _say(name, pos = null, gain = 1) { const s = this.g.sfx; s.first = true; s.play(name, pos, gain); s.first = false; }
  // ... and one only you hear, now: not in the highlight reels.
  _hear(name, pos = null, gain = 1) {
    const s = this.g.sfx;
    if (this.g.highlights?.playing) return;
    s.first = true; Object.getPrototypeOf(s).play.call(s, name, pos, gain); s.first = false;
  }

  // ---- fighting
  // Your food (or fire: dot) hurt someone. killed: it splatted them (that has its own moment: splat).
  hit({ target, amt, foodId, head = false, killed = false, dot = false }) {
    const g = this.g, stream = dot || STREAM.has(foodId);
    g.hud.number(target, amt, dot ? 'burn' : head ? 'crit' : 'dmg', stream);
    if (dot) { // your fire: only its number, in orange
      if (killed) { g.hud.hitmarker(false, true); this._say('hit', null, 0.9); }
      return;
    }
    g.hud.hitmarker(head, killed);
    this._say(head ? 'headshot' : `hit:${Math.round(amt)}`, null, 0.9); // (0.96: deeper for a harder one)
    if (amt >= 20 && !stream && performance.now() - this.stopAt >= STOP_GAP) this._stop(clamp(18 + 0.7 * amt, 30, 80));
    if (!killed) g.camfx.hitConfirm(amt, head);
  }
  // Something hurt you: from where (an arc, a wet smack from that side), how badly (its width, the edge of the screen).
  hurt({ attacker, amt, foodId }) {
    const g = this.g, P = g.player, env = ENV.has(foodId), by = attacker && attacker !== P ? attacker : null;
    g.hud.hurt(foodId === 'tide' ? 'soap' : env ? 'fire' : 'hit', amt);
    if (env && amt <= 4) return;
    g.fx.shake(Math.min(0.45, amt / 70));
    g.camfx.hurt(amt, by ? by.pos : null); // (0.86) knocked away from the thrower
    if (env) return;
    const food = root(foodId), now = performance.now();
    if (by) g.hud.arc(by, amt, COLOR[food] || '#ff5238', g.hud.icons[food] || '');
    if (now - this.ouchAt >= OUCH_GAP) {
      this.ouchAt = now;
      if (by) _p.subVectors(by.pos, P.pos).setLength(3).add(g.sfx.listener); // (from their side, as loud from anywhere)
      this._hear(`ouch:${food}`, by ? _p : null, clamp(0.55 + amt / 60, 0.6, 1.15));
    }
    if (amt >= 20 && g.input.isTouch) navigator.vibrate?.(30);
  }
  // (1.2) Your Pan met something: the world stops for a blink.
  clang() { if (performance.now() - this.stopAt >= STOP_GAP) this._stop(70); if (this.g.input.isTouch) navigator.vibrate?.(35); }
  // (1.3.2) Your own pounce in Gone Rotten: the snarl as you leap; the claws and jaws shutting on someone (the world stops
  // for a blink, then a moment of slow motion as it's ripped apart); a paw raking through nothing.
  pounce() { this._say('snarl', null, 1); this.g.camfx.pounce(); if (this.g.input.isTouch) navigator.vibrate?.(18); }
  bite(prey) {
    this._say('maul', null, 1.2); this._stop(120); this.slowMo(0.45, 0.3);
    this.g.camfx.bite(prey); this.shake(0.14);
    if (this.g.input.isTouch) navigator.vibrate?.([45, 25, 70]);
  }
  rake(gain = 1) { this._say('rake', null, 0.8 * gain); }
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
    if (call) g.hud.call(call, flash || '#ffd447', 1);
  }
  // (0.96) Someone's food just went past your head.
  whizz(pos) {
    const now = performance.now();
    if (now - this.whizzAt < WHIZZ_GAP) return;
    this.whizzAt = now;
    this._hear('whizz', pos, 1);
  }

  // ---- splats
  // You splatted someone. note: what it means for them (HTML; null: say nothing); left: Titans (or teams)
  // still in; streak: splats in a row; call: its name (with revenge: they had splatted you); bonus: coins
  // for it; last: it won the match; dist: how far; bank: wall bounces on the way.
  // (0.96) One chip under the crosshair, and one line over it: the first that fits of a streak, a revenge, a bank
  // shot, a long throw, the combo that did it.
  splat({ victim, foodId = '', note = null, left = null, streak = 1, call = null, revenge = false, bonus = 0, last = false, dist = 0, bank = 0 }) {
    const g = this.g, food = root(foodId === 'roast' ? victim.burnFood || 'chili' : foodId), shot = g.highlights?.lastHit?.get(victim);
    const direct = dist > FAR && foodId !== 'roast' && !!shot && shot.by === g.player && shot.pid > 0; // (the food itself hit them, not its splash)
    this._say(`splatme:${Math.min(5, streak)}`, null, 0.95); g.music?.duck?.(0.25, 0.3);
    if (streak >= 3) { g.sfx.streakN = streak; this._say('streak', null, 0.6); }
    g.camfx.splat(last); // (0.86) the lens punches in
    // offline the moment slows down: the splat that wins it (longest), a triple or better, a direct hit from far off
    if (last) this.slowMo(0.9, 0.2);
    else if ((streak >= 3 || direct) && performance.now() - this.slowAt > SLOW_GAP) this.slowMo(0.4, 0.35);
    if (!g.player?.alive) return; // (you're out too: the feed has it)
    // what it means for them, short: how many are left; else what the mode says
    const name = esc(victim.name);
    let more = note || '';
    if (more.startsWith(name)) more = more.slice(name.length).replace(/^ (· |is out$|is )?/, '').replace(' at their pot', '');
    if (left == null && more === '' && note != null && !g.arena.active && !g.pots.active) left = g.aliveCount();
    if (left != null) more = last || left <= 1 ? 'Last one!' : `${left} left`;
    g.hud.chip(`${icon(g.hud.icons[food])}<span class="who"><i>Splatted </i><b style="color:${readable(victim.color)}">${name}</b></span>${more ? `<em>${more}</em>` : ''}${bonus > 0 ? `<u>+${bonus}</u>` : ''}`);
    if (call) g.hud.call(call, revenge ? '#ff8fa9' : streak >= 4 ? '#ff9be0' : '#ffd447', revenge ? 5 : 6, 1.3);
    else if (bank > 0) g.hud.call('BANK SHOT', '#8ff0c8', 4, 1.3);
    else if (dist >= FAR) g.hud.call(`${FOODS[food]?.profile === 'lob' ? 'LONG LOB' : 'LONG SHOT'} · ${Math.round(dist)} m`, '#9fdcff', 3, 1.3);
  }
  // You were splatted. (What you see of it: the event that follows, and the card.)
  down({ killer, foodId }) {} // eslint-disable-line no-unused-vars

  // ---- rewards and callouts
  // Someone else finished a Titan you had worn down.
  assist({ victim, coins }) {
    const g = this.g;
    g.hud.chip(`<span>Half-baked! <b>Assist</b></span><em class="who">${esc(victim.name)}</em>${coins > 0 ? `<u>+${coins}</u>` : ''}`, 'help');
    this._say('yum', null, 0.7);
  }
  // Two foods worked together (combat.js): yours big, under the crosshair; someone else's over the Titan it hit.
  combo({ id, label, color, target, byPlayer }) { // eslint-disable-line no-unused-vars
    const g = this.g;
    if (!byPlayer) { g.floatText(target, label, 'crit'); return; }
    g.hud.call(label, color, 2, 1.1);
    this._say('combo', null, 0.8);
  }
  // Health for a splat: a green line under its chip; a second one that comes while the first is still up adds to it.
  yum(amount) { this.g.hud.yum(Math.round(amount)); this._say('yum', null, 0.8); }
  // Something for the whole screen (id: what it is). Title and sub are HTML. Two at once: the second waits a moment.
  event(id, { title, sub = '', dur = 2.4 }) {
    this.g.hud.banner(title, sub, dur, id);
    if (id === 'lunchbox') this._say('lunch', null, 0.8); else if (id === 'final') this._say('final', null, 0.9);
  }
  // Something to point at in the world: { pos, icon, color, label, pulse }; null takes it off again. pos is read
  // every frame. In view it's over it, with the metres; else on a ring round the crosshair, pointing the way.
  marker(id, m) { this.g.hud.marker(id, m); }

  // ---- every frame
  // Low on health: the edge of the view breathes, a heartbeat, the music muffled, one hint.
  _low(on, dt) {
    const g = this.g;
    let hint = '';
    if (on && !this.muffled && performance.now() - this.hintAt > HINT_GAP) { this.hintAt = performance.now(); hint = g.endless || ((g.mode === 'classic' || g.mode === 'crumb') && g.items.pickables().some((it) => it.id === 'heal' && it.pos.distanceTo(g.player.pos) < 40)) ? 'Low! Grab a green cross' : 'Low! Eat something'; // (1.3.6: Classic: when one is close)
      }
    g.hud.low(on, hint);
    if (on !== this.muffled) { this.muffled = on; g.music?.muffle?.(on); this.beatT = 0; }
    if (!on || g.paused) return;
    if ((this.beatT -= dt) <= 0) { this.beatT = 0.95; this._hear('heart', null, 0.7); }
  }
  // The Soap Tide: the way to the nearest safe spot (in the next circle while it's known), when you're outside, when
  // the moving edge is close behind you, or when it moves soon and you stand outside the next circle.
  _tide(on) {
    const g = this.g, T = g.tide, M = this.tideMark;
    this.getIn = 0;
    let show = false;
    if (on && g.state === 'play' && g._hasTide?.() && T.phase < T.phases.length) {
      const P = g.player.pos, C = T.to || T, dx = C.x - P.x, dz = C.z - P.z, h = Math.hypot(dx, dz), d = h - C.r;
      const to = T.r - Math.hypot(T.x - P.x, T.z - P.z), outside = to < 0; // (metres to the edge from inside)
      if (d > 0) {
        const soon = T.mode === 'wait' && T.t <= 12 && !!T.to;
        if (outside || soon || (T.mode === 'shrink' && to < 20)) { show = this.going = true; this.getIn = Math.max(1, Math.round(d)); }
        else if (this.going && T.to) show = true; // (on your way: it stays till you're there)
        M.pos.set(P.x + (dx / h) * d, g.player.pos.y, P.z + (dz / h) * d); M.dist = d;
      } else this.going = false;
    } else this.going = false;
    g.hud.marker('tide', show ? M : null);
  }
  // Chili or a cookie after you, within 25 m: where it is, and a beep that speeds up (projectiles.js finds the nearest).
  _homing(on, dt) {
    const g = this.g, p = on ? g.projectiles.homing : null, M = this.homeMark;
    if (!p) { if (this.beepT) { this.beepT = 0; g.hud.marker('homing', null); } return; }
    M.pos.copy(p.pos); M.icon = g.hud.icons[root(p.food)] || '';
    g.hud.marker('homing', M);
    const d = p.pos.distanceTo(g.player.pos);
    if (!this.beepT) this.beepT = 1e-3;
    if ((this.beepT -= dt) <= 0) { this.beepT = clamp(d / 50, 0.09, 0.5); this._hear('beep', null, clamp(1.1 - d / 40, 0.5, 1)); }
  }
  // Whoever holds the Golden Lunchbox's Legendary (they glow for all to see): the way there while they're out of view.
  _holder(on) {
    const g = this.g, L = g.utensils?.lunch;
    let a = null;
    if (on && L?.timed && g.state === 'play') for (const k of L.marks.keys()) if (k !== g.player && k.alive && !g.teammates(k, g.player)) { a = k; break; }
    if (!a) { if (this.holdOn) { this.holdOn = null; g.hud.marker('holder', null); } return; }
    if (this.holdOn !== a) { this.holdOn = a; this.holdMark.icon = utensilIcon(g.arena.held(a)[0]) || ''; this.holdMark.label = ''; }
    this.holdMark.pos.copy(a.pos);
    g.hud.marker('holder', this.holdMark);
  }
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const icon = (src) => (src ? `<img src="${src}" alt="">` : '');
