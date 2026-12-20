import { TrainingClubRankingCache } from '../services/training-club-ranking-cache.service';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, LessThan, Repository, UpdateResult } from 'typeorm';
import { TrainingSession } from 'src/entities/training-session.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingSessionClosedBy, TrainingSessionStatus } from 'src/enum/training.enum';
import { APP_TIME_ZONE } from '../utils/paris-date.utils';

const FIXED_TEAM_JOIN_CONDITION = 'team.round_id IS NULL';
/** Calendar day of a session in Paris, where the app's users live (seasons are counted in days). */
const SESSION_PARIS_DAY = `(session.date AT TIME ZONE '${APP_TIME_ZONE}')::date`;

/** Closing state written as a whole by the super-admin cancel and restore actions. */
export interface TrainingSessionClosingState {
    status: TrainingSessionStatus;
    closedAt: Date | null;
    closedBy: TrainingSessionClosedBy | null;
    /** State before the cancel, recorded by cancel and cleared by restore. */
    cancelledFromStatus: TrainingSessionStatus | null;
    cancelledFromClosedBy: TrainingSessionClosedBy | null;
    lastActivityAt?: Date;
}

/** One session of a training with its counts, as listed by the super-admin. */
export interface TrainingSessionStatsRow {
    id: string;
    code: string;
    date: Date;
    status: TrainingSessionStatus;
    closedAt: Date | null;
    closedBy: TrainingSessionClosedBy | null;
    cancelledFromStatus: TrainingSessionStatus | null;
    lastActivityAt: Date;
    participantsCount: number;
    roundsCount: number;
    /** Validated matches, byes excluded. */
    validatedMatchesCount: number;
    /** Whether the last round holds a match (bye excluded) not validated yet. */
    lastRoundHasUnfinishedMatch: boolean;
}

/** What a roster member did in the non-cancelled sessions of their training. */
export interface TrainingMemberStatsRow {
    memberId: string;
    /** Sessions the member checked in to. */
    sessionIds: string[];
    /** Validated matches (byes excluded) the member played in. */
    matchesPlayed: number;
}

/**
 * Every count is a GROUP BY over the training's sessions, joined once to them: one query whatever
 * the number of sessions. Kept apart from one another (and not joined as rows), so that the
 * participants, rounds and matches do not multiply each other.
 */
const SESSION_STATS_SQL = `
    WITH s AS (
        SELECT * FROM training_session WHERE training_id = $1
    ),
    -- Each person once, like countDistinctParticipants: a member by member id, a guest by name
    -- compared like the check-in does (sameName: trimmed, lower case), so that leaving and checking
    -- in again counts once. Participants who left count: they did play.
    participants AS (
        SELECT
            p.session_id,
            COUNT(DISTINCT COALESCE('member:' || p.member_id::text, 'guest:' || lower(btrim(p.name))))::int
                AS count
        FROM training_participant p
        WHERE p.session_id IN (SELECT id FROM s)
        GROUP BY p.session_id
    ),
    rounds AS (
        SELECT r.session_id, COUNT(*)::int AS count, MAX(r."roundNumber") AS last_round_number
        FROM training_round r
        WHERE r.session_id IN (SELECT id FROM s)
        GROUP BY r.session_id
    ),
    validated AS (
        SELECT m.session_id, COUNT(*)::int AS count
        FROM training_match m
        WHERE m.session_id IN (SELECT id FROM s) AND m.status = $2 AND NOT m."isBye"
        GROUP BY m.session_id
    ),
    unfinished AS (
        SELECT r.session_id
        FROM training_round r
        JOIN rounds ON rounds.session_id = r.session_id
            AND rounds.last_round_number = r."roundNumber"
        JOIN training_match m ON m.round_id = r.id
        WHERE m.status <> $2 AND NOT m."isBye"
        GROUP BY r.session_id
    )
    SELECT
        s.id,
        s.code,
        s.date,
        s.status,
        s."closedAt" AS "closedAt",
        s.closed_by AS "closedBy",
        s.cancelled_from_status AS "cancelledFromStatus",
        s."lastActivityAt" AS "lastActivityAt",
        COALESCE(participants.count, 0) AS "participantsCount",
        COALESCE(rounds.count, 0) AS "roundsCount",
        COALESCE(validated.count, 0) AS "validatedMatchesCount",
        (unfinished.session_id IS NOT NULL) AS "lastRoundHasUnfinishedMatch"
    FROM s
    LEFT JOIN participants ON participants.session_id = s.id
    LEFT JOIN rounds ON rounds.session_id = s.id
    LEFT JOIN validated ON validated.session_id = s.id
    LEFT JOIN unfinished ON unfinished.session_id = s.id
    ORDER BY s.date DESC, s."createdAt" DESC
`;

/**
 * Per roster member of the training, over its non-cancelled sessions: the sessions checked in to
 * and the validated matches played (a match counts once, whatever the team the member was in).
 */
const MEMBER_STATS_SQL = `
    WITH s AS (
        SELECT id FROM training_session WHERE training_id = $1 AND status <> $2
    ),
    attended AS (
        SELECT p.member_id, array_agg(DISTINCT p.session_id::text) AS session_ids
        FROM training_participant p
        WHERE p.session_id IN (SELECT id FROM s) AND p.member_id IS NOT NULL
        GROUP BY p.member_id
    ),
    played AS (
        SELECT p.member_id, COUNT(DISTINCT m.id)::int AS count
        FROM training_match m
        JOIN training_team_member tm ON tm.team_id IN (m.team_a_id, m.team_b_id)
        JOIN training_participant p ON p.id = tm.participant_id
        WHERE m.session_id IN (SELECT id FROM s)
            AND m.status = $3
            AND NOT m."isBye"
            AND p.member_id IS NOT NULL
        GROUP BY p.member_id
    )
    SELECT
        member.id AS "memberId",
        COALESCE(attended.session_ids, '{}'::text[]) AS "sessionIds",
        COALESCE(played.count, 0) AS "matchesPlayed"
    FROM training_member member
    LEFT JOIN attended ON attended.member_id = member.id
    LEFT JOIN played ON played.member_id = member.id
    WHERE member.training_id = $1
`;

/** An OPEN session with the progress of its last round. */
export interface TrainingSessionLiveStatsRow {
    id: string;
    code: string;
    trainingId: string;
    trainingName: string;
    date: Date;
    lastActivityAt: Date;
    /** Number of the last round; null before any round. */
    currentRound: number | null;
    /** Validated matches of the last round, byes excluded. */
    validatedMatches: number;
    /** Matches of the last round, byes excluded. */
    totalMatches: number;
    /**
     * The last round still has unvalidated matches but none left to play: every one has its score
     * and only waits for the organizer's validation.
     */
    awaitingValidation: boolean;
}

/** Training play over the whole history, cancelled sessions left out. */
export interface TrainingPlayStatsRow {
    /** Validated matches, byes excluded. */
    matchesPlayed: number;
    /** People who played one of those matches (see PLAY_STATS_SQL). */
    distinctPlayers: number;
}

/**
 * Every OPEN session with its last round's match counts, in one query whatever their number.
 * $1 OPEN, $2 VALIDATED, $3 PENDING and $4 ONGOING (the matches still to be played).
 */
const LIVE_STATS_SQL = `
    WITH s AS (
        SELECT id, code, date, "lastActivityAt", training_id
        FROM training_session
        WHERE status = $1
    ),
    last_round AS (
        SELECT DISTINCT ON (r.session_id) r.session_id, r.id, r."roundNumber"
        FROM training_round r
        WHERE r.session_id IN (SELECT id FROM s)
        ORDER BY r.session_id, r."roundNumber" DESC
    ),
    counts AS (
        SELECT
            m.round_id,
            (COUNT(*) FILTER (WHERE NOT m."isBye"))::int AS total,
            (COUNT(*) FILTER (WHERE NOT m."isBye" AND m.status = $2))::int AS validated,
            (COUNT(*) FILTER (WHERE NOT m."isBye" AND m.status IN ($3, $4)))::int AS playing
        FROM training_match m
        WHERE m.round_id IN (SELECT id FROM last_round)
        GROUP BY m.round_id
    )
    SELECT
        s.id,
        s.code,
        s.training_id AS "trainingId",
        training.name AS "trainingName",
        s.date,
        s."lastActivityAt" AS "lastActivityAt",
        last_round."roundNumber" AS "currentRound",
        COALESCE(counts.validated, 0) AS "validatedMatches",
        COALESCE(counts.total, 0) AS "totalMatches",
        COALESCE(counts.validated < counts.total AND counts.playing = 0, false)
            AS "awaitingValidation"
    FROM s
    JOIN training ON training.id = s.training_id
    LEFT JOIN last_round ON last_round.session_id = s.id
    LEFT JOIN counts ON counts.round_id = last_round.id
    ORDER BY s."lastActivityAt" DESC
`;

/**
 * Over every training and date, cancelled sessions left out: validated matches (byes excluded) and
 * the people who played them, through their team memberships. A member counts once by member id
 * across all the sessions of their training. A guest has no identity beyond their session: one
 * per session and name, compared like the check-in does (trimmed, lower case), so that a guest
 * who left and checked in again counts once, as countDistinctParticipants does.
 */
const PLAY_STATS_SQL = `
    WITH played AS (
        SELECT m.team_a_id, m.team_b_id
        FROM training_match m
        JOIN training_session s ON s.id = m.session_id
        WHERE s.status <> $1 AND m.status = $2 AND NOT m."isBye"
    ),
    people AS (
        SELECT DISTINCT
            COALESCE(
                'member:' || p.member_id::text,
                'guest:' || p.session_id::text || ':' || lower(btrim(p.name))
            ) AS person
        FROM training_team_member tm
        JOIN training_participant p ON p.id = tm.participant_id
        WHERE tm.team_id IN (SELECT team_a_id FROM played UNION SELECT team_b_id FROM played)
    )
    SELECT
        (SELECT COUNT(*) FROM played)::int AS "matchesPlayed",
        (SELECT COUNT(*) FROM people)::int AS "distinctPlayers"
`;

@Injectable()
export class TrainingSessionRepository {
    private readonly logger = new Logger(TrainingSessionRepository.name);

    constructor(
        @InjectRepository(TrainingSession)
        private readonly repo: Repository<TrainingSession>,
        private readonly clubRankingCache: TrainingClubRankingCache,
    ) {}

    create(data: Partial<TrainingSession>): TrainingSession {
        return this.repo.create(data);
    }

    save(session: Partial<TrainingSession>): Promise<TrainingSession> {
        return this.repo.save(session as TrainingSession);
    }

    countOpen(): Promise<number> {
        return this.repo.countBy({ status: TrainingSessionStatus.OPEN });
    }

    /** Name and date of the sessions of a training held the same Paris day as `date`. */
    findOfDay(trainingId: string, date: Date): Promise<Array<{ name: string | null; date: Date }>> {
        return (
            this.repo
                .createQueryBuilder('session')
                .select(['session.name', 'session.date'])
                .where('session.training_id = :trainingId', { trainingId })
                // CAST, not « :: »: TypeORM reads « ::date » as a parameter named « date ».
                .andWhere(
                    `CAST(session.date AT TIME ZONE '${APP_TIME_ZONE}' AS date) = CAST(CAST(:day AS timestamptz) AT TIME ZONE '${APP_TIME_ZONE}' AS date)`,
                    { day: date },
                )
                .andWhere('session.status != :cancelled', {
                    cancelled: TrainingSessionStatus.CANCELLED,
                })
                .getMany()
        );
    }

    async codeExists(code: string): Promise<boolean> {
        const count = await this.repo.countBy({ code });
        return count > 0;
    }

    findByCode(code: string): Promise<TrainingSession | null> {
        return this.repo
            .createQueryBuilder('session')
            .innerJoinAndSelect('session.training', 'training')
            .leftJoinAndSelect('session.participants', 'participant')
            .leftJoinAndSelect('participant.member', 'participantMember')
            .leftJoinAndSelect('session.teams', 'team', FIXED_TEAM_JOIN_CONDITION)
            .leftJoinAndSelect('team.members', 'teamMember')
            .leftJoinAndSelect('teamMember.participant', 'teamMemberParticipant')
            .where('session.code = :code', { code })
            .getOne();
    }

    async findByCodeOrThrow(code: string): Promise<TrainingSession> {
        const session = await this.findByCode(code);
        if (!session) {
            this.logger.warn(`Training session not found with code: ${code}`);
            throw new NotFoundException('Séance introuvable.');
        }
        return session;
    }

    /**
     * Admin password hash of the session's training (column is `select: false`); null for an
     * unknown session code. The session code itself stays a clear lookup key.
     */
    async findTrainingAdminPasswordHash(sessionCode: string): Promise<string | null> {
        const session = await this.repo
            .createQueryBuilder('session')
            .innerJoin('session.training', 'training')
            .select('session.id')
            .addSelect(['training.id', 'training.adminPassword'])
            .where('session.code = :sessionCode', { sessionCode })
            .getOne();
        return session?.training?.adminPassword ?? null;
    }

    /** Loads a session for an admin whose password has already been verified (TrainingSessionAuthService). */
    findForAdmin(sessionCode: string): Promise<TrainingSession | null> {
        return this.repo
            .createQueryBuilder('session')
            .innerJoinAndSelect('session.training', 'training')
            .leftJoinAndSelect('session.participants', 'participant')
            .leftJoinAndSelect('participant.member', 'participantMember')
            .leftJoinAndSelect('session.teams', 'team', FIXED_TEAM_JOIN_CONDITION)
            .leftJoinAndSelect('team.members', 'teamMember')
            .leftJoinAndSelect('teamMember.participant', 'teamMemberParticipant')
            .where('session.code = :sessionCode', { sessionCode })
            .getOne();
    }

    touchLastActivity(sessionId: string): Promise<UpdateResult> {
        return this.repo.update(sessionId, { lastActivityAt: new Date() });
    }

    // A targeted .update() on purpose, not repo.save(session): the session loaded by
    // findForAdmin() carries a graph of relations (teams/members) whose inverse side
    // (team.session) is not hydrated - a save() would cascade and write session_id = NULL on those
    // teams (NOT NULL violation, seen under load test).
    closeSession(
        sessionId: string,
        closedAt: Date,
        closedBy: TrainingSessionClosedBy,
    ): Promise<UpdateResult> {
        return this.repo.update(sessionId, {
            status: TrainingSessionStatus.CLOSED,
            closedAt,
            closedBy,
        });
    }

    /**
     * Same as closeSession(), but only if the session is still open: false when it was not (e.g.
     * cancelled meanwhile by another request), nothing being written then.
     */
    async closeOpenSession(
        sessionId: string,
        closedAt: Date,
        closedBy: TrainingSessionClosedBy,
    ): Promise<boolean> {
        const result = await this.repo.update(
            { id: sessionId, status: TrainingSessionStatus.OPEN },
            { status: TrainingSessionStatus.CLOSED, closedAt, closedBy },
        );
        return (result.affected ?? 0) > 0;
    }

    // A targeted .update() too, for the same reason as closeSession().
    setCountsInStats(sessionId: string, countsInStats: boolean): Promise<UpdateResult> {
        return this.repo.update(sessionId, { countsInStats });
    }

    // A targeted .update() too, for the same reason as closeSession().
    updateClosingState(
        sessionId: string,
        state: TrainingSessionClosingState,
    ): Promise<UpdateResult> {
        return this.repo.update(sessionId, state);
    }

    findExpiredOpen(idleHours: number): Promise<TrainingSession[]> {
        const threshold = new Date();
        threshold.setHours(threshold.getHours() - idleHours);
        return this.repo.find({
            where: { status: TrainingSessionStatus.OPEN, lastActivityAt: LessThan(threshold) },
            // Named after its training in the job log.
            relations: { training: true },
        });
    }

    // Only the ones still open: a session closed by its admin meanwhile keeps its closing date.
    async closeMany(ids: string[], closedBy: TrainingSessionClosedBy): Promise<void> {
        if (!ids.length) return;
        await this.repo.update(
            { id: In(ids), status: TrainingSessionStatus.OPEN },
            { status: TrainingSessionStatus.CLOSED, closedAt: new Date(), closedBy },
        );
    }

    /**
     * Closed sessions nobody played in: no participant at all (whatever their status), or no round
     * ever generated - closed for at least `retentionDays`. Open sessions are never returned.
     * Cancelled sessions go through the same purge, with the same retention.
     * Their training and participants come along: the job log names the club and says why.
     */
    findClosedWithoutParticipantOrRound(retentionDays: number): Promise<TrainingSession[]> {
        const threshold = new Date();
        threshold.setDate(threshold.getDate() - retentionDays);
        return this.repo
            .createQueryBuilder('session')
            .leftJoinAndSelect('session.training', 'training')
            .leftJoinAndSelect('session.participants', 'participants')
            .where('session.status IN (:...statuses)', {
                statuses: [TrainingSessionStatus.CLOSED, TrainingSessionStatus.CANCELLED],
            })
            .andWhere('session.closedAt < :threshold', {
                threshold,
            })
            .andWhere(
                new Brackets((query) =>
                    query
                        .where(
                            'NOT EXISTS (SELECT 1 FROM training_participant participant WHERE participant.session_id = session.id)',
                        )
                        .orWhere(
                            'NOT EXISTS (SELECT 1 FROM training_round round WHERE round.session_id = session.id)',
                        ),
                ),
            )
            .getMany();
    }

    /** Participants, teams, rounds and matches go with their session (ON DELETE CASCADE). */
    async deleteMany(ids: string[]): Promise<void> {
        if (!ids.length) return;
        await this.repo.delete(ids);
        // Their matches leave every club ranking; the club of each is not known here.
        this.clubRankingCache.invalidate();
    }

    findAllByIdsWithRelations(ids: string[]): Promise<TrainingSession[]> {
        if (!ids.length) return Promise.resolve([]);
        return this.repo
            .createQueryBuilder('session')
            .innerJoinAndSelect('session.training', 'training')
            .leftJoinAndSelect('session.participants', 'participant')
            .leftJoinAndSelect('participant.member', 'participantMember')
            .leftJoinAndSelect('session.teams', 'team', FIXED_TEAM_JOIN_CONDITION)
            .leftJoinAndSelect('team.members', 'teamMember')
            .leftJoinAndSelect('teamMember.participant', 'teamMemberParticipant')
            .where('session.id IN (:...ids)', { ids })
            .getMany();
    }

    /** Codes of the sessions still open in which a roster member takes part. */
    async findOpenCodesWithMember(memberId: string): Promise<string[]> {
        const rows = await this.repo
            .createQueryBuilder('session')
            .select('DISTINCT session.code', 'code')
            .innerJoin('session.participants', 'participant')
            .where('participant.member_id = :memberId', { memberId })
            .andWhere('session.status = :status', { status: TrainingSessionStatus.OPEN })
            .getRawMany<{ code: string }>();
        return rows.map((row) => row.code);
    }

    /** Codes of every participant (present or gone) of the training's open sessions. */
    async findOpenParticipantCodes(trainingId: string): Promise<string[]> {
        const rows = await this.repo
            .createQueryBuilder('session')
            .select('DISTINCT participant.code', 'code')
            .innerJoin('session.participants', 'participant')
            .where('session.training_id = :trainingId', { trainingId })
            .andWhere('session.status = :status', { status: TrainingSessionStatus.OPEN })
            .getRawMany<{ code: string }>();
        return rows.map((row) => row.code);
    }

    /** Most recent first; on the same day, the last one created first. */
    findAllByTraining(trainingId: string): Promise<TrainingSession[]> {
        return this.repo
            .createQueryBuilder('session')
            .leftJoinAndSelect('session.participants', 'participant')
            .leftJoinAndSelect('participant.member', 'participantMember')
            .where('session.training_id = :trainingId', { trainingId })
            .orderBy('session.date', 'DESC')
            .addOrderBy('session.createdAt', 'DESC')
            .getMany();
    }

    /** Sessions of a club with their participants and the members behind them, most recent first. */
    private clubViewQuery(trainingId: string) {
        return this.repo
            .createQueryBuilder('session')
            .leftJoinAndSelect('session.participants', 'participant')
            .leftJoinAndSelect('participant.member', 'participantMember')
            .where('session.training_id = :trainingId', { trainingId })
            .orderBy('session.date', 'DESC')
            .addOrderBy('session.createdAt', 'DESC');
    }

    /** Every open session of the club, most recent first. */
    findOpenForClubView(trainingId: string): Promise<TrainingSession[]> {
        return this.clubViewQuery(trainingId)
            .andWhere('session.status = :open', { open: TrainingSessionStatus.OPEN })
            .getMany();
    }

    /** One page of the past (closed) sessions of the club, most recent first. */
    findPastForClubView(
        trainingId: string,
        offset: number,
        limit: number,
    ): Promise<TrainingSession[]> {
        return this.clubViewQuery(trainingId)
            .andWhere('session.status = :closed', { closed: TrainingSessionStatus.CLOSED })
            .skip(offset)
            .take(limit)
            .getMany();
    }

    /** Number of past (closed) sessions of the club: cancelled and open ones do not count. */
    countPastForClubView(trainingId: string): Promise<number> {
        return this.repo.count({
            where: { training: { id: trainingId }, status: TrainingSessionStatus.CLOSED },
        });
    }

    /** One session of the club, whatever its status but cancelled, with its participants. */
    findOneForClubView(trainingId: string, code: string): Promise<TrainingSession | null> {
        return this.clubViewQuery(trainingId)
            .andWhere('session.code = :code', { code })
            .andWhere('session.status != :cancelled', {
                cancelled: TrainingSessionStatus.CANCELLED,
            })
            .getOne();
    }

    /**
     * Sessions of the club up to the given one, included: the later ones are left out, so that the
     * club leaderboard read from a past session stays as it was then. Cancelled sessions do not
     * count.
     */
    async findIdsByTrainingUpTo(session: TrainingSession): Promise<string[]> {
        const rows = await this.repo
            .createQueryBuilder('session')
            .select('session.id', 'id')
            .where('session.training_id = :trainingId', { trainingId: session.training.id })
            .andWhere(
                new Brackets((query) =>
                    query
                        .where('session.date < :date', { date: session.date })
                        .orWhere('session.date = :date AND session.createdAt <= :createdAt', {
                            createdAt: session.createdAt,
                        })
                        .orWhere('session.id = :sessionId', { sessionId: session.id }),
                ),
            )
            .andWhere('session.status != :cancelled', {
                cancelled: TrainingSessionStatus.CANCELLED,
            })
            .getRawMany<{ id: string }>();
        return rows.map((row) => row.id);
    }

    /**
     * Sessions of a training whose Paris calendar day is in [`from`, `to`) (`YYYY-MM-DD`, either
     * bound open when null). Cancelled sessions, and those the admin left out of the statistics,
     * do not count: this is the single entry point of the sessions behind a ranking or stats.
     */
    async findIdsByTrainingBetween(
        trainingId: string,
        from: string | null,
        to: string | null,
    ): Promise<string[]> {
        const query = this.repo
            .createQueryBuilder('session')
            .select('session.id', 'id')
            .where('session.training_id = :trainingId', { trainingId })
            .andWhere('session.status != :cancelled', {
                cancelled: TrainingSessionStatus.CANCELLED,
            })
            .andWhere('session.counts_in_stats = true');
        if (from !== null) {
            query.andWhere(`${SESSION_PARIS_DAY} >= :from`, { from });
        }
        if (to !== null) {
            query.andWhere(`${SESSION_PARIS_DAY} < :to`, { to });
        }
        const rows = await query.getRawMany<{ id: string }>();
        return rows.map((row) => row.id);
    }

    /** Paris calendar day (`YYYY-MM-DD`) of the training's first session, cancelled ones left out, null without any. */
    async findFirstDayByTraining(trainingId: string): Promise<string | null> {
        const row = await this.repo
            .createQueryBuilder('session')
            .select(`to_char(MIN(${SESSION_PARIS_DAY}), 'YYYY-MM-DD')`, 'day')
            .where('session.training_id = :trainingId', { trainingId })
            .andWhere('session.status != :cancelled', {
                cancelled: TrainingSessionStatus.CANCELLED,
            })
            .getRawOne<{ day: string | null }>();
        return row?.day ?? null;
    }

    /**
     * Ids of the most recent sessions of a training (most recent first), excluding one. Cancelled
     * sessions do not count.
     */
    async findRecentIdsByTraining(
        trainingId: string,
        excludeSessionId: string,
        limit: number,
    ): Promise<string[]> {
        if (limit <= 0) {
            return [];
        }
        const rows = await this.repo
            .createQueryBuilder('session')
            .select('session.id', 'id')
            .where('session.training_id = :trainingId', { trainingId })
            .andWhere('session.id != :excludeSessionId', { excludeSessionId })
            .andWhere('session.status != :cancelled', {
                cancelled: TrainingSessionStatus.CANCELLED,
            })
            .orderBy('session.date', 'DESC')
            .addOrderBy('session.createdAt', 'DESC')
            .limit(limit)
            .getRawMany<{ id: string }>();
        return rows.map((row) => row.id);
    }

    findByIdWithTraining(id: string): Promise<TrainingSession | null> {
        return this.repo.findOne({ where: { id }, relations: { training: true } });
    }

    /** Code of the training's most recent session not cancelled; null when there is none. */
    async findLatestNotCancelledCode(trainingId: string): Promise<string | null> {
        const row = await this.repo
            .createQueryBuilder('session')
            .select('session.code', 'code')
            .where('session.training_id = :trainingId', { trainingId })
            .andWhere('session.status != :cancelled', {
                cancelled: TrainingSessionStatus.CANCELLED,
            })
            .orderBy('session.date', 'DESC')
            .addOrderBy('session.createdAt', 'DESC')
            .limit(1)
            .getRawOne<{ code: string }>();
        return row?.code ?? null;
    }

    /** Every session of the training with its counts, most recent first (cancelled ones included). */
    findStatsByTraining(trainingId: string): Promise<TrainingSessionStatsRow[]> {
        return this.repo.query(SESSION_STATS_SQL, [trainingId, MatchStatus.VALIDATED]);
    }

    /** Every OPEN session with the progress of its last round, most recently active first. */
    async findLiveStats(): Promise<TrainingSessionLiveStatsRow[]> {
        const rows: TrainingSessionLiveStatsRow[] = await this.repo.query(LIVE_STATS_SQL, [
            TrainingSessionStatus.OPEN,
            MatchStatus.VALIDATED,
            MatchStatus.PENDING,
            MatchStatus.ONGOING,
        ]);
        return rows.map((row) => ({
            ...row,
            date: new Date(row.date),
            lastActivityAt: new Date(row.lastActivityAt),
        }));
    }

    /** Played matches and players over the whole history (see PLAY_STATS_SQL). */
    async findPlayStats(): Promise<TrainingPlayStatsRow> {
        const rows: TrainingPlayStatsRow[] = await this.repo.query(PLAY_STATS_SQL, [
            TrainingSessionStatus.CANCELLED,
            MatchStatus.VALIDATED,
        ]);
        return rows[0] ?? { matchesPlayed: 0, distinctPlayers: 0 };
    }

    /** One row per roster member of the training, cancelled sessions left out. */
    findMemberStatsByTraining(trainingId: string): Promise<TrainingMemberStatsRow[]> {
        return this.repo.query(MEMBER_STATS_SQL, [
            trainingId,
            TrainingSessionStatus.CANCELLED,
            MatchStatus.VALIDATED,
        ]);
    }
}
