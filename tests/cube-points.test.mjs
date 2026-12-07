import assert from 'node:assert/strict';
import test from 'node:test';
import {createScore, POINTS_PER_SOLVE} from '../points.js';

function tab(values = new Map(), locks) {
  const events = new Map();
  return {
    navigator: {locks},
    localStorage: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    },
    addEventListener: (name, callback) => events.set(name, callback),
    fireStorage: key => events.get('storage')({key}),
  };
}

test('each solve earns ten points, updates subscribers and survives reopening', async () => {
  const values = new Map();
  const score = createScore(tab(values));
  const totals = [];
  const unsubscribe = score.subscribe(points => totals.push(points));
  assert.equal(POINTS_PER_SOLVE, 10);
  assert.equal(await score.add(), 10);
  assert.equal(await score.add(), 20);
  unsubscribe();
  assert.equal(await score.add(), 30);
  assert.deepEqual(totals, [0, 10, 20]);
  assert.equal(createScore(tab(values)).total(), 30);
});

test('damaged scores start fresh, and blocked writes keep earned points in memory', async () => {
  const values = new Map([['efn-cube-points-v1', 'invalid']]);
  const win = tab(values);
  const score = createScore(win);
  assert.equal(score.total(), 0);
  const store = win.localStorage;
  win.localStorage = {getItem: store.getItem, setItem() { throw new Error('Quota exceeded'); }};
  assert.equal(await score.add(), 10);
  assert.equal(await score.add(), 20);
  win.localStorage = store;
  assert.equal(await score.add(), 30);
  assert.equal(createScore(tab(values)).total(), 30);

  const blocked = tab();
  Object.defineProperty(blocked, 'localStorage', {get() { throw new Error('Storage denied'); }});
  const offline = createScore(blocked);
  assert.equal(await offline.add(), 10);
  assert.equal(await offline.add(), 20);
});

test('concurrent tabs share awards, propagate the displayed score, and honor a cleared store', async () => {
  const values = new Map();
  let queue = Promise.resolve();
  let requests = 0;
  const locks = {request(_key, award) { requests++; queue = queue.then(award); return queue; }};
  const first = tab(values, locks);
  const a = createScore(first);
  const b = createScore(tab(values, locks));
  assert.deepEqual(await Promise.all([a.add(), b.add()]), [10, 20]);
  assert.equal(requests, 2);
  const displays = [];
  a.subscribe(value => displays.push(value));
  first.fireStorage('efn-cube-points-v1');
  assert.equal(a.total(), 20);
  values.clear();
  first.fireStorage(null);
  assert.equal(a.total(), 0);
  assert.deepEqual(displays, [10, 20, 0]);
});
