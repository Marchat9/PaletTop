import { CompetitionMode } from 'src/enum/tounament.enum';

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
    CLEANUP_DELETED = 'cleanup_deleted',
    CLEANUP_NOTHING = 'cleanup_nothing',
    /** Never switchable: a job that stops working must not stay silent. */
    CLEANUP_FAILED = 'cleanup_failed',
    ENTITY_DELETED = 'entity_deleted',
    ADMIN_PASSWORD_CHANGED = 'admin_password_changed',
    /** Never switchable: the database, where the switches are, may be the thing that failed. */
    STARTUP_FAILED = 'startup_failed',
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
    NotificationEventType.CLEANUP_DELETED,
    NotificationEventType.CLEANUP_NOTHING,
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

interface NotificationEventBase {
    /** Origin of the action, when there is one: bursts are counted per IP. */
    ip?: string;
}

export interface TournamentCreatedEvent extends NotificationEventBase {
    type: NotificationEventType.TOURNAMENT_CREATED;
    name: string;
    competitionMode: CompetitionMode;
    date: Date;
}

export interface TournamentStartedEvent extends NotificationEventBase {
    type: NotificationEventType.TOURNAMENT_STARTED;
    name: string;
    competitionMode: CompetitionMode;
    teamCount: number;
}

/** A round of a tournament; the times are null for the rounds that predate their recording. */
export interface RoundSummary {
    number: number;
    openedAt: Date | null;
    closedAt: Date | null;
}

export interface TournamentCompletedEvent extends NotificationEventBase {
    type: NotificationEventType.TOURNAMENT_COMPLETED;
    name: string;
    competitionMode: CompetitionMode;
    teamCount: number;
    activatedAt: Date | null;
    completedAt: Date | null;
    rounds: RoundSummary[];
}

export interface TrainingClubCreatedEvent extends NotificationEventBase {
    type: NotificationEventType.TRAINING_CLUB_CREATED;
    name: string;
}

export interface TrainingSessionCreatedEvent extends NotificationEventBase {
    type: NotificationEventType.TRAINING_SESSION_CREATED;
    clubName: string;
    date: Date | string;
}

export type LoginOutcome = 'success' | 'failed' | 'locked';

/**
 * One login attempt as published; the attempts of an IP in a short window are merged into one
 * event (see the policy), whose `attempts` is their count and `outcome` the last one's.
 */
export interface SuperAdminLoginEvent extends NotificationEventBase {
    type: NotificationEventType.SUPER_ADMIN_LOGIN;
    ip: string;
    outcome: LoginOutcome;
    attempts: number;
    /** How long the IP is locked out, when the outcome is `locked`. */
    lockSeconds?: number;
}

export interface BackendStartedEvent extends NotificationEventBase {
    type: NotificationEventType.BACKEND_STARTED;
    version: string | null;
    lastMigration: string | null;
}

export type CleanupScope = 'tournaments' | 'training_sessions' | 'training_auto_close';

/** One run of an automatic job: whether it deleted or closed something, or found nothing to do. */
export interface CleanupRunEvent extends NotificationEventBase {
    type: NotificationEventType.CLEANUP_DELETED | NotificationEventType.CLEANUP_NOTHING;
    scope: CleanupScope;
    /** The lines the job logs: the sum-up, then what was concerned and why. */
    lines: string[];
}

export interface CleanupFailedEvent extends NotificationEventBase {
    type: NotificationEventType.CLEANUP_FAILED;
    scope: CleanupScope;
    message: string;
}

export type AdminEntity = 'tournament' | 'training';

export interface EntityDeletedEvent extends NotificationEventBase {
    type: NotificationEventType.ENTITY_DELETED;
    entity: AdminEntity;
    names: string[];
}

export interface AdminPasswordChangedEvent extends NotificationEventBase {
    type: NotificationEventType.ADMIN_PASSWORD_CHANGED;
    entity: AdminEntity;
    name: string;
}

export interface StartupFailedEvent extends NotificationEventBase {
    type: NotificationEventType.STARTUP_FAILED;
    message: string;
}

export interface AppSettingChangedEvent extends NotificationEventBase {
    type: NotificationEventType.APP_SETTING_CHANGED;
    key: string;
    action: 'update' | 'reset';
    previous: unknown;
    next: unknown;
}

/** What the services publish. */
export type NotificationEvent =
    | TournamentCreatedEvent
    | TournamentStartedEvent
    | TournamentCompletedEvent
    | TrainingClubCreatedEvent
    | TrainingSessionCreatedEvent
    | SuperAdminLoginEvent
    | BackendStartedEvent
    | CleanupRunEvent
    | CleanupFailedEvent
    | EntityDeletedEvent
    | AdminPasswordChangedEvent
    | StartupFailedEvent
    | AppSettingChangedEvent;
