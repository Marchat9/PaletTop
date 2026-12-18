import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Repository } from 'typeorm';
import { Socket } from 'socket.io';
import { Tournament } from 'src/entities/tournament.entity';
import {
    MAX_FAILED_JOINS_PER_SOCKET,
    RealtimeGateway,
    resolveConnectionTarget,
} from './realtime.gateway';
import { TournamentAuthService } from '../tournaments/services/tournament-auth.service';

/** `findOne` as the gateway uses it: the tournament by code, then the matching team by code. */
function findOneMock(tournament: Partial<Tournament> | null, team: { number: number } | null) {
    return vi.fn(async (options: { where: { teams?: unknown } }) => {
        if (options.where.teams) return team ? { id: tournament?.id, teams: [team] } : null;
        return tournament;
    });
}

function makeGateway(
    tournament: Partial<Tournament> | null,
    team: { number: number } | null = null,
) {
    const tournamentRepo = {
        findOne: findOneMock(tournament, team),
    } as unknown as Repository<Tournament>;
    const tournamentAuthService = {} as TournamentAuthService;
    const gateway = new RealtimeGateway(tournamentRepo, tournamentAuthService);
    const emitToRoom = vi.fn();
    gateway.server = { to: vi.fn().mockReturnValue({ emit: emitToRoom }) } as any;
    return { gateway, emitToRoom, tournamentRepo };
}

function makeClient(): Socket {
    return {
        id: 'client-1',
        join: vi.fn(),
        emit: vi.fn(),
    } as unknown as Socket;
}

describe('RealtimeGateway spectator join', () => {
    it('joins the general and spectator rooms when neither teamCode nor password is given', async () => {
        const { gateway } = makeGateway({ code: 'ABC123' } as Tournament);
        const client = makeClient();

        await gateway.handleJoinTournament({ tournamentCode: 'ABC123' }, client);

        expect(client.join).toHaveBeenCalledWith('tournament:ABC123');
        expect(client.join).toHaveBeenCalledWith('tournament:ABC123:spectator');
        expect(client.emit).not.toHaveBeenCalledWith('join-error', expect.anything());
    });

    it('emits join-error and joins no room when the tournament code does not exist', async () => {
        const { gateway } = makeGateway(null);
        const client = makeClient();

        await gateway.handleJoinTournament({ tournamentCode: 'UNKNOWN' }, client);

        expect(client.emit).toHaveBeenCalledWith('join-error', { message: 'Tournoi introuvable.' });
        expect(client.join).not.toHaveBeenCalled();
    });
});

describe('RealtimeGateway team join', () => {
    it('joins the general and team rooms when the team belongs to the tournament', async () => {
        const { gateway } = makeGateway({ id: 't-1' } as Tournament, { number: 5 });
        const client = makeClient();

        await gateway.handleJoinTournament({ tournamentCode: 'ABC123', teamCode: 'TEAMA' }, client);

        expect(client.join).toHaveBeenCalledWith('tournament:ABC123');
        expect(client.join).toHaveBeenCalledWith('tournament:ABC123:team:TEAMA');
        expect(client.emit).not.toHaveBeenCalledWith('join-error', expect.anything());
    });

    it('emits join-error and joins no room when the team is not in the tournament', async () => {
        const { gateway } = makeGateway({ id: 't-1' } as Tournament, null);
        const client = makeClient();

        await gateway.handleJoinTournament({ tournamentCode: 'ABC123', teamCode: 'NOPE' }, client);

        expect(client.emit).toHaveBeenCalledWith('join-error', { message: 'Équipe introuvable.' });
        expect(client.join).not.toHaveBeenCalled();
    });

    it('looks the team up in this tournament only, without loading every team', async () => {
        const { gateway, tournamentRepo } = makeGateway({ id: 't-1' } as Tournament, {
            number: 5,
        });

        await gateway.handleJoinTournament(
            { tournamentCode: 'ABC123', teamCode: 'TEAMA' },
            makeClient(),
        );

        expect(tournamentRepo.findOne).toHaveBeenNthCalledWith(1, {
            where: { code: 'ABC123' },
            select: { id: true },
            loadEagerRelations: false,
        });
        expect(tournamentRepo.findOne).toHaveBeenNthCalledWith(2, {
            where: { id: 't-1', teams: { code: 'TEAMA' } },
            relations: { teams: true },
            select: { id: true, teams: { number: true } },
            loadEagerRelations: false,
        });
    });

    it('does not look any team up for a spectator join', async () => {
        const { gateway, tournamentRepo } = makeGateway({ id: 't-1' } as Tournament);

        await gateway.handleJoinTournament({ tournamentCode: 'ABC123' }, makeClient());

        expect(tournamentRepo.findOne).toHaveBeenCalledTimes(1);
    });
});

describe('RealtimeGateway.emitMatchUpdated', () => {
    it('emits match:updated to team rooms, the admin room, and the spectator room', () => {
        const { gateway, emitToRoom } = makeGateway(null);

        gateway.emitMatchUpdated('ABC123', 'TEAMA', 'TEAMB', { id: 'match-1' });

        expect(gateway.server.to).toHaveBeenCalledWith('tournament:ABC123:team:TEAMA');
        expect(gateway.server.to).toHaveBeenCalledWith('tournament:ABC123:team:TEAMB');
        expect(gateway.server.to).toHaveBeenCalledWith('tournament:ABC123:admin');
        expect(gateway.server.to).toHaveBeenCalledWith('tournament:ABC123:spectator');
        expect(emitToRoom).toHaveBeenCalledWith('match:updated', { id: 'match-1' });
    });
});

describe('resolveConnectionTarget', () => {
    it('targets the tournament of a tournament socket', () => {
        expect(resolveConnectionTarget({ tournamentCode: 'ABC123', teamCode: '1234' })).toEqual({
            key: 'tournament:ABC123',
            label: "tournament 'ABC123'",
        });
    });

    it('targets the session of a training socket', () => {
        expect(resolveConnectionTarget({ sessionCode: '7599' })).toEqual({
            key: 'training-session:7599',
            label: "training session '7599'",
        });
    });

    it('says so when the socket targets nothing', () => {
        expect(resolveConnectionTarget({})).toEqual({
            key: 'unknown',
            label: 'no tournament or training session',
        });
    });
});

describe('RealtimeGateway connection tracking', () => {
    function makeSocket(id: string, auth: Record<string, string>): Socket {
        return {
            id,
            handshake: {
                auth,
                headers: { 'cf-connecting-ip': '203.0.113.7' },
                address: '10.0.0.1',
            },
        } as unknown as Socket;
    }

    it('logs the connections of each tournament and training session separately, with the IP', () => {
        const { gateway } = makeGateway(null);
        const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

        const player = makeSocket('client-1', { tournamentCode: 'ABC123' });
        const trainee = makeSocket('client-2', { sessionCode: '7599' });
        const otherTrainee = makeSocket('client-3', { sessionCode: '7599' });
        gateway.handleConnection(player);
        gateway.handleConnection(trainee);
        gateway.handleConnection(otherTrainee);
        gateway.handleDisconnect(trainee);
        gateway.handleDisconnect(otherTrainee);

        const ip = '203.0.113.7';
        expect(log.mock.calls.map(([payload]) => payload)).toEqual([
            {
                event: 'ws.connect',
                socketId: 'client-1',
                target: 'tournament:ABC123',
                ip,
                connections: 1,
            },
            {
                event: 'ws.connect',
                socketId: 'client-2',
                target: 'training-session:7599',
                ip,
                connections: 1,
            },
            {
                event: 'ws.connect',
                socketId: 'client-3',
                target: 'training-session:7599',
                ip,
                connections: 2,
            },
            {
                event: 'ws.disconnect',
                socketId: 'client-2',
                target: 'training-session:7599',
                ip,
                connections: 1,
            },
            {
                event: 'ws.disconnect',
                socketId: 'client-3',
                target: 'training-session:7599',
                ip,
                connections: 0,
            },
        ]);
        log.mockRestore();
    });
});

describe('RealtimeGateway join events', () => {
    function clientWithIp(): Socket {
        return {
            ...makeClient(),
            disconnect: vi.fn(),
            handshake: {
                auth: {},
                headers: { 'cf-connecting-ip': '203.0.113.7' },
                address: '10.0.0.1',
            },
        } as unknown as Socket;
    }
    function gatewayFor(tournament: object | null, authFails = false) {
        const stored = tournament as { teams?: { code: string; number: number }[] } | null;
        const tournamentRepo = {
            findOne: vi.fn(async (options: { where: { teams?: { code: string } } }) => {
                const wanted = options.where.teams?.code;
                if (!wanted) return tournament;
                const team = stored?.teams?.find((candidate) => candidate.code === wanted);
                return team ? { teams: [team] } : null;
            }),
        };
        const auth = {
            findWithAdminAuth: authFails
                ? vi.fn().mockRejectedValue(new Error('no'))
                : vi.fn().mockResolvedValue(tournament),
        };
        return new RealtimeGateway(tournamentRepo as never, auth as never);
    }

    it('logs ws.join with the role, the room and the IP, and never the password or team code', async () => {
        const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        const tournament = { code: 'ABC', teams: [{ code: 'TEAM1', number: 3 }] };

        await gatewayFor(tournament).handleJoinTournament(
            { tournamentCode: 'ABC', password: 'pw-secret' },
            clientWithIp(),
        );
        await gatewayFor(tournament).handleJoinTournament(
            { tournamentCode: 'ABC', teamCode: 'TEAM1' },
            clientWithIp(),
        );
        await gatewayFor(tournament).handleJoinTournament(
            { tournamentCode: 'ABC' },
            clientWithIp(),
        );

        const joins = log.mock.calls.map(([payload]) => payload);
        expect(joins).toMatchObject([
            { event: 'ws.join', role: 'admin', room: 'tournament:ABC', ip: '203.0.113.7' },
            {
                event: 'ws.join',
                role: 'joueur',
                room: 'tournament:ABC',
                team: 3,
                ip: '203.0.113.7',
            },
            { event: 'ws.join', role: 'spectateur', room: 'tournament:ABC', ip: '203.0.113.7' },
        ]);
        expect(JSON.stringify(joins)).not.toContain('pw-secret');
        expect(JSON.stringify(joins)).not.toContain('TEAM1');
        log.mockRestore();
    });

    it('logs a failed join at warn with the IP, and the forced disconnect', async () => {
        const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        const client = clientWithIp();
        const gateway = gatewayFor({ code: 'ABC', teams: [] }, true);

        for (let i = 0; i < MAX_FAILED_JOINS_PER_SOCKET; i++) {
            await gateway.handleJoinTournament({ tournamentCode: 'ABC', password: 'bad' }, client);
        }

        const events = warn.mock.calls.map(([payload]) => payload);
        expect(events).toHaveLength(MAX_FAILED_JOINS_PER_SOCKET + 1);
        expect(events[0]).toMatchObject({
            event: 'ws.join_failed',
            target: 'tournament:ABC',
            ip: '203.0.113.7',
        });
        expect(events[events.length - 1]).toMatchObject({
            event: 'ws.join_failed',
            disconnected: true,
        });
        expect(JSON.stringify(events)).not.toContain('bad');
        warn.mockRestore();
    });
});

describe('RealtimeGateway failed joins', () => {
    function gatewayWithAdminAuth(tournament: Partial<Tournament> | null, authFails: boolean) {
        const tournamentRepo = {
            findOne: vi.fn().mockResolvedValue(tournament),
        } as unknown as Repository<Tournament>;
        const tournamentAuthService = {
            findWithAdminAuth: authFails
                ? vi.fn().mockRejectedValue(new Error('not found'))
                : vi.fn().mockResolvedValue(tournament),
        } as unknown as TournamentAuthService;
        return new RealtimeGateway(tournamentRepo, tournamentAuthService);
    }

    it('answers a wrong admin password with a join-error instead of throwing', async () => {
        const gateway = gatewayWithAdminAuth({ code: 'ABC', teams: [] } as never, true);
        const client = { ...makeClient(), disconnect: vi.fn() } as unknown as Socket;

        await gateway.handleJoinTournament({ tournamentCode: 'ABC', password: 'bad' }, client);

        expect(client.emit).toHaveBeenCalledWith('join-error', expect.anything());
        expect(client.join).not.toHaveBeenCalled();
    });

    it('refuses a join without tournament code', async () => {
        const gateway = gatewayWithAdminAuth({ code: 'ANY', teams: [] } as never, false);
        const client = makeClient();

        await gateway.handleJoinTournament({} as never, client);

        expect(client.emit).toHaveBeenCalledWith('join-error', expect.anything());
        expect(client.join).not.toHaveBeenCalled();
    });

    it('disconnects a socket that keeps guessing team codes', async () => {
        const gateway = gatewayWithAdminAuth({ code: 'ABC', teams: [] } as never, false);
        const client = { ...makeClient(), disconnect: vi.fn() } as unknown as Socket;

        for (let i = 0; i < MAX_FAILED_JOINS_PER_SOCKET; i++) {
            await gateway.handleJoinTournament({ tournamentCode: 'ABC', teamCode: `${i}` }, client);
        }

        expect(client.disconnect).toHaveBeenCalledTimes(1);
    });
});
