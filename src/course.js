export const CONTROL = {
  U: { action: 'CLIMB', verb: 'CLIMB', hint: 'Find U to lift your wings', title: 'Climb through the sunrise gate', color: 0x8ff1cb },
  D: { action: 'DESCEND', verb: 'DESCEND', hint: 'Find D to dip below the clouds', title: 'Dive under the cloud shelf', color: 0x9cd9ff },
  F: { action: 'FLY FORWARD', verb: 'FORWARD', hint: 'Hold F to fly forward', title: 'Fly forward to the checkpoint', color: 0xffc274 },
  B: { action: 'FLY BACKWARD', verb: 'BACKWARD', hint: 'Hold B to fly backward', title: 'Back up to the checkpoint', color: 0xffaa91 },
  L: { action: 'FLY LEFT', verb: 'LEFT', hint: 'Hold L to fly left', title: 'Fly left around the marker', color: 0xc2adff },
  R: { action: 'FLY RIGHT', verb: 'RIGHT', hint: 'Hold R to fly right', title: 'Fly right around the marker', color: 0xf3a2cb },
  S: { action: 'SHOOT', verb: 'SHOOT', hint: 'Find S to tag the drone', title: 'Tag the training drone', color: 0xffdf86 },
};

export const KEYS = Object.keys(CONTROL);
export const STEER_KEYS = ['U', 'D', 'L', 'R', 'F', 'B'];
export const LETTER_RE = /^[A-Z]$/;

const INTRO_KEYS = ['U', 'D', 'L', 'R', 'F', 'B', 'U', 'D'];
const MIX_KEYS = ['F', 'B', 'U', 'D', 'F', 'B', 'D', 'F'];
const BANK_KEYS = ['L', 'R', 'U', 'L', 'D', 'R', 'F', 'L', 'R', 'B'];
const FINAL_KEYS = ['S', 'U', 'R', 'S', 'L', 'F', 'B', 'D', 'S', 'L', 'R', 'U'];

export const MISSION = [
  ...INTRO_KEYS.map((key) => ({ key, stage: 'STAGE 01 · GETTING AIRBORNE' })),
  ...MIX_KEYS.map((key) => ({ key, stage: 'STAGE 02 · FLY IN DEPTH' })),
  ...BANK_KEYS.map((key) => ({ key, stage: 'STAGE 03 · FOLLOW THE WIND' })),
  ...FINAL_KEYS.map((key) => ({ key, stage: 'STAGE 04 · OPEN SKY' })),
];

export const RING = { radius: 3.6, tube: 0.2 };
export const PASS_RADIUS = RING.radius + RING.tube;
export const DEPTH_TOLERANCE = 1.4;
export const STOP_Z = 0;
export const GATE_START_Z = -34;

export function isLetterKey(key) {
  return typeof key === 'string' && LETTER_RE.test(key);
}

export function isControlKey(key) {
  return KEYS.includes(key);
}

export function isSteerKey(key) {
  return STEER_KEYS.includes(key);
}

export function shuffleKeys(keys = KEYS, random = Math.random) {
  const deck = [...keys];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function gateCenterFor(key) {
  return {
    x: key === 'L' ? -5.2 : key === 'R' ? 5.2 : 0,
    y: key === 'U' ? 4.6 : key === 'D' ? -4 : 0.4,
  };
}

// Keep depth checkpoints comfortably inside the plane's steering bounds.
export function gateDepthFor(key) {
  return key === 'F' ? -8 : key === 'B' ? 8 : STOP_Z;
}

export function gateAligned(dx, dy, dz, passRadius = PASS_RADIUS, depthTol = DEPTH_TOLERANCE) {
  if (![dx, dy, dz, passRadius, depthTol].every(Number.isFinite)) return false;
  return Math.hypot(dx, dy) <= passRadius && Math.abs(dz) <= depthTol;
}

export function steerHint(dx, dy, dz, depthTol = DEPTH_TOLERANCE) {
  const parts = [];
  if (dx < -0.8) parts.push('L');
  if (dx > 0.8) parts.push('R');
  if (dy > 0.8) parts.push('U');
  if (dy < -0.8) parts.push('D');
  if (Math.abs(dz) > depthTol) parts.push(dz < 0 ? 'F' : 'B');
  return parts.length ? parts.join(' + ') : 'HOLD POSITION';
}

export function hintOpacity(goodStreak, helpPinned) {
  if (helpPinned || goodStreak < 3) return 1;
  return Math.max(0.45, 1 - (goodStreak - 2) * 0.14);
}

export function cueScore(goodStreak) {
  const streak = Number.isFinite(goodStreak) ? Math.max(0, goodStreak) : 0;
  return 100 + Math.max(0, streak - 1) * 7;
}

export function formatScore(score) {
  const n = Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0;
  return String(n).padStart(4, '0');
}
