// The Account screen (1.5): sign in, create an account, a new password with the reset code; signed in: who you are, sign
// out, change the password, delete it. (accounts.js does the work.)
import * as A from './accounts.js';

const $ = (id) => document.getElementById(id);
const SAY = {
  storage: 'This browser is not letting the game save anything, so an account can\'t be kept here. A private window does that: try a normal one.',
  secure: 'Accounts don\'t work on this copy of the page. Open the game from its own link.',
  noname: 'Type a username first.', nopass: 'Type your password first.', nocode: 'Type your reset code first.',
  namelength: `A username has ${A.NAME[0]} to ${A.NAME[1]} letters or numbers.`, nameletters: 'Only letters, numbers, - and _ in a username, no spaces.',
  passlength: `A password needs at least ${A.PASS[0]} characters.`, passname: 'Pick a password that isn\'t your username.',
  taken: 'Someone on this device has that username already. Pick another one.',
  board: 'Your name couldn\'t be taken off the world board: no connection. The account is still here. Try again when you\'re online.',
  wrong: 'That password isn\'t right.', wrongcode: 'That reset code isn\'t right. Check it letter by letter.',
};

// o: { has: () => what a guest has, in words ('' for nothing yet), switched: () => everything shown again for whoever plays now,
//      leave: () => off the world board, did it work?, home: () => back to the main menu, sound: (id) => … }
export function accountScreen(o) {
  let mode = 'in', busy = false, askDelete = false;
  const say = (el, text, how = '') => { el.textContent = text; el.className = `ac-say ${how}`; };
  const inn = $('ac-in'), edit = $('ac-edit');
  const chip = () => { const a = A.me(); $('home-account').innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="6.5" r="4"/><path d="M2.5 18c.6-4.6 3.6-6 7.5-6s6.9 1.4 7.5 6Z"/></svg><span></span>'; $('home-account').lastChild.textContent = a ? a.name : 'Sign in'; $('home-account').classList.toggle('on', !!a); };

  function show(next = mode) {
    mode = next;
    const a = A.me(), list = A.all();
    $('ac-me').hidden = !a; inn.hidden = !!a;
    if (a) {
      $('ac-name').textContent = a.name; $('ac-has').textContent = o.has() || 'A fresh start';
      $('ac-more').open = false; edit.reset(); askDelete = false; $('ac-delete').textContent = 'Delete account'; say($('ac-edit-say'), '');
      return;
    }
    for (const b of inn.querySelectorAll('[data-ac]')) b.setAttribute('aria-pressed', String(b.dataset.ac === (mode === 'reset' ? 'in' : mode)));
    const chips = $('ac-list'); chips.textContent = ''; chips.hidden = !list.length || mode === 'new';
    for (const x of list) { const b = document.createElement('button'); b.type = 'button'; b.textContent = x.name; b.dataset.name = x.name; chips.append(b); }
    const has = o.has();
    $('ac-reset-row').hidden = mode !== 'reset'; $('ac-bring-row').hidden = mode !== 'new' || !has;
    $('ac-bring-what').textContent = `Bring what I have now: ${has}`;
    $('ac-pass-name').textContent = mode === 'reset' ? 'New password' : 'Password';
    $('ac-pass').autocomplete = mode === 'in' ? 'current-password' : 'new-password';
    $('ac-go').textContent = { in: 'Sign in', new: 'Create account', reset: 'Set new password' }[mode];
    $('ac-forgot').textContent = mode === 'reset' ? 'Back to signing in' : 'Forgot your password?'; $('ac-forgot').hidden = mode === 'new';
    say($('ac-say'), { in: '', new: 'Pick any name except your real one, and a password you don\'t use anywhere else.', reset: 'Type the reset code you wrote down when you made the account.' }[mode]);
  }
  const hide = (yes) => { $('ac-pass').type = yes ? 'password' : 'text'; $('ac-eye').textContent = yes ? 'Show' : 'Hide'; $('ac-eye').setAttribute('aria-pressed', String(!yes)); };
  const code = (c) => { $('ac-code').hidden = !c; $('ac-code-is').textContent = c || ''; };
  // scrambling a password takes a moment, on purpose: the button waits
  const work = async (btn, job) => {
    if (busy) return null;
    busy = true; btn.disabled = true;
    try { return await job(); } catch (e) { console.warn('[account]', e); return { error: 'secure' }; } finally { busy = false; btn.disabled = false; }
  };

  inn.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || busy) return;
    if (b.dataset.ac) { show(b.dataset.ac); $('ac-user').focus({ preventScroll: true }); }
    else if (b.dataset.name) { $('ac-user').value = b.dataset.name; $('ac-pass').value = ''; $('ac-pass').focus(); }
  });
  $('ac-eye').addEventListener('click', () => hide($('ac-pass').type === 'text'));
  $('ac-forgot').addEventListener('click', () => { if (!busy) { $('ac-pass').value = ''; show(mode === 'reset' ? 'in' : 'reset'); } });
  inn.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('ac-user').value, pass = $('ac-pass').value, was = mode;
    say($('ac-say'), 'One moment…');
    const r = await work($('ac-go'), () => (was === 'new' ? A.create(name, pass, !$('ac-bring-row').hidden && $('ac-bring').checked) : was === 'reset' ? A.reset(name, $('ac-reset').value, pass) : A.signIn(name, pass)));
    if (!r) return;
    if (r.error) {
      say($('ac-say'), r.error === 'nobody' ? `There's no "${name.trim()}" on this device. An account stays where it was made: create one here, then type in your save code to bring your coins and skins.` : SAY[r.error], 'err');
      if (r.error === 'wrong') $('ac-pass').select();
      return;
    }
    inn.reset(); hide(true); $('ac-bring').checked = true;
    o.switched(); o.sound('coin');
    if (was !== 'new') return o.home();
    code(r.code); show(); $('ac-code').scrollIntoView?.({ block: 'nearest' });
  });
  $('ac-code-ok').addEventListener('click', () => { code(''); });
  $('ac-code-copy').addEventListener('click', async () => {
    let ok = false; try { await navigator.clipboard.writeText($('ac-code-is').textContent); ok = true; } catch { /* no clipboard here: it can be read */ }
    $('ac-code-copy').textContent = ok ? 'Copied!' : 'Write it down'; setTimeout(() => { $('ac-code-copy').textContent = 'Copy'; }, 2200);
  });
  $('ac-out').addEventListener('click', () => { if (busy) return; code(''); A.signOut(); o.switched(); show('in'); say($('ac-say'), 'You\'re signed out. Whoever plays now is a guest.', 'ok'); });

  edit.addEventListener('submit', (e) => { e.preventDefault(); $('ac-change').click(); });
  edit.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || b.type === 'submit' && b.id !== 'ac-change') return;
    e.preventDefault();
    const pass = $('ac-old').value, out = $('ac-edit-say');
    if (b.id === 'ac-delete' && pass && !askDelete) { askDelete = true; b.textContent = 'Yes, delete it'; return say(out, `This deletes ${A.me()?.name || 'the account'} for good: ${o.has() || 'everything in it'}. Tap again to do it.`, 'err'); }
    say(out, 'One moment…');
    const r = await work(b, () => (b.id === 'ac-change' ? A.newPassword(pass, $('ac-next').value) : b.id === 'ac-newcode' ? A.newReset(pass) : A.remove(pass, o.leave)));
    if (!r) return;
    askDelete = false; $('ac-delete').textContent = 'Delete account';
    if (r.error) return say(out, r.error === 'passlength' ? `The new password needs at least ${A.PASS[0]} characters.` : r.error === 'nopass' ? (pass ? 'Type a new password too.' : SAY.nopass) : SAY[r.error] || SAY.wrong, 'err');
    if (b.id === 'ac-delete') { code(''); o.switched(); show('in'); return say($('ac-say'), 'That account is deleted.', 'ok'); }
    edit.reset();
    if (r.code) { code(r.code); $('ac-more').open = false; say(out, ''); } else say(out, 'Your password is changed.', 'ok');
  });
  $('ac-old').addEventListener('input', () => { askDelete = false; $('ac-delete').textContent = 'Delete account'; });

  A.follow(() => { code(''); o.switched(); show(); });
  chip();
  return {
    chip,
    open() { code(''); hide(true); inn.reset(); $('ac-bring').checked = true; show(A.all().length ? 'in' : 'new'); const t = A.trouble(); if (t && !A.me()) say($('ac-say'), SAY[t], 'err'); },
    name: () => A.me()?.name || '',
  };
}
