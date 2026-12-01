import { describe, expect, it } from 'vitest';
import { frenchDay, oneYearBefore, toParisDate } from './paris-date.utils';

describe('toParisDate', () => {
    it('returns the Paris calendar day', () => {
        expect(toParisDate(new Date('2026-11-29T10:00:00Z'))).toBe('2026-11-29');
    });

    it('moves to the next day after midnight in Paris', () => {
        // 23:30 UTC is 00:30 the next day in Paris (UTC+1 in winter).
        expect(toParisDate(new Date('2026-11-29T23:30:00Z'))).toBe('2026-11-30');
        // 22:30 UTC is 00:30 the next day in Paris (UTC+2 in summer).
        expect(toParisDate(new Date('2026-08-31T22:30:00Z'))).toBe('2026-09-01');
    });
});

describe('frenchDay', () => {
    it('writes a calendar day as dd/MM/yyyy', () => {
        expect(frenchDay('2026-01-10')).toBe('10/01/2026');
    });
});

describe('oneYearBefore', () => {
    it('returns the same day one year back', () => {
        expect(oneYearBefore('2026-11-30')).toBe('2025-11-30');
    });

    it('falls back to 28 February from a 29 February', () => {
        expect(oneYearBefore('2028-02-29')).toBe('2027-02-28');
    });
});
