// (0.96) The story of a match: the countdown as everyone glides in, "FOOD FIGHT!", the top 3, the last two,
// the last ten seconds on the clock, how you were splatted (and what to do about it next time), and how a
// win or a loss looks and sounds. Everything is worked out here from what the game already knows, online
// too: nothing extra is sent. What a moment looks like is feel.js's and hud.js's job.
import { Color, Vector3 } from 'three';
import { groundHeight, hasLineOfSight } from './core.js';
import { FOODS } from './foods.js';
import { TEAMS, sidesLeft } from './teams.js';
import { foodRoot } from './challenges.js';
import { readable } from './feel.js';

const GLIDE = 7;                 // m/s a napkin glider comes down (actors.js)
const DROP_MAX = 12;             // s the drop lasts at most (game.js)
const HOLD = 0.4;                // s a milestone waits, in case a bigger one comes right behind it
const TOP_FROM = 5, FINAL_FROM = 4; // sides a match must have had for "Top 3!" and for the last two (each: what's left + 2)
const PING = [4, 6, 1];          // the last rival is pointed out for 4 s, then every 6 s for 1 s
const LAST_SECONDS = 10;
const SPRINKLES = ['#ff4f6d', '#ffd447', '#4fb8ff', '#7cf03a', '#ff9fe0', '#ffffff'].map((c) => new Color(c));
const _dir = new Vector3(), _at = new Vector3();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const $ = (id) => document.getElementById(id);

// Super moves and the like, by the food they're made with: [food, what to call it]
const ACTS = {
  tslam: ['tomato', 'Tomato Dash'], storm: ['ice', 'Ice Storm'], smash: ['watermelon', 'Melon Smash'], megajump: ['soda', 'Mega Jump'],
  juice: ['grapes', 'Juice Ball'], spikes: ['pineapple', 'Spike Line'], flames: ['chili', 'Flamethrower'], warp: ['carrot', 'Warp Carrot'],
  bat: ['cucumber', 'Cucumber Bat'], berry: ['blueberry', 'Blueberries'], pan: ['pan', 'Pan'],
};
// What to do about it next time: one line for each food, and for the kitchen itself.
export const TIPS = {
  tomato: 'it flies in a slow arc. Keep moving sideways and it lands behind you',
  banana: 'it comes back! Step aside twice, or stay behind cover',
  peel: 'look at the floor before you run, and jump over it',
  carrot: 'watch for the glint, then dash sideways',
  ice: 'never stand still in the open. Frozen? The next hit hurts most',
  soda: 'dash away as soon as one lands near you',
  cheese: 'it rolls straight at you. Step to the side or jump over it',
  blueberry: 'get behind something: the stream has to follow you',
  grapes: 'deadly up close. Back off and throw from far away',
  chili: 'it follows you. Break its line of sight behind a wall, or get wet',
  cookie: 'it hunts you. Throw any food at it to knock it down',
  watermelon: 'it is slow to roll. Step aside and keep your distance',
  melonchunk: 'the chunks bounce. Keep your distance when a melon bursts',
  pineapple: 'stuck on you? Dash to shake it off before it bursts',
  cucumber: 'it flies dead straight. Dash sideways, not back',
  jelly: 'it bounces off walls and sticks you down. Fight in the open',
  burner: 'step off as soon as it glows red',
  tide: 'follow the blue bubble arrow before the soap moves',
  roast: 'run through water to put it out',
  bite: 'hear a growl? Dash to the side: a pounce goes straight',
  stink: 'get out of the green cloud. It slows you down',
  other: 'keep moving, and dash when you hear a throw',
};
// ... and for the super moves that need a different answer
const ACT_TIPS = {
  smash: 'look up! Run out from under a jumping Titan', storm: 'run away from the whirlwind before it pulls you in',
  bat: 'it only reaches a few steps. Keep your distance', pan: 'don\'t get close, and throw from the side: it hits food back', flames: 'very short range. Back away and throw',
  spikes: 'the spikes come in a line. Step sideways', tslam: 'they fly at you. Jump, or dash to the side',
  megajump: 'the blast is where they take off. Stay a few steps away', juice: 'dodge the ball and keep out of its puddle',
  warp: 'a slow carrot? They\'re about to pop up right there',
};

export class Drama {
  constructor(game) {
    this.g = game;
    this.reset();
  }

  // A fresh match or round: nothing announced, nothing remembered.
  reset() {
    this.was = null; this.last = 4; this.late = null; this.estAt = 0; this.est = 9; this.estT = 0; this.startAt = null; // the countdown
    this.shown = {}; this.pend = null;                     // milestones
    this.pingAt = 0; this.pingOn = false;                  // the last rival
    this.loss = null; this.lostAt = -99;                   // how I went down
    this.end = null;                                       // the match is over: { won, t }
    this.run = { hit: 0, streak: 0, damage: 0, splats: 0, teamPlace: 0 }; // my numbers this match
    this._mark(false); this._num('');
  }

  // Every step of the match.
  update(dt) {
    const g = this.g, P = g.player;
    if (!P || g.sandbox.active) return;
    if (g.state !== this.was) this._state(this.was, g.state);
    this.was = g.state;
    if (g.pots.active) this._count(g.pots.setup && P.alive ? g.pots.setupLeft() : null); // (its fight starts when the pots are down)
    else if (g.state === 'drop') { const left = this._dropLeft(); if (P.alive) this._count(left); }
    if (g.state === 'play') { if (g.arena.active) this._clock(); else if (!g.pots.active) this._milestones(); }
    if (g.state !== 'play' || !P.alive || !g.finalBite) this._mark(false);
    if (this.end) this._ending(dt);
  }

  // ---- the countdown
  // Seconds until the fight starts: the highest glider's way down, or the end of the drop. A glider can still
  // drift off the table, so 3 s before the end it's settled: the fight starts then, even with someone in the air.
  _dropLeft() {
    const g = this.g, now = g.time;
    if (this.startAt != null) return this.startAt - now;
    if (now < this.estAt) return this.est - (now - this.estT);
    this.estAt = now + 0.1; this.estT = now;
    let most = 0;
    for (const a of g.actors) if (a.alive && a.gliding) most = Math.max(most, (a.pos.y - groundHeight(a.pos.x, a.pos.z, a.pos.y)) / GLIDE);
    this.est = Math.min(DROP_MAX - (g.online ? g.round.t : g.stateT), most);
    if (this.est <= 3 && this.est > 0.5) this.startAt = now + this.est;
    return this.est;
  }
  // Is the drop over? (Asked by the game that runs the clock: mine offline, the host's online.)
  dropDone() { return this.startAt != null ? this.g.time >= this.startAt : this.g.actors.every((a) => !a.alive || a.onGround); }
  _count(left) {
    if (left == null) return;
    if (this.late == null) this.late = left < 3; // (dropped in when it was nearly over: no countdown)
    const n = Math.ceil(left);
    if (this.late || n >= this.last || n < 1) return;
    this.last = n;
    if (left < n - 0.5) return; // (the guess jumped: this one's gone by)
    this._num(n, 'count');
    this._sound('count', n);
  }
  _sound(name, n = 0, gain = 1) { const s = this.g.sfx; if (n) s.countN = n; s.play(name, null, gain); }
  // A big number over the match. kind: 'count' (3, 2, 1) or 'clock' (the last seconds: faint).
  _num(n, kind = '') {
    const el = (this.numEl ||= $('bignum'));
    if (!el || (n === '' && el.textContent === '')) return;
    el.className = 'bignum'; el.textContent = n;
    if (n === '') return;
    // (a mode's own message is still up: the number goes under the crosshair instead)
    const low = kind === 'count' && $('banner')?.classList.contains('on');
    void el.offsetWidth; el.className = `bignum on ${kind}${low ? ' low' : ''}`;
  }

  // One of my big lines. The small message that's up goes: on a phone they're in the same place.
  _say(id, e) { this._hush(); this.g.feel?.event?.(id, e); }
  _hush() { this.g.hud.toastT = 0; $('toast')?.classList.remove('on'); }

  _state(from, to) {
    const g = this.g, P = g.player;
    if (from === 'drop' && to === 'play') {
      this._num('');
      if (!P.alive || g.pots.active) return;
      const say = g.arena.rottenMode ? 'Someone is about to turn Rotten' : g.arena.cakeMode ? 'Hungry bugs are coming: save the cake!' : g.arena.crumbMode ? 'Last one standing takes the crumb' : g.arena.active ? 'Most splats in 4 minutes wins'
        : g.teamSize > 1 ? 'Last team standing wins' : 'Last one standing wins';
      this._say('go', { title: 'FOOD FIGHT!', sub: say, dur: 1.8 });
      this._sound('go');
    } else if (to !== 'play' && to !== 'drop') { this.pend = null; this._num(''); }
  }

  // ---- milestones: last-one-standing matches, counted in sides (Titans, or teams)
  _milestones() {
    const g = this.g, now = g.time;
    if (now < (this.checkAt || 0) && now > (this.checkAt || 0) - 1) return;
    this.checkAt = now + 0.1;
    const n = sidesLeft(g), S = this.shown;
    const is = n === 2 && g.finalBite && g.maxSides >= FINAL_FROM && !S.final ? 'final' : n === 3 && g.maxSides >= TOP_FROM && !S.top3 && !S.final ? 'top3' : null;
    if (is !== this.pend?.id) this.pend = is ? { id: is, at: now + HOLD } : null; // (several at once: only the latest)
    if (this.pend && now >= this.pend.at) { S[is] = true; this.pend = null; this[`_${is}`](); }
    if (S.final && g.finalBite && n === 2 && g.player.alive) this._ping(now);
  }
  _top3() {
    const g = this.g;
    this._say('top3', { title: g.teamSize > 1 ? 'Top 3 teams!' : 'Top 3!', sub: g.player.alive ? 'Two more to go' : 'It\'s getting close', dur: 1.8 });
    this._sound('streak', 0, 0.45);
  }
  _final() {
    const g = this.g, P = g.player, teams = g.teamSize > 1;
    const here = g.actors.filter((a) => a.alive), one = here.includes(P) ? P : here[0];
    const two = here.find((a) => a !== one && (teams ? a.team !== one.team : true));
    if (!one || !two) return;
    const name = (a) => (teams ? `<b style="color:${TEAMS[a.team].color}">${TEAMS[a.team].short}</b>` : a === P ? 'You' : `<b style="color:${readable(a.color)}">${esc(a.name)}</b>`);
    this._say('final', { title: `FINAL BITE<i class="d-vs">${name(one)} vs ${name(two)}</i>`, sub: 'Everything hits harder', dur: 2.8 }); // (feel.js rings it)
    this.pingAt = g.time;
  }
  // Where the last rival is: for a moment, then a short ping now and then (quiet Titans stay hidden between them).
  _ping(now) {
    const t = now - this.pingAt, on = t < PING[0] || (t - PING[0]) % (PING[1] + PING[2]) >= PING[1];
    if (on !== this.pingOn) this._mark(on);
  }
  _mark(on) {
    if (on === this.pingOn) return;
    const g = this.g, P = g.player;
    let who = null, bd = Infinity;
    if (on) for (const a of g.actors) if (a !== P && a.alive && !g.teammates(P, a)) { const d = a.pos.distanceToSquared(P.pos); if (d < bd) { bd = d; who = a; } }
    this.pingOn = !!who;
    g.feel?.marker?.('rival', who ? { pos: who.pos, actor: who, icon: g.hud.icons?.[`skin:${who.skinId}`] || '', color: readable(who.color), label: who.name, pulse: true } : null);
  }

  // ---- the last seconds of a match on the clock
  _clock() {
    const left = this.g.arena.timeLeft(), n = Math.ceil(left);
    if (n === this.lastSec) return;
    this.lastSec = n;
    if (n < 1 || n > LAST_SECONDS) { this._num(''); return; }
    this._num(n, 'clock');
    if (n <= 3) this._sound('count', n, 0.7); else this._sound('tick', 0, 0.6);
  }

  // ---- splats
  // My hits: the longest one, and the damage, for "your best" on the winner card.
  dealt(target, amt, foodId, opts = {}) {
    if (this.g.sandbox.active) return;
    this.run.damage += amt;
    if (!opts.dot && amt >= 5) this.run.hit = Math.max(this.run.hit, target.pos.distanceTo(this.g.player.pos));
  }
  // Someone was splatted (every one I see; killer: null if nobody did it; own: it was the victim's own food
  // that finished them, and the killer only the last one who had hit them).
  onSplat(victim, killer, foodId, own = false) {
    const g = this.g, P = g.player;
    if (!P || g.sandbox.active) return;
    if (killer === P && victim !== P) { this.run.splats++; this.run.streak = Math.max(this.run.streak, g.streak?.n || 1); }
    if (g.teamSize > 1 && victim.team === P.team && !this.run.teamPlace && !g.arena.active && !g.pots.active && !g.actors.some((a) => a.alive && a.team === P.team)) this.run.teamPlace = sidesLeft(g) + 1;
    if (victim !== P) return;
    this.loss = this._how(P, killer, foodId, own);
    this.lostAt = performance.now();
    this.clear();
    this._mark(false);
    this._sound('lose', 0, 0.9);
  }
  // The banner that's up is old news.
  clear() { this._hush(); const h = this.g.hud; h.bannerT = 0; h.next = null; $('banner')?.classList.remove('on'); }

  // Who, with what, from how far, what they had left, who helped, and one tip.
  _how(P, killer, foodId, own) {
    const g = this.g, id = String(foodId || 'other'), env = id === 'tide' || id === 'edge' || id === 'burner' || id === 'roast' || id === 'pop';
    if (killer === P) killer = null;
    own = !!own && !!killer; // (my own blast, or the fire I walked into, right after they hit me)
    const act = Object.hasOwn(ACTS, id) ? ACTS[id] : null;
    const food = id === 'roast' ? (P.burnFood && P.burnFood !== 'burner' ? foodRoot(P.burnFood) : 'chili') : act ? act[0] : id === 'melonchunk' ? 'watermelon' : id === 'peel' ? 'peel' : foodRoot(id);
    const known = Object.hasOwn(FOODS, food), what = act ? act[1] : known ? FOODS[food].name : '';
    let hit = null; const by = new Map();
    for (const h of P.hitLog) { if (h.by === killer) hit = h; else if (h.by && h.by !== P && h.by !== killer) by.set(h.by, (by.get(h.by) || 0) + h.amt); }
    const dist = killer && !env && !own ? Math.round(hit ? hit.dist : killer.pos.distanceTo(P.pos)) : null;
    const nm = killer ? `<b style="color:${readable(killer.color)}">${esc(killer.name)}</b>` : '';
    const how = id === 'edge' ? (killer ? `off the counter, knocked by ${nm}` : 'off the counter') // (1.7)
      : id === 'pop' ? (killer ? `by flying toast, after ${nm} hit you` : 'by flying toast') // (2.0)
      : id === 'gift' && killer ? `by ${nm}'s Parting Gift` : id === 'thorns' && killer ? `by ${nm}'s Spiky Crust`
      : id === 'tide' ? (killer ? `by the Soap Tide, after ${nm} hit you` : 'by the Soap Tide')
      : id === 'burner' ? (killer ? `on the burner, after ${nm} hit you` : 'on the hot burner')
      : own ? `${id === 'roast' ? 'by the fire' : what ? `by your own ${what}` : 'by your own food'}, after ${nm} hit you`
      : id === 'roast' ? (killer ? `by ${nm}'s fire` : 'by the fire')
      : id === 'bite' && killer ? `bitten by ${nm}` : id === 'stink' && killer ? `by ${nm}'s stink`
      : killer ? `by ${nm}${what ? `'s ${what}` : ''}${dist >= 3 ? ` from ${dist} m` : ', up close'}`
      : what ? `by your own ${what}` : 'by the kitchen';
    let help = null;
    if (killer) for (const [a, n] of by) if (n >= 20 && (!help || n > help.n)) help = { name: a.name, color: readable(a.color), n: Math.round(n) };
    const trait = killer && killer.isBot && !g.arena.rottenMode ? g.brains.get(killer)?.trait?.name || '' : '';
    const key = env ? id : Object.hasOwn(TIPS, id) ? id : food;
    const tip = (own || (!killer && known)) && !env ? 'it hurts you too. Throw it from further away' : Object.hasOwn(ACT_TIPS, id) ? ACT_TIPS[id] : TIPS[key] || TIPS.other;
    return {
      how, name: killer?.name || '', color: killer ? readable(killer.color) : '#ffd447', trait, food: known ? food : '', env: env ? id : '', own, what, dist, help,
      left: killer?.alive ? Math.max(1, Math.ceil(killer.hp)) : null, full: killer?.maxHp || 200,
      tipFor: id === 'tide' ? 'Soap Tide' : id === 'burner' ? 'Burner' : id === 'roast' ? 'Fire' : what || 'Tip', tip,
    };
  }

  // ---- the end
  // It's over (main.js says so in every mode). A win: a moment of quiet, the fanfare, sprinkles in the world;
  // anything else: a soft sting, once.
  onOver(won = false, played = true) {
    const g = this.g;
    if (!g.player || g.sandbox.active || this.end) return;
    this._mark(false); this._num(''); this.pend = null; this._hush();
    this.end = { won, t: performance.now(), rang: false, next: 0 };
    if (won) { if (typeof g.music?.duck === 'function') g.music.duck(0, 0.4); }
    else if (played && performance.now() - this.lostAt > 2500) this._sound('lose', 0, 0.8);
  }
  _ending(dt) {
    const g = this.g, E = this.end, t = (performance.now() - E.t) / 1000;
    if (!E.won) return;
    if (!E.rang && t >= 0.4) { E.rang = true; if (!g.arena.active || g.online) g.sfx.play('win'); } // (offline the arena modes ring it themselves: arena.js)
    if (t > 2) return;
    // sprinkles: from the food's own particles, falling in front of the camera
    E.next -= dt;
    if (E.next > 0) return;
    E.next = 0.05;
    // (where the camera really looks: it's the spectator's own when I'm out, and I may be looking down)
    const cam = g.camera, c = cam.position, M = cam.matrixWorld.elements, d = 5 + Math.random() * 7;
    cam.getWorldDirection(_dir);
    const h = d * Math.tan(cam.fov * Math.PI / 360), side = (Math.random() * 2 - 1) * h * cam.aspect, up = (Math.random() * 0.7 - 0.05) * h;
    _at.set(c.x + _dir.x * d + M[0] * side + M[4] * up, c.y + _dir.y * d + M[1] * side + M[5] * up, c.z + _dir.z * d + M[2] * side + M[6] * up);
    const low = groundHeight(_at.x, _at.z, c.y) + 1.2; // (not under the floor: nearer, along the same line)
    if (_at.y < low && c.y > low) _at.lerp(c, (low - _at.y) / (c.y - _at.y));
    if (!hasLineOfSight(c, _at)) _at.lerp(c, 0.55); // (nor behind a wall)
    g.fx.spray('chunks', _at, 11, { speed: 3.5, up: 2, colors: SPRINKLES, size: 0.15, life: 1.9, grav: 0.3, drag: 1.6 });
  }
}
