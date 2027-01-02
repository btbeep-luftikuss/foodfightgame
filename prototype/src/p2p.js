// Peer-to-peer rooms (0.29): online play for anyone with the game's link, signed in or not, on
// claude.ai or on any website. It speaks the same small "room" interface as the claude.ai room
// capability (presence, peers, onPeers, onConnection, connected, leave), so net.js doesn't care
// which one it got.
//
// How: PeerJS (WebRTC data channels; its free public server only introduces players to each other,
// the game's traffic then goes directly between browsers, through its relay only when a network
// won't allow a direct line). In each room one player's browser is the hub: it claims the room's
// well-known id ("tinytitans-v1-<room code>"), everyone else connects to it, and it passes every
// player's presence on to everyone. If the hub leaves, the others race to claim the id; the winner
// becomes the new hub and the rest reconnect. A player keeps their own id through all of that.
//
// Slow lines (0.45): an update never waits behind older ones. A line still busy sending (more than
// BACKLOG bytes waiting) skips the update (the next one carries everything: presence is the whole
// state), and the hub keeps only the latest update of each player for that line, sent when it's free.
// A player on Low internet says so in its keep-alive; the hub passes the others' updates to it 10
// times a second (only the latest of each), and a hub on Low does that for everyone.
// congested(): how many updates were held back in the last 5 s (Auto low internet goes by it).
//
// Lean updates (0.53): a line carries only what changed. The first update of a player down a line is the
// whole presence ('p', numbered); after that each ('u') has only the parts that changed since that line
// last had them (a part gone: null), and only the events (the presence's `e`: a list of numbered events)
// that line hasn't had yet. Data channels here deliver everything (in any order), so nothing is lost;
// each part carries the number of the update it came in, and an older one never overwrites a newer one.
// A held-back update (a busy or Low line) costs nothing extra: the next one has everything that changed
// since. The receiver puts each player's presence back together, with the events of the last 4 seconds.
// Saying `ln: 1` (lean) in an update or keep-alive tells the other end this game can take lean updates;
// a line to an older game gets whole presences as before (it'll be asked to reload anyway).
// (0.54) A line still gets each player's whole presence every 3 s (a whole one that never arrived, sent
// before the line was quite open, would otherwise leave that player missing at the other end for good).
//
// Everything that arrives is untrusted: the hub ties each connection to one player id, drops
// oversized or malformed messages, and net.js checks every value it reads.
import { Peer } from 'peerjs';

const PREFIX = 'tinytitans-foodfight-v1-';
// PeerJS ids allow letters and digits joined by single dashes; room codes are lower case, so the
// other characters a code may have become capitals.
const hubIdFor = (name) => PREFIX + String(name).toLowerCase().replace(/[^a-z0-9]/g, (c) => ({ '.': 'D', '_': 'U', '-': 'H' }[c] || ''));
const STALE_MS = 5000;     // a player not heard from in this long has gone
const HUB_LOST_MS = 3500;  // the hub (or a player's line to it) silent this long: it's gone (a closed tab doesn't always say so)
const MAX_BYTES = 15500;   // one message (PeerJS refuses JSON messages over about 16 KB)
const BACKLOG = 48000;     // (0.45) bytes waiting on a line before it skips updates
const LOW_EVERY = 100;     // (0.45) ms between the hub's batches to a Low player (or from a Low hub)
const EV_KEEP_MS = 4000, EV_MAX = 90, KEY_MAX = 48, WHOLE_EV = 24; // (0.53) events kept per player; parts; events in a whole update
const busy = (c) => (c?.dataChannel?.bufferedAmount || 0) > BACKLOG;
// A connection error that isn't the connection going: a message too big, or sent a moment early.
const harmless = (e) => e && (e.type === 'message-too-big' || e.type === 'not-open-yet');
// Finding a way between two browsers (0.33): STUN servers tell a browser its public address (several, in
// case one is down); TURN servers relay the game when two networks won't allow a direct line (PeerJS's own).
// (0.82) School and work networks often block everything but web ports: the relays over TCP too, and a second
// free public relay (the Open Relay Project) on ports 80 and 443, in case PeerJS's is busy or blocked.
const ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478', 'turn:eu-0.turn.peerjs.com:3478?transport=tcp'], username: 'peerjs', credential: 'peerjsp' },
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' },
];
const rid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const isEv = (x) => Array.isArray(x) && Number.isFinite(x[0]);

// (0.53) One player's presence, put together from whole and lean updates (see above), with what a line to
// another game needs to tell what changed (each part's JSON).
class Held {
  constructor() {
    this.vals = new Map(); this.kn = new Map(); this.kj = new Map(); this.ev = new Map(); this.top = 0;
    this.presence = Object.freeze({}); this.seen = Date.now(); this.partial = true;
  }
  _set(k, v, n) {
    if (n <= (this.kn.get(k) ?? -1)) return; // (an older update than the one this part came in)
    if (!this.vals.has(k) && this.vals.size >= KEY_MAX) return;
    this.kn.set(k, n); this.top = Math.max(this.top, n);
    if (v === null || v === undefined) { this.vals.delete(k); this.kj.delete(k); } else { this.vals.set(k, v); this.kj.set(k, JSON.stringify(v)); }
  }
  // the whole presence, in update n (an older game's carry no number: it simply replaces what we had)
  full(p, n) {
    if (!Number.isFinite(n)) n = this.top + 1;
    for (const k of Object.keys(p)) if (k !== 'e') this._set(k, p[k], n);
    for (const k of [...this.vals.keys()]) if (!Object.hasOwn(p, k) && (this.kn.get(k) ?? -1) < n) this._set(k, null, n);
    this.events(p.e);
    this.partial = false;
  }
  delta(d, n) { if (isObj(d) && Number.isFinite(n)) for (const k of Object.keys(d)) if (k !== 'e') this._set(k, d[k], n); }
  events(list) {
    if (!Array.isArray(list)) return;
    const now = Date.now(), ev = this.ev;
    for (let i = 0; i < list.length && i < 120; i++) { const x = list[i]; if (isEv(x) && !ev.has(x[0])) ev.set(x[0], { x, at: now }); }
    for (const [q, v] of ev) if (now - v.at > EV_KEEP_MS) ev.delete(q);
    if (ev.size > EV_MAX) { const qs = [...ev.keys()].sort((a, b) => a - b); for (let i = 0; i < qs.length - EV_MAX; i++) ev.delete(qs[i]); }
  }
  evList(max = EV_MAX) { const l = [...this.ev.values()].map((v) => v.x).sort((a, b) => a[0] - b[0]); return l.length > max ? l.slice(-max) : l; }
  build() { this.presence = Object.freeze(Object.fromEntries([...this.vals, ['e', this.evList()]])); this.whole = null; }
  // to send it whole: with its latest events only (a line taking it whole has had the others, or never
  // will: one that just arrived doesn't go back over old events; and it has to fit in one message)
  wholeP() { return (this.whole ||= Object.freeze(Object.fromEntries([...this.vals, ['e', this.evList(WHOLE_EV)]]))); }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

class P2PRoom {
  constructor(name, opts) {
    this.name = name;
    this.hubId = hubIdFor(name);
    this.opts = { debug: 0, config: { iceServers: ICE, sdpSemantics: 'unified-plan' }, ...opts };
    this.me = rid();
    this.mine = Object.freeze({}); this.self = new Held(); // (my presence, as lines get it)
    this.others = new Map(); // player id -> Held (presence, seen)
    this.peerHandlers = new Set(); this.connHandlers = new Set();
    this.isHub = false; this.hub = null; this.client = null; this.conn = null; this.links = new Map(); this.heard = new Map(); // (hub) conn -> player id, conn -> last heard
    this.hubSeen = 0;
    this.ok = false; this.closed = false;
    this.snap = this._snapshot();
    this.max = 0; this.back = false; // (1.8) a public room: how many fit; have I been in?
    this.sweep = setInterval(() => this._sweep(), 1000); // also the keep-alive both ways
    this.low = false; this.held = []; // (0.45) Low internet; when updates were held back
    this.pump = setInterval(() => this._flush(), LOW_EVERY / 2);
  }
  setLow(v) { this.low = !!v; }
  congested() { const t = Date.now() - 5000; this.held = this.held.filter((x) => x > t); return this.held.length; }

  // ------------------------------------------------------------------ the room interface
  async presence(patch) {
    const next = { ...this.mine };
    for (const [k, v] of Object.entries(patch)) if (v === null) delete next[k]; else next[k] = v; // (a null field goes, as in the claude.ai room)
    this.mine = Object.freeze(next);
    this._mine();
    if (this.isHub) this._relay(this.me, null);
    else if (this.conn?.open) {
      if (busy(this.conn)) { this.held.push(Date.now()); return; } // (the line is still sending older ones: skip this one; the next has it all)
      this._send(this.conn, this.me, this.self);
    }
  }
  // (0.53) my presence as a Held: each part's JSON (what changed?), my events
  _mine() {
    const s = this.self, m = this.mine;
    for (const k of Object.keys(m)) {
      if (k === 'e') continue;
      const j = JSON.stringify(m[k]);
      if (s.kj.get(k) !== j) { s.vals.set(k, m[k]); s.kj.set(k, j); }
    }
    for (const k of [...s.vals.keys()]) if (!Object.hasOwn(m, k)) { s.vals.delete(k); s.kj.delete(k); }
    s.events(m.e);
    s.presence = m; s.partial = false;
  }
  // (0.53) Send player `id`'s presence (Held h) down line c: the whole of it the first time (or to an older
  // game, or when `whole`), else what that line hasn't had. False if it couldn't go (it goes whole next time).
  _send(c, id, h, whole = false) {
    const tx = (c.tx ||= new Map());
    let s = tx.get(id), m;
    const now = Date.now();
    if (!c.open) { tx.delete(id); return false; } // (not quite open: the whole presence goes once it is)
    if (!s || whole || !c.lean || now - s.at > 3000) {
      s = { kj: new Map(h.kj), evs: new Set(h.ev.keys()), n: (s?.n || 0) + 1, at: now }; tx.set(id, s);
      m = { t: 'p', id, n: s.n, ln: 1, p: h === this.self ? this.mine : h.wholeP() };
    } else {
      const d = [];
      for (const [k, j] of h.kj) if (s.kj.get(k) !== j) { d.push([k, h.vals.get(k)]); s.kj.set(k, j); }
      for (const k of [...s.kj.keys()]) if (!h.kj.has(k)) { d.push([k, null]); s.kj.delete(k); }
      const e = [];
      for (const [q, v] of h.ev) if (!s.evs.has(q)) { e.push(v.x); s.evs.add(q); }
      for (const q of s.evs) if (!h.ev.has(q)) s.evs.delete(q);
      m = { t: 'u', id, n: ++s.n };
      if (d.length) m.p = Object.fromEntries(d);
      if (e.length) m.e = e;
    }
    try {
      if (JSON.stringify(m).length > MAX_BYTES) throw new Error('too big');
      c.send(m); return true;
    } catch { tx.delete(id); return false; } // (dropped: the next one goes whole)
  }
  peers() { return this.snap; }
  onPeers(h) { this.peerHandlers.add(h); queueMicrotask(() => h({ peers: this.snap, joined: this.snap, left: [], updated: [] })); return () => this.peerHandlers.delete(h); }
  onConnection(h) { this.connHandlers.add(h); queueMicrotask(() => h(this.ok)); return () => this.connHandlers.delete(h); }
  connected() { return this.ok; }
  emit() { return Promise.resolve(); }
  on() { return () => {}; }
  async leave() {
    this.closed = true;
    clearInterval(this.sweep); clearInterval(this.pump);
    const bye = { t: 'bye', id: this.me };
    try { if (this.isHub) this._broadcast(bye, null); else if (this.conn?.open) this.conn.send(bye); } catch { /* gone anyway */ }
    await wait(60);
    this.hub?.destroy(); this.client?.destroy();
  }

  // ------------------------------------------------------------------ connecting
  // Resolves once this player is in the room (as the hub or connected to it); rejects if the
  // introduction server can't be reached (code 'p2p_server'), or the room's hub can't be (code 'p2p_host').
  // (0.82) It keeps trying for the whole time: one failed try (the free server slow to answer, a blip on the
  // line) used to end it at once with "couldn't reach the server".
  async start(timeoutMs = 30000) {
    const until = performance.now() + timeoutMs;
    this.tries = 0;
    while (!this.closed) {
      this.tries++;
      this.onTry?.(this.tries);
      const r = await this._attempt();
      if (r === 'ok') { this.back = true; return; }
      if (r === 'full') throw Object.assign(new Error('the room is full'), { code: 'full' });
      if (performance.now() > until || (this.max && this.triedHub && performance.now() > until - timeoutMs + 7000)) { // (1.8: a public room whose host can't be reached: on to the next one)
        throw Object.assign(new Error(this.triedHub ? 'could not connect to the room\'s host' : 'the peer-to-peer service is unreachable'), { code: this.triedHub ? 'p2p_host' : 'p2p_server' });
      }
      await wait(r === 'fatal' ? Math.min(4000, 700 * this.tries) : 300 + Math.random() * 700); // (a failed try: a little longer before the next)
    }
  }
  _setOk(ok) {
    if (ok === this.ok) return;
    this.ok = ok;
    for (const h of this.connHandlers) try { h(ok); } catch { /* a handler's problem */ }
  }
  // One try: claim the room's id (be the hub), or connect to whoever has it.
  async _attempt() {
    const asHub = await new Promise((resolve) => {
      const p = new Peer(this.hubId, this.opts);
      const done = (v) => { clearTimeout(t); resolve(v); };
      const t = setTimeout(() => { p.destroy(); done('fatal'); }, 6000);
      p.on('open', () => { this.hub = p; done('ok'); });
      p.on('error', (e) => {
        if (this.hub === p) return; // (0.32) once we're the hub, a hiccup with the introduction server must not end the room
        p.destroy(); done(e.type === 'unavailable-id' ? 'taken' : 'fatal');
      });
    });
    if (this.closed) { this.hub?.destroy(); this.hub = null; return 'fatal'; } // (1.9.2: left meanwhile: it kept the room's id till the page closed, and whoever joined reached nobody)
    if (asHub === 'ok') { this._becomeHub(); return 'ok'; }
    if (asHub === 'fatal') return 'fatal';
    return this._joinHub();
  }
  _becomeHub() {
    this.isHub = true; this.client?.destroy(); this.client = null; this.conn = null;
    this.hub.on('connection', (c) => this._accept(c));
    this.hub.on('disconnected', () => this._rejoinServer()); // lost the introduction server: keep the players, take new ones again when it's back
    this._setOk(true);
  }
  _rejoinServer() {
    const h = this.hub;
    if (this.closed || !h || h.destroyed || !h.disconnected || Date.now() < (this.rejoinAt || 0)) return;
    this.rejoinAt = Date.now() + 4000;
    try { h.reconnect(); } catch { /* try again on the next sweep */ }
  }
  async _joinHub() {
    if (!this.client || this.client.destroyed) {
      const ok = await new Promise((resolve) => {
        const p = new Peer(this.opts);
        const t = setTimeout(() => { p.destroy(); resolve(false); }, 6000);
        p.on('open', () => { clearTimeout(t); this.client = p; resolve(true); });
        p.on('error', (e) => { if (e.type === 'peer-unavailable') this.missing?.(); }); // nobody has the room's id (any more)
        p.on('error', () => { if (this.client !== p) { clearTimeout(t); p.destroy(); resolve(false); } });
        p.on('disconnected', () => { if (!this.closed && !p.destroyed) p.reconnect(); });
      });
      if (!ok) return 'fatal';
    }
    if (this.closed) { this.client?.destroy(); this.client = null; return 'fatal'; }
    this.triedHub = true;
    return new Promise((resolve) => {
      const c = this.client.connect(this.hubId, { reliable: false, serialization: 'json', metadata: { new: this.back ? 0 : 1 } });
      let first = !!this.max && !this.back; // (1.8) a public room: the first thing the hub says is whether there's room
      const t = setTimeout(() => { if (first && this.conn === c) { this.conn = null; this._setOk(false); } c.close(); resolve('retry'); }, 8000); // (a line through a relay takes a few seconds)
      c.on('open', () => {
        if (!first) clearTimeout(t);
        this.conn = c; this.missing = null; this.hubSeen = Date.now(); if (!first) this._setOk(true);
        for (const h of this.others.values()) h.kn.clear(); // (0.53) a new line: its updates are numbered afresh
        if (!first) { this._send(c, this.me, this.self, true); resolve('ok'); }
      });
      c.on('data', (m) => {
        if (first && this.conn === c) {
          clearTimeout(t); first = false;
          if (m?.t === 'full') { this.conn = null; c.close(); resolve('full'); return; }
          this.back = true; this._setOk(true); this._send(c, this.me, this.self, true); resolve('ok');
        }
        this._fromHub(m);
      });
      const gone = () => { if (first) { if (this.conn === c) this.conn = null; clearTimeout(t); resolve('retry'); } else this._hubGone(c); };
      c.on('close', gone);
      c.on('error', (e) => { if (!harmless(e)) gone(); });
      this.missing = () => { clearTimeout(t); this.missing = null; resolve('retry'); };
    });
  }
  // The hub left: someone else takes over (whoever claims the id first), the rest reconnect.
  async _hubGone(c) {
    if (this.conn !== c || this.closed) return;
    this.conn = null; this._setOk(false);
    await wait(150 + Math.random() * 900);
    while (!this.closed && !this.ok) {
      const r = await this._attempt();
      if (r === 'ok') break;
      await wait(800 + Math.random() * 800);
    }
  }

  // ------------------------------------------------------------------ messages
  _valid(m) { return m && typeof m === 'object' && typeof m.id === 'string' && m.id.length <= 24 && (m.t === 'p' || m.t === 'u' || m.t === 'bye' || m.t === 'k'); }
  _take(m) {
    if (m.id === this.me || m.t === 'k') return false;
    if (m.t === 'bye') { if (this.others.delete(m.id)) this._changed(); return false; }
    let h = this.others.get(m.id);
    if (m.t === 'p') { if (!isObj(m.p)) return false; h ||= new Held(); h.full(m.p, m.n); }
    else { h ||= new Held(); h.delta(m.p, m.n); h.events(m.e); } // (a lean one before the whole one: kept, shown once that's here)
    h.seen = Date.now(); h.build();
    this.others.set(m.id, h);
    if (!h.partial) this._changed();
    return true;
  }
  _fromHub(m) {
    this.hubSeen = Date.now();
    if (m && (m.ln === 1 || m.t === 'u') && this.conn) this.conn.lean = true; // (0.53) the hub takes lean updates
    if (m && m.t === 'k') return; // keep-alive
    if (Array.isArray(m)) { for (const x of m.slice(0, 64)) if (this._valid(x)) this._take(x); return; } // everyone, on arrival
    if (this._valid(m)) this._take(m);
  }
  // (hub) a player connects: tell them about everyone, then pass on what they send.
  _accept(c) {
    if (this.max && c.metadata?.new === 1 && this.heard.size + 1 >= this.max) { // (1.8) a full public room (not for someone coming back after the hub changed)
      c.on('open', () => { try { c.send({ t: 'full' }); } catch { /* they'll give up by themselves */ } });
      setTimeout(() => { try { c.close(); } catch { /* gone already */ } }, 2500);
      return;
    }
    c.on('open', () => {
      // everyone in the room so far, one message each (all in one could pass the size limit)
      this._send(c, this.me, this.self, true);
      for (const [id, h] of this.others) if (!h.partial) this._send(c, id, h, true);
    });
    this.heard.set(c, Date.now());
    c.on('data', (m) => {
      this.heard.set(c, Date.now());
      if (!this._valid(m)) return;
      const bound = this.links.get(c);
      if (bound && bound !== m.id) return; // one player per connection: no speaking for others
      if (!bound) { if (m.id === this.me) return; this.links.set(c, m.id); this.others.get(m.id)?.kn.clear(); } // (a new line: numbered afresh)
      if (m.ln === 1 || m.t === 'u') c.lean = true; // (0.53) they take lean updates
      if (m.t === 'k') { c.slow = m.lo === 1; return; } // keep-alive (lo: they're on Low internet)
      try { if (JSON.stringify(m).length > MAX_BYTES) return; } catch { return; }
      if (m.t === 'bye') { this._take(m); this._broadcast(m, c); return; }
      if (this._take(m)) this._relay(m.id, c);
    });
    c.gone = () => {
      const id = this.links.get(c);
      this.links.delete(c); this.heard.delete(c);
      if (id && this.others.delete(id)) { this._changed(); this._broadcast({ t: 'bye', id }, null); }
    };
    c.on('close', c.gone); c.on('error', (e) => { if (!harmless(e)) c.gone(); });
  }
  _broadcast(m, except) { // (a goodbye or a keep-alive)
    for (const c of this.heard.keys()) {
      if (c === except || !c.open) continue;
      if (m.t === 'bye') { c.pend?.delete(m.id); c.tx?.delete(m.id); } // (a held-back update of theirs mustn't bring them back)
      try { c.send(m); } catch { /* a slow line drops one */ }
    }
  }
  // (hub) player `id`'s presence changed: tell every other line
  _relay(id, except) {
    const h = id === this.me ? this.self : this.others.get(id);
    if (!h || h.partial) return;
    for (const c of this.heard.keys()) {
      if (c === except || !c.open || this.links.get(c) === id) continue;
      // (0.45) a Low line (or a Low hub), or a line still busy: it gets it later (0.53: all that changed meanwhile, at once)
      if (this.low || c.slow || busy(c)) {
        if (busy(c)) this.held.push(Date.now());
        (c.pend ||= new Set()).add(id);
        continue;
      }
      this._send(c, id, h);
    }
  }
  // (hub) the held-back updates go out: to a free line, at most every LOW_EVERY ms for a Low one
  _flush() {
    if (!this.isHub) return;
    const now = Date.now();
    for (const c of this.heard.keys()) {
      if (!c.pend?.size || !c.open || busy(c)) continue;
      if ((this.low || c.slow) && now - (c.sentAt || 0) < LOW_EVERY) continue;
      c.sentAt = now;
      for (const id of c.pend) { const h = id === this.me ? this.self : this.others.get(id); if (h && !h.partial) this._send(c, id, h); }
      c.pend.clear();
    }
  }
  // (2.0) Nobody counts as gone for a while: everyone's game stands still while it builds the next map.
  grace(ms) { this.graceTill = Math.max(this.graceTill || 0, Date.now() + ms); }
  _sweep() {
    const now = Date.now();
    if (this.sweptAt && now - this.sweptAt > 2500) this.grace(1500); // (it was this game that stood still: first what came in meanwhile)
    this.sweptAt = now; const wait = now < (this.graceTill || 0);
    if (this.isHub) {
      this._rejoinServer();
      this._broadcast({ t: 'k', ln: 1 }, null);
      if (!wait) for (const [c, t] of this.heard) if (now - t > STALE_MS) { c.gone(); try { c.close(); } catch { /* already */ } }
    } else if (this.conn) {
      try { this.conn.send({ t: 'k', id: this.me, lo: this.low ? 1 : 0, ln: 1 }); } catch { /* the check below decides */ }
      if (!wait && now - this.hubSeen > HUB_LOST_MS) { const c = this.conn; try { c.close(); } catch { /* already */ } this._hubGone(c); }
    }
    let gone = false;
    if (!wait) for (const [id, v] of this.others) if (now - v.seen > STALE_MS) { this.others.delete(id); gone = true; }
    if (gone) this._changed();
  }
  _snapshot() {
    const list = [{ peer: this.me, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: this.mine, updatedAt: Date.now() }];
    for (const [peer, v] of this.others) if (!v.partial) list.push({ peer, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: v.presence, updatedAt: v.seen });
    return Object.freeze(list);
  }
  _changed() {
    this.snap = this._snapshot();
    for (const h of this.peerHandlers) try { h({ peers: this.snap, joined: [], left: [], updated: [] }); } catch { /* a handler's problem */ }
  }
}

// A lobby like the claude.ai room capability's: join(name) gives that room.
export function p2pLobby(opts = {}) {
  return {
    kind: 'p2p',
    async join(name, onTry = null, max = 0) {
      const room = new P2PRoom(name, opts);
      room.max = max; // (1.8)
      room.onTry = onTry; // (0.82: each try, for the "still connecting" note)
      try { await room.start(); } catch (e) { await room.leave(); throw e; }
      return room;
    },
  };
}
