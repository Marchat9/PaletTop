import { TrainingSeasonDto } from 'src/app/store/training/training.models';
import { addDays, frenchDay, schoolYear } from './paris-date.util';

/** `seasonId` of the club ranking over every session of the training. */
export const ALL_SEASONS_ID = 'all';
export const ALL_SEASONS_LABEL = 'Toutes les séances';

export const AUTOMATIC_SEASONS_HINT = 'Saisons automatiques : du 1er septembre au 31 août.';

/** Explains the current season under the period select: automatic, or the manual one running. */
export function seasonHint(automatic: boolean, current: TrainingSeasonDto | null): string {
  if (automatic || !current) {
    return AUTOMATIC_SEASONS_HINT;
  }
  // `to` is exclusive: the season ends the day before.
  const end = current.to
    ? `, jusqu'au ${frenchDay(addDays(current.to, -1))}`
    : ', sans date de fin';
  return `Saison manuelle « ${current.name} » depuis le ${frenchDay(current.from)}${end}.`;
}

/** ` (n)` numbering at the end of a season name. */
const SEASON_NUMBER_SUFFIX = / \((\d+)\)$/;

/** Number of a season name (1 without ` (n)`), null when it is not named after `base`. */
function seasonNumber(name: string, base: string): number | null {
  if (name.replace(SEASON_NUMBER_SUFFIX, '') !== base) {
    return null;
  }
  return Number(SEASON_NUMBER_SUFFIX.exec(name)?.[1] ?? 1);
}

function numberedSeasonName(base: string, number: number): string {
  return number > 1 ? `${base} (${number})` : base;
}

function seasonNumbers(seasons: TrainingSeasonDto[], base: string): number[] {
  return seasons
    .map((season) => seasonNumber(season.name, base))
    .filter((number) => number !== null);
}

/**
 * Season containing `day` (mirrors the server): a day after every season falls in the newest one,
 * a day before them all in the oldest one.
 *
 * @param seasons every season, most recent first, never empty
 */
function seasonContaining(seasons: TrainingSeasonDto[], day: string): TrainingSeasonDto {
  const season = seasons.find(
    (candidate) => candidate.from <= day && (candidate.to === null || day < candidate.to),
  );
  if (season) {
    return season;
  }
  return day >= seasons[0].from ? seasons[0] : seasons[seasons.length - 1];
}

/**
 * Name of the automatic season that resumes today when the manual one running stops. The manual
 * season ends yesterday, or disappears when it only started today: an automatic season of the same
 * school year right before it then simply goes on. Otherwise a new piece of the school year starts,
 * numbered after every earlier season named after it, manual ones included
 * (`Saison 2026-2027 (2)`). Mirrors the server.
 *
 * @param seasons every season, most recent first, the running manual one first
 */
export function resumedAutomaticSeasonName(seasons: TrainingSeasonDto[], today: string): string {
  const year = schoolYear(today);
  const [running, previous] = seasons;
  const runningDeleted = !!running && running.from >= today;
  if (
    runningDeleted &&
    previous &&
    !previous.manual &&
    previous.to === running.from &&
    schoolYear(previous.from) === year
  ) {
    return previous.name;
  }
  const remaining = runningDeleted ? seasons.slice(1) : seasons;
  const base = `Saison ${year}-${year + 1}`;
  const earlier = remaining.filter((season) => season.from < today);
  // Every manual season left started before today: none can hold a later number.
  return numberedSeasonName(base, Math.max(0, ...seasonNumbers(earlier, base)) + 1);
}

/**
 * Name the server gives a manual season started on `startsOn` without a name: the season it
 * starts in, numbered after every season already named after it (`Saison 2026-2027 (2)`).
 *
 * @param seasons every season, most recent first, never empty
 */
export function defaultManualSeasonName(seasons: TrainingSeasonDto[], startsOn: string): string {
  const base = seasonContaining(seasons, startsOn).name.replace(SEASON_NUMBER_SUFFIX, '');
  return numberedSeasonName(base, Math.max(1, ...seasonNumbers(seasons, base)) + 1);
}
