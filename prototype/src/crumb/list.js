// Last Crumb's settings (2.0): which maps it is played on, and how many crumbs win.
// The maps are kept as one word: 'mix' (all the small ones, a new one every round), one map's name, or any choice of them
// joined with '+' ('toast+sushi').
import { DATA } from './data.js';
import { clamp } from '../core.js';

export const SMALL = Object.keys(DATA), BIG = ['kitchen', 'backyard', 'restaurant'];
export const CRUMB_ALL = [...SMALL, ...BIG];
export const POINTS = [3, 15];
export const cleanPoints = (v) => clamp(Math.round(Number(v)) || POINTS[0], ...POINTS);
// The maps such a word stands for (never none).
export const mapSet = (v) => { const L = v === 'mix' || typeof v !== 'string' ? [] : CRUMB_ALL.filter((id) => v.split('+').includes(id)); return L.length ? L : [...SMALL]; };
export const mapWord = (L) => { const S = CRUMB_ALL.filter((id) => L.includes(id)); return !S.length || (S.length === SMALL.length && SMALL.every((id) => S.includes(id))) ? 'mix' : S.join('+'); };
// A room's map, for a mode: Last Crumb has its own, the others the three big ones.
export const okMap = (v, mode) => (mode === 'crumb' ? mapWord(mapSet(v)) : BIG.includes(v) ? v : BIG[0]);
// About how long a match takes, in minutes (measured with bots: how many rounds n players need for so many crumbs).
const ROUNDS = { 2: [4.1, 7.6, 11.1, 16.5, 25.7], 3: [5, 9.7, 14.6, 22.3, 35.6], 4: [5.8, 11.8, 18, 27.9, 45] }, AT = [3, 5, 7, 10, 15], ROUND = 95; // (2.2: s, with what's between two rounds)
export function minutes(points, players) {
  const R = ROUNDS[clamp(players, 2, 4)], p = cleanPoints(points); let i = 0; while (i < 3 && AT[i + 1] < p) i++;
  return Math.round((R[i] + (R[i + 1] - R[i]) * (p - AT[i]) / (AT[i + 1] - AT[i])) * ROUND / 60);
}
