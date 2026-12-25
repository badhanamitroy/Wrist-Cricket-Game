import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/rules.js';
function opening(cfg) {
  return R.beginPick(R.chooseOrder(R.callToss(R.createMatch(cfg), 'heads', 'heads'), 'you', 'bat'));
}
function ball(m, you, bot) {
  return R.revealBall(R.submitPick(R.submitPick(m, 'you', you), 'bot', bot));
}
test('toss, order and pick validation', () => {
  const m = opening();
  assert.equal(m.phase, 'PICK');
  assert.throws(() => R.submitPick(m, 'you', 0));
  assert.throws(() => R.submitPick(R.submitPick(m, 'you', 1), 'you', 2));
  assert.throws(() => R.revealBall(m));
  assert.throws(() => R.createMatch({balls: 0}));
});
test('runs, wicket and target are immutable', () => {
  const m = opening();
  const r = ball(m, 6, 2);
  assert.equal(m.innings[0].runs, 0);
  assert.equal(r.innings[0].runs, 6);
  const next = R.advanceReveal(ball(R.advanceReveal(r), 3, 3));
  assert.equal(next.phase, 'INNINGS_BREAK');
  assert.equal(next.target, 7);
  assert.deepEqual(next.innings[0].history, [6, 'W']);
  assert.equal(next.innings[1].batter, 'bot');
});
test('chase ends immediately on reaching target', () => {
  let m = R.advanceReveal(ball(opening(), 2, 2));
  m = R.beginPick(m);
  m = R.advanceReveal(ball(m, 4, 1));
  assert.equal(m.phase, 'RESULT');
  assert.equal(m.winner, 'bot');
});
test('six balls end innings, equal scores start super over', () => {
  let m = opening();
  for (let i = 0; i < 6; i++) m = R.advanceReveal(ball(m, 1, 2));
  assert.equal(m.target, 7);
  assert.equal(R.scoreboard(m, 0).overs, '1.0');
  m = R.beginPick(m);
  for (let i = 0; i < 6; i++) m = R.advanceReveal(ball(m, 2, 1));
  assert.equal(m.phase, 'INNINGS_BREAK');
  assert.equal(m.round, 1);
  assert.equal(m.target, null);
});
test('configurable limits and tie policy', () => {
  let m = R.advanceReveal(ball(opening({balls: 1, wickets: 1, tieBreak: 'tie'}), 1, 1));
  m = R.advanceReveal(ball(R.beginPick(m), 2, 2));
  assert.equal(m.winner, 'tie');
  assert.equal(R.scoreboard(m).needed, 1);
});
test('reveal preserves both gestures for every pick and role, including wickets', () => {
  for (const choice of ['bat', 'bowl']) {
    const opening = R.beginPick(R.chooseOrder(R.callToss(R.createMatch(), 'heads', 'heads'), 'you', choice));
    for (let you = 1; you <= 6; you++) {
      for (let bot = 1; bot <= 6; bot++) {
        const revealed = ball(opening, you, bot);
        assert.deepEqual(R.revealPicks(revealed), { you, bot });
        assert.equal(revealed.lastBall.out, you === bot);
        assert.equal(revealed.lastBall.runs, you === bot ? 0 : choice === 'bat' ? you : bot);
      }
    }
  }
  assert.throws(() => R.revealPicks(openingWithoutReveal()));
});
function openingWithoutReveal() { return opening(); }
test('finger toss uses the parity of the total', () => {
  for (let you = 1; you <= 6; you++) {
    for (let bot = 1; bot <= 6; bot++) {
      const face = (you + bot) % 2 ? 'heads' : 'tails';
      const m = R.tossFromFingers(R.createMatch(), face, you, bot);
      assert.equal(m.toss.face, face);
      assert.equal(m.toss.total, you + bot);
      assert.equal(m.toss.winner, 'you');
      const opposite = face === 'heads' ? 'tails' : 'heads';
      assert.equal(R.tossFromFingers(R.createMatch(), opposite, you, bot).toss.winner, 'bot');
    }
  }
  assert.throws(() => R.tossFromFingers(R.createMatch(), 'heads', 0, 3));
  assert.throws(() => R.tossFromFingers(R.createMatch(), 'invalid', 1, 2));
});
test('selected overs set the innings limit and chase rate', () => {
  for (const overs of [1, 2, 3, 5, 10, 20]) {
    let m = opening({ balls: overs * 6, wickets: 1 });
    for (let i = 0; i < overs * 6; i++) {
      m = R.advanceReveal(ball(m, 2, 1));
      assert.equal(m.phase, i === overs * 6 - 1 ? 'INNINGS_BREAK' : 'PICK');
    }
    assert.equal(m.target, overs * 12 + 1);
    assert.equal(R.scoreboard(m).ballsLeft, overs * 6);
    m = R.advanceReveal(ball(R.beginPick(m), 1, 2));
    assert.equal(R.scoreboard(m).ballsLeft, overs * 6 - 1);
  }
});
test('batsman caps and multiple dismissals are counted per innings', () => {
  assert.deepEqual([1, 2, 3, 5, 10, 20].map(R.maxBatsmenForOvers), [2, 2, 2, 3, 5, 5]);
  assert.throws(() => R.maxBatsmenForOvers(4));
  for (const overs of [1, 2, 3, 5, 10, 20])
    assert.throws(() => R.createMatch({ balls: overs * 6, wickets: R.maxBatsmenForOvers(overs) + 1 }));
  let m = opening({ balls: 30, wickets: 3 });
  m = R.advanceReveal(ball(m, 4, 4));
  assert.equal(m.phase, 'PICK');
  assert.equal(m.innings[0].wickets, 1);
  m = R.advanceReveal(ball(m, 2, 1));
  m = R.advanceReveal(ball(m, 6, 6));
  assert.equal(m.phase, 'PICK');
  assert.equal(m.innings[0].wickets, 2);
  m = R.advanceReveal(ball(m, 3, 3));
  assert.equal(m.phase, 'INNINGS_BREAK');
  assert.equal(m.target, 3);
  assert.deepEqual(m.innings[0].history, ['W', 2, 'W', 'W']);
  m = R.advanceReveal(ball(R.beginPick(m), 1, 1));
  assert.equal(m.phase, 'PICK');
  assert.equal(m.innings[1].wickets, 1);
});
