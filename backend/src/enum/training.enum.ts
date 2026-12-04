export enum TrainingSessionStatus {
    OPEN = 'OPEN',
    CLOSED = 'CLOSED',
    /** Called off: kept for the record but left out of the rankings. */
    CANCELLED = 'CANCELLED',
}

/** Who closed (or cancelled) a session; null on the sessions closed before it was recorded. */
export enum TrainingSessionClosedBy {
    ORGANIZER = 'ORGANIZER',
    AUTO = 'AUTO',
    SUPER_ADMIN = 'SUPER_ADMIN',
}

/** What a super-admin force-close does with the matches of the round still open. */
export enum PendingMatchesStrategy {
    /** Validates the scored (ENDED) matches, deletes the unplayed ones, closes the round. */
    KEEP_SCORED = 'KEEP_SCORED',
    /** Deletes the whole round, its matches and teams included. */
    DROP_ROUND = 'DROP_ROUND',
}

export enum TrainingRoundStatus {
    OPEN = 'OPEN',
    CLOSED = 'CLOSED',
}

export enum TrainingTeamKind {
    FIXED = 'FIXED',
    EPHEMERAL = 'EPHEMERAL',
}

export enum TrainingParticipantStatus {
    PRESENT = 'PRESENT',
    LEFT = 'LEFT',
}

export enum TrainingTeamComposition {
    /** Teams drawn at random every round. */
    RANDOM = 'RANDOM',
    /** Every player gets a partner of a nearby level. */
    LEARNING = 'LEARNING',
}

/** Badges a club member earns over the whole training history. */
export enum TrainingBadgeKey {
    STREAK = 'streak',
    KING = 'king',
    ASSIDUOUS = 'assiduous',
    UNBEATEN = 'unbeaten',
    PERFECT = 'perfect',
    DUO = 'duo',
    SOCIAL = 'social',
    MARATHON = 'marathon',
}
