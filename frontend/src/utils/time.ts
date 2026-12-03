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
