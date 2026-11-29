import { Injectable } from '@nestjs/common';
import { Training } from 'src/entities/training.entity';
import { TrainingMatch } from 'src/entities/training-match.entity';
import { TrainingSession } from 'src/entities/training-session.entity';
import { TrainingTeam } from 'src/entities/training-team.entity';
import { TrainingParticipant } from 'src/entities/training-participant.entity';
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
import { ALL_SEASONS_ID, findSeason, isAutomatic, TrainingSeason } from '../utils/season.utils';
import { TrainingSeasonsService } from './training-seasons.service';

/** Who a leaderboard line is for: a session participant, or a club roster member. */
interface RankedPlayer {
    id: string;
    name: string;
}

interface RankedEntry extends RankedPlayer {
    wins: number;
    losses: number;
    points: number;
    pointsAgainst: number;
    /** Points scored minus points conceded. */
    goalAverage: number;
}

@Injectable()
export class TrainingLeaderboardService {
    constructor(
        private readonly trainingSessionRepo: TrainingSessionRepository,
        private readonly trainingMatchRepo: TrainingMatchRepository,
        private readonly trainingSeasonsService: TrainingSeasonsService,
    ) {}

    async getLeaderboard(sessionCode: string): Promise<TrainingLeaderboardEntryDto[]> {
        const session = await this.trainingSessionRepo.findByCodeOrThrow(sessionCode);
        return this.getLeaderboardBySessionId(session.id);
    }

    // To use when the caller has already resolved or loaded the session (right after validating a
    // match, for instance): avoids re-fetching the whole session with its joins just for its id.
    async getLeaderboardBySessionId(sessionId: string): Promise<TrainingLeaderboardEntryDto[]> {
        const matches = await this.trainingMatchRepo.findValidatedBySession(sessionId);

        return this.rank(matches, (participant) => participant).map(({ id, ...entry }) => ({
            participantId: id,
            ...entry,
        }));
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

    /** Club leaderboard over a season, or over every session when `season` is null. */
    async getClubRanking(
        training: Training,
        season: TrainingSeason | null,
    ): Promise<TrainingClubLeaderboardEntryDto[]> {
        const sessionIds = await this.trainingSessionRepo.findIdsByTrainingBetween(
            training.id,
            season?.from ?? null,
            season?.to ?? null,
        );
        return this.clubEntries(sessionIds);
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
        return {
            seasons: seasons.map(toTrainingSeasonDto),
            seasonId: season?.id ?? ALL_SEASONS_ID,
            automatic: isAutomatic(seasons),
            entries: await this.getClubRanking(training, season),
        };
    }

    private async clubEntries(sessionIds: string[]): Promise<TrainingClubLeaderboardEntryDto[]> {
        const matches = await this.trainingMatchRepo.findValidatedBySessions(sessionIds);

        const sessionsByMember = this.sessionsPlayedByMember(matches);
        // Credited to the roster member, so that their sessions add up; a guest has none.
        return this.rank(matches, (participant) => participant.member).map(({ id, ...entry }) => ({
            memberId: id,
            ...entry,
            sessionsPlayed: sessionsByMember.get(id)?.size ?? 0,
        }));
    }

    /** Distinct sessions in which each roster member played at least one of these matches. */
    private sessionsPlayedByMember(matches: TrainingMatch[]): Map<string, Set<string>> {
        const sessions = new Map<string, Set<string>>();
        for (const match of matches) {
            const sessionId = match.session?.id;
            if (!sessionId) continue;
            const teams = match.teamB ? [match.teamA, match.teamB] : [match.teamA];
            for (const teamMember of teams.flatMap((team) => team.members ?? [])) {
                const memberId = teamMember.participant.member?.id;
                if (!memberId) continue;
                const played = sessions.get(memberId) ?? new Set<string>();
                played.add(sessionId);
                sessions.set(memberId, played);
            }
        }
        return sessions;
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
        currentMatches: TrainingMatch[],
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
        matches: TrainingMatch[],
        keyOf: (member: TrainingTeam['members'][number]) => string | null | undefined,
        targetOf: (match: TrainingMatch) => number,
    ): Map<string, { points: number; played: number }> {
        const totals = new Map<string, { points: number; played: number }>();
        const credit = (team: TrainingTeam, score: number): void => {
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

    /**
     * Wins, losses, points scored and conceded of validated matches, credited to whoever
     * `creditedTo` returns for each player (none: not ranked), sorted by wins, then goal-average,
     * then points scored. A bye (no opposing team) only counts towards wins and points, never as a
     * loss nor in the goal-average.
     *
     * Aggregates over ALL members of the team as it was at match time (no leftAt filter): a fixed
     * team dissolved after this match keeps that match in the credit history of its former members,
     * per the "leaderboard by participant" product decision.
     */
    private rank(
        matches: TrainingMatch[],
        creditedTo: (participant: TrainingParticipant) => RankedPlayer | null | undefined,
    ): RankedEntry[] {
        const totals = new Map<string, RankedEntry>();
        const creditTeam = (
            team: TrainingTeam,
            score: number,
            won: boolean,
            conceded: number | null,
        ) => {
            for (const teamMember of team.members ?? []) {
                const player = creditedTo(teamMember.participant);
                if (!player) {
                    continue;
                }
                const entry = totals.get(player.id) ?? {
                    id: player.id,
                    name: player.name,
                    wins: 0,
                    losses: 0,
                    points: 0,
                    pointsAgainst: 0,
                    goalAverage: 0,
                };
                entry.wins += won ? 1 : 0;
                entry.points += score;
                if (conceded !== null) {
                    entry.losses += won ? 0 : 1;
                    entry.pointsAgainst += conceded;
                }
                entry.goalAverage = entry.points - entry.pointsAgainst;
                totals.set(player.id, entry);
            }
        };
        for (const match of matches) {
            const won = match.scoreA > match.scoreB;
            if (!match.teamB) {
                creditTeam(match.teamA, match.scoreA, won, null);
                continue;
            }
            creditTeam(match.teamA, match.scoreA, won, match.scoreB);
            creditTeam(match.teamB, match.scoreB, match.scoreB > match.scoreA, match.scoreA);
        }
        return [...totals.values()].sort(
            (a, b) => b.wins - a.wins || b.goalAverage - a.goalAverage || b.points - a.points,
        );
    }
}
