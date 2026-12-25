import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as R from '../src/rules.js';

test('both seats see the same host-left reveal and escaped team names', () => {
  const source = readFileSync(new URL('../src/online.js', import.meta.url), 'utf8')
    .replace(/^import .*?;\s*/, '');
  const context = {
    ...R, URL, location: { href: 'http://localhost/' },
    sessionStorage: { getItem: () => null },
    document: { addEventListener() {} }, setInterval() {}
  };
  runInNewContext(source + `
    globalThis.ui = {
      set(v) { view = v; panel = { innerHTML: '', querySelector: () => null }; },
      render() { render(); return panel.innerHTML; }, arena
    };`, context);
  let state = R.tossFromFingers(R.createMatch(), 'heads', 1, 2);
  const base = { code: 'ABC123', teams: ['Team Rahim', 'Team <Karim>'], state,
    stage: 'CHOOSE_BAT_BOWL', connected: [true,true] };
  context.ui.set({ ...base, host: true, you: 'you' });
  const host = context.ui.render();
  context.ui.set({ ...base, host: false, you: 'bot' });
  const guest = context.ui.render();
  assert.match(host, /Team Rahim won the toss/);
  assert.match(guest, /Team Rahim won the toss/);
  assert.match(guest, /Team &lt;Karim&gt;/);
  assert.equal(context.ui.arena({ ...base, host: true }), context.ui.arena({ ...base, host: false }));
  state = R.beginPick(R.chooseOrder(state, 'you', 'bowl'));
  state = R.revealBall(R.submitPick(R.submitPick(state, 'you', 2), 'bot', 5));
  const reveal = { ...base, state, stage: 'REVEAL' };
  assert.equal(context.ui.arena({ ...reveal, host: true }), context.ui.arena({ ...reveal, host: false }));
  assert.match(context.ui.arena(reveal), /2 fingers/);
  assert.match(context.ui.arena(reveal), /5 fingers/);
  assert.match(context.ui.arena(reveal), /\+5 RUNS/);
  assert.match(context.ui.render(), /Team &lt;Karim&gt;/);
  context.ui.set({ ...base, stage: 'LOBBY', host: true, you: 'you',
    state: null, ready: [false,false], config: { overs: 1, wickets: 1 } });
  assert.match(context.ui.render(), /Team Rahim/);
});
