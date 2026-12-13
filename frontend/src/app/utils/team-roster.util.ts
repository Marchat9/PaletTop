import { Nullable } from '../models/nullable.model';
import {
  DEFAULT_TEAM_DISPLAY,
  TeamDisplayMode,
  showsTeamPlayers,
} from '../models/team-display.model';
import { TeamRosterDto, TeamRosters } from '../models/team-roster.model';
import { TournamentDto } from '../store/tournament/tournament.models';

export function toTeamRosters(list: TeamRosterDto[]): TeamRosters {
  return new Map(list.map((roster) => [roster.teamId, roster.players]));
}

/** The display mode of a tournament the admin holds, the default one when it does not say. */
export function teamDisplayOfTournament(tournament: Nullable<TournamentDto>): TeamDisplayMode {
  return tournament?.configuration.teamDisplay ?? DEFAULT_TEAM_DISPLAY;
}

/** For the admin screens and the exports, which already hold every team and its players. */
export function rostersOfTournament(tournament: Nullable<TournamentDto>): TeamRosters {
  if (!tournament || !showsTeamPlayers(teamDisplayOfTournament(tournament))) {
    return new Map();
  }
  return toTeamRosters(
    (tournament.teams ?? []).map((team) => ({
      teamId: team.id,
      players: (team.players ?? []).map((player) => player.name),
    })),
  );
}
