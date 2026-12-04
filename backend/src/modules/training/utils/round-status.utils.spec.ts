import { describe, expect, it } from 'vitest';
import { TrainingRound } from 'src/entities/training-round.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { hasUnplayedMatch, isUnstartedRound } from './round-status.utils';

function round(matches: { status: MatchStatus; isBye?: boolean }[]): TrainingRound {
    return {
        matches: matches.map((match) => ({ isBye: false, ...match })),
    } as unknown as TrainingRound;
}

describe('hasUnplayedMatch', () => {
    it.each([MatchStatus.PENDING, MatchStatus.ONGOING])('is true with a %s match', (status) => {
        expect(hasUnplayedMatch(round([{ status: MatchStatus.VALIDATED }, { status }]))).toBe(true);
    });

    it('is false when every match is scored, validated or not', () => {
        expect(
            hasUnplayedMatch(
                round([{ status: MatchStatus.ENDED }, { status: MatchStatus.VALIDATED }]),
            ),
        ).toBe(false);
    });

    it('ignores a bye', () => {
        expect(hasUnplayedMatch(round([{ status: MatchStatus.PENDING, isBye: true }]))).toBe(false);
    });
});

describe('isUnstartedRound', () => {
    it('is true when every match is still pending', () => {
        expect(isUnstartedRound(round([{ status: MatchStatus.PENDING }]))).toBe(true);
    });

    it('ignores a bye, decided by the draw', () => {
        expect(
            isUnstartedRound(
                round([
                    { status: MatchStatus.PENDING },
                    { status: MatchStatus.VALIDATED, isBye: true },
                ]),
            ),
        ).toBe(true);
    });

    it.each([MatchStatus.ONGOING, MatchStatus.ENDED, MatchStatus.VALIDATED])(
        'is false once a match is %s',
        (status) => {
            expect(isUnstartedRound(round([{ status: MatchStatus.PENDING }, { status }]))).toBe(
                false,
            );
        },
    );

    it('is false for a round with nothing to play', () => {
        expect(isUnstartedRound(round([]))).toBe(false);
        expect(isUnstartedRound(round([{ status: MatchStatus.VALIDATED, isBye: true }]))).toBe(
            false,
        );
    });
});
