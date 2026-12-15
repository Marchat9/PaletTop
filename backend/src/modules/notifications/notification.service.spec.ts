import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CompetitionMode } from 'src/enum/tounament.enum';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { NotificationChannel } from './notification-channel';
import {
    defaultNotificationSwitches,
    LoginOutcome,
    NotificationEvent,
    NotificationEventType,
    NotificationSwitches,
} from './notification-event.types';
import {
    BURST_THRESHOLD,
    BURST_WINDOW_MS,
    DEFAULT_NOTIFICATION_POLICIES,
    LOGIN_DEBOUNCE_MS,
} from './notification-policy';
import { NotificationService } from './notification.service';

const MINUTE = 60 * 1000;

interface Harness {
    service: NotificationService;
    send: ReturnType<typeof vi.fn<(text: string) => Promise<void>>>;
    settings: { get: ReturnType<typeof vi.fn> };
    setSwitches(switches: NotificationSwitches): void;
}

function build(options: { enabled?: boolean; switchReadMs?: number } = {}): Harness {
    let switches = defaultNotificationSwitches();
    const send = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    const channel: NotificationChannel = {
        name: 'test',
        isEnabled: () => options.enabled ?? true,
        send,
    };
    const settings = {
        get: vi.fn(
            () =>
                new Promise((resolve) => {
                    if (options.switchReadMs)
                        setTimeout(() => resolve(switches), options.switchReadMs);
                    else resolve(switches);
                }),
        ),
    };
    const service = new NotificationService(
        settings as unknown as AppSettingsService,
        [channel],
        DEFAULT_NOTIFICATION_POLICIES,
    );
    return {
        service,
        send,
        settings,
        setSwitches: (next) => {
            switches = next;
        },
    };
}

function created(ip = '1.1.1.1'): NotificationEvent {
    return {
        type: NotificationEventType.TOURNAMENT_CREATED,
        ip,
        name: 'Open',
        competitionMode: CompetitionMode.STANDARD,
        date: new Date('2026-12-20T10:00:00Z'),
    };
}

function started(): NotificationEvent {
    return {
        type: NotificationEventType.TOURNAMENT_STARTED,
        name: 'Open',
        competitionMode: CompetitionMode.STANDARD,
        teamCount: 8,
    };
}

function completed(): NotificationEvent {
    return {
        type: NotificationEventType.TOURNAMENT_COMPLETED,
        name: 'Open',
        competitionMode: CompetitionMode.STANDARD,
        teamCount: 8,
        activatedAt: null,
        completedAt: null,
        rounds: [],
    };
}

function settingChanged(): NotificationEvent {
    return {
        type: NotificationEventType.APP_SETTING_CHANGED,
        key: 'notifications',
        action: 'update',
        previous: {},
        next: {},
    };
}

function login(ip: string, outcome: LoginOutcome, lockSeconds?: number): NotificationEvent {
    return { type: NotificationEventType.SUPER_ADMIN_LOGIN, ip, outcome, attempts: 1, lockSeconds };
}

describe('NotificationService', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('delivery', () => {
        it('sends the event to the enabled channels', async () => {
            const { service, send } = build();
            service.publish(started());
            await vi.advanceTimersByTimeAsync(0);
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('sends the events in the order they were published, a slow switch read included', async () => {
            const { service, send } = build({ switchReadMs: 50 });
            service.publish(started());
            service.publish({
                type: NotificationEventType.CLEANUP_FAILED,
                scope: 'tournaments',
                message: 'boom',
            });
            service.publish(completed());
            await vi.advanceTimersByTimeAsync(500);
            expect(send).toHaveBeenCalledTimes(3);
            const texts = send.mock.calls.map(([text]) => text);
            expect(texts[1]).toContain('Échec');
            expect(texts[0]).not.toContain('Échec');
            expect(texts[2]).not.toContain('Échec');
            expect(texts[0]).not.toBe(texts[2]);
        });

        it('keeps sending after a decision failed', async () => {
            const { service, send, settings } = build();
            settings.get.mockRejectedValueOnce(new Error('db down'));
            service.publish(started());
            service.publish(completed());
            await vi.advanceTimersByTimeAsync(0);
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('does nothing when no channel is enabled', async () => {
            const { service, send } = build({ enabled: false });
            service.publish(started());
            await vi.advanceTimersByTimeAsync(0);
            expect(send).not.toHaveBeenCalled();
        });

        it('does not send an event whose switch is off', async () => {
            const { service, send, setSwitches } = build();
            setSwitches({
                ...defaultNotificationSwitches(),
                [NotificationEventType.TOURNAMENT_STARTED]: false,
            });
            service.publish(started());
            service.publish(completed());
            await vi.advanceTimersByTimeAsync(0);
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('always sends a setting change, whatever the switches', async () => {
            const { service, send, setSwitches } = build();
            const allOff = Object.fromEntries(
                Object.keys(defaultNotificationSwitches()).map((type) => [type, false]),
            ) as unknown as NotificationSwitches;
            setSwitches(allOff);
            service.publish(settingChanged());
            service.publish({ type: NotificationEventType.STARTUP_FAILED, message: 'boom' });
            await vi.advanceTimersByTimeAsync(0);
            expect(send).toHaveBeenCalledTimes(2);
        });

        it('always sends a super-admin login, whatever the switches', async () => {
            const { service, send, setSwitches } = build();
            setSwitches(
                Object.fromEntries(
                    Object.keys(defaultNotificationSwitches()).map((type) => [type, false]),
                ) as unknown as NotificationSwitches,
            );
            service.publish({
                type: NotificationEventType.SUPER_ADMIN_LOGIN,
                ip: '1.1.1.1',
                outcome: 'failed',
                attempts: 1,
            });
            await vi.advanceTimersByTimeAsync(LOGIN_DEBOUNCE_MS);
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('never throws nor waits when a channel fails, and still reaches the other ones', async () => {
            const { service, send } = build();
            send.mockRejectedValueOnce(new Error('network down'));
            expect(() => service.publish(started())).not.toThrow();
            await vi.advanceTimersByTimeAsync(0);
            service.publish(completed());
            await vi.advanceTimersByTimeAsync(0);
            expect(send).toHaveBeenCalledTimes(2);
        });
    });

    describe('burst protection', () => {
        async function publishCreations(service: NotificationService, count: number, ip?: string) {
            for (let i = 0; i < count; i++) service.publish(created(ip));
            await vi.advanceTimersByTimeAsync(0);
        }

        it('lets the first messages through, then sends one burst alert and holds the rest', async () => {
            const { service, send } = build();
            await publishCreations(service, BURST_THRESHOLD + 10);

            expect(send).toHaveBeenCalledTimes(BURST_THRESHOLD + 1);
            expect(send.mock.calls[BURST_THRESHOLD][0]).toContain('Rafale');
            expect(send.mock.calls[BURST_THRESHOLD][0]).toContain('1.1.1.1');
        });

        it('sums the burst up once it has been quiet for a window', async () => {
            const { service, send } = build();
            await publishCreations(service, BURST_THRESHOLD + 10);
            send.mockClear();

            await vi.advanceTimersByTimeAsync(BURST_WINDOW_MS);

            expect(send).toHaveBeenCalledTimes(1);
            expect(send.mock.calls[0][0]).toContain(`${BURST_THRESHOLD + 10}`);
        });

        it('counts each IP on its own', async () => {
            const { service, send } = build();
            await publishCreations(service, BURST_THRESHOLD, '1.1.1.1');
            await publishCreations(service, BURST_THRESHOLD, '2.2.2.2');
            expect(send).toHaveBeenCalledTimes(BURST_THRESHOLD * 2);
        });

        it('stays silent when the messages are spread over time', async () => {
            const { service, send } = build();
            for (let i = 0; i < BURST_THRESHOLD * 3; i++) {
                service.publish(created());
                await vi.advanceTimersByTimeAsync(3 * MINUTE);
            }
            expect(send).toHaveBeenCalledTimes(BURST_THRESHOLD * 3);
            expect(send.mock.calls.some(([text]) => text.includes('Rafale'))).toBe(false);
        });

        it('does not protect a type that is not flagged', async () => {
            const { service, send } = build();
            for (let i = 0; i < BURST_THRESHOLD * 2; i++) service.publish(started());
            await vi.advanceTimersByTimeAsync(0);
            expect(send).toHaveBeenCalledTimes(BURST_THRESHOLD * 2);
        });
    });

    describe('super-admin login grouping', () => {
        it('reports a mistake then the right password as one connection after 2 attempts', async () => {
            const { service, send } = build();
            service.publish(login('1.1.1.1', 'failed'));
            await vi.advanceTimersByTimeAsync(4_000);
            service.publish(login('1.1.1.1', 'success'));

            await vi.advanceTimersByTimeAsync(LOGIN_DEBOUNCE_MS - 1);
            expect(send).not.toHaveBeenCalled();

            await vi.advanceTimersByTimeAsync(1);
            expect(send).toHaveBeenCalledTimes(1);
            expect(send.mock.calls[0][0]).toContain('réussie');
            expect(send.mock.calls[0][0]).toContain('1.1.1.1');
            expect(send.mock.calls[0][0]).toContain('2 tentatives');
        });

        it('reports a lockout with its duration and the attempts that led to it', async () => {
            const { service, send } = build();
            service.publish(login('1.1.1.1', 'failed'));
            service.publish(login('1.1.1.1', 'failed'));
            service.publish(login('1.1.1.1', 'locked', 60));
            await vi.advanceTimersByTimeAsync(LOGIN_DEBOUNCE_MS);

            expect(send).toHaveBeenCalledTimes(1);
            expect(send.mock.calls[0][0]).toContain('bloquée 60 s');
            expect(send.mock.calls[0][0]).toContain('3 tentatives');
        });

        it('reports a lone failure and a first-try success', async () => {
            const { service, send } = build();
            service.publish(login('1.1.1.1', 'failed'));
            service.publish(login('2.2.2.2', 'success'));
            await vi.advanceTimersByTimeAsync(LOGIN_DEBOUNCE_MS);

            expect(send).toHaveBeenCalledTimes(2);
            const texts = send.mock.calls.map(([text]) => text);
            expect(texts.some((t) => t.includes('échouée') && t.includes('1.1.1.1'))).toBe(true);
            expect(texts.some((t) => t.includes('du premier coup') && t.includes('2.2.2.2'))).toBe(
                true,
            );
        });

        it('closes the channels when the module is destroyed', () => {
            const close = vi.fn();
            const channel: NotificationChannel = {
                name: 'test',
                isEnabled: () => true,
                send: vi.fn().mockResolvedValue(undefined),
                close,
            };
            const service = new NotificationService(
                { get: vi.fn() } as unknown as AppSettingsService,
                [channel],
                DEFAULT_NOTIFICATION_POLICIES,
            );
            service.onModuleDestroy();
            expect(close).toHaveBeenCalledTimes(1);
        });

        it('drops what is still waiting when the module is destroyed', async () => {
            const { service, send } = build();
            service.publish(login('1.1.1.1', 'failed'));
            service.onModuleDestroy();
            await vi.advanceTimersByTimeAsync(LOGIN_DEBOUNCE_MS * 2);
            expect(send).not.toHaveBeenCalled();
        });
    });
});
