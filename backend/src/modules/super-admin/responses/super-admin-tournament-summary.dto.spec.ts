import { describe, expect, it } from 'vitest';
import { TournamentStatus } from 'src/enum/status.enum';
import { CompetitionMode } from 'src/enum/tounament.enum';
import { AdminTournamentSearchItem } from 'src/modules/tournaments/repositories/tournament.repository';
import { STALE_TOURNAMENT_MINUTES } from '../super-admin-stale.util';
import { toSuperAdminTournamentSummaryDto } from './super-admin-tournament-summary.dto';

const NOW = new Date('2026-08-10T12:00:00.000Z');

function minutesAgo(minutes: number): Date {
    return new Date(NOW.getTime() - minutes * 60 * 1000);
}

function tournament(overrides: Partial<AdminTournamentSearchItem> = {}): AdminTournamentSearchItem {
    return {
        id: 't1',
        code: 'T1',
        name: 'Tournoi',
        status: TournamentStatus.ACTIVE,
        configuration: { competitionMode: CompetitionMode.STANDARD },
        date: new Date('2026-08-10T00:00:00.000Z'),
        teamsCount: 4,
        validatedMatchesCount: 2,
        totalMatchesCount: 4,
        awaitingValidation: false,
        lastActivityAt: minutesAgo(10),
        createdAt: new Date('2026-08-01T10:00:00.000Z'),
        ...overrides,
    } as AdminTournamentSearchItem;
}

describe('toSuperAdminTournamentSummaryDto', () => {
    it('flags an active tournament silent for longer than the dashboard threshold as stale', () => {
        const stale = toSuperAdminTournamentSummaryDto(
            tournament({ lastActivityAt: minutesAgo(STALE_TOURNAMENT_MINUTES + 1) }),
            NOW,
        );
        // Exactly at the threshold is not stale yet, as on the dashboard.
        const atThreshold = toSuperAdminTournamentSummaryDto(
            tournament({ lastActivityAt: minutesAgo(STALE_TOURNAMENT_MINUTES) }),
            NOW,
        );

        expect(stale.isStale).toBe(true);
        expect(atThreshold.isStale).toBe(false);
    });

    it('never flags a tournament that is not active or has no activity', () => {
        const old = minutesAgo(STALE_TOURNAMENT_MINUTES * 10);
        const statuses = [
            TournamentStatus.DRAFT,
            TournamentStatus.COMPLETED,
            TournamentStatus.CANCELLED,
        ];

        for (const status of statuses) {
            expect(
                toSuperAdminTournamentSummaryDto(tournament({ status, lastActivityAt: old }), NOW)
                    .isStale,
            ).toBe(false);
        }
        expect(
            toSuperAdminTournamentSummaryDto(tournament({ lastActivityAt: null }), NOW).isStale,
        ).toBe(false);
    });

    it('does not flag an active tournament waiting for the validation of its round as stale', () => {
        const waiting = toSuperAdminTournamentSummaryDto(
            tournament({
                awaitingValidation: true,
                lastActivityAt: minutesAgo(STALE_TOURNAMENT_MINUTES * 4),
            }),
            NOW,
        );

        expect(waiting.isStale).toBe(false);
    });
});
