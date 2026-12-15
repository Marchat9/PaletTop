import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { NotificationService } from 'src/modules/notifications/notification.service';
import { errorMessage } from 'src/utils/error-message.util';
import { Transactional } from 'typeorm-transactional';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Subscription } from 'rxjs';
import { registerIdleCron, rescheduleIdleCron } from 'src/utils/register-idle-cron.util';
import { TrainingAutoCloseConfig } from 'src/config/training-auto-close.config';
import { AppSettingKey } from 'src/enum/app-setting.enum';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import { TrainingRoundRepository } from '../repositories/training-round.repository';
import { hasUnfinishedMatch, isUnstartedRound } from '../utils/round-status.utils';
import { TrainingRoundStatus, TrainingSessionClosedBy } from 'src/enum/training.enum';
import { TrainingRealtimeGateway } from '../training-realtime.gateway';
import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { TrainingSession } from 'src/entities/training-session.entity';
import {
    AutoCloseOutcome,
    autoCloseLogLines,
    sessionLogLabel,
} from '../utils/training-job-log.utils';

const JOB_NAME = 'training-session-auto-close';

@Injectable()
export class TrainingAutoCloseService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(TrainingAutoCloseService.name);
    private subscription?: Subscription;

    constructor(
        private readonly appSettingsService: AppSettingsService,
        private readonly schedulerRegistry: SchedulerRegistry,
        private readonly trainingSessionRepo: TrainingSessionRepository,
        private readonly trainingRealtimeGateway: TrainingRealtimeGateway,
        private readonly trainingRoundRepo: TrainingRoundRepository,
        private readonly clubRankingCache: TrainingClubRankingCache,
        private readonly notifications: NotificationService,
    ) {}

    async onModuleInit(): Promise<void> {
        const config = await this.appSettingsService.get(AppSettingKey.TRAINING_AUTO_CLOSE);
        this.schedule(config, false);
        this.subscription = this.appSettingsService.watch(
            AppSettingKey.TRAINING_AUTO_CLOSE,
            (updated) => this.schedule(updated, true),
        );
    }

    onModuleDestroy(): void {
        this.subscription?.unsubscribe();
    }

    private schedule(config: TrainingAutoCloseConfig, isReschedule: boolean): void {
        const register = isReschedule ? rescheduleIdleCron : registerIdleCron;
        register(
            this.logger,
            this.schedulerRegistry,
            {
                enabled: config.enabled,
                cronExpression: config.cronExpression,
                jobName: JOB_NAME,
                disabledMessage: "Clôture automatique des sessions d'entraînement désactivée.",
                scheduledMessage: `Clôture automatique des sessions d'entraînement planifiée (cron: "${config.cronExpression}").`,
            },
            () => this.runAutoClose(),
        );
    }

    async runAutoClose(): Promise<void> {
        try {
            await this.closeIdleSessions();
        } catch (error) {
            this.notifyFailure(errorMessage(error));
            throw error;
        }
    }

    private async closeIdleSessions(): Promise<void> {
        const config = await this.appSettingsService.get(AppSettingKey.TRAINING_AUTO_CLOSE);
        const expired = await this.trainingSessionRepo.findExpiredOpen(config.idleHours);

        const outcomes: AutoCloseOutcome[] = [];
        const failures: string[] = [];
        for (const session of expired) {
            try {
                outcomes.push(await this.closeIdleSession(session));
            } catch (error) {
                // Rolled back alone: the other sessions are still closed, this one is retried on
                // the next run.
                this.logger.error(`Auto-close failed for ${sessionLogLabel(session)}`, error);
                failures.push(`${sessionLogLabel(session)} : ${errorMessage(error)}`);
            }
        }
        const lines = autoCloseLogLines(outcomes, config.idleHours);
        for (const line of lines) {
            this.logger.log(line);
        }

        const closable = outcomes
            .filter((outcome) => outcome.kind !== 'leftOpen')
            .map((outcome) => outcome.session);
        // With nothing but failures, the sum-up would read « aucune séance à clôturer ».
        if (outcomes.length || !failures.length) {
            this.notifications.publish({
                type: closable.length
                    ? NotificationEventType.CLEANUP_DELETED
                    : NotificationEventType.CLEANUP_NOTHING,
                scope: 'training_auto_close',
                lines,
            });
        }
        if (failures.length) this.notifyFailure(failures.join('\n'));
        if (!closable.length) return;
        for (const session of closable) {
            this.clubRankingCache.invalidate(session.training?.id);
        }

        const reloaded = await this.trainingSessionRepo.findAllByIdsWithRelations(
            closable.map((s) => s.id),
        );
        for (const session of reloaded) {
            this.trainingRealtimeGateway.emitSessionUpdatedFrom(session);
        }
    }

    private notifyFailure(message: string): void {
        this.notifications.publish({
            type: NotificationEventType.CLEANUP_FAILED,
            scope: 'training_auto_close',
            message,
        });
    }

    /**
     * The round and the session are closed together or not at all: a session left open with its
     * round closed could no longer be scored, without anything saying why.
     */
    @Transactional()
    private async closeIdleSession(session: TrainingSession): Promise<AutoCloseOutcome> {
        const outcome = await this.closeFinishedRound(session);
        if (outcome.kind !== 'leftOpen') {
            await this.trainingSessionRepo.closeMany([session.id], TrainingSessionClosedBy.AUTO);
        }
        return outcome;
    }

    /**
     * Whether the idle session can be closed. With every round closed, it can. With a round in
     * progress whose matches are all validated, that round is closed first. With a round drawn
     * but never begun (every match still pending), that round is deleted: nothing played is lost.
     * With a match begun or unvalidated, the round and the session are both left open.
     */
    private async closeFinishedRound(session: TrainingSession): Promise<AutoCloseOutcome> {
        const round = await this.trainingRoundRepo.findLatestBySession(session.id);
        if (!round || round.status !== TrainingRoundStatus.OPEN) {
            return { kind: 'closed', session };
        }
        if (!hasUnfinishedMatch(round)) {
            await this.trainingRoundRepo.closeRound(round.id);
            return { kind: 'closedWithRound', session, roundNumber: round.roundNumber };
        }
        // The delete re-checks that no match has begun: one started since the read keeps the round.
        if (
            isUnstartedRound(round) &&
            (await this.trainingRoundRepo.deleteRoundIfUnstarted(round.id))
        ) {
            return { kind: 'closedDroppingRound', session, roundNumber: round.roundNumber };
        }
        return { kind: 'leftOpen', session, roundNumber: round.roundNumber };
    }
}
