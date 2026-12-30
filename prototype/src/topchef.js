// Top Chef (1.3.6). Classic and Chef's Choice: whoever has the most splats of those still in (at least TOP_MIN) hits
// a little harder and wears a gold star on their name plate and in the leaderboard, so everyone knows who to go for.
// As many splats as the leader: a Top Chef too. At the end the three with the most splats get extra coins.
//
// Online every game works it out for itself from the splats of the round, which each Titan's own game sends (net.js).
export const TOP_MIN = 2;      // splats before anyone is one
export const TOP_DMG = 1.1;    // their hits
export const HEALER_HP = 30;   // a splatted Titan leaves a green cross that heals this much

// The modes with green crosses from splats and a Top Chef.
export const splatsPay = (game) => (game.mode === 'classic' || game.mode === 'chef') && !game.arena.active && !game.pots.active && !game.sandbox.active;

export class TopChef {
  constructor(game) { this.g = game; this.at = 0; this.told = -1; }
  update() {
    const g = this.g;
    if (g.time < this.at && this.at - g.time < 1) return;
    this.at = g.time + 0.2;
    let best = 0;
    if (splatsPay(g) && g.state !== 'over') for (const a of g.actors) if (a.alive && a.roundKills > best) best = a.roundKills;
    const P = g.player, had = !!P?.topChef;
    for (const a of g.actors) a.topChef = best >= TOP_MIN && a.alive && a.roundKills === best;
    if (!P || had === P.topChef || !P.alive || g.state === 'over') return;
    if (P.topChef) {
      g.sfx.play('streak', null, 0.7);
      if (this.told === g.matchNo) g.hud.toast('★ Top Chef again: +10% damage');
      else { this.told = g.matchNo; g.feel.event('top', { title: '★ Top Chef!', sub: 'Most splats: your food hits 10% harder', dur: 2.2 }); }
    } else {
      const by = g.actors.find((a) => a.topChef);
      if (by) g.hud.toast(`★ ${by.name} is the Top Chef now`);
    }
  }
  // What place a Titan has by splats, the splatted ones too (1 to 3, else 0): the coins at the end (coins.js).
  rank(a) {
    if (!a || !splatsPay(this.g) || a.roundKills < TOP_MIN) return 0;
    let n = 1;
    for (const b of this.g.actors) if (b.roundKills > a.roundKills) n++;
    return n <= 3 ? n : 0;
  }
}
