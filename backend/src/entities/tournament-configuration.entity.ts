import { CompetitionMode, ScoreCalculation, TeamDisplay } from 'src/enum/tounament.enum';
import { Column } from 'typeorm';
import { TournamentCompetitionConfiguration } from './tournament-competition-configuration.entity';

export class TournamentConfiguration {
    /** How a team is shown on every tournament screen. */
    @Column({ type: 'varchar', length: 20, default: TeamDisplay.NUMBER_PLAYERS })
    teamDisplay!: TeamDisplay;

    @Column()
    maxTeamCapacity!: number;

    @Column({ type: 'enum', enum: ScoreCalculation })
    scoreCalculation!: ScoreCalculation;

    @Column()
    pointsPerGame!: number;

    @Column({ default: true })
    rematch!: boolean;

    @Column({ default: true })
    matchAgainstFullSameClub!: boolean;

    @Column({ default: true })
    matchAgainstPartialSameClub!: boolean;

    @Column({ type: 'enum', enum: CompetitionMode })
    competitionMode!: CompetitionMode;

    @Column({ type: 'jsonb', nullable: false })
    competitionConfiguration!: TournamentCompetitionConfiguration;
}
