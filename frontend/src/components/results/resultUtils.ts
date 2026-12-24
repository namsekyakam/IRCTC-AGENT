import type { RouteItinerary, TrainLeg } from '../../types';

export const CLASS_NAMES: Record<string, string> = {
  '1A': 'AC First Class',
  '2A': 'AC 2 Tier',
  '3A': 'AC 3 Tier',
  '3E': 'AC 3 Economy',
  SL: 'Sleeper',
  CC: 'AC Chair Car',
  EC: 'Executive Chair Car',
  '2S': 'Second Sitting',
};

export const classLabel = (code: string): string =>
  code === 'ALL' ? 'All classes' : CLASS_NAMES[code] ? `${CLASS_NAMES[code]} (${code})` : code;

export type SeatKind = 'available' | 'rac' | 'waitlist' | 'closed' | 'unknown';

/**
 * Classifies a raw availability string from the source. Mirrors the backend parser:
 * waitlist codes are checked first because some statuses (e.g. "PQWL 6/AVAILABLE")
 * contain the word AVAILABLE while the berth is still waitlisted.
 */
export function classifySeat(raw: string | undefined | null): SeatKind {
  const s = (raw || '').toUpperCase().trim();
  if (!s) return 'unknown';
  if (/(GN|PQ|RL|CK|TQ|RS|DQ)?WL\s*-?\d/.test(s) || /\bWL\b/.test(s)) return 'waitlist';
  if (s.includes('REGRET') || s.includes('NOT AVAILABLE') || s.includes('CLOSED') || s.includes('DEPARTED')) return 'closed';
  if (s.includes('RAC')) return 'rac';
  if (/^AVAILABLE[-\s]?\d*$/.test(s) || s.startsWith('CURR_AVBL') || s.startsWith('AVL')) return 'available';
  return 'unknown';
}

export const SEAT_KIND_WORD: Record<SeatKind, string> = {
  available: 'Available',
  rac: 'RAC',
  waitlist: 'Waitlist',
  closed: 'Closed',
  unknown: 'Unknown',
};

/** Whole-day difference between two YYYY-MM-DD dates (b - a). Returns 0 if either is missing. */
export function dayDiff(a?: string, b?: string): number {
  if (!a || !b) return 0;
  const da = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  const db = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  if (Number.isNaN(da) || Number.isNaN(db)) return 0;
  return Math.round((db - da) / 86400000);
}

export function dayOffsetLabel(n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? 'Next day' : `+${n} days`;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseIso(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3]);
}

export function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "Fri, 05 Dec 2026" */
export function formatLongDate(iso: string): string {
  const d = parseIso(iso);
  if (!d) return iso || 'Not set';
  return `${DAY_NAMES[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "05 Dec" */
export function formatDayMonth(iso: string): string {
  const d = parseIso(iso);
  if (!d) return iso;
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}`;
}

export function weekday(iso: string): string {
  const d = parseIso(iso);
  return d ? DAY_NAMES[d.getDay()] : '';
}

/** Human "x min ago" from an ISO timestamp. */
export function timeAgo(iso: string | null | undefined, now: number): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const mins = Math.max(0, Math.floor((now - t) / 60000));
  if (mins < 1) return 'just now';
  if (mins === 1) return '1 min ago';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  return hrs === 1 ? '1 hour ago' : `${hrs} hours ago`;
}

export const legDep = (leg: TrainLeg): string => leg.dep_time_only || leg.departure.split(' ').pop() || '';
export const legArr = (leg: TrainLeg): string => leg.arr_time_only || leg.arrival.split(' ').pop() || '';

/** A one-physical-train itinerary (no change of train), vs one with a change of train. */
export const isChange = (it: RouteItinerary): boolean => it.type === '1_TRANSFER';

/** Sort key for departure: "YYYY-MM-DD HH:MM". */
export function depSortKey(it: RouteItinerary): string {
  const l = it.legs[0];
  if (!l) return '9999';
  return `${l.dep_date || '0000-00-00'} ${legDep(l) || '99:99'}`;
}

export function stationText(code: string, name?: string | null): string {
  return name ? `${code} · ${name}` : code;
}

/** The lowest positive fare for a class set, or null when no fare was supplied. */
export function lowestFare(fares: Record<string, number> | undefined): { fare: number; cls: string } | null {
  let best: { fare: number; cls: string } | null = null;
  Object.entries(fares || {}).forEach(([cls, f]) => {
    if (f > 0 && (!best || f < best.fare)) best = { fare: f, cls };
  });
  return best;
}

export const ddmmyyyy = (iso: string): string => {
  const p = iso.split('-');
  return p.length === 3 && p[0].length === 4 ? `${p[2]}${p[1]}${p[0]}` : iso.replace(/-/g, '');
};

export function classBookingLink(trainNo: string, iso: string, from: string, to: string, cls: string, quota: string): string {
  return `https://www.irctc.co.in/nget/booking?trainNo=${trainNo}&date=${ddmmyyyy(iso)}&from=${from}&to=${to}&class=${cls}&quota=${quota || 'GN'}`;
}

const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "1 January 2026" */
export function formatFullDate(iso?: string | null): string | null {
  const d = iso ? parseIso(iso) : null;
  if (!d) return null;
  return `${d.getDate()} ${FULL_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/**
 * Older API responses carry "04-Dec 12:20" style strings without a year. Derive the ISO date
 * from that day and month, taking the year from the searched journey date (rolling into the
 * next year for a December to January crossing). Returns undefined when it can't be parsed.
 */
export function isoFromDayMonth(raw: string | undefined, journeyIso: string): string | undefined {
  const m = /^(\d{1,2})-([A-Za-z]{3})/.exec((raw || '').trim());
  const j = parseIso(journeyIso);
  if (!m || !j) return undefined;
  const month = MONTHS.findIndex((x) => x.toLowerCase() === m[2].toLowerCase());
  if (month < 0) return undefined;
  let year = j.getFullYear();
  if (month < j.getMonth() - 6) year += 1; // e.g. journey 31 Dec, arrival 01 Jan
  if (month > j.getMonth() + 6) year -= 1;
  return toIso(new Date(year, month, +m[1]));
}

/** Fill missing dep_date / arr_date on legs from the formatted strings, when possible. */
export function withLegDates(it: RouteItinerary, journeyIso: string): RouteItinerary {
  if (it.legs.every((l) => l.dep_date && l.arr_date)) return it;
  return {
    ...it,
    legs: it.legs.map((l) => ({
      ...l,
      dep_date: l.dep_date || isoFromDayMonth(l.departure, journeyIso),
      arr_date: l.arr_date || isoFromDayMonth(l.arrival, journeyIso),
    })),
  };
}

/**
 * The itinerary as it stands for one class: with "3A" chosen, a confirmed Sleeper seat must
 * not make it look confirmed, and the fare must be the 3A fare.
 */
export function forClass(it: RouteItinerary, cls: string): RouteItinerary {
  if (cls === 'ALL' || !it.legs.length || !it.legs.every((l) => cls in (l.seats || {}))) return it;
  const kinds = it.legs.map((l) => classifySeat(l.seats[cls]));
  const fares = it.legs.map((l) => l.fares?.[cls] || 0);
  return {
    ...it,
    booking_confidence: kinds.every((k) => k === 'available')
      ? 'CONFIRMED'
      : kinds.some((k) => k === 'closed' || k === 'unknown')
      ? 'REGRET'
      : kinds.some((k) => k === 'waitlist')
      ? 'WAITLIST'
      : 'RAC',
    best_fare: fares.every((f) => f > 0) ? fares.reduce((a, b) => a + b, 0) : 0,
    best_fare_class: cls,
  };
}

/** Seats shown as Available on the itinerary (what the old "Confirmed" tab used). */
export const hasConfirmedSeats = (it: RouteItinerary): boolean => it.booking_confidence === 'CONFIRMED';

/** "JAIPUR - All Stations" → "Jaipur", "HAZRAT NIZAMUDDIN" → "Hazrat Nizamuddin". */
export function prettyStation(name?: string | null): string {
  if (!name) return '';
  return name
    .replace(/\s*-\s*all stations$/i, '')
    .toLowerCase()
    .replace(/(^|[\s(/.-])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
}

/** Compact availability text for a class tile: "AVAILABLE-0054" → "AVL 54", "RLWL15/WL4" → "WL 4". */
export function shortSeatStatus(raw?: string | null): string {
  const s = (raw || '').toUpperCase().trim();
  if (!s) return 'N/A';
  const avl = s.match(/^(CURR_AVBL|AVAILABLE|AVL)[-\s]?0*(\d+)/);
  if (avl) return `AVL ${avl[2] || ''}`.trim();
  if (/^AVAILABLE$/.test(s)) return 'AVL';
  // For "RLWL15/WL4" or "RAC 6/AVAILABLE" the part after the slash is the current status.
  const cur = s.includes('/') ? s.split('/').pop()!.trim() : s;
  if (cur === 'AVAILABLE') return s.split('/')[0].replace(/([A-Z])(\d)/g, '$1 $2');
  return cur
    .replace(/^(GN|PQ|RL|CK|TQ|RS|DQ)?WL\s*-?0*(\d+)/, 'WL $2')
    .replace(/^RAC\s*-?0*(\d+)/, 'RAC $1')
    .replace(/REGRET.*/, 'Regret')
    .replace(/NOT AVAILABLE/, 'N/A');
}

/** "Mon, 14 Dec" */
export function shortDate(iso?: string | null): string | null {
  const d = iso ? parseIso(iso) : null;
  if (!d) return null;
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

/**
 * ConfirmTkt's waitlist estimate ("78% Chance", "Low Chance") as short tile text.
 * This is their prediction from past bookings, passed through as-is; we never make one up.
 */
export function shortChance(pred?: string | null): string | null {
  if (!pred) return null;
  const pct = pred.match(/(\d{1,3})\s*%/);
  if (pct) return `${pct[1]}% chance`;
  if (/low/i.test(pred)) return 'Low chance';
  if (/high/i.test(pred)) return 'High chance';
  return null;
}

export const CHANCE_NOTE = "Waitlist chance is ConfirmTkt's estimate from past bookings, not a guarantee.";
