import { MatchStatus } from 'src/enum/status.enum';
import { TrainingSessionStatus } from 'src/enum/training.enum';

/** A participant as the cross-session statistics read it. */
export interface HistoryParticipant {
    id: string;
    name: string;
    /** The roster member behind the participant; null for a guest. */
    member: { id: string; name: string } | null;
}

export interface HistoryTeam {
    members: { participant: HistoryParticipant }[];
}

/** The session of a history match: what the statistics and the level read of it. */
export interface HistorySession {
    id: string;
    code: string;
    date: Date;
    status: TrainingSessionStatus;
    pointsPerGame: number;
}

/**
 * A validated match with only the fields the statistics read, so that a whole club history can be
 * loaded as flat rows instead of nested entities. A `TrainingMatch` fits it too.
 */
export interface HistoryMatch {
    id: string;
    status: MatchStatus;
    isBye: boolean;
    scoreA: number;
    scoreB: number;
    createdAt: Date;
    session: HistorySession;
    teamA: HistoryTeam;
    teamB: HistoryTeam | null;
}
