import { Injectable } from '@nestjs/common';
import { Training } from 'src/entities/training.entity';
import { TrainingSession } from 'src/entities/training-session.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingMatchRepository } from '../repositories/training-match.repository';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import {
    TrainingClubLeaderboardEntryDto,
    TrainingLeaderboardEntryDto,
} from '../responses/training-leaderboard.dto';
import { TrainingClubRankingDto } from '../responses/training-club-ranking.dto';
import { toTrainingSeasonDto } from '../responses/training-season.dto';
import { toParisDate } from '../utils/paris-date.utils';
import { buildClubRanking, ClubRankingFigures } from '../utils/club-ranking.utils';
import { HistoryMatch, HistoryTeam } from '../utils/history-match.types';
import { rankTrainingPlayers } from '../utils/training-ranking.utils';
import { ALL_SEASONS_ID, findSeason, TrainingSeason } from '../utils/season.utils';
import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { TrainingSeasonsService } from './training-seasons.service';

@Injectable()
export class TrainingLeaderboardService {
    constructor(
        private readonly trainingSessionRepo: TrainingSessionRepository,
        private readonly trainingMatchRepo: TrainingMatchRepository,
        private readonly trainingSeasonsService: TrainingSeasonsService,
        private readonly clubRankingCache: TrainingClubRankingCache,
    ) {}

    async getLeaderboard(sessionCode: string): Promise<TrainingLeaderboardEntryDto[]> {
        const session = await this.trainingSessionRepo.findByCodeOrThrow(sessionCode);
        return this.getLeaderboardBySessionId(session.id);
    }

    // To use when the caller has already resolved or loaded the session (right after validating a
    // match, for instance): avoids re-fetching the whole session with its joins just for its id.
    async getLeaderboardBySessionId(sessionId: string): Promise<TrainingLeaderboardEntryDto[]> {
        const matches = await this.trainingMatchRepo.findValidatedBySession(sessionId);

        return rankTrainingPlayers(matches, (participant) => participant).map(
            ({ id, ...entry }) => ({
                participantId: id,
                ...entry,
            }),
        );
    }

    /**
     * Club leaderboard seen from a session: results of every roster member added up over the
     * club's sessions of the session's season, up to this one (current one included, later ones
     * left out). A guest, or a member since removed from the roster, does not appear.
     */
    async getClubLeaderboard(sessionCode: string): Promise<TrainingClubLeaderboardEntryDto[]> {
        const session = await this.trainingSessionRepo.findByCodeOrThrow(sessionCode);
        const { seasons } = await this.trainingSeasonsService.resolve(session.training);
        const season = findSeason(seasons, toParisDate(session.date));
        const [upToSession, inSeason] = await Promise.all([
            this.trainingSessionRepo.findIdsByTrainingUpTo(session),
            this.trainingSessionRepo.findIdsByTrainingBetween(
                session.training.id,
                season.from,
                season.to,
            ),
        ]);
        const seasonIds = new Set(inSeason);
        return this.clubEntries(upToSession.filter((id) => seasonIds.has(id)));
    }

    /** Club ranking for the admin: the season asked for (the newest by default) or `all`. */
    async getClubRankingForAdmin(
        code: string,
        password: string,
        seasonId?: string,
    ): Promise<TrainingClubRankingDto> {
        const { training, seasons, season } = await this.trainingSeasonsService.resolveForAdmin(
            code,
            password,
            seasonId,
        );
        return this.toClubRanking(training, seasons, season);
    }

    /** Club ranking of an already authenticated club: the season asked for, or `all`. */
    async getClubRankingOf(training: Training, seasonId?: string): Promise<TrainingClubRankingDto> {
        const { seasons, season } = await this.trainingSeasonsService.resolve(training, seasonId);
        return this.toClubRanking(training, seasons, season);
    }

    private async toClubRanking(
        training: Training,
        seasons: TrainingSeason[],
        season: TrainingSeason | null,
    ): Promise<TrainingClubRankingDto> {
        const { entries, sessionCount, lastSessionDate } = await this.clubRankingFigures(
            training,
            season,
        );
        return {
            seasons: seasons.map(toTrainingSeasonDto),
            seasonId: season?.id ?? ALL_SEASONS_ID,
            sessionCount,
            lastSessionDate,
            entries,
        };
    }

    private async clubRankingFigures(
        training: Training,
        season: TrainingSeason | null,
    ): Promise<ClubRankingFigures> {
        const cached = this.clubRankingCache.get(training.id, season);
        if (cached) {
            return cached;
        }
        const ticket = this.clubRankingCache.ticket();
        const sessionIds = await this.trainingSessionRepo.findIdsByTrainingBetween(
            training.id,
            season?.from ?? null,
            season?.to ?? null,
        );
        const figures = await this.clubFigures(sessionIds);
        this.clubRankingCache.set(training.id, season, figures, ticket);
        return figures;
    }

    private async clubEntries(sessionIds: string[]): Promise<TrainingClubLeaderboardEntryDto[]> {
        return (await this.clubFigures(sessionIds)).entries;
    }

    private async clubFigures(sessionIds: string[]): Promise<ClubRankingFigures> {
        return buildClubRanking(await this.trainingMatchRepo.findValidatedBySessions(sessionIds));
    }

    /**
     * Estimated level of each participant: average points scored per match. More stable than a win
     * rate when few matches have been played, and a player who has not played is absent (level
     * unknown, not zero).
     *
     * The window is the current session plus the group's `historyDepth` most recent other sessions.
     * Only roster members carry across sessions - a participant row is per-session, so a guest
     * (no member) is levelled on the current session alone. The current-session matches are passed
     * in from memory (the round generator already holds them); the history is fetched here.
     */
    async getLevelByParticipant(
        session: TrainingSession,
        currentMatches: HistoryMatch[],
        historyDepth: number,
    ): Promise<Record<string, number>> {
        // Scores are taken as a share of each session's target: 11 points out of 11 weigh as much
        // as 15 out of 15. Raw points would make a player of the 15-point sessions look stronger.
        const current = this.pointsPlayed(
            currentMatches,
            (member) => member.participant.id,
            () => session.pointsPerGame,
        );

        const historySessionIds = await this.trainingSessionRepo.findRecentIdsByTraining(
            session.training.id,
            session.id,
            historyDepth,
        );
        const historyMatches =
            await this.trainingMatchRepo.findValidatedBySessions(historySessionIds);
        const history = this.pointsPlayed(
            historyMatches,
            (member) => member.participant.member?.id ?? null,
            (match) => match.session?.pointsPerGame ?? session.pointsPerGame,
        );

        const levels: Record<string, number> = {};
        for (const participant of session.participants ?? []) {
            const total = { points: 0, played: 0 };
            const own = current.get(participant.id);
            if (own) {
                total.points += own.points;
                total.played += own.played;
            }
            const past = participant.member ? history.get(participant.member.id) : undefined;
            if (past) {
                total.points += past.points;
                total.played += past.played;
            }
            if (total.played > 0) {
                levels[participant.id] = total.points / total.played;
            }
        }
        return levels;
    }

    /**
     * Points scored (as a share of the match's target) and matches played, grouped by the key each
     * team member maps to (participant id within a session, member id across sessions). Byes and
     * unfinished matches are ignored.
     */
    private pointsPlayed(
        matches: HistoryMatch[],
        keyOf: (member: HistoryTeam['members'][number]) => string | null | undefined,
        targetOf: (match: HistoryMatch) => number,
    ): Map<string, { points: number; played: number }> {
        const totals = new Map<string, { points: number; played: number }>();
        const credit = (team: HistoryTeam, score: number): void => {
            for (const member of team.members ?? []) {
                const key = keyOf(member);
                if (!key) continue;
                const entry = totals.get(key) ?? { points: 0, played: 0 };
                entry.points += score;
                entry.played += 1;
                totals.set(key, entry);
            }
        };

        for (const match of matches) {
            if (match.isBye || !match.teamB || match.status !== MatchStatus.VALIDATED) {
                continue;
            }
            const target = targetOf(match) || 1;
            credit(match.teamA, match.scoreA / target);
            credit(match.teamB, match.scoreB / target);
        }
        return totals;
    }
}
