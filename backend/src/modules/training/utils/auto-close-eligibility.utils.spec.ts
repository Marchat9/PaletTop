import { describe, expect, it } from 'vitest';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingRoundStatus } from 'src/enum/training.enum';
import { AutoCloseRound, evaluateAutoClose } from './auto-close-eligibility.utils';

const RULE = { enabled: true, idleHours: 24 };
const LAST_ACTIVITY = new Date('2026-12-01T10:00:00.000Z');
const HOUR = 3_600_000;

function round(
    status: TrainingRoundStatus,
    matches: { status: MatchStatus; isBye?: boolean }[],
): AutoCloseRound {
    return {
        roundNumber: 2,
        status,
        matches: matches.map((match) => ({ status: match.status, isBye: match.isBye ?? false })),
    };
}

function at(hoursAfterActivity: number): Date {
    return new Date(LAST_ACTIVITY.getTime() + hoursAfterActivity * HOUR);
}

describe('evaluateAutoClose', () => {
    it('is not idle yet before the delay, and says from when it will be', () => {
        const result = evaluateAutoClose(LAST_ACTIVITY, null, RULE, at(23));

        expect(result).toMatchObject({ idleElapsed: false, eligible: false });
        expect(result.eligibleFrom).toEqual(at(24));
    });

    it('is not idle at the exact delay: the job needs an activity strictly older', () => {
        expect(evaluateAutoClose(LAST_ACTIVITY, null, RULE, at(24)).idleElapsed).toBe(false);
        expect(evaluateAutoClose(LAST_ACTIVITY, null, RULE, at(25)).idleElapsed).toBe(true);
    });

    it('is eligible once idle with no round in progress', () => {
        const closedRound = round(TrainingRoundStatus.CLOSED, [{ status: MatchStatus.VALIDATED }]);

        const result = evaluateAutoClose(LAST_ACTIVITY, closedRound, RULE, at(30));

        expect(result).toMatchObject({ eligible: true, blockedByRound: null, closesRound: null });
    });

    it('is eligible without any round', () => {
        expect(evaluateAutoClose(LAST_ACTIVITY, null, RULE, at(30)).eligible).toBe(true);
    });

    it('closes a round in progress whose matches are all validated, byes included', () => {
        const inProgress = round(TrainingRoundStatus.OPEN, [
            { status: MatchStatus.VALIDATED },
            { status: MatchStatus.PENDING, isBye: true },
        ]);

        const result = evaluateAutoClose(LAST_ACTIVITY, inProgress, RULE, at(30));

        expect(result).toMatchObject({ eligible: true, closesRound: 2, blockedByRound: null });
    });

    it('deletes a round in progress no match of which has begun, and is eligible', () => {
        const abandoned = round(TrainingRoundStatus.OPEN, [
            { status: MatchStatus.PENDING },
            { status: MatchStatus.PENDING },
        ]);

        const result = evaluateAutoClose(LAST_ACTIVITY, abandoned, RULE, at(30));

        expect(result).toMatchObject({
            eligible: true,
            dropsRound: 2,
            closesRound: null,
            blockedByRound: null,
        });
    });

    it('is kept open by a round in progress with a match ongoing', () => {
        const ongoing = round(TrainingRoundStatus.OPEN, [
            { status: MatchStatus.PENDING },
            { status: MatchStatus.ONGOING },
        ]);

        const result = evaluateAutoClose(LAST_ACTIVITY, ongoing, RULE, at(30));

        expect(result).toMatchObject({ eligible: false, blockedByRound: 2, dropsRound: null });
    });

    it('is kept open by a round in progress with a match left to validate', () => {
        const inProgress = round(TrainingRoundStatus.OPEN, [
            { status: MatchStatus.VALIDATED },
            { status: MatchStatus.ENDED },
        ]);

        const result = evaluateAutoClose(LAST_ACTIVITY, inProgress, RULE, at(30));

        expect(result).toMatchObject({ eligible: false, blockedByRound: 2, closesRound: null });
    });

    it('is never eligible while the auto-close is disabled', () => {
        const result = evaluateAutoClose(LAST_ACTIVITY, null, { ...RULE, enabled: false }, at(30));

        expect(result).toMatchObject({ enabled: false, idleElapsed: true, eligible: false });
    });
});
