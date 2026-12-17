import { Logger } from '@nestjs/common';
import { Socket } from 'socket.io';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TrainingRealtimeGateway } from './training-realtime.gateway';

function makeClient(): Socket {
    return {
        id: 'c1',
        join: vi.fn(),
        emit: vi.fn(),
        handshake: {
            auth: {},
            headers: { 'cf-connecting-ip': '203.0.113.7' },
            address: '10.0.0.1',
        },
    } as unknown as Socket;
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('TrainingRealtimeGateway join events', () => {
    it('logs an admin join with the role, the room and the IP, never the password', async () => {
        const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        const gateway = new TrainingRealtimeGateway({
            findWithAdminAuth: vi.fn().mockResolvedValue({}),
        } as never);

        await gateway.handleJoinTrainingSession(
            { sessionCode: '1234', password: 'pw-secret' },
            makeClient(),
        );

        expect(log.mock.calls[0][0]).toMatchObject({
            event: 'ws.join',
            role: 'admin',
            ip: '203.0.113.7',
        });
        expect(JSON.stringify(log.mock.calls)).not.toContain('pw-secret');
    });

    it('logs a public join as spectateur', async () => {
        const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        const gateway = new TrainingRealtimeGateway({} as never);

        await gateway.handleJoinTrainingSession({ sessionCode: '1234' }, makeClient());

        expect(log.mock.calls[0][0]).toMatchObject({
            event: 'ws.join',
            role: 'spectateur',
            ip: '203.0.113.7',
        });
    });

    it('logs a wrong admin password at warn with the IP', async () => {
        const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        const gateway = new TrainingRealtimeGateway({
            findWithAdminAuth: vi.fn().mockRejectedValue(new Error('no')),
        } as never);

        await gateway.handleJoinTrainingSession(
            { sessionCode: '1234', password: 'bad' },
            makeClient(),
        );

        expect(warn.mock.calls[0][0]).toMatchObject({
            event: 'ws.join_failed',
            target: 'training-session:1234',
            ip: '203.0.113.7',
        });
        expect(JSON.stringify(warn.mock.calls)).not.toContain('bad');
    });
});
