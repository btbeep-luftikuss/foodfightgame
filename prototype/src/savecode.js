// The save code (1.3.4): the optional sign-in, with no account. Your coins and skins as 20 letters and numbers,
// written down or copied on one device and typed in on another. Nothing is sent anywhere: the code itself holds
// the numbers, scrambled, with a check so that a typing mistake is noticed.
//
//   3 bits   the kind of code (1)          22 bits  coins now
//   22 bits  coins spent on boxes so far   30 bits  the box skins you have, one bit each (BOX_SKINS)
//   6 bits   the skin you wear (ALL_SKINS) 17 bits  the check
//
// Bringing a code in (Wallet.absorb) adds its skins to yours. For coins the wallet counts what was ever earned and
// ever spent, and keeps the higher of each: a code brought in twice, or an old one after a shopping spree, gives nothing extra.

// Never reorder or remove: a place in these lists is a bit in people's codes. New skins go at the end.
const BOX_SKINS = ['burger', 'donut', 'icecream', 'pizza', 'broccoli', 'taco', 'carrotcap', 'corncob', 'pumpkin', 'mushroom', 'pineking', 'rainbowroot',
  'croissant', 'cupcake', 'bagel', 'ginger', 'cakeroyale', 'cosmiccookie'];
const FREE_SKINS = ['chef', 'ninja', 'astro', 'knight', 'pirate', 'dino', 'robot', 'wizard', 'cat', 'hero', 'viking', 'galaxy', 'fruitpunch'];
const ALL_SKINS = [...FREE_SKINS, ...BOX_SKINS];

const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // (no I, L, O or U: they look like others)
const KIND = 1, SIZE = [3, 22, 22, 30, 6], BODY = 83, CHECK = 17, CHARS = 20;
export const MOST = 2 ** 22 - 1;

const put = (bits, v, n) => { for (let i = n - 1; i >= 0; i--) bits.push(Math.floor(v / 2 ** i) % 2); };
const take = (bits, at, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 2 + bits[at + i]; return v; };
const mix = (h, x) => { h = Math.imul(h ^ x, 16777619) >>> 0; return (h ^ (h >>> 13)) >>> 0; };
const check = (body) => { let h = 2166136261; body.forEach((b, i) => { h = mix(h, b * 2 + (i % 7) + 1); }); return mix(h, 77) % 2 ** CHECK; };
// the scramble: the same for the same check, so one coin more is a whole new code
const scramble = (body, key) => { let h = mix(3266489917, key + 1); return body.map((b, i) => { h = mix(h, i + 11); return b ^ ((h >>> 9) & 1); }); };

// { coins, spent, owned: ids, skin } → 'ABCDE-FGHJK-…'
export function makeCode({ coins = 0, spent = 0, owned = [], skin = 'chef' }) {
  const body = [], n = (v) => Math.max(0, Math.min(MOST, Math.round(v) || 0));
  let have = 0;
  for (const id of owned) { const i = BOX_SKINS.indexOf(id); if (i >= 0) have += 2 ** i; }
  [KIND, n(coins), n(spent), have, Math.max(0, ALL_SKINS.indexOf(skin))].forEach((v, i) => put(body, v, SIZE[i]));
  const key = check(body), bits = scramble(body, key);
  put(bits, key, CHECK);
  let s = '';
  for (let i = 0; i < CHARS; i++) s += LETTERS[take(bits, i * 5, 5)];
  return s.match(/.{5}/g).join('-');
}
// What was typed: spaces, dashes and small letters are fine, and the letters left out read as what they look like.
export const tidy = (text) => String(text || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').replace(/U/g, 'V');
// → { coins, spent, owned, skin } or { error: 'empty' | 'short' | 'long' | 'wrong' | 'newer' }
export function readCode(text) {
  const s = tidy(text);
  if (!s) return { error: 'empty' };
  if (s.length !== CHARS) return { error: s.length < CHARS ? 'short' : 'long', n: s.length };
  const bits = [];
  for (const c of s) put(bits, LETTERS.indexOf(c), 5);
  const key = take(bits, BODY, CHECK), body = scramble(bits.slice(0, BODY), key);
  if (check(body) !== key) return { error: 'wrong' };
  let at = 0;
  const [kind, coins, spent, have, worn] = SIZE.map((n) => { const v = take(body, at, n); at += n; return v; });
  if (kind !== KIND) return { error: 'newer' };
  return { coins, spent, owned: BOX_SKINS.filter((_, i) => Math.floor(have / 2 ** i) % 2), skin: ALL_SKINS[worn] || 'chef' };
}
