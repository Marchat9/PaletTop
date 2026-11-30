import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Transactional } from 'typeorm-transactional';
import { TrainingSession } from 'src/entities/training-session.entity';
import {
    PendingMatchesStrategy,
    TrainingRoundStatus,
    TrainingSessionClosedBy,
    TrainingSessionStatus,
} from 'src/enum/training.enum';
import { TrainingMatchRepository } from 'src/modules/training/repositories/training-match.repository';
import { TrainingRoundRepository } from 'src/modules/training/repositories/training-round.repository';
import { TrainingSessionRepository } from 'src/modules/training/repositories/training-session.repository';
import { TrainingClubRankingCache } from 'src/modules/training/services/training-club-ranking-cache.service';
import { TrainingRealtimeGateway } from 'src/modules/training/training-realtime.gateway';
import {
    hasUnfinishedMatch,
    statusAfterRestore,
} from 'src/modules/training/utils/round-status.utils';
import { SESSION_NOT_FOUND } from './super-admin-id.pipe';

/**
 * Super-admin actions on a training session: force-close, cancel and restore. Each one writes in a
 * single transaction, then drops the cached club ranking (a cancel, a restore or a dropped round
 * moves it) and broadcasts the session once committed (like the organizer closing).
 */
@Injectable()
export class SuperAdminTrainingSessionsService {
    private readonly logger = new Logger(SuperAdminTrainingSessionsService.name);

    constructor(
        private readonly trainingSessionRepo: TrainingSessionRepository,
        private readonly trainingRoundRepo: TrainingRoundRepository,
        private readonly trainingMatchRepo: TrainingMatchRepository,
        private readonly trainingRealtimeGateway: TrainingRealtimeGateway,
        private readonly clubRankingCache: TrainingClubRankingCache,
    ) {}

    async forceClose(sessionId: string, strategy: PendingMatchesStrategy): Promise<void> {
        const session = await this.findOrThrow(sessionId);
        if (session.status !== TrainingSessionStatus.OPEN) {
            this.logger.warn(
                `Force-close refused: training session ${session.code} is ${session.status}`,
            );
            throw new BadRequestException('Seule une séance ouverte peut être clôturée.');
        }

        await this.applyForceClose(session, strategy);
        this.clubRankingCache.invalidate(session.training?.id);
        this.logger.log(
            `Training session ${session.code} force-closed by the super-admin (${strategy})`,
        );
        this.trainingRealtimeGateway.emitSessionUpdatedFrom(session);
    }

    async cancel(sessionId: string, confirmationCode: string): Promise<void> {
        const session = await this.findOrThrow(sessionId);
        if (confirmationCode.trim().toUpperCase() !== session.code) {
            this.logger.warn(`Cancel refused: wrong confirmation code for session ${session.code}`);
            throw new BadRequestException('Le code saisi ne correspond pas à la séance.');
        }
        if (session.status === TrainingSessionStatus.CANCELLED) {
            this.logger.warn(`Cancel refused: training session ${session.code} already cancelled`);
            throw new BadRequestException('Cette séance est déjà annulée.');
        }

        const previousStatus = session.status;
        await this.applyCancel(session);
        this.clubRankingCache.invalidate(session.training?.id);
        this.logger.log(
            `Training session ${session.code} cancelled by the super-admin (was ${previousStatus})`,
        );
        this.trainingRealtimeGateway.emitSessionUpdatedFrom(session);
    }

    async restore(sessionId: string): Promise<TrainingSessionStatus> {
        const session = await this.findOrThrow(sessionId);
        if (session.status !== TrainingSessionStatus.CANCELLED) {
            this.logger.warn(
                `Restore refused: training session ${session.code} is ${session.status}`,
            );
            throw new BadRequestException('Seule une séance annulée peut être rétablie.');
        }

        await this.applyRestore(session);
        this.clubRankingCache.invalidate(session.training?.id);
        this.logger.log(
            `Training session ${session.code} restored by the super-admin as ${session.status}`,
        );
        this.trainingRealtimeGateway.emitSessionUpdatedFrom(session);
        return session.status;
    }

    /** Loaded with the relations the realtime projections need (training, participants, teams). */
    private async findOrThrow(sessionId: string): Promise<TrainingSession> {
        const [session] = await this.trainingSessionRepo.findAllByIdsWithRelations([sessionId]);
        if (!session) {
            this.logger.warn(`Training session not found with id: ${sessionId}`);
            throw new NotFoundException(SESSION_NOT_FOUND);
        }
        return session;
    }

    /**
     * KEEP_SCORED deletes the unplayed matches before validating the scored ones: a match a
     * player moves to ENDED in between escapes the delete (status checked in the DELETE itself)
     * and is then validated, instead of being left ENDED in a closed round.
     */
    @Transactional()
    private async applyForceClose(
        session: TrainingSession,
        strategy: PendingMatchesStrategy,
    ): Promise<void> {
        const round = await this.trainingRoundRepo.findLatestBySession(session.id);
        if (round?.status === TrainingRoundStatus.OPEN) {
            if (strategy === PendingMatchesStrategy.DROP_ROUND) {
                await this.trainingRoundRepo.deleteRound(round.id);
                this.logger.log(
                    `Round ${round.roundNumber} of training session ${session.code} deleted`,
                );
            } else {
                await this.trainingMatchRepo.deletePendingInRound(round.id);
                await this.trainingMatchRepo.validateEnded(round.id);
                await this.trainingRoundRepo.closeRound(round.id);
                this.logger.log(
                    `Round ${round.roundNumber} of training session ${session.code} closed with its scored matches`,
                );
            }
        }

        // The status was checked before the transaction: a cancel committed since then must not be
        // overwritten. Throwing rolls back the round changes above.
        const closedAt = new Date();
        const closed = await this.trainingSessionRepo.closeOpenSession(
            session.id,
            closedAt,
            TrainingSessionClosedBy.SUPER_ADMIN,
        );
        if (!closed) {
            this.logger.warn(
                `Force-close aborted: training session ${session.code} is no longer open`,
            );
            throw new BadRequestException('Seule une séance ouverte peut être clôturée.');
        }
        session.status = TrainingSessionStatus.CLOSED;
        session.closedAt = closedAt;
        session.closedBy = TrainingSessionClosedBy.SUPER_ADMIN;
    }

    /**
     * The open round is closed as it is: its matches are kept for a later restore. The status and
     * closing origin the session had are recorded, for the restore to put them back.
     */
    @Transactional()
    private async applyCancel(session: TrainingSession): Promise<void> {
        const round = await this.trainingRoundRepo.findLatestBySession(session.id);
        if (round?.status === TrainingRoundStatus.OPEN) {
            await this.trainingRoundRepo.closeRound(round.id);
        }

        // An already closed session keeps its closing date.
        const closedAt = session.closedAt ?? new Date();
        const cancelledFromStatus = session.status;
        const cancelledFromClosedBy = session.closedBy;
        await this.trainingSessionRepo.updateClosingState(session.id, {
            status: TrainingSessionStatus.CANCELLED,
            closedAt,
            closedBy: TrainingSessionClosedBy.SUPER_ADMIN,
            cancelledFromStatus,
            cancelledFromClosedBy,
        });
        session.status = TrainingSessionStatus.CANCELLED;
        session.closedAt = closedAt;
        session.closedBy = TrainingSessionClosedBy.SUPER_ADMIN;
        session.cancelledFromStatus = cancelledFromStatus;
        session.cancelledFromClosedBy = cancelledFromClosedBy;
    }

    /**
     * Puts the session back as it was before the cancel:
     * - cancelled while CLOSED: CLOSED again, closing date and author kept, rounds untouched;
     * - cancelled while OPEN: OPEN again; the last round is reopened only if one of its matches is
     *   still to validate, otherwise it stays closed so the organizer can generate the next one;
     * - previous state unknown (cancelled before it was recorded): OPEN with the last round reopened
     *   when a match is still to validate, CLOSED otherwise.
     */
    @Transactional()
    private async applyRestore(session: TrainingSession): Promise<void> {
        const round = await this.trainingRoundRepo.findLatestBySession(session.id);
        const unfinishedRound = round && hasUnfinishedMatch(round) ? round : null;
        const backToOpen =
            statusAfterRestore(session.cancelledFromStatus, unfinishedRound !== null) ===
            TrainingSessionStatus.OPEN;

        if (!backToOpen) {
            // Unknown previous state: the cancel author stays the closing one.
            const closedBy =
                session.cancelledFromStatus === null
                    ? session.closedBy
                    : session.cancelledFromClosedBy;
            await this.trainingSessionRepo.updateClosingState(session.id, {
                status: TrainingSessionStatus.CLOSED,
                closedAt: session.closedAt,
                closedBy,
                cancelledFromStatus: null,
                cancelledFromClosedBy: null,
            });
            session.status = TrainingSessionStatus.CLOSED;
            session.closedBy = closedBy;
            session.cancelledFromStatus = null;
            session.cancelledFromClosedBy = null;
            return;
        }

        if (unfinishedRound) {
            await this.trainingRoundRepo.reopenRound(unfinishedRound.id);
        }
        const lastActivityAt = new Date();
        await this.trainingSessionRepo.updateClosingState(session.id, {
            status: TrainingSessionStatus.OPEN,
            closedAt: null,
            closedBy: null,
            lastActivityAt,
            cancelledFromStatus: null,
            cancelledFromClosedBy: null,
        });
        session.status = TrainingSessionStatus.OPEN;
        session.closedAt = null;
        session.closedBy = null;
        session.lastActivityAt = lastActivityAt;
        session.cancelledFromStatus = null;
        session.cancelledFromClosedBy = null;
    }
}
