import { MatchStatus } from 'src/enum/status.enum';
import { TrainingSessionStatus } from 'src/enum/training.enum';

/** What the finished check reads from a match: an entity or its DTO both fit. */
export interface RoundMatchState {
    isBye: boolean;
    status: MatchStatus;
}

/** What the finished check reads from a round: an entity or its DTO both fit. */
export interface RoundMatchesState {
    matches: RoundMatchState[];
}

/** A round is finished once all its matches are validated - a bye needs no validation. */
export function hasUnfinishedMatch(round: RoundMatchesState): boolean {
    return round.matches.some((match) => !match.isBye && match.status !== MatchStatus.VALIDATED);
}

/**
 * A match still to be played: not begun or in progress (a bye needs no play). A scored match
 * awaiting validation (ENDED) is not one: its score is entered, only the confirmation is missing.
 */
export function hasUnplayedMatch(round: RoundMatchesState): boolean {
    return round.matches.some(
        (match) =>
            !match.isBye &&
            (match.status === MatchStatus.PENDING || match.status === MatchStatus.ONGOING),
    );
}

/**
 * A round drawn and then abandoned: it has matches to play and none of them has begun (a bye is
 * decided by the draw, it does not count). Nothing played is lost by deleting it.
 */
export function isUnstartedRound(round: RoundMatchesState): boolean {
    const played = round.matches.filter((match) => !match.isBye);
    return played.length > 0 && played.every((match) => match.status === MatchStatus.PENDING);
}

/**
 * Status a cancelled session gets back on restore: the one it had when cancelled; when that was
 * not recorded (cancelled before it was), OPEN if its last round still has a match to validate,
 * CLOSED otherwise.
 */
export function statusAfterRestore(
    cancelledFromStatus: TrainingSessionStatus | null,
    lastRoundHasUnfinishedMatch: boolean,
): TrainingSessionStatus.OPEN | TrainingSessionStatus.CLOSED {
    if (cancelledFromStatus === null) {
        return lastRoundHasUnfinishedMatch
            ? TrainingSessionStatus.OPEN
            : TrainingSessionStatus.CLOSED;
    }
    return cancelledFromStatus === TrainingSessionStatus.OPEN
        ? TrainingSessionStatus.OPEN
        : TrainingSessionStatus.CLOSED;
}
