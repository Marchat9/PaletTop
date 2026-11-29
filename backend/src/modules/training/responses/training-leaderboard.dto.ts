// Leaderboard by PARTICIPANT only (never by team, not even a fixed one). Full credit (no split) to
// every member of a winning team. Ranked by wins, then goal-average, then points scored. A bye
// counts towards wins and points only, never as a loss nor in the goal-average.
/**
 * Club leaderboard: the plain sum, over every session of the club, of the results of each roster
 * member. Guests, who exist only within a session, are left out.
 */
export interface TrainingClubLeaderboardEntryDto {
    memberId: string;
    name: string;
    wins: number;
    losses: number;
    points: number;
    pointsAgainst: number;
    /** Points scored minus points conceded. */
    goalAverage: number;
    /** Number of the club's sessions in which the member played at least one validated match. */
    sessionsPlayed: number;
}

export interface TrainingLeaderboardEntryDto {
    participantId: string;
    name: string;
    wins: number;
    losses: number;
    points: number;
    pointsAgainst: number;
    /** Points scored minus points conceded. */
    goalAverage: number;
}
