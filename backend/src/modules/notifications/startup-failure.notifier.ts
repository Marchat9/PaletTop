import { Logger } from '@nestjs/common';
import { readTelegramConfig } from 'src/config/telegram.config';
import { TelegramChannel } from './channels/telegram.channel';
import { NotificationChannel } from './notification-channel';
import { NotificationEventType } from './notification-event.types';
import { renderNotification } from './notification-templates';
import { startupNotificationsEnabled } from './startup-notifications';

const MAX_MESSAGE_LENGTH = 500;

/**
 * Tells the super-admin the backend could not start (a failed migration, an unreachable database).
 * Outside the Nest container, which does not exist yet, and without the switches, which live in
 * the database that may be the problem: it goes straight to the channels. Never throws.
 */
export async function notifyStartupFailure(
    error: unknown,
    channels: NotificationChannel[] = [new TelegramChannel(readTelegramConfig(process.env))],
): Promise<void> {
    if (!startupNotificationsEnabled()) return;
    const logger = new Logger('StartupFailure');
    const text = renderNotification({
        type: NotificationEventType.STARTUP_FAILED,
        message: describe(error),
    });
    const results = await Promise.allSettled(
        channels.filter((channel) => channel.isEnabled()).map((channel) => channel.send(text)),
    );
    for (const result of results) {
        if (result.status === 'rejected') {
            logger.error(`Startup failure not notified: ${describe(result.reason)}`);
        }
    }
}

function describe(error: unknown): string {
    const message =
        (error instanceof Error ? error.message : String(error)) || 'erreur sans message';
    return message.length > MAX_MESSAGE_LENGTH
        ? `${message.slice(0, MAX_MESSAGE_LENGTH)}…`
        : message;
}
