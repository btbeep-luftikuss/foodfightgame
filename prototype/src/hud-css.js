// The looks of the HUD's newer layers (0.96), in one style tag after the page's own: who hit you (the arcs, the
// glowing edge), the splat chips, the pointers. All new class names start with 'fx-'.
const bubbles = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cg fill='%23c9f1ff' fill-opacity='.28' stroke='%23e4f8ff' stroke-width='2'%3E%3Ccircle cx='24' cy='28' r='16'/%3E%3Ccircle cx='70' cy='18' r='9'/%3E%3Ccircle cx='98' cy='54' r='14'/%3E%3Ccircle cx='46' cy='74' r='11'/%3E%3Ccircle cx='16' cy='100' r='8'/%3E%3Ccircle cx='82' cy='98' r='16'/%3E%3Ccircle cx='58' cy='46' r='5'/%3E%3C/g%3E%3C/svg%3E")`;
const edge = (c) => `linear-gradient(to right, ${c}, transparent 15%), linear-gradient(to left, ${c}, transparent 15%), linear-gradient(to bottom, ${c}, transparent 15%), linear-gradient(to top, ${c}, transparent 15%)`;

const CSS = `
.floater { -webkit-text-stroke: 4px #22142a; paint-order: stroke fill; text-shadow: none; }
.floater.burn { color: #ff9a3c; font-size: 20px; }
.plate .tell { display: none; font-size: 30px; line-height: 0.9; font-weight: 900; color: #ffd447; -webkit-text-stroke: 5px #22142a; paint-order: stroke fill; }
.plate .tell.on { display: block; animation: tell-in 0.22s cubic-bezier(0.2, 1.8, 0.5, 1); } .plate .tell.lost { color: #fff4e2; font-size: 26px; }
@keyframes tell-in { from { transform: translateY(8px) scale(0.3); } }

/* name plates: a bar in the Titan's own colour, a dark outline, white for what it just lost */
.plate:not(.potplate) .mini { width: 56px; height: 7px; border-radius: 4px; background: rgba(34, 20, 42, 0.9); box-shadow: 0 0 0 1.5px #22142a; }
.plate .fx-was { background: #fff; transition: width 0.18s; }
/* (0.99) Gone Rotten: the Rotten's bars are mouldy: green with dark spots, thicker, a pale rim (told apart by more than their colour) */
.plate.fx-rot:not(.potplate) .mini { width: 62px; height: 10px; border-radius: 5px; background: rgba(28, 38, 12, 0.92); box-shadow: 0 0 0 1.5px #1c260c, 0 0 0 3.5px #c9ee7a; margin: 2px 0 3px; }
.plate.fx-rot .h, .fx-rot .bar.hp > #hpFill { background: radial-gradient(circle at 5px 30%, #3f5c14 0 1.7px, transparent 2.2px) 0 0 / 15px 100%, radial-gradient(circle at 11px 72%, #3f5c14 0 1.3px, transparent 1.8px) 0 0 / 15px 100%, linear-gradient(180deg, #c3ec5c, #86c934 55%, #5f9a20); }
.plate.fx-rot .name { color: #d9f59a; }
.fx-rot .heart { filter: hue-rotate(82deg) brightness(1.15); }

/* the edge of the screen: a hit, soap, fire (its strength is set as it fades), and when you're low */
.fx-edge, .fx-low { position: absolute; inset: 0; opacity: 0; pointer-events: none; }
.fx-edge { background: ${edge('rgba(232, 44, 30, 0.8)')}; will-change: opacity; }
.fx-edge.soap { background: ${edge('rgba(150, 220, 255, 0.85)')}; }
.fx-edge.fire { background: ${edge('rgba(255, 128, 16, 0.85)')}; }
.fx-edge i { display: none; }
.fx-edge.soap i { display: block; position: absolute; inset: 0; background: ${bubbles} 0 0 / 120px; -webkit-mask: ${edge('#000')}; mask: ${edge('#000')}; }
.fx-low.on { background: ${edge('rgba(214, 24, 24, 0.75)')}; opacity: 0.45; animation: fx-breathe 1.8s ease-in-out infinite; }

/* Gone Rotten: mould at the edge of the screen; the cards to pick what to come back as */
.fx-mould { position: absolute; inset: 0; opacity: 0; pointer-events: none; transition: opacity 0.25s linear; background: radial-gradient(farthest-side at 0 0, rgba(74, 104, 22, 0.95), rgba(110, 150, 36, 0.55) 55%, transparent) 0 0 / 56% 46% no-repeat, radial-gradient(farthest-side at 100% 0, rgba(74, 104, 22, 0.95), rgba(110, 150, 36, 0.55) 55%, transparent) 100% 0 / 60% 40% no-repeat, radial-gradient(farthest-side at 0 100%, rgba(74, 104, 22, 0.95), rgba(110, 150, 36, 0.55) 55%, transparent) 0 100% / 62% 42% no-repeat, radial-gradient(farthest-side at 100% 100%, rgba(74, 104, 22, 0.95), rgba(110, 150, 36, 0.55) 55%, transparent) 100% 100% / 54% 48% no-repeat; }
.fx-kinds { position: fixed; z-index: 60; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; width: max-content; max-width: calc(100vw - 20px); font-family: inherit; }
.fx-kinds[hidden] { display: none; }
.fx-kinds p { flex: 0 0 100%; margin: 0; text-align: center; font-family: var(--display); font-size: 24px; color: #d9f59a; -webkit-text-stroke: 5px #22142a; paint-order: stroke fill; }
.fx-kinds small { flex: 0 0 100%; text-align: center; font-size: 13px; font-weight: 700; color: #fff4e2; text-shadow: 0 1px 3px #22142a, 0 0 6px #22142a; }
.fx-kinds small[hidden] { display: none; }
.fx-kinds button { position: relative; width: 148px; box-sizing: border-box; padding: 12px 10px; display: grid; justify-items: center; gap: 4px; border: 3px solid #6d8f2a; border-radius: 16px; background: rgba(34, 20, 42, 0.94); color: #fff4e2; font-weight: 700; font-size: 13px; line-height: 1.25; font-family: inherit; cursor: pointer; }
.fx-kinds button.on { border-color: #ffd447; background: #4a5e1c; transform: translateY(-4px); }
.fx-kinds i { font-style: normal; font-size: 34px; line-height: 1; } .fx-kinds b { font-family: var(--display); font-weight: 400; font-size: 21px; line-height: 1.1; } .fx-kinds span { color: #dcd0dc; text-align: center; }
.fx-kinds kbd { position: absolute; left: 8px; top: 8px; min-width: 20px; padding: 1px 4px; border-radius: 6px; background: #fff4e2; color: #22142a; font-weight: 800; font-size: 13px; line-height: 1.3; font-family: inherit; text-align: center; }
.touchui .fx-kinds kbd { display: none; }
@media (max-width: 560px), (max-height: 500px) { .fx-kinds { gap: 7px; top: 51%; } .fx-kinds p { font-size: 18px; } .fx-kinds button { width: min(112px, 30vw); padding: 7px 6px; font-size: 11px; border-radius: 13px; } .fx-kinds i { font-size: 24px; } .fx-kinds b { font-size: 16px; } }
@keyframes fx-breathe { 0%, 100% { opacity: 0.3; } 50% { opacity: 0.62; } }
.fx-overlay.burning { animation-duration: 0.9s; }

/* your own health bar */
.bar.hp > .fx-lost { background: #ffe9c9; transition: transform 0.22s ease-out; }
.fx-eat { font-size: 12px; font-weight: 800; padding: 3px 10px; border-radius: 999px; background: #d8281c; color: #fff; }

/* who hit you: a thick wedge in the food's colour, turned toward them */
.fx-arcs, .fx-marks { position: absolute; left: 50%; top: 50%; width: 0; height: 0; }
.fx-arc { position: absolute; left: 0; top: 0; width: 0; height: 0; will-change: transform, opacity; }
.fx-arc svg { position: absolute; left: -80px; top: calc(-24px - var(--r)); width: 160px; height: 48px; overflow: visible; }
.fx-arc path { stroke: #22142a; stroke-width: 4px; stroke-linejoin: round; paint-order: stroke fill; }
.fx-arc span { position: absolute; left: -16px; top: calc(-16px - var(--r)); width: 32px; height: 32px; box-sizing: border-box; border-radius: 50%; background: #fff8ec; border: 3px solid var(--c); box-shadow: 0 0 0 2px #22142a; display: grid; place-items: center; }
.fx-arc img { width: 30px; height: 30px; margin: -2px; object-fit: contain; }
#radar .noise i, #radar .noise span { transition: scale 0.15s; }
#radar.fx-dim { opacity: 0.5; transform: scale(0.75); }

/* a splat of yours: one block under the crosshair (a title, up to 3 chips, the health it gave) */
.fx-call { position: absolute; left: 50%; top: calc(50% + 90px); width: 0; display: grid; justify-items: center; justify-content: center; gap: 4px; }
.fx-title { position: absolute; bottom: calc(100% + 4px); left: 50%; transform: translateX(-50%); white-space: nowrap; font-family: var(--display); font-size: 46px; line-height: 1; color: var(--c, #ffd447); -webkit-text-stroke: 6px #22142a; paint-order: stroke fill; opacity: 0; transition: opacity 0.15s; }
.fx-title.name { font-size: 32px; }
.fx-title.on { opacity: 1; animation: fx-pop 0.16s cubic-bezier(0.2, 1.7, 0.5, 1); }
.fx-chip { max-width: calc(100vw - 24px); box-sizing: border-box; display: flex; align-items: center; gap: 8px; white-space: nowrap; font-size: 16px; font-weight: 800; padding: 3px 14px 3px 5px; border-radius: 999px; background: rgba(34, 20, 42, 0.92); box-shadow: 0 0 0 2px #ffd447; opacity: 1; transition: opacity 0.18s; animation: fx-pop 0.16s cubic-bezier(0.2, 1.7, 0.5, 1); }
.fx-chip.help { box-shadow: 0 0 0 2px #8fd8f0; padding-left: 14px; }
.fx-chip.out { opacity: 0; }
.fx-chip img { width: 28px; height: 28px; object-fit: contain; scale: 1.45; }
.fx-chip b { text-transform: uppercase; } .fx-chip i { font-style: normal; }
.fx-chip .who { overflow: hidden; text-overflow: ellipsis; } .fx-chip > :not(.who) { flex: none; }
.fx-chip em { font-style: normal; color: #d9c9d6; }
.fx-chip u { text-decoration: none; color: #ffd447; display: inline-flex; align-items: center; gap: 4px; }
.fx-chip u::before { content: ""; width: 12px; height: 12px; border-radius: 50%; background: radial-gradient(circle at 38% 34%, #fff0a8, #ffc62e 45%, #d18a00); }
.fx-yum { font-family: var(--display); font-size: 20px; line-height: 1.1; color: #5dff8a; -webkit-text-stroke: 4px #22142a; paint-order: stroke fill; white-space: nowrap; opacity: 0; }
@keyframes fx-pop { from { scale: 0.4; } }

/* pointers: the soap's safe side, the Golden Lunchbox, food homing in on you */
.fx-mark { position: absolute; left: 0; top: 0; width: 0; height: 0; will-change: transform; color: #fff4e2; font-size: 13px; font-weight: 800; }
.fx-mark .disc { position: absolute; left: -17px; top: -17px; width: 34px; height: 34px; box-sizing: border-box; border-radius: 50%; background: #fff8ec; border: 3px solid var(--c); box-shadow: 0 0 0 2px #22142a; display: grid; place-items: center; }
.fx-mark .disc img { width: 30px; height: 30px; margin: -2px; object-fit: contain; }
.fx-mark .tip-out { position: absolute; left: 0; top: 0; width: 0; height: 0; }
.fx-mark .tip-out::before, .fx-mark .tip-out::after { content: ""; position: absolute; left: -14px; top: -39px; width: 28px; height: 20px; background: #22142a; clip-path: polygon(50% 0, 100% 100%, 50% 80%, 0 100%); }
.fx-mark .tip-out::after { left: -9px; top: -35px; width: 18px; height: 13px; background: var(--c); }
.fx-mark span.txt { position: absolute; left: -90px; top: 19px; width: 180px; text-align: center; line-height: 1.15; text-shadow: 0 1px 2px #22142a, 0 0 4px #22142a, 0 0 4px #22142a; }
.fx-mark span.txt i { display: block; font-style: normal; font-size: 11px; color: var(--c); }
.fx-mark.pulse .disc { animation: fx-pulse 0.9s ease-in-out infinite alternate; }
@keyframes fx-pulse { to { transform: scale(1.16); } }
.fx-mark.soap .disc { background: radial-gradient(circle at 34% 30%, #fff 0 9%, rgba(214, 245, 255, 0.95) 12%, #7fd0f2 58%, #2f8fc0); border-color: #e6f9ff; }
.fx-mark.soap .disc::after { content: ""; position: absolute; right: -9px; bottom: -5px; width: 10px; height: 10px; border-radius: 50%; border: 2px solid #c9f1ff; background: rgba(143, 216, 240, 0.6); }
.fx-mark.soap .tip-out::before { left: -18px; top: -44px; width: 36px; height: 26px; } .fx-mark.soap .tip-out::after { left: -13px; top: -39px; width: 26px; height: 18px; }
.fx-mark.soap span.txt { font-size: 15px; color: #dff6ff; }
.fx-mark.danger .disc { background: #ffd9cf; }

/* one thing at a time: the big banner sits higher, clear of the crosshair and the arcs; the toast over it (measured in
   hud.js _place: so where they are never slides) */
.banner, .toast { transition-property: opacity, transform; } .toast.fx-cut { transition: none; }
.banner { top: max(calc(92px + env(safe-area-inset-top, 0px)), 13%, var(--fx-team, 0px)); }
.chalpop { left: auto; right: calc(14px + env(safe-area-inset-right, 0px)); top: calc(134px + env(safe-area-inset-top, 0px)); transform: translate(0, -10px); max-width: 260px; } .chalpop.on { transform: none; }

@media (max-width: 560px) {
  .pill.fx-getin .seg:last-child { display: none; }
  #hud.fx-teams #feed li:nth-child(n+2) { display: none; } /* (the teams' bar is there) */
  .toast, .touchui .toast { top: max(calc(96px + env(safe-area-inset-top, 0px)), var(--fx-team, 0px)); }
  .banner { top: max(calc(126px + env(safe-area-inset-top, 0px)), calc(var(--fx-team, 0px) + 30px)); gap: 3px; } .banner strong { font-size: 30px; } .banner span { font-size: 14px; border-radius: 14px; }
  .fx-title { font-size: 34px; } .fx-title.name { font-size: 27px; }
}
@media (max-height: 500px) {
  .banner { top: max(calc(58px + env(safe-area-inset-top, 0px)), var(--fx-team, 0px)); gap: 2px; }
  .banner strong { font-size: clamp(20px, 4.1vw, 34px); text-shadow: 2px 3px 0 var(--tomato), 0 0 18px rgba(34, 20, 42, 0.7); }
  .banner span { font-size: 12px; padding: 2px 10px; max-width: calc(100vw - 370px); border-radius: 12px; }
  .toast { top: max(calc(56px + env(safe-area-inset-top, 0px)), var(--fx-team, 0px)); }
  .pots { top: calc(50px + env(safe-area-inset-top, 0px)); }
  .fx-title { font-size: 30px; -webkit-text-stroke-width: 5px; } .fx-title.name { font-size: 24px; }
}
.touchui .fx-call { top: calc(50% + 70px); gap: 3px; }
.touchui .fx-chip { font-size: 13px; gap: 6px; padding: 2px 11px 2px 4px; } .touchui .fx-chip img { width: 22px; height: 22px; }
.touchui .fx-chip.help { padding-left: 11px; }
.touchui .fx-yum { font-size: 16px; }
@media (max-height: 500px) { .touchui .fx-chip { max-width: max(220px, calc(100vw - 604px)); font-size: 12px; gap: 5px; } .touchui .fx-chip .who i { display: none; } } /* (clear of the Dash button; the name before the word 'Splatted') */

/* (1.3.4) a phone's teams: one row of coloured plates along the top edge; the rest of the top moves down a little */
.touchui .pots { top: calc(3px + env(safe-area-inset-top, 0px)); }
.pots .plates { flex-wrap: nowrap; gap: 4px; padding: 0; max-width: none; background: none; border-radius: 0; }
.pots .plates li { position: relative; justify-content: center; box-sizing: border-box; width: 34px; height: 15px; overflow: hidden; border-radius: 5px; background: color-mix(in srgb, var(--c) 28%, #22142a); box-shadow: 0 0 0 1.5px var(--ink); }
.pots .plates li > i { position: absolute; inset: 0; width: auto; height: auto; border-radius: 0; box-shadow: none; background: var(--c); transform-origin: 0 50%; transition: transform 0.25s; }
.pots .plates li b { position: relative; font-size: 12px; line-height: 15px; color: #fff; text-decoration: none; -webkit-text-stroke: 3px #22142a; paint-order: stroke fill; }
.pots .plates li.me { width: 42px; box-shadow: 0 0 0 2px #fff; } .pots .plates li.out b { text-decoration: none; }
.touchui #hud.fx-teams .vitals, .touchui #hud.fx-teams .pill { top: calc(23px + env(safe-area-inset-top, 0px)); }
.touchui #hud.fx-teams.longpill .vitals { top: calc(62px + env(safe-area-inset-top, 0px)); }
.touchui #hud.fx-teams .feed { top: calc(62px + env(safe-area-inset-top, 0px)); }

/* (1.3.4) phones: nothing on top of anything else (checked at 360 to 844 wide, in every mode) */
#nameplates, #floaters { position: absolute; inset: 0; z-index: -1; } /* (names and numbers behind your own bars) */
.touchui .scores, .touchui .feed { transition: opacity 0.15s; }
.touchui .vitals { grid-template-columns: minmax(0, 1fr); } .touchui .scores { width: max-content; } .touchui .statuses { width: min(150px, 38vw); } /* (a wide scoreboard stretched your health bar under the pill) */
.fx-eat { white-space: nowrap; }
.touchui .tip { left: 10px; right: calc(152px + env(safe-area-inset-right, 0px)); bottom: calc(206px + env(safe-area-inset-bottom, 0px)); width: fit-content; max-width: none; margin-inline: 0 auto; padding: 7px 11px; transform: translateY(8px); } .touchui .tip.on { transform: none; }
.touchui #hud.mapdown .mm { top: calc(50px + env(safe-area-inset-top, 0px)); } .touchui #hud.mapdown.fx-teams .mm { top: calc(60px + env(safe-area-inset-top, 0px)); }
@media (max-width: 560px) {
  .touchui #hud.spectating .feed { max-width: calc(100vw - min(150px, 40vw) - 36px); }
  .touchui #hud.fx-ban .scores, .touchui #hud.fx-ban .scorebtn { opacity: 0; }
  .touchui #hud.fx-ban .feed li:nth-child(n+3), .touchui #hud.longpill.fx-ban .feed li:nth-child(n+2) { display: none; }
  .touchui #hud.longpill .banner { top: calc(150px + env(safe-area-inset-top, 0px)); }
  .touchui #hud.spectating .banner { top: calc(184px + env(safe-area-inset-top, 0px)); }
  .touchui #hud:not(.spectating) .feed { max-width: calc(100vw - min(150px, 38vw) - 34px); } .touchui .feed li { text-align: right; }
  .touchui .tbtn.ladle { right: calc(23px + var(--sr)); bottom: calc(309px + var(--sb)); }
}
@media (max-height: 500px) {
  .touchui .feed li:nth-child(n+3) { display: none; }
  .touchui #hud.fx-teams .feed { top: calc(54px + env(safe-area-inset-top, 0px)); }
  .touchui .tip { left: calc(138px + env(safe-area-inset-left, 0px)); right: calc(310px + env(safe-area-inset-right, 0px)); bottom: calc(12px + env(safe-area-inset-bottom, 0px)); margin-inline: auto; }
  .touchui .tbtn.ladle { right: calc(188px + var(--sr)); bottom: calc(206px + var(--sb)); }
}
@media (max-height: 500px) and (max-width: 760px) { .touchui #hud.fx-ban .feed { opacity: 0; } }
@media (max-width: 560px), (max-height: 500px) { body:has(.fx-kinds:not([hidden])) .spec-card { visibility: hidden; } }

.touchui .chalpop { left: calc(14px + env(safe-area-inset-left, 0px)); right: auto; top: calc(76px + env(safe-area-inset-top, 0px)); max-width: 210px; font-size: 12px; padding: 5px 10px; }
@media (max-height: 500px) { #hud.spectating .chalpop { left: auto; right: calc(14px + env(safe-area-inset-right, 0px)); top: calc(130px + env(safe-area-inset-top, 0px)) !important; } } /* (under the feed: the map and the watching card are on the left) */
@media (max-width: 560px) { .touchui .chalpop { top: max(calc(192px + env(safe-area-inset-top, 0px)), calc(var(--fx-team, 0px) + 118px)); } } /* (below the banner) */

@media (min-width: 721px) and (max-width: 1180px) and (min-height: 501px) { .banner strong { font-size: 5.6vw; } #hud.spectating .banner strong { font-size: clamp(26px, 3.6vw, 42px); } html:not(.touchui) #hud.spectating .pots ul { gap: 3px 8px; max-width: max(240px, calc(100vw - 544px)); } } /* (1.3.4: a small PC window: beside the map, not over it) */
/* (1.6) Save the Cake: its ten slices, the party meter and the mouse's health, under the pill (phones: along the top edge) */
.cakebar { position: absolute; left: 50%; top: calc(56px + env(safe-area-inset-top, 0px)); transform: translateX(-50%); display: grid; justify-items: center; gap: 5px; pointer-events: none; }
.cakebar[hidden], .cb-boss[hidden] { display: none; }
.cb-row { display: flex; gap: 3px; padding: 3px 7px; border-radius: 12px; background: rgba(34, 20, 42, 0.72); }
.cb-row s { width: 24px; height: 22px; border-radius: 7px; background: var(--slice) center / 21px 21px no-repeat; text-decoration: none; }
.cb-row s.l { background-color: rgba(70, 214, 120, 0.6); box-shadow: 0 0 0 2px #8dffb0; }
.cb-row s.c { background-color: rgba(255, 48, 74, 0.75); box-shadow: 0 0 0 2px #ff8a96; animation: fx-cb 0.32s ease-in-out infinite alternate; }
.cb-row s.x { filter: grayscale(1) brightness(0.45); opacity: 0.5; }
@keyframes fx-cb { to { transform: translateY(-3px) rotate(7deg); } }
.cb-party { position: relative; width: 190px; height: 9px; border-radius: 6px; background: rgba(34, 20, 42, 0.88); box-shadow: 0 0 0 1.5px #22142a; }
.cb-party u { display: block; height: 100%; border-radius: 6px; transform-origin: 0 50%; background: linear-gradient(90deg, #ff5fa8, #ffb03a 25%, #ffe04a 45%, #6fdc7f 65%, #4fc3ff 82%, #b77cff); text-decoration: none; }
.cb-party::after { content: 'Party'; position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); font-weight: 800; font-size: 10px; line-height: 1; font-family: inherit; color: #fff; -webkit-text-stroke: 3px #22142a; paint-order: stroke fill; letter-spacing: 0.06em; white-space: nowrap; }
.cb-party.on { box-shadow: 0 0 0 2px #fff, 0 0 14px 3px #ff9be0; } .cb-party.on::after { content: 'PARTY TIME!'; }
.cb-boss { display: grid; justify-items: center; gap: 2px; }
.cb-boss b { font-family: var(--display); font-weight: 400; font-size: 21px; line-height: 1; color: #fff4e2; -webkit-text-stroke: 4px #22142a; paint-order: stroke fill; }
.cb-boss i { display: block; width: min(420px, 52vw); height: 15px; border-radius: 8px; background: rgba(34, 20, 42, 0.9); box-shadow: 0 0 0 2px #22142a, 0 0 0 3.5px #ffd98c; overflow: hidden; }
.cb-boss u { display: block; height: 100%; transform-origin: 0 50%; background: linear-gradient(180deg, #ffe06a, #ffb62e 55%, #ef8a1c); text-decoration: none; } .cb-boss.low u { background: linear-gradient(180deg, #ff9a7a, #f0452e 55%, #c22a1c); }
#hud.fx-cake .banner { top: max(calc(118px + env(safe-area-inset-top, 0px)), 15%); } #hud.fx-cake.fx-boss .banner { top: max(calc(162px + env(safe-area-inset-top, 0px)), 19%); }
#hud.fx-cake .toast { top: calc(112px + env(safe-area-inset-top, 0px)); } #hud.fx-cake.fx-boss .toast { top: calc(156px + env(safe-area-inset-top, 0px)); }
@media (max-width: 560px), (max-height: 500px) {
  .cakebar, .touchui .cakebar { top: calc(3px + env(safe-area-inset-top, 0px)); gap: 3px; }
  .cb-row { padding: 1px 4px; gap: 2px; border-radius: 7px; } .cb-row s { width: 15px; height: 14px; border-radius: 4px; background-size: 13px 13px; } .cb-row s.l, .cb-row s.c { box-shadow: 0 0 0 1.5px #8dffb0; } .cb-row s.c { box-shadow: 0 0 0 1.5px #ff8a96; }
  .cb-party { width: 150px; height: 5px; } .cb-party::after, .cb-party.on::after { content: none; }
  .cb-boss b { display: none; } .cb-boss i { width: min(240px, 58vw); height: 8px; box-shadow: 0 0 0 1.5px #22142a, 0 0 0 2.5px #ffd98c; }
  #hud.fx-cake .vitals, #hud.fx-cake .pill { top: calc(31px + env(safe-area-inset-top, 0px)); } #hud.fx-cake .feed { top: calc(70px + env(safe-area-inset-top, 0px)); }
  #hud.fx-cake.fx-boss .vitals, #hud.fx-cake.fx-boss .pill { top: calc(44px + env(safe-area-inset-top, 0px)); } #hud.fx-cake.fx-boss .feed { top: calc(82px + env(safe-area-inset-top, 0px)); }
  #hud.fx-cake .feed li:nth-child(n+2) { display: none; }
}
@media (max-width: 560px) { #hud.fx-cake .banner, #hud.fx-cake.fx-boss .banner { top: calc(150px + env(safe-area-inset-top, 0px)); } #hud.fx-cake .toast, #hud.fx-cake.fx-boss .toast { top: calc(122px + env(safe-area-inset-top, 0px)); } }
@media (max-height: 500px) { #hud.fx-cake .banner { top: calc(74px + env(safe-area-inset-top, 0px)); } #hud.fx-cake.fx-boss .banner { top: calc(88px + env(safe-area-inset-top, 0px)); } #hud.fx-cake .toast, #hud.fx-cake.fx-boss .toast { top: calc(84px + env(safe-area-inset-top, 0px)); } }

/* (1.7) Last Crumb: everyone and the crumbs they have, where the cake's slices are in that mode */
.crumbbar { position: absolute; left: 50%; top: calc(56px + env(safe-area-inset-top, 0px)); transform: translateX(-50%); display: flex; gap: 6px; pointer-events: none; }
.crumbbar[hidden] { display: none; }
.crumbbar span { display: grid; justify-items: center; gap: 3px; min-width: 74px; max-width: 120px; padding: 4px 9px 5px; border-radius: 11px; background: rgba(34, 20, 42, 0.76); box-shadow: inset 0 -3px 0 var(--c); }
.crumbbar span.me { background: rgba(70, 42, 84, 0.92); } .crumbbar span.out { opacity: 0.45; }
.crumbbar b { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 800; font-size: 13px; line-height: 1.1; color: #fff4e2; }
.crumbbar i { display: flex; gap: 4px; }
.crumbbar u { text-decoration: none; font: 800 15px/1 var(--body, inherit); color: #ffe0a3; } .crumbbar u small { font-size: 11px; opacity: 0.7; }
.crumbmap { position: absolute; inset: 0; z-index: 30; display: grid; place-content: center; justify-items: center; gap: 6px; padding: 24px; text-align: center; background: #2a1833; color: #fff4e2; transition: transform 0.42s cubic-bezier(0.6, 0, 0.8, 0.3); }
body.mapcard #touch { visibility: hidden; } .crumbmap.up { transform: translateY(-102%); } .calm .crumbmap { transition: opacity 0.3s; } .calm .crumbmap.up { transform: none; opacity: 0; }
.crumbmap small { font-weight: 800; font-size: 14px; letter-spacing: 0.04em; color: #ffd447; } .crumbmap b { font-family: var(--display); font-weight: 400; font-size: clamp(34px, 9vw, 74px); line-height: 1; } .crumbmap span { font-weight: 700; font-size: clamp(14px, 3.4vw, 19px); max-width: 32em; color: #e6cfe6; }
.crumbbar s { width: 12px; height: 12px; border-radius: 50%; background: rgba(255, 255, 255, 0.16); } .crumbbar s.on { background: radial-gradient(circle at 35% 30%, #ffe9a8, #e9a13b 60%, #b46a1c); box-shadow: 0 0 0 1.5px #22142a; }
@media (max-width: 560px), (max-height: 500px) {
  .crumbbar, .touchui .crumbbar { top: calc(3px + env(safe-area-inset-top, 0px)); gap: 4px; }
  .crumbbar span { min-width: 0; padding: 4px 6px 6px; border-radius: 8px; } .crumbbar b { display: none; } .crumbbar s { width: 9px; height: 9px; } .crumbbar i { gap: 3px; }
  .crumbbar span.me { box-shadow: inset 0 -3px 0 var(--c), 0 0 0 1.5px #fff; }
}

/* the upgrade cards (r0 to r3: common, rare, epic, super) */
.fx-perks { position: fixed; z-index: 60; left: 50%; top: 52%; transform: translate(-50%, -50%); display: grid; justify-items: center; gap: 12px; width: max-content; max-width: calc(100vw - 12px); font-family: inherit; }
.fx-perks[hidden], .fx-perks .shuf[hidden] { display: none; }
.fx-perks p { margin: 0; font-family: var(--display); font-size: 32px; line-height: 1; color: #ffd447; -webkit-text-stroke: 6px #22142a; paint-order: stroke fill; }
.fx-perks .row { display: flex; gap: 12px; align-items: stretch; }
.fx-perks .row button { position: relative; width: 178px; box-sizing: border-box; padding: 0 11px 12px; display: flex; flex-direction: column; align-items: center; gap: 6px; border: 4px solid var(--c); border-radius: 20px; background: linear-gradient(180deg, #6a6080, #38294a 70%); box-shadow: 0 6px 0 #22142a; color: #fff4e2; font-weight: 700; font-size: 14px; line-height: 1.25; font-family: inherit; cursor: pointer; text-align: center; overflow: hidden; animation: fx-deal 0.34s cubic-bezier(0.2, 1.5, 0.4, 1) backwards; animation-delay: calc(var(--i) * 80ms); transition: transform 0.14s, opacity 0.2s; }
.fx-perks .row .r1 { background: linear-gradient(180deg, #3a70b4, #26305e 70%); } .fx-perks .row .r2 { background: linear-gradient(180deg, #9050c4, #431f66 70%); } .fx-perks .row .r3 { background: linear-gradient(180deg, #d98a1a, #7a2f52 75%); box-shadow: 0 6px 0 #22142a, 0 0 26px 4px rgba(255, 207, 58, 0.55); }
@keyframes fx-deal { from { transform: translateY(60px) rotate(-8deg) scale(0.6); opacity: 0; } }
.fx-perks .row :is(.r2, .r3)::after { content: ''; position: absolute; left: -60%; top: -20%; width: 40%; height: 140%; transform: rotate(18deg); background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.34), transparent); animation: fx-gleam 2.4s ease-in-out calc(0.4s + var(--i) * 0.15s) infinite; pointer-events: none; }
@keyframes fx-gleam { 0% { left: -60%; } 45%, 100% { left: 130%; } }
html.calm .fx-perks .row button::after { content: none; }
.fx-perks .row button:is(:hover, :focus-visible) { transform: translateY(-6px); border-color: #fff; outline: none; }
.fx-perks em { align-self: stretch; margin: 0 -11px 4px; padding: 3px 4px 4px; background: var(--c); color: #22142a; font-weight: 800; font-size: 12px; line-height: 1.2; font-family: inherit; font-style: normal; letter-spacing: 0.05em; white-space: nowrap; }
.fx-perks .row img { width: 74px; height: 74px; filter: drop-shadow(0 3px 0 rgba(34, 20, 42, 0.5)); } .fx-perks b { font-family: var(--display); font-weight: 400; font-size: 23px; line-height: 1.02; color: #fff; } .fx-perks .row span { color: #fbeefa; }
.fx-perks .row kbd { position: absolute; left: 8px; top: 30px; }
.fx-perks kbd { min-width: 22px; box-sizing: border-box; padding: 2px 5px; border-radius: 7px; background: #fff4e2; color: #22142a; font-weight: 800; font-size: 14px; line-height: 1.3; font-family: inherit; text-align: center; } .touchui .fx-perks kbd { display: none; }
.fx-perks .lv { margin-top: auto; padding-top: 3px; display: flex; gap: 4px; font-weight: 800; font-size: 13px; line-height: 1; font-family: inherit; font-style: normal; color: var(--c); }
.fx-perks .lv s { width: 11px; height: 11px; border-radius: 50%; background: rgba(20, 10, 28, 0.6); box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.28); text-decoration: none; } .fx-perks .lv s.on { background: var(--c); box-shadow: none; }
.fx-perks .row u { margin-top: auto; padding-top: 3px; font-weight: 800; font-size: 12px; line-height: 1.2; font-family: inherit; color: #ffe9a0; text-decoration: none; }
.fx-perks .foot { display: flex; align-items: center; justify-content: center; gap: 12px; min-height: 38px; }
.fx-perks .shuf { display: flex; align-items: center; gap: 7px; padding: 7px 13px; border: 3px solid #22142a; border-radius: 13px; background: #ffd447; color: #22142a; font-weight: 800; font-size: 16px; line-height: 1.1; font-family: inherit; cursor: pointer; } .fx-perks .shuf:is(:hover, :focus-visible) { background: #ffe58a; outline: none; } .fx-perks .shuf:disabled { opacity: 0.45; cursor: default; }
.fx-perks .shuf i { min-width: 20px; padding: 2px 4px; border-radius: 9px; background: #22142a; color: #ffd447; font-style: normal; font-size: 14px; text-align: center; }
.fx-perks small { font-size: 14px; font-weight: 700; color: #fff4e2; text-shadow: 0 1px 3px #22142a, 0 0 6px #22142a; } .fx-perks small:empty { display: none; }
.fx-perks .own { display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; max-width: 580px; } .fx-perks .own:empty, .fx-perks.done .own { display: none; }
.fx-perks .own span { position: relative; width: 31px; height: 31px; border-radius: 9px; background: rgba(34, 20, 42, 0.78); box-shadow: inset 0 0 0 2px var(--c); } .fx-perks .own img { width: 25px; height: 25px; margin: 3px; }
.fx-perks .own i { position: absolute; right: -4px; bottom: -4px; min-width: 14px; padding: 1px 2px; border-radius: 7px; background: var(--c); color: #22142a; font-weight: 800; font-size: 11px; line-height: 1.1; font-family: inherit; font-style: normal; text-align: center; }
.fx-perks.done .row button { opacity: 0.16; } .fx-perks.done .row button.on { opacity: 1; transform: translateY(-8px) scale(1.08); border-color: #fff; box-shadow: 0 0 0 4px var(--c), 0 8px 26px var(--c); }
@media (max-width: 600px), (max-height: 540px) {
  .fx-perks { gap: 7px; } .fx-perks p { font-size: 22px; -webkit-text-stroke-width: 5px; } .fx-perks .row { gap: 6px; }
  .fx-perks .row button { width: min(148px, 30.4vw); padding: 0 5px 8px; gap: 3px; border-width: 3px; border-radius: 15px; font-size: 12px; line-height: 1.18; } .fx-perks em { margin: 0 -5px 2px; padding: 2px 2px 3px; font-size: 10.5px; letter-spacing: 0.02em; } .fx-perks .row kbd { left: 5px; top: 22px; }
  .fx-perks .row img { width: 46px; height: 46px; } .fx-perks b { font-size: 17px; } .fx-perks .lv { gap: 3px; } .fx-perks .lv s { width: 8px; height: 8px; } .fx-perks .row u { font-size: 10.5px; }
  .fx-perks .foot { min-height: 34px; gap: 9px; } .fx-perks .shuf { padding: 6px 11px; font-size: 14px; } .fx-perks small { font-size: 12px; }
  .fx-perks .own { gap: 4px; max-width: 340px; } .fx-perks .own span { width: 24px; height: 24px; border-radius: 7px; } .fx-perks .own img { width: 20px; height: 20px; margin: 2px; }
}
html.picking :is(#banner, #tip, #toast, #spec-card) { visibility: hidden; }
@media (max-height: 360px) and (max-width: 700px) { html.picking #spec-names { visibility: hidden; } }
@media (max-height: 540px) { .fx-perks .own { display: none; } }

#hud.spectating .fx-arcs, #hud.spectating .fx-marks, #hud.spectating .fx-call, #hud.spectating .fx-mould, #hud.spectating .fx-edge, #hud.spectating .fx-low, #hud.spectating .fx-eat { display: none !important; }
`;

export function hudCss() {
  if (document.getElementById('fx-css')) return;
  const el = document.createElement('style');
  el.id = 'fx-css'; el.textContent = CSS;
  document.head.append(el);
}
