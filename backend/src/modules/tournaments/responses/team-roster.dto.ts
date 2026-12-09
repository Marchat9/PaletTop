import { Tournament } from 'src/entities/tournament.entity';
import { TeamDisplay } from 'src/enum/tounament.enum';

/** The player names of a team: no code, no club, no player id. */
export interface TeamRosterDto {
    teamId: string;
    players: string[];
}

/** Public to anyone with the tournament code, unless the tournament hides its players. */
export function toTeamRosters(tournament: Tournament): TeamRosterDto[] {
    if (tournament.configuration.teamDisplay === TeamDisplay.NAME) return [];
    return (tournament.teams ?? []).map((team) => ({
        teamId: team.id,
        players: (team.players ?? []).map((player) => player.name),
    }));
}
