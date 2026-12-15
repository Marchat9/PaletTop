import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { describe, expect, it, vi } from 'vitest';
import { CleanupConfig, DEFAULT_CLEANUP_CONFIG } from 'src/config/cleanup.config';
import { CleanupService } from './cleanup.service';

function makeService(config: CleanupConfig) {
    const tournamentRepo = {
        findExpiredCompleted: vi.fn(() => Promise.resolve([{ id: 't1', code: 'AAAA' }])),
        findExpiredDrafts: vi.fn(() => Promise.resolve([])),
        findExpiredActive: vi.fn(() => Promise.resolve([])),
        deleteMany: vi.fn(() => Promise.resolve()),
    };
    const appSettingsService = { get: vi.fn(() => Promise.resolve(config)) };
    const publish = vi.fn();
    const service = new CleanupService(
        appSettingsService as never,
        {} as never,
        tournamentRepo as never,
        { publish } as never,
    );
    return { service, tournamentRepo, appSettingsService, publish };
}

describe('CleanupService', () => {
    it('reads the setting on each run and applies the enabled rules only', async () => {
        const { service, tournamentRepo, appSettingsService } = makeService({
            ...DEFAULT_CLEANUP_CONFIG,
            completed: { enabled: true, retentionDays: 30 },
            draft: { enabled: false, retentionDays: 7, maxFutureDays: 365 },
        });

        await service.runCleanup();

        expect(appSettingsService.get).toHaveBeenCalledWith('tournament_cleanup');
        expect(tournamentRepo.findExpiredCompleted).toHaveBeenCalledWith(30);
        expect(tournamentRepo.findExpiredDrafts).not.toHaveBeenCalled();
        expect(tournamentRepo.findExpiredActive).toHaveBeenCalledWith(7);
        expect(tournamentRepo.deleteMany).toHaveBeenCalledWith(['t1']);
    });

    it('tells the super-admin what the run deleted', async () => {
        const { service, publish } = makeService(DEFAULT_CLEANUP_CONFIG);

        await service.runCleanup();

        expect(publish).toHaveBeenCalledTimes(1);
        const event = publish.mock.calls[0][0];
        expect(event.type).toBe(NotificationEventType.CLEANUP_DELETED);
        expect(event.scope).toBe('tournaments');
        expect(event.lines[0]).toContain('1 tournoi(s) supprimé(s)');
    });

    it('words the draft rule so that it can be understood', async () => {
        const { service, tournamentRepo, publish } = makeService(DEFAULT_CLEANUP_CONFIG);
        tournamentRepo.findExpiredDrafts.mockResolvedValue([
            { id: 'd1', code: 'DRAF', name: 'Test', date: new Date(), createdAt: new Date() },
        ] as never);

        await service.runCleanup();

        const lines: string[] = publish.mock.calls[0][0].lines;
        expect(lines).toContain('Nettoyage des tournois : 2 tournoi(s) supprimé(s)');
        expect(lines.join('\n')).toContain(
            'Brouillon créé il y a plus de 7 j, dont la date prévue est dans plus de 365 j ou antérieure à sa création · Test (DRAF)',
        );
    });

    it('tells the super-admin when there was nothing to delete', async () => {
        const { service, tournamentRepo, publish } = makeService(DEFAULT_CLEANUP_CONFIG);
        tournamentRepo.findExpiredCompleted.mockImplementation(() => Promise.resolve([]));

        await service.runCleanup();

        expect(tournamentRepo.deleteMany).not.toHaveBeenCalled();
        expect(publish).toHaveBeenCalledTimes(1);
        const event = publish.mock.calls[0][0];
        expect(event.type).toBe(NotificationEventType.CLEANUP_NOTHING);
        expect(event.scope).toBe('tournaments');
        expect(event.lines).toEqual(['Nettoyage des tournois : rien à supprimer']);
    });

    it('tells the super-admin that the run failed, after what it had already deleted', async () => {
        const { service, tournamentRepo, publish } = makeService(DEFAULT_CLEANUP_CONFIG);
        tournamentRepo.findExpiredDrafts.mockImplementation(() =>
            Promise.reject(new Error('db down')),
        );

        await expect(service.runCleanup()).rejects.toThrow('db down');

        expect(publish.mock.calls.map(([event]) => event.type)).toEqual([
            NotificationEventType.CLEANUP_DELETED,
            NotificationEventType.CLEANUP_FAILED,
        ]);
        expect(publish.mock.calls[1][0]).toMatchObject({
            scope: 'tournaments',
            message: 'db down',
        });
    });

    it('does not claim there was nothing to delete when the run failed', async () => {
        const { service, tournamentRepo, publish } = makeService(DEFAULT_CLEANUP_CONFIG);
        tournamentRepo.findExpiredCompleted.mockImplementation(() =>
            Promise.reject(new Error('db down')),
        );

        await expect(service.runCleanup()).rejects.toThrow('db down');

        expect(publish.mock.calls.map(([event]) => event.type)).toEqual([
            NotificationEventType.CLEANUP_FAILED,
        ]);
    });
});
