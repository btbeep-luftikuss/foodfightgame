// Surface State Grid (GDD section 12.2): a sparse 1 m grid of gameplay surface states
// (slick, sticky...) written by "stamps", plus pooled zone meshes that show them.
import * as THREE from 'three';
import { soapClip, inSoap } from './stains.js';

const CELL = 1;
const key = (level, ix, iz) => level * 16777216 + (ix + 2048) * 4096 + (iz + 2048);
const _f = new THREE.Vector3();
const levelOf = (y) => (y > -18 ? 0 : 1);

const ZONE_LOOKS = {
  ice: { color: '#d9f3ff', opacity: 0.82, roughness: 0.04, clearcoat: 1, emissive: '#0b2a3a' },
  soda: { color: '#5b2810', opacity: 0.78, roughness: 0.08, clearcoat: 1, emissive: '#000000' },
  melt: { color: '#ffc632', opacity: 0.9, roughness: 0.25, clearcoat: 0.6, emissive: '#3a2400' },
  crumbs: { color: '#c98b45', opacity: 0.85, roughness: 0.9, clearcoat: 0, emissive: '#000000' },
  juice: { color: '#6b2386', opacity: 0.84, roughness: 0.05, clearcoat: 1, emissive: '#1e0629' }, // the Juice Ball's puddle
};

export class Surface {
  constructor(scene) {
    this.cells = new Map();
    this.zones = [];
    this.pool = [];
    this.scene = scene;
    this.geo = new THREE.CircleGeometry(1, 40);
    this.geo.rotateX(-Math.PI / 2);
    this.sweepT = 0;
    this.layer = 0;
  }

  // (2.0) On a floor that moves (a small map's turning disc, its belt) a puddle moves with it: it's kept by its place on that
  // floor, a level of its own. That place for (x, y, z), or null on a floor that stands still.
  _rides(x, y, z) { const G = this.host?.world?.gim; return G?.frame && y > -1 && G.frame(x, y, z, _f) ? _f : null; }

  // state: 'slick' | 'ice' | 'sticky' ; opts: { slow, visual, owner }
  stamp(x, y, z, radius, state, duration, now, opts = {}) {
    const on = this._rides(x, y, z), level = on ? 2 : levelOf(y), wx = x, wz = z; if (on) { x = on.x; z = on.z; }
    const r2 = radius * radius;
    const x0 = Math.floor((x - radius) / CELL), x1 = Math.floor((x + radius) / CELL);
    const z0 = Math.floor((z - radius) / CELL), z1 = Math.floor((z + radius) / CELL);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const cx = (ix + 0.5) * CELL - x, cz = (iz + 0.5) * CELL - z;
        if (cx * cx + cz * cz > r2) continue;
        this.cells.set(key(level, ix, iz), { state, until: now + duration, slow: opts.slow || 0, owner: opts.owner || null, y, map: !!opts.map });
      }
    }
    if (opts.visual && ZONE_LOOKS[opts.visual]) { this._addZone(wx, y, wz, radius, opts.visual, now, duration); if (on) { const zn = this.zones[this.zones.length - 1]; zn.rides = true; zn.u = x; zn.v = z; } }
  }

  query(x, y, z, now) {
    const on = this._rides(x, y, z), k = on ? key(2, Math.floor(on.x / CELL), Math.floor(on.z / CELL)) : key(levelOf(y), Math.floor(x / CELL), Math.floor(z / CELL));
    const c = this.cells.get(k);
    if (!c) return null;
    if (c.until < now) { this.cells.delete(k); return null; }
    if (Math.abs(c.y - y) > 1.6) return null; // stamped on a different surface height
    if (!c.map && inSoap(x, z)) return null; // (0.86) the Soap Tide washed it off (a map's own spill stays)
    return c;
  }

  // Remove states in a radius (milk / fire melting ice, etc.). Returns count cleared.
  clear(x, y, z, radius, state) {
    let n = 0;
    const on = this._rides(x, y, z), level = on ? 2 : levelOf(y), wx = x, wz = z; if (on) { x = on.x; z = on.z; }
    for (let ix = Math.floor((x - radius) / CELL); ix <= Math.floor((x + radius) / CELL); ix++) {
      for (let iz = Math.floor((z - radius) / CELL); iz <= Math.floor((z + radius) / CELL); iz++) {
        const k = key(level, ix, iz), c = this.cells.get(k);
        if (c && (!state || c.state === state)) { this.cells.delete(k); n++; }
      }
    }
    for (const zn of this.zones) {
      if (zn.look === state && Math.hypot(zn.x - wx, zn.z - wz) < radius + zn.r * 0.5) zn.until = Math.min(zn.until, zn.now + 0.4);
    }
    return n;
  }

  _addZone(x, y, z, r, look, now, duration) {
    this.zones.push(this.puddle(x, y, z, r, look, now, duration));
  }
  // A puddle's mesh, from the pool, in its look (also the highlight reels', for a replayed one: 0.50).
  puddle(x, y, z, r, look, now, duration) {
    let mesh = this.pool.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(this.geo, soapClip(new THREE.MeshPhysicalMaterial({ transparent: true, depthWrite: false }), 'soap-puddle'));
      mesh.receiveShadow = true;
      mesh.renderOrder = 2;
    }
    this.scene.add(mesh);
    const L = ZONE_LOOKS[look];
    const m = mesh.material;
    m.color.set(L.color); m.roughness = L.roughness; m.clearcoat = L.clearcoat; m.emissive.set(L.emissive);
    m.opacity = L.opacity;
    mesh.visible = true;
    this.layer = (this.layer + 1) % 20;
    mesh.position.set(x, y + 0.03 + this.layer * 0.004, z);
    mesh.scale.setScalar(0.01);
    return { mesh, x, z, r, look, born: now, until: now + duration, now, baseOpacity: L.opacity };
  }
  // how big and clear it is at `now`: it spreads out, wobbles, fades away
  posePuddle(zn, now) {
    const age = now - zn.born, left = zn.until - now;
    const grow = Math.min(1, Math.max(0, age) / 0.18);
    const wobble = 1 + Math.sin(now * 3 + zn.x) * 0.01;
    zn.mesh.scale.setScalar(zn.r * (0.3 + 0.7 * (1 - Math.pow(1 - grow, 3))) * wobble);
    zn.mesh.material.opacity = zn.baseOpacity * Math.min(1, left / 1.2);
  }
  dropPuddle(zn) { zn.mesh.visible = false; zn.mesh.removeFromParent(); this.pool.push(zn.mesh); }

  update(dt, now) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const zn = this.zones[i];
      zn.now = now;
      if (zn.until - now <= 0) {
        this.dropPuddle(zn);
        this.zones.splice(i, 1);
        continue;
      }
      if (zn.rides && this.host?.world?.gim?.unframe) { this.host.world.gim.unframe(zn.u, zn.v, _f); zn.x = zn.mesh.position.x = _f.x; zn.z = zn.mesh.position.z = _f.z; }
      this.posePuddle(zn, now);
    }
    this.sweepT += dt;
    if (this.sweepT > 2) {
      this.sweepT = 0;
      for (const [k, c] of this.cells) if (c.until < now) this.cells.delete(k);
    }
  }

  reset() {
    this.cells.clear();
    for (const zn of this.zones) { zn.mesh.visible = false; zn.mesh.removeFromParent(); this.pool.push(zn.mesh); }
    this.zones.length = 0;
  }
}
