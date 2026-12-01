import { describe, expect, it } from 'vitest';
import { findSeason, isAutomatic, resolveSeasons } from './season.utils';

const TODAY = '2026-11-29';

describe('resolveSeasons', () => {
    it('creates one automatic season per 1 September since the first session', () => {
        const seasons = resolveSeasons('2025-03-10', [], TODAY);

        expect(seasons.map((season) => season.id)).toEqual([
            '2026-09-01',
            '2025-09-01',
            '2024-09-01',
        ]);
        expect(seasons.map((season) => season.name)).toEqual([
            'Saison 2026-2027',
            'Saison 2025-2026',
            'Saison 2024-2025',
        ]);
        expect(seasons[0].to).toBeNull();
        expect(seasons[1].to).toBe('2026-09-01');
        expect(seasons.every((season) => !season.manual)).toBe(true);
        expect(isAutomatic(seasons)).toBe(true);
    });

    it('a manual season without end replaces the automatic ones until the switch back', () => {
        const seasons = resolveSeasons(
            '2026-10-01',
            [{ name: 'Hiver', startsOn: '2027-01-05', endsOn: null }],
            '2027-10-01',
        );

        expect(seasons.map((season) => season.id)).toEqual(['2027-01-05', '2026-09-01']);
        expect(seasons[0]).toEqual({
            id: '2027-01-05',
            name: 'Hiver',
            from: '2027-01-05',
            to: null,
            manual: true,
        });
        expect(seasons[1].to).toBe('2027-01-05');
        expect(isAutomatic(seasons)).toBe(false);
    });

    it('a manual season with an end gives the automatic seasons back the next day', () => {
        const seasons = resolveSeasons(
            '2026-10-01',
            [{ name: 'Hiver', startsOn: '2027-01-05', endsOn: '2027-03-31' }],
            '2027-10-01',
        );

        expect(seasons.map((season) => season.id)).toEqual([
            '2027-09-01',
            '2027-04-01',
            '2027-01-05',
            '2026-09-01',
        ]);
        expect(seasons[0]).toMatchObject({ name: 'Saison 2027-2028', to: null, manual: false });
        expect(seasons[1]).toMatchObject({
            name: 'Saison 2026-2027 (2)',
            to: '2027-09-01',
            manual: false,
        });
        expect(seasons[2]).toMatchObject({ name: 'Hiver', to: '2027-04-01', manual: true });
        expect(seasons[3]).toMatchObject({
            name: 'Saison 2026-2027',
            to: '2027-01-05',
            manual: false,
        });
        expect(isAutomatic(seasons)).toBe(true);
    });

    it('a new manual season ends the previous one', () => {
        const seasons = resolveSeasons(
            '2026-10-01',
            [
                { name: 'B', startsOn: '2027-03-01', endsOn: null },
                { name: 'A', startsOn: '2027-01-05', endsOn: null },
            ],
            '2027-05-01',
        );

        const seasonA = seasons.find((season) => season.name === 'A');
        expect(seasonA?.to).toBe('2027-03-01');
        expect(seasons.map((season) => season.id)).toEqual([
            '2027-03-01',
            '2027-01-05',
            '2026-09-01',
        ]);
    });

    it('merges a manual start on 1 September', () => {
        const seasons = resolveSeasons(
            '2026-09-10',
            [{ name: 'Reprise', startsOn: '2026-09-01', endsOn: null }],
            TODAY,
        );

        expect(seasons).toEqual([
            { id: '2026-09-01', name: 'Reprise', from: '2026-09-01', to: null, manual: true },
        ]);
    });

    it('returns the current automatic season only when nothing was played', () => {
        const seasons = resolveSeasons(null, [], TODAY);

        expect(seasons).toEqual([
            {
                id: '2026-09-01',
                name: 'Saison 2026-2027',
                from: '2026-09-01',
                to: null,
                manual: false,
            },
        ]);
    });

    it('ignores a manual season starting after today', () => {
        const seasons = resolveSeasons(
            '2026-10-01',
            [{ name: 'Futur', startsOn: '2027-01-05', endsOn: null }],
            TODAY,
        );

        expect(seasons.map((season) => season.id)).toEqual(['2026-09-01']);
        expect(seasons[0].to).toBeNull();
    });

    it('a first session in the future still yields the current season', () => {
        const seasons = resolveSeasons('2027-09-15', [], TODAY);

        expect(seasons.map((season) => season.id)).toEqual(['2026-09-01']);
        expect(seasons[0].to).toBeNull();
    });

    it('ignores a manual season ending before it starts', () => {
        const seasons = resolveSeasons(
            '2026-09-10',
            [
                { name: 'A', startsOn: '2026-10-01', endsOn: null },
                { name: 'Invalid', startsOn: '2026-11-01', endsOn: '2026-10-15' },
            ],
            TODAY,
        );

        expect(seasons.map((season) => season.id)).toEqual(['2026-10-01', '2026-09-01']);
        expect(seasons[0]).toMatchObject({ name: 'A', to: null });
    });

    it('numbers an automatic piece after a manual season named after the school year', () => {
        const seasons = resolveSeasons(
            '2026-09-10',
            [{ name: 'Saison 2026-2027 (2)', startsOn: '2026-11-29', endsOn: '2027-01-09' }],
            '2027-01-10',
        );

        expect(seasons.map((season) => season.name)).toEqual([
            'Saison 2026-2027 (3)',
            'Saison 2026-2027 (2)',
            'Saison 2026-2027',
        ]);
    });

    it('numbers automatic pieces after every earlier season of the school year', () => {
        const seasons = resolveSeasons(
            '2026-09-10',
            [
                { name: 'Saison 2026-2027 (3)', startsOn: '2026-10-01', endsOn: '2026-10-31' },
                { name: 'Hiver', startsOn: '2026-12-01', endsOn: '2026-12-31' },
            ],
            '2027-01-10',
        );

        expect(seasons.map((season) => season.name)).toEqual([
            'Saison 2026-2027 (5)',
            'Hiver',
            'Saison 2026-2027 (4)',
            'Saison 2026-2027 (3)',
            'Saison 2026-2027',
        ]);
    });
    it('never gives an automatic piece the name of a later manual season', () => {
        const seasons = resolveSeasons(
            '2026-09-10',
            [{ name: 'Saison 2026-2027 (2)', startsOn: '2026-11-01', endsOn: null }],
            TODAY,
        );
        const withEarlierPiece = resolveSeasons(
            '2026-09-10',
            [
                { name: 'Hiver', startsOn: '2026-10-01', endsOn: '2026-10-15' },
                { name: 'Saison 2026-2027 (2)', startsOn: '2026-11-01', endsOn: null },
            ],
            TODAY,
        );

        expect(seasons.map((season) => season.name)).toEqual([
            'Saison 2026-2027 (2)',
            'Saison 2026-2027',
        ]);
        expect(withEarlierPiece.map((season) => season.name)).toEqual([
            'Saison 2026-2027 (2)',
            'Saison 2026-2027 (3)',
            'Hiver',
            'Saison 2026-2027',
        ]);
    });
});

describe('findSeason', () => {
    it('findSeason returns the season containing a date', () => {
        const seasons = resolveSeasons('2025-03-10', [], TODAY);

        expect(findSeason(seasons, '2026-08-31').id).toBe('2025-09-01');
        expect(findSeason(seasons, '2026-09-01').id).toBe('2026-09-01');
    });

    it('findSeason gives a date after every season to the newest one', () => {
        const seasons = resolveSeasons(
            '2026-09-10',
            [{ name: 'Hiver', startsOn: '2026-10-01', endsOn: '2027-03-31' }],
            TODAY,
        );

        expect(findSeason(seasons, '2027-05-01').id).toBe('2026-10-01');
    });

    it('findSeason gives a date before every season to the oldest one', () => {
        const seasons = resolveSeasons(
            '2026-09-10',
            [{ name: 'Hiver', startsOn: '2026-10-01', endsOn: '2027-03-31' }],
            TODAY,
        );

        expect(findSeason(seasons, '2020-01-01').id).toBe('2026-09-01');
    });
});
