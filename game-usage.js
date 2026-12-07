import {cubeTrafficType} from './cube-session.js';

// Use the same tab-scoped session as the other activities on this site.
function getVisitId() {
  const key = 'efn-visit-id-v1';
  const fresh = () => globalThis.crypto?.randomUUID?.() ||
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  try {
    const existing = sessionStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9-]{8,80}$/.test(existing)) return existing;
    const id = fresh();
    sessionStorage.setItem(key, id);
    return id;
  } catch {
    return fresh();
  }
}

const visitId = getVisitId();
export const trafficType = cubeTrafficType(window);
const levels = {3: 'Easy', 4: 'Medium', 5: 'Hard', 7: 'Expert'};

function send(event, context = {}) {
  fetch('https://englishfornoar.co.il/api/analytics', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
    body: JSON.stringify({site: 'cube-count-3d', path: '/cube-count-3d/', pageKind: 'game', visitId, trafficType, event, context})
  }).catch(() => {}); // Playing also works offline or with analytics blocked.
}

export function puzzleStarted(size) { send('activity_start', {level: levels[size]}); }
export function puzzleSolved(size) { send('activity_complete', {level: levels[size]}); }

let visibleSince = document.visibilityState === 'visible' ? performance.now() : null;
function endVisiblePeriod() {
  if (visibleSince === null) return;
  const activeMs = Math.round(performance.now() - visibleSince);
  visibleSince = null;
  if (activeMs > 0) send('page_exit', {activeMs});
}
function trackVisibility() {
  if (document.visibilityState === 'visible') visibleSince ??= performance.now();
  else endVisiblePeriod();
}
document.addEventListener('visibilitychange', trackVisibility);
window.addEventListener('pagehide', endVisiblePeriod);
window.addEventListener('pageshow', trackVisibility);
send('page_view');
