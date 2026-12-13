import { CompetitionMode } from 'src/enum/tounament.enum';
import {
    AdminEntity,
    AppSettingChangedEvent,
    CleanupRunEvent,
    CleanupScope,
    NotificationEvent,
    NotificationEventType,
    RoundSummary,
    SuperAdminLoginEvent,
    TournamentCompletedEvent,
} from './notification-event.types';

const MODE_LABELS: Record<CompetitionMode, string> = {
    [CompetitionMode.STANDARD]: 'Standard',
    [CompetitionMode.UP_DOWN]: 'Up & Down',
    [CompetitionMode.CHAMPIONSHIP]: 'Championnat',
};

const ENTITY_LABELS: Record<AdminEntity, string> = {
    tournament: 'tournoi',
    training: "club d'entraînement",
};

const CLEANUP_LABELS: Record<CleanupScope, string> = {
    tournaments: 'nettoyage des tournois',
    training_sessions: 'nettoyage des séances vides',
    training_auto_close: 'clôture automatique des séances',
};

const MAX_VALUE_LENGTH = 200;
const MAX_CHANGED_LINES = 20;

// ========= Formatting =========

function timeZone(): string {
    return process.env.TZ || 'Europe/Paris';
}

function formatTime(date: Date): string {
    return date.toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: timeZone(),
    });
}

function formatDate(date: Date | string): string {
    return new Date(date).toLocaleDateString('fr-FR', { timeZone: timeZone() });
}

/** « 3 h 40 min », « 45 min ». */
export function formatDuration(from: Date, to: Date): string {
    const minutes = Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000));
    const hours = Math.floor(minutes / 60);
    return hours ? `${hours} h ${String(minutes % 60).padStart(2, '0')} min` : `${minutes} min`;
}

function plural(count: number, one: string, many: string): string {
    return `${count} ${count > 1 ? many : one}`;
}

function shorten(value: unknown): string {
    const text = describeValue(value);
    return text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text;
}

/** A value as a person reads it: no JSON, a list as « a, b ». */
function describeValue(value: unknown): string {
    if (value === null || value === undefined) return 'aucune';
    if (Array.isArray(value)) return value.length ? value.map(describeValue).join(', ') : 'vide';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Every leaf of a setting value by its path (« cron.enabled »); a flat value is its own leaf. */
function flatten(value: unknown, path = ''): Map<string, unknown> {
    if (!isPlainObject(value)) return new Map([[path, value]]);
    const leaves = new Map<string, unknown>();
    for (const [key, child] of Object.entries(value)) {
        for (const [childPath, leaf] of flatten(child, path ? `${path}.${key}` : key)) {
            leaves.set(childPath, leaf);
        }
    }
    return leaves;
}

/** One line per leaf that changed: « • setting path : before → after ». */
function changedLines(key: string, previous: unknown, next: unknown): string[] {
    const before = flatten(previous);
    const after = flatten(next);
    const paths = new Set([...before.keys(), ...after.keys()]);
    const lines: string[] = [];
    for (const path of paths) {
        const from = describeValue(before.get(path));
        const to = describeValue(after.get(path));
        if (from === to) continue;
        lines.push(` • ${path ? `${key} ${path}` : key} : ${shorten(from)} → ${shorten(to)}`);
    }
    return lines;
}

// ========= Templates =========

function renderRound(round: RoundSummary): string | null {
    if (!round.openedAt) return null;
    if (!round.closedAt) return ` • Round ${round.number} : ouvert à ${formatTime(round.openedAt)}`;
    return ` • Round ${round.number} : ${formatTime(round.openedAt)} → ${formatTime(round.closedAt)} (${formatDuration(round.openedAt, round.closedAt)})`;
}

function renderTournamentCompleted(event: TournamentCompletedEvent): string {
    const lines = [
        `🏁 Tournoi clôturé : « ${event.name} »`,
        `Mode : ${MODE_LABELS[event.competitionMode]} · ${plural(event.teamCount, 'équipe', 'équipes')}`,
    ];
    if (event.activatedAt && event.completedAt) {
        lines.push(
            `Durée totale : ${formatDuration(event.activatedAt, event.completedAt)} (le ${formatDate(event.activatedAt)}, ${formatTime(event.activatedAt)} → ${formatTime(event.completedAt)})`,
        );
    }
    lines.push(`Rounds joués : ${event.rounds.length}`);
    const rounds = event.rounds.map(renderRound).filter((line): line is string => line !== null);
    return [...lines, ...rounds].join('\n');
}

function renderLogin(event: SuperAdminLoginEvent): string {
    const attempts = plural(event.attempts, 'tentative', 'tentatives');
    switch (event.outcome) {
        case 'success':
            return event.attempts > 1
                ? `✅ Connexion super-admin réussie depuis ${event.ip} après ${attempts}.`
                : `✅ Connexion super-admin réussie depuis ${event.ip} du premier coup.`;
        case 'failed':
            return `⚠️ Connexion super-admin échouée depuis ${event.ip} : ${attempts}, sans connexion.`;
        case 'locked':
            return `🔒 IP ${event.ip} bloquée ${event.lockSeconds ?? '?'} s après ${attempts} sur la connexion super-admin.`;
    }
}

/** The lines are the job's own log: a sum-up first, then what was concerned and why. */
function renderCleanup(event: CleanupRunEvent): string {
    const [summary, ...details] = event.lines;
    return [`🧹 ${summary}`, ...details].join('\n');
}

function renderSettingChanged(event: AppSettingChangedEvent): string {
    const action = event.action === 'reset' ? 'réinitialisé' : 'modifié';
    const lines = changedLines(event.key, event.previous, event.next);
    const shown = lines.slice(0, MAX_CHANGED_LINES);
    const hidden = lines.length - shown.length;
    return [
        `⚙️ Réglage ${action}`,
        ...(shown.length ? shown : [' • aucun changement']),
        ...(hidden > 0 ? [` … et ${hidden} autre(s)`] : []),
        ...(event.ip ? [`IP : ${event.ip}`] : []),
    ].join('\n');
}

function exhaustive(event: never): never {
    throw new Error(`Notification sans modèle : ${JSON.stringify(event)}`);
}

export function renderNotification(event: NotificationEvent): string {
    switch (event.type) {
        case NotificationEventType.TOURNAMENT_CREATED:
            return [
                `🏆 Tournoi créé : « ${event.name} »`,
                `Mode : ${MODE_LABELS[event.competitionMode]} · prévu le ${formatDate(event.date)}`,
            ].join('\n');
        case NotificationEventType.TOURNAMENT_STARTED:
            return [
                `▶️ Tournoi lancé : « ${event.name} »`,
                `Mode : ${MODE_LABELS[event.competitionMode]} · ${plural(event.teamCount, 'équipe', 'équipes')}`,
            ].join('\n');
        case NotificationEventType.TOURNAMENT_COMPLETED:
            return renderTournamentCompleted(event);
        case NotificationEventType.TRAINING_CLUB_CREATED:
            return `👥 Club d'entraînement créé : « ${event.name} »`;
        case NotificationEventType.TRAINING_SESSION_CREATED:
            return `📅 Session d'entraînement créée dans « ${event.clubName} » le ${formatDate(event.date)}`;
        case NotificationEventType.SUPER_ADMIN_LOGIN:
            return renderLogin(event);
        case NotificationEventType.BACKEND_STARTED:
            return [
                `🟢 Backend démarré${event.version ? ` (version ${event.version})` : ''}`,
                `Dernière migration : ${event.lastMigration ?? 'aucune'}`,
            ].join('\n');
        case NotificationEventType.CLEANUP_DELETED:
        case NotificationEventType.CLEANUP_NOTHING:
            return renderCleanup(event);
        case NotificationEventType.CLEANUP_FAILED:
            return `❌ Échec : ${CLEANUP_LABELS[event.scope]}\n${event.message}`;
        case NotificationEventType.ENTITY_DELETED:
            return [
                `🗑️ Suppression par le super-admin : ${plural(event.names.length, ENTITY_LABELS[event.entity], `${ENTITY_LABELS[event.entity]}s`)}`,
                ...event.names.map((name) => ` • ${name}`),
            ].join('\n');
        case NotificationEventType.ADMIN_PASSWORD_CHANGED:
            return `🔑 Mot de passe admin réinitialisé : ${ENTITY_LABELS[event.entity]} « ${event.name} »`;
        case NotificationEventType.STARTUP_FAILED:
            return `🔴 Échec au démarrage du backend : ${event.message}`;
        case NotificationEventType.APP_SETTING_CHANGED:
            return renderSettingChanged(event);
        default:
            return exhaustive(event);
    }
}

// ========= System messages =========

function burstSubject(type: NotificationEventType): string {
    switch (type) {
        case NotificationEventType.TOURNAMENT_CREATED:
            return 'créations de tournoi';
        case NotificationEventType.TRAINING_CLUB_CREATED:
            return "créations de club d'entraînement";
        case NotificationEventType.TRAINING_SESSION_CREATED:
            return "créations de session d'entraînement";
        default:
            return `événements « ${type} »`;
    }
}

export function renderBurstAlert(type: NotificationEventType, ip: string, count: number): string {
    return `🚨 Rafale de ${burstSubject(type)} : ${count} depuis ${ip}. Les suivantes sont regroupées dans un bilan.`;
}

export function renderBurstSummary(type: NotificationEventType, ip: string, total: number): string {
    return `✅ Rafale terminée : ${total} ${burstSubject(type)} depuis ${ip}.`;
}
