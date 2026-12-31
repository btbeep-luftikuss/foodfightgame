// Daily challenges (0.89): three a day, the same all day on this device (picked from the date), each paying
// coins the moment it's done. They count in matches vs bots and online (not in the Test World): splats, wins,
// direct hits, splats with a food, long shots, double splats, dashes, super moves, damage, pickups...
// Kept in browser storage, like the coins; a new day, a new three.
import { hashStr, seededRandom } from './core.js';
import { key } from './who.js';

// [stat, text, goals (easy, harder), coins for each]
const POOL = [
  ['splats', (n) => `Splat ${n} Titans`, [5, 10], [60, 110]],
  ['wins', (n) => (n > 1 ? `Win ${n} matches` : 'Win a match'), [1, 2], [100, 180]],
  ['play', (n) => `Play ${n} matches`, [3, 5], [40, 70]],
  ['top3', (n) => (n > 1 ? `Finish in the top 3, ${n} times` : 'Finish in the top 3'), [1, 3], [60, 120]],
  ['food:tomato', (n) => `Splat ${n} Titans with tomatoes`, [3, 6], [70, 120]],
  ['food:carrot', (n) => `Splat ${n} Titans with carrots`, [2, 4], [70, 120]],
  ['food:banana', (n) => `Splat ${n} Titans with bananas`, [2, 4], [70, 120]],
  ['food:blueberry', (n) => `Splat ${n} Titans with blueberries`, [2, 4], [70, 120]],
  ['direct', (n) => `Land ${n} direct hits`, [8, 20], [50, 90]],
  ['far', (n) => (n > 1 ? `Splat ${n} Titans from 30 m or more` : 'Splat a Titan from 30 m or more'), [1, 3], [70, 130]],
  ['streak', (n) => (n > 1 ? `Get ${n} double splats` : 'Get a double splat'), [1, 2], [90, 160]],
  ['dashes', (n) => `Dash ${n} times`, [25, 60], [35, 60]],
  ['ults', (n) => `Use ${n} super moves`, [5, 12], [45, 80]],
  ['damage', (n) => `Deal ${n} damage`, [1200, 3000], [50, 90]],
  ['pickups', (n) => `Pick up food ${n} times`, [15, 35], [35, 60]],
];
const ROOT = { grape: 'grapes', melonchunk: 'watermelon', cukeslice: 'cucumber', peel: 'banana' };
export const foodRoot = (id) => ROOT[id] || id;

const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const read = () => { try { return JSON.parse(localStorage.getItem(key('tt-daily')) || 'null'); } catch { return null; } };
const write = (v) => { try { localStorage.setItem(key('tt-daily'), JSON.stringify(v)); } catch { /* storage blocked: this visit only */ } };

export class Daily {
  constructor(wallet) {
    this.wallet = wallet;
    this.onDone = null; this.onChange = null;
    this._load();
    // (1.3.7) the game open in two tabs: the same challenges for both (each kept its own count, and one done in both paid twice)
    try { addEventListener('storage', (e) => { if (e.key === key('tt-daily')) { this._load(); this.onChange?.(); } }); } catch { /* no window */ }
  }
  _load() {
    const day = today(), s = read();
    if (s && s.day === day && Array.isArray(s.list) && s.list.length === 3 && s.list.every((c) => c && c.goal > 0 && c.coins >= 0 && c.have >= 0 && POOL.some((p) => p[0] === c.stat))) { this.day = day; this.list = s.list; return; }
    // the day's three: different kinds, one easy, one medium, one harder
    const rnd = seededRandom(hashStr(`daily:${day}`)), ids = POOL.map((_, i) => i);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    this.day = day;
    this.list = ids.slice(0, 3).map((i, k) => {
      const [stat, , goals, coins] = POOL[i], hard = k === 2 ? 1 : 0;
      return { stat, goal: goals[hard], coins: coins[hard], have: 0, done: false };
    });
    write({ day: this.day, list: this.list });
  }
  text(c) { const P = POOL.find((p) => p[0] === c.stat); return P ? P[1](c.goal) : c.stat; }
  reload() { this._load(); } // (1.5: someone else signed in)
  // (1.4.3) Past midnight: a new three (also for the menu, which showed yesterday's until something counted)
  refresh() { if (today() !== this.day) this._load(); }
  // Something counted (`stat`, by `n`): progress, and coins for any finished by it.
  note(stat, n = 1) {
    this.refresh();
    let changed = false;
    for (const c of this.list) {
      if (c.done || c.stat !== stat) continue;
      c.have = Math.min(c.goal, c.have + n); changed = true;
      if (c.have >= c.goal) { c.done = true; this.wallet?.earn(c.coins); this.onDone?.(c, this.text(c)); }
    }
    if (changed) { write({ day: this.day, list: this.list }); this.onChange?.(); }
  }
  // (0.96) The one closest to done (not done yet), with how far it is (0..1); null when all three are.
  closest() {
    this.refresh();
    let best = null;
    for (const c of this.list) { const k = c.have / c.goal; if (!c.done && (!best || k > best.k)) best = { c, k }; }
    return best;
  }
  hoursLeft() { const d = new Date(), end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); return Math.max(1, Math.ceil((end - d) / 3.6e6)); }
}
