import { describe, expect, it } from 'vitest';
import {
  classifyFlightKey,
  classifyTestKey,
  hasSystemModifier,
  isPauseKey,
  keyFromEvent,
} from '../src/input.js';

describe('input', () => {
  it('normalizes letter keys from event.key or event.code', () => {
    expect(keyFromEvent({ key: 'u' })).toBe('U');
    expect(keyFromEvent({ key: 'U' })).toBe('U');
    expect(keyFromEvent({ key: 'Dead', code: 'KeyS' })).toBe('S');
    expect(keyFromEvent({ key: 'Shift' })).toBe('Shift');
  });

  it('ignores system modifiers and recognizes pause keys', () => {
    expect(hasSystemModifier({ ctrlKey: true })).toBe(true);
    expect(hasSystemModifier({ key: 'u' })).toBe(false);
    expect(isPauseKey({ key: 'Escape' })).toBe(true);
    expect(isPauseKey({ key: 'p' })).toBe(true);
    expect(isPauseKey({ key: 'u' })).toBe(false);
  });

  it('treats any wrong letter as a miss during the no-hints check', () => {
    expect(classifyTestKey('U', 'U')).toBe('correct');
    expect(classifyTestKey('Q', 'U')).toBe('wrong');
    expect(classifyTestKey('Shift', 'U')).toBe('ignore');
  });

  it('separates cue keys, steering, and unrelated letters in flight', () => {
    expect(classifyFlightKey('U', 'U', false)).toBe('correct');
    expect(classifyFlightKey('D', 'U', false)).toBe('steer');
    expect(classifyFlightKey('Q', 'U', false)).toBe('wrong');
    expect(classifyFlightKey('U', 'U', true)).toBe('steer-or-repeat');
  });
});
