import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as client } from 'socket.io-client';
import { RoomManager } from '../server/rooms.js';

test('two remote seats play a synchronized match and can resume', async t => {
  const http = createServer();
  const io = new Server(http);
  const rooms = new RoomManager(io, { pickMs: 2000, revealMs: 100, shakeMs: 30, graceMs: 1000 });
  io.on('connection', s => rooms.attach(s));
  await new Promise(r => http.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + http.address().port;
  const sockets = [];
  async function connect() {
    const s = client(url, { forceNew: true, reconnection: false });
    sockets.push(s);
    s.on('room:update', v => { s.view = v; });
    await new Promise((resolve, reject) => { s.once('connect', resolve); s.once('connect_error', reject); });
    return s;
  }
  const send = (s, event, data = {}) => s.timeout(2000).emitWithAck('room:' + event, data);
  async function waitFor(fn) {
    for (let i = 0; i < 150; i++) { if (fn()) return; await new Promise(r => setTimeout(r, 10)); }
    throw Error('Timed out waiting for state');
  }
  t.after(() => { sockets.forEach(s => s.disconnect()); rooms.close(); io.close(); });
  const a = await connect(); let b = await connect();
  const created = await send(a, 'create', { name: 'Rahim' });
  assert.equal(created.ok, true);
  const joined = await send(b, 'join', { code: created.code, name: 'Karim' });
  assert.equal(joined.ok, true);
  b.disconnect(); b = await connect();
  assert.equal((await send(b, 'resume', { code: joined.code, token: joined.token })).ok, true);
  const action = (s, type, extra = {}) => send(s, 'action', { type, ...extra });
  await action(a, 'ready'); await action(b, 'ready');
  await action(a, 'call', { call: 'heads' });
  await action(a, 'tossPick', { pick: 1 });
  await waitFor(() => b.view?.stage === 'TOSS_PICK');
  assert.deepEqual(b.view.state.pending, {});
  assert.deepEqual(b.view.teams, ['Team Rahim', 'Team Karim']);
  assert.equal(b.view.state.toss, null);
  await action(b, 'tossPick', { pick: 2 });
  await waitFor(() => a.view?.stage === 'CHOOSE_BAT_BOWL');
  const winner = a.view.state.toss.winner === 'you' ? a : b;
  await action(winner, 'order', { choice: 'bat' });
  await action(a, 'begin');
  await action(a, 'pick', { pick: 4 });
  await waitFor(() => a.view?.submitted);
  assert.deepEqual(a.view.state.pending, {});
  assert.deepEqual(b.view.state.pending, {});
  assert.equal(b.view.state.lastBall, null);
  assert.equal((await action(a, 'pick', { pick: 2 })).ok, false);
  await action(b, 'pick', { pick: 4 });
  await waitFor(() => a.view?.stage === 'REVEAL' && b.view?.stage === 'REVEAL');
  assert.deepEqual(a.view.state.lastBall, b.view.state.lastBall);
  assert.equal(a.view.state.lastBall.batPick, 4);
  assert.equal(a.view.state.lastBall.bowlPick, 4);
  await waitFor(() => a.view?.stage === 'INNINGS_BREAK');
  await action(a, 'begin');
  await action(a, 'pick', { pick: 3 }); await action(b, 'pick', { pick: 4 });
  await waitFor(() => a.view?.stage === 'RESULT');
  const seat = await send(b, 'resume', {}); assert.equal(seat.ok, false);
  const token = (await send(a, 'resume', {})); assert.equal(token.ok, false);
  const c = await connect();
  assert.equal((await send(c, 'join', {code:created.code})).ok, false);
});
