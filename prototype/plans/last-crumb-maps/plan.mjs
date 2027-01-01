// The labelled plan of a map, as SVG.
const X = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const R = (n) => Math.round(n * 100) / 100;
export function planSVG(M, W = 1000) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const half = (p) => (p.shape === 'cyl' ? [p.r, p.r] : [p.w / 2, p.d / 2]);
  for (const p of [...M.floors, ...M.solids, ...M.zones]) { const [a, b] = half(p); x0 = Math.min(x0, p.x - a); x1 = Math.max(x1, p.x + a); z0 = Math.min(z0, p.z - b); z1 = Math.max(z1, p.z + b); }
  x0 -= 3; x1 += 3; z0 -= 3; z1 += 6; const w = x1 - x0, h = z1 - z0, H = Math.round(W * h / w);
  const shp = (p, a) => (p.shape === 'cyl' ? `<circle cx="${R(p.x)}" cy="${R(p.z)}" r="${R(p.r)}" ${a}/>` : `<rect x="${R(p.x - p.w / 2)}" y="${R(p.z - p.d / 2)}" width="${R(p.w)}" height="${R(p.d)}" rx="0.5" ${a}/>`);
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${R(x0)} ${R(z0)} ${R(w)} ${R(h)}" width="${W}" height="${H}" role="img" aria-label="Plan of ${X(M.name)}, seen from above" font-family="system-ui,sans-serif">`, `<rect x="${R(x0)}" y="${R(z0)}" width="${R(w)}" height="${R(h)}" fill="#26323c"/>`];
  for (const f of [...M.floors].sort((a, b) => a.y - b.y)) o.push(shp(f, `fill="${f.color || '#e6d3b1'}" stroke="#14191d" stroke-width=".18" ${f.off_at_start ? 'opacity=".45" stroke-dasharray="1 .6"' : ''}`));
  for (const z of M.zones) o.push(shp(z, `fill="${z.color || '#58c7ff'}" fill-opacity=".5" stroke="${z.color || '#58c7ff'}" stroke-width=".3" stroke-dasharray=".9 .5"`));
  for (const s of [...M.solids].sort((a, b) => a.y + a.h - b.y - b.h)) o.push(shp(s, `fill="${s.color || '#b8794a'}" stroke="#14191d" stroke-width="${s.h >= 2 ? 0.4 : 0.15}" ${s.off_at_start ? 'opacity=".45" stroke-dasharray="1 .6"' : ''}`));
  o.push(`<circle cx="${M.soap.x}" cy="${M.soap.z}" r="4.5" fill="none" stroke="#fff" stroke-width=".25" stroke-dasharray="1.2 .8"/>`);
  for (const l of M.links) if (l.from_xyz && l.to_xyz) { const [a, b] = l.from_xyz, [c, d] = l.to_xyz; o.push(`<path d="M${a} ${b}Q${R((a + c) / 2 + (d - b) * 0.15)} ${R((b + d) / 2 - (c - a) * 0.15)} ${c} ${d}" fill="none" stroke="#ffe14d" stroke-width=".35" stroke-dasharray="1 .5"/><circle cx="${c}" cy="${d}" r=".5" fill="#ffe14d"/>`); }
  for (const [k, c] of [['short', '#ff4f6d'], ['mid', '#ffb300'], ['long', '#00c2a8']]) { const q = M.ranges[k]; if (q) o.push(`<line x1="${q.from[0]}" y1="${q.from[1]}" x2="${q.to[0]}" y2="${q.to[1]}" stroke="${c}" stroke-width=".4" opacity=".9"/><circle cx="${q.from[0]}" cy="${q.from[1]}" r=".45" fill="${c}"/><circle cx="${q.to[0]}" cy="${q.to[1]}" r=".45" fill="${c}"/>`); }
  const C = { common: '#ffffff', power: '#ff8f1f', heal: '#35d06a', utensil: '#b98cff' };
  for (const f of M.food) o.push(f.tier === 'heal' ? `<path d="M${f.x - 0.9} ${f.z}h1.8M${f.x} ${f.z - 0.9}v1.8" stroke="#0b5a2a" stroke-width="1.1"/><path d="M${f.x - 0.8} ${f.z}h1.6M${f.x} ${f.z - 0.8}v1.6" stroke="${C.heal}" stroke-width=".7"/>` : f.tier === 'utensil' ? `<path d="M${f.x} ${f.z - 1.1}l1.1 1.1l-1.1 1.1l-1.1 -1.1z" fill="${C.utensil}" stroke="#14191d" stroke-width=".22"/>` : `<circle cx="${f.x}" cy="${f.z}" r="${f.tier === 'power' ? 1 : 0.6}" fill="${C[f.tier]}" stroke="#14191d" stroke-width=".22"/>`);
  M.spawns4.forEach((s, i) => o.push(`<g><path d="M${s[0]} ${s[1] - 1.5}l1.5 2.6h-3z" fill="#ffd447" stroke="#14191d" stroke-width=".25"/><text x="${s[0]}" y="${s[1] + 0.85}" font-size="1.5" font-weight="800" text-anchor="middle" fill="#14191d">${i + 1}</text></g>`));
  M.spawns2.forEach((s, i) => o.push(`<g><circle cx="${s[0]}" cy="${s[1]}" r="1.15" fill="none" stroke="#ff5fa8" stroke-width=".35"/><text x="${s[0]}" y="${s[1] + 0.5}" font-size="1.3" font-weight="800" text-anchor="middle" fill="#ff5fa8" stroke="#14191d" stroke-width=".25" paint-order="stroke">${'AB'[i]}</text></g>`));
  const Q = M.spots || {}; for (const q of Q.run || []) o.push(`<polyline points="${q.path.map((a) => `${a[0]},${a[1]}`).join(' ')}" fill="none" stroke="#fff" stroke-width=".5" stroke-dasharray=".2 1.1" stroke-linecap="round" opacity=".8"/>`);
  for (const q of Q.jump || []) o.push(`<polyline points="${q.path.map((a) => `${a[0]},${a[1]}`).join(' ')}" fill="none" stroke="#ff8ad8" stroke-width=".35"/>` + q.path.map((a) => `<circle cx="${a[0]}" cy="${a[1]}" r=".4" fill="#ff8ad8"/>`).join(''));
  const tag = (a, t, c) => `<g><rect x="${a[0] - 1}" y="${a[1] - 1}" width="2" height="2" rx=".5" fill="${c}" stroke="#fff" stroke-width=".2"/><text x="${a[0]}" y="${a[1] + 0.55}" font-size="1.5" font-weight="800" text-anchor="middle" fill="#fff">${t}</text></g>`;
  for (const q of Q.hide || []) o.push(tag(q.at, 'H', '#5b3fa0')); for (const q of Q.snipe || []) o.push(tag(q.at, 'S', '#00806e'));
  const nums = [...M.solids, ...M.zones]; nums.forEach((s, i) => { if (s.minor) return; const fs = 1.35; o.push(`<g><circle cx="${s.x}" cy="${s.z}" r="1.05" fill="#14191d" opacity=".85"/><text x="${s.x}" y="${R(s.z + fs * 0.36)}" font-size="${fs}" font-weight="700" text-anchor="middle" fill="#fff">${i + 1}</text></g>`); });
  for (const c of M.callouts) o.push(`<text x="${c.x}" y="${c.z}" font-size="1.75" font-weight="800" text-anchor="middle" fill="#fff" stroke="#14191d" stroke-width=".55" stroke-linejoin="round" paint-order="stroke">${X(c.label)}</text>`);
  const by = z1 - 1.6; o.push(`<path d="M${x0 + 2} ${by}h10M${x0 + 2} ${by - 0.6}v1.2M${x0 + 12} ${by - 0.6}v1.2" stroke="#fff" stroke-width=".3"/><text x="${x0 + 13}" y="${by + 0.5}" font-size="1.6" fill="#fff">10 m</text></svg>`);
  return o.join('');
}
// the numbers on it
export const legend = (M) => [...M.solids, ...M.zones].map((s, i) => ({ n: i + 1, ...s })).filter((s) => !s.minor);
