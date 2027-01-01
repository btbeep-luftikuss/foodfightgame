// (1.6) The bugs' map of the counter: a grid of 1 m squares, how high each one is, and from every square the way to the
// cake, to the nearest edge, or to anyone they're after. Made once a map, when Save the Cake starts (a few milliseconds).
import { groundHeight, solidAt } from './core.js';

const CLIMB = 1.3;       // m: what they walk over
const OFF = -1e9;        // over the edge
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], LEN = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];
const _p = { x: 0, y: 0, z: 0 };

export class Field {
  constructor(world, cx, cz, hole = 3) {
    const R = world.regions[world.playerRegion];
    this.top = R.top;
    this.x0 = Math.floor(R.minX) - 4; this.z0 = Math.floor(R.minZ) - 4;
    this.nx = Math.ceil(R.maxX) + 5 - this.x0; this.nz = Math.ceil(R.maxZ) + 5 - this.z0;
    const n = this.n = this.nx * this.nz;
    this.h = new Float32Array(n).fill(NaN);      // NaN: something stands there; OFF: over the edge
    this.sky = new Float32Array(n).fill(-1);     // the top of whatever stands there (worked out when a flier asks)
    this.cost = new Float32Array(n).fill(1);     // (dearer right beside something tall: they give it room)
    this.d = new Float32Array(n); this.q = new Int32Array(n * 2); this.inq = new Uint8Array(n);
    this.cx = cx; this.cz = cz; this.hole = hole;
    this._flood();
    this.toCake = new Int32Array(n); this.dCake = new Float32Array(n);
    const ring = [];
    for (let k = 0; k < 28; k++) { const c = this.cell(cx + Math.cos(k / 28 * 6.283) * (hole + 0.8), cz + Math.sin(k / 28 * 6.283) * (hole + 0.8)); if (this.ok(c) && !ring.includes(c)) ring.push(c); }
    this._solve(ring, this.toCake); this.dCake.set(this.d);
    const rim = this.rim = [];
    for (let c = 0; c < n; c++) if (this.ok(c) && this.dCake[c] < 1e8) for (let k = 0; k < 4; k++) if (this.h[this._nb(c, k)] === OFF) { rim.push(c); break; }
    this.toEdge = new Int32Array(n); this.dEdge = new Float32Array(n);
    this._solve(rim, this.toEdge); this.dEdge.set(this.d);
    this.doors = this._doors();
    this.flows = new Map();
  }
  cell(x, z) { const i = Math.floor(x - this.x0), k = Math.floor(z - this.z0); return i < 0 || k < 0 || i >= this.nx || k >= this.nz ? -1 : i + k * this.nx; }
  x(c) { return this.x0 + (c % this.nx) + 0.5; }
  z(c) { return this.z0 + ((c / this.nx) | 0) + 0.5; }
  ok(c) { return c >= 0 && this.h[c] > OFF; } // (NaN fails too)
  off(c) { return c < 0 || this.h[c] === OFF; }
  _nb(c, k) { const i = c % this.nx + DX[k], j = ((c / this.nx) | 0) + DZ[k]; return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : i + j * this.nx; }

  // How high it is wherever they can walk to from the cake.
  _flood() {
    const H = this.h, Q = this.q, seen = this.inq; let a = 0, b = 0;
    const s = this.cell(this.cx, this.cz); // (from under the cake: it isn't solid yet)
    H[s] = groundHeight(this.cx, this.cz, this.top + 2, 0, 0.1); seen[s] = 1; Q[b++] = s;
    while (a < b) {
      const c = Q[a++], h = H[c];
      for (let k = 0; k < 4; k++) {
        const n = this._nb(c, k); if (n < 0 || seen[n]) continue;
        const x = this.x(n), z = this.z(n), g = groundHeight(x, z, h, CLIMB, 0.1);
        if (g < this.top - 3) { seen[n] = 1; H[n] = OFF; continue; }
        if (g < h - CLIMB) continue; // (a drop: maybe there's another way in)
        _p.x = x; _p.y = g + CLIMB + 0.1; _p.z = z;
        if (solidAt(_p, 0.42)) { seen[n] = 1; for (let j = 0; j < 8; j++) { const m = this._nb(n, j); if (m >= 0) this.cost[m] = 1.7; } continue; }
        seen[n] = 1; H[n] = g; Q[b++] = n;
      }
    }
    seen.fill(0);
  }
  // From every square the next one on the shortest way to any of these; this.d: how far.
  _solve(from, next) {
    const D = this.d, Q = this.q, inq = this.inq, H = this.h, N = Q.length; let a = 0, b = 0;
    D.fill(1e9); next.fill(-1); inq.fill(0);
    for (const c of from) { D[c] = 0; next[c] = c; Q[b++] = c; inq[c] = 1; }
    while (a !== b) {
      const c = Q[a]; a = (a + 1) % N; inq[c] = 0;
      const d = D[c];
      for (let k = 0; k < 8; k++) {
        const n = this._nb(c, k); if (n < 0 || !(H[n] > OFF)) continue;
        if (Math.abs(H[n] - H[c]) > CLIMB) continue;
        if (k > 3 && (!(H[this._nb(c, DX[k] > 0 ? 0 : 1)] > OFF) || !(H[this._nb(c, DZ[k] > 0 ? 2 : 3)] > OFF))) continue; // (no cutting corners)
        const e = d + LEN[k] * this.cost[n] + Math.abs(H[n] - H[c]) * 0.5;
        if (e >= D[n] - 1e-4) continue;
        D[n] = e; next[n] = c;
        if (!inq[n]) { inq[n] = 1; Q[b] = n; b = (b + 1) % N; }
      }
    }
    return next;
  }
  // Where they come over the edge: a dozen places all round the cake, about 10 m apart, none too far off.
  _doors() {
    const out = [], D = this.dCake, far = Math.max(44, Math.min(...this.rim.map((c) => D[c])) + 18);
    const pool = this.rim.filter((c) => D[c] < far);
    const add = (c) => {
      let nx = 0, nz = 0; for (let k = 0; k < 4; k++) if (this.h[this._nb(c, k)] === OFF) { nx += DX[k]; nz += DZ[k]; }
      const l = Math.hypot(nx, nz) || 1;
      out.push({ c, x: this.x(c), z: this.z(c), y: this.h[c], nx: nx / l, nz: nz / l, d: D[c], a: Math.atan2(this.z(c) - this.cz, this.x(c) - this.cx) });
    };
    let c = pool[0]; for (const k of pool) if (D[k] < D[c]) c = k;
    while (c != null && out.length < 12) {
      add(c); c = null; let bd = 9;
      for (const k of pool) { let m = 1e9; for (const o of out) m = Math.min(m, Math.hypot(o.x - this.x(k), o.z - this.z(k))); const s = m - D[k] * 0.12; if (m > 8 && s > bd - 9) { if (c === null || s > bd) { bd = s; c = k; } } }
    }
    return out.sort((p, q) => p.a - q.a);
  }
  // The way to a spot that moves about (a Titan): worked out again every so often. key: whose it is.
  flow(key, x, z, now) {
    let f = this.flows.get(key);
    if (!f) this.flows.set(key, f = { next: new Int32Array(this.n), at: -9, c: -1 });
    const c = this.near(x, z);
    if (c >= 0 && c !== f.c && now - f.at > 0.45 && this.solvedAt !== now) { this.solvedAt = now; this._solve([c], f.next); f.at = now; f.c = c; } // (one a step)
    return f.c >= 0 ? f.next : null;
  }
  // The nearest square they can stand on.
  near(x, z, r = 5) {
    const c = this.cell(x, z); if (this.ok(c)) return c;
    let best = -1, bd = 1e9; const i = Math.floor(x - this.x0), k = Math.floor(z - this.z0);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const X = i + dx, Z = k + dz; if (X < 0 || Z < 0 || X >= this.nx || Z >= this.nz) continue;
      const n = X + Z * this.nx, d = dx * dx + dz * dz; if (d < bd && this.h[n] > OFF) { bd = d; best = n; }
    }
    return best;
  }
  // The spot a few squares on along a way, to steer at (smoother than the next square).
  ahead(next, x, z, steps, out) {
    let c = this.cell(x, z); if (!this.ok(c) || next[c] < 0) c = this.near(x, z);
    if (c < 0) return false;
    for (let k = 0; k < steps; k++) { const n = next[c]; if (n < 0 || n === c) break; c = n; }
    out.x = this.x(c); out.z = this.z(c); return true;
  }
  // A clear straight walk?
  clear(x0, z0, x1, z1) {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(l / 0.7); let h = NaN;
    for (let i = 0; i <= n; i++) {
      const c = this.cell(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n); if (!this.ok(c) || this.cost[c] > 1.5) return false;
      if (h === h && Math.abs(this.h[c] - h) > CLIMB) return false; h = this.h[c];
    }
    return true;
  }
  // How high a flier has to stay here.
  roof(x, z) {
    const c = this.cell(x, z); if (c < 0) return this.top;
    let s = this.sky[c]; if (s < 0) { s = groundHeight(this.x(c), this.z(c), 60, 0, 0.9); this.sky[c] = s = Math.max(this.top, Math.min(s, this.top + 14)); }
    return s;
  }
  // A free spot between two distances from the cake (for a box, a slice to roll to).
  spot(r0, r1, rnd = Math.random) {
    for (let k = 0; k < 40; k++) { const a = rnd() * 6.283, r = r0 + rnd() * (r1 - r0), c = this.cell(this.cx + Math.cos(a) * r, this.cz + Math.sin(a) * r); if (this.ok(c) && this.cost[c] < 1.5 && this.dCake[c] < 60 && this.dEdge[c] > 3) return { x: this.x(c), y: this.h[c], z: this.z(c) }; }
    return { x: this.cx + this.hole + 2, y: this.top, z: this.cz };
  }
}
