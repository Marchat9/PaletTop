import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChannelSendError, NotificationChannel } from '../notification-channel';
import { QueuedChannel, QueueOptions } from './queued.channel';

const OPTIONS: QueueOptions = {
    intervalMs: 1000,
    maxSize: 5,
    alertThreshold: 3,
    maxAttempts: 3,
    backoffMs: [2000, 5000],
    maxRetryAfterMs: 10_000,
};

function build(options: Partial<QueueOptions> = {}) {
    const send = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    const close = vi.fn();
    const inner: NotificationChannel = { name: 'test', isEnabled: () => true, send, close };
    const channel = new QueuedChannel(inner, { ...OPTIONS, ...options });
    return { channel, send, close };
}

const sentTexts = (send: { mock: { calls: unknown[][] } }): string[] =>
    send.mock.calls.map((call) => call[0] as string);

const temporary = (retryAfterMs?: number): ChannelSendError =>
    new ChannelSendError('busy', true, retryAfterMs);

describe('QueuedChannel', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('sending', () => {
        it('queues and resolves at once, then sends the messages in order, one per interval', async () => {
            const { channel, send } = build();
            await channel.send('a');
            await channel.send('b');
            await channel.send('c');

            expect(sentTexts(send)).toEqual(['a']);
            await vi.advanceTimersByTimeAsync(999);
            expect(sentTexts(send)).toEqual(['a']);
            await vi.advanceTimersByTimeAsync(1);
            expect(sentTexts(send)).toEqual(['a', 'b']);
            await vi.advanceTimersByTimeAsync(1000);
            expect(sentTexts(send)).toEqual(['a', 'b', 'c']);
        });

        it('mirrors the name and whether the channel is enabled', () => {
            const { channel } = build();
            expect(channel.name).toBe('test');
            expect(channel.isEnabled()).toBe(true);
        });
    });

    describe('retries', () => {
        it('tries the same message again after the backoff, before the next one', async () => {
            const { channel, send } = build();
            send.mockRejectedValueOnce(temporary());
            await channel.send('a');
            await channel.send('b');

            expect(sentTexts(send)).toEqual(['a']);
            await vi.advanceTimersByTimeAsync(1999);
            expect(sentTexts(send)).toEqual(['a']);
            await vi.advanceTimersByTimeAsync(1);
            expect(sentTexts(send)).toEqual(['a', 'a']);
            await vi.advanceTimersByTimeAsync(1000);
            expect(sentTexts(send)).toEqual(['a', 'a', 'b']);
        });

        it('waits as long as the service asks, up to a limit', async () => {
            const { channel, send } = build();
            send.mockRejectedValueOnce(temporary(4000)).mockRejectedValueOnce(temporary(60_000));
            await channel.send('a');

            await vi.advanceTimersByTimeAsync(3999);
            expect(send).toHaveBeenCalledTimes(1);
            await vi.advanceTimersByTimeAsync(1);
            expect(send).toHaveBeenCalledTimes(2);

            await vi.advanceTimersByTimeAsync(9999);
            expect(send).toHaveBeenCalledTimes(2);
            await vi.advanceTimersByTimeAsync(1);
            expect(send).toHaveBeenCalledTimes(3);
        });

        it('gives up on a message after the maximum number of tries and goes on with the next', async () => {
            const { channel, send } = build();
            send.mockImplementation((text) =>
                text === 'a' ? Promise.reject(temporary()) : Promise.resolve(),
            );
            await channel.send('a');
            await channel.send('b');

            await vi.advanceTimersByTimeAsync(60_000);

            expect(sentTexts(send)).toEqual(['a', 'a', 'a', 'b']);
        });

        it('does not try again an error that cannot get better', async () => {
            const { channel, send } = build();
            send.mockRejectedValueOnce(new ChannelSendError('chat not found', false));
            await channel.send('a');
            await channel.send('b');

            await vi.advanceTimersByTimeAsync(1000);
            expect(sentTexts(send)).toEqual(['a', 'b']);
        });

        it('still spaces out the next message after giving one up', async () => {
            const { channel, send } = build();
            send.mockRejectedValueOnce(new ChannelSendError('chat not found', false));
            await channel.send('a');
            await channel.send('b');

            await vi.advanceTimersByTimeAsync(999);
            expect(sentTexts(send)).toEqual(['a']);
            await vi.advanceTimersByTimeAsync(1);
            expect(sentTexts(send)).toEqual(['a', 'b']);
        });

        it('treats an error of unknown kind as final', async () => {
            const { channel, send } = build();
            send.mockRejectedValueOnce(new Error('boom'));
            await channel.send('a');
            await vi.advanceTimersByTimeAsync(10_000);
            expect(sentTexts(send)).toEqual(['a']);
        });
    });

    describe('backlog', () => {
        it('warns once, first in line, with the number of waiting messages', async () => {
            const { channel, send } = build();
            for (const text of ['1', '2', '3', '4', '5']) await channel.send(text);

            await vi.advanceTimersByTimeAsync(10_000);

            const texts = sentTexts(send);
            expect(texts[0]).toBe('1');
            expect(texts[1]).toContain('3 notifications en attente');
            expect(texts.slice(2)).toEqual(['2', '3', '4', '5']);
            expect(texts.filter((text) => text.includes('en attente'))).toHaveLength(1);
        });

        it('warns again on a new backlog once the queue has emptied', async () => {
            const { channel, send } = build();
            for (const text of ['1', '2', '3', '4']) await channel.send(text);
            await vi.advanceTimersByTimeAsync(10_000);
            for (const text of ['5', '6', '7', '8']) await channel.send(text);
            await vi.advanceTimersByTimeAsync(10_000);

            expect(sentTexts(send).filter((text) => text.includes('en attente'))).toHaveLength(2);
        });

        it('drops the oldest waiting message when the queue is full, and says so afterwards', async () => {
            const { channel, send } = build({ alertThreshold: 100 });
            for (let i = 1; i <= 7; i++) await channel.send(String(i));

            await vi.advanceTimersByTimeAsync(20_000);

            const texts = sentTexts(send);
            expect(texts.slice(0, 6)).toEqual(['1', '3', '4', '5', '6', '7']);
            expect(texts[6]).toContain('1 notification(s) abandonnée(s)');
        });
    });

    describe('close', () => {
        it('stops sending and closes the channel behind', async () => {
            const { channel, send, close } = build();
            await channel.send('a');
            await channel.send('b');
            channel.close();

            await vi.advanceTimersByTimeAsync(10_000);

            expect(sentTexts(send)).toEqual(['a']);
            expect(close).toHaveBeenCalledTimes(1);
            await channel.send('c');
            await vi.advanceTimersByTimeAsync(10_000);
            expect(sentTexts(send)).toEqual(['a']);
        });
    });
});
