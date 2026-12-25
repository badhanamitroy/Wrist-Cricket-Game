import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as R from '../src/rules.js';

test('a wicket reveals the chosen fingers on both hands after the shake', () => {
  let click;
  const callbacks = [];
  const app = { innerHTML: '', addEventListener: (_, fn) => { click = fn; } };
  const math = Object.create(Math);
  math.random = () => 0.4; // Heads and number 3.
  const context = {
    R, Math: math, Date, localStorage: { getItem: () => null, setItem: () => {} },
    document: { querySelector: () => app },
    setTimeout: fn => { callbacks.push(fn); return callbacks.length; },
    clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {}
  };
  const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8')
    .replace("import * as R from './rules.js';", '');
  runInNewContext(source, context);
  const act = (action, value = '') => click({
    target: { closest: () => ({ disabled: false, dataset: { action, value } }) }
  });
  act('start'); act('toss', 'tails'); act('tosspick', '3');
  assert.match(app.innerHTML, /hands-stage shake/);
  callbacks.shift()();
  assert.match(app.innerHTML, /3 \+ 3 = 6 · TAILS/);
  act('order', 'bat'); act('begin'); act('pick', '3');
  assert.match(app.innerHTML, /hands-stage shake/);
  assert.match(app.innerHTML, /class="selected" data-action="pick" data-value="3"/);
  callbacks.shift()();
  const stage = app.innerHTML.split('class="hands-stage')[1].split('</div>')[0];
  assert.equal((stage.match(/hand-3\.webp/g) || []).length, 2);
  assert.doesNotMatch(stage, /closed\.webp/);
  assert.match(app.innerHTML, /WICKET!/);
});
test('batsman options follow overs and clamp when the format changes', () => {
  let click, saved;
  const app = { innerHTML: '', addEventListener: (_, fn) => { click = fn; } };
  const context = {
    R, localStorage: { getItem: () => null, setItem: (_, value) => { saved = JSON.parse(value); } },
    document: { querySelector: () => app }
  };
  const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8')
    .replace("import * as R from './rules.js';", '');
  runInNewContext(source, context);
  const act = (action, value) => click({
    target: { closest: () => ({ disabled: false, dataset: { action, value } }) }
  });
  const options = () => [...app.innerHTML.matchAll(/data-action="batsmen" data-value="([0-9]+)"/g)].map(m => Number(m[1]));
  assert.deepEqual(options(), [1, 2]);
  act('overs', '20'); act('batsmen', '5');
  assert.deepEqual(options(), [1, 2, 3, 4, 5]);
  assert.equal(saved.batsmen, 5);
  act('overs', '5');
  assert.deepEqual(options(), [1, 2, 3]);
  assert.equal(saved.batsmen, 3);
  act('overs', '1');
  assert.deepEqual(options(), [1, 2]);
  assert.equal(saved.batsmen, 2);
});
