# The world board

The best waves of Save the Cake, for crews of 1, 2, 3 and 4, of everyone who wants to be on it. The game side is `src/board.js` (the work) and `src/boardui.js` (the window). It stays hidden until `STORE` in `src/board.js` has an address.

## Setting it up (about five minutes, free, no card needed)

1. Go to https://console.firebase.google.com and sign in with a Google account. Create a project. Its name becomes part of an address anyone can see, so don't use a real name. Google Analytics can stay off.
2. In the menu, open **Realtime Database** (not Firestore) and press **Create database**. Any location is fine. Start in **locked mode**.
3. Open the **Rules** tab, delete what's there, paste all of `rules.json`, press **Publish**.
4. Open the **Data** tab. The address is at the top, like `https://my-board-default-rtdb.firebaseio.com`. Put it into `STORE`, run `npm run build`, publish. The address isn't a secret: the rules guard the data.

## Looking after it

- **Delete a line:** Data tab, `cake`, the crew size, the line, the bin.
- **Keep somebody off:** change the `k` under `own` and the same id to anything else. Their game can't write any more.
- **Start over:** delete `cake`.

## What the rules check

Nobody can change or delete somebody else's line, read the secrets or download everything. A line has to be a name of at most 14 characters, a whole wave number from 1 to 999, and a number of splats that fits it; it only ever gets better; and a player has to have been on the board for 5 seconds a wave. Tested against the Firebase emulator: 38 tries, honest and not.

What they can't check: that the wave was really played. The game runs in the player's own browser, so somebody who knows how can send in a made-up score. Delete it as above.

Rude words are kept off by the game (when joining, and when showing the list), not by the rules.

## What's sent

Nothing before a player presses "Put me on it". After that: the name they typed, the wave, the splats, how many of the crew were people, and the time. "Take me off" deletes their lines; a random id and its secret stay behind. Like any website, Google sees the internet address the request comes from.
