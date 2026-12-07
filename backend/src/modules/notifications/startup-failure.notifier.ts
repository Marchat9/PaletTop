import { Logger } from '@nestjs/common';
import { readTelegramConfig } from 'src/config/telegram.config';
import { TelegramChannel } from './channels/telegram.channel';
import { NotificationChannel, retryableError } from './notification-channel';
import { NotificationEventType } from './notification-event.types';
import { renderNotification } from './notification-templates';
import { startupNotificationsEnabled } from './startup-notifications';

const MAX_MESSAGE_LENGTH = 500;
/** The process exits right after: a few quick tries, not the patience of the queue. */
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 5000;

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
        channels
            .filter((channel) => channel.isEnabled())
            .map((channel) => sendWithRetry(channel, text)),
    );
    for (const result of results) {
        if (result.status === 'rejected') {
            logger.error(`Startup failure not notified: ${describe(result.reason)}`);
        }
    }
}

async function sendWithRetry(channel: NotificationChannel, text: string): Promise<void> {
    for (let attempt = 1; ; attempt++) {
        try {
            await channel.send(text);
            return;
        } catch (error) {
            const retryable = retryableError(error);
            if (!retryable || attempt >= MAX_ATTEMPTS) throw error;
            const wait = Math.min(retryable.retryAfterMs ?? RETRY_DELAY_MS, MAX_RETRY_DELAY_MS);
            await new Promise((resolve) => setTimeout(resolve, wait));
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
