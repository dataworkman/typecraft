const STORAGE_KEY = 'keyboard-flight-stats';
const MAX_ENTRIES = 20;
const ALLOWED_AGAIN = new Set(['', 'Absolutely', 'Maybe', 'Probably not']);

function canUseStorage() {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
}

function sanitizeStats(value) {
  if (!value || typeof value !== 'object') return null;
  const avg = Number(value.avg);
  const errors = Number(value.errors);
  if (!Number.isFinite(avg) || !Number.isFinite(errors)) return null;
  return {
    avg: Math.max(0, Math.round(avg)),
    errors: Math.max(0, Math.round(errors)),
    answered: Math.max(0, Math.round(Number(value.answered) || 0)),
    date: typeof value.date === 'string' ? value.date.slice(0, 40) : '',
  };
}

function sanitizeEntry(value) {
  if (!value || typeof value !== 'object') return null;
  const before = sanitizeStats(value.before);
  const after = sanitizeStats(value.after);
  if (!before || !after) return null;
  const again = typeof value.again === 'string' && ALLOWED_AGAIN.has(value.again) ? value.again : null;
  return {
    before,
    after,
    score: Math.max(0, Math.round(Number(value.score) || 0)),
    skipped: Math.max(0, Math.round(Number(value.skipped) || 0)),
    elapsed: Math.max(0, Math.round(Number(value.elapsed) || 0)),
    again,
    date: typeof value.date === 'string' ? value.date.slice(0, 40) : new Date().toISOString(),
  };
}

export function loadFlightLog() {
  if (!canUseStorage()) return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeEntry).filter(Boolean).slice(-MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function saveFlightResult(entry) {
  if (!canUseStorage()) return false;
  const clean = sanitizeEntry({ ...entry, again: entry?.again ?? null, date: entry?.date || new Date().toISOString() });
  if (!clean) return false;
  try {
    const prior = loadFlightLog();
    prior.push(clean);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prior.slice(-MAX_ENTRIES)));
    return true;
  } catch {
    return false;
  }
}

export function updateLastReplayAnswer(answer) {
  if (!canUseStorage()) return false;
  const cleanAnswer = typeof answer === 'string' && ALLOWED_AGAIN.has(answer) ? answer : '';
  try {
    const all = loadFlightLog();
    if (!all.length) return false;
    all[all.length - 1].again = cleanAnswer || null;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

export { STORAGE_KEY, MAX_ENTRIES };
