// Match orchestration: a mini "Last Bite Standing" (GDD 3.2) on one countertop.
// 8 Titans drop in on napkin gliders, loot food, and fight while the Soap Tide closes.
import { oops, run } from './steady.js';
import * as THREE from 'three';
import {
  G, clamp, lerp, rand, damp, forwardOf, rightOf, raycastWorld, hasLineOfSight, solidAt, groundHeight, FLOOR_Y, bus,
  sendFirst, // (0.98)
} from './core.js';
import { World, MAPS } from './world.js';
import { Surface } from './surface.js';
import { FX } from './fx.js';
import { Actor } from './actors.js';
import { Projectiles } from './projectiles.js';
import { Items } from './items.js';
import { Utensils, randomUtensilId } from './utensils.js';
import { Abilities } from './abilities.js';
import { BotBrain, BOT_NAMES } from './bots.js';
import { ViewModel } from './viewmodel.js';
import { Spectator } from './spectator.js';
import { Highlights } from './highlights.js';
import { PotWars, POT_SETUP } from './potwars.js';
import { TEAMS, teamCount, teamHome, assignTeams, emptiest, cleanSize, sidesLeft, winningTeam, renderTeamBar } from './teams.js';
import { randomSkinId } from './skins.js';
import { FOODS, FOOD_IDS, FEED_VERB, SHOOTER_DECIDES, lobSpeed, lobDir, randomFoodId, rollAmmo, pickupAmmo } from './foods.js';
import { UTENSIL_BY_ID } from './utensils.js';
import { Arena, ARENA_MODES, CREW, ROT, ROT_SIDES } from './arena.js';
import { LAST } from './rotten.js';
import { Sandbox } from './sandbox.js';
import { CamFX } from './camfx.js';
import { Feel } from './feel.js';
import { Drama } from './drama.js';
import { TopChef, splatsPay, HEALER_HP, TOP_DMG } from './topchef.js';
import { modify, launched, logHit, dealtBy } from './combat.js';
import { foodRoot } from './challenges.js';
import { Afterimages } from './afterimage.js';

const PLAYER_COLOR = '#ff9a1f';
const BOT_COLORS = ['#6fc2ff', '#9be15d', '#c38bff', '#ff6f91', '#4fd1c5', '#f2f2f2', '#ffcf3a', '#ff7b54', '#8fa8ff', '#e0a0ff', '#63e6a5'];
export const TITANS = 12;
const TIDE_PHASES = [
  { wait: 45, r: 175, shrink: 30, dps: 2 }, // (0.95: 30, was 25: it could outrun a sprint)
  { wait: 35, r: 110, shrink: 22, dps: 4 },
  { wait: 30, r: 65, shrink: 20, dps: 6 },
  { wait: 25, r: 36, shrink: 18, dps: 8 },
  { wait: 20, r: 16, shrink: 16, dps: 11 },
  { wait: 15, r: 0, shrink: 20, dps: 16 },
];
// (0.95) The edge never comes at you faster than this (m/s; a sprint is 8.5); food drops this long before it moves.
const TIDE_SPEED = 6.5, DROP_BEFORE = 12;
// (0.95) Final Bite: the last two sides of a last-one-standing match that had at least FINAL_FROM: Titans hit
// each other this much harder, and the last wait of the soap is this long.
const FINAL_FROM = 4, FINAL_DMG = 1.2, FINAL_WAIT = 25;
const ENV = new Set(['burner', 'burning', 'tide', 'edge', 'pop']); // (1.7: edge: off the counter)
const FIRE = new Set(['burner', 'burning']); // (1.3.6) being on fire and standing on the stove hurt, but never finish anyone: see damage
// (0.95) What a splat is worth: a snack (a share of your full health over 2 s, bots half as much; 25 damage
// taken stops it) and all your stamina; an assist: you did 40% of them in the last 10 s and someone else finished.
const SNACK = 0.2, SNACK_BOT = 0.1, ASSIST = 0.4, ASSIST_COINS = 8, ASSIST_HP = 20;
// (0.44) The tide's damage per second at a phase: it goes up as each shrink starts (online followers
// work it out from the host's phase, as the host's own tide does).
const tideDps = (phase, mode) => (mode === 'shrink' ? TIDE_PHASES[Math.min(phase, TIDE_PHASES.length - 1)].dps
  : phase > 0 ? TIDE_PHASES[Math.min(phase - 1, TIDE_PHASES.length - 1)].dps : 2);
const BOT_LEVELS_ONLINE = ['easy', 'medium', 'hard'];
const LATE_JOIN = 25; // online: seconds into a round you can still drop in
const OVER_FOR = 12;  // online: seconds between rounds (0.69: the vote to play again or vote anew; sooner once everyone has voted)
const REEL_WAIT = 32; // online: seconds more the next round waits for players watching the round's highlights
const random3 = () => [...FOOD_IDS].sort(() => Math.random() - 0.5).slice(0, 3);
// (1.3.2) Chef's Choice with 1 to 4 foods: a bot's, never only ones that hardly hurt.
const SOFT = new Set(['ice', 'cheese']);
const NOT_CREW = new Set(['carrot', 'cheese']); // (1.6: Save the Cake: what its bots do worst with)
const randomFoods = (n, not = null) => { const f = FOOD_IDS.filter((id) => !not?.has(id)).sort(() => Math.random() - 0.5), i = f.findIndex((id) => !SOFT.has(id)); f.unshift(...f.splice(i, 1)); return f.slice(0, n); };
const MODES = ['classic', 'chef', 'pots', 'squads', 'king', 'rotten', 'cake', 'crumb', 'sandbox']; // (0.79: Gone Rotten) // (0.54: Squads and King of the Utensil: arena.js; 0.55: the Test World, sandbox.js)
const cleanMode = (m) => (MODES.includes(m) ? m : 'classic');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const _d = new THREE.Vector3(), _o = new THREE.Vector3(), _c = new THREE.Vector3(), _f = new THREE.Vector3();
const _eu = new THREE.Euler();
const _r = new THREE.Vector3(), _t = new THREE.Vector3(), _v = new THREE.Vector3(), _pm = new THREE.Vector3(), _pn = new THREE.Vector3();
const _frus = new THREE.Frustum(), _pv = new THREE.Matrix4(), _spike = new THREE.Object3D();

export class Game {
  constructor({ renderer, scene, camera, quality, hud, input, sfx, map = 'kitchen' }) {
    Object.assign(this, { renderer, scene, camera, quality, hud, input, sfx });
    this.time = 0;
    this.state = 'menu';
    this.paused = false;
    this.world = new World(scene, renderer, quality, map);
    this.surface = new Surface(scene); this.surface.host = this; // (2.0: which floors move: host.world.gim)
    this.fx = new FX(scene, quality);
    this.projectiles = new Projectiles(this);
    this.items = new Items(this);
    this.utensils = new Utensils(this);
    this.abilities = new Abilities(this); // the ultimate alts' storms, flames, spikes and shockwaves
    this.fovKick = 0; // the camera punches out (or in) on big moves
    this.botLevel = 'medium'; // easy | medium | hard (set from the menu)
    this.dmgScale = 1; // set while a utensil-boosted projectile's impact runs
    this.actors = [];
    for (let i = 0; i < TITANS; i++) {
      this.actors.push(new Actor(this, { id: i, name: i === 0 ? 'You' : BOT_NAMES[i], color: i === 0 ? PLAYER_COLOR : BOT_COLORS[i - 1], isBot: i > 0 }));
    }
    this.brains = new Map();
    this.botActors = this.actors;
    this.net = null; this.online = false; this.respawnAt = 0;
    this.playerSkin = 'chef'; // chosen in the Locker
    this.mode = 'classic'; // 'classic' | 'chef' (Chef's Choice: 1 to 4 bottomless foods, nothing spawns) | 'pots' (Cooking Pot Wars)
    this.teamSize = 1; // 1 Solo, 2 Duos, 3 Trios, 4 Squads (teams.js)
    this.teamBar = { html: '' };
    this.potMenu = ['tomato', 'carrot', 'blueberry', 'banana', 'ice']; // my pick for my team's pot (Cooking Pot Wars)
    this.player = null;
    this.tide = { x: 0, z: 0, r: 330, dps: 2, phase: 0, mode: 'wait', t: 99, phases: TIDE_PHASES };
    this.camfx = new CamFX(this); // (0.86) camera feel: shake, kicks (camfx.js)
    this.maxSides = 0; this.finalBite = false; // (0.95) the most sides seen this match; the last two fight it out
    this.feel = new Feel(this); // (0.95) what hits, splats and blasts look, sound and feel like (feel.js)
    this.drama = new Drama(this); // (0.96) the countdown, the last few, winning and losing (drama.js)
    this.ghosts = new Afterimages(scene); // (0.87) a dash's trail of afterimages (afterimage.js)
    this.camBase = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }; // the camera before them: the aim
    this.camYaw = 0; this.camPivotY = 0; this.camDist = 5.6;
    this.firstPerson = true; // V toggles
    this.viewModel = new ViewModel(camera);
    this.spectator = new Spectator(this); // what you watch while you're out (or only watching)
    this.pots = new PotWars(this); // Cooking Pot Wars
    this.topChef = new TopChef(this); // (1.3.6)
    this.arena = new Arena(this); // (0.54) Squads and King of the Utensil
    this.sandbox = new Sandbox(this); // (0.55) the Test World
    this.endAt = 0;
    this.highlights = new Highlights(this); // (0.36) records the match for the highlight reels

    // aim-preview dots for lobbed foods (GDD 5.1: arc shows the first part of the path only)
    this.previewDots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd447', transparent: true, opacity: 0.85, depthWrite: false }), 60);
    this.previewDots.frustumCulled = false;
    this.previewDots.count = 0;
    scene.add(this.previewDots);
    this._m = new THREE.Matrix4();
    this.spikes = [];
    this.spikeGeo = new THREE.ConeGeometry(0.35, 1.6, 6);
    this.spikeMat = new THREE.MeshStandardMaterial({ color: '#e8b52a', roughness: 0.5, emissive: '#3a2400', emissiveIntensity: 0.3 });
    this.lockCandidate = null;

    // Soft blob shadows: cheap contact shadows under Titans and pickups (GDD 11.7).
    const tex = new THREE.CanvasTexture((() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.6, 'rgba(0,0,0,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return c;
    })());
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 128);
    this.blobs.frustumCulled = false;
    this.blobs.renderOrder = 2;
    this.blobs.count = 0;
    scene.add(this.blobs);
  }

  // ------------------------------------------------------------------ online (0.6, rounds since 0.21)
  // Online rooms play the same match as Play vs bots: a drop, the Soap Tide closing in, a winner,
  // then the next round. The room's host (see net.js) runs the round clock, the tide and the bots
  // and shares them; everyone else follows. Since 0.24 you pick 3 foods and a utensil after joining
  // and drop in with them (or only watch); knocked-out players watch until the next round.
  startOnline(net) {
    this.matchNo = (this.matchNo || 0) + 1;
    this.net = net; this.online = true;
    this.highlights.stop(); this.highlights.stopRecording(); // (each round is recorded, from its start)
    this.pots.clear(); this.teamSize = 1; this.autoTeam = null;
    this.surface.reset(); this.projectiles.reset(); this.items.reset(); this.fx.clear(); this.abilities.reset();
    this.world.resetRound(); this.camfx.reset(); this.ghosts.clear(); this.feel.reset(); this.drama.reset(); this.streak = null; this.hud.clearFeed(); this.brains.clear(); this.utensils.reset(); this.slickAt = 0;
    for (const a of this.botActors.slice(1)) { a.alive = false; a.hide(); }
    this.actors = [this.botActors[0]];
    this.player = this.botActors[0];
    this.player.reset();
    this.player.isBot = false; this.player.name = net.name;
    this.player.applySkin(this.playerSkin);
    this.player.kills = 0;
    this.player.alive = false; this.player.hide(); // until a round starts and you're ready
    const sp = this.world.randomOpenSpot(this.world.playerRegion);
    this.player.pos.set(sp.x, sp.y + 8, sp.z);
    Object.assign(this.tide, { x: 0, z: 0, r: 330, dps: 2, phase: TIDE_PHASES.length, mode: 'wait', t: 0 });
    this._newTide();
    this.world.setTide(0, 0, 330);
    this.round = { id: -1, state: 'lobby', t: 0, started: 0, winner: '', joined: false };
    this.state = 'lobby'; this.stateT = 0;
    this.respawnAt = 0;
    this.spectator.reset();
    this.hud.banner('Online food fight', net.open ? 'Public room · bots fill up until more people come' : `Room "${esc(net.roomName)}" · finding the room…`, 2.4);
  }

  // (0.68) Back to the room's lobby (the host decided; everyone follows): no round, no bots, everyone
  // un-readied (they ready up again for the next match), the votes and the chat carry on.
  toLobby() {
    const net = this.net;
    this.cutShort(); // (1.3.8: in the middle of a round: coins for what you did in it)
    this.matchNo = (this.matchNo || 0) + 1;
    this.highlights.stop();
    this.arena.clear(); this.pots.clear();
    this.surface.reset(); this.projectiles.reset(); this.items.reset(); this.fx.clear(); this.abilities.reset(); this.utensils.reset();
    this.brains.clear();
    for (const a of this.botActors.slice(1)) { a.alive = false; a.hide(); a.respawnAt = 0; }
    this.actors = [this.player, ...this.actors.filter((a) => a.isRemote)];
    const p = this.player;
    p.alive = false; p.hide(); p.respawnAt = 0;
    this.round = { id: -1, state: 'lobby', t: 0, started: 0, winner: '', joined: false };
    this.state = 'lobby'; this.stateT = 0;
    this._newTide();
    net.ready = false; net.lobbyAt = null; net.startReq = false; net.matchSettings = null; net.teamMap = null;
    net.rematch = null; for (const pr of net.proxies.values()) pr.rematch = null; // (0.86) rounds count from 0 again: last match's votes would end the next one's first round
    this.spectator.reset();
    this.hud.banner('Back in the lobby', 'Vote, pick your team, ready up', 2.6);
    this.onMatchEvent?.('lobby');
  }
  // Players who want to play, in the round and waiting for one (the host's view of the room).
  // (0.34) In Cooking Pot Wars a splatted player whose pot still stands (or is being carried off) is
  // still in the round: they respawn at it.
  _humans() {
    const net = this.net, me = this.player;
    const R = this.round;
    const inIt = (a) => {
      if (a.alive) { a.playedRound = R.id; return true; }
      return this.pots.active && this.state !== 'over' && a.playedRound === R.id && this.pots.willReturn(a.team); // (played this round, waiting at their pot)
    };
    let inRound = inIt(me) ? 1 : 0, waiting = net.ready && !inIt(me) ? 1 : 0, ready = net.ready ? 1 : 0;
    for (const pr of net.proxies.values()) {
      if (inIt(pr.actor)) inRound++;
      else if (pr.ready) waiting++;
      if (pr.ready) ready++;
    }
    return { inRound, waiting, ready };
  }

  // A round begins (on every client): fresh round state, the host brings bots. Players who want to
  // play drop in right away (see _lateJoin).
  beginRound(id, rs) {
    this.cutShort(); // (1.3.8: the round before was still going)
    this.matchNo = (this.matchNo || 0) + 1; // (1.3.7: a round is a match of its own: the first Top Chef of a second round got only the small note)
    this.highlights.stop(); // (a reel still playing ends: a new round, maybe a new map)
    this.net.begun = true;
    if (this.net.isHost) this.net.matchSettings = { ...rs }; // (0.68: this round's, whatever the votes say meanwhile)
    if (!this.player.nemesis?.isRemote || this.player.nemesis.isBotProxy) this.player.nemesis = null; // (0.96: a bot is someone else each round)
    this.net.rematch = null; // (0.86) my vote was for the round before
    // (1.3.7) Splats count from 0 in every round, like the bots': they went on from the round before, so whoever won the
    // first King of the Utensil started the next one with all those splats.
    for (const a of this.actors) if (a === this.player || (a.isRemote && !a.isBotProxy)) a.kills = 0;
    this.mode = cleanMode(rs.mode);
    if (rs.map) this.setMap(this.mode === 'crumb' ? this.arena.crumb.firstMap(rs.cmap) : rs.map); // (2.0: Last Crumb has maps of its own)
    this.teamSize = cleanSize(rs.team, this.mode);
    const nT = teamCount(this.teamSize);
    // (1.4.4) which match of the room this is: round numbers start from 0 again after every lobby, so a phone that slept
    // through one took the new match for its old round
    const match = !this.net.isHost ? this.net.hostRound?.[19] | 0 : id === 0 ? Math.floor(Date.now() / 1000) % 1e6 : this.round?.match | 0;
    this.round = { id, match, state: 'drop', t: 0, started: 0, winner: '', joined: false, fresh: false, idle: 0, playAt: 0, score: [0, 0] };
    this.arena.start(this.mode); // (first: what the resets share goes out as this round's)
    if (this.arena.cakeMode) { this.player.reset(); this.player.alive = false; this.player.hide(); this.arena.cake.begin(); } // (1.6.1)
    if (this.arena.crumbMode) { this.player.reset(); this.player.alive = false; this.player.hide(); this.arena.crumb.begin(); } // (1.7)
    this._newTide();
    this.surface.reset(); this.projectiles.reset(); this.items.reset(); this.fx.clear(); this.abilities.reset();
    this.world.resetRound(); this.camfx.reset(); this.ghosts.clear(); this.feel.reset(); this.drama.reset(); this.streak = null; this.utensils.reset(); this.slickAt = 0;
    this.clearSpikes();
    this.state = 'drop'; this.stateT = 0; this.winner = null;
    // host: tide from the start, bots (they fill the room up to 10 Titans with the players who play)
    this.brains.clear();
    const remotes = this.actors.filter((a) => a.isRemote);
    const bots = [];
    if (this.net.isHost) {
      Object.assign(this.tide, { x: 0, z: 0, r: 330, dps: 2, phase: 0, mode: 'wait', t: TIDE_PHASES[0].wait });
      this._nextCircle();
      this.botLevel = BOT_LEVELS_ONLINE.includes(rs.bots) ? rs.bots : 'medium';
      const humans = Math.max(1, this._humans().ready);
      // teams: bots fill every place the players who play haven't taken
      const botTeams = [];
      if (nT) {
        const counts = new Array(nT).fill(0);
        if (this.net.ready) counts[this.myTeam()]++;
        for (const pr of this.net.proxies.values()) if (pr.ready && pr.actor.team != null && pr.actor.team < nT) counts[pr.actor.team]++;
        for (let t = 0; t < nT; t++) for (let k = counts[t]; k < this.teamSize; k++) botTeams.push(t);
      }
      const n = this.arena.crumbMode ? 0 : CREW[this.mode] ? clamp(rs.team - humans, 0, 3) : rs.bots === 'off' ? 0 : nT ? Math.min(TITANS - 1, botTeams.length) : Math.max(0, Math.min(TITANS - 1, 10 - humans));
      const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
      if (this.arena.cakeMode) { this.botLevel = this.arena.cake.rules.bots; this.arena.cake.boxes2(); } // (1.6.1)
      for (let i = 1; i <= n; i++) {
        const a = this.botActors[i];
        a.reset(); a.isBot = true; a.applySkin(randomSkinId()); a.name = names[i];
        a.team = nT ? botTeams[i - 1] : null;
        if (a.team != null) a.color = TEAMS[a.team].color;
        this._dropIn(a, a.team != null ? teamHome(this.world, nT, a.team) : null, this.arena.cakeMode ? this.arena.cake.seat(humans + i - 1, humans + n) : null);
        this._kitOut(a, this.endless ? randomFoods(this.net.chefFoods?.length || 3, this.mode === 'cake' ? NOT_CREW : null) : random3(), Math.random() < 0.6 && this.mode !== 'king' ? randomUtensilId() : null); // bots bring a loadout too (no utensils in King of the Utensil)
        this.brains.set(a, new BotBrain(a, this));
        bots.push(a);
      }
    }
    for (const a of this.botActors.slice(1)) if (!bots.includes(a)) { a.alive = false; a.hide(); }
    this.actors = [this.player, ...bots, ...remotes];
    if (this.arena.crumbMode) this.arena.crumb.seatAll(); // (1.7: who's in, and the bots)
    this.world.setTide(this.tide.x, this.tide.z, this.tide.r);
    this.items.fillSpawners(this.time);
    const p = this.player;
    if (p.alive) { p.alive = false; p.hide(); } // last round's winner: out until the drop
    p.team = this.myTeam();
    if (this.mode === 'pots') this.pots.start(); else this.pots.clear();
    this.spectator.newRound();
    this.highlights.start(); // (0.38) the round's highlight reel
    if (this.arena.cakeMode) this.highlights.stopRecording(); // (1.6.1)
    this.net.flushLater(); // (0.44) floor food and utensils for this round that came before it started here
    this.onMatchEvent?.('start');
  }
  // Foods and a utensil for a Titan dropping into an online round. Classic: a stack of each food
  // (more lies around the map); Chef's Choice: the foods never run out.
  _kitOut(a, foods, utensil) {
    if (this.endless) a.giveLoadout(foods);
    else { a.inv = [null, null, null, null, null]; a.sel = 0; for (const id of foods) a.give(id, pickupAmmo(id)); }
    if (utensil && UTENSIL_BY_ID[utensil] && this.mode !== 'king') this.utensils.give(a, utensil); // (King of the Utensil: only the Legendaries)
  }
  // My Titan drops into the current round with my loadout.
  _joinRound() {
    const p = this.player, net = this.net, kills = p.kills, R = this.round;
    p.reset(); p.isBot = false; p.kills = kills; p.name = net.name;
    p.applySkin(this.playerSkin);
    p.team = this.myTeam();
    if (p.team != null) p.color = TEAMS[p.team].color;
    const bot = this._late() ? this.swapBot() : null; // (1.8)
    if (bot) { net.teamPick = -1; p.team = this.autoTeam = bot.team; if (p.team != null) p.color = TEAMS[p.team].color; }
    let seat = bot ? { x: bot.pos.x, y: bot.pos.y, z: bot.pos.z } : this.arena.crumbMode ? this.arena.crumb.seatOf(p) : null; // (1.6.1) Save the Cake: round the cake, each in their own place
    if (this.arena.cakeMode) { const all = [net.myPeer || '', ...net.proxies.keys()].sort(), n = Math.max(2, this.arena.cake.crewNow().length + 1); seat = this.arena.cake.seat(all.indexOf(net.myPeer || ''), n); }
    this._dropIn(p, p.team != null ? teamHome(this.world, teamCount(this.teamSize), p.team) : this.world.playerRegion, seat);
    if (this.pots.active) { this.pots._setHp(p); p.potRole = 'guard'; }
    if (this.arena.crumbMode) this.arena.crumb.kit(p); // (1.7: the same for everyone)
    else this._kitOut(p, this.endless ? (net.chefFoods?.length ? net.chefFoods : random3()) : net.loadout?.length === 3 ? net.loadout : random3(), net.utensil);
    this.input.yaw = p.yaw; this.input.pitch = -0.25;
    this.camPivotY = p.pos.y;
    R.joined = true;
    const chef = this.mode === 'chef';
    const what = this.mode === 'crumb' ? 'Last Crumb: last one standing takes the crumb' : this.mode === 'cake' ? 'Save the Cake: splat the bugs before they carry it off' : this.mode === 'rotten' ? 'Gone Rotten: claim the zones, get to the fridge' : this.mode === 'king' ? 'King of the Utensil: grab a Legendary in the middle' : this.mode === 'squads' ? `Squads: ${TEAMS[p.team]?.name || ''}, splat the other team` : chef ? "Chef's Choice: your 3 foods never run out" : 'Drop in and grab food';
    if (this.arena.crumbMode) this.hud.banner('Last Crumb', `Last one standing takes the crumb. First to ${this.arena.crumb.goal} wins`, 2.4);
    else this.hud.banner(`Round ${R.id + 1}`, R.state === 'drop' ? what : this.arena.active ? `Joining: ${what}` : bot ? `Match on: you take over from ${esc(bot.name)}` : 'Dropping in late: watch out below', 2.4);
    this.onMatchEvent?.('joined');
  }
  // Online: could I drop into the current round right now? (the loadout card's Ready button)
  // Cooking Pot Wars: through the pot setup and a while after, while my team's pot stands.
  joinableNow() {
    const R = this.round;
    if (!this.online || !R || R.id < 0 || R.state === 'over' || R.joined || this.player?.alive) return false;
    if (this.arena.cakeMode) { // (1.6.1) any time, while there's room (a bot makes way); more than four of us: turns, one further each round
      const net = this.net, me = net.myPeer || '', all = [me, ...net.proxies.keys()].sort(), turn = (id) => (all.indexOf(id) + Math.max(0, this.round.id)) % all.length; let ahead = this._crewHumans();
      for (const [id, pr] of net.proxies) if (pr.ready && !pr.actor.alive && turn(id) < turn(me)) ahead++;
      return ahead < 4;
    }
    if (this.arena.crumbMode) return this.arena.crumb.phase === 'drop' && !!this.arena.crumb.entry(this.player); // (1.7: the host says who's in; later ones come in between rounds)
    if (this.arena.active) return this.mode !== 'squads' || this.net.squadTeam() != null; // (Squads, King of the Utensil: join any time, everyone respawns; Squads once the host has put me in a team)
    if (this._late() && this.swapBot()) return true; // (1.8)
    if (!this.pots.active) return R.t < LATE_JOIN;
    const pot = this.pots.pots[this.myTeam()];
    return R.t < POT_SETUP + LATE_JOIN && (!pot || pot.alive);
  }
  _late() { return this.round.t >= (this.pots.active ? POT_SETUP + LATE_JOIN : LATE_JOIN); }
  // (1.8) In a public room nobody has to sit a match out: someone who comes in the middle of it takes over from a bot (the
  // one with the most space around it), while there are enough of them and the soap leaves room. The host takes the bot out.
  swapBot() {
    const R = this.round;
    if (!this.net?.open || this.arena.active || R.state !== 'play' || this.tide.r < 24) return null;
    const on = this.actors.filter((a) => a.alive), bots = on.filter((a) => a.isBotProxy || (a.isBot && !a.isRemote));
    if (bots.length < 2) return null;
    let best = null, far = -1;
    for (const b of bots) {
      if (this.pots.active) { const pot = this.pots.pots[b.team]; if (!pot?.alive) continue; }
      if (Math.hypot(b.pos.x - this.tide.x, b.pos.z - this.tide.z) > this.tide.r - 4) continue;
      let near = 60; for (const a of on) if (a !== b && (a.team == null || a.team !== b.team)) near = Math.min(near, a.pos.distanceTo(b.pos));
      if (near > far) { far = near; best = b; }
    }
    return best;
  }
  // (1.8, host) Somebody new is in the round: the bot they came for (the nearest of their team) makes way.
  _makeWay() {
    const R = this.round, late = this._late(), seen = (R.seen ||= new Set());
    for (const a of [this.player, ...[...this.net.proxies.values()].map((pr) => pr.actor)]) {
      if (!a.alive || seen.has(a)) continue;
      seen.add(a); if (!late) continue;
      const bot = this.actors.filter((b) => b.alive && b.isBot && !b.isRemote && (b.team ?? null) === (a.team ?? null)).sort((x, y) => x.pos.distanceToSquared(a.pos) - y.pos.distanceToSquared(a.pos))[0];
      if (!bot) continue;
      this.fx.burst('dust', bot.pos, 1.5); bot.alive = false; bot.respawnAt = 0; bot.hide(); this.brains.delete(bot); this.actors.splice(this.actors.indexOf(bot), 1);
    }
  }
  // My team online: the one I picked, or (letting the game choose) the emptiest one, kept while it has room.
  myTeam() {
    const n = teamCount(this.teamSize);
    if (!n) return null;
    if (this.mode === 'squads') { // (0.54) Squads: the host splits the players evenly (kept once you're in)
      if (this.player?.alive && this.player.team != null && this.player.team < n) return this.player.team;
      const t = this.net?.squadTeam?.();
      if (t != null) return (this.autoTeam = t);
    }
    const pick = this.mode === 'squads' ? -1 : this.net?.teamPick ?? -1;
    if (pick >= 0 && pick < n) return pick;
    const counts = new Array(n).fill(0);
    for (const pr of this.net?.proxies.values() || []) if (pr.ready && pr.actor.team != null && pr.actor.team < n) counts[pr.actor.team]++;
    if (this.autoTeam != null && this.autoTeam < n && counts[this.autoTeam] < this.teamSize) return this.autoTeam;
    return (this.autoTeam = emptiest(counts, n));
  }
  joinNow() { if (this.online) this._lateJoin(); }
  // (1.4.1) Once you've dropped into a round your team is fixed till it ends: a splatted player could pick the winning side.
  teamOpen() { const R = this.round; return !R || R.id < 0 || !R.joined || R.state === 'over'; }
  // Every frame: if I want to play and the round is young enough, drop in.
  _lateJoin() {
    const R = this.round, p = this.player;
    if (!p.alive && R.id >= 0 && this.teamOpen()) p.team = this.myTeam(); // (shared, so the host fills the teams around me)
    if (!this.net.ready || p.alive || R.joined || R.id < 0 || R.state === 'over') return;
    if (this.joinableNow()) this._joinRound();
    else if (this.arena.crumbMode) this.arena.crumb.waiting();
    else if (!R.toldWait) { R.toldWait = true; if (this.arena.cakeMode) this.hud.banner('The crew is full', 'You drop in as soon as there is room. Watch for now.', 3); else this.hud.banner('Round in progress', 'You drop in at the next one. Watch for now.', 3); }
  }
  // (1.6.1) Players in the crew right now (not the bots).
  _crewHumans() { let n = 0; for (const a of this.actors) if (a.alive && !a.isBotProxy && (a.isRemote || a === this.player)) n++; return n; }
  // (host, once a second) Bots fill the crew up to the size the room chose; they make way for players.
  _crewFill() {
    const net = this.net, rs = net.roomSettings(), cake = this.arena.cake; let humans = this.player.alive || net.ready ? 1 : 0;
    for (const pr of net.proxies.values()) if (pr.actor.alive || pr.ready) humans++;
    const want = clamp((rs.team | 0 || 1) - humans, 0, 3), bots = this.actors.filter((a) => a.isBot && !a.isRemote);
    if (bots.length > want) {
      const a = bots.at(-1); cake._loosen(a); this.fx.burst('dust', a.pos, 1.5); a.alive = false; a.hide(); this.brains.delete(a); this.actors.splice(this.actors.indexOf(a), 1);
    } else if (bots.length < want) {
      const a = this.botActors.slice(1).find((b) => !this.actors.includes(b)); if (!a) return;
      a.reset(); a.isBot = true; a.applySkin(randomSkinId()); a.name = this.freeName(); a.team = null; a.kills = 0;
      this._dropIn(a, null, cake.seat((Math.random() * 6) | 0, 6)); this._kitOut(a, randomFoods(3, NOT_CREW), Math.random() < 0.6 ? randomUtensilId() : null);
      this.brains.set(a, new BotBrain(a, this)); this.actors.push(a); cake.perks.enter(a); if (cake.wave > 1) cake.perks.catchUp(a, cake.wave - 1); cake.link.mineAt = this.time + 1;
    }
  }
  // A bot's name nobody here has. (1.9.2: one in four was called Crumb)
  freeName() { const L = BOT_NAMES.filter((n) => !this.actors.some((o) => o.name === n)); return L[(Math.random() * L.length) | 0] || 'Crumb'; }
  _dropIn(a, region, seat = null) {
    const spot = seat || this.world.randomOpenSpot(region, 6);
    a.pos.set(spot.x, spot.y + 30 + rand(0, 7), spot.z);
    a.yaw = Math.atan2(spot.x, spot.z);
    a.gliding = true; a.onGround = false; a.alive = true; a.root.visible = true;
  }

  // Host: the round clock (drop -> play -> over -> next round).
  _hostRound(dt) {
    const R = this.round, net = this.net;
    if (R.id < 0) { // (0.68) the lobby: the match starts once everyone's ready (5 s), or when I say so (3 s)
      // (0.69) ... or 30 s after most of the room (3 players or more) is ready: nobody waits on someone who's away
      const ppl = net.people(), ready = ppl.filter((p) => p.ready).length;
      const why = net.startReq ? 3 : ready === ppl.length ? 1 : net.open || (ppl.length >= 3 && ready * 2 > ppl.length) ? 2 : 0; // (1.8: a public room waits for nobody)
      if (!why) net.lobbyAt = null;
      else if (net.lobbyAt == null || why !== net.lobbyWhy) {
        const at = this.time + [0, net.open && !net.begun ? 2.5 : 5, net.open ? 20 : 30, 3][why]; // (1.8: a new public room starts at once: whoever comes drops in)
        net.lobbyAt = net.lobbyAt == null || why === 2 ? at : Math.min(net.lobbyAt, at); // (everyone ready, or the host: never later than it was)
      }
      net.lobbyWhy = why;
      if (net.lobbyAt != null && this.time >= net.lobbyAt) { net.lobbyAt = null; net.startReq = false; this.beginRound(0, net.resolve(net.nextSettings())); }
      return;
    }
    R.t += dt;
    const alive = this.actors.filter((a) => a.alive).length;
    if (R.state !== 'over' && R.t < (this.pots.active ? POT_SETUP + LATE_JOIN : LATE_JOIN)) this._balanceTeams(); // players drop in early on
    if (R.state === 'drop') {
      if (this.drama.dropDone() || R.t > 12) { R.state = 'play'; R.started = sidesLeft(this); this.state = 'play'; R.playAt = R.t; }
    } else if (R.state === 'play' && this.arena.active) { // (0.54) Squads, King: on the clock
      if (this.arena.decided()) this._roundOver();
    } else if (R.state === 'play') {
      this._tideUpdate(dt);
      if (net.open) this._makeWay(); // (1.8)
      const sides = sidesLeft(this);
      R.started = Math.max(R.started, sides); // late joiners count too
      const h = this._humans();
      // Nobody who wants to play is in this round (they're all out, or just got ready), or a lone
      // Titan has the room to itself while someone waits: a fresh round soon.
      const restart = h.waiting > 0 && (h.inRound === 0 || R.started < 2);
      R.idle = restart ? (R.idle || 0) + dt : 0;
      if (R.started >= 2 && sides <= 1 && !(this.pots.active && this.pots.setup)) this._roundOver();
      else if (R.idle > (h.inRound ? 3 : 5)) this._roundOver(true);
    } else if (R.state === 'over') {
      // (0.69) after every round: play again (the same settings) or a new vote (back to the lobby). It goes as soon
      // as everyone has voted, else when the time's up (0.38: and nobody is watching the round's highlights)
      const v = net.rematchVotes(R.id), all = v.total > 0 && v.voted === v.total && R.t > 1.5 && !R.fresh && !this.watchingReel(); // (0.70: not while someone watches the highlights)
      if (all || (R.t > OVER_FOR && (!this.watchingReel() || R.t > OVER_FOR + REEL_WAIT))) {
        if (v.fresh > v.again) this.toLobby();
        else this.beginRound(R.id + 1, net.nextSettings());
      }
    }
  }
  // Host, early in a round: a player joined a team the bots had already filled. One of that team's
  // bots moves to a team with room (or leaves if every team is full).
  _balanceTeams() {
    const n = teamCount(this.teamSize);
    if (!n) return;
    const members = Array.from({ length: n }, () => []);
    for (const a of this.actors) if (a.team != null && a.team < n && (a.alive || a.respawnAt)) members[a.team].push(a);
    for (let t = 0; t < n; t++) {
      if (members[t].length <= this.teamSize) continue;
      const bot = members[t].find((a) => a.isBot && !a.isRemote);
      if (!bot) continue;
      members[t].splice(members[t].indexOf(bot), 1);
      let to = -1;
      for (let u = 0; u < n; u++) if (members[u].length < this.teamSize && (to < 0 || members[u].length < members[to].length)) to = u;
      if (to < 0) { bot.alive = false; bot.respawnAt = 0; bot.hide(); this.brains.delete(bot); continue; } // no room anywhere
      bot.team = to; bot.color = TEAMS[to].color;
      members[to].push(bot);
      if (this.pots.active) bot.potRole = 'guard';
      const pot = this.pots.active ? this.pots.pots[to] : null;
      const s = pot && pot.placed ? pot.pos.clone().add(new THREE.Vector3(3, 0, 0)) : this.world.randomOpenSpot(teamHome(this.world, n, to), 4);
      bot.pos.set(s.x, s.y + (pot?.placed ? 0.2 : 20), s.z); bot.vel.set(0, 0, 0); bot.gliding = !pot?.placed;
      this.brains.set(bot, new BotBrain(bot, this));
    }
  }
  _roundOver(fresh = false) {
    const R = this.round;
    if (this.arena.active && !fresh) return this._arenaOver();
    const team = !fresh && this.teamSize > 1 ? winningTeam(this) : null;
    const w = fresh ? null : this.actors.find((a) => a.alive && (team == null || a.team === team)) || null;
    const tName = team != null ? TEAMS[team].name : null;
    if (fresh) this.noteCut(); // (1.4.1: while it's still being played: nobody got coins when everyone who plays was splatted)
    R.state = 'over'; R.t = fresh ? OVER_FOR - 3 : 0; R.winner = tName || (w ? w.name : ''); R.fresh = fresh;
    this.state = 'over';
    this._showRoundOver(w, fresh, tName);
  }
  // (1.3.8) Online, a round can stop before its end: the host left, or took everyone back to the lobby. Nobody got any
  // coins for it. noteCut: how I was doing, noted while everyone's bots are still there (they go with the host): my
  // place, my place by splats, how many sides were left. cutShort: the round is gone: coins by that note (main.js).
  noteCut() {
    const R = this.round, P = this.player, A = this.arena;
    if (!this.online || !P || !R || R.id < 0 || R.state !== 'play' || this.cut?.id === R.id || (this.maxSides < 2 && !A.active && !this.pots.active)) return; // (1.4.1: nobody to play against: nothing to pay)
    const n = this.aliveCount();
    const place = A.king || A.crumbMode ? Math.max(1, A.ranking().findIndex((r) => r.actor === P) + 1) : A.active ? 2 : P.alive ? Math.max(2, n) : P.placement || n + 1;
    this.cut = { id: R.id, place, top: this.topChef.rank(P), sides: sidesLeft(this) };
  }
  cutShort() {
    this.noteCut();
    const C = this.cut; this.cut = null;
    if (C && C.id === this.round?.id) { if (this.arena.cakeMode && this.round.joined && !this.arena.cake.result) this.arena.cake.settle(); this.onMatchEvent?.('cut', C); } // (1.6.1: how far we got)
  }
  // (0.86) Online: the host left mid-game and I host now; their bots left with them: a fresh round in 3 s.
  // (1.3.8) Only one side was left without the host: that one won it. True: it's over like any other round.
  hostTookOver() {
    if (this.round.state === 'over' && this.round.id >= 0) { this.cutShort(); return true; } // (1.9.2) between rounds: who won and the vote stay up, and it goes on from there
    if (this.round.state === 'play' && this.cut?.id === this.round.id && this.cut.sides === 1 && this.maxSides > 1 && !this.arena.active) { this.cut = null; this._roundOver(); return true; }
    if (this.arena.cakeMode && this.round.state !== 'over' && !this.arena.cake.result) { this.cut = null; this.arena.cake.takeOver(); return true; } // (1.6.1: Save the Cake goes on as it was)
    if (this.arena.crumbMode && this.round.state !== 'over') { this.cut = null; this.arena.crumb.takeOver(); return true; } // (1.7)
    this.cutShort();
    Object.assign(this.round, { state: 'over', t: OVER_FOR - 3, winner: '', fresh: true });
    this.state = 'over';
    return false;
  }
  // (0.38) Someone in the room (me too) is watching the round's highlight reel.
  watchingReel() {
    return !!this.highlights.playing?.live || [...(this.net?.proxies.values() || [])].some((pr) => pr.watching);
  }
  _showRoundOver(w, fresh, tName = null) {
    if (fresh) this.cutShort(); // (1.3.8)
    if (!fresh) this.highlights.onOver(); // (the last splat won it)
    if (!fresh) { // coins for the round (main.js pays the players who played it)
      const P = this.player;
      const won = tName ? P?.team != null && TEAMS[P.team]?.name === tName : !!w && w === P;
      this.onMatchEvent?.('roundOver', { won, placement: won ? 1 : P?.alive ? 2 : P?.placement || this.actors.length, winner: w, team: tName }); // (0.70: who won, for the winner screen)
    }
    if (fresh) this.hud.banner('New round', 'Everyone who plays drops in · 3 s', 2.6);
    else if (tName) {
      if (this.player?.team != null && TEAMS[this.player.team]?.name === tName) this.hud.banner("Chef's Kiss!", `${tName} wins · next round in ${OVER_FOR} s`, 4);
      else this.hud.banner('Round over', `${tName} wins · next round in ${OVER_FOR} s`, 4);
    }
    else if (w && w === this.player) this.hud.banner("Chef's Kiss!", `Last Bite Standing · next round in ${OVER_FOR} s`, 4);
    else this.hud.banner('Round over', `${w ? esc(w.name) : 'Nobody'} took the Last Bite · next round in ${OVER_FOR} s`, 4);
  }
  // Seconds until the next round (online, between rounds), or null.
  nextRoundIn() {
    return this.online && this.round?.state === 'over' ? Math.max(0, Math.ceil(OVER_FOR - this.round.t)) : null;
  }
  // Everyone else: follow the host's round (rd) and settings (rs).
  _followRound(dt) {
    const net = this.net, rd = net.hostRound, rs = net.hostSettings;
    if (!rd && net.hostLobby?.phase === 0 && this.round.id >= 0) { this.toLobby(); return; } // (0.68) the host took the room back to the lobby
    if (!rd || !rs) return;
    const [id, st, tx, tz, tr, phase, mode, t, winner, rt, toX, toZ, toR, fresh, playAt, s0, s1, sides, fin, match] = rd;
    const came = id !== this.round.id || match !== this.round.match; // (1.4.1: new here)
    if (came) this.beginRound(id, rs);
    this.round.playAt = playAt; this.round.score = [s0, s1]; // (0.54: the arena clock and the Squads scores)
    if (!this.arena.crumbMode) { // (1.7: that one closes by its own clock, brawl.js)
    const prevMode = this.tide.mode;
    Object.assign(this.tide, { x: tx, z: tz, r: tr, phase, mode, t, dps: tideDps(phase, mode) }); // (0.44: its damage rate too)
    if (!this._hasTide()) this.tide.to = null;
    else if (toR !== undefined) { // (where it's heading, or where it goes next)
      const to = (this.tide.to ||= { x: 0, z: 0, r: 0 });
      to.x = toX; to.z = toZ; to.r = toR;
      if (st === 'play' && mode === 'wait' && t <= DROP_BEFORE && t > DROP_BEFORE - 3 && this.tide.dropped !== phase) { this.tide.dropped = phase; this._groceryNotice(); } // (the food itself comes from the host)
    }
    this.maxSides = Math.max(this.maxSides, sides); // (0.95: as the host has it, for whoever joined late)
    this._setFinal(!!fin);
    if (prevMode === 'wait' && mode === 'shrink' && toR !== undefined) {
      this.sfx.play('tide', null, 0.7);
      if (this.player?.alive) this.hud.banner('The Soap Tide is rising', 'Follow the blue bubble', 2);
    }
    this.world.setTide(tx, tz, tr);
    }
    const R = this.round;
    R.t = rt;
    if (st !== R.state) {
      if (st === 'over' && fresh) this.noteCut(); // (1.4.1, see _roundOver)
      R.state = st; this.state = st; R.fresh = !!fresh; R.winner = winner || ''; // (1.9.2: no vote while a round nobody won starts again)
      if (came && st === 'over' && !fresh) return; // (1.4.1) I came in after it had ended: "Nobody survived!" was wrong, and I wasn't in it
      const tName = this.teamSize > 1 && TEAMS.some((T) => T.name === winner) ? winner : null;
      if (st === 'over' && this.arena.active && !fresh) this._arenaOver(winner);
      else if (st === 'over') this._showRoundOver(fresh ? null : this.actors.find((a) => a.name === winner && a.alive) || (winner === this.player.name && this.player.alive ? this.player : null), !!fresh, fresh ? null : tName);
    }
  }
  // (0.54) An online Squads or King round ends (the host decided: the clock ran out): who won, coins.
  _arenaOver(name = null) {
    const R = this.round, rank = this.arena.ranking(), P = this.player;
    if (this.arena.cakeMode) { // (1.6.1) no cake left: how far the crew got
      const C = this.arena.cake;
      if (this.net?.isHost) { R.state = 'over'; R.t = 0; R.winner = ''; R.fresh = false; }
      this.state = 'over'; C.link.final(); if (!C.result) C.settle(); C.announce();
      return;
    }
    if (this.arena.rottenMode) { // (0.79) Gone Rotten: a side wins (the host says which)
      const win = name ?? (this.arena.rot.winner === 'fresh' ? ROT_SIDES[0] : ROT_SIDES[1]);
      this.arena.rot.winner ||= win === ROT_SIDES[0] ? 'fresh' : 'rotten'; // (0.97: a guest's game knows it too)
      if (this.net?.isHost) { R.state = 'over'; R.t = 0; R.winner = win; R.fresh = false; }
      this.state = 'over';
      this.highlights.onOver();
      const won = !!P && win === ROT_SIDES[P.rotten ? 1 : 0];
      this.onMatchEvent?.('roundOver', { won, placement: won ? 1 : 2, winner: null, team: win, draw: false });
      const what = win === ROT_SIDES[0] ? 'The Fresh are safe in the fridge' : 'Everyone has gone Rotten';
      if (won) this.hud.banner("Chef's Kiss!", `${what} · next round in ${OVER_FOR} s`, 4);
      else this.hud.banner('Round over', `${what} · next round in ${OVER_FOR} s`, 4);
      return;
    }
    const top = rank[0], draw = !this.arena.crumbMode && rank.length > 1 && top.score === rank[1].score;
    const win = name ?? (draw ? '' : top?.name || '');
    if (this.net?.isHost) { R.state = 'over'; R.t = 0; R.winner = win; R.fresh = false; }
    this.state = 'over';
    this.highlights.onOver();
    const won = !!win && (this.arena.squads ? TEAMS[P?.team]?.name === win
      : win === P?.name && (top?.actor === P || !rank.some((r) => r.actor !== P && r.name === win))); // (0.86: two "Titan"s both won)
    const place = Math.max(1, rank.findIndex((r) => (this.arena.squads ? r.team === P?.team : r.actor === P)) + 1);
    this.onMatchEvent?.('roundOver', { won, placement: won ? 1 : this.arena.squads ? 2 : place, winner: this.arena.squads ? null : top?.actor || null, team: this.arena.squads && win ? win : null, draw: !win }); // (0.70: for the winner screen)
    if (this.arena.crumbMode) { this.hud.banner(won ? "Chef's Kiss!" : 'Match over', `${won ? 'The last crumb is yours' : `${esc(win || 'Nobody')} took the last crumb`} · next match in ${OVER_FOR} s`, 4); return; } // (1.7)
    const sc = this.arena.squads ? `${rank[0].score}–${rank[1].score}` : `${top?.score ?? 0} splats`;
    if (won) this.hud.banner("Chef's Kiss!", `${this.arena.squads ? `${esc(win)} wins ${sc}` : `You're King of the Utensil · ${sc}`} · next round in ${OVER_FOR} s`, 4);
    else this.hud.banner(win ? 'Round over' : "Time's up", `${win ? `${esc(win)} ${this.arena.squads ? `wins ${sc}` : `is King of the Utensil · ${sc}`}` : 'A draw'} · next round in ${OVER_FOR} s`, 4);
  }

  // Swap the arena (between matches, or when an online room plays another map). Returns true if it changed.
  setMap(id) {
    if (!MAPS[id] || this.world.mapId === id) return false;
    this.projectiles.reset(); this.items.reset(); this.surface.reset(); this.abilities.reset();
    this.clearSpikes();
    this.world.dispose();
    this.world = new World(this.scene, this.renderer, this.quality, id);
    this.items.setSpawners(this.world.spawnPoints, this.world.small?.food);
    this.onMapChange?.(id);
    if (this.online) this.net?.room?.grace?.(8000); // (2.0: the others are building too)
    return true;
  }

  // (0.44) Is this game in charge of what happens to (or is dropped by) this Titan? Offline always;
  // online a Titan's own game, the host for its bots and for what nobody owns.
  authFor(a) {
    if (!this.online) return true;
    if (!a) return !!this.net?.isHost;
    return !a.isRemote && (a === this.player || !!this.net?.isHost);
  }

  async stopOnline() {
    const net = this.net;
    this.net = null; this.online = false; this.state = 'menu'; // (1.4.1: nothing is decided any more while the others go)
    if (net) await net.leave();
    this.actors = this.botActors;
  }
  // ------------------------------------------------------------------ finding players (0.5)
  // Sniff: for 3 s, point at the 4 nearest Titans that made noise in the last 6 s.
  // Quiet Titans (standing still, walking, hiding in a bush) never show up.
  sniff() {
    if (this.time < (this.sniffReadyAt || 0)) return;
    this.sniffReadyAt = this.time + 10;
    this.sniffUntil = this.time + 3;
    this.sfx.play('sniff');
  }
  // Direction markers for the HUD: nearest noisy enemies.
  noiseMarkers() {
    const p = this.player;
    if (!p || !p.alive) return [];
    const now = this.time, out = [];
    const sniffing = now < (this.sniffUntil || 0);
    for (const o of this.actors) {
      if (o === p || !o.alive) continue;
      const age = now - o.noiseAt, d = o.pos.distanceTo(p.pos);
      if (sniffing && age < 6) out.push({ actor: o, dist: d, strength: 1, sniff: true });
      else if (age < 1.2 && d < 75) out.push({ actor: o, dist: d, strength: 1 - age / 1.2, sniff: false });
    }
    out.sort((a, b) => a.dist - b.dist);
    return out.slice(0, sniffing ? 4 : 6);
  }

  // (1.6) Foods that never run out: Chef's Choice, Save the Cake.
  get endless() { return this.mode === 'chef' || this.mode === 'cake'; } // (2.0: no more in Last Crumb: food lies about there, as in Classic)
  // (1.6) Everything food can hit: the Titans, and in Save the Cake the bugs too (the list is made once a step).
  get targets() {
    if (!this.arena.cakeMode) return this.actors;
    if (this.targetsAt !== this.time) { this.targetsAt = this.time; this.targetList = [...this.actors, ...this.arena.cake.targets()]; }
    return this.targetList;
  }
  // ------------------------------------------------------------------ targeting helpers
  // Cooking Pot Wars: same team (nobody is a teammate in the other modes)
  teammates(a, b) {
    if (this.arena.cakeMode) return !!a && !!b && a !== b && !a.isBug === !b.isBug; // (1.6: all the Titans together, against all the bugs)
    if (this.arena.rottenMode) return !!a && !!b && a !== b && !!a.rotten === !!b.rotten; // (0.79: Gone Rotten: the Fresh together, the Rotten together)
    return this.teamSize > 1 && !!a && !!b && a !== b && a.team != null && a.team === b.team;
  }
  // (1.4.2) Who is spared what food does besides its damage (a freeze, a shove, a slow, a trip): a Titan who's just back in
  // (PROTECTED), and others before the pots are down. by: whose food it is; left out, the one at work right now (hitBy: set
  // while a throw lands). Nobody's (the stove, your own hop): it always counts. (1.4.5) Your own team is not spared: their food
  // freezes, slows, trips, pushes and burns you like anyone's; only its damage isn't for you (damage(), damageShield()).
  spared(a, by = this.hitBy) {
    if (!by || by === a) return false;
    if (this.arena.cakeMode && !a.isBug && (!by.isBug || a.jelly)) return true; // (1.6: with so much food about, your friends' does nothing to you)
    return this.time < (a.spawnShieldUntil || 0) || (this.pots.active && this.pots.setup);
  }
  // (1.6) The same for one Titan's food: online, someone else's does nothing to my copy of a bug (their own game says what it does).
  targetsFor(by) { return this.arena.cakeMode && this.authFor(by) ? this.targets : this.actors; }
  nearestEnemy(a, range, from = a.pos) {
    let best = null, bd = range;
    for (const o of this.targets) {
      if (o === a || !o.alive || this.teammates(a, o)) continue;
      const d = o.pos.distanceTo(from);
      if (d < bd && hasLineOfSight(_o.copy(from).setY(from.y + 1), o.center(_c))) { bd = d; best = o; }
    }
    return best;
  }
  // Chili lock-on: the enemy closest to the crosshair inside a 15 degree cone, within 45 m.
  lockTarget(a) {
    if (a.isBot) return a.botTarget;
    let best = null, bestAng = 0.26;
    const eye = a.headPos(_o);
    for (const o of this.targets) {
      if (o === a || !o.alive || this.teammates(a, o)) continue;
      _d.subVectors(o.center(_c), eye);
      const dist = _d.length();
      if (dist > 45) continue;
      const ang = Math.acos(clamp(_d.dot(a.aimDir) / dist, -1, 1));
      if (ang < bestAng && hasLineOfSight(eye, _c)) { bestAng = ang; best = o; }
    }
    return best;
  }

  // ------------------------------------------------------------------ pineapple spike fields
  addSpikeField(pos, r, dur, dps, owner) {
    const n = 22, group = new THREE.InstancedMesh(this.spikeGeo, this.spikeMat, n); // (0.98: one draw a field; it was one a spike, and a barrage of them a hundred)
    group.position.copy(pos); group.castShadow = false;
    group.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), r + 2);
    group.userData.all = [];
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, d = Math.sqrt((i + 0.5) / n) * r;
      group.userData.all.push([Math.cos(a) * d, Math.sin(a) * d, rand(-0.25, 0.25), rand(-0.25, 0.25), rand(0.7, 1.3)]);
    }
    this.scene.add(group);
    this.spikes.push({ pos: pos.clone(), r, until: this.time + dur, born: this.time, dps, owner, group, acc: new Map() });
  }
  clearSpikes() { for (const z of this.spikes) { this.scene.remove(z.group); z.group.dispose(); } this.spikes.length = 0; }
  _spikeStep(dt) {
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const z = this.spikes[i];
      const age = this.time - z.born, left = z.until - this.time;
      const k = Math.min(1, age / 0.15) * Math.min(1, left / 0.4);
      if (z.k !== k) { // (growing or going down)
        z.k = k;
        z.group.userData.all.forEach(([x, y, rx, rz, h], j) => { _spike.position.set(x, 0.8 * k * h, y); _spike.rotation.set(rx, 0, rz); _spike.scale.set(1, Math.max(0.01, k * h), 1); _spike.updateMatrix(); z.group.setMatrixAt(j, _spike.matrix); });
        z.group.instanceMatrix.needsUpdate = true;
      }
      if (left <= 0) { this.scene.remove(z.group); z.group.dispose(); this.spikes.splice(i, 1); continue; }
      for (const a of this.targetsFor(z.owner)) {
        if (!a.alive || Math.abs(a.pos.y - z.pos.y) > 1.5 || Math.hypot(a.pos.x - z.pos.x, a.pos.z - z.pos.z) > z.r || this.spared(a, z.owner)) continue;
        const acc = (z.acc.get(a) || 0) + z.dps * dt;
        if (acc >= 4) { this.damage(a, acc, z.owner === a ? null : z.owner, 'pineapple'); z.acc.set(a, 0); } else z.acc.set(a, acc);
        this.abilities.slow(a, 'spikefield', 0.15, 0.3); // (1.4.2: once: it stacked up to half speed at once, and slowed the wet too)
      }
    }
  }

  _blobShadows() {
    let n = 0;
    const dyn = this.quality.dynamicShadows;
    const place = (x, y, z, s) => {
      if (n >= 128) return;
      this._m.makeScale(s, 1, s).setPosition(x, y + 0.04, z);
      this.blobs.setMatrixAt(n++, this._m);
    };
    if (!dyn) {
      for (const a of this.actors) {
        if (!a.alive) continue;
        const gy = groundHeight(a.pos.x, a.pos.z, a.pos.y + 0.3);
        const h = a.pos.y - gy;
        if (h < 40) place(a.pos.x, gy, a.pos.z, 1.5 * clamp(1 - h / 30, 0.35, 1));
      }
    }
    if (this.arena.cakeMode) this.arena.cake.swarm.shadows(place); // (1.6)
    const cam = this.camera.position;
    for (const it of this.items.list) if (!it.vel && it.pos.distanceToSquared(cam) < 70 * 70) place(it.pos.x, it.pos.y, it.pos.z, 1.3);
    this.blobs.count = n;
    sendFirst(this.blobs.instanceMatrix, n);
  }

  aliveCount() { return this.actors.filter((a) => a.alive).length; }
  // (0.89) Something the player did, for the daily challenges (not in the Test World).
  // (2.1) A gimmick of a small map's is set off: in Last Crumb, or stood in the Test World.
  setOff(what, arg) { return this.sandbox.active ? this.sandbox.trigger(what, arg) : this.arena.crumb.trigger(what, arg); }
  stat(name, n = 1) { if (!this.sandbox.active && n > 0) this.onStat?.(name, n); }
  // (0.89) A splat by the player: the stats, and splats in a row (each within 5 s of the last: a double, a
  // triple, a quad, a food frenzy) or the Titan who splatted you splatted back (revenge), with bonus coins.
  // (0.95) Returns it for feel.splat, which shows it.
  _mySplat(victim, foodId) {
    const P = this.player, now = this.time;
    this.stat('splats'); this.stat(`food:${foodRoot(foodId === 'roast' ? victim?.burnFood || 'chili' : foodId)}`); // (0.95: roasted: by the food that lit them)
    const dist = victim && P ? victim.pos.distanceTo(P.pos) : 0, shot = this.highlights.lastHit?.get(victim);
    if (dist >= 30) this.stat('far');
    const S = this.streak || (this.streak = { n: 0, at: -99 });
    S.n = now - S.at < 5 ? S.n + 1 : 1; S.at = now;
    const CALLS = [null, null, 'DOUBLE SPLAT!', 'TRIPLE SPLAT!', 'QUAD SPLAT!', 'FOOD FRENZY!'];
    let call = S.n >= 2 ? CALLS[Math.min(S.n, 5)] : null, bonus = 10 * (S.n - 1), revenge = false;
    if (S.n === 2) this.stat('streak');
    if (P && victim && P.nemesis === victim) { // (the one who got you)
      P.nemesis = null;
      if (!call) { call = 'REVENGE!'; revenge = true; bonus = 15; }
    }
    if (this.sandbox.active) bonus = 0;
    if (bonus > 0) this.wallet?.earn(bonus);
    return { victim, foodId, streak: S.n, call, revenge, bonus, last: false, dist, bank: shot && shot.by === P ? shot.bank || 0 : 0 };
  }
  // (0.89) How tense the match is, for the music: 0 dropping in, 1 the fight is on, 2 the end (the last
  // few Titans, the last of the Soap Tide, the last minute on the clock, the last pots, the last zone)
  musicIntensity() {
    if (this.state !== 'play' && this.state !== 'over') return 0;
    if (this.sandbox.active) return 0;
    if (this.arena.active) {
      if (this.arena.cakeMode) return this.arena.cake.tension();
      if (this.arena.crumbMode) return this.arena.crumb.tension();
      if (this.arena.rottenMode) return this.arena.rot.claimed >= ROT.zones - 1 || this.arena.freshLeft() <= 2 ? 2 : 1;
      return this.arena.timeLeft() < 60 ? 2 : 1;
    }
    if (this.pots.active) return this.pots.pots.filter((p) => p.alive || p.carried).length <= 2 && !this.pots.setup ? 2 : 1;
    const T = this.tide;
    return this.aliveCount() <= 3 || (T.r < 300 && T.phase >= TIDE_PHASES.length - 1) ? 2 : 1;
  }
  // opts.mode 'chef' = Chef's Choice: every Titan brings as many foods as you picked (1 to 4) with endless ammo, and no food spawns.
  // opts.team: team size (1 Solo, 2 Duos, 3 Trios, 4 Squads); opts.myTeam: the team you picked (-1: any).
  newMatch(withPlayer, opts = {}) {
    this.matchNo = (this.matchNo || 0) + 1; // (0.86) which match a late timer belongs to
    this.highlights.stop(); // (a reel playing ends first)
    this.mode = cleanMode(opts.mode);
    this.teamSize = withPlayer || ARENA_MODES.has(this.mode) ? cleanSize(opts.team, this.mode) : 1;
    this.arena.start(this.mode);
    this._newTide();
    this.sandbox.stop();
    if (opts.potMenu?.length) this.potMenu = opts.potMenu;
    const nT = teamCount(this.teamSize);
    const chef = this.mode === 'chef';
    this.actors = this.botActors;
    if (CREW[this.mode]) this._few(opts.crew);
    this.surface.reset(); this.projectiles.reset(); this.items.reset(); this.fx.clear(); this.abilities.reset();
    this.world.resetRound(); this.camfx.reset(); this.ghosts.clear(); this.feel.reset(); this.drama.reset(); this.streak = null;
    this.actors[0].nemesis = null; // (0.96: last match's; the bots have new names)
    this.hud.clearFeed();
    this.utensils.reset();
    this.slickAt = 0;
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const spots = [];
    this.brains.clear();
    this.actors.forEach((a, i) => {
      a.reset();
      a.isBot = !(withPlayer && i === 0);
      a.applySkin(a.isBot ? randomSkinId() : this.playerSkin);
      a.name = withPlayer && i === 0 ? 'You' : names[i];
    });
    if (this.arena.cakeMode) this.arena.cake.begin(); // (1.6: the cake first: the Titans land round it)
    if (this.arena.crumbMode) { this.arena.crumb.begin(); this.arena.crumb.seatAll(); } // (1.7)
    // teams first: each starts together in its own home patch
    assignTeams(this.actors, this.teamSize, withPlayer && opts.myTeam >= 0 && opts.myTeam < nT ? new Map([[this.actors[0], opts.myTeam]]) : new Map());
    this.actors.forEach((a, i) => {
      let p;
      for (let k = 0; k < 30; k++) {
        p = this.world.randomOpenSpot(a.team != null ? teamHome(this.world, nT, a.team) : withPlayer && i === 0 ? this.world.playerRegion : null, a.team != null ? 4 : 6);
        if (spots.every((s) => s.distanceTo(p) > (a.team != null ? 5 : 22))) break;
      }
      if (this.arena.cakeMode) p = this.arena.cake.seat(i, this.actors.length);
      if (this.arena.crumbMode) p = this.arena.crumb.seatOf(a);
      spots.push(p);
      a.pos.set(p.x, p.y + (this.world.small ? 16 : 30) + rand(0, 7), p.z);
      a.yaw = Math.atan2(p.x, p.z); // face roughly toward the centre
      a.gliding = true; a.onGround = false;
      if (this.arena.crumbMode) this.arena.crumb.kit(a);
      else if (!this.endless) a.give('tomato', 2);
      else if (!a.isBot && opts.loadout?.length) a.giveLoadout(opts.loadout);
      else a.giveLoadout(randomFoods(withPlayer && opts.loadout?.length || 3, this.mode === 'cake' && a.isBot ? NOT_CREW : null));
      if (this.arena.crumbMode) { /* (1.7: none in the first round) */ }
      else if (!a.isBot && opts.utensil) this.utensils.give(a, opts.utensil);
      else if (a.isBot && this.endless && Math.random() < 0.6) this.utensils.give(a, randomUtensilId());
      if (a.isBot) this.brains.set(a, new BotBrain(a, this)); // skill from the bot difficulty (botLevel)
    });
    this.player = withPlayer ? this.actors[0] : null;
    if (this.player) {
      this.input.yaw = this.player.yaw; this.input.pitch = -0.25;
      this.camPivotY = this.player.pos.y;
    }
    Object.assign(this.tide, { x: 0, z: 0, r: 330, dps: 2, phase: 0, mode: 'wait', t: TIDE_PHASES[0].wait });
    this._nextCircle();
    this.world.setTide(0, 0, 330);
    this.clearSpikes();
    this.items.fillSpawners(this.time);
    this.state = 'drop'; this.stateT = 0;
    this.endAt = 0; this.winner = null;
    this.spectator.reset();
    if (this.mode === 'pots') this.pots.start(); else this.pots.clear();
    this.highlights.start();
    if (this.arena.cakeMode) this.highlights.stopRecording(); // (1.6: no reel: there's no last splat to show)
    this.onMatchEvent?.('start');
    if (this.mode === 'sandbox' && withPlayer) { this.sandbox.start(); return; }
    if (withPlayer && this.mode === 'squads') this.hud.banner(`Squads · ${TEAMS[this.player.team].name}`, 'Two teams, 4 minutes: the team with the most splats wins. You respawn', 3.4);
    else if (withPlayer && this.mode === 'king') this.hud.banner('King of the Utensil', 'Two Legendary utensils land in the middle. Most splats in 4 minutes wins. You respawn', 3.4);
    else if (withPlayer && this.mode === 'rotten') this.hud.banner('Gone Rotten', `Someone turns Rotten soon. Stay Fresh, claim ${ROT.zones - 1} zones (two are open at a time), then get into the fridge. Caught? You hunt with them`, 4);
    else if (withPlayer && this.mode === 'crumb') this.hud.banner('Last Crumb', `Last one standing takes the crumb. First to ${this.arena.crumb.goal} wins`, 3);
    else if (withPlayer && this.mode === 'cake') this.hud.banner('Save the Cake', 'The bugs are coming for it. Splat them before they carry it off', 3);
    else if (withPlayer && nT && this.mode !== 'pots') this.hud.banner(`${TEAMS[this.player.team].name}`, `${{ 2: 'Duos', 3: 'Trios', 4: 'Quads' }[this.teamSize]}: stick with your team. Last team standing wins`, 3.4);
    else if (withPlayer && this.mode !== 'pots') this.hud.banner(chef ? "Chef's Choice" : 'Drop in!', chef ? `Your ${opts.loadout?.length === 1 ? 'food never runs' : 'foods never run'} out. Food doesn't heal: grab the green crosses` : 'Steer your napkin glider onto the counter', chef ? 2.4 : 1.8);
  }

  // (1.6) A mode for a few: only so many Titans, the rest stay out of sight. n: how many (left out: the usual).
  _few(n) {
    const [lo, hi, usual] = CREW[this.mode]; this.crewSize = clamp(n | 0 || usual, lo, hi);
    this.actors = this.botActors.slice(0, this.crewSize);
    for (const a of this.botActors.slice(this.crewSize)) { a.reset(); a.alive = false; a.respawnAt = 0; a.hide(); }
  }

  // ------------------------------------------------------------------ combat API used by foods
  // opts.dot: (0.95) fire doing its work: whoever lit it did it (the number, the splat), but it's no blow: no
  // flinch, no sound, nothing knocked loose, no fight for the spectator's camera to turn to.
  damage(target, amount, attacker, foodId, opts = {}) {
    if (target.isBug) return this.arena.cake.hurt(target, amount, attacker, foodId, opts); // (1.6)
    if (!target.alive || amount <= 0 || this.state === 'over') return 0;
    const CR = this.arena.crumbMode ? this.arena.crumb : null; if (CR?.quiet()) return 0; // (1.7: nothing hurts between rounds)
    if (this.arena.cakeMode && (target.jelly || (attacker && !attacker.isBug))) { // (1.6: no Titan's food hurts a Titan here, not even its own; on a friend stuck in jelly it breaks the jelly)
      if (target.jelly && attacker && attacker !== target) this.arena.cake.crack(target, attacker, amount);
      return 0;
    }
    if (this.teammates(target, attacker) || (this.pots.active && this.pots.setup)) { // never your own team; nobody before the pots are down
      // (1.4.5: online, a teammate's game still hears of my carrot, berry or grape: what else it does to them)
      if (this.online && target.isRemote && opts.shot && !opts.claimed && SHOOTER_DECIDES.has(foodId) && this.authFor(attacker)) this.net.claimHit(target, attacker, foodId, 0);
      return 0;
    }
    if (this.arena.rottenMode && target.rotten) { // (0.79) Gone Rotten: food knocks the Rotten back and slows them (0.97: and it hurts them)
      if (attacker && attacker !== target && !opts.claimed && !opts.dot && amount >= 8 && this.time > (target.bonkAt || 0)) {
        target.bonkAt = this.time + 0.35;
        _v.set(target.pos.x - attacker.pos.x, 0, target.pos.z - attacker.pos.z).normalize().multiplyScalar(Math.min(6, 2 + amount * 0.15)).setY(1.8); // (0.80: a smaller shove, a shorter slow)
        if (!this.spared(target, attacker)) { target.knock(_v); target.addSticky(0.2, 0.7); }
      }
    }
    if (this.arena.rottenMode && !opts.claimed) amount = this.arena.rot.hit(target, attacker, foodId, amount);
    if (!opts.claimed) amount *= this.dmgScale;
    // (0.48) a carrot, a berry, a grape online: the thrower's game decides the hit (see SHOOTER_DECIDES)
    if (this.online && attacker && !opts.claimed && opts.shot && SHOOTER_DECIDES.has(foodId)) { // (the food itself hitting: a zone or blast from it is decided as usual)
      if (attacker.isRemote && !target.isRemote) return 0; // (their copy of it here: their game says if it hit me)
      if (target.isRemote && this.authFor(attacker)) this.net.claimHit(target, attacker, foodId, amount, opts.head);
    }
    if (!opts.dot) this._action(target, attacker);
    if (amount >= 20 && attacker && !opts.dot && foodId !== 'blueberry' && this.time >= (target.spawnShieldUntil || 0)) target.squashAt = this.time; // (0.95) it squashes them for a moment (actors.js)
    const fin = (this.finalBite && attacker && attacker !== target ? FINAL_DMG : 1) * (attacker?.topChef && attacker !== target ? TOP_DMG : 1); // (0.95: the last two sides: every hit counts for more. 1.3.6: so do the Top Chef's. Theirs to add, online)
    if (target.isRemote) { // online: that player's own game decides; we only show our hit
      amount *= fin; if (CR && attacker) { amount = CR.perks.hit(target, attacker, foodId, amount, opts); CR.perks.sting(target, attacker, foodId, amount, opts); } // (1.7)
      logHit(target, attacker, amount, foodId, this.time); // (0.95)
      this.highlights.onDamage(target, attacker, amount, foodId, opts); // (as it showed here, for the highlights)
      const m = attacker && !opts.dot ? modify(target, amount, foodId, { head: !!opts.head, time: this.time }) : null; // (0.95: a combo: only the callout, their game adds the damage)
      if (m?.combo) this._combo(target, attacker, m.combo);
      if (attacker === this.player) {
        this.feel.hit({ target, amt: amount, foodId, head: !!opts.head, killed: false, dot: !!opts.dot });
        this.stat('damage', amount); if (opts.head) this.stat('direct'); // (0.89)
        this.drama.dealt(target, amount, foodId, opts);
      }
      return amount;
    }
    let amt = amount * fin; if (CR && attacker) amt = CR.perks.hit(target, attacker, foodId, amt, opts); // (1.7)
    if (this.arena.rottenMode && target === this.arena.rot.last) amt *= LAST.resist; // (0.97: the last one Fresh is tougher)
    if (this.time < (target.spawnShieldUntil || 0) && attacker && attacker !== target) { if (!opts.dot) this.floatText(target, 'PROTECTED', 'immune'); return 0; } // (0.54: just respawned)
    if (attacker && attacker !== target && !opts.dot) this.arena.onHit(target, attacker); // (King of the Utensil: a hit on a helpless holder knocks the Legendary loose)
    if (target.channel && !ENV.has(foodId)) this.abilities.cancelChannel(target, true); // a hit stops a teleport wind-up
    if (this.sandbox.active && this.sandbox.god && target === this.player) return 0; // (the Test World's god mode)
    if (attacker && attacker !== target && !opts.dot) { // (0.95) two foods that work together (combat.js)
      const m = modify(target, amt, foodId, { head: !!opts.head, time: this.time });
      amt = m.amt;
      if (m.broke) this._iceBreaks(target);
      if (m.combo) this._combo(target, attacker, m.combo);
    } else if (target.isFrozen() && !ENV.has(foodId)) { target.frozenUntil = 0; this._iceBreaks(target); } // (your own: the ice breaks, no more)
    if (FIRE.has(foodId) || opts.fire) { // (1.3.6) fire stops at 1 health: only a hit (or the soap) finishes you
      const left = target.glaze + target.hp - 1;
      if (amt >= left) {
        if (target === this.player && !(this.time - this.charAt < 30)) { this.charAt = this.time; this.hud.toast("Fire can't finish you: 1 health left"); }
        if (left <= 0) return 0;
        amt = left;
      }
    }
    target.takeDamage(amt);
    logHit(target, attacker, amt, opts.dot ? 'roast' : foodId, this.time); // (0.95)
    if (this.sandbox.active) this.sandbox.onDamage(target, amt);
    if (attacker && attacker !== target && !opts.dot) { target.lastHitBy = attacker; target.lastHitFood = foodId; target.lastHitAt = this.time; }
    if (!ENV.has(foodId)) { target.bodySplat?.(foodId, attacker, amt >= 30); target.flinch?.(attacker, amt); } // (0.92) and it splats on them (0.93: and they flinch)
    if (!opts.dot) this.highlights.onDamage(target, attacker, amt, foodId, opts); // (the reels show the throw that lit it)
    const byPlayer = this.player && attacker === this.player && target !== attacker;
    if (byPlayer) {
      this.feel.hit({ target, amt, foodId, head: !!opts.head, killed: target.hp <= 0, dot: !!opts.dot }); // (a splat gets its own punch: kill())
      this.stat('damage', amt); if (opts.head) this.stat('direct'); // (0.89)
      this.drama.dealt(target, amt, foodId, opts);
    }
    if (target === this.player) this.feel.hurt({ attacker, amt, foodId });
    if (CR && attacker && amt > 0) { CR.perks.landed(target, attacker, foodId, amt, opts); CR.perks.sting(target, attacker, foodId, amt, opts); } // (1.7)
    if (target.hp <= 0 && target.alive) { if (this.arena.cakeMode) this.arena.cake.jell(target); else if (!CR?.spare(target)) this.kill(target, attacker, foodId); }
    return amt;
  }

  _iceBreaks(target) { this.fx.burst('ice', target.center(_c), 1.4); this.sfx.play('shatter', target.pos, 1.2); }
  _combo(target, attacker, c) {
    const at = target.center(_c);
    if (c.id === 'flambe') { this.fx.burst('fire', at, 1.6); this.sfx.play('sizzle', target.pos, 1.3); this.sfx.play('flame', target.pos, 1); }
    else if (c.id === 'popped') { this.fx.burst('jump', at, 1); this.fx.star?.(at, '#ffffff', 1); this.sfx.play('boing', target.pos, 1); }
    this.feel.combo({ id: c.id, label: `${c.label} +${Math.round(c.bonus)}`, color: c.color, target, byPlayer: attacker === this.player });
  }

  damageShield(a, amt, attacker) {
    const slot = a.selected();
    if (!slot || slot.id !== 'cheese' || this.teammates(a, attacker) || this.spared(a, attacker)) return; // (1.4.2: a teammate's food wore it down)
    this._action(a, attacker);
    slot.hp -= amt;
    a.shieldHp = slot.hp;
    forwardOf(a.yaw, _f);
    const sp = _c.copy(a.pos).addScaledVector(_f, 1.45).setY(a.pos.y + 1);
    this.fx.burst('cheese', sp, 0.4);
    this.sfx.play('shield', sp);
    if (slot.hp < FOODS.cheese.shieldHp / 2) this.surface.stamp(sp.x, a.pos.y, sp.z, 1.2, 'sticky', 3, this.time, { slow: 0.25 });
    if (slot.hp <= 0) {
      this.surface.stamp(sp.x, a.pos.y, sp.z, 4, 'sticky', 6, this.time, { slow: 0.35, visual: 'melt' });
      this.world.paintSplat(sp.x, a.pos.y, sp.z, 3, 'cheese');
      a.shieldUp = false;
      a.shieldBrokenUntil = this.time + 4;
      a.consume(1);
      this.floatText(a, 'SHIELD MELTED', 'slip');
    }
  }

  // Who is fighting whom, for the spectator's cinematic camera (every client sees every hit land).
  // Only Titan-on-Titan hits count: the burners and the Soap Tide aren't a fight.
  _action(target, attacker) {
    if (!attacker || attacker === target) return;
    target.actionAt = attacker.actionAt = this.time;
    attacker.foe = target; target.foe = attacker; attacker.foeAt = target.foeAt = this.time;
  }

  splash(point, r, dmg, attacker, foodId, opts) {
    const was = this.hitBy; this.hitBy = attacker;
    try { this._splash(point, r, dmg, attacker, foodId, opts); } finally { this.hitBy = was; }
  }
  _splash(point, r, dmg, attacker, foodId, { exclude = null, onHit = null } = {}) {
    for (const a of this.targetsFor(attacker)) {
      if (!a.alive || a === exclude) continue;
      const c = a.center(_c);
      const d = Math.max(0, c.distanceTo(point) - (a.boss ? 2.8 : 0.45));
      if (d > r || !hasLineOfSight(_o.copy(point).setY(point.y + 0.3), c)) continue;
      const k = 1 - 0.6 * clamp(d / r, 0, 1);
      if (a === attacker) { onHit?.(a, k); continue; }
      if (a.shieldUp && this._inFront(a, point)) { this.damageShield(a, dmg * k, attacker); continue; }
      this.damage(a, dmg * k, attacker, foodId);
      onHit?.(a, k);
    }
  }

  explode(point, r, dmg, owner, foodId, force, ownShake = 1, selfDmg = 0) { // ownShake: how hard it shakes the thrower's own screen; selfDmg: the share of the damage the thrower takes in it (0.83: the Cucumber)
    for (const a of this.targetsFor(owner)) {
      if (!a.alive) continue;
      const c = a.center(_c);
      const dist = Math.max(0, c.distanceTo(point) - (a.boss ? 2.8 : 0));
      if (dist > r + 0.5 || !hasLineOfSight(_o.copy(point).setY(point.y + 0.3), c)) continue;
      const k = 1 - 0.6 * clamp(dist / r, 0, 1);
      if (a !== owner) {
        if (a.shieldUp && this._inFront(a, point)) this.damageShield(a, dmg * k, owner);
        else this.damage(a, dmg * k, owner, foodId);
      } else if (selfDmg > 0 && !a.isRemote) this.damage(a, dmg * k * selfDmg, null, foodId); // (your own blast: their game decides theirs)
      if (!a.alive || this.spared(a, owner)) continue;
      _d.subVectors(c, point); _d.y = Math.max(_d.y, 0.1);
      _d.normalize(); _d.y = Math.max(_d.y, 0.45); _d.normalize();
      a.knock(_d.multiplyScalar(force * k * (a === owner ? 0.9 : 1) * Math.min(1, Math.sqrt(this.dmgScale)))); // small utensil pieces push less
      if (a !== owner) launched(a, _d.y, this.time, foodId); // (0.95: a hit while they fly is a combo)
    }
    this.feel.blast({ point, strength: owner && owner === this.player ? ownShake : 1, r });
  }

  _inFront(a, point) {
    forwardOf(a.yaw, _f);
    return (point.x - a.pos.x) * _f.x + (point.z - a.pos.z) * _f.z > 0.3;
  }

  hitLandmark(amount, attacker, point) {
    const L = this.world.landmark;
    if (!L?.alive) return;
    L.hp -= amount; L.flash = 1;
    if (L.hp > 0) return;
    this.burstLandmark(attacker);
  }
  // The giant tomato bursts (GDD 2.3 landmark foods). Online the host's says when (see net.js 'lm').
  burstLandmark(attacker) {
    const L = this.world.landmark;
    if (!L?.alive) return;
    L.alive = false; L.group.visible = false; L.collider.enabled = false; L.burstAt = this.time;
    L.regrowAt = this.online && !this.net?.isHost ? Infinity : this.time + 40; // (online the host's says when it's back)
    this.world.shadowDirty = true;
    const c = _c.set(L.x, L.y, L.z);
    for (let i = 0; i < 3; i++) this.fx.burst('tomato', _o.copy(c).add(_v.set(rand(-3, 3), rand(-2, 3), rand(-3, 3))), 2);
    for (let i = 0; i < 9; i++) this.world.paintSplat(L.x + rand(-8, 8), 0, L.z + rand(-8, 8), rand(2, 4), 'tomato');
    this.surface.stamp(L.x, 0, L.z, 7, 'slick', 10, this.time);
    this.sfx.play('boom', c); this.sfx.play('splat', c, 1.5);
    this.feel.shake(0.3);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + rand(-0.3, 0.3);
      this.items.share(null, 'tomato', rollAmmo(), _o.set(L.x, 3, L.z), _v.set(Math.cos(a) * 8, 10, Math.sin(a) * 8)); // (online: the host's)
    }
    if (attacker === this.player && !this.endless) this.hud.toast('Giant Tomato harvested: 4 piles of tomatoes dropped');
  }

  kill(victim, attacker, foodId) {
    // (1.3.6: fire can't do it any more, but flames someone threw can)
    if (foodId === 'burning') foodId = victim.burnFood === 'burner' ? 'burner' : 'roast'; // (0.95: set alight, or standing on the stove)
    victim.alive = false; victim.hp = 0;
    let killer = attacker && attacker !== victim ? attacker : null;
    const own = !killer && !ENV.has(foodId); // (0.96) nobody else threw what finished them: their own blast (whoever hit them last still gets the splat)
    if (!killer && this.time - victim.lastHitAt < 6 && victim.lastHitBy !== victim) killer = victim.lastHitBy;
    if (killer) killer.kills++;
    this.highlights.onKill(victim, killer, foodId);
    if (victim === this.player && killer) this.player.nemesis = killer; // (0.89: for a revenge)
    let mine = null; // (0.95) a splat of mine: shown once it's clear what it means (feel.splat, below)
    if (killer && killer === this.player && victim !== this.player) {
      mine = this._mySplat(victim, foodId); // (0.89)
      mine.last = !this.online && !this.sandbox.active && !this.arena.active && !this.pots.active && sidesLeft(this) <= 1; // (the splat that wins it)
    } else if (victim === this.player) this.feel.down({ killer, foodId });
    this.drama.onSplat(victim, killer, foodId, own); // (0.96)
    if (killer) this._reward(killer, victim);
    victim.koBy = killer; // the spectator camera moves on to them
    victim.placement = this.aliveCount() + 1;
    const c = victim.center(_c).clone();
    this.fx.burst('splat-out', c);
    this.fx.burst('tomato', c, 0.6);
    this.sfx.play('splatout', c);
    this.world.paintSplat(c.x, victim.pos.y, c.z, 3, 'tomato');
    if (this.sandbox.active) { // (0.55) the Test World: back in 2 s, with what you had
      if (mine) this.feel.splat(mine);
      victim.splatOut(killer);
      this._feed(victim, killer, foodId);
      this.sandbox.onKill(victim);
      return;
    }
    if (!this.arena.crumbMode) victim.inv.forEach((s) => { // (2.0: in Last Crumb you keep it for the next round)
      if (!s) return;
      const a = rand(0, Math.PI * 2);
      this.items.share(victim, s.id, s.count, c, _v.set(Math.cos(a) * 5, 8, Math.sin(a) * 5));
    });
    if (!this.arena.crumbMode) victim.inv = [null, null, null, null, null];
    if (splatsPay(this)) this.items.share(victim, 'heal', HEALER_HP, c, _v.set(rand(-1.5, 1.5), 9, rand(-1.5, 1.5))); // (1.3.6) a green cross: +30 health for whoever gets there first
    if (!this.arena.crumbMode) this.utensils.dropFrom(victim); // (1.7; 2.0: kept too)
    victim.splatOut(killer); // (0.93: flung, tumbling, to a pop)

    const food = foodId;
    this._feed(victim, killer, food);

    if (this.arena.active) { // (0.54) Squads, King of the Utensil: back in a few seconds; splats are the score
      if (this.online) {
        if (victim === this.player) this.net.event('d', killer ? this.net._peerOf(killer) : '', food || '');
        else if (victim.isBot && this.net.isHost) this.net.event('bd', victim.id, killer ? this.net._peerOf(killer) : '', food || '');
      }
      this.arena.onKill(victim, killer, mine);
      return;
    }

    const back = this.pots.active ? this.pots.onDeath(victim) : false; // Cooking Pot Wars: back at your pot while it stands
    if (this.online) { // online: tell the room; out until the next round (or back at the pot)
      if (victim === this.player) {
        this.net.event('d', killer ? this.net._peerOf(killer) : '', food || '');
        this.spectator.focusNext = killer && killer.alive ? killer : null;
        this.feel.event('splatted', { title: 'Splatted!', sub: `${this.drama.loss?.how || ''} · ${back === 'back' ? 'back at your pot in 5 s' : back === 'wait' ? 'you\'re back if your pot\'s carrier goes down' : 'you\'re back next round'}`, dur: 2.8 });
      } else if (victim.isBot && this.net.isHost) {
        this.net.event('bd', victim.id, killer ? this.net._peerOf(killer) : '', food || '');
      }
      if (mine) this.feel.splat({ ...mine, note: `${esc(victim.name)} ${back === 'back' ? 'is back at their pot soon' : 'is out'}` });
      return;
    }
    if (this.pots.active) {
      if (mine) this.feel.splat({ ...mine, note: `${esc(victim.name)} ${back === 'back' ? 'is back at their pot soon' : 'is out'}` });
      if (victim === this.player) {
        this.spectator.focusNext = killer && killer.alive ? killer : null;
        if (back === 'back') this.feel.event('splatted', { title: 'Splatted!', sub: `${this.drama.loss?.how || ''} · back at your pot in 5 s`, dur: 2.4 });
        else if (back === 'wait') this.feel.event('splatted', { title: 'Splatted!', sub: `${this.drama.loss?.how || ''} · you're back if your pot's carrier goes down`, dur: 3 });
        else this.feel.event('splatted', { title: 'Splatted!', sub: this.drama.loss?.how || '', dur: 1.6 });
        if (!back) this.onMatchEvent?.('playerDown', { killer, placement: victim.placement, food, note: 'Your pot is gone, so no more respawns.' });
      }
      this.pots._checkWin();
      return;
    }
    if (mine) this.feel.splat({ ...mine, note: `${esc(victim.name)} is out`, left: this.aliveCount() });
    if (victim === this.player) {
      this.spectator.focusNext = killer && killer.alive ? killer : null;
      const mates = this.teamSize > 1 && this.actors.some((a) => a.alive && a.team === victim.team);
      this.feel.event('splatted', { title: 'Splatted!', sub: this.drama.loss?.how || '', dur: 1.6 });
      this.onMatchEvent?.('playerDown', { killer, placement: victim.placement, food, note: mates ? 'Your team is still in: keep watching them.' : '' });
    }
    if (sidesLeft(this) <= 1) { if (this.teamSize > 1) this.teamWins(winningTeam(this)); else this._finish(); }
  }

  // Play vs bots in teams: the last team standing wins.
  teamWins(team) {
    if (this.state === 'over') return;
    this.state = 'over'; this.endAt = this.time;
    const T = team != null ? TEAMS[team] : null;
    const w = this.actors.find((a) => a.team === team && a.alive) || this.actors.find((a) => a.team === team) || null;
    this.winner = w;
    if (w) w.placement = 1;
    this.highlights.onOver();
    const won = team != null && team === this.player?.team;
    if (won) this.hud.banner("Chef's Kiss!", `${T.name} wins`, 4);
    else if (this.player) this.hud.banner('Match over', `${T ? T.name : 'Nobody'} wins`, 4);
    this.onMatchEvent?.('over', { winner: w, team: T?.name, won });
  }

  // (0.95) A splat pays, for a Titan this game decides about: a snack and all its stamina. Whoever wore the
  // victim down for them gets an assist. (Not in the Test World.)
  _reward(killer, victim) {
    if (this.sandbox.active) return;
    if (killer.alive && this.authFor(killer)) {
      const n = killer.snack(killer.maxHp * (killer === this.player ? SNACK : SNACK_BOT));
      if (killer === this.player && n > 0) this.feel.yum(n);
    }
    this._assist(victim, killer);
  }
  // (mine only, worked out here from the hits I saw land)
  _assist(victim, killer) {
    const P = this.player;
    if (!P || !killer || killer === P || victim === P || this.sandbox.active) return;
    if (this.teammates(P, victim) || dealtBy(victim, P, this.time) < victim.maxHp * ASSIST) return;
    this.wallet?.earn(ASSIST_COINS);
    if (P.alive) P.heal(ASSIST_HP);
    this.feel.assist({ victim, coins: ASSIST_COINS });
  }

  // Another player's game says they were knocked out (online).
  remoteKnockout(victim, killer, food) {
    if (victim.alive) { victim.alive = false; victim.splatOut(killer); }
    if (killer && killer !== this.player && killer.isBot && !killer.isRemote && this.net?.isHost) killer.kills++; // (0.44) one of my bots did it
    this.highlights.onKill(victim, killer, food, 1.5); // (it comes a moment after the hit showed here)
    victim.koBy = killer;
    this._feed(victim, killer, food);
    this.arena.onRemoteKill(victim, killer);
    if (killer) this._reward(killer, victim); // (0.95)
    const mine = killer === this.player ? this._mySplat(victim, food) : null;
    this.drama.onSplat(victim, killer, food); // (0.96)
    if (mine) {
      this.player.kills++;
      this.feel.splat({ ...mine, note: `${esc(victim.name)} is out` });
    }
  }

  _feed(victim, killer, food) {
    const vName = `<b style="color:${victim.color}">${esc(victim.name)}</b>`;
    let html;
    if (killer) {
      const kName = `<b style="color:${killer.color}">${esc(killer.name)}</b>`;
      if (food === 'burner') html = `${kName} cooked ${vName} on the burner`;
      else if (food === 'edge') html = `${kName} knocked ${vName} off the counter`;
      else if (food === 'pop') html = `${kName} left ${vName} to the flying toast`; // (2.0)
      else if (food === 'gift') html = `${kName} blew up with ${vName}`;
      else if (food === 'tide') html = `${kName} sent ${vName} into the Soap Tide`;
      else if (this.arena.rottenMode && this.arena.rot.wasRotten(victim)) html = `${kName} <em>burst</em> ${vName}`; // (0.97)
      else html = `${kName} <em>${Object.hasOwn(FEED_VERB, food) ? FEED_VERB[food] : 'splatted'}</em> ${vName}`;
    } else {
      html = food === 'burner' ? `${vName} got cooked on the burner`
        : food === 'roast' ? `${vName} got too hot and burned out`
        : food === 'pop' ? `${vName} got hit by flying toast` // (2.0)
        : food === 'edge' ? `${vName} fell off the counter`
        : food === 'tide' ? `${vName} ${victim === this.player && !this.online ? 'were' : 'was'} washed away by the Soap Tide` : `${vName} splatted out`;
    }
    const mine = victim === this.player || killer === this.player;
    this.hud.feed(html, mine);
  }

  _finish() {
    if (this.state === 'over') return;
    this.state = 'over';
    const w = this.actors.find((a) => a.alive) || null;
    this.winner = w;
    if (w) w.placement = 1;
    this.endAt = this.time;
    this.highlights.onOver();
    if (w && w === this.player) this.hud.banner("Chef's Kiss!", 'Last Bite Standing', 4);
    this.onMatchEvent?.('over', { winner: w });
  }

  floatText(actor, text, kind) {
    if (!this.player) return;
    if (actor.pos.distanceTo(this.camera.position) > 40) return;
    this.hud.float(actor.headPos(_c).setY(actor.pos.y + 2.6), text, kind);
  }

  // ------------------------------------------------------------------ main update
  update(realDt) {
    realDt = Math.max(0, realDt);
    const reel = this.highlights.playing;
    if (this.paused || reel) this.input.forget();
    if (reel && !reel.live) { this.ghosts.clear(); reel.update(realDt); return; } // (0.36) a highlight reel: the match waits
    reel?.unpose(); // (0.38) online the match goes on under the reel: its own state back before it steps
    let total = this.paused ? 0 : Math.min(realDt, 0.1);
    total *= this.feel.timeScale(performance.now()); // (a hit-stop, slow motion: feel.js)
    // Up to 3 fixed substeps of <= 1/30 s, so a slow device plays at normal speed.
    // (0.98: up to 5 ms over still counts as one: at 30 frames a second every other frame came in a hair late and did
    // the whole step twice, a long frame and a short one in turn)
    const steps = Math.min(3, Math.max(1, Math.ceil(total * 30 - 0.15)));
    const dt = total / steps;
    if (total > 0 && this.state !== 'menu') {
      const intent = this.input.enabled && !reel ? this.input.intent() : null; // (watching a reel: hands off)
      for (let s = 0; s < steps; s++) {
        // edge-triggered presses only count once per frame
        if (s === 1 && intent) Object.assign(intent, { jump: false, dodge: false, alt: false, sniff: false, view: false, ladle: false, turret: false, dropFood: false, dropUt: false, slot: -1, cycle: 0, uslot: -1, ucycle: 0 });
        this._step(dt, intent);
      }
    }
    if (this.net) run('net', () => this.net.tick(realDt));
    if (this.highlights.playing?.live) { this.ghosts.clear(); this.highlights.playing.update(realDt); return; } // (0.38) what's shown is the reel
    // out of the round (or only watching) while in a game: spectator mode
    const p = this.player;
    this.spectator.setActive(this.input.enabled && !!p && !p.alive && this.state !== 'menu');
    // (0.53) Titans out of view skip their pose this frame (see Actor.updateVisual); the view as last drawn
    const cam = this.camera;
    this.poseCull = _frus.setFromProjectionMatrix(_pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const a of this.actors) { try { a.updateVisual(realDt, cam); } catch (e) { oops('pose', e); } }
    // (1.3) the finer costumes that are still to be made: one every few frames, those close by first
    if (this.actors.some((a) => a.rig.due)) { const due = this.actors.filter((a) => a.rig.due); (due.find((a) => a.rig.near && a !== this.player) || due[0]).rig.finish(3); } // (1.3.5: 3 ms of it a frame)
    this.poseCull = null;
    run('ghosts', () => this.ghosts.update(realDt, cam.position));
    run('tools', () => this.utensils.updateVisual(realDt));
    this._camera(realDt);
    this.camera.updateWorldMatrix(true, false); // (0.98: where it looks now, for the names and numbers over the Titans: they were placed by the last frame's view and swam as you turned)
    if (this.arena.cakeMode) run('cake', () => this.arena.cake.draw(this.paused ? 0 : realDt)); // (1.6)
    this._preview();
    this._blobShadows();
    const held = this.player?.alive ? this.player.selected()?.id : null;
    this.lockCandidate = held === 'chili' ? this.lockTarget(this.player) : null;
    run('feel', () => this.feel.update(realDt));
    run('hud', () => this.hud.update(this, realDt));
    run('potbars', () => this.pots.updateVisual(realDt, this.camera, this.hud));
    run('teambar', () => renderTeamBar(this, document.getElementById('teamBar'), this.teamBar));
    if (this.spectator.active) run('watching', () => this.spectator.updateUI(realDt));
  }

  _step(dt, intent) {
    this.time += dt;
    const p = this.player;
    if (this.arena.crumbMode) intent = this.arena.crumb.gate(p, intent); // (1.7)
    if (p && p.alive && intent) {
      if (intent.sniff) this.sniff();
      if (intent.view) { this.firstPerson = !this.firstPerson; this.hud.toast(this.firstPerson ? 'First person' : 'Third person'); }
      this._playerAim();
      p.update(dt, intent);
    }
    for (const [a, brain] of this.brains) if (a.alive) { try { a.update(dt, this.arena.crumbMode ? this.arena.crumb.gate(a, brain.intent(dt)) : brain.intent(dt)); } catch (e) { if (oops('bot', e) % 20 === 0) this.brains.set(a, new brain.constructor(a, this)); } } // (1.1: a bot that's stuck on something starts thinking afresh)
    if (this.online) {
      if (this.net.isHost) this._hostRound(dt); else this._followRound(dt);
      const N = this.net, cd = N.open && !N.ready && !N.watching && this.round.id < 0 ? N.countdown() : null;
      if (cd != null && cd < 1.6) { N.ready = true; this.onMatchEvent?.('autoready'); } // (1.8: a public room's match starts with everyone)
      this._lateJoin();
    } else if (this.state === 'drop') {
      this.stateT += dt;
      if (this.drama.dropDone() || this.stateT > 12) this.state = 'play';
    } else if (this.state === 'play') {
      if (!this.arena.active && !this.sandbox.active) this._tideUpdate(dt); // (no Soap Tide in Squads, King of the Utensil or the Test World)
    }
    if (this.state === 'play') this._sides();
    run('drama', () => this.drama.update(dt)); // (0.96; 1.1: each part on its own: steady.js)
    run('arena', () => this.arena.update(dt));
    run('topChef', () => this.topChef.update());
    if (this.sandbox.active) this.sandbox.update(dt);
    run('projectiles', () => this.projectiles.update(dt));
    run('abilities', () => this.abilities.update(dt));
    run('items', () => this.items.update(dt));
    run('pots', () => this.pots.update(dt));
    run('utensils', () => this.utensils.update(dt));
    if (this.time >= (this.slickAt || 0)) { // permanent slippery patches (the cracked egg)
      this.slickAt = this.time + 4;
      for (const s of this.world.slickSpots) this.surface.stamp(s.x, s.y, s.z, s.r, 'slick', 5, this.time, { map: true });
    }
    run('surface', () => this.surface.update(dt, this.time));
    run('spikes', () => this._spikeStep(dt));
    run('world', () => this.world.update(dt, this.time, this.fx, this.sfx, this.online && this.round?.id >= 0 ? this.round.t : null)); // (online: the host's round clock)
    if (!this.highlights.playing?.live) run('fx', () => this.fx.update(dt)); // (under an online reel the particles are the reel's, at its speed)
    if (this.state === 'play' && !this.pots.active && !this.arena.active && !this.sandbox.active && Math.random() < dt * 30) this._tideBubbles();
    run('highlights', () => this.highlights.step());
  }

  _tideUpdate(dt) {
    const T = this.tide;
    if (T.phase >= TIDE_PHASES.length) return;
    const P = TIDE_PHASES[T.phase];
    T.t -= dt;
    if (T.mode === 'wait') {
      if (this.finalBite && !T.longer && T.phase === TIDE_PHASES.length - 1) { T.longer = true; T.t += FINAL_WAIT - P.wait; } // (0.95: the last two get a little longer)
      if (T.t <= DROP_BEFORE && T.dropped !== T.phase) { T.dropped = T.phase; this._groceryDrop(T.to); } // (0.95: before it moves, not as it does)
      if (T.t <= 0) {
        T.mode = 'shrink'; T.t = P.shrink;
        T.from = { x: T.x, z: T.z, r: T.r };
        T.dps = P.dps;
        this.sfx.play('tide', null, 0.7);
        if (this.player) this.hud.banner('The Soap Tide is rising', 'Follow the blue bubble', 2);
      }
    } else {
      const k = 1 - clamp(T.t / P.shrink, 0, 1);
      T.x = lerp(T.from.x, T.to.x, k); T.z = lerp(T.from.z, T.to.z, k); T.r = lerp(T.from.r, T.to.r, k);
      if (T.t <= 0) {
        T.phase++;
        if (T.phase < TIDE_PHASES.length) { T.mode = 'wait'; T.t = TIDE_PHASES[T.phase].wait; this._nextCircle(); }
      }
    }
    this.world.setTide(T.x, T.z, T.r);
  }

  // (0.95) Does the Soap Tide run in this mode? (Not on the clock, nor in Cooking Pot Wars or the Test World.)
  _hasTide() { return !this.arena.active && this.mode !== 'pots' && this.mode !== 'sandbox'; }
  // A fresh match or round: nothing left of the last one's circle, nor of its final.
  _newTide() {
    const T = this.tide;
    T.to = null; T.from = null; T.dropped = -1; T.longer = false;
    this.maxSides = 0; this.finalBite = false; this.sidesAt = 0;
  }
  // (0.95) Where the soap closes in to next: chosen as each wait starts, so you can plan for it. The middle
  // moves no further than keeps the edge at a run.
  _nextCircle() {
    const T = this.tide, P = TIDE_PHASES[T.phase];
    if (!P || !this._hasTide()) { T.to = null; return; }
    const slack = Math.max(0, T.r - P.r);
    const a = rand(0, Math.PI * 2), d = rand(0, Math.min(slack * 0.8, Math.max(0, TIDE_SPEED * P.shrink - slack)));
    T.to = { x: clamp(T.x + Math.cos(a) * d, -170, 170), z: clamp(T.z + Math.sin(a) * d, -110, 130), r: P.r };
  }
  // (0.95) How many sides are left, and the Final Bite when it's down to two (online the host says when).
  _sides() {
    if (this.arena.active || this.sandbox.active || this.pots.active || this.time < this.sidesAt) return;
    this.sidesAt = this.time + 0.1;
    const n = sidesLeft(this);
    this.maxSides = Math.max(this.maxSides, n);
    if (n === 2 && this.maxSides >= FINAL_FROM && (!this.online || this.net?.isHost)) this._setFinal(true);
  }
  _setFinal(on) {
    if (on === this.finalBite) return;
    this.finalBite = on;
    if (!on) return;
    // (0.96: drama.js says so)
    if (this.mode === 'chef' || (this.online && !this.net?.isHost)) return;
    // three foods come down between the two sides
    const one = this.actors.find((a) => a.alive);
    const two = one && this.actors.find((a) => a.alive && a !== one && !this.teammates(one, a));
    if (!two) return;
    const T = this.tide, mid = _t.addVectors(one.pos, two.pos).multiplyScalar(0.5);
    const d = Math.hypot(mid.x - T.x, mid.z - T.z), in0 = Math.max(0, T.r * 0.8);
    if (d > in0) { mid.x = T.x + ((mid.x - T.x) / d) * in0; mid.z = T.z + ((mid.z - T.z) / d) * in0; } // (not in the soap)
    for (let i = 0, k = 0; i < 24 && k < 3; i++) {
      const s = 2.5 + i * 0.7, ang = i * 2.1;
      if (this._dropFood(mid.x + Math.cos(ang) * s, mid.z + Math.sin(ang) * s, i > 11)) k++;
    }
  }

  // Grocery drops (GDD 3.2): fresh food falls from the ceiling inside the next safe zone.
  _groceryDrop(zone) {
    if (this.mode === 'chef') return;
    const n = 7;
    for (let i = 0; i < n; i++) {
      const ang = rand(0, Math.PI * 2), d = Math.sqrt(Math.random()) * Math.max(4, zone.r * 0.85);
      const x = zone.x + Math.cos(ang) * d, z = zone.z + Math.sin(ang) * d;
      this._dropFood(x, z);
    }
    this._groceryNotice();
  }
  _groceryNotice() { if (this.player && this.mode !== 'chef') this.hud.toast('Grocery drop inside the next circle'); }
  // One food falls from the ceiling at a spot (not onto something tall, unless it may). False: not there.
  _dropFood(x, z, anywhere = false) {
    const top = groundHeight(x, z, 500, 0, 1);
    const floorish = groundHeight(x, z, top + 0.1);
    if (top > floorish + 1 && !anywhere) return false;
    const id = randomFoodId();
    this.items.share(null, id, pickupAmmo(id), _o.set(x, top + 45 + rand(0, 15), z), _v.set(0, -6, 0)); // (online: the host's, for everyone)
    return true;
  }

  _tideBubbles() {
    const T = this.tide;
    if (T.r < 1) return;
    const a = rand(0, Math.PI * 2);
    const p = _o.set(T.x + Math.cos(a) * T.r, 0, T.z + Math.sin(a) * T.r);
    p.y = groundHeight(p.x, p.z, 50);
    this.fx.burst('bubbles', p);
  }

  _playerAim() {
    const p = this.player, cam = this.camBase; // (0.86) the camera as placed, before any shake or kick
    cam.quaternion.setFromEuler(_eu.set(this.input.pitch, this.input.yaw, 0, 'YXZ')); // (1.2: as you aim now, not as the last frame did: a finger let go threw a little to the side)
    _d.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const o = _o.copy(cam.position).addScaledVector(_d, this.camDist * 0.95);
    let t = raycastWorld(o, _d, 320);
    for (const a of this.targets) {
      if (a === p || !a.alive) continue;
      a.center(_c).sub(o);
      const b = _c.dot(_d);
      if (b < 0) continue;
      const d2 = _c.lengthSq() - b * b;
      if (d2 < (a.boss ? 4 : 0.8) && b < t) t = b;
    }
    p.aimDir.copy(_d);
    p.aimPoint.copy(o).addScaledVector(_d, t);
    p.yaw = this.input.yaw;
  }

  _camera(dt) {
    const cam = this.camera, p = this.player;
    let fov = 70;
    if (!p || this.state === 'menu') {
      const t = this.time * 0.06;
      cam.position.set(Math.cos(t) * 92, 30 + Math.sin(t * 0.7) * 6, Math.sin(t) * 64);
      cam.lookAt(0, -2, 0);
    } else if (p.alive && this.firstPerson) {
      // First person: the camera is the Titan's eyes; your arm and food are the viewmodel.
      const zf = p.charging ? p.selectedFood() : null, zoom = zf?.zoom ? clamp(p.chargeT / zf.charge, 0, 1) * zf.zoom : 0; // (0.85: the carrot, and a little the cucumber)
      fov = lerp(78, 30, zoom); // (0.87: the dash's punch of the lens is a kick now: camfx.js)
      this.camDist = 0.4;
      this.input.zoomSens = lerp(1, 0.4, zoom);
      this.camPivotY = damp(this.camPivotY, p.pos.y, 20, dt);
      const speed = Math.hypot(p.vel.x, p.vel.z);
      const gait = p.onGround && speed > 0.5 ? Math.min(1.5, speed / 6) : 0, bob = Math.abs(Math.sin(p.walkPhase)) * 0.06 * gait;
      const sway = Math.sin(p.walkPhase) * 0.018 * gait; // (0.93: a little side to side with each step)
      const eyeY = p.isTripped() ? 0.5 : 1.72; // the Titan's eyes
      cam.position.set(p.pos.x + Math.cos(this.input.yaw) * sway, this.camPivotY + eyeY + bob, p.pos.z - Math.sin(this.input.yaw) * sway);
      cam.rotation.set(this.input.pitch, this.input.yaw, 0, 'YXZ'); // (0.86: the dash's roll is a kick now: camfx.js)
    } else if (p.alive) {
      const zf = p.charging ? p.selectedFood() : null, zoom = zf?.zoom ? clamp(p.chargeT / zf.charge, 0, 1) * zf.zoom : 0;
      fov = lerp(70, 30, zoom);
      const dist = lerp(5.6, 3.6, zoom), shoulder = lerp(1.15, 0.75, zoom);
      this.camDist = dist;
      this.input.zoomSens = lerp(1, 0.4, zoom);
      this.camPivotY = damp(this.camPivotY, p.pos.y, 14, dt);
      const yaw = this.input.yaw, pitch = this.input.pitch;
      const pivot = _o.set(p.pos.x, this.camPivotY + 1.75, p.pos.z);
      _f.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      rightOf(yaw, _r);
      const start = _c.copy(pivot).addScaledVector(_r, shoulder * 0.6);
      _t.copy(pivot).addScaledVector(_f, -dist).addScaledVector(_r, shoulder).y += 0.35;
      _d.subVectors(_t, start);
      const len = _d.length();
      _d.divideScalar(len);
      const hit = raycastWorld(start, _d, len + 0.3);
      if (hit < len + 0.3) _t.copy(start).addScaledVector(_d, Math.max(0.3, hit - 0.35));
      cam.position.copy(_t);
      cam.rotation.set(pitch, yaw, 0, 'YXZ');
    } else {
      fov = this.spectator.camera(dt, cam); // cinematic, overview or following a Titan
    }
    const fp = !!(p && p.alive && this.firstPerson && this.state !== 'menu');
    // (0.86) the aim is the camera as placed; then the feel on top: smooth shake, kicks, leans (camfx.js)
    this.camBase.position.copy(cam.position); this.camBase.quaternion.copy(cam.quaternion);
    this.camfx.update(dt, !!(p && p.alive && this.state !== 'menu'));
    const fxFov = p && this.state !== 'menu' ? this.camfx.apply(cam, this.fx.shakeAmt, fp) : 0;
    if (p) { if (p.alive) p.root.visible = !fp; p.fpCam = fp ? cam : null; if (fp) p.glint.visible = false; }
    this.viewModel.update(dt, p || this.actors[0], fp);
    fov += this.fovKick * this.camfx.level; this.fovKick = damp(this.fovKick, 0, 5, dt); // big moves punch the view (0.88: scaled by Camera effects: Off is still)
    // (0.87) the lens eases to where it should be; the camera effects' kicks go on top unsmoothed (smoothing
    // took the punch out of them)
    this.fovBase = Math.abs((this.fovBase ?? fov) - fov) > 0.05 ? damp(this.fovBase ?? fov, fov, 12, dt) : fov;
    const lens = clamp(this.fovBase + fxFov, 20, 112);
    if (Math.abs(cam.fov - lens) > 0.01) { cam.fov = lens; cam.updateProjectionMatrix(); }
    rightOf(this.input.yaw, _r);
    this.sfx.setListener(cam.position, p ? _r : _r.set(1, 0, 0));
  }

  // (0.73) The aim preview while you charge a throw: where it will actually fly, with the utensil in hand
  // (faster and flatter with the Oven Mitt, a high lob onto your aim with the Mortar, dead straight with the
  // Legendary Mitt, bounces off the floor or walls, shreds that fall apart).
  // The food's own throw comes from a dry run of its release (nothing is thrown, used or heard); the utensil's
  // change from Utensils.previewPaths. Lobs show the first half of the arc (GDD 5.1); other paths in full.
  // (0.74) Always one line (a Knife fan or a grape volley: its middle), aimed from the camera as drawn this
  // frame (no lag behind a fast turn), with its dots at fixed distances along the path (no shimmer).
  _dryThrow(p, food, c) {
    const out = [], P = this.projectiles;
    const stubs = [[P, 'launch', (o) => { out.push(o); return null; }], [P, 'list', []], [p, 'consume', () => {}], [this.sfx, 'play', () => {}],
      [this.fx, 'burst', () => {}], [this.fx, 'spray', () => {}], [this.abilities, 'spicy', () => {}], [this.items, 'addTrap', () => {}]];
    const saved = stubs.map(([o, k, v]) => { const own = Object.prototype.hasOwnProperty.call(o, k), was = o[k]; o[k] = v; return [o, k, own, was]; });
    const rnd = Math.random, shield = p.shieldUp; Math.random = () => 0.5; // (no random spread, no 30% "too hot" chili)
    try { food.release(p, c, this); } catch { /* a food that can't be previewed */ } finally {
      Math.random = rnd; p.shieldUp = shield;
      for (const [o, k, own, was] of saved) { if (own) o[k] = was; else delete o[k]; }
    }
    return out;
  }
  _preview() {
    const p = this.player;
    const food = p && p.alive ? p.selectedFood() : null;
    if (!food || !p.charging || food.profile === 'place' || food.auto) { this.previewDots.count = 0; return; }
    // a lob always shows its arc; a straight throw only when the utensil in hand bends it
    if (food.profile !== 'lob' && !(p.utensil && this.utensils.works(p, p.selected()?.id))) { this.previewDots.count = 0; return; }
    if (this.state !== 'menu') this._playerAim(); // the aim of the view about to be drawn (the step's is a frame old)
    const c = food.charge > 0 ? clamp(p.chargeT / food.charge, 0, 1) : 1;
    const all = [];
    for (const o of this._dryThrow(p, food, c).slice(0, 9)) all.push(...this.utensils.previewPaths(p, o));
    if (!all.length) { this.previewDots.count = 0; return; }
    // one line: the one closest to the middle of the fan or volley
    _pm.set(0, 0, 0); for (const r of all) _pm.add(_pn.copy(r.vel).normalize());
    let q = all[0], best = -9;
    for (const r of all) { const d = _pn.copy(r.vel).normalize().dot(_pm); if (d > best + 1e-6) { best = d; q = r; } }
    // fly it: gravity, its life, a toasted floor bounce, a ricochet off a wall, else it stops where it hits
    const pos = q.pos.clone(), vel = q.vel.clone(), pts = [pos.clone()], dt = 0.03;
    let wb = q.wb, fb = q.fb, life = 0;
    for (let i = 0; i < 160 && life < q.life; i++) {
      life += dt;
      const prev = pos.clone();
      vel.y -= G * q.gravity * dt; pos.addScaledVector(vel, dt);
      const s = solidAt(pos);
      if (s) {
        const top = prev.y >= s.groundY - 0.05;
        if (top && fb > 0) { fb--; pos.y = s.groundY + 0.3; vel.y = Math.abs(vel.y) * 0.55 + 5; } // (a toasted bounce)
        else if (!top && wb > 0) { wb--; pos.copy(prev); if (solidAt(_o.set(pos.x + vel.x * dt, pos.y, pos.z))) vel.x = -vel.x; else vel.z = -vel.z; } // (a ricochet)
        else { pts.push(top ? pos.setY(s.groundY + 0.05).clone() : prev); break; }
      }
      pts.push(pos.clone());
    }
    // dots every `gap` metres along the path (steady while you aim: they slide with it, never jump);
    // a lob shows the first half of its arc, a shot that flies flat or bounces all of it
    const gap = clamp(q.vel.length() * 0.035, 0.8, 2.6);
    let total = 0; for (let i = 1; i < pts.length; i++) total += pts[i].distanceTo(pts[i - 1]);
    const showLen = food.profile === 'lob' && !q.wb && !q.fb && q.gravity > 0.3 ? total * 0.5 : total;
    let n = 0, seg = 1, at = 0; // `at`: the path length at the start of pts[seg - 1] -> pts[seg]
    for (let d = gap; d <= showLen && n < 60; d += gap) {
      while (seg < pts.length && at + pts[seg].distanceTo(pts[seg - 1]) < d) { at += pts[seg].distanceTo(pts[seg - 1]); seg++; }
      if (seg >= pts.length) break;
      const L = pts[seg].distanceTo(pts[seg - 1]) || 1;
      _o.lerpVectors(pts[seg - 1], pts[seg], (d - at) / L);
      const k = 1 - (d / Math.max(showLen, gap)) * 0.7;
      this._m.makeScale(k, k, k).setPosition(_o);
      this.previewDots.setMatrixAt(n++, this._m);
    }
    this.previewDots.count = n;
    sendFirst(this.previewDots.instanceMatrix, n);
  }
}

export { bus };
