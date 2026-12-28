# The 0.94+ upgrade plan: better assets, better fights

Made by first researching other games (for principles, never to copy), then measuring this one, then drafting, criticising and rewriting the plan. Versions note in prototype/README.md what was really built.

## The aim

Release 0.94, \"The tasty update\". The milky picture becomes rich, glossy toy colour, the food in your hand looks good enough to eat, and the props sit on crisp counters instead of floating over blurry ones. Opponents arrive armed, give you a fair moment to react, have habits, and run away when they are hurt. Every hit tells you who threw what and from where, and every splat is one clean, loud, tasty moment. Matches get a shape: a countdown, a Golden Lunchbox everyone fights over, named food combos, a \"You vs Muffin\" final, and Play again one tap away. The player should see the new colour in the first second and feel the new fights within two minutes.

## Art rules

ONE TOY BOX. Every asset must look as if it came from the same box of glossy vinyl toys as the giant tomato, strawberry and watermelon on the maps. Bright and warm, never realistic, never pastel. The finish to match is tomato() in src/food-models-a.js.

THE SHARED TOOLS ALREADY EXIST (commit 1eb9952). Use them, never write a second version. In look.js: makeEnv(renderer, kind), detailed(mat, {kind, size, amount, macro, along, stretch}), juicy(mat, {glow, rim}), rbox(w, h, d, r, seg), paintBy(geo, fn), ramp(stops, t), cloneMat(m), bakeAO(root), contactShadows(root). In food-kit.js: SKIN.wet / wax / flesh / crust / leaf / metal and part(geo, skin). world.js already runs bakeAO and contactShadows on all scenery, so never paint foot shading or contact shadows yourself.

LIGHT
- NeutralToneMapping everywhere (already in). Judge colour only on Medium at governor tier 0 (localStorage tt-tier-medium = 0). Never judge on base/v-*.jpg: those show the Low look.
- One warm key light, less fill. Shadows lean cool plum or green, never black and never muddy brown. A sunlit white plate sits at sRGB 230-245.

COLOUR (HSV)
- Floors, counters and cloths: S 10-45, the calmest part of the picture. The two tones of a pattern are at most 90 of 255 apart in greyscale.
- Walls and furniture: S 15-50. Food, Titans and utensils: S 65-95. In greyscale, Titans and food must stand out first.
- Shade by shifting hue, not by adding black: hue moves 10-20 degrees and S rises about 10 as V drops 25-30%.
- Ramps (light / main / shade): tomato #ff5a3c #e0271c #9c0f2a; banana #ffe66b #ffd12e #e59a1c; carrot #ffa63d #ff7f11 #d9500a; leaf #6fbf3f #3f8f2f #1f6a4a; cheese #ffd75e #f5b52a #d98a14; melon flesh #ff6a6f #ee3f52 #c42343; berry #7a8be8 #3b4ea8 #27307a; grape #a95cc9 #6b2a86 #45195f; jelly #7dea6a #35c435 #1d8f3a; ice #eafaff #a8dcff #5fb4ea; cookie #e0a45c #c98b45 #a8642c; chili #ff4a30 #d4140e #8f0a1e.

SHAPE
- Three sizes of detail: one big readable silhouette, one medium pattern, one small sparkle. Nothing finer than 1.5% of the object's width.
- No razor edges, open ends, see-through backs or floating parts. Food bevel is 8-12% of the smallest dimension. Scenery uses rbox, whose faces stay flush with the colliders.
- Real cues: seeds, rind, leaf star, crumb edge, pull tab. Cut food shows its inside. Round things seen up close have at least 24 sides.

SURFACE
- Wet or skin food: roughness 0.16-0.35, clearcoat 0.7-1. Cut faces 0.35-0.5. Baked 0.75-0.9. Metal 0.2-0.35 with painted shading from 0.82 (bottom) to 1.12 (top), so it never reads flat grey.
- One crisp and one soft highlight per food. Texture is colour only: no bump, normal or displacement maps.

BUDGETS
- Food: at most 1,200 triangles for a single food, 1,800 for a cluster, 300 for a cut piece. At most 2 draw calls per food, and never more than in 0.93.
- Pickups are drawn even when they are behind you (frustumCulled is false), and today they cost only 10,000-24,000 triangles in total. Hence the far version in W1-FOOD.
- Utensil: at most 4 material kinds and 2,500 triangles.
- Scenery limits per fixed view (Medium, tier 0, Titans hidden, views 0 / 1 / 2) are 0.93 plus 15% draw calls and plus 40% triangles. Kitchen 196 calls and 107k / 235 and 105k / 208 and 91k. Backyard 121 and 52k / 158 and 79k / 127 and 64k. Restaurant 273 and 131k / 289 and 135k / 212 and 117k.
- The same +15% and +40% limits apply to a whole frame in play, against a 0.93 baseline taken with the same seed.
- The final page is at most 2,100,000 bytes (0.93 is 2,002,311; the work in progress is 2,013,027), so about 12 KB per track.

MATERIALS AND PIPELINE
- Only MeshStandardMaterial and MeshPhysicalMaterial for lit things: lite.js swaps only those. MeshBasicMaterial only for glows and flat overlays.
- Shader patches: onBeforeCompile plus customProgramCacheKey, touching only chunks that also exist in Phong and Lambert. Copy a patched material with cloneMat(), never m.clone().
- Reuse materials: scenery that shares one merges into one draw. A material array never merges.
- A material with vertexColors draws black on any mesh without a color attribute.
- Shared geometry and materials are never changed after they are made.
- Never change FOODS[*].radius, or a food's size, centre or long axis (carrot, chili and cucumber lie along z, tip at -z).
- Map builds use a random seed every online player shares. A random call must never depend on graphics tier, device or time. Look-only randomness goes in withSeed('deco:<map>:<thing>', ...). Food and utensil models do not use Math.random.
- Colliders, spawn points, pads, burners, water and honey stay exactly as they are. Loose decoration has no collider, is at most 0.35 m tall and never sits in a fighting lane. Small instanced decoration sets userData.noStain = true, because all instanced copies together share one 80,000-triangle splat limit.
- Everything is procedural code: no image, model, font or sound files.

OWNER'S RULES (never break)
- Splats stay FLAT and appear on every surface: no bumps, spikes, stars or white crumple lines.
- No camera lean, roll or odd camera motion. Punch comes from the target, the sound and the HUD.
- The Blender fires crooked on purpose. The carrot is a sniper.
- Titan health bars keep each Titan's own colour or team colour (0.81). Only Gone Rotten uses one red.
- Empty glass stays mostly solid (0.40).
- Keep the names, the characters and the bright glossy toy look. Take principles from other games, never their look, names or levels.

## W1-KITCHEN: Finish the light, then the Kitchen (wave 1)

The colour foundation is signed off on all three maps and all tiers, and the Kitchen (the default map, so most players' first picture) looks like a finished toy set with crisp counters.

Files: prototype/src/look.js, prototype/src/lite.js, prototype/src/world.js, prototype/src/map-test.js, prototype/src/human.js

- **Settle the light by picture, once, then freeze it.** Measured for this plan: Neutral tone mapping gave most of the gain (kitchen saturation 0.20 to 0.34). The restaurant now overshoots (0.57-0.70, almost black ceiling), and 8.5% of the backyard table view is burnt out.
  - Check: views 0 / 1 / 2. Kitchen: saturation at least 0.32 / 0.48 / 0.32, median brightness 160-185 / 110-140 / 160-185. Backyard: saturation 0.36-0.52, median 155-190, at most 2% of pixels above 245. Restaurant: saturation 0.45-0.58, median 120-155. Kitchen ceiling at least 150 sRGB and cream, not mauve. The judge prefers the result to 0.93 in at least 5 of 6 views, in both orders.
- **Phones and weak laptops get the same picture.** Measured on the work in progress: lite is still brighter than full shading, by 7-13 levels in the kitchen, 13-17 in the restaurant and up to 9 in the backyard. The picture jumps whenever the governor changes tier.
  - Check: each colour channel of lite 1 and lite 2 is within 8 of full shading on all three maps. Median brightness changes by at most 10 between the frames before and after a tier change. Low frame time is not slower than 0.93 (median of 3 runs, nothing else running).
- **Bring baked shading and contact shadows inside the budget, then trust them.** Measured: this step alone put the restaurant views at 139k / 138k / 126k triangles against 94k / 97k / 84k in 0.93. That is +42% to +51%, already over the limit before anything new is built.
  - Check: With no other new detail, each map is at most +15% triangles over 0.93 in the three views. Every prop over 1 m in the fixed views has a soft dark foot. A splat painted across a shadow stays flat and clean. No flicker where shadow meets floor from 60 m. Low frame time is unchanged.
- **Sharp, calm surfaces under your feet in the Kitchen.** The island top is 1024 px over 120 m, and the back counter stretches the same picture over 440 m. The black and white checker is the loudest thing on screen and hides pickups.
  - Check: From 1.8 m looking slightly down, at least 3 clear wood strips within 5 m on both counters, and no flat smear wider than a quarter of the screen. The two floor tones differ by at most 90 of 255 in greyscale. A carrot and a Titan at 25 m stand out more than the floor. Under 1.7% of pixels shimmer in a slow turn.
- **Take the grey-box look off the Kitchen's big shapes.** Nearly all kitchen furniture is a plain box in one flat colour beside polished giant fruit. That contrast is what reads as 'prototype'.
  - Check: In the 6 fixed views no box prop larger than 3 m in the front half of the picture has a razor edge without a highlight. A script shows every collider value and the collider count identical to 0.93. At most 107k / 105k / 91k triangles in the three views. At least 99% of surfaces still take a splat.
- **True-coloured jam and juice, small things at your scale, and Titans that read at a distance.** Filled glass is a 68% pale blue shell over dark jam, so jam looks dusty pink. Giant objects only feel giant next to small ones. Far Titans get lost against the floor.
  - Check: Jam measures hue 340-360 and saturation at least 65%. Empty glasses look unchanged. At least 8 small details within 10 m from 6 landing spots. A hash of colliders and food spots is the same on Low and High. A Titan at 40 m shows a light upper edge and no full ring.

## W1-FOOD: Food good enough to eat, easy to find, easy to follow (wave 1)

The food in your hand looks delicious, food on the floor can be named from 25 m, and thrown food can be followed through the air.

Files: prototype/src/food-kit.js, prototype/src/food-models-a.js, prototype/src/food-models-b.js, prototype/src/utensil-models.js, prototype/src/viewmodel.js, prototype/src/items.js, prototype/src/projectiles.js, prototype/src/trails.js (new)

- **Finish the 14 foods.** 0.93 had an open-ended banana, a chili with a floating cap, a soda label with a step, and ice and jelly as the same dented box in two colours. The player looks at this object all match.
  - Check: Script: no open edges on any solid food (thin leaves are allowed), at most 1,200 triangles (1,800 for clusters), at most 2 draws, bounding box within 3% of 0.93. A fresh judge names all 14 foods from 64 px greyscale thumbnails and prefers each new model in both orders. The hand and the throw look right for all 14.
- **Cut pieces that show their insides.** Melon and cheese chunks were partial cylinders without side walls, so you could see through them, and they fly past constantly.
  - Check: No open edges, at most 300 triangles each. In a frame of a melon burst from 3 m, seeds and rind are visible and no background shows through a piece.
- **Pickups you can spot and name at 25 m, at a fixed cost.** The audit measured 40 pixels for a carrot at 25 m against 500 or more for a watermelon, and the yellow ring vanishes on wood and cloth. All pickups are drawn even behind you: 60 of the new models would add about 50,000 triangles to every frame.
  - Check: at 25 m on wood, cloth and tile: every food covers at least 110 pixels at 960x540, and its ring differs from the floor by at least 45 (0-441 scale). Pickups cost at most 30,000 triangles in any view, and at most 6 more draws than 0.93. Pickup distance is unchanged. Low frame time is not slower with 60 pickups.
- **Trails: every thrown food leaves a short ribbon in its own colour.** Only the ability foods, the cucumber and some utensil throws leave a trail today, so in first person most incoming food is a dot you cannot follow or dodge.
  - Check: In a frame with 4 different foods crossing the kitchen floor, a fresh judge names each food by its trail colour. At most 1 draw call and 6,000 triangles added. No trail remains after a rematch, a map change or during a highlight reel.
- **Stop the flickering utensils and dull steel.** The painted checker on the basket and the bands on the grater crawl as you move, and the blades are one flat grey.
  - Check: An 8-frame strip while turning shows no crawling pattern. fistClearance is 0 for every utensil. At most 4 material kinds and 2,500 triangles each.

## W1-MAPS: The Backyard and the Restaurant (wave 1)

The other two maps reach the Kitchen's standard: rich but calm colour, crisp ground, finished big shapes.

Files: prototype/src/map-backyard.js, prototype/src/map-restaurant.js

- **Pull the Restaurant back from too heavy and too dark.** Measured: saturation 0.57-0.70 and the median down to 101 in the buffet view, with an almost black ceiling. It is also the map that is over the triangle limit.
  - Check: Saturation 0.45-0.58 and median 120-155 in the three views. Ceiling beams at least 35 sRGB. A tomato, a carrot and a Titan on the buffet stand out more than the walls in greyscale. At most 131k / 135k / 117k triangles and 273 / 289 / 212 draws.
- **Backyard ground that is crisp and not burnt out.** The cloth was 256 px per 22 m, so it blurs at eye height, and 8.5% of the table view is now burnt white.
  - Check: Clear weave within 5 m at 1.8 m eye height. At most 2% of pixels above 245 in the table view. The two cloth tones differ by at most 90 of 255 in greyscale.
- **Finish the Backyard's big shapes.** The faceted trees and the flat house are the two things in every Backyard view that look unfinished.
  - Check: No faceted crowns in the 6 fixed views. A fresh judge prefers at least 5 of 6 views to 0.93, in both orders. At most 52k / 79k / 64k triangles and 121 / 158 / 127 draws. Colliders identical (script).
- **Real drinks and small details on both maps.** Wine is milky pink behind the pale blue shell, and the large tables look empty at your scale.
  - Check: Wine measures saturation at least 60%. At least 8 small details within 10 m from 6 landing spots. The hash of colliders and food spots is the same on Low and High and across two runs.

## W1-RULES: Combat rules, rewards, weight and clean hooks (wave 1)

Foods work together, winning a fight keeps you alive, hits have weight without moving the camera, the soap is fair, and wave 2 gets tidy hooks.

Files: prototype/src/game.js, prototype/src/actors.js, prototype/src/abilities.js, prototype/src/foods.js, prototype/src/net.js, prototype/src/arena.js, prototype/src/potwars.js, prototype/src/camfx.js, prototype/src/combat.js (new), prototype/src/feel.js (new)

- **Three named food combos: SHATTER, FLAMBE, POPPED.** Verified: the only pay-off today is a flat +15 on frozen Titans, the same for a berry as for a carrot. In 24 audit matches there were 86 freezes and 37 shatters. Juice then chili and launch then hit cost players nothing to learn, because every state already exists.
  - Check: A headless script forces each state and fires the finisher: damage and callout as listed, no second combo within 3 s, no bonus over 40. One Knife, Mixer or Popper volley never pops itself. 24 Medium bot matches average at least 4 combos each. Two tabs online: the same result for one carrot, and within 5 health for a berry stream (claims are added up in net.js).
- **Winning a fight pays: a health snack, assists, and fire that counts as yours.** The audit measured winners at a median 104 of 200 health with no reward, and burning at 8.5% of all damage with nobody credited (kill() rewrites 'burning' as 'burner').
  - Check: Scripted: a splat at 60 health leaves 100 after 2 s. A chili burn that finishes a bot adds 1 splat, shows orange numbers and prints 'roasted'. Standing on a burner still says burner. Fire never knocks a Legendary loose or moves the spectator camera. Online the splat credit agrees in both tabs; the attacker does not see the ticks there, which is expected.
- **Weight in the target, and no camera roll at all.** The owner asked for no leans or rolls, yet camfx.js still rolls 1.1 degrees when hurt, 0.9 on blasts and up to 1.6 in shakes. Any hit of 35 or more gets the same 45 ms stop, and a 34 gets nothing.
  - Check: A script fires every kick with Camera effects at Full: roll is exactly 0 and pitch or yaw at most 1.3 degrees. A strip of an 80-damage hit shows a clear squash and recovery; a berry shows none. No hit-stop online.
- **A soap tide you can plan for, and a showdown for the last two.** Verified: T.to is chosen only when the shrink begins, and the first circle can close at 11.2 m/s against a sprint of about 8.5. In the audit 4 of 24 matches ended by soap instead of a splat. A two-player room must not start in Final Bite.
  - Check: 200 simulated tides: the edge never moves faster than 6.6 m/s, and T.to exists during every wait. 24 bot matches: at most 2 end by soap, median length 170-250 s. Two tabs show the same next circle. No Final Bite with 2 players and no bots, or in Quads.
- **Rare foods stop being a downgrade.** Perfect-aim damage per second at 15 m: tomato 47, cucumber 22, cookie 15, chili 7.7. The chili was made milder on purpose in 0.83, so FLAMBE is its real boost, not raw damage.
  - Check: at 15 m, still target: tomato at most 42, cucumber at least 27, cookie at least 18, chili at least 9. In 24 Medium matches no food exceeds 20% of food damage.

## W1-BOTS: Bots that feel alive, honest utensils, and the Golden Lunchbox (wave 1)

Opponents arrive armed, play fair, have habits and run when hurt; a found utensil is never a trick; and every Classic match has one loud prize in the middle.

Files: prototype/src/bots.js, prototype/src/utensils.js, prototype/src/legendary.js, prototype/src/lunchbox.js (new)

- **Bots stay armed: the biggest fix in the release.** Verified in bots.js: with a target in sight a bot only looks for food within 25 m, and a leftover peel counts as armed. Bots had nothing to throw 37-43% of the time, and 41-46% of splats were on unarmed bots. A runtime test of this change gave 17% and 22%.
  - Check: 15 or more Medium matches ): unarmed at most 20% of alive time, splats on unarmed bots at most 25%, stuck time under 0.2%, median match 170-250 s. No bot throw is logged during the drop.
- **Fair, human-paced aim.** A fresh random error every think, a 0.1 s reaction on Hard and no limit on who picks the player make deaths feel random. On Hard the carrot did 29.6% of food damage. Armed bots make the limit matter more.
  - Check: Scripted player standing still: at least 90% of first throws miss and pass within 2.5 m. The hit rate rises over the first 2 s. Never more than the allowed number of attackers. On Hard the carrot is at most 22% of food damage. A strafing player is hit least on Easy and most on Hard. Splats on the player per minute in 12 auto-driven Medium matches rise at most 15% over 0.93.
- **Four habits, retreating and visible intent.** The only flee code is for Gone Rotten, so hurt bots stand and fight. Bot Melon Smash averages 1.8 damage a use. Readable intent makes the same AI feel cleverer.
  - Check: Bots under 30% health break off in at least 25% of cases, and healing by honey or banana at least doubles. Median fighting range differs by at least 5 m between Brawler and Sniper. Average damage per bot Melon Smash is at least 8.
- **A utensil is never a trick, and the Knife stops beating everything.** Crossing the map for a box and then hitting for a quarter of your bare hands feels like a trick. The Knife erases the carrot's job as a sniper. The Blender was made more crooked on purpose in 0.88.
  - Check: at 5 m: Knife with tomato at most 95 and with carrot at most 45; Blow Torch and Rolling Pin at least 85% of bare hands; Blender with blueberries at least 25. The BLOOM line and the bend function are unchanged in the diff.
- **The Golden Lunchbox: one big prize in the middle of every Classic match.** Verified: delivery boxes only hold ordinary utensils, so the six most exciting toys never appear in the main mode, and the middle of a match has no event.
  - Check: 24 bot matches: it lands in every Classic match that reaches 1:25, is opened in at least 80%, and at least 3 Titans come within 25 m. The holder deals at most 25% of the match's food damage on average. Two tabs: the same box, place and time, opened once and gone for both. The other modes behave as before.

## W2-FEEL: Hits you can feel, hear and read (wave 2)

You always know what hit you and from where, and landing a splat is one clear, tasty moment instead of five overlapping messages.

Files: prototype/src/feel.js, prototype/src/hud.js, prototype/src/fx.js, prototype/src/music.js, prototype/src/camfx.js, prototype/src/projectiles.js, prototype/src/hud-css.js (new)

- **Know who hit you, with what, and how badly.** Verified: hud.hurt() is a flat red tint for 0.18 s with no direction, and no sound exists for being hit.
  - Check: Frames of hits from the front, left, right and behind show the arc within 10 degrees of the truth. The sound log shows one 'ouch' per hit within its limit. One second of berries causes at most 2 glow pulses. Everything fits at 844x390 with touch controls showing.
- **One clean splat moment.** Verified: one offline splat can fire a 64 px banner, a streak word, floating coins, a damage number and slow motion at once, while its sound is the same one every bot's splat makes. Projectiles already count wall banks (p.hl.bank), but only replays mention them.
  - Check: Frame strips of a single, a double, a bank shot and a revenge splat at 1366x768 and 844x390: one text block near the crosshair, nothing over the crosshair or an enemy's name. A 3-splat fight slows down at most once.
- **Your own sounds are never lost, and splats stop sounding the same.** Verified: every sound asks for 1.6 s and _out refuses all sounds beyond 28 voices. In the audit's replay 7 of 55 of the player's own hit sounds were dropped.
  - Check: Replaying the logged fights drops 0 of the player's hit, splat or ouch sounds. Rendered WAVs peak under 0 dBFS, and the spectral centres of the 5 recipes differ by at least 20% for every pair. The notes say sound was measured, not heard.
- **Point the way: soap, lunchbox and names you can read.** Verified: the only map is in the spectator panel, so a living player is told 'Get inside the circle' with no direction, and the pill promises a next round that never starts offline.
  - Check: at 58 m outside, the arrow is within 10 degrees of the nearest safe spot and the number falls as you walk in. No tide marker in Squads, King, Rotten, Pots or the Test World. All bot and team colours reach contrast 4.5 on the dark feed. Bars are never coloured by health.
- **Hear and see danger coming.** Nothing tells a player that food is homing in on them or has just missed, although dashing or shooting the cookie down beats it.
  - Check: A scripted miss at 1.5 m plays whizz once and one at 4 m plays none. The homing marker appears and disappears with the food. No added draw calls.

## W2-DRAMA: A match with a beginning, a showdown and a reason to play again (wave 2)

The match opens with a countdown, says when it gets serious, teaches you when you lose, and puts Play again one tap away.

Files: prototype/src/game.js, prototype/src/main.js, prototype/index.html, prototype/src/drama.js (new), prototype/src/challenges.js, prototype/src/coins.js, prototype/src/tips.js

- **Countdown and milestones.** Nothing marks the last two today; the audit measured 14 s of final duel passing without a word. A permanent marker would break the rule since 0.5 that quiet Titans stay hidden.
  - Check: A scripted 12-Titan match logs each milestone exactly once, in order. A 2-player room and Quads show no 'Top 3!' or 'FINAL BITE'. Both online tabs agree. None appear in the Test World. The countdown ends within 0.6 s of 'FOOD FIGHT!'.
- **Winning and losing look and sound different.** Winning and losing show the same card, trophy and confetti today.
  - Check: A fresh judge labels 6 of 6 win and loss thumbnails (160 px wide) correctly. No camera roll or cut. 0 new draw calls.
- **A loss that teaches.** Verified: the playerDown event carries the food, but main.js never uses it. nemesis is never cleared while bots get new names each match, so REVENGE! lands on a stranger.
  - Check: Scripted deaths by each of the 14 foods, the burner, the tide and a roast: right killer, food, distance and tip, no 'undefined', no crash with a null killer or a killer who is a remote player. REVENGE! never fires on the first splat of a new offline match.
- **Play again in one tap, with a reason.** The audit measured the Continue button off the bottom of an 844x390 screen. After a match Play again sits on a second card, and challenges and records are never shown there.
  - Check: From the end of a match, Play again works with one click or Enter within 3 s. At 844x390, 1366x768 and 390x844 every button passes a hit test. Works with storage blocked. The online vote passes the two-tab test unchanged, also after watching highlights.
- **A front door that plays in one tap.** The first screen is a wall of text, and on a phone the Play button is half off screen. The tide tip points to a map that is not shown while you are alive.
  - Check: At 844x390 and 390x844 the whole PLAY button is visible without scrolling, and one tap leads to gliding in. The old test scripts still pass. Home shows at most 40 words besides the buttons' labels.

## Not doing

- Restarting asset work that is already built or running: the light foundation, look.js, the food model split and the six asset lanes are the starting point.
- The timed catch (grabbing food out of the air). The best long-term idea, but the largest build, and it touches online hit rules. Next release, once bots are fair and hits are readable.
- A super-move meter with charged versions of all 14 Q moves: it needs online changes to 12 abilities. This release only makes bots use the current moves sensibly.
- A STUCK FAST combo on rooted Titans. Rooted lasts under a second and is rare, and its 'no knockback' part cannot be done inside the damage rule.
- A marked leader with a bounty, random map events, or the Lunchbox in Chef mode. One big mid-match event is enough.
- A podium scene or your own Titan standing on the menu, and a walk-around winner camera: risk of odd camera motion, and few players see it in the first two minutes.
- The 'Muffin is back' rivalry between matches. Clearing the old rival is the fix that matters now.
- New settings for shake, flashes or field of view (the Camera effects setting stays). Left out on purpose.
- New foods, utensils, modes, maps or skins. This release makes what exists better.
- Straightening the Blender, making the carrot anything but a sniper, health bars coloured by health, bumpy or starry splats, any camera lean or roll.
- Raising or lowering Titan health, or changing jump, dash and movement speeds.
- Bigger hit sizes for fast food: first see how trails, armed bots and combos feel, and it would change online hit decisions.
- AgX tone mapping, depth of field, motion blur, bump or normal maps, ambient occlusion by default.
- Rebuilding path-finding or colliders, or adding tall props that need colliders.
- Remodelling Titans, skins or the 6 Legendary utensils, and small prop extras: toaster dial, books, butter wrapper, knife marks, tea stains, burner steam.
- Landing rings for lobs, a 'DASH!' warning for stuck pineapples, berries that climb a musical scale, a '6 left' message, glow columns over pickups. Cut to keep the tracks doable; first in line for 0.95.
- Rewriting the music. It only learns to duck, muffle and go quiet at the right moments.
- Buffing the Grater, Toaster, Mortar or Blender on whole foods: measured at 5 m they already hold up.
- Splitting game.js or main.js further than the hooks listed.
