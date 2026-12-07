import {createSession, randomId, registerVisit} from './cube-session.js';

const endpoint = 'https://englishfornoar.co.il/api/cube-metrics';
const outboxKey = 'efn-cube-outbox-v1';
const batchSize = 20;

// Keep only the latest version of each unacknowledged puzzle. Separate batches can
// share a snapshot sequence. An older response must never discard a newer update.
export function createDelivery(win) {
  const sessions = new Map();
  let sending = false;

  function stage(snapshot) {
    if (!snapshot) return;
    const {puzzles, ...summary} = snapshot;
    let entry = sessions.get(summary.sessionId);
    if (!entry) {
      entry = {summary, puzzles: new Map()};
      sessions.set(summary.sessionId, entry);
    }
    entry.summary = summary;
    for (const puzzle of puzzles) entry.puzzles.set(puzzle.n, puzzle);
  }

  function restore() {
    try {
      const saved = JSON.parse(win.sessionStorage.getItem(outboxKey) || '[]');
      for (const snapshot of saved) {
        const known = sessions.get(snapshot.sessionId);
        if (snapshot.version === 1 && Array.isArray(snapshot.puzzles) &&
            (!known || snapshot.seq > known.summary.seq)) stage(snapshot);
      }
    } catch { /* Storage may be disabled. In-memory delivery still works. */ }
  }
  restore();

  function save() {
    try {
      if (!sessions.size) { win.sessionStorage.removeItem(outboxKey); return; }
      // Limit synchronous work during page exit and local storage use after prolonged outages.
      const recent = [...sessions.values()].slice(-8).map(entry => ({
        ...entry.summary, puzzles: [...entry.puzzles.values()].slice(-1000),
      }));
      win.sessionStorage.setItem(outboxKey, JSON.stringify(recent));
    } catch { /* The in-memory queue can still be sent. */ }
  }

  async function flush() {
    if (sending || !sessions.size) return;
    sending = true;
    try {
      for (const [id, entry] of sessions) {
        do {
          const summary = entry.summary;
          const puzzles = [];
          for (const puzzle of entry.puzzles.values()) {
            puzzles.push(puzzle);
            if (puzzles.length === batchSize) break;
          }
          const options = {method: 'POST', headers: {'Content-Type': 'application/json'},
            credentials: 'omit', referrerPolicy: 'strict-origin', keepalive: true,
            body: JSON.stringify({...summary, puzzles})};
          if (globalThis.AbortSignal?.timeout) options.signal = AbortSignal.timeout(10000);
          const response = await win.fetch(endpoint, options);
          if (!response.ok) {
            // Invalid or expired snapshots cannot be retried successfully.
            if ([400, 413, 422].includes(response.status)) {
              sessions.delete(id);
              break;
            }
            return;
          }
          for (const puzzle of puzzles) {
            if (entry.puzzles.get(puzzle.n) === puzzle) entry.puzzles.delete(puzzle.n);
          }
          if (entry.summary === summary && !entry.puzzles.size) sessions.delete(id);
        } while (sessions.has(id));
      }
    } catch { /* Retry on the next checkpoint, network reconnection or visit in this tab. */ }
    finally { sending = false; save(); }
  }

  function onExit() {
    save();
    let bytes = 0;
    for (const entry of [...sessions.values()].reverse()) {
      const puzzles = [...entry.puzzles.values()];
      for (let i = 0; i === 0 || i < puzzles.length; i += batchSize) {
        const body = JSON.stringify({...entry.summary, puzzles: puzzles.slice(i, i + batchSize)});
        bytes += body.length; // Every field in this payload is ASCII.
        if (bytes > 48 * 1024) return;
        try {
          // A string gives sendBeacon a CORS-safelisted text/plain content type.
          if (win.navigator.sendBeacon?.(endpoint, body)) continue;
        } catch { /* Fetch with keepalive is the fallback. */ }
        void flush();
        return;
      }
    }
  }
  return {stage, flush, onExit, restore};
}

export function startCubeMetrics(trafficType, win = window) {
  let session;
  const startedAt = Date.now();
  try { session = createSession(randomId(), startedAt, trafficType, () => win.performance.now()); }
  catch { return {present() {}, answer() {}, rotate() {}, reset() {}}; }

  const doc = win.document;
  const delivery = createDelivery(win);
  let ready = false, suspended = false, timer = null;
  const focused = () => !suspended && doc.visibilityState === 'visible' && doc.hasFocus();
  session.active(focused());

  function checkpoint(leaving = false) {
    if (timer !== null) win.clearTimeout(timer);
    timer = null;
    if (!ready) return;
    delivery.stage(session.snapshot());
    if (leaving) delivery.onExit();
    else void delivery.flush();
  }
  function schedule() {
    if (ready && timer === null) timer = win.setTimeout(checkpoint, 1000);
  }
  const registration = new AbortController();
  // A background tab can hold the lock indefinitely. Commit one immutable
  // profile (possibly null) before sending the first session snapshot.
  const registrationTimer = win.setTimeout(() => finishRegistration(null), 1500);
  function setProfile(profile) {
    if (ready) return false;
    ready = true;
    win.clearTimeout(registrationTimer);
    if (profile === null) registration.abort();
    session.profile(profile);
    return true;
  }
  function finishRegistration(profile) {
    if (!setProfile(profile)) return;
    if (!focused()) checkpoint(true);
    else schedule();
  }
  void registerVisit(win, startedAt, trafficType, registration.signal).then(finishRegistration);

  win.addEventListener('focus', () => session.active(focused()));
  win.addEventListener('blur', () => {
    session.active(false);
    checkpoint();
  });
  doc.addEventListener('visibilitychange', () => {
    session.active(focused());
    if (doc.visibilityState !== 'visible') checkpoint(true);
  });
  win.addEventListener('pagehide', () => {
    suspended = true;
    if (!ready) setProfile(null);
    session.active(false);
    checkpoint(true);
  });
  win.addEventListener('pageshow', () => {
    // A different page in this tab may have queued sessions while this one was frozen.
    if (suspended) delivery.restore();
    suspended = false;
    session.active(focused());
    schedule();
  });
  win.addEventListener('online', () => checkpoint());
  win.setInterval(() => { if (focused()) checkpoint(); }, 15000);

  return {
    present(level) { session.present(level); schedule(); },
    answer(correct) { session.answer(correct); schedule(); },
    rotate() { session.rotate(); schedule(); },
    reset() { session.reset(); schedule(); },
  };
}
