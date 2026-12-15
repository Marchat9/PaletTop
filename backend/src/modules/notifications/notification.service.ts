import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { AppSettingKey } from 'src/enum/app-setting.enum';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { errorMessage } from 'src/utils/error-message.util';
import { NOTIFICATION_CHANNELS, NotificationChannel } from './notification-channel';
import {
    NotificationEvent,
    NotificationEventType,
    TOGGLEABLE_NOTIFICATION_TYPES,
    ToggleableNotificationType,
} from './notification-event.types';
import {
    BURST_THRESHOLD,
    BURST_WINDOW_MS,
    NOTIFICATION_POLICIES,
    NotificationDebounce,
    NotificationPolicies,
} from './notification-policy';
import { renderBurstAlert, renderBurstSummary, renderNotification } from './notification-templates';

interface PendingEvent {
    event: NotificationEvent;
    timer: NodeJS.Timeout;
}

interface BurstState {
    timestamps: number[];
    muted: boolean;
    /** Events seen since the burst started, the ones let through included. */
    total: number;
    timer: NodeJS.Timeout | null;
}

const UNKNOWN_IP = 'unknown';

function isToggleable(type: NotificationEventType): type is ToggleableNotificationType {
    return (TOGGLEABLE_NOTIFICATION_TYPES as readonly NotificationEventType[]).includes(type);
}

/**
 * Entry point of the notifications: services publish an event and move on. Whether and how it is
 * sent (switches, grouping, burst protection, channels) is decided here, so that a failure never
 * reaches the request that published it.
 */
@Injectable()
export class NotificationService implements OnModuleDestroy {
    private readonly logger = new Logger(NotificationService.name);
    private readonly pending = new Map<string, PendingEvent>();
    private readonly bursts = new Map<string, BurstState>();
    /** Chains the decisions, so that a message reading its switch cannot be overtaken. */
    private decisions: Promise<unknown> = Promise.resolve();

    constructor(
        private readonly settings: AppSettingsService,
        @Inject(NOTIFICATION_CHANNELS) private readonly channels: NotificationChannel[],
        @Inject(NOTIFICATION_POLICIES) private readonly policies: NotificationPolicies,
    ) {}

    /** Fire and forget: never throws and never waits for the channels. */
    publish(event: NotificationEvent): void {
        try {
            if (!this.hasEnabledChannel()) return;
            const debounce = this.policies[event.type].debounce;
            if (debounce) {
                this.debounce(event, debounce);
            } else {
                void this.deliver(event);
            }
        } catch (error) {
            this.logger.error(`Notification « ${event.type} » ignorée : ${errorMessage(error)}`);
        }
    }

    onModuleDestroy(): void {
        for (const { timer } of this.pending.values()) clearTimeout(timer);
        for (const { timer } of this.bursts.values()) {
            if (timer) clearTimeout(timer);
        }
        this.pending.clear();
        this.bursts.clear();
        for (const channel of this.channels) channel.close?.();
    }

    private hasEnabledChannel(): boolean {
        return this.channels.some((channel) => channel.isEnabled());
    }

    private debounce(event: NotificationEvent, debounce: NotificationDebounce): void {
        const key = `${event.type}|${debounce.keyOf(event)}`;
        const previous = this.pending.get(key);
        if (previous) clearTimeout(previous.timer);

        const merged = debounce.merge(previous?.event, event);
        const timer = setTimeout(() => {
            this.pending.delete(key);
            void this.deliver(merged);
        }, debounce.windowMs);
        timer.unref();
        this.pending.set(key, { event: merged, timer });
    }

    private async deliver(event: NotificationEvent): Promise<void> {
        try {
            // Reading a switch takes a query: without the chain, an event that has none to read
            // would be sent before the ones published earlier.
            const decided = this.decisions.then(() => this.decide(event));
            this.decisions = decided.catch(() => null);
            const text = await decided;
            if (text) await this.send(text);
        } catch (error) {
            this.logger.error(`Notification « ${event.type} » ignorée : ${errorMessage(error)}`);
        }
    }

    /** The text to send, or null when a switch is off or the event is held back as part of a burst. */
    private async decide(event: NotificationEvent): Promise<string | null> {
        if (!(await this.isSwitchedOn(event.type))) return null;
        return this.applyBurstProtection(event);
    }

    private async isSwitchedOn(type: NotificationEventType): Promise<boolean> {
        if (!isToggleable(type)) return true;
        const switches = await this.settings.get(AppSettingKey.NOTIFICATIONS);
        return switches[type] !== false;
    }

    /** The text to send, or null when the event is held back as part of a burst. */
    private applyBurstProtection(event: NotificationEvent): string | null {
        if (!this.policies[event.type].burst) return renderNotification(event);

        const ip = event.ip ?? UNKNOWN_IP;
        const key = `${event.type}|${ip}`;
        const now = Date.now();
        const state = this.bursts.get(key) ?? {
            timestamps: [],
            muted: false,
            total: 0,
            timer: null,
        };
        this.bursts.set(key, state);
        state.total += 1;

        if (state.muted) {
            this.scheduleBurstEnd(key, event.type, ip, state);
            return null;
        }

        state.timestamps = state.timestamps.filter((at) => now - at < BURST_WINDOW_MS);
        state.timestamps.push(now);
        this.scheduleBurstEnd(key, event.type, ip, state);
        if (state.timestamps.length <= BURST_THRESHOLD) return renderNotification(event);

        state.muted = true;
        this.logger.warn(`Burst of « ${event.type} » from '${ip}'`);
        return renderBurstAlert(event.type, ip, state.timestamps.length);
    }

    /** After the quiet time: forgets the IP and, if it was muted, sums the burst up. */
    private scheduleBurstEnd(
        key: string,
        type: NotificationEventType,
        ip: string,
        state: BurstState,
    ): void {
        if (state.timer) clearTimeout(state.timer);
        state.timer = setTimeout(() => {
            this.bursts.delete(key);
            if (state.muted) void this.send(renderBurstSummary(type, ip, state.total));
        }, BURST_WINDOW_MS);
        state.timer.unref();
    }

    private async send(text: string): Promise<void> {
        const enabled = this.channels.filter((channel) => channel.isEnabled());
        const results = await Promise.allSettled(enabled.map((channel) => channel.send(text)));
        results.forEach((result, index) => {
            if (result.status === 'rejected') {
                this.logger.error(
                    `Envoi par « ${enabled[index].name} » en échec : ${errorMessage(result.reason)}`,
                );
            }
        });
    }
}
