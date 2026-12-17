import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MatchesSession } from 'src/entities/matches-session.entity';
import { TournamentMatch } from 'src/entities/tounament-match.entity';
import { MatchesSessionStatus } from 'src/enum/status.enum';

@Injectable()
export class SessionRepository {
    constructor(
        @InjectRepository(MatchesSession)
        private readonly repo: Repository<MatchesSession>,
    ) {}

    findLatestByTournament(tournamentId: string): Promise<MatchesSession | null> {
        return this.repo.findOne({
            where: { tournament: { id: tournamentId } },
            relations: { matches: { teamA: true, teamB: true, pool: true } },
            order: { sessionNumber: 'DESC' },
        });
    }

    findAllByTournament(tournamentId: string): Promise<MatchesSession[]> {
        return this.repo.find({
            where: { tournament: { id: tournamentId } },
            relations: { matches: { teamA: true, teamB: true, pool: true } },
            order: { sessionNumber: 'ASC' },
        });
    }

    findOpenByTournament(tournamentId: string): Promise<MatchesSession | null> {
        return this.repo.findOne({
            where: { tournament: { id: tournamentId }, status: MatchesSessionStatus.OPEN },
            relations: { matches: { teamA: true, teamB: true, pool: true } },
        });
    }

    findAllClosedByTournament(tournamentId: string): Promise<MatchesSession[]> {
        return this.repo.find({
            where: { tournament: { id: tournamentId }, status: MatchesSessionStatus.CLOSED },
            relations: { matches: { teamA: true, teamB: true } },
            order: { sessionNumber: 'ASC' },
        });
    }

    findByIdWithMatches(sessionId: string): Promise<MatchesSession | null> {
        return this.repo.findOne({
            where: { id: sessionId },
            relations: { matches: { teamA: true, teamB: true, pool: true } },
        });
    }

    async updateStatus(
        session: MatchesSession,
        status: MatchesSessionStatus,
    ): Promise<MatchesSession> {
        const newData: Partial<MatchesSession> = { status };
        if (status === MatchesSessionStatus.CLOSED) newData.closedAt = new Date();
        await this.repo.update(session.id, newData);
        return {
            ...session,
            ...newData,
        };
    }

    /** Back to OPEN, as if it had never been closed. */
    async reopen(session: MatchesSession): Promise<MatchesSession> {
        const newData: Partial<MatchesSession> = {
            status: MatchesSessionStatus.OPEN,
            closedAt: null,
        };
        await this.repo.update(session.id, newData);
        return { ...session, ...newData };
    }

    /** The matches have a plain foreign key to their session: they go first. */
    async deleteWithMatches(sessionId: string): Promise<void> {
        await this.repo.manager
            .createQueryBuilder()
            .delete()
            .from(TournamentMatch)
            .where('session_id = :sessionId', { sessionId })
            .execute();
        await this.repo.delete(sessionId);
    }

    save(session: Partial<MatchesSession>): Promise<MatchesSession> {
        return this.repo.save(session as MatchesSession);
    }

    create(data: Partial<MatchesSession>): MatchesSession {
        return this.repo.create(data);
    }
}
