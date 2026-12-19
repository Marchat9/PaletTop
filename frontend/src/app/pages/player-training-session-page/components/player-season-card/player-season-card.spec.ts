import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TrainingMemberStatsDto } from 'src/app/store/training/training.models';
import { PlayerSeasonCard } from './player-season-card';

function buildStats(): TrainingMemberStatsDto {
  return {
    memberId: 'mb1',
    name: 'Jean Dubois',
    season: {
      id: '2026-09-01',
      name: 'Saison 2026-2027',
      from: '2026-09-01',
      to: '2027-09-01',
      manual: false,
    },
    seasons: [],
    clubRank: 2,
    clubSize: 12,
    clubTarget: null,
    badges: [
      { key: 'streak', tier: 0, value: 3, next: 5 },
      { key: 'social', tier: 1, value: 10, next: 15 },
      { key: 'unbeaten', tier: -1, value: 0, next: 1 },
    ],
    sessionsPlayed: 8,
    sessionsTotal: 8,
    played: 29,
    wins: 14,
    losses: 15,
    points: 236,
    pointsAgainst: 246,
    goalAverage: -10,
    bestStreak: 4,
    currentStreak: 2,
    form: [],
    partners: [],
    opponents: [],
    history: [],
  };
}

function setup(stats: TrainingMemberStatsDto) {
  const fixture = TestBed.createComponent(PlayerSeasonCard);
  fixture.componentRef.setInput('stats', stats);
  fixture.detectChanges();
  return { fixture, element: fixture.nativeElement as HTMLElement };
}

describe('PlayerSeasonCard', () => {
  it('shows the win rate, the goal-average, the current streak and the season', () => {
    const { element } = setup(buildStats());

    const values = [...element.querySelectorAll('.season-stat strong')].map((value) =>
      value.textContent?.trim(),
    );
    expect(values).toEqual(['48 %', '-10', '2']);
    expect(element.querySelector('.season-name')?.textContent?.trim()).toBe('Saison 2026-2027');
  });

  it('shows only the earned badges', () => {
    const { element } = setup(buildStats());

    expect(element.querySelectorAll('app-training-badge').length).toBe(2);
  });

  it('shows a dash for the win rate before any match, and a signed positive goal-average', () => {
    const { element } = setup({ ...buildStats(), played: 0, wins: 0, goalAverage: 4 });

    const values = [...element.querySelectorAll('.season-stat strong')].map((value) =>
      value.textContent?.trim(),
    );
    expect(values[0]).toBe('—');
    expect(values[1]).toBe('+4');
  });

  it('asks to open the statistics', () => {
    const { fixture, element } = setup(buildStats());
    const openStats = vi.fn();
    fixture.componentInstance.openStats.subscribe(openStats);

    element.querySelector<HTMLElement>('app-button .button')?.click();

    expect(openStats).toHaveBeenCalled();
  });
});
