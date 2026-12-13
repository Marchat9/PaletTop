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
