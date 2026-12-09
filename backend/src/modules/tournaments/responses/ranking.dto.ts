/**
 * Group key of the bracket a team ended in (structured tournaments), `eliminated_qualifying` for a
 * team stopped after the qualifiers, or `pools` when knocked out before any bracket.
 */
export type RankingSection = string;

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
     * French label of the section of the final standings of a structured tournament, once its
     * tables have started (the 3rd-place match belongs to the principal table). Null or absent: a
     * single ranking. The section key itself is not sent: nothing reads it.
     */
    sectionLabel?: string | null;
    /**
     * True when the rank comes from the frozen last round of an up-down tournament (plate order)
     * rather than from the stats. Absent otherwise.
     */
    rankedByLastRound?: boolean;
}
