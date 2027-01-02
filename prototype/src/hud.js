// DOM heads-up display (GDD 14.1): bars, hotbar, kill feed, statuses, nameplates, damage numbers.
import * as THREE from 'three';
import { hasLineOfSight } from './core.js';
import { FOODS } from './foods.js';
import { MAX_HP } from './actors.js';
import { UTENSIL_BY_ID, utensilHeat, utensilIcon, FREE } from './utensils.js';
// (0.71) an open hand: no utensil, just your food
const HAND_ICON = `data:image/svg+xml;charset=utf-8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><g fill='#ffd8b0' stroke='#2b1633' stroke-width='5' stroke-linejoin='round'><rect x='24' y='18' width='13' height='42' rx='6.5'/><rect x='38' y='9' width='13' height='50' rx='6.5'/><rect x='52' y='12' width='13' height='48' rx='6.5'/><rect x='66' y='22' width='12' height='40' rx='6'/><path d='M22 48 L80 48 L80 60 Q78 90 50 91 Q22 90 22 60 Z'/><path d='M24 66 Q9 56 11 46 Q15 39 26 50'/></g><path d='M30 76 Q50 84 70 76' fill='none' stroke='#e9b48a' stroke-width='4' stroke-linecap='round'/></svg>")}`;
import { Dial } from './dials.js';
import { hudCss } from './hud-css.js';
import { SKINS } from './skins.js';

const $ = (id) => document.getElementById(id);
const _p = new THREE.Vector3(), _e = new THREE.Vector3();

// Short names for the food alt actions: the hint line, and an even shorter one for the phone Alt button.
const ALT_SHORT = { cheese: 'Shield', banana: 'Eat', jelly: 'Jump Pad' };
const ALT_BUTTON = {
  tomato: 'Super Dash', carrot: 'Teleport', ice: 'Storm', soda: 'Mega jump', chili: 'Flames', cookie: 'Rush', jelly: 'Pad',
  grapes: 'Juice', watermelon: 'Smash', pineapple: 'Spikes', blueberry: 'Spiral', cucumber: 'Bat',
};
const altShort = (id, food) => ALT_SHORT[id] || food.altName || (food.altLabel || '').split(':')[0];

// (0.96) A name colour that reads on a dark card (contrast 4.5 on the kill feed, over anything): a dark one is
// lifted toward white, each colour worked out once.
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const READ = new Map();
export function readable(hex) {
  if (READ.has(hex)) return READ.get(hex);
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return '#ffd447';
  const n = parseInt(hex.slice(1), 16);
  let c = [n >> 16, (n >> 8) & 255, n & 255];
  const src = c;
  for (let k = 0; k < 1 && 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]) < 0.38;) { k += 0.05; c = src.map((v) => Math.round(v + (255 - v) * k)); }
  const out = `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  READ.set(hex, out);
  return out;
}

// (1.3.5) The colour of a health bar: theirs. But some wear white or grey (the astronaut, the cupcake): a white bar
// says nothing, and looks broken. Those take the brightest colour on their clothes.
const BAR = new Map(), vividness = (h) => { const n = parseInt(h.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (Math.max(r, g, b) - Math.min(r, g, b)) / 255; };
export function barColor(hex) {
  let out = BAR.get(hex);
  if (out) return out;
  out = readable(hex);
  if (vividness(out) < 0.3) {
    const s = SKINS.find((k) => k.color === hex), c = s && ['accent', 'gloves', 'belt', 'buckle', 'tone'].map((k) => s[k]).find((x) => /^#[0-9a-f]{6}$/i.test(x || '') && vividness(x) > 0.45);
    out = readable(c || '#4fc3ff');
  }
  BAR.set(hex, out);
  return out;
}

// (0.96) Who hit you: 50 degrees of a ring of radius r, t px thick (its middle is at 80, 24), a little thinner at the ends
const wedge = (r, t) => {
  const a = 25 * Math.PI / 180, f = (n) => n.toFixed(1);
  const at = (q, k) => `${f(80 + q * Math.sin(k))} ${f(24 + r - q * Math.cos(k))}`, o = r + t / 2, n = r - t / 2, e = t * 0.22;
  return `M${at(o - e, -a)} Q${at(o, -a * 0.8)} ${at(o, -a * 0.6)} A${f(o)} ${f(o)} 0 0 1 ${at(o, a * 0.6)} Q${at(o, a * 0.8)} ${at(o - e, a)} L${at(n + e, a)} Q${at(n, a * 0.8)} ${at(n, a * 0.6)} A${f(n)} ${f(n)} 0 0 0 ${at(n, -a * 0.6)} Q${at(n, -a * 0.8)} ${at(n + e, -a)} Z`;
};
const ARC_FOR = 1, ARC_FADE = 0.4; // seconds an arc stays, and fades
const NOW = new Set(['splatted', 'over', 'win', 'lose', 'count', 'go']); // the banners that never wait for the one before
const BANNER_MIN = 0.9;  // seconds a banner has at least, before the next one takes its place
const CHIP_FOR = 1.2, WAIT = 1;
const SIZE = { dmg: 22, crit: 30, burn: 20, immune: 16, slip: 18, heal: 22 }; // (the floating words' sizes: index.html, hud-css.js)

// (0.53) A class switched on or off only if it isn't already: even an unchanged toggle rewrites the attribute,
// and the browser then re-checks the page's styles (and maybe repaints) every frame.
const setTxt = (el, v) => { if (el.textContent !== v) el.textContent = v; };
const tog = (el, c, on) => { on = !!on; if (el && el.classList.contains(c) !== on) el.classList.toggle(c, on); };
export class HUD {
  constructor(icons, input, sfx = null) {
    this.icons = icons; this.input = input; this.sfx = sfx;
    this.el = $('hud');
    this.fonts = 0; document.fonts?.ready?.then(() => { this.fonts = 1; }); // (1.3.4: words are measured again in their own letters)
    const plate = (parent, i, key, label, pick) => {
      const b = document.createElement('button');
      b.className = 'slot empty';
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.setAttribute('data-touch-btn', ''); // touches here pick instead of steering
      b.innerHTML = `<span class="key">${key}</span><img alt=""><span class="count"></span>`;
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); pick(i); });
      parent.appendChild(b);
      return b;
    };
    this.slots = [0, 1, 2, 3, 4].map((i) => plate($('hotbar'), i, i + 1, `Food ${i + 1}`, (k) => { input.slot = k; }));
    this.uslots = [0, 1, 2].map((i) => plate($('ubar'), i, i + 6, `Utensil ${i + 1}`, (k) => { input.uslot = k; }));
    // (0.71) the empty place: no utensil, just your food (there once you carry a utensil)
    this.freeSlot = plate($('ubar'), FREE, 9, 'Food only: no utensil', (k) => { input.uslot = k; });
    this.freeSlot.classList.add('free'); this.freeSlot.classList.remove('empty');
    this.freeSlot.querySelector('img').src = HAND_ICON; this.freeSlot.title = 'Food only: no utensil, just your food (9)';
    this.hotSig = ''; this.uSig = '';
    this.floaters = [];
    this.plates = new Map();
    this.feedEl = $('feed');
    this.toastT = 0; this.bannerT = 0; this.hitT = 0;
    this.fpsAcc = 0; this.fpsN = 0; this.fpsT = 0;
    this.lastHint = '';
    this._fxInit();
    if (/[?&]fps\b/.test(location.search)) document.body.classList.add('show-fps');
    // (1.3.1) phones: the leaderboard opens and closes, and stays as you left it
    this.scoresOpen = true; try { this.scoresOpen = localStorage.getItem('tt-scores') !== '0'; } catch { /* storage blocked */ }
    $('scoresBtn').addEventListener('click', () => { this.scoresOpen = !this.scoresOpen; this.sbT = -1; this.sfx?.play('tick', null, 0.7); try { localStorage.setItem('tt-scores', this.scoresOpen ? '1' : '0'); } catch { /* storage blocked */ } });
    // phones: the food plate and the utensil plate in the bottom corners
    if (input.isTouch) {
      const tick = () => this.sfx?.play('tick', null, 0.7);
      this.foodDial = new Dial($('foodDial'), { side: 'left', onPick: (i) => { input.slot = i; }, onTick: tick });
      this.utDial = new Dial($('utDial'), { side: 'right', onPick: (i) => { input.uslot = i; }, onTick: tick });
    }
  }

  show(on) { this.el.hidden = !on; }

  _renderHotbar(a) {
    const sig = a.inv.map((s) => (s ? `${s.id}:${s.inf ? 'inf' : s.count}` : '-')).join('|') + `#${a.sel}`;
    if (sig !== this.hotSig) {
      this.hotSig = sig;
      a.inv.forEach((s, i) => {
        const b = this.slots[i];
        tog(b, 'sel', i === a.sel);
        tog(b, 'empty', !s);
        const img = b.querySelector('img');
        if (s) { img.src = this.icons[s.id]; img.alt = FOODS[s.id].name; }
        else { img.removeAttribute('src'); img.alt = ''; }
        b.querySelector('.count').textContent = !s ? '' : s.inf ? '∞' : FOODS[s.id].maxStack > 1 ? s.count : '';
        b.title = s ? `${FOODS[s.id].name}: ${FOODS[s.id].role}` : 'Empty';
      });
    }
    const usig = (a.utensils || []).map((id) => id || '-').join('|') + `#${a.uSel}`;
    if (usig !== this.uSig) {
      this.uSig = usig;
      this.freeSlot.hidden = !a.utensils?.some(Boolean); // (0.71)
      tog(this.freeSlot, 'sel', a.uSel === FREE);
      this.uslots.forEach((b, i) => {
        const id = a.utensils?.[i], u = id && UTENSIL_BY_ID[id];
        tog(b, 'sel', i === a.uSel && !!u);
        tog(b, 'empty', !u);
        b.style.setProperty('--sc', u ? u.color : '');
        const img = b.querySelector('img');
        if (u) { img.src = utensilIcon(id); img.alt = u.name; } else { img.removeAttribute('src'); img.alt = ''; }
        b.title = u ? `${u.name} (${u.role}): ${u.buff} Trade-off: ${u.trade}` : 'Empty: open a delivery box to find a utensil';
      });
    }
    // heat on the utensil plates (Deep Fryer, Oven Mitt and friends)
    if (a.utensils) {
      a.utensils.forEach((id, i) => {
        const h = id && utensilHeat(id), st = a.uStates[i];
        const v = !h ? 0 : this.game.time < st.overUntil ? 1 : Math.min(1, st.heat / h.max);
        const b = this.uslots[i];
        if (b._h !== v) { b._h = v; tog(b, 'heat', v > 0.02); b.style.setProperty('--h', v.toFixed(3)); }
      });
    }
  }

  // Phones: fill the two corner plates and keep them turned to what is in hand.
  _renderDials(a) {
    const foods = a.inv.map((s) => s && { id: s.id, icon: this.icons[s.id] || '', name: FOODS[s.id].name, count: s.inf ? '∞' : FOODS[s.id].maxStack > 1 ? s.count : null });
    this.foodDial.sync(foods, a.sel);
    this.foodDial.autoAdvance(a.sel);
    const uts = (a.utensils || [null, null, null]).map((id) => id && { id, icon: utensilIcon(id), name: UTENSIL_BY_ID[id].name });
    if (uts.some(Boolean)) uts[FREE] = { id: 'free', icon: HAND_ICON, name: 'Food only' }; // (0.71) the plate's empty place: no utensil
    this.utDial.sync(uts, a.uSel);
  }

  update(game, dt) {
    const a = game.player;
    const cam = game.camera;
    this.game = game;
    // FPS (shown with ?fps in the address)
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) {
      const scale = game.perf ? game.perf.scale : 1;
      $('fps').textContent = `${Math.round(this.fpsN / this.fpsAcc)} fps · ${game.lastDrawCalls || 0} draw calls · ${Math.round(scale * 100)}% resolution`;
      this.fpsAcc = 0; this.fpsN = 0;
    }

    // the top pill: Soap Tide timer (or online status), Titans left, your splats
    const T = game.tide;
    let tt, urgent = false, ico = 'bubble', tip = 'Soap Tide';
    const few = !!game.arena?.crumbMode; // (1.7: the crumbs say it all there)
    if (!few && ((game.online && game.net) || game.arena?.active)) this._scoreboard(game);
    if (game.online && game.net && !game.net.connected) { ico = 'online'; tt = game.net.lost ? 'Offline' : 'Reconnecting'; urgent = true; tip = game.net.label; }
    else if (game.state === 'lobby') { const c = game.net?.countdown?.(); ico = 'online'; tt = c != null ? `Starting ${Math.ceil(c)}` : 'Lobby'; tip = game.net?.label || ''; } // (0.68)
    else if (game.mode === 'pots' && game.pots.active && game.state !== 'over') { tt = game.pots.pill(); ico = 'titan'; tip = 'Cooking Pot Wars'; }
    else if (game.sandbox?.active) { tt = 'Test World'; tip = 'T: the test tools'; ico = 'titan'; }
    else if (game.arena?.rottenMode && game.state !== 'over') { tt = game.arena.pill(); urgent = game.arena.rot.state === 2 || (game.state === 'play' && game.arena.freshLeft() <= 2 && game.arena.rot.roles); tip = 'Gone Rotten: the Fresh win in the fridge, the Rotten when nobody Fresh is left'; ico = 'titan'; } // (0.79)
    else if (game.arena?.crumbMode && game.state !== 'over') { tt = game.arena.pill(); urgent = game.arena.crumb.urgent(); tip = `Last Crumb: the last one standing takes the crumb, the first with ${game.arena.crumb.goal} wins`; }
    else if (game.arena?.active && game.state !== 'over') { tt = game.arena.pill(); urgent = game.state === 'play' && game.arena.timeLeft() < 30; tip = 'Time left: most splats wins'; ico = 'titan'; }
    else if (game.state === 'over' && game.arena?.active && !game.online) { tt = 'Full time'; tip = 'The match is over'; }
    else if (game.state === 'over' && !game.online) { tt = 'Match over'; tip = 'The match is over'; }
    else if (game.state === 'over') { tt = 'Next round'; tip = 'The next round starts in a few seconds'; }
    else if (game.state === 'drop') tt = 'Drop in';
    else if (game.feel?.getIn > 0) { tt = `Get in! ${game.feel.getIn} m`; urgent = true; tip = 'Get to the safe side of the Soap Tide: follow the blue bubble'; } // (0.96)
    else if (T.phase >= T.phases.length) { tt = 'Final'; urgent = true; tip = 'Final circle'; }
    else if (T.mode === 'wait') { const s = Math.ceil(T.t); tt = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; tip = 'The Soap Tide moves in'; }
    else { tt = 'Tide!'; urgent = true; tip = 'The Soap Tide is closing in'; }
    if ((few || (!game.online && !game.arena?.active)) && !($('scoresBtn').hidden && $('scores').hidden)) $('scoresBtn').hidden = $('scores').hidden = true;
    if (this.lastTide !== tt + ico + urgent) {
      this.lastTide = tt + ico + urgent;
      $('tideText').textContent = tt;
      $('tideIco').className = `ico ${ico}`;
      $('tideSeg').title = tip;
      tog($('tide'), 'urgent', urgent); tog($('tide'), 'fx-getin', tt.startsWith('Get in'));
      $('aliveSeg').title = 'Titans left';
    }
    const alive = String(game.aliveCount());
    if ($('alive').textContent !== alive) $('alive').textContent = alive;
    // (1.3.4) a phone held upright: your health bar is as wide as the pill leaves room for, or goes below it (a long pill)
    const pk = this.input.isTouch ? `${innerWidth} ${tt} ${alive} ${$('kills').textContent} ${this.fonts} ${game.spectator?.active}` : '';
    if (this.pillKey !== pk) {
      const r = pk && $('tide').getBoundingClientRect();
      if (!pk || r.width) {
        const v = this.el.querySelector('.vitals'), room = pk ? r.left - v.getBoundingClientRect().left - 8 : 999, long = room < 92 && innerWidth <= 560;
        this.pillKey = pk; tog(this.el, 'longpill', long); v.style.maxWidth = long || !pk ? '' : `${Math.floor(room)}px`;
        tog(this.el, 'mapdown', !!pk && room < 14 + (innerWidth <= 560 ? Math.min(150, innerWidth * 0.4) : Math.min(165, innerWidth * 0.24))); // (watching: the map goes below it)
      }
    }

    if (a) {
      const kills = String(a.kills);
      if ($('kills').textContent !== kills) $('kills').textContent = kills;
      const hp = Math.max(0, a.hp), gl = Math.max(0, a.glaze);
      $('hpFill').style.transform = `scaleX(${hp / (a.maxHp || MAX_HP)})`;
      $('glazeFill').style.transform = `scaleX(${gl / 100})`;
      tog($('glaze'), 'none', gl <= 0.5);
      tog(this.el, 'fx-rot', !!(game.arena?.rottenMode && a.rotten)); // (0.99: your own bar too)
      this._lostBar(a, hp / (a.maxHp || MAX_HP), dt);
      const hpt = String(Math.ceil(hp));
      if ($('hpText').textContent !== hpt) $('hpText').textContent = hpt;
      $('stamFill').style.transform = `scaleX(${a.stamina / 100})`;
      tog($('stam'), 'tired', a.staminaFlash > 0);
      this._renderHotbar(a); // (touch laptops can show both the plates and the bar)
      if (this.input.isTouch) this._renderDials(a);

      const food = a.selectedFood();
      const slot = a.selected();
      const gb = game.utensils.lunch.brief(a), ub = gb || (a.utensil ? game.utensils.brief(a) : null), un = gb ? 'Golden Lunchbox' : ub && UTENSIL_BY_ID[a.utensil].name, uc = gb ? '#ffc21e' : ub && UTENSIL_BY_ID[a.utensil].color; // (0.95: opening the Golden Lunchbox comes first)
      const touch = this.input.isTouch, near = game.utensils.reach(a); // (2.1: a utensil to pick up: the alt does it)
      { // one short line over the plates: the food, its alt key, and the utensil only when it needs attention
        let hint = '';
        const cd = food && food.alt ? Math.ceil((a.altReadyAt[slot.id] || 0) - game.time) : 0;
        if (food) {
          const alt = food.alt ? altShort(slot.id, food) : '';
          hint = `<b>${food.name}</b>` + (alt ? `<span class="alt${cd > 0 ? ' cd' : ''}"><kbd>Q</kbd>${alt}${cd > 0 ? `<i>${cd} s</i>` : ''}</span>` : '');
        } else hint = 'Walk over food to pick it up';
        if (near) hint = `${food ? `<b>${food.name}</b>` : ''}<span class="alt pick"><kbd>Q</kbd>Pick up ${UTENSIL_BY_ID[near.id].name}</span>`; // (2.1)
        if (this.altCd > 0 && cd <= 0 && this.altCdId === slot?.id) this.sfx?.play('ready'); // the alt is back
        this.altCd = cd; this.altCdId = slot?.id;
        if (ub) hint += `<span class="ub${ub.warn ? ' warn' : ''}" style="--uc:${uc}">${un}: ${ub.text}</span>`;
        if (hint !== this.lastHint) { $('hint').innerHTML = hint; this.lastHint = hint; }
      }
      if (touch) {
        // aim stick shows what you're holding and what holding it does; the Alt button says what it does
        const fi = $('tFireIcon');
        const hid = slot ? slot.id : '';
        if (fi.dataset.id !== hid) {
          fi.dataset.id = hid;
          if (hid && this.icons[hid]) fi.src = this.icons[hid]; else fi.removeAttribute('src');
          $('tFireLabel').textContent = !food ? 'Throw' : food.auto ? 'Hold: fire' : food.charge > 0 ? 'Hold: charge' : 'Tap: throw';
        }
        const altCd = food && food.alt ? Math.ceil((a.altReadyAt[slot.id] || 0) - game.time) : 0;
        const altTxt = near ? 'Pick up' : (food && food.alt ? ALT_BUTTON[slot.id] || altShort(slot.id, food) : 'Alt') + (altCd > 0 ? ` ${altCd}` : '');
        const tAlt = $('tAlt');
        if (tAlt.textContent !== altTxt) tAlt.textContent = altTxt;
        tog(tAlt, 'cd', altCd > 0 && !near); tog(tAlt, 'pick', !!near);
        const br = $('ubrief');
        const bt = ub ? (gb ? `${un}: ${ub.text}` : ub.text) : '';
        if (br.textContent !== bt) br.textContent = bt;
        if (br.hidden === !!ub) br.hidden = !ub;
        if (ub) { tog(br, 'warn', !!ub.warn); br.style.setProperty('--uc', uc); }
      }

      // statuses (short words, no numbers)
      const st = a.statusList().map(([k, label]) => `<span class="chip ${k}">${label.replace(/\s*-?\d+%?$/, '').replace(/^Cheese shield$/, 'Shield')}</span>`).join('');
      if (st !== this.lastStatus) { $('statuses').innerHTML = st; this.lastStatus = st; }

      // mouse not locked (desktop): say how to get the aim back
      const lh = $('lockhint');
      const showLock = !this.input.isTouch && this.input.enabled && !this.input.locked && !game.paused && a.alive;
      if (lh.hidden === showLock) lh.hidden = !showLock;

      // crosshair and charge ring
      const ch = $('crosshair');
      const prof = food ? food.profile : 'none';
      if (ch.dataset.profile !== prof) ch.dataset.profile = prof;
      const chan = a.channel; // a teleport winding up fills the ring in purple
      const c = chan ? Math.min(1, chan.t / chan.need) : a.charging && food ? Math.min(1, a.chargeT / Math.max(0.01, a.chargeLen || food.charge)) : 0;
      const dash = String(Math.round(176 * (1 - c) * 10) / 10);
      if (this._dash !== dash) { this._dash = dash; $('chargeRing').style.strokeDashoffset = dash; }
      tog(ch, 'charging', a.charging || !!chan);
      tog(ch, 'channel', !!chan);
      tog(ch, 'full', c >= 1);
      tog(ch, 'cooldown', game.time < a.recoverUntil || game.time < a.swapLockUntil);

      // full-screen status overlays
      const o = $('fx-overlay');
      tog(o, 'frozen', a.isFrozen());
      tog(o, 'burning', a.isBurning());
      tog(o, 'juiced', game.time < a.juicedUntil);
      tog(o, 'wet', a.isWet());
    }

    this.hitT -= dt; if (this.hitT <= 0 && $('hitmarker').className !== 'hitmarker') $('hitmarker').className = 'hitmarker';
    this._queue(dt);

    this._nameplates(game, cam);
    this._radar(game, cam);
    this._overlays(game, cam, dt);
    this._floaters(cam, dt);
  }

  // Online scoreboard: everyone in the room by splats (names are plain text). (0.54) Also in Squads (the two
  // teams' scores first) and King of the Utensil (a mark by whoever holds a Legendary), online or not.
  _scoreboard(game) {
    this.sbT = (this.sbT || 0) + 1;
    if (this.sbT % 20) return;
    // (1.3.1) A phone: a button opens and closes it, and it has half as many names: the best ones, and always yours
    const el = $('scores'), btn = $('scoresBtn'), touch = this.input.isTouch, open = !touch || this.scoresOpen;
    btn.hidden = false; btn.setAttribute('aria-expanded', String(open)); el.hidden = !open;
    if (!open) return;
    const A = game.arena?.active ? game.arena : null;
    const all = game.actors.filter((a) => a === game.player || a.isRemote || a.isBot).sort((a, b) => b.kills - a.kills);
    const rows = all.slice(0, (A?.squads ? 6 : 8) / (touch ? 2 : 1));
    if (touch && game.player && all.includes(game.player) && !rows.includes(game.player)) rows[rows.length - 1] = game.player;
    const line = (name, color, score, cls = '') => {
      const li = document.createElement('li'); if (cls) li.className = cls;
      const n = document.createElement('span'); n.textContent = name; n.style.color = readable(color);
      const k = document.createElement('b'); k.textContent = score;
      li.append(n, k);
      return li;
    };
    const teams = A?.squads ? A.ranking().sort((x, y) => x.team - y.team).map((r) => line(r.name, r.color, r.score, `team${game.player?.team === r.team ? ' me' : ''}`)) : [];
    el.replaceChildren(...teams, ...rows.map((a) => line(`${a.topChef ? '★ ' : ''}${A?.king && A.held(a).length ? '◆ ' : ''}${A?.rottenMode && a.rotten ? '🦠 ' : ''}${a === game.player && a.name !== 'You' ? `${a.name} (you)` : a.name}`, a.color, a.kills)));
  }

  // Noise arrows around the crosshair: direction only (plus distance while sniffing).
  _radar(game, cam) {
    const layer = $('radar');
    const marks = game.noiseMarkers();
    this.radarEls ||= [];
    while (this.radarEls.length < 6) {
      const el = document.createElement('div');
      el.className = 'noise';
      el.innerHTML = '<i></i><span></span>';
      layer.appendChild(el);
      this.radarEls.push(el);
    }
    const yaw = this.input.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    this.radarEls.forEach((el, i) => {
      const m = marks[i];
      if (!m || (!m.sniff && this._arcOf(m.actor))) { if (el.style.display !== 'none') el.style.display = 'none'; return; } // (0.96: an arc already points at them)
      // skip enemies already plainly on screen (unless sniffing)
      if (!m.sniff) {
        const s = this._project(m.actor.center(_e), cam);
        if (s && s.x > 0 && s.x < innerWidth && s.y > 0 && s.y < innerHeight && hasLineOfSight(cam.position, _e)) { if (el.style.display !== 'none') el.style.display = 'none'; return; }
      }
      const dx = m.actor.pos.x - game.player.pos.x, dz = m.actor.pos.z - game.player.pos.z;
      const ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz).toFixed(2); // 0 = straight ahead
      // (0.53) only what changed is written (each write has the browser redo the arrow)
      const c = (el._c ||= {}), op = (0.35 + 0.65 * m.strength).toFixed(2), txt = m.sniff ? `${Math.round(m.dist)} m` : '';
      if (el.style.display) el.style.display = '';
      if (c.ang !== ang) { c.ang = ang; el.style.transform = `rotate(${ang}rad)`; }
      if (c.op !== op) { c.op = op; el.style.opacity = op; }
      tog(el, 'sniff', m.sniff);
      const span = (c.span ||= el.querySelector('span'));
      if (c.txt !== txt) { c.txt = txt; span.textContent = txt; }
      if (txt && c.sang !== ang) { c.sang = ang; span.style.transform = `rotate(${-ang}rad)`; }
    });
    const sn = $('sniff');
    const left = (game.sniffReadyAt || 0) - game.time;
    tog(sn, 'ready', left <= 0);
    const sp = left > 0 ? (1 - left / 10).toFixed(2) : '1';
    if (this._sp !== sp) { this._sp = sp; sn.style.setProperty('--p', sp); }
  }

  _project(pos, cam) {
    _p.copy(pos).project(cam);
    if (_p.z > 1 || _p.z < -1) return null;
    return { x: (_p.x * 0.5 + 0.5) * innerWidth, y: (-_p.y * 0.5 + 0.5) * innerHeight };
  }

  _nameplates(game, cam) {
    const layer = $('nameplates');
    for (const a of game.actors) {
      let el = this.plates.get(a);
      if (!el) {
        el = document.createElement('div');
        el.className = 'plate';
        el.innerHTML = `<span class="tell"></span><span class="name"></span><span class="mini"><i class="g"></i><i class="fx-was"></i><i class="h"></i></span>`;
        layer.appendChild(el);
        this.plates.set(a, el);
      }
      const show = a.alive && a !== game.player && game.state !== 'menu';
      let pos = null;
      if (show) {
        a.headPos(_e).y += 1.0;
        const d = cam.position.distanceTo(_e);
        if (d < 55 && hasLineOfSight(cam.position, _e)) pos = this._project(_e, cam);
      }
      // (0.53) only what changed is written (each write makes the browser redo some layout work)
      const c = (el._c ||= { tell: el.querySelector('.tell'), name: el.querySelector('.name'), h: el.querySelector('.h'), was: el.querySelector('.fx-was'), g: el.querySelector('.g'), lost: 0, w: 60, x: 0, y: 0 });
      const set = (k, v, fn) => { if (c[k] !== v) { c[k] = v; fn(v); } };
      if (!pos) { set('show', false, () => { el.style.display = 'none'; }); c.lost = -1; continue; }
      set('show', true, () => { el.style.display = ''; });
      set('nm', a.topChef ? `★ ${a.name}` : a.name, (v) => { tog(el, 'fx-top', !!a.topChef); c.name.textContent = v; c.w = Math.max(58, c.name.offsetWidth); }); // (its width: measured once a name)
      pos.y = this._clear(pos.x, pos.y - 13, c.w / 2, 14) + 13; // (0.96: out from under the banner and the splat chips)
      c.x = pos.x; c.y = pos.y;
      set('tf', `translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px) translate(-50%, -100%)`, (v) => { el.style.transform = v; });
      set('hp', Math.round(Math.max(0, a.hp) / (a.maxHp || MAX_HP) * 200) / 2, (v) => { c.h.style.width = `${v}%`; });
      if (c.lost < 0 || c.lost < c.hp) { c.lost = c.hp; c.was.style.width = `${c.hp}%`; c.lostAt = 0; } // (0.96: white: what it just lost, for a moment)
      else if (c.lost > c.hp) { if (!c.lostAt || c.lostHp !== c.hp) { c.lostAt = this.clock + 0.35; c.lostHp = c.hp; } else if (this.clock >= c.lostAt) { c.lost = c.hp; c.was.style.width = `${c.hp}%`; c.lostAt = 0; } }
      set('gl', Math.round(Math.max(0, a.glaze)), (v) => { c.g.style.width = `${v}%`; });
      set('col', game.arena?.rottenMode ? '#f0503a' : barColor(a.color), (v) => { el.style.setProperty('--c', v); }); // (0.81: Gone Rotten: the Fresh all the same red)
      set('rot', !!(game.arena?.rottenMode && a.rotten), (v) => { tog(el, 'fx-rot', v); }); // (0.99: the Rotten: a mouldy green bar)
      set('tl', a.tell && game.time < a.tell.until ? a.tell.k : '', (v) => { c.tell.textContent = v; c.tell.className = `tell${v ? ' on' : ''}${v === '?' ? ' lost' : ''}`; }); // (0.95: a bot that has just seen you, or lost you)
      set('lk', a === game.lockCandidate, (v) => { tog(el, 'locked', v); });
    }
    // (0.43) a plate whose Titan has left the match (the bots behind the menu when an online room starts with
    // no bots, a player who left): gone too, or it stays frozen where it was last drawn
    if (this.plates.size > game.actors.length) {
      const here = new Set(game.actors);
      for (const [a, el] of this.plates) if (!here.has(a)) { el.remove(); this.plates.delete(a); }
    }
  }

  // Damage numbers and words over a Titan (0.96: a number stands beside the name plate of the Titan it's about, never
  // over its health bar; words over its head sit on top of the plate; none under the banner or the splat chips).
  _floaters(cam, dt) {
    for (const f of this.floaters) {
      if (f.life <= 0) continue;
      f.life -= dt;
      const T = f.target;
      if (T) { if (T.alive) f.pos.copy(T.pos).y += 2.74; } else f.pos.y += dt * 1.6;
      const p = f.life > 0 ? this._project(f.pos, cam) : null;
      if (!p) { if (f.el.style.display !== 'none') f.el.style.display = 'none'; continue; }
      const half = f.len * f.size * 0.31;
      if (T) {
        const c = this.plates.get(T)?._c;
        p.x += f.side * ((c ? c.w : 58) / 2 + 9 + half);
        p.y += -8 - f.row * f.size * 0.95 - 26 * (1 - f.life / 0.9);
      }
      const h = f.size * 0.6;
      p.y = this._clear(p.x, p.y, half, h);
      for (let k = 0; k < 4; k++) { // over someone's name: on top of it, or beside it when there's no room up there
        const c = this._named(p.x, p.y, half, h);
        if (!c) break;
        const up = c.y - 29 - h;
        if (k < 2 && this._clear(p.x, up, half, h) === up) p.y = up; else p.x = c.x + (f.side || 1) * (c.w / 2 + half + 4);
      }
      for (const q of this.floaters) { // (nor on top of another number)
        if (q === f) break;
        if (q.life > 0 && Math.abs(q.x - p.x) < (q.len * q.size + f.len * f.size) * 0.29 && Math.abs(q.y - p.y) < (q.size + f.size) * 0.4) p.x = q.x + (f.side || 1) * (q.len * q.size + f.len * f.size) * 0.31;
      }
      f.x = p.x; f.y = p.y;
      if (f.el.style.display) f.el.style.display = '';
      f.el.style.opacity = String(Math.min(1, f.life * 2.5));
      f.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%) scale(${(1 + Math.max(0, f.life - 0.72) * 1.6).toFixed(2)})`;
    }
  }

  // The name plate in the way of a spot (half w wide, half h tall), or null.
  _named(x, y, w, h) {
    for (const el of this.plates.values()) {
      const c = el._c;
      if (c?.show && Math.abs(x - c.x) < w + c.w / 2 && y > c.y - 27 - h && y < c.y + h) return c;
    }
    return null;
  }

  _floater(kind) {
    let f = this.floaters.find((x) => x.life <= 0);
    if (!f) {
      if (this.floaters.length > 30) return null;
      const el = document.createElement('div');
      $('floaters').appendChild(el);
      f = { el, pos: new THREE.Vector3(), life: 0, target: null, side: 0, row: 0, sum: 0, kind: '', at: 0, size: 22, len: 1, x: -99, y: -99 };
      this.floaters.push(f);
    }
    if (f.kind !== kind) { f.kind = kind; f.el.className = `floater ${kind}`; f.size = SIZE[kind] || 22; }
    f.life = 0.9; f.at = this.clock; f.target = null;
    return f;
  }
  float(pos, text, kind) {
    const f = this._floater(kind);
    if (!f) return;
    f.el.textContent = text; f.len = String(text).length;
    f.pos.copy(pos); f.pos.x += (Math.random() - 0.5) * 0.6; f.pos.z += (Math.random() - 0.5) * 0.6;
  }
  // (0.96) How much you did to them: right of their name, the next one left of it, more above. sum: a stream (berries,
  // fire) counts up in one number.
  number(target, amt, kind, sum = false) {
    let n = 0;
    for (const f of this.floaters) {
      if (f.life <= 0 || f.target !== target) continue;
      if (sum && f.kind === kind && f.sum && this.clock - f.at < 0.35) { f.sum += amt; f.at = this.clock; f.life = Math.max(f.life, 0.7); const v = String(Math.round(f.sum)); f.len = v.length; f.el.textContent = v; return; }
      n++;
    }
    const f = this._floater(kind);
    if (!f) return;
    f.target = target; f.sum = sum ? amt : 0; f.side = n % 2 ? -1 : 1; f.row = n >> 1;
    f.pos.copy(target.pos).y += 2.74;
    const v = String(Math.round(amt));
    f.el.textContent = v; f.len = v.length;
  }

  // Ultimate alts (0.31): a coloured flash round the screen edge.
  ultFlash(color) {
    const el = $('ultflash');
    if (!el) return;
    el.style.setProperty('--uc', color || '#ffd447');
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); // restart the animation
  }

  hitmarker(head, kill) {
    if (this.hitT > 0.1 && !kill && $('hitmarker').classList.contains('kill')) return; // (0.96: the red one stays its time)
    $('hitmarker').className = `hitmarker on${head ? ' head' : ''}${kill ? ' kill' : ''}`;
    this.hitT = kill ? 0.45 : 0.14;
  }

  // ------------------------------------------------------------------ the newer layers (0.96; their looks: hud-css.js)
  _fxInit() {
    hudCss();
    const add = (cls, before) => { const el = document.createElement('div'); el.className = cls; el.setAttribute('aria-hidden', 'true'); before.before(el); return el; };
    this.clock = 0;
    const under = this.el.firstElementChild; // (the glow: under everything else)
    this.edgeEl = add('fx-edge', under); this.edgeEl.append(document.createElement('i')); this.lowEl = add('fx-low', under);
    this.edge = { t: 0, len: 0.55, k: 0, at: -9, kind: '', op: '0', pulses: 0 };
    this.arcsEl = add('fx-arcs', $('nameplates')); this.marksEl = add('fx-marks', $('floaters'));
    this.arcs = [0, 1, 2].map(() => {
      const el = document.createElement('div');
      el.className = 'fx-arc'; el.style.display = 'none';
      el.innerHTML = '<svg><path/></svg><span><img alt=""></span>';
      this.arcsEl.append(el);
      return { el, path: el.querySelector('path'), badge: el.querySelector('span'), img: el.querySelector('img'), who: null, x: 0, z: 0, amt: 0, top: 0, t: 0, ang: null, op: '', d: '' };
    });
    this.callEl = add('fx-call', $('floaters'));
    this.callEl.innerHTML = '<div class="fx-title"></div><div class="fx-yum"></div>';
    this.titleEl = this.callEl.firstChild; this.yumEl = this.callEl.lastChild;
    this.chips = []; // newest first: { el, t }
    this.title = { t: 0, prio: 0 }; this.wait = null; // what's shown, and a move's name waiting for its turn
    this.yumT = 0; this.yumN = 0;
    this.marks = new Map();
    const was = document.createElement('div');
    was.className = 'fx-lost'; $('hpFill').before(was);
    this.lost = { el: was, v: 1, at: 0, k: 1 };
    this.eatEl = document.createElement('div'); this.eatEl.className = 'fx-eat'; this.eatEl.hidden = true;
    $('statuses').before(this.eatEl); this.eatT = 0;
    this.bannerId = ''; this.bannerAge = 9; this.next = null; this.lateToast = null;
    this.rects = [{ on: false, x0: 0, x1: 0, y0: 0, y1: 0 }, { on: false, x0: 0, x1: 0, y0: 0, y1: 0 }]; // where the banner and the splat block are
    const size = () => {
      this.W = innerWidth; this.H = innerHeight;
      this.phone = this.input.isTouch || this.H <= 500 || this.W <= 560; // (the arcs' ring: nearer on a phone)
      this.R = this.phone ? 90 : 130;
      this.arcsEl.style.setProperty('--r', `${this.R}px`);
      this.wedges = (this.phone ? [9, 12, 15] : [12, 17, 22]).map((t) => wedge(this.R, t));
      for (const A of this.arcs) A.d = '';
    };
    size(); addEventListener('resize', () => { size(); this.stale = true; });
    this.stale = true; // (the banner and what's above it: measured again)
    if (globalThis.ResizeObserver) { const R = new ResizeObserver(() => { this.stale = true; }); for (const el of [$('banner'), $('teamBar'), $('statuses').parentElement]) R.observe(el); } // (it grew, or came into view with the HUD)
  }
  // A new match: nothing left of the last one's.
  fxReset() {
    for (const A of this.arcs) { A.t = 0; A.who = null; A.el.style.display = 'none'; }
    for (const c of this.chips) c.el.remove();
    this.chips.length = 0; this.rects[1].on = false;
    this.title.t = 0; tog(this.titleEl, 'on', false); this.wait = null; this.yumT = 0; this.yumEl.style.opacity = '0';
    this.sbT = -1; // (the scoreboard: at once)
    this.next = null; this.lateToast = null; this.edge.t = 0; this.edgeEl.style.opacity = this.edge.op = '0';
    this.eatEl.hidden = true; this.eatT = 0;
  }
  // Which way something is from where you look, as on the noise arrows: 0 is straight ahead, + to the right.
  angleTo(game, x, z) {
    const yaw = this.input.yaw, P = game.player.pos, dx = x - P.x, dz = z - P.z;
    return Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw));
  }
  _arcOf(who) { for (const A of this.arcs) if (A.t > 0 && A.who === who) return A; return null; }
  // Something is in the way of a spot half w wide and half h tall (the banner, the splat block): the nearest free height.
  _clear(x, y, w, h) {
    for (const r of this.rects) {
      if (!r.on || x + w < r.x0 || x - w > r.x1 || y + h < r.y0 || y - h > r.y1) continue;
      y = r === this.rects[0] || y > (r.y0 + r.y1) / 2 ? r.y1 + h + 2 : r.y0 - h - 2;
    }
    return y;
  }

  // Someone hit you: a wedge toward them, wider and stronger the more they did. Several hits by the same Titan are one.
  arc(who, amt, color, icon) {
    let A = this._arcOf(who);
    if (!A) {
      A = this.arcs.find((a) => a.t <= 0) || this.arcs.reduce((m, a) => (a.t < m.t ? a : m)); // (three at most: the oldest goes)
      A.who = who; A.amt = 0; A.top = 0; A.ang = null;
    }
    A.amt += amt; A.t = ARC_FOR + ARC_FADE;
    if (amt >= A.top) { // (looks like the heaviest food in it)
      A.top = amt;
      if (A.color !== color) { A.color = color; A.path.setAttribute('fill', color); A.badge.style.setProperty('--c', color); }
      if (A.icon !== icon) { A.icon = icon; if (icon) A.img.src = icon; else A.img.removeAttribute('src'); }
    }
  }
  // The edge of the screen lights up: 'hit', 'soap' or 'fire', two pulses a second at most.
  hurt(kind = 'hit', amt = 10) {
    const E = this.edge;
    if (this.clock - E.at < 0.5) return;
    E.at = this.clock; E.t = E.len; E.k = Math.min(1, 0.4 + amt / 60); E.pulses++;
    if (E.kind !== kind) { E.kind = kind; this.edgeEl.className = `fx-edge ${kind}`; }
  }
  // Your health bar: what you just lost stays pale for a moment, then catches up. Low: the edge breathes, and one hint.
  _lostBar(a, k) {
    const L = this.lost;
    if (k > L.v || !a.alive) { L.v = k; L.at = 0; } else if (k < L.k) L.at = this.clock + 0.35;
    L.k = k;
    if (L.at && this.clock >= L.at) { L.v = k; L.at = 0; }
    const v = `scaleX(${L.v.toFixed(3)})`;
    if (L.w !== v) { L.w = v; L.el.style.transform = v; }
  }
  // (0.97) Gone Rotten: mould creeping in at the edge of the screen, the nearer one of them is (k: 0 to 1).
  mould(k) {
    if (!this.mouldEl) { if (!k) return; const el = this.mouldEl = document.createElement('div'); el.className = 'fx-mould'; el.setAttribute('aria-hidden', 'true'); this.edgeEl.before(el); }
    this.mouldEl.style.opacity = (k * k * 0.95).toFixed(2);
  }
  low(on, hint = '') {
    tog(this.lowEl, 'on', on);
    if (on && !this.isLow && hint) { this.eatEl.textContent = hint; this.eatEl.hidden = false; this.eatT = 3.2; }
    if (!on && !this.eatEl.hidden) this.eatEl.hidden = true;
    this.isLow = on;
  }

  // ---- one block under the crosshair
  // A splat, or an assist (html); at most 3 at once, 2 on a phone on its side, 1 on one held upright (the buttons are there).
  chip(html, cls = '') {
    const el = document.createElement('div');
    el.className = `fx-chip ${cls}`; el.innerHTML = html;
    this.titleEl.after(el);
    this.chips.unshift({ el, t: CHIP_FOR });
    while (this.chips.length > (this.W <= 560 ? 1 : this.H <= 500 ? 2 : 3)) this.chips.pop().el.remove();
    this.wait = null; if (this.title.prio < 2) { this.title.t = 0; tog(this.titleEl, 'on', false); } // (a move's name makes way for a splat)
    this._block();
  }
  // The line over it. prio: which one wins when two come together (1: a move's name, which waits for its turn).
  call(text, color = '#ffd447', prio = 1, dur = 0.95) {
    const T = this.title;
    color = readable(color); // (a tomato's red is lost in its dark outline)
    if (T.t > 0 && T.prio > prio) { if (prio === 1) this.wait = { text, color, left: WAIT }; return; }
    if (prio === 1 && this.chips.length) { this.wait = { text, color, left: WAIT }; return; }
    T.t = dur; T.prio = prio;
    const el = this.titleEl;
    el.textContent = text; el.style.setProperty('--c', color);
    el.className = `fx-title${prio === 1 ? ' name' : ''}`; el.style.fontSize = '';
    const w = el.offsetWidth, most = this.H <= 500 && this.input.isTouch ? Math.max(200, this.W - 624) : this.W - 24; // (a phone on its side: clear of the Dash button)
    if (w > most) el.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(el).fontSize) * most / w)}px`;
    el.classList.add('on'); // (measured while it was off: it pops in again)
    this._block();
  }
  yum(n) {
    this.yumN = (this.yumT > 0 ? this.yumN : 0) + n; this.yumT = 1.2;
    this.yumEl.textContent = `Yum! +${this.yumN}`;
    this._block();
  }
  _block() { // where all that is now (measured when it changes)
    const r = this.rects[1], T = this.titleEl, on = this.title.t > 0;
    r.on = on || this.chips.length > 0 || this.yumT > 0;
    if (!r.on) return;
    const top = this.callEl.offsetTop;
    let w = on ? T.offsetWidth : 0;
    for (const c of this.chips) w = Math.max(w, c.el.offsetWidth);
    if (this.yumT > 0) w = Math.max(w, this.yumEl.offsetWidth);
    r.x0 = this.W / 2 - w / 2 - 6; r.x1 = this.W / 2 + w / 2 + 6;
    r.y0 = top - (on ? T.offsetHeight + 4 : 0) - 2; r.y1 = top + (this.chips.length || this.yumT > 0 ? this.yumEl.offsetTop + (this.yumT > 0 ? this.yumEl.offsetHeight : 0) : 0) + 2;
  }

  // ---- pointers
  // Something to point at: { pos, icon, color, label, pulse, ring (always on the ring), edge (only while it's out of
  // view), kind ('soap', 'danger'), dist (else how far pos is) }; null: gone.
  marker(id, m) {
    let k = this.marks.get(id);
    if (!m) { if (k) { k.el.remove(); this.marks.delete(id); } return; }
    if (!k) {
      const el = document.createElement('div');
      el.innerHTML = '<div class="tip-out"></div><div class="disc"><img alt=""></div><span class="txt"><b></b><i></i></span>';
      this.marksEl.append(el);
      k = { el, tip: el.firstChild, img: el.querySelector('img'), b: el.querySelector('b'), i: el.querySelector('i'), born: this.clock, shown: true };
      this.marks.set(id, k);
    }
    if (k.m !== m || k.sig !== m.icon + m.color + m.label) {
      k.m = m; k.sig = m.icon + m.color + m.label;
      k.el.className = `fx-mark ${m.kind || ''}${m.pulse ? ' pulse' : ''}`;
      k.el.style.setProperty('--c', m.color || '#ffd447');
      if (m.icon) k.img.src = m.icon; else k.img.removeAttribute('src');
      k.img.hidden = !m.icon;
      setTxt(k.i, m.label || ''); k.i.hidden = !m.label; k.born = this.clock;
    }
  }
  _marks(game, cam) {
    const P = game.player, W = this.W, H = this.H, B = this.rects[0];
    const rx = Math.min(W / 2 - 46, this.phone ? 160 : 235), ry = this.phone ? Math.min(H / 2 - 90, 150) : Math.min(H / 2 - 90, 178);
    let px = 1e9, py = 1e9;
    for (const k of this.marks.values()) {
      const m = k.m, dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = m.dist ?? Math.hypot(dx, m.pos.y - P.pos.y, dz);
      const ang = this.angleTo(game, m.pos.x, m.pos.z);
      // in view: over it; else on a ring round the crosshair, pointing the way
      let s = null, out = true, off = d < (m.near ?? 5);
      if (!m.ring && !off) {
        _e.copy(m.pos).y += m.up ?? 4; s = this._project(_e, cam);
        if (s && s.x > 40 && s.x < W - 40 && s.y > 66 && s.y < H - (this.input.isTouch ? 100 : 130)) { out = false; if (m.edge) off = true; }
      }
      if (!out && m.actor && this.plates.get(m.actor)?._c?.show) off = true; // (their name plate says it already)
      if (off === k.shown) { k.shown = !off; k.el.style.display = off ? 'none' : ''; }
      if (off) continue;
      let x = out ? W / 2 + Math.sin(ang) * rx : s.x, y = out ? H / 2 - Math.cos(ang) * ry : s.y;
      if (!out) { // (never over a name or the crosshair)
        const c = this._named(x, y + 6, 24, 24);
        if (c) y = c.y - 27 - (m.bare ? 22 : 38);
        if (Math.abs(x - W / 2) < 56 && y > H / 2 - 74 && y < H / 2 + 50) y = H / 2 - 74;
        const up = this._clear(x, y, 24, 26);
        if (up > y && Math.abs(x - W / 2) < 96) x = W / 2 + (x < W / 2 ? -96 : 96); // (the banner's there: beside it all)
        y = up;
      } else if (this.input.isTouch && y > H / 2) { // (clear of the buttons)
        if (W <= 560) { if (x > W / 2 + 10) y = Math.min(y, H / 2 + 62); } else if (x > W / 2 + 85) y = Math.min(y, H / 2 + 8);
      }
      if (out) y = Math.min(y, H - (this.input.isTouch ? 100 : 140)); // (1.3.2: clear of the food bar)
      if (out && !m.bare && y < H / 2) { // (above the name it would cover, if there's room)
        const c = this._named(x, y, 24, 36);
        if (c && c.y - 65 >= 66) y = c.y - 65;
      }
      if (out && B.on && x > B.x0 - 26 && x < B.x1 + 26 && y - 34 < B.y1 && y + 36 > B.y0) x = x < W / 2 ? B.x0 - 30 : B.x1 + 30; // (beside the banner)
      if (Math.abs(x - px) < 46 && Math.abs(y - py) < 46) x = px + (x < px ? -50 : 50); // (two the same way: side by side)
      px = x; py = y;
      const e = k.i.hidden ? 26 : 54; x = Math.max(e, Math.min(W - e, x));
      const tf = `translate(${Math.round(x - W / 2)}px, ${Math.round(y - H / 2)}px)`, deg = out ? ang.toFixed(2) : '3.14';
      if (k.tf !== tf) { k.tf = tf; k.el.style.transform = tf; }
      if (k.deg !== deg) { k.deg = deg; k.tip.style.transform = `rotate(${deg}rad)`; }
      if (!out !== !!k.over) { k.over = !out; k.tip.style.visibility = out ? '' : 'hidden'; }
      const txt = m.bare ? '' : `${Math.round(d)} m`;
      if (k.txt !== txt) { k.txt = txt; k.b.textContent = txt; }
      if (!k.i.hidden && this.clock - k.born > 4) k.i.hidden = true; // (its name: only at first)
    }
  }

  // How far up an arc at this angle has to go to leave the names near it free (0: it covers none).
  _over(ang) {
    const x = this.W / 2 + Math.sin(ang) * this.R, y = this.H / 2 - Math.cos(ang) * this.R;
    let top = y;
    for (const [a, el] of this.plates) {
      const c = el._c;
      if (!c?.show || Math.abs(c.x - x) > 52 + c.w / 2 || c.y < y - 20 || c.y - 54 > y + 20) continue;
      let t = c.y - 27 - 20;
      for (const f of this.floaters) if (f.life > 0 && f.target === a) t = Math.min(t, c.y - 78); // (and the number beside it)
      top = Math.min(top, t);
    }
    const B = this.rects[0], min = B.on && x + 50 > B.x0 && x - 50 < B.x1 ? B.y1 + 18 : 66; // (no room up there, a phone on its side: only a faint wedge, behind the name)
    this.squeezed = top < min;
    return this.squeezed ? 0 : Math.round(top - y);
  }

  // Every frame: all of the above as time goes by. Written only when something changed.
  _overlays(game, cam, dt) {
    this.clock += dt;
    const P = game.player, on = !!P && P.alive && game.state !== 'menu';
    // the arcs
    let up = 0;
    for (const A of this.arcs) {
      if (A.t <= 0) continue;
      A.t -= dt;
      if (A.t <= 0 || !on) { A.t = 0; A.who = null; A.el.style.display = 'none'; continue; }
      up++;
      if (A.who.alive || !A.ang) { A.x = A.who.pos.x; A.z = A.who.pos.z; } // (splatted since: where they stood)
      const ang = this.angleTo(game, A.x, A.z), a = ang.toFixed(2), d = this.wedges[A.amt >= 35 ? 2 : A.amt >= 15 ? 1 : 0];
      // behind you, with chips under the crosshair: further down, below them
      const r = this.rects[1], half = Math.abs(ang);
      let push = r.on && half > 1.75 ? Math.max(0, Math.round(Math.min(r.y1 + 18, this.H - 22) - this.H / 2 - this.R)) : 0;
      this.squeezed = false;
      if (half < 0.35) push = this._over(ang);
      const B = this.rects[0], bx = this.W / 2 + Math.sin(ang) * this.R;
      if (B.on && this.H / 2 - Math.cos(ang) * this.R + push - 16 < B.y1 && bx > B.x0 && bx < B.x1) this.squeezed = true; // (ahead of you: above the name it would cover)
      const op = (Math.min(1, A.t / ARC_FADE) * Math.min(1, 0.75 + A.amt / 100) * (this.squeezed ? 0.55 : 1)).toFixed(2);
      if (A.slim !== this.squeezed) { A.slim = this.squeezed; A.badge.style.visibility = A.slim ? 'hidden' : ''; }
      if (A.d !== d) { A.d = d; A.path.setAttribute('d', d); }
      if (A.a !== a || A.push !== push) {
        A.a = a; A.push = push;
        A.el.style.transform = `${push ? `translateY(${push}px) ` : ''}rotate(${a}rad)`;
        A.badge.style.transform = `rotate(${(-ang).toFixed(2)}rad)`;
      }
      A.ang = a;
      if (A.op !== op) { A.op = op; A.el.style.opacity = op; }
      if (A.el.style.display) A.el.style.display = '';
    }
    tog($('radar'), 'fx-dim', up > 0);
    // the edge
    const E = this.edge;
    if (E.t > 0) {
      E.t = on ? E.t - dt : 0;
      const op = (E.k * Math.max(0, E.t / E.len) ** 0.8).toFixed(2);
      if (E.op !== op) { E.op = op; this.edgeEl.style.opacity = op; }
    }
    if (this.eatT > 0 && (this.eatT -= dt) <= 0) this.eatEl.hidden = true;
    // the block under the crosshair
    let changed = false;
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const c = this.chips[i];
      c.t -= dt;
      if (c.t <= 0.18) tog(c.el, 'out', true);
      if (c.t <= 0) { c.el.remove(); this.chips.splice(i, 1); changed = true; }
    }
    const T = this.title;
    if (T.t > 0 && (T.t -= dt) <= 0) { tog(this.titleEl, 'on', false); T.prio = 0; changed = true; }
    if (this.yumT > 0) {
      this.yumT -= dt;
      const op = this.yumT <= 0 ? '0' : Math.min(1, this.yumT * 4).toFixed(2);
      if (this.yumOp !== op) { this.yumOp = op; this.yumEl.style.opacity = op; }
      if (this.yumT <= 0) changed = true;
    }
    if (changed) this._block();
    if (this.wait) {
      if (T.t <= 0 && !this.chips.length) { const w = this.wait; this.wait = null; this.call(w.text, w.color, 1); } else if ((this.wait.left -= dt) <= 0) this.wait = null;
    }
    if (on && this.marks.size) this._marks(game, cam);
  }

  // ---- the top lines: one banner at a time (up to two wait, each until the one before has had a moment), then the toast
  _queue(dt) {
    this.bannerAge += dt;
    this.bannerT -= dt;
    if (this.bannerT <= 0) { tog($('banner'), 'on', false); this.rects[0].on = false; }
    if (this.next?.length && (this.bannerT <= 0 || this.bannerAge >= BANNER_MIN)) this._show(this.next.shift());
    this.toastT -= dt;
    if (this.toastT <= 0) tog($('toast'), 'on', false);
    const L = this.lateToast;
    if (L && (this.bannerT <= 0 || (L.left -= dt) <= 0)) { this.lateToast = null; this._toast(L.msg); }
    const bar = $('teamBar').hidden;
    if (this.barOff !== bar) { this.barOff = bar; this.stale = true; tog(this.el, 'fx-teams', !bar); }
    if (this.stale && (this.bannerT > 0 || this.toastT > 0)) this._place();
    tog(this.el, 'fx-ban', this.bannerT > 0); // (1.3.4: a phone: what it would cover makes way)
  }
  toast(msg) {
    if (this.bannerT > 0) { this.lateToast = { msg, left: WAIT }; return; }
    this._toast(msg);
  }
  _toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('fx-cut'); tog(t, 'on', true); this.toastT = 1.4; this.stale = true; }
  // id: what it says (feel.event). The same one again, or one that can't wait, takes its place at once.
  banner(title, sub = '', dur = 2.4, id = '') {
    const n = { title, sub, dur, id };
    if (NOW.has(id)) this.next = null;
    else if (this.bannerT > 0 && (this.bannerAge < BANNER_MIN || this.next?.length) && (!id || id !== this.bannerId)) {
      const q = this.next ||= [];
      if (q.length > 1) { // (no room: the match's own events, the ones with an id, stay before any other)
        const k = q.findIndex((o) => !o.id);
        if (k < 0 && !id) return;
        q.splice(Math.max(0, k), 1);
      }
      q.push(n);
      return;
    }
    this._show(n);
  }
  _show({ title, sub, dur, id }) {
    const b = $('banner');
    b.innerHTML = `<strong>${title}</strong>${sub ? `<span>${sub}</span>` : ''}`;
    tog(b, 'on', true);
    this.bannerT = dur; this.bannerId = id; this.bannerAge = 0; this.stale = true;
  }
  // Where they go: below the teams' bar, and on a phone held upright below the scoreboard too. Then where the banner
  // is, for whatever has to keep clear of it. Measured on screen only (a match's first banner comes before the HUD
  // is shown), and again when any of it changes size. No room for both, as on a phone on its side: the toast goes.
  _place() {
    const T = $('teamBar'), S = $('scores'), b = $('banner'), t = $('toast'), r = this.rects[0];
    let v = T.hidden ? 0 : T.offsetTop + T.offsetHeight + 6;
    if (this.W <= 560 && !S.hidden && !this.input.isTouch) v = Math.max(v, Math.round(S.getBoundingClientRect().bottom) + 6);
    if (this.teamY !== v) { this.teamY = v; this.el.style.setProperty('--fx-team', `${v}px`); }
    this.stale = false; r.on = false;
    if (this.bannerT <= 0) return;
    if (!b.offsetHeight) { this.stale = true; return; }
    const A = b.firstChild, Z = b.lastChild;
    r.x0 = Math.min(A.offsetLeft, Z.offsetLeft) - 4; r.x1 = Math.max(A.offsetLeft + A.offsetWidth, Z.offsetLeft + Z.offsetWidth) + 4;
    r.y0 = b.offsetTop; r.y1 = r.y0 + Z.offsetTop + Z.offsetHeight + 4; r.on = true;
    if (this.toastT > 0 && t.offsetTop + t.offsetHeight > r.y0) { this.toastT = 0; t.classList.add('fx-cut'); tog(t, 'on', false); }
  }

  feed(html, mine) {
    const li = document.createElement('li');
    li.innerHTML = html.replace(/color:\s*(#[0-9a-f]{6})/gi, (_, c) => `color:${readable(c)}`); // (0.96: names you can read)
    if (mine) li.className = 'mine';
    this.feedEl.prepend(li);
    while (this.feedEl.children.length > 3) this.feedEl.lastChild.remove();
    setTimeout(() => li.classList.add('old'), 4500);
    setTimeout(() => li.remove(), 5200);
  }
  clearFeed() { this.feedEl.innerHTML = ''; }
}
