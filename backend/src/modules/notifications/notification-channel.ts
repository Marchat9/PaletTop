/** Where a notification goes (Telegram, later maybe e-mail). */
export interface NotificationChannel {
    readonly name: string;
    /** False when the channel is not configured: it then receives nothing. */
    isEnabled(): boolean;
    /** Rejects on failure, with a `ChannelSendError` when the channel knows whether to retry. */
    send(text: string): Promise<void>;
    /** Stops what the channel still has pending (timers), when the app shuts down. */
    close?(): void;
}

/**
 * A failed send, saying whether trying again can work: a busy or unreachable service can recover,
 * a refused token or chat cannot.
 */
export class ChannelSendError extends Error {
    constructor(
        message: string,
        readonly retryable: boolean,
        /** How long the service asked to wait before the next try, when it said so. */
        readonly retryAfterMs?: number,
    ) {
        super(message);
        this.name = 'ChannelSendError';
    }
}

/** An error that is worth another try; an unknown one is not. */
export function retryableError(error: unknown): ChannelSendError | null {
    return error instanceof ChannelSendError && error.retryable ? error : null;
}

export const NOTIFICATION_CHANNELS = Symbol('NOTIFICATION_CHANNELS');
