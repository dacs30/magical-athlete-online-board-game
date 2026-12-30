// Oddball Grand Prix: rules engine. No DOM in here, so it also runs in Node for simulations.
// Every die roll comes from a seed and every answer is recorded, so a saved game is just
// {seed, players, answers} and resuming means replaying it at full speed.
const RACERS = {
  kettle:   {name:'Kettle',        power:'Builds up steam. Every third turn it whistles and moves 5 extra.'},
  snail:    {name:'Metronome Snail', power:'Never rolls. Moves 4 one turn, then 6 the next, for ever.'},
  umbrella: {name:'Umbrella',      power:'Odd rolls move 1 extra. Mud, hammocks, puddles and other racers can\u2019t touch it.'},
  cactus:   {name:'Cactus',        power:'Moves 1 extra. Anyone who stops on its space or right beside it gets pricked back 2.'},
  toaster:  {name:'Toaster',       power:'Rolling a 1 or 2 pops it forward 7 instead.'},
  moth:     {name:'Moth',          power:'Moves 1 extra for each racer in front of it.'},
  cloud:    {name:'Grumpy Cloud',  power:'Moves 1 extra and leaves a puddle where it set off. Whoever stops there slides back 2.'},
  vacuum:   {name:'Vacuum',        power:'Moves 1 extra, then sucks everyone up to 4 spaces ahead back 2.'},
  pigeon:   {name:'Post Pigeon',   power:'Before rolling, may deliver a parcel: a rival moves 1 and the pigeon moves 2.'},
  ball:     {name:'Bowling Ball',  power:'Gathers speed: 1 extra each turn, up to 2. Rolling a 1 resets it.'},
  magnet:   {name:'Magnet',        power:'Moves 1 extra, then snaps level with the furthest racer within 4 spaces ahead.'},
  jack:     {name:'Jack-in-a-Box', power:'Moves 1 extra. On a 4 or more, everyone within 4 spaces leaps back 2 in fright.'},
  goat:     {name:'Stubborn Goat', power:'May roll a second die and add it. If that die is a 1, it refuses to move.'},
  crab:     {name:'Hermit Crab',   power:'Moves 3 extra when nobody is within 1 space of it.'},
  raccoon:  {name:'Raccoon',       power:'Finds 2 snacks before the heat. Each reroll also adds 2 to its move.'},
  kite:     {name:'Kite',          power:'Even rolls catch the wind and go 2 further.'},
  mattress: {name:'Mattress',      power:'When anyone stops on its space, it springs forward 3.'},
  clock:    {name:'Cuckoo Clock',  power:'Twice per heat, may take another turn straight away.'},
  jelly:    {name:'Jellyfish',     power:'Moves 1 extra, then stings the nearest racer ahead. Their next move is halved.'},
  boomer:   {name:'Boomerang',     power:'Anything that would send it back sends it forward instead.'},
  bat:      {name:'Echo Bat',      power:'Moves 1 extra and may swap its roll for the last number another racer rolled.'},
};
const HEATS = [
  {name:'The village green', points:[4,2,1], cells:{4:'boost',7:'snack',11:'mud',15:'nap',18:'boost',21:'snack',26:'mud'}},
  {name:'The boggy bit',     points:[6,3,1], cells:{3:'snack',6:'mud',9:'boost',12:'mud',16:'snack',17:'mud',20:'nap',23:'boost',27:'mud'}},
  {name:'The grand finale',  points:[9,5,2], cells:{5:'boost',8:'nap',10:'snack',13:'boost',16:'mud',19:'boost',22:'snack',25:'nap',27:'mud'}},
];
const END = 29, MAX_SNACKS = 6;

class Game {
  // io: sync(state, event), wait(ms), answer(prompt) -> Promise<index>
  constructor({seed, players, answers = []}, io) {
    this.seed = seed; this.rs = seed >>> 0; this.io = io;
    this.start = players; this.answers = answers; this.at = 0; this.n = 0; this.dead = false;
    this.s = {phase:'draft', heat:0, turn:-1, die:0, bonus:'', racers:[], puddles:[], cells:{}, log:[], prompt:null, lastRoll:0, results:[],
      pool:[], players:players.map(p => ({name:p.name, bot:!!p.bot, score:0, snacks:2, team:[], used:[]}))};
  }
  rnd() { let t = this.rs = (this.rs + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  d6() { return 1 + Math.floor(this.rnd() * 6); }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  get replaying() { return this.at < this.answers.length; }
  sync(ev) { if (this.dead) throw new Error('stopped'); if (!this.replaying) this.io.sync(this.s, ev); }
  async wait(ms) { if (!this.replaying) await this.io.wait(ms); if (this.dead) throw new Error('stopped'); }
  log(t) { this.s.log.push(t); if (this.s.log.length > 30) this.s.log.shift(); }
  // pid -1 means any human may answer
  async ask(pid, kind, text, opts) {
    this.n++;
    let v;
    if (this.replaying) v = this.answers[this.at++];
    else {
      this.s.prompt = {n:this.n, pid, kind, text, opts}; this.sync();
      v = await this.io.answer(this.s.prompt);
      if (this.dead) throw new Error('stopped');
      if (!(v >= 0 && v < opts.length)) v = 0;
      this.answers.push(v); this.at++;
    }
    this.s.prompt = null;
    return v;
  }
  who(r) { return RACERS[r.id].name; }
  order() { const p = this.s.players; return p.map((_, i) => i).sort((a, b) => p[a].score - p[b].score || a - b); }

  async run() {
    const s = this.s, N = s.players.length;
    s.pool = this.shuffle(Object.keys(RACERS)).slice(0, Math.min(21, N * 3 + 3));
    const seats = this.shuffle(s.players.map((_, i) => i));
    for (let round = 0; round < 3; round++)
      for (const pid of round % 2 ? [...seats].reverse() : seats) {
        s.turn = pid;
        const v = await this.ask(pid, 'draft', 'Draft a racer', [...s.pool]);
        const id = s.pool.splice(v, 1)[0]; s.players[pid].team.push(id);
        this.log(`${s.players[pid].name} drafts ${RACERS[id].name}.`); this.sync('draft'); await this.wait(350);
      }
    for (s.heat = 0; s.heat < 3; s.heat++) await this.heat();
    s.heat = 2; s.phase = 'end'; s.turn = -1;
    await this.ask(-1, 'again', 'Final standings', ['Play again']);
  }

  async heat() {
    const s = this.s, H = HEATS[s.heat];
    Object.assign(s, {phase:'pick', racers:[], puddles:[], cells:H.cells, die:0, bonus:'', lastRoll:0, results:[], log:[]});
    // Whoever is leading has to show their racer first; whoever is behind gets to react.
    for (const pid of this.order().reverse()) {
      const p = s.players[pid], left = p.team.filter(t => !p.used.includes(t)); s.turn = pid;
      const v = left.length > 1 ? await this.ask(pid, 'pick', 'Choose your racer', left) : 0;
      p.used.push(left[v]);
      s.racers.push({id:left[v], pid, pos:0, place:0, nap:false, stung:false, n:0});
      if (left[v] === 'raccoon') p.snacks = Math.min(MAX_SNACKS, p.snacks + 2);
      this.sync('pick'); await this.wait(350);
    }
    s.racers.reverse();
    this.need = Math.min(3, s.racers.length - 1);
    s.phase = 'race'; this.log(`${H.name}: they\u2019re off!`); this.sync('start'); await this.wait(900);
    for (let guard = 0; !this.over() && guard < 600; guard++) {
      const r = s.racers[guard % s.racers.length];
      if (!r.place) await this.turn(r);
    }
    for (const r of s.racers) if (r.place && r.place <= 3) {
      const pts = r.place <= this.need ? H.points[r.place - 1] : 0;
      s.players[r.pid].score += pts; s.results.push({pid:r.pid, id:r.id, place:r.place, pts});
    }
    s.results.sort((a, b) => a.place - b.place);
    s.phase = 'heatEnd'; s.turn = -1; this.sync('heatEnd');
    await this.ask(-1, 'next', 'Heat over', [s.heat < 2 ? 'On to the next heat' : 'See the podium']);
  }
  over() { return this.s.racers.filter(r => r.place).length >= this.need; }
  live(not) { return this.s.racers.filter(r => !r.place && r !== not); }

  async turn(r, extra) {
    const s = this.s, p = s.players[r.pid];
    s.turn = r.pid; s.die = 0; s.bonus = '';
    if (r.nap) { r.nap = false; this.log(`${this.who(r)} is asleep in the hammock and misses a turn.`); this.sync('nap'); return this.wait(1100); }
    if (r.id === 'pigeon') {
      const t = this.live(r).filter(o => o.id !== 'umbrella');
      const v = await this.ask(r.pid, 'target', 'Deliver a parcel to\u2026', ['skip', ...t.map(o => o.id)]);
      if (v) { this.log(`Post Pigeon delivers a parcel to ${this.who(t[v - 1])}.`); await this.move(t[v - 1], 1, true); await this.move(r, 2); if (r.place || this.over()) return; }
    }
    const snail = r.id === 'snail';
    await this.ask(r.pid, 'roll', '', [snail ? 'Tick, tock, go' : 'Roll']);
    let die = snail ? (r.n++ % 2 ? 6 : 4) : this.d6(), extraDie = 0, rerolls = 0, copied = false, refused = false;
    s.die = die; this.sync(snail ? '' : 'roll'); await this.wait(snail ? 250 : 750);
    for (;;) {
      const o = [['go', 'Move']];
      if (!snail && !refused && !extraDie) {
        if (p.snacks > 0 && !copied) o.push(['reroll', 'Eat a snack, reroll']);
        if (r.id === 'goat') o.push(['push', 'Push your luck']);
        if (r.id === 'bat' && !copied && s.lastRoll && s.lastRoll !== die) o.push(['copy', `Copy the ${s.lastRoll}`]);
      }
      if (o.length === 1) break;
      const a = o[await this.ask(r.pid, 'choice', '', o.map(x => x[0]))][0];
      if (a === 'go') break;
      if (a === 'reroll') { p.snacks--; rerolls++; s.die = die = this.d6(); this.log(`${p.name} eats a snack and rolls again.`); }
      if (a === 'copy') { copied = true; s.die = die = s.lastRoll; this.log(`Echo Bat copies the ${die}.`); }
      if (a === 'push') { extraDie = this.d6(); s.die = extraDie; refused = extraDie === 1; }
      this.sync('roll'); await this.wait(750);
    }
    if (!snail) s.lastRoll = extraDie || die;
    let m = die + extraDie; const why = [];
    const add = (n, w) => { if (n) { m += n; why.push(w); } };
    if (r.id === 'toaster' && die <= 2) { m = 7; why.push('pop!'); }
    if (r.id === 'kettle' && ++r.n % 3 === 0) add(5, 'full steam');
    if (['cloud', 'cactus', 'vacuum', 'magnet', 'jack', 'jelly', 'bat'].includes(r.id)) add(1, 'plus 1');
    if (r.id === 'umbrella' && die % 2) add(1, 'plus 1');
    if (r.id === 'moth') add(this.live(r).filter(o => o.pos > r.pos).length, 'chasing the light');
    if (r.id === 'ball') { if (die === 1) r.n = 0; else { add(r.n, 'momentum'); r.n = Math.min(2, r.n + 1); } }
    if (r.id === 'crab' && !this.live(r).some(o => Math.abs(o.pos - r.pos) <= 1)) add(3, 'peace and quiet');
    if (r.id === 'raccoon') add(rerolls * 2, 'sugar rush');
    if (r.id === 'kite' && die % 2 === 0) add(2, 'tailwind');
    if (r.stung) { m = Math.ceil(m / 2); r.stung = false; why.push('stung'); }
    if (refused) { m = 0; why.length = 0; }
    s.bonus = why.join(', ');
    this.log(refused ? 'Stubborn Goat rolled a 1 and refuses to budge.' : `${this.who(r)} moves ${m}${why.length ? ` (${s.bonus})` : ''}.`);
    this.sync('go'); await this.wait(350);
    const from = r.pos;
    await this.move(r, m);
    if (this.over()) return;
    if (r.id === 'cloud' && from > 0 && from < END && !s.puddles.includes(from)) { s.puddles.push(from); this.sync('puddle'); }
    if (r.place) return;
    if (r.id === 'vacuum') await this.shove(this.live(r).filter(o => o.pos > r.pos && o.pos <= r.pos + 4), 'Vacuum slurps', r);
    if (r.id === 'jack' && die >= 4) await this.shove(this.live(r).filter(o => o.pos > 0 && Math.abs(o.pos - r.pos) <= 4), 'BOO! Jack frightens', r);
    if (r.id === 'magnet') {
      const t = this.live(r).filter(o => o.pos > r.pos && o.pos <= r.pos + 4).sort((a, b) => b.pos - a.pos)[0];
      if (t) { this.log(`Magnet snaps on to ${this.who(t)}.`); await this.move(r, t.pos - r.pos); }
    }
    if (r.id === 'jelly') {
      const t = this.live(r).filter(o => o.pos > r.pos && o.id !== 'umbrella').sort((a, b) => a.pos - b.pos)[0];
      if (t && !t.stung) { t.stung = true; this.log(`Jellyfish stings ${this.who(t)}.`); this.sync('sting'); await this.wait(500); }
    }
    if (this.over() || r.place) return;
    if (r.id === 'clock' && r.n < 2 && !r.nap && !extra) {
      if (await this.ask(r.pid, 'cuckoo', 'Cuckoo! Take another turn now?', ['Save it', 'Go again'])) { r.n++; this.log('Cuckoo! Another turn.'); return this.turn(r, true); }
    }
    await this.wait(450);
  }
  async shove(list, verb, by) {
    list = list.filter(o => o.id !== 'umbrella');
    if (!list.length) return;
    this.log(`${verb} ${list.map(o => this.who(o)).join(', ')}.`); this.sync('shove'); await this.wait(400);
    for (const o of list.sort((a, b) => a.pos - b.pos)) if (!this.over()) await this.move(o, -2, true);
  }
  async move(r, n, byOther, depth = 0) {
    if (r.place || this.over()) return;
    if (byOther && r.id === 'umbrella') return;
    if (n < 0 && r.id === 'boomer') { n = -n; this.log('Boomerang whips round and goes forward!'); }
    const from = r.pos, dir = Math.sign(n);
    for (let i = 0; i < Math.abs(n); i++) {
      if (dir < 0 && r.pos === 0) break;
      r.pos += dir; this.sync('step'); await this.wait(150);
      if (r.pos >= END) {
        r.place = 1 + this.s.racers.filter(o => o.place).length;
        this.log(`${this.who(r)} finishes ${['', 'first', 'second', 'third'][r.place] || 'later'}!`); this.sync('finish'); return this.wait(700);
      }
    }
    if (r.pos !== from && r.pos > 0 && depth < 3) await this.land(r, depth + 1);
  }
  async land(r, depth) {
    const s = this.s, c = s.cells[r.pos], brolly = r.id === 'umbrella', at = r.pos;
    const say = async (t, ev) => { this.log(t); this.sync(ev); await this.wait(450); };
    for (const o of this.live(r)) if (o.id === 'mattress' && o.pos === at) { await say(`Boing! ${this.who(r)} lands on Mattress.`, 'boost'); await this.move(o, 3, true, depth); }
    if (this.over()) return;
    if (!brolly && this.live(r).some(o => o.id === 'cactus' && Math.abs(o.pos - at) <= 1)) { await say(`Ouch! Cactus pricks ${this.who(r)}.`, 'mud'); return this.move(r, -2, true, depth); }
    if (s.puddles.includes(at) && !brolly && r.id !== 'cloud') { s.puddles = s.puddles.filter(x => x !== at); await say(`${this.who(r)} skids on a puddle.`, 'mud'); return this.move(r, -2, false, depth); }
    if (c === 'boost') { await say(`${this.who(r)} hits a springboard!`, 'boost'); return this.move(r, 3, false, depth); }
    if (c === 'mud' && !brolly) { await say(`${this.who(r)} slips in the mud.`, 'mud'); return this.move(r, -2, false, depth); }
    if (c === 'nap' && !brolly) { r.nap = true; await say(`${this.who(r)} dozes off in a hammock.`, 'nap'); }
    if (c === 'snack') { const p = s.players[r.pid]; if (p.snacks < MAX_SNACKS) { p.snacks++; await say(`${p.name} picks up a snack.`, 'snack'); } }
  }
}

// A computer player: sensible, not brilliant.
function botAnswer(s, q) {
  const any = () => Math.floor(Math.random() * q.opts.length), me = s.racers.find(r => r.pid === q.pid);
  if (q.kind === 'draft' || q.kind === 'pick') return any();
  if (q.kind === 'target') {
    let best = 0, low = END - 1;
    s.racers.forEach(r => { const i = q.opts.indexOf(r.id); if (i > 0 && !r.place && r.pos < low) { low = r.pos; best = i; } });
    return best;
  }
  if (q.kind === 'cuckoo') return me && me.pos > 5 ? 1 : 0;
  if (q.kind === 'choice') {
    const has = k => q.opts.indexOf(k);
    if (me && me.pos + s.die >= END) return 0;
    if (me && me.id === 'toaster' && s.die <= 2) return 0;
    if (has('copy') > 0 && s.lastRoll > s.die) return has('copy');
    if (has('push') > 0 && s.die <= 3) return has('push');
    if (has('reroll') > 0 && s.die <= 2) return has('reroll');
  }
  return 0;
}
if (typeof module !== 'undefined') module.exports = {RACERS, HEATS, END, Game, botAnswer};
