import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Team } from 'src/entities/team.entity';
import { Tournament } from 'src/entities/tournament.entity';

/** The teams of a tournament while no one else can add any. */
export interface LockedTournamentTeams {
    teams: Team[];
    save(teams: Team[]): Promise<Team[]>;
}

@Injectable()
export class TeamRepository {
    constructor(
        @InjectRepository(Team)
        private readonly repo: Repository<Team>,
    ) {}

    save(teams: Team[]): Promise<Team[]> {
        return this.repo.save(teams);
    }

    /**
     * Runs `work` in a transaction holding the tournament row: concurrent calls for the same
     * tournament wait for each other, so each one reads the teams the previous one saved.
     */
    runWithTournamentLocked<T>(
        tournamentId: string,
        work: (locked: LockedTournamentTeams) => Promise<T>,
    ): Promise<T> {
        return this.repo.manager.transaction(async (manager) => {
            await manager.findOne(Tournament, {
                where: { id: tournamentId },
                select: { id: true },
                // Tournament.teams is eager, and Postgres cannot lock the side of an outer join.
                loadEagerRelations: false,
                lock: { mode: 'pessimistic_write' },
            });
            const teams = await manager.find(Team, {
                where: { tournament: { id: tournamentId } },
            });
            return work({ teams, save: (added) => manager.save(Team, added) });
        });
    }

    create(data: Partial<Team>): Team {
        return this.repo.create(data);
    }

    findNamesByTournament(tournamentId: string): Promise<Team[]> {
        return this.repo.find({
            where: { tournament: { id: tournamentId } },
            select: { id: true, name: true, number: true },
        });
    }

    findById(id: string): Promise<Team | null> {
        return this.repo.findOne({
            where: { id },
            relations: { players: { club: true }, tournament: true },
        });
    }

    async remove(team: Team): Promise<void> {
        await this.repo.remove(team);
    }
}
