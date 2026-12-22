import { describe, expect, it } from 'vitest';
import {
  MISSION,
  PASS_RADIUS,
  cueScore,
  formatScore,
  gateAligned,
  gateCenterFor,
  gateDepthFor,
  hintOpacity,
  shuffleKeys,
  steerHint,
} from '../src/course.js';

describe('course', () => {
  it('builds a 38-cue mission that uses every flight key', () => {
    expect(MISSION).toHaveLength(38);
    const used = new Set(MISSION.map((step) => step.key));
    expect([...used].sort()).toEqual(['B', 'D', 'F', 'L', 'R', 'S', 'U']);
  });

  it('places directional rings on the matching axis', () => {
    expect(gateCenterFor('U').y).toBeGreaterThan(gateCenterFor('D').y);
    expect(gateCenterFor('L').x).toBeLessThan(0);
    expect(gateCenterFor('R').x).toBeGreaterThan(0);
    expect(gateDepthFor('F')).toBeLessThan(0);
    expect(gateDepthFor('B')).toBeGreaterThan(0);
  });

  it('counts a pass only when the plane is inside the ring and depth window', () => {
    expect(gateAligned(0, 0, 0)).toBe(true);
    expect(gateAligned(PASS_RADIUS, 0, 0)).toBe(true);
    expect(gateAligned(PASS_RADIUS + 0.01, 0, 0)).toBe(false);
    expect(gateAligned(0, 0, 1.41)).toBe(false);
    expect(gateAligned(Number.NaN, 0, 0)).toBe(false);
  });

  it('names the keys needed to line up with a waiting ring', () => {
    expect(steerHint(2, 2, -3)).toBe('R + U + F');
    expect(steerHint(0, 0, 0)).toBe('HOLD POSITION');
  });

  it('keeps hint opacity readable as the streak grows', () => {
    expect(hintOpacity(0, false)).toBe(1);
    expect(hintOpacity(12, false)).toBeGreaterThanOrEqual(0.45);
    expect(hintOpacity(12, true)).toBe(1);
  });

  it('scores combos without NaN and pads the HUD score', () => {
    expect(cueScore(1)).toBe(100);
    expect(cueScore(3)).toBe(114);
    expect(cueScore(Number.NaN)).toBe(100);
    expect(formatScore(60)).toBe('0060');
    expect(formatScore(Number.NaN)).toBe('0000');
  });

  it('shuffles a copy of the key deck', () => {
    const deck = shuffleKeys(['U', 'D', 'F'], () => 0);
    expect(deck).toHaveLength(3);
    expect(new Set(deck)).toEqual(new Set(['U', 'D', 'F']));
  });
});
