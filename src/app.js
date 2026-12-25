import * as R from './rules.js';
const app = document.querySelector('#app');
const rand = () => Math.floor(Math.random() * 6) + 1;
const read = () => { try { return JSON.parse(localStorage.getItem('crease-clash') || '{}'); } catch { return {}; } };
let saved = { played: 0, wins: 0, coins: 2000, ...read() };
const escapeName = value => String(value).replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);
let soloName = saved.playerName || 'Player';
const teamYou = () => 'Team ' + escapeName(soloName);
const teamBot = 'Team Bot';
const nameField = () => '<p><label>Player name <input id="solo-name" maxlength="20" value="' +
  escapeName(soloName) + '"></label></p>';
const OVER_OPTIONS = [1, 2, 3, 5, 10, 20];
let selectedOvers = OVER_OPTIONS.includes(saved.overs) ? saved.overs : 1;
let selectedBatsmen = Number.isInteger(saved.batsmen) && saved.batsmen >= 1
  ? Math.min(saved.batsmen, R.maxBatsmenForOvers(selectedOvers)) : 1;
const save = () => { try { localStorage.setItem('crease-clash', JSON.stringify(saved)); } catch {} };
let match = null, page = 'Home', timer = null, deadline = 0, shaking = false, recorded = false;
let tossCall = null, tossBot = null, tossAnimating = false;
let platformRecord = null, wicketOffer = false, rewardAvailable = false, rewardBusy = false;
if (typeof window !== 'undefined') globalThis.ClassroomPlatform?.available().then(v => { rewardAvailable = v; });
const icons = {
  Home: '<path d="M3 10 12 3l9 7v10h-6v-6H9v6H3z"/>',
  Match: '<path d="m5 3 15 15-3 3L2 6zM19 3 4 18l3 3L22 6z"/>',
  Stats: '<path d="M4 20V11h4v9zM10 20V5h4v15zM16 20V8h4v12z"/>',
  Rules: '<path d="M3 5h7l2 2 2-2h7v14h-7l-2 2-2-2H3zM12 7v14"/>',
  Settings: '<path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1"/><circle cx="12" cy="12" r="5"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">' + icons[name] + '</svg>';
const logo = '<svg viewBox="0 0 42 42" aria-hidden="true"><path d="M21 2 39 12v18L21 40 3 30V12z" fill="#ffb852"/><path d="m12 26 12-16 5 4-12 16z" fill="#162638"/><path d="m10 27 7 5 3-4-7-5z" fill="#162638"/></svg>';
const hand = (n, cls = '') => {
  const file = n === 'w' && cls === 'left-hand' ? 'left-closed' :
    n === 'w' && cls === 'right-hand' ? 'right-closed' : 'hand-' + n;
  return '<img class="hand ' + cls + (n === 'w' ? ' closed-hand' : '') + '" src="./assets/' + file + '.webp" alt="">';
};
const btn = (label, action, value = '', cls = 'primary') => '<button class="' + cls + '" data-action="' + action + '" data-value="' + value + '">' + label + '</button>';
function clear() { if (timer !== null) { clearTimeout(timer); clearInterval(timer); timer = null; } }
function later(fn, ms) { clear(); timer = setTimeout(fn, ms); }
function header() {
  return '<header><div class="brand">' + logo + '<div>CREASE <b>CLASH</b><small>HAND CRICKET</small></div></div><div class="profile"><span class="avatar">P</span><span class="profile-name">Player <small>Local profile</small></span><span class="coin"><i>★</i> ' + saved.coins + '</span></div></header>';
}
function nav() {
  return '<nav aria-label="Main navigation">' + Object.keys(icons).map(n => '<button data-action="nav" data-value="' + n + '" class="' + (page === n ? 'active' : '') + '">' + icon(n) + '<span>' + n + '</span></button>').join('') + '</nav>';
}
function overSelector() {
  return '<div class="over-selector" role="group" aria-label="Select match overs">' +
    OVER_OPTIONS.map(n => '<button data-action="overs" data-value="' + n + '" aria-pressed="' + (selectedOvers === n) +
      '" class="' + (selectedOvers === n ? 'chosen' : '') + '"><b>' + n + '</b><span>' + (n === 1 ? 'over' : 'overs') + '</span></button>').join('') + '</div>';
}
function batsmanSelector() {
  const max = R.maxBatsmenForOvers(selectedOvers);
  return '<div class="batsman-picker"><div class="batsman-heading"><strong>Batsmen per team</strong><span>Max ' + max + '</span></div>' +
    '<div class="batsman-options" role="group" aria-label="Select batsmen">' +
    Array.from({ length: max }, (_, i) => i + 1).map(n => '<button data-action="batsmen" data-value="' + n +
      '" aria-pressed="' + (selectedBatsmen === n) + '" class="' + (selectedBatsmen === n ? 'chosen' : '') + '">' + n + '</button>').join('') +
    '</div><p class="format-note">Each dismissal counts as one wicket. Innings ends when all selected batsmen are out.</p></div>';
}
function formatNote() {
  return selectedOvers * 6 + ' balls per innings · ' + selectedBatsmen + (selectedBatsmen === 1 ? ' wicket' : ' wickets') + ' · Picks 1–6';
}
function home() {
  return '<section class="hero"><div class="hero-copy"><span class="eyebrow"><i></i> CRICKET ARCADE</span><h1>Own the<br><em>crease.</em></h1><p>Pick your number. Read your opponent. Win the over.</p>' + btn('▶ &nbsp; Play vs Bot', 'start') + ' ' + btn('Online Multiplayer', 'online', '', 'secondary') + '</div><div class="hero-badge">CC <small>STADIUM 01</small></div></section>' + nameField() +
  '<div class="section-head"><div><span class="eyebrow">MATCH FORMAT</span><h2>Choose overs</h2></div><span class="tag">● &nbsp; Ready to play</span></div>' +
  overSelector() + batsmanSelector() + '<p class="format-note">' + formatNote() + '</p>';
}
function infoPage() {
  if (page === 'Stats') return '<section class="panel"><span class="eyebrow">LOCAL PROFILE</span><h1>Match stats</h1><div class="facts"><div><strong>' + saved.played + '</strong><span>Played</span></div><div><strong>' + saved.wins + '</strong><span>Wins</span></div><div><strong>' + (saved.played ? Math.round(saved.wins * 100 / saved.played) : 0) + '%</strong><span>Win rate</span></div></div></section>';
  if (page === 'Rules') return '<section class="panel"><span class="eyebrow">GAME GUIDE</span><h1>How to play</h1><ol><li>Call the toss. The winner chooses to bat or bowl.</li><li>Both players pick a number from 1 to 6 each ball.</li><li>Different numbers give the batter their chosen runs. Matching numbers mean a wicket.</li><li>Choose up to 2 batsmen for 1–3 overs, 3 for 5 overs, or 5 for 10–20 overs. Each dismissal uses one batsman.</li><li>Innings ends when overs or wickets run out. Chase the first score plus one to win.</li><li>Equal scores go to a six-ball super over.</li></ol>' + btn('Play vs Bot', 'start') + '</section>';
  if (page === 'Settings') return '<section class="panel"><span class="eyebrow">PREFERENCES</span><h1>Settings</h1><p>Matches and stats are saved on this device.</p><p>Game format: 6 balls · 1 wicket</p></section>';
  return '<section class="panel"><span class="eyebrow">MATCH MODES</span><h1>Match lobby</h1><p>Choose overs and batsmen for your match.</p>' + nameField() + overSelector() + batsmanSelector() + '<p class="format-note">' + formatNote() + '</p>' + btn('Play vs Bot', 'start') + ' ' + btn('Online Multiplayer', 'online', '', 'secondary') + '</section>';
}
function scoreboard() {
  const inn = match.innings[match.current], s = R.scoreboard(match);
  if (!inn || !s) return '';
  const cfg = R.limits(match);
  const overIndex = Math.min(Math.floor((cfg.balls - 1) / 6),
    Math.floor(Math.max(0, inn.balls - (match.phase === 'REVEAL' && inn.balls % 6 === 0 ? 1 : 0)) / 6));
  const overHistory = inn.history.slice(overIndex * 6, overIndex * 6 + 6);
  return '<section class="scoreboard"><div class="score-main"><div><span class="eyebrow">' + (match.round ? 'SUPER OVER ' + match.round : 'INNINGS ' + (match.current % 2 + 1)) + ' · ' + (inn.batter === 'you' ? teamYou() : teamBot) + ' BATTING</span><div class="score">' + inn.runs + '<i>/</i>' + inn.wickets + '</div></div><div class="metrics"><span>OVER <b>' + s.overs + '</b></span><span>CRR <b>' + s.crr.toFixed(2) + '</b></span>' + (s.target !== null ? '<span>RRR <b>' + (Number.isFinite(s.rrr) ? s.rrr.toFixed(2) : '—') + '</b></span>' : '') + '</div></div>' +
  (s.target !== null ? '<p class="chase">Target ' + s.target + ' · ' + s.needed + ' needed from ' + s.ballsLeft + ' balls</p>' : '') +
  '<p class="wickets-left">' + Math.max(0, cfg.wickets - inn.wickets) + ' of ' + cfg.wickets + ' wickets remaining</p>' +
  '<div class="balls">' + Array.from({ length: Math.min(6, cfg.balls - overIndex * 6) }, (_, i) => '<span class="' + (overHistory[i] === 'W' ? 'wicket' : overHistory[i] ? 'filled' : '') + '">' + (overHistory[i] ?? '·') + '</span>').join('') + '</div></section>';
}
function tossStage(picks = null, animate = false) {
  return '<div class="arena toss-stage"><div class="arena-top"><span class="eyebrow">' + teamYou() + '</span><span class="timer">FINGER TOSS</span><span class="eyebrow">' + teamBot + '</span></div>' +
    '<div class="hands-stage ' + (animate ? 'shake' : '') + '">' +
    hand(picks ? picks.you : 'w', 'left-hand') + '<b>+</b>' +
    hand(picks ? picks.bot : 'w', 'right-hand') + '</div>' +
    '<div class="callout">' + (picks ? picks.you + ' + ' + picks.bot + ' = ' + picks.total + ' · ' + picks.face.toUpperCase() : animate ? 'Shaking…' : 'Pick 1–6') + '</div></div>';
}
function matchView() {
  const p = match.phase;
  let content = '';
  if (p === 'TOSS_CALL') {
    if (!tossCall) content = '<div class="center"><span class="eyebrow">THE FINGER TOSS</span><h1>Heads or Tails?</h1><p>Call the total before both fingers are revealed. Odd is Heads, even is Tails.</p><div class="actions">' + btn('Heads · Odd', 'toss', 'heads') + btn('Tails · Even', 'toss', 'tails', 'secondary') + '</div></div>';
    else content = '<div class="center"><span class="eyebrow">CALLED ' + tossCall.toUpperCase() + '</span><h1>Pick your toss number</h1><p>The bot has picked its number.</p></div>' + tossStage(null, tossAnimating) +
      '<div class="pick-grid">' + Array.from({ length: 6 }, (_, i) => '<button data-action="tosspick" data-value="' + (i + 1) + '" ' + (tossAnimating ? 'disabled' : '') + '>' + hand(i + 1) + '<b>' + (i + 1) + '</b></button>').join('') + '</div>';
  }
  if (p === 'CHOOSE_BAT_BOWL') {
    const won = match.toss.winner === 'you';
    content = (match.toss.total !== undefined ? tossStage(match.toss) : '') + '<div class="center"><span class="eyebrow">TOSS · ' + match.toss.face.toUpperCase() + '</span><h1>' + ((won ? teamYou() : teamBot) + ' won the toss') + '</h1><p>' + (won ? 'Choose your opening role.' : 'The bot will choose its opening role.') + '</p><div class="actions">' + (won ? btn('Bat first', 'order', 'bat') + btn('Bowl first', 'order', 'bowl', 'secondary') : btn('Continue', 'botorder')) + '</div></div>';
  }
  if (p === 'INNINGS_INTRO' || p === 'INNINGS_BREAK') {
    const inn = match.innings[match.current];
    content = scoreboard() + '<div class="center"><span class="eyebrow">' + (p === 'INNINGS_BREAK' ? 'INNINGS BREAK' : 'MATCH INTRO') + '</span><h1>' + ((inn.batter === 'you' ? teamYou() : teamBot) + ' bats') + '</h1><p>' + (match.target ? 'Target: ' + match.target + ' runs.' : 'Your opponent is ready at the crease.') + '</p>' + btn('Start innings', 'begin') + '</div>';
  }
  if (p === 'PICK' || p === 'REVEAL') {
    const inn = match.innings[match.current];
    const shown = p === 'REVEAL' && !shaking;
    const picks = shown ? R.revealPicks(match) : null;
    const pickingShake = shaking && Object.hasOwn(match.pending, 'you');
    const result = shown ? (match.lastBall.saved ? 'WICKET SAVED!' : match.lastBall.out ? 'WICKET!' : match.lastBall.runs === 6 ? 'SIX!' : '+' + match.lastBall.runs + ' RUN' + (match.lastBall.runs === 1 ? '' : 'S')) : '';
    content = scoreboard() + '<div class="arena"><div class="arena-top"><span class="eyebrow">' + teamYou() + ' · ' + (inn.batter === 'you' ? 'BAT' : 'BOWL') + '</span><span class="timer" id="timer">' + (p === 'PICK' && !shaking ? '8s' : 'VS') + '</span><span class="eyebrow">' + teamBot + ' · ' + (inn.bowler === 'bot' ? 'BOWL' : 'BAT') + '</span></div><div class="hands-stage ' + (pickingShake ? 'shake' : '') + '">' + hand(shown ? picks.you : 'w', 'left-hand') + '<b>VS</b>' + hand(shown ? picks.bot : 'w', 'right-hand') + '</div><div class="callout ' + (shown && match.lastBall.out ? 'out' : '') + '">' + (shown ? result : pickingShake ? 'Shaking…' : shaking ? 'Next ball…' : 'Choose your number') + '</div></div>' +
    '<div class="pick-grid">' + Array.from({ length: 6 }, (_, i) => '<button class="' + (pickingShake && match.pending.you === i + 1 ? 'selected' : '') + '" data-action="pick" data-value="' + (i + 1) + '" ' + (p !== 'PICK' || shaking ? 'disabled' : '') + '>' + hand(i + 1) + '<b>' + (i + 1) + '</b></button>').join('') + '</div>';
  }
  if (wicketOffer && p === 'REVEAL') content += '<div class="actions">' +
    '<button class="primary" data-action="savewicket" ' + (rewardBusy ? 'disabled' : '') + '>Watch ad · Save wicket</button>' +
    btn('Continue', 'skipwicket', '', 'secondary') + '</div>';
  if (p === 'RESULT') {
    if (!recorded) {
      saved.played++; if (match.winner === 'you') saved.wins++; save(); recorded = true;
      const runs = match.innings.filter(i => i.batter === 'you').reduce((a,i) => a+i.runs,0);
      if (platformRecord) globalThis.ClassroomPlatform.end(platformRecord, runs, match.winner);
      platformRecord = null;
    }
    content = '<div class="center result"><div class="trophy">♛</div><span class="eyebrow">MATCH ENDED</span><h1>' + (match.winner === 'tie' ? 'Match tied' : (match.winner === 'you' ? teamYou() : teamBot) + ' wins!') + '</h1><p>' + (match.round ? 'Decided in super over ' + match.round : 'Full time at the crease') + '</p><div class="actions">' + btn('Rematch', 'start') + btn('Home', 'home', '', 'secondary') + '</div></div>';
  }
  return '<div class="match-bar"><span class="tag">● &nbsp; VS BOT</span>' + btn('Exit match', 'exit', '', 'quiet') + '</div>' + content;
}
function render() {
  app.innerHTML = '<div class="shell">' + header() + '<main>' + (match ? matchView() : page === 'Home' ? home() : infoPage()) + '</main>' + (match ? '' : nav()) + '</div>';
}
function startClock() {
  clear(); shaking = false; deadline = Date.now() + 8000;
  match = R.submitPick(match, 'bot', rand());
  render();
  timer = setInterval(() => {
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const el = document.querySelector('#timer'); if (el) el.textContent = seconds + 's';
    if (!seconds) pick(rand());
  }, 100);
}
function pick(n) {
  if (!match || match.phase !== 'PICK' || shaking) return;
  clear(); match = R.submitPick(match, 'you', n); shaking = true; render();
  later(() => {
    match = R.revealBall(match); shaking = false; render();
    later(() => {
      if (rewardAvailable && match.lastBall.out && match.innings[match.current].batter === 'you') {
        wicketOffer = true; render();
      } else finishBall();
    }, 2000);
  }, 700);
}
function finishBall() {
  wicketOffer = false; match = R.advanceReveal(match); render();
  if (match.phase === 'PICK') { shaking = true; render(); later(startClock, 1000); }
}
function start() { clear(); wicketOffer = false; rewardBusy = false;
  const input = document.querySelector('#solo-name');
  if (typeof input?.value === 'string') {
    soloName = input.value.trim().slice(0, 20) || 'Player'; saved.playerName = soloName; save();
  }
  platformRecord = globalThis.ClassroomPlatform?.start() || null; match = R.createMatch({ balls: selectedOvers * 6, wickets: selectedBatsmen }); shaking = false; recorded = false; tossCall = null; tossBot = null; tossAnimating = false; render(); }
function homeNow() { clear(); wicketOffer = false; if (platformRecord) globalThis.ClassroomPlatform?.end(platformRecord, 0, 'abandoned'); platformRecord = null; match = null; shaking = false; tossAnimating = false; page = 'Home'; render(); }
app.addEventListener('click', e => {
  const b = e.target.closest('button[data-action]'); if (!b || b.disabled) return;
  const nameInput = document.querySelector('#solo-name');
  if (typeof nameInput?.value === 'string') {
    soloName = nameInput.value.trim().slice(0, 20) || 'Player';
    saved.playerName = soloName; save();
  }
  const a = b.dataset.action, v = b.dataset.value;
  if (a === 'nav') { page = v; render(); }
  else if (a === 'overs' && !match && OVER_OPTIONS.includes(Number(v))) {
    selectedOvers = Number(v); selectedBatsmen = Math.min(selectedBatsmen, R.maxBatsmenForOvers(selectedOvers));
    saved.overs = selectedOvers; saved.batsmen = selectedBatsmen; save(); render();
  }
  else if (a === 'batsmen' && !match && Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= R.maxBatsmenForOvers(selectedOvers)) {
    selectedBatsmen = Number(v); saved.batsmen = selectedBatsmen; save(); render();
  }
  else if (a === 'start') start();
  else if (a === 'home') homeNow();
  else if (a === 'exit') { if (match.phase === 'RESULT' || confirm('Leave this match?')) homeNow(); }
  else if (a === 'toss' && !tossCall) { tossCall = v; tossBot = rand(); render(); }
  else if (a === 'tosspick' && tossCall && !tossAnimating && match.phase === 'TOSS_CALL') {
    const you = Number(v);
    tossAnimating = true; render();
    later(() => { match = R.tossFromFingers(match, tossCall, you, tossBot); tossAnimating = false; render(); }, 700);
  }
  else if (a === 'order' || a === 'botorder') { match = R.chooseOrder(match, match.toss.winner, a === 'order' ? v : Math.random() < .5 ? 'bat' : 'bowl'); render(); }
  else if (a === 'begin') { match = R.beginPick(match); startClock(); }
  else if (a === 'skipwicket' && wicketOffer && !rewardBusy) finishBall();
  else if (a === 'savewicket' && wicketOffer && !rewardBusy) {
    rewardBusy = true; render();
    const current = match;
    globalThis.ClassroomPlatform.reward().then(async receipt => {
      if (receipt && await globalThis.ClassroomPlatform.consume(receipt) && match === current && wicketOffer) {
        match = R.saveWicket(match); wicketOffer = false; render(); later(finishBall, 1000);
      }
    }).finally(() => { rewardBusy = false; render(); });
  }
  else if (a === 'pick') pick(Number(v));
});
render();
