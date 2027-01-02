// (2.1) The Alt button of the touch controls. A tap does the alt, as ever. Held (or dragged off), it shows three buttons
// curving round it: drop the food in hand, drop the utensil in hand, sniff. Drag the finger onto one and let go: that one. Let go
// anywhere else: the alt. The finger on it never turns the view.
import { FOODS } from './foods.js';
import { UTENSIL_BY_ID, utensilIcon } from './utensils.js';

const HOLD = 240, DRAG = 16; // ms held, or px moved, until it opens
const FAR = 86, SIZE = 60, STEP = 44; // px from the button's middle to each of the three, how big they are; degrees between them
const rad = (d) => d * Math.PI / 180;
const NOSE = `data:image/svg+xml;charset=utf-8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' fill='none' stroke='#2b1633' stroke-width='7' stroke-linecap='round' stroke-linejoin='round'><path fill='#ffd8b0' d='M46 12c2 22-20 34-22 50-1 10 8 15 16 12 4 9 18 9 22 0 8 3 15-3 14-11-2-14-12-26-13-51'/><path d='M10 84c6-7 12-7 18 0s12 7 18 0M58 92c6-7 12-7 18 0s10 5 14 1' stroke='#159aa8' stroke-width='6'/></svg>")}`;

export class AltMenu {
  // ok: may it be used just now?
  constructor(game, button, el, ok) {
    this.g = game; this.b = button; this.el = el; this.ok = ok; this.id = null; this.open = false; this.sel = null; this.timer = 0;
    el.innerHTML = `<svg class="am-band" width="260" height="260" viewBox="-130 -130 260 260"><path fill="none" stroke-linecap="round"/></svg><p class="am-say"></p>${[['food', 'Drop food'], ['ut', 'Drop utensil'], ['sniff', 'Sniff']].map(([id, name]) => `<div class="am-op" data-op="${id}"><img alt=""><span>${name}</span></div>`).join('')}`;
    this.band = el.querySelector('path'); this.say = el.querySelector('.am-say'); this.ops = [...el.querySelectorAll('.am-op')];
    const mine = (e) => [...e.changedTouches].find((t) => t.identifier === this.id);
    button.addEventListener('touchstart', (e) => {
      if (e.cancelable) e.preventDefault();
      if (this.id !== null && [...e.touches].some((t) => t.identifier === this.id)) return;
      const t = e.changedTouches[0]; this.close(); this.id = t.identifier; this.x = t.clientX; this.y = t.clientY;
      this.timer = setTimeout(() => this._show(), HOLD);
    }, { passive: false });
    button.addEventListener('touchmove', (e) => {
      if (e.cancelable) e.preventDefault();
      const t = mine(e); if (!t) return;
      if (!this.open && Math.hypot(t.clientX - this.x, t.clientY - this.y) > DRAG) this._show();
      if (this.open) this._over(t.clientX, t.clientY);
    }, { passive: false });
    button.addEventListener('touchend', (e) => {
      if (e.cancelable) e.preventDefault();
      const t = mine(e); if (!t) return;
      if (this.open) this._over(t.clientX, t.clientY);
      const op = this.sel; this.close(); if (!this.ok()) return;
      if (op) this._do(op); else game.input.pressed.alt = true;
    });
    button.addEventListener('touchcancel', (e) => { if (mine(e)) this.close(); });
  }
  close() { clearTimeout(this.timer); clearInterval(this.every); this.id = null; this.sel = null; this.open = false; this.el.hidden = true; this.b.classList.remove('held'); }
  // What each of them would do right now: [its picture, in words, can it?]
  _what(op) {
    const g = this.g, P = g.player, s = P?.selected();
    if (op === 'food') return s && FOODS[s.id] ? [g.hud.icons[s.id], s.inf || g.endless ? `${FOODS[s.id].name} never runs out` : `Drop ${FOODS[s.id].name}${s.count > 1 ? ` ×${s.count}` : ''}`, !s.inf && !g.endless] : ['', 'No food in your hand', false];
    if (op === 'ut') return P?.utensil ? [utensilIcon(P.utensil), `Drop ${UTENSIL_BY_ID[P.utensil].name}`, true] : ['', 'No utensil in your hand', false];
    const left = Math.ceil((g.sniffReadyAt || 0) - g.time); return [NOSE, left > 0 ? `Sniff ready in ${left} s` : 'Sniff: find noisy Titans', left <= 0];
  }
  // Round the button, wherever the screen's layout has it: the last one (sniff) about straight above it, the others on
  // round to its left; on a low screen turned a little further, so that nothing is cut off.
  _lay() {
    const r = this.b.getBoundingClientRect(), E = this.el.style; this.cx = r.left + r.width / 2; this.cy = r.top + r.height / 2; E.left = `${this.cx}px`; E.top = `${this.cy}px`;
    const room = innerWidth - this.cx, half = SIZE / 2 + 4; let a = room > 90 ? 76 : 86; // (degrees, 90: straight up)
    const q = document.getElementById('hud-menu')?.getBoundingClientRect(), free = (d) => !q?.width || Math.hypot(this.cx + Math.cos(rad(d)) * FAR - q.left - q.width / 2, this.cy - Math.sin(rad(d)) * FAR - q.top - q.height / 2) > half + q.width / 2; // (clear of the pause button)
    while (a < 140 && (this.cy - Math.sin(rad(a)) * FAR - half < 2 || Math.cos(rad(a)) * FAR + half > room || !free(a))) a += 2;
    this.at = this.ops.map((_, i) => a + (this.ops.length - 1 - i) * STEP);
    this.ops.forEach((o, i) => { o.style.left = `${Math.cos(rad(this.at[i])) * FAR}px`; o.style.top = `${-Math.sin(rad(this.at[i])) * FAR}px`; });
    const p = (d) => `${(Math.cos(rad(d)) * FAR).toFixed(1)} ${(-Math.sin(rad(d)) * FAR).toFixed(1)}`; this.band.setAttribute('d', `M${p(this.at[0])}A${FAR} ${FAR} 0 0 1 ${p(a)}`);
    // the words: above it on an upright screen, else to the left of its top
    const up = innerWidth < innerHeight, S = this.say.style; S.left = up ? `${Math.max(112 - this.cx, Math.min(innerWidth - 112 - this.cx, -20))}px` : `${Math.cos(rad(this.at[1])) * FAR - half - 8}px`; S.top = up ? `${-FAR - half - 18}px` : `${-Math.sin(rad(this.at[1])) * FAR - 12}px`; S.transform = up ? 'translate(-50%, -50%)' : 'translate(-100%, -50%)';
  }
  _show() {
    clearTimeout(this.timer); if (this.id === null || this.open || !this.ok()) return;
    this.open = true; this.sel = null; this.el.hidden = false; this.b.classList.add('held'); navigator.vibrate?.(8);
    this._lay(); this._draw(); this.every = setInterval(() => (this.ok() ? this._draw() : this.close()), 120);
  }
  _draw() {
    for (const o of this.ops) {
      const [src, , can] = this._what(o.dataset.op), img = o.firstElementChild;
      if (src) { if (img.getAttribute('src') !== src) img.src = src; } else img.removeAttribute('src');
      o.classList.toggle('off', !can); o.classList.toggle('sel', o.dataset.op === this.sel);
    }
    const txt = this.sel ? this._what(this.sel)[1] : `Let go: ${this.b.textContent.replace(/ \d+$/, '')}`;
    if (this.say.textContent !== txt) this.say.textContent = txt;
  }
  _over(x, y) {
    const dx = x - this.cx, dy = this.cy - y, l = Math.hypot(dx, dy), a = (Math.atan2(dy, dx) * 180 / Math.PI + 450) % 360 - 90; // (out towards it is enough: the finger hides it)
    const i = l > FAR - SIZE * 0.68 && l < FAR + SIZE * 1.1 ? this.at.findIndex((d) => Math.abs(d - a) <= STEP / 2) : -1, is = this.ops[i]?.dataset.op || null;
    if (is === this.sel) return; this.sel = is; if (is) navigator.vibrate?.(8); this._draw();
  }
  _do(op) {
    const [, say, can] = this._what(op), P = this.g.input.pressed;
    if (!can) { this.g.hud.toast(say); return; }
    if (op === 'food') P.dropFood = true; else if (op === 'ut') P.dropUt = true; else P.sniff = true;
  }
}
