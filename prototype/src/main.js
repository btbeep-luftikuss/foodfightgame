// Entry point: renderer and quality presets (GDD 11.5), menus, and the frame loop.
import { oops, run, watchPicture } from './steady.js';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Game } from './game.js';
import { Icons } from './icons.js';
import { HUD } from './hud.js';
import { Input, controlsDetected, controlsPref } from './input.js';
import { Sfx } from './fx.js';
import { Music, MUSIC_LEVELS } from './music.js';
import { Daily } from './challenges.js';
import { Tips } from './tips.js';
import { FOODS, FOOD_IDS, makeFoodMesh, setFoodShadows } from './foods.js';
import { SKINS, SKIN_BY_ID, RARITY, PACKS } from './skins.js';
import { makeCode, readCode } from './savecode.js';
import { Wallet, STARTER_COINS, Records, nextBox, boxOf, matchReward, cakeReward, packSkins, DONE_COINS, SPARE_COINS, GIFTS, LEVEL_COINS, FREE_BOX_EVERY, LUCKY } from './coins.js';
import { ROT, ROT_SIDES, CREW } from './arena.js';
import { titanPreview } from './actors.js';
import { readable as okColor } from './feel.js';
import { TITANS } from './game.js';
import { BOT_LEVELS } from './bots.js';
import { MAPS } from './world.js';
import { TEAMS, TEAM_LABEL, teamCount, cleanSize } from './teams.js';
import { Net, OPEN, openName, openOf, roomAvailable, cleanRoom, netPref, setNetPref, VOTE_OPTIONS } from './net.js';
import { Sandbox } from './sandbox.js';
import { AltMenu } from './altmenu.js';
import { colliders, solidAt, groundHeight, raycastWorld, table, __rayOne } from './core.js';

const PUBLIC_URL = 'https://btbeep-luftikuss.github.io/foodfightgame/play/';
import { UTENSILS, UTENSIL_BY_ID } from './utensils.js';
import { makeUtensilMesh } from './utensil-models.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SSRPass } from 'three/addons/postprocessing/SSRPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { LiteShading, nearFirst } from './lite.js';
import { Governor, Pacer, TIERS } from './governor.js';
import { ShadowKeeper } from './shadows.js';
import { Glow, GlowOutput } from './glow.js';
import { WarmUp } from './warmup.js';
import { Cinema } from './cinema.js';
import { Keeper, bringBack, sayIt } from './resume.js';
import { CRUMB_ALL, POINTS, mapSet, mapWord, cleanPoints, minutes } from './crumb/list.js';
import { key } from './who.js';
import { accountScreen } from './accountui.js';
import { Board } from './board.js';
import { worldBoard } from './boardui.js';

// Screen-space passes can leave a stray NaN pixel (e.g. right at the camera); bloom would smear it across
// the whole screen, so it is replaced before bloom runs.
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0);
      gl_FragColor = vec4(min(c.rgb, vec3(32.0)), 1.0);
    }`,
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Low: no shadow map, blob shadows. Medium: shadows baked once (static scenery) plus blob
// shadows. High: shadows every frame for everything, plus bloom. All tiers scale resolution
// automatically to hold the frame rate (GDD 11.5-11.7).
// Low also shortens the view distance (fog and far clip), so less of the kitchen is drawn.
const QUALITY = table({
  low: { name: 'Low', pixelRatio: Math.min(devicePixelRatio || 1, 1.25) * 0.7, shadows: 0, dynamicShadows: false, bloom: false, particles: 0.35, splatRes: 1024, antialias: false, far: 430, fog: [130, 410], minScale: 0.45 },
  medium: { name: 'Medium', pixelRatio: Math.min(devicePixelRatio || 1, 1.5), shadows: 2048, dynamicShadows: false, bloom: false, particles: 0.7, splatRes: 1536, antialias: true, far: 1400, fog: [240, 720], minScale: 0.55 },
  high: { name: 'High', pixelRatio: Math.min(devicePixelRatio || 1, 2), shadows: 4096, dynamicShadows: true, bloom: true, particles: 1, splatRes: 2048, antialias: true, far: 1400, fog: [240, 720], minScale: 0.55 },
});

// (1.1) High on a phone or tablet: smaller shadows and half the edge smoothing. All of it took some 400 MB of graphics
// memory there, more than such a device lets one page have.
const small = matchMedia('(pointer: coarse)').matches;
if (small) QUALITY.high.shadows = 2048;

function readQuality() {
  if (window.__ttSafe) { // (0.42) the last start crashed (out of memory on an iPad): Low, and lighter still
    if (!small) return 'low'; // (1.1: a computer: Low as it is)
    Object.assign(QUALITY.low, { pixelRatio: Math.min(QUALITY.low.pixelRatio, 0.6), splatRes: 512, particles: 0.25 });
    return 'low';
  }
  const h = location.hash.replace('#', '');
  if (h.startsWith('q-') && QUALITY[h.slice(2)]) return h.slice(2);
  try { const s = localStorage.getItem('tt-quality'); if (s && QUALITY[s]) return s; } catch { /* storage blocked */ }
  return small ? 'low' : 'medium';
}

const loading = window.__ttLoad || { show() {}, step() {}, done() {}, on: false }; // (1.3.1: the loading screen, index.html)
// (0.99) The page may draw and take a tap in between. (1.3.1: how far it is, drawn before the next part starts; a page in the background draws nothing)
const breath = (p) => new Promise((f) => { loading.step(p); let t = 0; const go = () => { clearTimeout(t); setTimeout(f, 0); }; t = setTimeout(f, 60); requestAnimationFrame(go); });
async function boot() {
  let qKey = readQuality();
  const quality = { ...QUALITY[qKey] }; // one live object shared by the whole game; the setting switches it in place
  const canvas = $('game');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias, powerPreference: 'high-performance' });
  } catch (e) {
    loading.done(); $('menu-error').hidden = false;
    $('menu-error').textContent = 'WebGL is not available in this browser, so the game cannot start. Try a recent Chrome, Edge, Firefox or Safari (on an iPad: iPadOS 15 or newer).';
    return;
  }
  renderer.debug.checkShaderErrors = location.hash === '#shaders'; // (0.99: asking after each one for errors has the page wait for the graphics card, one by one)
  renderer.capabilities.getMaxAnisotropy(); // (0.99: asked now, while the graphics card has nothing to do, not in the first frame)
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = !!quality.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // Medium bakes the static scenery once; High refreshes at 30 Hz

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 1400);
  scene.add(camera); // the first-person viewmodel hangs off the camera
  const input = new Input(canvas);
  const sfx = new Sfx();
  const icons = new Icons(renderer), pic = (id) => icons.pic(id); // (0.99: drawn behind the menu, one at a time: icons.js)
  setFoodShadows(quality.dynamicShadows);
  const hud = new HUD(icons.all, input, sfx);
  let mapId = 'kitchen'; // the arena (see MAPS in world.js), remembered between visits
  try { const v = localStorage.getItem('tt-map'); if (MAPS[v] && !MAPS[v].crumb) mapId = v; } catch { /* storage blocked */ }
  await breath(0.62);
  const game = new Game({ renderer, scene, camera, quality, hud, input, sfx, map: mapId });
  window.__game = game; game.pics = icons; // handy for debugging in the console
  for (const im of [...Object.values(game.items.inst).flat(), game.items.rings]) im.userData.each = true; // (0.94: of the food on the floor only what's in view is drawn: lite.js)
  // (0.42) started: errors from here on go to the console; 15 s later this start counts as one that didn't crash
  window.__ttUp = true; document.getElementById('tt-fail')?.remove();
  if (window.__ttSafe) { $('menu-error').hidden = false; $('menu-error').textContent = 'The game stopped by itself last time, so it started with lighter graphics. You can change that in Settings.'; } // (1.1; 1.2: and the match is offered again, renderCarry)
  setTimeout(() => { try { sessionStorage.removeItem('tt-booting'); } catch { /* storage blocked */ } }, 15000);
  window.__colliders = colliders; window.__THREE = THREE; // (and the solid shapes and three.js, for map checks)
  window.__core = { solidAt, groundHeight, raycastWorld, __rayOne }; // (0.53: the collision questions, for the grid's tests)

  // Menu food legend, using the same rendered icons.
  $('legend').innerHTML = FOOD_IDS.map((id) => {
    const f = FOODS[id];
    const alt = f.altLabel ? `<em class="ult"><kbd>Q</kbd> ${f.altLabel.replace(/^([^:]+):/, '<b>$1</b>:')}</em>` : ''; // (0.31) the ultimate alt
    return `<li><img ${pic(id)} alt=""><div><b>${f.name}</b><span>${f.hint}</span>${alt}</div></li>`;
  }).join('');

  // ... and the support utensils, with the same art as the design sheet
  $('ulegend').innerHTML = UTENSILS.map((u) => `<li><img ${pic(`ut:${u.id}`)} alt=""><div><b>${u.name} · ${u.role}${u.legendary ? ' · Golden Lunchbox and King of the Utensil' : ''}</b><span>${u.buff}</span><em>${u.trade}</em></div></li>`).join('');

  const menu = $('menu'), pause = $('pause'), end = $('end'), touch = $('touch');
  let playing = false;

  // (0.57) Cooking Pot Wars on a touch screen: one action button, named for what it would do right now (set the pot
  // down, the ladle, the turret, climb out). (2.1: only there, and only while there's something to do: you sniff with
  // the menu over the alt button, altmenu.js)
  const POT_ACT = { place: 'Place pot', ladle: 'Ladle', turret: 'Turret', out: 'Climb out' };
  function potActionLabel() {
    const b = $('tPot'), act = playing && game.mode === 'pots' && input.isTouch ? game.pots.touchAction(game.player) : null;
    const txt = POT_ACT[act] || '';
    if (b.textContent !== txt) b.textContent = txt;
    b.hidden = !act;
  }
  setInterval(potActionLabel, 200);
  // The touch buttons a mode has (0.86: also at each online round's start: a room changes modes between rounds,
  // and King of the Utensil's Drop button never showed online)
  function modeButtons() {
    $('tLadle').hidden = game.mode !== 'king'; $('tTurret').hidden = true;
    $('tLadle').textContent = 'Drop'; // (0.54: King of the Utensil: drop the Legendary in hand)
  }
  function enterPlay(lock = true) {
    input.letGo(); // (1.2)
    closeStage(); // (0.78: the Locker's contents stay; they used to be hidden here for good: an empty Locker after a match)
    game.paused = false;
    playing = true;
    input.enabled = true;
    menu.hidden = true; end.hidden = true; pause.hidden = true;
    hud.show(true);
    touch.hidden = !input.isTouch;
    // (0.57) Cooking Pot Wars on a touch screen: one action button does the pot, the ladle and the turret (potActionLabel)
    modeButtons();
    potActionLabel();
    $('sb-open').hidden = game.mode !== 'sandbox'; $('sandbox').hidden = true; // (0.55: the Test World's tools)
    $('pause-lobby').hidden = !game.online; $('chatbar').hidden = true; // (0.68: the room lobby and chat, online)
    if (lock && !input.isTouch) input.requestLock(true);
  }
  const MODE_NAME = { classic: 'Classic', chef: "Chef's Choice", pots: 'Cooking Pot Wars', squads: 'Squads', king: 'King of the Utensil', rotten: 'Gone Rotten', cake: 'Save the Cake', crumb: 'Last Crumb' };
  const records = new Records();
  game.cakeBest = (n) => { records.reload(); return records.best[`cake${n}`] || 0; }; // (1.6)
  let matchOpts = {}; // what "Play again" repeats
  // Match settings, remembered between visits and shared by Play vs bots and Play online: mode, team
  // size, map, bot difficulty (online rooms can also have no bots: onlineBots 'off'), your team.
  let botLevel = 'medium', onlineBots = 'medium', selMode = 'classic', teamSize = 1, myTeamPick = -1;
  const crew = { cake: CREW.cake[2], crumb: CREW.crumb[2] }; // (1.6) how many of you, in the modes for a few
  let crumbMaps = 'mix', crumbPts = POINTS[0]; // (2.0) Last Crumb: its maps (crumb/list.js), how many crumbs win
  let pickedSize = 1, potSize = 3; // the team size picked for Classic and Chef's Choice, and (1.3.2) Cooking Pot Wars' own: a look at that mode put you in Trios everywhere
  try {
    const v = localStorage.getItem('tt-bots'); if (BOT_LEVELS[v]) botLevel = v;
    const o = localStorage.getItem('tt-online-bots'); if (BOT_LEVELS[o] || o === 'off') onlineBots = o;
    const m = localStorage.getItem('tt-mode') || localStorage.getItem('tt-online-mode'); if (MODE_NAME[m]) selMode = m;
    for (const k in crew) { const n = +localStorage.getItem(`tt-crew-${k}`); if (n >= CREW[k][0] && n <= CREW[k][1]) crew[k] = n; }
    crumbMaps = mapWord(mapSet(localStorage.getItem('tt-crumb-maps'))); crumbPts = cleanPoints(localStorage.getItem('tt-crumb-pts'));
    pickedSize = cleanSize(localStorage.getItem('tt-team')); potSize = cleanSize(localStorage.getItem('tt-team-pots'), 'pots');
    myTeamPick = Number(localStorage.getItem('tt-myteam') ?? -1);
    if (!Number.isInteger(myTeamPick)) myTeamPick = -1;
  } catch { /* storage blocked */ }
  const save = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* storage blocked */ } };
  const settings = $('match-settings');
  const forOnline = () => settings.classList.contains('online');
  const TEAM_NOTE = {
    1: 'Every Titan for themselves.',
    2: '6 teams of 2. Teammates can\'t splat each other, but their food can still freeze, slow, trip or burn you. The last team standing wins.',
    3: '4 teams of 3. Teammates can\'t splat each other, but their food can still freeze, slow, trip or burn you. The last team standing wins.',
    4: '3 teams of 4. Teammates can\'t splat each other, but their food can still freeze, slow, trip or burn you. The last team standing wins.',
  };
  // (1.3.2) Always two teams, always alone, or Fresh against Rotten.
  const FIXED_TEAMS = new Set(['squads', 'king', 'rotten', 'cake', 'crumb']);
  // (0.96) The rules of the picked mode, under the cards.
  const MODE_RULES = {
    classic: 'Grab food as you go: it lies all over the map, and bananas heal. Splatted Titans drop a green cross (+30 health), and whoever has the most splats hits harder. The Soap Tide closes in from the edges. The last one standing wins.',
    chef: 'Pick 1 to 4 foods that never run out; the bots bring just as many. No food lies around: green crosses heal you, and splatted Titans drop more of them. Whoever has the most splats hits harder. The last one standing wins.',
    pots: 'Hide your team\'s pot, smash theirs with your ladle and carry them home. You come back at your pot while it stands. The last pot wins.',
    squads: 'Two equal teams, 4 minutes. Every splat scores for your team, and splatted Titans are back in 4 s. The most team splats wins.',
    king: 'Two Legendary utensils land in the middle. Fight over them: steal one, keep it, splat everyone. You come back when splatted. The most splats in 4 minutes wins.',
    rotten: 'Two of you turn Rotten and hunt the rest. Stay Fresh: claim the zones (two are open at a time), then get into the fridge. Caught? You get up Rotten: pick a kind, pounce, and hunt your old friends. Food bursts the Rotten, but they come back.',
  };
  MODE_RULES.cake = 'Hungry bugs want your cake. Splat them before they carry its ten slices off. The waves never stop and keep getting harder, with a big boss every fifth one. After each wave you pick an upgrade: stack them, and mix two into a super one. How far can you get?';
  MODE_RULES.crumb = 'Everyone for themselves, in short rounds, each on another small map with a trick of its own. Food lies about and comes back, and what you hold at the end you keep for the next round. The soap closes in fast. Last one standing takes the crumb, and everyone who lost picks an upgrade.';
  const bots = (n) => `${n} bot${n === 1 ? '' : 's'}`;
  const CREW_NOTE = { cake: (n) => `${n === 1 ? 'You alone: fewer bugs come.' : `You and ${bots(n - 1)}. More of you, more bugs.`} ${records.best[`cake${n}`] ? `Your best with ${n === 1 ? 'just you' : n}: wave ${records.best[`cake${n}`]}.` : 'Every run starts easy.'}`, crumb: (n) => `You against ${bots(n - 1)}. Short rounds, and the last one standing takes the crumb.` };
  const ownFoods = () => selMode === 'chef' || selMode === 'cake'; // (the modes where you bring foods that never run out)
  const syncLevel = () => {
    const lv = forOnline() ? onlineBots : botLevel;
    teamSize = cleanSize(selMode === 'pots' ? potSize : pickedSize, selMode); // (0.54: Squads always two teams, King always solo; the pick stays for the other modes)
    document.querySelectorAll('#botlevel button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === lv)));
    document.querySelectorAll('#mappick button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.map === mapId)));
    document.querySelectorAll('#onlinemode button, .modes .mode').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === selMode)));
    const fixed = FIXED_TEAMS.has(selMode); // (1.3.2) nothing to pick there: no team buttons at all
    $('team-row').hidden = $('team-note').hidden = fixed; $('step-arena').textContent = fixed ? '2 · Arena' : '2 · Teams and arena';
    document.querySelectorAll('#teamsize button').forEach((b) => {
      b.setAttribute('aria-pressed', String(+b.dataset.team === teamSize));
      b.hidden = selMode === 'pots' && b.dataset.team === '1'; // Cooking Pot Wars is a team game
    });
    if (!fixed) $('team-note').textContent = TEAM_NOTE[teamSize];
    const cr = selMode === 'crumb'; // (2.0) Last Crumb: maps of its own, and how many crumbs win
    $('map-row').hidden = cr; $('crumbmap-row').hidden = $('crumbpts-row').hidden = $('crumbpts-note').hidden = !cr; $('map-note').textContent = cr ? crumbMapNote() : MAPS[mapId].blurb; if (cr) syncPoints();
    const few = CREW[selMode]; // (1.6) a mode for a few: how many; one difficulty for everyone
    const lvl = !few || selMode === 'crumb'; // (1.7: against bots, you choose how good they are)
    $('crew-row').hidden = $('crew-note').hidden = !few; $('bots-row').hidden = $('botlevel-note').hidden = !lvl; $('crew-row').querySelector('b').textContent = selMode === 'crumb' ? 'Players' : 'Crew';
    if (few) { for (const b of document.querySelectorAll('#crewsize button')) { b.hidden = +b.dataset.crew < few[0] || +b.dataset.crew > few[1]; b.setAttribute('aria-pressed', String(+b.dataset.crew === crew[selMode])); } $('crew-note').textContent = CREW_NOTE[selMode](crew[selMode]); $('step-arena').textContent = selMode === 'crumb' ? '2 · Players and arena' : '2 · Crew and arena'; }
    renderTeamPick();
    $('mode-rules').textContent = MODE_RULES[selMode]; // (0.96: the cards say it in a few words, this says it all)
    $('chef').hidden = !ownFoods();
    $('potmenu-row').hidden = selMode !== 'pots';
    renderStart(); renderQuick();
  };
  // Your team (Play vs bots): a team, or "Any" (the emptiest one, with bots for teammates).
  function renderTeamPick() {
    const n = teamCount(teamSize);
    $('teampick-row').hidden = !n || selMode === 'squads';
    if (!n || selMode === 'squads') return; // (Squads: the game splits everyone into two teams)
    if (myTeamPick >= n) myTeamPick = -1;
    const html = `<button type="button" data-t="-1" aria-pressed="${myTeamPick < 0}"><b>Any team</b><small>The game picks</small></button>`
      + TEAMS.slice(0, n).map((T, t) => `<button type="button" data-t="${t}" aria-pressed="${myTeamPick === t}" style="--c:${T.color}"><b>${T.short}</b><small>You + ${teamSize - 1} bot${teamSize > 2 ? 's' : ''}</small></button>`).join('');
    if ($('teampick').innerHTML !== html) $('teampick').innerHTML = html;
  }
  $('teampick').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-t]');
    if (!b) return;
    myTeamPick = +b.dataset.t; save('tt-myteam', myTeamPick);
    renderTeamPick();
  });
  $('botlevel').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-level]');
    if (!b) return;
    if (forOnline()) { onlineBots = b.dataset.level; save('tt-online-bots', onlineBots); }
    else { botLevel = b.dataset.level; save('tt-bots', botLevel); }
    syncLevel();
  });
  const pickMode = (m) => { selMode = m; save('tt-mode', selMode); syncLevel(); };
  $('onlinemode').addEventListener('click', (e) => { const b = e.target.closest('button[data-mode]'); if (b) pickMode(b.dataset.mode); });
  for (const b of document.querySelectorAll('.modes .mode')) b.addEventListener('click', () => pickMode(b.dataset.mode));
  $('crewsize').addEventListener('click', (e) => { const b = e.target.closest('button[data-crew]'); if (b) { crew[selMode] = +b.dataset.crew; save(`tt-crew-${selMode}`, crew[selMode]); syncLevel(); } });
  $('teamsize').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-team]');
    if (!b || b.disabled) return;
    if (selMode === 'pots') { potSize = +b.dataset.team; save('tt-team-pots', potSize); } else { pickedSize = +b.dataset.team; save('tt-team', pickedSize); }
    syncLevel();
  });
  // (2.0) Last Crumb's maps: Mix (all the small ones), or the ones you tap; and how many crumbs win.
  const crumbMapNote = () => { const L = mapSet(crumbMaps); return crumbMaps === 'mix' ? 'A new map every round, until you have played them all. Each has a gimmick you can use.' : L.length === 1 ? `Every round here. ${MAPS[L[0]].blurb}.`.replace('..', '.') : `These ${L.length}, taking turns.`; };
  const syncPoints = () => {
    const n = crew.crumb; $('crumbpts').value = crumbPts; $('crumbpts-n').textContent = crumbPts; $('crumbpts-note').textContent = `The first with ${crumbPts} crumbs wins. With ${n} players: about ${minutes(crumbPts, n)} minutes.`;
    for (const b of document.querySelectorAll('#crumbmaps button')) b.setAttribute('aria-pressed', String(b.dataset.cm === 'mix' ? crumbMaps === 'mix' : crumbMaps !== 'mix' && mapSet(crumbMaps).includes(b.dataset.cm)));
  };
  $('crumbmaps').innerHTML = `<button type="button" data-cm="mix">🎲 Mix</button>${CRUMB_ALL.map((id) => `<button type="button" data-cm="${id}">${MAPS[id].name.split(',')[0]}</button>`).join('')}`;
  $('crumbmaps').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cm]'); if (!b) return; const id = b.dataset.cm, L = crumbMaps === 'mix' ? [] : mapSet(crumbMaps);
    crumbMaps = id === 'mix' ? 'mix' : mapWord(L.includes(id) ? L.filter((x) => x !== id) : [...L, id]); save('tt-crumb-maps', crumbMaps); syncLevel();
  });
  $('crumbpts').addEventListener('input', (e) => { crumbPts = cleanPoints(e.target.value); save('tt-crumb-pts', crumbPts); syncPoints(); });
  // Picking a map rebuilds the kitchen (or the yard) right away: the bots behind the menu move there too.
  $('mappick').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-map]');
    if (!b || b.dataset.map === mapId) return;
    mapId = b.dataset.map;
    save('tt-map', mapId);
    syncLevel();
    if (!playing) whileLoading(() => { if (!playing && game.setMap(mapId)) game.newMatch(false); });
  });
  // The settings block lives in whichever screen is open: Play vs bots or Play online.
  const placeSettings = (online) => {
    if (online) $('online-settings').appendChild(settings); else $('play-settings').appendChild(settings);
    settings.classList.toggle('online', online);
    syncLevel();
  };
  game.onMapChange = () => { applyQuality(qKey); warmUp?.map(); }; // fog distance, shadows and atmosphere for the new map
  // (0.99) Building another map takes a moment: "Loading" is on screen before it starts. The last one asked for counts.
  let loadingFor = 0;
  function whileLoading(fn, map = null, mode = '') { // (1.3.1) map, mode: for a match, on the loading screen
    const n = ++loadingFor, root = document.documentElement; root.classList.add('busy'); if (map) loading.show((MAPS[map]?.name || map).split(',')[0], mode);
    requestAnimationFrame(() => setTimeout(() => { if (n !== loadingFor) return; try { fn(); } finally { root.classList.remove('busy'); } }, 0));
  }
  function start(opts = matchOpts) {
    sfx.unlock();
    if (opts.mode === 'crumb') { game.crumbMap = crumbMaps; game.crumbPoints = crumbPts; } // (2.0)
    const where = opts.map || (opts.mode === 'crumb' ? game.arena.crumb.firstMap(crumbMaps) : mapId); // (0.55: the Test World has its own map)
    const go = () => {
      game.botLevel = botLevel;
      game.setMap(where);
      matchOpts = opts; keeper.forget();
      game.newMatch(true, opts);
      enterPlay();
    };
    if (where === game.world.mapId) { loadingFor++; document.documentElement.classList.remove('busy'); go(); } else whileLoading(go, where, opts.mode === 'sandbox' ? 'Try anything' : MODE_NAME[opts.mode] || 'Food Fight');
  }
  async function toMenu() {
    game.highlights.stop(); if (playing && !game.online) keeper.forget(); keeper.leftRoom(); // (1.2: left on purpose; 1.9.2: leaving a room took the saved match against bots with it)
    $('loadout').hidden = true;
    pay.due = false; playing = false; // (1.4.1: first: as the others went, a Rotten could be paid for a win on the way out)
    if (game.online) await game.stopOnline();
    input.enabled = false; end.hidden = true; pause.hidden = true; hud.show(false); touch.hidden = true;
    game.paused = false; // (0.88: left from the pause card, the match behind the menu stood still, frozen in the air)
    menu.hidden = false; input.exitLock(); renderCarry();
    showScreen('home');
    game.setMap(mapId); // an online room may have played the other map
    game.newMatch(false);
  }
  // (1.2) The match goes on after a crash, a reload, a closed tab: a note of it is kept while you play (resume.js), and
  // the menu offers it. Online: the way back to the room.
  const keeper = new Keeper(game, {
    on: () => playing && !game.online && !!game.player && game.mode !== 'sandbox' && (game.mode === 'crumb' ? !!game.arena.crumb.saved && game.arena.crumb.phase !== 'done' : game.player.alive || game.player.respawnAt > 0 || game.player.waiting), // (1.4.1: not once you're out: it was offered again, to watch)
    opts: () => matchOpts,
    more: () => ({ paid: pay.due ? 0 : 1 }), room: () => (playing && game.online && game.net ? { code: game.net.roomName, nick: game.net.name } : null),
    news: () => { if (!playing) renderCarry(); },
  });
  let found = null, lookT = 0, lentNick = ''; // (lentNick: a name put back for you, not one you typed)
  function renderCarry() {
    found = keeper.find(); if (found?.live) { found = null; clearTimeout(lookT); lookT = setTimeout(() => { if (!playing) renderCarry(); }, 3200); } // (another tab may be playing it right now)
    const box = $('carry-on'), S = found?.match, Q = found?.room;
    box.hidden = !S && !Q;
    if (found?.gaveUp) { $('menu-error').hidden = false; $('menu-error').textContent = 'That match kept stopping the game, so it was let go. A new one should be fine.'; }
    if (box.hidden) return;
    $('co-title').textContent = S ? (window.__ttSafe ? 'The game stopped, but your match is saved' : 'Your match is still here') : 'You were in an online room';
    $('co-what').textContent = S ? sayIt(S, MODE_NAME[S.mode] || 'Match', MAP_SHORT[S.map] || MAPS[S.map]?.name.split(',')[0] || S.map) : `Room "${Q.code}"`;
    $('co-go').textContent = S ? 'Continue match' : 'Go back in';
  }
  $('co-no').addEventListener('click', () => { keeper.forget(); keeper.leftRoom(); renderCarry(); });
  $('co-go').addEventListener('click', () => {
    if (found?.room) { const Q = found.room; keeper.leftRoom(); showScreen('online'); $('roomcode').value = Q.code; if (Q.nick) $('nick').value = lentNick = Q.nick; $('online').requestSubmit(); renderCarry(); return; }
    const S = found?.match; if (!S) return;
    sfx.unlock(); keeper.again(S); found = null; $('carry-on').hidden = true; $('menu-error').hidden = true;
    const go = () => {
      try { game.setMap(S.map); matchOpts = bringBack(game, S); enterPlay(); if (S.paid) pay.due = false; } catch (e) { // (a note that doesn't fit any more: a new match instead of nothing)
        console.warn('[resume]', e); keeper.forget(); toMenu(); $('menu-error').hidden = false; $('menu-error').textContent = 'That match could not be brought back, sorry.';
      }
    };
    if (S.map === game.world.mapId) { loadingFor++; document.documentElement.classList.remove('busy'); go(); } else whileLoading(go, S.map, MODE_NAME[S.mode] || 'Food Fight');
  });
  let tryId = null; // the Locker: a skin being tried on (not owned)
  // Menu screens: home, Play vs bots, Play online, Locker, Settings, How to play.
  const panel = document.querySelector('.menu-panel');
  function showScreen(name) {
    for (const el of document.querySelectorAll('.screen')) el.hidden = el.dataset.screen !== name;
    if (name === 'home') { game.renderDaily?.(); renderGift(); } // (0.89: the daily challenges, up to date)
    const df = document.getElementById('daily-float'); if (df) df.hidden = name !== 'home';
    if (name === 'locker') { $('locker').hidden = false; openStage(); } else { closeStage(); if (tryId) { tryId = null; renderLocker(); } }
    if (name === 'play') placeSettings(false);
    if (name === 'save') { renderSave(); saveSay('You keep every skin you already have here.'); $('save-enter').value = ''; }
    if (name === 'account') account.open();
    if (name === 'online') { placeSettings(true); onlineHelp(); }
    panel.scrollTop = 0;
    const focus = name === 'online' ? $('nick') : document.querySelector(`.screen[data-screen="${name}"] .back`) || $('quick');
    requestAnimationFrame(() => focus?.focus({ preventScroll: true }));
  }
  for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => showScreen(b.dataset.go));
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && !menu.hidden && !playing && $('box-open').hidden && $('gift-open').hidden && $('world').hidden) showScreen('home'); }); // (1.4.3: an open box or gift has the Esc for itself)
  // The Start button says what it starts (Chef's Choice needs its foods first).
  function renderStart() {
    const btn = $('play-start'), left = chef.n - chef.pick.length;
    const name = MODE_NAME[selMode];
    const potLeft = selMode === 'pots' ? 5 - potPick.length : 0;
    btn.disabled = (ownFoods() && left > 0) || potLeft > 0;
    btn.textContent = potLeft > 0 ? `Pick ${potLeft} more food${potLeft > 1 ? 's' : ''} for your pot` : btn.disabled ? `Pick ${left} more food${left > 1 ? 's' : ''}` : `Start ${name}${teamSize > 1 && teamSize < 6 ? ` · ${TEAM_LABEL[teamSize]}` : ''}`;
  }
  // (0.96) PLAY on the first screen: one tap, and you're gliding in with the mode, map and teams you had last
  // time (foods still to pick are picked for you).
  const MAP_SHORT = { kitchen: 'Kitchen', backyard: 'Backyard', restaurant: 'Restaurant' };
  function renderQuick() {
    $('quick-what').textContent = `${MODE_NAME[selMode]} · ${selMode === 'crumb' ? (crumbMaps === 'mix' ? 'Mix of maps' : mapSet(crumbMaps).length > 1 ? `${mapSet(crumbMaps).length} maps` : MAPS[mapSet(crumbMaps)[0]].name.split(',')[0]) : MAP_SHORT[mapId] || MAPS[mapId].name}${CREW[selMode] ? ` · ${crew[selMode] === 1 ? 'Just me' : selMode === 'crumb' ? `${crew[selMode]} players` : `${crew[selMode]} of you`}` : FIXED_TEAMS.has(selMode) ? '' : ` · ${TEAM_LABEL[teamSize]}`}`;
  }
  const fillUp = (have, n) => [...have, ...[...FOOD_IDS].filter((id) => !have.includes(id)).sort(() => Math.random() - 0.5)].slice(0, n);
  $('quick').addEventListener('click', () => start({ mode: selMode, team: teamSize, myTeam: myTeamPick, potMenu: fillUp(potPick, 5), crew: crew[selMode], ...(ownFoods() ? { loadout: fillUp(chef.pick, chef.n), utensil: chefUtensil || null } : {}) }));
  $('play-start').addEventListener('click', () => {
    if (ownFoods() && chef.pick.length !== chef.n) return;
    if (selMode === 'pots' && potPick.length !== 5) return;
    start({ mode: selMode, team: teamSize, myTeam: myTeamPick, potMenu: [...potPick], crew: crew[selMode], ...(ownFoods() ? { loadout: [...chef.pick], utensil: chefUtensil || null } : {}) });
  });
  $('again').addEventListener('click', () => start());

  // (0.55) The Test World: a sandbox in a huge white box, and its tools (sandbox.js)
  $('test-open').addEventListener('click', () => start({ mode: 'sandbox', map: 'test' }));
  const sbPanel = $('sandbox');
  $('sb-body').innerHTML = Sandbox.panelHtml((id) => pic(`ut:${id}`), pic);
  const sbMaps = () => { const at = game.sandbox.map; $('sb-nomap').hidden = !at; for (const b of sbPanel.querySelectorAll('[data-sbmap]')) b.setAttribute('aria-pressed', b.dataset.sbmap === at); };
  const sbShow = (on) => {
    if (game.mode !== 'sandbox' || !playing) on = false;
    sbPanel.hidden = !on; if (on) sbMaps();
    // (0.57) on a touch screen the game's buttons sit where the panel is: they step aside while it's open
    if (input.isTouch) { touch.hidden = on || !playing; if (on) { input.touch.fire = false; input.touch.move.x = input.touch.move.y = 0; } }
    if (on) input.exitLock(); else if (!input.isTouch && playing && pause.hidden && game.mode === 'sandbox') input.requestLock(true);
  };
  $('sb-open').addEventListener('click', () => sbShow(sbPanel.hidden));
  $('sb-close').addEventListener('click', () => sbShow(false));
  addEventListener('keydown', (e) => { if (e.code === 'KeyT' && !e.repeat && playing && game.mode === 'sandbox' && pause.hidden) { sbShow(sbPanel.hidden); e.preventDefault(); } });
  sbPanel.addEventListener('click', (e) => {
    const S = game.sandbox, b = e.target.closest('button');
    if (!b || !S.active) return;
    const act = b.dataset.sb;
    if (act === 'dummy') S.spawnDummy('still'); else if (act === 'walk') S.spawnDummy('walk'); else if (act === 'bot') S.spawnDummy('bot');
    else if (['wall', 'pillar', 'box', 'steps'].includes(act)) S.build(act);
    else if (act === 'heal') S.healDummies(); else if (act === 'clear') S.clear();
    else if (act === 'nomap') S.takeMap();
    else if (b.dataset.sbmap) whileLoading(() => { S.putMap(b.dataset.sbmap); sbShow(false); }, b.dataset.sbmap, 'Test World'); // (2.1)
    else if (b.dataset.food) S.giveFood(b.dataset.food);
    else if (b.dataset.ut) S.giveUtensil(b.dataset.ut);
  });
  sbPanel.addEventListener('change', (e) => {
    const t = e.target.dataset?.sbt;
    if (t === 'god') game.sandbox.god = e.target.checked;
    if (t === 'endless') game.sandbox.setEndless(e.target.checked);
  });
  setInterval(() => { // the damage meter
    if (sbPanel.hidden || !game.sandbox.active) return;
    const m = game.sandbox.meter(), txt = `Damage to dummies: ${m.d} in the last 5 s (${m.dps} a second)`;
    if ($('sb-meter').textContent !== txt) $('sb-meter').textContent = txt;
  }, 300);

  // Locker: pick a skin. Remembered on this device and shown to everyone online.
  // 0.30: coins and skin packs. Pack skins are bought with coins (one by one, or the rest of the pack
  // for less); tapping one you don't own tries it on the stage.
  const wallet = new Wallet();
  game.wallet = wallet;
  let skinId = 'chef';
  const dress = () => {
    skinId = 'chef';
    try { const s = localStorage.getItem(key('tt-skin')); if (SKIN_BY_ID[s] && wallet.owns(s)) skinId = s; } catch { /* storage blocked */ }
    game.playerSkin = skinId;
  };
  dress();
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const coins = (n) => `<i class="coin" aria-hidden="true"></i>${fmt(n)}`;
  const lockerGrid = $('locker-grid'), packsEl = $('locker-packs'), buyEl = $('locker-buy');
  const card = (s) => {
    const own = wallet.owns(s.id);
    return `<button type="button" data-id="${s.id}" aria-pressed="false" class="${own ? '' : 'locked'}${s.rarity === 'mythic' ? ' mythic' : ''}" style="--rar:${RARITY[s.rarity].color}" title="${s.desc}"><img ${pic(`skin:${s.id}`)} alt=""><b>${s.name}</b><small>${RARITY[s.rarity].name}</small></button>`;
  };
  // (0.76) Skin boxes, Blooket style: what's in each box and how likely each skin is (tap one to try it on)
  const boxArt = (B, big = false) => `<div class="box-art${big ? ' big' : ''}" style="--b1:${B.color};--b2:${B.color2}"><i class="box-lid"></i><i class="box-body"><img ${pic(B.icon)} alt=""></i></div>`;
  // (1.4) your level: a chip on the menu, a line with its bar in the Locker
  const levelChip = (L) => `<span>Level ${L.level}</span><i class="bar"><i style="width:${Math.round(L.k * 100)}%"></i></i>`;
  const nextReward = (n) => (n % FREE_BOX_EVERY !== 0 ? `${LEVEL_COINS} coins` : wallet.allDone ? `${SPARE_COINS} coins` : 'a free Skin Box');
  const levelLine = (L) => `<b>Level ${L.level}</b><small>${fmt(L.need - L.have)} coins to level ${L.level + 1}: ${nextReward(L.level + 1)}</small><i class="bar"><i style="width:${Math.round(L.k * 100)}%"></i></i>`;
  const pct = (x) => (x >= 10 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x.toFixed(2)).replace(/\.0+$/, '') + '%';
  function renderLocker() {
    lockerGrid.innerHTML = SKINS.filter((s) => wallet.owns(s.id)).map(card).join('');
    packsEl.innerHTML = '<p class="step-sub"><b>Skin boxes</b> · open one for a random skin. One you already have pays coins back, and you never get more than 2 of those in a row from a box</p>' + PACKS.map((B) => {
      const all = packSkins(B.id), odds = new Map(wallet.odds(B.id).map(([sk, x]) => [sk.id, x])), have = all.filter((sk) => wallet.owns(sk.id)).length, done = have === all.length;
      const sure = wallet.sureIn(B.id), free = wallet.free > 0, poor = !free && wallet.coins < B.price;
      return `<section class="box" data-box="${B.id}" style="--b1:${B.color};--b2:${B.color2}">`
        + `<div class="box-top">${boxArt(B)}<div class="box-info"><h3>${B.name}</h3><p>${B.desc} <b>${have}/${all.length} collected</b></p>`
        + (done ? '<span class="box-done">Complete! Every skin in this box is yours</span>'
          : `<button type="button" class="btn${free ? ' free' : ''}" data-open="${B.id}" ${poor ? 'disabled' : ''}>${free ? 'Open for free' : `Open · ${coins(B.price)}`}</button>${poor ? `<small>${fmt(B.price - wallet.coins)} more coins to go</small>` : ''}`
            + `<small class="box-luck${sure || !have ? '' : ' sure'}">${!have ? 'The first one is always a new skin' : sure ? `A new skin for sure ${sure === 1 ? 'within 2 boxes' : `within ${sure + 1} boxes`}` : '★ The next one is a new skin for sure!'}</small>`)
        + '</div></div><div class="box-odds">'
        + all.map((sk) => `<button type="button" data-id="${sk.id}" aria-pressed="false" class="${wallet.owns(sk.id) ? 'got' : ''}${sk.rarity === 'mythic' ? ' mythic' : ''}" style="--rar:${RARITY[sk.rarity].color}" title="${sk.desc}"><img ${pic(`skin:${sk.id}`)} alt=""><b>${sk.name}</b><small>${RARITY[sk.rarity].name}${done ? '' : ` · ${pct(odds.get(sk.id) || 0)}`}</small></button>`).join('')
        + '</div></section>';
    }).join('');
    const shown = tryId || skinId;
    for (const b of document.querySelectorAll('#locker [data-id]')) b.setAttribute('aria-pressed', b.dataset.id === shown ? 'true' : 'false');
    const s = SKIN_BY_ID[shown];
    $('locker-now').innerHTML = `${tryId ? 'Trying on' : 'Wearing'} <b style="color:${RARITY[s.rarity].color}">${s.name}</b>: ${s.desc}`;
    if (tryId) {
      const B = boxOf(s.pack), x = wallet.odds(s.pack).find(([sk]) => sk.id === tryId)?.[1] || 0, free = wallet.free > 0;
      buyEl.hidden = false;
      buyEl.innerHTML = `<p>${s.name} is in the <b>${B.name}</b>: a ${pct(x)} chance in the next one.</p>`
        + `<button type="button" class="btn" data-open="${B.id}" ${!free && wallet.coins < B.price ? 'disabled' : ''}>Open the ${B.name} · ${free ? 'free' : coins(B.price)}</button><button type="button" class="btn ghost" data-untry>Back to ${SKIN_BY_ID[skinId].name}</button>`;
    } else { buyEl.hidden = true; buyEl.innerHTML = ''; }
    $('locker-coins').innerHTML = coins(wallet.coins);
    $('home-coins').innerHTML = coins(wallet.coins) + (wallet.free ? ` <u class="freebox">${wallet.free > 1 ? `${wallet.free} free boxes` : 'Free box!'}</u>` : '');
    const lv = wallet.level();
    $('home-level').innerHTML = levelChip(lv); $('locker-level').innerHTML = levelLine(lv);
    $('to-boxes').innerHTML = wallet.free ? `Skin Boxes · <b>${wallet.free} free!</b>` : 'Skin Boxes'; $('to-boxes').classList.toggle('ghost', !wallet.free);
    $('save-free').hidden = !wallet.free;
    $('locker-open').querySelector('span').textContent = `Skins · wearing ${SKIN_BY_ID[skinId].name}`;
  }
  const wear = (id) => {
    skinId = id; tryId = null; game.playerSkin = id;
    try { localStorage.setItem(key('tt-skin'), id); } catch { /* storage blocked */ }
  };
  $('locker').addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.open) {
      openBox(t.dataset.open);
      return;
    } else if (t.hasAttribute('data-untry')) {
      tryId = null;
    } else if (t.dataset.id) {
      if (wallet.owns(t.dataset.id)) wear(t.dataset.id); else tryId = t.dataset.id;
      panel.scrollTo({ top: 0, behavior: 'smooth' }); // the stage, on phones scrolled away
    } else return;
    renderLocker();
    showOnStage(tryId || skinId);
  });
  // (1.3.4) The save code (savecode.js): yours to copy, and a box to type one in from another device
  const names = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
  const renderSave = () => {
    const n = SKINS.filter((s) => s.pack && wallet.owned.has(s.id)).length;
    $('save-coins').innerHTML = coins(wallet.coins);
    $('save-has').innerHTML = `Your code for <b>${fmt(wallet.coins)} coins</b> and <b>${n ? `${n} box skin${n > 1 ? 's' : ''}` : 'your skin'}</b>:`;
    $('save-code').value = makeCode({ coins: wallet.coins, spent: wallet.spent, owned: [...wallet.owned], skin: skinId });
  };
  const saveSay = (text, how = '') => { const p = $('save-say'); p.textContent = text; p.className = how; };
  $('save-copy').addEventListener('click', async () => {
    const box = $('save-code'), b = $('save-copy');
    let ok = false;
    try { await navigator.clipboard.writeText(box.value); ok = true; } catch { /* no clipboard here: the old way */ }
    if (!ok) { box.focus(); box.setSelectionRange(0, 99); try { ok = document.execCommand('copy'); } catch { /* neither */ } }
    b.textContent = ok ? 'Copied!' : 'Hold to copy'; setTimeout(() => { b.textContent = 'Copy'; }, 2200);
  });
  $('save-code').addEventListener('click', () => $('save-code').setSelectionRange(0, 99));
  $('save-in').addEventListener('submit', (e) => {
    e.preventDefault();
    const c = readCode($('save-enter').value);
    if (c.error) {
      return saveSay({ empty: 'Type the code from your other device first.', short: `That code is too short: ${c.n} of 20 letters and numbers.`, long: `That code is too long: it has 20 letters and numbers, this has ${c.n}.`,
        wrong: 'That code is not right. Check it letter by letter: one is wrong.', newer: 'That code is from a newer version of the game. Reload this page and try again.' }[c.error], 'err');
    }
    const r = wallet.absorb(c), more = r.now - r.before;
    if (skinId === 'chef' && c.skin !== 'chef' && wallet.owns(c.skin)) wear(c.skin); // (a new device: dressed as on the other)
    renderLocker(); renderSave();
    $('save-enter').value = '';
    if (!more && !r.skins.length) return saveSay('That code works, but everything in it is here already.', 'ok');
    const got = [more > 0 ? `${fmt(more)} coins` : '', ...r.skins.map((id) => SKIN_BY_ID[id].name)].filter(Boolean);
    saveSay(`Welcome back!${got.length ? ` You got ${names(got)}.` : ''}${more < 0 ? ` You have ${fmt(r.now)} coins now: the rest was spent on your other device.` : ''}`, 'ok');
    sfx.play('coin', null, 1);
  });
  wallet.onChange = () => { renderLocker(); renderSave(); renderGift(); };
  // (1.5) Accounts: a username and a password (accounts.js). Someone else plays now: their coins, skin, records, name…
  // (1.8) the world board of Save the Cake
  const cakeBest = (n) => { records.reload(); return records.best[`cake${n}`] || 0; };
  const board = new Board({ mine: cakeBest });
  const world = worldBoard({ board, mine: cakeBest, link: window.claude && typeof window.claude.use === 'function' ? PUBLIC_URL : '', sound: (id) => sfx.play(id, null, 0.7),
    name: () => { let n = ''; try { n = localStorage.getItem(key('tt-nick')) || ''; } catch { /* storage blocked */ } return n || account.name(); } });
  if (world.link) { const a = $('wb-link').querySelector('a'); a.href = a.textContent = PUBLIC_URL; }
  $('world-open').hidden = !board.there; $('world-open').addEventListener('click', () => world.open());
  $('vic-rows').addEventListener('click', (e) => { if (e.target.closest('.wb-bit')) world.open(game.arena.cake.result?.crew); });
  // a run's place, on its line of the end card
  function toWorld(K) {
    if (!board.there || K.late) return; pay.world = world.link ? '' : 'World board'; const mine = pay.rows;
    board.ran(K, game.online ? game.net.proxies.size + 1 : 1).then((r) => {
      if (!r || pay.rows !== mine) return;
      pay.world = r.place ? `🌍 #${r.place} in the world` : r.wait ? `🌍 up in ${r.wait > 90 ? `${Math.ceil(r.wait / 60)} min` : `${r.wait} s`}` : 'World board';
      const b = $('vic-rows').querySelector('.wb-bit'); if (b) b.textContent = pay.world;
    });
  }
  const account = accountScreen({
    has: () => {
      const n = SKINS.filter((s) => s.pack && wallet.owned.has(s.id)).length, l = wallet.level().level;
      return wallet.coins === STARTER_COINS && !wallet.spent && !n && !wallet.earned ? '' : [`${fmt(wallet.coins)} coins`, n ? `${n} box skin${n > 1 ? 's' : ''}` : '', `level ${l}`].filter(Boolean).join(', ');
    },
    switched: () => {
      wallet.load(); records.load(); board.load(); daily.reload(); tryId = null; dress();
      renderLocker(); renderSave(); renderGift(); renderDaily(); nameMe(); account.chip();
      if (!playing) renderCarry();
    },
    home: () => showScreen('home'), sound: (id) => sfx.play(id, null, 1),
    leave: async () => !board.there || board.leave(), // (1.9.2: before it's deleted: its line on the world board)
  });
  renderLocker(); renderSave();

  // (0.76, 0.77) Opening a box. It drops in and lands; you tap it to crack it (three cracks; it cracks
  // itself if you wait). Light leaks out of the cracks in a colour that climbs toward the skin's rarity
  // (green, then blue, purple...), so a good one builds up. A Legendary or Mythic holds a moment: the room
  // darkens, the box trembles, a riser. Then it bursts: the lid flies, a flash, the screen shakes, confetti
  // and sparkles; and your Titan pops out of the box on the live turntable, waving, on spinning rays of its
  // rarity, with a fanfare (bigger the rarer). A duplicate's coins fly into the coin counter.
  const boxEl = $('box-open');
  document.body.appendChild(boxEl); // (over everything, the menu's own layers too)
  const RANKS = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
  const RAINBOW = ['#ff5a5a', '#ffd23a', '#5fe05a', '#4fb8ff', '#c07aff'];
  let boxing = null;
  // confetti, sparkles and coins on a canvas over the whole screen
  const fxc = { cv: null, x: null, parts: [], raf: 0, last: 0 };
  function fxLoop(now) {
    const { cv, x } = fxc;
    if (!cv || !cv.isConnected) { fxc.raf = 0; return; }
    fxc.raf = requestAnimationFrame(fxLoop);
    const dt = Math.min(0.05, (now - (fxc.last || now)) / 1000); fxc.last = now;
    const pr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    if (cv.width !== Math.round(W * pr) || cv.height !== Math.round(H * pr)) { cv.width = Math.round(W * pr); cv.height = Math.round(H * pr); }
    x.setTransform(pr, 0, 0, pr, 0, 0); x.clearRect(0, 0, W, H);
    // a Legendary or Mythic keeps twinkling while it's shown
    if (boxing && boxing.phase === 'shown' && boxing.rank >= 4 && Math.random() < dt * 14) {
      const c = boxing.anchor(); spawn(1, c.x + (Math.random() - 0.5) * 260, c.y + (Math.random() - 0.5) * 300, { kind: 'spark', speed: 20, up: 30, colors: boxing.colors, life: 1.2, g: -10 });
    }
    fxc.parts = fxc.parts.filter((p) => (p.age += dt) < p.life);
    for (const p of fxc.parts) {
      if (p.kind === 'coin' && p.to) { // a coin homing in on the counter
        const k = Math.min(1, p.age / p.life), e = k * k;
        p.x = p.x0 + (p.to.x - p.x0) * e + Math.sin(k * Math.PI) * p.arc; p.y = p.y0 + (p.to.y - p.y0) * e - Math.sin(k * Math.PI) * 80;
        if (k > 0.97 && !p.done) { p.done = true; sfx.play('coin', null, 0.5); p.hit?.(); }
      } else { p.vy += p.g * dt; p.vx *= 1 - dt * p.drag; p.vy *= 1 - dt * p.drag; p.x += p.vx * dt; p.y += p.vy * dt; }
      p.rot += p.vr * dt;
      const fade = Math.min(1, (p.life - p.age) / 0.35);
      x.globalAlpha = fade; x.save(); x.translate(p.x, p.y); x.rotate(p.rot);
      if (p.kind === 'conf') { x.fillStyle = p.color; x.scale(1, Math.abs(Math.cos(p.rot * 2.3)) + 0.15); x.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size); }
      else if (p.kind === 'coin') { x.fillStyle = '#ffd447'; x.beginPath(); x.ellipse(0, 0, p.size * Math.abs(Math.cos(p.rot)) + 1, p.size, 0, 0, Math.PI * 2); x.fill(); x.fillStyle = '#b8740a'; x.fillRect(-1, -p.size * 0.5, 2, p.size); }
      else { // a four-point sparkle
        x.fillStyle = p.color; x.shadowColor = p.color; x.shadowBlur = 10;
        const r = p.size * (0.6 + 0.4 * Math.sin(p.age * 18 + p.rot));
        x.beginPath(); x.moveTo(0, -r * 2); x.lineTo(r * 0.45, -r * 0.45); x.lineTo(r * 2, 0); x.lineTo(r * 0.45, r * 0.45); x.lineTo(0, r * 2); x.lineTo(-r * 0.45, r * 0.45); x.lineTo(-r * 2, 0); x.lineTo(-r * 0.45, -r * 0.45); x.fill();
      }
      x.restore();
    }
    x.globalAlpha = 1;
  }
  function spawn(n, cx, cy, { kind = 'conf', speed = 600, up = 250, colors = ['#fff'], life = 2.2, g = 900, drag = 1.6, size = 6 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.65);
      fxc.parts.push({ kind, x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, g, drag, life: life * (0.6 + Math.random() * 0.4), age: 0,
        size: size * (0.6 + Math.random() * 0.8), color: colors[(Math.random() * colors.length) | 0], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 });
    }
  }
  // (1.4) coins that fly from one place into a counter
  function coinShower(n, from, to, hit = null) {
    for (let i = 0; i < n; i++) fxc.parts.push({ kind: 'coin', x0: from.x + (Math.random() - 0.5) * 120, y0: from.y + (Math.random() - 0.5) * 80, x: from.x, y: from.y, to, arc: (Math.random() - 0.5) * 160,
      life: 0.7 + i * 0.05, age: 0, size: 7, rot: Math.random() * 6, vr: 9, g: 0, drag: 0, vx: 0, vy: 0, hit });
  }
  const buzz = (ms) => { if (input.isTouch) try { navigator.vibrate?.(ms); } catch { /* not allowed */ } };
  const at = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const later = (ms, f) => boxing?.timers.push(setTimeout(f, ms));

  function openBox(id) {
    if (boxing) return;
    const B = boxOf(id), before = wallet.coins, got = wallet.openBox(id);
    if (!got) return;
    const { skin, fresh, refund, sure, free, done, spare } = got, R = RARITY[skin.rarity], rank = RANKS.indexOf(skin.rarity), all = packSkins(id);
    // (1.4) the rarities of this box, lowest first: the light climbs them one tap at a time, up to the skin's own
    const ladder = [...new Set(all.map((k) => RANKS.indexOf(k.rarity)))].sort((x, y) => x - y), climb = ladder.filter((k) => k <= rank);
    const beams = Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36 + (i % 2) * 9}deg;--d:${(i % 3) * 0.12}s"></i>`).join('');
    const start = free ? before : before - B.price, left = wallet.sureIn(id), complete = wallet.boxDone(id);
    boxEl.hidden = false; menu.inert = true; // (1.4.3: the keys stay with the box)
    boxEl.className = `box-open r-${skin.rarity} drop`;
    boxEl.style.setProperty('--rar', R.color);
    boxEl.innerHTML = `<div class="bo-dim"></div><div class="bo-flash"></div><div class="bo-coins">${coins(before)}</div>`
      + `<div class="bo-ladder" aria-hidden="true">${ladder.map((k) => `<i data-k="${k}" style="--rar:${RARITY[RANKS[k]].color}"><span>${RARITY[RANKS[k]].name}</span></i>`).join('')}</div>`
      + '<div class="bo-stage"><div class="bo-reveal"><div class="bo-rays"></div><div class="bo-model"></div>'
      + `<b class="bo-name">${skin.name}</b><span class="bo-rar">${R.name}</span><span class="bo-tag ${fresh ? 'new' : 'dupe'}">${fresh ? 'NEW!' : `Duplicate · +${fmt(refund)} coins`}</span></div>`
      + `<div class="bo-boxwrap" data-lv="0"><div class="bo-beams">${beams}</div>${boxArt(B, true)}`
      + '<svg class="bo-cracks" viewBox="0 0 100 100" aria-hidden="true"><polyline class="c1" points="48,38 42,52 52,60 44,76"/><polyline class="c2" points="22,44 34,56 28,68 38,84 33,96"/><polyline class="c3" points="76,40 66,54 74,64 62,80 70,96"/></svg>'
      + '<i class="bo-ring"></i></div><b class="bo-up" aria-hidden="true"></b></div>'
      + `<p class="bo-hint">${sure ? 'This one is a new skin for sure!' : free ? `${B.name}: this one is free!` : B.name}</p>`
      // (1.4) the skins of this box: which ones you have, the new one last
      + `<div class="bo-set off"><b>${B.name} ${all.filter((k) => wallet.owns(k.id)).length}/${all.length}</b>${all.map((k) => `<i class="${wallet.owns(k.id) ? 'got' : ''}${fresh && k.id === skin.id ? ' just' : ''}" style="--rar:${RARITY[k.rarity].color}"><img ${pic(`skin:${k.id}`)} alt=""></i>`).join('')}</div>`
      + '<div class="bo-btns off">'
      + `${fresh ? `<button type="button" class="btn" data-bo="wear">Wear ${skin.name}</button>` : ''}`
      + `<button type="button" class="btn ${fresh ? 'ghost' : ''}" data-bo="again">${wallet.free ? 'Open another · free' : `Open another · ${coins(B.price)}`}</button>`
      + '<button type="button" class="btn ghost" data-bo="done">Done</button></div><canvas class="bo-fx"></canvas>';
    const again = boxEl.querySelector('[data-bo="again"]');
    if ((!wallet.free && wallet.coins < B.price) || complete) { again.disabled = true; if (complete) again.textContent = 'Box complete!'; }
    fxc.cv = boxEl.querySelector('.bo-fx'); fxc.x = fxc.cv.getContext('2d'); fxc.parts = []; fxc.last = 0;
    boxing = { id, B, skin, fresh, refund, rank, before, start, after: wallet.coins, done, spare, left, climb, lv: 0, phase: 'drop', timers: [], tapAt: 0,
      colors: rank >= 5 ? RAINBOW.concat('#ffffff') : [R.color, '#ffffff', R.color, '#ffd447'],
      anchor: () => at(boxEl.querySelector('.bo-boxwrap')) };
    if (!fxc.raf) fxc.raf = requestAnimationFrame(fxLoop);
    later(380, () => { sfx.play('boxdrop'); spawn(14, boxing.anchor().x, boxing.anchor().y + 70, { kind: 'conf', speed: 260, up: 60, colors: ['#ffffff88', '#ffffff55'], life: 0.6, size: 4 }); });
    later(620, () => { boxing.phase = 'idle'; boxEl.classList.remove('drop'); boxEl.classList.add('idle'); boxEl.querySelector('.bo-hint').textContent = 'Tap the box to crack it open!'; autoCrack(1500); });
  }
  function autoCrack(ms = 1150) { const lv = boxing.lv; later(ms, () => { if (boxing && boxing.lv === lv && (boxing.phase === 'idle' || boxing.phase === 'crack')) crack(); }); }
  // (1.4) Every tap is a chance: the light in the cracks jumps up a rarity ("Epic or better!"), or the box bursts. It never
  // shows more than what's in it, so an Uncommon is out in two taps and a Mythic keeps climbing for six.
  function crack() {
    const bx = boxing;
    if (!bx || !(bx.phase === 'idle' || bx.phase === 'crack') || performance.now() - bx.tapAt < 220) return;
    bx.tapAt = performance.now();
    const wrap = boxEl.querySelector('.bo-boxwrap'), c = bx.anchor(), top = bx.lv >= bx.climb.length; // top: as high as it goes, this tap opens it
    bx.lv++; bx.phase = 'crack';
    wrap.dataset.lv = Math.min(3, bx.lv); wrap.style.setProperty('--n', bx.lv);
    wrap.classList.remove('hit'); void wrap.offsetWidth; wrap.classList.add('hit');
    sfx.play(`crack${Math.min(6, bx.lv)}`); buzz(10 + bx.lv * 5);
    const cr = bx.climb[Math.min(bx.lv, bx.climb.length) - 1], R = RARITY[RANKS[cr]];
    if (!top) {
      boxEl.style.setProperty('--crack', R.color); boxEl.classList.toggle('crack-mythic', cr >= 5);
      for (const i of boxEl.querySelectorAll('.bo-ladder i')) { i.classList.toggle('on', +i.dataset.k <= cr); i.classList.toggle('now', +i.dataset.k === cr); }
      const up = boxEl.querySelector('.bo-up'), last = cr === +boxEl.querySelector('.bo-ladder i:last-child').dataset.k;
      up.textContent = last ? `${R.name}!!` : `${R.name} or better!`; up.style.color = R.color;
      up.classList.remove('on'); void up.offsetWidth; up.classList.add('on');
      sfx.climbN = cr; sfx.play('climb');
    }
    spawn(8 + bx.lv * 6, c.x, c.y + 20, { kind: 'spark', speed: 300 + bx.lv * 90, up: 120, colors: cr >= 5 ? RAINBOW : [R.color, '#ffffff'], life: 0.7, g: 500, size: 4 });
    boxEl.querySelector('.bo-hint').textContent = top ? '…' : ['Tap again!', 'Higher! Tap again!', 'Even higher!', 'It keeps going!', 'One more!'][Math.min(4, bx.lv - 1)];
    if (!top) { autoCrack(); return; }
    bx.phase = 'hold';
    if (bx.rank >= 4) { // a big one: hold your breath
      boxEl.classList.add('hold');
      sfx.play('boxrise');
      later(1050, burst);
    } else later(200, burst);
  }
  function burst() {
    const bx = boxing;
    if (!bx || bx.phase === 'burst' || bx.phase === 'shown') return;
    bx.phase = 'burst';
    const big = 1 + Math.max(0, bx.rank - 2) * 0.5, c = bx.anchor(), tease = bx.rank >= 5 ? 1300 : bx.rank >= 4 ? 1100 : bx.rank >= 3 ? 750 : 0;
    boxEl.classList.remove('idle', 'hold'); boxEl.classList.add('burst'); boxEl.classList.toggle('tease', tease > 0);
    boxEl.querySelector('.bo-up').classList.remove('on');
    sfx.play('boxburst'); buzz(bx.rank >= 3 ? [30, 30, 60] : 30);
    const party = (k) => {
      spawn(Math.round(70 * big * k), c.x, c.y, { kind: 'conf', speed: 900 * Math.min(1.5, big), up: 380, colors: bx.colors, life: 2.6, size: 6 });
      spawn(Math.round(26 * big * k), c.x, c.y, { kind: 'spark', speed: 700, up: 200, colors: bx.colors, life: 1.3, g: 200, size: 5 });
    };
    party(tease ? 0.35 : 1);
    // the Titan on the live turntable, out of the box (the picture if 3D isn't available)
    const host = boxEl.querySelector('.bo-model');
    if (stage) { host.appendChild(stage.r.domElement); stage.spin = -0.9; stage.vel = 1.2; showOnStage(bx.skin.id); }
    else host.innerHTML = `<img ${pic(`skin:${bx.skin.id}`)} alt="">`;
    later(800, () => { if (boxing === bx) boxEl.querySelector('.bo-boxwrap').style.visibility = 'hidden'; }); // (1.3.8: gone for good, whatever the animations do)
    const hint = boxEl.querySelector('.bo-hint');
    // (1.4) an Epic or better stands there as a shadow first: who is it?
    if (tease) later(260, () => { boxEl.classList.add('shown'); hint.textContent = 'Who is it?'; });
    later(260 + tease, () => {
      bx.phase = 'shown'; boxEl.classList.add('shown'); boxEl.classList.remove('tease');
      if (tease) { party(1); if (stage) stage.waveUntil = stage.t + 1.6; }
      sfx.play(`fan${Math.max(1, bx.rank)}`);
      hint.textContent = bx.fresh ? (bx.rank >= 4 ? `WOW! A ${RARITY[bx.skin.rarity].name} skin!` : 'A new skin for your locker!') : bx.left ? 'Already yours: coins back instead!' : 'Already yours: coins back. The next one is new for sure!';
      if (bx.fresh) tryId = null;
      renderLocker();
    });
    const pill = boxEl.querySelector('.bo-coins');
    if (!bx.fresh) later(1000, () => { // the refund, coin by coin, into the counter
      const n = Math.min(16, 4 + Math.round(bx.refund / 30));
      coinShower(n, bx.anchor(), at(pill)); countTo(pill, bx.start, bx.start + bx.refund, 700 + n * 50);
    });
    else later(300, () => { pill.innerHTML = coins(bx.start); });
    const end = tease + (bx.rank >= 4 ? 1000 : 700);
    later(end, () => { boxEl.querySelector('.bo-set').classList.remove('off'); if (bx.fresh) { sfx.climbN = Math.max(1, bx.rank); sfx.play('climb', null, 0.6); } });
    if (bx.done) later(end + 700, () => { // (1.4) the last one missing: the box is complete, and a thank-you
      const set = boxEl.querySelector('.bo-set'), from = at(set);
      set.classList.add('done'); set.querySelector('b').textContent = `${bx.B.name} complete! +${DONE_COINS} coins`;
      hint.textContent = bx.spare ? `Every skin is yours! Your free boxes turned into ${fmt(bx.spare)} coins` : 'You have every skin in this box!';
      sfx.play('levelup'); spawn(90, from.x, from.y, { kind: 'conf', speed: 800, up: 420, colors: RAINBOW, life: 2.4 });
      coinShower(16, from, at(pill)); countTo(pill, bx.after - DONE_COINS - bx.spare, bx.after, 1500);
    });
    later(end + 200 + (bx.done ? 1400 : 0), () => { boxEl.querySelector('.bo-btns').classList.remove('off'); boxEl.querySelector('[data-bo="done"]').focus({ preventScroll: true }); }); // (1.4.3: Done, so a last Enter too many buys and changes nothing)
  }
  // (1.4) a coin counter that counts up to its new number
  function countTo(el, from, to, ms) {
    const t0 = performance.now(); el.innerHTML = coins(from);
    const tick = () => { if (!el.isConnected) return; const k = Math.min(1, (performance.now() - t0) / ms); el.innerHTML = coins(from + (to - from) * k); if (k < 1) requestAnimationFrame(tick); else el.classList.add('bump'); };
    requestAnimationFrame(tick);
  }
  function closeBox() {
    if (!boxing) return;
    for (const t of boxing.timers) clearTimeout(t);
    if (stage && stage.r.domElement.parentElement !== stage.box) stage.box.appendChild(stage.r.domElement); // (the turntable back in the locker)
    const id = boxing.id; boxing = null; boxEl.hidden = true; menu.inert = false; boxEl.innerHTML = ''; fxc.parts = []; fxc.cv = null;
    levelPop(wallet.levelUps());
    renderLocker(); showOnStage(tryId || skinId);
    packsEl.querySelector(`[data-open="${id}"]`)?.focus({ preventScroll: true });
  }
  boxEl.addEventListener('pointerdown', () => { if (boxing && (boxing.phase === 'idle' || boxing.phase === 'crack')) crack(); });
  boxEl.addEventListener('click', (e) => {
    if (!boxing) return;
    const b = e.target.closest('[data-bo]');
    if (boxing.phase !== 'shown' || !b || b.disabled) return;
    const what = b.dataset.bo, { id, skin } = boxing;
    if (what === 'wear') { wear(skin.id); closeBox(); } else if (what === 'done') closeBox();
    else if (what === 'again') { closeBox(); openBox(id); }
  });
  addEventListener('keydown', (e) => {
    if (!boxing) return;
    if (e.key === 'Escape' && boxing.phase === 'shown') closeBox();
    else if (e.key === ' ' || e.key === 'Enter') { if (e.repeat) e.preventDefault(); else if (boxing.phase === 'idle' || boxing.phase === 'crack') { e.preventDefault(); crack(); } }
  });

  // (1.4) A level reached outside the end of a match (a challenge, a gift, a box): a line at the top for a moment.
  const lvPop = $('levelpop'); let lvT = 0;
  function levelPop(ups, wait = 0) {
    if (!ups.length) return;
    const last = ups[ups.length - 1], boxes = ups.filter((u) => u.box).length, paid = ups.reduce((t, u) => t + (u.coins || 0), 0);
    setTimeout(() => {
      lvPop.innerHTML = `<small>Level ${last.level}!</small>${[boxes ? (boxes > 1 ? `${boxes} free Skin Boxes` : 'A free Skin Box') : '', paid ? `+${paid} coins` : ''].filter(Boolean).join(' and ')}`;
      lvPop.classList.add('on'); clearTimeout(lvT); lvT = setTimeout(() => lvPop.classList.remove('on'), 3400);
      sfx.play('levelup', null, 0.8);
    }, wait);
  }

  // (1.4) The daily gift: a card of seven stamps, one for each day you come by. It never starts over: a day missed is just later.
  const giftEl = $('gift-open'); document.body.appendChild(giftEl);
  function renderGift() { $('gift-chip').hidden = !wallet.giftReady(); }
  let gifting = false;
  function openGift() {
    if (!wallet.giftReady() || !giftEl.hidden) return;
    const n = wallet.gift.n;
    $('gift-coins').innerHTML = coins(wallet.coins);
    $('gift-card').innerHTML = GIFTS.map((g, i) => `<li class="${i < n ? 'done' : i === n ? 'now' : ''}${g === 'box' ? ' gbox' : ''}"><small>${i + 1}</small>${g === 'box' && !wallet.allDone ? '<b>🎁</b><span>Free box</span>' : `<i class="coin" aria-hidden="true"></i><span>${g === 'box' ? SPARE_COINS : g}</span>`}<em aria-hidden="true">✓</em></li>`).join('');
    $('gift-say').textContent = 'Come by on any day for the next stamp. Miss one? Your card waits for you.';
    $('gift-take').textContent = 'Stamp it!'; $('gift-later').hidden = false; $('gift-later').textContent = 'Later';
    giftEl.classList.remove('taken'); giftEl.hidden = false; menu.inert = true; gifting = false;
    fxc.cv = giftEl.querySelector('.bo-fx'); fxc.x = fxc.cv.getContext('2d'); fxc.parts = []; fxc.last = 0;
    $('gift-take').focus({ preventScroll: true });
  }
  function closeGift() { giftEl.hidden = true; menu.inert = false; if (fxc.cv && giftEl.contains(fxc.cv)) { fxc.parts = []; fxc.cv = null; } renderGift(); }
  function takeGift() {
    const from = wallet.coins, g = wallet.takeGift();
    if (!g) { closeGift(); return; } // (taken in another tab)
    const li = $('gift-card').children[g.stamp - 1], c = at(li), pill = $('gift-coins');
    gifting = true; li.classList.remove('now'); li.classList.add('done', 'just'); giftEl.classList.add('taken');
    sfx.play('stamp'); buzz(30);
    if (!fxc.raf) fxc.raf = requestAnimationFrame(fxLoop);
    spawn(g.box ? 80 : 34, c.x, c.y, { kind: 'conf', speed: g.box ? 760 : 460, up: 260, colors: RAINBOW, life: 1.8, size: 5 });
    if (g.box) { sfx.play('fan4'); $('gift-say').textContent = 'The card is full: a free Skin Box! It waits in your Locker.'; }
    else { setTimeout(() => { if (!giftEl.hidden) { coinShower(10, c, at(pill)); countTo(pill, from, from + g.coins, 1100); } }, 250); const more = GIFTS.length - g.stamp; $('gift-say').textContent = more ? `+${g.coins} coins! ${more} more ${more === 1 ? 'stamp' : 'stamps'} to ${wallet.allDone ? `${SPARE_COINS} coins` : 'a free Skin Box'}.` : `The card is full: +${g.coins} coins!`; }
    $('gift-take').textContent = g.box ? 'Open it now' : 'Nice!'; $('gift-later').hidden = !g.box;
    levelPop(wallet.levelUps(), 1500);
  }
  $('gift-chip').addEventListener('click', openGift);
  $('gift-take').addEventListener('click', () => {
    if (!gifting) { takeGift(); return; }
    const box = !$('gift-later').hidden; closeGift();
    if (box) { showScreen('locker'); toBoxes(); }
  });
  $('gift-later').addEventListener('click', closeGift);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !giftEl.hidden) { closeGift(); e.preventDefault(); } });
  // (left open over midnight. 1.4.3: the daily challenges too, and while you look at it)
  const newDay = () => { if (!document.hidden && !menu.hidden) { if (giftEl.hidden) renderGift(); game.renderDaily?.(); } };
  document.addEventListener('visibilitychange', newDay); setInterval(newDay, 60000);
  // the Locker's way to the boxes, past all your skins
  const toBoxes = () => $('locker-packs').scrollIntoView({ behavior: 'auto', block: 'start' });
  $('to-boxes').addEventListener('click', toBoxes);
  renderGift();

  // Locker stage: the selected skin on a live turntable (idles, blinks, waves when picked; drag to spin).
  // Its own small renderer, only alive while the Locker is open.
  let stage = null;
  function openStage() {
    if (stage) return;
    const box = $('locker-stage');
    let r;
    try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { box.hidden = true; return; }
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping;
    box.appendChild(r.domElement);
    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    scene.add(new THREE.HemisphereLight('#fff3e0', '#6b4a2e', 0.8));
    const key = new THREE.DirectionalLight('#ffffff', 2.3); key.position.set(2, 4, 3); scene.add(key);
    const rim = new THREE.DirectionalLight('#9fd0ff', 1.8); rim.position.set(-3, 2.5, -3); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.75, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c; })()),
      transparent: true, depthWrite: false,
    }));
    scene.add(floor);
    const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 30);
    stage = { r, scene, cam, box, rig: null, spin: 0.5, vel: 0.45, drag: null, t: 0, waveUntil: 0, last: performance.now(), raf: 0 };
    const cv = r.domElement;
    cv.addEventListener('pointerdown', (e) => { stage.drag = e.clientX; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (!stage || stage.drag === null) return; const d = (e.clientX - stage.drag) * 0.012; stage.spin += d; stage.vel = d * 30; stage.drag = e.clientX; });
    const up = () => { if (stage) stage.drag = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    showOnStage(skinId);
    const loop = (now) => {
      if (!stage) return;
      stage.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - stage.last) / 1000);
      stage.last = now; stage.t += dt;
      const host = cv.parentElement || box, w = host.clientWidth, h = host.clientHeight; // (0.77: or a box's reveal)
      if (w && (cv.width !== Math.round(w * r.getPixelRatio()) || cv.height !== Math.round(h * r.getPixelRatio()))) {
        r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
      }
      const tall = stage.tall || 2.1, dist = Math.max(cam.aspect < 0.9 ? 7 : 5.7, (tall + 0.3) / 0.425); // room for tall hats (1.3: however tall) and the wave
      cam.position.set(0, tall / 2 + 0.12, dist); cam.lookAt(0, tall / 2, 0);
      if (stage.drag === null) { stage.vel += (0.45 - stage.vel) * Math.min(1, dt * 2); stage.spin += stage.vel * dt; }
      if (stage.rig) {
        stage.rig.object.rotation.y = stage.spin;
        stage.rig.pose({ t: stage.t, onGround: true, lookAround: true, wave: stage.t < stage.waveUntil }, dt);
      }
      r.render(scene, cam);
    };
    stage.raf = requestAnimationFrame(loop);
  }
  function showOnStage(id) {
    if (!stage) return;
    if (stage.rig) { stage.scene.remove(stage.rig.object); stage.rig.material.dispose(); }
    stage.rig = titanPreview(id, undefined, 1);
    stage.tall = stage.rig.tall;
    stage.scene.add(stage.rig.object);
    stage.waveUntil = stage.t + 1.8;
    // (0.52) straight into the turntable's pose (its first frames bent it double at the waist)
    stage.rig.object.rotation.y = stage.spin;
    stage.rig.pose({ t: stage.t, onGround: true, lookAround: true, wave: true, snap: true }, 1 / 60);
    stage.box.style.setProperty('--rar', RARITY[SKIN_BY_ID[id].rarity].color);
  }
  function closeStage() {
    if (!stage) return;
    cancelAnimationFrame(stage.raf);
    stage.r.domElement.remove();
    stage.r.dispose(); stage.r.forceContextLoss?.();
    stage = null;
  }

  // Your foods, remembered: Chef's Choice's (1.3.2: 1 to 4 of them), and the 3 stacks you bring online in the other modes.
  const readPick = (k, n) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return Array.isArray(v) ? v.filter((id) => FOOD_IDS.includes(id)).slice(0, n) : null; } catch { return null; } };
  const chef = { key: 'tt-chef', n: 3, pick: [] }, stack = { key: 'tt-foods', n: 3, pick: [] };
  try { const n = +localStorage.getItem('tt-chefn'); if (n >= 1 && n <= 4) chef.n = n; } catch { /* storage blocked */ }
  chef.pick = readPick(chef.key, chef.n) || []; stack.pick = readPick(stack.key, 3) || chef.pick.slice(0, 3);
  // which of the two the online card shows: what the room plays (next)
  const crumbCard = () => { const net = game.net; return !!net && (net.inLobby() ? net.nextSettings() : net.roomSettings()).mode === 'crumb'; }; // (1.7: nothing to pick there)
  const onCard = () => { const net = game.net, m = net && (net.inLobby() ? net.nextSettings() : net.roomSettings()).mode; return m === 'chef' || m === 'cake' ? chef : stack; };
  const foodGrids = [$('chef-grid'), $('lo-foods')], picksOf = (grid) => (grid === foodGrids[0] ? chef : onCard());
  const countRows = [$('chef-n'), $('lo-chef-n')];
  const foodHtml = FOOD_IDS.map((id) => `<button type="button" data-id="${id}" aria-pressed="false"><img ${pic(id)} alt=""><span>${FOODS[id].name}</span><small>${FOODS[id].role.replace(/ · (heal|snack)$/, '')}</small></button>`).join('');
  for (const el of foodGrids) el.innerHTML = foodHtml;
  // Cooking Pot Wars: the 5 foods you want your team's pot to spit out (remembered; your team votes)
  let potPick = ['tomato', 'carrot', 'blueberry', 'banana', 'ice'];
  try { const v = JSON.parse(localStorage.getItem('tt-potmenu') || 'null'); if (Array.isArray(v)) { const ok = v.filter((id) => FOOD_IDS.includes(id)).slice(0, 5); if (ok.length) potPick = ok; } } catch { /* storage blocked */ }
  const potGrids = [$('potmenu'), $('lo-potmenu')];
  for (const el of potGrids) el.innerHTML = foodHtml;
  function renderPotMenu() {
    for (const grid of potGrids) {
      for (const b of grid.children) {
        const i = potPick.indexOf(b.dataset.id);
        b.setAttribute('aria-pressed', i >= 0 ? 'true' : 'false');
        b.dataset.n = i >= 0 ? i + 1 : '';
        b.disabled = i < 0 && potPick.length >= 5;
      }
    }
    const left = 5 - potPick.length, txt = left > 0 ? `${left} more to pick` : 'all set';
    $('potmenu-count').textContent = txt; $('lo-potmenu-count').textContent = txt;
    if (potPick.length === 5) game.potMenu = [...potPick];
  }
  for (const grid of potGrids) {
    grid.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const id = b.dataset.id, i = potPick.indexOf(id);
      if (i >= 0) potPick.splice(i, 1); else if (potPick.length < 5) potPick.push(id);
      try { localStorage.setItem('tt-potmenu', JSON.stringify(potPick)); } catch { /* storage blocked */ }
      renderPotMenu(); renderStart(); renderLoadout();
    });
  }
  renderPotMenu();
  // online: picks made while ready count from your next drop
  const myFoods = (L) => (L.pick.length === L.n ? [...L.pick] : null);
  const giveNet = () => { const net = game.net; net.loadout = myFoods(stack); net.chefFoods = myFoods(chef); net.utensil = chefUtensil || null; };
  const pushLoadout = () => { if (game.net?.ready && myFoods(onCard())) giveNet(); };
  function renderChef() {
    renderFoods();
    renderStart();
    renderLoadout();
  }
  function renderFoods() {
    for (const grid of foodGrids) {
      const L = picksOf(grid);
      for (const b of grid.children) {
        const i = L.pick.indexOf(b.dataset.id), on = i >= 0 ? 'true' : 'false', n = i >= 0 ? String(i + 1) : '', off = i < 0 && L.pick.length >= L.n && L.n > 1;
        if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on);
        if (b.dataset.n !== n) b.dataset.n = n;
        if (b.disabled !== off) b.disabled = off;
      }
    }
    for (const row of countRows) for (const b of row.children) b.setAttribute('aria-pressed', String(+b.dataset.n === chef.n));
    const left = chef.n - chef.pick.length;
    $('chef-count').textContent = left > 0 ? `${left} more to pick` : 'all set';
  }
  // (1.3.2) how many: fewer than you've picked drops the last ones
  for (const row of countRows) {
    row.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-n]');
      if (!b) return;
      chef.n = +b.dataset.n; chef.pick.length = Math.min(chef.pick.length, chef.n);
      save('tt-chefn', chef.n); save(chef.key, JSON.stringify(chef.pick));
      pushLoadout();
      renderChef();
    });
  }
  for (const grid of foodGrids) {
    grid.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const id = b.dataset.id, L = picksOf(grid), i = L.pick.indexOf(id);
      if (i >= 0) L.pick.splice(i, 1); else if (L.pick.length < L.n) L.pick.push(id); else if (L.n === 1) L.pick[0] = id; // (just one: another tap swaps it)
      save(L.key, JSON.stringify(L.pick));
      pushLoadout();
      renderChef();
    });
  }
  // a starting utensil (optional in Chef's Choice; online you bring one too, or none)
  let chefUtensil = '';
  try { chefUtensil = UTENSIL_BY_ID[localStorage.getItem('tt-utensil')] ? localStorage.getItem('tt-utensil') : ''; } catch { /* storage blocked */ }
  const uGrids = [$('chef-utensils'), $('lo-utensils')];
  const uHtml = `<button type="button" data-id="" aria-pressed="false"><span>None</span><small>Find one on the map</small></button>`
    + UTENSILS.filter((u) => !u.legendary).map((u) => `<button type="button" data-id="${u.id}" aria-pressed="false" title="${u.buff} Trade-off: ${u.trade}"><img ${pic(`ut:${u.id}`)} alt=""><span>${u.name}</span><small>${u.role}</small></button>`).join(''); // (0.54: never a Legendary)
  for (const el of uGrids) el.innerHTML = uHtml;
  const syncUtensils = () => { for (const grid of uGrids) for (const b of grid.children) b.setAttribute('aria-pressed', String(b.dataset.id === chefUtensil)); };
  for (const grid of uGrids) {
    grid.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      chefUtensil = b.dataset.id;
      try { localStorage.setItem('tt-utensil', chefUtensil); } catch { /* storage blocked */ }
      pushLoadout();
      syncUtensils();
      renderLoadout();
    });
  }

  // Online: after joining a room, pick what you drop in with (or only watch). It opens again from
  // the spectator bar between rounds.
  const loadout = $('loadout');
  function renderLoadout() {
    if (loadout.hidden || !game.net) return;
    const net = game.net, R = game.round, L = onCard(), none = crumbCard(), left = none ? 0 : L.n - L.pick.length;
    loadout.querySelector('.lo-cols').hidden = none;
    const rs = net.inLobby() ? net.nextSettings() : net.roomSettings(); // (0.69: in the lobby, what the votes say)
    renderFoods(); // (the room's mode may have changed: other foods to pick)
    $('lo-count').textContent = left > 0 ? `${left} more to pick` : 'all set'; $('lo-chef-row').hidden = L !== chef;
    const head = L === chef ? `Pick ${L.n === 1 ? 'your food' : `${L.n} foods`}: ${L.n === 1 ? 'it never runs' : 'they never run'} out` : 'Pick 3 foods'; if ($('lo-foods-h').textContent !== head) $('lo-foods-h').textContent = head;
    const bots = rs.bots === 'off' ? 'no bots' : `${rs.bots[0].toUpperCase()}${rs.bots.slice(1)} bots`;
    const mode = rs.mode === 'crumb' ? `Last Crumb: 2 to 4 players, everyone for themselves, in short rounds; whoever loses a round picks an upgrade; the first with ${rs.pts || 3} crumbs wins` : rs.mode === 'cake' ? 'Save the Cake: 1 to 4 of you against endless waves of hungry bugs; 1 to 4 foods that never run out, and upgrades after every wave' : rs.mode === 'chef' ? "Chef's Choice: bring 1 to 4 foods that never run out" : rs.mode === 'pots' ? 'Cooking Pot Wars: you start with a stack of each; guard your pot, smash theirs'
      : rs.mode === 'squads' ? 'Squads: two teams, the most team splats in 4 minutes wins; you respawn'
      : rs.mode === 'king' ? 'King of the Utensil: two Legendary utensils in the middle, no other utensils; the most splats in 4 minutes wins; you respawn'
      : rs.mode === 'rotten' ? 'Gone Rotten: the Rotten hunt everyone and whoever they catch joins them; the Fresh claim zones, two open at a time, and get into the fridge'
      : 'Classic: you start with a stack of each, and find more';
    const size = cleanSize(rs.team, rs.mode), lobby = net.inLobby(), few = CREW[rs.mode], crewed = few ? (rs.team > net.people().length ? rs.mode === 'crumb' ? (rs.bots === 'off' ? 'no bots' : `${rs.team} players, ${rs.bots} bots fill up`) : `${rs.team} in the crew, bots fill up` : few[1] < net.people().length ? `${few[1]} at a time, you take turns` : 'just you') : ''; // (1.6.1)
    const room = rs.mode === 'crumb' ? `${lobby ? 'Next match: ' : ''}${rs.cmap === 'mix' ? 'a new map every round' : mapSet(rs.cmap).map((id) => MAPS[id].name.split(',')[0]).join(', ')} · ${crewed}. ${mode}.` // (2.0)
      : rs.mode === '?' || rs.map === '?'
      ? few ? `${lobby ? 'Next match: ' : ''}a surprise map · ${crewed}. ${mode}.` : `${lobby ? 'Next match: ' : ''}${rs.map === '?' ? 'a surprise map' : MAPS[rs.map]?.name || 'The Grand Kitchen'} · ${rs.mode === '?' ? 'a surprise mode' : rs.mode === 'king' || rs.mode === 'rotten' ? MODE_NAME[rs.mode] : TEAM_LABEL[size]} · ${bots}.${rs.mode === '?' ? '' : ` ${mode}.`}`
      : few ? `${lobby ? 'Next match: ' : ''}${MAPS[rs.map]?.name || 'The Grand Kitchen'} · ${crewed}. ${mode}.` : `${lobby ? 'Next match: ' : ''}${MAPS[rs.map]?.name || 'The Grand Kitchen'}${rs.mode === 'king' || rs.mode === 'rotten' ? '' : ` · ${TEAM_LABEL[size]}`} · ${bots}. ${mode}.`;
    if ($('lo-room').innerHTML !== room) $('lo-room').innerHTML = room;
    renderLobby();
    renderLoTeams(rs.mode === 'squads' ? (lobby ? 6 : 1) : size, lobby); // (Squads: the host splits everyone into two teams; 0.68: in the lobby you can pick a side)
    $('lo-utensils').parentElement.hidden = rs.mode === 'king'; // (King of the Utensil: only the Legendaries)
    $('lo-potmenu-row').hidden = rs.mode !== 'pots';
    let note;
    if (lobby) note = net.ready ? 'You are ready: you drop in when the match starts.' : none ? 'Nothing to pick: everyone starts with the same foods. Press Ready.' : 'Pick your foods and press Ready.';
    else if (!R) note = 'Finding the room…';
    else if (game.player?.alive) note = 'You are in this round: a new pick counts from your next drop.';
    else if (game.joinableNow()) note = game.arena.cakeMode && game.arena.cake.wave > 1 ? `They're at wave ${game.arena.cake.wave}: press Ready to help. You get upgrades to catch up.` : 'A round is starting: press Ready to drop in now.';
    else if (R.state === 'over') note = 'The next round starts in a few seconds.';
    else note = 'A round is on: you drop in at the next one (watch until then).';
    if ($('lo-note').textContent !== note) $('lo-note').textContent = note;
    const btn = $('lo-ready');
    const any = left > 0 && lobby && !!net.open; btn.disabled = left > 0 && !any; // (1.8: a public room: no foods picked: random ones)
    const label = any ? (net.ready ? 'Ready ✓ (press to wait)' : 'Ready (random foods)') : left > 0 ? `Pick ${left} more food${left > 1 ? 's' : ''}` : lobby ? (net.ready ? 'Ready ✓ (press to wait)' : 'Ready') : game.joinableNow() ? 'Drop in' : game.player?.alive ? 'Save picks' : 'Ready';
    if (btn.textContent !== label) btn.textContent = label;
  }
  // Online: pick your team (players who picked are listed; bots fill the empty places).
  function renderLoTeams(size, lobby = false) {
    const net = game.net, n = teamCount(size);
    $('lo-teams-row').hidden = !n;
    if (!n) return;
    const names = TEAMS.slice(0, n).map(() => []);
    if (lobby) { for (const p of net.people()) if (!p.me && p.team >= 0 && p.team < n) names[p.team].push(p.name); } // (0.68: in the lobby, the teams everyone picked)
    else for (const pr of net.proxies.values()) if (pr.ready && pr.actor.team != null && pr.actor.team < n) names[pr.actor.team].push(pr.actor.name);
    const mine = !lobby && game.teamSize === size ? game.myTeam() : (net.teamPick >= 0 && net.teamPick < n ? net.teamPick : null);
    const html = `<button type="button" data-t="-1" aria-pressed="${net.teamPick < 0}"><b>Any team</b><small>${mine != null && net.teamPick < 0 ? `Now: ${TEAMS[mine].short}` : 'The emptiest one'}</small></button>`
      + TEAMS.slice(0, n).map((T, t) => {
        const who = names[t], full = who.length >= size && net.teamPick !== t;
        return `<button type="button" data-t="${t}" aria-pressed="${net.teamPick === t}" style="--c:${T.color}"${full ? ' disabled' : ''}><b>${T.short}</b><small>${who.length ? esc(who.join(', ')) : 'Bots for now'}${full ? ' · full' : ''}</small></button>`;
      }).join('');
    if ($('lo-teams').innerHTML !== html) $('lo-teams').innerHTML = html;
  }
  $('lo-teams').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-t]');
    if (!b || b.disabled || !game.net) return;
    game.net.teamPick = +b.dataset.t;
    game.autoTeam = null;
    if (!game.player.alive && game.teamOpen()) game.player.team = game.myTeam(); // (a pick in the middle of a round counts from the next one)
    renderLoadout();
  });
  function openLoadout() {
    loadout.hidden = false;
    input.exitLock();
    renderChef(); syncUtensils();
    requestAnimationFrame(() => loadout.scrollTop = 0);
  }
  $('lo-ready').addEventListener('click', () => {
    const net = game.net;
    if (!net || (!crumbCard() && !myFoods(onCard()) && !(net.open && net.inLobby()))) return;
    if (net.inLobby()) { // (0.68) in the lobby: ready, or not (the card stays open: vote, chat, wait for the rest)
      giveNet(); net.ready = !net.ready; net.watching = false;
      renderLoadout();
      return;
    }
    giveNet(); net.ready = true; net.watching = false;
    loadout.hidden = true;
    game.joinNow(); // in a young round, drop in right away
    if (game.player?.alive && !input.isTouch) input.requestLock(true);
  });
  $('lo-watch').addEventListener('click', () => { if (game.net) { game.net.ready = false; game.net.watching = true; } loadout.hidden = true; });

  // (0.68) The room lobby: who's here, the votes on the game, the chat; the host starts the match (or it
  // starts by itself once everyone's ready) and can take everyone back to the lobby.
  const VOTE_LABEL = {
    mode: { classic: 'Classic', cake: 'Save the Cake', chef: "Chef's Choice", pots: 'Pot Wars', squads: 'Squads', king: 'King of the Utensil', rotten: 'Gone Rotten', crumb: 'Last Crumb', '?': '🎲 Surprise me' },
    map: { ...Object.fromEntries(VOTE_OPTIONS.map.filter((id) => id !== '?').map((id) => [id, MAPS[id]?.name.replace(/^The /, '') || id])), '?': '🎲 Surprise me' },
    team: { 1: 'Solo', 2: 'Duos', 3: 'Trios', 4: 'Quads' },
    bots: { off: 'No bots', easy: 'Easy', medium: 'Medium', hard: 'Hard' },
    cmap: { mix: '🎲 Mix', ...Object.fromEntries(CRUMB_ALL.map((id) => [id, MAPS[id].name.replace(/^The /, '').split(',')[0]])) }, pts: { 3: '3', 5: '5', 7: '7', 10: '10', 15: '15' },
  };
  const CREW_LABEL = { 1: 'Just us', 2: '2', 3: '3', 4: '4' }; // (1.6.1: how big the crew is, in a mode for a few: bots fill it up)
  const VOTE_TITLE = { mode: 'Mode', map: 'Map', team: 'Teams', bots: 'Bots', cmap: 'Map', pts: 'Crumbs to win' };
  let chatShown = -1;
  function renderLobby() {
    const net = game.net;
    if (!net) return;
    const lobby = net.inLobby(), next = net.nextSettings(), counts = net.voteCounts(), people = net.people();
    const ready = people.filter((p) => p.ready).length, cd = net.countdown();
    const open = !!net.open; loadout.classList.toggle('open-room', open); // (1.8: a public room: no code, ready-made messages only)
    const title = lobby ? (open ? 'Public room' : 'Room lobby') : 'Your loadout';
    if ($('lo-title').textContent !== title) $('lo-title').textContent = title;
    const waiting = people.filter((p) => !p.ready).map((p) => (p.me ? 'you' : p.name)), why = net.countdownWhy();
    const wait = waiting.length ? ` · waiting for ${waiting.slice(0, 3).join(', ')}${waiting.length > 3 ? ` and ${waiting.length - 3} more` : ''}` : '';
    const st = lobby
      ? (cd != null ? `${why === 3 ? 'The host started it' : why === 2 ? (open ? 'Vote now' : 'Most of you are ready') : 'Everyone is ready!'} · starting in ${Math.ceil(cd)}…${why !== 2 ? '' : open ? ' or as soon as everyone is ready' : wait}`
        : `${ready} of ${people.length} ready${wait} · it starts when everyone is ready${people.length >= 3 ? ' (30 s once most are)' : ''}${net.isHost ? ', or press Start' : ''}`)
      : `Match on · round ${Math.max(1, (game.round?.id ?? 0) + 1)} · after every round you vote: play again, or back here for a new vote`;
    if ($('lo-code').textContent !== net.roomName) $('lo-code').textContent = net.roomName;
    if ($('lo-status').textContent !== st) $('lo-status').textContent = st;
    const pc = `${people.length} here`;
    if ($('lo-pcount').textContent !== pc) $('lo-pcount').textContent = pc;
    const nT = teamCount(next.mode === 'squads' ? 6 : cleanSize(next.team, next.mode));
    const ph = people.map((p) => {
      const T = lobby && nT && p.team >= 0 && p.team < nT ? TEAMS[p.team] : null;
      return `<li${lobby && !p.ready ? ' class="wait"' : ''}><span class="dot" style="background:${/^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#f2f2f2'}"></span><span class="nm">${esc(p.name)}${p.me ? ' (you)' : ''}</span>${p.host || (p.me && net.isHost) ? '<span class="tag host">host</span>' : ''}${T ? `<span class="tag team" style="--c:${T.color}">${T.short}</span>` : ''}<span class="tag${p.ready ? ' ok' : ''}">${p.ready ? 'ready' : lobby ? 'not ready' : 'watching'}</span></li>`;
    }).join('');
    if ($('lo-players').innerHTML !== ph) $('lo-players').innerHTML = ph;
    const fixedTeams = FIXED_TEAMS.has(next.mode), few = CREW[next.mode]; // (1.3.2: no vote on teams there) (a surprise mode: the size you vote for, where it applies)
    const vh = Object.keys(VOTE_OPTIONS).map((k) => [k, net.options(k)]).filter(([k, o]) => (k === 'cmap' || k === 'pts' ? next.mode === 'crumb' : k !== 'map' || next.mode !== 'crumb') && (k !== 'mode' || o.length > 1) && (k !== 'team' || !fixedTeams || few) && (k !== 'bots' || !few || next.mode === 'crumb')).map(([k, opts]) => `<div class="lo-vrow"><span>${few && k === 'team' ? (next.mode === 'crumb' ? 'Players' : 'Crew') : VOTE_TITLE[k]}</span><div>${opts.filter((o) => !few || k !== 'team' || o >= few[0]).map((o) => {
      const n = counts[k][o] || 0, off = k === 'team' && next.mode === 'pots' && o === 1;
      return `<button type="button" data-vk="${k}" data-vv="${o}" aria-pressed="${net.votes[k] === o}" class="${next[k] === o ? 'win' : ''}"${off ? ' disabled' : ''}>${few && k === 'team' ? CREW_LABEL[o] : VOTE_LABEL[k][o]}${n ? `<b>${n}</b>` : ''}</button>`;
    }).join('')}</div></div>`).join('');
    if ($('lo-votes').innerHTML !== vh) $('lo-votes').innerHTML = vh;
    $('lo-start').hidden = !(net.isHost && lobby);
    $('lo-start').textContent = cd != null && net.startReq ? 'Starting…' : ready === people.length ? 'Start' : 'Start anyway'; // (0.69: "anyway": not everyone is ready)
    $('lo-tolobby').hidden = !(net.isHost && !lobby);
    $('lo-close').hidden = lobby || !game.player?.alive;
    $('lo-watch').hidden = lobby || !!game.player?.alive;
    renderChat();
  }
  function renderChat() {
    const net = game.net;
    if (!net || chatShown === net.chatV) return;
    chatShown = net.chatV;
    const list = $('lo-chat');
    list.innerHTML = net.chat.length ? net.chat.map((m) => `<li><b style="color:${/^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#f2f2f2'}">${esc(m.name)}</b>${esc(m.text)}</li>`).join('') : '<li class="sys">No messages yet. Say hi!</li>';
    list.scrollTop = list.scrollHeight;
  }
  $('lo-votes').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-vk]'), net = game.net;
    if (!b || b.disabled || !net) return;
    const k = b.dataset.vk, v = k === 'team' || k === 'pts' ? +b.dataset.vv : b.dataset.vv;
    net.votes = { ...net.votes, [k]: net.votes[k] === v ? (k === 'team' || k === 'pts' ? 0 : '') : v }; // (press your vote again: no vote)
    renderLoadout();
  });
  $('lo-start').addEventListener('click', () => { const net = game.net; if (net?.isHost && net.inLobby()) { net.startReq = true; renderLoadout(); } });
  $('lo-tolobby').addEventListener('click', () => { const net = game.net; if (net?.isHost && !net.inLobby()) game.toLobby(); });
  $('lo-close').addEventListener('click', () => { loadout.hidden = true; if (game.player?.alive && !input.isTouch) input.requestLock(true); });
  $('pause-lobby').addEventListener('click', () => { pause.hidden = true; game.paused = false; openLoadout(); });
  const sendChat = (el) => { if (game.net?.say(el.value)) el.value = ''; };
  // (0.69) quick chat: one tap (the easy way on a phone)
  $('lo-quick').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && game.net) game.net.say(b.textContent); });
  // (0.69) an invite: on the public page a link that opens this room's code (#room=...); on claude.ai, where
  // only people the game is shared with can join, the code to type
  $('lo-invite').addEventListener('click', async () => {
    const code = game.net?.roomName || '';
    const text = onClaude() ? `Join my Tiny Titans food fight! Open the game, Play online, room code: ${code}` : `${location.origin}${location.pathname}#room=${encodeURIComponent(code)}`;
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch { /* no clipboard here */ }
    game.hud.toast(ok ? (onClaude() ? 'Invite copied: paste it to your friends' : 'Invite link copied: send it to your friends') : `Room code: ${code}`);
    $('lo-invite').textContent = ok ? 'Copied!' : code;
    setTimeout(() => { $('lo-invite').textContent = 'Copy invite'; }, 1800);
  });
  // (0.69) after every round: play again (the same settings) or a new vote (back to the lobby)
  const rematchBar = $('rematch');
  const voteRematch = (v) => { const net = game.net, R = game.round; if (!net || !R || R.state !== 'over' || R.id < 0) return; net.rematch = [R.id, v]; renderRematch(); };
  $('rm-again').addEventListener('click', () => voteRematch(1));
  $('rm-new').addEventListener('click', () => voteRematch(2));
  $('rm-gg').addEventListener('click', () => game.net?.say('GG! 🍅'));
  addEventListener('keydown', (e) => {
    if ((rematchBar.hidden && (victory.hidden || !game.online)) || e.target?.closest?.('input, textarea')) return;
    if (e.code === 'KeyY') voteRematch(1); else if (e.code === 'KeyN') voteRematch(2);
  });
  function renderRematch() {
    const net = game.net, R = game.round;
    const on = playing && game.online && !!net && !!R && R.id >= 0 && R.state === 'over' && !R.fresh;
    const bar = on && victory.hidden && !game.highlights.playing; // (0.70: on the winner screen the vote is on it)
    if (rematchBar.hidden === bar) rematchBar.hidden = !bar;
    if (!on) { if (!victory.hidden && game.online) hideVictory(); return; }
    const v = net.rematchVotes(R.id), mine = net.rematch && net.rematch[0] === R.id ? net.rematch[1] : 0, left = game.nextRoundIn();
    $('rm-again').setAttribute('aria-pressed', String(mine === 1)); $('rm-new').setAttribute('aria-pressed', String(mine === 2));
    $('rm-again-n').textContent = v.again || ''; $('rm-new-n').textContent = v.fresh || '';
    $('vic-again').setAttribute('aria-pressed', String(mine === 1)); $('vic-new').setAttribute('aria-pressed', String(mine === 2));
    $('vic-again-n').textContent = v.again || ''; $('vic-new-n').textContent = v.fresh || '';
    const lead = v.fresh > v.again ? 'back to the lobby for a new vote' : 'a rematch';
    const note = `${v.voted} of ${v.total} voted · ${v.voted === v.total ? 'starting…' : `${left != null ? `${left} s` : 'soon'}, or as soon as everyone has voted`} · now: ${lead}`;
    if ($('rm-note').textContent !== note) $('rm-note').textContent = note;
    if ($('vic-note').textContent !== note) $('vic-note').textContent = note;
  }
  // (0.69) the lobby countdown ticks (the last 5 s), the match starting rings; the vote bar keeps up
  let lastTick = null;
  setInterval(() => {
    renderRematch();
    const net = game.net;
    if (!playing || !net || !game.online) { lastTick = null; return; }
    const cd = net.inLobby() ? net.countdown() : null, n = cd == null ? null : Math.ceil(cd);
    if (n != null && n !== lastTick && n <= 5 && n > 0) sfx.play('tick', null, 0.6);
    lastTick = n;
  }, 150);
  $('lo-chatform').addEventListener('submit', (e) => { e.preventDefault(); sendChat($('lo-chatin')); });
  // in a match: Enter opens a chat line (Enter sends, Esc cancels); what others say shows in the feed
  const chatbar = $('chatbar'), chatIn = $('chatbar-in');
  const closeChat = () => { chatbar.hidden = true; chatIn.blur(); };
  chatbar.addEventListener('submit', (e) => { e.preventDefault(); sendChat(chatIn); closeChat(); });
  for (const el of [chatIn, $('lo-chatin')]) el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Escape' && el === chatIn) closeChat(); }); // (the keys are for the text, not the game)
  addEventListener('keydown', (e) => {
    if (e.code !== 'Enter' || !playing || !game.online || !loadout.hidden || !pause.hidden || !victory.hidden || game.highlights.playing || input.isTouch || game.net?.open) return;
    e.preventDefault();
    input.keys.clear(); input.lmb = false;
    if (!chatbar.hidden) { chatIn.focus(); return; } // (1.9.2: open, but a click elsewhere took the keys from it)
    chatbar.hidden = false; chatIn.value = ''; chatIn.focus();
  });
  $('lo-leave').addEventListener('click', toMenu);
  game.spectator.onPlay = () => { if (game.online) openLoadout(); else start(); };
  game.spectator.onLeave = toMenu;
  renderChef();
  syncUtensils();
  placeSettings(false); // (also the first syncLevel)
  $('end-menu').addEventListener('click', toMenu);
  $('leave').addEventListener('click', toMenu);
  $('hud-menu').addEventListener('click', () => { // the pause button on phones (online games keep running)
    if (!playing || !end.hidden) return;
    game.paused = !game.online; pause.hidden = false;
  });

  // Online: join a room code; everyone with the same code plays together.
  const status = $('online-status');
  // (0.33) Where this page runs decides who can join: on claude.ai, people signed in whom the game is
  // shared with (the claude.ai room); on the public game page, anyone with the link.
  const onClaude = () => !!(window.claude && typeof window.claude.use === 'function');
  const say = (cls, text, link) => {
    status.className = cls; status.textContent = text;
    if (link) { const a = document.createElement('a'); a.href = link; a.target = '_blank'; a.rel = 'noopener'; a.textContent = link.replace(/^https:\/\//, '').replace(/\/$/, ''); status.append(' ', a); }
  };
  const onlineHelp = () => {
    const how = onClaude() ? 'Play now: a room with whoever else is playing.' : 'Play now: players from anywhere. They see your name and a few ready-made messages. Online, players\' devices connect to each other directly.'; // (1.8)
    const how2 = 'With friends: everyone who types the same room code meets in its lobby, votes on the game, chats and readies up.';
    if (onClaude()) say('', `${how} ${how2} Here on claude.ai, online play is for people signed in to claude.ai whom you have shared the game with. To play with anyone else, everyone opens the public game page:`, PUBLIC_URL);
    else say('', `${how} ${how2} To invite them, press Copy invite in the lobby; nobody needs to sign in.`);
  };
  const nameMe = () => { let n = ''; try { n = localStorage.getItem(key('tt-nick')) || ''; } catch { /* storage blocked */ } $('nick').value = n || account.name(); };
  nameMe();
  // (0.69) a new room with a fun code nobody else is using (like Among Us's lobby names): straight in
  const CODE_A = ['spicy', 'crispy', 'soggy', 'zesty', 'sticky', 'saucy', 'fizzy', 'sneaky', 'jolly', 'mighty', 'tiny', 'grumpy', 'sizzling', 'frosty', 'bouncy', 'cheesy'];
  const CODE_B = ['tomato', 'carrot', 'banana', 'pickle', 'muffin', 'waffle', 'noodle', 'dumpling', 'pretzel', 'taco', 'melon', 'pancake', 'nacho', 'biscuit', 'cookie', 'grape'];
  const pickOf = (a) => a[(Math.random() * a.length) | 0];
  const PHRASES = new Set([...[...$('lo-quick').children].map((b) => b.textContent), 'GG! 🍅']); // (1.8: all there is to say in a public room)
  $('online-create').addEventListener('click', () => {
    $('roomcode').value = `${pickOf(CODE_A)}-${pickOf(CODE_B)}-${10 + ((Math.random() * 90) | 0)}`;
    $('online').requestSubmit();
  });
  // (0.69) an invite link (#room=<code>): the room's code is filled in, Play online open
  const invited = (() => { try { const m = /[#&?]room=([^&#]+)/.exec(location.hash + location.search); return m ? cleanRoom(decodeURIComponent(m[1])) : ''; } catch { return ''; } })();
  if (invited) {
    $('roomcode').value = invited;
    showScreen('online');
    setTimeout(() => { say('', `You're invited to room "${invited}": type your name and press Join room.`); $('nick').focus(); }, 0);
  }
  // (1.8) Play now: a public room. Not a room full of the same people every time: the lowest number with room for me; the
  // first one there opens it, bots fill it up, and whoever comes later takes over from a bot.
  let openKind = 'any', away = '', lastAct = performance.now();
  for (const b of $('open-kind').children) b.addEventListener('click', () => { openKind = b.dataset.k; for (const x of $('open-kind').children) x.setAttribute('aria-pressed', String(x === b)); });
  async function findOpen(connect, kind) {
    let bad = 0;
    for (let n = 1, full = 0; n < 200; n += full > 4 ? 1 + ((Math.random() * 4) | 0) : 1) {
      try { return await connect(openName(kind, n)); } catch (e) {
        if (e?.code === 'full') { full++; continue; }
        if (e?.code === 'p2p_host' && ++bad < 4) continue; // (its host can't be reached from here: the next one)
        throw e;
      }
    }
    throw Object.assign(new Error('no room'), { code: 'p2p_server' });
  }
  $('open-go').addEventListener('click', () => { $('online').dataset.open = openKind; $('online').requestSubmit(); });
  // Away from a public room, you leave it: a game that sleeps in another tab would hold everyone up (the host's most of
  // all). Back again: straight into a room.
  const stepOut = async (text, back) => { const k = game.net.open.kind; away = back ? k : ''; await toMenu(); showScreen('online'); say('', text); if (back && !document.hidden) comeBack(); };
  const comeBack = () => { if (!away || playing || menu.hidden) return; const k = away; away = ''; $('online').dataset.open = k; $('online').requestSubmit(); };
  let hideT = 0;
  document.addEventListener('visibilitychange', () => {
    clearTimeout(hideT);
    if (!document.hidden) { lastAct = performance.now(); comeBack(); return; }
    if (playing && game.net?.open) hideT = setTimeout(() => { if (document.hidden && playing && game.net?.open) stepOut('You were away, so you left the public room.', true); }, game.net.isHost ? 5000 : 20000);
  });
  for (const t of ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'touchmove', 'wheel']) addEventListener(t, () => { lastAct = performance.now(); }, { passive: true, capture: true });
  setInterval(() => { if (playing && game.net?.open && performance.now() - lastAct > 180000) stepOut('You were away for 3 minutes, so you left the public room. Press Play now to go back in.', false); }, 5000);

  $('online').addEventListener('submit', async (e) => {
    e.preventDefault();
    sfx.unlock();
    const pub = $('online').dataset.open || ''; delete $('online').dataset.open; // (1.8)
    const btn = $('online-join');
    if (btn.disabled) return;
    btn.disabled = $('open-go').disabled = $('online-create').disabled = true;
    say('', pub ? 'Finding a room…' : 'Connecting…');
    const slow = setTimeout(() => { if (btn.disabled) say('', 'Still connecting… (finding the room can take up to half a minute)'); }, 4000);
    const lobby = await roomAvailable();
    lobby.onTry = (n) => { if (n > 1) say('', `Still connecting… (try ${n}: the free matchmaking server can be slow; this can take up to half a minute)`); }; // (0.82)
    let code = cleanRoom($('roomcode').value);
    try {
      let net = null;
      const typed = $('nick').value.trim(), cap = (s) => s[0].toUpperCase() + s.slice(1);
      const nick = typed || (pub || openOf(code) ? `${cap(pickOf(CODE_A.filter((w) => w.length < 7)))} ${cap(pickOf(CODE_B))}`.slice(0, 16) : 'Titan'); // (1.8: a made-up name among strangers)
      // what I'd host with (if the room has no host yet); joiners take the room's settings
      const gone = () => playing || menu.hidden || document.querySelector('.screen[data-screen="online"]')?.hidden;
      const connect = async (name) => {
        if (gone()) throw Object.assign(new Error('went elsewhere'), { code: 'gone' });
        net = new Net(game); net.phrases = PHRASES; code = name;
      await net.connect(lobby, name, nick, { map: mapId, mode: selMode, team: CREW[selMode] ? crew[selMode] : teamSize, bots: onlineBots, cmap: crumbMaps, pts: crumbPts, loadout: myFoods(stack), chefFoods: myFoods(chef), utensil: chefUtensil || null });
      };
      if (pub) await findOpen(connect, OPEN[pub] ? pub : 'any'); else await connect(code);
      // (0.86) gave up waiting and went elsewhere (back to the menu, a match vs bots): don't pull them into the room now
      if (playing || menu.hidden || document.querySelector('.screen[data-screen="online"]')?.hidden) { net.leave().catch(() => {}); return; }
      if (typed && typed !== lentNick) try { localStorage.setItem(key('tt-nick'), nick); } catch { /* storage blocked */ } // (1.9.2: only a name you typed: 'Titan' was kept as yours)
      if (lentNick) { lentNick = ''; nameMe(); }
      game.startOnline(net);
      net.onChat = (m) => { // (0.68) chat: in the lobby card, else in the feed
        if (!loadout.hidden) renderChat();
        else if (playing) game.hud.feed(`<b style="color:${/^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#f2f2f2'}">${esc(m.name)}</b> ${esc(m.text)}`, m.mine);
      };
      chatShown = -1;
      onlineHelp();
      if (!net.open) game.hud.toast(`Joined room "${code}"`);
      enterPlay(false); lastAct = performance.now();
      if (net.open) { giveNet(); net.ready = true; loadout.hidden = true; if (!input.isTouch) input.requestLock(true); } // (1.8: nothing to fill in: straight into the game, with the foods picked last)
      else openLoadout(); // pick foods and a utensil (or spectate)
    } catch (err) {
      const why = err && err.code; if (why === 'gone') return;
      console.warn('[online] could not join:', why, err && err.message);
      if (why === 'claude_room') say('err', 'This claude.ai page lets only people who are signed in to claude.ai, and whom the game is shared with, play online. Anyone can play together on the public game page:', PUBLIC_URL);
      else if (why === 'p2p_server') say('err', "Couldn't reach the free matchmaking server after half a minute of trying. It may be busy (wait a minute and press Join again), or this network blocks it: school and work networks often do. Then try another network, like a phone hotspot.");
      else if (why === 'full') say('err', 'That public room is full. Press Play now: you get one with room.');
      else if (why === 'p2p_host' && pub) say('err', "Couldn't link up with the players in the public rooms. School and work networks often block that: try another network, like a phone hotspot.");
      else if (why === 'p2p_host') say('err', `Found room "${code}" but couldn't link up with the player hosting it. If they just left or reloaded, wait 30 seconds and press Join again (or pick a new room code); school and work networks can also block the link between players.`);
      else say('err', `Couldn't join that room (${why || (err && err.message) || 'unknown error'}). Wait a moment and try again.`);
    } finally { clearTimeout(slow); btn.disabled = $('open-go').disabled = $('online-create').disabled = false; }
  });
  $('spectate').addEventListener('click', () => { end.hidden = true; });
  $('resume').addEventListener('click', () => { pause.hidden = true; game.paused = false; if (!input.isTouch && !game.spectator.active && loadout.hidden) input.requestLock(true); });
  input.wantLock = () => playing && !game.paused && pause.hidden && end.hidden && loadout.hidden && $('sandbox').hidden && $('victory').hidden && !game.spectator.active && !input.isTouch && !game.highlights.playing; // (not under a reel: Esc skips it, and would unlock the mouse into the pause menu)
  input.blockClicks = () => game.spectator.active || !loadout.hidden || !!game.highlights.playing || !$('sandbox').hidden || !$('victory').hidden; // clicks there are for the spectator bar, the card, the reel's buttons


  input.onLockChange = (locked) => {
    if (!playing || input.isTouch) return;
    if (!locked && game.state !== 'over' && game.player?.alive && end.hidden && $('sandbox').hidden) { game.paused = !game.online; pause.hidden = false; } // online games keep running (and the Test World's tools are open)
  };
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyP' || e.repeat || !playing || input.isTouch || game.online || e.target?.closest?.('input, textarea')) return;
    if (!pause.hidden) { $('resume').click(); return; }
    // (1.3.7) not over the splatted card, the winner or the highlights, and the mouse comes free for the card's buttons
    if (!end.hidden || !victory.hidden || !loadout.hidden || game.highlights.playing) return;
    $('sandbox').hidden = true; game.paused = true; pause.hidden = false; input.exitLock();
  });

  // Coins: paid once per match (vs bots) or per round played (online), when you're out or it ends.
  const pay = { due: false, kills: 0, last: null, rows: [], busy: false }; // (last, rows: 0.96: this match's coins and the winner card's lines)

  const payOut = (placement, won, cut = null) => { // (cut: 1.3.8, the round stopped before its end: no best place, no top 3)
    if (!pay.due || !game.player) return null;
    pay.due = false;
    const K = game.arena.cakeMode ? game.arena.cake.result : null; // (1.6: that mode pays wave by wave; here's what comes on top)
    const r = K ? cakeReward(K) : matchReward({ kills: Math.max(0, game.player.kills - pay.kills), placement, titans: TITANS, won, top: cut ? cut.top : game.topChef.rank(game.player), lucky: Math.random() < LUCKY });
    const was = { coins: wallet.coins, level: wallet.level() }; // (1.4: what the winner card counts up from)
    if (K) { was.coins -= K.coins; wallet.earn(r.extra); } else wallet.earn(r.total);
    pay.busy = true; game.stat('play'); if (won && !K) game.stat('wins'); if (placement <= 3 && !cut && !K) game.stat('top3'); pay.busy = false; // (0.89: the daily challenges)
    $('end-coins').textContent = `+${fmt(r.total)}`;
    const ups = wallet.levelUps();
    pay.last = r; pay.rows = matchRows(r, cut ? 99 : placement, was, ups); pay.was = was; pay.ups = ups; pay.top3 = placement <= 3; pay.world = ''; if (K) toWorld(K);
    if (cut) levelPop(ups, 1500);
    const best = pay.rows[0]?.best ? pay.rows[0] : null; // (one line of it on the splatted card: a level, a Lucky plate, a new best, or the next box)
    $('end-receipt').innerHTML = ups.length || r.lucky ? [r.lucky ? '<em class="newbest lucky">Lucky plate!</em> Double coins' : '', ups.length ? `<em class="newbest">Level ${ups[ups.length - 1].level}!</em> ${upsText(ups)}` : ''].filter(Boolean).join(' &nbsp;') : best ? `<em class="newbest">New best!</em> ${best.text}` : (({ html, right }) => `${html} · ${right}`)(pay.rows.find((w) => w.id === 'coins'));
    return r;
  };
  // (1.4.1) Splatted, paid for that, and then my team won it: the rest of what a win pays, and the win counts.
  const topUp = () => {
    const had = pay.last;
    if (!had || !game.player) return had;
    const r = matchReward({ kills: Math.max(0, game.player.kills - pay.kills), placement: 1, titans: TITANS, won: true, top: game.topChef.rank(game.player), lucky: had.lucky });
    wallet.earn(Math.max(0, r.total - had.total)); r.total = Math.max(r.total, had.total);
    pay.busy = true; game.stat('wins'); if (!pay.top3) game.stat('top3'); pay.busy = false;
    const ups = pay.ups.concat(wallet.levelUps()), best = pay.rows.find((w) => w.best);
    $('end-coins').textContent = `+${fmt(r.total)}`;
    const rows = matchRows(r, 99, pay.was, ups);
    pay.last = r; pay.ups = ups; pay.rows = best ? [best, ...rows.filter((w) => w.id === 'coins' || w.id === 'level')] : rows;
    return r;
  };
  // (0.96) Why to play again, in at most 3 short lines: the number to be proud of (with "New best!"), the coins
  // and the next box, the daily challenge closest to done.
  const upsText = (ups) => (ups.some((u) => u.box) ? 'A free Skin Box!' : `+${ups.reduce((t, u) => t + u.coins, 0)} coins`);
  function matchRows(r, placement, was, ups) {
    records.reload();
    const run = game.drama.run, rows = [], K = game.arena.cakeMode ? game.arena.cake.result : null, solo = game.teamSize === 1 && !game.arena.active && !game.pots.active && !K;
    const m = Math.round(run.hit), d = Math.round(run.damage), all = [];
    const add = (k, v, least, icon, text, lower = false) => { if (lower ? v <= least : v >= least) { const was = records.best[k]; all.push({ k, icon, text, best: records.note(k, v, lower), was, ratio: Number.isFinite(was) && was > 0 && v > 0 ? (lower ? was / v : v / was) : 1 }); } };
    if (K) { const k = `cake${K.crew}`, old = records.best[k], best = !K.late && records.note(k, K.wave); rows.push({ id: 'best', best, html: `🎂 Wave ${K.wave}`, text: `Wave ${K.wave}`, right: K.late ? '<small>you came in late: no record</small>' : best ? `<em class="newbest">New best!</em>` : `<small>best ${K.crew === 1 ? 'alone' : `with ${K.crew}`}: wave ${old}</small>` }); }
    else {
    add('hit', m, 15, '🎯', `Longest hit: ${m} m`);
    add('streak', run.streak, 2, '🔥', `${run.streak} splats in a row`);
    add('splats', run.splats, 2, '🍅', `${run.splats} splats`);
    add('damage', d, 100, '💥', `${fmt(d)} damage`);
    if (solo) add('place', placement, 6, '🏁', `Place: #${placement}`, true);
    }
    const pick = all.find((x) => x.best) || all.filter((x) => x.k !== 'place').sort((a, b) => b.ratio - a.ratio)[0]; // (the place is up there already)
    if (pick?.best) rows.push({ id: 'best', best: pick.best, text: pick.text, html: `${pick.icon} ${pick.text}`, right: pick.best ? '<em class="newbest">New best!</em>' : `<small>best: ${fmt(pick.was)}${pick.k === 'hit' ? ' m' : ''}</small>` });
    const nb = nextBox(wallet);
    rows.push({ id: 'coins', from: was.coins, to: wallet.coins, html: `<i class="coin" aria-hidden="true"></i><span class="tn">${fmt(wallet.coins)}</span>`, right: r.lucky ? '<em class="newbest lucky">Lucky plate: ×2!</em>' : nb ? `<small>${`${nb.box.name}: ${nb.need > 0 ? `${fmt(nb.need)} to go` : 'you can open one!'}`}</small>` : '', gain: r.total });
    // (1.4) your level and how far to the next; at most three lines: the new best or the challenge
    const L = wallet.level();
    rows.push({ id: 'level', from: was.level, to: L, html: `⭐ Level <span class="lv">${L.level}</span>`, right: ups.length ? `<em class="newbest">${upsText(ups)}</em>` : `<small>level ${L.level + 1}: ${nextReward(L.level + 1)}</small>`, bar: L.k, up: ups.length > 0 });
    const c = pick?.best || K ? null : daily?.closest();
    if (c) rows.push({ id: 'chal', html: daily.text(c.c), right: `<small>${fmt(c.c.have)} / ${fmt(c.c.goal)} · +${c.c.coins}</small>`, bar: c.k });
    return rows;
  }
  // (0.36) Highlight reels: the match's best plays (it plays by itself when a match ends) and yours.
  const showEndCard = () => {
    const all = game.highlights.has('all'), me = game.highlights.has('me');
    $('reel-all').hidden = !all; $('reel-me').hidden = !me; $('end-reels').hidden = !all && !me;
    end.hidden = false; touch.hidden = true; input.exitLock(); requestAnimationFrame(() => fitCard(end, end.querySelector('.card')));
    lockButtons($('end-acts'));
  };
  // (0.96) A card's buttons can be seen at once, and pressed after 0.6 s (no click goes through by accident).
  const locks = new Map();
  function lockButtons(el) { el.classList.add('wait'); clearTimeout(locks.get(el)); locks.set(el, setTimeout(() => el.classList.remove('wait'), 600)); }
  // How you were splatted (game.drama.loss): who, with what, from how far, what they had left, who helped, a tip.
  function renderLoss(L) {
    const icon = L && (L.env === 'tide' ? '🫧' : L.env === 'burner' ? '🔥' : icons.all[L.food] ? `<img src="${icons.all[L.food]}" alt="">` : '🍽️');
    const el = $('end-by');
    el.hidden = !L;
    $('end-tip').hidden = !L;
    if (!L) return;
    const who = L.name ? `<b style="color:${L.color}">${esc(L.name)}</b>${L.trait ? ` <span>the ${L.trait}</span>` : ''}` : `<b>${{ tide: 'The Soap Tide', burner: 'The burner', roast: 'The fire' }[L.env] || (L.what ? 'Your own food' : 'The kitchen')}</b>`;
    const facts = [L.env === 'tide' && L.name ? 'then the Soap Tide' : L.env === 'burner' && L.name ? 'then the burner' : L.env === 'roast' ? (L.own ? 'then the fire' : 'set you on fire') : L.own ? `then your own ${L.what || 'food'}` : L.what, L.dist != null ? (L.dist >= 3 ? `from ${L.dist} m` : 'up close') : ''].filter(Boolean).join(' ');
    const left = L.left == null ? '' : `<em${L.left < L.full * 0.26 ? ' class="low"' : ''}>${L.left < L.full * 0.26 ? `only ${L.left} left!` : `${L.left} health left`}</em>`;
    el.innerHTML = `<i class="eb-ico">${icon}</i><div><div class="eb-who">${who}</div><div class="eb-what">${facts}${facts && left ? ' · ' : ''}${left}</div>${L.help ? `<div class="eb-help"><b style="color:${L.help.color}">${esc(L.help.name)}</b> did ${L.help.n}${L.own || L.env === 'tide' || L.env === 'burner' ? ' too' : `, <b style="color:${L.color}">${esc(L.name)}</b> finished you`}</div>` : ''}</div>`;
    $('end-tip').innerHTML = `<b>${L.tipFor}:</b> ${L.tip}.`;
  }
  const playReel = (mode, after = showEndCard, opts = {}) => {
    if (!game.highlights.play(mode, after, opts)) return false;
    end.hidden = true; input.exitLock();
    return true;
  };
  addEventListener('keydown', (e) => { // (0.96) Enter on the splatted card: play again
    if (e.code !== 'Enter' || e.repeat || !playing || end.hidden || game.highlights.playing || $('end-acts').classList.contains('wait') || e.target?.closest?.('#end button')) return;
    start(); e.preventDefault();
  });
  $('reel-all').addEventListener('click', () => playReel('all'));
  $('reel-me').addEventListener('click', () => playReel('me'));
  $('reel-next').addEventListener('click', () => game.highlights.playing?.next());
  $('reel-skip').addEventListener('click', () => game.highlights.playing?.skip());
  addEventListener('keydown', (e) => {
    const r = game.highlights.playing;
    if (!r) return;
    if (e.code === 'Escape') { r.skip(); e.preventDefault(); } else if (['Space', 'Enter', 'ArrowRight'].includes(e.code)) { r.next(); e.preventDefault(); }
  });
  // (0.70) The winner screen, every mode: who won (a Titan or a team, in its colour) and how, the winning
  // team's Titans, the top 3 splatters, your result; online the vote (play again or a new vote) is on it too.
  // The highlight reel only if you choose it.
  const victory = $('victory');
  function victoryInfo(data) {
    const g = game, A = g.arena, P = g.player, mode = g.mode;
    const titans = g.actors.filter((a) => a === P || a.isBot || a.isRemote);
    const tIndex = (name) => TEAMS.findIndex((T) => T.name === name);
    let title, sub, color = '#ffd447', members = [], draw = !!data.draw, won = !!data.won;
    if (A.crumbMode) { // (1.7) Last Crumb: who won, and how many rounds each
      const r = A.ranking(), w = data.winner || r[0]?.actor || null;
      title = w ? `${w.name} wins!` : 'Nobody won!'; color = w ? okColor(w.ownColor || w.color) : '#cdb9c9'; draw = !w;
      sub = `Last Crumb · ${r.map((e) => `${e.actor === P ? 'You' : e.name} ${e.score}`).join(', ')}`; if (won) title = 'You win!';
      return { title, sub, color, members, top: r.filter((e) => e.actor.kills > 0).map((e) => e.actor).sort((a, b) => b.kills - a.kills).slice(0, 3), draw, won, mode: MODE_NAME.crumb };
    }
    if (data.cake) { // (1.6) Save the Cake: how far you got
      const K = data.cake; title = `Wave ${K.wave}!`; color = K.record ? '#ffd447' : '#ff9fc6'; draw = false;
      sub = `${K.record ? 'New record · ' : ''}${K.title} · ${Math.floor(K.time / 60)}:${String(K.time % 60).padStart(2, '0')}${K.bosses ? ` · ${K.bosses} boss${K.bosses === 1 ? '' : 'es'} beaten` : ''}`;
      return { title, sub, color, members, top: [], draw, won, mode: MODE_NAME.cake };
    }
    if (A.active && A.rottenMode) { // (0.79) Gone Rotten: a side wins
      const side = data.team === ROT_SIDES[1] || (!data.team && A.rot.winner === 'rotten') ? 1 : 0;
      title = `${ROT_SIDES[side]} win!`; color = side ? ROT.color : '#7fd6ff';
      sub = side ? 'Nobody Fresh is left: the mould took the kitchen' : A.rot.inside.length ? `${A.rot.inside.length} made it into the fridge` : 'The Fresh are safe in the fridge';
      members = titans.filter((a) => (side ? !!a.rotten : !a.rotten));
    } else if (A.active && A.squads) {
      const r = A.ranking();
      draw = r.length > 1 && r[0].score === r[1].score;
      const T = TEAMS[r[0].team];
      title = draw ? "It's a draw!" : `${T.name} wins!`; color = draw ? '#cdb9c9' : T.color;
      sub = `${r[0].score}–${r[1]?.score ?? 0} in team splats`;
      if (!draw) members = titans.filter((a) => a.team === r[0].team);
    } else if (A.active) { // King of the Utensil
      const r = A.ranking(), top = r[0];
      draw = draw || (r.length > 1 && top.score === r[1].score);
      title = draw ? "It's a draw!" : `${top.name} is King!`; color = draw ? '#cdb9c9' : okColor(top.color);
      sub = draw ? `${top?.score ?? 0} splats each at the top` : `King of the Utensil · ${top.score} splat${top.score === 1 ? '' : 's'}`;
    } else if (data.team) {
      const t = tIndex(data.team), T = TEAMS[t];
      title = `${data.team} wins!`; color = T?.color || color;
      sub = mode === 'pots' ? 'The last pot standing' : 'The last team standing';
      members = titans.filter((a) => a.team === t);
    } else {
      const w = data.winner || null;
      title = w ? `${w.name} wins!` : 'Nobody survived!'; color = w ? okColor(w.ownColor || w.color) : '#cdb9c9'; draw = !w;
      sub = w ? 'The Last Bite Standing' : 'The kitchen won this one';
    }
    if (won) { // (0.96: in every mode; your team's or side's name moves to the line under it)
      if (members.length && !A.rottenMode) sub = `${title.replace(/!$/, '')} · ${sub}`;
      title = 'You win!';
    }
    const top = [...titans].sort((a, b) => (b.kills || 0) - (a.kills || 0)).filter((a) => a.kills > 0).slice(0, 3); // (0.96: nobody is a top splatter with none)
    return { title, sub, color, members, top, draw, won, mode: MODE_NAME[mode] || 'Match' };
  }
  function confetti(color) {
    const box = $('vic-confetti');
    box.textContent = '';
    if ((game.fx?.scale ?? 1) <= 0) return;
    const cols = [color, '#ffd447', '#ffffff', color, '#ff6f91', '#7cf03a'];
    for (let i = 0; i < 46; i++) {
      const c = document.createElement('i');
      c.style.left = `${Math.random() * 100}%`; c.style.background = cols[i % cols.length];
      c.style.setProperty('--dx', `${(Math.random() - 0.5) * 160}px`); c.style.setProperty('--r', `${(Math.random() - 0.5) * 1440}deg`);
      c.style.animationDuration = `${2.4 + Math.random() * 2.2}s`; c.style.animationDelay = `${Math.random() * 0.8}s`;
      box.appendChild(c);
    }
  }
  let vicData = null, vicCoins = null;
  function showVictory(data, coinsR, again = false) {
    vicData = data; vicCoins = coinsR;
    const v = victoryInfo(data), P = game.player;
    victory.style.setProperty('--vc', v.color);
    victory.classList.toggle('draw', v.draw);
    const lost = !v.won && !v.draw && !!coinsR; // (who only watched has neither won nor lost)
    victory.classList.toggle('won', v.won); victory.classList.toggle('lost', lost); // (0.96: they look nothing alike)
    const round = game.online && game.round?.id >= 0 ? ` · round ${game.round.id + 1}` : '';
    $('vic-mode').textContent = `${v.mode}${round}`;
    $('vic-title').textContent = v.title;
    $('vic-sub').textContent = v.sub;
    const who = (a) => esc(a.name) + (a === P && a.name !== 'You' ? ' (you)' : '');
    $('vic-members').innerHTML = v.members.map((a) => `<li${a === P ? ' class="me"' : ''}>${who(a)} · ${a.kills || 0}</li>`).join('');
    $('vic-top').innerHTML = v.top.map((a, i) => `<li${a === P ? ' class="me"' : ''}><em>${['🥇', '🥈', '🥉'][i]}</em><b style="color:${okColor(a.ownColor || a.color)}">${who(a)}</b><small>${a.kills || 0} splat${a.kills === 1 ? '' : 's'}</small></li>`).join('');
    const played = !!coinsR, splats = `${P?.kills || 0} splat${P?.kills === 1 ? '' : 's'}${coinsR?.top ? ` · ★ ${coinsR.top[0]}: +${coinsR.top[1]} coins` : ''}`, A = game.arena; // (1.3.6: and what the most splats paid)
    const place = !lost || game.pots.active || (A.active && !A.king) ? 0 : game.teamSize > 1 ? game.drama.run.teamPlace || 2 : data.placement || P?.placement || 2;
    $('vic-you').textContent = !P ? '' : !played ? 'You watched this one' : place ? `${game.teamSize > 1 ? 'Your team' : 'You'} came #${place} · ${splats}` : !v.won ? `You: ${splats}` : P.kills && !A.king ? splats : '';
    if (data.cake) $('vic-you').textContent = played ? data.cake.record ? `You got further than ever${data.cake.before ? `: your best was wave ${data.cake.before}` : ''}!` : data.cake.before > data.cake.wave ? `Your best is wave ${data.cake.before}` : data.cake.before ? 'As far as your best!' : 'Your first run: now beat it!' : 'You watched this one';
    const aw = data.cake ? [...data.cake.awards].map(([actor, w]) => ({ actor, icon: w.icon, what: w.title, n: w.say })) : A.active && A.rottenMode ? A.rot.awards() : []; // (0.97: Gone Rotten: who did what, instead of the top splatters)
    if (aw.length) $('vic-top').innerHTML = '';
    $('vic-awards').innerHTML = aw.map((w) => `<li${w.actor === P ? ' class="me"' : ''}><em>${w.icon}</em><span>${w.what}</span><b>${who(w.actor)}</b><small>${w.n}</small></li>`).join('');
    $('vic-toph').hidden = !v.top.length || !!aw.length;
    $('vic-rows').innerHTML = (played ? pay.rows : []).map((w) => `<li class="${w.id}"><span>${w.html}${w.gain ? ` <b>+${fmt(w.gain)}</b>` : ''}</span>${w.id === 'best' && pay.world ? `<span class="wr">${w.right}<button class="wb-bit" type="button">${esc(pay.world)}</button></span>` : w.right}${w.bar != null ? `<i class="bar"><i style="width:${Math.round(w.bar * 100)}%"></i></i>` : ''}</li>`).join('');
    const has = game.highlights.has('all'), hasMe = !game.online && game.highlights.has('me');
    $('vic-reel').hidden = !has; $('vic-reel-me').hidden = !hasMe;
    // (0.96) offline: play again, the highlights, the menu; online the vote's buttons, the highlights, hide
    $('vic-play').hidden = $('vic-menu').hidden = game.online;
    $('vic-go').hidden = !game.online;
    $('vic-vote').hidden = !game.online;
    victory.classList.toggle('cake', !!data.cake); $('vic-trophy').textContent = data.cake ? '🎂' : '🏆';
    victory.classList.toggle('vic-lone', v.top.length === 1 && v.top[0] === P);
    victory.hidden = false; touch.hidden = true; input.exitLock(); document.body.classList.add('winner');
    victory.scrollTop = 0;
    if (!again) {
      if (v.won) confetti(v.color); else $('vic-confetti').textContent = '';
      lockButtons($('vic-acts'));
      game.drama.clear();
    }
    renderRematch();
    const c = victory.querySelector('.vic-card'); c.style.animation = ''; fitCard(victory, c);
    if (!again && played) tally(pay.rows);
  }
  // (1.4) The winner card pays out: the coins count up with a tick that climbs, then the level's bar fills, over the top if it's a new level.
  let tallyN = 0;
  function tally(rows) {
    const n = ++tallyN, C = rows.find((w) => w.id === 'coins'), L = rows.find((w) => w.id === 'level');
    const tn = victory.querySelector('.vic-rows .tn'), li = victory.querySelector('.vic-rows .level');
    if (!C || !L || !tn || !li) return;
    const bar = li.querySelector('.bar i'), lv = li.querySelector('.lv'), up = L.to.level - L.from.level, right = li.lastElementChild.previousElementSibling;
    const live = () => n === tallyN && !victory.hidden && tn.isConnected;
    tn.textContent = fmt(C.from); lv.textContent = L.from.level; bar.style.width = `${L.from.k * 100}%`; if (up) right.style.visibility = 'hidden';
    const t0 = performance.now() + 650; let tick = 0, lvNow = L.from.level;
    const step = (now) => {
      if (n !== tallyN) return;
      if (!live()) { tn.textContent = fmt(C.to); lv.textContent = L.to.level; bar.style.width = `${L.to.k * 100}%`; right.style.visibility = ''; return; } // (put away halfway: it's all there when it comes back)
      const k = Math.max(0, Math.min(1, (now - t0) / 950)), q = Math.max(0, Math.min(1, (now - t0 - 700) / 1000));
      const e = 1 - (1 - k) ** 2, z = L.from.level + L.from.k + (L.to.level + L.to.k - L.from.level - L.from.k) * (1 - (1 - q) ** 2), at0 = Math.min(L.to.level, Math.floor(z + 1e-9));
      tn.textContent = fmt(C.from + (C.to - C.from) * e);
      if (k > 0 && k < 1 && now - tick > 62) { tick = now; sfx.tallyK = e; sfx.play('tally'); }
      bar.style.width = `${Math.min(1, q >= 1 ? L.to.k : z - at0) * 100}%`;
      if (at0 > lvNow || (q >= 1 && lvNow < L.to.level)) { lvNow = q >= 1 ? L.to.level : at0; lv.textContent = lvNow; li.classList.remove('up'); void li.offsetWidth; li.classList.add('up'); right.style.visibility = ''; sfx.play('levelup'); buzz(40); }
      if (q < 1) requestAnimationFrame(step); else { tn.textContent = fmt(C.to); right.style.visibility = ''; }
    };
    requestAnimationFrame(step);
  }
  // (1.2.1) A card always fits on what you can see of the screen: a little smaller at first, then without what matters least.
  // hid: how much of the page is out of sight above and below (a bar over it, an app that shows only part of it).
  const hid = { t: 0, b: 0 };
  function fitCard(box, card) {
    if (box.hidden) return;
    const V = window.visualViewport, vt = V && V.scale === 1 ? Math.max(0, V.offsetTop) : 0, vb = V && V.scale === 1 ? Math.max(0, innerHeight - V.height - vt) : 0;
    box.style.borderTop = `${Math.max(hid.t, vt)}px solid transparent`; box.style.borderBottom = `${Math.max(hid.b, vb)}px solid transparent`;
    const was = card.style.animation; card.style.animation = 'none'; // (mid-bounce it's bigger than it will be)
    const fits = () => box.scrollHeight <= box.clientHeight + 1;
    for (const [cls, least] of [['', 0.84], ['fit-1', 0.74], ['fit-2', 0.55]]) {
      box.classList.remove('fit-1', 'fit-2'); if (cls) box.classList.add(cls);
      let k = 1; card.style.zoom = '';
      while (!fits() && k > least) { k -= 0.04; card.style.zoom = k.toFixed(2); }
      if (fits()) break;
    }
    card.style.animation = was;
  }
  const cards = [[victory, victory.querySelector('.vic-card')], [end, end.querySelector('.card')]];
  let fitting = 0;
  const refit = () => { fitting ||= requestAnimationFrame(() => { fitting = 0; for (const [b, c] of cards) { if (!b.hidden) { c.style.animation = 'none'; fitCard(b, c); } } }); };
  addEventListener('resize', refit); window.visualViewport?.addEventListener('resize', refit); document.fonts?.ready.then(refit);
  try {
    const eye = new IntersectionObserver((es) => {
      const e = es[es.length - 1], a = e.boundingClientRect, r = e.intersectionRect; if (r.height < 120) return;
      const t = Math.round(r.top - a.top), b = Math.round(a.bottom - r.bottom); if (Math.abs(t - hid.t) + Math.abs(b - hid.b) < 3) return;
      hid.t = t; hid.b = b; refit();
    }, { threshold: Array.from({ length: 41 }, (_, i) => i / 40) });
    for (const [b] of cards) eye.observe(b);
  } catch { /* an old browser: the whole page counts as seen */ }
  function hideVictory() { victory.hidden = true; document.body.classList.remove('winner'); $('vic-confetti').textContent = ''; }
  const afterVictory = () => { // off the winner screen: offline the end card, online back to the room (the vote bar stays up)
    hideVictory();
    if (!game.online) { if (playing) showEndCard(); }
    else if (playing && input.isTouch) touch.hidden = false;
  };
  const watchHighlights = (mode = 'all') => {
    if (victory.hidden || !game.highlights.has(mode)) return;
    hideVictory();
    if (game.online) playReel(mode, () => { if (playing && game.online && game.round?.state === 'over' && vicData) showVictory(vicData, vicCoins, true); }, { live: true, max: 4, mine: true, title: 'Round highlights' });
    else playReel(mode, () => { if (playing && !game.online && game.state === 'over' && vicData) showVictory(vicData, vicCoins, true); }); // (0.96: back to this card)
  };
  $('vic-reel').addEventListener('click', () => watchHighlights('all'));
  $('vic-reel-me').addEventListener('click', () => watchHighlights('me'));
  $('vic-go').addEventListener('click', afterVictory);
  $('vic-play').addEventListener('click', () => start());
  $('vic-menu').addEventListener('click', toMenu);
  $('vic-again').addEventListener('click', () => voteRematch(1));
  $('vic-new').addEventListener('click', () => voteRematch(2));
  $('vic-gg').addEventListener('click', () => game.net?.say('GG! 🍅'));
  addEventListener('keydown', (e) => {
    if (e.repeat || e.defaultPrevented || e.target?.closest?.('input, textarea')) return; // (0.96: the key that ended the highlights is used up)
    if (!playing || victory.hidden || $('vic-acts').classList.contains('wait')) return;
    if (e.code === 'KeyH') { watchHighlights('all'); e.preventDefault(); }
    else if (!game.online && e.code === 'Enter' && !e.target?.closest?.('.vic-card button')) { start(); e.preventDefault(); } // (0.96: Enter on a button picked with Tab is that button's)
    else if (!game.online && e.code === 'Escape') { toMenu(); e.preventDefault(); }
  });

  // (0.82) The touch controls back on a touch screen, once nothing is in front of them: online, the winner
  // screen used to hide them and a new round (play again) never showed them again.
  const showTouch = () => { if (playing && input.isTouch && victory.hidden && pause.hidden && !game.highlights.playing && !game.spectator.active) touch.hidden = false; };
  game.onMatchEvent = (type, data) => {
    if (type === 'start' || type === 'joined') tips.newMatch(); // (0.89)
    if (playing && (type === 'over' || (type === 'playerDown' && game.mode !== 'crumb'))) keeper.forget(); // (1.2: nothing left to carry on with)
    if (type === 'start') { pay.last = null; pay.rows = []; pay.due = !game.online; pay.kills = game.player?.kills || 0; $('end-coins').textContent = '+0'; $('end-receipt').textContent = ''; hideVictory(); if (game.online) sfx.play('ready', null, 0.7); showTouch(); modeButtons(); }
    if (type === 'joined') { pay.last = null; pay.rows = []; pay.due = true; pay.kills = game.player?.kills || 0; }
    if (type === 'cut') { // (1.3.8) online: the round stopped before its end (the host left): coins for what I did in it
      const r = playing ? payOut(data.place, false, data) : null;
      if (r) hud.toast(`The round stopped early: +${fmt(r.total)} coins for you`);
      return;
    }
    if (type === 'roundOver') { // online: the round ended; coins for it if I played
      if (!input.isTouch) input.exitLock(); // (0.69: the mouse is free for the vote: play again or a new vote)
      const r = playing ? payOut(data.placement, data.won) : null;
      if (playing) { data.won = data.won && !!r; game.drama.onOver(data.won, !!r); } // (0.96: somebody who only watched didn't win it)
      // (0.70) the winner screen (with the vote: play again or a new vote); the round's highlights only if you
      // choose to watch them (the next round waits for whoever does)
      const id = game.round?.id;
      setTimeout(() => { if (playing && game.online && game.round?.state === 'over' && game.round.id === id && !game.round.fresh) showVictory(data, r); }, data.won ? 1800 : 900);
      return;
    }
    if (type === 'joined') { loadout.hidden = true; showTouch(); return; } // online: dropped into a round (0.82: the touch controls back, whatever hid them)
    if (type === 'autoready') { giveNet(); loadout.hidden = true; return; } // (1.8)
    if (type === 'lobby') { end.hidden = pause.hidden = true; game.paused = false; hideVictory(); openLoadout(); return; } /* (1.9.2: the pause card stayed on top of it) */ // (0.68) the room went back to its lobby
    if (!playing || !game.player) {
      const n = game.matchNo; if (type === 'over') setTimeout(() => { if (!playing && game.matchNo === n) game.newMatch(false); }, 5000);
      return;
    }
    if (type === 'playerDown') {
      renderLoss(game.drama.loss); $('end-place-l').textContent = 'Place';
      $('end-title').textContent = 'Splatted!';
      $('end-sub').textContent = data.note || ''; $('end-sub').hidden = !data.note;
      $('end-kills').textContent = game.player.kills;
      $('end-place').textContent = `#${data.placement}`;
      payOut(data.placement, false);
      $('spectate').hidden = false;
      const n = game.matchNo; // (0.86) only if it's still that match (Play again in the spectator bar starts another)
      setTimeout(() => { if (game.matchNo === n && playing && !game.highlights.playing && game.state !== 'over') showEndCard(); }, 900); // (0.96: it was 1.4 s)
    }
    if (type === 'over') {
      const won = data.won ?? (data.winner && data.winner === game.player);
      renderLoss(null); $('end-sub').hidden = false;
      $('end-title').textContent = won ? "Chef's Kiss!" : 'Match over';
      $('end-sub').textContent = data.team ? `${data.team} wins${game.mode === 'pots' ? ' Cooking Pot Wars' : ''}${won ? '! Your team took it.' : '.'}`
        : won ? 'Last Bite Standing. The whole kitchen is yours.' : `${data.winner ? data.winner.name : 'Nobody'} took the Last Bite.`;
      $('end-kills').textContent = game.player.kills;
      $('end-place').textContent = data.cake ? data.cake.wave : `#${game.player.placement || 1}`; $('end-place-l').textContent = data.cake ? 'Wave' : 'Place';
      if (data.cake) { $('end-title').textContent = won ? 'Well fought!' : 'The cake is gone'; $('end-sub').textContent = data.text; $('end-kills').textContent = game.arena.cake.stats(game.player).splats; }
      const r = payOut(won ? 1 : game.player.placement || 2, !!won) || (won ? topUp() : pay.last);
      game.drama.onOver(!!won); // (0.96)
      $('spectate').hidden = true;
      // (0.70) the winner screen first; then you choose: the match's highlights, or straight to the card
      const n = game.matchNo;
      setTimeout(() => { if (game.matchNo === n && playing && !game.highlights.playing) { end.hidden = true; showVictory({ ...data, won: !!won }, r); } }, won ? 2000 : 1000); // (0.96: a win gets its sprinkles first)
    }
  };

  // touch buttons
  input.bindTouch(document.body);
  const hold = (id, on, off) => {
    const b = $(id);
    b.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); on(); }, { passive: false });
    b.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); off?.(); });
    b.addEventListener('touchcancel', () => off?.());
  };
  // Aim stick (phones): holding it is the trigger, dragging it aims. Charge foods charge while
  // held and throw on release; blueberries stream while held; tap foods throw at once.
  const aimEl = $('tFire'), aimKnob = aimEl.querySelector('.knob');
  const aimR = 44, aimF = input.aimF; // (1.2: the finger itself is input.js's AimFinger)
  const aimEnd = input.onAimEnd = () => { input.touch.fire = false; aimKnob.style.transform = ''; aimEl.classList.remove('active', 'out-l', 'out-r'); };
  aimEl.addEventListener('touchstart', (e) => {
    if (e.cancelable) e.preventDefault();
    if (aimF.id !== null && [...e.touches].some((t) => t.identifier === aimF.id)) return;
    aimF.start(e.changedTouches[0], e);
    input.touch.fire = true;
    aimEl.classList.add('active');
  }, { passive: false });
  aimEl.addEventListener('touchmove', (e) => {
    if (e.cancelable) e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier !== aimF.id) continue;
      aimF.move(t, e);
      const dx = t.clientX - aimF.x0, dy = t.clientY - aimF.y0, k = Math.min(1, aimR / (Math.hypot(dx, dy) || 1));
      aimKnob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      aimEl.classList.toggle('out-r', aimF.out > 0); aimEl.classList.toggle('out-l', aimF.out < 0); // (1.2.1: turning)
    }
  }, { passive: false });
  for (const ev of ['touchend', 'touchcancel']) {
    aimEl.addEventListener(ev, (e) => { for (const t of e.changedTouches) if (t.identifier === aimF.id) { aimF.end(e); aimEnd(); } });
  }
  hold('tJump', () => { input.pressed.jump = true; });
  hold('tDash', () => { input.pressed.dodge = true; });
  const altMenu = new AltMenu(game, $('tAlt'), $('altmenu'), () => playing && !touch.hidden && !game.paused && !!game.player?.alive); // (2.1)
  input.onLetGo = () => altMenu.close(); game.altMenu = altMenu;
  hold('tPot', () => { // (0.57: Cooking Pot Wars' one action button: see potActionLabel)
    const act = game.mode === 'pots' ? game.pots.touchAction(game.player) : null;
    if (act === 'place' || act === 'ladle') input.pressed.ladle = true;
    else if (act === 'turret' || act === 'out') input.pressed.turret = true;
  });
  hold('tLadle', () => { input.pressed.ladle = true; });
  hold('tTurret', () => { input.pressed.turret = true; });
  const stick = $('stick'); let stickC = { x: 0, y: 0 };
  input.onStick = (phase, x, y) => {
    if (phase === 'start') { stick.style.left = `${x}px`; stick.style.top = `${y}px`; stick.classList.add('on'); stick.firstElementChild.style.transform = ''; const r = stick.getBoundingClientRect(); stickC = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    if (phase === 'move') stick.firstElementChild.style.transform = `translate(${x - stickC.x}px, ${y - stickC.y}px)`;
    if (phase === 'end') stick.classList.remove('on');
  };

  // Graphics settings on top of the preset: ray tracing, resolution and particles ('auto' follows the preset).
  const RT_LABEL = { off: 'Off', reflections: 'Reflections', full: 'Reflections + ambient occlusion' };
  const RES = { auto: 0, 50: 0.5, 75: 0.75, 100: 1, 125: 1.25 };
  const PARTICLES = { off: 0, low: 0.35, medium: 0.7, high: 1, ultra: 1.6 };
  let gfx = { rt: 'off', res: 'auto', particles: 'auto' };
  try { gfx = { ...gfx, ...JSON.parse(localStorage.getItem('tt-gfx') || '{}') }; } catch { /* storage blocked */ }
  if (!RT_LABEL[gfx.rt]) gfx.rt = 'off';
  if (!(gfx.res in RES)) gfx.res = 'auto';
  if (gfx.particles !== 'auto' && !(gfx.particles in PARTICLES)) gfx.particles = 'auto';

  // Post-processing. Bloom on High: burners, honey, sunlight and the carrot glint glow.
  // Ray tracing (screen-space, the kind browsers can run): rays are marched through the depth buffer.
  //  - Reflections (SSR): shiny floors, tiles, steel and glazed pots reflect Titans and food.
  //  - Ambient occlusion (GTAO): soft contact shadows in corners, under counters and around props.
  let composer = null, extrasOn = true;
  const shinyMeshes = () => scene.children.filter((o) => o.isMesh && (o.userData.merged || o.userData.world) && !o.material.transparent
    && (o.material.roughness ?? 1) <= 0.35);
  const disposeComposer = () => {
    if (!composer) return;
    for (const p of composer.passes) p.dispose?.();
    composer.dispose?.();
    composer = null;
  };
  const makeComposer = () => {
    disposeComposer();
    const rt = gfx.rt !== 'off' && extrasOn, bloom = quality.bloom && extrasOn; // (the governor's lower tiers drop them)
    if (!bloom && !rt) return null;
    // screen-space passes read depth/normals from their own targets, so MSAA is only used without them
    const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: rt ? 0 : small ? 2 : 4, resolveDepthBuffer: rt, storeMultisampledDepthBuffer: rt })); // (0.98: how far things are isn't smoothed too: nothing reads it)
    if (rt) {
      const ssr = new SSRPass({ renderer, scene, camera, width: innerWidth, height: innerHeight, selects: shinyMeshes() });
      ssr.opacity = 0.5; ssr.maxDistance = 40; ssr.thickness = 0.35;
      ssr.fresnel = true; ssr.distanceAttenuation = true; ssr.infiniteThick = false;
      c.addPass(ssr);
    } else c.addPass(new RenderPass(scene, camera));
    if (gfx.rt === 'full') {
      const ao = new GTAOPass(scene, camera, innerWidth, innerHeight);
      ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1, thickness: 1.5, scale: 1, samples: 12 });
      ao.blendIntensity = 0.9;
      // (0.94) it draws everything as solid, see-through glows and soft shadows too, which then stood there as black
      // slabs: what leaves no depth behind is left out of it
      const hide = ao._overrideVisibility.bind(ao);
      ao._overrideVisibility = () => {
        hide();
        scene.traverse((o) => { const m = o.material; if (o.isMesh && o.visible && m && !Array.isArray(m) && m.transparent && !m.depthWrite) { o.visible = false; ao._visibilityCache.push(o); } });
      };
      c.addPass(ao);
    }
    if (rt) c.addPass(new ShaderPass(SanitizeShader));
    if (bloom && !rt) { // (0.98: added in the last step, not over the whole picture first)
      const glow = new Glow(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.35, 0.3, 1.9);
      c.addPass(glow); c.addPass(new GlowOutput(glow));
      c.setPixelRatio(quality.pixelRatio * resScale); c.setSize(innerWidth, innerHeight);
      return c;
    }
    if (bloom) c.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.35, 0.3, 1.9));
    c.addPass(new OutputPass());
    if (rt) c.addPass(new FXAAPass()); // no MSAA with the screen-space passes, so smooth edges afterwards
    c.setPixelRatio(quality.pixelRatio * resScale);
    c.setSize(innerWidth, innerHeight);
    return c;
  };

  // (0.53) The frame-rate governor (governor.js) with Resolution on Auto: it steps down a ladder of cheaper
  // ways to draw (less resolution, lite shading, fewer particles, no bloom or shadows, a shorter view) to keep
  // the game smooth, 18 fps or more on the slowest devices, and back up when there's room. Where it settled
  // is remembered per preset. A fixed Resolution setting turns it off.
  const _dbs = new THREE.Vector2();
  const lite = new LiteShading();
  window.__lite = lite; // (for brightness checks)
  const shadowKeeper = new ShadowKeeper(renderer, game, lite); // (0.98: the scenery's shadows drawn once, on High too)
  renderer.setOpaqueSort(nearFirst); // (0.98, lite.js)
  const render0 = renderer.render.bind(renderer);
  renderer.render = (s, c) => { // (the match's scene drawn in lite shading when the tier says so, tiny things skipped)
    if (s !== scene) return render0(s, c);
    game.world.liteBatch?.(lite.level === 2); // (the plain scenery as one shape a square at the matte tiers: world.js)
    game.world.seeStains(c); // (0.98: only the stains in view: stainview.js)
    if (!lite.level && !lite.cullPx) return render0(s, c);
    lite.begin(s, c, renderer.getDrawingBufferSize(_dbs).y);
    try { render0(s, c); } finally { lite.end(s); }
  };
  const tierKey = (k) => `tt-tier-${k}`;
  const savedTier = (k) => { try { return Math.max(0, +(localStorage.getItem(tierKey(k)) || 0) | 0); } catch { return 0; } };
  let tierShown = -1, tierSaved = -1;
  const gov = new Governor({ start: savedTier(qKey), onChange: () => changeTier() }), pacer = new Pacer();
  let resScale = 1, fpsEma = 60;
  const applyScale = () => {
    renderer.setPixelRatio(quality.pixelRatio * resScale);
    renderer.setSize(innerWidth, innerHeight, false);
    if (composer) { composer.setPixelRatio(quality.pixelRatio * resScale); composer.setSize(innerWidth, innerHeight); }
  };

  // Switch the graphics setting live (no reload), in any mode, including online games.
  function applyQuality(key) {
    if (!QUALITY[key]) return;
    Object.assign(quality, QUALITY[key]);
    const sun = game.world.sun;
    renderer.shadowMap.enabled = !!quality.shadows;
    sun.castShadow = !!quality.shadows;
    if (quality.shadows && sun.shadow.mapSize.x !== quality.shadows) {
      sun.shadow.mapSize.set(quality.shadows, quality.shadows);
      sun.shadow.map?.dispose(); sun.shadow.map = null;
    }
    if (!quality.dynamicShadows) shadowKeeper.drop(); // (1.9.2: only High uses its second picture, up to 80 MB)
    renderer.shadowMap.needsUpdate = true;
    setFoodShadows(quality.dynamicShadows);
    for (const a of game.actors.concat(game.botActors)) {
      a.root.traverse((o) => { if (o.isMesh) o.castShadow = !!quality.dynamicShadows && o !== a.iceBlock; });
    }
    scene.traverse((o) => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.needsUpdate = true; }); });
    if (key !== qKey || gfx.res !== 'auto') gov.set(gfx.res === 'auto' ? savedTier(key) : 0, true); // (a new preset: from where it settled last time)
    gov.on = gfx.res === 'auto';
    qKey = key;
    tierShown = -1;
    applyTier(true);
    for (const el of document.querySelectorAll('[data-gfx="preset"]')) el.value = key;
    try { localStorage.setItem('tt-quality', key); } catch { /* storage blocked */ }
  }
  // (0.94) Hand the graphics card every shader the next frames need in one go: after a map change and as the lite level
  // changes too, food and tools nobody holds yet included, instead of a hitch at each one's first use.
  let warm = null, warmUp = null; // (0.98: what else first uses need, got ready a little each frame: warmup.js)
  let oneDot = null;
  // these things dressed for the new look and lit as in it, while fn runs
  // (1.3.5) They are lit by a stand-in for the scene, that shares everything in it. three.js keeps the lights of each scene
  // apart: with the scene itself, a look without shadows had it go over every material again in the next picture drawn, each time.
  const twin = new THREE.Scene(); twin.matrixAutoUpdate = twin.matrixWorldAutoUpdate = false;
  const compiled = (part) => { // ... and what's drawn next asks for its own shader again (some would have waited for the new one)
    const mats = renderer.compile({ traverse: (f) => part.forEach(f), traverseVisible() {} }, camera, twin);
    const out = new Set(); for (const m of mats) { const q = renderer.properties.get(m); if (q.currentProgram) out.add(q.currentProgram); q.__version = -1; }
    return out;
  };
  const dressed = (T, part, fn) => {
    const SM = renderer.shadowMap, sun = game.world.sun, on = SM.enabled, due = SM.needsUpdate, cast = sun.castShadow, rt = renderer.getRenderTarget(), level = lite.level, bg = scene.background;
    scene.add(warm); warm.updateMatrixWorld(true); lite.setLevel(T.lite); lite.dress(scene, part); scene.background = null;
    twin.children = scene.children; twin.fog = scene.fog; twin.environment = scene.environment; twin.environmentIntensity = scene.environmentIntensity; twin.environmentRotation.copy(scene.environmentRotation);
    try {
      SM.needsUpdate = false; SM.enabled = sun.castShadow = !!quality.shadows && T.shadows;
      const fx = (quality.bloom || gfx.rt !== 'off') && T.extras; // (a picture that goes through the effects first is written differently)
      renderer.setRenderTarget(fx ? (oneDot ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })) : null); fn();
    } catch { /* the first frame will do it */ } finally { renderer.setRenderTarget(rt); scene.background = bg; SM.enabled = on; SM.needsUpdate = due; sun.castShadow = cast; lite.end(scene); lite.setLevel(level); scene.remove(warm); twin.children = []; twin.environment = null; }
  };
  // ... and drawn on a single dot
  const dot = (T, part) => dressed(T, part, () => {
    if (renderer.shadowMap.enabled) shadowKeeper.make(game.world.sun); // (1.2: things in shadow can't be drawn without it)
    const L = 31, keep = part.map((o) => [o, o.layers.mask, o.frustumCulled, o.visible]), eye = camera.layers.mask, lights = [];
    scene.traverseVisible((o) => { if (o.isLight) { lights.push(o); o.layers.enable(L); } });
    for (const o of part) { o.layers.enable(L); o.frustumCulled = false; o.visible = true; }
    camera.layers.set(L); renderer.setViewport(0, 0, 1, 1);
    try { render0(twin, camera); } finally { renderer.setViewport(0, 0, innerWidth, innerHeight); camera.layers.mask = eye; for (const o of lights) o.layers.disable(L); for (const [o, m, f, v] of keep) { o.layers.mask = m; o.frustumCulled = f; o.visible = v; } }
  });
  // One dot for each way of drawing among them, not for each colour (kinds: what there was one for).
  const dotsOf = (part, kinds, dots) => {
    for (const o of part) for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const k = [renderer.properties.get(m).currentProgram?.id, m.side, m.blending, m.transparent, m.depthWrite, m.depthTest, m.polygonOffset, !!o.geometry?.index, Object.keys(o.geometry?.attributes || {})].join();
      if (!kinds.has(k)) { kinds.add(k); dots.push(o); }
    }
  };
  // (0.99) First only the shaders of what's in the picture, all asked for at once: they are built side by side, off the
  // page, and nothing is drawn until they're done (the first frame used to wait for each in turn, and for those of
  // everything that isn't there yet too). The rest follow behind the menu, one a frame (warmup.js).
  let building = null, queued = [], dark = true;
  const kindsIn = (seen, into) => (o) => { // one of each kind of thing
    const m = o.material; if (!m || o.isScene) return;
    for (const x of Array.isArray(m) ? m : [m]) { const k = `${x.uuid}${o.isInstancedMesh ? 1 : 0}${o.isSkinnedMesh ? 1 : 0}${o.receiveShadow ? 1 : 0}`; if (!seen.has(k)) { seen.add(k); into.push(o); return; } }
  };
  function shadersOf(part, dots = null) {
    let mats = new Set(); // (1.3.5: the shaders themselves)
    dressed(TIERS[gov.tier], part, () => { mats = compiled(part); if (dots) dotsOf(part, new Set(), dots); });
    return mats;
  }
  function prepare(all, just = null) { // (just: one thing, that joined the others: its shader only)
    if (!warm) return;
    warm.updateMatrixWorld(true);
    const seen = new Set(), now = []; queued = all ? [] : queued;
    if (!all) { (just || warm).traverse(kindsIn(seen, now)); shadersOf(now); return; }
    scene.traverseVisible(kindsIn(seen, now)); scene.traverse(kindsIn(seen, queued)); warm.traverse(kindsIn(seen, queued));
    const dots = [];
    building = { mats: shadersOf(now, dots), dots, until: performance.now() + 6000 };
    dark = true; document.documentElement.classList.add('dark'); // (the picture fades in once it's there)
  }
  const prepareMore = (ms) => { // for up to `ms`, one at least. False: no more
    const end = performance.now() + ms;
    while (queued.length) { shadersOf(queued.splice(0, 1)); if (performance.now() >= end) break; }
    return queued.length > 0;
  };
  // Is everything asked for built? (Where the browser can't say, each is waited for by itself, with the page going on in between.)
  function built() {
    if (!building) return true;
    const t = performance.now();
    if (t < building.until) {
      for (const p of building.mats) if (p.isReady()) building.mats.delete(p);
      if (building.mats.size) return false;
      for (const p of renderer.info.programs) if (!p.asked) { p.asked = true; p.getUniforms(); if (performance.now() - t > 8) return false; }
      // (the rest of the work, for many graphics cards, comes with the first draw: a few at a time, the next when those are done)
      const f = building.fence; if (f) { if (gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED) return false; gl.deleteSync(f); building.fence = null; }
      if (building.dots.length) { dot(TIERS[gov.tier], building.dots.splice(0, 4)); if (fenced) { building.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); } return false; }
    }
    building = null; return true;
  }
  // (0.98) The governor's next look is made ready behind the one on screen, a little each frame, and only then does the
  // picture change. (Its shaders were built in the frame it changed in: the very step meant to make the game smoother
  // froze it first, for seconds on a slow device.) One of each kind of thing: its shader asked for (the driver builds
  // them on the side), then drawn once on a single dot, which is when many graphics cards do the rest of the work.
  let ready = null;
  function changeTier() {
    const T = TIERS[gov.tier], was = TIERS[Math.max(0, tierShown)];
    if (!warm || tierShown < 0 || (T.lite === was.lite && T.shadows === was.shadows && T.extras === was.extras)) { ready = null; gov.hold = false; applyTier(); return; }
    gov.hold = true;
    const W = game.world, todo = [], kinds = new Set(), t0 = performance.now(), mats = new Set(), dots = []; let at = 0, more = T.lite === 2; // (the matte tiers' one-piece scenery first: world.js)
    const add = (o) => { const m = o.material; if (!m || o.isScene) return; for (const x of Array.isArray(m) ? m : [m]) { const k = `${x.uuid}${o.isInstancedMesh ? 1 : 0}${o.isSkinnedMesh ? 1 : 0}${o.receiveShadow ? 1 : 0}`; if (!kinds.has(k)) { kinds.add(k); todo.push(o); return; } } };
    scene.traverseVisible(add); warm.traverse(add);
    ready = () => { // called before each frame is drawn (which wipes the dot)
      const s0 = performance.now(), spent = () => performance.now() - s0 > 3;
      if (W !== game.world || s0 - t0 > 12000) { ready = null; gov.hold = false; applyTier(); return; }
      if (more) { for (let i = 0; more && i < 12 && !spent(); i++) if (!W.batchStep()) { more = false; W.batches.forEach(add); } return; }
      if (at < todo.length) {
        const part = todo.slice(at, at += 5);
        dressed(T, part, () => {
          for (const m of compiled(part)) mats.add(m);
          dotsOf(part, kinds, dots);
        });
        return;
      }
      for (const p of mats) if (p.isReady()) mats.delete(p);
      if (mats.size) return;
      if (dots.length) { dot(T, dots.splice(0, 2)); return; }
      ready = null; gov.hold = false; applyTier();
    };
  }
  // The governor's tier on top of the preset: only what changed is redone (a full re-apply recompiles every shader).
  function applyTier(force = false) {
    if (force) { ready = null; gov.hold = false; }
    const T = TIERS[gov.tier], was = TIERS[Math.max(0, tierShown)];
    const first = force || tierShown < 0;
    resScale = gfx.res === 'auto' ? T.res : RES[gfx.res] || 1;
    lite.setLevel(T.lite);
    lite.cullPx = T.cull;
    game.items.drawDist = 110 * T.view;
    game.fx.scale = (gfx.particles === 'auto' ? quality.particles : PARTICLES[gfx.particles]) * T.fx;
    // (0.94) the backyard keeps Medium's view on every tier: against its deep blue sky a shorter one cut the house and
    // the trees into white ghosts, and out there it saves next to nothing
    const open = game.world.mapId === 'backyard' || !!game.world.small, fog = open ? QUALITY.medium.fog : quality.fog.map((v) => v * T.view);
    camera.far = open ? QUALITY.medium.far : quality.far * T.view; camera.updateProjectionMatrix();
    [scene.fog.near, scene.fog.far] = fog;
    game.world.setAtmosphere(quality.name !== 'Low' && T.extras);
    const shadows = !!quality.shadows && T.shadows;
    if (first || shadows !== renderer.shadowMap.enabled) {
      renderer.shadowMap.enabled = shadows; game.world.sun.castShadow = shadows; renderer.shadowMap.needsUpdate = true; // (0.98: three.js sees for itself which materials that touches)
    }
    if (first || T.extras !== was.extras) { extrasOn = T.extras; composer = makeComposer(); }
    applyScale();
    if (first) prepare(true); // (0.98: else changeTier has)
    tierShown = gov.tier;
  }
  // (1.3.5) "Reduce motion" on the device turned every animation of the page off, unasked and unseen: now it says so in the
  // settings, and can be had anyway. (html.calm: index.html)
  const still = matchMedia('(prefers-reduced-motion: reduce)'); let motionPref = 'auto';
  try { const m = localStorage.getItem('tt-motion'); if (m === 'full' || m === 'less') motionPref = m; } catch { /* storage blocked */ }
  const applyMotion = () => { document.documentElement.classList.toggle('calm', motionPref === 'less' || (motionPref === 'auto' && still.matches)); for (const el of document.querySelectorAll('[data-motion]')) el.value = motionPref; };
  still.addEventListener?.('change', applyMotion);
  document.addEventListener('change', (e) => {
    if (!e.target.matches?.('[data-motion]')) return;
    motionPref = e.target.value; applyMotion();
    try { localStorage.setItem('tt-motion', motionPref); } catch { /* storage blocked */ }
  });
  // One settings panel is rendered into the menu and into the pause card; every copy stays in sync.
  const gfxPanel = (presetId) => `
    <label class="field">Online connection <select data-netmode><option value="auto">Auto (Low when slow)</option><option value="normal">Normal (smoothest)</option><option value="low">Low internet (less data)</option></select></label>
    <label class="field">Controls <select data-ctl><option value="auto">Auto (this device: ${controlsDetected() === 'mobile' ? 'Mobile' : 'PC'})</option><option value="mobile">Mobile (touch sticks and buttons)</option><option value="pc">PC (keyboard and mouse)</option></select></label>
    <label class="field" for="${presetId}">Preset <select id="${presetId}" data-gfx="preset"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
    <label class="field">Ray tracing <select data-gfx="rt">${Object.entries(RT_LABEL).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
    <label class="field">Resolution <select data-gfx="res"><option value="auto">Auto (keeps it smooth)</option><option value="50">50%</option><option value="75">75%</option><option value="100">100%</option><option value="125">125% (sharpest)</option></select></label>
    <label class="field">Tips for new players <select data-tips><option value="on">On</option><option value="off">Off</option></select></label>
    <label class="field">Music <select data-music><option value="off">Off</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
    <label class="field">Look sensitivity (how far you turn) <select data-aim><option value="slow">Low</option><option value="normal">Normal</option><option value="fast">High</option><option value="faster">Very high</option></select></label>
    <label class="field">Camera effects <select data-camfx><option value="full">Full (shake, kicks)</option><option value="reduced">Reduced</option><option value="off">Off (a still camera)</option></select></label>
    <label class="field">Menu and text animations <select data-motion><option value="auto">Auto (this device: ${still.matches ? 'Less' : 'Full'})</option><option value="full">Full</option><option value="less">Less (nothing slides or bounces)</option></select></label>
    <label class="field">Particle effects <select data-gfx="particles"><option value="auto">Preset</option><option value="off">Off</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="ultra">Ultra</option></select></label>
    <p class="gfx-note">Ray tracing is heavy: it traces reflections and soft shadows on screen every frame. Best on a strong computer; on phones, try Reflections with Resolution at 75%.</p>`;
  $('gfx-menu').innerHTML = gfxPanel('quality');
  $('gfx-pause').innerHTML = gfxPanel('quality2'); applyMotion();
  // Controls (0.41): mobile or PC, whatever the device says; switching reloads the page (the touch dials and
  // the layout are built at start)
  for (const el of document.querySelectorAll('[data-ctl]')) el.value = controlsPref();
  // Online connection (0.45): takes effect at once, also in a room
  for (const el of document.querySelectorAll('[data-netmode]')) el.value = netPref();
  // Music (0.89): its loudness (music.js); at once, remembered
  const music = new Music(sfx);
  let musicPref = 'medium';
  try { const v = localStorage.getItem('tt-music'); if (v in MUSIC_LEVELS) musicPref = v; } catch { /* storage blocked */ }
  const applyMusic = () => { music.setLevel(MUSIC_LEVELS[musicPref]); for (const el of document.querySelectorAll('[data-music]')) el.value = musicPref; };
  applyMusic();
  document.addEventListener('change', (e) => {
    if (!e.target.matches?.('[data-music]') || !(e.target.value in MUSIC_LEVELS)) return;
    musicPref = e.target.value;
    try { localStorage.setItem('tt-music', musicPref); } catch { /* storage blocked */ }
    applyMusic(); sfx.unlock();
  });
  game.music = music;
  // (0.89) Daily challenges (challenges.js) and tips for new players (tips.js)
  const daily = new Daily(wallet), tips = new Tips(game, $('tip'), input.isTouch);
  game.onStat = (name, n) => { daily.note(name, n); tips.note(name); };
  let chalT = 0;
  daily.onDone = (c, text) => {
    const el = $('chalpop');
    el.innerHTML = `<small>Daily challenge done · +${c.coins} coins</small>${text}`;
    el.style.top = ''; // (0.96) below the scoreboard, where they'd meet (a phone on its side)
    const b = el.getBoundingClientRect(), s = $('scores').getBoundingClientRect();
    if (s.height && b.left < s.right && b.right > s.left && b.top < s.bottom && b.bottom > s.top) el.style.top = `${Math.round(s.bottom + 6)}px`;
    el.classList.add('on'); clearTimeout(chalT); chalT = setTimeout(() => el.classList.remove('on'), 3800);
    sfx.play('coin', null, 1); sfx.streakN = 3; sfx.play('streak', null, 0.6);
    if (!pay.busy) levelPop(wallet.levelUps(), 4000); // (1.4; while a match is being paid its card shows them)
  };
  const renderDaily = () => {
    daily.refresh();
    const all = daily.list.every((c) => c.done);
    const html = `<h3>Daily challenges <small>${all ? `All done! New ones in ${daily.hoursLeft()} h` : `${daily.hoursLeft()} h left`}</small></h3>`
      + daily.list.map((c) => `<div class="ch${c.done ? ' done' : ''}"><span>${c.done ? '✓ ' : ''}${daily.text(c)}</span><em>${c.done ? 'Done' : `${fmt(c.have)} / ${fmt(c.goal)} · +${c.coins}`}</em><span class="bar"><i style="width:${Math.round((c.have / c.goal) * 100)}%"></i></span></div>`).join('');
    for (const id of ['daily', 'daily-float']) { const el = $(id); if (el) el.innerHTML = html; }
  };
  daily.onChange = renderDaily; game.renderDaily = renderDaily;
  renderDaily();
  let tipsPref = 'on';
  try { if (localStorage.getItem('tt-tips-on') === 'off') tipsPref = 'off'; } catch { /* storage blocked */ }
  const applyTips = () => { tips.on = tipsPref === 'on'; if (!tips.on) tips.hide(); for (const el of document.querySelectorAll('[data-tips]')) el.value = tipsPref; };
  applyTips();
  document.addEventListener('change', (e) => {
    if (!e.target.matches?.('[data-tips]')) return;
    tipsPref = e.target.value === 'off' ? 'off' : 'on';
    try { localStorage.setItem('tt-tips-on', tipsPref); } catch { /* storage blocked */ }
    applyTips();
  });
  // (browsers only let a page make sound after a tap or a key: the first one anywhere starts the menu's tune)
  for (const ev of ['pointerdown', 'keydown', 'touchstart', 'touchend', 'click']) addEventListener(ev, () => sfx.unlock(), { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && sfx.ctx) sfx.unlock(); }); // (1.4.4: back from another app or a call)
  // Look sensitivity (1.2): how far fingers and mouse turn the view, nothing else; at once, remembered
  const AIMS = { slow: 0.65, normal: 1, fast: 1.45, faster: 2 };
  let aimPref = 'normal';
  try { const v = localStorage.getItem('tt-aim'); if (Object.hasOwn(AIMS, v)) aimPref = v; } catch { /* storage blocked */ }
  const applyAim = () => { input.speed = AIMS[aimPref]; for (const el of document.querySelectorAll('[data-aim]')) el.value = aimPref; };
  applyAim();
  document.addEventListener('change', (e) => {
    if (!e.target.matches?.('[data-aim]') || !Object.hasOwn(AIMS, e.target.value)) return;
    aimPref = e.target.value;
    try { localStorage.setItem('tt-aim', aimPref); } catch { /* storage blocked */ }
    applyAim();
  });
  // Camera effects (0.86): how much the view shakes and kicks (camfx.js); at once, remembered
  const CAMFX = table({ full: 1, reduced: 0.4, off: 0 });
  let camPref = 'full';
  try { const v = localStorage.getItem('tt-camfx'); if (v in CAMFX) camPref = v; } catch { /* storage blocked */ }
  const applyCamPref = () => { game.camfx.level = CAMFX[camPref]; for (const el of document.querySelectorAll('[data-camfx]')) el.value = camPref; };
  applyCamPref();
  document.addEventListener('change', (e) => {
    if (!e.target.matches?.('[data-camfx]') || !(e.target.value in CAMFX)) return;
    camPref = e.target.value;
    try { localStorage.setItem('tt-camfx', camPref); } catch { /* storage blocked */ }
    applyCamPref();
  });
  document.addEventListener('change', (e) => {
    if (!e.target.matches?.('[data-netmode]')) return;
    setNetPref(e.target.value);
    for (const el of document.querySelectorAll('[data-netmode]')) el.value = netPref();
    if (game.net) game.hud.toast(game.net.low ? 'Low internet mode: fewer updates, less data' : 'Normal connection: every update');
  });
  document.addEventListener('change', (e) => {
    if (!e.target.matches?.('[data-ctl]')) return;
    const v = e.target.value;
    if (playing && !confirm('Switching controls restarts the game and leaves this match. Switch?')) { e.target.value = controlsPref(); return; }
    try { if (v === 'auto') localStorage.removeItem('tt-controls'); else localStorage.setItem('tt-controls', v); } catch { /* storage blocked */ }
    location.reload();
  });
  const syncGfx = () => {
    for (const el of document.querySelectorAll('[data-gfx]')) el.value = el.dataset.gfx === 'preset' ? qKey : gfx[el.dataset.gfx];
  };
  document.addEventListener('change', (e) => {
    const k = e.target.dataset?.gfx;
    if (!k) return;
    if (k === 'preset') applyQuality(e.target.value);
    else {
      gfx[k] = e.target.value;
      try { localStorage.setItem('tt-gfx', JSON.stringify(gfx)); } catch { /* storage blocked */ }
      applyQuality(qKey); // rebuilds passes, resolution and particle density
    }
    syncGfx();
  });
  applyQuality(qKey);
  syncGfx();
  const cinema = game.highlights.cinema = new Cinema(renderer); cinema.small = small; game.highlights.pics = (id) => { icons.get(id); return icons.pic(id); }; // (1.3.5: who throws what at whom, on the reel's cards)
  // (1.0; 1.1: smaller on phones and tablets)
  game.perf = { get scale() { return resScale; }, get fps() { return fpsEma; }, get tier() { return gov.tier; }, gov, pacer, lite, shadowKeeper, get composer() { return composer; } };

  addEventListener('resize', () => {
    applyScale();
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });

  game.newMatch(false); // bots fight behind the menu

  // Compile every shader up front (in parallel where the browser supports it) so the first
  // throw of each food doesn't stutter.
  // (0.94: one of each kind of thing that shows up later: the Warp Carrot, the Juice Ball, a steel tool, a glass
  // one and a glowing one hitched the game the first time; and done again for each new map and lite level: prepare)
  warm = new THREE.Group();
  for (const id of [...FOOD_IDS, 'peel', 'grape', 'melonchunk', 'tpcarrot', 'juiceball']) warm.add(makeFoodMesh(id));
  for (const id of ['knife', 'blender', 'gold-torch']) warm.add(makeUtensilMesh(id));
  await breath(0.88);
  prepare(true);
  warmUp = new WarmUp(game, (o, cam) => { if (cam) { renderer.compile(o, cam); return; } warm.add(o); o.updateMatrixWorld(true); prepare(false, o); }, icons, prepareMore);
  warmUp.map();
  let last = performance.now(), lastRaw = last, frameNo = 0, specOn = false, loadoutT = 0;
  // (0.53) Frame pacing: the GPU works behind the page, and a slow one falls further and further behind
  // (frames queue up: the picture lags, then the browser stalls for seconds). Each drawn frame gets a fence
  // (WebGL 2), and no new frame is drawn while two are still unfinished; the game itself keeps running. The
  // time between finished frames is what the governor goes by (where there are no fences: between frames).
  const gl = renderer.getContext(), fenced = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  const fences = [];
  let doneAt = 0, drawn = 0, skipped = 0;
  Object.defineProperties(game.perf, { drawn: { get: () => drawn }, skipped: { get: () => skipped } });
  const fenceAt = [];
  const gpuBusy = (now) => {
    // (a fence that never says it's done, after 2 s, counts as done: never stop drawing for good)
    while (fences.length && (gl.getSyncParameter(fences[0], gl.SYNC_STATUS) === gl.SIGNALED || now - fenceAt[0] > 2000)) {
      gl.deleteSync(fences.shift()); fenceAt.shift();
      if (doneAt && !cinema.on) gov.frame((now - doneAt) / 1000); // (1.4.4: not a reel's: its film effects lowered the match's picture)
      doneAt = now;
    }
    return fences.length >= 2;
  };
  // (1.1) The graphics taken away and given back: the match waits (offline), then all that was only on the graphics card is
  // made again. On a phone or tablet it's nearly always memory: lighter graphics from then on; elsewhere if it happens twice.
  let gone = false, times = 0, held = false;
  watchPicture(canvas, () => {
    icons.again(); gone = true; times++; fences.length = fenceAt.length = 0; doneAt = 0; building = null; ready = null; gov.hold = false;
    held = playing && !game.online && !game.paused && !game.highlights.playing; if (held) game.paused = true;
  }, () => {
    gone = false; if (held) { game.paused = !pause.hidden; held = false; }
    cinema.dispose(); shadowKeeper.drop(); shadowKeeper.whole = true; run('world', () => game.world.again());
    if (cinema.small || times > 1) {
      cinema.off = true;
      if (qKey !== 'low') { applyQuality(qKey === 'high' && !cinema.small ? 'medium' : 'low'); hud.toast('Lighter graphics, to keep the game steady (see Settings)'); return; }
      if (gov.on) gov.set(Math.min(TIERS.length - 1, gov.tier + 2), true);
    }
    tierShown = -1; applyTier(true); renderer.shadowMap.needsUpdate = true;
  });
  renderCarry(); setTimeout(() => { if (!playing && !found) renderCarry(); }, 2500); // (1.2)
  renderer.info.autoReset = false; // count draw calls across all passes for the perf readout
  renderer.setAnimationLoop((now) => {
    const due = pacer.due(now, drawn); gov.hz = pacer.hz; if (!due) return; // (0.98: even frames on fast screens: governor.js)
    if (!built()) { last = lastRaw = now; doneAt = 0; return; } // (0.99: a wait, not a slow frame: the governor doesn't count it)
    renderer.info.reset();
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); // rAF time can precede `last`
    last = now;
    input.frame(dt); // (1.2: what the fingers turned)
    try { game.update(dt); } catch (e) { oops('frame', e); game.highlights.fail(); } // (1.1)
    // (0.89) the music: the menu's tune, or the match's (as tense as the match is), quieter when paused,
    // watching a reel, out of the round, or on the winner screen
    run('music', () => music.update(dt, {
      tune: game.highlights.playing ? 'reel' : playing && game.state !== 'menu' && game.state !== 'lobby' && !game.sandbox.active ? 'match' : 'menu',
      intensity: game.musicIntensity(),
      cue: game.highlights.playing ? (b) => game.highlights.playing?.cue(b) : null, // (1.0: what the reel wants played at a beat)
      duck: game.paused ? 0.35 : game.highlights.playing ? 1 : !victory.hidden ? 0.55 : playing && game.player && !game.player.alive ? 0.7 : 1,
    }));
    run('tips', () => tips.update(dt, playing)); // (0.89)
    const spec = playing && game.spectator.active; // watching: free the mouse for the spectator bar, no touch controls
    if (spec !== specOn) {
      specOn = spec;
      if (spec) { input.exitLock(); touch.hidden = true; } else if (playing) touch.hidden = !input.isTouch;
    }
    if (!loadout.hidden && (loadoutT -= dt) <= 0) { loadoutT = 0.4; renderLoadout(); }
    if (game.world.shadowDirty && quality.shadows && !quality.dynamicShadows) { renderer.shadowMap.needsUpdate = true; game.world.shadowDirty = false; }
    // High: moving shadows refresh at 30 Hz instead of every frame (half the shadow cost).
    if (quality.dynamicShadows) renderer.shadowMap.needsUpdate = (frameNo++ & 1) === 0;
    run('warm', () => warmUp.step());
    const busy = gone || (fenced && gpuBusy(now));
    if (busy) skipped++;
    else {
      run('ready', () => ready?.()); // (0.98: the governor's next look, a little of it each frame: changeTier)
      // (1.0) a highlight reel looks like a film, where there's power for it: not on Low, nor the lower tiers, nor where it's slow
      cinema.on = !!game.highlights.playing && quality.name !== 'Low' && extrasOn && cinema.ok(now - lastRaw);
      if (cinema.on) cinema.draw(scene, camera, !!composer, !!quality.bloom, now / 1000); else { if (cinema.pic) cinema.dispose(); if (composer) composer.render(dt); else renderer.render(scene, camera); }
      game.camfx.drawLines(renderer); // (0.87) speed lines over the finished frame, while you're fast
      drawn++; if (dark) { dark = false; document.documentElement.classList.remove('dark'); } // (0.99)
      if (loading.on && !document.documentElement.classList.contains('busy')) loading.done(); // (1.3.1: the moment there's a picture)
      if (fenced) { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (f) { fences.push(f); fenceAt.push(now); gl.flush(); } } // (sent now, or it never finishes)
    }
    game.highlights.playing?.unpose(); // (0.38) online: the reel's pose was for this frame only; the match is back
    game.lastDrawCalls = renderer.info.render.calls;

    const raw = (now - lastRaw) / 1000; lastRaw = now; // (the real time between frames, for the governor)
    if (dt > 0) fpsEma += (1 / dt - fpsEma) * 0.05;
    if (!fenced && !document.hidden && !cinema.on) gov.frame(raw);
    if (document.hidden) doneAt = 0; // (back from the background: no huge gap)
    pacer.free = fences.length < 2 && performance.now() - now < 600 / pacer.hz; // (0.98: was there time to spare? see Pacer.due)
    // where it settled (unchanged for 20 s) is where the next game starts
    if (gov.on && gov.tier !== tierSaved && gov.clock - gov.lastMove > 20) { tierSaved = gov.tier; try { localStorage.setItem(tierKey(qKey), String(gov.tier)); } catch { /* storage blocked */ } }
  });
  window.__ttReady?.(); // (0.99: what was tapped while it loaded)
  setTimeout(() => loading.done(), 700); // (1.3.1: the menu works from here on. Where the first picture takes longer, it comes in behind it, as before)
}

// (0.99) The menu on screen first, then the game behind it (a page in the background draws nothing: then after a moment)
let begun = false;
const begin = () => { if (!begun) { begun = true; boot(); } };
requestAnimationFrame(() => setTimeout(begin, 0)); setTimeout(begin, 400);
