// (1.6) Save the Cake's waves. They never end: a few that show what's new, a twist now and then, and every fifth one a
// big one that wants the cake for itself. What comes is worked out from the number, an id and what there's most of, so
// every player's game says and shows the same.

export const BOSS_EVERY = 5;
export const isBoss = (n) => n > 0 && n % BOSS_EVERY === 0;
export const BOSSES = ['mouse', 'queen', 'roly'];
export const bossOf = (n) => BOSSES[(n / BOSS_EVERY - 1) % BOSSES.length];
export const bossTier = (n) => Math.max(0, n / BOSS_EVERY - 1); // (the first, the second, …)
const BOSS_SAY = { mouse: ['The Big Cheese', 'It smelled the cake. Aim for the nose'], queen: ['The Ant Queen', 'Hit her big behind, and splat the eggs before they hatch'], roly: ['Big Roly', 'Food bounces off while it rolls. Hit it when it\'s on its back'] };

// worth: how much comes in all (bugs.js: what each is worth), in how many pulses; mix: of what; first: what the first pulse
// brings, to meet it on its own; champs: how many champions.
const FIRST = {
  1: { name: 'Ants!', sub: 'Splat them before they carry the cake away', worth: 18, pulses: 3, mix: { ant: 1 } },
  2: { name: 'Pests with wings', sub: 'Flies grab slices from above. Popcorn bugs blow up at the cake', worth: 34, pulses: 4, mix: { ant: 4, fly: 3, kernel: 2.4 }, first: ['fly', 'fly', 'ant', 'ant', 'kernel'] },
  3: { name: 'Shields up', sub: 'A bottle cap stops food from the front. Get behind it, or jump on it', worth: 44, pulses: 4, mix: { ant: 4, fly: 1.4, kernel: 1.4, beetle: 1.3, spitter: 1.1 }, first: ['beetle', 'ant', 'ant', 'ant'] },
  6: { name: 'The big feast', sub: 'Wasps, fire ants, and a champion with a present', worth: 70, pulses: 5, champs: 1, mix: { ant: 4, fly: 1.6, kernel: 1.4, beetle: 1, spitter: 0.8, soldier: 1.4, wasp: 1.1, snail: 0.35 }, first: ['wasp', 'ant', 'ant', 'ant', 'ant'] },
  7: { name: 'Here they roll', sub: 'Rolled up, food bounces off. Step aside, then hit them', worth: 74, pulses: 5, champs: 1, mix: { roller: 2.2, ant: 4, fly: 1.4, kernel: 1.2, spitter: 0.6 }, first: ['roller', 'roller', 'ant', 'ant'] },
  9: { name: 'Gumdrops', sub: 'Splat a big one and it\'s three small ones', worth: 80, pulses: 5, champs: 1, mix: { gum: 2, ant: 3.4, fly: 1.4, soldier: 1, beetle: 0.7 }, first: ['gum', 'gum', 'ant'] },
  11: { name: 'The nurse is in', sub: 'She makes the others well again. Splat her first', worth: 86, pulses: 5, champs: 1, mix: { nurse: 1.1, ant: 4, soldier: 1.4, beetle: 1.1, roller: 0.8, fly: 1 }, first: ['nurse', 'ant', 'ant', 'ant', 'soldier'] },
};
// from: the first wave it can turn up in
export const TWISTS = {
  sugar: { name: 'Sugar rush', sub: 'Everything is faster, and so are you', worth: 56, pulses: 5, pace: 1.3, mix: { ant: 5, fly: 1.6, soldier: 1.2, kernel: 1 } },
  popcorn: { name: 'Popcorn party', sub: 'Hit one and it sets off the rest', worth: 66, pulses: 5, mix: { kernel: 6, ant: 2, beetle: 0.4 }, first: ['kernel', 'kernel', 'kernel', 'kernel', 'kernel', 'kernel'] },
  flies: { name: 'Fly swarm', sub: 'Look up!', worth: 54, pulses: 5, mix: { fly: 6, wasp: 0.7, ant: 1 }, first: ['fly', 'fly', 'fly', 'fly', 'fly', 'fly'] },
  snails: { name: 'Snail trail', sub: 'Slow, but so hungry. The head is the soft spot', worth: 58, pulses: 4, mix: { snail: 1, ant: 3, fly: 1 }, first: ['snail', 'ant', 'ant', 'ant'] },
  gold: { name: 'Golden hour', sub: 'Golden bugs everywhere: splat them for coins', worth: 46, pulses: 5, golds: 2, mix: { ant: 5, soldier: 1, kernel: 1.4 } },
  frost: { name: 'Cold kitchen', sub: 'Your hits freeze them. They\'re tougher, though', worth: 60, pulses: 5, hp: 1.35, mix: { ant: 4, fly: 1.6, soldier: 1.2, beetle: 1, kernel: 1 } },
  hops: { name: 'Bouncy castle', sub: 'Jump on a bug and everything around it goes flying', worth: 64, pulses: 5, mix: { ant: 6, beetle: 1.4, soldier: 1.2, kernel: 1 } },
  cherries: { name: 'Cherry night', sub: 'Every fifth throw blows up', worth: 72, pulses: 5, mix: { ant: 6, fly: 1.4, soldier: 1.4, beetle: 1 } },
  meatballs: { name: 'Raining meatballs', sub: 'They only fall on bugs. Enjoy the show', worth: 76, pulses: 5, mix: { ant: 6, soldier: 1.4, beetle: 1, spitter: 0.8, kernel: 1 } },
  tiny: { name: 'Tiny terrors', sub: 'Half as big, twice as many', from: 8, worth: 66, pulses: 5, size: 0.66, hp: 0.5, many: 1.5, pace: 1.12, mix: { ant: 6, fly: 2, soldier: 0.8 } },
  giants: { name: 'Super size', sub: 'Big, slow, and very tough', from: 8, worth: 72, pulses: 5, size: 1.45, hp: 3, many: 0.4, pace: 0.8, mix: { ant: 5, soldier: 1.4, fly: 1.2, beetle: 0.8 } },
  bowling: { name: 'Bowling night', sub: 'They roll at you from all sides', from: 8, worth: 78, pulses: 5, mix: { roller: 4, ant: 3, kernel: 1 }, first: ['roller', 'roller', 'roller'] },
  heist: { name: 'The big heist', sub: 'Thieves only, and quick ones', from: 8, worth: 74, pulses: 5, pace: 1.14, mix: { ant: 5, fly: 3, beetle: 1, nurse: 0.4 } },
  champs: { name: 'Champions', sub: 'Tough ones with crowns. Every one has a present', from: 8, worth: 40, pulses: 4, champs: 3, mix: { ant: 5, fly: 1, kernel: 1 } },
  wasps: { name: 'Wasp nest', sub: 'Watch the rings and keep moving', from: 12, worth: 72, pulses: 5, mix: { wasp: 3, fly: 2, ant: 3 }, first: ['wasp', 'wasp', 'wasp'] },
};
export const TWIST_IDS = Object.keys(TWISTS);
const NAMES = ['Midnight snack', 'Second breakfast', 'All you can eat', 'Crumb hunters', 'Picnic raid', 'The long table', 'Leftovers', 'Free lunch', 'Dinner rush', 'The hungry hour'];
// What a wave of its own can be full of: [how much there is of it otherwise, what it's called, from which wave]
const LEADS = { ant: [4, 'ants', 1], fly: [1.5, 'fruit flies', 1], kernel: [1.3, 'popcorn bugs', 1], soldier: [1.5, 'fire ants', 1], beetle: [1.1, 'cap beetles', 1], spitter: [0.9, 'stink bugs', 1], wasp: [1.1, 'wasps', 1], snail: [0.35, 'snails', 1], roller: [1, 'roly-polies', 8], gum: [0.9, 'gumdrops', 10], nurse: [0.35, 'nurses', 12] };

// What a wave is made of (the host's game decides: an id, and for a wave of its own what there's most of).
export function planOf(n, seen, rnd = Math.random) {
  if (isBoss(n)) return ['boss'];
  if (FIRST[n]) return ['first'];
  if (n % 2 === 0 || n === 4) { // a twist: none comes back before all the others have been
    let L = TWIST_IDS.filter((id) => (TWISTS[id].from || 0) <= n && !seen.has(id)); if (!L.length) { seen.clear(); L = TWIST_IDS; }
    if (n === 4) L = L.filter((id) => id !== 'meatballs' && id !== 'snails');
    const id = L[(rnd() * L.length) | 0]; seen.add(id); return [id];
  }
  const L = Object.keys(LEADS).filter((k) => k !== 'ant' && LEADS[k][2] <= n), a = L.splice((rnd() * L.length) | 0, 1)[0], b = L[(rnd() * L.length) | 0];
  return ['mix', a, b];
}
export function waveOf(n, id = 'first', a = '', b = '') {
  let W;
  if (id === 'boss' || isBoss(n)) { const k = bossOf(n), t = bossTier(n); return { boss: k, tier: t, name: BOSS_SAY[k][0], sub: t >= BOSSES.length ? 'Back again, and tougher' : BOSS_SAY[k][1], worth: 0, pulses: 0, mix: {} }; }
  const late = Math.max(0, n - 6);
  if (TWISTS[id]) { W = { ...TWISTS[id], id, twist: true }; W.worth *= 1 + 0.045 * Math.max(0, n - 4); if (n > 18 && !W.champs) W.champs = 1; }
  else if (id === 'mix' || !FIRST[n]) {
    const mix = {}; for (const k in LEADS) if (LEADS[k][2] <= n) mix[k] = LEADS[k][0] * (k === a || k === b ? (k === 'snail' || k === 'nurse' ? 2.4 : 3) : k === 'ant' ? 1 : 0.55);
    W = { id: 'mix', name: NAMES[(n * 7 + (a.length || 0)) % NAMES.length], sub: LEADS[a] && LEADS[b] ? `Lots of ${LEADS[a][1]} and ${LEADS[b][1]}` : 'A bit of everything', worth: 70 + 4 * late, pulses: 5, champs: n > 20 ? 2 : 1, mix };
  } else W = { ...FIRST[n], id: 'first' };
  W.worth = Math.min(W.worth, 150);
  return W;
}

// How tough it is by wave n: health (it grows by a share, so no crew holds out for ever), how quick they are and how often
// they have a go at you, how hard they bite, and how well they keep their feet (steady: how much of a knock, a freeze or
// something sticky gets to them).
export const RISE = { hp: [[3, 1], [6, 1.06], [10, 1.22], [15, 1.32], [20, 1.4], [999, 1.45]], pace: 0.035, top: 2.1, fury: 0.05, dmg: 0.08, steady: 0.09 };
export function toughOf(n, T = RISE) {
  let hp = 1; for (let i = 1; i <= n; i++) hp *= T.hp.find(([to]) => i <= to)[1];
  const k = Math.max(0, n - 5); return { hp, pace: Math.min(T.top, 1 + T.pace * k), fury: Math.min(2.2, 1 + T.fury * k), dmg: 1 + T.dmg * k, steady: 1 / (1 + T.steady * Math.max(0, n - 6)) };
}
