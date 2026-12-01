/**
 * Calendar days of the club, read in Paris whatever the device's time zone. Every day is a
 * `YYYY-MM-DD` string: they compare as strings.
 */

const PARIS_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Paris calendar day of an instant (a `Date` or a full ISO date-time). */
export function parisDay(instant: Date | string): string {
  return PARIS_DAY.format(typeof instant === 'string' ? new Date(instant) : instant);
}

/** `day` moved by `days` days (negative to go back). */
export function addDays(day: string, days: number): string {
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

/** The same day one year back; 29 February falls back to the 28th. */
export function oneYearBefore(day: string): string {
  const [year, month, dayOfMonth] = day.split('-');
  const previousYear = `${Number(year) - 1}`.padStart(4, '0');
  return month === '02' && dayOfMonth === '29'
    ? `${previousYear}-02-28`
    : `${previousYear}-${month}-${dayOfMonth}`;
}

/** « 21/10/2026 » */
export function frenchDay(day: string): string {
  const [year, month, dayOfMonth] = day.slice(0, 10).split('-');
  return `${dayOfMonth}/${month}/${year}`;
}

/** The local `Date` a date picker shows for this day (midnight, device time). */
export function dayToLocalDate(day: string): Date {
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  return new Date(year, month - 1, dayOfMonth);
}

/** The day a date picker selected, read in device time (`toISOString` would shift it to UTC). */
export function localDateToDay(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const dayOfMonth = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${dayOfMonth}`;
}

/** Year in which the season (1 September → 31 August) containing this day started. */
export function schoolYear(day: string): number {
  const year = Number(day.slice(0, 4));
  return day.slice(5) >= '09-01' ? year : year - 1;
}
