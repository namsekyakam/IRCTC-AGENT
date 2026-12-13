/**
 * Gentle haptic feedback through the Vibration API.
 * Works on Android browsers; iPhone Safari has no Vibration API, so every call quietly does nothing there.
 * Patterns are kept very short so they feel like a light tick, not a buzz.
 */
export type HapticKind = 'tap' | 'select' | 'success' | 'warning' | 'error';

const PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 8,
  select: 12,
  success: [12, 60, 18],
  warning: [20, 80, 20],
  error: [30, 60, 30, 60, 30],
};

const KEY = 'safarnama_haptics';
const listeners = new Set<() => void>();

export const hapticsSupported = (): boolean =>
  typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export const hapticsEnabled = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
};

export const setHapticsEnabled = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Storage blocked: the switch just won't be remembered.
  }
  listeners.forEach((fn) => fn());
  if (on) haptic('select');
};

export const onHapticsChange = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

let last = 0;
export const haptic = (kind: HapticKind = 'tap') => {
  if (!hapticsSupported() || !hapticsEnabled()) return;
  // Never stack vibrations: ignore calls that arrive within 40 ms of the previous one.
  const now = Date.now();
  if (now - last < 40) return;
  last = now;
  try {
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    // Some browsers throw before the first user tap; ignore.
  }
};
