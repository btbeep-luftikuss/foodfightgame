// The world board (1.8): the best wave of Save the Cake, for crews of 1, 2, 3 and 4, of everyone in the world who wants to
// be on it. It lives in a Firebase Realtime Database that belongs to whoever runs the game: its address is STORE below,
// its rules are in leaderboard/rules.json, how to set it up in leaderboard/README.md. Nothing is sent before a player
// has said yes, and then only a name, the wave, the splats and how many of the crew were people.
//
// own/<id>      { k: my secret (nobody can read it), t: now, b: when I joined }
// cake/<crew>/<id>  { n: name, w: wave, s: splats, h: people in the crew, o: w * 100000 + s (the order), d: when }
// Both are written in one go: the rules take a score only along with the right secret.
import { key } from './who.js';

export const STORE = ''; // the database's address, e.g. 'https://my-board-default-rtdb.firebaseio.com' ('': no world board)
const WAVE_MS = 5000, TOP = 100, KEEP = 60000, NOW = { '.sv': 'timestamp' };

// Words that don't go on the board (shifted by 13 letters, so that nobody has to read them here). ANY: also inside other words.
const rot = (s) => s.replace(/[a-z]/g, (c) => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)).split(' ');
const ANY = rot('shpx fuvg ovgpu phag avttre avttn snttbg jubre fyhg chffl cravf intvan qvyqb cbea anmv uvgyre ergneq juber nffubyr zbgureshpx jnax gjng cnxv gbffre fpujhpugry uherafbua nefpuybpu svpxra fpurvff');
const WORD = rot('nff nefr gvg gvgf pbpx qvpx phz frk encr encvfg snt xxx xvxr fcvp pbba tbbx xxx qlxr ubzb uber cvff ubr xlf');
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' };
const plain = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[0134578@$!]/g, (c) => LEET[c]);
export function rude(name) {
  const s = plain(name), flat = s.replace(/[^a-z]/g, ''), once = flat.replace(/(.)\1+/g, '$1');
  return ANY.some((w) => flat.includes(w) || once.includes(w)) || s.split(/[^a-z]+/).some((w) => WORD.includes(w)) || WORD.includes(flat);
}
export const tidyName = (s) => [...String(s ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]/g, '').replace(/\s+/g, ' ').trim()].reduce((t, c) => (t + c).length <= 14 ? t + c : t, '').trim();

const random = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => (b % 36).toString(36)).join('');
const whole = (v, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, Math.floor(v))) : a);

export class Board {
  // o: { mine: (crew) => my best wave with that many, so far }
  constructor(o = {}) { this.o = o; this.url = String(globalThis.__store ?? STORE).replace(/\/+$/, ''); this.seen = {}; this.load(); }
  get there() { return !!this.url; }
  get on() { return !!this.me.id; }
  get name() { return this.me.n || ''; }

  load() {
    let m = null; try { m = JSON.parse(localStorage.getItem(key('tt-world')) || 'null'); } catch { /* storage blocked, or not ours */ }
    this.me = m && typeof m === 'object' && m.id && m.k ? m : { }; this.me.todo = this.me.todo && typeof this.me.todo === 'object' ? this.me.todo : {};
    clearTimeout(this.timer); if (this.on && Object.keys(this.me.todo).length) this._later(4000);
  }
  save() { try { localStorage.setItem(key('tt-world'), JSON.stringify(this.me)); } catch { /* storage blocked: for this visit only */ } }

  async _ask(path, method = 'GET', body, query = '') {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
    try {
      const r = await fetch(`${this.url}/${path}.json${query}`, { method, signal: c.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', body: body === undefined ? undefined : JSON.stringify(body) });
      return { ok: r.ok, no: r.status === 401 || r.status === 403, data: await r.json().catch(() => null) };
    } catch { return { ok: false, no: false, data: null }; } finally { clearTimeout(t); }
  }

  // The best 100 of a crew size, best first: [{ id, name, wave, splats, bots, me }], or null (no answer).
  async top(crew, fresh = false) {
    const have = this.seen[crew];
    if (!fresh && have && performance.now() - have.at < KEEP) return have.list.map((e) => ({ ...e, me: e.id === this.me.id }));
    const r = await this._ask(`cake/${crew}`, 'GET', undefined, `?orderBy="o"&limitToLast=${TOP}`);
    if (!r.ok) return null;
    const list = Object.entries(r.data || {}).filter(([, e]) => e && Number.isFinite(e.w)).map(([id, e]) => {
      const n = tidyName(e.n);
      return { id, name: !n || rude(n) ? 'Titan' : n, wave: whole(e.w, 1, 999), splats: whole(e.s, 0, 99999), bots: crew - whole(e.h, 1, crew), o: +e.o || 0, d: +e.d || 0 };
    }).sort((a, b) => b.o - a.o || a.d - b.d);
    this.seen[crew] = { at: performance.now(), list };
    return list.map((e) => ({ ...e, me: e.id === this.me.id }));
  }

  // I want to be on it, under this name (or a new name). → '' or why not: 'name' | 'rude' | 'net'
  async join(name) {
    const n = tidyName(name); if (!n) return 'name'; if (rude(n)) return 'rude';
    if (this.on) {
      const old = this.me.n; this.me.n = n; this.save(); if (n === old) return '';
      for (const c of [1, 2, 3, 4]) if (this.me[c] && !this.me.todo[c]) this.me.todo[c] = { ...this.me[c] };
      this.seen = {}; await this.flush(); return '';
    }
    const me = { id: random(12), k: random(24), n, todo: {} };
    const r = await this._ask(`own/${me.id}`, 'PUT', { k: me.k, t: NOW, b: NOW }); if (!r.ok) return 'net';
    me.b = r.data.b; me.off = r.data.b - Date.now(); this.me = me;
    for (const c of [1, 2, 3, 4]) { const w = this.o.mine?.(c) || 0; if (w > 0) me.todo[c] = { w: whole(w, 1, 999), s: 0, h: 1 }; } // (what I got to before)
    this.save(); await this.flush(); return '';
  }

  // Take me off: every line of mine goes. → did it work?
  async leave() {
    if (!this.on) return true;
    const M = this.me, all = { [`own/${M.id}`]: { k: M.k, t: NOW, b: M.b } }; for (const c of [1, 2, 3, 4]) all[`cake/${c}/${M.id}`] = null;
    const r = await this._ask('', 'PATCH', all); if (!r.ok && !r.no) return false;
    clearTimeout(this.timer); this.me = { todo: {} }; this.seen = {}; try { localStorage.removeItem(key('tt-world')); } catch { /* storage blocked */ }
    return true;
  }

  // A run is over. → { place } (0: not in the best 100), { wait } seconds till it goes up, or null (not on the board, no answer)
  async ran({ crew, wave, splats, late }, people) {
    if (!this.there || !this.on || late || !(wave > 0)) return null;
    const e = { w: whole(wave, 1, 999), s: whole(splats, 0, Math.min(99999, wave * 400)), h: whole(people, 1, crew) }, up = (x) => (x ? x.w * 1e5 + x.s : 0);
    if (up(e) > Math.max(up(this.me[crew]), up(this.me.todo[crew]))) { this.me.todo[crew] = e; this.save(); await this.flush(); }
    const left = this.me.todo[crew]; if (left) return { wait: Math.max(1, Math.ceil(this._wait(left) / 1000)) };
    const list = await this.top(crew, true); return list && { place: list.findIndex((x) => x.me) + 1 };
  }

  // (the rules want a player to have been on the board for 5 s a wave: nobody does wave 300 in their first minute)
  _wait(e) { return this.me.b + e.w * WAVE_MS + 1500 - (Date.now() + (this.me.off || 0)); }
  _later(ms) { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), Math.max(1000, Math.min(ms, 3600e3))); }

  flush() { return (this.busy = (this.busy || Promise.resolve()).then(() => this._flush()).catch(() => {})); }
  async _flush() {
    const M = this.me; if (!this.on || !this.there) return;
    let next = Infinity;
    for (const c of [1, 2, 3, 4]) {
      const e = M.todo[c]; if (!e) continue;
      const w = this._wait(e); if (w > 0) { next = Math.min(next, w); continue; }
      const r = await this._ask('', 'PATCH', { [`own/${M.id}`]: { k: M.k, t: NOW, b: M.b }, [`cake/${c}/${M.id}`]: { n: M.n, w: e.w, s: e.s, h: e.h, o: e.w * 1e5 + e.s, d: NOW } });
      if (this.me !== M) return; // (signed in as somebody else meanwhile)
      if (r.ok) { if (M.todo[c] === e) delete M.todo[c]; M[c] = e; this.seen[c] = null; } else if (r.no) {
        // refused: a better one is up there, or the board was emptied and doesn't know me any more
        const again = await this._ask(`own/${M.id}`, 'PUT', { k: M.k, t: NOW, b: NOW });
        if (again.ok && again.data.b !== M.b) { M.b = again.data.b; M.off = M.b - Date.now(); next = Math.min(next, this._wait(e)); } else if (again.ok || again.no) delete M.todo[c];
      } else next = Math.min(next, 60000); // no answer: again in a minute
      this.save();
    }
    if (next < Infinity) this._later(next);
  }
}
