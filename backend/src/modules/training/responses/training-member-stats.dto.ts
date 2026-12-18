import { TrainingBadgeDto } from './training-badge.dto';
import { TrainingSeasonDto } from './training-season.dto';

/** The member's place in one session of the period. */
export interface TrainingFormPointDto {
    sessionCode: string;
    /** Paris calendar day (`YYYY-MM-DD`). */
    date: string;
    /** Rank in the session leaderboard (ties share it), null when the member was absent. */
    rank: number | null;
    /** Number of players ranked in the session. */
    of: number;
    wins: number;
    losses: number;
}

/** A partner or an opponent the member met often enough. */
export interface TrainingDuoDto {
    memberId: string;
    name: string;
    /** Matches played together (partner) or against each other (opponent). */
    played: number;
    /** The member's wins among those matches. */
    wins: number;
}

/** The member's result in one session they played. */
export interface TrainingSessionLineDto {
    sessionCode: string;
    /** Paris calendar day (`YYYY-MM-DD`). */
    date: string;
    played: number;
    wins: number;
    losses: number;
    /** Points scored minus points conceded. */
    goalAverage: number;
    points: number;
    rank: number;
    /** Number of players ranked in the session. */
    of: number;
}

/** Runs of consecutive wins of a member. */
export interface WinStreaks {
    /** Longest run of consecutive wins. */
    bestStreak: number;
    /** Consecutive wins up to the last match of the period. */
    currentStreak: number;
}

/** Figures of a member over a period (a season, or every session). Byes are ignored. */
export interface MemberPeriodStats extends WinStreaks {
    /** Sessions of the period in which the member is ranked. */
    sessionsPlayed: number;
    /** Sessions of the period with at least one validated match. */
    sessionsTotal: number;
    played: number;
    wins: number;
    losses: number;
    points: number;
    pointsAgainst: number;
    /** Points scored minus points conceded. */
    goalAverage: number;
    /** Every session of the period, oldest first. */
    form: TrainingFormPointDto[];
    /** Partners of at least 3 matches, best win rate first. */
    partners: TrainingDuoDto[];
    /** Opponents of at least 3 matches, toughest (lowest win rate for the member) first. */
    opponents: TrainingDuoDto[];
    /** Sessions the member played, most recent first. */
    history: TrainingSessionLineDto[];
}

/** A player of the club ranking, as the target of another one. */
export interface TrainingClubTargetDto {
    /** Rank of that player in the club ranking. */
    rank: number;
    wins: number;
    goalAverage: number;
}

export interface TrainingMemberStatsDto extends MemberPeriodStats {
    memberId: string;
    name: string;
    /** The period: a season, or null for every session. */
    season: TrainingSeasonDto | null;
    /** Seasons to pick from, most recent first. */
    seasons: TrainingSeasonDto[];
    /** Rank in the club ranking of the period, null when the member is not in it. */
    clubRank: number | null;
    clubSize: number;
    /**
     * The player to catch up with in the club ranking of the period: the nearest ranked above the
     * member, or below when the member is first. Null when there is none.
     */
    clubTarget: TrainingClubTargetDto | null;
    /** Computed over the whole history, whatever the period. */
    badges: TrainingBadgeDto[];
}
