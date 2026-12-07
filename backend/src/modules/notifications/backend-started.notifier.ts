import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { NotificationEventType } from './notification-event.types';
import { NotificationService } from './notification.service';
import { startupNotificationsEnabled } from './startup-notifications';

interface MigrationRow {
    name: string;
}

/**
 * Tells the super-admin the backend is up: a restart nobody asked for means it crashed. By then
 * the migrations have run, since the connection is only established once they are done.
 */
@Injectable()
export class BackendStartedNotifier {
    private readonly logger = new Logger(BackendStartedNotifier.name);

    constructor(
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly notifications: NotificationService,
    ) {}

    /** Called once the server listens: an earlier message would also go out when the port is taken. */
    async notifyStarted(): Promise<void> {
        if (!startupNotificationsEnabled()) return;
        this.notifications.publish({
            type: NotificationEventType.BACKEND_STARTED,
            version: process.env.APP_VERSION || null,
            lastMigration: await this.lastMigration(),
        });
    }

    /** Null when there is none, e.g. in dev-bdd mode where the schema is synchronised instead. */
    private async lastMigration(): Promise<string | null> {
        try {
            const table = this.dataSource.options.migrationsTableName ?? 'migrations';
            const rows: MigrationRow[] = await this.dataSource.query(
                `SELECT name FROM "${table}" ORDER BY id DESC LIMIT 1`,
            );
            return rows[0]?.name ?? null;
        } catch (error) {
            this.logger.debug(`Last migration unknown: ${String(error)}`);
            return null;
        }
    }
}
