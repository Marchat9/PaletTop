export type SuperAdminLiveItemKind = 'TOURNAMENT' | 'TRAINING_SESSION';

/** An ACTIVE tournament or an OPEN training session, as shown in the live activity strip. */
export interface SuperAdminLiveItemDto {
    kind: SuperAdminLiveItemKind;
    /** Tournament id, or training session id. */
    id: string;
    /** Tournament code, or training session code (spectator links). */
    code: string;
    /** Tournament name, or the name of the session's training. */
    name: string;
    /** Id of the session's training (super-admin training page); null for a tournament. */
    trainingId: string | null;
    /** E.g. « Partie 3 · 5/8 matchs validés », « Manche 2 · 1/4 matchs validés ». */
    progressLabel: string;
    /** Validated / total matches of the current round, 0 to 1; 0 without any match. */
    progressRatio: number;
    lastActivityAt: string | null;
    /** No activity for more than STALE_TOURNAMENT_MINUTES. */
    isStale: boolean;
}

/** Live activity and statistics over the whole history (no date filter). */
export interface SuperAdminDashboardDto {
    /** Validated tournament and training matches, byes and cancelled sessions excluded. */
    matchesPlayed: number;
    /** Tournament players plus training people who played one of those matches. */
    distinctPlayers: number;
    /** Live tournaments with no activity for more than STALE_TOURNAMENT_MINUTES. */
    staleTournaments: number;
    /** Tournaments first, then training sessions; most recently active first in each group. */
    live: SuperAdminLiveItemDto[];
}
