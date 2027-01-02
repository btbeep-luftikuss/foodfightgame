// Tips for new players (0.89): one short line at the moment it helps (how to throw when you've landed and
// haven't, how to dash the first time you're hit, the super move when it's ready and unused, a banana when
// you're hurt and have one...), each shown twice at most (counted on this device), one at a time, a few
// seconds apart; never in the Test World. Settings: Tips for new players On / Off.
import { FOODS } from './foods.js';
const TIPS = {
  throw: ['<b>Click</b> to throw the food in your hand. <b>Hold</b> first to throw harder and further.', 'Hold the <b>aim stick</b> to aim and charge, let go to throw.'],
  grab: ['Run over food to pick it up. <b>1-5</b> or the <b>mouse wheel</b> switch what you hold.', 'Run over food to pick it up. Turn or tap the <b>food plate</b> to switch.'],
  dash: ['Under fire? <b>C</b> dashes out of the way, <b>Space</b> jumps (twice in the air).', 'Under fire? <b>Dash</b> out of the way, or <b>jump</b> (twice in the air).'],
  ult: ['Your food has a <b>super move</b>: press <b>Q</b>.', 'Your food has a <b>super move</b>: tap the button with your food\'s move.'],
  heal: ['Hurt? Hold your <b>banana</b> and press <b>Q</b> to eat it: <b>+30 health</b>.', 'Hurt? Hold your <b>banana</b> and tap <b>Eat</b>: <b>+30 health</b>.'],
  cross: ['A <b>green cross</b> is close: walk over it for <b>health</b>.', 'A <b>green cross</b> is close: walk over it for <b>health</b>.'],
  tide: ['The <b>Soap Tide</b> hurts. Follow the <b>blue bubble arrow</b> to safety.', 'The <b>Soap Tide</b> hurts. Follow the <b>blue bubble arrow</b> to safety.'],
  utensil: ['A <b>utensil</b> is close: go to it and press <b>Q</b> to pick it up. It changes how your food flies (<b>6-8</b> switch).', 'A <b>utensil</b> is close: go to it and tap <b>Pick up</b> (the alt button). It changes how your food flies.'],
};
TIPS.thief = ['A bug has a <b>slice</b>! Splat it and the slice <b>flies home</b>.', 'A bug has a <b>slice</b>! Splat it and the slice <b>flies home</b>.']; // (1.6)
TIPS.stuck = ['A friend is stuck in <b>jelly</b>: throw food at them to <b>free them</b>.', 'A friend is stuck in <b>jelly</b>: throw food at them to <b>free them</b>.'];
const MAX_SEEN = 2, SHOW = 5.5, GAP = 9;

export class Tips {
  constructor(game, el, touch) {
    this.g = game; this.el = el; this.touch = touch;
    this.on = true; this.t = 0; this.showT = 0; this.nextAt = 0; this.checkT = 0;
    try { this.seen = JSON.parse(localStorage.getItem('tt-tips') || '{}') || {}; } catch { this.seen = {}; }
    this.newMatch();
  }
  newMatch() { this.m = { threw: false, ulted: false, hurt: false, landedAt: null, hp: null, shown: new Set() }; this.hide(); }
  note(stat) { if (stat === 'throws') this.m.threw = true; if (stat === 'ults') this.m.ulted = true; if (stat === 'dashes') this.m.dashed = true; }
  hide() { this.el?.classList.remove('on'); this.showT = 0; }
  show(id) {
    if ((this.seen[id] || 0) >= MAX_SEEN || this.m.shown.has(id)) return false; // (twice ever, once a match)
    this.m.shown.add(id);
    this.seen[id] = (this.seen[id] || 0) + 1;
    try { localStorage.setItem('tt-tips', JSON.stringify(this.seen)); } catch { /* storage blocked */ }
    this.el.innerHTML = TIPS[id][this.touch ? 1 : 0];
    this.el.classList.add('on');
    this.showT = SHOW; this.nextAt = this.t + SHOW + GAP;
    return true;
  }
  update(dt, playing) {
    this.t += dt;
    if (this.showT > 0 && (this.showT -= dt) <= 0) this.hide();
    const g = this.g, P = g.player;
    if (!this.on || !playing || !P || !P.alive || g.paused || g.highlights.playing || g.sandbox.active || g.state !== 'play') { if (this.showT > 0 && (!P?.alive || g.state !== 'play')) this.hide(); return; }
    if ((this.checkT -= dt) > 0) return;
    this.checkT = 0.5;
    const m = this.m, now = this.t;
    if (m.hp != null && P.hp < m.hp - 3) m.hurt = true;
    m.hp = P.hp;
    if (m.landedAt == null && P.onGround) m.landedAt = now;
    if (this.showT > 0 || now < this.nextAt || m.landedAt == null) return;
    const since = now - m.landedAt, sel = P.selected();
    const want = []; // (the most urgent first)
    const T = g.tide, C = g.arena.cakeMode ? g.arena.cake : null;
    if (g.arena.perks?.mine) return;
    if (C && g.actors.some((a) => a !== P && a.alive && a.jelly)) want.push('stuck');
    if (C && C.slices.some((s) => s.state === 'carried')) want.push('thief');
    if (T && !C && T.r < 300 && T.mode === 'shrink' && Math.hypot(P.pos.x - T.x, P.pos.z - T.z) > T.r - (g.arena.crumbMode ? 3 : 20)) want.push('tide');
    if (P.hp < P.maxHp * 0.5 && !g.endless && P.inv.some((s) => s?.id === 'banana')) want.push('heal');
    if (P.hp < P.maxHp - 20 && (g.mode === 'classic' || g.mode === 'crumb' || g.endless) && g.items.pickables().some((it) => it.id === 'heal' && it.pos.distanceTo(P.pos) < 25)) want.push('cross'); // (1.3.6)
    if (m.hurt && !m.dashed) want.push('dash');
    if (!m.threw && since > 2 && sel) want.push('throw');
    if (!C && (!P.inv.some(Boolean) || (since > 14 && P.inv.filter(Boolean).length < 2))) { if (g.items.pickables().some((it) => it.id !== 'heal' && it.pos.distanceTo(P.pos) < 14)) want.push('grab'); }
    if (!m.ulted && since > 20 && FOODS[sel?.id]?.alt && FOODS[sel.id].altCd && g.time >= (P.altReadyAt[sel.id] || 0)) want.push('ult'); // (1.4.4: a food that has one)
    if (!P.utensil && g.utensils.pickups?.some((u) => u.pos.distanceTo(P.pos) < 12)) want.push('utensil');
    for (const id of want) if (this.show(id)) break;
  }
}
