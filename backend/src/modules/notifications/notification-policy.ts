import { NotificationEvent, NotificationEventType } from './notification-event.types';

/** Groups the events of one key in a short window into a single one, sent after the quiet time. */
export interface NotificationDebounce {
    windowMs: number;
    keyOf(event: NotificationEvent): string;
    /** Folds `next` into what has been gathered so far (undefined for the first event). */
    merge(previous: NotificationEvent | undefined, next: NotificationEvent): NotificationEvent;
}

export interface NotificationPolicy {
    /** Counted per IP: past the threshold the messages are replaced by a burst alert. */
    burst: boolean;
    debounce?: NotificationDebounce;
}

export type NotificationPolicies = Record<NotificationEventType, NotificationPolicy>;

export const NOTIFICATION_POLICIES = Symbol('NOTIFICATION_POLICIES');

/** Messages let through per IP and type in a window; the next one raises the burst alert. */
export const BURST_THRESHOLD = 5;
/** Window of the count, and quiet time that ends a burst. */
export const BURST_WINDOW_MS = 10 * 60 * 1000;

/** Login attempts of an IP closer than this are reported in one message. */
export const LOGIN_DEBOUNCE_MS = 10_000;

/** Attempts add up; the outcome (and the lockout) are the last attempt's. */
const loginDebounce: NotificationDebounce = {
    windowMs: LOGIN_DEBOUNCE_MS,
    keyOf: (event) => event.ip ?? '',
    merge: (previous, next) => {
        if (next.type !== NotificationEventType.SUPER_ADMIN_LOGIN) return next;
        const before =
            previous?.type === NotificationEventType.SUPER_ADMIN_LOGIN ? previous : undefined;
        return {
            ...next,
            attempts: (before?.attempts ?? 0) + next.attempts,
            lockSeconds: next.lockSeconds ?? before?.lockSeconds,
        };
    },
};

export const DEFAULT_NOTIFICATION_POLICIES: NotificationPolicies = {
    [NotificationEventType.TOURNAMENT_CREATED]: { burst: true },
    [NotificationEventType.TOURNAMENT_STARTED]: { burst: false },
    [NotificationEventType.TOURNAMENT_COMPLETED]: { burst: false },
    [NotificationEventType.TRAINING_CLUB_CREATED]: { burst: true },
    [NotificationEventType.TRAINING_SESSION_CREATED]: { burst: true },
    [NotificationEventType.SUPER_ADMIN_LOGIN]: { burst: false, debounce: loginDebounce },
    [NotificationEventType.BACKEND_STARTED]: { burst: false },
    [NotificationEventType.CLEANUP_DELETED]: { burst: false },
    [NotificationEventType.CLEANUP_NOTHING]: { burst: false },
    [NotificationEventType.CLEANUP_FAILED]: { burst: false },
    [NotificationEventType.ENTITY_DELETED]: { burst: false },
    [NotificationEventType.ADMIN_PASSWORD_CHANGED]: { burst: false },
    [NotificationEventType.STARTUP_FAILED]: { burst: false },
    [NotificationEventType.APP_SETTING_CHANGED]: { burst: false },
};
