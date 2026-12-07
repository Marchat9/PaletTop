import { Logger } from '@nestjs/common';
import { TelegramConfig } from 'src/config/telegram.config';
import { ChannelSendError, NotificationChannel } from '../notification-channel';

const TELEGRAM_API_URL = 'https://api.telegram.org';
const REQUEST_TIMEOUT_MS = 5000;
/** Telegram refuses a longer text. */
export const TELEGRAM_MAX_TEXT_LENGTH = 4096;
const ELLIPSIS = '…';

interface TelegramErrorBody {
    description?: string;
    /** Sent with a 429: the seconds to wait before the next call. */
    parameters?: { retry_after?: number };
}

interface TelegramFailure {
    description: string;
    retryAfterMs?: number;
}

/**
 * Sends the notifications to a Telegram chat through the Bot API. Plain text (no parse mode), so
 * nothing has to be escaped. The URL carries the bot token: it is never logged nor put in an error.
 */
export class TelegramChannel implements NotificationChannel {
    readonly name = 'telegram';
    private readonly logger = new Logger(TelegramChannel.name);

    constructor(
        private readonly config: TelegramConfig | null,
        private readonly fetchFn: typeof fetch = fetch,
    ) {
        if (config) {
            this.logger.log('Notifications Telegram activées');
        } else {
            this.logger.log(
                'Notifications Telegram désactivées (TELEGRAM_BOT_TOKEN et TELEGRAM_CHAT_ID non renseignés)',
            );
        }
    }

    isEnabled(): boolean {
        return this.config !== null;
    }

    async send(text: string): Promise<void> {
        if (!this.config) throw new Error('Telegram is not configured');
        const { botToken, chatId } = this.config;

        let response: Response;
        try {
            response = await this.fetchFn(`${TELEGRAM_API_URL}/bot${botToken}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ chat_id: chatId, text: truncate(text) }),
                signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
            });
        } catch (error) {
            throw new ChannelSendError(
                `Telegram unreachable: ${redact(describe(error), botToken)}`,
                true,
            );
        }

        if (!response.ok) {
            const { description, retryAfterMs } = await readFailure(response);
            throw new ChannelSendError(
                redact(`Telegram answered ${response.status}: ${description}`, botToken),
                isTemporary(response.status),
                retryAfterMs,
            );
        }
    }
}

function truncate(text: string): string {
    if (text.length <= TELEGRAM_MAX_TEXT_LENGTH) return text;
    return text.slice(0, TELEGRAM_MAX_TEXT_LENGTH - ELLIPSIS.length) + ELLIPSIS;
}

/** Too many requests, or Telegram itself failing: trying again later can work. */
function isTemporary(status: number): boolean {
    return status === 429 || status >= 500;
}

async function readFailure(response: Response): Promise<TelegramFailure> {
    try {
        const body = (await response.json()) as TelegramErrorBody;
        const seconds = body.parameters?.retry_after;
        return {
            description: body.description ?? response.statusText,
            retryAfterMs: typeof seconds === 'number' ? seconds * 1000 : undefined,
        };
    } catch {
        return { description: response.statusText };
    }
}

function describe(error: unknown): string {
    if (!(error instanceof Error)) return String(error);
    const cause = error.cause instanceof Error ? ` (${error.cause.message})` : '';
    return `${error.message}${cause}`;
}

function redact(message: string, botToken: string): string {
    return message.split(botToken).join('<token>');
}
