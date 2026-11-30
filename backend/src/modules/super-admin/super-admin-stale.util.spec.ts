import { describe, expect, it } from 'vitest';
import { isLiveStale, STALE_TOURNAMENT_MINUTES } from './super-admin-stale.util';

const NOW = new Date('2026-12-01T12:00:00.000Z');

function minutesAgo(minutes: number): Date {
    return new Date(NOW.getTime() - minutes * 60 * 1000);
}

describe('isLiveStale', () => {
    const silent = minutesAgo(STALE_TOURNAMENT_MINUTES + 1);

    it('flags a tournament silent for longer than the threshold', () => {
        expect(isLiveStale(silent, false, NOW)).toBe(true);
        expect(isLiveStale(minutesAgo(STALE_TOURNAMENT_MINUTES), false, NOW)).toBe(false);
        expect(isLiveStale(null, false, NOW)).toBe(false);
    });

    // Nothing is stuck on the players' side: the organizer just has to validate the round.
    it('never flags a tournament waiting for the validation of its round', () => {
        expect(isLiveStale(silent, true, NOW)).toBe(false);
    });
});
