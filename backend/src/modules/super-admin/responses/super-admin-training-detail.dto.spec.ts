import { describe, expect, it } from 'vitest';
import { TrainingMember } from 'src/entities/training-member.entity';
import { TrainingSessionClosedBy, TrainingSessionStatus } from 'src/enum/training.enum';
import {
    TrainingMemberStatsRow,
    TrainingSessionStatsRow,
} from 'src/modules/training/repositories/training-session.repository';
import {
    buildSuperAdminTrainingMemberRows,
    toSuperAdminTrainingSessionRows,
} from './super-admin-training-detail.dto';

function sessionRow(overrides: Partial<TrainingSessionStatsRow> = {}): TrainingSessionStatsRow {
    return {
        id: 's1',
        code: 'S1',
        date: new Date('2026-03-01T18:00:00.000Z'),
        status: TrainingSessionStatus.CLOSED,
        closedAt: new Date('2026-03-01T21:00:00.000Z'),
        closedBy: TrainingSessionClosedBy.ORGANIZER,
        cancelledFromStatus: null,
        lastActivityAt: new Date('2026-03-01T20:30:00.000Z'),
        participantsCount: 8,
        roundsCount: 3,
        validatedMatchesCount: 6,
        lastRoundHasUnfinishedMatch: false,
        ...overrides,
    };
}

function member(id: string, name: string, createdAt: string): TrainingMember {
    return { id, name, code: 'SECR', createdAt: new Date(createdAt) } as TrainingMember;
}

describe('toSuperAdminTrainingSessionRows', () => {
    it('sorts sessions by date desc', () => {
        const rows = toSuperAdminTrainingSessionRows([
            sessionRow({ id: 'old', date: new Date('2026-01-01T18:00:00.000Z') }),
            sessionRow({ id: 'new', date: new Date('2026-05-01T18:00:00.000Z') }),
            sessionRow({ id: 'mid', date: new Date('2026-03-01T18:00:00.000Z') }),
        ]);

        expect(rows.map((row) => row.id)).toEqual(['new', 'mid', 'old']);
    });

    it('maps closedBy and null closedAt', () => {
        const [open, closed] = toSuperAdminTrainingSessionRows([
            sessionRow({
                id: 'open',
                date: new Date('2026-05-01T18:00:00.000Z'),
                status: TrainingSessionStatus.OPEN,
                closedAt: null,
                closedBy: null,
            }),
            sessionRow({ id: 'closed', closedBy: TrainingSessionClosedBy.AUTO }),
        ]);

        expect(open.closedAt).toBeNull();
        expect(open.closedBy).toBeNull();
        expect(closed.closedAt).toBe('2026-03-01T21:00:00.000Z');
        expect(closed.closedBy).toBe(TrainingSessionClosedBy.AUTO);
        expect(closed.date).toBe('2026-03-01T18:00:00.000Z');
        expect(closed.lastActivityAt).toBe('2026-03-01T20:30:00.000Z');
        expect(closed).toMatchObject({
            participantsCount: 8,
            roundsCount: 3,
            validatedMatchesCount: 6,
        });
    });

    it('gives a restore status only to a cancelled session', () => {
        const rows = toSuperAdminTrainingSessionRows([
            sessionRow({ id: 'closed' }),
            sessionRow({
                id: 'was-open',
                status: TrainingSessionStatus.CANCELLED,
                cancelledFromStatus: TrainingSessionStatus.OPEN,
            }),
            sessionRow({
                id: 'was-closed',
                status: TrainingSessionStatus.CANCELLED,
                cancelledFromStatus: TrainingSessionStatus.CLOSED,
                lastRoundHasUnfinishedMatch: true,
            }),
            sessionRow({
                id: 'unknown-unfinished',
                status: TrainingSessionStatus.CANCELLED,
                lastRoundHasUnfinishedMatch: true,
            }),
            sessionRow({ id: 'unknown-finished', status: TrainingSessionStatus.CANCELLED }),
        ]);

        expect(Object.fromEntries(rows.map((row) => [row.id, row.restoreStatus]))).toEqual({
            closed: null,
            'was-open': TrainingSessionStatus.OPEN,
            'was-closed': TrainingSessionStatus.CLOSED,
            'unknown-unfinished': TrainingSessionStatus.OPEN,
            'unknown-finished': TrainingSessionStatus.CLOSED,
        });
    });
});

describe('buildSuperAdminTrainingMemberRows', () => {
    it('member stats default to zero', () => {
        const [row] = buildSuperAdminTrainingMemberRows(
            [member('m1', 'Alice', '2026-01-01T00:00:00.000Z')],
            null,
            [],
            [sessionRow()],
        );

        expect(row).toEqual({
            id: 'm1',
            name: 'Alice',
            isAdmin: false,
            createdAt: '2026-01-01T00:00:00.000Z',
            sessionsPlayed: 0,
            sessionsSinceJoined: 1,
            matchesPlayed: 0,
            lastSessionDate: null,
        });
        expect(row).not.toHaveProperty('code');
    });

    it('sessionsSinceJoined counts only non-cancelled sessions dated on or after the member creation', () => {
        const sessions = [
            sessionRow({ id: 'before', date: new Date('2026-01-10T18:00:00.000Z') }),
            sessionRow({ id: 'same-instant', date: new Date('2026-02-01T00:00:00.000Z') }),
            sessionRow({ id: 'after', date: new Date('2026-03-01T18:00:00.000Z') }),
            sessionRow({
                id: 'cancelled',
                date: new Date('2026-04-01T18:00:00.000Z'),
                status: TrainingSessionStatus.CANCELLED,
            }),
            sessionRow({
                id: 'open',
                date: new Date('2026-05-01T18:00:00.000Z'),
                status: TrainingSessionStatus.OPEN,
            }),
        ];

        const [row] = buildSuperAdminTrainingMemberRows(
            [member('m1', 'Alice', '2026-02-01T00:00:00.000Z')],
            null,
            [],
            sessions,
        );

        expect(row.sessionsSinceJoined).toBe(3);
    });

    it('also counts a session the member checked in to before their creation date', () => {
        const sessions = [
            // Member created at the check-in, after the date set on the session.
            sessionRow({ id: 'first', date: new Date('2026-02-01T18:00:00.000Z') }),
            sessionRow({ id: 'next', date: new Date('2026-03-01T18:00:00.000Z') }),
        ];
        const stats: TrainingMemberStatsRow[] = [
            { memberId: 'm1', sessionIds: ['first'], matchesPlayed: 4 },
        ];

        const [row] = buildSuperAdminTrainingMemberRows(
            [member('m1', 'Alice', '2026-02-01T19:00:00.000Z')],
            null,
            stats,
            sessions,
        );

        expect(row.sessionsPlayed).toBe(1);
        expect(row.sessionsSinceJoined).toBe(2);
    });

    it('maps the stats, flags the admin member and sorts by name', () => {
        const sessions = [
            sessionRow({ id: 's1', date: new Date('2026-02-01T18:00:00.000Z') }),
            sessionRow({ id: 's2', date: new Date('2026-03-01T18:00:00.000Z') }),
        ];
        const stats: TrainingMemberStatsRow[] = [
            { memberId: 'm2', sessionIds: ['s1', 's2'], matchesPlayed: 7 },
        ];

        const rows = buildSuperAdminTrainingMemberRows(
            [
                member('m2', 'Zoé', '2026-01-01T00:00:00.000Z'),
                member('m1', 'Émile', '2026-01-01T00:00:00.000Z'),
            ],
            'm2',
            stats,
            sessions,
        );

        expect(rows.map((row) => row.name)).toEqual(['Émile', 'Zoé']);
        expect(rows[1]).toMatchObject({
            isAdmin: true,
            sessionsPlayed: 2,
            matchesPlayed: 7,
            lastSessionDate: '2026-03-01T18:00:00.000Z',
        });
        expect(rows[0].isAdmin).toBe(false);
    });
});
