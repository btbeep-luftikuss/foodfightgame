// (0.95) Food combos: two foods that do more together than one after the other.
//  - SHATTER: any hit on a frozen Titan: +60% of the hit, at least 5, at most 40 (it was a flat +15).
//  - FLAMBE: chili (or its flames) on a Titan dripping with juice: +15, and the juice is used up.
//  - POPPED: a hit on a Titan a blast, a bat or a heavy roller sent flying, still in the air: +35%, at least 5, at most 30
//    (not by the food that sent them up: the second one has to be something else, or come later).
// One combo a hit, and one on the same Titan every 3 s. Burning, the burner and the soap never make one.
// Online the game of the Titan that's hit works it out (after the thrower's claim); the thrower's own game
// runs it on its copy of them only to show the callout.
export const COMBOS = {
  shatter: { label: 'SHATTER', color: '#aee4ff' },
  flambe: { label: 'FLAMBÉ', color: '#ff8a3c' },
  popped: { label: 'POPPED', color: '#ffd447' },
};
const EVERY = 3;                 // s between combos on the same Titan
export const POP_AFTER = 0.25;   // s after the launch before a hit counts (one volley never pops itself)
export const AIR_TIME = 1.6;     // ... and until when
const SAME_AFTER = 0.7;          // the food that launched them counts only from then (a melon's own chunks don't)
const LAUNCH_UP = 4;             // m/s up: less than that is a shove, not a launch
const LEAST = 5;                 // what the smallest combo is worth (a berry's, too)
const NEVER = new Set(['burner', 'burning', 'tide']);
// (berries and grapes: online their hits are added up on the way here, so the bonus goes by a single one)
const PELLET = { blueberry: 5, grapes: 7 };

// Which combo a hit makes, and the damage with it: { amt, combo: null | { id, label, color, bonus } }.
// It uses up what made it (the ice, the juice) on Titans this game decides about.
export function modify(target, amt, foodId, { time }) {
  const out = { amt, combo: null };
  if (NEVER.has(foodId)) return out;
  const base = PELLET[foodId] ? Math.min(amt, PELLET[foodId]) : amt;
  const ready = time >= (target.comboAt ?? -99) + EVERY;
  let id = null, bonus = 0;
  if (target.isFrozen()) {
    if (!target.isRemote) target.frozenUntil = 0; // (any hit breaks the ice, combo or not)
    out.broke = true;
    id = 'shatter'; bonus = Math.min(40, Math.max(LEAST, base * 0.6));
  } else if ((foodId === 'chili' || foodId === 'flames') && time < target.juicedUntil) {
    id = 'flambe'; bonus = 15;
  } else if (!target.onGround && time >= target.launchedAt + POP_AFTER && time < target.launchedUntil
    && (foodId !== target.launchedFood || time >= target.launchedAt + SAME_AFTER)) {
    id = 'popped'; bonus = Math.min(30, Math.max(LEAST, base * 0.35));
  }
  if (!id || !ready) return out;
  if (id === 'flambe' && !target.isRemote) target.juicedUntil = 0;
  target.comboAt = time;
  out.amt = amt + bonus;
  out.combo = { id, bonus, ...COMBOS[id] };
  return out;
}

// A blast or a bat sent this Titan flying (up: how fast, m/s). A second one in the air counts again.
export function launched(target, up, time, foodId = null) {
  if (up < LAUNCH_UP || target.game?.spared?.(target)) return; // (1.4.2: not sent flying at all)
  target.launchedAt = time; target.launchedUntil = time + AIR_TIME; target.launchedFood = foodId;
}

// What hit a Titan lately (10 s), newest last: { by, amt, foodId, dist, t }. A stream of the same food by the
// same Titan is one entry.
const LOG_FOR = 10;
export function logHit(target, by, amt, foodId, time) {
  const log = target.hitLog;
  while (log.length && time - log[0].t > LOG_FOR) log.shift();
  if (!by || by === target) return;
  const last = log[log.length - 1], dist = by.pos.distanceTo(target.pos);
  if (last && last.by === by && last.foodId === foodId && time - last.t < 0.25) { last.amt += amt; last.dist = dist; last.t = time; return; }
  log.push({ by, amt, foodId, dist, t: time });
}
// How much of that one Titan did.
export function dealtBy(target, by, time) {
  let n = 0;
  for (const h of target.hitLog) if (h.by === by && time - h.t <= LOG_FOR) n += h.amt;
  return n;
}
