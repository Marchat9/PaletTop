import {
  TeamDisplayMode,
  showsTeamName,
  showsTeamNumber,
  showsTeamPlayers,
} from '../models/team-display.model';
import { TeamRosters } from '../models/team-roster.model';

/** What a screen needs to name a team. */
export interface TeamIdentity {
  /** Position of the team in its tournament. */
  number: number;
  /** Absent when the admin gave none. */
  name: string | null;
}

/** The name of a team, or « Équipe N » when it has none. */
export function teamDisplayName(team: TeamIdentity): string {
  return team.name?.trim() || `Équipe ${team.number}`;
}

/** What a screen shows of a team besides its name text, once the display mode is applied. */
export interface TeamLabelParts {
  /** The number, for its badge; absent when the mode shows none. */
  number?: number;
  /** Players under, or instead of, the name; absent when there are none to show. */
  players?: string[];
  /** The mode shows the players in place of the name: a team without player keeps its name. */
  hideName: boolean;
}

export function teamLabelParts(
  team: { id: string; number: number },
  mode: TeamDisplayMode,
  rosters: TeamRosters,
): TeamLabelParts {
  const players = showsTeamPlayers(mode) ? rosters.get(team.id) : undefined;
  return {
    number: showsTeamNumber(mode) ? team.number : undefined,
    players,
    hideName: !showsTeamName(mode) && !!players?.length,
  };
}
