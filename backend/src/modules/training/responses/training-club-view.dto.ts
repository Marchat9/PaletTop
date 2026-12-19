import { TrainingSessionStatus } from 'src/enum/training.enum';

/** The member's result in a session they played: matches won and lost, and their place. */
export interface TrainingClubViewResultDto {
    /** Validated, non-bye matches of the member in the session. */
    played: number;
    wins: number;
    losses: number;
    /** Rank in the session leaderboard (ties share it). */
    rank: number;
    /** Number of players ranked in the session. */
    of: number;
}

/** One session of the club as seen by a member: only what concerns that member. */
export interface TrainingClubViewSessionDto {
    code: string;
    name: string | null;
    date: string;
    status: TrainingSessionStatus;
    /** Distinct people who took part in the session. */
    participantsCount: number;
    participated: boolean;
    /** Set only when the member is registered in the session. */
    participantCode: string | null;
    /** Set only when the member played a validated match in the session. */
    result: TrainingClubViewResultDto | null;
}

export interface TrainingClubViewDto {
    clubName: string;
    memberId: string;
    memberName: string;
    /**
     * First page: every open session, then the first past sessions. Later pages: only the next
     * past sessions. Past sessions are most recent first; cancelled ones are left out.
     */
    sessions: TrainingClubViewSessionDto[];
    /** Number of past (not open, not cancelled) sessions of the club, whatever the page. */
    pastTotal: number;
    /** The session asked for with `sessionCode`, even when it is not on the page; else null. */
    focusSession: TrainingClubViewSessionDto | null;
}
