import { Logger } from '@nestjs/common';
import { NotificationChannel, retryableError } from '../notification-channel';

export interface QueueOptions {
    /** Minimum time between two sends: Telegram accepts about one message per second per chat. */
    intervalMs: number;
    /** Beyond this the oldest message is dropped, so that memory cannot grow without limit. */
    maxSize: number;
    /** Waiting messages from which the super-admin is warned that the queue is backing up. */
    alertThreshold: number;
    /** Tries per message, the first one included. */
    maxAttempts: number;
    /** Wait before the 2nd, 3rd, ... try; the last value is reused beyond. */
    backoffMs: number[];
    /** Longest wait honoured when the service asks for one. */
    maxRetryAfterMs: number;
}

export const DEFAULT_QUEUE_OPTIONS: QueueOptions = {
    intervalMs: 1000,
    maxSize: 200,
    alertThreshold: 20,
    maxAttempts: 5,
    backoffMs: [2000, 5000, 15_000, 30_000],
    maxRetryAfterMs: 60_000,
};

interface QueuedMessage {
    text: string;
    /** Tries already made. */
    attempts: number;
    /** A message about the queue itself: it goes first and is never dropped. */
    priority: boolean;
}

/**
 * Puts a channel behind a queue so that no message is lost to a busy or unreachable service. The
 * messages leave one by one in the order they were published, spaced out to stay under the rate
 * limit; a failed one is tried again (after the delay the service asked for, or a growing one)
 * before the next one, so the order holds. An error that cannot get better (refused token or
 * chat) is logged and the message dropped.
 *
 * The queue lives in memory: what still waits when the backend stops is lost. When it grows past a
 * threshold a priority message tells how many messages are waiting.
 */
export class QueuedChannel implements NotificationChannel {
    private readonly logger = new Logger(QueuedChannel.name);
    private readonly queue: QueuedMessage[] = [];
    private running = false;
    private closed = false;
    private alerted = false;
    private dropped = 0;
    private timer: NodeJS.Timeout | null = null;
    private wake: (() => void) | null = null;

    constructor(
        private readonly inner: NotificationChannel,
        private readonly options: QueueOptions = DEFAULT_QUEUE_OPTIONS,
    ) {}

    get name(): string {
        return this.inner.name;
    }

    /** How many messages wait, the one being sent excluded. */
    get size(): number {
        return this.queue.length;
    }

    isEnabled(): boolean {
        return this.inner.isEnabled();
    }

    /** Resolves once the message is queued, not once it is sent: failures are logged here. */
    send(text: string): Promise<void> {
        if (this.closed) return Promise.resolve();
        this.enqueue({ text, attempts: 0, priority: false });
        this.warnWhenBackingUp();
        void this.run();
        return Promise.resolve();
    }

    close(): void {
        this.closed = true;
        this.queue.length = 0;
        if (this.timer) clearTimeout(this.timer);
        this.wake?.();
        this.inner.close?.();
    }

    private enqueue(message: QueuedMessage): void {
        if (message.priority) {
            this.queue.unshift(message);
            return;
        }
        if (this.queue.length >= this.options.maxSize) this.dropOldest();
        this.queue.push(message);
    }

    private dropOldest(): void {
        const index = this.queue.findIndex((message) => !message.priority);
        if (index === -1) return;
        this.queue.splice(index, 1);
        this.dropped += 1;
        this.logger.warn(
            `File « ${this.name} » pleine (${this.options.maxSize}) : le plus ancien message est abandonné`,
        );
    }

    private warnWhenBackingUp(): void {
        if (this.alerted || this.queue.length < this.options.alertThreshold) return;
        this.alerted = true;
        const waiting = this.queue.length;
        this.logger.warn(`${waiting} notifications en attente d'envoi sur « ${this.name} »`);
        this.enqueue({
            text: `⏳ ${waiting} notifications en attente d'envoi sur ${this.name} : le canal est lent ou injoignable.`,
            attempts: 0,
            priority: true,
        });
    }

    /** Once the queue is back to half the threshold, a new backlog warns again. */
    private settleAfterSend(): void {
        if (this.alerted && this.queue.length < this.options.alertThreshold / 2) {
            this.alerted = false;
        }
        if (this.queue.length === 0 && this.dropped > 0) {
            const dropped = this.dropped;
            this.dropped = 0;
            this.enqueue({
                text: `⚠️ ${dropped} notification(s) abandonnée(s) sur ${this.name} : la file d'envoi était pleine.`,
                attempts: 0,
                priority: true,
            });
        }
    }

    private async run(): Promise<void> {
        if (this.running) return;
        this.running = true;
        try {
            while (!this.closed) {
                const message = this.queue.shift();
                if (!message) break;
                const needsSpacing = await this.attempt(message);
                this.settleAfterSend();
                if (needsSpacing) await this.sleep(this.options.intervalMs);
            }
        } finally {
            this.running = false;
        }
    }

    /**
     * True when the next message must be spaced out: the message left or was given up. False when
     * it is put back to try again, as the retry delay already spaces it out.
     */
    private async attempt(message: QueuedMessage): Promise<boolean> {
        try {
            await this.inner.send(message.text);
            return true;
        } catch (error) {
            const retryable = retryableError(error);
            const attempts = message.attempts + 1;
            if (retryable && attempts < this.options.maxAttempts && !this.closed) {
                this.queue.unshift({ ...message, attempts });
                const wait = this.retryDelay(attempts, retryable.retryAfterMs);
                this.logger.warn(
                    `Envoi par « ${this.name} » en échec (essai ${attempts}/${this.options.maxAttempts}), nouvel essai dans ${Math.round(wait / 1000)} s : ${describeError(error)}`,
                );
                await this.sleep(wait);
                return false;
            }
            this.logger.error(
                `Envoi par « ${this.name} » abandonné après ${attempts} essai(s) : ${describeError(error)}`,
            );
            return true;
        }
    }

    private retryDelay(attempts: number, retryAfterMs: number | undefined): number {
        if (retryAfterMs !== undefined) {
            return Math.min(Math.max(retryAfterMs, 0), this.options.maxRetryAfterMs);
        }
        const { backoffMs } = this.options;
        return backoffMs[Math.min(attempts - 1, backoffMs.length - 1)] ?? 0;
    }

    private sleep(ms: number): Promise<void> {
        return new Promise((resolve) => {
            this.wake = resolve;
            this.timer = setTimeout(resolve, ms);
            this.timer.unref();
        });
    }
}

function describeError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
