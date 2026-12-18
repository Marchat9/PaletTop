import { createParamDecorator, ExecutionContext, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
    ConnectedSocket,
    OnGatewayConnection,
    OnGatewayDisconnect,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Tournament } from 'src/entities/tournament.entity';
import { Repository } from 'typeorm';
import { TournamentAuthService } from '../tournaments/services/tournament-auth.service';
import { corsOrigin } from 'src/utils/cors-origin.util';
import { getSocketIp } from 'src/utils/client-ip.util';
import { TeamRefDto } from '../tournaments/responses/team-ref.dto';
import { TeamRostersDto } from '../tournaments/responses/team-roster.dto';
import { SessionCancelledDto } from '../tournaments/responses/session-cancelled.dto';

interface JoinTournamentPayload {
    tournamentCode: string;
    teamCode?: string;
    password?: string;
}

// What a socket is connected to, read from its handshake: a tournament or a training session.
interface ConnectionTarget {
    key: string;
    label: string;
}

export function resolveConnectionTarget(auth: Record<string, unknown>): ConnectionTarget {
    if (typeof auth.tournamentCode === 'string' && auth.tournamentCode) {
        return {
            key: `tournament:${auth.tournamentCode}`,
            label: `tournament '${auth.tournamentCode}'`,
        };
    }
    if (typeof auth.sessionCode === 'string' && auth.sessionCode) {
        return {
            key: `training-session:${auth.sessionCode}`,
            label: `training session '${auth.sessionCode}'`,
        };
    }
    return { key: 'unknown', label: 'no tournament or training session' };
}

// Wrong team codes or passwords tolerated on one socket before it is disconnected: the join answer
// tells a valid code from a wrong one, so unlimited attempts would let a client guess team codes.
export const MAX_FAILED_JOINS_PER_SOCKET = 5;

export const WsAuth = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
    const client: Socket = ctx.switchToWs().getClient();
    return client.handshake.auth;
});

@WebSocketGateway({ cors: { origin: corsOrigin() } })
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer()
    server!: Server;

    private readonly logger = new Logger(RealtimeGateway.name);

    // Every socket goes through these hooks, tournament or training: both gateways share the
    // default namespace. The count is kept per tournament and per training session.
    private readonly clientIdsByTarget: Map<string, string[]> = new Map();

    private readonly failedJoinsBySocket: Map<string, number> = new Map();

    constructor(
        @InjectRepository(Tournament)
        private readonly tournamentRepo: Repository<Tournament>,
        private readonly tournamentAuthService: TournamentAuthService,
    ) {}

    handleConnection(client: Socket) {
        const target = resolveConnectionTarget(client.handshake.auth);
        const clientIds: string[] = [
            ...new Set([...(this.clientIdsByTarget.get(target.key) ?? []), client.id]),
        ];
        this.clientIdsByTarget.set(target.key, clientIds);

        this.logger.log({
            event: 'ws.connect',
            socketId: client.id,
            target: target.key,
            ip: getSocketIp(client),
            connections: clientIds.length,
        });
    }

    handleDisconnect(client: Socket) {
        this.failedJoinsBySocket.delete(client.id);
        const target = resolveConnectionTarget(client.handshake.auth);
        const remainingIds: string[] = (this.clientIdsByTarget.get(target.key) ?? []).filter(
            (id) => id !== client.id,
        );

        // An empty entry is dropped: otherwise every tournament and session ever played would stay
        // in memory until the next restart.
        if (remainingIds.length > 0) {
            this.clientIdsByTarget.set(target.key, remainingIds);
        } else {
            this.clientIdsByTarget.delete(target.key);
        }

        this.logger.log({
            event: 'ws.disconnect',
            socketId: client.id,
            target: target.key,
            ip: getSocketIp(client),
            connections: remainingIds.length,
        });
    }

    @SubscribeMessage('join-tournament')
    async handleJoinTournament(
        @WsAuth() auth: JoinTournamentPayload,
        @ConnectedSocket() client: Socket,
    ): Promise<void> {
        const tournamentCode: string | undefined = auth?.tournamentCode;
        const password: string | undefined = auth?.password;
        const teamCode: string | undefined = auth?.teamCode;

        // Without a code, findOne({ code: undefined }) has no condition and returns any
        // tournament. A training socket never sends this event: it joins with its session code.
        if (typeof tournamentCode !== 'string' || !tournamentCode) {
            client.emit('join-error', { message: 'tournamentCode requis.' });
            return;
        }

        // Only the id: `Tournament.teams` is eager, and loading every team on each join made the
        // reconnection of a whole tournament slow.
        const tournament = await this.tournamentRepo.findOne({
            where: { code: tournamentCode },
            select: { id: true },
            loadEagerRelations: false,
        });
        if (!tournament) {
            this.rejectJoin(client, tournamentCode, 'Tournoi introuvable.');
            return;
        }

        if (teamCode) {
            // The matching team only, joined by the filter below: its number is what the join log
            // carries (never its code).
            const withTeam = await this.tournamentRepo.findOne({
                where: { id: tournament.id, teams: { code: teamCode } },
                relations: { teams: true },
                select: { id: true, teams: { number: true } },
                loadEagerRelations: false,
            });
            const team = withTeam?.teams[0];
            if (!team) {
                this.rejectJoin(client, tournamentCode, 'Équipe introuvable.');
                return;
            }
            void client.join(`tournament:${tournamentCode}`);
            void client.join(`tournament:${tournamentCode}:team:${teamCode}`);
            this.logJoin(client, 'joueur', tournamentCode, team.number);
            return;
        }

        if (password) {
            // findWithAdminAuth throws on a wrong password: uncaught, the client only got Nest's
            // generic "Internal server error" exception instead of a join-error.
            try {
                await this.tournamentAuthService.findWithAdminAuth(
                    { code: tournamentCode },
                    password,
                );
            } catch {
                this.rejectJoin(
                    client,
                    tournamentCode,
                    'Tournoi inexistant ou mot de passe incorrect.',
                );
                return;
            }
            void client.join(`tournament:${tournamentCode}`);
            void client.join(`tournament:${tournamentCode}:admin`);
            this.logJoin(client, 'admin', tournamentCode);
            return;
        }

        // Spectator: neither a team code nor a password — read-only access to
        // the tournament's public broadcasts (session/tournament/ranking on the
        // general room, match updates on the dedicated spectator room).
        void client.join(`tournament:${tournamentCode}`);
        void client.join(`tournament:${tournamentCode}:spectator`);
        this.logJoin(client, 'spectateur', tournamentCode);
    }

    private logJoin(client: Socket, role: string, tournamentCode: string, team?: number): void {
        this.logger.log({
            event: 'ws.join',
            socketId: client.id,
            role,
            room: `tournament:${tournamentCode}`,
            team,
            ip: getSocketIp(client),
        });
    }

    /** Answers a failed join, and disconnects the socket once it has failed too many times. */
    private rejectJoin(client: Socket, tournamentCode: string, message: string): void {
        const failures = (this.failedJoinsBySocket.get(client.id) ?? 0) + 1;
        this.failedJoinsBySocket.set(client.id, failures);
        client.emit('join-error', { message });
        const failure = {
            event: 'ws.join_failed',
            socketId: client.id,
            target: `tournament:${tournamentCode}`,
            ip: getSocketIp(client),
            reason: message,
            failures,
        };
        this.logger.warn(failure);

        if (failures >= MAX_FAILED_JOINS_PER_SOCKET) {
            this.logger.warn({ ...failure, disconnected: true });
            client.disconnect(true);
        }
    }

    emitMatchUpdated(
        code: string,
        teamACode: string,
        teamBCode: string | null,
        payload: unknown,
    ): void {
        this.server.to(`tournament:${code}:team:${teamACode}`).emit('match:updated', payload);
        if (teamBCode) {
            this.server.to(`tournament:${code}:team:${teamBCode}`).emit('match:updated', payload);
        }
        this.server.to(`tournament:${code}:admin`).emit('match:updated', payload);
        this.server.to(`tournament:${code}:spectator`).emit('match:updated', payload);
    }

    emitSessionUpdated(code: string, session: unknown): void {
        this.server.to(`tournament:${code}`).emit('session:updated', { session });
    }

    emitSessionCancelled(code: string, cancelled: SessionCancelledDto): void {
        this.server.to(`tournament:${code}`).emit('session:cancelled', cancelled);
    }

    emitTournamentUpdated(code: string, tournament: unknown): void {
        this.server.to(`tournament:${code}`).emit('tournament:updated', { tournament });
    }

    emitHistoryUpdated(code: string, teamCode: string, history: unknown[]): void {
        this.server.to(`tournament:${code}:team:${teamCode}`).emit('history:updated', history);
    }

    /** Registered teams changed: numbers and names only (never their codes), for the waiting screen. */
    emitTeamsUpdated(code: string, teams: TeamRefDto[]): void {
        this.server.to(`tournament:${code}`).emit('teams:updated', { teams });
    }

    /** How teams are shown and their player names, none when the mode hides them. Sent only on change. */
    emitRostersUpdated(code: string, rosters: TeamRostersDto): void {
        this.server.to(`tournament:${code}`).emit('rosters:updated', rosters);
    }

    emitRankingUpdated(code: string, ranking: unknown[]): void {
        this.server.to(`tournament:${code}`).emit('ranking:updated', ranking);
    }
}
