# Brief for every map agent: 20 new maps for "Last Crumb"

The game: tiny food-throwing Titans (0.9 m wide, 2 m tall, 200 health) fight on giant tables. Third-person camera, also first person, mouse or phone.
Last Crumb: 2 to 4 players (bots fill in), everyone for themselves, short rounds, last one standing gets a point. This plan changes the mode:
first to 3 to 15 points (you choose); food lies on the map and refills like in Classic; **what you carry (food and utensil) you keep for the next round**; a new map every round if you like.
A map must therefore be learnt in one look and be different from the last one. We PLAN now: no game code is written. Your map must be ready to build from your file alone.

## What makes these maps great (from our research)
- ONE gimmick, understood the first time you see it work, one sentence of 12 words or fewer. Nothing else on the map changes by itself (except the soap ring).
- The gimmick is a TOOL: used at the right moment it gives a real edge; the one who uses it is not immune; others can counter it, dodge it or turn it round. It never just hits people at random and never takes more than about 30% health (60) by itself. Falling off an edge is the only instant loss.
- It is worked by STANDING ON something or HITTING something WITH FOOD. No new buttons (the phone's buttons stay as they are).
- Hit-with-food targets can be hit from 2+ sides and from more than 8 m. Two or more places to work it, 15 m+ apart, or one in the middle equally far from everyone.
- Warning: 1 s for small effects, 1.5-2.5 s for a lane or a third of the map: drawn outline of the exact area + the thing shakes/steams + its own sound. Never colour alone. Nothing harmful in the first 5 s. A wait of 8-15 s after use. At most 30% of the floor at once; always a safe way.
- No flashing, no camera tilt or roll, no taking control away for more than 0.5 s. Moving floors at most 4 m/s; belts/wind 2.5-3.5 m/s.
- THREE RANGES, all useful: a tight pocket (fights under 8 m), a yard with cover gaps of 8-18 m, one long lane of 20-32 m (carrot sniper, cucumber rocket). Each range needs a reason to go there and a way to be beaten: long lanes have side entrances every ~10 m and cover beside them; perches have 2+ ways up, no full cover on top and never the best food.
- A skeleton of two or more loops (named shape: ring, figure 8, H, cross, pinwheel...). No dead ends: every pocket has 2+ exits at least 3 m wide. Main paths 4 m+.
- Cover in two clear sizes: low (about 1.2 m: seen and thrown over) and full (2.5-4.4 m: blocks throws, one jump gets you on top). Taller ones (5-8 m) are landmarks, a double jump. 5-8 m between pieces in the yard, 3-5 m in the pocket.
- One landmark over 6 m high you can see from nearly everywhere, and 5-10 short place names players would shout.
- Fair starts: 4 places by half-turn or quarter-turn symmetry (decoration may differ), 20 m+ apart, behind cover from each other (no straight view), a common food within 4-6 m, same run to the best food (within half a second). Places for 2 players opposite each other.
- Edges people can fall off are easy to see: a bright rim. At least half the edge stays open unless the map is a walled one.
- Each map tells a tiny story (what was just going on at this table?) and has its own colours and silhouette. Original: no characters, names, levels or looks from other games.

## ELABORATE maps (the person who asked for them said so): places to HIDE, RUN, SNIPE and JUMP
Not a board with a few blocks: a real, full, lived-in place with layers. Typically 45-100 pieces. Every map has all four, listed in "spots" and measured by the checker:
- HIDE (4+): under a plate rack, inside a tipped mug or cake tin (walls + roof, 2 ways out), behind a jar stack, in a salad bush or steam (soft: true = you can walk through it, it only hides you). Seen from under 30% of the map. Never safe for ever: 2 ways in, a splash or bounce reaches it, and the soap comes.
- RUN (2+): a clear racing line of 30 m+ round or through the map, 4 m wide, with corners to break the view of whoever chases you; at least one passes under or behind something.
- SNIPE (2+, in different parts of the map): a raised place with a long view over part of the map (under 70% of it), 2+ ways up, something that lets others get close unseen.
- JUMP (2+ chains of 4+ landings): things to hop over and along (stacks of plates, tins, cups, spice jars, shelves), leading somewhere worth it: a prize, a shortcut over the map, a sniper's place. 12+ things to jump on in all, at 3+ heights. Include a second storey (shelf, rack, bridge) you can be on AND under, 2.6 m+ of room below.
Clutter with a purpose: each piece is cover, a step, a hiding place or a landmark. Keep the main paths clear and the plan readable (mark small pieces minor: true).

## Measures of the engine (facts)
- Metres. x to the right, z towards you (down on the plan), y up. The middle of the map is about (0,0), its main floor is y = 0. What's off the floor is a fall: 7 m below the floor you're out.
- Solid shapes: ONLY upright boxes along the axes (w along x, d along z) and upright cylinders. No slopes, no turned boxes, no lying cylinders. Slopes = steps of at most 0.6 m. Round or slanted things: rows of cylinders, stepped boxes. Up to 120 solids and floors together.
- Walk 5.6 m/s, sprint 8.5, dash about 5 m (24 m/s for 0.2 s). A jump clears 5 m (plan for 4.4 at most), a double jump 9.5 (plan for 8.4). Steps of 0.6 m are walked up. Stamina: sprinting is free, jumps and dashes cost.
- Everyone must be able to get everywhere by walking and jumping. Gaps people must cross also have a bridge or steps elsewhere (bots are careful: they plan on 2 m squares and need paths 4 m wide, platforms 6 m).
- The soap ring closes: waits 11 s, closes over 26 s to 4.5 m round its middle, stands 5 s, then shuts over 9 s. About 51 s at most. That stays. The middle of the ring (radius 5 m) must be flat, solid floor that never moves away, with a little low cover near it at most. Say where it is (0,0 or up to ~8 m off).
- Gimmick clock: starts at 0 at FOOD FIGHT each round: first / warn / on / off in seconds. Things worked by players send one small message; the rest every game works out from the clock, so it's the same on all screens.
- Exists already: burners (2 s warning, 8 s on, 20 health a second), slick floor (30% faster, hardly any turning), sticky floor (slow), launch pads (throw you in an arc to a fixed spot), bouncy jelly (6 to 22 m up), water (puts fire out), parts that appear/disappear. Doable: belts, wind for Titans, turntable, lifts and sliding platforms, portals for people and food, breakable walls (health, grow back), a thing rolling down a fixed lane, linked platforms, smoke, pulling loose food. Too hard: free-rolling balls with physics, tilting floors, turned boxes.
- Foods and what they're for: SHORT grapes (spray), blueberry (rapid fire), cheese (shield, ram), watermelon (heavy rolling bomb), pineapple (sticky spike grenade), jelly (holds your feet, trampoline). MID tomato (splash, slows), banana (boomerang, heals when eaten), soda (blast, rocket jump), ice (freeze, makes a rink), chili (homing, burns), cookie (slow auto-seeker). LONG carrot (sniper, charge), cucumber (rocket, stronger the farther it flies).
- Classic weights, in percent of all food, for comparison: tomato 18, carrot 14, blueberry 13, banana 9, ice 7, soda 7, cheese 6, grapes 5, chili 4, cookie 4, jelly 4, cucumber 3, watermelon 3, pineapple 3.
- Utensils (change how every food flies): knife ice-cream-machine spoon blow-torch whisk blender rolling-pin grater spatula deep-fryer mortar-and-pestle toaster cotton-candy-machine popcorn-popper peeler mixer oven-mitt pan. What each does: /home/user/foodfightgame/prototype/src/utensils.js lines 45-100.

## YOUR CONTROLS over the map (all yours to set)
Layout; colours; which foods turn up how often (foodWeights, whole numbers adding up to 100; at least 6 foods, none over 30; short+mid+long all present); spots that only hold certain foods ("only"); refill times; which 3-8 utensils its box can hold; where the green heal cross is; soap middle and starting size; gimmick times; what the bots do. Pick 2-3 "featured" foods that do something special WITH your gimmick or your layout, and say why.

## The file: specs/NN.json (read specs/00.json: it shows every field, but it is a poor map)
n, id, name, setting, tagline (up to 70 letters, shown in the count-in: tells how the gimmick works), story (1-2 sentences), skeleton (the loop shape), backdrop (colour), palette (4-6 colours)
floors[]: id,label,shape box|cyl,x,z,w,d|r,y(top),thick,color,look   solids[]: id,label,shape,x,z,w,d|r,y(foot),h,color,look, optional minor:true (small, not numbered on the plan), blocksSight:false, off_at_start:true, no_stand:true
zones[]: id,label,shape,x,z,w,d|r,y,effect,color, optional h (slick floors, belts, danger areas, switches, pads, portals...)
links[]: {label, how: "pad"|"portal"|"bounce"|"lift"|"rail", from_xyz:[x,z,y], to_xyz:[x,z,y], seconds, both_ways?}   NOTE the order x, z, y
gimmick{name, what, trigger, parts[ids], timetable{first,warn,on,off}, telegraph, advantage[3-5 clever uses, each says who gains what, at which range], counter, risk(for the user), online, fallback(how the map plays if it's off), numbers(damage, push, speed, reset)}
states[]: how the map differs while the gimmick is on: {name, hide:[ids], show:[ids], dy:{id:metres}, move:{id:[dx,dz]}}; [] if nothing solid changes
spawns4[4], spawns2[2]: [x,z,y]   food[]: {id,x,z,y,tier: common|power|utensil|heal, refill, only?:[foods], why?}: 8-16 common, 1-3 power, 1-2 utensil, 1-2 heal
foodWeights{}, featuredFoods[{food,why}], utensils[]
spots{hide:[{label,at:[x,z,y],soft?,why}], run:[{label,path:[[x,z,y],...],why}], snipe:[{label,at:[x,z,y],ways_up,beaten_by}], jump:[{label,path:[[x,z,y],...],leads_to}]}
ranges{short|mid|long:{where, from:[x,z,y], to:[x,z,y], who_wins, how_to_beat}}
soap{x,z,start,why}, callouts[5-10 {label,x,z}], how_to_win[3-5 tips for a player], a_round (a short story of one good 45 s round, second by second), two_players (what changes), bots (how they use and survive it), build_notes (order of work, which engine parts, what's risky), balance_risks[]
All words players see: plain, short English. Labels are real things ("Jam jar"), not "Box 3".

## How to work
1. Think of 5 ways to do your gimmick, throw out the two most obvious, pick the one that makes the best moments. Sketch the skeleton first, then cover, then food, then looks.
2. Write specs/NN.json (a small python script that mirrors things by a half-turn is the easiest way; keep it in specs/NN.py).
3. Run ./see.sh NN . Fix every ERROR. Get rid of the WARN lines, or have a real reason (say it in build_notes).
4. LOOK at pics/NN-plan.png and pics/NN-3d.jpg (Read them). Does it look like the place it is meant to be, not like boxes on a board? Are labels readable and not on top of each other? Is every range really there? Improve it, at least twice.
5. Play four rounds in your head (a sniper, a brawler, someone who camps, someone with only two tomatoes). Fix what's broken.
Only write your own NN files. Don't touch the game's folder, the checker or others' files. At most one see.sh at a time.
