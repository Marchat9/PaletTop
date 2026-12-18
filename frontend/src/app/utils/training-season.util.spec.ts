import { describe, expect, it } from 'vitest';
import { TrainingSeasonDto } from 'src/app/store/training/training.models';
import {
  arrangeSeasons,
  SEASON_STATUS_LABELS,
  seasonPeriodOf,
  seasonSelectOptions,
  seasonStatus,
  seasonSubtitle,
} from './training-season.util';

const season = (
  id: string,
  name: string,
  from: string,
  to: string,
  manual: boolean,
): TrainingSeasonDto => ({ id, name, from, to, manual });

const AUTO_2026 = season('2026-09-01', 'Saison 2026-2027', '2026-09-01', '2027-09-01', false);
const AUTO_2025 = season('2025-09-01', 'Saison 2025-2026', '2025-09-01', '2026-09-01', false);
const WINTER = season('u1', 'Janv 27 – champ interne', '2027-01-04', '2027-02-01', true);
const CHRISTMAS = season('u2', 'Tournoi de Noël', '2026-12-19', '2026-12-25', true);
const AUTUMN = season('u3', 'Champ interne automne', '2026-10-01', '2026-12-16', true);

const TODAY = '2026-12-17';

describe('arrangeSeasons', () => {
  it('puts a season under the season that contains it, children most recent first', () => {
    const arranged = arrangeSeasons([WINTER, AUTO_2026, CHRISTMAS, AUTUMN, AUTO_2025]);

    expect(arranged.map((item) => [item.season.name, item.depth])).toEqual([
      ['Saison 2026-2027', 0],
      ['Janv 27 – champ interne', 1],
      ['Tournoi de Noël', 1],
      ['Champ interne automne', 1],
      ['Saison 2025-2026', 0],
    ]);
  });

  it('lists two seasons with identical dates side by side, neither under the other', () => {
    const first = season('a', 'Copie A', '2026-10-01', '2026-11-01', true);
    const second = season('b', 'Copie B', '2026-10-01', '2026-11-01', true);

    const arranged = arrangeSeasons([first, second, AUTO_2026]);

    expect(arranged.map((item) => [item.season.id, item.depth])).toEqual([
      ['2026-09-01', 0],
      ['a', 1],
      ['b', 1],
    ]);
  });

  it('puts a season under the smallest container and keeps a single level of indentation', () => {
    const outer = season('o', 'Mois', '2026-10-01', '2026-11-01', true);
    const week = season('w', 'Semaine', '2026-10-05', '2026-10-12', true);
    const day = season('d', 'Jour', '2026-10-06', '2026-10-07', true);

    const arranged = arrangeSeasons([AUTO_2026, outer, week, day]);

    expect(arranged.map((item) => [item.season.id, item.depth])).toEqual([
      ['2026-09-01', 0],
      ['o', 1],
      ['w', 1],
      ['d', 1],
    ]);
  });

  it('keeps at the first level a season that overlaps another without being inside it', () => {
    const straddling = season('s', 'À cheval', '2026-08-15', '2026-09-15', true);

    const arranged = arrangeSeasons([AUTO_2026, AUTO_2025, straddling]);

    expect(arranged.every((item) => item.depth === 0)).toBe(true);
    expect(arranged.map((item) => item.season.id)).toEqual(['2026-09-01', 's', '2025-09-01']);
  });
});

describe('seasonStatus', () => {
  it('is ongoing when the season contains today, automatic or custom', () => {
    expect(seasonStatus(AUTO_2026, TODAY)).toBe('ongoing');
    expect(seasonStatus(AUTUMN, '2026-12-15')).toBe('ongoing');
  });

  it('is ended once the exclusive end is reached', () => {
    expect(seasonStatus(AUTO_2025, TODAY)).toBe('ended');
    expect(seasonStatus(AUTUMN, TODAY)).toBe('ended');
  });

  it('is upcoming before the start', () => {
    expect(seasonStatus(WINTER, TODAY)).toBe('upcoming');
    expect(seasonStatus(CHRISTMAS, TODAY)).toBe('upcoming');
  });

  it('has a French label per status', () => {
    expect(SEASON_STATUS_LABELS).toEqual({
      ongoing: 'En cours',
      ended: 'Terminé',
      upcoming: 'À venir',
    });
  });
});

describe('seasonSubtitle', () => {
  it('shows the inclusive end, and the type for the admin only', () => {
    expect(seasonSubtitle(AUTUMN, false)).toBe('01/10/2026 → 15/12/2026');
    expect(seasonSubtitle(AUTUMN, true)).toBe('01/10/2026 → 15/12/2026 · perso');
    expect(seasonSubtitle(AUTO_2026, true)).toBe('01/09/2026 → 31/08/2027 · auto');
  });
});

describe('seasonSelectOptions', () => {
  it('labels a season with its name and status only, indented when nested', () => {
    const labels = seasonSelectOptions([AUTO_2026, CHRISTMAS], TODAY).map((option) => option.label);

    expect(labels).toEqual([
      'Saison 2026-2027 · En cours',
      '\u00a0\u00a0\u00a0Tournoi de Noël · À venir',
    ]);
  });
});

describe('seasonPeriodOf', () => {
  it('gives the dates of the season picked, nothing for all of them', () => {
    expect(seasonPeriodOf([AUTUMN], 'u3')).toBe('01/10/2026 → 15/12/2026');
    expect(seasonPeriodOf([AUTUMN], 'all')).toBeNull();
  });
});
