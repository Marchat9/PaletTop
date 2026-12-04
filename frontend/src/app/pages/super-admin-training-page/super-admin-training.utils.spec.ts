import { describe, expect, it } from 'vitest';
import {
  SuperAdminTrainingSessionDetailDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import {
  closingOriginLabel,
  forceClosePendingSummary,
  memberActivity,
  presentPlayers,
} from './super-admin-training.utils';

const NOW = new Date('2026-11-30T12:00:00.000Z');

function detailWithMatches(statuses: string[], isBye = false): SuperAdminTrainingSessionDetailDto {
  return {
    session: { id: 's1', participants: [] },
    rounds: [
      { id: 'r1', roundNumber: 1, status: 'CLOSED', matches: [] },
      {
        id: 'r2',
        roundNumber: 2,
        status: 'OPEN',
        matches: statuses.map((status, index) => ({ id: `m${index}`, status, isBye })),
      },
    ],
    hasUnvalidatedMatchInLastRound: true,
  } as unknown as SuperAdminTrainingSessionDetailDto;
}

describe('super-admin training utils', () => {
  it('classifies a member by their last session, 30 days back', () => {
    expect(memberActivity(null, NOW)).toBe('never');
    expect(memberActivity('2026-11-01T12:00:00.000Z', NOW)).toBe('active');
    expect(memberActivity('2026-10-30T11:00:00.000Z', NOW)).toBe('inactive');
  });

  // Whole days, as « il y a N j » reads: the time of day does not move the boundary.
  it('counts a member active up to 30 whole days back, inactive from 31', () => {
    const lateEvening = new Date(2026, 10, 30, 23, 0);

    expect(memberActivity(new Date(2026, 9, 31, 8, 0).toISOString(), lateEvening)).toBe('active');
    expect(memberActivity(new Date(2026, 9, 30, 23, 30).toISOString(), lateEvening)).toBe(
      'inactive',
    );
  });

  it('reads the closing origin of a session row', () => {
    const base = { status: 'CLOSED', closedBy: 'ORGANIZER' } as SuperAdminTrainingSessionRowDto;
    expect(closingOriginLabel(base)).toBe("par l'organisateur");
    expect(closingOriginLabel({ ...base, closedBy: 'AUTO' })).toBe('automatique (inactivité)');
    expect(closingOriginLabel({ ...base, closedBy: 'SUPER_ADMIN' })).toBe('par le super-admin');
    expect(closingOriginLabel({ ...base, status: 'OPEN', closedBy: null })).toBe('—');
    expect(closingOriginLabel({ ...base, status: 'CANCELLED', closedBy: 'SUPER_ADMIN' })).toBe(
      'annulée par le super-admin',
    );
  });

  it('sums up the pending matches of the current round', () => {
    expect(forceClosePendingSummary(detailWithMatches(['ENDED', 'ENDED', 'ONGOING']))).toBe(
      "La manche 2 n'est pas terminée : 2 matchs ont un score non validé, 1 match n'a pas de " +
        'score. Une clôture normale serait refusée.',
    );
    expect(forceClosePendingSummary(detailWithMatches(['VALIDATED']))).toBe(
      'Tous les matchs de la manche 2 sont validés.',
    );
    expect(forceClosePendingSummary(detailWithMatches(['PENDING'], true))).toBe(
      'Tous les matchs de la manche 2 sont validés.',
    );
  });

  it('falls back to a neutral sentence without the session detail', () => {
    expect(forceClosePendingSummary(null)).toBe(
      'Les matchs non validés de la manche en cours seront traités selon le choix ci-dessous.',
    );
  });

  describe('presentPlayers', () => {
    it('lists a player who left and checked in again once, as present', () => {
      const players = presentPlayers([
        { id: 'p1', name: 'Invité', status: 'LEFT' },
        { id: 'p2', name: 'Julien', status: 'PRESENT' },
        { id: 'p3', name: ' invité ', status: 'PRESENT' },
        { id: 'p4', name: 'INVITÉ', status: 'LEFT' },
      ]);

      expect(players).toEqual([
        { id: 'p3', name: ' invité ', left: false },
        { id: 'p2', name: 'Julien', left: false },
      ]);
    });

    it('shows a player as left when every check-in of theirs left', () => {
      expect(
        presentPlayers([
          { id: 'p1', name: 'Anne', status: 'LEFT' },
          { id: 'p2', name: 'anne', status: 'LEFT' },
        ]),
      ).toEqual([{ id: 'p1', name: 'Anne', left: true }]);
    });
  });
});
