import { describe, expect, it } from 'vitest';
import { averageMs, compareRuns, percentChange, statsForRun } from '../src/stats.js';

describe('stats', () => {
  it('averages times and never divides by zero', () => {
    expect(averageMs([])).toBe(0);
    expect(averageMs([100, 300])).toBe(200);
    expect(averageMs([Number.NaN, 50])).toBe(50);
    expect(statsForRun([], 0).avg).toBe(0);
  });

  it('guards percent change when the pre-flight average is missing', () => {
    expect(percentChange(0, 400)).toBe(0);
    expect(percentChange(1000, 750)).toBe(25);
    expect(percentChange(Number.NaN, 10)).toBe(0);
  });

  it('builds comparison cells from incomplete run data', () => {
    const result = compareRuns(null, { avg: 800, errors: 2 }, 120, 1);
    expect(result.delta).toBe(0);
    expect(result.cells[0][1]).toContain('0.80s');
    expect(result.cells[1][2]).toBe('2 MORE');
    expect(result.cells[2][1]).toBe('0120');
  });
});
