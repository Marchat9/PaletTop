import { describe, expect, it, vi } from 'vitest';
import { readTelegramConfig } from 'src/config/telegram.config';
import { ChannelSendError } from '../notification-channel';
import { TELEGRAM_MAX_TEXT_LENGTH, TelegramChannel } from './telegram.channel';

const TOKEN = '123456:SECRET-token';
const CONFIG = { botToken: TOKEN, chatId: '-1001' };

type FetchMock = ReturnType<typeof vi.fn<typeof fetch>>;

function channelWith(fetchMock: FetchMock): TelegramChannel {
    return new TelegramChannel(CONFIG, fetchMock);
}

function okResponse(): Response {
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
}

describe('readTelegramConfig', () => {
    it('is null unless both the token and the chat id are set', () => {
        expect(readTelegramConfig({})).toBeNull();
        expect(readTelegramConfig({ TELEGRAM_BOT_TOKEN: 'a' })).toBeNull();
        expect(readTelegramConfig({ TELEGRAM_CHAT_ID: '1' })).toBeNull();
        expect(readTelegramConfig({ TELEGRAM_BOT_TOKEN: ' ', TELEGRAM_CHAT_ID: '1' })).toBeNull();
    });

    it('reads and trims both values', () => {
        expect(
            readTelegramConfig({ TELEGRAM_BOT_TOKEN: ' tok ', TELEGRAM_CHAT_ID: ' 42 ' }),
        ).toEqual({ botToken: 'tok', chatId: '42' });
    });
});

describe('TelegramChannel', () => {
    it('is disabled without configuration and never calls the network', async () => {
        const fetchMock = vi.fn<typeof fetch>();
        const channel = new TelegramChannel(null, fetchMock);

        expect(channel.isEnabled()).toBe(false);
        await expect(channel.send('hello')).rejects.toThrow('not configured');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('posts the text to the chat of the bot', async () => {
        const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(okResponse());
        const channel = channelWith(fetchMock);

        await channel.send('🔔 hello');

        expect(channel.isEnabled()).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
        expect(init?.method).toBe('POST');
        expect(JSON.parse(init?.body as string)).toEqual({ chat_id: '-1001', text: '🔔 hello' });
        expect(init?.signal).toBeInstanceOf(AbortSignal);
    });

    it('cuts a text longer than Telegram accepts', async () => {
        const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(okResponse());
        await channelWith(fetchMock).send('a'.repeat(TELEGRAM_MAX_TEXT_LENGTH + 50));

        const sent = JSON.parse(fetchMock.mock.calls[0][1]?.body as string).text as string;
        expect(sent).toHaveLength(TELEGRAM_MAX_TEXT_LENGTH);
        expect(sent.endsWith('…')).toBe(true);
    });

    it('fails with the reason given by Telegram', async () => {
        const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
            new Response(
                JSON.stringify({ ok: false, description: 'Bad Request: chat not found' }),
                {
                    status: 400,
                },
            ),
        );
        await expect(channelWith(fetchMock).send('x')).rejects.toThrow(
            'Telegram answered 400: Bad Request: chat not found',
        );
    });

    it('fails on an answer that is not JSON', async () => {
        const fetchMock = vi
            .fn<typeof fetch>()
            .mockResolvedValue(new Response('<html>', { status: 502, statusText: 'Bad Gateway' }));
        await expect(channelWith(fetchMock).send('x')).rejects.toThrow(
            'Telegram answered 502: Bad Gateway',
        );
    });

    describe('whether a failure is worth trying again', () => {
        async function failureOf(response: Response | Error): Promise<ChannelSendError> {
            const fetchMock = vi.fn<typeof fetch>();
            if (response instanceof Error) fetchMock.mockRejectedValue(response);
            else fetchMock.mockResolvedValue(response);
            return (await channelWith(fetchMock)
                .send('x')
                .catch((error: unknown) => error)) as ChannelSendError;
        }

        it('asks to wait the time Telegram gives on a 429', async () => {
            const error = await failureOf(
                new Response(
                    JSON.stringify({
                        ok: false,
                        description: 'Too Many Requests: retry after 7',
                        parameters: { retry_after: 7 },
                    }),
                    { status: 429 },
                ),
            );
            expect(error).toBeInstanceOf(ChannelSendError);
            expect(error.retryable).toBe(true);
            expect(error.retryAfterMs).toBe(7000);
        });

        it('retries a Telegram server error', async () => {
            const error = await failureOf(new Response('<html>', { status: 502 }));
            expect(error.retryable).toBe(true);
            expect(error.retryAfterMs).toBeUndefined();
        });

        it('retries when Telegram cannot be reached', async () => {
            const error = await failureOf(new Error('fetch failed'));
            expect(error.retryable).toBe(true);
        });

        it('does not retry a refusal such as a wrong token or chat', async () => {
            const error = await failureOf(
                new Response(JSON.stringify({ ok: false, description: 'Unauthorized' }), {
                    status: 401,
                }),
            );
            expect(error.retryable).toBe(false);
        });
    });

    it('never leaks the token in an error', async () => {
        const networkError = new Error('fetch failed', {
            cause: new Error(`getaddrinfo ENOTFOUND api.telegram.org/bot${TOKEN}/sendMessage`),
        });
        const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(networkError);

        const error = await channelWith(fetchMock)
            .send('x')
            .catch((e: Error) => e);

        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toContain('Telegram unreachable');
        expect((error as Error).message).not.toContain(TOKEN);
    });
});
