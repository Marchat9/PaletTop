/** Everything the app can notify the super-admin about. */
export enum NotificationEventType {
    TOURNAMENT_CREATED = 'tournament_created',
    TOURNAMENT_STARTED = 'tournament_started',
    TOURNAMENT_COMPLETED = 'tournament_completed',
    TRAINING_CLUB_CREATED = 'training_club_created',
    TRAINING_SESSION_CREATED = 'training_session_created',
    /** Never switchable: a login attempt on the super-admin must always be known. */
    SUPER_ADMIN_LOGIN = 'super_admin_login',
    BACKEND_STARTED = 'backend_started',
    MIGRATION_FAILED = 'migration_failed',
    CLEANUP_DELETED = 'cleanup_deleted',
    ENTITY_DELETED = 'entity_deleted',
    ADMIN_PASSWORD_CHANGED = 'admin_password_changed',
    /** Never switchable: otherwise a notification setting could be turned off unnoticed. */
    APP_SETTING_CHANGED = 'app_setting_changed',
}

/** Types the super-admin can switch on or off; the others are always notified. */
export const TOGGLEABLE_NOTIFICATION_TYPES = [
    NotificationEventType.TOURNAMENT_CREATED,
    NotificationEventType.TOURNAMENT_STARTED,
    NotificationEventType.TOURNAMENT_COMPLETED,
    NotificationEventType.TRAINING_CLUB_CREATED,
    NotificationEventType.TRAINING_SESSION_CREATED,
    NotificationEventType.BACKEND_STARTED,
    NotificationEventType.MIGRATION_FAILED,
    NotificationEventType.CLEANUP_DELETED,
    NotificationEventType.ENTITY_DELETED,
    NotificationEventType.ADMIN_PASSWORD_CHANGED,
] as const;

export type ToggleableNotificationType = (typeof TOGGLEABLE_NOTIFICATION_TYPES)[number];

/** One switch per toggleable type: the value of the `notifications` app setting. */
export type NotificationSwitches = Record<ToggleableNotificationType, boolean>;

export function defaultNotificationSwitches(): NotificationSwitches {
    return Object.fromEntries(
        TOGGLEABLE_NOTIFICATION_TYPES.map((type) => [type, true]),
    ) as NotificationSwitches;
}

/** What the services publish. The type-specific details are added with the message templates. */
export interface NotificationEvent {
    type: NotificationEventType;
    /** Origin of the action, when there is one: bursts are counted per IP. */
    ip?: string;
}
