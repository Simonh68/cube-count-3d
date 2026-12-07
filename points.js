export const POINTS_PER_SOLVE = 10;
const storageKey = 'efn-cube-points-v1';

export function createScore(win = window) {
  const listeners = new Set();
  let saved = 0;
  let unsaved = 0;

  function readSaved() {
    try {
      const points = Number(win.localStorage.getItem(storageKey));
      return points >= 0 && Number.isSafeInteger(points + POINTS_PER_SOLVE) &&
        points % POINTS_PER_SOLVE === 0 ? points : 0;
    } catch {
      return saved;
    }
  }

  saved = readSaved();
  const total = () => saved + unsaved;
  function notify() {
    for (const listener of listeners) listener(total());
  }

  function award() {
    saved = readSaved();
    unsaved += POINTS_PER_SOLVE;
    const points = total();
    try {
      win.localStorage.setItem(storageKey, String(points));
      saved = points;
      unsaved = 0;
    } catch { /* Keep this tab's awards, including if storage becomes writable later. */ }
    return points;
  }

  win.addEventListener('storage', event => {
    if (event.key !== storageKey && event.key !== null) return;
    const previous = total();
    saved = readSaved();
    if (previous !== total()) notify();
  });

  return {
    total,
    subscribe(listener) {
      listeners.add(listener);
      listener(total());
      return () => listeners.delete(listener);
    },
    async add() {
      let points;
      try {
        const locks = win.navigator?.locks;
        points = locks ? await locks.request(storageKey, award) : award();
      } catch { points = award(); }
      notify();
      return points;
    },
  };
}
