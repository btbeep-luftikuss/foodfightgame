// The world board's window (1.8): over the menu or the end card, so a run's place can be looked up right away. (board.js does the work.)
import { tidyName } from './board.js';

const $ = (id) => document.getElementById(id);
const SAY = { name: 'Type a name first.', rude: 'That name can\'t go on the board. Pick another one.', net: 'The board can\'t be reached right now. Try again in a bit.' };

// o: { board, mine: (crew) => my best wave, name: () => a name to start with, link: the public page if the board can't be reached from here, sound: (id) => … }
export function worldBoard(o) {
  const el = $('world'), B = o.board, list = $('wb-list'), form = $('wb-join'); let crew = 1, ask = 0, edit = false, sure = false, from = null;
  document.body.appendChild(el);
  const say = (t, bad = false) => { $('wb-say').textContent = t; $('wb-say').classList.toggle('err', bad); };
  const span = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; };
  const line = (place, e) => {
    const li = document.createElement('li'); if (e.me) li.className = 'me';
    const who = span('who', e.name); if (e.bots > 0) { const b = span('bots', '🤖'); b.title = `with ${e.bots} bot${e.bots > 1 ? 's' : ''}`; who.append(b); }
    li.append(span(`pl p${place}`, String(place)), who, span('wv', `Wave ${e.wave}`), span('sp', e.splats ? `${e.splats} 💥` : '')); return li;
  };
  const foot = () => {
    const on = B.on && !edit; $('wb-in').hidden = !!o.link || !on; form.hidden = !!o.link || on; $('wb-link').hidden = !o.link;
    $('wb-name').textContent = B.name; $('wb-go').textContent = edit ? 'Save name' : 'Put me on it'; $('wb-cancel').hidden = !edit;
    $('wb-off').textContent = sure ? 'Really take me off?' : 'Take me off';
  };
  const mine = () => { const w = o.mine(crew); $('wb-mine').textContent = w ? `Your best ${crew === 1 ? 'alone' : `in a crew of ${crew}`}: wave ${w}` : `You haven't played Save the Cake ${crew === 1 ? 'alone' : `in a crew of ${crew}`} yet.`; };
  async function show(fresh = false) {
    for (const b of $('wb-crew').children) b.setAttribute('aria-pressed', String(+b.dataset.n === crew));
    mine(); foot(); list.textContent = ''; list.hidden = !!o.link; $('wb-none').hidden = true; if (o.link) return;
    const mark = ++ask, slow = setTimeout(() => { if (mark === ask) { $('wb-none').textContent = 'One moment…'; $('wb-none').hidden = false; } }, 250);
    const top = await B.top(crew, fresh); clearTimeout(slow); if (mark !== ask || el.hidden) return;
    $('wb-none').hidden = !!top?.length; if (!top?.length) { $('wb-none').textContent = top ? 'Nobody yet. Be the first!' : SAY.net; return; }
    list.append(...top.map((e, i) => line(i + 1, e)));
    const at = top.findIndex((e) => e.me); if (at > 4) list.children[at].scrollIntoView({ block: 'center' });
    const todo = B.on && B.me.todo[crew]; if (todo) { const s = Math.ceil(B._wait(todo) / 1000); say(s > 0 ? `Your wave ${todo.w} goes up in ${s > 90 ? `${Math.ceil(s / 60)} minutes` : `${s} seconds`}, while the game is open.` : `Your wave ${todo.w} is waiting for the internet.`); }
  }
  const open = (n) => { if (n >= 1 && n <= 4) crew = n; from = document.activeElement; edit = sure = false; say(''); el.hidden = false; $('wb-nick').value = tidyName(B.name || o.name()); show(); $('wb-close').focus({ preventScroll: true }); };
  const close = () => { el.hidden = true; ask++; from?.focus?.({ preventScroll: true }); };
  for (const b of $('wb-crew').children) b.addEventListener('click', () => { crew = +b.dataset.n; say(''); show(); });
  $('wb-close').addEventListener('click', close);
  el.addEventListener('click', (e) => { if (e.target === el) close(); });
  el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Escape') close(); });
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && !el.hidden) { e.stopImmediatePropagation(); close(); } }, true); // (wherever the focus went)
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); if ($('wb-go').disabled) return; $('wb-go').disabled = true; say('One moment…');
    const no = await B.join($('wb-nick').value); $('wb-go').disabled = false;
    if (no) { say(SAY[no], true); return; }
    o.sound('ready'); edit = false; say(`You're on the board as ${B.name}.`); show(true);
  });
  $('wb-edit').addEventListener('click', () => { edit = true; say(''); $('wb-nick').value = B.name; foot(); $('wb-nick').focus(); });
  $('wb-cancel').addEventListener('click', () => { edit = false; say(''); foot(); });
  $('wb-off').addEventListener('click', async () => {
    if (!sure) { sure = true; foot(); return; }
    sure = false; const ok = await B.leave(); say(ok ? 'You\'re off the board.' : SAY.net, !ok); show(true);
  });
  return { open, close, link: o.link, get shown() { return !el.hidden; } };
}
