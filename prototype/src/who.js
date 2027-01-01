// Whose progress is it? (1.5) Every account (accounts.js) keeps its own coins, skins, level, records and so on: under the
// same names, with the account's id behind them. 'tt-coins' is a guest's, 'tt-coins:a3k9' an account's.
// Settings (controls, graphics, sound, foods picked) belong to the device and stay as they are.

export const MINE = ['tt-coins', 'tt-spent', 'tt-owned', 'tt-free', 'tt-luck', 'tt-gift', 'tt-level', 'tt-best', 'tt-daily', 'tt-skin', 'tt-nick', 'tt-match', 'tt-room', 'tt-world'];
export const WHO = 'tt-who';

let who = '';
try { who = localStorage.getItem(WHO) || ''; } catch { /* storage blocked: a guest */ }

export const current = () => who;
export const setCurrent = (id) => { who = id || ''; };
export const keyOf = (k, id) => (id ? `${k}:${id}` : k);
export const key = (k) => keyOf(k, who);
