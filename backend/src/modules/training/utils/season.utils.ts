/**
 * Training seasons. An automatic season runs from 1 September to 31 August (`Saison 2026-2027`)
 * and is always whole. A custom ("manual") season is declared by the admin with a name, a start
 * and an end; it may overlap automatic seasons and other custom seasons: a session counts in every
 * season whose period contains it. Every date is a `YYYY-MM-DD` string: they compare as strings.
 */

/** Id of the pseudo-season that gathers every session. */
export const ALL_SEASONS_ID = 'all';

export interface TrainingSeason {
    /** Start date (`YYYY-MM-DD`) of an automatic season, row uuid of a custom one. */
    id: string;
    name: string;
    /** Inclusive start date. */
    from: string;
    /** Exclusive end date. */
    to: string;
    manual: boolean;
}

export interface ManualSeasonInput {
    id: string;
    name: string;
    startsOn: string;
    /** Inclusive end date. */
    endsOn: string;
}

const SEASON_START = '-09-01';

/** Year in which the school year containing this date started. */
function schoolYear(date: string): number {
    const year = Number(date.slice(0, 4));
    return date.slice(5) >= SEASON_START.slice(1) ? year : year - 1;
}

/** `date` moved by `days` days (negative to go back). */
export function addDays(date: string, days: number): string {
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + days);
    return next.toISOString().slice(0, 10);
}

/** Automatic seasons from the school year of the first session to the current one. */
function automaticSeasons(firstSessionDate: string | null, today: string): TrainingSeason[] {
    const current = schoolYear(today);
    const first = Math.min(schoolYear(firstSessionDate ?? today), current);
    const seasons: TrainingSeason[] = [];
    for (let year = first; year <= current; year++) {
        const from = `${year}${SEASON_START}`;
        seasons.push({
            id: from,
            name: `Saison ${year}-${year + 1}`,
            from,
            to: `${year + 1}${SEASON_START}`,
            manual: false,
        });
    }
    return seasons;
}

/**
 * Every season of a training, most recent start first (the later end first on a tie): the
 * automatic ones from the first session's school year to the current one, plus every custom one
 * (future ones included).
 *
 * @param firstSessionDate date of the first session played, null when nothing was played
 * @param manualSeasons custom seasons declared by the admin, in any order
 * @param today current date
 */
export function resolveSeasons(
    firstSessionDate: string | null,
    manualSeasons: ManualSeasonInput[],
    today: string,
): TrainingSeason[] {
    const manual: TrainingSeason[] = manualSeasons.map((season) => ({
        id: season.id,
        name: season.name,
        from: season.startsOn,
        to: addDays(season.endsOn, 1),
        manual: true,
    }));
    return [...automaticSeasons(firstSessionDate, today), ...manual].sort(
        (first, second) =>
            second.from.localeCompare(first.from) || second.to.localeCompare(first.to),
    );
}

/**
 * Automatic season containing `date`. A date after every season falls in the newest automatic one,
 * a date before them all in the oldest one. `seasons` must hold an automatic season
 * (`resolveSeasons` always does).
 */
export function findSeason(seasons: TrainingSeason[], date: string): TrainingSeason {
    const automatic = seasons.filter((season) => !season.manual);
    const season = automatic.find((candidate) => candidate.from <= date && date < candidate.to);
    if (season) return season;
    return date >= automatic[0].from ? automatic[0] : automatic[automatic.length - 1];
}
