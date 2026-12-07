import { Nullable } from '../models/nullable.model';
import { TeamRosterDto, TeamRosters } from '../models/team-roster.model';
import { TournamentDto } from '../store/tournament/tournament.models';

export function toTeamRosters(list: TeamRosterDto[]): TeamRosters {
  return new Map(list.map((roster) => [roster.teamId, roster.players]));
}

/** For the admin screens and the exports, which already hold every team and its players. */
export function rostersOfTournament(tournament: Nullable<TournamentDto>): TeamRosters {
  if (!tournament || tournament.configuration.showPlayers === false) {
    return new Map();
  }
  return toTeamRosters(
    (tournament.teams ?? []).map((team) => ({
      teamId: team.id,
      players: (team.players ?? []).map((player) => player.name),
    })),
  );
}
