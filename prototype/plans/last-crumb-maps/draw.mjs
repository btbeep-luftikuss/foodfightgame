// node draw.mjs specs/NN.json ... : pics/NN-plan.png (labelled, from above) and pics/NN-3d.jpg (from the side)
import { createRequire } from 'module'; import fs from 'fs'; import http from 'http'; import path from 'path'; import { planSVG } from './plan.mjs';
const { chromium } = createRequire('/opt/node-tools/node_modules/playwright/index.js')('playwright'); const three = '/home/user/foodfightgame/prototype/node_modules/three/';
const view = fs.readFileSync(new URL('./view3d.html', import.meta.url));
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; if (u === '/') { r.setHeader('content-type', 'text/html'); return r.end(view); } const f = path.join(three, path.normalize(u.replace('/three/', '/'))); if (!f.startsWith(three) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(f)); }).listen(0); await new Promise((r) => srv.once('listening', r));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const out = new URL('./pics/', import.meta.url).pathname;
for (const f of process.argv.slice(2)) { const M = JSON.parse(fs.readFileSync(f)), id = path.basename(f, '.json');
  const p = await b.newPage({ viewport: { width: 1000, height: 900 } }); await p.setContent(`<body style="margin:0;background:#fff">${planSVG(M)}</body>`); const s = await p.$('svg'); await s.screenshot({ path: `${out}${id}-plan.png` }); await p.close();
  const v = await b.newPage({ viewport: { width: 1100, height: 720 } }); v.on('pageerror', (e) => console.log('3d', String(e).slice(0, 200))); await v.goto(`http://127.0.0.1:${srv.address().port}/`); await v.waitForFunction(() => window.show); await v.evaluate((M) => window.show(M), M); await v.screenshot({ path: `${out}${id}-3d.jpg`, type: 'jpeg', quality: 80 }); await v.close(); console.log('drew', id); }
await b.close(); srv.close();
