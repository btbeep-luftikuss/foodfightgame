// Bundles the game into single self-contained HTML files (no CDN needed at runtime):
//   dist/tiny-titans.html  - a complete page you can open from any static host
//   ../docs/play/index.html - the full page again, for the public game site (GitHub Pages)
//   dist/artifact.html     - the page for claude.ai: the same content in the plain wrapper it has always had there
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
// (0.97: the wrapper is ours to supply now; and a few words on what the page is, for its search)
const ABOUT = 'A 3D food fight game for the browser: tiny cartoon people throw giant food at each other on a kitchen floor, in a restaurant and in a backyard. Eight modes: endless co-op waves for 1 to 4 (with bots or friends online), and against bots or friends online last one standing, teams, a quick battle for 2 to 4 in short rounds, and Gone Rotten, a zombie-tag chase where whoever is caught joins the hunters. Bright, chunky and silly; plays with mouse and keyboard or touch.';
const page = `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}html{scroll-padding-top:env(safe-area-inset-top,0px)}body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif;background:#fff;color:#000}img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style></head><body>
${fragment.replace('</title>', () => `</title>\n<meta name="claude:search" content="${ABOUT}">`)}</body></html>`;
await writeFile(new URL('dist/artifact.html', root), page);
// the public game site (GitHub Pages serves the repository's docs/ folder)
await mkdir(new URL('../docs/play/', root), { recursive: true });
await writeFile(new URL('../docs/play/index.html', root), full);
console.log(`built dist/tiny-titans.html (${(full.length / 1024).toFixed(0)} KB) and dist/artifact.html`);
