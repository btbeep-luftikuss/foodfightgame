// Bundles the game into single self-contained HTML files (no CDN needed at runtime):
//   dist/tiny-titans.html  - a complete page you can open from any static host
//   ../docs/play/index.html - the full page again, for the public game site (GitHub Pages)
//   dist/artifact.html     - the same content without the <html>/<head>/<body> wrapper,
//                            for hosts that supply their own document skeleton
import { build, transform } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
// TT_PROFILE=1: an unminified copy only, dist/profile.html, so a CPU profile shows the real function names
const PROFILE = !!process.env.TT_PROFILE;
// (0.96) The HUD's extra styles are text in a module (hud-css.js), which minifying leaves as it is: without its comments and spaces
const slim = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/ ?([{};,]) ?/g, '$1').replace(/: /g, ':').replace(/;}/g, '}').trim();
const slimCss = { name: 'slim-css', setup(b) { b.onLoad({ filter: /hud-css\.js$/ }, async (a) => ({ contents: (await readFile(a.path, 'utf8')).replace(/(const CSS = `)([\s\S]*?)(`;)/, (_, x, css, y) => x + slim(css) + y), loader: 'js' })); } };
const out = await build({
  entryPoints: [new URL('src/main.js', root).pathname],
  bundle: true, minify: !PROFILE, format: 'iife', target: 'es2020', write: false,
  legalComments: 'none', plugins: PROFILE ? [] : [slimCss],
});
let js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

let html = await readFile(new URL('index.html', root), 'utf8');
if (!PROFILE) { // (0.96: the page's own styles too)
  const css = html.match(/<style>([\s\S]*?)<\/style>/);
  const thin = `<style>${(await transform(css[1], { loader: 'css', minifyWhitespace: true })).code.trim()}</style>`;
  html = html.replace(/<!--[\s\S]*?-->\n?/g, '').replace(/\n[ \t]+/g, '\n').replace(/<style>[\s\S]*?<\/style>/, () => thin);
}
const full = html
  .replace(/<script type="importmap">[\s\S]*?<\/script>\n?/, '')
  .replace('<script type="module" src="src/main.js"></script>', () => `<script>${js}</script>`);

const fragment = full
  .replace(/<!doctype html>\n?/i, '')
  .replace(/<html[^>]*>\n?/i, '').replace(/<\/html>\n?/i, '')
  .replace(/<head>\n?/i, '').replace(/<\/head>\n?/i, '')
  .replace(/<body>\n?/i, '').replace(/<\/body>\n?/i, '')
  .replace(/<meta charset="utf-8">\n?/i, '')
  .replace(/<meta name="viewport"[^>]*>\n?/i, '');

await mkdir(new URL('dist/', root), { recursive: true });
if (PROFILE) { await writeFile(new URL('dist/profile.html', root), full); console.log('built dist/profile.html (unminified)'); process.exit(0); }
await writeFile(new URL('dist/tiny-titans.html', root), full);
await writeFile(new URL('dist/artifact.html', root), fragment);
// the public game site (GitHub Pages serves the repository's docs/ folder)
await mkdir(new URL('../docs/play/', root), { recursive: true });
await writeFile(new URL('../docs/play/index.html', root), full);
console.log(`built dist/tiny-titans.html (${(full.length / 1024).toFixed(0)} KB) and dist/artifact.html`);
