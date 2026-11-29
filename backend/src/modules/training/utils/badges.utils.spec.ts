import { describe, expect, it } from 'vitest';
import { TrainingBadgeKey } from 'src/enum/training.enum';
import { TrainingBadgeDto } from '../responses/training-badge.dto';
import { BADGE_THRESHOLDS, computeBadges, MemberMatch, MemberSessionResult } from './badges.utils';

function match(overrides: Partial<MemberMatch> = {}): MemberMatch {
    return {
        sessionId: 's1',
        won: true,
        scored: 13,
        conceded: 5,
        partnerIds: ['p1'],
        ...overrides,
    };
}

function matches(count: number, overrides: Partial<MemberMatch> = {}): MemberMatch[] {
    return Array.from({ length: count }, () => match(overrides));
}

function session(id: string, overrides: Partial<MemberSessionResult> = {}): MemberSessionResult {
    return { sessionId: id, rank: 2, played: 3, losses: 1, closed: true, ...overrides };
}

function sessions(
    count: number,
    overrides: Partial<MemberSessionResult> = {},
): MemberSessionResult[] {
    return Array.from({ length: count }, (_, index) => session(`s${index}`, overrides));
}

function badge(badges: TrainingBadgeDto[], key: TrainingBadgeKey): TrainingBadgeDto {
    const found = badges.find((item) => item.key === key);
    if (!found) {
        throw new Error(`Badge ${key} missing`);
    }
    return found;
}

function partners(count: number): MemberMatch[] {
    return Array.from({ length: count }, (_, index) => match({ partnerIds: [`p${index}`] }));
}

describe('BADGE_THRESHOLDS', () => {
    it('matches the spec table', () => {
        expect(BADGE_THRESHOLDS).toEqual({
            [TrainingBadgeKey.STREAK]: [3, 5, 8],
            [TrainingBadgeKey.KING]: [1, 3, 5],
            [TrainingBadgeKey.ASSIDUOUS]: [5, 10, 20],
            [TrainingBadgeKey.UNBEATEN]: [1, 3, 5],
            [TrainingBadgeKey.PERFECT]: [1, 3, 5],
            [TrainingBadgeKey.DUO]: [3, 5, 10],
            [TrainingBadgeKey.SOCIAL]: [6, 10, 15],
            [TrainingBadgeKey.MARATHON]: [25, 50, 100],
        });
    });
});

describe('computeBadges', () => {
    it('returns every badge in enum order', () => {
        expect(computeBadges([], []).map((item) => item.key)).toEqual(
            Object.values(TrainingBadgeKey),
        );
    });

    it('streak: 3 wins in a row is bronze, 2 is not', () => {
        const loss = match({ won: false });
        expect(badge(computeBadges([...matches(3), loss], []), TrainingBadgeKey.STREAK)).toEqual({
            key: TrainingBadgeKey.STREAK,
            tier: 0,
            value: 3,
            next: 5,
        });
        expect(
            badge(computeBadges([...matches(2), loss, ...matches(2)], []), TrainingBadgeKey.STREAK),
        ).toEqual({ key: TrainingBadgeKey.STREAK, tier: -1, value: 2, next: 3 });
    });

    it('next is null at gold', () => {
        expect(badge(computeBadges(matches(8), []), TrainingBadgeKey.STREAK)).toEqual({
            key: TrainingBadgeKey.STREAK,
            tier: 2,
            value: 8,
            next: null,
        });
    });

    it('silver tier points to the gold threshold', () => {
        expect(badge(computeBadges(matches(5), []), TrainingBadgeKey.STREAK)).toMatchObject({
            tier: 1,
            next: 8,
        });
    });

    it('king: 1 session finished first is bronze, 0 is not (a shared first place counts)', () => {
        expect(
            badge(computeBadges([], [session('a', { rank: 1 })]), TrainingBadgeKey.KING),
        ).toMatchObject({
            tier: 0,
            value: 1,
        });
        expect(
            badge(computeBadges([], [session('a', { rank: 2 })]), TrainingBadgeKey.KING),
        ).toMatchObject({
            tier: -1,
            value: 0,
            next: 1,
        });
    });

    it('king: an open session finished first does not count, only once it is closed', () => {
        expect(
            badge(
                computeBadges([], [session('a', { rank: 1, closed: false })]),
                TrainingBadgeKey.KING,
            ),
        ).toMatchObject({ tier: -1, value: 0 });
        expect(
            badge(
                computeBadges([], [session('a', { rank: 1, closed: true })]),
                TrainingBadgeKey.KING,
            ),
        ).toMatchObject({ tier: 0, value: 1 });
    });

    it('assiduous: 5 sessions played is bronze, 4 is not; sessions without a match do not count', () => {
        expect(badge(computeBadges([], sessions(5)), TrainingBadgeKey.ASSIDUOUS)).toMatchObject({
            tier: 0,
            value: 5,
        });
        expect(
            badge(
                computeBadges([], [...sessions(4), session('empty', { played: 0, losses: 0 })]),
                TrainingBadgeKey.ASSIDUOUS,
            ),
        ).toMatchObject({ tier: -1, value: 4 });
    });

    it('unbeaten: 1 session without a loss is bronze, 0 is not', () => {
        expect(
            badge(
                computeBadges([], [session('a', { played: 3, losses: 0 })]),
                TrainingBadgeKey.UNBEATEN,
            ),
        ).toMatchObject({ tier: 0, value: 1 });
        expect(
            badge(
                computeBadges([], [session('a', { played: 3, losses: 1 })]),
                TrainingBadgeKey.UNBEATEN,
            ),
        ).toMatchObject({ tier: -1, value: 0 });
    });

    it('unbeaten needs 3 matches in the session', () => {
        expect(
            badge(
                computeBadges([], [session('a', { played: 2, losses: 0 })]),
                TrainingBadgeKey.UNBEATEN,
            ),
        ).toMatchObject({ tier: -1, value: 0 });
    });

    it('perfect counts wins with 0 conceded', () => {
        const history = [
            match({ conceded: 0 }),
            match({ won: false, scored: 0, conceded: 0 }),
            match({ conceded: 1 }),
        ];
        expect(badge(computeBadges(history, []), TrainingBadgeKey.PERFECT)).toMatchObject({
            tier: 0,
            value: 1,
        });
        expect(
            badge(computeBadges([match({ conceded: 1 })], []), TrainingBadgeKey.PERFECT),
        ).toMatchObject({
            tier: -1,
            value: 0,
        });
    });

    it('duo is the max wins with one partner', () => {
        const history = [
            ...matches(3, { partnerIds: ['a'] }),
            match({ won: false, partnerIds: ['a'] }),
            ...matches(2, { partnerIds: ['b'] }),
        ];
        expect(badge(computeBadges(history, []), TrainingBadgeKey.DUO)).toMatchObject({
            tier: 0,
            value: 3,
        });
        expect(
            badge(computeBadges(matches(2, { partnerIds: ['a'] }), []), TrainingBadgeKey.DUO),
        ).toMatchObject({ tier: -1, value: 2 });
    });

    it('social counts distinct partners', () => {
        expect(
            badge(computeBadges([...partners(6), ...partners(6)], []), TrainingBadgeKey.SOCIAL),
        ).toMatchObject({
            tier: 0,
            value: 6,
        });
        expect(badge(computeBadges(partners(5), []), TrainingBadgeKey.SOCIAL)).toMatchObject({
            tier: -1,
            value: 5,
        });
    });

    it('marathon: 25 matches played is bronze, 24 is not', () => {
        expect(
            badge(computeBadges(matches(25, { won: false }), []), TrainingBadgeKey.MARATHON),
        ).toMatchObject({
            tier: 0,
            value: 25,
        });
        expect(badge(computeBadges(matches(24), []), TrainingBadgeKey.MARATHON)).toMatchObject({
            tier: -1,
            value: 24,
        });
    });
});
