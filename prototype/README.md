# Tiny Titans Food Fight: browser prototype

This is the Phase 0 "Food Feel" prototype from the [Game Design Document](../docs/GDD.md) (§18.3, §18.5). It exists to test one question: **is throwing food at each other fun?**

You play one Tiny Titan against 11 bots across the whole Grand Kitchen. You drop in on a napkin glider, grab food, and fight until one Titan is left or the Soap Tide washes everyone away. Matches last about 4–5 minutes.

**Version 0.2** made the map bigger, doubled the food roster to 12, and optimized the graphics (see "Performance" below).

**Version 0.3** tuned the feel: jumps reach 6 m (was 3.5), walking is 6.5 m/s and sprinting 10 m/s (were 4.6 and 7.2), and every food pickup holds a random 4–15 of that food, with stacks of up to 30.

**Version 0.4:**

- **Dash:** replaces the dodge-roll. It covers 11 m in half a second, has a 0.45 s cooldown, can be used once per jump in the air, and still shakes off sticky food.
- **Double jump:** adds up to 5 m, for a reach of about 11 m.
- **Health:** doubled to 200 (banana and grapes heal twice as much).
- **Obstacles:** about 30 new ones.
- **Phone fix:** the death-screen buttons now work.

**Version 0.5:**

- **Food bushes:** they replace the floating spawners. Stand in one and it hands you its food one piece at a time (one every 0.09 s) until it's empty, then it regrows in 12 s.
- **Finding players without revealing hiding spots:** only Titans making noise can be located. Noise means throwing, dashing, double-jumping, sprinting or getting hit.
  - Passive arrows around the crosshair point toward noisy enemies within 75 m that you can't see.
  - **Sniff** (B, or the phone button) points at the 4 nearest noisy Titans anywhere, with distances, for 3 s, on a 10 s cooldown.
  - Quiet Titans, and anyone hiding in a bush, never show up; their nameplates stay hidden too, and bots can't see them either.
- **More optimization:** see the Performance section.

**Version 0.6:**

- **Online multiplayer ("Play online"):** pick a name and a room code; everyone on the published page who types the same code plays together (since 0.21 in Soap Tide rounds with bots, see above; this was first a free-for-all with respawns), with a scoreboard and a shared kill feed. It runs on the claude.ai artifact `room` capability (`src/net.js`):
  - Each player's game shares its Titan through room presence about 30 times a second, with throws, peel traps, trampolines and knockouts as a short rolling event log.
  - Every game simulates every projectile; a hit is decided by the game of the Titan that got hit, and the thrower is credited when that player announces the knockout.
  - Incoming data is untrusted: it's clamped, checked against the food table, shown as plain text and rate-limited.
  - Pickups and delivery boxes are per player online. (Online matches had no Soap Tide until 0.21.)
  - Tested with two browser tabs through a stand-in room (`window.__useMockRoom`): joining, seeing each other, a thrown carrot knocking the other player out, kill credit, the kill feed, respawning and leaving.
- **First person:** the camera is your Titan's eyes, with your arm and food as a viewmodel. **V** switches to third person.
- **Blueberries (13th food):** rapid fire, about 12 berries a second at 5 damage each, with spray that grows while you hold the trigger. Pickups hold a handful (24–90 berries) and stack to 240.
- **Food system reverted:** bushes are gone; food floats at its spawn points again.

**Version 0.7:**

- **Graphics setting applies instantly, in every mode including online.** It no longer reloads the page, which is likely why Low didn't stick before. Low also shortens the view distance, lowers render resolution further and drops the sunbeam. The setting is on the main menu and in the pause menu.
- **Phone aim stick:** the Throw button is now a joystick with the held food's icon.
  - Hold it to pull the trigger and drag to aim; pushing past the ring keeps turning.
  - Charge foods (carrot, tomato, soda…) charge while held and throw on release; blueberries stream while held; tap foods throw at once.
  - In a simulated-phone test: the High → Low switch mid-online-game turned off shadows, bloom and the sunbeam, cut view distance from 1400 to 430 and render scale from 2× to 0.79×; blueberries streamed while held and stopped on release; the carrot charged with the scope zoom and threw on release.

## What's in it

| Area | Included |
|---|---|
| Foods (12 of 30) | Tomato, Banana (+ Peel), Carrot, Ice Cube, Soda Can, Cheese Wheel, Grapes, Chili Pepper, Cookie, Watermelon, Pineapple, Jelly Cube, with GDD numbers, alt actions and counterplay |
| Combat | Launch profiles (Lob, Line, Return, Roll, Spray, Seek, Place), charge-to-throw, face hits, splash falloff, knockback, swap lockout, chili lock-on, cookies you can shoot down, sticky pineapples you can roll off |
| Statuses | Sticky (50% slow cap), Juiced drip trail, Slick, Frozen and Shatter, Tripped, Rooted (can still throw), Burning, Wet (cleanses; freezes last longer), Glaze shield |
| Fairness rules | Shared hard-CC diminishing returns (2nd = 50%, 3rd = immune, max 2.5 s per 6 s), eating interrupted by 25+ damage, banana bruising |
| Systems | Surface State Grid (ice rinks, soda puddles, melt pools), splat canvas (stains painted onto the counter), Fire + Ice = steam |
| Map | The whole kitchen at 1:40 scale (about 480 × 340 m). The island (cereal boxes, jam jar, mug, toaster, hot plate, water spill, honey, giant tomato). A 440 m back counter with sink, stove burners, stock pot, coffee maker and fridge. A dining table with chairs, plates, glasses, a pepper mill and a napkin holder that you can stand on or hide under. The floor, with crumbs, bean cans, sugar-cube steps, a colander dome, a rolling pin, a plate stack, a milk carton, lemons, a fallen cereal box and a wooden spoon. 12 spatula launch pads |
| Match | 12 Titans, napkin-glider drop, Soap Tide closing in 6 phases, grocery drops inside each new safe zone, kill feed, win screen; spectator mode with a cinematic camera, overview, follow cam, minimap and player cards; online loadouts |
| Movement | Walk, sprint, jump and double jump, dash (also once in the air), momentum skating on slick surfaces, jelly trampolines, no fall damage |
| Bots | Pick targets, choose food by range, lead shots with the same ballistic math, dodge, strafe, loot, heal, hunt, walk around walls, use launch pads to reach the safe zone, avoid burners and ledges |
| Presentation | Procedural textures, synthesized sound, pooled instanced particles, rim-lit characters, soft contact shadows, sunbeam and dust, bloom (High), hit markers, damage numbers, hit-stop, screen shake |
| Platforms | Desktop (mouse and keyboard, pointer lock) and phones (touch joystick, aim stick, buttons and plate dials for food and utensils); Low, Medium and High graphics, with a frame-rate governor (0.53) that steps down to cheaper drawing on slow devices |

## Run it

**Version 2.2: bigger Last Crumb maps, everything on them solid, the soap waits 3.5 minutes** (`src/crumb/`, `src/brawl.js`, `src/bots.js`, `src/nav.js`)

- **Maps one and a half times as big:** Toast Launch, The Lazy Susan and Last Plate Sushi, the things on them included. The plans keep their own units (`data.js`); `BIG` in `base.js` is the scale, and only what touches the game is converted (`real`). The disc and the belt turn a little slower for their size. The kitchen, backyard and restaurant got a wider round in this mode too (46 m from the middle, 38 for two; it was 36 and 28), with more food.
- **Everything is solid:** handles, spouts, pancakes, lids, lanterns, hanging cloth, the cress, the cat: what you see stops you and your food. Cloth over a tunnel is now a short fringe along the top, so you can still walk in and see out. The tables' legs, cupboards and stools are solid in the Test World as well.
- **The soap:** nothing closes for the first 3.5 minutes. The clock at the top counts down the last 30 seconds ("Soap in 12"), then it takes 40 seconds to close. What a map does near the end (the far toast stops, Last Order) moved along with it. On the three big maps a few more +30 crosses fall in the meantime.
- **Bots:** they jump over from a tin out in the gap instead of waiting there, look for somebody when it's quiet, check where a hop comes down, and steer back to the counter when something blows them off it, on the big maps too.
- Measured with bots: a round takes about 45 seconds to 2.5 minutes on the small maps (shorter the more upgrades are about), about a minute on the big ones. Online, everyone in a room needs this version.

**Version 2.1: the Last Crumb maps in the Test World, a menu on the alt button, utensils you pick up yourself** (`src/crumb/visit.js`, `src/altmenu.js`, `src/utensils.js`)

- **Maps in the Test World:** Test tools has a row **Maps**: Toast Launch, The Lazy Susan, Last Plate Sushi. The table is set down in the middle of the box with you on it: its food, its boxes and its gimmick all work, and the gimmick never runs out. Launch pads on the floor bring you back up. "Take map away" clears it; another one swaps it. The kitchen, backyard and restaurant are as big as the box itself, so they can't stand in it.
- **Hold the alt button (touch):** three buttons curve round it: **Drop food** (all of the one in hand), **Drop utensil** (the one in hand) and **Sniff**. Drag the finger onto one and let go. Let go anywhere else, or just tap, and it's the alt as ever. The separate Sniff button is gone. The fan turns by itself to stay on the screen and off the pause button. Keyboard sniff (B) is unchanged.
- **What you drop:** food goes on the floor in front of you for anybody; a utensil keeps its heat, and a timed Legendary the time it had left (one about to crumble can't be put down). Foods that never run out can't be dropped.
- **Pick up:** utensils and delivery boxes are no longer taken by walking into them. Next to one, the alt button turns green and says **Pick up** (on a keyboard: Q or right-click). Bots still take what they walk over.
- Cooking Pot Wars: the action button (Place pot, Ladle, Turret) only shows while there is something to do.

**Version 2.0: Last Crumb on three small maps, each with its own gimmick** (`src/crumb/`, `src/brawl.js`, `src/resume.js`, `src/p2p.js`)

The first three maps of the plan in `plans/last-crumb-maps/`. Each has places to hide, a run around the outside, spots to shoot from and things to jump on, and one gimmick that anybody can use.

- **Toast Launch:** two counters with a drop between them, each with a giant toaster. Stand on a slice, or hit the lever with food: 1.8 s later it pops. The brown slice throws you over to the other counter, the white one into the middle. Toast that lands on somebody costs them 20 health.
- **The Lazy Susan:** the middle of the table turns, with everything and everyone on it. Hit a brass bumper: it turns back, and the food under the domes is served.
- **Last Plate Sushi:** a belt carries plates, food and Titans round. Food on a bell stops it for 4 s and opens that bell's gold plate. After 26 s Last Order comes up in the middle.
- **Maps:** Mix plays a new small map every round, none of them again before you've seen them all. Or pick the maps yourself, the three big ones too. A card with the map's name covers the building.
- **3 to 15 crumbs to win** (a slider, 3 at first; it says about how long that takes).
- **Food like in Classic:** it lies about and comes back. Every map has chances of its own for each food, and a few spots that only ever have certain ones (`src/crumb/data.js`). Eating heals.
- **You keep your food and utensil** for the next round, also when you were splatted. Everyone starts with the same two foods; whoever has next to nothing left gets tomatoes. In this mode you carry at most 30 of a food (150 blueberries).
- **Upgrades** stay for the match, up to 10 each. If nobody can take another one, the next round starts at once.
- **Bots** know the gimmicks: they pull levers, hit bumpers, ring bells, and ride the belt to a gold plate.
- **Online:** the host's game says when a gimmick goes off. What moves is worked out from the round's clock and the list of what was set off, so it's the same on every screen, and for whoever comes in late. A game that's busy building a map no longer takes the others for gone (`grace` in `p2p.js`).
- **Carry on with a match** works for Last Crumb now: back to the start of the round you were in, with crumbs, upgrades and food (`Brawl._save`, `load`).
- **Spectating:** the little map shows just the table on the small maps.
- **Highlights** show the gimmick as it was. After a match with changing maps they show the last map's plays only.
- Tested with bots (2, 3 and 4 players, all levels), 2 and 3 games online in one room, a host leaving, and phone sizes. Not tested on a real phone.
- `NET_VERSION` is 95: everyone in a room needs this version.

**Version 1.9.2: 26 bugs fixed, nothing about how it plays changed**

Each was made to happen in 1.9.1 or read in its code, then checked in this version.

- **Lost progress:** leaving an online room no longer deletes the match against bots you could carry on with (`toMenu`). After Continue match, bots that come back have the level you picked (`resume.js`; they were Medium).
- **Rooms:** leaving while the room was finding a new middle left a connection behind that kept its code, and whoever joined reached nobody (`p2p.js`, `closed`). Guests get no vote while a round nobody won starts again; when the host leaves between two rounds, the winner and the vote stay up (`hostTookOver`). Last Crumb: no free crumb when the host leaves in the count-in. The pause card no longer lies over the lobby, Enter gets you back into an open chat line, and only a name you typed is kept as yours.
- **The same on every screen online:** a full carrot flies the way it was thrown (its speed was cut to 150 m/s in each direction). A dash shakes a pineapple off in every game (`dg`). Only two cookies in the air everywhere: they're numbered, and the one that crumbles is named (`ck`).
- **Bots and maps:** a bot that made way for a player loses its upgrades (`Perks.reset`). Not one in four is called Crumb (`freeName`). Launch pads under the fold-out leaves throw you up through them (`leaves.past`).
- **Menus:** Tab and Space work on the pause, end, winner and lobby cards. On a small phone held sideways the upgrade cards no longer cover the names to follow.
- **Highlights:** Next on a card shows the play it's about (it ended the reel). "Double dodge" only if both are in the picture. No stray tracer, and the right launch pad's arrow makes way for the camera (`world.film`).
- **Memory:** the Test World's recording stops at 90 moments. High's second shadow picture is given back on Medium and Low. So are the rings, beams and spikes of a round that's over.
- **World board** (still off): its name box and list can be touched on a phone after a match; deleting an account takes your line off it first.
- Left as they are, because fixing them changes the game: the Pan throws a diced melon or cheese ball back at full strength, and a Teleport carrot hit back takes the Pan's holder along.
- `NET_VERSION` is still 94: 1.9.1 and 1.9.2 play together.

**Version 1.9.1: Last Crumb's upgrades all do something, a longer Gone Rotten** (`src/brawl-perks.js`, `src/brawl.js`, `src/rotten.js`, `src/utensils.js`)

Every one of the 21 cards was measured, with it and without it, bare-handed and with the utensils, in rounds by bots and in a room of two. 9 were fine as they are. Changed:

- **Spare Life** did nothing when you fell off the table, and otherwise left you with 70 health beside whoever got you: out again after about 6 s. Now: half your health, 2 safe seconds, rivals close by are pushed off, and after a fall or in the soap you're put back on the counter inside the ring, away from the others. It says SPARE LIFE! on your screen; the others see it too (`ks`).
- **Packed Lunch** healed 8 to 10 health a round. Now 6 a second after 2 quiet seconds (it was 4 after 4): about 30 a round.
- **Second Dessert** did nothing for two players (the splat ends the round). Every splat now also gives 30 glaze in the next round.
- **First Bite** counted only one grape or berry of the first throw; now everything that lands in the first 0.4 s. Online it worked in the first round only.
- **Big Portions** was lost when a utensil cut up a banana, cucumber, melon, cheese or pineapple, and on the pieces of a popped or burst food (`UPS` in `utensils.js`). In Save the Cake too.
- **Hot Sauce, Brain Freeze, Sticky Fingers, Spiky Crust** ignored hits under 4, so all of a cut-up banana. Now under 2 (`tiny`).
- **Super Soup** didn't count for the carrot's Teleport. In Save the Cake too.
- **Double Helping:** the extra food flies closer to the first (`FAN`): from 9 m and more it mostly missed, the banana at any distance.
- **Parting Gift** went off 7 m below the table after a fall. Now at the edge.
- Rounds last as long as before: 38 s with four, 27 s with two.

**Gone Rotten** lasts about 3:45 instead of 2:15: 11 zones and then the fridge (it was 6), bites two thirds as hard, every claimed zone gives all the Fresh 45 health wherever they are, and the hurry at the end starts after 190 s (it was 100). Bots on Medium: the Fresh won 50 of 90 (56%, as before), 48% to 63% on each map. Hard is closer (8 of 14; it was 12 of 13). With 3 or 4 Titans zones fill faster, so small games stay about as even as they were.

`NET_VERSION` 94.

**Version 1.9: a bigger table for Save the Cake and Last Crumb, and Skip round** (`src/leaves.js`, `src/brawl.js`, `src/stains.js`, `src/spectator.js`)

- **The table** of each map has a leaf folded out along both long sides, 12 m deep each (the kitchen counter is 88 m across instead of 64), with a jar, a mug and a pile of plates to hide behind. Only in the two modes for a few; in every other mode the leaves are away (`setLeaves`, called by `arena.start`). Made the first time a map needs them. The solid shapes, the bots' map, the splats (`Stains.extend`) and the spectator's map follow.
- **Last Crumb's ring** starts 36 m wide from its middle (28 for two players); it was 21 and 17. It closes at the same times, so a round lasts about as long.
- **Skip round:** once every person in a Last Crumb round is out and only bots still fight, the spectator bar has a Skip round button (key K). The crumb goes to one of the bots left, the healthier the likelier, and the game goes on to the upgrades. Online anyone who was in the round can press it; the host's game does it (`kq`).
- Save the Cake: the bugs come from a little further off, about 8 s more a wave. Bots got as far as before.
- `NET_VERSION` 93.

**Version 1.8: Play now, online with anyone** (`src/p2p.js`, `src/net.js`, `src/game.js`, `src/main.js`)

- **Play online > Play now** puts you in a public room: no code, no lobby, straight into the match with the foods you picked last (random ones if none). Any mode (8 to a room; everyone votes after a round), Save the Cake or Last Crumb (4 to a room).
- **Rooms** have names every game knows: `open.<NET_VERSION>.<any|cake|crumb>.<number>` (`openName`, `OPEN`). You get the lowest number with room, so people end up together. No server of our own: as in friend rooms, one player's browser is the middle of the room; it turns newcomers away when full (`{t:'full'}`), and a room whose host can't be reached is skipped. In a claude.ai room the newcomer counts who is there.
- **Coming in late:** you take over from a bot in the middle of the match (`swapBot`, `_makeWay`), while two or more are left and the soap leaves room. Last Crumb: between rounds; Save the Cake: any time there's a place.
- **After a round:** the usual vote. In the lobby nobody can hold the others up: it starts after 20 s, or as soon as everyone is ready.
- **Among strangers:** only the ready-made messages (sent and received), rude names show as "Titan", a made-up name if you leave yours empty. Players' devices connect to each other directly, as in every peer-to-peer room, so they can technically see each other's internet address; the screen says that they connect directly.
- **Gone for a while:** a game asleep in another tab would hold everyone up, so you leave the room (the host after 5 s, others after 20 s) and go back into one when you return. 3 minutes without touching anything: you leave too.
- Checked with a matchmaking server on the same computer and with the pretend room: 2 to 5 players, full rooms, late joins, the host leaving, the vote, friend rooms by code. Not yet with real players over the internet. Two people joining a claude.ai room at the same moment can put one too many in it: they watch until there's a place. `NET_VERSION` 92.

**Version 1.7.1:** the Alt button of the touch controls is bigger (64 px, was 54; 60, was 50, on a phone held upright), round the same middle, and every label fits in it. Nothing else moved.

**World board, built and switched off** (`src/board.js`, `src/boardui.js`, `leaderboard/`)

- The best waves of Save the Cake in the world, for crews of 1 to 4: the top 100, your own line marked, your place on the end card. Joining is up to the player, under a name they pick; "Take me off" deletes it.
- It needs a free Firebase Realtime Database that belongs to whoever runs the game. Until `STORE` in `src/board.js` has its address, the button isn't there and nothing is sent. Setting it up: [leaderboard/README.md](leaderboard/README.md).
- The page on claude.ai can't reach outside databases, so there the window links to the public page.

**Version 1.7: Last Crumb, a battle for 2 to 4** (`src/brawl.js`, `src/brawl-perks.js`, `src/arena.js`, `src/perks.js`, `src/net.js`)

- **The mode:** everyone for themselves, in short rounds on the counter. The last one standing takes the crumb; three crumbs win the match. Against bots or online; bots fill the empty seats.
- **Fair from the start:** everyone gets the same three foods, which never run out, and from the second round on the same utensil (one that works with them). New ones every round. Nothing to pick before a match.
- **The ring:** the Soap Tide stands round the middle of the counter (a line of foam shows where), closes in after 11 s and is gone to nothing by about 50 s. Falling off the counter is out too. A green cross lands in the middle twice a round.
- **Upgrades:** everyone who lost the round picks one of three cards (21 upgrades, one shuffle a match); whoever is further behind gets better odds, and the odds are written under the cards. They last till the match is over.
- **Online:** the host's game runs the rounds and sends them along with everyone's crumbs and upgrades (`kc`). Four play at a time; latecomers come in between rounds with as many upgrades as whoever has the fewest. If the host leaves, the match goes on. `NET_VERSION` 91.
- **With bots:** rounds took 6 to 52 s and matches 1.6 to 6.3 minutes over 27 matches on all maps, with 2, 3 and 4 players.
- **Not in it:** carrying on with this mode after a crash (the others can).

**Version 1.6.1: Save the Cake online, and jelly that bounces with a utensil** (`src/cake-net.js`, `src/cake.js`, `src/net.js`, `src/game.js`, `src/utensils.js`)

- **Save the Cake is in the online rooms**, so every mode is. The room votes how big the crew is (just us, 2, 3, 4); bots fill it and make way when a friend drops in. Four play at a time; anyone over that watches and steps in when there's room, and goes first next round.
- **How:** the host's game runs the waves, the bosses and the cake, and shares all of it as one short line of text (`CakeNet.snapshot`, `read`), at most 30 times a second. Everyone's own game decides what their food hits and tells the host (`tell`, `hear`). It stays under the 3900 bytes a player may share, with the most bugs there can be on a slower device (26).
- **Coming in late** you get about as many upgrades as the others have by then. Joining after wave 3 is no record.
- **The host leaves:** the run goes on from where it is in someone else's game (`takeOver`); it used to be a new round in the other modes, and still is there.
- After the cards come up online there are 25 s to pick; then one is picked for you.
- **Jelly sets off the utensil's area effect on every bounce** (whisk, ice, rain clouds, fire and so on), not only where it ends. Patches of one cube on top of each other hurt as one. The Legendary Popcorn Popper's giant jelly still bursts where it lands first.
- Fixed: on a phone held upright the third upgrade card slipped onto a second row.
- Online rooms of version 1.6 and before don't mix with this one (`NET_VERSION` 90).
- Tested with two to five pages in one pretend room on one computer (a real connection between two houses wasn't): the same bugs, slices and waves on all of them, a boss, freeing each other, late joining, the host leaving, the end card and the rematch.

**Version 1.6: Save the Cake** (`src/cake.js`, `src/waves.js`, `src/bugs.js`, `src/perks.js`, `src/bosses.js`)

- **A new mode for 1 to 4**, together against endless waves of hungry bugs. They climb up and carry off the cake's ten slices; splat a thief and its slice flies home. When the last slice is over the edge, the run is over. One difficulty for everyone; more of you means more bugs. Bots fill the crew; alone is fine too.
- **Waves** rise, peak and ease off, with a twist now and then, treats in between, and a boss every fifth one: the Mouse, the Queen, then Big Roly, each announcing what it does and each with an opening to hit.
- **Upgrades:** after every wave pick one of three (or shuffle). 61 of them in four rarities; the same one again makes it stronger, some are for the whole crew, and pairs of the right ones turn into a super upgrade. The chances are written under the cards.
- **Knocked down** you sit in jelly: a friend's throws free you, or a few seconds pass.
- Your foods never run out (picked like in Chef's Choice). Coins after every wave, your best wave for each crew size is kept, and a run can be picked up again after the page went away (`src/resume.js`, from the start of the wave).

**Version 1.5.1: highlights with more of the action** (`src/director.js`, `src/highlights.js`)

- **Who hit whom is only told for the last play.** The other plays have no card before them and no line at the bottom; the splat on the lens goes straight into the next play. The names and health bars over the two Titans stay.
- **Same length:** the 3 beats (1.5 s) a card took go to the play it stood before. It starts up to 1.6 s earlier, so you see them run, aim and throw; a hit that doesn't splat is also followed half a second longer. If one of the two wasn't there yet, or it wasn't recorded, the time goes to the landing (`plan(…, more)`).
- A reel with a single play keeps its card, and so does the play of the match.

**Version 1.5: accounts with a username and a password** (`src/accounts.js`, `src/accountui.js`, `src/who.js`)

- **No email, no Google.** The button beside "Food is the only weapon" (also in the Locker and Settings): create an account, sign in, sign out. Usernames: 3 to 14 letters, numbers, - or _, upper or lower case all the same. Passwords: 6 characters or more.
- **Accounts live in the browser of the device they were made on.** The game has no server, and claude.ai's own storage takes only people signed in to claude.ai. So everyone who plays on one device has their own coins, skins, level, gift, records, daily challenges, name and unfinished match. Another device: make an account there and type in the save code.
- The first account can bring along what the guest had (it moves: the guest starts over). Settings and picked foods belong to the device.
- **Forgot the password:** a reset code, shown once when the account is made. Change password, new reset code and delete account ask for the password.
- Kept: PBKDF2 (SHA-256, 600,000 rounds, a random salt each) of the password and of the reset code, never either one itself. It keeps others on the device out; it doesn't hide the coins from someone who digs through the browser's storage.
- `who.js`: `key('tt-coins')` is `tt-coins` for a guest and `tt-coins:<id>` for an account, so switching copies nothing. Two tabs follow each other in and out.

**Version 1.4.5: teammates' food does to you what anyone's does, except hurt** (`src/game.js` `spared`, `src/actors.js`, `src/abilities.js`, `src/legendary.js`, `src/bots.js`)

- **Freezes, roots, slows, trips, juice, burns and shoves count from your own team too** (1.4.2 had switched them off). Also what never reached a teammate before: every fire, the Ice Storm, the Spike Line, the freeze wave, the torch and the blender (its juice runs on past them), and the tomato slam's slow.
- Their hits still take no health, and wear no cheese shield. **A teammate's fire burns like the stove's**: it takes some health, stops at 1, belongs to nobody, and never takes over an enemy's. A teammate's peel gives them no splat.
- PROTECTED (just back in) and Cooking Pot Wars before the pots are down spare you everything, as before.
- Bots hold a throw while one of their own is in the way (`_mateInWay`), and go round their own team's peels, spikes and webs.
- Online: a carrot, a berry or a grape tells a teammate's game what else it does (a hit of 0). `NET_VERSION` stays 89.

**Version 1.4.4: online connection, replays, sound, tips** (`src/net.js`, `src/game.js`, `src/highlights.js`, `src/legendary.js`, `src/rotten.js`, `src/main.js`, `src/fx.js`, `src/tips.js`)

- **A guest whose connection drops for a moment no longer takes the room** when it comes back (`_elect`: nothing is decided while the line is down, nor in the first 3 s after).
- **A phone that slept through the lobby joins the new match**: every match of a room has a number of its own (`round.match`, the host's clock when it starts), as round numbers start from 0 again after each lobby. `NET_VERSION` 89.
- Highlight reel: your own best play always stays in the online one; Gone Rotten shows everyone Fresh or Rotten as they were at that moment (`rotHold`); a snipe whose victim burned down later is a splat of its own; the reel's film effects no longer lower the match's picture.
- A torch's fire or a blender's juice no longer hangs in the air when its Titan leaves.
- Sound comes back after a call or another app on iPhones (`interrupted`).
- Tips: "super move" only for a food that has one, "eat your banana" not in Chef's Choice.

**Version 1.4.3: menus and phones** (`src/main.js`, `src/coins.js`, `src/challenges.js`, `src/input.js`, `index.html`)

- **Esc while a Skin Box or the daily gift is open** no longer sends you to the main menu under it. The keys stay with the box (`inert`), and the focus goes to Done, so one Enter too many buys and changes nothing.
- **The buttons of the Test World's tools work by touch.** Enter on the winner card presses its button, not the chat.
- **Every box complete**: free boxes become 300 coins each (`SPARE_COINS`), stored ones too.
- Daily challenges change at midnight on the open menu too (`Daily.refresh`). Records in two tabs no longer undo each other (`Records.reload`).
- Save code: it says so when you only spent coins on the other device; the note about free boxes is on its own page (it was in the Test World's tools).

**Version 1.4.2: teammates and "PROTECTED"** (`src/game.js` `spared`, `src/actors.js`, `src/projectiles.js`, `src/abilities.js`, `src/utensils.js`, `src/items.js`, `src/legendary.js`, `src/rotten.js`, `src/potwars.js`)

- **What food does besides its damage goes by the damage's rules** (`game.spared`). A freeze, a root, a shove, a slow, a burn, a trip, wear on a cheese shield: nothing from your own team (until 1.4.5), nothing while you're PROTECTED, nothing from others before the pots are down. Your own blasts and hops, the stove and the soap count as always. Water still washes a teammate off.
- Your team walks over your banana peels, and your vortex, cloud and web leave them alone. Bots know it.
- Pineapple spikes slow by 15%, once: it added up to half speed at once, and slowed the wet too.
- The small pot of Cooking Pot Wars no longer stays on a Titan's back in the next match. Gone Rotten: carrying on with a saved match no longer heals the last Fresh one again.

**Version 1.4.1: coins that got lost, matches that got stuck** (`src/game.js`, `src/potwars.js`, `src/main.js`)

- **Online, everyone who plays is splatted** and the round starts over: you get your coins for it (`noteCut` came after the round was already marked as over). With nobody to play against there is nothing to pay.
- **Cooking Pot Wars always ends**: a pot on the back of someone whose own pot is gone, with no pot standing and nobody left to bring them down, is written off.
- **Teams vs bots**: splatted and paid, and then your team wins: the rest of a win's coins, and the win counts (`topUp`).
- Leaving a Gone Rotten room no longer pays a win on the way out. A splatted player keeps their team until the round is over (`teamOpen`).
- Pot Wars: your pot gone while you wait to come back shows the splatted card and pays. "Only watching" keeps you out there too.
- Coming in after a round has ended no longer says "Nobody survived!". A match you're out of is not offered as "Your match is still here".
- Online: nothing new is sent (`NET_VERSION` stays 88).

**Version 1.4: better Skin Boxes, levels, a daily gift** (`src/coins.js`, `src/main.js`, `src/fx.js`, `src/icons.js`, `index.html`)

Searched first: how other games open a box, luck protection, near-goal effects, and studies of rewards that turn into a chore.

- **Every tap is a chance.** The light in the cracks climbs the box's rarities one tap at a time ("Epic or better!", a row of the rarities on top, a higher sound), then the box bursts: an Uncommon is out in two taps, a Mythic keeps climbing for six. It never shows more than what is in the box. An Epic or better stands there as a shadow for a moment first. Then the box's six skins with the new one lit.
- **Fair luck** (`DUPES_MOST`): after two duplicates in a row the next one out of that box is a skin you don't have; the box says so, and the chances it shows are the ones it uses. A box of six is complete after 15 boxes at most in the tests, 11 on average. Finishing one pays 300 coins (`DONE_COINS`).
- **Levels** (`levelOf`): every coin you have ever earned counts, so they come along with the save code. A level pays 50 coins, every third one a free Skin Box. A chip beside the title, a bar in the Locker. Levels a player had already reached when 1.4 came are not paid.
- **The winner card pays out**: the coins count up with a tick that climbs, the level's bar fills, a new level pops. Still three lines at most. One match in 8 is a Lucky plate: double coins (`LUCKY`).
- **Daily gift** (`GIFTS`): a stamp for a day you come by, seven to a card, the last a free box. The card never starts over: a missed day costs nothing.
- **Left out on purpose**: real money, streaks you can lose, offers that run out, near misses that were never real, hidden chances, reminders.
- With "Reduce motion" the light behind the skin stands still (it wasn't there), and nothing needs an animation to be seen.
- **Fixed**: coins earned in one tab were lost when the game was open in another and that one saved. Free boxes and the gift card stay on the device (not in the save code).
- Online: nothing new is sent (`NET_VERSION` stays 88).

**Version 1.3.8: Skin Boxes open again, coins when the host leaves** (`index.html`, `src/main.js`, `src/game.js`, `src/net.js`)

- **An opened Skin Box stayed in front of the skin** on devices with "Reduce motion" on (or Menu and text animations: Less): the rule that takes it away there never applied. It does now, and the box is taken away for good after its burst whatever the animations do. On a phone on its side the words no longer sit on the NEW! label, and all three buttons fit.
- **Coins when a round online stops early.** The host left, or took everyone back to the lobby: nobody got anything for that round. Now everyone who played gets the coins for their splats, their place at that moment and the most splats (`noteCut`, `cutShort` in `src/game.js`: noted before the host's bots go), and a line says how many. It counts as a match played for the daily challenges, not as a top 3 or a best place.
- **Only one side left when the host goes**: that side has won, with the winner's card and coins. It was a new round for nothing.
- Checked with three players in a stand-in room: Classic, King of the Utensil, Squads, Gone Rotten and Cooking Pot Wars, the host leaving, closing the page, going to the lobby; nobody is paid twice. Not over the real internet. Works together with 1.3.6 and 1.3.7 (`NET_VERSION` stays 88).

**Version 1.3.7: a third bug hunt** (`src/core.js`, `src/game.js`, `src/net.js`, `src/input.js`, `src/main.js`, `src/challenges.js`, `src/icons.js`, `src/warmup.js`, `src/items.js`, `index.html`)

- **Online: every round starts from nothing.** Splats were carried from round to round, so in King of the Utensil the wrong Titan could win the second one, and the winner's card and the leaderboard were wrong with it. The first Top Chef of a second round gets the big note again. Works together with 1.3.6 (`NET_VERSION` stays 88).
- **Damaged saved settings can't stop the game loading** any more: a setting by the name of something every object has (`constructor`, `__proto__`) counted as a real one. The lists are plain tables now (`table` in `src/core.js`).
- **Pause on a computer**: P frees the mouse (there was no pointer to press the buttons with) and P again goes on. It no longer opens over the splatted or winner's card, the lobby or the highlights, and holding it doesn't flicker. The mouse doesn't turn your Titan while the game is paused, and keys pressed meanwhile are forgotten.
- **Laptops with a touch screen** start with mouse and keyboard, and one tap on the screen no longer switches the mouse off for good. Phones and tablets are as they were.
- **Narrow phones**: Play online (its starting settings pushed the page out of the screen), Choose mode, the Locker, the save code page and the room lobby fit from 320 dots wide up. The room code is shown whole, for friends to type. The Test World's panel was cut off on its left.
- **The Test World's food and utensil pictures** stayed empty if you went in before they were drawn.
- **Daily challenges** with the game open in two tabs could pay twice. A green cross says what it really gave you near full health.
- Checked: matches in all six modes, two players in a stand-in room (rounds after rounds, one leaving and coming back), carrying on after a crash in five modes, random taps and keys, 15 matches in a row (memory levels off), every menu at 320, 360 and 390 dots wide. Not on a real phone, a real touch laptop, or over the real internet.

**Version 1.3.6: fire can't finish you, green crosses from splats, a Top Chef** (`src/topchef.js`, new; `src/game.js`, `src/items.js`, `src/bots.js`, `src/coins.js`, `src/hud.js`, `src/net.js`)

- **Fire stops at 1 health**, in every mode and for everyone: being on fire, standing on the hot stove, flames left on the floor. What an enemy throws or sprays at you still finishes you, a flamethrower too, and so does the Soap Tide.
- **A splatted Titan leaves a green cross** (Classic and Chef's Choice): +30 health for whoever walks over it first. It stays until someone takes it; at full health you walk past it. The bots go for one when they're hurt and nobody is on them. In Chef's Choice the crosses on the map still give 60 and are a little bigger. All of them have a new look: rounded, with a light rim, and they always face you (seen from the side they were a thin green stick).
- **Top Chef** (Classic and Chef's Choice): of those still in, the Titan with the most splats, 2 or more, has a gold star by the name and hits 10% harder. As many splats as the leader: a Top Chef too. Someone passes you: it's theirs.
- **Coins for the most splats**: 60, 35 and 20 for the best three, on top of the 15 for each splat, by where you stand when you're out or the match ends.
- **Matches take as long as before.** Bots against bots on the three maps: Classic 212 s before (149 matches), 217 s now (133); Chef's Choice 186 s before (166), 183 s now (148). Fire finished 8% of all splatted Titans before, now none. Two in three crosses get picked up in Chef's Choice. The Titan with the most splats wins about 7 matches in 10, as before.
- Everyone in an online room needs this version (`NET_VERSION` 88).

**Version 1.3.5: highlights you can follow, health bars that work, fewer long frames** (`src/director.js`, `src/highlights.js`, `src/cinema.js`, `src/hud.js`, `src/music.js`, `src/human.js`, `src/skins.js`, `src/core.js`, `src/rotten.js`)

- **Every play is told the same way.** A card on the paint: which play it is, what to look out for, who throws what at whom, with their faces. Then one unbroken picture: over the thrower's shoulder with the target in view, on behind the food as it flies. Then one cut to the side, where it lands. It was cut into up to seven pictures, and it began with hits by others. At most 5 plays (6 before), and the result stays longer.
- **Two colours all the way through**: the star of the play is gold, the target red: on the card, over their heads, in the line at the bottom, and as a line round them in the picture. The world behind is a little quieter and darker (`Cinema._who`: their shapes drawn once more, by themselves). On Low there are rings at their feet instead.
- **Only what belongs to the play**: no food lying about, no throws or splashes by others. One line of words at the bottom that stays put, one word up top. The progress bar has a piece for each play.
- **Health bars in the reel turned all white** and stayed so on devices with "Reduce motion" on: a white cover was only taken away by an animation, and those are off there. The bars are drawn by the game itself now, and nothing on them is white. Titans whose own colour is nearly white get a colour from their outfit (`barColor`).
- **Bugs fixed**: the camera of a close-up began in the wrong place and swung over; Titans stayed white through a slow-motion hit; one food was named for a double made with two; the small foods (a berry, a grape, a slice) had no picture.
- **Menu and text animations** (Settings): as the device says, all of them, or fewer.
- **Smoother**: outfits, faces and the menu's pictures are made a few milliseconds a frame instead of all at once, the Rotten's mushrooms take a third of the time (43 to 15 ms on the test computer), and the checks for walls no longer leave rubbish behind to be cleared away.

**Version 1.3.4: a save code, a clearer phone screen, livelier health bars in the reel** (`src/savecode.js`, new; `src/coins.js`, `src/teams.js`, `src/highlights.js`, `src/hud.js`, `src/hud-css.js`, `src/potwars.js`)

- **Teams on phones**: one thin row at the very top, a coloured plate for each team with how many are still up (Squads: its splats; Pot Wars: the plate is the pot's health). No names. On a PC it is as it was.
- **Save code** (Locker, Settings): 20 letters that hold your coins, box skins and the skin you wear. Type it on another device and it's all there. Nothing is sent anywhere, there is no account. It is a snapshot: a code adds what it held when it was made, twice gives nothing extra, and coins already spent don't come back. Whoever has your code can load it too. Daily challenges and settings aren't in it. New skins go at the END of `BOX_SKINS` and `FREE_SKINS`, or old codes turn into other skins.
- **Health bars in the reel**: a hit makes the bar jolt and flash and the damage flies off it (quick hits add up); a splat bursts it into bits in the food's colours, also when the hit only took the last 1%.
- **Nothing on top of anything else**: names and damage numbers stay behind the buttons; tips, map, feed, announcements, scoreboard and the Drop button each have a place of their own on phones held either way and in small PC windows.
- **Bugs fixed**: a bot in its pot's turret sat there for the rest of the match once its food ran out, now it climbs out to find some; climbing out or coming back beside a pot against a wall or at a table's edge put you in the wall or over the edge; phones were told to "press G" to place a pot; thrown food and puddles stayed in the scene after use, hundreds of them after a few big cascades; "Play again" showed while you were only waiting to come back.
- Cooking Pot Wars takes about as long as before: 550 s on average in 8 matches of bots against bots, 614 s before (single matches differ by minutes).

**Version 1.3.3: every Rotten Titan gets to pick** (`src/rotten.js`)

- **Come back as...** The three cards (Leaper, Stinker, Lump) only came up for Titans who had been caught. Whoever turned first, the Big Mould, burst and came back without a choice for the whole match. They get the cards too now; picking none keeps them the Big Mould, as before.

**Version 1.3.2: pounce like a predator, two zones at once, 1 to 4 endless foods** (`src/pounce.js`, new; `src/rotten.js`, `src/viewmodel.js`, `src/camfx.js`, `src/main.js`, `src/net.js`)

- **The pounce, from your own eyes** (Gone Rotten). Stalking: bare claws beside your food, and claw marks round the crosshair when a leap would reach a Fresh Titan. The leap: both arms reach out, claws spread, teeth at the edges of the view, a growl. The catch: the claws close on them, the world holds its breath for a moment, then they rip apart; your eyes come down level with your prey. A miss is two quick swipes at the air. No camera rolls. The damage and the reach are as they were. With Camera effects off there are no teeth and no dark edges.
- **Two zones at a time** (`ROT.open`). The Fresh claim 6 zones, with two open at once, then the fridge alone. When one is claimed the next opens somewhere else; the other one keeps what it has. The Fresh split up or stay together, the Rotten have to choose what to guard, and so do the bots of both sides (`_zoneFor`).
- **Kept even** (`Rotten.pace`): a zone fills more slowly while most of the Fresh are left and faster when few are. Bots against bots on Medium, before: the Fresh won 57% of 221 matches, 138 s on average. Now: 56% of 140, 136 s, and 50% to 59% on each map.
- **Chef's Choice: 1 to 4 foods.** Pick how many, then which; the bots bring as many as you (online: as many as the host, and everyone picks their own number). A bot never has only foods that hardly hurt (Ice Cube, Cheese Wheel). The 3 stacks you bring online in the other modes are now a pick of their own.
- **No team buttons where there's nothing to choose**: Squads, King of the Utensil and Gone Rotten, in the menu and in the lobby's votes. Cooking Pot Wars keeps a team size of its own: a look at that mode used to put Classic in Trios as well.
- Everyone in an online room needs this version (`NET_VERSION` 87).

**Version 1.3.1: a face for every skin, a loading screen, a leaderboard that folds away** (`src/heads.js`, `index.html`, `src/hud.js`, `src/main.js`)

- **Faces.** Still carved and glowing, but every skin has an expression of its own instead of the same eyes and grin: the Head Chef a moustache, the Nori Ninja only two calm slits, the Space Sprout round eyes and an open mouth, Toastbot square lamps and a row of little lights, the Broccoli Bandit a look to the side, the Ice Cream Ace a wink, the Cupcake Cutie heart eyes, the Gingerbread Guard no smile at all. Outlines are darker and thicker, so that a face can be read from across the map. The Pumpkin Patch is as it was.
- **Loading screen.** Food heads hopping on a picnic cloth, a bar that follows the real steps, and a tip, while the game starts; the same with the map's and the mode's name while another map is built for a match. It doesn't make anything take longer: it goes at the first picture, or 0.7 s after the menu can be used, and never stays longer than 15 s. `window.__ttLoad` in `index.html`: `show`, `step`, `done`.
- **Leaderboard on phones.** A small button opens and closes it (remembered on the device), and it has half as many names: the best ones, and always yours. On a computer it is as it was.
- On a phone held upright the bar on top covered your health in Gone Rotten and Cooking Pot Wars: your health is below it there now.

**Version 1.3: every Titan has a big food head with a carved, glowing face** (`src/heads.js`, `src/trims.js`, `src/wardrobe.js`, `src/cloth.js`, all new; `src/skins.js`, `src/human.js`)

- **Heads.** All 31 skins are done over in the style of the Pumpkin Patch: a big themed head with eyes and a grin carved out of it and light shining through. A tomato chef, a rice-ball ninja, a pickle pirate, a burger whose patty is the mouth, a donut that sings through its hole, a watermelon DJ, a waffle wizard, a potato hero, a birthday cake with its candles lit, and so on. The human faces, with the odd-looking eyes, are gone. They blink by squeezing the light to a line.
- **Clothes.** Modelled and painted outfits instead of plain colours: collars, lapels, zips, buttons, pockets, stitching, boots with turned-over tops, capes and coat tails that swing when they run, tails that wag. A costume is one mesh in the body's own material, so all of it is one extra draw call.
- **Hands stay out of the big heads**: a hand that would go into the head (waving, eating, throwing) is moved to beside it (`_clear` in `human.js`).
- **Gone Rotten.** The food goes mouldy, the light in it turns a sickly green, the clothes get filthy, and the mushrooms grow wherever that skin's head has room for them.
- **Locker.** The cards show each skin from the waist up; the turntable makes room for tall hats.
- The menu doesn't wait for the fine costumes: the simpler ones are made first, the others one at a time after that. Nothing but looks has changed: sizes, speeds, what counts as a hit, prices and chances are the same.

**Version 1.2.2: a fairer Cucumber** (`src/foods.js`)

- A fully charged Cucumber that hits does **38 damage up close and 53 from 60 m or more** (it was 55 and 101, half of a Titan's 200 health), next to 55 for a fully charged Carrot, 50 for the Watermelon and 25 for a Tomato every half second. It still grows as it flies, and the blast is as wide as before.

**Version 1.2.1: an aim stick for big turns, a win menu that always fits** (`src/input.js`, `src/main.js`, `index.html`)

- **Aim stick.** Close to where your thumb came down it aims as before. Pushed further out to the left or right (from 46 px), the view keeps turning that way: gently at first, quicker the further out, up to about 200 degrees a second, the same on both sides, with a small arrow beside the stick. The moment the thumb comes back a little, it stops and aims again, without swinging back. In 1.2 a big turn took several long drags, and the view only turned by itself at the very side of the screen. Up and down only ever follow the thumb, and charge times don't change with the look sensitivity.
- **The menu after a lost match** was squeezed into a small box and cut off, on every screen: since 1.1 the "getting the picture back" notice shared its style name (`lost`). The notice has its own name now (`gfx-lost`). The same slip hit a note on the food plate and the little online icon.
- **Win menu and end card.** They also measure the part of the page you can really see (`fitCard` in `main.js`; browser bars and apps that show only part of the page count too) and shrink a little to fit; with less room still, the heading goes, then the podium. The buttons no longer lie over the last rows.
- **Checked** in a simulated phone, not on a real one: 17 screen sizes from 320x430 to 900x412, won and lost, in four modes, a page that is partly hidden, turns to both sides, throws while turning, taps on Jump and Dash.

**Version 1.2: your match survives a crash, steadier aiming, a new Pan** (`src/resume.js` (new), `src/input.js`, `src/icons.js`, `src/utensils.js`, `src/foods.js`, `src/projectiles.js`, `src/main.js`, `src/warmup.js`, `src/splatart.js`, `src/food-models-a.js`, `index.html`; `src/utensil-art.js` is gone)

- **Carry on after a crash:** while you play against bots a note of the match (about 7 KB: every Titan's place, health, food, utensils and splats, the soap, the zones, the pots, the clock) is kept in the browser every 2.5 s and as the page goes to the background. The menu offers it: "Continue match" or "Leave it", then a 3-2-1. It's kept for 3 hours. Splats on the floor and food in the air aren't in it. A match that stops the game 3 times in a row is let go. In an online room the way back is offered instead (the room's code and your name, for 10 minutes).
- **Aiming with a thumb** (`AimFinger` in `input.js`): the throw stick turned the view by itself as soon as the thumb was outside its ring (touching its rim was enough: about 30 degrees a second). Now it only does so at the side of the screen, where the thumb can't go on. Lifting the thumb to throw no longer moves the aim, a slow thumb turns the view less than a quick one, and a finger the browser lost track of no longer leaves the view stuck. You can slide on from Jump or Dash to aim. Settings has "Look sensitivity" (it only changes how far the view turns, not how long a throw charges).
- **The Pan hits food back:** every throw also swings it (or press throw with empty hands). Food coming at your front goes straight back at whoever threw it, 50% harder, and a Titan right in front of you is smacked. It used to fire the alt with a slam, which mostly did nothing.
- **The Cucumber grows as it flies:** up to 80% more damage in a blast 75% wider after 60 m. A full-charge direct hit does about 58 up close and 95 from 60 m.
- **Pictures of the real models only:** the utensil plate, the boxes and the menus showed the old flat drawings until a picture was ready (the Pan's still had its old ability). They're gone, which also makes the page 200 KB smaller, and food and utensil pictures fill their circles.
- **Smoother:** the little pictures are drawn by the game's own renderer without stopping the page, and splats are painted in pieces. In the same test the slowest 1 in 100 frames went from 223 ms to about 27 ms, and the longest from 1.9 s to about 0.2 s (software graphics on a test computer, not a phone).
- **The winner screen on phones:** it fits at every size tried from 320 x 568 up, upright and on its side.
- **A new cookie:** a thick golden dome with big chocolate drops.

**Version 1.1: highlights you can follow, and fewer crashes** (`src/director.js`, `src/highlights.js`, `src/steady.js` (new), `src/cinema.js`, `src/music.js`, `src/main.js`, `src/game.js`, `src/world.js`, `src/projectiles.js`, `src/look.js`, `index.html`)

- **Dancing only at the end:** the celebration belongs to the last play (the play of the match). The other plays end on the splat, held a beat longer.
- **Three shots a play instead of five or more:** who throws, along behind the food, the hit. Close together, both are in one picture. Shots last 1 to 4 beats and nothing is filmed looking back the other way.
- **Always left to right:** a play is filmed from one side of the throw (`Director._side`), the same one for every play unless something stands in the way there. In 1.0 the camera crossed over between the wind-up and the hit.
- **Who is who:** names over the thrower and the one it's for, whose health bar drains as the hits land (`Reel._tags`; the health is recorded 15 times a second now). Bars have the match's own colours: in Gone Rotten red for the Fresh, mouldy green for the Rotten.
- **One line tells it:** "Nacho throws a Carrot at Pip", then "Nacho splatted Pip from 18 m". "Play 2 of 6" stands at the top, and "Again, in slow motion" over the second look.
- **The graphics taken away** (a device short of memory, back from the background): it used to be a blank page with the match running on. Now a line says so, an offline match waits, and once they're back the room's light, the shadows and the joined-up scenery are made again (`watchPicture` in `steady.js`, `World.again`). Phones and tablets go on with lighter graphics, computers from the second time. Not back after 8 s: a button to start again.
- **One part failing doesn't stop the rest:** each part of a frame runs on its own (`run`, `oops`). A flying food that fails is dropped, a bot that keeps failing starts thinking afresh, a reel that fails ends.
- **A page that died starts lighter:** before, only within 15 s of starting. Now also while playing (`tt-alive`), and the menu says so. Closing or reloading the page doesn't count.
- **Less graphics memory:** the reel's film picture is capped at 2.3 million points (1 million on phones and tablets, with half the smoothing). At tablet size a reel took about 100 MB on top of the match, now about 43. High on a phone or tablet has 2048 shadows and half the smoothing.
- **Checked:** 14 short matches in a row and 9 map changes: memory levels off, no errors. Random taps and keys for 5 runs of 50 s, with the graphics taken away now and then. Not tried on a real phone or tablet.

**Version 1.0: highlight reels like a film** (`src/director.js`, `src/cinema.js`, `src/splatwipe.js`, `src/flight.js` (all new), `src/highlights.js`, `src/music.js`, `src/fx.js`, `src/actors.js`, `src/items.js`, `src/world.js`, `src/main.js`, `index.html`)

- **Cut to the beat:** a reel is laid out in beats of its own tune (120 a minute): a title, up to 6 plays, a card before the best one, the end. Every cut and every hit lands on a beat, and the tune holds its breath before a hit and drops with it. Each play is a step higher. If a slow device falls behind, the picture follows the tune.
- **Filmed close up** (`Director.plan` and `film`): the hits that wore them down, a beat each; the wind-up from in front; along with the food (ahead of it, beside it or behind it, never the same twice running); over the shoulder of the one it's for; then the hit from the side. Before, most of a play was one wide shot from far off.
- **The hit:** the world falls away a moment before, the food lands, and the splash hangs in slow motion while whoever it hit goes tumbling through it. Big drops and fine ones, a few on the lens. No white rings or grey flash over the picture any more.
- **The star:** the world stands still, everything behind goes soft and grey, and whoever did it celebrates with their name beside them in their colour. The caption is only there now, not over the action.
- **The best play** gets a second look: rewound, with the camera going round the splat.
- **From play to play:** a splat of the last food covers the lens and runs off the next picture.
- **A film's picture** (`cinema.js`): what the shot is about is sharp and the rest is soft, colours are richer, corners darker. Medium and High only; it switches itself off where it's too slow (over 42 ms a picture for about a second). Low has the same cuts and music without it.
- **Nothing in the way:** food waiting on its plate, bounce pad arrows and other Titans between the camera and the play are hidden while they would block it, and the camera picks a side with a clear view.
- **Online:** a round's reel is at most 30 s (the room waits 32), without the second look; the match carries on under it as before.

**Version 0.99: loads much faster; the Rotten have their own health bars** (`src/icons.js` (new), `src/main.js`, `src/warmup.js`, `src/splatart.js`, `src/look.js`, `src/lite.js`, `src/utensils.js`, `src/hud.js`, `src/hud-css.js`, `index.html`)

On the test computer (no graphics card) the menu's buttons work about 1 s after opening the page (it was a blank page for 15 s), and the kitchen behind it is there after about 6 s (15 s).

- **The menu first:** the page shows the menu at once and gets the game ready behind it. A button tapped before that is kept and done as soon as it can be. The lettering no longer holds the page up.
- **The little pictures** (foods, utensils, Locker outfits: 70 of them) were drawn before anything else, and for each outfit the graphics card had to build the same shader again. Now they're drawn behind the menu, a few a frame, with the shader kept; the page that's open gets its pictures first, and one that's needed sooner is drawn when it's asked for.
- **Shaders:** first only those of what's in the picture, all asked for at once so they are built side by side; the page goes on meanwhile, and the picture fades in when they're done. The rest follow behind the menu. The page doesn't ask for errors after each one any more (open the page with `#shaders` at the end of its address to have them reported).
- **The maps' soft light** (`SOFT` in `look.js`) is plain numbers now, not measured off the graphics card at every start and map change. If a room in `ENVS` changes, they have to be measured again: draw the softest level of its reflections in 32 x 16 directions and fit nine colours to it (`softLight` in `look.js` of version 0.98 did that).
- **The splats' pictures** are painted a tile at a time behind the menu.
- **Another map:** "Loading..." shows as soon as you pick it, building it takes less than half the time, and the page no longer freezes for seconds.
- **Gone Rotten's health bars:** the Rotten have a thicker, mouldy green bar with dark spots and a pale rim, the Fresh keep the red one. Your own bar and heart turn mouldy too while you're Rotten.

**Version 0.98: smarter bots, livelier Titans, smoother running** (`src/bots.js`, `src/nav.js`, `src/ultanim.js`, `src/viewmodel.js`, `src/human.js`, `src/actors.js`, `src/shadows.js`, `src/stainview.js`, `src/glow.js`, `src/warmup.js`)

- **Bots think before they throw:** they check that the food can get there (over the arc, straight, or along the floor). If something is in the way they pick another food or step to a side that's open. They don't roll melons at someone up on a counter, or throw at someone who just came back and can't be hurt yet.
- **Bots look after themselves:** they step out of a throw's line on the right side (it was a coin toss), hop over rolling melons and cheese wheels, go round peels, fires, webs and spikes they have noticed (never all of them), and don't start on a meal or an errand right after someone near has hit them.
- **Bots follow through:** they finish an errand before starting another, go and look where you went when you slip out of sight, finish off whoever is frozen, tripped or nearly out, set up combos (ice, then the big one; juice, then the chili), and in teams help a teammate and go for the same target.
- **Not harder, only less silly:** aim, reaction times and how many go for you at once are as before, and nobody sees through walls.
- **A way marked as blocked opens again** after 25 s (it may only have been someone standing there).
- **Measured,** old and new bots mixed in the same matches: throws into a wall went from 8-14% to 7-9%. The new ones won more often in Classic in the restaurant (Medium) and the backyard (Hard) and in Hard team matches, and about as often on Easy, in Medium team matches and in King of the Utensil. They eat more often, and are still interrupted as often as before (about 1 meal in 8). Matches last as long as before (Classic on Medium: 227 s on average over 28 matches, 236 s over 25 with the old bots). Gone Rotten: the Fresh won 58 of 94 (with the old bots 60 of 99).
- **Your hands:** every food has its own throw (overarm, sidearm, a dart, a two-handed heave, a squeeze, a flick, a spin). In a super move both hands come in and really squash the food, with pulp strings between the palms. Food grows out of the hand it leaves, utensils are swung, chopped and pumped, a cheese shield is held up in both palms and jolts when it's hit, and bites are taken out of what you eat.
- **Everyone else:** legs and hips follow the way a Titan runs (sideways, backwards, turning on the spot), food is carried at the waist, a double jump is a somersault, a launch pad a star flip. Titans flail when they're sent flying, slip and get up properly, slap out flames, eat in three bites and win with one of three dances. Online players show all of it too: nothing extra is sent.
- **Smoother running:** only the splats in view are drawn, the shadows of things that don't move are kept, the glow takes one pass, and the heavy work is done before the fight (in the menu and the drop) instead of in the middle of it. A slow device now gets the full look with fewer pixels before anything is taken away.
- **Measured** on the test machine (no graphics card, so only the comparison counts), the same frozen scene from the same four views: High draws in 151 ms instead of 182, Low in 71 instead of 74. Not tried on a real phone or graphics card.

**Version 0.97: Gone Rotten, made over** (`src/rotten.js`, new; `src/arena.js`, `src/bots.js`, `src/human.js`, `src/net.js`, and small hooks elsewhere)

- **Why:** the Fresh could only run (nothing hurt the Rotten), and the Rotten played like everyone else. Games with a similar hunt give the hunted a way to fight back, give the hunters moves of their own, and end on a last stand or an escape.
- **Turning:** six seconds after everyone lands, two Titans (one in a small match) turn into the **Big Mould**. Only they get a warning first ("You feel funny...").
- **The Rotten can be burst:** they have health now. A burst one is back after about 5 s (a Big Mould 7 s), 28 m or more from the nearest Fresh.
- **Pounce:** a Rotten Titan's Dash is a leap where it looks, and landing on someone bites. A growl warns you; a pounce goes straight, so a dash to the side beats it.
- **Caught?** You get up Rotten where you fell, and pick what to come back as (1, 2, 3, a click or a tap): the **Leaper** (pounces twice as far), the **Stinker** (leaves a slowing stink cloud) or the **Lump** (slow, tough, hits hardest). You can change it every time you're burst.
- **Finding each other:** the Rotten see a pink scent trail behind the Fresh and get a pointer to the nearest one now and then. The Fresh hear a heartbeat, see mould creep in at the edge of the screen, and get an arrow to a Rotten Titan close by. A marker always points to the zone.
- **Zones pay:** a claimed zone lets out a cold breeze that throws back and slows the Rotten near it, and heals the Fresh inside and gives them 2 tomatoes. One Titan claims a zone in 10 s (was 13).
- **The fridge:** the fifth zone. It comes down out of the sky, and the Fresh win when they claim it.
- **The last one Fresh** gets full health, takes 40% less, hits 50% harder, runs a little faster, claims faster and never runs out of food. A golden light shows everyone where they are.
- **Looks and sounds:** green skin, yellow eyes, mushrooms on head and back, a hunched run with the arms out, a flat-out leap; a growl, a chomp and a gurgle, all made in code.
- **The last card** names who stayed Fresh the longest, the zone hero, the mould buster and the best hunter.
- **No endless matches:** from 1:40 on, zones fill faster and bites hurt more, bit by bit.
- **Measured** with bot matches: 56 on Medium over all three maps, 33 won by the Fresh and 23 by the Rotten, 2:05 long on average and 3:17 at most (0.96: 28 matches, 8 won by the Fresh, 2:04 and 3:18). On Easy the Fresh won 8 of 14, on Hard 4 of 10 (both just before that last change).

**Version 0.96: you can tell what's happening**

- **Who hit you:** a curved mark in the food's colour, with its icon, turns toward whoever threw it. The red flash over the whole screen is now a glow at the edges. Food flying at you gets a brighter trail, a near miss whizzes past, and homing food beeps faster as it closes in.
- **One clear splat moment:** a small chip under the crosshair says who you splatted, how many are left and what you earned, with one title above it ("LONG LOB 31 m", "REVENGE!", "BANK SHOT"). Messages wait their turn instead of printing over each other, and damage numbers stand beside the name plate.
- **Finding your way:** a blue bubble arrow with metres points to the nearest spot that's safe from the Soap Tide, and markers show the Golden Lunchbox and whoever carries its Legendary.
- **Sounds:** five splat sounds chosen by the food that lands, deeper hits for bigger damage, and your own sounds are never cut off by a busy fight. All of them are still made in code.
- **A match with a shape:** 3, 2, 1, "FOOD FIGHT!" as you land, "Top 3!", then "FINAL BITE: You vs …" with the last rival marked. The fight starts when the countdown ends, even if someone is still gliding, so the drop takes about 5 s (it was up to 10).
- **Winning and losing:** a gold card with a big cup and confetti, or a quiet dark card with your place. When you're splatted, the card says who did it, with which food, from how far, how much health they had left, and gives one tip against it.
- **Play again:** one tap (or Enter) on the last card. The front door has one big PLAY that starts your last mode, map and team size; "Choose mode" opens the rest, with shorter descriptions.
- **Code:** `src/drama.js` runs the countdown, milestones and end cards; `src/hud-css.js` holds the HUD's styles; the build now squeezes the page's styles.

**Version 0.95: better fights** (`src/combat.js`, `src/feel.js`, `src/lunchbox.js`, `src/bots.js`, `src/game.js`, `src/actors.js`, `src/utensils.js`, `src/foods.js`, `src/legendary.js`, `src/camfx.js`)

- **Food combos** (`combat.js`): SHATTER (hit a frozen Titan: +60%, 5 to 40), FLAMBÉ (chili on a Titan dripping with juice: +15) and POPPED (hit a Titan a blast sent flying, while they are in the air: +35%, 5 to 30). One per hit, and one on the same Titan every 3 s.
- **Winning a fight pays:** a splat heals 20% of your health over 2 s (bots 10%; 25 damage stops it) and refills stamina. If you did 40% of a Titan in the last 10 s and someone else finishes them, that is an assist: 8 coins and 20 health.
- **Fire is yours:** burning counts for whoever lit it (orange numbers, "roasted", a splat).
- **Weight:** a hit freezes the game for a blink that grows with its damage (offline only) and squashes who it hits. The camera never rolls.
- **Fairer soap:** the next circle is chosen when the wait starts, the edge never moves faster than 6.5 m/s, and food drops inside the next circle before it closes. Once fully closed it is twice as strong (two bots could out-eat it for ever). **Final Bite:** the last two sides hit 20% harder.
- **Bots:** without food 5% of the time instead of 40%. They take a moment to aim and get better the longer they see you, at most three go for you at once, each has a habit (keeps close, snipes, and so on), and hurt ones run and heal. A "!" over a bot: it has seen you; "?": it lost you.
- **The Golden Lunchbox** (`lunchbox.js`): once in every last-one-standing match a Legendary parachutes into the middle. Stand in the ring to open it; the holder glows.
- **Foods and utensils:** the tomato throws a little slower and is a little rarer; the cucumber, chili and cookie are quicker. The Knife's third slice into one Titan does less and a held trigger charges a carrot before each throw; the Blow Torch lights in 1 s (was 3); the Rolling Pin and Spatula hit harder after a bounce; the Blender splits berries into 3 droplets (still crooked).
- **Measured** (281 simulated Medium matches against 122 of 0.94): median length 232 s (233), splats on the player 6% fewer, damage taken 23% more, 8% of matches ended by the soap (24%). On Hard the carrot does 19% of all food damage (33%).

**Version 0.94: a new look** (`src/look.js`, `src/food-kit.js`, `src/food-models-a.js`, `src/food-models-b.js`, `src/utensil-models.js`, `src/world.js`, `src/map-backyard.js`, `src/map-restaurant.js`, `src/items.js`, `src/lite.js`, `src/main.js`)

Every food, every utensil and all three maps were built again. The rules have not changed: solid shapes, damage and speeds are the same. A few things moved: the kitchen's food spots, crumbs and stove timers, and the restaurant's kitchen pass now gets its four foods (they used to land inside each other in the middle of the buffet). On Low, the backyard is now seen as far as on Medium.
- **Light and colour:** the old picture was washed out: a film-style colour curve bleached reds and yellows. Colours now stay what they are, each map has its own painted reflections, scenery darkens softly towards its foot (`bakeAO`) and props sit in a soft shadow (`contactShadows`), on every graphics level.
- **Close up:** wood has grain, cloth has weave, stone and paint have speckle and lawns have blades (`detailed`), sharp under your feet and gone in the distance. It is one small shared picture, laid by position, so nothing stretches.
- **Food:** each food is one smooth closed shape with painted shading instead of a ball or tube with bits stuck on: a tomato with lobes and a stalk, a ridged banana, a carrot with rings and leafy greens, a can with a pull tab, cheese with real holes, a cookie with sunk chips, a pineapple with diamond scales, jelly you can see into. The slices and chunks show rind, flesh and seeds. Fruit glows a little at the edge of its shade (`juicy`).
- **Utensils:** all 18 and the six Legendary ones, rounded, with trims, end caps and something going on: fruit in the blender, an egg in the pan, toast in the toaster, fries in the basket.
- **Kitchen:** panelled cupboards with brass handles, a range hood and oven, a window over the sink with a garden outside, curtains, shelves of jars and mugs, turned table legs, a woven rug, a softer floor.
- **Backyard:** a deep blue sky with hills and neighbours, a house with roof tiles, shutters and window boxes, a picket fence, mown stripes, leafy trees, a grown-up picnic.
- **Restaurant:** green wallpaper with paintings and lamps, a panelled ceiling, lit bar shelves, folded cloths with a gold edge, an iced cake, city lights in the windows.
- **Splats:** a splat over a rounded edge is one patch from top to side (`stains.js`), runs off a board onto the counter below, lies straight on folded cloth, and runs up a round thing standing beside it (a dish cover, a mug) instead of smearing up it as a pale block. The slowest one takes about 10 ms to cut out on the test machine instead of 400 to 850.
- **Speed:** scenery is cut into squares and only what is in view is drawn, so most views have about as many triangles as 0.93. The new shading costs more per pixel: a full-quality frame takes longer than in 0.93 (measured on a software graphics card only), and the frame-rate governor steps in on slow devices. Materials share shader programs, so changing maps compiles far fewer of them, and first uses (the Blender, the Warp Carrot) no longer hitch.
- **Camera:** the last bit of roll when you are hit is gone.
- **Weak devices:** the simple shading now matches the full picture's brightness on each map, so the look does not jump when the frame-rate governor steps in.

**Version 0.93: the animation pass** (`src/human.js`, `src/actors.js`, `src/viewmodel.js`, `src/ultanim.js`, `src/fx.js`, `src/camfx.js`, `src/game.js`, `index.html`)

Everything a Titan does is animated now, not only the super moves.
- **Gait:** a walk swings loose arms with a little elbow; a run leans in, pumps bent arms, lifts the knees higher and pushes off the toes; the shoulders turn against the hips and the head stays level. In first person the hands trace a figure of eight with each step and roll a little with it, and the view sways side to side.
- **Jump:** going up the knees come up and the arms throw up with it; at the top the legs trail; coming down the arms go up and out to balance and the legs reach for the ground, toes up. The view pops a little on take-off; the hands lift and tip back, and float up a touch while falling.
- **Landing:** the knees give, the body folds forward and the arms swing out ahead, then it springs back up: harder from higher. The hands drop with the knees and come back up.
- **Throw:** the wind-up coils the body round to the right with the arm back and up, weight on the back foot, eyes on the target; the throw snaps the arm out straight, the body uncoils past square, the front foot steps in; then the arm sweeps down across the body and settles.
- **A hit:** a flinch away from where it came from, arms up to guard, a knee buckling, a rebound (stronger for a bigger hit). In first person the hands jolt.
- **Splatted:** flung up and away from whoever did it, tumbling head over heels and flailing, shrinking to a pop (0.6 s) instead of vanishing on the spot. The splat-out burst is a quick pop now, not a cloud.
- **Idle:** Titans breathe, shift their weight and look about, each to their own clock, and now and then toss what's in hand or roll their shoulders.
- **Eating:** a chew on each bite, and the banana gets shorter, bite by bite.
- **Dash:** arms trailing straight back, head forward, the back leg kicked up.
- **Super moves:** a cartoon impact star at the smack (first and third person); the hands shake the juice off after a clap; a twist into the shove; a touch more anticipation and a shudder through the body in third person; the first-person hand sits higher in view and tipped back a little, so the fingers show round the food.
- Quick moves (a landing, a flinch, a throw) blend faster, so they keep their snap.

**Version 0.92: flat splats on every surface, and on the Titans** (`src/splatart.js`, `src/stains.js`, `src/human.js`, `src/actors.js`, `src/game.js`, `src/world.js`, `index.html`)

- **No bumps:** splats are flat colour now. The bump map and the painted-in shading are gone; they still look wet, glossy by food, drying dull.
- **On every surface.** Before, splats only landed on the merged scenery. Now they also land on:
  - boxes printed on every side, such as the cereal boxes (they have several materials);
  - glass jars and cups;
  - props built as groups;
  - every copy of a repeated decoration (spice jars, plate rims).

  Rays fired across the kitchen land on something that takes a splat 99.8% of the time (98.5% before). Left out on purpose: the jump pads (they move), water, and the giant tomato that's smashed and grows back (a stain would hang in the air).
- **On the Titans.** Food that hits a Titan now splats on them too, on the side it came from: tomato on a shirt, grape on a shoulder, now and then a blueberry in the face. The splats are lumpy, with little drips running down and a wet shine.
  - They're held in the body's rest pose, so they stay put as the Titan runs and jumps.
  - Up to 6 at a time; they fade after about 16 s, and a fresh Titan is clean.
  - This is done in the Titan's own shader, with no extra geometry.
- **Round surfaces.** A splat on a can, a table leg or a fruit used to be squeezed into a narrow strip and cut off by a hard straight line where the surface turned away. Now:
  - It's measured round the curve, only in the direction the surface bends (a can curves round, not up), so it keeps its shape.
  - It fades out softly as the surface turns away, and near the edge of its reach.
  - Flat faces still fold a splat over an edge, down a counter's side.

**Version 0.91: much better animations** (`src/ultanim.js`, `src/viewmodel.js`, `src/human.js`, `src/actors.js`, `src/camfx.js`, `index.html`)

- **Super moves are animated like a cartoon now:**
  - each has a wind-up (both hands spread wide, fingers splayed, before a clap; a dip before a heave; pulled back to the chest before a shove);
  - a strike that speeds up into the hit;
  - a moment frozen on the impact (hit-stop) with a shudder through it;
  - an overshoot and a settle afterwards.
- **Fingers move:** each hand blends between the grip, splayed wide open and a fist. They open flat to clap, splay out as they reach for the carrot, curl round the can, flick open as a throw leaves the hand, and close again.
- **Wrists lag** behind fast moves and swing through as they stop. Both hands also lag a little behind a fast turn of the view and roll into it.
- **The impact:**
  - a flash and a ring of air at the smack;
  - a punch of the view (in for a clap, a hard nod down for a slam, a lunge for a shove), and a lean back into the wind-up;
  - a whoosh as the hands rush in;
  - juice dripping off both hands after a clap or shove;
  - drops of it splashing on the lens and running down (not with Camera effects: Off).
- **The food squashes and bulges** a little less than before, and the palm presses in as it squashes.
- **Third person, the whole body moves:** a crouch into the clap, a lunge into the shove, a dip, up on its toes and a deep crouch for the slam, the body shaking with the can. It's blended faster so the quick moves don't blur.
- **Everyday hand moves:**
  - a throw drives forward and down with a wrist snap, then swings back past where it was and settles;
  - a fully charged throw trembles;
  - switching food brings the hand up from below with a little overshoot, tosses the new food off the palm with a spin, and catches it with a squash;
  - the hand now cups the food's real underside (in view), not a loose box's size further down.

**Version 0.90: super moves acted out, juicier splats** (`src/ultanim.js` (new), `src/splatart.js` (new), `src/viewmodel.js`, `src/human.js`, `src/actors.js`, `src/abilities.js`, `src/stains.js`, `src/fx.js`, `src/net.js`, `index.html`)

- **Super moves, acted out** (`src/ultanim.js`): press Q and your hands do it, in first person (both hands), and your Titan's arms do it for everyone else, online too.
  - **Clap** (Juice Ball, Berry Spiral, Ice Storm, Sugar Rush): your other hand swoops in and claps the food flat between your palms. Juice, seeds, ice chips or crumbs burst out between them, there's a wet smack and a jolt of the view, the hands grind it once and spring apart, and the food wobbles back into shape.
  - **Thrust** (Tomato Dash, Flamethrower): both palms shove the food forward hard. The tomato squashes against them; the chili is held out bucking for as long as it burns.
  - **Slam** (Melon Smash, Spike Line, Jump Pad): both hands heave it up high and slam it down with a whump.
  - **Lift** (Teleport): the carrot is held up high, trembling more as it charges, with your other hand reaching to it. It ends when the teleport goes or a hit stops it.
  - **Shake** (Mega Jump): both hands shake the can like mad, then drive it down as you take off.
  - In first person, each forearm runs back to a point low behind you, so the arms always leave the view from below and never show their ends. A utensil in your left hand is put away for the moment.
  - Online, it's one small message (which food), so everyone sees it. NET_VERSION is 80.
- **0.90b, splat fix:** on some devices splats drew as red and blue squares with the splat on them. The pictures are now built straight from their pixels (no canvas copy in between), never cut away before the texture is read (a cut ahead of the read left some GPUs guessing the blur level), and never blurred past a sixteenth of their tile. They also looked odd in a pile: the painted-in white shine lines crossed over each other like crumpled plastic, and the evenly spaced spikes looked like stars. Splats are now irregular blobs with unevenly spaced splashes of very different lengths (longer to one side), rounded tips, a soft sheen on the thick middle instead of edge lines, a gentler bump, and less mirror-like gloss.
- **Juicier splats** (`src/splatart.js`, `src/stains.js`):
  - Every food's splat picture is goo now, not a stack of flat ovals: a core with lobes, splash fingers that taper to a drop at the tip, and loose droplets, melted together.
  - It's thick and dark in the middle and see-through at the thin edges, with a darker rim. Each food adds its own bits: tomato seeds and pulp, watermelon pips, blueberry and cucumber seeds, carrot chunks, banana mush, soda froth, and a chili's scorch with embers.
  - Each blob and drop has a glossy highlight painted in, toward the light, plus a bump map, so a splat looks wet. It's glossy by food (a tomato shines, a chili's scorch doesn't) and dries dull over about half a minute.
  - A new splat spreads out where it lands: it starts at a quarter of its size and splashes out to full size (and a touch over) in about 0.17 s.
  - The pictures are painted once at start-up (about 0.8 s on a slow machine) and kept for every map.
- **Juicier impacts** (`src/fx.js`): juice drops are smooth and round now, stretched along their flight (the faster, the longer). Liquid hits (tomato, watermelon, grapes, blueberry, jelly, soda, cucumber, the Juice Ball) also throw a crown of drops out sideways with a fine mist.

**Version 0.89: music, splat streaks, daily challenges and tips for new players** (`src/music.js` (new), `src/challenges.js` (new), `src/tips.js` (new), `src/game.js`, `src/main.js`, `src/fx.js`, `src/actors.js`, `src/items.js`, `index.html`)

- **Music** (`src/music.js`): a cheerful, bouncy soundtrack, played live on the Web Audio clock with no sound files (marimba, a plucky bass, bouncy drums, chord stabs and a whistly lead, scheduled a moment ahead so a slow frame never trips the beat).
  - The menu has a laid-back tune, and it starts at your first click or key.
  - A match tune builds with the match: drums, bass and marimba as you drop in; a backbeat, chord stabs and a bigger bass once the fight is on; then, at the end, the lead over a busier beat, a step higher. The end is the last 3 Titans, the last of the Soap Tide, the last minute in Squads and King of the Utensil, the last 2 pots, or the last zone or last Fresh in Gone Rotten.
  - It's quieter while paused, watching a reel, out of the round or on the winner screen, with a moment of quiet between tunes.
  - Settings, Music: Off, Low, Medium (the default) or High. Measured: no clipping, about −26 dB (menu) to −23 dB (the end of a match) at Medium, well under the sound effects.
- **Splat streaks:** splats in a row, each within 5 s of the last, get a callout across the screen with a rising fanfare (higher for a longer streak) and bonus coins: DOUBLE SPLAT! (+10), TRIPLE SPLAT! (+20), QUAD SPLAT! (+30), FOOD FRENZY! (+40). Splatting the Titan who last splatted you is REVENGE! (+15). It works online too.
- **Daily challenges** (`src/challenges.js`):
  - Three a day, the same all day on this device: one easy, one medium, one harder, picked from 15 kinds. Examples: splat 5 Titans, win a match, splat Titans with tomatoes, land direct hits, splat from 30 m away, get a double splat, dash, use super moves, deal damage, pick up food.
  - Each pays 35 to 180 coins the moment it's done, with a pop-up mid-match.
  - They count in matches vs bots and online, not in the Test World.
  - The card is on the main menu: top right over the live kitchen on a wide screen, in the menu on a phone. It shows progress bars and the hours until a new three.
- **Tips for new players** (`src/tips.js`): one short line at the moment it helps, each tip shown twice at most on this device and once a match, at least 9 s apart, never in the Test World. The most urgent come first:
  - the Soap Tide closing on you;
  - eat your banana when you're hurt;
  - dash when you're under fire;
  - how to throw, if you've landed and haven't;
  - how to pick up and switch food;
  - grab the utensil next to you;
  - your food's super move, if you haven't used one.

  The wording follows your controls (keyboard and mouse, or touch). Settings, Tips for new players: On or Off.

**Version 0.88: a calmer camera, a more crooked Blender, bots that find their way, and glitches fixed** (`src/camfx.js`, `src/afterimage.js`, `src/fx.js`, `src/game.js`, `src/utensils.js`, `src/nav.js` (new), `src/bots.js`, `src/actors.js`, `src/main.js`, `src/spectator.js`, `src/net.js`)

- **The camera effects, calmer** (they looked weird):
  - No more tilting of the horizon on everyday moves: the lean into a strafe and the roll on a dash, a splat and a throw are gone, and the tilt from a hit or a blast is much smaller.
  - The dash is a small pop of the lens. It used to lunge, lag behind and roll, and in third person the camera could end up inside a wall or a cereal box.
  - In third person the effects never move the camera, only turn it a little, so it stays clear of walls.
  - Smaller punches of the lens. It widens 3 degrees at a sprint (was 5) and 8 at most (was 13), and there's no hum.
  - Speed lines are thinner, fainter and further out, and only show from 20 m/s (knocked flying, a long fall; faint on a dash).
  - Afterimages fade as the camera comes close (a dash seen from behind left a pale blob over the view), and the dash's gust stays low.
  - Measured: every effect is about half what it was or less, and in third person the camera moves 0 m.
- **The Blender, more crooked:** 3 shots in 4 go crooked, by up to 9 degrees (was 1 in 3, by up to 4). The spread builds faster, to 26 degrees, and settles more slowly. Measured with 10 shots as fast as it goes: about 3 to 4 degrees off at first and 10 to 15 by the end (was 1 and 10), with 4 shots in 5 more than 3 degrees off.
- **Bots that find their way** (`src/nav.js`):
  - Each map gets a navigation grid of every spot a Titan can stand on (2 m cells: floor, counters, tables, boxes, can lids), built in about 6 ms. It links spots by walking, jumping up (a single jump to 4.4 m, a double to 8.4 m), dropping off, and spatula pads.
  - A bot plans its way with A* (about 1 ms) and follows it:
    - it takes shortcuts where the way ahead is clear;
    - it jumps where the way goes up (waiting for the stamina) and steps off where it goes down;
    - it walks to the middle of a pad when it wants to fly.
  - It plans again when the goal moves, every 2.5 s, after landing from a pad, and when stuck, marking the blocked spot so it finds another way. At most one bot plans in a game step, so there's no hitch.
  - Bots go straight for what they want at any height: an item on a box, a Legendary on the counter, a player up on the table, the soap circle up high. They used to walk to a random spatula pad when you were up high.
  - Measured on a course of the same 126 trips across all three maps (one bot each):
    - Overall: the old bots finished 58 (46%), the new ones 116 to 122 (92 to 97%) in the same 45 s, and 124 with 70 s.
    - Onto boxes and ledges: 1 of 36 before, 34 to 36 now.
    - Up onto counters and tables: 4 of 30 before, 27 to 30 now.
- **Glitches fixed:**
  - **Spatula pads:** stepping on a pad at the rim nearest a ledge launched you too low over the ledge's edge, so you fell back down. Two pads in the backyard and two in the restaurant did this, for players and bots alike. Every launch now flies the pad's arc from its middle, easing you onto it in the first moment of the flight.
  - **Main menu from the pause card:** the match behind the menu stayed paused, with bots frozen in the air under their napkins and the camera stopped.
  - **Highlight reels:** dash afterimages froze or flickered and the dash whoosh played twice. Replays now leave dash effects to the reel's own replay.
  - **Pausing during a dash:** afterimages and puffs piled up while paused, then burst out all at once on resume.
  - **Behind the pause card:** the camera kept shaking and speed lines kept streaming.
  - **Respawning:** a Titan splatted mid-dash skidded with a puff when it came back.
  - **Spectator camera:** its cuts zoomed instead of cutting (since 0.87).
  - **Camera effects Off:** abilities still punched the lens (Warp, Mega Jump, Tomato Dash, pads). Now Off is really still.
- NET_VERSION 79.

**Version 0.87: speed you can feel, and a juicy dash** (`src/camfx.js`, `src/afterimage.js` (new), `src/actors.js`, `src/fx.js`, `src/game.js`, `src/viewmodel.js`, `src/main.js`)

- **Speed:**
  - The view widens as you speed up: about 5 degrees at a sprint, up to 13 when you really fly (knocked flying, a jump pad, a Mega Jump, a long fall), easing back as you slow down.
  - Cartoon speed lines stream past the edges of the view when you go fast (from about twice a sprint: a dash, a long fall, knocked flying). They run out from the point you're heading for, in toward it when you fly backwards, up the screen as you fall; the middle of the view stays clear for aiming. White with a soft dark edge, so they show on the bright kitchen and in dark corners alike, with a light vignette. One quad with a small shader, drawn over the finished frame only while you're fast.
  - At the very fastest the view hums a little.
- **The dash:**
  - The lens punches out (about 8 degrees) and settles, the view lags behind the burst and catches up, rolls into a sideways dash and tips into a forward one, with a burst of speed lines and a jolt. (It used to be a flat 8 degrees wider, in first person only.)
  - **Afterimages:** a trail of see-through copies of the Titan in its colour, frozen mid-dash and fading out, on every dash: yours in third person, the bots', and online every player's (from their dash flag). Each copy shares the Titan's body shape with a frozen copy of its skeleton: one small draw, from a pool of at most 28.
  - A gust of air kicks back from the feet, the Titan squashes as it pushes off and leans hard into the dash whichever way it goes (sideways too), puffs trail behind it, and it scuffs up dust with a little squash when it brakes on the ground.
  - A beefier sound: a kick-off thump under a whoosh that sweeps past, a swish on top, and a scuff as it stops. Other players' dashes are heard online now too.
  - In first person the arm pumps back and down with the burst.
- All of it on the camera follows Settings, Camera effects (Full, Reduced, Off), and none of it moves your aim. The lens kicks are no longer smoothed away (they're added after the lens eases to its zoom), so every punch of the lens since 0.86 lands harder too.

**Version 0.86: the soap washes splats off exactly, a camera with feel, and 12 bugs fixed** (`src/stains.js`, `src/surface.js`, `src/world.js`, `src/camfx.js` (new), `src/game.js`, `src/actors.js`, `src/fx.js`, `src/foods.js`, `src/main.js`, `src/input.js`, `src/arena.js`, `src/potwars.js`, `src/net.js`)

- **The Soap Tide washes food off, to the pixel:** whatever part of a splat lies outside the safe circle is gone, cut cleanly along the soap's edge, so a splat half under the soap is half erased (walls and counters too). The puddles (soda, melted cheese, ice rinks, Juice Balls) wash off the same way, and where they're washed they no longer slow you or slide you (a map's own spills stay). The circles only shrink, each inside the last, so what's washed stays washed until the next round; a highlight reel shows the stains as they were at its moment. (In the splat shader: a clean, anti-aliased cut, no extra cost.)
- **Camera effects** (`src/camfx.js`), layered on the camera after it's placed, so **your aim never moves** (measured: the aim follows the steady camera every frame, through the heaviest shake):
  - **Smooth shake:** hits, blasts and big moves shake the view with layered waves, a little turn, roll and move (it used to be random jumps of the camera's position).
  - **Kicks on springs** that overshoot a touch and settle: a throw lunges the view after the food, more for heavy foods and full charges, barely for rapid fire (a cucumber rocket or a carrot shot snaps it back instead); a hit you land thumps the lens; a hit you take knocks the view away from whoever threw it; a blast pushes it away; a hard landing dips it (a jump a little, a drop from the sky a lot); a dash rolls into it.
  - **Leans:** a slight roll into a strafe; the lens opens up when you fly fast (knocked flying, a jump pad, a Mega Jump).
  - **Splats you land:** the lens punches in and the view rolls; offline the moment goes into slow motion (a third of the speed, easing back over 0.4 s; the splat that wins the match longest, 0.9 s; your own splat too). Online the match can't wait for you, so no slow motion there.
  - **Settings, Camera effects:** Full, Reduced or Off (a still camera), remembered.
- **Bugs fixed:**
  - Some splats never showed, mostly on slower devices: the game runs up to 3 steps a frame there, and a second upload of new stains before the frame was drawn replaced the first one's.
  - A soda can that hit someone directly turned screen shake off for the rest of the session (since 0.57 it passed the Titan it hit where the shake strength goes).
  - Online, after a "New vote", the next match's first round ended almost at once and went back to the lobby: rounds count from 0 again, so the old votes counted again.
  - V dashed as well as switching the view (C is the dash).
  - King of the Utensil: each later match dropped the previous matches' Legendaries too, up to all 6.
  - Online, a slow join that finished after you'd gone back (or started a match vs bots) pulled you into the room anyway; now it's cancelled.
  - Cooking Pot Wars online: bringing the same team's pot home again in a later round was refused by the host (and the pot came back 3 s later).
  - On touch screens, King of the Utensil's Drop button never showed online.
  - Online, when the host left mid-match, the new host played the lobby's votes instead of the match (with "Surprise me", on a different map from everyone else), and "new round in 3 s" took 9.
  - Pressing Play within 1.4 s of being splatted: the old match's end card or winner screen popped up over the new match (and hid the touch controls).
  - King of the Utensil online: two players with the same name both won.
  - A player's name in the "older/newer copy of the game" banner went into the page unescaped.
- NET_VERSION 78.

**Version 0.85: the Cucumber flies straight, charges, swings, and looks the part** (`src/foods.js`, `src/viewmodel.js`, `src/human.js`, `src/actors.js`, `src/game.js`, `src/abilities.js`, `src/main.js`)

- **Dead straight:** no drop at all any more; it goes exactly where you aim (and bots aim at it that way).
- **A charge like the carrot's:** hold to charge (1.2 s). A quick flick is a slow rocket (15 m/s) with a small blast; a full charge flies at 44 m/s with the full blast (a 3.5 m blast at no charge up to 5.5 m, 24 up to 45 damage). While you charge, your view zooms in a little and you walk a bit slower (the carrot does both, more). Measured on a dummy 12 m away: 27 damage flicked, 39 half charged, 51 fully charged.
- **A real bat swing:** the Bat Swing now has its animation. In your own hands the cucumber comes up on the right, then whips level across your view to the left. Your Titan winds up two-handed over the shoulder, twists and swings round, and everyone else online sees it swing (a new 'bw' event).
- **Looks like the other foods:** built like them: a smooth, glossy, gently curved cucumber (a tapered tube, like the banana), the tomato's and carrot's leaf green at the stalk, a few soft bumps and a little yellow flower at the end; its icon shows it lengthwise, like the carrot's and the banana's. (0.84's was a striped, speckled, textured one that didn't match the rest.)
- NET_VERSION 77.

**Version 0.84: the Cucumber, fixed and in the game's style** (`src/foods.js`, `src/fx.js`, `src/stains.js`, `src/utensils.js`, `src/legendary.js`, `src/projectiles.js`)

- **Fixed: utensils made it a rocket barrage.** Every utensil that cuts food into pieces turned one Cucumber into several whole rockets, each a full blast that hurt the thrower too: 3 per throw with the Knife (39 in 3 s held down), 7 with the Blender, 5 with the Spoon, and the Legendary Grater rained them. Now a cut Cucumber is **cucumber slices**: little coins of cucumber that hit for 9 and pop with juice (measured: Knife 3 slices, Grater 8, Spoon 5, Blender 7, no blasts). Mixed into another food with the Mixer it adds a slice's pop, not a rocket. The Legendary Oven Mitt fires it as 2 straight rockets (was 4).
- **Fixed: smoke in your face.** Throwing one put big grey smoke clouds right over your own view. Gone: it leaves your hand with a small squirt of juice.
- **In the game's style:** every food bursts in its own juice, so the Cucumber does too. Its blast is now a pickle-juice burst (green juice everywhere, chunks of rind and flesh, seeds, a green mist and a quick green pop) with a green shockwave and a big pickle-juice splat on the floor, instead of a fireball and dark smoke. In flight it twists along its length like a dart and trails fine droplets of juice. Same blast size, damage and self-damage as before.
- **A real cucumber:** slimmer and tapered, glossy, dark green with faint lighter stripes and speckles, little pale bumps, a yellow flower end and a stalk (it was a plain capsule with dots, more like a pickle).
- NET_VERSION 76.

**Version 0.83: a crooked Blender, a rapid Knife, a milder Chili, and the Cucumber** (`src/utensils.js`, `src/actors.js`, `src/foods.js`, `src/game.js`, `src/abilities.js`, `src/bots.js`)

- **Blender:** its shots aren't dead-on any more. About 1 in 3 goes a little crooked (up to 4°), and shots in quick succession build up a spread, up to 17° off, that settles about 3 s after you stop. Up close it still hits; at mid range a stream of shots sprays. Measured, 10 shots as fast as it goes: from about 1° off at first to 10° by the end.
- **Knife:** hold the throw button to rapid-fire (no charging up with a Knife in hand): 13 throws of 3 slices in 3 s.
- **Chili Pepper:** a hit does 7 damage (was 15); it still sets them on fire, which burns on afterwards.
- **New food, the Cucumber** (a rocket launcher; on the floor now and then, 2 to 4 at a time):
  - **Throw:** a rocket that flies straight at a medium speed (30 m/s) with a smoke trail and a little flame, and explodes where it hits: a 5.5 m blast of up to 45 damage (plus 10 on a direct hit) that throws everyone in it; a fireball, smoke and flying cucumber bits. **It hurts you too** if you're in the blast (half the damage, and it throws you: a rocket jump that costs health). Measured: 52 on a direct hit; one at my own feet took 19 of my health and threw me 6.5 m.
  - **Alt, Bat Swing (3 s):** swing it like a baseball bat: whoever is right in front of you (3.5 m) takes 16 damage and flies, about 30 m: "HOME RUN!". Online too (the hit goes to the other player's game).
  - Bots use it: rockets from 10 m out (never up close), the bat when someone is right next to them. It works with the utensils as a firm food.
- NET_VERSION 75: everyone in a room needs this version.

**Version 0.82: touch controls after a rematch, and steadier joining** (`src/main.js`, `src/p2p.js`, `src/net.js`)

- **Touch controls:** online, the winner screen hid the touch controls, and when everyone voted to play again the next round started without bringing them back (only pressing Hide on the winner screen did). Now they come back when the new round starts and when you drop in. Checked: two touch-screen players in a room, a round ended, both voted Play again: before, no controls in round 2 for either of them; now both have them.
- **Joining a room (the public game page):** one failed try at reaching the free matchmaking server (slow to answer, a blip on the line) used to end it at once with "couldn't reach the free matchmaking server". Now it keeps trying for 30 s, saying "Still connecting… (try 3)", and only then says what to do (wait a minute, or try another network: school and work networks often block it). Checked against a server that refuses every connection: before, it gave up after 0.6 s; now after 10 tries in 32 s.
- **Backup relays:** for players whose networks won't allow a direct link (often school networks, which may only allow web ports), the game also tries PeerJS's relay over TCP and a second free public relay (the Open Relay Project) on ports 80 and 443. These couldn't be tried from the test machine (it can't reach outside servers), so this is untested against the real services.

**Version 0.81: no rot spreading; same-colour health bars only in Gone Rotten** (`src/arena.js`, `src/hud.js`, `index.html`)

- **The rot no longer spreads:** after the 2nd and 4th zone nobody turns Rotten any more. The rest of 0.80 stays (13 s zones, a Rotten Titan in a zone drains it, empty zones fade faster, a smaller shove and slow on the Rotten). With 2 imposters in a full kitchen, bot matches came out even (the Rotten 4 of 8, the Fresh 4).
- **Health bars:** back to each Titan's own colour (teams in team colours) in every mode, except Gone Rotten, where every bar is the same red, so the bars don't give anyone away.
- NET_VERSION 74 (the host's rules changed).

**Version 0.80: Gone Rotten is harder for the Fresh, and every health bar is the same colour** (`src/arena.js`, `src/game.js`, `index.html`)

- **Harder for the Fresh:** a zone takes 13 s to claim alone (was 12); a Rotten Titan standing in it now drains the claim instead of only pausing it; an empty zone fades twice as fast; food shoves the Rotten back less and slows them for less time. And **the rot spreads**: after the Fresh claim their 2nd and their 4th zone, one more Fresh Titan at random turns Rotten ("caught the rot"), so doing well brings more hunters.
- **Balance, checked with bot matches (12 Titans, 2 imposters):** the Rotten won 7 of 8; the Fresh usually got 2 to 4 zones before the last of them was caught, and the one Fresh win ended with 4 left. (People dodge better than bots, so expect a few more Fresh wins.) Tried on the way: three imposters from the start won every match for the Rotten (the Fresh got at most 4 zones), so it stays two, with the rot spreading as the zones fall.
- **Health bars:** the bar over every Titan's head is the same red in every mode (it was each Titan's own colour: green for the Rotten, pink, purple...).
- Online checked again (both players see the same imposters, zones and spread). NET_VERSION 73.

**Version 0.79: a new mode, Gone Rotten** (`src/arena.js`, `src/game.js`, `src/bots.js`, `src/net.js`, `src/hud.js`, `src/main.js`, `src/actors.js`)

- **The idea:** a hidden-role chase. Everyone drops in as usual; once everyone has landed, one Titan (two when there are 8 or more) turns **Rotten**: an imposter. Everyone else is **Fresh**. A banner tells you which you are, and the kill feed says who went Rotten.
- **The Rotten:** glow mouldy green and give off a green stink, run 15% faster and hit 70% harder, and **can't be splatted**: food only knocks them back and slows them for a moment ("BONK!"). A 🦠 marks them on the scoreboard.
- **The Fresh:** run, and claim zones. A Fresh Titan who gets splatted comes back 3 s later as Rotten too.
- **Zones:** one at a time, somewhere on the floor, under a tall beam of light you can see from anywhere, with a ring on the floor. Stand in it to claim it: 12 s alone, quicker with more Fresh in it (up to twice as fast). It fills green as it's claimed; a Rotten Titan in it stops the claim (it turns red); left empty it slowly fades. Once claimed, a new zone appears somewhere else, far away. A zone nobody has worked on for 45 s moves (no camping it forever).
- **Winning:** the Fresh win when they've claimed 5 zones; the Rotten win when nobody Fresh is left. No clock. The top bar shows the zones claimed, how many are still Fresh and the zone's progress; the winner screen says which side won.
- **Bots:** Fresh bots head for the zone and run when a Rotten Titan comes close (they still throw food to knock them back); Rotten bots hunt the nearest Fresh, whoever is claiming the zone first.
- **Online too:** pick it in the online modes or vote for it in the lobby. The host picks the imposters and keeps the zone; every player's game says when their own Titan turns Rotten. (NET_VERSION 72: everyone in a room needs this version.)
- **Checked:** bot matches end both ways (the Fresh won 3 of 5 test matches, the Rotten 2; 2 to 3 minutes each); online, two players saw the same imposters, zones and claims, a splatted player turned Rotten on both screens, and both saw the Rotten win at the end. Classic and Squads still play as before.

**Version 0.78: the Locker is never empty after a match** (`src/main.js`)

- Starting a match hid everything in the Locker (the preview, your skins, the boxes) and nothing showed it again, so after your first match the Locker was only its title until the page was reloaded: it looked like it worked sometimes and not others. Opening the Locker now always shows it. Checked: open the Locker, play a match, quit to the menu, open it again: empty before the fix, all there now.

**Version 0.77: a much more exciting box opening** (`src/main.js`, `src/fx.js`, `index.html`)

- **It drops in:** the box falls onto the screen and bounces, wiggling until you tap it.
- **You crack it:** tap the box (or press Space) three times. Each tap squashes it, draws a glowing crack, sprays sparks and lets out more beams of light, with a crack sound that gets higher each time. It cracks by itself if you wait.
- **The light hints at the rarity:** the first crack always glows green; the next ones climb toward what's inside (blue, purple, orange), and the last one is the real colour, a cycling rainbow for a Mythic.
- **Big ones make you wait:** for a Legendary or Mythic the room goes dark, the box trembles, the beams flicker and a sound rises for a second.
- **The burst:** the lid flies off spinning, a flash in the rarity's colour, the screen shakes, a shockwave ring, and confetti and sparkles explode across the screen (more for rarer skins).
- **The reveal:** your actual 3D Titan in the new skin pops out of the box on the turntable, waving, on spinning rays of its colour, with a shine across it. The name slides up, the rarity is stamped on, NEW! pulses. A fanfare plays that is bigger the rarer it is, and Legendaries and Mythics keep twinkling.
- **Duplicates:** the coins back fly from the box into the coin counter, which counts up coin by coin.
- Checked on desktop and phone-sized screens: tapped, untapped (it opens by itself), a Mythic, a duplicate Mythic, closing (the turntable goes back to the Locker); no errors.

**Version 0.76: skin boxes, Blooket style, and 12 new skins** (`src/skins.js`, `src/coins.js`, `src/main.js`, `index.html`)

- **Boxes, not shop prices:** the Locker's Snack Pack (buy a skin, or the pack for less) is now three skin boxes. Each costs the same every time (Snack Box 350 coins, Garden Box 400, Bakery Box 400) and gives one of its six skins at random. Every box lists its skins with their chances (by rarity: Uncommon 31%, Rare 21%, Epic 10%, Legendary 4%, Mythic 1.6%; the Snack Box has no Mythic) and how many you've collected; tap one to try it on. A skin you already have pays coins back instead (60 to 400 by rarity, never more than a box costs). A box you've completed can't be opened again, so no coins are wasted. Skins you bought before are still yours.
- **The opening:** the box shakes (longer, and glowing in the skin's colour, for an Epic or better), bursts open, and the skin turns up on spinning rays of its rarity's colour (a rainbow for a Mythic), with NEW! or the coins back. Tap to hurry it. Then wear it, open another, or close.
- **A new rarity, Mythic,** with a rainbow label.
- **12 new skins:**
  - Garden Box: Carrot Captain and Corn Cob Kid (Uncommon), Pumpkin Patch (Rare: a carved pumpkin head with a candle glow), Mushroom Mage (Epic), Pineapple King (Legendary) and Rainbow Root (Mythic: a glowing radish crown, rainbow leaves and a rainbow arc).
  - Bakery Box: Croissant Cowboy and Cupcake Cutie (Uncommon), Bagel Baron (Rare: a top hat on a sesame-bagel brim and a monocle), Gingerbread Guard (Epic), Cake Royale (Legendary: a three-tier cake crown with lit candles) and Cosmic Cookie (Mythic: a giant cookie halo ringed like a planet).
- Bots wear the new skins too.
- **Checked:** the odds add up to 100% in every box, and 100,000 simulated openings per box came out at those odds. Opening, duplicates, the Mythic reveal and wearing were all tested on desktop and phone-sized screens.

**Version 0.75: "Direct hit!", and no more invisible Titans in the highlight reels** (`src/highlights.js`)

- **Direct hits:** a hit on the head is now called a direct hit in the highlight reels ("Direct hit!", "Direct hit -96", a play's kind), instead of a headshot.
- **Splatted Titans vanishing just before the hit (online):** a reel remembered the last moment a splatted Titan was still standing by its place in the recording. Online the match goes on under the reel and keeps dropping the old parts of the recording that no play needs, so that place soon pointed at a later moment, when the Titan was already gone: they disappeared as the food flew in (or stood in the wrong spot). It now keeps the moment itself. Checked: two players and the host's bots, the host watching the round's reel: 11 frames of a bot gone on screen before, none now.
- **Players who left the room:** their Titan was taken out of the scene when they left, so every replay of that round showed them invisible. The reel now puts them back while it plays and takes them out again after. Checked: Bob plays, leaves, Alice watches the reel: invisible in 965 frames before (141 of them on screen), shown in all now.
- Checked too: offline reels after a 90 s bot match, and online Squads: no Titan missing.

**Version 0.74: one steady aim line** (`src/game.js`)

- **Always one line:** the Knife's fan of three (and any volley) now shows a single line, down the middle.
- **No more shaking on fast turns:** the dots used the aim from the frame before while the hand used the camera of this frame, so a quick turn dragged them sideways, and they were spaced by time so they jumped about as the path got longer or shorter. Now the line is aimed from the view about to be drawn and its dots sit at fixed distances along the path, so they slide smoothly with your aim. Checked with a fast 230°-a-second turn at uneven frame rates: the dots used to wobble about 11 pixels on screen from frame to frame, now 0.
- **Longer straight shots:** up to 60 dots, spaced wider for fast throws, so an Oven Mitt shot or a ricochet shows more of its path. Still checked against real flights: 0.1 to 0.5 m off on average.

**Version 0.73: the yellow aim dots follow the real flight, utensil and all** (`src/game.js`, `src/utensils.js`)

- **What changed:** the dotted aim line used to draw a plain lob for every utensil, so with an Oven Mitt, a Rolling Pin or a Mortar & Pestle the food flew somewhere else. Now, while you charge, the game does a silent practice throw of the food in hand (nothing is thrown, used up or heard; no "too hot" chili, no cookie lost, no shield dropped) and bends it the same way the utensil will: faster and flatter with the Oven Mitt (only when its power throw is ready), a high lob that drops right on your aim with the Mortar & Pestle, dead straight with the Legendary Oven Mitt, floor bounces with the Toaster, wall ricochets with the Rolling Pin and Spatula, a fan of three with the Knife, short shreds with the Grater and Spoon, slower with the Whisk and the Ice Cream Machine, a mid-air pop with the Popcorn Popper.
- **When it shows:** lobbed foods (tomato, ice, soda) always show it; straight throws (carrot, cheese, melon...) show it when the utensil in hand changes their flight. Plain lobs still show only the first half of the arc; bouncing, ricocheting and straight shots show their whole path. Streams (the Legendary Blow Torch and Blender) and the peel have none.
- **Checked:** for 11 food + utensil pairs, each dot was compared with where the food actually flew afterwards: on average 0.1 to 0.5 m off, at worst 1.3 m (a toaster bounce) and 2.3 m on a 200 m carrot ricochet.

**Version 0.72: the Legendary utensils fire the right way in the highlight reels** (`src/legendary.js`, `src/highlights.js`)

- **Blow Torch and Blender:** a replayed flame cone or juice beam used to point wherever the Titan was aiming *now* (when the reel played), not where they aimed in the play: it could point the opposite way. The reels now record each stream's aim, how far it reached (to the Titan or the wall it hit) and the Blender's ramp, up to 30 times a second, and replay exactly that. Checked: a beam and a cone held on a Titan, then the thrower turned round before the reel: the replay pointed 3° off the Titan they hit (it was 176°).
- **Oven Mitt:** a replayed shot draws its tracer again, along the way it flew.
- **Grater:** its rain clouds are in the reels now (where they drifted, following their Titan), raining over the replay; before, the raindrops fell out of an empty sky.
- (The Ice Cream Machine's freeze waves and the Popcorn Popper's cascades already replayed as they happened.)

**Version 0.71: a "food only" place in the utensil kit** (`src/utensils.js`, `src/hud.js`, `src/input.js`, `src/net.js`, `src/sandbox.js`, `index.html`)

- **Choose no utensil:** once you carry a utensil, the utensil bar gets a fourth place, an open hand (key **9**): your utensils go away and you throw just the food, plain. **R** comes round to it after your last utensil (knife, spoon, whisk, food only, knife...); on a phone the utensil plate has the open hand as one of its places (turn or tap to it). Picking a utensil (6–8) takes it back in hand. A toast says *Food only: no utensil*.
- With food only, a utensil you pick up goes in an empty slot and stays put away (it doesn't jump into your hand); with the kit full, one lying on the floor stays there (a toast says to take one in hand to swap it). A Legendary still goes straight into your hand, in place of the utensil you held last.
- Online the others see your hands empty; spectators see no utensil highlighted. Online version 71.
- Tested on desktop (9, R round the kit and back to food only, a tomato thrown with no utensil, a Grater left on the floor with a full kit) and on a phone (the utensil plate has 4 places: knife, spoon, whisk, food only).

**Version 0.70: a winner screen after every match, and the highlights only if you want them** (`src/main.js`, `src/game.js`, `index.html`, `src/net.js`)

- **The winner, big and clear, in every mode:** when a match (online: a round) ends, a winner screen comes up over the kitchen: a trophy, the winner's name or team in their own colour (dark colours lifted so they read), how they won (*The Last Bite Standing*, *The last team standing*, *The last pot standing*, *7–4 in team splats*, *King of the Utensil · 6 splats*, or *It's a draw!*), the winning team's Titans with their splats, the top 3 splatters on a little podium (🥇🥈🥉), and your own result with the coins you earned (*🎉 You won! · +159 coins*), with confetti in the winner's colour. Checked in Classic (solo and Duos), Chef's Choice, Cooking Pot Wars, Squads and King of the Utensil.
- **The highlight reel is your choice:** it no longer plays by itself. The winner screen has **▶ Watch the highlights** (H) when there are any (and *Your highlights* vs bots), or **Continue** (Enter) to the end card. Online the winner screen carries the vote too (**Play again** Y / **New vote** N, live counts, GG) and **▶ Watch the round highlights**; anyone watching keeps the next round waiting (even when everyone has voted) until they finish, at most 32 s more. After the reel you're back on the winner screen while the vote is open. **Hide** puts the vote back in the bar at the top.
- Tested online with three players: the winner screen with the vote on all three (no reel started by itself), Bob chose to watch the highlights, all three voted to play again and the rematch waited for Bob, then began the moment he finished, closing the winner screen everywhere. Online version 70.

**Version 0.69: a friendlier room lobby, and a vote after every round** (`src/net.js`, `src/game.js`, `src/main.js`, `index.html`; the research behind it: [docs/lobby-research.md](../docs/lobby-research.md))

- **Create a room in one click:** Play online has **Create a new room**, which makes a fun code nobody else is on (*fizzy-tomato-92*) and goes straight in. The starting settings are tucked away (optional: the lobby votes on the game).
- **Invite friends:** the lobby shows the room code big, with **Copy invite**: on the public game page a link that opens the game with the code filled in (`#room=...`); on claude.ai, where only people the game is shared with can play, the code to type.
- **A clearer lobby:** it says who you're waiting for ("waiting for Cara"), names why it's starting ("Everyone is ready!", "Most of you are ready", "The host started it"), the host's button reads **Start** when everyone's ready and **Start anyway** when not, and the last 5 seconds tick.
- **Nobody holds the room up:** with 3 or more in the room and most of them ready, the match starts in 30 s (still 5 s once everyone is).
- **Surprise me:** vote for a surprise mode or map; the host picks one when the match starts (not the one just played, if there's a choice).
- **Quick chat:** one-tap messages under the chat (👋 Hi!, ✅ Ready!, ⏳ Wait for me, 🔥 Let's go!, 🍅 Food fight!, 😂): the easy way on a phone.
- **After every round: Play again?** A bar at the top: **🔁 Play again** (Y) or **🗳️ New vote** (N), with live counts, and **GG**. The next round starts as soon as everyone has voted (else after 12 s, longer while someone watches the round's highlights). More votes for a new vote than to play again takes the room back to the lobby, where everyone readies up again; otherwise it's a rematch with the same settings (votes cast in the lobby card during a match count when you're back in the lobby). The mouse is freed when a round ends, so you can click.
- Tested with three players in a test room: created a room, two joined by its invite link (the code filled in, Play online open), a surprise map, quick chat, 2 of 3 ready started the 30 s countdown "waiting for Cara", the third made it 5 s; after the round all three voted (2 play again, 1 new vote) and the rematch began 2 s into the break with the same settings; then 2 new votes to 1 took everyone back to the lobby. Online version 69.

**Version 0.68: a lobby for every online room** (`src/net.js`, `src/game.js`, `src/main.js`, `src/hud.js`, `src/input.js`, `index.html`)

- **Meet in the lobby first:** everyone who joins the same room code lands in the room's lobby instead of straight in a round. The lobby lists who's there (the host, their team, ready or not), and nobody has to pick the same settings any more.
- **Vote on the game:** everyone votes on the mode (Classic, Chef's Choice, Pot Wars, Squads, King of the Utensil), the map, the team size (Solo, Duos, Trios, Quads) and the bots (none, easy, medium, hard). The option with the most votes wins (each shows its count, the winner is outlined); a tie keeps what was winning, else the host's vote. Press your vote again to take it back. With no votes the host's menu settings are used. Votes count for every round after: change them during a match and the next round plays what they say then.
- **Pick your team in the lobby:** the teams of the winning mode and size, with who picked which; Squads sides can be picked too (the host keeps you there while it has room, up to 6).
- **Chat:** a chat box in the lobby, and in a match press **Enter** to say something (Enter sends, Esc cancels); what others say shows in the feed. Plain text only, up to 140 characters, at most 5 messages every 4 s from one player.
- **Ready up:** pick 3 foods (and a utensil) and press **Ready**. The match starts by itself 5 s after everyone is ready, or 3 s after the host presses **Start now** (anyone not ready watches and can drop in). During a match the host can take **everyone back to the lobby** (from the pause menu's **Lobby & chat**, which anyone can open to vote and chat). Players who join mid-match get the card to drop in, as before.
- Tested with three players in a test room: votes (Squads on the Backyard with hard bots won 2–1), team picks carried into the match, lobby and in-match chat (HTML shows as plain text), the countdown only once all three were ready, back to the lobby and Start now. Online version 68 (older copies are told to reload).

**Version 0.67: a much better Legendary Grater** (`src/legendary.js`, `src/utensils.js`, `src/net.js`)

- **Clouds hunt:** a cloud that lands near someone (within 7 m) goes after the nearest enemy, not just the Titan it hit, and follows at 6.5 m/s (was 4): faster than a walk (5.6), still slower than a sprint (8.5), so you can get out from under it if you run.
- **Harder, soaking rain:** each drop does a bit more (0.55 of the food's damage, was 0.5), every drop that hits slows you a little for a moment, the rain starts sooner (0.15 s after the cloud forms, was 0.3) and falls a little thicker in the middle, where whoever it's following is.
- Tomato on still Titans: one at 10 m splatted in 4.7 s (was 6.4), 200 to one at 30 m in 5 s (was 98), 690 to a group of four in 5 s (was 520). A bot's Grater against you over 8 s: standing still 323 (was 144), strafing 337 (was 115), sprinting in a zigzag 227 (was 87). Online version 66.

**Version 0.66: bots are worse with the Legendary Blender, and freezing or jelly costs you its ramp** (`src/bots.js`, `src/legendary.js`, `src/net.js`)

- **Bots aim the Blender like people do:** their beam swings after you at a human pace instead of sticking to you, wobbles, starts a moment after they spot you, and their ramp only waits 0.6 s off you before it starts over (yours waits 3 s). Damage a bot's Blender does to you in 8 s (an average of 3 tries): standing still 428 (was 864), strafing side to side 240 (was 931), sprinting in a zigzag 68 (was 940). Keep moving and it can't ramp up.
- **Frozen or jellied, the ramp is lost:** if you're frozen (ice, the Ice Cream Machine's wave) or stuck in jelly while holding a Legendary Blender, its ramp drops straight back to the start ("Blender ramp lost!") and can't build again until you're free. Online version 65.

**Version 0.65: the highlight reels put carrot snipes first** (`src/highlights.js`)

- A carrot is aimed all the way, so a carrot snipe (a hit from 30 m or more) now scores 30 more and ranks with the splats when a reel picks its plays; a chili or cookie homes in on its own, so their snipes score 25 and 15 less (unless a Legendary Oven Mitt fired them dead straight). Checked with a match's worth of made-up snipes: of four chili snipes (longer, harder-hitting) and three carrot snipes, the reel took all three carrot ones, ending on the best, and no plain chili snipe (a chili snipe that splats someone still shows, as every splat does).

**Version 0.64: the Toaster's push back can't run away any more** (`src/utensils.js`, `src/net.js`)

- In 0.63 every throw added its push on top of the last, and a push stops your feet gripping the floor for a moment, so quick throws snowballed: 3 s of tomatoes as fast as they go shot you back 106 m, at 99 m/s, and held blueberries reached 15 m/s.
- Now a throw only tops your backward speed up to 7 m/s (a sprint is 8.5), with a little hop when you're on the ground, at most one pop every 0.5 s; held blueberries are a gentle drift, up to 2.5 m/s. Measured over the same 3 s: tomatoes 16 m back at 7 m/s at most, blueberries 6.6 m at 2.5 m/s, carrots 9 m. Online version 64.

**Version 0.63: no more Microwave or Colander, and the Toaster pops you back** (`src/utensils.js`, `src/utensil-models.js`, `src/utensil-art.js`, `docs/utensils/build.mjs`, `src/net.js`)

- **The Microwave and the Colander are gone** from the game: no more delivery boxes, pickups, loadout picks, Test World buttons or bot kits with them (a remembered loadout pick of either falls back to none). 18 everyday utensils and 6 Legendary ones now. Their art stays in the utensil docs; the game's build leaves it out.
- **The Toaster pops you back:** every throw now hops you backward, away from where you aim, like toast popping out of a toaster (it was the Colander's recoil): about 4.8 m back and 0.8 m up from one tomato, a steady push (about 2.7 m a second) while firing blueberries. Its food still bounces twice, splashing and scorching. Mind ledges. Online version 63.

**Version 0.62: Popcorn Popper minis burst on the floor, faster Grater rain, a Legendary Oven Mitt for every food** (`src/legendary.js`, `src/utensils.js`, `src/net.js`)

- **Legendary Popcorn Popper:** every mini bomb now lands on the floor and bursts there (no more bursting in mid-air on a fuse); a mini that hits a wall drops down it to the floor first. Measured: all 90 minis of a cascade burst at floor height, out in the open and against a wall. The rings were pulled in a little so they still land among the Titans: tomato, one at 10 m splatted in 4.0 s (was 4.6), 630 to a group of four in 5 s (was 550).
- **Legendary Grater:** the rain falls much faster (34 m/s, was 20, and heavier), so it hits almost as soon as it leaves the cloud. Tomato: one at 10 m in 6.4 s, 520 to a group of four in 5 s.
- **Legendary Oven Mitt:** a charge now loads **4 shots** (was 3), and each food shoots its own way: **blueberries** 14 rapid shots (hold it down), **grapes** 4 triple shots (three grapes fanned a hair apart), **carrots** 3 shots that pierce two Titans, **cheese** and **watermelon** 2 heavy shots (bigger, harder, a big shove), **ice** 5 shots, **bananas** 3 (still boomerangs), **chili** 4 burning shots; everything else 4. Change food and the next click charges it afresh. The HUD says what a charge gives you ("Click to charge: 4 triple shots"), then the shots left. Splat one Titan at 10 m: tomato 5.8 s, cheese 4.7, grapes 5.5, carrot 6.1, blueberry 7.1. Online version 62.

**Version 0.61: the Legendary Oven Mitt's 3 shots are separate** (`src/legendary.js`, `src/utensils.js`, `src/net.js`)

- **A charge loads 3 shots, fired one click each** (in place of 0.60's automatic burst): click to charge (0.8 s) and the first shot goes; after that each click fires the next shot straight away, no charge, whenever you like (at least 0.25 s apart), each aimed where you aim at that moment. After the 3rd shot it cools down for 2.2 s, and the next click charges it again. The HUD shows the shots left (●●○), then the recharge. One food a shot.
- Each shot still flies dead straight at 120 m/s and does 1.35 times the food's damage. Tomato on still Titans, clicking as fast as it allows: one at 10 m splatted in 5.8 s, 135 to one at 30 m in 5 s. Bots fire their shots one by one when they can see you. Online version 61.

**Version 0.60: the Legendary Oven Mitt fires a burst** (`src/legendary.js`, `src/utensils.js`, `src/net.js`)

- **3 shots a charge:** a click still charges it (0.8 s), then it fires a burst of 3 of your food, 0.12 s apart, each dead straight at 120 m/s with no drop until it hits something. Each shot is aimed as it leaves your hand (follow a runner with your aim and the burst follows them), the 2nd and 3rd fanned a hair to either side to catch a sidestep. One food a burst, one burst every 3 s.
- Each shot does 1.35 times the food's damage (the single shot did 3 times) and a lighter shove; the tracers are thicker and in the food's colour, so you can see a burst go even against white walls. Tomato on still Titans: 101 a burst, one at 10 m splatted in 4.2 s (two bursts; was 6.9 s), 135 to one at 30 m in 5 s, 280 to a group of four in 5 s. Bots fire a full burst every 3 s. Online version 60.

**Version 0.59: a much bigger, powdery Grater cloud** (`src/legendary.js`, `src/utensils.js`, `src/net.js`)

- **The Legendary Grater's rain cloud** now covers a circle 10 m wide (it was 5 m), and it's powder, like the Mortar & Pestle's cloud: soft puffs of the food's colour, a lighter shade of it and white, drifting and swelling across the whole circle it rains on (thinner at the rim), with a little powder sifting down out of it, instead of a clump of solid balls. (With particles turned off, the solid cloud is still drawn.)
- To keep it even with the others over the bigger circle, it rains 22 pieces a second (was 16). Tomato on still Titans: one at 10 m splatted in 6.5 s, 600 to a group of four in 5 s (between the Popcorn Popper's 550 and the Blow Torch's 660). Online version 59.

**Version 0.58: the banana flies like a real boomerang** (`src/foods.js`, `src/projectiles.js`, `src/bots.js`, `src/net.js`)

- **Faster, much further, much straighter:** it leaves your hand at 38 m/s (was 28) and flies almost dead straight (a slight drift: it used to curve round by about 60°) a long way out, about 42 m (was about 22), easing off at the far end, then comes straight back to your hand, as fast as it went out. Measured in the Test World: 42 m out, 1.8 m off the line at most, back in your hand 2.6 s after the throw, hitting three dummies in a line on the way.
- **Bounces off walls and loses momentum:** a wall on the way out bounces it back toward you instead of dropping it; each wall bounce costs it a third of its speed (38, then 25, then 16 m/s); its third bounce, or once it's too slow to fly, drops it as a pickup anyone can grab. Skimming off floors and table tops costs it a little too.
- Bots throw it from further away (up to 34 m) and no longer aim off for a curve it doesn't have. Online version 58.

**Version 0.57: the King of the Utensil update (a Legendary Grater, a new Legendary Oven Mitt), a Blender that keeps its ramp, a gentler Popper for its thrower, one Pot Wars button on touch screens** (`src/legendary.js`, `src/utensils.js`, `src/utensil-models.js`, `src/bots.js`, `src/game.js`, `src/potwars.js`, `src/main.js`, `src/net.js`, `index.html`)

- **Legendary Grater** (in place of the old Oven Mitt's burst rain): where your food lands or hits a Titan, a cloud of the food's colour gathers overhead (up to 8 m up, under any ceiling or table top) and rains little pieces of that food down over a 5 m circle for 3.5 s (16 a second, half damage each; a raindrop on the floor makes a light splash, not a whole splat). A cloud over a Titan you hit drifts after them at 4 m/s, slower than they run. Up to 3 of your clouds at once (a 4th replaces the oldest); with blueberries, one berry in every 1.2 s makes a cloud. Tomato on still Titans: one at 10 m splatted in 5.3 s, 470 to a group of four in 5 s.
- **New Legendary Oven Mitt:** a click charges it (0.8 s: sparks of the food's colour gather on the mitt, then it glows), then your food shoots out dead straight at 120 m/s, with no drop, until it hits something (or 2.2 s, about 260 m), with a bright tracer behind it: three times the damage and a hard shove. One shot every 3 s, charge included. Tomato: 75 a shot, one at 10 m splatted in 6.9 s (three shots), 150 to one at 30 m in 5 s. Bots lead their shots and only fire when they can see you.
- **Blender:** its ramp now belongs to the blender, not to the Titan it's on: off every Titan (or let go) for up to 3 s it keeps its ramp, and carries it on to whoever it hits next (it used to start over after a quarter of a second off the same Titan). Group of four in 5 s: 370 (was 230); one Titan is still 3.5 s.
- **Popcorn Popper:** its blasts shake the thrower's own screen a quarter as much; everyone else caught in them shakes as before.
- **Cooking Pot Wars on touch screens:** the Sniff, Ladle and Turret buttons are one action button, named for what it would do right now: **Place pot** (first 30 s), **Ladle** (an enemy pot in reach), **Turret** (at your pot), **Climb out** (in the turret), else **Sniff**.
- **Test World on touch screens:** the game's buttons step aside while the test tools are open (they were on top of the panel, catching the taps), and the panel gets the whole right side of the screen.
- Online version 57 (the Legendaries changed).

**Version 0.56: real fire for the Legendary Blow Torch, food-coloured Blender beams, a tidier test menu** (`src/legendary.js`, `src/fx.js`, `src/viewmodel.js`, `src/sandbox.js`, `index.html`)

- **The Legendary Blow Torch's fire** is now made of hundreds of soft tongues of flame pouring out of the nozzle: a small blue jet at the nozzle, white-hot and yellow close in, orange in the middle, red at the far end, swirling round the aim (the spiral) and rising as it goes, with embers flying out, smoke curling up at the end, and fire rolling out across a wall when it hits one. A hint of the food's colour flickers in it. (Before, it was two see-through cones that turned into a white blob against light walls.) It always stays full, even on Low (the fire alone costs about 1 ms a frame there). What it does is unchanged.
- **The Legendary Blender's beam is the food's colour:** a tomato beam is red, blueberry blue, banana yellow, jelly green, soda brown, ice pale blue; its core is a lighter shade of the same colour, with a faint glow of it round the beam and drops of it flung off along the way. (It used to be added onto what was behind it, so it came out white, or vanished on light floors.)
- **Your own beam and flame come out of the utensil you see in your hand** in first person (they used to start from the other hand); what they hit is unchanged.
- **Test tools menu:** the Legendary utensil buttons picked up another menu's style and their pictures spilled out of their boxes; they're back inside them, and long names wrap.

**Version 0.55: lime and teal Legendaries, a full-speed Popper, and the Test World** (`src/utensil-models.js`, `src/utensils.js`, `src/legendary.js`, `src/arena.js`, `src/hud.js`, `src/bots.js`, `src/sandbox.js`, `src/map-test.js`, `src/world.js`, `src/game.js`, `src/main.js`, `index.html`)

- **No more crown:** holding a Legendary no longer puts a gold ring round your head. Instead the Legendary utensils themselves are recoloured: steel and dark trim **lime green**, the body **teal blue**, in your hand, on the floor and in their icons (a lime and teal ring). The beam over a holder's head is teal (you don't see your own); the scoreboard marks holders with ◆.
- **Popcorn Popper at normal speed:** its giant food now flies exactly as fast as the food normally does (it was 70%, capped at 40 m/s). Balance check, tomato on still Titans: one at 10 m splatted in 4.6 s (was 4.8), 152 damage to one at 30 m in 5 s, 458 to a group of four in 5 s (the minis now land a little more spread out; the Torch does 661, Ice Cream 315).
- **The Test World** (a **Test World** button on the home screen): a huge white box (a white floor with a 5 m grid, darker lines every 25 m, white walls, a raised block at the back with two launch pads). No bots, no Soap Tide, no clock: nobody fights you unless you ask. Press **T** (or the **Test tools** button) for the tools:
  - spawn 10 m ahead of where you look: a **test dummy** (stands still), a **moving dummy** (walks side to side) or a **fighting bot**; up to 11 at once, and a splatted one pops back up where it stood after 2 s;
  - build where you look: a **wall** (12 m wide, facing you), a **pillar**, a **box** to climb, **steps**;
  - give yourself any **food** (99, or tick **Endless food**) and any **utensil**, the Legendary ones too;
  - **God mode** (nothing hurts you), **Heal dummies**, **Clear all**, and a damage meter (damage to dummies in the last 5 s, and per second).
  The game keeps running while the tools are open (the mouse is free to click them); close them with T, the ×, or the button.

**Version 0.54: Squads, King of the Utensil and five Legendary utensils** (`src/arena.js`, `src/legendary.js`, `src/utensils.js`, `src/utensil-models.js`, `src/game.js`, `src/net.js`, `src/p2p.js`, `src/bots.js`, `src/hud.js`, `src/highlights.js`, `src/actors.js`, `src/teams.js`, `src/main.js`, `index.html`)

- **Squads** (new mode): everyone is split into two equal teams (Team Tomato and Team Blueberry; bots fill up to six a side). Every splat scores for your team; a splatted Titan is back in 4 s, in their own half, with 2 tomatoes, a random food and 2 s of spawn protection (gone when they throw). The team with the most splats when the 4-minute clock runs out wins (level: sudden death, then a draw). Food and utensils spawn as in Classic; no Soap Tide. Online the host splits the players evenly and keeps the score.
- **King of the Utensil** (new mode): every Titan for themselves, with respawns. Once everyone has landed, two of the five Legendary utensils land in the middle of the map; no other utensil comes into the match (no boxes, no starting utensil). The most splats in 4 minutes wins.
  - Walk over a Legendary to take it (one at a time); **G** (or Drop on a touch screen) puts it down; splatted holders drop it right where they went down; hit a holder who's frozen, tripped, rooted or stunned and it pops out of their hands toward you (*Butterfingers!*).
  - Holders have a beam of light everyone can see; the scoreboard marks them (0.55: no crown any more, see above). A Legendary left lying 30 s flies back to the middle; one that goes missing online comes back there too.
- **Five Legendary utensils** (super-powered food buffers: the loaded food is always the projectile, with its look and effects), each best at something different (GDD section 10.3 has the full design and the balance table):
  - **Legendary Blow Torch:** hold for a spiralling flame cone (11 m) that burns everyone in it, with pieces of the food flying out along the spiral.
  - **Legendary Blender:** hold for a thin juice laser of the food (34 m) that ramps from 14 to 40 to 120 damage a second while it stays on one Titan, like the Inferno Tower; the ramp resets when it slips off. The food's sting rides on it (tomato slows, chili burns, jelly roots...).
  - **Legendary Oven Mitt:** a burst of 14 of the food rains down at blinding speed over an 8.5 m spot where you aim (up to 70 m, over cover); one burst every 2.4 s.
  - **Legendary Ice Cream Machine:** every food lands with a ring of ice rolling 9 m along the floor that freezes whoever it catches on the ground; jump it to dodge.
  - **Legendary Popcorn Popper:** the food flies twice as big and bursts into minis that burst again: five ever-faster rounds of explosions spreading outward. One every 1.1 s.
  - Recoloured versions of the everyday models (0.55: lime green and teal blue); bigger on the floor, with a beam.
- **Measured** on still Titans (tomatoes; a best case): one Titan at 10 m splatted in 3.5 s (Blender), 4.8 s (Popper), 5.5 s (Ice Cream), 7.8 s (Torch), about 8 s (Mitt); damage to a group of four in 5 s: Popper 710, Torch 661 (only up close), Mitt 380 (from up to 70 m), Ice Cream 315 (and all four frozen), Blender 226 (one at a time). With soda the group numbers climb to 500 to 800 (all but the Blender).
- **Bots** go for the Legendaries and hunt whoever holds one; with one in hand they keep a torch's cone or a blender's beam on their target, drop Mitt bursts where their target is heading, and aim the slow giant Popper food.
- **Online:** both modes work in every room. A torch or blender in use is one flag in the player's update (each game draws the cone or beam from where they aim and decides what it does to its own Titans); a Mitt burst goes out as one throw with a seed so the rain falls the same everywhere; freeze waves and cascades come from the food landing, which every game sees. The game's online version is 54. Peer-to-peer lines now also send each player's whole update every 3 s (one lost while a line was still opening could leave that player unseen; it showed once in a busy test).
- **Highlight reels** replay Legendary cones, beams and freeze waves (and name a Legendary in the caption).
- Teams of 4 are now called **Quads** (Squads is the new two-team mode).
- Tests: each Legendary with tomatoes, carrots and blueberries on still Titans (one at 10 m, one at 30 m, a group of four); pictures of each in use; a whole bot match of each new mode on all three maps (scores, respawns, Legendaries changing hands, the winner); online with three players in each mode (teams split evenly, the same scores everywhere, a Legendary taken, used, dropped where its holder went down, the holder back in 4 s, the round ending on the clock); each Legendary used by one player on another online (her own game takes the hits: the Blender's ramp to 3.3 s, freezes, burning); the reel of a King of the Utensil match; the earlier tests (collision grid, carrots, Knife/Spoon/Grater, every utensil, the match reel, the Locker, peer-to-peer online). No errors.

**Version 0.53: smooth on slow devices, and online play on less internet** (`src/governor.js`, `src/lite.js`, `src/main.js`, `src/world.js`, `src/core.js`, `src/p2p.js`, `src/net.js`, `src/hud.js`, `src/actors.js`, `src/game.js`, `src/projectiles.js`, `src/stains.js`, `src/fx.js`, `src/items.js`, `src/abilities.js`)

- **A frame-rate governor** (Settings, Resolution: Auto, as before). The old automatic resolution only went down to 55%, and on a weak device a frame could take a fifth of a second even then. Now the game steps down a ladder of cheaper ways to draw, the least visible first, until it holds at least about 24 frames a second (so its slowest frames stay above 18), and back up when there's room:
  1. a little less resolution (85%);
  2. **lite shading:** the physically based materials drawn as simpler ones that look much the same (glossy things keep their shine as highlights; the light the room's reflections gave is made up with an even fill light, so the picture keeps its brightness); no bloom, ray tracing or sunbeams; 80% of the particles;
  3. resolution 72%;
  4. matte shading (the cheapest), no shadow map (the soft blob shadows stay), and all the plain scenery of each 120 m square drawn as one shape;
  5. then resolution 60%, 50%, 42%, 36%, fewer particles, and last a shorter view (60% at the end).
  It moves after about two seconds below the line, tries a level it left again after 25 s (then 50, 100...), and goes back up if a step down didn't help (a device slow at the game itself, not at drawing it: a plainer picture wouldn't help there). Where it settled is remembered for next time (per graphics preset). A fixed Resolution in Settings turns it off.
- **No more long freezes.** A slow GPU could fall further and further behind the page (the picture lagging behind the controls) until the browser stalled, for seconds at a time in tests at the heavier settings. Now the game never has more than two frames waiting to be drawn (the game itself keeps running), and the governor goes by how long frames really take to draw.
- **Cheaper to draw at every level:** the merged scenery is in 120 m squares, so what's behind you isn't drawn (it was one piece per material across the whole map, drawn whatever way you looked); anything that would be under a pixel or two across (a far Titan's buttons, a crumb) is skipped; see-through glows drawn once a frame instead of twice; Titans out of view don't work out their pose, and those further than 45 m every other frame; the ice storm and the trampoline meters keep their shaders (each one made them again: a fraction-of-a-second freeze on a slow device).
- **Less work for the game itself:** the solid shapes are in a grid on the floor plan, so "what's here?" (the ground under a Titan, a wall in the way, a food's flight) looks at a handful of shapes instead of all ~350; a food in flight skips Titans nowhere near it; food stains painted a few at a time (1.5 ms a frame at most); particles placed with less arithmetic; the scoreboard, health bars, name tags and noise arrows write only what changed (each write had the browser redo part of the page), and the noise arrows turn on their own layer.
- **Online, only what changed** (peer-to-peer rooms). Each update was a player's whole state 30 times a second, every throw in it six times over (an update could be missed). Now a line carries the whole state once, then only the parts that changed, and each event once (these lines deliver everything). Measured per update: the host (with 9 bots) 2,971 → 1,285 bytes (−57%), a player on the move 197 → 141 bytes, a player standing still 198 → 37 (−81%); every event arrived (98 of 98 to each player). A Low internet line also gets the others' changes 10 times a second, all at once. A game on an older copy still connects (and is told to reload); the game's online version is 53.
- **Measured** in the test browser, which has no graphics chip at all (everything drawn by the processor: slower than any real phone, so a worst case), 960 x 540:
  - the same six views of the kitchen, drawing only: 177 ms a frame as before (5.6 fps), 30 ms at the lowest level (33 fps), 155 → 64 draws;
  - a real match against 11 bots (the game as you play it): kitchen 10.0 → 13 to 17 fps (frames under 18 fps: 97% → 20 to 40%), backyard 8.4 → 11.6, restaurant 9.8 → 13.5; the longest frame 320 to 450 ms → 200 to 300 ms. What's left on this machine is mostly the browser's own work (putting the page together without a graphics chip), which a real device's graphics chip does.
  - online, per update (above).
- Tests: the governor on simulated devices (fast, mid, weak, very weak, slow processor, with and without busy moments: each settles where it should); matches on all three maps, 0.52 against 0.53; pictures of the same views at four levels; the solid-shape grid against checking every shape (60,000 questions on the three maps: all the same); carrots thrown every way (18 of 18 stuck in, as before); the Knife, Spoon and Grater with firm and soft foods; a 100 s bot match and its whole reel (storms, fires, spikes, zones); the utensil reel; the Locker; online peer-to-peer: three players for 90 s through the real controls, every event arriving, Low internet, a 0.52 and a 0.53 player together both ways (the 0.52 one told to reload), the hub leaving (the others carry on). No errors.

**Version 0.52: the Locker's Titan stands up, closed bananas and croissant, solid maps** (`src/main.js`, `src/world.js`, `src/map-restaurant.js`, `src/map-backyard.js`, `src/net.js`)

- **The Locker:** each time a Titan came onto the turntable (opening the Locker, picking a skin) its first frames bent it double at the waist, and on a slow device for a good while. It now starts in its turntable pose. Everything else in the Locker checked out: picking, trying on, buying (and a skin you can't afford yet says how many coins you need), spinning it, wearing it in the game, coins from a match; on a computer, an iPad either way up and a phone.
- **See-through food:** bananas were tubes open at both ends (you could see in through their tips); they now taper shut, into brown tips. The croissant was an open ring with a ball on each end, smaller than the ring: now one tube along its crescent that tapers to its tips. Part-rings (handles) and tubes are now drawn from both sides like the other open shapes.
- **Solid maps:** every object over 1.2 m on the three maps was checked (points just inside its surface, against the solid shapes). Made solid: the restaurant's heat-lamp rail and its lamps, the ice sticking up out of the champagne bucket, the mop bucket's rim; the wine glass on the floor as wide as it looks; the card on the kitchen's dining table; the backyard's ice cubes round (they're turned: their corners were outside). What's left open is meant to be (cups, bowls, the punch bowl you wade into).
- The game's online version is 52 (the solid shapes changed: a player on 0.51 is told to reload).
- Tests: the Locker (computer, iPad, phone; pictures of the turntable over its first seconds), coins after a match, pictures of the bananas and the croissant, the solid audit on all three maps, a bot match on each map, the shared floor online. No errors.

**Version 0.51: online, everyone on the same game, and fewer messages** (`src/net.js`)

- **A different copy of the game is caught.** Players' games didn't check they were the same version: after an update, a browser still showing the old page plays by the old rules (who decides a hit, how the floor's food is shared...) and the game glitches for everyone. Every update now carries the game's version (`NET_VERSION`, 51). If a player's is older (or missing: anything before 0.51), the others see "*Name* has an older copy of the game: they need to reload the game page"; if it's newer, "There is a newer version of the game: reload this page". Every 30 s while it lasts.
- **Hits sent together.** Since 0.48 every carrot, blueberry and grape that hit another player went out as its own message (12 a second for a stream of blueberries, 8 at once for grapes, each sent up to 6 times), on top of the throws; in a busy round that could crowd out the rest of the messages (throws, splats, pickups, the round), which then come late or not at all. Now the hits on one Titan by one thrower between two updates go as one, their damage added up and what else they did merged (freezes add up to 3, shoves add up).
- Tests: carrots at a moving player (4 hits, 220), an Ice Cream Machine carrot (damage and freeze), the Knife, Spoon and Grater online, a 0.50 and a 0.51 player together (the 0.51 player is told) and two 0.51 players (nobody is), the 0.44 fixes, Cooking Pot Wars, the shared floor, the claude.ai room, peer-to-peer, Low internet, 3-player online play. No errors.

**Version 0.50: the highlight reels show utensils and abilities as they were** (`src/highlights.js`, `src/utensils.js`, `src/abilities.js`, `src/surface.js`, `index.html`)

- **Utensil throws look like they did.** The reels recorded each flying food's size as one number, so a Rolling Pin's flat disc came back as a round food; and nothing of the utensil came back at all. Now the reel records the food's whole shape and its utensil, and replays its coat (the Ice Cream Machine's soft-serve, the Blow Torch's flames, the Microwave's plasma orb, the Deep Fryer's oil, the Oven Mitt's bubble, the Mixer's second food) and its trail. The Titans hold the utensil they had then.
- **What utensils and abilities leave behind:** the Whisk's vortex, the Mortar's cloud (drifting on the wind), the Deep Fryer's fire and the candy web; the ice patches, puddles and melted cheese on the floor; an Ice Storm's whirlwind, a Spike Line bursting up, the Flamethrower's blast and the fires it leaves. All recorded as they start and replayed as they were at that moment (the live match's are hidden while a reel plays).
- **Better reels:**
  - a throw that banked off a wall (Rolling Pin, Spatula) is a "Bank shot" ("Bank splat!"), and one that went on through a Titan into another (Colander) is "Skewered!": both score higher, so they make the reel;
  - the caption names the utensil, with its picture ("Rolling Pin, off the wall"), or the ability, in its colour ("Spike Line");
  - an ability's splat gets its own word: Blizzard!, Skewered!, Toasted!, Slammed!, Smashed!, Stomped!, Juiced!, Warped!.
- Tests: four utensil splats (a banked Rolling Pin, Ice Cream Machine, Whisk, Blow Torch) in "Your highlights" (the disc flat, 1.50 x 0.38; the coats; the vortex; the ice patch; the captions); three ability splats (Spike Line: 15 spikes; Ice Storm; Flamethrower: 42 flames); a 100 s bot match then its whole reel (storms, fires, spikes, zones, puddles, coats, discs all shown, no errors); the earlier reel tests (snipes up and down, lead-ups, online round highlights); utensils offline and online; a bot match. No errors.

**Version 0.49: carrots stick in, and the Knife, Spoon and Grater each their own** (`src/foods.js`, `src/items.js`, `src/projectiles.js`, `src/utensils.js`)

- **Carrots stick in.** A carrot that hit a wall, a table or the floor was left where it was drawn the frame before: in the air, up to several metres short (a carrot flies up to 7 m a frame). Now it finds where it really met the surface and sinks its tip 0.3 m in, pointing the way it flew, and stays 8 s (was 3). One stuck in a pot goes when the pot is picked up or smashed. Test, 20 carrots thrown every way: before 0 of 12 that landed were stuck in (floating up to 5.4 m short), now 18 of 18 have their tip 0.30 m in.
- **Knife, Spoon and Grater** all cut food into pieces, so they felt alike. Each now has its own job, and treats **firm foods** (carrot, cookie, ice, chili, pineapple, cheese) and **soft foods** (tomato, jelly, soda, banana, watermelon, grapes, blueberries) differently:
  - **Knife (far-reaching slicer):** its 3 slices cut straight through a cheese shield (a plain carrot at a raised shield: the shield takes it; knife slices: the Titan behind takes 102). Firm foods cut clean and hit harder (x0.62 each, soft x0.45).
  - **Spoon (scoop shotgun):** soft foods splat and stick: whoever they hit is slowed (a spoon of tomato: 50%, the most anything slows); firm foods bonk and shove them back (5 bonks: 13 m/s). It batters a shield (-125).
  - **Grater (point-blank shreds):** grated cheese clings and slows, grated chili burns, grated ice chills (slows) on top of its own freeze. Soft food is too squishy to grate: it mushes into 5 slower blobs that leave slippery splats on the floor.
- Tests: carrots thrown every way (above); each of 7 foods with no utensil, Knife, Spoon and Grater at a Titan 5 m away (damage, slow, shove, burning, a raised shield); online, Alice at Bob 6 m away: a spoon of tomato slows him 50%, a spoon of carrots shoves him, grated chili burns him, grated cheese slows him, knife slices (tomato and carrot) go through his raised shield, a spoon of tomato doesn't; earlier online tests (moving carrots, the 0.44 fixes, Cooking Pot Wars) and a bot match. No errors.

**Version 0.48: carrots hit online, clearer pot meters, and online fixes** (`src/net.js`, `src/game.js`, `src/foods.js`, `src/projectiles.js`, `src/actors.js`, `src/potwars.js`, `index.html`)

- **Carrots (and blueberries and grapes) hit online.** Online, each player's own game decides the hits on them, against where they really are; a thrower aims at where they see their target, a moment behind. For a slow lob that hardly matters; a carrot flies at up to 210 m/s and is 0.18 m wide, so against anyone moving it nearly always missed on the target's screen. Now, for those three foods, the thrower's game decides whether the food itself hit, and sends the hit (its damage, up to 400, and what else it did: a freeze, a burn, a slow, a shove); the target's game applies it. Its own copy of the shot only splashes. Zones and blasts made from them (a Whisk vortex, a Mortar cloud) are still decided by the target's game. Checks: the hit must name one of their own Titans, the thrower within 300 m, at most 60 hits a second on each Titan.
- **Pot meters:** the team bar under the top pill wraps into rows instead of running across the scoreboard; its pot meters are bigger, outlined, and slide as a pot takes hits. The label over each pot shows its health as a number and a bigger, outlined meter (not to be mixed up with a Titan's).
- **Other fixes:**
  - **Pot turrets kept a spread as one line:** all 8 grapes from a turret flew along one line and hit the same Titan (about 90, enough to splat anyone in Cooking Pot Wars); spoon and knife spreads too. Each piece now keeps its own direction (a turret grape shot spreads 10.9°, by hand 10.3°).
  - **One gunner per turret, online too:** a bot or a second player could climb into a turret someone on another screen already sat in.
  - **A carried pot stuck "carried":** if its carrier's game dropped it, or the delivery got lost, the pot never came back and its team waited forever. The host now puts it back after 3 s.
  - **Other players flash** when they're hit (they never did on your screen).
- Tests: online, Alice throwing at Bob running side to side 25 m away (8 throws each): carrots, before 0 damage (2 hits on her screen), now every hit she saw counts (3 hits, 165); blueberries the same; an Ice Cream Machine carrot that hurts Bob and freezes him on his screen; pot meters on both screens while Bob smashes a pot; the Cooking Pot Wars online test (smash, carry home, turret level, turret power) twice; turret grape spread; the floor, abilities, utensils and earlier online-fix tests. No errors.

**Version 0.47: the play in the shot, and snipes up and down** (`src/highlights.js`)

- **The play stays in the shot.** Three things lost it:
  - The wide shot of thrower and target couldn't back off past 30 m, so with the two far apart (a far hit with no flight to ride, such as a splash or an ability) the thrower fell out of the frame. A far play like that is now filmed like a long throw (over the thrower's shoulder, then the reverse angle from behind the one it hit), and the wide shot backs off to 42 m if it must.
  - When something stood between the wide shot and the play, the camera was pulled in close to the middle of it, losing both of them. Now it rises over whatever is in the way instead.
  - The over-the-shoulder shot looked level (at most 2.5 m up or down), and the reverse angle leaned back by the distance across the floor only. A throw from up high or up at a shelf missed its target, or its thrower. Both now go along the real line of the throw, up and down included, and the over-the-shoulder camera keeps up with a dashing or jumping thrower.
- **Snipes up and down:** a throw's distance has counted its climbs and drops since 0.40 (a carrot from 46 m up at someone 4 m across is a 45 m snipe); now those plays are also shot along that line, so you see the drop.
- Tests: bot matches on all three maps, every shot of their reels checked for who's in it. Frames that miss the one they're about went from 24 of about 106 (the wide shot alone: 16 of 32) to 11 of 110 (the wide shot: 1 of 12), and after the over-the-shoulder camera kept up, 0 on a restaurant match (54 frames). A snipe splat thrown down from 46 m and one thrown up 46 m: a 48 m snipe splat each, thrower and target both in the over-the-shoulder shot and the target in the reverse angle. No errors.

**Version 0.46: splats show what wore them down** (`src/highlights.js`, `index.html`)

- **A lead-up before every splat in a highlight reel:** up to 3 of the foods that hit the splatted Titan in the 8 s before it, the biggest of them (a stream of blueberries counts as one hit, its biggest), shown in order in quick cuts at full speed: each one close beside them as the food flies in across the shot and bursts, with the damage it did ("-45", "Headshot -30") and a small splash ring, then the next. Then the splat itself, as before (riding a long throw, the big food-coloured explosion).
- Any thrower's hits count, not just the one who splatted them, and ability hits too (a tomato slam). A hit the splat's own clip already shows isn't repeated; a splat with no earlier hits starts straight away. Online round reels get the same.
- Tests: bot matches on the kitchen, the restaurant and the backyard, their reels stepped through: which splats got a lead-up and which hits (a carrot for 45, a cookie for 18, a carrot for 55, then the snipe splat), a screenshot of every lead-up hit landing (the one it hit in the shot each time) and of each splat; the online round reel test. No errors.

**Version 0.45: online on a slow connection** (`src/net.js`, `src/p2p.js`, `src/main.js`)

- **Settings, Online connection:** Auto (the default), Normal or Low internet. It takes effect at once, also in the middle of a round.
  - **Low internet** sends your update 10 times a second instead of 30, so it uses a quarter to a third of the data. The host of a room with 9 bots goes from about 90-110 KB/s to about 25 KB/s; a player from about 7 KB/s to 2 KB/s. Each piece of news (a throw, a splat, a pickup) still goes out at least 3 times. In a public (peer-to-peer) room the player whose browser connects everyone passes the others' updates to a Low player 10 times a second too (only the latest of each), so it downloads less as well.
  - **Auto** turns Low on when the device says its connection is slow or set to save data (Chrome and Android tell), or when the line can't keep up (updates had to be held back, 5 in 5 s). It says so ("Slow connection: low internet mode is on") and goes back to Normal after 30 s without trouble.
- **For everyone, on any connection:** an update never waits behind older ones. When a line is still busy sending, the update is skipped (the next one carries everything) and the connecting player keeps only the latest update of each player for that line. Before, a slow line queued every update, and the game fell further and further behind (lag that kept growing).
- **Smoother on few updates:** other Titans are drawn ahead along their path by up to about one and a half update gaps (at most 0.45 s), so they glide instead of jumping between updates.
- Tests: updates per second and data per second on a steady 60 frames a second, Normal against Low, for the host with 9 bots and for a player; the connecting player passing 3 players' updates on to a Normal line, a Low line and a busy line; Auto switching to Low on a jammed line; the shared-floor test and the ultimate alts test with everyone on Low (same floor; hits land). No errors.

**Version 0.44: online, everyone sees the same floor, and a round of online fixes** (`src/net.js`, `src/items.js`, `src/utensils.js`, `src/game.js`, `src/world.js`, `src/core.js`, `src/abilities.js`, `src/actors.js`, `src/teams.js`, `src/foods.js`, `src/projectiles.js`, `src/potwars.js`)

- **The same food on the floor for everyone.** Online, every player's game used to put its own random food on the food spots, and picking food up only happened on your own screen (and the same went for the utensil delivery boxes and loose utensils). Now:
  - **Food spots** fill from a seed (the room, the round, the spot and how often it has refilled), so every game puts the same food there. The host decides when a spot refills and shares which spots hold food.
  - **Everything else that lands on the floor** is dropped by one game and sent to the room with a name: a splatted Titan's foods (by their own game), a banana off a wall (by the thrower's), grocery drops, pot spits and the giant tomato's piles (by the host's), utensil boxes (the host's) and loose utensils (whoever dropped them). Picking something up, or opening a box, takes it off every screen.
  - **Tossed food lands on the same spot** on every screen (it falls in fixed steps).
  - **Late joiners and missed messages.** Someone who joins mid-round gets told what lies around. The host also shares a short check of the floor, and a game that disagrees for 3 s (say a tab was in the background and missed some messages) asks for it again and gets put right.
- **The same map for everyone.** The kitchen's crumbs, every map's food spots and the burners' timings were random per computer, so obstacles stood in different places for different players. Maps are now built from a fixed seed, and the burners follow a timetable from the round's start.
- **Other online fixes:**
  - **The Soap Tide hurt non-hosts at the wrong rate.** It now hurts every player at the host's rate; before, a player who came from the menu took 2 per second to the end, so they could outlast everyone. Non-hosts also get "The Soap Tide is rising".
  - **A host whose game stopped for a while** (a tab in the background) came back and took the room back, restarting the new round. Now it follows whoever took over.
  - **When the host left, nobody "wins" any more.** Before, a player called "Titan" could get "Chef's Kiss!" and winner coins.
  - **Banana peels:** used up for everyone when someone slips, and a peel's utensil mark (ice patch, whisk vortex, fryer slick, cotton candy web) shows and works on every screen.
  - **The Pan slam's shockwave** and a tomato dash's bump (with no tomato left) now hurt and push other players, not just look like it.
  - **Splats by the host's bots** count on the scoreboard.
  - **No more "ghost splat"** in the middle of the map when someone who's out (watching, or a splatted bot) is first seen.
  - **Honey pools and the giant tomato** are the same for everyone (the host's).
  - **Cooking Pot Wars:** a round doesn't end while a pot is being carried off (it can still come home).
  - **Safer messages:** names from the room can't be built-in property names that would crash a game.
  - **Messages last longer:** each update's news (a throw, a splat, a pickup, a bounce on a jelly pad) stays in a player's updates for 1.5 s (was 0.7 s), so a slow game that reads the room only every few hundred milliseconds still gets it; a pickup the host missed is said again.
- Tests (two or three players in a stand-in room, plus a real peer-to-peer room with a local matchmaking server): the floor compared item by item between players on all three maps and in all three modes, at the start, after pickups, a box opened, a splat, the bots playing, two 3.5 s stalls of one game, and into the next round; a third player joining mid-round, after food spots had refilled 30+ times; the tide's rate, a peel used up with its ice patch, a Pan slam, the host's game stopping for 7 s and the host leaving; the earlier online tests (Cooking Pot Wars, Duos, ultimate alts, utensils, rounds, highlight reels); and Play vs bots on every map in Classic and Chef's Choice. No errors.

**Version 0.43: no stray name tags** (`src/hud.js`)

- **A bot's name and health bar stuck on screen online:** starting an online room with no bots removed the bots fighting behind the menu, but their name tags stayed where they were last drawn, frozen on the screen (so they seemed to move with the camera). A name tag now goes when its Titan leaves the match (bots, or a player who leaves).
- Tests: an online room with bots set to None, alone: before, the tags of two menu bots ("Tofu", "Dumpling") stayed on screen; now none. A match vs bots still shows the bots' tags. No errors.

**Version 0.42: help for iPads, and no silent failures** (`index.html`, `src/main.js`)

- **Shows why it didn't start:** a small script runs before the game's own code. Any error before the game is up, or no game after 20 s, puts a box on screen with the error, the browser and whether WebGL 2 is there (the game needs it: iPadOS 15 or newer), instead of an empty page.
- **Older Safari:** `.at()` (only in Safari 15.4 and later, used throughout the game) is added where it's missing.
- **Safe mode after a crash:** Safari quietly reloads a page that runs out of memory. If the last start didn't make it 15 s, the game starts on Low with a lower resolution, smaller splat textures and fewer particles.
- Tests: an iPad-sized touch screen with Safari's user agent starts normally (touch controls, no box); reloading right after a start comes back in safe mode, and the flag clears after 15 s; a page with WebGL broken and a start error shows the box with both. No errors.

**Version 0.41: a Mobile / PC switch** (`src/input.js`, `src/main.js`, `index.html`)

- **Settings, Controls:** Auto (what the device says, shown in brackets), Mobile (touch sticks and buttons) or PC (keyboard and mouse). It's remembered, and a change reloads the page (mid-match it asks first, since that leaves the match). Useful on a touchscreen laptop or a tablet with a keyboard, where the guess can be wrong.
- The touch layout in the page's styles now follows the chosen controls (a `touchui` class on the page) instead of the kind of pointer the device has.
- Tests: on a PC, picking Mobile brings up the touch sticks, plates and buttons in a match; on a phone, picking PC hides them and shows the keyboard hotbar. No errors.

**Version 0.40: distances up and down, bots that climb to a pot, fewer see-through things** (`src/highlights.js`, `src/bots.js`, `src/potwars.js`, `src/world.js`, `src/map-restaurant.js`, `src/map-backyard.js`)

- **Highlight distances count up and down:** a throw's distance is now how far the food actually flew, along its arc: climbing, dropping off a counter, curving (a seeking chili). The counter ticks up with it all the way (before, it counted only progress across the floor) and the captions and the 30 m for a snipe use the same distance. For example, a chili that crossed 43.7 m of floor while dropping 13.5 m now counts 49.1 m.
- **Bots climb to a pot that's up high:** in Cooking Pot Wars a bot raiding (or guarding, or carrying home to) a pot up on a counter or a table used to walk straight at it and stand on the floor under the table, swinging at the tabletop. Now a bot below a pot takes the spatula pad that lands nearest it first, and only swings when it's level with the pot.
- **Fewer see-through things:**
  - Shapes open on one side were drawn from the front only, so from the other side they vanished: the restaurant's lamp shades and chandelier shades from below (you saw only the bulbs), the round tables' tablecloth skirts from underneath, open cups, half domes and flat panels from behind. Every opaque open shape in the scenery is now drawn from both sides (on all three maps; glass and water stay as they are).
  - Glass was so faint that glasses, jars and cups looked like they weren't there (about a third solid): now about two-thirds solid and drawn from both sides, so a martini glass or a jar reads as glass you can't see straight through. Water in the sink, pool and ice bucket, the ice cubes and the bar's punch are nearly solid too.
- Tests: the restaurant with one team's pot on a round dining table (30 m above the floor): before, bots spent the raid on the floor under the table and the pot kept all its health (300); now none stood under it, two enemy bots got up onto the table and knocked it down to 195. Screenshots of the same spots before and after (lamp shades from below, the tablecloth skirt from underneath, martini glasses, a jar, the ice by the pool). Every recorded throw's flight distance against its floor and straight-line distances. Highlight reels still put the match back exactly; no errors.

**Version 0.39: reels about the splats, and splats that land** (`src/highlights.js`, `src/fx.js`)

- **Splats first:** a reel picks knockouts first (splats, snipe splats, double splats, the winning splat), then snipes and big hits, and a dodge only to fill a gap: one at most, and never the last play while there's a splat to end on. (Before, up to 3 dodges could make a reel, and a good dodge could be its best play.) The same in your reel and the online round reel (where your own best play, a splat if you have one, is always in).
- **The splatting throw lands all the way:** the food that knocks someone out used to stop at the edge of their body (where the game counts the hit), which slow motion made plain. In the replay it now flies on right into them (their chest, or their head on a headshot) before it bursts, and the one splatted squashes flat as it does.
- **A bigger explosion for the splat** than any hit: the food splattered everywhere in its own colours (tomato red, carrot orange, banana yellow, cookie crumbs ...), a cloud of it, the confetti, a shockwave ring in the food's colour plus two more, a longer freeze, a harder shake and lens punch, a louder boom and the splat-out sound. The burst blooms even while the frame is held.
- Blueberries' flights are recorded too now, so a blueberry knockout flies in like any other.
- Tests: full bot matches on the kitchen, backyard and restaurant maps: the match reels were 6 splats out of 6 on each (before: snipes and dodges mixed in), your reel at most one dodge; at every knockout the one splatted is in the shot as the food goes in, and the screenshots just after show the food-coloured explosion (chili, carrot, banana, cookie); reels put the match back exactly; online round highlights as before (both players, the next round waits, no updates refused); no errors.

**Version 0.38: highlight reels online too** (`src/highlights.js`, `src/game.js`, `src/net.js`, `src/main.js`, `src/spectator.js`)

- **Round highlights:** when an online round ends, everyone in the room gets a short reel of that round's best plays (up to 3, always with your own best play in it, the best last), shot the same way as against bots: riding along with long throws in slow motion, wide shots of close plays, bullet-time dodges, impact freezes and hero shots. Skip (or Esc) and Next (or Space) work as before.
- **The next round waits for it:** the host starts the next round once everyone has watched or skipped their reel (at most 32 s longer than the usual 6 s break). Someone who skipped sees "Next round once everyone has seen the highlights" while the others finish.
- **The match doesn't stop for it:** online the match can't wait for one player (the host still runs the room, its bots and the clock), so it carries on underneath while the reel plays: every frame the reel poses the recording, the frame is drawn, then the live match is put back exactly as it was. The live match's sounds and bursts are muted under the reel, and your Titan takes no input while you watch.
- **What each player's game records:** the round as it saw it: every Titan in it (players who drop in late and the host's bots too), hits on other players as they showed on your screen (their own game decides the real damage), and knockouts as the room reports them (they come a moment after the hit; the reel shows the hit itself, and the one splatted squashes flat right then).
- While a reel plays the game no longer grabs the mouse, so Esc only skips the reel.
- Tests: two players in a room (the stand-in room, as strict as claude.ai's), the bots and one player fighting at 4x speed on the kitchen, backyard and restaurant maps: when the round ended both got "Round highlights" (3 plays each, each with that player's own best play: a 67 m carrot snipe, dodges), the match's clock and the room went on underneath, each saw the other watching, the host held the next round while either watched (still waiting after Bob skipped), started it as soon as Alice skipped too, and both dropped in; no updates refused by the room; Cooking Pot Wars online as before; reels against bots still put the match back exactly; no errors.

**Version 0.37: highlight reels shot like a sports replay** (`src/highlights.js`, `src/world.js`, `index.html`)

- **Long throws ride with the food.** On a throw from 13 m or more the camera starts over the thrower's shoulder as they let go, then rides right behind the food itself, in slow motion that gets slower and slower as it barrels toward its target (a carrot snipe at 200 m/s slows almost to a stop, a lobbed tomato only a little: every ride takes 2 to 3.6 s). The target is ahead of it all the way; the camera lets the food fly the last few metres alone and watches it hit. Speed lines rush past at the edges, and a counter at the top counts the metres as it flies (the full distance pops up in yellow as it lands). Then the reverse angle: from behind the one it hit, back along the glowing trail of the throw to the thrower far off.
- **The whole play, not a close-up.** A closer play is one wide shot from beside the thrower and the target that keeps both in frame all the way (worked out for the shape of the screen, a phone held upright included), drifting round them and slowing down into the impact. A dodge of a throw from far off is seen over the dodger's shoulder as it comes in, then in bullet time: the camera circles the dodger as it whizzes past. Every camera spot is checked for a clear view of the players, decorations included (the world now keeps an outline of each one, since some aren't solid), so a camera no longer ends up inside a cake.
- **Every impact hits hard:** the frame it lands on freezes for a moment, with a white flash, a shockwave ring, the lens punching in, a shake, a boom and a big word ("Splat!", "Headshot!", "Sniped!", "Double!", "Winner!", "Dodged!"). The one it splats stays in the shot as it lands and squashes flat into the confetti (before, they could vanish a moment before the food got there). A glowing trail in the thrower's colour draws the path of every throw in the play.
- **Feel powerful:** every play ends on a hero shot of whoever made it: low, in front of them, looking up and pushing in (the best play gets a fanfare; the winning splat cranes up and away over the arena). No hero shot for someone splatted straight after, or falling off a ledge.
- **Smooth slow motion:** each throw's flight is recorded 30 times a second, from the hand to the exact point and moment it hit (before, only 15 times a second, so in slow motion food jumped from point to point and a fast carrot could appear metres out from the hand). The food, its spin and the Titans move along smooth curves between the recorded moments, and food no longer hangs in the air after it has landed.
- **Captions out of the way:** a play's caption shows as it starts, fades out for the action and comes back for the last shot. A play with several slow-motion moments (a triple dodge, say) is quickened in its slow parts, so a play lasts at most about 10 s (11 s for the best one).
- **More dodges spotted:** carrots, bananas, ice cubes, soda and cheese count now (they have no fixed damage, so the dodge spotter skipped them), and the whole stretch a fast throw covers between two moments is checked, so a carrot whizzing past at 200 m/s counts.
- Tests: full bot matches on all three maps with "you" driven like a bot, both reels stepped frame by frame with a screenshot at the start and middle of every shot and at every impact, on a wide screen and on a phone held upright: snipes from 35 to 70 m (carrots at 200 m/s, chili peppers, cookies) ridden all the way in, long and close splats, double splats, a quadruple dodge; the thrower in frame over their shoulder, the target ahead on the ride, the one it hit in the reverse angle, both players in the wide shots and whoever made the play in the hero shot (on the phone too, once its lens was widened); a reel played to its end, or stopped half way, puts the match back exactly (positions, the clock, every Titan's size) and the match plays on; no errors.

**Version 0.36: highlight reels at the end of a match** (`src/highlights.js`, `src/game.js`, `src/projectiles.js`, `src/main.js`, `index.html`)

- **Two reels:** when a match vs bots ends, **Match highlights** plays by itself: the best plays of anyone in the match. The end card then has **Match highlights** and **Your highlights** (only plays you made) to watch again; both are also on the card you get when you're splatted before the end (the match waits while a reel plays, then carries on exactly where it was). Skip (or Esc) ends a reel, Next (or Space, Enter, the right arrow) jumps to the next play.
- **What counts as a highlight** (each play gets a score, the best are picked, best last):
  - **Splats**: knockouts. More for a long throw, a headshot, a throw from the air; a **double / triple splat** when one Titan splats several within a few seconds; the **winning splat** that ended the match.
  - **Snipes**: a hit of 14 or more from 30 m away or further; a **snipe splat** if it knocked them out.
  - **Dodges**: a dangerous throw (12 damage or more) passing within about a metre of a Titan who was running, dashing or in the air, and missing; a **double dodge** (or more) when they come close together. (A dodge followed straight away by a splat counts for less.)
  - **Big hits** (your reel only, to fill it out): 30 damage or more, or a headshot.
  - A reel has up to 6 plays (5 in yours), no two overlapping, no more than 3 of one kind when there's a choice.
- **How it looks:** letterbox bars; a title card ("Match highlights · 6 plays"); per play a caption (the kind of play in a big badge, who did what to whom, how far) and its number; the camera cuts **over the thrower's shoulder** as they throw, **chases the food** through the air on a long throw, then goes to **slow motion round the impact** (following the target as it's knocked back) with a white flash and a big "Splat!", "Snipe!" or "Dodge!", and ends on a **reaction shot** of the thrower (a dodge: a wide shot of the throw coming in, the dodge close up and slowed down, then a crane up and away). "Play of the match" (or "Your best play") before the last one; a fade out to the end card. The bursts and sounds of the match are replayed with it, and the Soap Tide is where it was.
- **How it works:** the match is recorded 15 times a second (every Titan's position, facing, aim, movement and state, what they hold; every flying food; every burst and sound). Only the frames around scored plays are kept (plus the last 9 s), so a 5-minute match keeps about 2 to 3.5 MB. A reel poses the Titans and food from the recording, and puts everything back exactly afterwards. Online rooms have no reels (the other players' games decide too much of what happened).
- Tests: full matches on all three maps with "you" driven like a bot: 30 to 45 plays scored (splats, snipes, dodges, a triple splat), both reels picked and played through (title, every shot type, the "Play of the match" card, the fade, then the end card with both buttons); a reel stopped half way puts the match back exactly (positions, health, held food, flying food, the tide, the clock) and the match plays on.

**Version 0.35: no more invisible walls, glasses you can see, bowls with insides, and no meat** (`src/world.js`, `src/map-backyard.js`, `src/map-restaurant.js`, `src/main.js`)

- **Invisible objects, found by a scan.** A new test looks at every solid shape on all three maps from outside and checks that something is drawn where you would bump into it (a Titan is under a metre wide, so a shape a metre or two bigger than its drawing is an invisible wall). It found about 140 of them. The worst:
  - the backyard benches' end posts were solid but not drawn at all (now drawn);
  - the picnic table's slanted legs and the grill's legs were solid as wide upright blocks (now solid along the leg);
  - the restaurant's back bar was a solid block 7 m deep in front of the bottles (now: the back panel, the shelves and each bottle), and the bar, the buffet, the kitchen pass and both kitchen counters were solid under their overhanging tops (now: the cupboards, then the top);
  - the martini glasses, wine glasses and the jam jar were solid cylinders around nearly invisible glass; the coffee maker had a solid block above its pot; the sink tap was a bar under its arch; the mug's handle faced sideways inside a solid box; a fruit bowl, a bread basket, a fruit platter and food on plates were solid well beyond the food;
  - round things (domes, bowls, tree trunks, cans and bottles on their side, the rolling pin, the watermelon, the bananas, the carrot, the croissant, the olive, the cupcake) now have solid shapes that follow their outline: stacked rings for upright ones, round slices for lying ones, short pieces along curves and slanted legs (new helpers in `src/world.js`: `_rod`, `_rodOf`, `_roundCols`, `_lyingCyl`, `_ring`, `_bananaCols`).
  - Glasses and cups are solid up to their drink, then a thin wall up to the rim, so you can stand in them on the drink instead of on an invisible lid.
  - Some things were drawn see-through from one side: the pots on the rack had no bottoms, the mop bucket was the wrong way round (open at its bottom), the knocked-over wine glass had its stem sticking out of its mouth, the croissant's ends were open, half of the backyard's watermelon slice was under the lawn (its solid half stood there invisible). All fixed.
- **Glasses and cups are easier to see:** a little more solid glass, and an opaque rim on every glass, jar and cup (the coffee pot, the jam jar, the spice jars, the dining glasses, the martini and wine glasses); paper cups show their inside and lemonade; the martinis have a drink in them; the mug has coffee in it.
- **Bowls have insides:** a bowl used to be drawn as an outside only, so from above you saw straight through it to the table. Now each has an inside of its own colour and a rim: the dining table's fruit bowl is blue with a cream inside, the bar's bowl of limes red with a cream inside, the stack of bowls on the back counter teal with a cream top (it was orange, like the counter).
- **No meat on any map:** the backyard grill has a zucchini and a ring of pineapple (sausages and a burger patty before), the picnic sandwich has tomato (ham), and the giant burger on the blanket is now a giant cupcake (paper case, three swirls of frosting, a cherry). In the restaurant the carving station's roast is a big wheel of cheese, the spaghetti has cherry tomatoes and basil (meatballs), the steak is a stack of pancakes with butter and syrup, and the meatball on the floor is a giant green olive with its pimento. (Skins are unchanged.)
- Tests: the invisible-object scan on all three maps (about 140 suspect shapes before; after, a few small edges of curved things, 1 to 2 m at most: the carrot's thin tip, a piece of the watering can's spout, the edge of the fruit pile; plus the mop bucket's mouth and the walk-in pickle jar, which are open on purpose); screenshots of every changed spot; launch pads on all three maps (all land where they did before); 90 s bot matches on each map (bots get stuck no more often than before).

**Version 0.34: online Cooking Pot Wars: splatted players respawn instead of the round restarting** (`src/game.js`, `src/potwars.js`)

- **The bug:** the host starts a fresh round when nobody who wants to play is still in the round. It counted only Titans standing up, so in Cooking Pot Wars, when every player was splatted at once (always the case when you play alone with bots), the host restarted the round after 5 s, the same moment the pot would have respawned you.
- **The fix:** a splatted player who played this round and whose pot still stands (or is being carried off) counts as in the round: they respawn at their pot as they should. Once the pots are gone, a fresh round still comes as before.
- Tests (online, two players): both splatted at once respawn in the same round; the host alone splatted respawns; with both pots smashed, a new round starts; and the earlier Cooking Pot Wars online test.

**Version 0.33: online play that works, in every mode** (`src/net.js`, `src/p2p.js`, `src/main.js`, `src/hud.js`, `index.html`)

Why online play failed, found by measuring and by the platforms' own rules:

- **On the claude.ai page, the game was over the room's size limit.** The claude.ai `room` capability takes at most 4 KiB of presence per player (UTF-8 JSON) and refuses a bigger update outright (`invalid_argument`), and the game threw the refusals away silently. The host's updates (its 11 bots, the round, the pots and the event log) were the biggest. Measured over 2 minutes of a hard-bot room: the host's updates were about 2 KB on average, 1 in 10 over 3.4 KB, and the biggest 5.3 KB (Classic), 5.7 KB (Cooking Pot Wars) and 7.6 KB (Chef's Choice). Every refused update was lost, with its throws and knockouts.
- **On the claude.ai page, the public peer-to-peer service can't be reached.** The page runs in a sandbox whose security policy allows no connections but claude.ai's own (`connect-src 'self'`), so PeerJS couldn't reach its server, and only people signed in to claude.ai whom the game is shared with can use the claude.ai room; a friend who opened the link signed out, or as a public link, got a vague "couldn't reach the online service".
- **The public game page wasn't on.** GitHub Pages isn't enabled for the repository yet (it reports `has_pages: false`), so https://btbeep-luftikuss.github.io/foodfightgame/play/ doesn't exist until the repository owner turns it on (Settings, Pages, Deploy from a branch, this branch, `/docs`).
- **A player could end up in a different place from the others.** Each page tried the peer-to-peer service first and the claude.ai room second, so one player whose network blocked a direct line to the room's host fell back to the claude.ai room while the others stayed peer-to-peer, and they never met.

What changed:

- **Every update fits in 4 KiB (3,900 bytes, measured in UTF-8).** Throws leave out every field a receiver assumes anyway (about 140 bytes each instead of 190 to 230), velocities go to one decimal, and a bot's name, colour and skin come round every 10th update instead of every one (the host's bots: 1.1 to 1.3 KB instead of 1.4 to 1.6). The events are packed by how often they've gone out: those sent the fewest times first (pot moves count a fifth, so they go out five times as often), each sent several times in case one update is missed. Receivers now keep the numbers of the events they've had, so events may arrive in any order. Any number that isn't finite goes out as 0, and the update is sent as plain JSON.
- **Fields go away properly.** The room merges each update into the last one, so a player who stopped hosting kept saying they hosted (with old round and bot data); now what isn't yours goes out as `null`, which takes it off (the peer-to-peer rooms do the same now).
- **One way per page:** on claude.ai the game uses the claude.ai room; anywhere else (the public game page) the peer-to-peer service. Everyone who opens the same link meets in the same place.
- **Clear messages:** the Play online screen says who can join from where you are; joining says why it failed (on claude.ai: not signed in or not shared with you, with the public page's link; elsewhere: the matchmaking server can't be reached, or the room's host can't be linked to). A refused update, or the room ending, is noted in the browser console, and the top pill says Offline if the room ends.
- **Peer-to-peer:** more STUN servers (Google's and Cloudflare's) besides PeerJS's relay (TURN) servers, a longer wait for a line through a relay (8 s), and up to 20 s to find the room.
- Tests: update sizes over 2 minutes of hard-bot rooms in all three modes (biggest 3,899 bytes, none over 4,096), with a stand-in room as strict as claude.ai's (it refuses over 4 KiB or non-JSON values); a storm of 40 extra throws a second from a host running at only 5 frames a second (far fewer updates than a real game's 30 a second): in Classic every throw reached the other player, in Cooking Pot Wars with 13 Titans 792 of 824, and over real peer-to-peer 837 of 842; the claude.ai path end to end (a stand-in claude.ai room: two players, the host's bots, throws seen); the messages for a viewer claude.ai doesn't admit, a matchmaking server that can't be reached, and a host that can't be linked to; and the earlier online tests (Cooking Pot Wars over the mock room and over real peer-to-peer, the alts online, Duos).

**Version 0.32: steadier online rooms, for Cooking Pot Wars above all** (`src/p2p.js`, `src/net.js`, `src/potwars.js`)

- **A room no longer breaks when the host's line to the introduction server hiccups.** Before, any error on that line after the room was up shut the host down completely, so everyone lost the room (long Cooking Pot Wars matches were the most likely to hit it). Now the host keeps every player and quietly reconnects to the server every few seconds so newcomers can join again.
- **3 or more players:** a newcomer used to get everyone's state in one message, and with three or more players that could pass PeerJS's limit (about 16 KB) for one message, which dropped the newcomer. Now it's one message per player. Messages that would be too big drop their oldest throw events first (never the pot moves), and a "message too big" or "not open yet" warning no longer counts as a lost connection.
- **Cooking Pot Wars: a player who joins after the setup** on a team of bots now gets their own pick of the 5 foods the pot spits out (it used to stay random).
- Tests: Cooking Pot Wars over the real peer-to-peer rooms (a local PeerJS server, separate browser profiles): pots placed, smashed, carried home, turret shots and menus agree; 5 players in one room, with the host losing the introduction server mid-game and a fifth player joining after.

**Version 0.31: ultimate alts for every food, and a third map: the restaurant** (`src/abilities.js`, `src/foods.js`, `src/actors.js`, `src/items.js`, `src/bots.js`, `src/map-restaurant.js`, `src/hud.js`, `src/net.js`)

- **Every food's alt (Q, F or right click) is now a big power move**, with a call-out under the crosshair, a coloured flash, a camera kick, hit-stop on big hits, shockwave rings, new sounds and particles. The HUD shows each alt's cooldown in seconds, and a chime says when it's back.
  - **Tomato: Dash.** A tackle for half a dash's stamina (15). Slam into a Titan or a wall and a second tomato bursts in a big splat (up to 48 damage, knockback, a slippery puddle). No second tomato: just a bump. 3 s.
  - **Ice Cube: Ice Storm.** Throws a ball of 3 ice cubes; where it lands a whirlwind (10 m) pulls every enemy toward its eye, spins them, slows them 35% and nibbles at them for about 4 s. 8 s.
  - **Watermelon: Smash.** In mid-air, slam down. The higher you fall from, the bigger the hit: 26 damage in 4 m from a short hop, up to 100 damage in 16 m from very high (Mega Jump first, then Smash). 3 s.
  - **Soda Can: Mega Jump.** From the ground only: a geyser launches you about 23 m up and blasts everyone within 6.5 m (up to 34 damage, thrown upward), leaving a sticky soda puddle. 5 s.
  - **Grapes: Juice Ball.** A giant ball of juice; it splats into a 6.5 m purple puddle that slows everyone in it by 45% for 8 s. (Grapes can't be eaten any more; bananas still heal.) 4 s.
  - **Pineapple: Spike Line.** Up to 15 giant spikes burst up one after another along the ground ahead (about 23 m); a spike that comes up under a Titan deals 24 and throws them back; the spikes then hurt and slow whoever touches them for about 3 s. 6 s.
  - **Jelly Cube: Jump Pad.** Bounces you about 22 m up (it was 12), keeps your run-up, and has a durability meter: 6 bounces, then it bursts. 45 s, 2 per player. 2 s.
  - **Carrot: Teleport.** Uses 3 carrots. A 1.4 s wind-up (purple ring; you move at half speed); any hit cancels it and you keep the carrots. Then a slow, glowing carrot flies (42 m/s against a carrot's 210) and you warp to wherever it lands. 6 s (2 s after a cancelled one).
  - **Blueberries: Berry Spiral.** Uses 30 berries: for 2 s, three arms of berries spiral out in every direction (120 berries). 7 s.
  - **Chili Pepper: Flamethrower.** About 1.8 s of flames in a short cone (7.5 m): 45 damage a second and burning; flames stay on the ground for 5 s and burn whoever walks through them. 7 s.
  - **Throwing a chili** now has a 3 in 10 chance to set you on fire too (water puts it out).
  - Banana (eat), Cheese (shield) and Cookie (Sugar Rush) keep their alts. The Pan now fires any food's new alt without its cooldown (its old specials for melons, pineapples and berries are gone).
- **Bots use the alts**: tackles at short range, storms and juice balls at mid range, smashes from a jump, mega jumps and flamethrowers up close, spirals when crowded, spike lines down a lane, jump pads to reach enemies up high, and teleports into the safe zone or away when nearly out.
- **Online:** a Titan's ability moves it on its own game; the area part (a splat, a shockwave, a whirlwind, spikes, a spiral, flames) goes out as an `ab` event and every game applies it to its own Titans, like every other hit. The thrown ability foods are ordinary throws. Jump-pad bounces (`jb`) wear the pads down on every game.
- **New map: Chez Titan, the Restaurant** (`src/map-restaurant.js`): a candle-lit dining room in the same frame as the kitchen. A long skirted buffet in the middle (the main high ground) with chafing dishes, a three-tier wedding cake to climb, a punch bowl that gets you Wet, a carving station with a hot warming plate and the Giant Tomato; the bar along the back wall with beer taps, an ice bucket (Wet on top), a mirror, shelves of bottles, a neon sign and tall stools; the open kitchen pass with a flat-top griddle that heats up like the stove, a deep fryer and plates under heat lamps; four round tables with chairs, three red leather booths, and a stage with a grand piano to stand on or hide under. On the floor: a meatball, a champagne bottle on its side, a croissant, a slippery spill of wine, a tipped-over mop bucket, a fork, a roll and a cork. 17 launch pads, 68 food spawns. Pick it under Map (vs bots or for an online room).
- **Physics fixes (every map):** falling fast (at lower frame rates, or in a Melon Smash) could pass through a ledge's top and push you off its side instead of landing; now you land. Launch pads now carry you along their whole arc to where they aim (steering in mid-air used to bleed the speed off, so the long backyard pads fell short).
- Tests: every alt offline (damage, costs, cooldowns, interruptions), the area alts hurting another player's Titan on their own game (mock room), jump-pad meters agreeing across games, all launch pads on all three maps (walking and sprinting), 100 s bot matches on the restaurant in Classic and Chef's Choice (bots used 10 different alts), an online room on the restaurant, and the earlier tests (coins, Cooking Pot Wars, Duos online).

**Version 0.30: coins and the first skin pack** (`src/coins.js`, `src/skins.js`, `src/main.js`, `src/game.js`, `index.html`)

- **Coins.** Every match vs bots, and every online round you play, pays coins: 10 for playing, 15 per splat, 4 for each Titan you outlast (up to 44) and 60 for a win. The end card shows the receipt; online, a banner shows it after the round. New players start with 500 (enough for a first skin). The wallet is kept on this device, like the chosen skin.
- **The Snack Pack:** six new skins: Burger Boss (rare; a burger hat), Donut Dynamo (rare; a frosted donut float ring), Ice Cream Ace (epic; three scoops and a cherry, a waffle-cone jetpack), Pizza Pilot (legendary; flying cap, goggles, pizza-slice wings), Broccoli Bandit (uncommon; broccoli crown, bandit mask, loot sack) and Taco Tumbler (uncommon; taco backpack, lime cap).
- **The Locker is a shop now.** Pack skins cost 300 (uncommon), 500 (rare), 800 (epic) or 1,200 (legendary); the whole pack costs about two thirds of that (2,350 instead of 3,600), and after buying some, the rest of the pack is discounted the same way. Tap a skin you don't own to try it on the stage, then buy it. The 13 earlier skins stay free. Bots wear pack skins too, and online everyone sees the skin you bought.

**Version 0.29: play online with anyone who has the link** (`src/p2p.js`, `src/net.js`, `scripts/build.mjs`, `docs/play/`)

- **No invite or sign-in needed.** Online play now runs first over a free public peer-to-peer service (PeerJS, bundled into the page): the game's traffic goes straight between players' browsers, and the public server only introduces them. Anyone who opens the game and types the same room code joins, whether or not the page was shared with them on claude.ai.
- **How a room works (`src/p2p.js`):** the first player in a room becomes its hub (it claims the id `tinytitans-foodfight-v1-<room code>`); everyone else connects to the hub, which passes each player's presence on to the others. If the hub leaves, the others race to claim the id; one becomes the new hub and the rest reconnect, so the match carries on. It offers the same small room interface as the claude.ai `room` capability, so the game code above it is unchanged. The hub ties each connection to one player and drops oversized or malformed messages; `src/net.js` still checks every value.
- **Fallback:** where the public service can't be reached (some networks and pages block it), the game uses the claude.ai room as before (people the page is shared with, signed in). Players on the two can't see each other.
- **Public game page:** the build also writes the full page to `docs/play/index.html` for GitHub Pages: https://btbeep-luftikuss.github.io/foodfightgame/play/ once Pages is switched on for the repository (Settings, Pages, deploy from the branch, folder `/docs`).
- Tests: a local PeerJS server (the `peer` npm package, not part of the game) with three players in separate browser profiles: everyone sees everyone, the hub leaving hands the room over, and a late joiner gets in after that.

**Version 0.28: pot menus, steady turrets, bigger stacks, more solid scenery**

- **Turret gunners sit still.** Anyone in a turret ignores moving, jumping and dashing. Bots kept hopping on the lid because their usual random jumps and "I'm stuck" hops kept running.
- **Bigger stacks:** a stack holds up to 99 of a food (blueberries 600), up from 30 (240).
- **Pot menus (Cooking Pot Wars).** Each team picks the 5 foods its pot spits out.
  - Pick yours on the Play screen (Play vs bots; Start waits for 5) or in the loadout card online.
  - The team's players vote (first picks count a little more), and the host keeps counting through the 30 s setup. Bot teams get 5 at random.
  - Online every Titan shares its pick (pm) and the host shares each pot's menu. When the pots go down the feed says what yours cooks.
- **More solid things.**
  - Backyard: the kiddie pool's rim is now a ring you climb or jump over (you wade inside and get Wet), instead of a solid lid over the water. The beams and posts under the benches, the grill's legs, the ice cubes by the cooler, the cooler's handle and the watering can's spout are solid too.
  - Kitchen: the mug's handle, the faucet's arch and the toaster's lever are solid.

**Version 0.27: Cooking Pot Wars, carriers and manned turrets** (`src/potwars.js`)

- **A carried pot goes home if its carrier falls.** A smashed pot rides on its smasher's back; if they're splatted (or leave), it's back at its spot with half its health and its team respawns again.
- **Watching the carrier.** While your team's pot is being carried, your team's knocked-out Titans don't respawn. They watch the carrier (the spectator camera follows them) and come back if the carrier falls; if the carrier gets it home, they're out. A team isn't out while its pot is being carried. Bots go after whoever carries their pot.
- **Turrets need a gunner.** Press **T** at your own pot (phones: the Turret button) to climb in. You sit on the lid, the barrel turns with your aim, and your throws come out of it with the turret's power. Press **T** again to climb out. One gunner per turret; a smashed pot throws its gunner out. Guarding bots man their team's turret.
- **Online:** the host's pot state now says whether a pot stands, is carried off, or is gone. The host puts a pot back when its carrier is down. Every Titan's state says whether it sits in a turret, so the barrel turns for everyone.

**Version 0.26: teams in every mode, Cooking Pot Wars online, a menu in screens** (`src/teams.js`, `src/potwars.js`, `src/game.js`, `src/net.js`, `src/main.js`, `index.html`)

- **Teams everywhere.** Classic, Chef's Choice and Cooking Pot Wars all play Solo (Pot Wars excepted), Duos (6 teams of 2), Trios (4 of 3) or Squads (3 of 4), with 12 Titans in all.
  - Teams: Tomato, Blueberry, Lime, Butter, Grape and Mint. Each starts together in its own patch of floor.
  - Teammates can't hurt each other, and bots never aim at their own team. The last team with anyone standing (or, in Pot Wars, a pot standing) wins.
  - The team bar under the top pill shows every team, how many of its Titans are up and, in Pot Wars, its pot.
- **Pick your team.** Play vs bots: "Your team" on the Play screen (or Any team), and bots fill every other place. Online: the loadout card lists every team with the players on it. Pick one (full teams are greyed out) or Any team (the emptiest).
- **Online.** The room's settings carry the mode (Classic, Chef's Choice, Pot Wars) and team size. Every Titan's shared state carries its team and the pot on its back.
  - The host fills each team with bots around the players. When someone joins a team bots already filled, one of its bots moves to a team with room (or leaves).
  - Teammates online can't hurt each other either, and the round ends with "Team X wins".
- **Cooking Pot Wars online.** The host owns the pots: it places them, takes ladle hits, decides who smashed a pot, counts pots carried home, and shares every pot's state with everyone (with the round number, so a new round never takes an old round's pots).
  - Players send their pot moves as events: setting the pot down, a ladle hit (at most 4 every 2 s, checked against where they stand), a pot carried home. These events stay in the shared log for 3 s so none are missed.
  - The host announces who smashed a pot, so it lands on the right back.
  - Turret shots go out as fired, with their power, so every game applies the same damage.
  - Each player respawns their own Titan while their pot stands; the host respawns its bots. You can drop in through the 30 s setup and 25 s after it, while your team's pot stands.
- **Menu in screens.**
  - Home: Play vs bots, Play online, Locker, Settings, How to play.
  - Play vs bots: mode cards, team size, map, bots, your team, Chef's foods, and a Start button that says what it starts.
  - Play online: name, room code and the room settings if you start it.
  - Locker, Settings (graphics) and How to play (controls, foods, utensils, teams).
  - Every screen has a Back button (Esc works too), and the mode, team size, map and team you pick are remembered.

**Version 0.25: Cooking Pot Wars** (`src/potwars.js`; Play vs bots)

- A team mode like Bed Wars, with cooking pots: 4 teams of 3 (you and 2 bots on Team Tomato, against Blueberry, Lime and Butter), each starting in a corner of the floor. No Soap Tide.
- **Setup, 30 s.** Each team picks where its pot goes: press **G** where you stand (phones: the Ladle button). Bot teams set theirs where their leader stands. Nobody can be hurt meanwhile, and a team that didn't choose gets its pot at its leader's feet.
- **Pots** have 300 health and spit out a random food every 10 s. You respawn beside your pot 5 s after a splat, for as long as it stands.
- **Ladle (G):** every Titan's melee swing. It only hurts pots (15 a hit, 20 hits for a fresh pot), and it's the only thing that does.
- **Smash a pot** and it goes on your back. Carry it to your own pot without being splatted (a splat loses it): your pot gets +150 health, spits food faster, and its turret goes up a level.
- **Turret:** stand at your own pot and your throws come out of its turret, 1.6× damage (+0.4× per pot carried home) and faster. Only your team can use it, and a smashed pot takes its turret with it.
- Every Titan has 75 health. 12 utensils lie around the map at the start, and delivery boxes still come in. No hurting your own team.
- **Bots:** they ignore teammates; one per team raids from the start (all of them after 70 s, or once their pot is gone), the rest guard their pot and use its turret. They carry smashed pots home.
- **Winning:** a team is out when its pot is gone and nobody on it is left standing. The last team standing wins.
- A team bar under the top pill shows each pot's health, its turret level and how many Titans each team has up.

**Version 0.24: pick your loadout online, and a spectator mode** (`src/spectator.js`, `src/game.js`, `src/net.js`, `src/main.js`)

- **Loadout card.** After joining an online room, you pick 3 foods and a utensil, then press Ready (or Drop in while a round is young), or Spectate to only watch.
  - Picks are remembered and shared with Chef's Choice in Play vs bots.
  - In Classic you start with a stack of each food (more lies around the map); in Chef's Choice they never run out.
  - The card opens again from the spectator bar (Play / Change loadout) between rounds. A new pick counts from your next drop.
  - Bots bring a loadout too: 3 random foods, and a utensil 6 times in 10.
- **Spectator mode,** whenever you're out of the round: splatted, waiting for the next one, or only watching. It works offline too, after "Keep watching".
  - *Cinematic:* a director that scores every Titan for action and frames the hottest fight. Action counts hits given and taken (every client sees every hit), throws, charging, low health, and players count extra. Two Titans trading shots are filmed side-on: framed for the screen's shape, never jumping the line between them, a slow dolly drift. When it's quiet, it rides behind or ahead of a Titan on the move. An overall view of the arena comes at least every 30 s. It cuts between shots (4–11 s each), holds on a splat for a moment, and finds a new angle when scenery hides the fight.
  - *Overview:* the wide shot only, slowly circling the Soap Tide and leaning toward where the Titans are.
  - *Follow:* pick a Titan in the bar at the bottom (or tap them on the map, or use the arrow keys) and the camera rides over their shoulder, looking where they look. When they're splatted, it moves on to whoever got them.
  - *Minimap:* a top-down picture of the map, taken once per map from the game's own renderer. It shows everything below 21 m, with the floor as one flat colour; tall things it cuts through are drawn solid. On top: the Soap Tide (and where it's heading), every Titan still in (players bigger, the one you watch ringed) and the camera's view cone.
  - *Bar and card:* every Titan still in, with their splats ("bot" marks the host's bots online). The card shows the Titan you follow: health, splats, how many Titans are left and everything they carry (foods with counts, utensils, what's in hand). Other players' kits now travel in their shared state as short codes, so a spectator sees them too.
- **Online rounds.** Only players who want to play drop in, and the host fills the room with bots around them. You can drop into a round up to 25 s in. When no player is in the round and someone is waiting (or a lone Titan has the room to itself while someone waits), the host starts a fresh round within a few seconds instead of making everyone watch bots to the end.

**Version 0.23: handles only where they belong, and fingers that wrap them** (`src/utensil-models.js`, `src/human.js`, `src/viewmodel.js`, `src/actors.js`)

- The handles 0.22 added to the gadgets are gone. Each utensil now has one of two hold styles (`utensilHold(id)`):
  - *grip* (knife, spoon, blow torch, whisk, rolling pin, spatula, deep fryer, colander, peeler, pan): a slim handle (`HANDLE_R` 0.021) that runs through the hollow of a closed fist.
  - *palm* (ice cream machine, blender, microwave, grater, mortar and pestle, toaster, cotton candy machine, popcorn popper, mixer, oven mitt): rests on the open, palm-up hand.
- Why the fingers clipped: the first-person fist was curled so tight that its hollow (0.010) was less than half the handle's width, and third-person hands were nearly flat. `GRIP` in `human.js` now sets a curl for each view so the hollow fits the handle (first person: curl 1.2, hollow 0.0112; third person: curl 0.9, hollow 0.0177). The handle sits exactly on the hollow's centre, along the knuckle line.
- Third-person Titans curl their left fingers and turn the palm up for gadgets (`palmAnchorL`, `toolPalm` pose).

**Version 0.22: no utensil clips through the hand** (`src/utensil-models.js`)

- Every utensil now has a real handle where the fist closes, and the rest of it sits above the fist. Before, the bulky ones sank into the hand: the blender, grater and mortar bases swallowed it, the microwave, toaster, popcorn bucket and cotton candy tub sat on the fingers, the mixer's body and the oven mitt's cuff went through them. Gadgets (ice cream machine, blender, microwave, toaster, cotton candy machine, popcorn popper, mixer) now sit on a handle like a hand tool, the grater and mortar stand on one, the oven mitt is held by its cuff loop, and the rolling pin, spoon and pan have longer handles. This holds in first and third person and online.
- `fistClearance(id)` checks it: every part except the handle is tested against the fist (within 0.1 of the handle's axis, 0.14 above or below the grip), points and triangle middles. All 20 come out clear.

**Version 0.21: a second map, online rounds with bots, slower cookies and a knife that dices** (`src/map-backyard.js`, `src/net.js`, `src/game.js`, `src/utensils.js`)

- **New map: The Backyard BBQ.** A lawn under an open sky, fenced in, with a house and trees beyond the fence. In the middle stands a giant picnic table with a red gingham cloth (the main high ground, like the kitchen island) and two benches alongside it. There's a kettle grill whose coals heat up and burn like the stove burners (sausages and a burger on the grate, a bag of charcoal for cover), a cooler to climb with a puddle of melted ice, a kiddie pool that gets you Wet (with a rubber duck to hide behind), and a picnic blanket with a giant sandwich, burger, corn cob, ketchup and mustard bottles, a slice of watermelon, paper cups and a honey spill. Two trees, a hedge, a garden gnome and a watering can give cover, and 14 spatula pads fling you onto the table, the benches, the cooler and the grill. The giant tomato sits on the table. Pick the map on the menu (Play vs bots or Play online); it's remembered, and the bots behind the menu move there at once. Both maps share the same footprint and floor height, so physics, bots, the Soap Tide and online work the same on either; the world now builds into one group and can be taken down and rebuilt (`World.dispose`, `Game.setMap`).
- **Online plays like Play vs bots.** Rooms now play rounds: everyone drops in on napkin gliders, the Soap Tide closes in phase by phase with grocery drops, the last Titan standing wins, and the next round starts 6 s later. Knocked-out players watch until the next round, and players who arrive mid-round join at the next drop. Rooms can have bots (None, Easy, Medium or Hard; they fill the room up to 10 Titans), Classic or Chef's Choice (your 3 foods from Play vs bots, or 3 random ones; heal crosses instead of food) and either map. The first player in a room hosts it: their game runs the round clock, the tide and the bots, and shares them in its presence (room settings, round state and every bot's state); bot throws, peel traps and trampolines go out as the host's events, and bot knockouts as a `bd` event. Everyone else follows, switching to the room's map and mode on arrival. Hits on a bot are decided by the host's game (everyone simulates every throw, so your food hurts the host's bots, and theirs hurt you). If the host leaves, whoever has been there longest (or has the lowest id) takes over and starts a fresh round with their own bots. Splats, kills and the scoreboard (bots included) carry on across rounds.
- **Cookies are slower:** 11 m/s (was 18), so a sprint, a dash or a sharp turn can shake one off.
- **The Knife no longer plays like the Blender.** It dices a cheese wheel or watermelon into a spread of 5 mini cheese balls or mini melons that roll out along the floor (each hits softer and smaller, and a mini melon just bursts instead of splitting into chunks), and slices other foods into a fan of 3 that sweeps side to side. The Blender still fires a straight jet that slicks the floor.

**Version 0.20: bot difficulty** (`src/bots.js`)

- **Easy, Medium and Hard bots,** picked on the menu above the game modes (remembered for next time). Easy bots aim loosely (skill 0.1 to 0.35), think every 0.45 s, only notice enemies within 45 m, wait 0.9 s before throwing at a new target, throw 60% less often and dodge half as much. Medium is the bots as they were (skill 0.3 to 0.75). Hard bots (skill 0.75 to 0.95) lead their shots almost perfectly, think every 0.15 s, see 80 m, react in 0.1 s, throw 25% more often and dodge 50% more. In a test where three bots attacked a Titan standing still for 40 s, it took about 110 damage on Easy, 290 on Medium and 660 on Hard.

**Version 0.19: slower Titans, shorter jumps, splats on every surface, and plates that fit what you carry** (`src/stains.js`, `src/dials.js`, `src/actors.js`)

- **A bit slower and lower.** Walking is 5.6 m/s (was 6.5), sprinting 8.5 m/s (was 10) and the dash 24 m/s (was 28). A jump reaches 5 m (was 6) and the double jump adds 4.5 m (was 5), about 9.5 m in all: still enough for the sugar-cube steps and the colander dome.
- **Splats wrap around things and land everywhere.** Stains used to be painted onto flat rectangles (counter tops, box sides, floor and walls), so they stopped dead at every edge and never appeared on round things. Now each splat is a decal cut out of the real scenery triangles around where it lands: it runs over the lip of a counter and down its front, curls round the giant apple, bean cans, colander, fallen chairs and table legs, and splashes up walls. Splats on a table top don't leak onto the legs underneath (anything hidden under the surface that was hit is skipped). The pictures come from one atlas and every stain in the kitchen sits in one buffer, so all of them together are a single draw call; when it's full, the oldest stains are painted over. A big splat costs about 3 ms, a blueberry splat a few hundredths of a millisecond.
- **Phone plates fit what you carry.** A plate now has one place for each food (or utensil) you carry, spaced evenly round it: two foods sit half a turn apart, four a quarter turn. Every notch is something you can use, the plate turns either way, and the same short thumb movement (about 60 degrees) brings the next item round whether you carry two things or five. With one thing it just spins and settles back.

**Version 0.18: 3D utensils, held in your left hand** (`src/utensil-models.js`, `src/viewmodel.js`, `src/human.js`)

- **The utensils are 3D models now,** built like the food: simple rounded shapes in glossy plastic, polished steel and wood, without the outlines and cartoon faces of the design sheet. All 20 are new: a red-handled chef's knife, a soft-serve gun with a swirl and a cherry, a spoon, a blow torch with a blue pilot flame, a balloon whisk, a smoothie blender, a rolling pin, a pocket microwave with a glowing window, a box grater, a slotted spatula, a fry basket full of fries, a mortar and pestle, a chrome toaster with toast, a colander full of holes, a cotton candy tub, a striped popcorn bucket, a Y-peeler, a hand mixer, a quilted oven mitt and a frying pan. Each is merged into one shape per material (at most four draw calls).
- **Held in the left hand.** Every Titan carries the utensil in hand in their left fist with the forearm raised, so you can see what an enemy is carrying; online players' utensils show in their hands too. The floating sticker over the shoulder is gone.
- **First person:** your own left arm (same skin and sleeve as your Titan, fingers wrapped around the handle) holds the utensil in the lower left of the view. It dips out of view and back when you switch utensils and kicks forward when you throw.
- **Everywhere else too:** loose utensils on the floor are the 3D model spinning over its ring, and the HUD plates, phone dial, menus and delivery-box labels use pictures rendered from the 3D models.

**Version 0.17: a utensil kit, plate dials on phones and a cleaner HUD** (`src/utensils.js`, `src/dials.js`, `src/hud.js`)

- **Carry three utensils.** New utensils go into an empty slot (straight into your hand if it's empty); with all three full, a new one swaps out the one in your hand. Switch with 6, 7 and 8 or R (the next utensil). Utensils in your pocket keep cooling down, switching cancels a charge in progress, the same utensil can't be carried twice, and a knocked-out Titan drops all of theirs. A swapped-out utensil can't be picked straight back up until you step away from it. Bots still carry one.
- **Plate dials on phones.** The food and utensil bars are gone on phones. Instead a china plate sits in each bottom corner (food on the left, utensils on the right), and only the quarter with the item in your hand shows. Turn a plate with your thumb like a dial: it settles into each slot as you turn, clicks (with a buzz on phones that support it), and springs into place with a small overshoot when you let go. A tap steps to the next item. Empty food slots are skipped, the plate shows how much of the food you have left, the item's name pops up for a moment, and when a food runs out the plate turns to the next one by itself. The aim stick and buttons were moved around the plates for both upright and sideways phones, the Alt button says what it does (Eat, Shield, Vault…), and the Menu button is now a pause button that opens the pause card.
- **Cleaner HUD (desktop and phone).** Health is in the top-left corner with a heart, the glaze shield as a thin blue bar over it (only when you have some) and stamina under it; status chips sit below in single words. The two tags and the Soap Tide banner became one small pill at the top: tide timer, Titans left, your splats (online: connection, players, splats). The kill feed keeps 3 short entries that fade after a few seconds, the frame counter is hidden (add `?fps` to the address to show it), the hint line is just the food's name and its alt key, the utensil card became three small utensil plates next to the food plates (with a heat ring for the Deep Fryer and Oven Mitt), and utensil messages only appear when something needs attention (overheated, cooling down, no effect, let go).

**Version 0.16: utensils for every food, delivery boxes and a busier kitchen** (`src/utensils.js`, `src/world.js`, `src/input.js`)

- **Mouse lock is back for good.** A refused lock request (Chrome refuses for about a second after you press Esc, so clicking Resume or Play again quickly used to fail) no longer switches mouse lock off for the rest of the session: the game retries once the second has passed, every click on the game tries again, and a "Click to lock the mouse and aim" hint shows while it's unlocked. If a browser never allows the lock, clicks still throw.
- **Utensils work with every food.** Splitting utensils (Knife, Spoon, Grater, Blender, Popcorn Popper) cut cheese wheels, watermelons, bananas and pineapples into proper pieces (cheese chunks, melon chunks, banana slices that leave a slippery splat, pineapple chunks that plant spikes) and split grapes and blueberries into more, smaller pellets. Rolled foods get the zone effects when they stop rolling, the Toaster makes a rolling wheel scorch the floor, and the Rolling Pin and Colander speed it up. For grapes and blueberries, zone and status effects ride on one pellet per throw (one berry in six) so a volley isn't eight vortexes; the Blow Torch lights blueberries after 3 s of steady fire and the Microwave turns one berry into a plasma orb every 1.5 s. The Mixer blends any two foods. The only "No effect" left is the Mortar with a boomerang banana and the peel with utensils that can't change it.
- **The banana peel trap works with six utensils:** Ice Cream Machine (ice patch), Whisk (a vortex that drags enemies onto it), Deep Fryer (oil slick), Cotton Candy Machine (sticky web), Mortar & Pestle (lobbed onto your aim point) and Oven Mitt (hurled 18 m ahead).
- **The Pan gives foods without an alt one:** smash a watermelon at your feet, plant a pineapple spike field, or fire a ring of 16 blueberries. With the cheese wheel it raises the shield at once, tired or not.
- **Delivery boxes.** Utensils now arrive in cardboard boxes that parachute in on a striped napkin, with a coloured light beam and ring so you can find them; the utensil inside is on the label. Three are waiting at the start and a new one drops every 16 to 24 s (up to 6). Walk into a box to open it, or splat it open with any food from range and race for the utensil that falls out. Bots without a utensil go and open boxes.
- **A busier kitchen.** New cover and things to climb: a bitten apple, a whole watermelon, a broccoli tree to hide under, a dropped donut you can stand in, a giant carrot and banana, a red pepper, an orange, a block of Swiss cheese, a cracked egg whose white is slippery, a pickle jar on its side you can walk into, spilled cereal, three knocked-over dining chairs (seats and backrests become walls, legs become hurdles), a pile of fruit in the table's bowl, and a loaf of bread, a pineapple and a bunch of bananas on the back counter, plus a strawberry on the island. All the giant food is vertex-coloured with two shared materials, so it adds only a few draw calls.

**Version 0.15: support utensils** (`src/utensils.js`, art in `docs/utensils/`)

- **20 utensils that boost your food.** They float around the kitchen on coloured rings (8 spots, a new random one 25 s after one is taken). Walk over one to carry it; you carry one at a time and a new one swaps out the old (since 0.17 you carry three). Knocked-out Titans drop theirs. In Chef's Choice you can also pick a starting utensil, and bots may bring one.
- **The food is always the shot.** A utensil rewrites the throw (splits it, coats it, speeds it up, flattens it, adds a charge) and adds an effect before or after the food's own impact, so a tomato still splashes and slows and an ice cube still freezes. Each utensil lists which foods it works with; the HUD says "No effect on Banana" when it doesn't apply.
- **Every boost has a cost:** extra food used, longer holds (Blow Torch 3 s, Microwave 1–2 s with an overcharge that pops on you, Ice Cream Machine and Mixer prep), heat that overheats (Deep Fryer, Oven Mitt), cooldowns (Oven Mitt, Peeler, Pan), recoil and self-slows (Colander, Blender), ricochets that can hit you (Rolling Pin), short range (Spoon, Grater) or a short random fuse (Popcorn Popper).
- **Zones:** the Whisk leaves a vortex that pulls enemies in, the Mortar & Pestle a drifting cloud of the food's effect, the Deep Fryer a burning oil slick and the Cotton Candy Machine a sticky web that fire or water destroys.
- **The Pan** fires your food's alt ability (Q) without its cooldown, slams a shockwave around you, then roots you briefly; the Pan has its own 7 s cooldown.
- **Looks:** pickups and the HUD use the same cartoon art as the design sheet, a small badge shows the utensil each Titan carries, and boosted food has its own look in flight (soft-serve swirl, flames, a plasma glow, an oil coat, a hex shield, a second food orbiting it, a spinning disc) and its own trail.
- **Online:** boosted throws carry the utensil and its numbers, so everyone sees the same projectile; incoming values are checked and clamped. Each player's utensil is shown on their badge.

**Version 0.14: new player models** (`src/human.js`)

- **One sculpted, skinned body per Titan** instead of about 20 capsules and spheres. The torso is lofted from cross-sections (chest, shoulder blades, spine, waist, glutes) with a ribbed crew-neck collar, a shirt hem over a belt with a buckle, and jeans. Arms and legs are single continuous limbs that bend smoothly at the elbow and knee (vertices blend between two bones), with deltoid, biceps and calf shapes, sleeve hems and flared pant hems. Hands have four fingers and a thumb (three joints each). Sneakers have soles, a toe bumper, a heel tab and laces, with socks showing above them.
- **A real face:** the skull is sculpted from a sphere (narrowing jaw, chin, cheekbones, eye sockets, temples, flat forehead). Eyes have a white, an iris, a pupil and a catchlight; upper eyelids blink every few seconds on their own bone. There are brows, a nose bridge, tip and wings with nostrils, upper and lower lips, a mouth line and ears.
- **10 hairstyles** (short with a fringe, spiky, long, bun, buzz, curly, mohawk, ponytail, bob, afro) and **3 beard styles** (stubble, full, goatee). Hair is a shell over the scalp that dips just under the skin past the hairline, so the hairline is a smooth curve. Each Titan also gets its own eye colour, sneakers and a height within ±4%.
- **Animation:** an 18-bone skeleton is posed every frame. There are walk and run cycles (thigh swing, knee bend on the swing leg, foot roll, hip bob and sway, spine counter-twist, arm swing with elbow bend) and poses for jumping, falling, gliding with the napkin, dashing, tripping, winding up and throwing, rapid-fire aiming, eating, the cheese shield, carrying a watermelon and flinching when hit. The head and chest tilt with the aim, and online players' aim pitch is sent so you see where they look.
- **Palette shader:** each vertex stores a part id (skin, shirt, cuffs, gloves, belt, buckle, shoes, soles, laces, iris...). The vertex shader looks up colour, roughness, metalness and glow in the Titan's palette. The whole body is **one draw call** whatever the outfit, and skins restyle it for free (long or short sleeves, gloves, boots, trims, collars, metal parts, glowing suits). A per-vertex AO term darkens armpits, creases, the crotch and under the chin.
- **Level of detail:** about 9k vertices within 30 m (14 m on Low) and 1.5k beyond, sharing the skeleton. Draw calls in a bot match went *down*, 208 → 170. Building all the geometry takes about 60 ms at startup.
- **Skins refitted:** every costume piece was remodelled around the new head and body and attached to the head, chest or hip bone, so helmets turn with the head and capes and backpacks move with the chest. Each skin also has full clothing colours (the ninja's red sash and gloves, the hero's red boots and gloves, the robot's chrome, the knight's chainmail).
- **First-person arm:** your own forearm and hand with fingers cupped under the food, in your skin tone, sleeve and gloves.
- **Locker:** 2x-resolution thumbnails and a live 3D turntable of the selected skin that idles, blinks, looks around and waves when you pick it. You can drag it to spin; its small renderer only runs while the Locker is open.
- Face hits use the new head position (hit sphere at 1.74 m). The first-person eye height is 1.72 m.

**Version 0.13:**

- **Food stains on every surface** (`src/stains.js`), not just the island top: the floor, the top of every counter, table, chair, box, can and plate, the sides of boxes and cabinets, and all four kitchen walls. Wall hits stain the wall; big splashes on the floor or a counter also run up nearby walls and cabinet fronts; juice from a Titan hit in mid-air lands on the ground below. Round props (glasses, fruit, the giant tomato) stay clean because a flat stain would float off them.
- How it stays cheap: every surface is cut into 512 px tiles, and a tile only gets a canvas, texture and mesh the first time it's splatted, so clean surfaces cost nothing. Each splat is generated once in metres and drawn into every tile it touches (no seams). Dirty tiles upload at most every 80 ms, and the tile count is capped per preset (70 / 90 / 110). A 90-second bot match stains about 40-55 tiles.
- Stains are less glossy (roughness 0.18 → 0.5, softer reflections) so their colour reads under the bright kitchen lighting.

**Version 0.12:**

- **Graphics settings** (menu → Graphics, and in the pause card; saved on the device):
  - **Preset:** Low / Medium / High, as before.
  - **Ray tracing:** Off / Reflections / Reflections + ambient occlusion. Browsers can't use RTX-style hardware ray tracing, so this is screen-space ray tracing: rays are marched through the depth buffer each frame. Reflections (SSRPass) show on shiny scenery (floor tiles, walls, steel, glazed pots); ambient occlusion (GTAOPass) adds soft contact shadows in corners and under props. With either on, MSAA is replaced by FXAA and a sanitize pass stops stray NaN pixels from being smeared by bloom. Heavy: it renders the scene extra times.
  - **Resolution:** Auto (dynamic, as before) or fixed 50 / 75 / 100 / 125 %.
  - **Particle effects:** Preset / Off / Low / Medium / High / Ultra (0 / 0.35 / 0.7 / 1 / 1.6 × particles).
- **High preset bloom** no longer washes out bright floors: threshold 0.88 → 1.9, so only burners, glints and highlights glow.

**Version 0.11:**

- **Titans are people now:** a head with eyes, eyebrows, nose, ears and a smile; hair; a neck; a shirt; jeans; arms with hands; legs with shoes. Each Titan gets its own skin tone (8), hair colour (8) and hairstyle (short, spiky, long, bun, buzz, curly). Legs stride when walking and a knee lifts in the air. Skins set the shirt and trousers, and every costume piece was refitted onto the human head and torso (helmets and hoods hide the hair). Your first-person arm shows your own skin tone, hand and sleeve. Face hits now use the smaller human head (0.3 m hit sphere at 1.7 m, was 0.43 m at 1.55 m).

**Version 0.10:**

- **Skins and the Locker:** 13 original costume outfits in a battle-royale locker style, with Common, Uncommon, Rare, Epic and Legendary tiers (no weapons, just hats, helmets, capes and back bling): Head Chef, Nori Ninja, Space Sprout, Sir Crumb, Captain Pickle, Rex Hoodie, Toastbot 3000, Waffle Wizard, Cool Cat, Super Spud, Viking Veg, Galaxy Glaze and Fruit Punch DJ. Pick one from **Locker** on the menu; it's remembered, your first-person arm matches it, bots wear random skins, and online players see each other's skins. Each outfit is merged per material, so it adds only 1-4 draw calls per Titan.
- **Chili Pepper:** time between throws 0.7 → 1.8 s.
- **Cheese Wheel shield:** raising it costs 25 stamina; it holds 150 HP (was 300); after it melts, a new one can't go up for 4 s.
- **New alts that only affect you** (each uses 1 of the food and has a cooldown): Carrot **Pole Vault** (leap forward, 4 s), Tomato **Tomato Bounce** (super jump, 5 s), Ice **Chill Out** (shake off burning, sticky and slows, 6 s), Chili **Hot Feet** (35% faster for 4 s, 12 s), Cookie **Sugar Rush** (full stamina, 12 s).

**Version 0.9:**

- **Mode menu:** Play vs bots opens a choice between **Classic** and **Chef's Choice**; Chef's Choice then shows the food picker.
- **Chef's Choice mode** (vs bots): pick 3 foods. They never run out (the hotbar shows ∞), but no food spawns anywhere: no floating pickups, grocery drops, Giant Tomato piles or loot from splatted Titans. Bots bring 3 random foods each. Food never heals in this mode (bananas and grapes can't be eaten); instead green heal crosses float on every third spawn point (21 on the map) and give +60 HP, returning 20 s after being taken. Hurt bots go for them. Your pick is remembered.
- **Carrot sniper:** full charge takes 1.6 s (was 1.0) but the carrot flies at 210 m/s (was 120). Speed grows with the square of the charge, so quick flicks stay slow and only a full charge gets the fast shot.
- **Phone held upright:** the Jump, Dash, Alt and Sniff buttons now stack above the aim stick instead of covering the health bar and food slots (the upright layout rules were being overridden by the landscape ones).
- **More common staples:** spawn weights raised for tomato (26 → 42), carrot (14 → 28) and blueberries (12 → 26), so about half of all food pickups are one of the three.

**Version 0.8:**

- **Smaller HUD:** the player-count and splat tags, the health and Glaze bars, and the hotbar are all smaller.
- **Bigger splats, faster throws:** tomato splash radius 2.5 → 4 m with a much bigger stain; soda, grape, jelly and watermelon stains are bigger too. Recovery between throws is much shorter: tomato 0.55 → 0.22 s, ice 0.6 → 0.3, soda 0.7 → 0.35, grapes 0.8 → 0.4, pineapple 0.8 → 0.45, jelly 0.6 → 0.3.
- **Stamina for jumping and dashing:** 100 max; a jump costs 18, a double jump 24 and a dash 30. It refills at 30 a second after a 0.6 s pause. A green bar sits under the health bar and flashes red when you're too tired. Bots use the same rules.

**Quickest:** build the single self-contained file and open it in a browser.

```bash
npm install
npm run build        # writes dist/tiny-titans.html (one file, works offline)
```

**While developing:** serve the source directly. It loads three.js from a CDN through an import map, so no build step is needed.

```bash
npm run dev          # http://localhost:5173
```

`index.html` also works on any static host (for example GitHub Pages) as it is.

## Controls

| Desktop | Phone |
|---|---|
| WASD move, Shift sprint | Drag on the left half to move |
| Mouse aim; hold the left button to charge, release to throw | Drag on the right half to aim |
| Right-click or Q: the food's alt action; next to a utensil: pick it up | Alt button (next to a utensil: Pick up; hold it: drop food, drop utensil, sniff) |
| Space jump (again in the air to double jump), C dash | Jump and Dash buttons |
| 1–5 or mouse wheel: pick food | Turn (either way) or tap the food plate (bottom left) |
| 6–8 or R: pick utensil (you carry up to 3) | Turn or tap the utensil plate (bottom right) |
| Walk into a delivery box (or over a loose utensil) to carry it; with the Pan, every throw also swings it | Same |
| Click the game to lock the mouse | |
| Esc or P: pause | |

## Code map

| File | What it does |
|---|---|
| `src/core.js` | Constants, collision (boxes and cylinders), ground queries, raycasts, lob solver, repeatable (seeded) randomness |
| `src/world.js` | The kitchen, countertop props, giant foods and fallen chairs, hazards, launch pads, landmark tomato, Soap Tide wall; helpers that fit solid shapes to round and slanted things, bowls with insides, glass rims |
| `src/foods.js` | All food data and behaviour: meshes, throw, impact, alt actions (and the ability foods: the storm ball, the juice ball, the teleport carrot) |
| `src/abilities.js` | The ultimate alts: dashes, whirlwinds, smashes, mega jumps, juice puddles, spike lines, teleports, berry spirals, flamethrowers and ground fires; shockwave rings and call-outs; their online events |
| `src/actors.js` | Titans: movement, statuses, diminishing returns, inventory; drives the rig each frame |
| `src/human.js` | The Titans' body: lofted and skinned, palette shader, skeleton posing, first-person arm |
| `src/skins.js` | Skins: rarity, colours, what's painted on the clothes, the costume's pieces; skin packs |
| `src/heads.js` | Every skin's head: its shape, the carved face, hats |
| `src/wardrobe.js`, `src/trims.js` | The kit costumes are made with (tubes, sheets, plates, capes), and things several of them have (bows, buckles, cuffs) |
| `src/cloth.js` | The clothes' paint: one small sheet per outfit |
| `src/coins.js` | Coins: match rewards, skin and pack prices, the wallet (kept on this device) |
| `src/stains.js` | Food stains on every surface: decals cut from the scenery triangles, one atlas, one draw call |
| `src/net.js`, `src/viewmodel.js` | Online rooms (hosting, shared rounds and bots, the shared floor and its check, low internet); first-person arm and held food |
| `src/highlights.js` | Highlight reels: records the match or online round (and every throw's flight), scores splats, snipes and dodges, directs the reels (riding along with long throws in slow motion, wide shots of the whole play, bullet-time dodges, impact freezes, hero shots); online, plays them over the live match |
| `src/p2p.js` | Public peer-to-peer rooms (PeerJS): a hub per room code, hand-over when the hub leaves; STUN and TURN servers; slow lines skip updates, Low lines get them in batches |
| `src/map-backyard.js` | The Backyard BBQ map |
| `src/map-restaurant.js` | Chez Titan, the Restaurant map |
| `src/projectiles.js` | Projectile flight, boomerang steering, rolling, hit detection (body capsule and head) |
| `src/items.js` | Pickups and spawners (online: the same for everyone), peel traps, stuck carrots |
| `src/utensils.js`, `src/utensil-models.js` | The 20 support utensils: throw rewrites for every food, impact effects, zones, delivery boxes, loose utensils; their 3D models; the flat design-sheet art (generated by `docs/utensils/build.mjs`, used only if the 3D icons can't be rendered) |
| `src/surface.js` | Surface State Grid and zone visuals |
| `src/bots.js` | Bot AI |
| `src/game.js` | Match flow, online rounds and loadouts, damage and kills, Soap Tide, camera, aim preview |
| `src/brawl.js`, `src/brawl-perks.js`, `src/crumb/` | Last Crumb: rounds, crumbs, food, upgrades; its small maps (`data.js`: where everything stands, food chances; `build.js`, `props.js`: the parts; `base.js`: the gimmick's clock; `toast.js`, `susan.js`, `sushi.js`: one file a map) |
| `src/potwars.js` | Cooking Pot Wars: pots, ladles, turrets, carrying pots home, respawns; online, the host's pots |
| `src/teams.js` | Teams: sizes, colours, home patches, who goes where, the last team standing, the team bar |
| `src/spectator.js` | Spectator mode: the cinematic director, overview and follow cameras, minimap, Titan bar and player card |
| `src/hud.js`, `src/dials.js`, `src/input.js`, `src/fx.js` | HUD, the phone plate dials, controls, particles, sound |

## Performance

The GDD asks for high fidelity that stays smooth (§11), so 0.2 added the following:

| Technique | Effect |
|---|---|
| Static scenery merged by material | 291 scenery meshes become 91 draw calls |
| Titan bodies merged per material and shared | About 20 meshes per Titan become 5, with one shared geometry for all 12 |
| Food models merged and shared | A bunch of grapes goes from 17 meshes to 2; every pickup, held item and projectile shares one geometry |
| Shadows baked once on Medium | The shadow map renders once instead of every frame; soft blob shadows ground the moving objects |
| Dynamic resolution | Render scale drops (down to 55%) when the frame rate falls below 50 and recovers above 58 (0.53: replaced by the frame-rate governor, see Version 0.53) |
| Distance culling for pickups | Food further than 130 m isn't drawn |
| Bloom only on High | Glowing burners, honey and sunlight cost nothing on Low or Medium |
| Instanced pickups and bushes (0.5) | Every pickup and every piece of food on a bush is drawn with one InstancedMesh per food part: 62 bushes plus all loot take about 25 draw calls |
| Instanced launch pads and spice jars (0.5) | 41 draw calls become 4 |
| Level of detail (0.5) | Bushes show 5 pieces of food up close, 1 at mid range and none far away; Titans beyond 70 m drop arms and feet |
| Frozen matrices for scenery (0.5) | Static meshes skip the per-frame matrix update (`matrixAutoUpdate = false`) |
| Shaders compiled at load (0.5) | `renderer.compileAsync` compiles every material in parallel up front, so first throws don't stutter |
| 30 Hz shadow refresh on High (0.5) | Moving shadows update every other frame, halving the shadow cost |

Measured from the same wide shot of the whole kitchen, old build (small map, 8 Titans) against new build (whole kitchen, 12 Titans), in a software-rendered test browser:

| Quality | Draw calls | Render time per frame |
|---|---|---|
| Low | 385 → 258 | 2.8 → 2.5 ms |
| Medium | 601 → 289 | 4.6 → 2.9 ms |
| High | 587 → 491 (now with bloom and every-frame shadows) | 4.7 → 3.7 ms |

Version 0.5 (same wide shot, with 62 food bushes added): Medium 307 → 208 draw calls (−32%), Low 258 → 198. Titans went from 126 to 81 calls and the rest of the scenery from 91 to 50. Triangle count went up (about 107k → 131k) because of the bushes and the food growing on them, so software-rendered frame time in the test browser is similar to before; on a real GPU, draw calls are usually the bigger cost.

Sources for the 0.5 techniques: [100 Three.js Tips That Actually Improve Performance](https://www.utsubo.com/blog/threejs-best-practices-100-tips), [Optimizing Three.js: Draw Calls, Instancing & Batching](https://bersus.io/insights/creative-dev/threejs-optimizing-instancing-and-batching/), [Three JS Performance Guide](https://gist.github.com/iErcann/2a9dfa51ed9fc44854375796c8c24d92), [The Big List of three.js Tips and Tricks](https://discoverthreejs.com/tips-and-tricks/). Lower shader precision on phones (mediump) was considered and rejected: with a kitchen hundreds of metres across, mediump vertex positions would wobble by tens of centimetres.

Version 0.53 (see its notes above) adds a frame-rate governor (a ladder of cheaper ways to draw, chosen from what the frame rate does), lite shading (Phong or Lambert stand-ins for the physically based materials), scenery merged in 120 m squares and one vertex-coloured shape per square at the matte tiers, skipping what's under a few pixels across, frame pacing with fences (at most two frames waiting on the GPU), a grid for the solid shapes, and online updates that carry only what changed. Sources: [WebGL performance optimization](https://hyperyond-website.pages.dev/blog/webgl-performance-optimization-2025), [drei's PerformanceMonitor](https://drei.docs.pmnd.rs/performances/performance-monitor) (stepping quality by measured frame rate, with a limit on flip-flopping), [changing the pixel ratio by frame rate](https://discourse.threejs.org/t/changing-pixelratio-based-on-fps-good-or-bad-idea/34563), [three.js materials](https://threejs.org/manual/en/materials.html) (Lambert and Phong are much cheaper than Standard and Physical), [how expensive MeshPhysicalMaterial is](https://discourse.threejs.org/t/meshphysicalmaterial-can-i-measure-how-much-more-expensive-it-is/60398), [writing low-garbage real-time JavaScript](https://www.construct.net/en/blogs/construct-official-blog-1/write-low-garbage-real-time-761), [spatial hashing for collisions](https://saeed1262.github.io/blog/2025/spatial-hashing-collision), [Source multiplayer networking](https://developer.valvesoftware.com/wiki/Source_Multiplayer_Networking) (send what changed, numbered updates), [delta compression for multiplayer bandwidth](https://bugnet.io/blog/how-to-cut-multiplayer-bandwidth-with-delta-compression).

The game shows its frame rate, draw calls and render scale in the bottom-left corner while you play.

## Balance check

Balance was checked by fast-forwarding bot-only matches in a headless browser. With 12 foods, no food deals more than 15% of all damage. Tomato leads as the common staple; Ice Cube, Jelly Cube and Pineapple deal little damage because they are control tools.

What the checks caught along the way:

- **Banana:** it caused almost half of all eliminations, because catching it refunded it (infinite ammo). Bruising (three throws, then mush) and a damage cut fixed that.
- **Soap Tide on the big map:** it caused 57% of eliminations. Bots walked into the island's side trying to reach a safe zone on the counter, and ran out of food in the final circle. Wall-following, launch-pad routing, hunting and grocery drops brought it down to roughly 15–40% depending on the run, mostly from the final circle closing.
- **Cookie:** it orbited its target instead of hitting it, because its turning circle was as wide as the gap. Seekers now turn harder within 20 m.

## Known limits

- On the claude.ai page, only people signed in to claude.ai whom the game is shared with can play online (that is the claude.ai room's rule, and the page can't reach any other server). Anyone else plays on the public game page, once GitHub Pages is on for the repository.
- Online rooms are peer-to-peer over presence: the host runs the round and the bots, and each player's game decides hits on themselves, so a player with a slow connection can see a hit land a little differently than the thrower did. Pickups and delivery boxes are per player.
- Bots steer with simple wall-following and launch pads rather than real pathfinding.
- The upper cabinets, window sill and ceiling pot rack are scenery; they aren't reachable yet.
