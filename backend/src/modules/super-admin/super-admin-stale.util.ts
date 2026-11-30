/** A live tournament (or training session) without activity for longer is shown as stuck. */
export const STALE_TOURNAMENT_MINUTES = 30;

const STALE_DELAY_MS = STALE_TOURNAMENT_MINUTES * 60 * 1000;

/** True when the last activity is older than STALE_TOURNAMENT_MINUTES; never without activity. */
export function isStale(lastActivityAt: Date | null, now: Date): boolean {
    return !!lastActivityAt && now.getTime() - lastActivityAt.getTime() > STALE_DELAY_MS;
}

/**
 * Stale rule of a live tournament or training session, shared by the dashboard and the tournament
 * list: one whose current round only waits for the organizer's validation (every remaining match
 * has its score) is not stuck, however long ago its last activity.
 */
export function isLiveStale(
    lastActivityAt: Date | null,
    awaitingValidation: boolean,
    now: Date,
): boolean {
    return !awaitingValidation && isStale(lastActivityAt, now);
}
