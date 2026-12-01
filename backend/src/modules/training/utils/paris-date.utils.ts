/** Time zone of the app's users: their calendar days are the ones that count. */
export const APP_TIME_ZONE = 'Europe/Paris';

const DAY_FORMAT = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

/** Calendar day (`YYYY-MM-DD`) of an instant, in Paris. */
export function toParisDate(instant: Date): string {
    const parts = DAY_FORMAT.formatToParts(instant);
    const part = (type: Intl.DateTimeFormatPartTypes): string =>
        parts.find((candidate) => candidate.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Current day (`YYYY-MM-DD`) in Paris. */
export function todayInParis(): string {
    return toParisDate(new Date());
}

/** A calendar day (`YYYY-MM-DD`) as the French read it: `dd/MM/yyyy`. */
export function frenchDay(day: string): string {
    const [year, month, date] = day.split('-');
    return `${date}/${month}/${year}`;
}

/** The same calendar day one year back (`YYYY-MM-DD`); 29 February falls back to the 28th. */
export function oneYearBefore(day: string): string {
    const [year, month, date] = day.split('-');
    const previousYear = `${Number(year) - 1}`.padStart(4, '0');
    return month === '02' && date === '29'
        ? `${previousYear}-02-28`
        : `${previousYear}-${month}-${date}`;
}
