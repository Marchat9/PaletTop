import { describe, expect, it } from 'vitest';
import { CompetitionMode } from 'src/enum/tounament.enum';
import { NotificationEvent, NotificationEventType } from './notification-event.types';
import { formatDuration, renderNotification } from './notification-templates';

// The tests run in this time zone whatever the machine's.
process.env.TZ = 'Europe/Paris';

describe('formatDuration', () => {
    it('writes hours and minutes, or minutes alone under an hour', () => {
        const from = new Date('2026-12-07T13:00:00Z');
        expect(formatDuration(from, new Date('2026-12-07T16:40:00Z'))).toBe('3 h 40 min');
        expect(formatDuration(from, new Date('2026-12-07T14:05:00Z'))).toBe('1 h 05 min');
        expect(formatDuration(from, new Date('2026-12-07T13:45:00Z'))).toBe('45 min');
    });
});

describe('renderNotification', () => {
    it('sums a completed tournament up with its rounds and total duration', () => {
        const text = renderNotification({
            type: NotificationEventType.TOURNAMENT_COMPLETED,
            name: 'Open de Vertou',
            competitionMode: CompetitionMode.STANDARD,
            teamCount: 12,
            activatedAt: new Date('2026-12-07T13:00:00Z'),
            completedAt: new Date('2026-12-07T16:40:00Z'),
            rounds: [
                {
                    number: 1,
                    openedAt: new Date('2026-12-07T13:00:00Z'),
                    closedAt: new Date('2026-12-07T13:45:00Z'),
                },
                { number: 2, openedAt: new Date('2026-12-07T13:50:00Z'), closedAt: null },
                { number: 3, openedAt: null, closedAt: null },
            ],
        });

        expect(text).toContain('Open de Vertou');
        expect(text).toContain('Standard · 12 équipes');
        expect(text).toContain('Durée totale : 3 h 40 min');
        expect(text).toContain('Rounds joués : 3');
        expect(text).toContain('Round 1 : 14:00 → 14:45 (45 min)');
        expect(text).toContain('Round 2 : ouvert à 14:50');
        expect(text).not.toContain('Round 3');
    });

    it('omits the duration of a tournament that predates the recording', () => {
        const text = renderNotification({
            type: NotificationEventType.TOURNAMENT_COMPLETED,
            name: 'Ancien',
            competitionMode: CompetitionMode.CHAMPIONSHIP,
            teamCount: 1,
            activatedAt: null,
            completedAt: null,
            rounds: [],
        });
        expect(text).not.toContain('Durée');
        expect(text).toContain('1 équipe');
        expect(text).toContain('Rounds joués : 0');
    });

    it('says how a setting changed', () => {
        const text = renderNotification({
            type: NotificationEventType.APP_SETTING_CHANGED,
            key: 'max_consolation_count',
            action: 'update',
            previous: 4,
            next: 6,
            ip: '1.2.3.4',
        });
        expect(text).toBe(
            ['⚙️ Réglage modifié', ' • max_consolation_count : 4 → 6', 'IP : 1.2.3.4'].join('\n'),
        );
    });

    it('lists only the keys of a setting that changed, one per line and without JSON', () => {
        const text = renderNotification({
            type: NotificationEventType.APP_SETTING_CHANGED,
            key: 'notifications',
            action: 'update',
            previous: {
                tournament_created: true,
                backend_started: true,
                cleanup: { enabled: true },
            },
            next: { tournament_created: false, backend_started: true, cleanup: { enabled: false } },
        });
        expect(text).toBe(
            [
                '⚙️ Réglage modifié',
                ' • notifications tournament_created : true → false',
                ' • notifications cleanup.enabled : true → false',
            ].join('\n'),
        );
    });

    it('writes a list as words and says when nothing changed', () => {
        const base = {
            type: NotificationEventType.APP_SETTING_CHANGED as const,
            key: 'score_calculations_by_mode',
            action: 'reset' as const,
        };
        expect(
            renderNotification({
                ...base,
                previous: { standard: ['a'] },
                next: { standard: ['a', 'b'] },
            }),
        ).toContain(' • score_calculations_by_mode standard : a → a, b');
        expect(renderNotification({ ...base, previous: { x: 1 }, next: { x: 1 } })).toContain(
            'aucun changement',
        );
    });

    it('keeps the log sum-up of a cleanup as the title, then what was deleted', () => {
        const text = renderNotification({
            type: NotificationEventType.CLEANUP_DELETED,
            scope: 'tournaments',
            lines: ['Nettoyage des tournois : 1 tournoi(s) supprimé(s)', '  Terminé · Open (OPEN)'],
        });
        expect(text).toBe(
            '🧹 Nettoyage des tournois : 1 tournoi(s) supprimé(s)\n  Terminé · Open (OPEN)',
        );
    });

    it('reports a cleanup that found nothing with its log line', () => {
        const text = renderNotification({
            type: NotificationEventType.CLEANUP_NOTHING,
            scope: 'tournaments',
            lines: ['Nettoyage des tournois : rien à supprimer'],
        });
        expect(text).toBe('🧹 Nettoyage des tournois : rien à supprimer');
    });

    it('names the job that failed and why', () => {
        const text = renderNotification({
            type: NotificationEventType.CLEANUP_FAILED,
            scope: 'training_auto_close',
            message: 'db down',
        });
        expect(text).toBe('❌ Échec : clôture automatique des séances\ndb down');
    });

    it('lists the names of what the super-admin deleted', () => {
        const text = renderNotification({
            type: NotificationEventType.ENTITY_DELETED,
            entity: 'tournament',
            names: ['A', 'B'],
        });
        expect(text).toContain('2 tournois');
        expect(text).toContain(' • A');
        expect(text).toContain(' • B');
    });

    it('never puts a password in the reset notification', () => {
        const event: NotificationEvent = {
            type: NotificationEventType.ADMIN_PASSWORD_CHANGED,
            entity: 'training',
            name: 'Club du jeudi',
        };
        expect(renderNotification(event)).toBe(
            "🔑 Mot de passe admin réinitialisé : club d'entraînement « Club du jeudi »",
        );
    });

    it('renders every type', () => {
        const events: NotificationEvent[] = [
            {
                type: NotificationEventType.TOURNAMENT_CREATED,
                name: 'T',
                competitionMode: CompetitionMode.UP_DOWN,
                date: new Date('2026-12-20T10:00:00Z'),
            },
            {
                type: NotificationEventType.TOURNAMENT_STARTED,
                name: 'T',
                competitionMode: CompetitionMode.UP_DOWN,
                teamCount: 4,
            },
            { type: NotificationEventType.TRAINING_CLUB_CREATED, name: 'C' },
            {
                type: NotificationEventType.TRAINING_SESSION_CREATED,
                clubName: 'C',
                date: '2026-12-20',
            },
            {
                type: NotificationEventType.SUPER_ADMIN_LOGIN,
                ip: '1.1.1.1',
                outcome: 'locked',
                attempts: 3,
                lockSeconds: 60,
            },
            { type: NotificationEventType.BACKEND_STARTED, version: '1.2.3', lastMigration: null },
            {
                type: NotificationEventType.CLEANUP_DELETED,
                scope: 'tournaments',
                lines: ['2 supprimés'],
            },
            { type: NotificationEventType.STARTUP_FAILED, message: 'boom' },
        ];
        for (const event of events) {
            expect(renderNotification(event)).not.toBe('');
        }
    });
});
