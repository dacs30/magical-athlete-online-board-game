{
const $ = (q, el = document) => el.querySelector(q), app = $('#app'), dlg = $('#dlg');
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const COL = ['#ff8a80', '#6ec6ff', '#ffe066', '#8ce99a', '#d3a6ff', '#ffb870'];
const ONLINE = /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname + document.referrer) && window.RTCPeerConnection && self.top === self;
const store = {get(k) { try { return JSON.parse(localStorage.getItem('oddball.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('oddball.' + k, JSON.stringify(v)); } catch {} }};
const sleep = ms => new Promise(r => setTimeout(r, ms));

let view = null;       // latest game state on this phone
let mine = () => false; // may this phone answer for seat pid?
let send = () => {};   // deliver an answer
let game = null, host = null, guest = null, screen = '', cache = {}, wake = null;

let mt; function toast(t) { const m = $('#msg'); m.textContent = t; m.hidden = false; clearTimeout(mt); mt = setTimeout(() => m.hidden = true, 4200); }
function put(sel, html) { if (cache[sel] !== html) { cache[sel] = html; $(sel).innerHTML = html; } }
function show(name, html) { screen = name; cache = {}; app.innerHTML = html; app.scrollTop = 0; scrollTo(0, 0); }
function open(html) { dlg.innerHTML = `<section>${html}<button data-do="close">Close</button></section>`; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const card = (id, tag = 'div', attr = '') => `<${tag} class="card" ${attr}>${art(id)}<span><h3>${RACERS[id].name}</h3>${esc(RACERS[id].power)}</span></${tag}>`;

// ---------- Home ----------
function home() {
  stop(); history.replaceState(null, '', location.pathname + location.search);
  const at = (id, x, y, s, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${ART[id]}</g>`;
  const tent = (x, y, c) => `<path d="M${x} ${y}l34-34 34 34v44h-68z" fill="#fff" ${S}/><path d="M${x + 34} ${y - 34}l-13 34v44h26v-44zM${x} ${y}l0 44h9v-44zM${x + 59} ${y}v44h9v-44z" fill="${c}"/><path d="M${x + 34} ${y - 34}v-14l12 5-12 5" fill="${c}" ${S}/>`;
  show('home', `<div class="page" id="home">
  <svg class="poster" viewBox="0 0 390 440" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Odd racers charging down a red track at a fair">
   <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#ff9f1c"/><stop offset="1" stop-color="#ffe27a"/></linearGradient></defs>
   <rect x="-300" y="-200" width="990" height="840" fill="url(#sky)"/><circle cx="318" cy="178" r="46" fill="#fff3c4"/>
   <path d="M-300 260C-80 180 60 214 170 226S400 170 690 250V640H-300z" fill="#9bd66b"/>
   ${tent(14, 196, '#e63946')}${tent(300, 200, '#7b5cff')}
   <path d="M-300 270C0 238 200 262 690 262V640H-300z" fill="#5bb85d"/>
   <path d="M172 262C120 300-60 330-60 450H470C430 350 300 300 222 262z" fill="#d62839" ${S}/>
   <path d="M189 264C150 310 70 350 62 450M206 264C260 310 320 360 336 450" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="14 10"/>
   <g fill="#2b1a3d" opacity=".25"><ellipse cx="100" cy="410" rx="50" ry="9"/><ellipse cx="200" cy="356" rx="36" ry="7"/><ellipse cx="294" cy="402" rx="52" ry="9"/></g>
   ${at('goat', 214, 236, .8)}${at('jelly', 122, 240, .85, -6)}${at('ball', 164, 276, 1.2)}${at('toaster', 50, 306, 1.6, -5)}${at('kettle', 238, 300, 1.65, 6)}
   <g font-family="Lilita One,Nunito,sans-serif" text-anchor="middle" fill="#fff" stroke="${K}" stroke-width="10" paint-order="stroke" stroke-linejoin="round"><text x="195" y="78" font-size="70">Oddball</text><text x="195" y="136" font-size="52">Grand Prix</text></g>
  </svg>
  <div class="menu">${store.get('save') ? '<button data-do="resume">Carry on the last game</button>' : ''}
   <button class="go" data-do="setup">Play on this phone</button>
   ${ONLINE ? '<div class="two"><button data-do="hostform">Open a room</button><button data-do="joinform">Join a room</button></div>' : ''}
   <button class="quiet" data-do="rules">How to play</button></div></div>`);
}
const RULES = () => `<h2>How to play</h2>
<p>Draft three racers, then send one into each of three heats. Every racer bends the rules in its own way.</p>
<p>On your turn, roll and move. Don’t like the roll? Eat a snack to roll again. Snacks last the whole game, and you start with 2.</p>
<p>A heat stops once three racers are home, or all but one in a small game. Later heats are worth more. The most points wins.</p>
<h3>On the track</h3>
<div class="cards">${[['boost', 'Springboard', 'Forward 3.'], ['mud', 'Mud', 'Back 2.'], ['snack', 'Snack stand', 'Gain a snack, up to 6.'], ['nap', 'Hammock', 'Miss your next turn.']].map(([c, n, t]) => `<div class="card"><svg class="art" viewBox="-20 -20 40 40">${cell(c)}</svg><span><h3>${n}</h3>${t}</span></div>`).join('')}</div>
<h3>Points for each heat</h3><p>${HEATS.map(h => `${h.name}: ${h.points.join(', ')}`).join('<br>')}</p>
<h3>All 21 racers</h3><div class="cards">${Object.keys(RACERS).map(id => card(id)).join('')}</div>`;

// ---------- One phone ----------
let seats = store.get('seats') || [{name:'Player 1'}, {name:'Player 2'}, {name:'Robo Rita', bot:true}, {name:'Robo Raj', bot:true}];
function setup() {
  show('setup', `<div class="page"><h2>Who’s racing?</h2><p>Pass the phone when your name comes up. Add computer players to make it rowdier.</p>
  <div class="cards">${seats.map((s, i) => `<div class="seat"><span class="dot" style="background:${COL[i]}"></span><input id="seat${i}" data-seat="${i}" maxlength="12" aria-label="Name of player ${i + 1}" value="${esc(s.name)}"><button data-do="bot" data-i="${i}" aria-label="${s.bot ? 'Computer' : 'Person'}, tap to change">${s.bot ? 'Computer' : 'Person'}</button></div>`).join('')}</div>
  <div class="acts"><button data-do="less" ${seats.length < 3 ? 'disabled' : ''}>Remove one</button><button data-do="more" ${seats.length > 5 ? 'disabled' : ''}>Add one</button></div>
  <button class="go" data-do="startlocal">Start the draft</button><button class="quiet" data-do="home">Back</button></div>`);
}
function stop() { if (game) game.dead = true; game = null; view = null; if (host) { host.peer.destroy(); host = null; } if (guest) { guest.closed = true; guest.peer.destroy(); guest = null; } if (dlg.open) dlg.close(); }

// Runs the rules. Online, only the host's phone does this and everyone else watches.
function begin(opts) {
  if (game) game.dead = true;
  try { navigator.wakeLock?.request('screen').then(w => wake = w, () => {}); } catch {}
  let waiting = null;
  const g = game = new Game(opts, {
    sync(s, ev) { view = s; if (host) broadcast({t:'s', s, ev}); draw(ev); },
    wait: sleep,
    async answer(q) {
      store.set('save', {seed:g.seed, players:g.start, answers:g.answers, room:host && {code:host.code, seats:host.seats.map(x => ({name:x.name, tok:x.tok, bot:x.bot}))}});
      const robot = () => g.s.players[q.pid]?.bot || (host && q.pid >= 0 && host.seats[q.pid].away);
      if (robot()) { await sleep(q.kind === 'draft' || q.kind === 'pick' ? 700 : 450); return botAnswer(g.s, q); }
      return new Promise(ok => waiting = {q, ok, robot});
    }});
  const answer = (pid, n, v) => {
    if (game !== g || !waiting || waiting.q.n !== n || !Number.isInteger(v) || (waiting.q.pid !== -1 && waiting.q.pid !== pid)) return;
    const w = waiting; waiting = null; w.ok(v);
  };
  g.answer = answer;
  g.poke = () => { if (waiting && waiting.robot()) { const w = waiting; waiting = null; w.ok(botAnswer(g.s, w.q)); } };
  mine = host ? pid => pid === 0 || pid === -1 : () => true;
  send = (n, v, pid) => answer(host ? 0 : pid, n, v);
  g.run().then(() => { store.set('save', null); begin({seed:newSeed(), players:g.start}); })
    .catch(e => { if (e.message !== 'stopped') { console.error(e); toast('Something broke. Go home and carry on the last game.'); } });
}
const newSeed = () => Math.floor(Math.random() * 2 ** 32);

// ---------- Drawing the game ----------
function draw(ev) {
  const s = view; if (!s) return;
  if (s.phase === 'draft' || s.phase === 'pick') drawChoose(s);
  else if (s.phase === 'race') drawRace(s, ev);
  else drawResults(s);
}
let buzzed = 0;
function buzz(q) { if (q && (host || guest) && q.pid >= 0 && mine(q.pid) && buzzed !== q.n) { buzzed = q.n; navigator.vibrate?.(60); } }
const teams = s => `<div class="teams">${s.players.map((p, i) => `<div class="team" style="background:${COL[i]}"><b>${esc(p.name)}</b>${s.phase === 'draft' ? '' : `<span>${+p.score} pts</span>`}${p.team.map(id => art(id, p.used.includes(id) ? 'used' : '')).join('')}</div>`).join('')}</div>`;
function drawChoose(s) {
  if (screen !== s.phase) show(s.phase, `<div class="page"><div class="bar" id="hd"></div><div class="cards" id="cards"></div><div id="teams"></div><div class="acts"><button class="quiet" data-do="rules">Rules</button><button class="quiet" data-do="quit">Leave</button></div></div>`);
  const q = s.prompt, me = q && mine(q.pid), who = esc(s.players[s.turn]?.name || '');
  buzz(q);
  const H = HEATS[s.heat] || HEATS[0];
  put('#hd', s.phase === 'draft'
    ? `<h2>${me && (host || guest) ? 'Your pick' : `${who} drafts`}</h2><p>Three racers each, one for every heat.</p>`
    : `<h2>${me && (host || guest) ? 'Choose your racer' : `${who} chooses`}</h2><p>Heat ${s.heat + 1}, ${H.name.toLowerCase()}. Points: ${H.points.join(', ')}.</p>`);
  const line = s.phase === 'pick' && s.racers.length ? `<h3>Already on the start line</h3>${s.racers.map(r => `<div class="team" style="background:${COL[r.pid]}">${art(r.id)}<b>${RACERS[r.id].name}</b><span>${esc(s.players[r.pid].name)}</span></div>`).join('')}` : '';
  const list = s.phase === 'draft' ? s.pool : q ? q.opts : [];
  put('#cards', list.map((id, i) => me ? card(id, 'button', `data-pick="${i}"`) : card(id)).join('') + line);
  put('#teams', teams(s));
}
const XY = i => { const row = Math.floor(i / 5), c = i % 5; return [40 + 70 * (row % 2 ? 4 - c : c), 398 - 70 * row]; };
function cell(c) {
  const b = f => `<circle r="17" fill="${f}" ${S}/>`;
  return {boost: b('#ffd23f') + `<path d="M-8 3l8-9 8 9M-8 10l8-9 8 9" fill="none" stroke="${K}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    mud: `<path d="M-19 2c-1-10 7-9 10-14 5-7 13-4 17 0 10 2 13 9 9 15 0 9-9 9-14 13-9 4-13-1-17-4-5-1-6-5-5-10z" fill="#7a4a2b" ${S}/><circle cx="-5" cy="2" r="3" fill="#a56a42"/><circle cx="6" cy="-4" r="2" fill="#a56a42"/>`,
    snack: b('#fff') + `<path d="M0 12L-7-2h14z" fill="#e9a15b" ${S} stroke-width="2"/><path d="M-8-2c-1-13 17-13 16 0z" fill="#ff5d8f" ${S} stroke-width="2"/>`,
    nap: b('#7b5cff') + `<path d="M-12-6Q0 14 12-6Q0 6-12-6z" fill="#fff" ${S} stroke-width="2"/><path d="M-12-9v18M12-9v18" ${S}/>`}[c] || `<circle r="13" fill="#fff" opacity=".22"/>`;
}
function board(s) {
  const pts = Array.from({length:30}, (_, i) => XY(i));
  let d = `M${pts[0]}`;
  for (let i = 1; i < 30; i++) { const [x, y] = pts[i], [a, b] = pts[i - 1]; d += b === y ? `L${x} ${y}` : `C${x + (x > 180 ? 34 : -34)} ${b} ${x + (x > 180 ? 34 : -34)} ${y} ${x} ${y}`; }
  const [fx, fy] = pts[29], tree = (x, y) => `<ellipse cx="${x}" cy="${y + 9}" rx="11" ry="4" fill="#3f9147"/><path d="M${x} ${y}v9" ${S}/><circle cx="${x}" cy="${y - 4}" r="9" fill="#2f8f4e" ${S} stroke-width="2"/>`;
  return `<path d="${d}" fill="none" stroke="#3f9147" stroke-width="54" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 5)"/><path d="${d}" fill="none" stroke="${K}" stroke-width="54" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="49" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#d62839" stroke-width="43" stroke-linecap="round" stroke-linejoin="round"/>
  ${[75, 145, 215, 285].map((x, i) => tree(x, i % 2 ? 293 : 153)).join('')}
  ${pts.map(([x, y], i) => i && i < 29 ? `<g transform="translate(${x} ${y})">${cell(s.cells[i])}</g>` : '').join('')}
  <g transform="translate(${fx - 13} ${fy - 21})">${Array.from({length:21}, (_, i) => `<rect x="${i % 3 * 9}" y="${Math.floor(i / 3) * 6}" width="9" height="6" fill="${i % 2 ? '#fff' : K}"/>`).join('')}</g>
  <text x="${pts[0][0]}" y="${pts[0][1] + 5}" text-anchor="middle" fill="#fff" font-family="Lilita One" font-size="14">START</text><g id="pud"></g><g id="toks"></g>`;
}
const PIP = {1:[4], 2:[0, 8], 3:[0, 4, 8], 4:[0, 2, 6, 8], 5:[0, 2, 4, 6, 8], 6:[0, 2, 3, 5, 6, 8]};
const die = n => `<rect x="3" y="3" width="50" height="50" rx="12" fill="${n ? '#fff' : '#efe9f5'}" ${S}/>${(PIP[n] || []).map(i => `<circle cx="${15 + i % 3 * 13}" cy="${15 + Math.floor(i / 3) * 13}" r="4.6" fill="${n === 1 ? '#e63946' : K}"/>`).join('')}`;
const LABEL = {go:'Move', reroll:'Eat a snack, reroll', push:'Push your luck'};
let raceKey = '';
function drawRace(s, ev) {
  const key = s.heat + ':' + s.racers.map(r => r.id);
  if (screen !== 'race' || raceKey !== key) {
    raceKey = key;
    show('race', `<div id="race"><div class="top" id="chips"></div><svg id="board" viewBox="-18 -2 396 440">${board(s)}</svg><div id="panel"><div class="now" id="now"></div><div class="log" id="log" aria-live="polite"></div><div class="acts" id="acts"></div></div></div>`);
    $('#toks').innerHTML = s.racers.map(r => `<g class="tok" data-r="${r.id}" role="button" aria-label="${RACERS[r.id].name}"><circle r="26" cy="-6" fill="transparent"/><ellipse cy="11" rx="15" ry="6" fill="${COL[r.pid]}" ${S} stroke-width="2.2"/><g class="hop"><g transform="translate(-17 -24) scale(.54)">${ART[r.id]}</g></g><text class="st" y="-26" text-anchor="middle" font-size="12" font-family="Lilita One" fill="#fff" stroke="${K}" stroke-width="4" paint-order="stroke"></text></g>`).join('');
  }
  const cur = s.racers.find(r => r.pid === s.turn);
  put('#chips', s.players.map((p, i) => `<div class="chip ${i === s.turn ? 'on' : ''}" style="background:${COL[i]}"><b>${esc(p.name)}</b><span class="num">${+p.score} pts <svg viewBox="-11 -14 22 28" role="img" aria-label="snacks"><path d="M0 12L-7-2h14z" fill="#c97b35" ${S}/><path d="M-8-2c-1-13 17-13 16 0z" fill="#ff5d8f" ${S}/></svg>${+p.snacks}</span></div>`).join(''));
  put('#pud', s.puddles.map(i => { const [x, y] = XY(+i || 0); return `<path transform="translate(${x} ${y})" d="M-18 4c0-8 8-6 12-9s14-4 17 2 9 4 7 9-10 7-18 7-18-2-18-9z" fill="#7cc7ff" ${S} stroke-width="2"/>`; }).join(''));
  const by = {}; s.racers.forEach(r => (by[r.pos] ??= []).push(r));
  s.racers.forEach(r => {
    const el = $(`.tok[data-r="${r.id}"]`); if (!el) return;
    const g = by[r.pos], i = g.indexOf(r), n = g.length, [x, y] = XY(Math.min(END, Math.max(0, +r.pos || 0)));
    const cols = Math.min(3, n), dx = n > 1 ? (i % 3 - (cols - 1) / 2) * 21 : 0, dy = n > 3 ? (i < 3 ? -12 : 12) : 0;
    el.style.transform = `translate(${x + dx}px,${y + dy}px)`; el.classList.toggle('act', r === cur && !r.place);
    $('.st', el).textContent = r.place ? ['', '1st', '2nd', '3rd'][r.place] || '' : r.nap ? 'Zzz' : r.stung ? 'Stung' : '';
  });
  if (cur) put('#now', `${art(cur.id)}<div><h3>${esc(s.players[cur.pid].name)}: ${RACERS[cur.id].name}</h3><p>${esc(RACERS[cur.id].power)}</p></div><svg class="die" viewBox="0 0 56 56" role="img" aria-label="${s.die ? 'Rolled ' + +s.die : 'Not rolled yet'}">${die(s.die)}</svg>`);
  if (ev === 'roll' && $('.die')) { const e = $('.die'); e.classList.remove('roll'); void e.getBoundingClientRect(); e.classList.add('roll'); }
  put('#log', esc(s.log[s.log.length - 1] || ''));
  const q = s.prompt; buzz(q);
  put('#acts', !q ? '' : !mine(q.pid) ? `<p>Waiting for ${esc(s.players[q.pid]?.name || 'someone')}</p>` : s.players[q.pid]?.bot ? '' :
    (q.text ? `<p style="flex:1 0 100%">${esc(q.text)}</p>` : '') + q.opts.map((o, i) => q.kind === 'target'
      ? `<button class="pick" data-pick="${i}">${RACERS[o] ? art(o) + RACERS[o].name : 'Keep the parcel'}</button>`
      : `<button class="${i ? '' : 'go'}" data-pick="${i}">${o === 'copy' ? `Copy the ${+s.lastRoll}` : esc(LABEL[o] || o)}</button>`).join(''));
}
function drawResults(s) {
  const end = s.phase === 'end', key = s.phase + s.heat;
  if (screen !== key) show(key, `<div class="page" id="res"></div>`);
  let top, title;
  const rank = s.players.map((p, i) => ({...p, pid:i})).sort((a, b) => b.score - a.score);
  if (end) {
    const ties = rank.filter(p => p.score === rank[0].score);
    title = ties.length > 1 ? `${ties.map(p => esc(p.name)).join(' and ')} share the cup` : `${esc(rank[0].name)} wins the cup`;
    top = rank.slice(0, 3).map(p => ({pid:p.pid, id:p.team[2], t:`${+p.score} pts`, place:1 + rank.filter(o => o.score > p.score).length}));
  } else {
    title = `${RACERS[s.results[0].id].name} wins the heat`;
    top = s.results.map(r => ({pid:r.pid, id:r.id, t:`+${+r.pts} pts`, place:+r.place}));
  }
  const q = s.prompt;
  put('#res', `<h2>${title}</h2><div class="podium">${[1, 0, 2].map(i => top[i] ? `<div>${art(top[i].id)}<div class="step" style="background:${COL[top[i].pid]};height:${[150, 116, 92][i]}px"><div class="big">${top[i].place}</div>${esc(s.players[top[i].pid].name)}<br>${top[i].t}</div></div>` : '<div></div>').join('')}</div>
  <h3>${end ? 'Final scores' : 'Scores so far'}</h3>${teams({...s, players:s.players})}
  ${q && mine(-1) ? `<button class="go" data-pick="0">${esc(q.opts[0])}</button>` : ''}<button class="quiet" data-do="quit">Leave</button>`);
}

// ---------- Online rooms: phones talk directly to the host's phone ----------
const PRE = 'oddball-gp-v1-';
let lib; const peerLib = () => lib ??= new Promise((ok, no) => { const e = document.createElement('script'); e.src = 'peerjs.min.js'; e.onload = ok; e.onerror = () => { lib = null; no(new Error('load')); }; document.head.append(e); });
const token = store.get('tok') || (t => (store.set('tok', t), t))(Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''));
const cleanName = n => String(n ?? '').trim().slice(0, 12) || 'Mystery guest';
function form(join, code = '') {
  show('form', `<div class="page"><h2>${join ? 'Join a room' : 'Open a room'}</h2><p>${join ? 'Ask the host for the four-letter code.' : 'You’ll get a code to share. Keep this phone awake, because it runs the race.'}</p>
  ${join ? `<label>Room code<input id="code" maxlength="4" autocapitalize="characters" autocomplete="off" value="${esc(code)}"></label>` : ''}<label>Your name<input id="name" maxlength="12" autocomplete="nickname" value="${esc(store.get('name') || '')}"></label>
  <button class="go" data-do="${join ? 'join' : 'host'}">${join ? 'Join' : 'Open the room'}</button><button class="quiet" data-do="home">Back</button></div>`);
}
const broadcast = m => host.seats.forEach((x, i) => { if (x.conn?.open) x.conn.send({...m, you:i}); });
const lobbyMsg = () => ({t:'lobby', code:host.code, seats:host.seats.map(x => ({name:x.name, bot:!!x.bot, away:!!x.away}))});
function lobby(m, isHost) {
  show('lobby', `<div class="page"><h2>Room code</h2><div class="big code">${esc(m.code)}</div>${isHost ? '<button data-do="copy">Copy the invite link</button>' : '<p>You’re in. The host starts the race.</p>'}
  <div class="teams">${m.seats.map((x, i) => `<div class="team" style="background:${COL[i % 6]}"><b>${esc(x.name)}</b><span>${x.bot ? 'Computer' : x.away ? 'Away' : i ? 'Ready' : 'Host'}</span></div>`).join('')}</div>
  ${isHost ? `<div class="acts"><button data-do="addbot" ${m.seats.length > 5 ? 'disabled' : ''}>Add computer</button><button data-do="dropbot" ${m.seats.some(x => x.bot) ? '' : 'disabled'}>Remove one</button></div><button class="go" data-do="startroom" ${m.seats.length < 2 ? 'disabled' : ''}>${m.seats.length < 2 ? 'Waiting for players' : 'Start the draft'}</button>` : ''}<button class="quiet" data-do="quit">Leave</button></div>`);
}
const syncLobby = () => { const m = lobbyMsg(); broadcast(m); if (!game) lobby(m, true); };
async function openRoom(name, saved) {
  stop(); show('wait', '<div class="page"><h2>Opening the room</h2></div>');
  try { await peerLib(); } catch { toast('Couldn’t load the online part. Check your connection.'); return home(); }
  const AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ', code = saved?.room.code || Array.from(crypto.getRandomValues(new Uint8Array(4)), b => AB[b % 24]).join('');
  const peer = new Peer(PRE + code);
  const h = host = {peer, code, seats:saved ? saved.room.seats.map((x, i) => ({...x, away:i > 0 && !x.bot})) : [{name, tok:token}]};
  let up = false, tries = 0;
  peer.on('open', () => { if (host !== h || up) return; up = true; location.hash = code; if (saved) begin(saved); else syncLobby(); });
  peer.on('disconnected', () => setTimeout(() => { if (host === h && !peer.destroyed) peer.reconnect(); }, 1500));
  peer.on('error', e => {
    if (host !== h || up) return;
    host = null; peer.destroy();
    if (e.type === 'unavailable-id' && !saved) return openRoom(name);
    toast(saved ? 'The room is still closing. Wait a minute, then carry on again.' : 'Couldn’t reach the matchmaking service. Try again.'); home();
  });
  peer.on('connection', c => {
    let seat = null;
    c.on('data', m => {
      if (host !== h || !m || typeof m !== 'object') return;
      if (m.t === 'hi' && !seat) {
        if (typeof m.tok !== 'string' || m.tok.length > 64) return c.close();
        seat = h.seats.find((x, i) => i && x.tok === m.tok);
        if (!seat) {
          if (game || h.seats.length > 5) { c.send({t:'no', why:game ? 'That race has already started.' : 'That room is full.'}); return setTimeout(() => c.close(), 500); }
          seat = {name:cleanName(m.name), tok:m.tok}; h.seats.push(seat);
        }
        const old = seat.conn; seat.conn = c; seat.away = false; if (old && old !== c) old.close();
        if (game) c.send({t:'s', s:view, you:h.seats.indexOf(seat)}); else syncLobby();
      }
      if (m.t === 'a' && seat?.conn === c && game) game.answer(h.seats.indexOf(seat), m.n, m.v);
    });
    c.on('close', () => {
      if (host !== h || !seat || seat.conn !== c) return;
      seat.conn = null;
      if (game) { seat.away = true; toast(`${seat.name} dropped out. The computer plays for them until they’re back.`); game.poke(); }
      else { h.seats.splice(h.seats.indexOf(seat), 1); syncLobby(); }
    });
  });
}
async function joinRoom(code, name) {
  stop(); show('wait', '<div class="page"><h2>Finding the room</h2><button class="quiet" data-do="home">Cancel</button></div>');
  try { await peerLib(); } catch { toast('Couldn’t load the online part. Check your connection.'); return home(); }
  const peer = new Peer(), g = guest = {peer, conn:null, seen:false, last:Date.now()};
  const fail = t => { if (guest !== g || g.closed) return; toast(t); form(true, code); guest = null; g.closed = true; peer.destroy(); };
  const dial = () => {
    if (guest !== g || g.closed) return;
    const c = g.conn = peer.connect(PRE + code, {reliable:true});
    c.on('open', () => { g.tries = 0; c.send({t:'hi', name, tok:token}); });
    c.on('data', m => {
      if (guest !== g || !m) return;
      if (m.t === 'no') return fail(String(m.why));
      if (!g.seen) { g.seen = true; location.hash = code; }
      if (m.t === 'lobby') { view = null; lobby(m, false); }
      if (m.t === 's') { mine = pid => pid === m.you || pid === -1; view = m.s; draw(m.ev); }
    });
    c.on('close', () => { if (guest === g && !g.closed && g.conn === c) again(); });
  };
  const again = () => { g.tries = (g.tries || 0) + 1; if (g.tries > 20) return fail('Lost the host. Ask them for a new room.'); toast('Reconnecting to the host'); setTimeout(dial, 2000); };
  send = (n, v) => g.conn?.open && g.conn.send({t:'a', n, v});
  peer.on('open', () => { if (!g.conn) dial(); });
  peer.on('disconnected', () => setTimeout(() => { if (guest === g && !peer.destroyed) peer.reconnect(); }, 1500));
  peer.on('error', e => { if (guest !== g) return; if (g.seen) { if (e.type === 'peer-unavailable') again(); } else fail(e.type === 'peer-unavailable' ? 'No room with that code. Check the letters.' : 'Couldn’t connect. Try again.'); });
  setTimeout(() => { if (!g.seen) fail('Couldn’t get through. Try putting both phones on the same Wi-Fi.'); }, 25000);
}

// ---------- Taps ----------
const ACT = {
  home, setup, close: () => dlg.close(),
  rules: () => open(RULES()),
  quit: () => open(`<h2>Leave this game?</h2><p>${guest ? 'The computer will play for you. You can rejoin with the same code.' : 'You can carry it on later from the home screen, unless it’s finished.'}</p><button class="go" data-do="home">Leave</button>`),
  bot: b => { const s = seats[b.dataset.i]; s.bot = !s.bot; setup(); },
  more: () => { seats.push({name:['Robo Rita', 'Robo Raj', 'Robo Kim', 'Robo Bo', 'Robo Zed', 'Robo Fay'][seats.length], bot:true}); setup(); },
  less: () => { seats.pop(); setup(); },
  startlocal: () => { seats.forEach((s, i) => s.name = s.name.trim() || `Player ${i + 1}`); store.set('seats', seats); begin({seed:newSeed(), players:seats.map(s => ({...s}))}); },
  resume: () => { const v = store.get('save'); if (!v) return home(); v.room ? openRoom('', v) : begin(v); },
  hostform: () => form(false), joinform: () => form(true),
  host: () => { const n = cleanName($('#name').value); store.set('name', n); openRoom(n); },
  join: () => { const c = $('#code').value.trim().toUpperCase(), n = cleanName($('#name').value); if (!/^[A-Z]{4}$/.test(c)) return toast('The code is four letters.'); store.set('name', n); joinRoom(c, n); },
  copy: () => { const u = location.href.split('#')[0] + '#' + host.code; navigator.clipboard.writeText(u).then(() => toast('Invite link copied'), () => toast(u)); },
  addbot: () => { if (host.seats.length < 6) host.seats.push({name:['Robo Rita', 'Robo Raj', 'Robo Kim', 'Robo Bo', 'Robo Zed'][host.seats.filter(x => x.bot).length], bot:true}); syncLobby(); },
  dropbot: () => { const i = host.seats.findLastIndex(x => x.bot); if (i > 0) host.seats.splice(i, 1); syncLobby(); },
  startroom: () => { if (host.seats.length > 1) begin({seed:newSeed(), players:host.seats.map(x => ({name:x.name, bot:!!x.bot}))}); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do],[data-pick],[data-r]'); if (!b || b.disabled) return;
  if (b.dataset.do) return ACT[b.dataset.do](b);
  if (b.dataset.r) { const r = view?.racers.find(x => x.id === b.dataset.r); if (r) open(`${card(r.id)}<p>Racing for ${esc(view.players[r.pid].name)}. ${END - r.pos > 0 ? `${END - r.pos} spaces from home.` : 'Already home.'}</p>`); return; }
  const q = view?.prompt; if (q) send(q.n, +b.dataset.pick, q.pid);
});
document.addEventListener('input', e => { if (e.target.dataset.seat) { seats[e.target.dataset.seat].name = e.target.value; store.set('seats', seats); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('#name,#code')) $('.go').click(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && game) try { navigator.wakeLock?.request('screen').catch(() => {}); } catch {} });

const invite = location.hash.slice(1).toUpperCase(), saved = store.get('save');
home();
if (ONLINE && /^[A-Z]{4}$/.test(invite) && saved?.room?.code !== invite) form(true, invite);
}
