import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import * as R from '../src/rules.js';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const secret = () => randomBytes(32).toString('hex');
const number = () => randomInt(1, 7);
const players = ['you', 'bot'];
const validConfig = (overs, wickets) => [1,2,3,5,10,20].includes(overs) &&
  Number.isInteger(wickets) && wickets >= 1 && wickets <= R.maxBatsmenForOvers(overs);
function sameSecret(a, b) {
  return typeof a === 'string' && a.length === b.length &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
function playerName(value) {
  if (typeof value !== 'string') throw Error('Enter your player name.');
  const name = value.trim().replace(/[\u0000-\u001f\u007f]/g, '');
  if (!name || [...name].length > 20) throw Error('Enter a name of 1–20 characters.');
  return name;
}

export class RoomManager {
  constructor(io, { pickMs = 8000, revealMs = 2000, shakeMs = 650, graceMs = 45000 } = {}) {
    this.io = io; this.rooms = new Map();
    this.timing = { pickMs, revealMs, shakeMs, graceMs };
    this.sweep = setInterval(() => {
      for (const room of this.rooms.values())
        if (Date.now() - room.touched > (room.state?.phase === 'RESULT' ? 300000 : 900000))
          this.remove(room, 'Room expired.');
    }, 60000);
    this.sweep.unref();
  }
  attach(socket) {
    let count = 0, windowStart = Date.now();
    const actions = {
      create: data => this.create(socket, data),
      join: data => this.join(socket, data),
      resume: data => this.resume(socket, data),
      action: data => this.action(socket, data),
      leave: () => this.leave(socket)
    };
    for (const [event, fn] of Object.entries(actions)) socket.on('room:' + event, (data, ack) => {
      if (typeof ack !== 'function') return;
      try {
        if (Date.now() - windowStart > 10000) { windowStart = Date.now(); count = 0; }
        if (++count > 60) throw Error('Too many requests. Try again shortly.');
        const result = fn(data && typeof data === 'object' ? data : {});
        ack({ ok: true, ...result });
      } catch (e) { ack({ ok: false, error: e.message }); }
    });
    socket.on('disconnect', () => this.disconnect(socket));
  }
  bind(socket, room, index) {
    const seat = room.seats[index];
    clearTimeout(seat.grace);
    const old = seat.socket;
    seat.socket = socket.id;
    socket.data.seat = { code: room.code, index };
    if (old && old !== socket.id) this.io.sockets.sockets.get(old)?.disconnect(true);
    this.publish(room);
    return { code: room.code, token: seat.token };
  }
  create(socket, data) {
    if (socket.data.seat) throw Error('Leave your current room first.');
    if (this.rooms.size >= 500) throw Error('Server room limit reached.');
    let code;
    do { code = Array.from({length: 6}, () => alphabet[randomInt(alphabet.length)]).join(''); }
    while (this.rooms.has(code));
    const room = { code, seats: [{ token: secret(), socket: null, name: playerName(data.name) }], config: { overs: 1, wickets: 1 },
      ready: [false, false], state: null, stage: 'LOBBY', timer: null, deadline: null,
      tossCall: null, tossPicks: {}, touched: Date.now() };
    this.rooms.set(code, room);
    return this.bind(socket, room, 0);
  }
  lookup(code) { return this.rooms.get(String(code || '').trim().toUpperCase()); }
  join(socket, data) {
    if (socket.data.seat) throw Error('Leave your current room first.');
    const room = this.lookup(data.code);
    if (!room || room.stage !== 'LOBBY' || room.seats.length >= 2) throw Error('Room unavailable or full.');
    const name = playerName(data.name);
    if (room.seats[0].name.toLocaleLowerCase() === name.toLocaleLowerCase()) throw Error('Choose a different player name.');
    room.seats.push({ token: secret(), socket: null, name });
    return this.bind(socket, room, 1);
  }
  resume(socket, data) {
    if (socket.data.seat) throw Error('Already in a room.');
    const room = this.lookup(data.code);
    const index = room?.seats.findIndex(s => sameSecret(data.token, s.token)) ?? -1;
    if (index < 0) throw Error('Session expired. Create or join a room.');
    return this.bind(socket, room, index);
  }
  member(socket) {
    const m = socket.data.seat, room = m && this.rooms.get(m.code);
    if (!room || room.seats[m.index]?.socket !== socket.id) throw Error('Not in a room.');
    return [room, m.index];
  }
  publish(room) {
    room.touched = Date.now();
    for (let i = 0; i < room.seats.length; i++) {
      const seat = room.seats[i];
      if (!seat.socket) continue;
      const state = room.state ? { ...room.state, pending: {} } : null;
      const view = { code: room.code, you: players[i], host: i === 0, stage: room.stage,
        teams: room.seats.map(s => 'Team ' + s.name),
        config: room.config, connected: room.seats.map(s => !!s.socket), ready: room.ready,
        state, deadline: room.deadline, serverNow: Date.now(), tossCall: room.tossCall,
        submitted: ['TOSS_PICK','TOSS_LOCKED'].includes(room.stage) ? !!room.tossPicks[players[i]] :
          !!room.state?.pending[players[i]], reason: room.reason || null };
      this.io.to(seat.socket).emit('room:update', view);
    }
  }
  clearTimer(room) { clearTimeout(room.timer); room.timer = null; room.deadline = null; }
  later(room, ms, fn) {
    this.clearTimer(room); room.deadline = Date.now() + ms;
    room.timer = setTimeout(() => {
      if (!this.rooms.has(room.code)) return;
      this.clearTimer(room); fn();
    }, ms);
  }
  action(socket, data) {
    const [room, index] = this.member(socket), player = players[index];
    if (data.type === 'configure' && room.stage === 'LOBBY' && index === 0) {
      if (!validConfig(data.overs, data.wickets)) throw Error('Invalid match format.');
      room.config = { overs: data.overs, wickets: data.wickets }; room.ready = [false, false];
    } else if (data.type === 'ready' && room.stage === 'LOBBY' && room.seats.length === 2 &&
      room.seats.every(s => s.socket)) {
      room.ready[index] = true;
      if (room.ready.every(Boolean)) {
        room.state = R.createMatch({ balls: room.config.overs * 6, wickets: room.config.wickets });
        room.stage = 'TOSS_CALL';
      }
    } else if (data.type === 'call' && room.stage === 'TOSS_CALL' && index === 0 &&
      ['heads','tails'].includes(data.call)) {
      room.tossCall = data.call; room.stage = 'TOSS_PICK'; room.tossPicks = {};
      this.later(room, this.timing.pickMs, () => {
        for (const p of players) room.tossPicks[p] ||= number();
        this.lockToss(room);
      });
    } else if (data.type === 'tossPick' && room.stage === 'TOSS_PICK') {
      if (Date.now() >= room.deadline) throw Error('Time expired.');
      this.validatePick(data.pick);
      if (room.tossPicks[player]) throw Error('Already picked.');
      room.tossPicks[player] = data.pick;
      if (players.every(p => room.tossPicks[p])) this.lockToss(room);
    } else if (data.type === 'order' && room.state?.phase === 'CHOOSE_BAT_BOWL') {
      room.state = R.chooseOrder(room.state, player, data.choice);
      room.stage = room.state.phase;
    } else if (data.type === 'begin' && ['INNINGS_INTRO','INNINGS_BREAK'].includes(room.state?.phase)) {
      room.state = R.beginPick(room.state); this.startPick(room);
    } else if (data.type === 'pick' && room.stage === 'PICK') {
      if (Date.now() >= room.deadline) throw Error('Time expired.');
      this.validatePick(data.pick);
      room.state = R.submitPick(room.state, player, data.pick);
      if (players.every(p => Object.hasOwn(room.state.pending, p))) this.reveal(room);
    } else throw Error('Action unavailable.');
    this.publish(room); return {};
  }
  validatePick(pick) { if (!Number.isInteger(pick) || pick < 1 || pick > 6) throw Error('Pick 1–6.'); }
  lockToss(room) {
    room.stage = 'TOSS_LOCKED';
    this.later(room, this.timing.shakeMs, () => this.finishToss(room));
    this.publish(room);
  }
  finishToss(room) {
    this.clearTimer(room);
    room.state = R.tossFromFingers(room.state, room.tossCall, room.tossPicks.you, room.tossPicks.bot);
    room.stage = room.state.phase; room.tossPicks = {}; this.publish(room);
  }
  startPick(room) {
    room.stage = 'PICK';
    this.later(room, this.timing.pickMs, () => {
      for (const p of players) if (!Object.hasOwn(room.state.pending, p))
        room.state = R.submitPick(room.state, p, number());
      this.reveal(room); this.publish(room);
    });
  }
  reveal(room) {
    this.clearTimer(room);
    room.stage = 'LOCKED';
    this.later(room, this.timing.shakeMs, () => {
      room.state = R.revealBall(room.state); room.stage = 'REVEAL';
      this.finishRevealLater(room); this.publish(room);
    });
  }
  finishRevealLater(room) {
    this.later(room, this.timing.revealMs, () => {
      room.state = R.advanceReveal(room.state); room.stage = room.state.phase;
      if (room.stage === 'PICK') this.startPick(room);
      this.publish(room);
    });
  }
  disconnect(socket) {
    const m = socket.data.seat, room = m && this.rooms.get(m.code), seat = room?.seats[m?.index];
    if (!seat || seat.socket !== socket.id) return;
    seat.socket = null;
    if (room.stage === 'LOBBY') room.ready = [false, false];
    seat.grace = setTimeout(() => {
      if (seat.socket) return;
      if (room.stage === 'LOBBY' && m.index === 1) {
        room.seats.splice(1, 1); this.publish(room);
      } else this.remove(room, 'A player disconnected.');
    }, this.timing.graceMs);
    this.publish(room);
  }
  leave(socket) {
    const [room, index] = this.member(socket);
    delete socket.data.seat;
    const seat = room.seats[index]; seat.socket = null; clearTimeout(seat.grace);
    if (room.stage === 'LOBBY' && index === 1) {
      room.seats.splice(1, 1); room.ready = [false, false]; this.publish(room);
    } else this.remove(room, 'A player left the room.');
    return {};
  }
  remove(room, reason) {
    this.clearTimer(room); this.rooms.delete(room.code);
    for (const seat of room.seats) {
      clearTimeout(seat.grace);
      if (seat.socket) {
        const socket = this.io.sockets.sockets.get(seat.socket);
        if (socket) { delete socket.data.seat; socket.emit('room:closed', reason); }
      }
    }
  }
  close() {
    clearInterval(this.sweep);
    for (const room of [...this.rooms.values()]) this.remove(room, 'Server restarting.');
  }
}
