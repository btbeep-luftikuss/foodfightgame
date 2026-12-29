// Keeping the game going when something goes wrong (1.1).
//  - One part failing (a bot, a flying food, the names over the heads) no longer takes the rest of the frame with it:
//    it's noted here, that part sits out the frame, and the game carries on.
//  - The device taking the graphics away (short of memory, back from the background, a driver starting again): the match
//    waits, a line says so, and once they're back everything that lived only on the graphics card is made again (main.js).
const seen = new Map();
export const trouble = { n: 0 }; // (for tests: how often)

// Note a failure in `where`. Each different one goes to the console, once. Returns how many in a row, about a second apart at most.
export function oops(where, e) {
  const now = performance.now(), k = seen.get(where) || { n: 0, at: 0, said: new Set() };
  k.n = now - k.at < 1000 ? k.n + 1 : 1; k.at = now; seen.set(where, k); trouble.n++;
  const what = String(e?.stack || e);
  if (k.said.size < 5 && !k.said.has(what)) { k.said.add(what); console.error(`[${where}] ${what}`); }
  return k.n;
}
export function run(where, fn) { try { return fn(); } catch (e) { oops(where, e); } }

// lost(): the graphics are gone. back(): they're here again (three.js has set itself up again by then).
export function watchPicture(canvas, lost, back) {
  let box = null, timer = 0;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // (asks to have them back)
    if (box) return;
    box = document.createElement('div'); box.className = 'gfx-lost'; box.setAttribute('role', 'status');
    box.innerHTML = '<b>One moment</b><span>Getting the picture back…</span>';
    document.body.append(box);
    timer = setTimeout(() => { // (they aren't coming)
      box.innerHTML = '<b>The picture stopped</b><span>This device ran out of room for the graphics.</span><button class="btn" type="button">Start again</button>';
      box.querySelector('button').onclick = () => { try { sessionStorage.setItem('tt-booting', '1'); } catch { /* storage blocked */ } window.__ttKeep = true; location.reload(); }; // (with lighter graphics)
    }, 8000);
    run('lost', lost);
  });
  canvas.addEventListener('webglcontextrestored', () => { clearTimeout(timer); box?.remove(); box = null; run('back', back); });
}
