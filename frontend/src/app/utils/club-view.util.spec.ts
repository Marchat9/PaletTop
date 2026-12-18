import { describe, expect, it } from 'vitest';
import { TrainingClubViewDto, TrainingClubViewSessionDto } from '../store/training/training.models';
import { findClubViewSession } from './club-view.util';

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
