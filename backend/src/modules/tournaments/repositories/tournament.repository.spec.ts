import { describe, expect, it, vi, type Mock } from 'vitest';
import { Repository } from 'typeorm';
import { Tournament } from 'src/entities/tournament.entity';
import { MatchStatus, TournamentStatus } from 'src/enum/status.enum';
import { CompetitionMode } from 'src/enum/tounament.enum';
import { TournamentRepository } from './tournament.repository';

interface QueryBuilderMock {
    loadRelationCountAndMap: Mock;
    addSelect: Mock;
    andWhere: Mock;
    orderBy: Mock;
    skip: Mock;
    take: Mock;
    getManyAndCount: Mock<() => Promise<[Tournament[], number]>>;
}

function tournament(id: string): Tournament {
    return { id, teamsCount: 4 } as unknown as Tournament;
}

function setup(items: Tournament[], countRows: unknown[]) {
    const qb = {} as QueryBuilderMock;
    for (const method of [
        'loadRelationCountAndMap',
        'addSelect',
        'andWhere',
        'orderBy',
        'skip',
        'take',
    ] as const) {
        qb[method] = vi.fn(() => qb);
    }
    qb.getManyAndCount = vi.fn(async () => [items, items.length] as [Tournament[], number]);
    const typeormRepo = {
        createQueryBuilder: vi.fn(() => qb),
        query: vi.fn(async (_sql: string, _params: unknown[]) => countRows),
    };
    const repository = new TournamentRepository(typeormRepo as unknown as Repository<Tournament>);
    return { repository, qb, typeormRepo };
}

describe('TournamentRepository.searchForAdmin', () => {
    it('filters on the competition mode when one is given', async () => {
        const { repository, qb } = setup([], []);

        await repository.searchForAdmin({ page: 1, pageSize: 20, mode: CompetitionMode.UP_DOWN });

        expect(qb.andWhere).toHaveBeenCalledWith(
            'tournament.configuration.competitionMode = :mode',
            { mode: CompetitionMode.UP_DOWN },
        );
    });

    it('does not filter on the mode without one, nor query the counts of an empty page', async () => {
        const { repository, qb, typeormRepo } = setup([], []);

        await repository.searchForAdmin({ page: 1, pageSize: 20, status: TournamentStatus.ACTIVE });

        expect(qb.andWhere).toHaveBeenCalledTimes(1);
        expect(qb.andWhere).toHaveBeenCalledWith('tournament.status = :status', {
            status: TournamentStatus.ACTIVE,
        });
        expect(typeormRepo.query).not.toHaveBeenCalled();
    });

    it('maps the grouped counts of the page, with zero and null for a tournament without row', async () => {
        const { repository, typeormRepo } = setup(
            [tournament('t1'), tournament('t2')],
            [
                {
                    id: 't1',
                    validatedMatchesCount: 3,
                    totalMatchesCount: 5,
                    awaitingValidation: true,
                    lastActivityAt: '2026-11-30T14:00:00.000Z',
                },
            ],
        );

        const { items, total } = await repository.searchForAdmin({ page: 1, pageSize: 20 });

        // One grouped query for the whole page.
        expect(typeormRepo.query).toHaveBeenCalledTimes(1);
        expect(typeormRepo.query.mock.calls[0][1]).toEqual([
            ['t1', 't2'],
            MatchStatus.VALIDATED,
            MatchStatus.PENDING,
            MatchStatus.ONGOING,
        ]);
        // Same current round as the dashboard, to tell a round waiting for its validation.
        expect(String(typeormRepo.query.mock.calls[0][0])).toContain('AS "awaitingValidation"');
        expect(total).toBe(2);
        expect(items[0]).toMatchObject({
            id: 't1',
            teamsCount: 4,
            validatedMatchesCount: 3,
            totalMatchesCount: 5,
            awaitingValidation: true,
            lastActivityAt: new Date('2026-11-30T14:00:00.000Z'),
        });
        expect(items[1]).toMatchObject({
            id: 't2',
            validatedMatchesCount: 0,
            totalMatchesCount: 0,
            awaitingValidation: false,
            lastActivityAt: null,
        });
    });
});

describe('TournamentRepository.findByCode', () => {
    it('looks the tournament up by code without loading its eager teams', async () => {
        const found = { id: 't1', code: 'ABC' } as unknown as Tournament;
        const typeormRepo = { findOne: vi.fn(async () => found) };
        const repository = new TournamentRepository(
            typeormRepo as unknown as Repository<Tournament>,
        );

        await expect(repository.findByCode('ABC')).resolves.toBe(found);
        expect(typeormRepo.findOne).toHaveBeenCalledWith({
            where: { code: 'ABC' },
            loadEagerRelations: false,
        });
    });

    it('returns null for an unknown code', async () => {
        const typeormRepo = { findOne: vi.fn(async () => null) };
        const repository = new TournamentRepository(
            typeormRepo as unknown as Repository<Tournament>,
        );

        await expect(repository.findByCode('NOPE')).resolves.toBeNull();
    });
});
