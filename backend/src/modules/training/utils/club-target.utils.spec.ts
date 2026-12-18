import { describe, expect, it } from 'vitest';
import { TrainingClubLeaderboardEntryDto } from '../responses/training-leaderboard.dto';
import { clubTargetOf } from './club-target.utils';

/** Entries are given best first, as the club ranking sorts them. */
const entry = (
    memberId: string,
    wins: number,
    goalAverage = 0,
    points = 0,
): TrainingClubLeaderboardEntryDto => ({
    memberId,
    name: memberId,
    wins,
    losses: 0,
    points,
    pointsAgainst: points - goalAverage,
    goalAverage,
    sessionsPlayed: 1,
});

describe('clubTargetOf', () => {
    it('targets the player just above', () => {
        const ranking = [entry('a', 10), entry('b', 8), entry('c', 5)];

        expect(clubTargetOf(ranking, 'c')).toEqual({ rank: 2, wins: 8, goalAverage: 0 });
    });

    it('skips a player tied with the member and targets the nearest better rank', () => {
        // b and c are tied (rank 2): the target of c is a, not b.
        const ranking = [entry('a', 10), entry('b', 8, 4, 20), entry('c', 8, 4, 20), entry('d', 2)];

        expect(clubTargetOf(ranking, 'c')).toEqual({ rank: 1, wins: 10, goalAverage: 0 });
        expect(clubTargetOf(ranking, 'd')).toEqual({ rank: 2, wins: 8, goalAverage: 4 });
    });

    it('targets the second player when the member is first', () => {
        const ranking = [entry('a', 10), entry('b', 8), entry('c', 5)];

        expect(clubTargetOf(ranking, 'a')).toEqual({ rank: 2, wins: 8, goalAverage: 0 });
    });

    it('skips the players tied with the first and targets the first worse rank', () => {
        const ranking = [entry('a', 10, 3, 9), entry('b', 10, 3, 9), entry('c', 4)];

        expect(clubTargetOf(ranking, 'a')).toEqual({ rank: 3, wins: 4, goalAverage: 0 });
    });

    it('is null when the member is not in the ranking', () => {
        expect(clubTargetOf([entry('a', 10), entry('b', 8)], 'zz')).toBeNull();
    });

    it('is null when the member is alone, or everybody is tied with them', () => {
        expect(clubTargetOf([entry('a', 10)], 'a')).toBeNull();
        expect(clubTargetOf([entry('a', 5), entry('b', 5)], 'a')).toBeNull();
    });
});
