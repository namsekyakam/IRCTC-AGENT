import type { WatchdogAlertItem } from '../types';

/** Seat alerts are kept in this browser only (nothing personal is stored on the server). */
const KEY = 'irctc_seat_alerts';

export function loadSeatAlerts(): WatchdogAlertItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list: WatchdogAlertItem[] = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveSeatAlerts(list: WatchdogAlertItem[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    // Storage full or blocked: alerts simply won't persist.
  }
  window.dispatchEvent(new Event('seat-alerts-changed'));
}

export function addSeatAlert(alert: WatchdogAlertItem): void {
  saveSeatAlerts([alert, ...loadSeatAlerts().filter((a) => a.id !== alert.id)]);
}

export function removeSeatAlert(id: string): void {
  saveSeatAlerts(loadSeatAlerts().filter((a) => a.id !== id));
}

/** Journey date (DD-MM-YYYY) has already passed. */
export function isAlertExpired(a: WatchdogAlertItem): boolean {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(a.doj || '');
  if (!m) return false;
  const d = new Date(+m[3], +m[2] - 1, +m[1], 23, 59);
  return d.getTime() < Date.now();
}
