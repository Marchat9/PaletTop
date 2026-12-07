import { describe, expect, it } from 'vitest';
import { nextTeamNumber } from './team-name.utils';

describe('nextTeamNumber', () => {
    it('starts at 1 when no team has an automatic name', () => {
        expect(nextTeamNumber([])).toBe(1);
        expect(nextTeamNumber(['Les Fondus'])).toBe(1);
    });

    it('follows the highest automatic number, even after a deletion', () => {
        expect(nextTeamNumber(['Équipe 1', 'Équipe 2', 'Équipe 4'])).toBe(5);
        expect(nextTeamNumber(['Équipe 10', 'Équipe 2'])).toBe(11);
    });

    it('ignores names that only look like automatic ones', () => {
        expect(nextTeamNumber(['Équipe 3 bis', 'équipe 9'])).toBe(1);
    });
});
