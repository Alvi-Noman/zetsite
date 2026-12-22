// Days in the merchant's own time zone, for the dashboard and analytics.

export function cleanTimeZone(tz: unknown): string {
  if (typeof tz !== 'string' || tz.length > 64) return 'Asia/Dhaka';
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return 'Asia/Dhaka';
  }
}

/** YYYY-MM-DD in the merchant's time zone, matching Mongo's $dateToString. */
export function localDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function msSinceMidnight(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })
    .formatToParts(date)
    .reduce<Record<string, number>>((acc, p) => ({ ...acc, [p.type]: Number(p.value) }), {});
  return ((parts.hour * 60 + parts.minute) * 60 + parts.second) * 1000;
}
