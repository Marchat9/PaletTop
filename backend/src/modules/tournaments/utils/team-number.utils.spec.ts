import { describe, expect, it } from 'vitest';
import { nextTeamNumber } from './team-number.utils';

describe('nextTeamNumber', () => {
    it('starts at 1 in a tournament without teams', () => {
        expect(nextTeamNumber([])).toBe(1);
    });

    it('follows the highest number in use, gaps left by deletions stay empty', () => {
        expect(nextTeamNumber([1, 2, 4])).toBe(5);
        expect(nextTeamNumber([10, 2])).toBe(11);
    });
});
