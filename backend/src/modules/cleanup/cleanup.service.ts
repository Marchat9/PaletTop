import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { NotificationService } from 'src/modules/notifications/notification.service';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Subscription } from 'rxjs';
import { registerIdleCron, rescheduleIdleCron } from 'src/utils/register-idle-cron.util';
import { CleanupConfig } from 'src/config/cleanup.config';
import { Tournament } from 'src/entities/tournament.entity';
import { AppSettingKey } from 'src/enum/app-setting.enum';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { TournamentRepository } from 'src/modules/tournaments/repositories/tournament.repository';
import { errorMessage } from 'src/utils/error-message.util';

const JOB_NAME = 'tournament-cleanup';

import {
    activeDetail,
    completedDetail,
    draftDetail,
    TournamentCleanupGroup,
    tournamentCleanupLogLines,
} from './cleanup-log.utils';
function countDeleted(groups: TournamentCleanupGroup[]): number {
    return groups.reduce((sum, group) => sum + group.tournaments.length, 0);
}

@Injectable()
export class CleanupService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(CleanupService.name);
    private subscription?: Subscription;

    constructor(
        private readonly appSettingsService: AppSettingsService,
        private readonly schedulerRegistry: SchedulerRegistry,
        private readonly tournamentRepo: TournamentRepository,
        private readonly notifications: NotificationService,
    ) {}

    async onModuleInit(): Promise<void> {
        const config = await this.appSettingsService.get(AppSettingKey.TOURNAMENT_CLEANUP);
        this.schedule(config, false);
        // The super-admin may change the schedule at runtime: the job follows without a restart.
        this.subscription = this.appSettingsService.watch(
            AppSettingKey.TOURNAMENT_CLEANUP,
            (updated) => this.schedule(updated, true),
        );
    }

    onModuleDestroy(): void {
        this.subscription?.unsubscribe();
    }

    private schedule(config: CleanupConfig, isReschedule: boolean): void {
        const register = isReschedule ? rescheduleIdleCron : registerIdleCron;
        register(
            this.logger,
            this.schedulerRegistry,
            {
                enabled: config.enabled,
                cronExpression: config.cronExpression,
                jobName: JOB_NAME,
                disabledMessage: 'Nettoyage automatique des tournois désactivé.',
                scheduledMessage: `Nettoyage automatique des tournois planifié (cron: "${config.cronExpression}").`,
            },
            () => this.runCleanup(),
        );
    }

    async runCleanup(): Promise<void> {
        const groups: TournamentCleanupGroup[] = [];
        try {
            await this.applyRules(groups);
        } catch (error) {
            // What the earlier rules deleted is gone for good: it is still reported.
            if (countDeleted(groups)) this.report(groups);
            this.notifications.publish({
                type: NotificationEventType.CLEANUP_FAILED,
                scope: 'tournaments',
                message: errorMessage(error),
            });
            throw error;
        }
        this.report(groups);
    }

    /** Adds to `groups` what each enabled rule deleted, as soon as it is done. */
    private async applyRules(groups: TournamentCleanupGroup[]): Promise<void> {
        // Read on each run: rule toggles and retention days changed meanwhile apply right away.
        const config = await this.appSettingsService.get(AppSettingKey.TOURNAMENT_CLEANUP);

        if (config.completed.enabled) {
            groups.push({
                rule: `Terminé depuis plus de ${config.completed.retentionDays} j`,
                tournaments: await this.cleanupRule(() =>
                    this.tournamentRepo.findExpiredCompleted(config.completed.retentionDays),
                ),
                detail: completedDetail,
            });
        }

        if (config.draft.enabled) {
            groups.push({
                rule: `Brouillon créé il y a plus de ${config.draft.retentionDays} j, dont la date prévue est dans plus de ${config.draft.maxFutureDays} j ou antérieure à sa création`,
                tournaments: await this.cleanupRule(() =>
                    this.tournamentRepo.findExpiredDrafts(
                        config.draft.retentionDays,
                        config.draft.maxFutureDays,
                    ),
                ),
                detail: draftDetail,
            });
        }

        if (config.active.enabled) {
            groups.push({
                rule: `Actif depuis plus de ${config.active.retentionDays} j`,
                tournaments: await this.cleanupRule(() =>
                    this.tournamentRepo.findExpiredActive(config.active.retentionDays),
                ),
                detail: activeDetail,
            });
        }
    }

    private report(groups: TournamentCleanupGroup[]): void {
        const lines = tournamentCleanupLogLines(groups);
        for (const line of lines) {
            this.logger.log(line);
        }
        this.notifications.publish({
            type: countDeleted(groups)
                ? NotificationEventType.CLEANUP_DELETED
                : NotificationEventType.CLEANUP_NOTHING,
            scope: 'tournaments',
            lines,
        });
    }

    /** Deletes the tournaments one rule found, and returns them for the log. */
    private async cleanupRule(find: () => Promise<Tournament[]>): Promise<Tournament[]> {
        const expired = await find();
        if (expired.length) {
            await this.tournamentRepo.deleteMany(expired.map((tournament) => tournament.id));
        }
        return expired;
    }
}
