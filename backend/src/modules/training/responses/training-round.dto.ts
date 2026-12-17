import { TrainingRound } from 'src/entities/training-round.entity';
import { TrainingMatch } from 'src/entities/training-match.entity';
import { TrainingRoundStatus } from 'src/enum/training.enum';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingTeamDto, toTrainingTeamDto } from './training-session.dto';

export interface TrainingMatchDto {
    id: string;
    status: MatchStatus;
    teamA: TrainingTeamDto;
    teamB: TrainingTeamDto | null;
    isBye: boolean;
    /** Plate the match is played on; null for a bye or a round drawn before plates existed. */
    plateNumber: number | null;
    scoreA: number;
    scoreB: number;
    startedAt?: string;
    finishedAt?: string;
}

export interface TrainingRoundDto {
    id: string;
    roundNumber: number;
    status: TrainingRoundStatus;
    matches: TrainingMatchDto[];
}

/** What the clients need to drop a cancelled round and go back to the one before it. */
export interface TrainingRoundCancelledDto {
    roundNumber: number;
    /** Matches of the cancelled round, to remove from the players' histories. */
    cancelledMatchIds: string[];
    /** The round that is current again (reopened); null when the first round was cancelled. */
    previousRound: TrainingRoundDto | null;
}

export function toTrainingMatchDto(match: TrainingMatch): TrainingMatchDto {
    return {
        id: match.id,
        status: match.status,
        teamA: toTrainingTeamDto(match.teamA, false), // activeOnly=false: a match shows who PLAYED, even if the team has since been dissolved.
        teamB: match.teamB ? toTrainingTeamDto(match.teamB, false) : null,
        isBye: match.isBye,
        plateNumber: match.plateNumber ?? null,
        scoreA: match.scoreA,
        scoreB: match.scoreB,
        startedAt: match.startedAt?.toISOString(),
        finishedAt: match.finishedAt?.toISOString(),
    };
}

export function toTrainingRoundDto(round: TrainingRound): TrainingRoundDto {
    return {
        id: round.id,
        roundNumber: round.roundNumber,
        status: round.status,
        matches: (round.matches ?? []).map(toTrainingMatchDto),
    };
}
