import { CompetitionMode } from 'src/enum/tounament.enum';
import {
    AdminEntity,
    AppSettingChangedEvent,
    CleanupDeletedEvent,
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

const MAX_VALUE_LENGTH = 500;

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
    const json = JSON.stringify(value) ?? 'undefined';
    return json.length > MAX_VALUE_LENGTH ? `${json.slice(0, MAX_VALUE_LENGTH)}…` : json;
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

function renderCleanup(event: CleanupDeletedEvent): string {
    const title =
        event.scope === 'tournaments'
            ? '🧹 Nettoyage automatique des tournois'
            : "🧹 Nettoyage des sessions d'entraînement vides";
    return [title, ...event.lines].join('\n');
}

function renderSettingChanged(event: AppSettingChangedEvent): string {
    const action = event.action === 'reset' ? 'réinitialisé' : 'modifié';
    return [
        `⚙️ Réglage ${action} : ${event.key}`,
        `Avant : ${shorten(event.previous)}`,
        `Après : ${shorten(event.next)}`,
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
            return renderCleanup(event);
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
