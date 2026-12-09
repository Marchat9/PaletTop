import { TeamDisplayMode } from './team-display.model';

/** The player names of a team, as served by the backend. */
export interface TeamRosterDto {
  teamId: string;
  players: string[];
}

/** What the public screens need to name the teams: the display mode and, when it shows them, the players. */
export interface TeamRostersDto {
  teamDisplay: TeamDisplayMode;
  rosters: TeamRosterDto[];
}

/** Player names by team id; empty when the display mode shows no player. */
export type TeamRosters = ReadonlyMap<string, string[]>;
