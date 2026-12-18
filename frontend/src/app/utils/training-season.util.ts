import { TrainingSeasonDto } from 'src/app/store/training/training.models';
import { addDays, frenchDay } from './paris-date.util';

/** `seasonId` of the club ranking over every session of the training. */
export const ALL_SEASONS_ID = 'all';
export const ALL_SEASONS_LABEL = 'Toutes les séances';

export type SeasonStatus = 'ongoing' | 'ended' | 'upcoming';

export const SEASON_STATUS_LABELS: Record<SeasonStatus, string> = {
  ongoing: 'En cours',
  ended: 'Terminé',
  upcoming: 'À venir',
};

/** A season of the list and how far it is indented (0: first level, 1: inside another). */
export interface ArrangedSeason {
  season: TrainingSeasonDto;
  depth: 0 | 1;
}

/** Status of a season on `today` (Paris day, `YYYY-MM-DD`); `to` is exclusive. */
export function seasonStatus(season: TrainingSeasonDto, today: string): SeasonStatus {
  if (season.from > today) {
    return 'upcoming';
  }
  return season.to <= today ? 'ended' : 'ongoing';
}

/** `01/10/2026 → 15/12/2026`, plus ` · auto` / ` · perso` for the admin. */
export function seasonSubtitle(season: TrainingSeasonDto, admin: boolean): string {
  const period = `${frenchDay(season.from)} → ${frenchDay(addDays(season.to, -1))}`;
  if (!admin) {
    return period;
  }
  return `${period} · ${season.manual ? 'perso' : 'auto'}`;
}

/** True when `outer` holds `inner` entirely without having the very same dates. */
function contains(outer: TrainingSeasonDto, inner: TrainingSeasonDto): boolean {
  const sameDates = outer.from === inner.from && outer.to === inner.to;
  return !sameDates && outer.from <= inner.from && inner.to <= outer.to;
}

function spanOf(season: TrainingSeasonDto): number {
  return Date.parse(season.to) - Date.parse(season.from);
}

/** Most recent start first, then the later end, then the id (a stable order for twins). */
function byRecency(first: TrainingSeasonDto, second: TrainingSeasonDto): number {
  return (
    second.from.localeCompare(first.from) ||
    second.to.localeCompare(first.to) ||
    first.id.localeCompare(second.id)
  );
}

/**
 * Seasons in display order: each one goes under the smallest season that contains it entirely
 * (display only, nothing is stored), children and first-level seasons most recent first. Two
 * seasons with the same dates are not nested. Indentation stops at one level: what is deeper is listed at the same level.
 */
export function arrangeSeasons(seasons: TrainingSeasonDto[]): ArrangedSeason[] {
  const parentOf = new Map<string, TrainingSeasonDto>();
  for (const season of seasons) {
    const parent = seasons
      .filter((candidate) => contains(candidate, season))
      .sort(
        (first, second) => spanOf(first) - spanOf(second) || first.id.localeCompare(second.id),
      )[0];
    if (parent) {
      parentOf.set(season.id, parent);
    }
  }
  const childrenOf = new Map<string, TrainingSeasonDto[]>();
  for (const season of seasons) {
    const parent = parentOf.get(season.id);
    if (parent) {
      childrenOf.set(parent.id, [...(childrenOf.get(parent.id) ?? []), season]);
    }
  }

  const arranged: ArrangedSeason[] = [];
  const walk = (list: TrainingSeasonDto[], level: number): void => {
    for (const season of [...list].sort(byRecency)) {
      arranged.push({ season, depth: Math.min(level, 1) as 0 | 1 });
      walk(childrenOf.get(season.id) ?? [], level + 1);
    }
  };
  walk(
    seasons.filter((season) => !parentOf.has(season.id)),
    0,
  );
  return arranged;
}

/** Native select options of the seasons in tree order: name and status, indented if inside another. */
export function seasonSelectOptions(
  seasons: TrainingSeasonDto[],
  today: string,
): { value: string; label: string }[] {
  const indent = '   ';
  return arrangeSeasons(seasons).map(({ season, depth }) => ({
    value: season.id,
    label: `${indent.repeat(depth)}${season.name} · ${SEASON_STATUS_LABELS[seasonStatus(season, today)]}`,
  }));
}

/** Dates (`01/10/2026 → 15/12/2026`) of the season picked, shown under the select; null for all of them. */
export function seasonPeriodOf(seasons: TrainingSeasonDto[], seasonId: string): string | null {
  const season = seasons.find((candidate) => candidate.id === seasonId);
  return season ? seasonSubtitle(season, false) : null;
}
