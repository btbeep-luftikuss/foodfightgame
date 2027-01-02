// (1.7) Last Crumb's upgrades: after a round, everyone who lost it picks one of three cards. They stay till the match is over.
// The cards, the keys and the look are Save the Cake's (perks.js); what they do here is for fighting Titans.
import { clamp } from './core.js';
import { FOODS } from './foods.js';
import { Perks } from './perks.js';
import { PERK_BY_ID as P0, SOUP } from './perk-list.js';

const pc = (v) => `${Math.round(v * 100)}%`;
const take = (id, r, max, name, what, like = 4, icon = id) => ({ id, r, max, name, what, like, icon: P0[icon].icon });
export const BRAWL_PERKS = [
  take('big', 0, 3, 'Big Portions', () => 'Bigger food that hits 12% harder', 7),
  take('fast', 0, 3, 'Fast Food', () => 'Throw and charge 18% faster', 7),
  take('sugar', 0, 3, 'Sugar Rush', () => 'Run 10% faster and dash more often', 4),
  take('crust', 0, 4, 'Thick Crust', () => '35 more health', 6),
  take('glaze', 0, 2, 'Honey Glaze', (n) => `Start every round with ${n * 40} glaze over your health`, 6, 'bubble'),
  take('snack', 0, 2, 'Packed Lunch', (n) => `Heal ${n * 6} a second when nothing has hit you for 2 seconds`, 4),
  take('close', 0, 2, 'Up Close', () => '22% more damage within 8 m', 5),
  take('far', 0, 2, 'Long Shot', () => '22% more damage over 14 m away', 4),
  take('first', 0, 2, 'First Bite', (n) => `Your first hit on each rival counts ${n > 1 ? 'double' : 'half as much again'}`, 5),
  take('brave', 0, 2, 'Brave Bite', (n) => `The less health you have, the harder you hit: up to ${n > 1 ? 70 : 40}%`, 4),
  take('rubber', 0, 2, 'Rubber Boots', (n) => `The soap hurts you ${n > 1 ? '80%' : 'half'} ${n > 1 ? 'less' : 'as much'}`, 2, 'boots'),
  take('sticky', 1, 2, 'Sticky Fingers', (n) => `Your hits make rivals ${n > 1 ? 'very slow' : 'slow'} for a moment`, 5),
  take('hot', 1, 2, 'Hot Sauce', (n) => `Your hits set rivals on fire for ${n > 1 ? 3 : 1.5} seconds`, 6),
  take('chill', 1, 2, 'Brain Freeze', (n) => `${pc(n > 1 ? 0.22 : 0.13)} of your hits freeze your rival`, 6),
  take('soup', 1, 1, 'Super Soup', () => 'Super moves are ready twice as fast', 6),
  take('thorns', 1, 2, 'Spiky Crust', (n) => `Whoever hurts you gets ${20 * n}% of it back`, 5),
  take('spice', 1, 2, 'Bitter Sweet', () => '25% more damage to rivals who burn, freeze, slip or stick', 4),
  take('dessert', 1, 2, 'Second Dessert', (n) => `Every splat heals you by ${n * 60}, and gives you ${n * 30} glaze in the next round`, 5),
  take('double', 2, 2, 'Double Helping', () => 'Every throw is one more food (the extra one hits half as hard)', 9),
  take('spare', 2, 1, 'Spare Life', () => 'Once a round you get up again with half your health, even after a fall', 9),
  take('gift', 2, 2, 'Parting Gift', () => 'When you are splatted you blow up', 5, 'cherry'),
];
const BY_ID = Object.fromEntries(BRAWL_PERKS.map((p) => [p.id, p]));
const THROWN = new Set(['tomato', 'banana', 'carrot', 'ice', 'soda', 'grapes', 'grape', 'blueberry', 'berry', 'chili', 'cookie', 'watermelon', 'pineapple', 'jelly', 'cucumber', 'cheese']);
const SELF = new Set(['thorns', 'gift', 'roast', 'burning', 'burner', 'tide']);
const tiny = (food, amt) => amt < (food === 'storm' || food === 'flames' ? 4 : 2); // (1.9.1: it was under 4 for all: a banana or cucumber cut up by a utensil did nothing with half the cards)
const CARDS_MAX = 10; // (2.0: so many each, and no more)
const FAN = 0.3; // (1.9.1: Double Helping: the extra food flies closer to the first, and hits what you aim at)

export class BrawlPerks extends Perks {
  constructor(brawl) { super(brawl, BRAWL_PERKS, BY_ID); }
  enter(a) { super.enter(a); a.biteSet = new Map(); a.treat = 0; }
  _here(a) { return !a.left; } // (1.7: the splatted ones pick too)
  _timeLeft() { return this.cake.cardsFor() - this.cake.t; }
  count(a) { let n = 0; for (const k in a.perks || {}) n += a.perks[k]; return n; }

  // ---------------------------------------------------------------- picking: only those who lost the round
  dealt(winner) {
    const g = this.game; this.open = true; this.mine = false; this.at = g.time; this.choice = null; this.wait.clear();
    for (const e of this.cake.roster) {
      const a = this.cake.actorOf(e.id); if (!a || a === winner || !this._deals(a)) continue;
      this.wait.set(a, a.isBot && !a.isRemote ? g.time + 0.8 + Math.random() * 1.8 : 0);
      if (a === g.player) { this.mine = true; this._hand(); }
    }
  }
  chances(a) { const n = this.cake.bout, behind = clamp(this.cake.behind(a), 0, 3); let epic = this._pool(a, 2).length ? Math.min(0.3, 0.06 + 0.03 * n + 0.05 * behind) : 0, rare = this._pool(a, 1).length ? 0.34 + 0.05 * behind : 0; return [1 - epic - rare, rare, epic, 0]; }
  any(winner) { return this.cake.roster.some((e) => { const a = this.cake.actorOf(e.id); return a && a !== winner && !a.left && this._deals(a); }); } // (2.0: is there anybody left to pick, with room for another card?)
  _deals(a) { return this.count(a) < CARDS_MAX && this.offer(a).length > 0; }
  // Has everyone picked? (left: s until the rest are picked for; on your own nobody hurries you)
  done(left) { const g = this.game; let n = 0; for (const [a] of this.wait) if (g.actors.includes(a) && !a.left) n++; return n ? g.online && left <= 0 : g.time - this.at > 1.1; }
  give(a, id, how = 'picked', quiet = false) {
    const g = this.game, p = BY_ID[id]; if (!p || !a) return; if (!a.perks) this.enter(a);
    a.perks[id] = Math.min(p.max, (a.perks[id] || 0) + 1); this.fit(a);
    if (!quiet) this.say(a, id, how);
  }
  say(a, id, how = 'picked') { const g = this.game, p = BY_ID[id]; if (p && a !== g.player) g.hud.feed(`<b style="color:${a.color}">${String(a.name).replace(/[&<>"]/g, '')}</b> <em>${how} ${p.name}</em>`, false); }
  // The numbers the Titan itself reads.
  fit(a) { const P = a.perks || {}; a.quick = 1 + 0.18 * (P.fast || 0); a.soup = P.soup ? SOUP(1) : 1; if (!a.isRemote) a.maxHp = this.health(a); }
  health(a) { return 200 + 35 * (a?.perks?.crust || 0); }
  _botPick(a, L) { let best = L[0], bs = -1; for (const p of L) { const s = p.like + Math.random() * 5; if (s > bs) { bs = s; best = p; } } return best; }
  catchUp(a, n) { for (let i = 0; i < n; i++) { const L = this.offer(a); if (L.length) this.give(a, this._botPick(a, L).id, 'has', true); } }
  // Rounds and the rest: healing between hits.
  update(dt, now) {
    const g = this.game;
    for (const a of g.actors) if (a.alive && !a.isRemote && a.perks?.snack && now - Math.max(a.lastHitAt || -9, a.hurtAt || -9) > 2 && a.hp < a.maxHp && this.cake.phase === 'fight') a.heal(6 * a.perks.snack * dt); // (1.9.1: it was 4 after 4 s: 10 health a round)
    if (!this.open) return;
    for (const [a, t] of this.wait) if (t && now >= t) { this.wait.delete(a); const p = this._botPick(a, this.offer(a)); this.give(a, p.id); if (g.online) g.net.event('kp', g.round.id, p.id, g.net._peerOf(a)); }
    this._draw(true);
  }

  // ---------------------------------------------------------------- what they do
  speed(a) { return 1 + 0.1 * (a.perks?.sugar || 0); }
  transform(o) {
    const P = o.owner?.perks; if (!P || o.local || o.kp || !THROWN.has(o.food)) return null;
    if (o.remote) return o.more ? [{ ...o, kp: 1 }, ...this._fan({ ...o, kp: 1, turret: (o.turret || 1) * 0.5 }, o.more, o.radius ?? 0.35, o, FAN)] : null;
    if (!P.double && !P.big) return null;
    const big = P.big || 0, r = o.radius ?? FOODS[o.food]?.radius ?? 0.35, one = { ...o, kp: 1 };
    if (big) { one.radius = r * (1 + 0.14 * big); one.big = 1 + 0.2 * big; one.turret = (o.turret || 1) * (1 + 0.12 * big); }
    const more = P.double || 0; if (!more) return [one];
    return [{ ...one, ...(this.game.online ? { more } : {}) }, ...this._fan({ ...one, turret: (one.turret || 1) * 0.5 }, more, r, o, FAN)];
  }
  // A hit, before it counts: how much harder it is.
  hit(b, by, food, amt, o) {
    const P = by?.perks; if (!P || by === b || SELF.has(food) || o.dot) return amt; let m = 1;
    const d = Math.hypot(b.pos.x - by.pos.x, b.pos.z - by.pos.z);
    if (P.close && d < 8) m += 0.22 * P.close; if (P.far && d > 14) m += 0.22 * P.far;
    if (P.brave) m += (P.brave > 1 ? 0.7 : 0.4) * (1 - clamp(by.hp / (by.maxHp || 200), 0, 1));
    if (P.spice && (b.isBurning() || b.isFrozen() || b.isTripped() || b.slowAmount?.() > 0)) m += 0.25 * P.spice;
    if (P.first && by.biteSet && !tiny(food, amt)) { const now = this.game.time, t = by.biteSet.get(b) ?? now; by.biteSet.set(b, t); if (now - t < 0.4) m += P.first > 1 ? 1 : 0.5; } // (1.9.1: all of the throw: of a bunch of grapes only one counted)
    return amt * m;
  }
  // Spiky Crust: in the game of whoever gets it back.
  sting(b, by, food, amt, o) { const n = b.perks?.thorns; if (n && by && by !== b && by.alive && !SELF.has(food) && !o.dot && !tiny(food, amt) && !by.isRemote) this.game.damage(by, amt * 0.2 * n, b, 'thorns'); }
  // It counted (in the game of whoever was hit).
  landed(b, by, food, amt, o) {
    const P = by?.perks; if (!P || by === b || SELF.has(food) || o.dot || !b.alive || tiny(food, amt)) return;
    if (P.hot) b.burn(P.hot > 1 ? 3 : 1.5, by, 'chili');
    if (P.chill && Math.random() < (P.chill > 1 ? 0.22 : 0.13) * Math.min(1, amt / 4)) this._freeze(b, 0.9);
    if (P.sticky) b.addSticky(P.sticky > 1 ? 0.4 : 0.25, 1.4);
  }
}
