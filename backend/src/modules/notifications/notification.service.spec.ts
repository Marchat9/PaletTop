import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { NotificationChannel } from './notification-channel';
import {
    defaultNotificationSwitches,
    NotificationEvent,
    NotificationEventType,
    NotificationSwitches,
} from './notification-event.types';
import {
    BURST_THRESHOLD,
    BURST_WINDOW_MS,
    DEFAULT_NOTIFICATION_POLICIES,
    NotificationPolicies,
} from './notification-policy';
import { NotificationService } from './notification.service';

const MINUTE = 60 * 1000;

interface Harness {
    service: NotificationService;
    send: ReturnType<typeof vi.fn<(text: string) => Promise<void>>>;
    channel: NotificationChannel;
    setSwitches(switches: NotificationSwitches): void;
}

function build(options: { enabled?: boolean; policies?: NotificationPolicies } = {}): Harness {
    let switches = defaultNotificationSwitches();
    const send = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    const channel: NotificationChannel = {
        name: 'test',
        isEnabled: () => options.enabled ?? true,
        send,
    };
    const settings = {
        get: vi.fn(() => Promise.resolve(switches)),
    } as unknown as AppSettingsService;
    const service = new NotificationService(
        settings,
        [channel],
        options.policies ?? DEFAULT_NOTIFICATION_POLICIES,
    );
    return {
        service,
        send,
        channel,
        setSwitches: (next) => {
            switches = next;
        },
    };
}

function created(ip = '1.1.1.1'): NotificationEvent {
    return { type: NotificationEventType.TOURNAMENT_CREATED, ip };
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
            service.publish({ type: NotificationEventType.TOURNAMENT_STARTED });
            await vi.advanceTimersByTimeAsync(0);
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('does nothing when no channel is enabled', async () => {
            const { service, send } = build({ enabled: false });
            service.publish({ type: NotificationEventType.TOURNAMENT_STARTED });
            await vi.advanceTimersByTimeAsync(0);
            expect(send).not.toHaveBeenCalled();
        });

        it('does not send an event whose switch is off', async () => {
            const { service, send, setSwitches } = build();
            setSwitches({
                ...defaultNotificationSwitches(),
                [NotificationEventType.TOURNAMENT_STARTED]: false,
            });
            service.publish({ type: NotificationEventType.TOURNAMENT_STARTED });
            service.publish({ type: NotificationEventType.TOURNAMENT_COMPLETED });
            await vi.advanceTimersByTimeAsync(0);
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('always sends a setting change, whatever the switches', async () => {
            const { service, send, setSwitches } = build();
            const allOff = Object.fromEntries(
                Object.keys(defaultNotificationSwitches()).map((type) => [type, false]),
            ) as unknown as NotificationSwitches;
            setSwitches(allOff);
            service.publish({ type: NotificationEventType.APP_SETTING_CHANGED });
            await vi.advanceTimersByTimeAsync(0);
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('always sends a super-admin login, whatever the switches', async () => {
            const { service, send, setSwitches } = build();
            setSwitches(
                Object.fromEntries(
                    Object.keys(defaultNotificationSwitches()).map((type) => [type, false]),
                ) as unknown as NotificationSwitches,
            );
            service.publish({ type: NotificationEventType.SUPER_ADMIN_LOGIN });
            await vi.advanceTimersByTimeAsync(0);
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('never throws nor waits when a channel fails, and still reaches the other ones', async () => {
            const { service, send } = build();
            send.mockRejectedValueOnce(new Error('network down'));
            expect(() =>
                service.publish({ type: NotificationEventType.TOURNAMENT_STARTED }),
            ).not.toThrow();
            await vi.advanceTimersByTimeAsync(0);
            service.publish({ type: NotificationEventType.TOURNAMENT_COMPLETED });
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
            for (let i = 0; i < BURST_THRESHOLD * 2; i++) {
                service.publish({ type: NotificationEventType.TOURNAMENT_STARTED, ip: '1.1.1.1' });
            }
            await vi.advanceTimersByTimeAsync(0);
            expect(send).toHaveBeenCalledTimes(BURST_THRESHOLD * 2);
        });
    });

    describe('debounce', () => {
        interface Attempts extends NotificationEvent {
            attempts: number;
        }

        const policies: NotificationPolicies = {
            ...DEFAULT_NOTIFICATION_POLICIES,
            [NotificationEventType.SUPER_ADMIN_LOGIN]: {
                burst: false,
                debounce: {
                    windowMs: 10_000,
                    keyOf: (event) => event.ip ?? '',
                    merge: (previous, next) =>
                        ({
                            ...next,
                            attempts: ((previous as Attempts | undefined)?.attempts ?? 0) + 1,
                        }) as Attempts,
                },
            },
        };

        function login(ip: string): NotificationEvent {
            return { type: NotificationEventType.SUPER_ADMIN_LOGIN, ip };
        }

        it('sends one merged message once the IP has been quiet for the window', async () => {
            const { service, send } = build({ policies });
            service.publish(login('1.1.1.1'));
            await vi.advanceTimersByTimeAsync(4_000);
            service.publish(login('1.1.1.1'));

            await vi.advanceTimersByTimeAsync(9_999);
            expect(send).not.toHaveBeenCalled();

            await vi.advanceTimersByTimeAsync(1);
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('keeps the IPs apart', async () => {
            const { service, send } = build({ policies });
            service.publish(login('1.1.1.1'));
            service.publish(login('2.2.2.2'));
            await vi.advanceTimersByTimeAsync(10_000);
            expect(send).toHaveBeenCalledTimes(2);
        });

        it('drops what is still waiting when the module is destroyed', async () => {
            const { service, send } = build({ policies });
            service.publish(login('1.1.1.1'));
            service.onModuleDestroy();
            await vi.advanceTimersByTimeAsync(20_000);
            expect(send).not.toHaveBeenCalled();
        });
    });
});
