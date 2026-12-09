import { Nullable } from './nullable.model';

export interface GlobalRankingEntry {
  rank: number;
  teamId: string;
  teamNumber: number;
  teamName: string | null;
  wins: number;
  pointsFor: number;
  pointsAgainst: number;
  goalAverage: number;
  matchesPlayed: number;
  tournamentPoints: number;
  /** Matches lost: never a bye, never a draw. */
  losses: number;
  /**
   * French label of the section of the final standings of a structured tournament; absent or null:
   * one ranking, or a team that never reached a bracket.
   */
  sectionLabel?: Nullable<string>;
  /**
   * True when the rank comes from the frozen last round of an up-down tournament (plate order)
   * rather than from the stats.
   */
  rankedByLastRound?: boolean;
}
