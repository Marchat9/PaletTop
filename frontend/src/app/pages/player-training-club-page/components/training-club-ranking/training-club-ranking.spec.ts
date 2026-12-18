import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TrainingClubRankingDto } from 'src/app/store/training/training.models';
import { TRAINING_RANKING_LEGEND } from 'src/app/utils/leaderboard.util';
import { TrainingClubRanking } from './training-club-ranking';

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

const RANKING: TrainingClubRankingDto = {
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

function setup(ranking: TrainingClubRankingDto | null = RANKING, isLoading = false) {
  const fixture = TestBed.createComponent(TrainingClubRanking);
  fixture.componentRef.setInput('ranking', ranking);
  fixture.componentRef.setInput('isLoading', isLoading);
  fixture.componentRef.setInput('memberId', 'M2');
  fixture.detectChanges();
  return { fixture, element: fixture.nativeElement as HTMLElement };
}

describe('TrainingClubRanking', () => {
  it('shows the ranking legend and the members', () => {
    const { element } = setup();

    expect(element.textContent).toContain(TRAINING_RANKING_LEGEND);
    expect(element.textContent).toContain('Julie');
    expect(element.textContent).toContain('Paul');
  });

  it('lists the seasons and the all-sessions option', () => {
    const { element } = setup();

    const select = element.querySelector('select')!;
    const options = Array.from(select.options).map((option) => option.textContent?.trim());
    expect(options).toHaveLength(3);
    expect(options[0]).toContain('Saison 2026-2027');
    expect(options[1]).toContain('Saison 2025-2026');
    expect(options[2]).toBe('Toutes les séances');
    expect(select.value).toBe('2026-09-01');
  });

  it('emits seasonChange with the picked id', () => {
    const { fixture, element } = setup();
    const seasonChange = vi.fn();
    fixture.componentInstance.seasonChange.subscribe(seasonChange);

    const select = element.querySelector('select')!;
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

    expect(element.querySelector('select')!.value).toBe('2026-09-01');
  });

  it('highlights the row of the player', () => {
    const { element } = setup();

    const highlighted = element.querySelectorAll('.is-highlighted');
    expect(highlighted.length).toBeGreaterThan(0);
    expect(highlighted[0].textContent).toContain('Paul');
  });

  it('shows the empty label without entries', () => {
    const { element } = setup({ ...RANKING, entries: [] });

    expect(element.textContent).toContain('Aucun match validé sur cette période.');
  });
});
