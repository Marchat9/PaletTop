import { Tournament } from 'src/entities/tournament.entity';
import { TeamDisplay } from 'src/enum/tounament.enum';

/** The player names of a team: no code, no club, no player id. */
export interface TeamRosterDto {
    teamId: string;
    players: string[];
}

/** How the teams are shown and, when that shows them, their players. */
export interface TeamRostersDto {
    teamDisplay: TeamDisplay;
    rosters: TeamRosterDto[];
}

/** Public to anyone with the tournament code; no roster in a mode that shows no player. */
export function toTeamRosters(tournament: Tournament): TeamRostersDto {
    const teamDisplay = tournament.configuration.teamDisplay;
    if (teamDisplay === TeamDisplay.NAME) return { teamDisplay, rosters: [] };
    return {
        teamDisplay,
        rosters: (tournament.teams ?? []).map((team) => ({
            teamId: team.id,
            players: (team.players ?? []).map((player) => player.name),
        })),
    };
}
