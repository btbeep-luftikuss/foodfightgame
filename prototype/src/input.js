// Player input: keyboard + mouse (pointer lock with a drag-free fallback) and touch controls.
import { clamp, forwardOf, rightOf } from './core.js';
import * as THREE from 'three';

const _f = new THREE.Vector3(), _r = new THREE.Vector3();

// Controls: 'mobile' (touch sticks and buttons), 'pc' (keyboard and mouse), or 'auto' (by the device).
// Picked in Settings and remembered; a change reloads the page.
// (1.3.7) A laptop with a touch screen has its mouse first: it's a computer (it started with the phone's controls).
const laptop = () => matchMedia('(pointer: fine)').matches && matchMedia('(hover: hover)').matches && /Windows|CrOS|X11/.test(navigator.userAgent) && !/Android|Mobile/.test(navigator.userAgent);
export const controlsDetected = () => (matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && !laptop()) ? 'mobile' : 'pc');
export function controlsPref() {
  try { const v = localStorage.getItem('tt-controls'); if (v === 'mobile' || v === 'pc') return v; } catch { /* storage blocked */ }
  return 'auto';
}
export const touchControls = () => (controlsPref() === 'auto' ? controlsDetected() : controlsPref()) === 'mobile';

// (1.2) A finger that aims (the look side, the throw stick, or one that slid off Jump or Dash).
//  - A slow finger turns the view less than a quick one: small corrections are easy, and so is turning round.
//  - What it asks for is eased in over a couple of frames, as screens report touches unevenly.
//  - Lifting it rolls the fingertip a few pixels: that's taken back, so letting go to throw doesn't move the aim.
//  - (1.2.1) The throw stick, pushed well out to the left or right of where the thumb came down, keeps the view turning:
//    the further out, the quicker, coming in gently. The moment the thumb comes back it stops, and it aims as before.
//    (In 1.2 that only happened at the very side of the screen, all at once, and never to the left.)
const AIM = { px: 0.0058, slow: 0.7, fast: 1.3, ease: 52, lift: 55, still: 0.16, ring: 46, ramp: 56, turn: 3.5 }; // radians a pixel, its gain, per s, ms, px/ms; px, px, rad/s (the throw stick pushed out)
class AimFinger {
  constructor(input, slop = 0, spins = false) { this.input = input; this.slop = slop; this.spins = spins; this.id = null; this.out = 0; }
  start(t, e) { this.id = t.identifier; this.x0 = this.x = t.clientX; this.y0 = this.y = t.clientY; this.at = e.timeStamp; this.v = 0; this.on = false; this.past = []; this.ax = this.x; this.back = 0; this.out = 0; }
  // How far out the thumb is, -1 .. 1 (0: within the ring), and which part of its movement still aims.
  _push(dx) {
    let d = this.x - this.ax; const far = AIM.ring + AIM.ramp;
    if (Math.abs(d) > far) { this.ax = this.x - Math.sign(d) * far; d = this.x - this.ax; } // (past that, the middle comes along)
    if (this.out && dx * d < 0) { if ((this.back += Math.abs(dx)) > 5) { this.ax = this.x - Math.sign(d) * AIM.ring; d = this.x - this.ax; } } else if (dx) this.back = 0;
    const w = clamp((Math.abs(d) - AIM.ring) / AIM.ramp, 0, 1);
    this.out = Math.sign(d) * w;
    return 1 - w;
  }
  move(t, e) {
    let dx = t.clientX - this.x, dy = t.clientY - this.y;
    const l = Math.hypot(dx, dy), dt = Math.max(1, e.timeStamp - this.at);
    if (!this.on) {
      if (l < this.slop || !l) return;
      this.on = true; // (browsers hold back the first few pixels, then send them at once: no jump)
      const k = this.slop ? 0 : Math.min(1, 5 / l); dx *= k; dy *= k;
    }
    this.x = t.clientX; this.y = t.clientY; this.at = e.timeStamp;
    if (l > 90 && l / dt > 9) return; // (no finger is that quick: the screen mixed two up)
    this.v += (l / dt - this.v) * Math.min(1, dt / 40);
    const s = AIM.px * (AIM.slow + (AIM.fast - AIM.slow) * clamp((this.v - 0.06) / 0.9, 0, 1)) * this.input.zoomSens * this.input.speed, T = this.input.turn;
    dx *= s * (this.spins ? this._push(dx) : 1); dy *= s; T.x -= dx; T.y -= dy;
    this.past.push([e.timeStamp, dx, dy, l]);
    while (this.past.length > 40 || (this.past.length && e.timeStamp - this.past[0][0] > 200)) this.past.shift();
  }
  end(e) {
    if (this.id === null) return;
    this.id = null; this.out = 0;
    let x = 0, y = 0, roll = 0, before = 0;
    for (const [t, dx, dy, l] of this.past) if (e.timeStamp - t <= AIM.lift) { x += dx; y += dy; roll += l; } else before += l;
    const I = this.input, T = I.turn;
    if (roll < 10 && before / (200 - AIM.lift) < AIM.still) { I.yaw += T.x + x; I.pitch = clamp(I.pitch + T.y + y, -1.25, 1.1); T.x = T.y = 0; } // (at once: the throw goes now)
  }
  drop() { this.id = null; this.out = 0; }
}

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.yaw = 0; this.pitch = -0.12;
    this.sens = 0.0024;
    this.lmb = false; this.rmbPressed = false;
    this.pressed = { jump: false, dodge: false, alt: false, sniff: false, view: false, ladle: false, turret: false, dropFood: false, dropUt: false };
    this.slot = -1; this.cycle = 0; this.uslot = -1; this.ucycle = 0;
    this.locked = false;
    this.lockFails = 0; // failed lock attempts since the mouse was last locked
    this.wantLock = null; // set by main.js: is the game in a state where the mouse should be locked?
    this.blockClicks = null; // set by main.js: clicks on the game do nothing (spectating)
    this.enabled = false;
    this.touch = { active: false, moveId: null, moveOrigin: null, move: { x: 0, y: 0 }, fire: false };
    this.turn = { x: 0, y: 0 }; // (1.2) how far the fingers still want the view to turn
    this.lookF = new AimFinger(this); this.aimF = new AimFinger(this, 0, true); this.btnF = new AimFinger(this, 9); // the look side, the throw stick, a button
    this.isTouch = touchControls();
    document.documentElement.classList.toggle('touchui', this.isTouch); // the touch layout in the CSS hangs off this

    const card = () => ['pause', 'end', 'victory', 'loadout'].some((id) => document.getElementById(id)?.hidden === false);
    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (e.target?.closest?.('input, textarea, select')) return; // (0.68: typing in the chat, not playing)
      if ((e.code === 'Tab' || (e.code === 'Space' && e.target?.closest?.('button, a'))) && card()) return; // (1.9.2: a card is up: they're for its buttons)
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.pressed.jump = true;
      if (e.code === 'KeyC') this.pressed.dodge = true; // (0.86: V dashed too, as well as switching the view)
      if (e.code === 'KeyQ' || e.code === 'KeyF') this.pressed.alt = true;
      if (e.code === 'KeyB' || e.code === 'KeyE') this.pressed.sniff = true;
      if (e.code === 'KeyV') this.pressed.view = true;
      if (/^Digit[1-5]$/.test(e.code)) this.slot = Number(e.code.slice(5)) - 1;
      if (/^Digit[6-9]$/.test(e.code)) this.uslot = Number(e.code.slice(5)) - 6; // (0.71: 9: food only, no utensil)
      if (e.code === 'KeyR') this.ucycle = 1;
      if (e.code === 'KeyG') this.pressed.ladle = true;
      if (e.code === 'KeyT') this.pressed.turret = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.lmb = false; this.letGo(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.letGo(); });

    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled || this.isTouchEvent) return;
      if (this.blockClicks?.()) return; // spectating, or a card is open: the mouse stays free
      if (!this.locked) {
        // The first click only grabs the mouse. If locking keeps failing (some app views don't
        // allow it), clicks still throw, and every click tries to lock again.
        const firstTry = this.lockFails === 0;
        this.requestLock();
        if (firstTry) return;
      }
      if (e.button === 0) this.lmb = true;
      if (e.button === 2) this.pressed.alt = true;
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.lmb = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (!this.enabled || this.isTouchEvent) return;
      if (!this.locked && this.wantLock && !this.wantLock()) return; // (1.3.7) the mouse is on its way to a card's button: it turned your Titan meanwhile
      // Without pointer lock (some embedded views refuse it) the camera still follows mouse movement.
      this.look(e.movementX || 0, e.movementY || 0, this.sens * this.zoomSens * this.speed);
    });
    canvas.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.cycle = e.deltaY > 0 ? 1 : -1;
    }, { passive: false });
    document.addEventListener('pointerlockerror', () => { const f = this._legacyFail; this._legacyFail = null; f?.(); });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (this.locked) this.lockFails = 0;
      this.onLockChange?.(this.locked);
    });
    this.zoomSens = 1; this.speed = 1; // (1.2: speed: Settings)
  }

  // Lock the mouse to the game. Never gives up for good: a refused request (for example within
  // about a second of pressing Esc, which Chrome blocks) is retried once that second has passed
  // when `retry` is set, and the next click on the game tries again anyway.
  requestLock(retry = false) {
    if (this.locked) return;
    const fail = () => {
      this.lockFails++;
      if (retry) setTimeout(() => { if (!this.locked && this.enabled && (this.wantLock?.() ?? true)) this.requestLock(false); }, 1150);
    };
    try {
      if (!this.canvas.requestPointerLock) { fail(); return; }
      const r = this.canvas.requestPointerLock();
      if (r && typeof r.then === 'function') r.catch(fail);
      else this._legacyFail = fail; // browsers without the promise report through 'pointerlockerror'
    } catch { fail(); /* pointer lock unavailable: the fallback mouse look still works */ }
  }
  exitLock() { try { document.exitPointerLock?.(); } catch { /* ignore */ } }

  look(dx, dy, s) {
    this.yaw -= dx * s;
    this.pitch = clamp(this.pitch - dy * s, -1.25, 1.1);
  }

  // (1.2) Every frame: the turn the fingers asked for, and (1.2.1) the turning of a throw stick pushed out.
  frame(dt) {
    const T = this.turn, o = this.aimF.out;
    this.spin = (this.spin || 0) + (o - (this.spin || 0)) * (1 - Math.exp(-dt * (o ? 14 : 40)));
    if (o) T.x -= Math.sign(this.spin) * Math.pow(Math.abs(this.spin), 1.4) * AIM.turn * this.zoomSens * this.speed * dt;
    if (!T.x && !T.y) return;
    const k = 1 - Math.exp(-dt * AIM.ease), x = Math.abs(T.x) < 2e-4 ? T.x : T.x * k, y = Math.abs(T.y) < 2e-4 ? T.y : T.y * k;
    this.yaw += x; T.x -= x;
    this.pitch = clamp(this.pitch + y, -1.25, 1.1); T.y -= y;
    if (this.pitch === -1.25 || this.pitch === 1.1) T.y = 0;
  }
  // (1.3.7) What was pressed while the match stood still (paused, the highlights) isn't for the match: a Space or a Q
  // from back then went off all at once when it went on.
  forget() {
    const P = this.pressed;
    P.jump = P.dodge = P.alt = P.sniff = P.view = P.ladle = P.turret = P.dropFood = P.dropUt = false;
    this.slot = -1; this.cycle = 0; this.uslot = -1; this.ucycle = 0;
  }
  // No finger is down any more (another app came up, a card opened): browsers don't always say so.
  letGo() {
    this.lookF.drop(); this.aimF.drop(); this.btnF.drop(); this.onAimEnd?.(); this.onLetGo?.();
    if (this.touch.moveId !== null) { this.touch.moveId = null; this.touch.move.x = this.touch.move.y = 0; this.onStick?.('end'); }
  }
  // A finger whose lifting was never heard of (what it was on went away) isn't there any more.
  _lost(e) {
    const down = (id) => [...e.touches].some((t) => t.identifier === id);
    for (const F of [this.lookF, this.btnF]) if (F.id !== null && !down(F.id)) F.drop();
    if (this.aimF.id !== null && !down(this.aimF.id)) { this.aimF.drop(); this.onAimEnd?.(); }
    if (this.touch.moveId !== null && !down(this.touch.moveId)) { this.touch.moveId = null; this.touch.move.x = this.touch.move.y = 0; this.onStick?.('end'); }
  }

  // Is what the mouse says a finger's doing (browsers send mouse events after a tap)? (1.3.7) With mouse and keyboard only
  // for a second: one touch of a laptop's screen, and its mouse did nothing for the rest of the visit.
  get isTouchEvent() { return this.isTouch ? this.touchedAt > 0 : performance.now() - this.touchedAt < 1000; }
  // Touch: left half = floating joystick, right half = look; buttons are wired by the HUD.
  bindTouch(el) {
    this.touchedAt = -1e9;
    const onStart = (e) => {
      if (!this.enabled) return;
      this.touchedAt = performance.now();
      this._lost(e);
      // Taps on menus and overlay buttons (death screen, pause) must stay normal taps,
      // so they are neither steering nor cancelled.
      const ui = (t) => t.target.closest && t.target.closest('.overlay, .menu-panel, .sandbox, .victory, .rematch, .gift-open, select, a, button:not([data-touch-btn])');
      if ([...e.changedTouches].every(ui)) return;
      for (const t of e.changedTouches) {
        if (ui(t)) continue;
        const btn = t.target.closest?.('[data-touch-btn]');
        if (btn) { if (btn.classList.contains('tbtn') && btn.id !== 'tAlt' && this.btnF.id === null) this.btnF.start(t, e); continue; } // (1.2: slide on from Jump or Dash to aim; 2.1: not from the alt: that opens its menu)
        if (t.clientX < innerWidth * 0.45 && this.touch.moveId === null) {
          this.touch.moveId = t.identifier; this.touch.moveOrigin = { x: t.clientX, y: t.clientY };
          this.onStick?.('start', t.clientX, t.clientY);
        } else if (this.lookF.id === null) this.lookF.start(t, e);
      }
      if (e.cancelable) e.preventDefault();
    };
    const onMove = (e) => {
      let steering = false; // only swallow drags that move or aim the Titan; menus must still scroll
      for (const t of e.changedTouches) {
        if (t.identifier === this.touch.moveId || t.identifier === this.lookF.id || t.identifier === this.btnF.id) steering = true;
        if (t.identifier === this.touch.moveId) {
          const dx = t.clientX - this.touch.moveOrigin.x, dy = t.clientY - this.touch.moveOrigin.y;
          const l = Math.hypot(dx, dy), m = Math.min(l, 60) / 60;
          this.touch.move.x = l ? (dx / l) * m : 0; this.touch.move.y = l ? (dy / l) * m : 0;
          this.onStick?.('move', this.touch.moveOrigin.x + (l ? dx / l : 0) * Math.min(l, 60), this.touch.moveOrigin.y + (l ? dy / l : 0) * Math.min(l, 60));
        } else if (t.identifier === this.lookF.id) this.lookF.move(t, e);
        else if (t.identifier === this.btnF.id) this.btnF.move(t, e);
      }
      if (steering && e.cancelable) e.preventDefault();
    };
    const onEnd = (e) => {
      this.touchedAt = performance.now();
      for (const t of e.changedTouches) {
        if (t.identifier === this.touch.moveId) { this.touch.moveId = null; this.touch.move.x = this.touch.move.y = 0; this.onStick?.('end'); }
        if (t.identifier === this.lookF.id) this.lookF.end(e);
        if (t.identifier === this.btnF.id) this.btnF.end(e);
      }
    };
    el.addEventListener('touchstart', onStart, { passive: false });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
  }

  // Build this frame's intent. Movement is relative to the camera yaw.
  intent() {
    let fx = 0, sx = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) fx += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) fx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) sx += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) sx -= 1;
    let sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    if (this.touch.moveId !== null) {
      fx = -this.touch.move.y; sx = this.touch.move.x;
      sprint = Math.hypot(fx, sx) > 0.92;
    }
    forwardOf(this.yaw, _f); rightOf(this.yaw, _r);
    let mx = _f.x * fx + _r.x * sx, mz = _f.z * fx + _r.z * sx;
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    const it = {
      moveX: mx, moveZ: mz, sprint,
      jump: this.pressed.jump, dodge: this.pressed.dodge, alt: this.pressed.alt, sniff: this.pressed.sniff, view: this.pressed.view,
      primary: this.lmb || this.touch.fire, ladle: this.pressed.ladle, turret: this.pressed.turret, dropFood: this.pressed.dropFood, dropUt: this.pressed.dropUt, slot: this.slot, cycle: this.cycle, uslot: this.uslot, ucycle: this.ucycle,
    };
    this.forget();
    return it;
  }
}
