/** The player names of a team, as served by the backend. */
export interface TeamRosterDto {
  teamId: string;
  players: string[];
}

/** Player names by team id; empty when the tournament hides its players. */
export type TeamRosters = ReadonlyMap<string, string[]>;
