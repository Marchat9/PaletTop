import { TrainingClubRankingCache } from '../services/training-club-ranking-cache.service';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, LessThan, Repository, UpdateResult } from 'typeorm';
import { TrainingSession } from 'src/entities/training-session.entity';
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
            .where('session.training_id = :trainingId', { trainingId })
            .orderBy('session.date', 'DESC')
            .addOrderBy('session.createdAt', 'DESC')
            .getMany();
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
     * bound open when null).
     */
    async findIdsByTrainingBetween(
        trainingId: string,
        from: string | null,
        to: string | null,
    ): Promise<string[]> {
        const query = this.repo
            .createQueryBuilder('session')
            .select('session.id', 'id')
            .where('session.training_id = :trainingId', { trainingId });
        if (from !== null) {
            query.andWhere(`${SESSION_PARIS_DAY} >= :from`, { from });
        }
        if (to !== null) {
            query.andWhere(`${SESSION_PARIS_DAY} < :to`, { to });
        }
        const rows = await query.getRawMany<{ id: string }>();
        return rows.map((row) => row.id);
    }

    /** Paris calendar day (`YYYY-MM-DD`) of the training's first session, null without any. */
    async findFirstDayByTraining(trainingId: string): Promise<string | null> {
        const row = await this.repo
            .createQueryBuilder('session')
            .select(`to_char(MIN(${SESSION_PARIS_DAY}), 'YYYY-MM-DD')`, 'day')
            .where('session.training_id = :trainingId', { trainingId })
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
}
