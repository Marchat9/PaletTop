import { Player } from './player.entity';
import { Tournament } from './tournament.entity';
import { TournamentPool } from './tournament-pool.entity';
import {
    BeforeInsert,
    BeforeUpdate,
    Column,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    OneToMany,
    PrimaryGeneratedColumn,
} from 'typeorm';

/** Unique index on the team name within its tournament, on `lower(trim(name))`. */
export const TEAM_NAME_UNIQUE_INDEX = 'UQ_team_tournament_name';
/** Unique index on the team number within its tournament. */
export const TEAM_NUMBER_UNIQUE_INDEX = 'UQ_team_tournament_number';

@Entity('team')
// Created by a migration: TypeORM cannot describe an index on an expression, and must not drop it.
@Index(TEAM_NAME_UNIQUE_INDEX, { synchronize: false })
@Index(TEAM_NUMBER_UNIQUE_INDEX, ['tournament', 'number'], { unique: true })
export class Team {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    /** Chosen by the admin; absent when the team goes by its number or its players. */
    @Column({ type: 'varchar', length: 120, nullable: true })
    name!: string | null;

    /** Position of the team in its tournament: given by the server, never changed or reused. */
    @Column({ type: 'int' })
    number!: number;

    @Column()
    code!: string;

    @Column({ nullable: true })
    club?: string;

    @OneToMany(() => Player, (player: Player) => player.team, {
        cascade: true,
        orphanedRowAction: 'delete',
    })
    players!: Player[];

    @ManyToOne(() => Tournament, (tournament: Tournament) => tournament.teams, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'tournament_id' })
    tournament!: Tournament;

    @ManyToOne(() => TournamentPool, (pool) => pool.teams, {
        nullable: true,
        onDelete: 'SET NULL',
    })
    @JoinColumn({ name: 'pool_id' })
    pool!: TournamentPool | null;

    @BeforeInsert()
    @BeforeUpdate()
    private validatePlayers(): void {
        if (!this.players || this.players.length < 1) {
            throw new Error('Une équipe doit contenir au moins 1 joueur.');
        }

        for (const player of this.players) {
            player.team = this;

            if (this.tournament && !player.tournament) {
                player.tournament = this.tournament;
            }

            const teamTournamentId = this.tournament?.id;
            const playerTournamentId = player.tournament?.id;

            if (teamTournamentId && playerTournamentId && teamTournamentId !== playerTournamentId) {
                throw new Error('Un joueur et son équipe doivent appartenir au même tournoi.');
            }
        }
    }
}
