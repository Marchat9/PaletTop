import { TrainingRound } from 'src/entities/training-round.entity';
import { MatchStatus } from 'src/enum/status.enum';

/** A round is finished once all its matches are validated - a bye needs no validation. */
export function hasUnfinishedMatch(round: TrainingRound): boolean {
    return round.matches.some((match) => !match.isBye && match.status !== MatchStatus.VALIDATED);
}

/**
 * A round drawn and then abandoned: it has matches to play and none of them has begun (a bye is
 * decided by the draw, it does not count). Nothing played is lost by deleting it.
 */
export function isUnstartedRound(round: TrainingRound): boolean {
    const played = round.matches.filter((match) => !match.isBye);
    return played.length > 0 && played.every((match) => match.status === MatchStatus.PENDING);
}
