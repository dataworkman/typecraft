import { isLetterKey } from './course.js';

export function keyFromEvent(event) {
  if (!event) return '';
  if (typeof event.key === 'string' && /^[a-z]$/i.test(event.key)) return event.key.toUpperCase();
  if (typeof event.code === 'string' && /^Key[A-Z]$/.test(event.code)) return event.code.slice(3);
  if (typeof event.key === 'string' && event.key.length === 1) return event.key.toUpperCase();
  return typeof event.key === 'string' ? event.key : '';
}

export function hasSystemModifier(event) {
  return Boolean(event?.ctrlKey || event?.metaKey || event?.altKey);
}

export function isPauseKey(event) {
  const key = event?.key;
  return key === 'Escape' || key === 'p' || key === 'P';
}

export function isHelpKey(key) {
  return key === '?' || key === '/';
}

export function shouldIgnoreTypingTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}

export function classifyFlightKey(key, expected, cueAccepted) {
  if (!isLetterKey(key)) return 'ignore';
  if (key === expected) return cueAccepted ? 'steer-or-repeat' : 'correct';
  if (isLetterKey(key) && !['U', 'D', 'F', 'B', 'L', 'R', 'S'].includes(key)) return 'wrong';
  return 'steer';
}

export function classifyTestKey(key, expected) {
  if (!isLetterKey(key)) return 'ignore';
  return key === expected ? 'correct' : 'wrong';
}
