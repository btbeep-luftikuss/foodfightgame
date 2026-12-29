// Which stains to draw (0.98). All of them are one shape and were drawn whole every frame, whatever way you looked:
// half a minute into a match that is 60,000 triangles or more, as much as everything else in the picture together,
// and it stays so to the end. So each stain's place in the list and a ball round it are kept here, and an index names the
// corners of those that can be in view, made again when the view has moved on or a new stain lands. Corners a stain's
// triangles share are named once each, so the graphics card works them out once. The picture is the same to the pixel:
// same triangles, same order.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _s = new THREE.Sphere();
const MOVE = 1.5, TURN = Math.cos(0.12 / 2), WIDE = 0.2; // made again after 1.5 m or 7 degrees; room for 11 at the edges

export class StainView {
  constructor(geo, cap) {
    this.geo = geo;
    this.list = [];                 // in the order they stand in the buffers: { s, e, x, y, z, r, cut }
    this.wait = [];                 // cut out, but not on their way to the graphics card yet (Stains.update sends them)
    this.same = new Uint32Array(cap); // for each corner: the first one of its stain that is just like it
    this.index = new THREE.BufferAttribute(new Uint32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setIndex(this.index); geo.setDrawRange(0, 0);
    this.pos = new THREE.Vector3(1e9, 0, 0); this.turn = new THREE.Quaternion(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.lens = [0, 0, 0]; this.dirty = true; this.shown = 0; this.made = 0;
    this.table = new Int32Array(4096);
  }
  clear() { this.list.length = 0; this.wait.length = 0; this.dirty = true; }

  // A stain was written to corners s .. s + n: kept back until its corners are sent (send), or it would be drawn from
  // what stood there before.
  put(s, n) { this.wait.push(s, n); }
  send() { for (let i = 0; i < this.wait.length; i += 2) this._add(this.wait[i], this.wait[i + 1]); this.wait.length = 0; }
  _add(s, n) {
    const A = this.geo.attributes, P = A.position.array, N = A.normal.array, U = A.uv.array, F = A.sfade.array, e = s + n, same = this.same;
    // whatever stood there is painted over: gone, or (its end sticking out) cut short
    const L = this.list; let i = 0; while (i < L.length && L[i].e <= s) i++;
    let j = i; while (j < L.length && L[j].e <= e) j++;
    if (j < L.length && L[j].s < e) { L[j].s = e; L[j].cut = true; } // (its corners may have been shared with ones that are gone)
    let size = 256; while (size < n * 2) size *= 2;
    if (this.table.length < size) this.table = new Int32Array(size);
    const T = this.table, mask = size - 1; T.fill(-1, 0, size);
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let c = s; c < e; c++) {
      const p = c * 3, u = c * 2, x = P[p], y = P[p + 1], z = P[p + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
      let h = (Math.imul((x * 512) | 0, 73856093) ^ Math.imul((y * 512) | 0, 19349663) ^ Math.imul((z * 512) | 0, 83492791)) & mask;
      for (;;) {
        const o = T[h]; if (o < 0) { T[h] = c; same[c] = c; break; }
        const a = o * 3, b = o * 2;
        if (P[a] === x && P[a + 1] === y && P[a + 2] === z && N[a] === N[p] && N[a + 1] === N[p + 1] && N[a + 2] === N[p + 2] && U[b] === U[u] && U[b + 1] === U[u + 1] && F[o] === F[c]) { same[c] = o; break; }
        h = (h + 1) & mask;
      }
    }
    L.splice(i, j - i, { s, e, x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 0.05, cut: false });
    this.dirty = true;
  }

  // Before a draw through `cam`: the index of those it can see.
  see(cam) {
    const flat = !cam.isPerspectiveCamera, p = cam.projectionMatrix.elements, was = this.lens; // (how wide it sees: a little change, as in a dash, fits in the room at the edges)
    const same = p[0] > was[0] * 0.97 && p[0] < was[0] * 1.3 && p[5] > was[1] * 0.97 && p[5] < was[1] * 1.3 && p[10] === was[2];
    this.p.setFromMatrixPosition(cam.matrixWorld); this.q.setFromRotationMatrix(cam.matrixWorld);
    if (!this.dirty && !flat && same && this.pos.distanceToSquared(this.p) < MOVE * MOVE && Math.abs(this.q.dot(this.turn)) > TURN) return;
    this.dirty = flat; was[0] = p[0]; was[1] = p[5]; was[2] = p[10]; this.pos.copy(this.p); this.turn.copy(this.q); this.made++;
    if (!flat) {
      _m.copy(cam.projectionMatrix); const e = _m.elements;
      e[0] = 1 / Math.tan(Math.min(1.5, Math.atan(1 / e[0]) + WIDE)); e[5] = 1 / Math.tan(Math.min(1.5, Math.atan(1 / e[5]) + WIDE));
      _f.setFromProjectionMatrix(_m.multiply(cam.matrixWorldInverse));
    }
    const I = this.index.array, first = this.same; let n = 0;
    for (const o of this.list) {
      if (!flat) { _s.center.set(o.x, o.y, o.z); _s.radius = o.r + MOVE; if (!_f.intersectsSphere(_s)) continue; }
      if (o.cut) for (let c = o.s; c < o.e; c++) I[n++] = c;
      else for (let c = o.s; c < o.e; c++) I[n++] = first[c];
    }
    this.shown = n;
    this.index.clearUpdateRanges(); if (n) { this.index.addUpdateRange(0, n); this.index.needsUpdate = true; }
    this.geo.setDrawRange(0, n);
  }
}
