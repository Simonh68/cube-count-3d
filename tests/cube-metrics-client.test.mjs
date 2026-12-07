import assert from 'node:assert/strict';
import test from 'node:test';
import {createSession, cubeTrafficType, randomId, registerVisit} from '../cube-session.js';
import {createDelivery, startCubeMetrics} from '../cube-metrics.js';
import {createIsometric} from '../isometric.js';

function storage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}
const turn = () => new Promise(resolve => setImmediate(resolve));

test('visits use one anonymous UUID per browser and serialize concurrent tabs', async () => {
  let end = Promise.resolve(), locks = 0;
  const win = {localStorage: storage(), navigator: {locks: {request(_, options, update) {
    locks++;
    end = end.then(update);
    return end;
  }}}};
  const date = day => Date.parse('2026-06-' + day + 'T23:59:59Z');
  const first = await registerVisit(win, date('01'), 'visitor');
  assert.match(first.browserId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(first, {browserId: first.browserId, firstDay: '2026-06-01',
    previousDay: null, previousReturnDay: null, visitNumber: 1});
  const visits = await Promise.all(['02', '02', '08'].map(day => registerVisit(win, date(day), 'visitor')));
  assert.equal(locks, 4);
  assert.deepEqual(visits.map(v => [v.visitNumber, v.previousDay, v.previousReturnDay]), [
    [2, '2026-06-01', null], [3, '2026-06-02', '2026-06-02'], [4, '2026-06-02', '2026-06-02'],
  ]);
  assert.ok(visits.every(v => v.browserId === first.browserId));
  const saved = JSON.parse(win.localStorage.getItem('efn-cube-visits-v1-visitor'));
  assert.deepEqual(saved, {id: first.browserId, firstDay: '2026-06-01', lastDay: '2026-06-08', visits: 4});
  const dev = await registerVisit(win, date('08'), 'developer');
  assert.notEqual(dev.browserId, first.browserId);
  const blocked = {localStorage: {getItem() { throw new Error('denied'); }}, navigator: {}};
  assert.equal(await registerVisit(blocked, date('08'), 'visitor'), null);
});

test('developer toggle, incoming role and automation match existing usage attribution', () => {
  const win = {localStorage: storage(), navigator: {}, location: {href: 'https://example.test/'},
    history: {replaceState(_, __, url) { win.location.href = new URL(url, win.location.href).href; }}};
  win.location.href += '?efn_dev=1&keep=abc';
  assert.equal(cubeTrafficType(win), 'developer');
  assert.equal(win.location.href, 'https://example.test/?keep=abc');
  assert.equal(cubeTrafficType(win), 'developer');
  win.location.href += '&efn_dev=0';
  assert.equal(cubeTrafficType(win), 'visitor');
  win.location.href += '#efn_visitor=incoming&efn_role=developer';
  assert.equal(cubeTrafficType(win), 'developer');
  assert.equal(win.location.href, 'https://example.test/?keep=abc');
  win.localStorage = storage();
  win.navigator.userAgent = 'HeadlessChrome/123';
  assert.equal(cubeTrafficType(win), 'developer');
});

test('puzzle timers, skips, difficulty and first-try streaks survive retries and focus loss', () => {
  let time = 0;
  const s = createSession(randomId(), Date.now(), 'visitor', () => time);
  s.active(true);
  s.present(3);
  time += 300;
  s.active(false);
  time += 10000;
  s.active(true);
  time += 200;
  s.answer(false);
  s.answer(true);
  s.answer(true);
  time += 50;
  s.present(4);
  s.answer(true);
  s.present(4);
  s.answer(true);
  s.present(5);
  time += 60;
  s.present(7);
  s.answer(true);
  s.rotate(); s.reset();
  const {puzzles, ...summary} = s.snapshot();
  assert.deepEqual([summary.shown, summary.solved, summary.skipped, summary.wrong, summary.levelChanges,
    summary.maxStreak, summary.activeMs, summary.rotations, summary.resets, summary.shares],
    [5, 4, 1, 1, 3, 2, 610, 1, 1, 0]);
  assert.deepEqual(puzzles.map(p => [p.level, p.status, p.activeMs, p.wrong]), [
    [3, 'solved', 500, 1], [4, 'solved', 0, 0], [4, 'solved', 0, 0], [5, 'skipped', 60, 0], [7, 'solved', 0, 0],
  ]);
  time += 75;
  const next = s.snapshot();
  assert.equal(next.activeMs, 685);
  assert.deepEqual(next.puzzles, []);
});

test('updated puzzles survive a delayed acknowledgement; chunked retries survive re-entry', async () => {
  const localQueue = storage(), beacons = [], sent = [];
  let response;
  const win = {sessionStorage: localQueue,
    navigator: {sendBeacon(_, body) { beacons.push(JSON.parse(body)); return true; }},
    fetch(_, options) {
      assert.equal(options.credentials, 'omit');
      assert.equal(options.referrerPolicy, 'strict-origin');
      assert.equal(options.headers['Content-Type'], 'application/json');
      sent.push(JSON.parse(options.body));
      return new Promise(resolve => { response = resolve; });
    }};
  const delivery = createDelivery(win);
  const s = createSession(randomId(), Date.now(), 'visitor', () => 0);
  s.present(3);
  delivery.stage(s.snapshot());
  const inflight = delivery.flush();
  for (let i = 0; i < 24; i++) s.present(4);
  s.answer(true);
  delivery.stage(s.snapshot());
  response({ok: true}); await turn();
  assert.equal(sent[1].seq, 2);
  assert.equal(sent[1].puzzles.length, 20);
  assert.equal(sent[1].puzzles[0].status, 'skipped');
  response({ok: false, status: 503});
  await inflight;
  delivery.onExit();
  assert.deepEqual(beacons.map(q => q.puzzles.length), [20, 5]);
  assert.ok(beacons.every(q => q.sessionId === sent[0].sessionId && q.seq === 2));
  const retried = [];
  win.fetch = async (_, options) => { retried.push(JSON.parse(options.body)); return {ok: true}; };
  await createDelivery(win).flush();
  assert.deepEqual(retried, beacons);
  assert.equal(localQueue.getItem('efn-cube-outbox-v1'), null);
});

test('a restored tab keeps sessions that queued while it was in the back-forward cache', async () => {
  const delivered = [];
  const win = {sessionStorage: storage(), navigator: {sendBeacon: () => true},
    fetch: async (_, opts) => { delivered.push(JSON.parse(opts.body)); return {ok: true}; }};
  const first = createDelivery(win);
  const a = createSession(randomId(), Date.now(), 'visitor', () => 0);
  a.present(3);
  first.stage(a.snapshot());
  first.onExit();
  const otherPage = createDelivery(win);
  const b = createSession(randomId(), Date.now(), 'visitor', () => 0);
  b.present(5);
  otherPage.stage(b.snapshot());
  otherPage.onExit();
  first.restore();
  a.answer(true);
  first.stage(a.snapshot());
  await first.flush();
  assert.equal(delivered.length, 2);
  assert.deepEqual(delivered.map(q => [q.puzzles[0].level, q.puzzles[0].status]),
    [[3, 'solved'], [5, 'open']]);
});

test('only visible and focused dwell counts; BFCache preserves the session and reopening creates another', async () => {
  let time = 0, focus = true;
  const win = new EventTarget(), doc = new EventTarget();
  const sent = [];
  const capture = body => sent.push(JSON.parse(body));
  Object.assign(win, {
    navigator: {sendBeacon(_, body) { capture(body); return true; }},
    sessionStorage: storage(), localStorage: storage(), document: doc,
    performance: {now: () => time}, setTimeout: () => 1, clearTimeout() {}, setInterval() {},
    fetch: async (_, options) => { capture(options.body); return {ok: true}; },
  });
  Object.assign(doc, {visibilityState: 'visible', hasFocus: () => focus});
  const fire = (node, event) => node.dispatchEvent(new Event(event));
  const s = startCubeMetrics('visitor', win);
  s.present(3);
  await turn();
  time = 100; focus = false; fire(win, 'blur'); await turn();
  time = 800; doc.visibilityState = 'hidden'; fire(doc, 'visibilitychange');
  time = 900; focus = true; fire(win, 'focus');
  time = 1000; doc.visibilityState = 'visible'; fire(doc, 'visibilitychange');
  time = 1250; fire(win, 'pagehide');
  time = 1900; fire(win, 'focus');
  time = 2000; fire(win, 'pageshow');
  time = 2050; s.answer(true); fire(win, 'pagehide');
  const last = sent.at(-1);
  assert.equal(new Set(sent.map(p => p.sessionId)).size, 1);
  assert.equal(last.activeMs, 400);
  assert.equal(last.puzzles[0].activeMs, 400);
  assert.equal(last.solved, 1);
  startCubeMetrics('visitor', win).present(4);
  await turn();
  fire(win, 'pagehide');
  const second = sent.find(p => p.profile.visitNumber === 2);
  assert.ok(second);
  assert.notEqual(second.sessionId, last.sessionId);
  assert.equal(second.profile.browserId, last.profile.browserId);
});

test('a blocked visit lock cannot prevent collection or change an already-sent profile', async () => {
  const win = new EventTarget(), doc = new EventTarget(), sent = [];
  const timers = new Map();
  let release;
  Object.assign(doc, {hasFocus: () => true, visibilityState: 'visible'});
  Object.assign(win, {localStorage: storage(), sessionStorage: storage(), document: doc,
    performance: {now: () => 0}, clearTimeout() {}, setInterval() {},
    setTimeout(fn, delay) { timers.set(delay, fn); return delay; },
    fetch: async (_, opts) => { sent.push(JSON.parse(opts.body)); return {ok: true}; },
    navigator: {
      locks: {request(_, __, update) { return new Promise(resolve => { release = () => resolve(update()); }); }},
      sendBeacon(_, body) { sent.push(JSON.parse(body)); return true; },
    },
  });
  const first = startCubeMetrics('visitor', win);
  first.present(4);
  timers.get(1500)();
  timers.get(1000)();
  await turn();
  assert.equal(sent.at(-1).shown, 1);
  assert.equal(sent.at(-1).profile, null);
  release(); await turn();
  assert.equal(win.localStorage.getItem('efn-cube-visits-v1-visitor'), null);
  const second = startCubeMetrics('visitor', win);
  second.present(4);
  win.dispatchEvent(new Event('pagehide'));
  assert.ok(sent.some(v => v.sessionId !== sent[0].sessionId && v.profile === null && v.shown === 1));
  release(); await turn();
  assert.equal(win.localStorage.getItem('efn-cube-visits-v1-visitor'), null);
});

test('isometric dragging counts once per gesture; tapping and pinch zoom do not count', t => {
  const board = new EventTarget();
  board.getContext = () => ({});
  board.setPointerCapture = () => {};
  const oldFrame = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  t.after(() => { if (oldFrame) globalThis.requestAnimationFrame = oldFrame; else delete globalThis.requestAnimationFrame; });
  let rotations = 0;
  createIsometric(board, () => rotations++);
  function point(type, id, x) {
    const event = Object.assign(new Event(type), {pointerId: id, clientX: x, clientY: 0});
    board.dispatchEvent(event);
  }
  point('pointerdown', 1, 0); point('pointerup', 1, 0);
  point('pointerdown', 1, 0); point('pointerdown', 2, 50);
  point('pointermove', 2, 60); point('pointerup', 2, 60); point('pointerup', 1, 0);
  assert.equal(rotations, 0);
  point('pointerdown', 1, 0); point('pointermove', 1, 20); point('pointermove', 1, 40);
  point('pointerup', 1, 40); point('lostpointercapture', 1, 40);
  assert.equal(rotations, 1);
});
