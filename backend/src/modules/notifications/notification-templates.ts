import { NotificationEvent, NotificationEventType } from './notification-event.types';

/** Placeholder until each event has its own template. */
export function renderNotification(event: NotificationEvent): string {
    return event.ip ? `🔔 ${event.type} (${event.ip})` : `🔔 ${event.type}`;
}

export function renderBurstAlert(type: NotificationEventType, ip: string, count: number): string {
    return `🚨 Rafale : ${count} « ${type} » depuis ${ip}, les messages suivants sont regroupés.`;
}

export function renderBurstSummary(type: NotificationEventType, ip: string, total: number): string {
    return `✅ Rafale terminée : ${total} « ${type} » depuis ${ip}.`;
}
