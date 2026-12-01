/**
 * Training seasons. By default a season runs from 1 September to 31 August (`Saison 2026-2027`).
 * A manual season replaces them from its start until its end, the next manual season or the
 * switch back to automatic seasons. Every date is a `YYYY-MM-DD` string: they compare as strings.
 */

/** Id of the pseudo-season that gathers every session. */
export const ALL_SEASONS_ID = 'all';

export interface TrainingSeason {
    /** ISO start date (`YYYY-MM-DD`). */
    id: string;
    name: string;
    /** Inclusive start date. */
    from: string;
    /** Exclusive end date, null while the season runs. */
    to: string | null;
    manual: boolean;
}

export interface ManualSeasonInput {
    name: string;
    startsOn: string;
    /** Inclusive end date, null when the season has no planned end. */
    endsOn: string | null;
}

interface SeasonPeriod {
    from: string;
    to: string | null;
}

const SEASON_START = '-09-01';

/** Year in which the school year containing this date started. */
function schoolYear(date: string): number {
    const year = Number(date.slice(0, 4));
    return date.slice(5) >= SEASON_START.slice(1) ? year : year - 1;
}

function schoolYearStart(date: string): string {
    return `${schoolYear(date)}${SEASON_START}`;
}

function nextSchoolYearStart(date: string): string {
    return `${schoolYear(date) + 1}${SEASON_START}`;
}

/** `date` moved by `days` days (negative to go back). */
export function addDays(date: string, days: number): string {
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + days);
    return next.toISOString().slice(0, 10);
}

function minDate(first: string | null, second: string | null): string | null {
    if (first === null) return second;
    if (second === null) return first;
    return first < second ? first : second;
}

function isEmpty(period: SeasonPeriod): boolean {
    return period.to !== null && period.to <= period.from;
}

/** Manual seasons started by `today`, oldest first, each cut by its end or by the next one. */
function manualSeasonPeriods(manualSeasons: ManualSeasonInput[], today: string): TrainingSeason[] {
    const started = manualSeasons
        // A season ending before it starts is refused by the API; never let it cut the previous one.
        .filter((season) => season.endsOn === null || season.endsOn >= season.startsOn)
        .filter((season) => season.startsOn <= today)
        .sort((first, second) => first.startsOn.localeCompare(second.startsOn));

    return started.map((season, index) => {
        const end = season.endsOn === null ? null : addDays(season.endsOn, 1);
        const next = index + 1 < started.length ? started[index + 1].startsOn : null;
        return {
            id: season.startsOn,
            name: season.name,
            from: season.startsOn,
            to: minDate(end, next),
            manual: true,
        };
    });
}

/** Periods from `start` onwards that no manual season covers. */
function uncoveredPeriods(start: string, manualSeasons: TrainingSeason[]): SeasonPeriod[] {
    const periods: SeasonPeriod[] = [];
    let cursor: string | null = start;
    for (const season of manualSeasons) {
        if (cursor === null) break;
        if (season.from > cursor) periods.push({ from: cursor, to: season.from });
        if (season.to === null) cursor = null;
        else if (season.to > cursor) cursor = season.to;
    }
    if (cursor !== null) periods.push({ from: cursor, to: null });
    return periods;
}

/** Cuts a period at each 1 September, keeping the pieces that start by `today`. */
function splitAtSchoolYears(period: SeasonPeriod, today: string): SeasonPeriod[] {
    const pieces: SeasonPeriod[] = [];
    let from = period.from;
    while (from <= today) {
        const cut = nextSchoolYearStart(from);
        if (period.to === null && cut > today) {
            // The running season: its end is not known yet.
            pieces.push({ from, to: null });
            break;
        }
        const to = minDate(cut, period.to) ?? cut;
        pieces.push({ from, to });
        if (to === period.to) break;
        from = to;
    }
    return pieces;
}

/** ` (n)` numbering at the end of a season name. */
export const SEASON_NUMBER_SUFFIX = / \((\d+)\)$/;

/** Number of a season name (1 without ` (n)`), null when it is not named after `base`. */
export function seasonNumber(name: string, base: string): number | null {
    if (name.replace(SEASON_NUMBER_SUFFIX, '') !== base) return null;
    return Number(SEASON_NUMBER_SUFFIX.exec(name)?.[1] ?? 1);
}

/** `base`, numbered ` (n)` from 2 on. */
export function numberedSeasonName(base: string, number: number): string {
    return number > 1 ? `${base} (${number})` : base;
}

/**
 * Automatic pieces named after their school year, numbered after every earlier season named after
 * it (manual ones included), and never with the name of a manual season.
 */
function automaticSeasons(
    periods: SeasonPeriod[],
    manualSeasons: TrainingSeason[],
    today: string,
): TrainingSeason[] {
    const automatic: TrainingSeason[] = [];
    const pieces = periods
        .flatMap((period) => splitAtSchoolYears(period, today))
        .filter((piece) => !isEmpty(piece));
    for (const piece of pieces) {
        const year = schoolYear(piece.from);
        const base = `Saison ${year}-${year + 1}`;
        const earlierNumbers = [...manualSeasons, ...automatic]
            .filter((season) => season.from < piece.from)
            .map((season) => seasonNumber(season.name, base))
            .filter((number) => number !== null);
        let number = Math.max(0, ...earlierNumbers) + 1;
        while (manualSeasons.some((season) => season.name === numberedSeasonName(base, number))) {
            number++;
        }
        automatic.push({
            id: piece.from,
            name: numberedSeasonName(base, number),
            from: piece.from,
            to: piece.to,
            manual: false,
        });
    }
    return automatic;
}

/**
 * Every season of a training, most recent first, none starting after `today`.
 *
 * @param firstSessionDate date of the first session played, null when nothing was played
 * @param manualSeasons manual seasons declared by the admin, in any order
 * @param today current date
 */
export function resolveSeasons(
    firstSessionDate: string | null,
    manualSeasons: ManualSeasonInput[],
    today: string,
): TrainingSeason[] {
    const manual = manualSeasonPeriods(manualSeasons, today).filter((season) => !isEmpty(season));
    // A first session dated in a later school year must not hide the current season.
    const currentStart = schoolYearStart(today);
    const firstStart = schoolYearStart(firstSessionDate ?? today);
    const automaticStart = firstStart < currentStart ? firstStart : currentStart;
    const start =
        manual.length > 0 && manual[0].from < automaticStart ? manual[0].from : automaticStart;
    const automatic = automaticSeasons(uncoveredPeriods(start, manual), manual, today);

    return [...manual, ...automatic].sort((first, second) => second.from.localeCompare(first.from));
}

/**
 * Season containing `date`. A date after every season falls in the newest one, a date before
 * every season in the oldest one. `seasons` must not be empty (`resolveSeasons` never is).
 */
export function findSeason(seasons: TrainingSeason[], date: string): TrainingSeason {
    const season = seasons.find(
        (candidate) => candidate.from <= date && (candidate.to === null || date < candidate.to),
    );
    if (season) return season;
    // Not contained: after every season (e.g. past the end of a manual season) or before them all.
    return date >= seasons[0].from ? seasons[0] : seasons[seasons.length - 1];
}

/** True when the training is back to (or still on) automatic seasons. */
export function isAutomatic(seasons: TrainingSeason[]): boolean {
    return seasons.length === 0 || !seasons[0].manual;
}
