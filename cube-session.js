// These dates use the same calendar as the first-party report's retention cohorts.
const utcDay = time => new Date(time).toISOString().slice(0, 10);
function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && utcDay(time) === value;
}
const uuidPattern = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;

export function randomId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

// Honor the same developer override and link handoff as the site's usage reports.
export function cubeTrafficType(win) {
  const url = new URL(win.location.href);
  const setting = url.searchParams.get('efn_dev');
  const bridge = new URLSearchParams(url.hash.slice(1));
  const bridged = bridge.get('efn_role') === 'developer';
  let developer = setting === '1' || (setting !== '0' && bridged);
  const roleKey = 'efn-traffic-role-v1';
  try {
    if (developer) win.localStorage.setItem(roleKey, 'developer');
    else if (setting === '0') win.localStorage.removeItem(roleKey);
    else developer = win.localStorage.getItem(roleKey) === 'developer';
  } catch { /* The explicit setting still applies for this visit. */ }
  if (setting === '1' || setting === '0' || bridge.has('efn_role') || bridge.has('efn_visitor')) {
    if (setting === '1' || setting === '0') url.searchParams.delete('efn_dev');
    if (bridge.has('efn_role') || bridge.has('efn_visitor')) {
      bridge.delete('efn_role');
      bridge.delete('efn_visitor');
      url.hash = bridge.toString();
    }
    try { win.history.replaceState(win.history.state, '', url.pathname + url.search + url.hash); } catch { /* Optional. */ }
  }
  const automated = win.navigator.webdriver === true || /HeadlessChrome|PhantomJS|Playwright|Puppeteer/i.test(win.navigator.userAgent || '');
  return developer || automated ? 'developer' : 'visitor';
}

// Separate development traffic and visitors, including when both use the same browser.
export async function registerVisit(win, startedAt, trafficType, signal) {
  const key = 'efn-cube-visits-v1-' + trafficType;
  const today = utcDay(startedAt);
  function update() {
    if (signal?.aborted) return null;
    const storage = win.localStorage;
    const raw = storage.getItem(key);
    let old;
    try { old = JSON.parse(raw); } catch { /* Start a fresh history. */ }
    const valid = old && uuidPattern.test(old.id) && validDay(old.firstDay) && validDay(old.lastDay)
      && old.firstDay <= old.lastDay && old.lastDay <= today
      && Number.isSafeInteger(old.visits) && old.visits >= 1 && old.visits < 1_000_000
      && (old.visits !== 1 || old.firstDay === old.lastDay);
    const firstDay = valid ? old.firstDay : today;
    const previousDay = valid ? old.lastDay : null;
    const previousReturnDay = valid && old.visits >= 2 ? old.lastDay : null;
    const visitNumber = valid ? old.visits + 1 : 1;
    const browserId = valid ? old.id : randomId();
    storage.setItem(key, JSON.stringify({id: browserId, firstDay, lastDay: today, visits: visitNumber}));
    return {browserId, firstDay, previousDay, previousReturnDay, visitNumber};
  }
  try {
    return win.navigator.locks ? await win.navigator.locks.request(key, signal ? {signal} : {}, update) : update();
  } catch { return null; }
}

export function createSession(sessionId, startedAt, trafficType, now) {
  const stats = {version: 1, sessionId, seq: 0, startedAt, trafficType, profile: null, shown: 0,
    solved: 0, wrong: 0, skipped: 0, activeMs: 0, levelChanges: 0, maxStreak: 0,
    rotations: 0, resets: 0, shares: 0};
  let since = null, current = null, streak = 0, dirty = true;
  const changedPuzzles = new Map();

  function tick() {
    if (since === null) return;
    const time = now();
    const delta = Math.max(0, time - since);
    since = time;
    if (!delta) return;
    stats.activeMs += delta;
    dirty = true;
    if (current?.status === 'open') {
      current.activeMs += delta;
      changedPuzzles.set(current.n, current);
    }
  }

  return {
    profile(value) { stats.profile = value; dirty = true; },
    active(enabled) {
      tick();
      since = enabled ? now() : null;
    },
    present(level) {
      tick();
      if (current?.status === 'open') {
        current.status = 'skipped';
        stats.skipped++;
        streak = 0;
        changedPuzzles.set(current.n, current);
      }
      if (current && current.level !== level) stats.levelChanges++;
      current = {n: ++stats.shown, level, status: 'open', wrong: 0, activeMs: 0};
      changedPuzzles.set(current.n, current);
      dirty = true;
    },
    answer(correct) {
      if (current?.status !== 'open') return;
      tick();
      if (correct) {
        current.status = 'solved';
        stats.solved++;
        if (!current.wrong) stats.maxStreak = Math.max(stats.maxStreak, ++streak);
      } else {
        current.wrong++;
        stats.wrong++;
        streak = 0;
      }
      changedPuzzles.set(current.n, current);
      dirty = true;
    },
    rotate() { stats.rotations++; dirty = true; },
    reset() { stats.resets++; dirty = true; },
    snapshot() {
      tick();
      if (!dirty) return null;
      dirty = false;
      stats.seq++;
      const puzzles = [...changedPuzzles.values()].map(p => ({...p, activeMs: Math.round(p.activeMs)}));
      changedPuzzles.clear();
      return {...stats, activeMs: Math.round(stats.activeMs), puzzles};
    },
  };
}
