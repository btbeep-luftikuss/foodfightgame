// Accounts (1.5): a username and a password. No email, nothing sent anywhere: they live in this browser, so that
// everyone who plays on this device has their own coins, skins, level and records (who.js). To play on another device
// there's the save code (savecode.js).
//
// A password is never kept, only what PBKDF2 makes of it with a random salt; the same for the reset code, the way back
// in for who forgot it. It keeps the others on this device out of your account. It doesn't hide the coins from
// someone who digs through the browser's storage.
import { MINE, WHO, current, setCurrent, keyOf } from './who.js';
import { tidy } from './savecode.js';

const LIST = 'tt-accounts', ROUNDS = 600000, CODE = 8;
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // (as in the save code)
export const NAME = [3, 14], PASS = [6, 64]; // how long a username and a password may be

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; } };
const same = (s) => String(s).normalize('NFKC').toLowerCase();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (h) => new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16)));
const random = (n) => crypto.getRandomValues(new Uint8Array(n));

async function mash(secret, salt, rounds) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: rounds }, k, 256));
}
const seal = async (secret) => { const s = hex(random(16)); return { s, n: ROUNDS, h: await mash(secret, s, ROUNDS) }; };
const fits = async (secret, L) => !!L && (await mash(secret, L.s, L.n)) === L.h;
const newCode = () => [...random(CODE)].map((b) => LETTERS[b % 32]).join('');
const nice = (c) => `${c.slice(0, 4)}-${c.slice(4)}`;

const good = (a) => a && typeof a.id === 'string' && /^[a-z0-9]+$/.test(a.id) && typeof a.name === 'string' && a.pw?.h && a.pw.s && a.pw.n > 0;
export const all = () => { try { const l = JSON.parse(get(LIST) || '[]'); return Array.isArray(l) ? l.filter(good) : []; } catch { return []; } };
export const me = () => all().find((a) => a.id === current()) || null;
const find = (name) => all().find((a) => same(a.name) === same(name.trim()));
const saveAll = (l) => put(LIST, JSON.stringify(l));
const change = (id, patch) => saveAll(all().map((a) => (a.id === id ? { ...a, ...patch } : a)));

// Can an account be kept here at all? 'storage': the browser saves nothing; 'secure': no way to scramble a password.
export function trouble() {
  if (!put('tt-try', '1') || get('tt-try') !== '1') return 'storage';
  put('tt-try', null);
  return globalThis.crypto?.subtle ? '' : 'secure';
}
export function badName(name) {
  const n = [...name.trim()].length;
  return !n ? 'noname' : n < NAME[0] || n > NAME[1] ? 'namelength' : !/^[\p{L}\p{N}_-]+$/u.test(name.trim()) ? 'nameletters' : '';
}
export function badPass(pass, name = '') { return !pass ? 'nopass' : pass.length < PASS[0] || pass.length > PASS[1] ? 'passlength' : name && same(pass) === same(name.trim()) ? 'passname' : ''; }

const go = (id) => { setCurrent(id); return put(WHO, id || null); };

// bring: a guest's progress moves into it (and the guest starts over). → { code } (to write down) or { error }
export async function create(name, pass, bring) {
  const error = trouble() || badName(name) || badPass(pass, name) || (find(name) ? 'taken' : '');
  if (error) return { error };
  const code = newCode(), [pw, rs] = await Promise.all([seal(pass), seal(code)]);
  if (find(name)) return { error: 'taken' }; // (made in another tab just now)
  const id = 'a' + [...random(7)].map((b) => (b % 36).toString(36)).join(''), from = bring && !current() ? MINE : [];
  const ok = from.every((k) => { const v = get(k); return v === null || put(keyOf(k, id), v); }) && saveAll([...all(), { id, name: name.trim(), pw, rs }]) && go(id);
  if (!ok) { setCurrent(''); put(WHO, null); saveAll(all().filter((a) => a.id !== id)); for (const k of MINE) put(keyOf(k, id), null); return { error: 'storage' }; }
  for (const k of from) put(k, null); // (last: until here nothing of theirs was gone)
  return { code: nice(code) };
}
export async function signIn(name, pass) {
  const error = trouble() || (!name.trim() ? 'noname' : '') || (!pass ? 'nopass' : ''), a = find(name);
  if (error || !a) return { error: error || 'nobody' };
  if (!(await fits(pass, a.pw))) return { error: 'wrong' };
  go(a.id);
  return { name: a.name };
}
export const signOut = () => { go(''); };
// Forgot it: the reset code instead, and a new password. (The code stays good.)
export async function reset(name, code, pass) {
  const a = find(name), c = tidy(code), error = trouble() || (!name.trim() ? 'noname' : !a ? 'nobody' : !c ? 'nocode' : badPass(pass, name));
  if (error) return { error };
  if (!(await fits(c, a.rs))) return { error: 'wrongcode' };
  if (!change(a.id, { pw: await seal(pass) })) return { error: 'storage' };
  go(a.id);
  return { name: a.name };
}
// The rest is for who is signed in, and takes the password again.
const sure = async (pass) => { const a = me(); return !a ? 'nobody' : !pass ? 'nopass' : (await fits(pass, a.pw)) ? '' : 'wrong'; };
export async function newPassword(pass, next) {
  const error = badPass(next, me()?.name) || await sure(pass);
  return { error: error || (change(me().id, { pw: await seal(next) }) ? '' : 'storage') };
}
export async function newReset(pass) {
  const error = await sure(pass);
  if (error) return { error };
  const code = newCode();
  return change(me().id, { rs: await seal(code) }) ? { code: nice(code) } : { error: 'storage' };
}
// first: what has to be done before (off the world board, 1.9.2: the key to its line there goes with the account). False: not now.
export async function remove(pass, first) {
  const error = await sure(pass);
  if (error) return { error };
  if (first && !(await first())) return { error: 'board' };
  const id = current();
  saveAll(all().filter((a) => a.id !== id)); go('');
  for (const k of MINE) put(keyOf(k, id), null);
  return {};
}
// Signed in, out or deleted in another tab: this one follows (one player at a time in a browser).
export function follow(then) {
  addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== WHO && e.key !== LIST) return;
    const id = get(WHO) || '', now = id && all().some((a) => a.id === id) ? id : '';
    if (now !== current()) { setCurrent(now); then(); }
  });
}
// An account that's gone (its list was cleared): a guest again.
if (current() && !me()) setCurrent('');
