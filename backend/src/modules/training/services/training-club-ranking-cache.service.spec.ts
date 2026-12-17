import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClubRankingFigures } from '../utils/club-ranking.utils';
import { TrainingSeason } from '../utils/season.utils';
import {
    CLUB_RANKING_TTL_MS,
    TrainingClubRankingCache,
} from './training-club-ranking-cache.service';

const SEASON: TrainingSeason = {
    id: '2026-09-01',
    name: 'Saison 2',
    from: '2026-09-01',
    to: '2027-09-01',
    manual: true,
};

function figures(sessionCount: number): ClubRankingFigures {
    return { entries: [], sessionCount, lastSessionDate: null };
}

describe('TrainingClubRankingCache', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-11-29T10:00:00Z'));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('serves what was stored for the same club and season, and nothing else', () => {
        const cache = new TrainingClubRankingCache();
        cache.set('T1', SEASON, figures(1), cache.ticket());

        expect(cache.get('T1', SEASON)?.sessionCount).toBe(1);
        expect(cache.get('T1', null)).toBeNull();
        expect(cache.get('T2', SEASON)).toBeNull();
    });

    it('invalidating a club leaves the others alone', () => {
        const cache = new TrainingClubRankingCache();
        cache.set('T1', SEASON, figures(1), cache.ticket());
        cache.set('T1', null, figures(2), cache.ticket());
        cache.set('T2', SEASON, figures(3), cache.ticket());

        cache.invalidate('T1');

        expect(cache.get('T1', SEASON)).toBeNull();
        expect(cache.get('T1', null)).toBeNull();
        expect(cache.get('T2', SEASON)?.sessionCount).toBe(3);
    });

    it('invalidating without a club drops every club', () => {
        const cache = new TrainingClubRankingCache();
        cache.set('T1', SEASON, figures(1), cache.ticket());
        cache.set('T2', SEASON, figures(3), cache.ticket());

        cache.invalidate();

        expect(cache.get('T1', SEASON)).toBeNull();
        expect(cache.get('T2', SEASON)).toBeNull();
    });

    it('does not store a value read before an invalidation of its club', () => {
        const cache = new TrainingClubRankingCache();
        const ticket = cache.ticket();

        cache.invalidate('T1');
        cache.set('T1', SEASON, figures(1), ticket);

        expect(cache.get('T1', SEASON)).toBeNull();
    });

    it('does not store a value read before a global invalidation, but stores one for another club', () => {
        const cache = new TrainingClubRankingCache();
        const ticket = cache.ticket();

        cache.invalidate('T2');
        cache.set('T1', SEASON, figures(1), ticket);
        expect(cache.get('T1', SEASON)?.sessionCount).toBe(1);

        cache.invalidate();
        cache.set('T3', SEASON, figures(4), ticket);
        expect(cache.get('T3', SEASON)).toBeNull();
    });

    it('stores a value read after the invalidation', () => {
        const cache = new TrainingClubRankingCache();
        cache.invalidate('T1');

        cache.set('T1', SEASON, figures(1), cache.ticket());

        expect(cache.get('T1', SEASON)?.sessionCount).toBe(1);
    });

    it('expires a ranking after the safety delay', () => {
        const cache = new TrainingClubRankingCache();
        cache.set('T1', SEASON, figures(1), cache.ticket());

        vi.setSystemTime(Date.now() + CLUB_RANKING_TTL_MS - 1);
        expect(cache.get('T1', SEASON)).not.toBeNull();

        vi.setSystemTime(Date.now() + 2);
        expect(cache.get('T1', SEASON)).toBeNull();
    });

    it('keeps a bounded number of rankings, dropping the oldest', () => {
        const cache = new TrainingClubRankingCache();
        for (let index = 0; index < 201; index++) {
            cache.set(`T${index}`, SEASON, figures(index), cache.ticket());
        }

        expect(cache.get('T0', SEASON)).toBeNull();
        expect(cache.get('T1', SEASON)).not.toBeNull();
        expect(cache.get('T200', SEASON)).not.toBeNull();
    });
});
