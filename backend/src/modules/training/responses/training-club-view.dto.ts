import { TrainingSessionStatus } from 'src/enum/training.enum';

/** One session of the club as seen by a member: only what concerns that member. */
export interface TrainingClubViewSessionDto {
    code: string;
    name: string | null;
    date: string;
    status: TrainingSessionStatus;
    participated: boolean;
    /** Set only when the member is registered in the session. */
    participantCode: string | null;
    /** Validated, non-bye matches of the member in the session; null when not participated. */
    result: { played: number; wins: number; losses: number } | null;
}

export interface TrainingClubViewDto {
    clubName: string;
    memberId: string;
    memberName: string;
    /** Open sessions first, then the others, most recent first; cancelled ones left out. */
    sessions: TrainingClubViewSessionDto[];
}
