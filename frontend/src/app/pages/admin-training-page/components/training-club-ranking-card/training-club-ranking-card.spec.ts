import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TrainingClubRankingDto } from 'src/app/store/training/training.models';
import { TRAINING_RANKING_LEGEND } from 'src/app/utils/leaderboard.util';
import { TrainingClubRankingCard } from './training-club-ranking-card';

const entry = (memberId: string, name: string, wins: number) => ({
  memberId,
  name,
  wins,
  losses: 2,
  points: 10 * wins,
  pointsAgainst: 20,
  goalAverage: 10 * wins - 20,
  sessionsPlayed: 3,
});

const automaticRanking: TrainingClubRankingDto = {
  seasons: [
    {
      id: '2026-09-01',
      name: 'Saison 2026-2027',
      from: '2026-09-01',
      to: '2027-09-01',
      manual: false,
    },
    {
      id: '2025-09-01',
      name: 'Saison 2025-2026',
      from: '2025-09-01',
      to: '2026-09-01',
      manual: false,
    },
  ],
  seasonId: '2026-09-01',
  sessionCount: 8,
  lastSessionDate: '2026-10-21',
  entries: [entry('M1', 'Julie', 5), entry('M2', 'Paul', 3)],
};

const manualRanking: TrainingClubRankingDto = {
  ...automaticRanking,
  seasons: [
    {
      id: '2026-11-15',
      name: "Saison d'hiver",
      from: '2026-11-15',
      to: '2027-09-01',
      manual: true,
    },
    ...automaticRanking.seasons,
  ],
  seasonId: '2026-11-15',
  sessionCount: 1,
  lastSessionDate: '2026-11-20',
};

function setup(ranking: TrainingClubRankingDto | null = automaticRanking) {
  const fixture = TestBed.createComponent(TrainingClubRankingCard);
  fixture.componentRef.setInput('ranking', ranking);
  fixture.componentRef.setInput('isLoading', false);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  return { fixture, card: fixture.componentInstance, element };
}

function buttonByText(element: HTMLElement, text: string): HTMLElement {
  const button = Array.from(element.querySelectorAll<HTMLElement>('app-button')).find((host) =>
    host.textContent?.includes(text),
  );
  if (!button) {
    throw new Error(`No button « ${text} »`);
  }
  return button.querySelector<HTMLElement>('.button')!;
}

describe('TrainingClubRankingCard', () => {
  it('shows the ranking legend', () => {
    const { element } = setup();

    expect(element.textContent).toContain(TRAINING_RANKING_LEGEND);
  });

  it('emits manageSeason from « Gérer les saisons » next to the period select', () => {
    const { card, element } = setup();
    const manageSeason = vi.fn();
    card.manageSeason.subscribe(manageSeason);

    const toolbar = element.querySelector('.toolbar')!;
    expect(toolbar.querySelector('app-input-select')).not.toBeNull();
    buttonByText(toolbar as HTMLElement, 'Gérer les saisons').click();

    expect(manageSeason).toHaveBeenCalled();
    expect(element.textContent).toContain(
      'Les saisons automatiques vont du 1er septembre au 31 août',
    );
  });

  it('lists a season included in another one indented under it, with its status, and shows the dates under the select', () => {
    const { element } = setup(manualRanking);

    const labels = Array.from(element.querySelectorAll('select option')).map(
      (option) => option.textContent ?? '',
    );
    expect(labels).toHaveLength(4);
    expect(labels[0].trim()).toMatch(/^Saison 2026-2027 · .+$/);
    expect(labels[1].trim()).toMatch(/^Saison d'hiver · .+$/);
    expect(labels[1]).toMatch(/^\s*\u00a0/);
    expect(labels[3].trim()).toBe('Toutes les séances');
    expect(element.querySelector('.period-dates')?.textContent?.trim()).toMatch(
      /^\d{2}\/\d{2}\/\d{4} → \d{2}\/\d{2}\/\d{4}$/,
    );
  });

  it('emits seasonChange with the selected season id', () => {
    const { card, element } = setup();
    const seasonChange = vi.fn();
    card.seasonChange.subscribe(seasonChange);

    const select = element.querySelector('select')!;
    const options = Array.from(select.options).map((option) => option.textContent?.trim());
    expect(options).toHaveLength(3);
    expect(options[0]).toContain('Saison 2026-2027');
    expect(options[1]).toContain('Saison 2025-2026');
    expect(options[2]).toBe('Toutes les séances');
    expect(select.value).toBe('2026-09-01');

    select.value = 'all';
    select.dispatchEvent(new Event('change'));

    expect(seasonChange).toHaveBeenCalledWith('all');
  });

  it('goes back to the season loaded when the new one failed to load', () => {
    const { fixture, element } = setup();
    const select = element.querySelector('select')!;

    select.value = '2025-09-01';
    select.dispatchEvent(new Event('change'));
    fixture.componentRef.setInput('isLoading', true);
    fixture.detectChanges();
    // The load failed: the previous ranking stays.
    fixture.componentRef.setInput('isLoading', false);
    fixture.detectChanges();

    expect(select.value).toBe('2026-09-01');
  });

  it('emits openStats with the member id on a row click', () => {
    const { card, element } = setup();
    const openStats = vi.fn();
    card.openStats.subscribe(openStats);

    const rows = element.querySelectorAll<HTMLElement>('tbody tr');
    rows[1].click();

    expect(openStats).toHaveBeenCalledWith('M2');
  });

  it('emits openStats with null from « Statistiques », and the exports', () => {
    const { card, element } = setup();
    const openStats = vi.fn();
    const exportPdf = vi.fn();
    const exportCsv = vi.fn();
    card.openStats.subscribe(openStats);
    card.exportPdf.subscribe(exportPdf);
    card.exportCsv.subscribe(exportCsv);

    buttonByText(element, 'Statistiques').click();
    buttonByText(element, 'PDF').click();
    buttonByText(element, 'CSV').click();

    expect(openStats).toHaveBeenCalledWith(null);
    expect(exportPdf).toHaveBeenCalled();
    expect(exportCsv).toHaveBeenCalled();
  });

  it('disables the exports and the statistics on an empty ranking', () => {
    const { card, element } = setup({ ...automaticRanking, entries: [] });
    const exportPdf = vi.fn();
    card.exportPdf.subscribe(exportPdf);

    buttonByText(element, 'PDF').click();

    expect(exportPdf).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Aucun match validé sur cette période.');
  });
});
