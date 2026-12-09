/** How a team is shown on every tournament screen. */
export type TeamDisplayMode = 'name' | 'name_players' | 'number_players' | 'players';

/** The mode a tournament has when its configuration does not say. */
export const DEFAULT_TEAM_DISPLAY: TeamDisplayMode = 'number_players';

/** The team name (or « Équipe N ») is part of the label. */
export function showsTeamName(mode: TeamDisplayMode): boolean {
  return mode === 'name' || mode === 'name_players';
}

/** The number of the team is shown, in a badge. */
export function showsTeamNumber(mode: TeamDisplayMode): boolean {
  return mode === 'number_players';
}

/** The players are part of the label. */
export function showsTeamPlayers(mode: TeamDisplayMode): boolean {
  return mode !== 'name';
}
