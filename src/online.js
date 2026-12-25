import { maxBatsmenForOvers, scoreboard } from './rules.js';

let socket, view, panel, session, message = '', loading = false, receivedAt = 0;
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
function render() {
  if (!panel) return;
  let body = '';
  if (!view) {
    body = '<h1>Online multiplayer</h1><p>Create a room or enter your friend’s Game ID.</p>' +
      button('Create room', 'create', '', !socket?.connected) +
      '<p><input id="room-code" maxlength="6" placeholder="Game ID" autocomplete="off" style="text-transform:uppercase;padding:12px"></p>' +
      button('Join room', 'join', '', !socket?.connected);
  } else {
    const v = view, s = v.state;
    body = '<p class="eyebrow">GAME ID · ' + v.code + '</p>' +
      '<p>You are ' + (v.host ? 'Player 1 · Host' : 'Player 2') + '</p>';
    if (v.stage === 'LOBBY') {
      body += '<h1>Room lobby</h1><p>' + (v.connected.length < 2 ? 'Waiting for your friend…' : 'Two players joined.') + '</p>' +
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
      body += '<h1>Finger toss</h1>' + (v.host ? button('Heads · Odd','call','heads') + button('Tails · Even','call','tails') : '<p>Host is calling the toss.</p>');
    } else if (v.stage === 'TOSS_PICK') {
      body += '<h1>Pick toss number</h1>' + (v.submitted ? '<p>Pick submitted. Waiting…</p>' : choices('tossPick'));
    } else if (v.stage === 'CHOOSE_BAT_BOWL') {
      body += '<h1>' + (s.toss.winner === v.you ? 'You won the toss' : 'Opponent won the toss') + '</h1>' +
        (s.toss.winner === v.you ? button('Bat first','order','bat') + button('Bowl first','order','bowl') : '<p>Waiting for choice…</p>');
    } else if (s?.innings?.length) {
      const inn = s.innings[s.current], score = scoreboard(s);
      body += '<h2>' + inn.runs + '/' + inn.wickets + ' · ' + score.overs + ' overs</h2>' +
        '<p>' + (inn.batter === v.you ? 'You are batting' : 'You are bowling') +
        (score.target === null ? '' : ' · Target ' + score.target) + '</p>';
      if (['INNINGS_INTRO','INNINGS_BREAK'].includes(v.stage)) body += button('Start innings','begin');
      if (v.stage === 'PICK') body += v.submitted ? '<p>Pick submitted. Waiting…</p>' : choices('pick');
      if (v.stage === 'REVEAL') body += '<h2>' + (s.lastBall.out ? 'Wicket!' : '+' + s.lastBall.runs + ' runs') +
        '</h2><p>Bat ' + s.lastBall.batPick + ' · Bowl ' + s.lastBall.bowlPick + '</p>';
      if (v.stage === 'RESULT') body += '<h1>' + (s.winner === v.you ? 'You win!' : s.winner === 'tie' ? 'Tie' : 'Opponent wins') + '</h1>';
    }
    if (v.deadline) body += '<p class="timer" id="online-clock"></p>';
    body += '<p>' + (v.connected.includes(false) ? 'Opponent disconnected. Waiting for reconnection.' : '') + '</p>' + button('Leave room','leave');
  }
  panel.innerHTML = '<div class="shell"><main><section class="panel">' + body +
    (message ? '<p role="status" id="online-message"></p>' : '') + '<p>' + button('Back to game','back') + '</p></section></main></div>';
  const status = panel.querySelector('#online-message'); if (status) status.textContent = message;
  const input = panel.querySelector('#room-code');
  if (input) input.value = new URL(location.href).searchParams.get('room')?.slice(0,6) || '';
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
  if (a === 'create') return act('create');
  if (a === 'join') return act('join', { code: panel.querySelector('#room-code').value });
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
setInterval(() => {
  const clock = panel?.querySelector('#online-clock');
  if (clock && view?.deadline) clock.textContent = Math.max(0, Math.ceil((view.deadline - view.serverNow - (Date.now() - receivedAt)) / 1000)) + 's';
}, 100);
if (session || new URL(location.href).searchParams.has('room')) openOnline();
