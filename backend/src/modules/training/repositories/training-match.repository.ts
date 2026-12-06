import { Injectable } from '@nestjs/common';
import { ExpectedScore } from 'src/utils/score-conflict.util';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { TrainingMatch } from 'src/entities/training-match.entity';
import { TrainingTeamMember } from 'src/entities/training-team-member.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingSessionStatus } from 'src/enum/training.enum';
import { HistoryMatch, HistoryParticipant, HistoryTeam } from '../utils/history-match.types';

interface HistoryMatchRow {
    id: string;
    status: MatchStatus;
    isBye: boolean;
    scoreA: number;
    scoreB: number;
    createdAt: Date;
    teamAId: string;
    teamBId: string | null;
    sessionId: string;
    sessionCode: string;
    sessionDate: Date;
    sessionStatus: TrainingSessionStatus;
    pointsPerGame: number;
}

interface HistoryTeamMemberRow {
    teamId: string;
    participantId: string;
    participantName: string;
    memberId: string | null;
    memberName: string | null;
}

const FULL_TEAM_RELATIONS = {
    round: true,
    teamA: { members: { participant: true } },
    teamB: { members: { participant: true } },
} as const;

@Injectable()
export class TrainingMatchRepository {
    constructor(
        @InjectRepository(TrainingMatch)
        private readonly repo: Repository<TrainingMatch>,
    ) {}

    create(data: Partial<TrainingMatch>): TrainingMatch {
        return this.repo.create(data);
    }

    save(matches: Partial<TrainingMatch>[]): Promise<TrainingMatch[]> {
        return this.repo.save(matches as TrainingMatch[]);
    }

    /**
     * Writes only if the match is still in one of the expected statuses, in the same statement: a
     * read then a write would let a concurrent validation slip in between. Returns whether the
     * match was updated.
     */
    async updateIfStatus(
        matchId: string,
        expected: MatchStatus[],
        data: Partial<
            Pick<TrainingMatch, 'scoreA' | 'scoreB' | 'status' | 'startedAt' | 'finishedAt'>
        >,
        // With an expected score, the score must not have changed either (same query).
        expectedScore: ExpectedScore | null = null,
    ): Promise<boolean> {
        const result = await this.repo.update(
            { id: matchId, status: In(expected), ...expectedScore },
            data,
        );
        return (result.affected ?? 0) > 0;
    }

    /**
     * Whether the participant is in a team of any match (a bye included): the results already
     * played hang on their row, so it cannot be deleted. One EXISTS query.
     */
    hasPlayed(participantId: string): Promise<boolean> {
        return this.repo.manager
            .createQueryBuilder(TrainingTeamMember, 'teamMember')
            .innerJoin(
                TrainingMatch,
                'match',
                'match.team_a_id = teamMember.team_id OR match.team_b_id = teamMember.team_id',
            )
            .where('teamMember.participant_id = :participantId', { participantId })
            .getExists();
    }

    /** Validates the scored matches of the round (ENDED -> VALIDATED), in one statement. */
    async validateEnded(roundId: string): Promise<void> {
        await this.repo.update(
            { round: { id: roundId }, status: MatchStatus.ENDED },
            { status: MatchStatus.VALIDATED },
        );
    }

    /**
     * Deletes the unplayed matches of the round (PENDING or ONGOING, byes kept). The status is
     * filtered by the DELETE statement itself, not by a list read beforehand: a match a player
     * moves to ENDED meanwhile is no longer matched and survives.
     */
    async deletePendingInRound(roundId: string): Promise<void> {
        await this.repo.delete({
            round: { id: roundId },
            status: In([MatchStatus.PENDING, MatchStatus.ONGOING]),
            isBye: false,
        });
    }

    findByIdInSession(matchId: string, sessionId: string): Promise<TrainingMatch | null> {
        return this.repo.findOne({
            where: { id: matchId, session: { id: sessionId } },
            relations: FULL_TEAM_RELATIONS,
        });
    }

    /** Whether every played match of the round but this one is validated: a bye never is. */
    async areOthersValidatedInRound(roundId: string, matchId: string): Promise<boolean> {
        const notValidated = await this.repo.count({
            where: {
                id: Not(matchId),
                round: { id: roundId },
                isBye: false,
                status: Not(MatchStatus.VALIDATED),
            },
        });
        return notValidated === 0;
    }

    findValidatedBySession(sessionId: string): Promise<TrainingMatch[]> {
        return this.repo.find({
            where: { session: { id: sessionId }, status: MatchStatus.VALIDATED },
            relations: FULL_TEAM_RELATIONS,
        });
    }

    /**
     * Validated matches across several sessions, with the roster member of each player. Read as two
     * flat, column-limited queries (matches with their session, then the players of their teams)
     * and assembled here: hydrating nested entities for a whole club history is what made the
     * statistics saturate the CPU.
     */
    async findValidatedBySessions(sessionIds: string[]): Promise<HistoryMatch[]> {
        if (sessionIds.length === 0) {
            return [];
        }
        const rows = await this.repo
            .createQueryBuilder('match')
            .innerJoin('match.session', 'session')
            .select('match.id', 'id')
            .addSelect('match.status', 'status')
            .addSelect('match.isBye', 'isBye')
            .addSelect('match.scoreA', 'scoreA')
            .addSelect('match.scoreB', 'scoreB')
            .addSelect('match.createdAt', 'createdAt')
            .addSelect('match.team_a_id', 'teamAId')
            .addSelect('match.team_b_id', 'teamBId')
            .addSelect('session.id', 'sessionId')
            .addSelect('session.code', 'sessionCode')
            .addSelect('session.date', 'sessionDate')
            .addSelect('session.status', 'sessionStatus')
            .addSelect('session.pointsPerGame', 'pointsPerGame')
            .where('match.session_id IN (:...sessionIds)', { sessionIds })
            .andWhere('match.status = :status', { status: MatchStatus.VALIDATED })
            .getRawMany<HistoryMatchRow>();
        if (rows.length === 0) {
            return [];
        }

        const members = await this.repo.manager
            .createQueryBuilder(TrainingTeamMember, 'teamMember')
            .innerJoin('teamMember.participant', 'participant')
            .leftJoin('participant.member', 'member')
            .innerJoin(
                TrainingMatch,
                'match',
                'match.team_a_id = teamMember.team_id OR match.team_b_id = teamMember.team_id',
            )
            .select('teamMember.team_id', 'teamId')
            .distinct(true)
            .addSelect('participant.id', 'participantId')
            .addSelect('participant.name', 'participantName')
            .addSelect('member.id', 'memberId')
            .addSelect('member.name', 'memberName')
            .where('match.session_id IN (:...sessionIds)', { sessionIds })
            .andWhere('match.status = :status', { status: MatchStatus.VALIDATED })
            .getRawMany<HistoryTeamMemberRow>();

        const teams = new Map<string, HistoryTeam>();
        for (const row of members) {
            const team = teams.get(row.teamId) ?? { members: [] };
            const participant: HistoryParticipant = {
                id: row.participantId,
                name: row.participantName,
                member: row.memberId ? { id: row.memberId, name: row.memberName ?? '' } : null,
            };
            team.members.push({ participant });
            teams.set(row.teamId, team);
        }
        const teamOf = (id: string): HistoryTeam => teams.get(id) ?? { members: [] };

        const sessions = new Map<string, HistoryMatch['session']>();
        return rows.map((row) => {
            const session = sessions.get(row.sessionId) ?? {
                id: row.sessionId,
                code: row.sessionCode,
                date: row.sessionDate,
                status: row.sessionStatus,
                pointsPerGame: row.pointsPerGame,
            };
            sessions.set(row.sessionId, session);
            return {
                id: row.id,
                status: row.status,
                isBye: row.isBye,
                scoreA: row.scoreA,
                scoreB: row.scoreB,
                createdAt: row.createdAt,
                session,
                teamA: teamOf(row.teamAId),
                teamB: row.teamBId ? teamOf(row.teamBId) : null,
            };
        });
    }

    /**
     * Two queries rather than a single joined query builder: filter on teamA/teamB.members through
     * a direct JOIN, then reuse `.find()` to reload the deep relations cleanly (like
     * TournamentRepository.findForAdmin, to avoid a cross product of rows).
     */
    async findByParticipant(sessionId: string, participantId: string): Promise<TrainingMatch[]> {
        const rows = await this.repo
            .createQueryBuilder('match')
            .select('match.id', 'id')
            .leftJoin('match.teamA', 'teamA')
            .leftJoin('teamA.members', 'teamAMember')
            .leftJoin('match.teamB', 'teamB')
            .leftJoin('teamB.members', 'teamBMember')
            .where('match.session_id = :sessionId', { sessionId })
            .andWhere(
                '(teamAMember.participant_id = :participantId OR teamBMember.participant_id = :participantId)',
                { participantId },
            )
            .orderBy('match.createdAt', 'ASC')
            .getRawMany<{ id: string }>();

        if (!rows.length) return [];

        const matches = await this.repo.find({
            where: { id: In(rows.map((r) => r.id)) },
            relations: FULL_TEAM_RELATIONS,
        });

        const order = new Map(rows.map((r, i) => [r.id, i]));
        return matches.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    }
}
