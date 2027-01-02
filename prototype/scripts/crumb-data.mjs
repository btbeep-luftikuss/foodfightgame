// Turns the plans of Last Crumb's maps (plans/last-crumb-maps/specs) into the small table the game reads (src/crumb/data.js).
//   node scripts/crumb-data.mjs
// Only shapes, colours, places and numbers: how things look and what the gimmick does is written by hand, one file a map.
import fs from 'node:fs';
const MAPS = { toast: '01', susan: '02', sushi: '03' }; // (the game's name for it: the plan's number)
const dir = new URL('../plans/last-crumb-maps/specs/', import.meta.url), out = new URL('../src/crumb/data.js', import.meta.url);
const r = (v) => Math.round(v * 1000) / 1000;
const shape = (o, y, h) => [o.id, o.shape === 'cyl' ? 1 : 0, r(o.x), r(o.z), r(o.shape === 'cyl' ? o.r : o.w), o.shape === 'cyl' ? 0 : r(o.d), r(y), r(h), o.color];
// The soap's ring: [when, how big], in s and m. It waits 11 s, closes over 26 s to 4.5 m, stands 5 s, and shuts in 9 s. A map's
// own stop on the way is taken from those 5 s, so a round is never longer.
const ring = ({ start, stops }) => {
  const L = [[0, start], [11, start]]; if (stops?.length > 1) { const v = (start - 4.5) / 26, S = stops[0], at = r(11 + (start - S.r) / v); L.push([at, S.r], [at + S.seconds, S.r], [r(at + S.seconds + (S.r - 4.5) / v), 4.5], [42, 4.5]); } else L.push([37, 4.5], [42, 4.5]);
  return [...L, [51, 0]];
};
const D = {};
for (const [id, n] of Object.entries(MAPS)) {
  const s = JSON.parse(fs.readFileSync(new URL(`${n}.json`, dir)));
  D[id] = {
    name: s.name, line: s.tagline, back: s.backdrop,
    floors: s.floors.map((f) => shape(f, f.y, f.thick)),                                  // [id, round?, x, z, w or r, d, top, thick, colour]
    solids: s.solids.map((f) => [...shape(f, f.y, f.h), (f.minor ? 1 : 0) + (f.no_stand ? 2 : 0)]), // [.., foot, height, colour, flags]
    // (2.2: cress, curtains, leaves: solid. The curtains over a way through hang short, above your head.)
    cover: s.zones.filter((z) => z.soft || /soft/i.test(z.effect || '')).map((z) => (/^n(or|s)/.test(z.id) ? shape(z, 2.65, 0.95) : shape(z, z.y, z.h || 2))),
    four: s.spawns4, two: s.spawns2,                                                      // [x, z, y]
    food: s.food.map((f) => ({ at: [f.x, f.y, f.z], ...(f.tier !== 'common' ? { tier: f.tier } : {}), refill: f.refill, ...(f.only ? { only: f.only } : {}), ...(f.opens !== undefined ? { from: f.opens } : f.from_s !== undefined ? { from: f.from_s } : {}), ...(f.bots === false ? { bots: 0 } : {}), id: f.id })),
    weights: s.foodWeights, tools: s.utensils, soap: [s.soap.x, s.soap.z, s.soap.start], ring: ring(s.soap),
  };
}
const js = (v) => JSON.stringify(v).replace(/"([a-zA-Z_$][\w$]*)":/g, '$1:').replaceAll('"', "'");
let t = '// Made by scripts/crumb-data.mjs from the plans: change those, not this.\nexport const DATA = {\n';
for (const [id, d] of Object.entries(D)) {
  t += `  ${id}: {\n`;
  for (const [k, v] of Object.entries(d)) t += Array.isArray(v) && typeof v[0] === 'object' ? `    ${k}: [\n${v.map((x) => `      ${js(x)},`).join('\n')}\n    ],\n` : `    ${k}: ${js(v)},\n`;
  t += '  },\n';
}
fs.mkdirSync(new URL('.', out), { recursive: true });
fs.writeFileSync(out, `${t}};\n`);
console.log(`${out.pathname}: ${Math.round(t.length / 1024)} KB`);
