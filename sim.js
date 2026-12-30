// node sim.js : plays thousands of bot games to check that nothing hangs and no racer runs away with it.
const {RACERS, Game, botAnswer} = require('./engine.js');
(async () => {
  for (const N of [2, 4, 6]) {
    const t = {}; let turns = 0, G = 1500;
    for (const k in RACERS) t[k] = [0, 0];
    for (let g = 0; g < G; g++) {
      let last;
      const game = new Game({seed:g * 7919 + N, players:Array.from({length:N}, (_, i) => ({name:'P' + i, bot:true}))}, {
        sync(s, ev) { if (ev === 'heatEnd') { for (const r of s.racers) t[r.id][1]++; t[s.results[0].id][0]++; } },
        wait: async () => {}, answer: async q => { if (q.kind === 'roll') turns++; return botAnswer(game.s, q); }});
      await game.run(); last = JSON.stringify(game.s.players);
      if (g < 100) { // replaying the saved answers must land on the same result
        const again = new Game({seed:game.seed, players:game.start, answers:[...game.answers]}, {sync() {}, wait: async () => {}, answer: async () => 0});
        await again.run(); if (JSON.stringify(again.s.players) !== last) throw new Error('replay mismatch ' + g);
      }
    }
    console.log(N + ' players, turns per game ' + (turns / G).toFixed(0) + ', win % (fair = ' + (100 / N).toFixed(0) + ')');
    console.log(Object.entries(t).sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1]).map(([k, [w, n]]) => k + ' ' + (100 * w / n).toFixed(0)).join(', '));
  }
})().catch(e => { console.error(e); process.exit(1); });
