// (1.6) Save the Cake's upgrades: after every wave each Titan picks one of three. They stay till the run is over, most of
// them stack, and two of some kinds together open up a super one. (The list, and what the cards say: perk-list.js.)
//
// What they do to a throw: transform (projectiles.js asks); to a hit: power, onHit; to a splat: onSplat (cake.js); to the
// Titan itself: speed, dashCool and a few numbers actors.js reads (quick, soup); what flies and stands about:
// perk-things.js. Everyone's own game does its own Titan's; what's for the whole crew counts in cake.team.
import * as THREE from 'three';
import { rand, clamp } from './core.js';
import { FOODS } from './foods.js';
import { isBoss } from './waves.js';
import { PERKS, PERK_BY_ID, RARITY, CHERRY, CRIT, CHILL, DASH, SOUP } from './perk-list.js';
import { Things } from './perk-things.js';
export { PERKS, PERK_BY_ID };

const COL = new THREE.Color('#ffd447'), CANDY = ['#ff4f9a', '#ffd23c', '#4fc3ff', '#6fdc7f', '#ff8a34', '#b77cff'].map((c) => new THREE.Color(c));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const _c = new THREE.Vector3();
// What an upgrade like "one more food" works on: anything thrown (not what a super move throws).
const THROWN = new Set(['tomato', 'banana', 'carrot', 'ice', 'soda', 'grapes', 'grape', 'blueberry', 'berry', 'chili', 'cookie', 'watermelon', 'pineapple', 'jelly', 'cucumber', 'cheese']);
// What upgrades do by themselves: that's no hit of yours, and it doesn't set off others.
const EFFECT = new Set(['zap', 'candy', 'mine', 'donut', 'meat', 'thorns', 'popcorn', 'buddy', 'turret', 'firework', 'shard', 'flambe', 'candle']);
const SHUFFLES = 3; // (the most you can keep)
// (what the bots like best; the rest is worth 3)
const LIKE = { double: 9, pop: 6, big: 6, fast: 6, zest: 6, zap: 6, toast: 6, crit: 6, bounce: 5, ring: 5, candle: 5, icing: 4, meatball: 8, helper: 7, homing: 6, snow: 6, finish: 6, eater: 7, safe: 5, spare: 5, cherry: 5, pierce: 4, mines: 4, tips: 0, party: 2, sweet: 2, luck: 3, arms: 2, far: 2, boots: 1, comet: 1, brave: 2 };

export class Perks {
  constructor(cake, defs = PERKS, byId = PERK_BY_ID) { this.cake = cake; this.defs = defs; this.byId = byId; this.game = cake.game; this.el = null; this.wait = new Map(); this.things = new Things(this); this.reset(); }
  reset() {
    this.open = false; this.choice = null; this.mine = false; this.wait.clear(); this.at = 0; this.shuffles = 1; this.odds = null;
    const g = this.game; for (const a of new Set([...(g.botActors || []), ...(g.actors || [])])) if (a.perks) { this.enter(a); a.perks = null; } // (1.9.2: the bots that made way for a player too: they stayed quicker in every mode after)
    this.things.clear(); this._draw(false);
  }
  // A Titan joins the crew: with nothing yet.
  enter(a) { Object.assign(a, { perks: {}, quick: 1, soup: 1, cherryN: 0, coneN: 0, rowN: 0, rowAt: -9, feastN: 0, feastUntil: 0, zapAt: 0, bombAt: 0, rocketAt: 0, throwAt: -9, spareUsed: 0, stungAt: -9 }); }
  has(a, id) { return this.level(a, this.byId[id]); }
  level(a, p) { return (p.team ? this.cake.team[p.id] : a?.perks?.[p.id]) || 0; }
  // All of a Titan's (and the crew's), the rarest first: [upgrade, level].
  list(a) { return this.defs.map((p) => [p, this.level(a, p)]).filter(([p, n]) => n && p.id !== 'slice').sort((x, y) => y[0].r - x[0].r || y[1] - x[1]); }

  // (carrying on with a run, resume.js: everyone's upgrades as they were, without a word)
  bring(A, each, team, shuffles) {
    const ok = (o) => Object.entries(o || {}).filter(([id, n]) => this.byId[id] && n > 0).map(([id, n]) => [id, Math.min(this.byId[id].max, n | 0)]);
    A.forEach((a, i) => { this.enter(a); a.perks = Object.fromEntries(ok(each[i])); if (a.perks.soup) a.soup = SOUP(a.perks.soup); });
    Object.assign(this.cake.team, Object.fromEntries(ok(team))); this.shuffles = clamp(shuffles | 0, 0, SHUFFLES);
    if (this.cake.team.toast) { this.cake.toasters = this.cake.team.toast; this.cake._toastersShow(); }
  }

  // ---------------------------------------------------------------- picking
  // (the host's game) A wave is done: everyone gets three cards.
  deal(wave) { this.cake.event('cards', wave); }
  dealt() { // (every game: for its own Titans)
    const g = this.game;
    this.open = true; this.mine = false; this.at = g.time; this.choice = null; this.wait.clear();
    for (const a of g.actors) {
      if (a.left || !a.alive) continue;
      if (a.isRemote) { this.wait.set(a, 0); continue; }
      this.wait.set(a, a.isBot ? g.time + rand(0.8, 2.6) : 0);
      if (a === g.player) { this.mine = true; this._hand(); }
    }
  }
  _hand(again = false) {
    const g = this.game; this.odds = this.chances(g.player); this.choice = this.offer(g.player); const r = Math.max(...this.choice.map((p) => p.r));
    if (again) g.sfx.play('shuffle', null, 0.9); if (r) g.sfx.play(`rare:${r}`, null, 0.7); else if (!again) g.sfx.play('cards', null, 0.8);
  }
  // What a Titan could be given of a kind: not finished yet, and worth something to it.
  _pool(a, r) { const has = (id) => this.level(a, this.byId[id]); return this.defs.filter((p) => p.r === r && this.level(a, p) < p.max && (!p.of || p.of.every(has)) && (!p.when || p.when(this.cake, has, a))); }
  // How likely each kind of hand is: common, rare, epic, super. (It's written under the cards.)
  chances(a) {
    const n = this.cake.wave, boss = isBoss(n), k = a.perks?.luck || 0, sup = this._pool(a, 3).length ? (boss ? 0.35 : 0.16 + 0.03 * k) : 0;
    let epic = boss ? 0.38 : Math.min(0.22, 0.07 + 0.008 * n) + 0.04 * k, rare = boss ? 0.62 : Math.min(0.46, 0.26 + 0.012 * n) + 0.06 * k;
    if (!this._pool(a, 2).length) { rare += epic; epic = 0; } if (!this._pool(a, 1).length) rare = 0;
    epic *= 1 - sup; rare *= 1 - sup; return [Math.max(0, 1 - sup - epic - rare), rare, epic, sup];
  }
  // Three cards, all of one kind (too few of it left: the rest from the next one down).
  offer(a) {
    const C = this.cake, O = this.chances(a); let r = 0, x = Math.random(); for (let i = 0; i < 4; i++) { if (x < O[i]) { r = i; break; } x -= O[i]; }
    const out = []; for (const q of [r, r - 1, r - 2, r - 3, r + 1, r + 2]) { const L = q >= 0 && q < 4 ? this._pool(a, q) : []; while (out.length < 3 && L.length) out.push(L.splice((Math.random() * L.length) | 0, 1)[0]); }
    if (C.left() <= 5 && C.lost() >= 2 && !out.some((p) => p.id === 'slice') && Math.random() < (C.left() <= 3 ? 0.75 : 0.4)) out[2] = this.byId.slice; // (it's getting tight: cake is on offer too)
    return out.sort(() => Math.random() - 0.5);
  }
  // Card k (0 to 2) is mine.
  pick(k) {
    const p = this.choice?.[k], g = this.game; if (!this.mine || !p || g.time - this.at < 0.35) return false;
    this.mine = false; this.give(g.player, p.id); this.wait.delete(g.player);
    if (g.online) g.net.event('kp', g.round.id, p.id);
    g.sfx.play('perk', null, 0.9); if (p.r > 1) g.sfx.play(`rare:${p.r}`, null, 0.6); g.hud.ultFlash?.(RARITY[p.r].color);
    this._draw(true, k);
    return true;
  }
  // Three other cards.
  shuffle() {
    const g = this.game; if (!this.mine || this.shuffles < 1 || g.time - this.at < 0.35) return false;
    this.shuffles--; this.at = g.time - 0.1; this._hand(true); return true;
  }
  earn(n = 1) { const was = this.shuffles; this.shuffles = Math.min(SHUFFLES, was + n); return this.shuffles > was; }
  // A Titan gets one, or one level more of it (every game hears of every one).
  give(a, id, how = 'picked') {
    const g = this.game, C = this.cake, p = this.byId[id]; if (!p || !a) return;
    const n = Math.min(p.max, this.level(a, p) + 1);
    if (p.id === 'slice') { if (C.host) C.event('slices', 2); }
    else if (p.team) { C.team[id] = n; if (id === 'toast') { C.toasters = n; C._toastersShow(); g.sfx.play('boing', C.pos, 1); } }
    else {
      if (!a.perks) this.enter(a); a.perks[id] = n;
      if (id === 'crust' && !a.isRemote) { a.maxHp += 60; a.hp += 60; }
      if (id === 'soup') a.soup = SOUP(n);
    }
    if (!a.isRemote && a.alive) { g.fx.star(a.center(), new THREE.Color(RARITY[p.r].color), 1.2 + 0.3 * p.r); g.fx.burst('jump', a.pos, 1); }
    if (a !== g.player) g.hud.feed(`<b style="color:${a.color}">${esc(a.name)}</b> <em>${how} ${p.name}</em>`, false);
    if (p.r === 3 && g.player) g.hud.call(a === g.player ? `${p.name.toUpperCase()}!` : `${a.name} has ${p.name}!`, RARITY[3].color, 4, 1.8);
  }
  remote(a, id, present = false) { if (!present) this.wait.delete(a); this.give(a, id, present ? 'unwrapped' : 'picked'); } // (1.6.1: theirs, online)
  // A present is opened: one level more of something you have (or something new).
  gift(a) {
    const g = this.game, up = this.defs.filter((p) => p.r < 3 && p.id !== 'slice' && this.level(a, p) > 0 && this.level(a, p) < p.max), L = up.length ? up : this._pool(a, 0), p = L[(Math.random() * L.length) | 0]; if (!p) return null;
    this.give(a, p.id, 'unwrapped'); if (g.online) g.net.event('kp', g.round.id, p.id, a.isBot ? g.net._peerOf(a) : undefined, 1);
    return p;
  }
  // (1.6.1) Dropped in late: about as many upgrades as the others have by now, picked for it, without a word.
  catchUp(a, n) {
    for (let i = 0; i < Math.min(30, n); i++) {
      const L = this.offer(a).filter((p) => !p.team && p.id !== 'slice'); if (!L.length) continue; const p = this._botPick(a, L);
      a.perks[p.id] = Math.min(p.max, (a.perks[p.id] || 0) + 1); if (p.id === 'crust') { a.maxHp += 60; a.hp = a.maxHp; } if (p.id === 'soup') a.soup = SOUP(a.perks.soup);
    }
  }
  // Has everyone picked? (left: s until the rest are picked for; on your own nobody hurries you)
  done(left) {
    const g = this.game; let waiting = 0;
    for (const [a] of this.wait) if (!a.left && a.alive && g.actors.includes(a)) waiting++;
    if (!waiting) return g.time - this.at > 1.1;
    return g.online && left <= 0;
  }
  close() { this.cake.event('cardsoff'); }
  closed() { if (this.mine && this.choice) { this.at = -9; this.pick((Math.random() * this.choice.length) | 0); } this.open = false; this.mine = false; this._draw(false); }
  update(dt, now) {
    const g = this.game, party = this.cake.frenzyT > 0 ? 0.8 : 0;
    for (const a of g.actors) if (!a.isRemote) a.quick = 1 + 0.25 * (a.perks?.fast || 0) + party + (now < a.feastUntil ? 0.8 : 0);
    this.things.update(dt, now);
    if (!this.open) return;
    for (const [a, t] of this.wait) if (t && now >= t) { this.wait.delete(a); const p = this._botPick(a, this.offer(a)); this.give(a, p.id); if (g.online) g.net.event('kp', g.round.id, p.id, g.net._peerOf(a)); }
    this._draw(true);
  }
  _botPick(a, L) { let best = L[0], bs = -1; for (const p of L) { const s = (p.id === 'slice' ? (this.cake.left() <= 5 ? 10 : 3) : p.r === 3 ? 12 : LIKE[p.id] ?? 3) + rand(0, 4); if (s > bs) { bs = s; best = p; } } return best; }

  _here(a) { return a.alive && !a.left; }
  _timeLeft() { return this.cake.t; }
  // The cards themselves: over the game, three in a row. Keys 1, 2, 3 (R: three others), a click or a tap.
  _make() {
    const g = this.game, el = this.el = document.createElement('div'); el.className = 'fx-perks'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Pick an upgrade');
    el.innerHTML = '<p></p><div class="row"></div><div class="foot"><button type="button" class="shuf" data-touch-btn><kbd>R</kbd><span>Shuffle</span><i></i></button><small></small></div><div class="own"></div>';
    const act = (b) => { if (b.classList.contains('shuf')) this.shuffle(); else this.pick(+b.dataset.k); };
    el.addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (b) { e.preventDefault(); e.stopPropagation(); act(b); } });
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && e.detail === 0) act(b); }); // (a keyboard's)
    addEventListener('keydown', (e) => { // (first in line: while the cards are up, 1 to 3 don't change your food)
      if (el.hidden || !this.mine || g.paused || e.repeat || e.target?.closest?.('input, textarea')) return;
      const m = /^(?:Digit|Numpad)([1-3])$/.exec(e.code); if (!m && e.code !== 'KeyR') return;
      e.stopImmediatePropagation(); if (m) this.pick(+m[1] - 1); else this.shuffle();
    }, true);
    document.body.append(el); el.hidden = true;
  }
  _card(p, i) {
    const n = this.level(this.game.player, p) + 1, R = RARITY[p.r], dots = p.max > 1 && p.max < 6 ? `<i class="lv" aria-label="level ${n} of ${p.max}">${Array.from({ length: p.max }, (_, k) => `<s${k < n ? ' class="on"' : ''}></s>`).join('')}</i>` : p.max > 6 && p.id !== 'slice' && n > 1 ? `<i class="lv">Level ${n}</i>` : '';
    return `<button type="button" data-k="${i}" data-touch-btn class="r${p.r}" style="--i:${i};--c:${R.color}"><kbd>${i + 1}</kbd><em>${R.name}${p.team ? ' · for all' : ''}</em><img alt="" src="${p.icon}"><b>${p.name}</b><span>${p.what(n)}</span>${p.of ? `<u>${p.of.map((id) => this.byId[id].name).join(' + ')}</u>` : dots}</button>`;
  }
  _draw(on, taken = -1) {
    const g = this.game;
    if (!on || !g.player) { if (this.el && !this.el.hidden) { this.el.hidden = true; document.documentElement.classList.remove('picking'); } return; }
    if (!this.el) this._make();
    const el = this.el, small = el.querySelector('small'); document.documentElement.classList.toggle('picking', this.mine);
    if (this.mine && (el.hidden || this.drawn !== this.choice)) {
      this.drawn = this.choice; el.hidden = false; el.classList.remove('done');
      el.querySelector('p').textContent = 'Pick an upgrade';
      el.querySelector('.row').innerHTML = this.choice.map((p, i) => this._card(p, i)).join('');
      const S = el.querySelector('.shuf'); S.hidden = false; S.disabled = this.shuffles < 1; S.querySelector('i').textContent = this.shuffles; S.setAttribute('aria-label', `Shuffle: three other cards, ${this.shuffles} left`);
      small.textContent = this.odds.map((v, i) => (v > 0.004 ? `${RARITY[i].name} ${Math.round(v * 100)}%` : '')).filter(Boolean).join(' · ');
      const L = this.list(g.player); el.querySelector('.own').innerHTML = L.slice(0, 22).map(([p, n]) => `<span style="--c:${RARITY[p.r].color}" title="${p.name}"><img alt="${p.name}" src="${p.icon}">${n > 1 ? `<i>${n}</i>` : ''}</span>`).join('');
    }
    if (taken >= 0) { el.classList.add('done'); el.querySelectorAll('.row button').forEach((b, i) => { b.classList.toggle('on', i === taken); b.disabled = true; }); el.querySelector('.shuf').hidden = true; small.textContent = ''; this.offAt = g.time + 0.9; }
    if (!this.mine && !el.hidden) {
      const names = [...this.wait.keys()].filter((a) => a !== g.player && this._here(a)).map((a) => a.name), t = names.length ? `Waiting for ${names.slice(0, 2).join(' and ')}` : '';
      if (small.textContent !== t) small.textContent = t;
      if (g.time > (this.offAt || 0)) el.hidden = true;
    } else if (this.mine && g.online) { const s = Math.max(0, Math.ceil(this._timeLeft())), t = s <= 12 && s > 0 ? `Pick one: ${s} s` : s ? 'Pick one!' : '', p = el.querySelector('p'); if (t && p.textContent !== t) p.textContent = t; }
  }

  // ---------------------------------------------------------------- what they do
  speed(a) { const C = this.cake; return (1 + 0.12 * (a.perks?.sugar || 0)) * (C.frenzyT > 0 ? 1.12 : 1) * (C.phase === 'wave' && C.W.id === 'sugar' ? 1.2 : 1); }
  dashCool(a) { return a.perks?.sugar ? DASH(a.perks.sugar) : 1; }
  // How much harder it hits than on its own (about: the big ones have health to match, cake.js _power).
  strength(a) {
    const P = a.perks || {}, n = (id) => P[id] || 0;
    return (1 + 0.6 * n('double')) * (1 + 0.2 * n('big')) * (1 + 0.2 * n('fast')) * (1 + 0.26 * n('crit')) * (1 + 0.2 * n('zest') + 0.05 * n('eater') * Math.floor(this.cake.stats(a).splats / 40) + 0.3 * n('snow') + 0.15 * (n('close') + n('far') + n('brave') + n('spice')))
      + 0.2 * (n('hot') + n('cherry') + n('ring') + n('zap') + n('helper') + 2 * n('army') + n('meatball') * (1 + n('meteor')) + n('thunder')) * this.cake.grow;
  }
  // A throw, before it's thrown: the same one bigger, more of them, one that jumps on or blows up. (null: as it is)
  transform(o) {
    const a = o.owner, P = a?.perks; if (!P || o.local || o.kp || !THROWN.has(o.food)) return null;
    if (o.remote) return o.more ? [{ ...o, kp: 1 }, ...this._fan({ ...o, kp: 1 }, o.more, o.radius ?? 0.35, o)] : null; // (1.6.1: as it left their hand; the others are like the first)
    const g = this.game, C = this.cake, now = g.time, party = C.frenzyT > 0 ? 1 : 0, more = (P.double || 0) + party + (now < a.feastUntil ? 2 : 0), big = (P.big || 0) + party, bn = (P.bounce || 0) + (P.pinball ? 3 : 0);
    let bomb = 0;
    if (now - a.throwAt > 0.03) { // (all that leaves the hand at once is one throw)
      a.throwAt = now; const every = Math.min(P.cherry ? CHERRY(P.cherry) : 99, C.W.id === 'cherries' && C.phase === 'wave' ? 5 : 99);
      if (every < 99 && ++a.cherryN >= every && now - a.bombAt > 0.45) { a.cherryN = 0; a.bombAt = now; bomb = 1; }
      if (P.icecream && ++a.coneN >= 5 && now - a.bombAt > 0.45) { a.coneN = 0; a.bombAt = now; bomb = 2; }
    }
    if (!more && !big && !bn && !bomb && !P.pierce && !P.homing) return null;
    const r = o.radius ?? FOODS[o.food]?.radius ?? 0.35, one = { ...o, kp: 1, bn, px: P.pierce || 0, home: P.homing || 0, pin: P.pinball ? 1 : 0 };
    if (big) { one.radius = r * (1 + 0.2 * big); one.big = 1 + 0.24 * big; one.turret = (o.turret || 1) * (1 + 0.2 * big); }
    const out = [bomb ? { ...one, bomb, big: (one.big || 1) * (bomb > 1 ? 1.7 : 1.15), radius: (one.radius ?? r) * (bomb > 1 ? 1.6 : 1) } : one];
    if (this.game.online) out[0].more = more; // (1.6.1: one message for all of them)
    return [...out, ...this._fan(one, more, r, o)];
  }
  // The others of a throw, to the left and right of the first.
  _fan(one, more, r, o, k0 = 1) { // (k0: how far they spread)
    const out = [];
    for (let i = 1; i <= more; i++) {
      const w = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (o.vel.length() > 40 ? 0.05 : 0.085) * k0, c = Math.cos(w), s = Math.sin(w), v = o.vel.clone();
      v.set(o.vel.x * c - o.vel.z * s, o.vel.y, o.vel.x * s + o.vel.z * c);
      const x = -o.vel.z, z = o.vel.x, l = Math.hypot(x, z) || 1, k = (i % 2 ? 1 : -1) * r * 0.9, pos = o.pos.clone(); pos.x += x / l * k; pos.z += z / l * k;
      out.push({ ...one, more: 0, quiet: 1, ck: 0, pos, vel: v, seek: o.seek ? null : o.seek, retarget: o.seek ? 45 : o.retarget });
    }
    return out;
  }
  // What a Titan's upgrades make of a hit: { m: times as hard, crit }.
  power(b, by, food, o) {
    const P = by.perks; if (!P) return null;
    let m = 1 + 0.2 * (P.zest || 0), crit = false; // (these add up: a crew gets stronger all the time, but it never runs away from the bugs for good)
    if (P.eater) m += 0.05 * P.eater * Math.floor(this.cake.stats(by).splats / 40);
    if (P.snow) m += Math.min(P.snow > 1 ? 1.2 : 0.6, (P.snow > 1 ? 0.03 : 0.02) * by.rowN);
    if (P.brave) m += (P.brave > 1 ? 0.9 : 0.5) * (1 - clamp(by.hp / by.maxHp, 0, 1));
    if (P.spice && (b.isBurning() || b.iced || b.isFrozen() || b.isTripped() || b.slowAmount() > 0)) m += 0.4 * P.spice;
    if (!o.dot && !EFFECT.has(food)) {
      const d = Math.hypot(b.pos.x - by.pos.x, b.pos.z - by.pos.z);
      if (P.close && d < 8) m += 0.35 * P.close; if (P.far && d > 16) m += 0.35 * P.far;
      if (P.first && b.hp >= b.maxHp) m *= P.first > 1 ? 2.6 : 2;
      if (P.crit && Math.random() < CRIT(P.crit)) { m *= 3; crit = true; }
    }
    return { m, crit };
  }
  onHit(b, by, food, o) {
    const P = by.perks, C = this.cake; if (!b.alive || o.dot || EFFECT.has(food)) return;
    if (C.W.id === 'frost' && C.phase === 'wave' && Math.random() < 0.3) this._freeze(b, 1.3);
    if (!P) return;
    if (P.hot) b.burn(2.6, by, 'chili');
    if (P.chill && Math.random() < CHILL(P.chill)) this._freeze(b, 1.2);
    if (P.sticky) b.addSticky(P.sticky > 1 ? 0.55 : 0.4, 2.2);
    if (P.zap && this.game.time > by.zapAt) { by.zapAt = this.game.time + 0.22; this.things.chain(b, by, P.zap + 1, 10 * P.zap * C.grow); }
  }
  _freeze(b, dur) { if (b.applyHardCC('frozen', dur)) this.game.fx.burst('ice', b.center(_c), 0.6); }
  onSplat(b, by, food) {
    const P = by.perks, C = this.cake, g = this.game; if (!P) return;
    if (P.pop && food !== 'candy') C.pops.push({ t: 0.08, x: b.pos.x, y: b.pos.y, z: b.pos.z, by, r: 2.9 + 0.5 * P.pop, dmg: (11 + 12 * P.pop) * C.grow, food: 'candy', fx: 2 });
    if (P.dessert && !by.jelly) { const n = 2.5 * P.dessert * Math.min(4, b.K.pts); if (by.hp < by.maxHp) { by.heal(n); if (by === g.player && b.K.pts >= 3) g.feel.yum(n); } }
    if (P.wildfire && b.isBurning() && food !== 'flambe') C.pops.push({ t: 0.05, x: b.pos.x, y: b.pos.y, z: b.pos.z, by, r: 3 + 0.8 * P.wildfire, dmg: 9 * P.wildfire * C.grow, food: 'flambe', fx: 3 });
    if (P.shatter && (b.iced || b.isFrozen()) && food !== 'shard') C.pops.push({ t: 0.03, x: b.pos.x, y: b.pos.y, z: b.pos.z, by, r: 3 + 0.6 * P.shatter, dmg: 20 * P.shatter * C.grow, food: 'shard', fx: 4 });
    if (P.fireworks && food !== 'firework') this.things.rocket(b.pos, by);
    if (P.buffet && g.time > by.feastUntil && ++by.feastN >= 15) { by.feastN = 0; by.feastUntil = g.time + 5; if (by === g.player) { g.hud.call('ALL YOU CAN EAT!', RARITY[3].color, 4, 1.4); g.sfx.play('party', null, 0.5); } }
  }
  // One of those bursts, seen and heard (cake.js _pops). 2: candy, 3: flames, 4: ice.
  burst(p) {
    const g = this.game; _c.set(p.x, p.y + 0.8, p.z);
    if (p.fx === 3) { g.fx.burst('fire', _c, 1.1); g.sfx.play('splat:chili', _c, 0.5); for (const b of this.cake.targets()) if (b.alive && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < p.r) b.burn(3, p.by, 'chili'); }
    else if (p.fx === 4) { g.fx.burst('ice', _c, 1.2); g.sfx.play('splat:ice', _c, 0.7); }
    else { g.fx.spray('chunks', _c, 12, { speed: 8, up: 6, colors: CANDY, size: 0.13, life: 0.7 }); g.fx.star(_c, CANDY[(Math.random() * 6) | 0], 1); g.sfx.play('popcorn', _c, 0.6); }
  }
  // Where a food that hit a bug jumps on to: the nearest other one. (p: projectiles.js)
  next(p) {
    const C = this.cake; let best = null, bd = 13; for (const b of C.targets()) { if (!b.alive || p.hitSet.has(b)) continue; const d = b.pos.distanceTo(p.pos); if (d < bd) { bd = d; best = b; } }
    if (!best) return false;
    const v = Math.max(24, Math.min(34, p.vel.length())), c = best.center(); p.vel.subVectors(c, p.pos).setLength(v); p.gravity = 0.25; p.seek = best; p.turn = Math.max(p.turn, 9); p.speed = v; p.roll = false; p.phase = 'out'; p.life = Math.min(p.life, 1); p.bn--; p.pos.addScaledVector(p.vel, 0.012);
    if (p.pin) p.turret = (p.turret || 1) * 1.2;
    this.game.sfx.play('boing', p.pos, 0.5);
    return true;
  }
  // A Cherry Bomb goes off; or a giant snowball, and everything round it freezes.
  bomb(p) {
    const g = this.game, C = this.cake, own = g.authFor(p.owner);
    if (p.bomb > 1) {
      g.fx.burst('ice', p.pos, 2.6); g.fx.spray('puffs', p.pos, 10, { speed: 7, up: 3, colors: [new THREE.Color('#ffffff'), new THREE.Color('#dff4ff')], size: 0.7, life: 0.5, grav: 0, grow: 1.6 }); g.sfx.play('freezeall', p.pos, 0.5); g.sfx.play('splat:ice', p.pos, 1);
      if (own) { C.blast(p.pos.x, p.pos.y - 0.5, p.pos.z, 5.2, 34 * C.grow, p.owner, 'cone', 4); for (const b of C.targets()) if (b.alive && Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < 5.4) this._freeze(b, 2); }
      return;
    }
    g.fx.burst('tomato', p.pos, 1.5); g.fx.burst('fire', p.pos, 1); g.sfx.play('boom', p.pos, 0.8); g.fx.star(p.pos, COL, 2);
    if (own) C.blast(p.pos.x, p.pos.y - 0.5, p.pos.z, 4.6, 60 * C.grow, p.owner, 'cherry', 11);
    g.feel.blast({ point: p.pos, strength: 0.5, r: 4 });
  }
}
