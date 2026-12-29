// The frame-rate governor (0.53): keeps the game at a steady frame rate on any device, slow ones included,
// by stepping down (and back up) a ladder of cheaper ways to draw, least visible first.
//
// Each step is a tier, on top of the graphics preset (TIERS below): a little less resolution first, then
// lite shading (see lite.js: Phong, then Lambert, instead of the physically based materials), fewer
// particles, no bloom, ray tracing or shadows, less resolution again, and last a shorter view. The
// governor watches the time between frames (about a second at a time, a frame over a second ignored: a
// shader compiling, the tab hidden) and moves:
//   - down when two windows in a row are below the tier's floor (DOWN: 40 fps for the first small cut in
//     resolution, then 24-26: comfortably above 18, so the slowest frames stay above 18 too, and the look
//     only changes when it has to); two steps at once when far below;
//   - up when five windows in a row have plenty of room (UP: enough that the tier above should still
//     be over its floor), unless the tier above failed lately (it waits 25 s, then 50, 100...);
//   - back up if a step down didn't make it faster (a device slow at its game logic, not its drawing:
//     a plainer picture wouldn't help), and no further down for a minute (then two, four...). It judges a
//     single step by the middle one of the three windows after the first (the first can hold a hitch: new
//     shaders), and doesn't step again meanwhile unless far below; a big step (far below) isn't judged.
// It remembers where it settled (per preset) for next time.

// cull: skip what would be drawn smaller than this many pixels across (lite.js)
export const TIERS = [
  { res: 1, lite: 0, fx: 1, view: 1, extras: true, shadows: true, cull: 1 },        // 0: the preset as it is
  { res: 0.85, lite: 0, fx: 1, view: 1, extras: true, shadows: true, cull: 1 },     // 1
  { res: 0.72, lite: 0, fx: 0.9, view: 1, extras: true, shadows: true, cull: 1 },   // 2: (0.98) the full look, half the pixels
  { res: 0.85, lite: 1, fx: 0.8, view: 1, extras: false, shadows: true, cull: 1.5 },  // 3: Phong, no bloom / ray tracing / sun shafts
  { res: 0.72, lite: 1, fx: 0.7, view: 1, extras: false, shadows: true, cull: 1.5 },  // 4
  { res: 0.72, lite: 2, fx: 0.6, view: 1, extras: false, shadows: false, cull: 2 }, // 5: Lambert, no shadow map
  { res: 0.6, lite: 2, fx: 0.5, view: 1, extras: false, shadows: false, cull: 2 },  // 6
  { res: 0.5, lite: 2, fx: 0.45, view: 0.85, extras: false, shadows: false, cull: 2.5 }, // 7
  { res: 0.42, lite: 2, fx: 0.4, view: 0.7, extras: false, shadows: false, cull: 3 }, // 8
  { res: 0.36, lite: 2, fx: 0.35, view: 0.6, extras: false, shadows: false, cull: 3 }, // 9
];
// (0.98) The first two cuts (a little less resolution, the same look) come at 54 and 50 fps, not 40 and 26: between the two, on a 60 Hz screen, some frames
// stay up twice as long as others, and that is what a stutter is. (On a slower screen, or one held at 30 to save the
// battery: in proportion to it, or it would step down for nothing: see floor and ceil.)
const DOWN = [54, 50, 28, 24, 24, 24, 24, 23, 22, 0];
const UP = [Infinity, 57, 57, 50, 34, 32, 36, 36, 34, 32]; // to go from tier t to t - 1

export class Governor {
  constructor({ start = 0, onChange = () => {} } = {}) {
    this.tier = Math.max(0, Math.min(TIERS.length - 1, start | 0));
    this.onChange = onChange;
    this.on = true;
    this.win = { t: 0, n: 0 };
    this.low = 0; this.high = 0;
    this.blockUntil = new Array(TIERS.length).fill(0); this.blockFor = new Array(TIERS.length).fill(25);
    this.clock = 0; this.fps = 60; this.lastMove = 0; this.history = [];
    this.hz = 60; this.hold = false; // (0.98: the screen's refresh rate, from the Pacer; hold: a new look is getting ready, judge nothing)
    this.check = null; this.noGainUntil = 0; this.noGainFor = 60; this.lowF = []; // (did the last step down help?)
  }
  get spec() { return TIERS[this.tier]; }
  floor(t) { return Math.min(DOWN[t], this.hz * 0.9); }
  ceil(t) { return Math.min(UP[t], this.hz * 0.96); }
  // A frame was drawn, `dt` seconds after the one before (the real time).
  frame(dt) {
    if (!(dt > 0)) return;
    this.clock += Math.min(dt, 1);
    if (dt > 1) return; // (a hitch: a shader compiling, the tab in the background)
    const w = this.win;
    w.t += dt; w.n++;
    if (w.t < 0.8 || w.n < 6) return;
    const fps = w.n / w.t;
    this.fps = fps;
    w.t = 0; w.n = 0;
    if (!this.on || this.hold) return;
    const t = this.tier, DN = this.floor(t);
    const far = fps < DOWN[t] * 0.6 && fps < DN;
    const c = this.check;
    if (c && ++c.n >= 2) { // a single step down: was it worth it?
      c.f.push(fps);
      if (c.f.length >= 3) {
        this.check = null;
        const mid = c.f.sort((a, b) => a - b)[1];
        if (mid < c.before * 1.04 && t > c.from) {
          this.noGainUntil = this.clock + this.noGainFor; this.noGainFor = Math.min(480, this.noGainFor * 2);
          this.low = this.high = 0; this.lowF.length = 0; this._move(c.from, mid); return;
        }
      }
    }
    if (fps < DN && !far && (this.clock < this.noGainUntil || this.check)) { this.low = 0; this.lowF.length = 0; return; } // (no help in stepping down / still judging the last step)
    if (fps < DN) { this.low++; this.high = 0; this.lowF.push(fps); } else if (t > 0 && fps > this.ceil(t)) { this.high++; this.low = 0; this.lowF.length = 0; } else { this.low = 0; this.high = 0; this.lowF.length = 0; }
    if (this.low >= 2 || (far && this.low >= 1)) {
      const by = far ? 2 : 1;
      if (t < TIERS.length - 1) {
        // the tier it's leaving failed: don't come back to it for a while (longer each time)
        this.blockUntil[t] = this.clock + this.blockFor[t]; this.blockFor[t] = Math.min(400, this.blockFor[t] * 2);
        this._move(Math.min(TIERS.length - 1, t + by), fps);
        const before = this.lowF.reduce((a, b) => a + b, 0) / this.lowF.length;
        this.check = by === 1 ? { from: t, before, n: 0, f: [] } : null;
      }
      this.low = 0; this.lowF.length = 0;
    } else if (this.high >= 5 && t > 0 && this.clock >= this.blockUntil[t - 1]) {
      this._move(t - 1, fps);
      this.high = 0;
    }
  }
  set(tier, quiet = false) { this.tier = Math.max(0, Math.min(TIERS.length - 1, tier | 0)); this.low = this.high = 0; this.lastMove = this.clock; if (!quiet) this.onChange(this.tier, TIERS[this.tier]); }
  _move(tier, fps) {
    this.history.push([Math.round(this.clock * 10) / 10, this.tier, tier, Math.round(fps * 10) / 10]);
    if (this.history.length > 40) this.history.shift();
    this.tier = tier; this.lastMove = this.clock;
    this.onChange(tier, TIERS[tier]);
  }
}

// (0.98) Even frames on fast screens. A 120 Hz screen shows a new picture every 8 ms; a device that manages 80 a second
// shows some for 8 ms and some for 17, and moving things judder. Every second refresh, always, looks smoother (and
// saves the battery, so the phone stays cool and fast). So: when a screen of 75 Hz or more doesn't get nearly a picture
// each refresh, the game goes at a half (a third, a quarter) of it, never below 55 a second, and tries the full rate again
// after 20 s, then 40, 80 ... Screens of 60 Hz are left alone: there the governor does it, by drawing less.
export class Pacer {
  constructor() { this.hz = 60; this.every = 1; this.t = []; this.last = 0; this.drawnAt = 0; this.w = { t: 0, n: 0, bad: 0, good: 0 }; this.free = true; this.tryAt = 0; this.wait = 20; this.less = 0; }
  // Each refresh: is it one to draw on? drawn: how many pictures have been drawn so far (the graphics card may skip some).
  // free (set by the page after each frame): the page and the graphics card had time to spare, so the wait for the next
  // refresh is the screen's own. Only such waits can say that the screen is a slow one: else it's the device, and the
  // answer to that is to draw less.
  due(now, drawn) {
    const dt = now - this.last; this.last = now;
    if (!(dt > 0) || dt > 250) { this.w.t = 0; this.w.from = drawn; this.drawnAt = now; return true; } // (the first, or back from the background)
    if ((this.free || dt < 1050 / this.hz) && this.t.push(dt) >= 90) { // the quicker gaps are the screen's own; the longer ones had a refresh missed
      const s = this.t.sort((a, b) => a - b), g = s[9]; let n = 0, sum = 0; for (const x of s) if (x > g * 0.8 && x < g * 1.25) { n++; sum += x; }
      const hz = Math.round((1000 * n) / sum); this.t = [];
      // (up at once; down only after a while)
      if (hz >= this.hz * 0.95) { this.hz = hz; this.less = 0; } else if (++this.less >= 4) { this.hz = hz; this.less = 0; }
    }
    const w = this.w; if (w.from === undefined) w.from = drawn;
    if ((w.t += dt) >= 1000) {
      const got = ((drawn - w.from) * 1000) / w.t, want = this.hz / this.every; w.t = 0; w.from = drawn;
      if (this.hz >= 75) {
        if (got < want * 0.9) { w.good = 0; if (++w.bad >= 2) { w.bad = 0; this._slower(now); } } else { w.bad = 0; w.good++; }
        if (this.every > 1 && w.good >= 5 && now > this.tryAt) { this.every--; this.trying = now; w.good = 0; }
        if (this.trying && now - this.trying > 8000) { this.trying = 0; this.wait = 20; } // (it holds)
      } else this.every = 1;
    }
    if (this.every > 1 && now - this.drawnAt < (this.every - 0.5) * (1000 / this.hz)) return false;
    this.drawnAt = now; return true;
  }
  _slower(now) {
    if (this.trying) { this.trying = 0; this.wait = Math.min(320, this.wait * 2); }
    if (this.hz / (this.every + 1) >= 55) { this.every++; this.tryAt = now + this.wait * 1000; }
  }
}
