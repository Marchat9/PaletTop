import { Injectable, Logger } from '@nestjs/common';
import {
    TournamentLiveStatsRow,
    TournamentRepository,
} from 'src/modules/tournaments/repositories/tournament.repository';
import {
    TrainingSessionLiveStatsRow,
    TrainingSessionRepository,
} from 'src/modules/training/repositories/training-session.repository';
import {
    SuperAdminDashboardDto,
    SuperAdminLiveItemDto,
} from './responses/super-admin-dashboard.dto';
import { isLiveStale } from './super-admin-stale.util';

interface RoundProgress {
    roundLabel: string;
    noRoundLabel: string;
    currentRound: number | null;
    validatedMatches: number;
    totalMatches: number;
}

/** Appended to the progress of a live tournament whose round only waits for its validation. */
const AWAITING_VALIDATION_SUFFIX = ' · en attente de validation';

function progressLabel(progress: RoundProgress): string {
    if (progress.currentRound === null) return progress.noRoundLabel;
    return `${progress.roundLabel} ${progress.currentRound} · ${progress.validatedMatches}/${progress.totalMatches} matchs validés`;
}

function progressRatio(progress: RoundProgress): number {
    return progress.totalMatches > 0 ? progress.validatedMatches / progress.totalMatches : 0;
}

/**
 * Main super-admin page: what is being played right now, and play statistics over the whole
 * history (no date filter). Every figure comes from grouped queries: no query per tournament or
 * session.
 */
@Injectable()
export class SuperAdminDashboardService {
    private readonly logger = new Logger(SuperAdminDashboardService.name);

    constructor(
        private readonly tournamentRepo: TournamentRepository,
        private readonly trainingSessionRepo: TrainingSessionRepository,
    ) {}

    async getDashboard(now: Date = new Date()): Promise<SuperAdminDashboardDto> {
        const [tournamentRows, sessionRows, tournamentPlay, trainingPlay] = await Promise.all([
            this.tournamentRepo.findLiveStats(),
            this.trainingSessionRepo.findLiveStats(),
            this.tournamentRepo.findPlayStats(),
            this.trainingSessionRepo.findPlayStats(),
        ]);

        const tournaments = tournamentRows.map((row) => this.toTournamentItem(row, now));
        const sessions = sessionRows.map((row) => this.toSessionItem(row, now));
        const staleTournaments = tournaments.filter((item) => item.isStale).length;

        this.logger.debug(
            `Dashboard: ${tournaments.length} live tournament(s) (${staleTournaments} stale), ${sessions.length} open session(s)`,
        );

        return {
            matchesPlayed: tournamentPlay.matchesPlayed + trainingPlay.matchesPlayed,
            // Tournament players and training people share no identity: the two counts add up.
            distinctPlayers: tournamentPlay.distinctPlayers + trainingPlay.distinctPlayers,
            staleTournaments,
            live: [...tournaments, ...sessions],
        };
    }

    private toTournamentItem(row: TournamentLiveStatsRow, now: Date): SuperAdminLiveItemDto {
        const progress: RoundProgress = {
            roundLabel: 'Partie',
            noRoundLabel: 'Aucune partie lancée',
            currentRound: row.currentRound,
            validatedMatches: row.validatedMatches,
            totalMatches: row.totalMatches,
        };
        return {
            kind: 'TOURNAMENT',
            id: row.id,
            code: row.code,
            name: row.name,
            trainingId: null,
            progressLabel:
                progressLabel(progress) +
                (row.awaitingValidation ? AWAITING_VALIDATION_SUFFIX : ''),
            progressRatio: progressRatio(progress),
            lastActivityAt: row.lastActivityAt?.toISOString() ?? null,
            isStale: isLiveStale(row.lastActivityAt, row.awaitingValidation, now),
        };
    }

    private toSessionItem(row: TrainingSessionLiveStatsRow, now: Date): SuperAdminLiveItemDto {
        const progress: RoundProgress = {
            roundLabel: 'Manche',
            noRoundLabel: 'Aucune manche lancée',
            currentRound: row.currentRound,
            validatedMatches: row.validatedMatches,
            totalMatches: row.totalMatches,
        };
        return {
            kind: 'TRAINING_SESSION',
            id: row.id,
            code: row.code,
            name: row.trainingName,
            trainingId: row.trainingId,
            progressLabel:
                progressLabel(progress) +
                (row.awaitingValidation ? AWAITING_VALIDATION_SUFFIX : ''),
            progressRatio: progressRatio(progress),
            lastActivityAt: row.lastActivityAt.toISOString(),
            isStale: isLiveStale(row.lastActivityAt, row.awaitingValidation, now),
        };
    }
}
