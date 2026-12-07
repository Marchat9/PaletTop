import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationChannel } from './notification-channel';
import { notifyStartupFailure } from './startup-failure.notifier';

function channel(
    enabled: boolean,
    send = vi.fn().mockResolvedValue(undefined),
): NotificationChannel {
    return { name: 'test', isEnabled: () => enabled, send };
}

describe('notifyStartupFailure', () => {
    beforeEach(() => {
        vi.stubEnv('NODE_ENV', 'production');
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('says nothing outside production', async () => {
        vi.stubEnv('NODE_ENV', 'development');
        const send = vi.fn();
        await notifyStartupFailure(new Error('boom'), [channel(true, send)]);
        expect(send).not.toHaveBeenCalled();
    });

    it('names the failure even when the error has no message', async () => {
        const send = vi.fn().mockResolvedValue(undefined);
        await notifyStartupFailure(new Error(''), [channel(true, send)]);
        expect(send.mock.calls[0][0]).toContain('erreur sans message');
    });

    it('sends the reason to the enabled channels', async () => {
        const send = vi.fn().mockResolvedValue(undefined);

        await notifyStartupFailure(new Error('relation "x" already exists'), [channel(true, send)]);

        expect(send).toHaveBeenCalledTimes(1);
        expect(send.mock.calls[0][0]).toContain('Échec au démarrage');
        expect(send.mock.calls[0][0]).toContain('relation "x" already exists');
    });

    it('skips a channel that is not configured', async () => {
        const send = vi.fn();
        await notifyStartupFailure(new Error('boom'), [channel(false, send)]);
        expect(send).not.toHaveBeenCalled();
    });

    it('cuts a very long error message', async () => {
        const send = vi.fn().mockResolvedValue(undefined);
        await notifyStartupFailure(new Error('x'.repeat(5000)), [channel(true, send)]);
        expect((send.mock.calls[0][0] as string).length).toBeLessThan(600);
    });

    it('never throws, whatever the channel does', async () => {
        const failing = channel(true, vi.fn().mockRejectedValue(new Error('network down')));
        await expect(notifyStartupFailure('plain string', [failing])).resolves.toBeUndefined();
    });
});
