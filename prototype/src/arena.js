// Arena modes (0.54): Squads and King of the Utensil. Unlike the Last Bite Standing modes, nobody is
// out for good: a splatted Titan is back after RESPAWN seconds, and the match runs on a clock (MATCH_LEN).
// Splats are the score. No Soap Tide; food spawns all over the map as in Classic.
//
//  - Squads: everyone is put into two equal teams (Team Tomato and Team Blueberry; bots make up the
//    numbers). The team with the most splats when the clock runs out wins.
//  - King of the Utensil: every Titan for themselves. Two of the five Legendary utensils (legendary.js)
//    land in the middle of the map once everyone is down; no other utensil comes into the match. The Titan
//    with the most splats when the clock runs out wins.
//      - Pick one up: stand next to it and press the alt (one Legendary at a time; bots walk over it). It's yours until you lose it.
//      - Drop it: press G (the Drop button on a touch screen). It lands at your feet.
//      - Splatted while holding one: it drops right where you went down.
//      - Stolen: hit a Titan holding one while they're frozen, tripped, rooted or stunned and it pops out
//        of their hands, toward you (they can't grab it back for 2 s).
//      - A Legendary left lying for 30 s flies back to the middle; one that's gone missing (its holder left
//        the room) comes back there too. They never wear out.
//    Whoever holds one has a beam of light over their head (the Legendary's colour), for everyone else to see.
//  - A tie when the clock runs out: sudden death, the next splat wins (a draw after another minute).
//  - Respawning: in your team's half (Squads) or wherever no enemy is close (King), with 2 tomatoes and a
//    random food, and 2 s of spawn protection (gone as soon as you throw).
//  - Gone Rotten (0.79, 0.97): the Fresh claim zones while the Rotten hunt them: rotten.js.
// Online, the host runs the clock (its round clock) and keeps the team scores (rd), and drops, returns and
// re-sends the Legendaries; each player respawns their own Titan, the host its bots.
import * as THREE from 'three';
import { rand, groundHeight } from './core.js';
import { FOOD_IDS, pickupAmmo } from './foods.js';
import { LEGENDARY_IDS, UTENSIL_BY_ID, isLegendary } from './utensils.js';
import { TEAMS, CREW } from './teams.js';
import { Rot, ROT, ROT_SIDES } from './rotten.js';
import { Cake } from './cake.js';
import { Brawl } from './brawl.js';
import { setLeaves } from './leaves.js';

export const ARENA_MODES = new Set(['squads', 'king', 'rotten', 'cake', 'crumb']);
export { CREW };
export { ROT, ROT_SIDES }; // (Gone Rotten: rotten.js)
export const MATCH_LEN = 240, OVERTIME = 60, RESPAWN = 4, SPAWN_SHIELD = 2, LEGEND_IDLE = 30;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const _v = new THREE.Vector3();
let BEAM_GEO = null;

export class Arena {
  constructor(game) {
    this.game = game;
    this.active = false; this.mode = null;
    this.score = [0, 0]; this.t = 0; this.over = false; this.legendsAt = 0; this.missing = new Map();
    this.marks = new Map(); // holder -> the beam over them
    this.rot = new Rot(this); // (Gone Rotten)
    this.cake = new Cake(this); // (1.6: Save the Cake)
    this.crumb = new Brawl(this); // (1.7: Last Crumb)
  }
  get king() { return this.active && this.mode === 'king'; }
  get rottenMode() { return this.active && this.mode === 'rotten'; }
  get squads() { return this.active && this.mode === 'squads'; }
  get cakeMode() { return this.active && this.mode === 'cake'; }
  get crumbMode() { return this.active && this.mode === 'crumb'; }
  get perks() { return this.cakeMode ? this.cake.perks : this.crumbMode ? this.crumb.perks : null; } // (the modes with upgrades)

  start(mode) {
    this.clear();
    this.active = ARENA_MODES.has(mode); this.mode = this.active ? mode : null;
    setLeaves(this.game.world, !!CREW[mode]); // (1.9: a bigger table in the modes for a few)
    this.score = [0, 0]; this.t = 0; this.over = false; this.sudden = false; this.legendsIn = false; this.missing.clear();
    this.inPlay = new Set(); // (0.86) this match's Legendaries (last match's used to land in the middle too)
    this.rot.reset();
    for (const a of this.game.actors) if (a.ownColor && a.team == null) a.color = a.ownColor;
  }
  clear() {
    this.rot.reset();
    if (this.cake.on) this.cake.reset();
    if (this.crumb.on) this.crumb.reset();
    for (const m of this.marks.values()) this.game.scene.remove(m);
    this.marks.clear();
    this.active = false; this.mode = null;
  }

  // ---------------------------------------------------------------- the clock
  // Seconds played (offline mine; online the host's round clock, from when the play began).
  clock() {
    const g = this.game;
    if (!g.online) return this.t;
    const R = g.round;
    return R && R.state !== 'drop' && R.id >= 0 ? Math.max(0, R.t - (R.playAt ?? 0)) : 0;
  }
  timeLeft() { return this.rottenMode || this.cakeMode || this.crumbMode ? Infinity : Math.max(0, MATCH_LEN - this.clock()); }
  pill() {
    if (this.game.state === 'drop') return 'Drop in';
    if (this.rottenMode) return this.rot.pill();
    if (this.cakeMode) return this.cake.pill();
    if (this.crumbMode) return this.crumb.pill();
    const left = this.timeLeft();
    if (left <= 0) return 'Sudden death';
    const s = Math.ceil(left);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  // Is the match decided (time's up and not level, or the overtime ran out)?
  decided() {
    if (this.rottenMode) return !!this.rot.winner;
    if (this.cakeMode) return !!this.cake.result;
    if (this.crumbMode) return false; // (it says itself)
    const c = this.clock();
    if (c < MATCH_LEN) return false;
    if (c >= MATCH_LEN + OVERTIME) return true;
    const top = this.ranking();
    return top.length < 2 || top[0].score !== top[1].score;
  }
  // Teams (Squads) or Titans (King), best first: [{ team | actor, score, name, color }]
  ranking() {
    const g = this.game;
    if (this.crumbMode) return this.crumb.ranking();
    if (this.rottenMode || this.cakeMode) return g.actors.filter((a) => a.isBot || a.isRemote || a === g.player).map((a) => ({ actor: a, score: a.kills, name: a.name, color: a.color })).sort((a, b) => b.score - a.score);
    if (this.squads) return [0, 1].map((t) => ({ team: t, score: this.teamScore(t), name: TEAMS[t].name, color: TEAMS[t].color })).sort((a, b) => b.score - a.score);
    return g.actors.filter((a) => a.isBot || a.isRemote || a === g.player).map((a) => ({ actor: a, score: a.kills, name: a.name, color: a.color })).sort((a, b) => b.score - a.score);
  }
  teamScore(t) {
    const g = this.game;
    if (g.online && !g.net?.isHost) return g.round?.score?.[t] ?? 0; // (the host's count)
    return this.score[t] || 0;
  }

  // ---------------------------------------------------------------- every step
  update(dt) {
    if (!this.active) return;
    const g = this.game, now = g.time;
    if (!g.online && g.state === 'play') this.t += dt;
    // respawns: my Titans (online, the others' games bring theirs back)
    for (const a of g.actors) {
      if (a.isRemote || a.alive || !a.respawnAt || g.state === 'over' || a.left) continue;
      if (a === g.player && g.online && !g.net?.ready) continue; // (online: only while I want to play)
      if (now >= a.respawnAt) this.respawn(a);
    }
    if (this.rottenMode) this.rot.update(dt);
    if (this.crumbMode) { this.crumb.update(dt); return; }
    if (this.cakeMode) { this.cake.update(dt); return; } // (it says itself when it's over)
    if (!g.online && g.state === 'play' && !this.over && this.decided()) this.finish();
    if (this.king) this._kingStep();
  }

  // A Titan went down (any game: called for Titans this game decides about).
  onKill(victim, killer, mine = null) { // (mine: my splat, for feel.splat)
    const g = this.game;
    if (this.crumbMode) { this.crumb.onKill(victim, killer, mine); return; }
    if (this.rottenMode) { // (0.97) a caught Fresh gets up Rotten; a burst Rotten is back in a few seconds
      const R = this.rot;
      R.tally(victim, killer);
      const burst = victim.isRemote ? R.wasRotten(victim) : R.down(victim, killer), secs = Math.max(1, Math.round((victim.respawnAt || g.time) - g.time));
      if (victim === g.player) {
        g.spectator.focusNext = killer && killer.alive ? killer : null;
        g.feel.event('splatted', { title: burst ? 'Burst!' : victim.rotten ? "You've gone Rotten!" : 'Splatted!', sub: `Back in ${secs} s${victim.rotten ? (burst ? ' to hunt again' : ': catch the Fresh. Your Dash is a pounce now') : ''}`, dur: 2.6 });
      } else if (mine) g.feel.splat({ ...mine, note: burst ? `${esc(victim.name)} burst: back in ${secs || ROT.burst} s` : `${esc(victim.name)} goes Rotten` });
      return;
    }
    if (this.squads && killer && killer !== victim && killer.team != null && (!g.online || g.net?.isHost)) this.score[killer.team] = (this.score[killer.team] || 0) + 1;
    if (!victim.isRemote) victim.respawnAt = g.time + RESPAWN;
    const sudden = this.clock() >= MATCH_LEN;
    if (victim === g.player) {
      g.spectator.focusNext = killer && killer.alive ? killer : null;
      g.feel.event('splatted', { title: 'Splatted!', sub: `${g.drama?.loss ? `${g.drama.loss.how} · ` : killer && killer !== victim ? `by ${esc(killer.name)} · ` : ''}back in ${RESPAWN} s`, dur: 2.4 });
    } else if (mine) g.feel.splat({ ...mine, note: `${esc(victim.name)}${this.squads ? ` · ${TEAMS[g.player.team]?.short || ''} +1` : ''}` });
    if (sudden && !g.online && this.decided()) this.finish();
  }
  // (host) someone else's Titan went down: the team count
  onRemoteKill(victim, killer) {
    const g = this.game;
    if (this.crumbMode) { this.crumb.down(victim, killer); return; }
    if (this.rottenMode) { this.rot.tally(victim, killer); return; }
    if (this.squads && killer && killer !== victim && killer.team != null && (!g.online || g.net?.isHost)) this.score[killer.team] = (this.score[killer.team] || 0) + 1;
  }

  respawn(a) {
    const g = this.game;
    const keep = { kills: a.kills, team: a.team, name: a.name, color: a.color, isBot: a.isBot, ownColor: a.ownColor, rotten: !!a.rotten, rotKind: a.rotKind || 0, rotAt: a.rotAt ?? -99 };
    a.reset();
    Object.assign(a, keep);
    const s = this.rottenMode && a.rotten ? this.rot.spot(a) : this.spawnSpot(a);
    a.pos.set(s.x, s.y + 0.2, s.z); a.onGround = true; a.respawnAt = 0;
    a.yaw = Math.atan2(s.x, s.z); // (facing the middle)
    a.give('tomato', 2);
    const f = FOOD_IDS.filter((id) => id !== 'tomato')[(Math.random() * (FOOD_IDS.length - 1)) | 0];
    a.give(f, pickupAmmo(f));
    a.spawnShieldUntil = g.time + (this.rottenMode && a.rotten ? 1.2 : SPAWN_SHIELD);
    if (this.rottenMode) this.rot.rise(a);
    a.root.visible = true;
    g.fx.burst('jump', a.pos, 1.2);
    const brain = g.brains.get(a);
    if (brain) g.brains.set(a, new brain.constructor(a, g)); // (a fresh mind for a fresh life)
    if (a === g.player) {
      g.input.yaw = a.yaw; g.input.pitch = -0.15; g.camPivotY = a.pos.y;
      g.hud.banner('Back in!', this.rottenMode ? (a.rotten ? 'Dash to pounce on the Fresh' : 'Claim the zones under the light') : this.squads ? `${TEAMS[a.team]?.name || ''} needs you` : 'Splat your way to the top', 1.8);
    }
  }
  // Squads: in your team's half, out of sight of the enemy if it can; King: the spot furthest from any enemy.
  spawnSpot(a) {
    const g = this.game, W = g.world, region = W.regions.floor;
    let best = null, bd = -1;
    for (let i = 0; i < 14; i++) {
      let p;
      if (this.squads && a.team != null) {
        const half = { ...region, minX: a.team === 0 ? region.minX : 30, maxX: a.team === 0 ? -30 : region.maxX };
        p = W.randomOpenSpot(half, 5);
      } else p = W.randomOpenSpot('floor', 5);
      let near = Infinity;
      for (const o of g.actors) if (o !== a && o.alive && !g.teammates(a, o)) near = Math.min(near, o.pos.distanceTo(p));
      if (near > bd) { bd = near; best = p; }
      if (near > 45) break;
    }
    return best || W.randomOpenSpot('floor', 5);
  }

  // ---------------------------------------------------------------- the end
  finish() {
    const g = this.game;
    if (this.over || g.state === 'over') return;
    this.over = true;
    g.state = 'over'; g.endAt = g.time;
    const rank = this.ranking(), P = g.player;
    const draw = !this.crumbMode && rank.length > 1 && rank[0].score === rank[1].score;
    g.highlights.onOver();
    let won = false, text, winner = null, team = null;
    if (this.rottenMode) { // (0.79) a side wins
      const side = this.rot.winner === 'fresh' ? 0 : 1;
      team = ROT_SIDES[side];
      won = !!P && (side === 1 ? !!P.rotten : !P.rotten);
      text = side === 0 ? `The Fresh are safe in the fridge!${P ? (won ? ' You made it.' : ' The Rotten were too slow.') : ''}` : `Everyone has gone Rotten.${P ? (won ? ' The hunt is won!' : '') : ''}`;
      winner = g.actors.find((a) => (side === 1 ? a.rotten : !a.rotten) && a.alive) || null;
      const order = [...g.actors].sort((x, y) => ((side === 1 ? !x.rotten : x.rotten) - (side === 1 ? !y.rotten : y.rotten)) || y.kills - x.kills);
      order.forEach((a, i) => { a.placement = i + 1; });
      if (won) g.sfx.play('win');
      if (P) g.hud.banner(won ? "Chef's Kiss!" : 'Match over', text, 4);
      g.onMatchEvent?.('over', { winner, team, won, text });
      return;
    }
    if (this.squads) {
      team = draw ? null : TEAMS[rank[0].team].name;
      won = !draw && P?.team === rank[0].team;
      text = draw ? `A draw, ${rank[0].score} splats each.` : `${team} wins, ${rank[0].score} splats to ${rank[1].score}.${P ? (won ? ' Your team took it!' : '') : ''}`;
      winner = draw ? null : g.actors.find((a) => a.team === rank[0].team) || null;
    } else {
      winner = draw ? null : rank[0]?.actor || null;
      won = !!P && winner === P;
      text = this.crumbMode ? `${winner?.name || 'Nobody'} took the last crumb, ${rank.map((r) => r.score).join('–')}.` : draw ? `A draw at ${rank[0]?.score ?? 0} splats.` : `${winner.name} is King of the Utensil, with ${rank[0].score} splat${rank[0].score === 1 ? '' : 's'}.`;
    }
    // placements: by score (teams: the winning team's Titans first)
    const order = this.squads ? [...g.actors].sort((x, y) => (rank.findIndex((r) => r.team === x.team) - rank.findIndex((r) => r.team === y.team)) || y.kills - x.kills) : rank.map((r) => r.actor);
    order.forEach((a, i) => { if (a) a.placement = i + 1; });
    if (won) g.sfx.play('win');
    if (P) g.hud.banner(won ? "Chef's Kiss!" : draw ? "Time's up" : 'Match over', text, 4);
    g.onMatchEvent?.('over', { winner, team, won, text });
  }

  freshLeft() { return this.rot.freshLeft(); } // (Gone Rotten)

  // ---------------------------------------------------------------- King of the Utensil
  _authority() { const g = this.game; return !g.online || !!g.net?.isHost; }
  _kingStep() {
    const g = this.game, U = g.utensils, now = g.time;
    // the two Legendaries land once the drop is over (the host's game drops them for the room)
    if (!this.legendsIn && g.state === 'play' && this._authority()) {
      this.legendsIn = true;
      const ids = [...LEGENDARY_IDS].sort(() => Math.random() - 0.5).slice(0, 2);
      ids.forEach((id, i) => this.dropAtMiddle(id, i));
      g.hud.banner('Legendaries have landed!', `${ids.map((id) => UTENSIL_BY_ID[id].name).join(' and ')} · in the middle of the map`, 3.2);
    }
    if (!this._authority() && !this.legendsIn && U.pickups.some((it) => isLegendary(it.id))) { // (online: the host dropped them)
      this.legendsIn = true;
      const ids = [...new Set(U.pickups.filter((it) => isLegendary(it.id)).map((it) => it.id))];
      g.hud.banner('Legendaries have landed!', `${ids.map((id) => UTENSIL_BY_ID[id].name).join(' and ')} · in the middle of the map`, 3.2);
    }
    if (this._authority() && g.state === 'play') {
      for (const it of [...U.pickups]) { // one left lying too long flies back to the middle
        if (!isLegendary(it.id) || now - it.born < LEGEND_IDLE || it.home) continue;
        this._take(it);
        this.dropAtMiddle(it.id, LEGENDARY_IDS.indexOf(it.id) % 2);
        g.hud.toast(`${UTENSIL_BY_ID[it.id].name} flew back to the middle`);
      }
      // one gone missing (its holder left the room): back in the middle after a few seconds
      if (this.legendsIn && now >= (this.checkAt || 0)) {
        this.checkAt = now + 1;
        const have = new Set(U.pickups.filter((it) => isLegendary(it.id)).map((it) => it.id));
        for (const a of g.actors) for (const id of this.held(a)) have.add(id);
        const want = new Set(this.inPlay || []);
        for (const id of want) {
          if (have.has(id)) { this.missing.delete(id); continue; }
          if (!this.missing.has(id)) this.missing.set(id, now);
          else if (now - this.missing.get(id) > 6) { this.missing.delete(id); this.dropAtMiddle(id, 0); }
        }
      }
    }
    this._marks();
  }
  // which Legendaries a Titan has (others' games only tell what's in their hand and their kit)
  held(a) {
    if (!a.alive && !a.respawnAt && a.isRemote) return [];
    const ids = a.isRemote ? [a.utensil, ...(a.netKit?.ids || [])] : a.utensils || [];
    return [...new Set(ids.filter((id) => id && isLegendary(id)))];
  }
  holderOf(id) { return this.game.actors.find((a) => a.alive && this.held(a).includes(id)) || null; }
  dropAtMiddle(id, i = 0) {
    const g = this.game, W = g.world, R = W.regions.floor;
    let spot = null;
    for (const r of [14, 24, 40, 70]) { // as near the middle as there's open floor
      const s = W.randomOpenSpot({ ...R, minX: -r, maxX: r, minZ: -r, maxZ: r }, 3);
      if (s.lengthSq() > 0 || r === 70) { spot = s; break; }
    }
    if (!spot || spot.lengthSq() === 0) spot = W.randomOpenSpot('floor', 6);
    spot.x += i ? 3 : -3;
    spot.y = groundHeight(spot.x, spot.z, spot.y + 2);
    (this.inPlay ||= new Set()).add(id);
    const it = g.utensils.drop(id, spot);
    it.home = true; it.born = g.time;
    g.fx.burst('jump', spot, 2); g.sfx.play('thud', spot, 1.2);
    return it;
  }
  _take(it) { // (the host) take a lying Legendary away (it comes back elsewhere)
    const g = this.game, U = g.utensils;
    if (g.online && it.key) { g.net.event('ug', g.round.id, it.key); U.gone.add(it.key); }
    if (it.key) U.remoteTake(it.key);
    else { const i = U.pickups.indexOf(it); if (i >= 0) { g.scene.remove(it.model, it.ring, ...(it.extra || [])); U.pickups.splice(i, 1); } }
  }
  // G (Drop on a touch screen): put down the Legendary in hand
  dropKey(a) {
    if (!this.king || !a.alive) return;
    const id = a.utensil;
    if (!isLegendary(id)) { if (a === this.game.player) this.game.hud.toast('Nothing to drop: only a Legendary can be put down'); return; }
    this._loose(a, id, null);
    if (a === this.game.player) this.game.hud.toast(`${UTENSIL_BY_ID[id].name} dropped`);
  }
  // a hit on a helpless holder knocks the Legendary loose, toward whoever hit them
  onHit(target, attacker) {
    if (!this.king || !target.alive || target.isRemote || !attacker || attacker === target) return;
    const t = this.game.time;
    if (!(target.isFrozen() || target.isTripped() || target.isRooted() || t < target.stunUntil)) return;
    const id = (target.utensils || []).find(isLegendary);
    if (!id || t < (target.stolenAt || 0) + 1) return;
    target.stolenAt = t;
    this._loose(target, id, attacker);
    this.game.floatText(target, 'STOLEN!', 'crit');
    if (target === this.game.player) this.game.hud.banner('Butterfingers!', `${esc(attacker.name)} knocked your ${UTENSIL_BY_ID[id].name} loose`, 2);
    else if (attacker === this.game.player) this.game.hud.toast(`You knocked the ${UTENSIL_BY_ID[id].name} loose: grab it!`);
  }
  _loose(a, id, toward) {
    const g = this.game, U = g.utensils;
    const i = a.utensils.indexOf(id);
    if (i < 0) return;
    a.utensils[i] = null; a.uStates[i] = U.constructor.freshState();
    if (a.uSel === i) { a.utensil = null; a.uState = a.uStates[i]; a.streamOn = false; }
    const at = _v.copy(a.pos);
    if (toward) { const d = new THREE.Vector3(toward.pos.x - a.pos.x, 0, toward.pos.z - a.pos.z); if (d.lengthSq() > 0.01) at.addScaledVector(d.normalize(), 2.2); }
    const it = U.drop(id, at, a);
    it.noPickUntil = g.time + 2;
  }
  // a beam of light over every Titan holding a Legendary (0.55: no crown; not your own: it'd be in your way)
  _marks() {
    const g = this.game, t = g.time;
    const seen = new Set();
    for (const a of g.actors) {
      const ids = a.alive ? this.held(a) : [];
      if (!ids.length) continue;
      seen.add(a);
      let m = this.marks.get(a);
      if (!m) {
        BEAM_GEO ||= new THREE.CylinderGeometry(0.35, 0.8, 40, 12, 1, true).translate(0, 20, 0);
        m = new THREE.Group();
        const color = UTENSIL_BY_ID[ids[0]].color;
        m.add(new THREE.Mesh(BEAM_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })));
        m.userData.id = ids[0];
        g.scene.add(m);
        this.marks.set(a, m);
      }
      m.visible = true;
      m.children[0].visible = a !== g.player; // (your own beam would only get in your way: the others see it)
      m.position.copy(a.pos);
      m.children[0].material.opacity = 0.16 + Math.sin(t * 3) * 0.06;
    }
    for (const [a, m] of this.marks) if (!seen.has(a)) { g.scene.remove(m); this.marks.delete(a); }
  }
}
