import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataSource } from 'typeorm';
import { BackendStartedNotifier } from './backend-started.notifier';
import { NotificationEventType } from './notification-event.types';
import { NotificationService } from './notification.service';

function build(query: () => Promise<unknown>) {
    const publish = vi.fn();
    const dataSource = {
        options: { migrationsTableName: 'typeorm_migrations' },
        query: vi.fn(query),
    };
    const notifier = new BackendStartedNotifier(
        dataSource as unknown as DataSource,
        { publish } as unknown as NotificationService,
    );
    return { notifier, publish, dataSource };
}

describe('BackendStartedNotifier', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('tells the version and the last migration applied', async () => {
        vi.stubEnv('APP_VERSION', '1.4.0');
        const { notifier, publish, dataSource } = build(() =>
            Promise.resolve([{ name: 'AddMatchesSessionTimestamps1795100000000' }]),
        );

        await notifier.onApplicationBootstrap();

        expect(dataSource.query).toHaveBeenCalledWith(
            expect.stringContaining('"typeorm_migrations"'),
        );

        expect(publish).toHaveBeenCalledWith({
            type: NotificationEventType.BACKEND_STARTED,
            version: '1.4.0',
            lastMigration: 'AddMatchesSessionTimestamps1795100000000',
        });
    });

    it('still tells it started when there is no migrations table', async () => {
        vi.stubEnv('APP_VERSION', '');
        const { notifier, publish } = build(() =>
            Promise.reject(new Error('relation does not exist')),
        );

        await notifier.onApplicationBootstrap();

        expect(publish).toHaveBeenCalledWith({
            type: NotificationEventType.BACKEND_STARTED,
            version: null,
            lastMigration: null,
        });
    });
});
