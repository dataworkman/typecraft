export function finiteNumber(value, fallback = 0) {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function averageMs(times) {
  if (!Array.isArray(times) || times.length === 0) return 0;
  const valid = times.map((t) => finiteNumber(t, NaN)).filter((t) => Number.isFinite(t) && t >= 0);
  if (!valid.length) return 0;
  return Math.round(valid.reduce((sum, t) => sum + t, 0) / valid.length);
}

export function statsForRun(times, errors) {
  const safeTimes = Array.isArray(times) ? times.map((t) => Math.round(finiteNumber(t, 0))) : [];
  return {
    avg: averageMs(safeTimes),
    errors: Math.max(0, Math.round(finiteNumber(errors, 0))),
    answered: safeTimes.length,
    date: new Date().toISOString(),
    times: safeTimes,
  };
}

export function percentChange(before, after) {
  const start = finiteNumber(before, 0);
  const end = finiteNumber(after, 0);
  if (start <= 0) return 0;
  return Math.round(((start - end) / start) * 100);
}

export function formatSeconds(ms) {
  return `${(finiteNumber(ms, 0) / 1000).toFixed(2)}s`;
}

export function missDeltaLabel(beforeErrors, afterErrors) {
  const delta = finiteNumber(beforeErrors, 0) - finiteNumber(afterErrors, 0);
  if (delta > 0) return `${delta} FEWER`;
  if (delta < 0) return `${Math.abs(delta)} MORE`;
  return 'SAME';
}

export function speedDeltaLabel(delta) {
  const n = finiteNumber(delta, 0);
  if (n > 0) return `${n}% FASTER`;
  if (n < 0) return `${Math.abs(n)}% SLOWER`;
  return 'NO CHANGE';
}

export function compareRuns(before, after, score, skipped) {
  const beforeAvg = finiteNumber(before?.avg, 0);
  const afterAvg = finiteNumber(after?.avg, 0);
  const beforeErrors = finiteNumber(before?.errors, 0);
  const afterErrors = finiteNumber(after?.errors, 0);
  const delta = percentChange(beforeAvg, afterAvg);
  return {
    delta,
    cells: [
      ['AVERAGE FIND TIME', `${formatSeconds(beforeAvg)} → ${formatSeconds(afterAvg)}`, speedDeltaLabel(delta)],
      ['MISSES', `${beforeErrors} → ${afterErrors}`, missDeltaLabel(beforeErrors, afterErrors)],
      ['FLIGHT SCORE', String(Math.max(0, Math.round(finiteNumber(score, 0)))).padStart(4, '0'), `${Math.max(0, Math.round(finiteNumber(skipped, 0)))} SKIPPED IN FLIGHT`],
    ],
  };
}
