import { describe, expect, it } from 'vitest';
import { findSeason, resolveSeasons } from './season.utils';

const TODAY = '2026-12-17';
const FIRST_SESSION = '2025-10-02';

const AUTUMN = {
    id: 'u1',
    name: 'Champ interne automne',
    startsOn: '2026-10-01',
    endsOn: '2026-12-15',
};

describe('resolveSeasons', () => {
    it('creates one automatic season per school year, most recent first', () => {
        const seasons = resolveSeasons(FIRST_SESSION, [], TODAY);

        expect(seasons).toEqual([
            {
                id: '2026-09-01',
                name: 'Saison 2026-2027',
                from: '2026-09-01',
                to: '2027-09-01',
                manual: false,
            },
            {
                id: '2025-09-01',
                name: 'Saison 2025-2026',
                from: '2025-09-01',
                to: '2026-09-01',
                manual: false,
            },
        ]);
    });

    it('creates only the current season when nothing was played', () => {
        const seasons = resolveSeasons(null, [], TODAY);

        expect(seasons.map((season) => season.id)).toEqual(['2026-09-01']);
    });

    it('a custom season inside an automatic one does not cut it', () => {
        const seasons = resolveSeasons(FIRST_SESSION, [AUTUMN], TODAY);

        expect(seasons.map((season) => season.id)).toEqual(['u1', '2026-09-01', '2025-09-01']);
        expect(seasons[1].to).toBe('2027-09-01');
        expect(seasons[0]).toEqual({
            id: 'u1',
            name: 'Champ interne automne',
            from: '2026-10-01',
            to: '2026-12-16',
            manual: true,
        });
    });

    it('lists a future custom season', () => {
        const winter = { id: 'u2', name: 'Janv 27', startsOn: '2027-01-04', endsOn: '2027-01-31' };

        const seasons = resolveSeasons(FIRST_SESSION, [winter], TODAY);

        expect(seasons[0]).toMatchObject({ id: 'u2', from: '2027-01-04', to: '2027-02-01' });
    });

    it('a custom season starting on 1 September keeps its uuid next to the automatic id', () => {
        const same = { id: 'u3', name: 'Rentrée', startsOn: '2026-09-01', endsOn: '2026-09-30' };

        const ids = resolveSeasons(FIRST_SESSION, [same], TODAY).map((season) => season.id);

        expect(ids).toContain('u3');
        expect(ids).toContain('2026-09-01');
    });

    it('a first session in a later school year does not hide the current season', () => {
        const seasons = resolveSeasons('2027-10-02', [], TODAY);

        expect(seasons.map((season) => season.id)).toEqual(['2026-09-01']);
    });

    it('a custom season older than the first automatic one is listed last', () => {
        const old = { id: 'u4', name: 'Ancienne', startsOn: '2023-01-01', endsOn: '2023-06-30' };

        const seasons = resolveSeasons(FIRST_SESSION, [old], TODAY);

        expect(seasons.at(-1)?.id).toBe('u4');
    });
});

describe('findSeason', () => {
    const seasons = resolveSeasons(FIRST_SESSION, [AUTUMN], TODAY);

    it('returns the automatic season containing the date, even with a custom one around it', () => {
        expect(findSeason(seasons, '2026-10-05').id).toBe('2026-09-01');
    });

    it('returns the newest automatic season for a date after every season', () => {
        expect(findSeason(seasons, '2030-01-01').id).toBe('2026-09-01');
    });

    it('returns the oldest automatic season for a date before every season', () => {
        expect(findSeason(seasons, '2020-01-01').id).toBe('2025-09-01');
    });
});
