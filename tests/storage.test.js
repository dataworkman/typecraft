import { afterEach, describe, expect, it } from 'vitest';
import { STORAGE_KEY, loadFlightLog, saveFlightResult, updateLastReplayAnswer } from '../src/storage.js';

const memory = new Map();

function installStorage() {
  globalThis.localStorage = {
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: (key) => memory.delete(key),
  };
}

afterEach(() => {
  memory.clear();
});

describe('storage', () => {
  it('returns an empty log when storage is missing or corrupt', () => {
    installStorage();
    expect(loadFlightLog()).toEqual([]);
    localStorage.setItem(STORAGE_KEY, '{nope');
    expect(loadFlightLog()).toEqual([]);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ not: 'an array' }));
    expect(loadFlightLog()).toEqual([]);
  });

  it('saves a sanitized result and updates the replay answer', () => {
    installStorage();
    const ok = saveFlightResult({
      before: { avg: 900.4, errors: 2 },
      after: { avg: 700.2, errors: 1 },
      score: 420,
      skipped: 0,
      elapsed: 38,
    });
    expect(ok).toBe(true);
    expect(loadFlightLog()).toHaveLength(1);
    expect(updateLastReplayAnswer('Absolutely')).toBe(true);
    expect(loadFlightLog()[0].again).toBe('Absolutely');
    expect(updateLastReplayAnswer('<script>')).toBe(true);
    expect(loadFlightLog()[0].again).toBe(null);
  });
});
