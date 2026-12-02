import { TrainingRoundStatus } from 'src/enum/training.enum';
import { hasUnfinishedMatch, isUnstartedRound, RoundMatchesState } from './round-status.utils';

/** What the auto-close job reads from the last round of an open session. */
export interface AutoCloseRound extends RoundMatchesState {
    roundNumber: number;
    status: TrainingRoundStatus;
}

/** The part of the auto-close setting that decides whether a session is closable. */
export interface AutoCloseRule {
    enabled: boolean;
    idleHours: number;
}

export interface AutoCloseEligibility {
    enabled: boolean;
    idleHours: number;
    /** Instant from which the session counts as idle: its last activity plus the idle delay. */
    eligibleFrom: Date;
    /** The idle delay is over: the job reads the session on its next run. */
    idleElapsed: boolean;
    /** Round whose begun or unvalidated match keeps the session open once idle; null when none. */
    blockedByRound: number | null;
    /** Round the job closes along with the session (all its matches validated); null when none. */
    closesRound: number | null;
    /** Round the job deletes along with closing the session (no match begun); null when none. */
    dropsRound: number | null;
    /** The next run of the job closes the session. */
    eligible: boolean;
}

/**
 * Whether the auto-close job would close an open session, by the job's own rules: idle for more
 * than `idleHours`, then closable unless its last round is in progress with a match begun or
 * waiting for its validation. A round whose matches are all validated is closed together with the
 * session; a round no match of which has begun is deleted.
 */
export function evaluateAutoClose(
    lastActivityAt: Date,
    lastRound: AutoCloseRound | null,
    rule: AutoCloseRule,
    now: Date,
): AutoCloseEligibility {
    const eligibleFrom = new Date(lastActivityAt.getTime() + rule.idleHours * 3_600_000);
    const idleElapsed = eligibleFrom.getTime() < now.getTime();
    const inProgress = lastRound?.status === TrainingRoundStatus.OPEN ? lastRound : null;
    const unfinished = inProgress !== null && hasUnfinishedMatch(inProgress);
    const dropped = inProgress !== null && unfinished && isUnstartedRound(inProgress);
    const blocked = unfinished && !dropped;
    return {
        enabled: rule.enabled,
        idleHours: rule.idleHours,
        eligibleFrom,
        idleElapsed,
        blockedByRound: blocked ? inProgress.roundNumber : null,
        closesRound: inProgress !== null && !unfinished ? inProgress.roundNumber : null,
        dropsRound: dropped ? inProgress.roundNumber : null,
        eligible: rule.enabled && idleElapsed && !blocked,
    };
}
