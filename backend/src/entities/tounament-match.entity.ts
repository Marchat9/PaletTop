import { Team } from './team.entity';
import { Tournament } from './tournament.entity';
import { TournamentPool } from './tournament-pool.entity';
import { MatchesSession } from './matches-session.entity';
import { MatchStatus } from 'src/enum/status.enum';
import {
    BeforeInsert,
    BeforeUpdate,
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';

@Entity('tournament_match')
export class TournamentMatch {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'enum', enum: MatchStatus, default: MatchStatus.PENDING })
    status!: MatchStatus;

    @ManyToOne(() => Team, (team: Team) => team.id, { eager: true, nullable: false })
    teamA!: Team;

    @ManyToOne(() => Team, (team: Team) => team.id, { eager: true, nullable: true })
    teamB!: Team | null;

    @ManyToOne(() => Tournament, (tournament: Tournament) => tournament.matches, {
        onDelete: 'CASCADE',
    })
    tournament!: Tournament;

    @ManyToOne(() => TournamentPool, { nullable: true, eager: false })
    @JoinColumn({ name: 'pool_id' })
    pool!: TournamentPool | null;

    @ManyToOne(() => MatchesSession, (session) => session.matches, {
        nullable: true,
        eager: false,
    })
    @JoinColumn({ name: 'session_id' })
    session!: MatchesSession | null;

    @Column({ type: 'int', nullable: true })
    sessionNumber!: number | null;

    @Column({ type: 'int', nullable: true })
    plateNumber!: number | null;

    /**
     * Position of the match in its elimination round, 0-based, inside its bracket: match `k` of a
     * round takes the winners of positions `2k` and `2k + 1` of the previous one. Null outside the
     * elimination brackets.
     */
    @Column({ type: 'int', nullable: true })
    bracketPosition!: number | null;

    /**
     * Points a team must reach to win this match, set when it differs from the tournament's
     * `pointsPerGame` (the bracket finals of a structured tournament). Null: `pointsPerGame`.
     */
    @Column({ type: 'int', nullable: true })
    targetScore!: number | null;

    @Column({ default: false })
    isBye!: boolean;

    /**
     * A bye worth one win, stored 0-0 so that it adds nothing to the goal average or the sum of
     * scores. False for the up-down ranking-round bye (worth nothing) and for legacy byes, stored
     * `pointsPerGame`-0 before this flag existed.
     */
    @Column({ default: false })
    byeWin!: boolean;

    @Column({ default: 0 })
    scoreA!: number;

    @Column({ default: 0 })
    scoreB!: number;

    @Column({ type: 'timestamptz', nullable: true })
    startedAt!: Date | null;

    @Column({ type: 'timestamptz', nullable: true })
    finishedAt!: Date | null;

    @Column({ type: 'int', nullable: true })
    duration!: number | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt!: Date;

    @BeforeInsert()
    @BeforeUpdate()
    private validateMatch(): void {
        if (!this.teamA || !this.tournament) {
            throw new Error('Un match doit avoir une équipe A et appartenir à un tournoi.');
        }

        if (!this.isBye && (!this.teamB || this.teamA.id === this.teamB.id)) {
            throw new Error('Un match non-bye doit avoir deux équipes distinctes.');
        }

        if (this.teamA.tournament.id !== this.tournament.id) {
            throw new Error(
                "Les équipes d'un match doivent appartenir au même tournoi que le match.",
            );
        }

        if (this.teamB && this.teamB.tournament.id !== this.tournament.id) {
            throw new Error(
                "Les équipes d'un match doivent appartenir au même tournoi que le match.",
            );
        }
    }
}
