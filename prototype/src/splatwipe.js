// The highlight reels' cut from one play to the next (1.0): a splat of the last play's food hits the lens, spreads till
// it covers the picture, and runs down off it with the next play behind. And, on a splat, a few drops of juice on the
// lens that slide down and are gone. Flat paint, one colour and its lighter one, like the splats in the match.
const TAU = Math.PI * 2;
const grow = (k) => 0.55 * (1 - (1 - k) ** 3) + 0.45 * k * k, io = (k) => k * k * (3 - 2 * k), cl = (x) => Math.max(0, Math.min(1, x));

export class SplatWipe {
  constructor(canvas) { this.c = canvas; this.x = canvas.getContext('2d'); this.k = 0; this.drops = []; this.blank = true; this.at = [0.5, 0.5]; this.cols = ['#d8231b', '#ff4a2e']; this.seed(); }
  // Another shape: arms of different lengths with round ends, and loose drops beyond them; the edge it runs off with.
  seed() {
    const n = 11, a0 = Math.random() * TAU;
    this.arms = Array.from({ length: n }, (_, i) => ({ a: a0 + (i / n) * TAU + (Math.random() - 0.5) * 0.36, len: 1.08 + Math.random() * 0.42, r: 0.13 + Math.random() * 0.13 }));
    this.loose = Array.from({ length: 9 }, () => ({ a: Math.random() * TAU, d: 1.55 + Math.random() * 0.55, r: 0.03 + Math.random() * 0.06 }));
    this.runs = Array.from({ length: 14 }, () => 0.25 + Math.random() * 0.75);
  }
  // cols: its colour and the lighter one behind the edge; at: where it hits (0..1 of the picture)
  set(cols, at) { this.cols = cols; this.at = at; this.seed(); }
  splash(cols, n) {
    for (let i = 0; i < n; i++) { // (round the edge of the picture: never over what's happening, nor the word up top)
      let a = Math.random() * TAU; const d = 0.33 + Math.random() * 0.17;
      if (Math.sin(a) < -0.45) a = -a;
      this.drops.push({ x: 0.5 + Math.cos(a) * d * 0.95, y: 0.47 + Math.sin(a) * d * 0.8, r: 0.012 + Math.random() ** 2 * 0.04, t: -Math.random() * 0.07, v: 0.02 + Math.random() * 0.09, run: 0, col: cols[i % 2], life: 0.9 + Math.random() * 0.7 });
    }
  }
  clear() { this.drops.length = 0; this.k = 0; }
  // k: 0 nothing, 0..1 spreading, 1..2 running off.
  draw(dt) {
    const C = this.c, X = this.x, busy = this.k > 0 && this.k < 2;
    if (!busy && !this.drops.length) { if (!this.blank) { this.blank = true; X.clearRect(0, 0, C.width, C.height); } return; }
    const s = Math.min(1.5, window.devicePixelRatio || 1), W = Math.round(innerWidth * s), H = Math.round(innerHeight * s);
    if (C.width !== W || C.height !== H) { C.width = W; C.height = H; } else X.clearRect(0, 0, W, H);
    this.blank = false;
    const m = Math.min(W, H);
    for (const d of this.drops) {
      d.t += dt; if (d.t < 0) continue;
      const u = d.t / d.life, r = d.r * m * Math.min(1, 0.4 + d.t * 14) * (1 - io(cl((u - 0.65) / 0.35))); if (d.t > 0.12) d.run += d.v * dt * (1 - u * 0.6);
      if (r <= 0.3) continue;
      const x = d.x * W, y = (d.y + d.run) * H, y0 = d.y * H;
      X.fillStyle = d.col; X.beginPath(); X.arc(x, y, r, 0, TAU); X.fill();
      X.beginPath(); X.moveTo(x - r * 0.96, y); X.quadraticCurveTo(x - r * 0.35, (y + y0) / 2, x - r * 0.24, y0 - r * 0.4); X.lineTo(x + r * 0.24, y0 - r * 0.4); X.quadraticCurveTo(x + r * 0.35, (y + y0) / 2, x + r * 0.96, y); X.fill();
    }
    this.drops = this.drops.filter((d) => d.t < d.life);
    if (!busy) return;
    if (this.k < 1) { this._spread(W, H, cl(this.k * 1.18), this.cols[1], 1); this._spread(W, H, cl((this.k - 0.14) / 0.86), this.cols[0], 0.4); } else { this._run(W, H, this.k - 1, this.cols[1], 0); this._run(W, H, this.k - 1, this.cols[0], 0.09); }
  }
  _spread(W, H, k, col, arms) { // (arms: how far they reach: the inner one is nearly round)
    if (k <= 0) return;
    const X = this.x, cx = this.at[0] * W, cy = this.at[1] * H;
    const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)), R = far * 1.04 * grow(k); // (the round middle alone covers it at the end)
    X.fillStyle = col; X.beginPath(); X.arc(cx, cy, R, 0, TAU); X.fill();
    for (const a of this.arms) {
      const len = 1 + (a.len - 1) * arms, r = R * a.r * (arms < 1 ? 1.25 : 1), x = cx + Math.cos(a.a) * R * len, y = cy + Math.sin(a.a) * R * len, nx = -Math.sin(a.a), ny = Math.cos(a.a);
      X.beginPath(); X.arc(x, y, r, 0, TAU); X.fill();
      const bx = cx + Math.cos(a.a) * R * 0.94, by = cy + Math.sin(a.a) * R * 0.94, w = r * 1.7, q = r * 0.62, mx = cx + Math.cos(a.a) * R * (1 + (len - 1) * 0.42), my = cy + Math.sin(a.a) * R * (1 + (len - 1) * 0.42);
      X.beginPath(); X.moveTo(bx + nx * w, by + ny * w); X.quadraticCurveTo(mx + nx * q, my + ny * q, x + nx * r * 0.95, y + ny * r * 0.95); X.lineTo(x - nx * r * 0.95, y - ny * r * 0.95); X.quadraticCurveTo(mx - nx * q, my - ny * q, bx - nx * w, by - ny * w); X.fill();
    }
    for (const l of this.loose) { X.beginPath(); X.arc(cx + Math.cos(l.a) * R * l.d, cy + Math.sin(l.a) * R * l.d, R * l.r, 0, TAU); X.fill(); }
  }
  // Running down: its top edge in uneven, rounded runs.
  _run(W, H, k, col, late) {
    const X = this.x, n = this.runs.length, y = (i) => { const q = cl((k * (1.25 + late) - late) - this.runs[(i + n) % n] * 0.22); return -0.02 * H + 1.3 * H * q * q * (1.6 - 0.6 * q); }, w = W / (n - 3);
    X.fillStyle = col; X.beginPath(); X.moveTo(-w, H + 5); X.lineTo(-w, y(0));
    for (let i = 0; i < n - 1; i++) { const x0 = (i - 1) * w, x1 = x0 + w; X.bezierCurveTo(x0 + w * 0.5, y(i), x1 - w * 0.5, y(i + 1), x1, y(i + 1)); }
    X.lineTo(W + w * 2, H + 5); X.fill();
  }
}
