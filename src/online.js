import { maxBatsmenForOvers, scoreboard, revealPicks } from './rules.js';

let socket, view, panel, session, message = '', loading = false, receivedAt = 0;
let draftName = '', draftCode = '';
try { session = JSON.parse(sessionStorage.getItem('crease-room') || 'null'); } catch {}
function saveSession(value) {
  session = value;
  try { value ? sessionStorage.setItem('crease-room', JSON.stringify(value)) : sessionStorage.removeItem('crease-room'); } catch {}
}
function request(event, data = {}) {
  return new Promise((resolve, reject) => {
    if (!socket?.connected) { reject(Error('Connecting to server…')); return; }
    socket.timeout(6000).emit('room:' + event, data, (err, result) => {
      if (err || !result?.ok) reject(Error(result?.error || 'Connection timed out.'));
      else resolve(result);
    });
  });
}
async function act(event, data) {
  try {
    message = '';
    const result = await request(event, data);
    if (['create','join','resume'].includes(event)) saveSession({ code: result.code, token: result.token });
    if (event === 'leave') { saveSession(null); view = null; }
  } catch (e) {
    if (event === 'resume' && socket?.connected) { saveSession(null); view = null; }
    message = e.message;
  }
  render();
}
async function connect() {
  if (socket || loading) return;
  loading = true;
  try {
    if (!window.io) await new Promise((resolve, reject) => {
      const script = document.createElement('script'); script.src = '/socket.io/socket.io.js';
      script.onload = resolve; script.onerror = () => reject(Error('Could not load multiplayer.'));
      document.head.append(script);
    });
    socket = window.io();
    socket.on('connect', async () => { if (session) await act('resume', session); else render(); });
    socket.on('disconnect', () => { message = 'Disconnected. Reconnecting…'; render(); });
    socket.on('connect_error', () => { message = 'Cannot reach server. Retrying…'; render(); });
    socket.on('room:update', data => { view = data; receivedAt = Date.now(); message = ''; render(); });
    socket.on('room:closed', reason => { view = null; saveSession(null); message = reason; render(); });
  } catch (e) { message = e.message; }
  finally { loading = false; render(); }
}
const button = (label, action, value = '', disabled = false) =>
  '<button class="primary" data-online="' + action + '" data-value="' + value + '" ' + (disabled ? 'disabled' : '') + '>' + label + '</button>';
const choices = (action) => '<div class="pick-grid">' + [1,2,3,4,5,6].map(n =>
  '<button data-online="' + action + '" data-value="' + n + '"><img class="hand" src="/assets/hand-' + n + '.webp" alt=""><b>' + n + '</b></button>').join('') + '</div>';
const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);
const ids = ['you', 'bot']; // Stable host and guest positions on both screens.
function teamScore(state, id) {
  const inning = state?.innings?.filter(i => i.batter === id).at(-1);
  return inning ? inning.runs + '/' + inning.wickets + ' · ' + Math.floor(inning.balls / 6) + '.' + inning.balls % 6 + ' ov' : '0/0 · 0.0 ov';
}
function arena(v) {
  const s = v.state;
  const toss = v.stage === 'CHOOSE_BAT_BOWL' && s.toss?.total !== undefined;
  const revealed = v.stage === 'REVEAL' && s.phase === 'REVEAL';
  const finalBall = v.stage === 'RESULT' && s.lastBall;
  const batting = s.innings[s.current]?.batter;
  const picks = toss ? { you: s.toss.you, bot: s.toss.bot } : revealed ? revealPicks(s) :
    finalBall ? { [batting]: s.lastBall.batPick, [batting === 'you' ? 'bot' : 'you']: s.lastBall.bowlPick } : null;
  const shaking = ['TOSS_LOCKED','LOCKED'].includes(v.stage);
  const hand = (id, side) => {
    const file = picks ? 'hand-' + picks[id] : side === 'left' ? 'left-closed' : 'right-closed';
    return '<img class="hand ' + side + '-hand' + (picks ? '' : ' closed-hand') +
      '" src="/assets/' + file + '.webp" alt="">' +
      '<span class="finger-count">' + (picks ? picks[id] + ' fingers' : 'Hidden') + '</span>';
  };
  const result = toss ? s.toss.you + ' + ' + s.toss.bot + ' = ' + s.toss.total + ' · ' + s.toss.face.toUpperCase() :
    (revealed || finalBall) ? (s.lastBall.out ? 'WICKET!' : '+' + s.lastBall.runs + ' RUNS') :
    shaking ? 'Revealing…' : v.submitted ? 'Input locked · Waiting' : 'Choose your number';
  return '<div class="arena online-arena"><div class="online-teams">' + ids.map((id, i) =>
    '<div><strong>' + escape(v.teams[i]) + '</strong><small>' +
    (s.innings[s.current]?.batter === id ? 'BAT' : s.innings.length ? 'BOWL' : 'TOSS') +
    '</small><b>' + teamScore(s, id) + '</b></div>').join('') + '</div>' +
    '<div class="hands-stage ' + (shaking ? 'shake' : '') + '">' +
    '<div>' + hand('you','left') + '</div><b>' + (toss ? '+' : 'VS') + '</b><div>' + hand('bot','right') + '</div></div>' +
    '<div class="callout ' + (revealed && s.lastBall.out ? 'out' : '') + '">' + result + '</div></div>';
}
function render() {
  if (!panel) return;
  let body = '';
  if (!view) {
    body = '<h1>Online multiplayer</h1><p>Enter your player name to create or join a room.</p>' +
      '<p><label>Player name <input id="player-name" maxlength="20" autocomplete="nickname" required></label></p>' +
      button('Create room', 'create', '', !socket?.connected) +
      '<p><input id="room-code" maxlength="6" placeholder="Game ID" autocomplete="off" style="text-transform:uppercase;padding:12px"></p>' +
      button('Join room', 'join', '', !socket?.connected);
  } else {
    const v = view, s = v.state;
    body = '<p class="eyebrow">GAME ID · ' + v.code + '</p>' +
      '<p>You are ' + escape(v.teams[v.host ? 0 : 1]) + (v.host ? ' · Host' : '') + '</p>';
    if (v.stage === 'LOBBY') {
      body += '<h1>Room lobby</h1><p>' + (v.connected.length < 2 ? 'Waiting for your friend…' : 'Two players joined.') + '</p>' +
        '<div class="online-teams">' + v.teams.map((team, i) => '<div><strong>' + escape(team) +
          '</strong><small>' + (i === 0 ? 'HOST' : 'GUEST') + ' · ' + (v.ready[i] ? 'READY' : 'NOT READY') + '</small></div>').join('') + '</div>' +
        button('Copy invite link', 'copy');
      if (v.host) {
        body += '<p>Overs <select id="online-overs">' + [1,2,3,5,10,20].map(n =>
          '<option ' + (n === v.config.overs ? 'selected' : '') + '>' + n + '</option>').join('') +
          '</select> · Wickets <select id="online-wickets">' + Array.from({length:maxBatsmenForOvers(v.config.overs)}, (_,i) =>
            '<option ' + (i+1 === v.config.wickets ? 'selected' : '') + '>' + (i+1) + '</option>').join('') +
          '</select></p>' + button('Apply format', 'configure');
      } else body += '<p>' + v.config.overs + ' overs · ' + v.config.wickets + ' wickets</p>';
      body += button(v.ready[v.host ? 0 : 1] ? 'Ready ✓' : 'Ready', 'ready', '', v.connected.length < 2 || !v.connected.every(Boolean) || v.ready[v.host ? 0 : 1]);
    } else if (v.stage === 'TOSS_CALL') {
      body += '<h1>Finger toss</h1><p>' + escape(v.teams[0]) + ' calls the toss.</p>' + (v.host ? button('Heads · Odd','call','heads') + button('Tails · Even','call','tails') : '<p>Waiting for the call.</p>');
    } else if (v.stage === 'TOSS_PICK') {
      body += '<h1>Pick toss number</h1>' + arena(v) + (v.submitted ? '<p>Pick submitted. Waiting…</p>' : choices('tossPick'));
    } else if (v.stage === 'TOSS_LOCKED') {
      body += '<h1>Finger toss</h1>' + arena(v);
    } else if (v.stage === 'CHOOSE_BAT_BOWL') {
      body += arena(v) + '<h1>' + escape(v.teams[ids.indexOf(s.toss.winner)]) + ' won the toss</h1>' +
        (s.toss.winner === v.you ? button('Bat first','order','bat') + button('Bowl first','order','bowl') : '<p>Waiting for choice…</p>');
    } else if (s?.innings?.length) {
      const inn = s.innings[s.current], score = scoreboard(s);
      body += '<h2>' + inn.runs + '/' + inn.wickets + ' · ' + score.overs + ' overs</h2>' +
        '<p>' + escape(v.teams[ids.indexOf(inn.batter)]) + ' batting' +
        (score.target === null ? '' : ' · Target ' + score.target) + '</p>';
      body += arena(v);
      if (['INNINGS_INTRO','INNINGS_BREAK'].includes(v.stage)) body += button('Start innings','begin');
      if (v.stage === 'PICK') body += v.submitted ? '<p>Pick submitted. Waiting…</p>' : choices('pick');
      if (v.stage === 'RESULT') body += '<h1>' + (s.winner === 'tie' ? 'Tie' : escape(v.teams[ids.indexOf(s.winner)]) + ' wins!') + '</h1>';
    }
    if (v.deadline) body += '<p class="timer" id="online-clock"></p>';
    body += '<p>' + (v.connected.includes(false) ? 'Opponent disconnected. Waiting for reconnection.' : '') + '</p>' + button('Leave room','leave');
  }
  panel.innerHTML = '<div class="shell"><main><section class="panel">' + body +
    (message ? '<p role="status" id="online-message"></p>' : '') + '<p>' + button('Back to game','back') + '</p></section></main></div>';
  const status = panel.querySelector('#online-message'); if (status) status.textContent = message;
  const input = panel.querySelector('#room-code');
  if (input) input.value = draftCode || new URL(location.href).searchParams.get('room')?.slice(0,6) || '';
  const name = panel.querySelector('#player-name'); if (name) name.value = draftName;
}
function openOnline() {
  if (panel) return;
  document.querySelector('#app').hidden = true;
  panel = document.createElement('div'); document.body.append(panel); render(); connect();
}
document.addEventListener('click', async e => {
  const open = e.target.closest('[data-action="online"]');
  if (open && !panel) {
    openOnline(); return;
  }
  const b = e.target.closest('[data-online]'); if (!b || !panel?.contains(b)) return;
  const a = b.dataset.online, value = b.dataset.value;
  if (a === 'back' || a === 'leave') {
    if (view && !confirm('Leave this room?')) return;
    if (view) await act('leave');
    if (a === 'back') { panel.remove(); panel = null; document.querySelector('#app').hidden = false; socket?.disconnect(); socket = null; }
    return;
  }
  if (a === 'copy') {
    const url = new URL(location.href); url.search = '?room=' + view.code;
    try { await navigator.clipboard.writeText(url.href); message = 'Invite link copied.'; }
    catch { message = 'Share Game ID: ' + view.code; } render(); return;
  }
  if (a === 'create' || a === 'join') {
    draftName = panel.querySelector('#player-name').value.trim();
    draftCode = panel.querySelector('#room-code').value;
    if (!draftName) { message = 'Enter your player name.'; render(); return; }
    return act(a, { name: draftName, code: draftCode });
  }
  let data = { type: a };
  if (a === 'configure') data = { type: a, overs: Number(panel.querySelector('#online-overs').value),
    wickets: Number(panel.querySelector('#online-wickets').value) };
  if (a === 'call') data.call = value;
  if (a === 'order') data.choice = value;
  if (a === 'pick' || a === 'tossPick') data.pick = Number(value);
  return act('action', data);
});
document.addEventListener('change', e => {
  if (e.target.id !== 'online-overs' || !panel) return;
  const select = panel.querySelector('#online-wickets');
  const previous = Number(select.value);
  select.innerHTML = Array.from({length:maxBatsmenForOvers(Number(e.target.value))}, (_,i) =>
    '<option>' + (i+1) + '</option>').join('');
  select.value = String(Math.min(previous, select.options.length));
});
document.addEventListener('input', e => {
  if (e.target.id === 'player-name') draftName = e.target.value;
  if (e.target.id === 'room-code') draftCode = e.target.value;
});
setInterval(() => {
  const clock = panel?.querySelector('#online-clock');
  if (clock && view?.deadline) clock.textContent = Math.max(0, Math.ceil((view.deadline - view.serverNow - (Date.now() - receivedAt)) / 1000)) + 's';
}, 100);
if (session || new URL(location.href).searchParams.has('room')) openOnline();
