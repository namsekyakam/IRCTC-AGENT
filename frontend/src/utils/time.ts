/** Converts any "HH:MM" 24-hour substring inside a formatted date/time string to 12-hour AM/PM. */
export function formatDisplayTime(raw: string, use12Hour: boolean): string {
  if (!raw || !use12Hour) return raw;
  return raw.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_match, h: string, m: string) => {
    const hour = parseInt(h, 10);
    const period = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${hour12}:${m} ${period}`;
  });
}

/** Local calendar date as YYYY-MM-DD (unlike toISOString, which uses UTC and is a day behind in India before 5:30 AM). */
export function localIsoDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Local date N days from today, as YYYY-MM-DD. */
export function localIsoDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localIsoDate(d);
}
