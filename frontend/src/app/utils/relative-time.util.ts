const MILLISECONDS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const MILLISECONDS_PER_DAY = 86_400_000;

/** Whole minutes between a past date and `now` (0 for a date in the future). */
export function minutesSince(date: string, now: Date): number {
  return Math.max(
    0,
    Math.floor((now.getTime() - new Date(date).getTime()) / MILLISECONDS_PER_MINUTE),
  );
}

/** « 12 min », « 3 h », « 4 j »: the largest whole unit; « moins d'une minute » under a minute. */
export function elapsedLabel(date: string, now: Date): string {
  const minutes = minutesSince(date, now);
  if (minutes < 1) return "moins d'une minute";
  if (minutes < MINUTES_PER_HOUR) return `${minutes} min`;
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  if (hours < HOURS_PER_DAY) return `${hours} h`;
  return `${Math.floor(hours / HOURS_PER_DAY)} j`;
}

/** Whole calendar days between a past date and `now` (0 on the same day), in local time. */
export function daysSince(date: string, now: Date): number {
  const start = new Date(date);
  const startDay = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((today - startDay) / MILLISECONDS_PER_DAY));
}

/** « à l'instant », « il y a 12 min », « il y a 3 h », « il y a 4 j ». */
export function relativeTimeLabel(date: string, now: Date): string {
  return minutesSince(date, now) < 1 ? "à l'instant" : `il y a ${elapsedLabel(date, now)}`;
}
