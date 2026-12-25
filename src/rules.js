const PLAYERS = ['you', 'bot'];
export const other = player => player === 'you' ? 'bot' : 'you';
export const DEFAULT_CONFIG = Object.freeze({ balls: 6, wickets: 1, tieBreak: 'super-over' });
export function maxBatsmenForOvers(overs) {
  if ([1, 2, 3].includes(overs)) return 2;
  if (overs === 5) return 3;
  if ([10, 20].includes(overs)) return 5;
  throw new Error('Unsupported over format');
}

export function createMatch(config = {}) {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  if (!Number.isInteger(cfg.balls) || cfg.balls < 1 || !Number.isInteger(cfg.wickets) || cfg.wickets < 1)
    throw new Error('Invalid match configuration');
  const overs = cfg.balls / 6;
  if ([1, 2, 3, 5, 10, 20].includes(overs) && cfg.wickets > maxBatsmenForOvers(overs))
    throw new Error('Too many batsmen for this format');
  return { phase: 'TOSS_CALL', cfg, toss: null, firstBatter: null, innings: [], current: 0,
    target: null, pending: {}, lastBall: null, winner: null, round: 0 };
}
function inning(batter) {
  return { batter, bowler: other(batter), runs: 0, wickets: 0, balls: 0, history: [] };
}
export function limits(m) {
  return m.round ? { balls: 6, wickets: 1 } : m.cfg;
}
export function callToss(m, call, face) {
  if (m.phase !== 'TOSS_CALL' || !['heads','tails'].includes(call) || !['heads','tails'].includes(face))
    throw new Error('Invalid toss');
  return { ...m, phase: 'CHOOSE_BAT_BOWL', toss: { call, face, winner: call === face ? 'you' : 'bot' } };
}
export function tossFromFingers(m, call, you, bot) {
  if (![you, bot].every(n => Number.isInteger(n) && n >= 1 && n <= 6))
    throw new Error('Invalid toss fingers');
  const total = you + bot;
  const face = total % 2 ? 'heads' : 'tails';
  const next = callToss(m, call, face);
  return { ...next, toss: { ...next.toss, you, bot, total } };
}
export function chooseOrder(m, player, choice) {
  if (m.phase !== 'CHOOSE_BAT_BOWL' || player !== m.toss.winner || !['bat','bowl'].includes(choice))
    throw new Error('Invalid choice');
  const batter = choice === 'bat' ? player : other(player);
  return { ...m, phase: 'INNINGS_INTRO', firstBatter: batter, innings: [inning(batter)] };
}
export function beginPick(m) {
  if (!['INNINGS_INTRO','INNINGS_BREAK'].includes(m.phase)) throw new Error('Cannot start picks');
  return { ...m, phase: 'PICK', pending: {}, lastBall: null };
}
export function submitPick(m, player, pick) {
  if (m.phase !== 'PICK' || !PLAYERS.includes(player) || !Number.isInteger(pick) || pick < 1 || pick > 6 ||
      Object.hasOwn(m.pending, player)) throw new Error('Invalid or duplicate pick');
  return { ...m, pending: { ...m.pending, [player]: pick } };
}
export function revealBall(m) {
  if (m.phase !== 'PICK' || !PLAYERS.every(p => Object.hasOwn(m.pending, p))) throw new Error('Picks required');
  const inn = m.innings[m.current];
  const batPick = m.pending[inn.batter], bowlPick = m.pending[inn.bowler];
  const out = batPick === bowlPick;
  const updated = { ...inn, balls: inn.balls + 1, runs: inn.runs + (out ? 0 : batPick),
    wickets: inn.wickets + Number(out), history: [...inn.history, out ? 'W' : batPick] };
  const innings = m.innings.map((x, i) => i === m.current ? updated : x);
  return { ...m, phase: 'REVEAL', innings, pending: {}, lastBall: { batPick, bowlPick, out, runs: out ? 0 : batPick } };
}
// Keep both submitted gestures visible even when the numbers match.
export function saveWicket(m) {
  const inn = m.innings[m.current];
  if (m.phase !== 'REVEAL' || !m.lastBall?.out || inn.batter !== 'you') throw new Error('No wicket to save');
  const updated = { ...inn, wickets: inn.wickets - 1, history: [...inn.history.slice(0,-1), 'S'] };
  return { ...m, innings: m.innings.map((x,i) => i === m.current ? updated : x),
    lastBall: { ...m.lastBall, out: false, saved: true } };
}
export function revealPicks(m) {
  if (m.phase !== 'REVEAL' || !m.lastBall) throw new Error('No ball to reveal');
  const youBatting = m.innings[m.current].batter === 'you';
  return {
    you: youBatting ? m.lastBall.batPick : m.lastBall.bowlPick,
    bot: youBatting ? m.lastBall.bowlPick : m.lastBall.batPick
  };
}
export function advanceReveal(m) {
  if (m.phase !== 'REVEAL') throw new Error('No reveal to advance');
  const inn = m.innings[m.current], cfg = limits(m);
  const chased = m.target !== null && inn.runs >= m.target;
  const ended = inn.balls >= cfg.balls || inn.wickets >= cfg.wickets;
  if (!chased && !ended) return { ...m, phase: 'PICK', lastBall: null };
  if (m.current % 2 === 0) {
    return { ...m, phase: 'INNINGS_BREAK', target: inn.runs + 1, current: m.current + 1,
      innings: [...m.innings, inning(inn.bowler)], lastBall: null };
  }
  const first = m.innings[m.current - 1];
  if (chased || inn.runs < first.runs)
    return { ...m, phase: 'RESULT', winner: chased ? inn.batter : first.batter };
  if (m.cfg.tieBreak !== 'super-over') return { ...m, phase: 'RESULT', winner: 'tie' };
  return { ...m, phase: 'INNINGS_BREAK', round: m.round + 1, current: m.current + 1,
    target: null, innings: [...m.innings, inning(inn.bowler)], lastBall: null };
}
export function scoreboard(m, index = m.current) {
  const inn = m.innings[index];
  if (!inn) return null;
  const cfg = index < 2 ? m.cfg : { balls: 6, wickets: 1 };
  const target = index % 2 ? m.innings[index - 1].runs + 1 : null;
  const ballsLeft = Math.max(0, cfg.balls - inn.balls);
  const needed = target === null ? null : Math.max(0, target - inn.runs);
  return { overs: Math.floor(inn.balls / 6) + '.' + inn.balls % 6, ballsLeft, needed, target,
    crr: inn.balls ? inn.runs * 6 / inn.balls : 0,
    rrr: needed === null ? null : ballsLeft ? needed * 6 / ballsLeft : needed ? Infinity : 0 };
}
