import { describe, expect, it } from 'vitest';
import { findTakenName } from './team-name.utils';

describe('findTakenName', () => {
    it('finds a name already used, whatever its case and surrounding spaces', () => {
        expect(findTakenName(['Autres', '  les as '], ['Les As'])).toBe('  les as ');
    });

    it('finds a name repeated within the submitted ones', () => {
        expect(findTakenName(['Les As', 'LES AS'], [])).toBe('LES AS');
    });

    it('returns nothing when every name is free', () => {
        expect(findTakenName(['Les As', 'Les Rois'], ['Les Fous'])).toBeUndefined();
    });
});
