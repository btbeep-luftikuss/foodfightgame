// Coins and the skin shop (0.30). You earn coins for every match (vs bots or online): for taking part,
// for each splat, for how long you lasted and for winning. (0.76) Coins open skin boxes, Blooket style:
// each box costs the same every time and gives one of its skins at random, rarer ones less often; a skin
// you already have pays some coins back. The first 13 skins are free for everyone.
//
// The wallet lives on this device (browser storage), like the chosen skin. If storage is blocked it
// still works, for this visit only.
import { SKINS, SKIN_BY_ID, PACKS } from './skins.js';
import { key } from './who.js';

export const STARTER_COINS = 500;  // a welcome gift, enough for a first box

// How likely each skin in a box is, by its rarity (relative weights; see boxOdds), and the coins a
// duplicate pays back.
export const WEIGHT = { common: 30, uncommon: 30, rare: 20, epic: 10, legendary: 4, mythic: 1.5 };
export const DUPE_COINS = { common: 40, uncommon: 60, rare: 100, epic: 160, legendary: 250, mythic: 400 }; // (never more than a box)

export const packSkins = (packId) => SKINS.filter((s) => s.pack === packId);
export const boxOf = (packId) => PACKS.find((p) => p.id === packId) || null;
// Each skin's chance in a box, in percent: [[skin, %], ...]
// without: skins that can't come out (a box that is sure to be new: the ones you have).
export function boxOdds(packId, without = null) {
  const all = packSkins(packId), left = without ? all.filter((s) => !without.has(s.id)) : all, list = left.length ? left : all, total = list.reduce((t, s) => t + WEIGHT[s.rarity], 0);
  return list.map((s) => [s, (WEIGHT[s.rarity] / total) * 100]);
}
// One skin out of a box (rnd: 0..1).
export function rollBox(packId, rnd = Math.random(), without = null) {
  const odds = boxOdds(packId, without);
  let x = rnd * 100;
  for (const [s, pc] of odds) { if ((x -= pc) < 0) return s; }
  return odds[odds.length - 1][0];
}

// (1.4) Fair luck: after this many duplicates in a row from a box, the next one out of it is a skin you don't have.
export const DUPES_MOST = 2;
export const DONE_COINS = 300; // (1.4) every skin of a box: a thank-you
export const SPARE_COINS = 300; // (1.4.3) a free box when every box is complete: coins instead

// (1.4) Levels. What you have ever earned is your experience, so a level needs no saving of its own and comes along
// with the save code. A level takes 100 coins earned, each one 40 more than the last, 500 at most.
export const LEVEL_COINS = 50, FREE_BOX_EVERY = 3; // what a level pays; every 3rd one is a free box instead
export function levelOf(earned) {
  let level = 1, need = 100, have = Math.max(0, earned);
  while (have >= need) { have -= need; level++; need = Math.min(500, need + 40); }
  return { level, have, need, k: have / need };
}
// (1.4) The daily gift: a stamp for every day you come by, seven to a card. A day missed costs nothing: the card waits.
export const GIFTS = [50, 60, 70, 80, 90, 100, 'box'];

// Coins for one match: the lines of the receipt and the total.
// placement: 1 is the winner; titans: how many started.
export const TOP_COINS = [0, 60, 35, 20]; // (1.3.6) Classic and Chef's Choice: the three with the most splats (topchef.js: rank)
export const LUCKY = 1 / 8; // (1.4) a Lucky plate: this often, a match pays double
export function matchReward({ kills = 0, placement = 12, titans = 12, won = false, top = 0, lucky = false }) {
  const lines = [['Played', 10]];
  if (kills > 0) lines.push([`${kills} splat${kills > 1 ? 's' : ''}`, kills * 15]);
  const lasted = Math.max(0, Math.min(titans, 12) - Math.max(1, placement)) * 4;
  if (lasted > 0) lines.push([`Placed #${placement}`, lasted]);
  if (won) lines.push(['Win', 60]);
  if (TOP_COINS[top]) lines.push([['', 'Most', '2nd most', '3rd most'][top] + ' splats', TOP_COINS[top]]);
  const best = TOP_COINS[top] ? lines[lines.length - 1] : null, sum = lines.reduce((t, l) => t + l[1], 0);
  if (lucky) lines.push(['Lucky plate: double coins', sum]);
  return { lines, total: lucky ? sum * 2 : sum, top: best, lucky };
}

// (1.6) Save the Cake pays as you go: coins after every wave (and for a golden bug). At the end: for playing, and for
// getting further than ever. total: all of the run's; extra: what comes on top now.
export function cakeReward({ coins = 0, record = false, before = 0 }) {
  const extra = 10 + (record && before ? 40 : 0);
  return { lines: [['Waves', coins], ['Played', 10], ...(extra > 10 ? [['New record', 40]] : [])], total: coins + extra, extra, top: null, lucky: false };
}

// (0.96) Your best numbers so far, on this device: { hit: metres, streak, damage, splats, place (lower is better) }.
// note() says whether v beats the best (the first one counts too) and remembers it.
export class Records {
  constructor() { this.load(); }
  load() { try { this.best = JSON.parse(read('tt-best') || '{}') || {}; } catch { this.best = {}; } if (typeof this.best !== 'object') this.best = {}; }
  // (1.4.3) as they are saved now: another tab may have set a better one (an old tab wrote its own over it)
  reload() { try { const o = JSON.parse(read('tt-best') || 'null'); if (o && typeof o === 'object') Object.assign(this.best, o); } catch { /* as they were */ } }
  note(k, v, lower = false) {
    this.reload();
    const b = this.best[k], ok = !Number.isFinite(b) || (lower ? v < b : v > b);
    if (ok) { this.best[k] = v; write('tt-best', JSON.stringify(this.best)); }
    return ok;
  }
}
// The next box worth saving for: { box, need } (need 0: you can open it now), or null when every box is complete.
export function nextBox(wallet) {
  const open = PACKS.filter((B) => !wallet.boxDone(B.id)).sort((a, b) => a.price - b.price);
  return open.length ? { box: open[0], need: wallet.free ? 0 : Math.max(0, open[0].price - wallet.coins) } : null;
}

// The day here, as text that sorts by date.
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const read = (k) => { try { return localStorage.getItem(key(k)); } catch { return null; } }; // (1.5: the signed-in account's own, who.js)
const write = (k, v) => { try { localStorage.setItem(key(k), v); } catch { /* storage blocked: this visit only */ } };

const KEYS = new Set(['tt-coins', 'tt-spent', 'tt-owned', 'tt-free', 'tt-luck', 'tt-gift', 'tt-level']);

export class Wallet {
  constructor() {
    this.onChange = null;
    this.load();
    // (1.3.4) the game open in two tabs: they share the wallet, instead of the last one to save undoing the other
    // (1.4: on any part of it. A change of the coins alone went unseen: the other tab then saved its old number over it)
    let soon = 0;
    try { addEventListener('storage', (e) => { if (e.key === null || [...KEYS].some((k) => key(k) === e.key)) { clearTimeout(soon); soon = setTimeout(() => this._reload(), 20); } }); } catch { /* no window */ }
  }
  // Everything as it's saved (1.5: again, when someone else signs in)
  load() {
    const tell = this.onChange; this.onChange = null;
    const c = parseInt(read('tt-coins'), 10);
    this.coins = Number.isFinite(c) && c >= 0 ? Math.min(c, 1e7) : STARTER_COINS;
    let owned = [];
    try { owned = JSON.parse(read('tt-owned') || '[]'); } catch { /* fresh */ }
    this.owned = new Set(Array.isArray(owned) ? owned.filter((id) => SKIN_BY_ID[id]) : []);
    // (1.3.4) Coins spent on boxes so far, for the save code; for a wallet from before, what its skins cost.
    const s = parseInt(read('tt-spent'), 10);
    this.spent = Number.isFinite(s) && s >= 0 ? Math.min(s, 1e7) : [...this.owned].reduce((t, id) => t + boxOf(SKIN_BY_ID[id].pack).price, 0);
    this._extras();
    // (1.4) the level whose reward was given; a wallet from before starts from the level it has earned by now
    const l = parseInt(read('tt-level'), 10);
    this.paid = l >= 1 ? l : this.level().level;
    if (!(l >= 1)) write('tt-level', String(this.paid));
    if (this._spare()) this._save();
    if (read('tt-coins') === null || read('tt-spent') === null) this._save();
    this.onChange = tell;
  }
  // (1.4) free boxes, the duplicates in a row of each box, the gift card
  _extras() {
    const f = parseInt(read('tt-free'), 10); this.free = f > 0 ? Math.min(f, 99) : 0;
    let u = null, g = null;
    try { u = JSON.parse(read('tt-luck') || 'null'); g = JSON.parse(read('tt-gift') || 'null'); } catch { /* fresh */ }
    this.dupes = {}; for (const B of PACKS) { const n = u?.[B.id]; this.dupes[B.id] = n > 0 ? Math.min(DUPES_MOST, Math.floor(n)) : 0; }
    this.gift = { day: typeof g?.day === 'string' ? g.day : '', n: g?.n > 0 ? Math.floor(g.n) % GIFTS.length : 0 };
  }
  _saveExtras() { write('tt-free', String(this.free)); write('tt-luck', JSON.stringify(this.dupes)); write('tt-gift', JSON.stringify(this.gift)); write('tt-level', String(this.paid)); }
  // (1.4.3) Every box complete: there's nothing left to open. Free boxes become coins (how many coins, 0: none did).
  get allDone() { return PACKS.every((B) => this.boxDone(B.id)); }
  _spare() {
    if (!this.free || !this.allDone) return 0;
    const n = this.free * SPARE_COINS;
    this.free = 0; this.coins = Math.min(1e7, this.coins + n);
    return n;
  }
  // A free box, or its coins → the coins (0: a box)
  _freeBox() { if (this.allDone) { this.coins = Math.min(1e7, this.coins + SPARE_COINS); return SPARE_COINS; } this.free = Math.min(99, this.free + 1); return 0; }
  get earned() { return Math.max(0, this.coins + this.spent - STARTER_COINS); }
  level() { return levelOf(this.earned); }
  // Levels reached and not rewarded yet: pays them → [{ level, coins } or { level, box: true }]. (Its own coins count
  // toward the next level too, so it looks again until there's nothing left to give.)
  levelUps() {
    const out = [];
    while (this.paid < this.level().level && out.length < 50) {
      const level = ++this.paid; let n = LEVEL_COINS;
      if (level % FREE_BOX_EVERY === 0) n = this._freeBox(); else this.coins = Math.min(1e7, this.coins + LEVEL_COINS);
      out.push(n ? { level, coins: n } : { level, box: true });
    }
    if (out.length) this._save();
    return out;
  }
  // Today's gift: is it still there, and taking it → { coins } or { box: true } (null: taken already)
  giftReady(day = dayKey()) { return day > this.gift.day; }
  takeGift(day = dayKey()) {
    if (!this.giftReady(day)) return null;
    const g = GIFTS[this.gift.n], stamp = this.gift.n + 1;
    this.gift = { day, n: stamp % GIFTS.length };
    const n = g === 'box' ? this._freeBox() : g;
    if (g !== 'box') this.coins = Math.min(1e7, this.coins + g);
    this._save();
    return n ? { coins: n, stamp } : { box: true, stamp };
  }
  // The next box out of here is sure to be a skin you don't have. And how many boxes until that's so (0: this one).
  sureIn(packId) { return packSkins(packId).some((s) => this.owned.has(s.id)) ? DUPES_MOST - this.dupes[packId] : 0; }
  odds(packId) { return this.sureIn(packId) === 0 && !this.boxDone(packId) ? boxOdds(packId, this.owned) : boxOdds(packId); }
  _reload() {
    const c = parseInt(read('tt-coins'), 10), s = parseInt(read('tt-spent'), 10);
    if (Number.isFinite(c) && c >= 0) this.coins = Math.min(c, 1e7);
    if (Number.isFinite(s) && s >= 0) this.spent = Math.min(s, 1e7);
    try { const o = JSON.parse(read('tt-owned') || '[]'); if (Array.isArray(o)) for (const id of o) if (SKIN_BY_ID[id]) this.owned.add(id); } catch { /* as it was */ }
    this._extras(); this.paid = Math.max(this.paid, parseInt(read('tt-level'), 10) || 1);
    this.onChange?.();
  }
  // (1.3.4) Bring in a save code's { coins, spent, owned } (savecode.js): every skin of either; of what was earned and of
  // what was spent, the higher. Coins had = the welcome gift + earned - spent. → { coins: before, now, skins: new ones }
  absorb({ coins = 0, spent = 0, owned = [] }) {
    const before = this.coins, skins = owned.filter((id) => SKIN_BY_ID[id]?.pack && !this.owned.has(id));
    const had = Math.max(this.coins + this.spent, coins + spent);
    this.spent = Math.max(this.spent, spent);
    this.coins = Math.max(0, Math.min(1e7, had - this.spent));
    for (const id of skins) this.owned.add(id);
    this._spare(); // (the code may complete the last box)
    this.paid = Math.max(this.paid, this.level().level); // (1.4: those levels were rewarded on the other device)
    this._save();
    return { before, now: this.coins, skins };
  }
  owns(id) { return !!SKIN_BY_ID[id] && (!SKIN_BY_ID[id].pack || this.owned.has(id)); }
  earn(n) { if (n > 0) { this.coins = Math.min(1e7, this.coins + Math.round(n)); this._save(); } }
  // (0.76) Open a box: { skin, fresh, refund, sure, free, done, spare }, or null (no such box, not enough coins, or nothing left in it).
  // (1.4) sure: it had to be a new one; free: paid with a free box; done: that was the last one missing (its thank-you is paid).
  openBox(packId, rnd = Math.random()) {
    const B = boxOf(packId), free = this.free > 0;
    if (!B || (!free && this.coins < B.price) || this.boxDone(packId)) return null;
    const sure = this.dupes[packId] >= DUPES_MOST;
    const skin = rollBox(packId, rnd, sure ? this.owned : null), fresh = !this.owned.has(skin.id), refund = fresh ? 0 : DUPE_COINS[skin.rarity];
    if (free) { this.free--; this.coins = Math.min(1e7, this.coins + refund); } // (the refund of a free box is coins earned)
    else { this.coins = this.coins - B.price + refund; this.spent += B.price - refund; }
    this.dupes[packId] = fresh ? 0 : this.dupes[packId] + 1;
    this.owned.add(skin.id);
    const done = fresh && this.boxDone(packId);
    if (done) this.coins = Math.min(1e7, this.coins + DONE_COINS);
    const spare = done ? this._spare() : 0; // (the last box of all: free boxes left over)
    this._save();
    return { skin, fresh, refund, sure, free, done, spare };
  }
  boxDone(packId) { return packSkins(packId).every((s) => this.owned.has(s.id)); } // (every skin in it: no more opening)
  _save() {
    write('tt-coins', String(this.coins));
    write('tt-spent', String(this.spent));
    this._saveExtras();
    write('tt-owned', JSON.stringify([...this.owned])); // (last: the other tabs read everything when this one changes)
    this.onChange?.();
  }
}
