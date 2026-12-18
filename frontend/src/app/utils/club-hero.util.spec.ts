import { describe, expect, it } from 'vitest';
import {
  TrainingFormPointDto,
  TrainingMemberStatsDto,
  TrainingSessionLineDto,
} from '../store/training/training.models';
import { bestSessionRank, clubFormDots, clubGoal } from './club-hero.util';

function point(wins: number, losses: number, rank: number | null = 1): TrainingFormPointDto {
  return { sessionCode: 'S', date: '2026-12-01', rank, of: 8, wins, losses };
}

function stats(overrides: Partial<TrainingMemberStatsDto>): TrainingMemberStatsDto {
  return {
    clubRank: 2,
    wins: 10,
    goalAverage: 20,
    clubTarget: { rank: 1, wins: 12, goalAverage: 30 },
    ...overrides,
  } as TrainingMemberStatsDto;
}

describe('clubFormDots', () => {
  it('maps win, loss, draw and absent', () => {
    expect(clubFormDots([point(3, 1), point(1, 3), point(2, 2), point(0, 0, null)])).toEqual([
      'win',
      'loss',
      'draw',
      'absent',
    ]);
  });

  it('keeps only the last 5 sessions, oldest first', () => {
    const form = [point(0, 1), point(0, 2), point(1, 0), point(2, 0), point(3, 0), point(4, 0)];

    expect(clubFormDots(form)).toEqual(['loss', 'win', 'win', 'win', 'win']);
  });

  it('returns fewer dots for a short history', () => {
    expect(clubFormDots([point(1, 0)])).toEqual(['win']);
    expect(clubFormDots([])).toEqual([]);
  });

  it('takes the number of dots as a parameter', () => {
    expect(clubFormDots([point(1, 0), point(0, 1), point(2, 1)], 2)).toEqual(['loss', 'win']);
  });
});

describe('clubGoal', () => {
  it('catches up with the wins gap', () => {
    expect(clubGoal(stats({}))).toEqual({
      kind: 'catch-up',
      targetRank: 1,
      winsGap: 2,
      pointsGap: 0,
      progress: 10 / 12,
    });
  });

  it('compares the goal average when the wins are equal', () => {
    const goal = clubGoal(stats({ clubTarget: { rank: 1, wins: 10, goalAverage: 26 } }));

    expect(goal).toMatchObject({ kind: 'goal-average', winsGap: 0, pointsGap: 6, progress: 1 });
  });

  it('is a lead for the first place, counted in wins', () => {
    const goal = clubGoal(stats({ clubRank: 1, clubTarget: { rank: 2, wins: 7, goalAverage: 5 } }));

    expect(goal).toMatchObject({ kind: 'lead', targetRank: 2, winsGap: 3 });
  });

  it('is null without a target or without a rank', () => {
    expect(clubGoal(stats({ clubTarget: null }))).toBeNull();
    expect(clubGoal(stats({ clubRank: null }))).toBeNull();
  });

  it('caps the progress at 1 and handles a target without any win', () => {
    expect(
      clubGoal(stats({ wins: 20, clubTarget: { rank: 1, wins: 12, goalAverage: 0 } }))?.progress,
    ).toBe(1);
    expect(
      clubGoal(stats({ wins: 0, clubTarget: { rank: 1, wins: 0, goalAverage: 4 } }))?.progress,
    ).toBe(1);
  });
});

describe('bestSessionRank', () => {
  const line = (rank: number) => ({ rank }) as TrainingSessionLineDto;

  it('returns the smallest rank', () => {
    expect(bestSessionRank([line(4), line(2), line(5)])).toBe(2);
  });

  it('is null for an empty history', () => {
    expect(bestSessionRank([])).toBeNull();
  });
});
