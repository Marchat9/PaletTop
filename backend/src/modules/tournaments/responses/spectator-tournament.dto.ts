import { Team } from 'src/entities/team.entity';
import { Tournament } from 'src/entities/tournament.entity';
import { TournamentStatus } from 'src/enum/status.enum';
import { ScoreCalculation } from 'src/enum/tounament.enum';
import { TeamRefDto, toTeamRefDto } from './team-ref.dto';

export interface SpectatorTournamentDto {
    id: string;
    code: string;
    name: string;
    status: TournamentStatus;
    phaseName: string;
    scoreCalculation: ScoreCalculation;
    /** Registered teams, shown while the tournament has not started yet. */
    teams: TeamRefDto[];
}

/** The teams by number. */
export function sortTeams(teams: Pick<Team, 'id' | 'number' | 'name'>[]): TeamRefDto[] {
    return teams.map(toTeamRefDto).sort((a, b) => a.number - b.number);
}

export function toSpectatorTournamentDto(
    tournament: Tournament,
    phaseName: string,
): SpectatorTournamentDto {
    return {
        id: tournament.id,
        code: tournament.code,
        name: tournament.name,
        status: tournament.status,
        phaseName,
        scoreCalculation: tournament.configuration.scoreCalculation,
        teams: sortTeams(tournament.teams ?? []),
    };
}
