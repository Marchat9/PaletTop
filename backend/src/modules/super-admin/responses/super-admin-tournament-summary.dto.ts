import { TournamentStatus } from 'src/enum/status.enum';
import { CompetitionMode } from 'src/enum/tounament.enum';
import { AdminTournamentSearchItem } from 'src/modules/tournaments/repositories/tournament.repository';
import { isLiveStale } from '../super-admin-stale.util';

export interface SuperAdminTournamentSummaryDto {
    id: string;
    code: string;
    name: string;
    status: TournamentStatus;
    competitionMode: CompetitionMode;
    date: string;
    teamsCount: number;
    /** Validated matches, byes excluded. */
    validatedMatchesCount: number;
    /** Every generated match, byes excluded. */
    totalMatchesCount: number;
    /** Latest match start or finish, else the activation; null for a tournament never started. */
    lastActivityAt: string | null;
    /**
     * Active tournament silent for more than STALE_TOURNAMENT_MINUTES and not waiting for the
     * validation of its round (same rule as the dashboard).
     */
    isStale: boolean;
    createdAt: string;
}

export function toSuperAdminTournamentSummaryDto(
    tournament: AdminTournamentSearchItem,
    now: Date,
): SuperAdminTournamentSummaryDto {
    return {
        id: tournament.id,
        code: tournament.code,
        name: tournament.name,
        status: tournament.status,
        competitionMode: tournament.configuration.competitionMode,
        date: tournament.date.toISOString(),
        teamsCount: tournament.teamsCount,
        validatedMatchesCount: tournament.validatedMatchesCount,
        totalMatchesCount: tournament.totalMatchesCount,
        lastActivityAt: tournament.lastActivityAt?.toISOString() ?? null,
        isStale:
            tournament.status === TournamentStatus.ACTIVE &&
            isLiveStale(tournament.lastActivityAt, tournament.awaitingValidation, now),
        createdAt: tournament.createdAt.toISOString(),
    };
}
