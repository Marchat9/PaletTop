import { describe, expect, it } from 'vitest';
import { TrainingClubViewDto, TrainingClubViewSessionDto } from '../store/training/training.models';
import { findClubViewSession, groupSessionsByMonth, sessionOutcome } from './club-view.util';

const line = (code: string): TrainingClubViewSessionDto => ({
  code,
  name: null,
  date: '2026-12-01T18:00:00.000Z',
  status: 'CLOSED',
  participantsCount: 4,
  participated: true,
  participantCode: `P${code}`,
  result: null,
});

const view = (sessions: string[], focus: string | null = null): TrainingClubViewDto => ({
  clubName: 'Club',
  memberId: 'm1',
  memberName: 'Jean',
  sessions: sessions.map(line),
  pastTotal: sessions.length,
  focusSession: focus ? line(focus) : null,
});

describe('findClubViewSession', () => {
  it('finds a session among the loaded ones', () => {
    expect(findClubViewSession(view(['A', 'B']), 'B')?.code).toBe('B');
  });

  it('falls back on the focus session, which is not on a loaded page', () => {
    expect(findClubViewSession(view(['A'], 'OLD'), 'OLD')?.participantCode).toBe('POLD');
  });

  it('is null for an unknown session, a different focus or no view', () => {
    expect(findClubViewSession(view(['A'], 'OLD'), 'X')).toBeNull();
    expect(findClubViewSession(null, 'A')).toBeNull();
  });
});

describe('sessionOutcome', () => {
  const result = (wins: number, losses: number) => ({
    played: wins + losses,
    wins,
    losses,
    rank: 1,
    of: 8,
  });

  it('is a win, a loss or a draw', () => {
    expect(sessionOutcome(result(3, 1))).toBe('win');
    expect(sessionOutcome(result(1, 3))).toBe('loss');
    expect(sessionOutcome(result(2, 2))).toBe('draw');
  });
});

describe('groupSessionsByMonth', () => {
  const at = (code: string, date: string) => ({ ...line(code), date });

  it('groups consecutive months and keeps the order', () => {
    const groups = groupSessionsByMonth([
      at('A', '2026-12-17T18:00:00.000Z'),
      at('B', '2026-12-03T18:00:00.000Z'),
      at('C', '2026-11-26T18:00:00.000Z'),
    ]);

    expect(groups.map((group) => group.label)).toEqual(['Décembre 2026', 'Novembre 2026']);
    expect(groups[0].sessions.map((session) => session.code)).toEqual(['A', 'B']);
    expect(groups[1].sessions.map((session) => session.code)).toEqual(['C']);
  });

  it('uses the Paris month at midnight boundaries', () => {
    // 23:30 UTC on 30 November is already 1 December in Paris.
    const [group] = groupSessionsByMonth([at('A', '2026-11-30T23:30:00.000Z')]);

    expect(group.label).toBe('Décembre 2026');
  });

  it('is empty without sessions', () => {
    expect(groupSessionsByMonth([])).toEqual([]);
  });
});
