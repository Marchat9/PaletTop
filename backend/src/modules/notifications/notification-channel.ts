/** Where a notification goes (Telegram, later maybe e-mail). */
export interface NotificationChannel {
    readonly name: string;
    /** False when the channel is not configured: it then receives nothing. */
    isEnabled(): boolean;
    /** Rejects on failure; the caller logs it and never retries. */
    send(text: string): Promise<void>;
}

export const NOTIFICATION_CHANNELS = Symbol('NOTIFICATION_CHANNELS');
