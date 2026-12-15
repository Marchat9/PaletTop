import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { NotificationService } from 'src/modules/notifications/notification.service';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Subscription } from 'rxjs';
import { registerIdleCron, rescheduleIdleCron } from 'src/utils/register-idle-cron.util';
import { TrainingCleanupConfig } from 'src/config/training-cleanup.config';
import { AppSettingKey } from 'src/enum/app-setting.enum';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { errorMessage } from 'src/utils/error-message.util';
import { TrainingSessionRepository } from '../repositories/training-session.repository';

const JOB_NAME = 'training-session-cleanup';

import { trainingCleanupLogLines } from '../utils/training-job-log.utils';
@Injectable()
export class TrainingCleanupService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(TrainingCleanupService.name);
    private subscription?: Subscription;

    constructor(
        private readonly appSettingsService: AppSettingsService,
        private readonly schedulerRegistry: SchedulerRegistry,
        private readonly trainingSessionRepo: TrainingSessionRepository,
        private readonly notifications: NotificationService,
    ) {}

    async onModuleInit(): Promise<void> {
        const config = await this.appSettingsService.get(AppSettingKey.TRAINING_CLEANUP);
        this.schedule(config, false);
        this.subscription = this.appSettingsService.watch(
            AppSettingKey.TRAINING_CLEANUP,
            (updated) => this.schedule(updated, true),
        );
    }

    onModuleDestroy(): void {
        this.subscription?.unsubscribe();
    }

    private schedule(config: TrainingCleanupConfig, isReschedule: boolean): void {
        const register = isReschedule ? rescheduleIdleCron : registerIdleCron;
        register(
            this.logger,
            this.schedulerRegistry,
            {
                enabled: config.enabled,
                cronExpression: config.cronExpression,
                jobName: JOB_NAME,
                disabledMessage: "Nettoyage des sessions d'entraînement vides désactivé.",
                scheduledMessage: `Nettoyage des sessions d'entraînement vides planifié (cron: "${config.cronExpression}").`,
            },
            () => this.runCleanup(),
        );
    }

    /** Deletes the sessions closed for a while without any participant or without any round. */
    async runCleanup(): Promise<void> {
        try {
            await this.deleteEmptySessions();
        } catch (error) {
            this.notifications.publish({
                type: NotificationEventType.CLEANUP_FAILED,
                scope: 'training_sessions',
                message: errorMessage(error),
            });
            throw error;
        }
    }

    private async deleteEmptySessions(): Promise<void> {
        const config = await this.appSettingsService.get(AppSettingKey.TRAINING_CLEANUP);
        const empty = await this.trainingSessionRepo.findClosedWithoutParticipantOrRound(
            config.retentionDays,
        );
        if (empty.length) {
            await this.trainingSessionRepo.deleteMany(empty.map((session) => session.id));
        }
        const lines = trainingCleanupLogLines(empty, config.retentionDays);
        for (const line of lines) {
            this.logger.log(line);
        }
        this.notifications.publish({
            type: empty.length
                ? NotificationEventType.CLEANUP_DELETED
                : NotificationEventType.CLEANUP_NOTHING,
            scope: 'training_sessions',
            lines,
        });
    }
}
