import { TrainingBadgeKey } from 'src/enum/training.enum';
import { TrainingBadgeDto, TrainingBadgeTier } from '../responses/training-badge.dto';

/** Bronze, silver and gold thresholds of a badge. */
export type BadgeThresholds = readonly [number, number, number];

export const BADGE_THRESHOLDS: Readonly<Record<TrainingBadgeKey, BadgeThresholds>> = {
    [TrainingBadgeKey.STREAK]: [3, 5, 8],
    [TrainingBadgeKey.KING]: [1, 3, 5],
    [TrainingBadgeKey.ASSIDUOUS]: [5, 10, 20],
    [TrainingBadgeKey.UNBEATEN]: [1, 3, 5],
    [TrainingBadgeKey.PERFECT]: [1, 3, 5],
    [TrainingBadgeKey.DUO]: [3, 5, 10],
    [TrainingBadgeKey.SOCIAL]: [6, 10, 15],
    [TrainingBadgeKey.MARATHON]: [25, 50, 100],
};

/** Minimum matches played in a session for it to count as unbeaten. */
const UNBEATEN_MIN_MATCHES = 3;

/** A validated match from the member's point of view. */
export interface MemberMatch {
    sessionId: string;
    won: boolean;
    scored: number;
    conceded: number;
    /** Teammates of the member in this match. */
    partnerIds: string[];
}

/** The member's result in one session. */
export interface MemberSessionResult {
    sessionId: string;
    /** Rank in the session leaderboard (a shared first place is 1). */
    rank: number;
    played: number;
    losses: number;
    /** Whether the session is closed: its final rank is only known then. */
    closed: boolean;
}

/**
 * Computes every badge (enum order) over the given history.
 * @param matches the member's validated matches, in chronological order
 * @param sessions the member's result in each session
 */
export function computeBadges(
    matches: MemberMatch[],
    sessions: MemberSessionResult[],
): TrainingBadgeDto[] {
    const values: Record<TrainingBadgeKey, number> = {
        [TrainingBadgeKey.STREAK]: bestWinStreak(matches),
        // Earned at the close of the session: until then, the first place can still change.
        [TrainingBadgeKey.KING]: sessions.filter((result) => result.closed && result.rank === 1)
            .length,
        [TrainingBadgeKey.ASSIDUOUS]: sessions.filter((result) => result.played > 0).length,
        [TrainingBadgeKey.UNBEATEN]: sessions.filter(
            (result) => result.played >= UNBEATEN_MIN_MATCHES && result.losses === 0,
        ).length,
        [TrainingBadgeKey.PERFECT]: matches.filter((item) => item.won && item.conceded === 0)
            .length,
        [TrainingBadgeKey.DUO]: maxWinsWithOnePartner(matches),
        [TrainingBadgeKey.SOCIAL]: new Set(matches.flatMap((item) => item.partnerIds)).size,
        [TrainingBadgeKey.MARATHON]: matches.length,
    };
    return Object.values(TrainingBadgeKey).map((key) => toBadge(key, values[key]));
}

function toBadge(key: TrainingBadgeKey, value: number): TrainingBadgeDto {
    const thresholds = BADGE_THRESHOLDS[key];
    const reached = thresholds.filter((threshold) => value >= threshold).length;
    return {
        key,
        tier: (reached - 1) as TrainingBadgeTier,
        value,
        next: reached < thresholds.length ? thresholds[reached] : null,
    };
}

function bestWinStreak(matches: MemberMatch[]): number {
    let best = 0;
    let current = 0;
    for (const item of matches) {
        current = item.won ? current + 1 : 0;
        best = Math.max(best, current);
    }
    return best;
}

function maxWinsWithOnePartner(matches: MemberMatch[]): number {
    const winsByPartner = new Map<string, number>();
    for (const item of matches.filter((candidate) => candidate.won)) {
        for (const partnerId of item.partnerIds) {
            winsByPartner.set(partnerId, (winsByPartner.get(partnerId) ?? 0) + 1);
        }
    }
    return Math.max(0, ...winsByPartner.values());
}
