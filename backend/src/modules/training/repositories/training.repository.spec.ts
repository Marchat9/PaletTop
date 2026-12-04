import { TrainingClubRankingCache } from 'src/modules/training/services/training-club-ranking-cache.service';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { Repository } from 'typeorm';
import { Training } from 'src/entities/training.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingSessionStatus } from 'src/enum/training.enum';
import { TrainingRepository } from './training.repository';

interface QueryBuilderMock {
    loadRelationCountAndMap: Mock;
    addSelect: Mock;
    andWhere: Mock;
    orderBy: Mock;
    skip: Mock;
    take: Mock;
    getManyAndCount: Mock<() => Promise<[Training[], number]>>;
}

function training(id: string): Training {
    return { id, sessionsCount: 2, openSessionsCount: 1, membersCount: 6 } as unknown as Training;
}

function setup(items: Training[], countRows: unknown[]) {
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
    qb.getManyAndCount = vi.fn(async () => [items, items.length] as [Training[], number]);
    const typeormRepo = {
        createQueryBuilder: vi.fn(() => qb),
        query: vi.fn(async (_sql: string, _params: unknown[]) => countRows),
    };
    const repository = new TrainingRepository(
        typeormRepo as unknown as Repository<Training>,
        new TrainingClubRankingCache(),
    );
    return { repository, qb, typeormRepo };
}

describe('TrainingRepository.searchForAdmin', () => {
    it('loads the roster member count with the page', async () => {
        const { repository, qb } = setup([], []);

        await repository.searchForAdmin({ page: 1, pageSize: 20 });

        expect(qb.loadRelationCountAndMap).toHaveBeenCalledWith(
            'training.membersCount',
            'training.members',
        );
    });

    it('counts the sessions without the cancelled ones, as the detail page does', async () => {
        const { repository, qb } = setup([], []);

        await repository.searchForAdmin({ page: 1, pageSize: 20 });

        const relationCall = qb.loadRelationCountAndMap.mock.calls.find(
            (call) => call[0] === 'training.sessionsCount',
        );
        expect(relationCall?.slice(0, 3)).toEqual([
            'training.sessionsCount',
            'training.sessions',
            'countedSession',
        ]);
        const relationQb = { where: vi.fn() };
        relationQb.where.mockReturnValue(relationQb);
        relationCall?.[3](relationQb);
        expect(relationQb.where).toHaveBeenCalledWith('countedSession.status <> :cancelledStatus', {
            cancelledStatus: TrainingSessionStatus.CANCELLED,
        });

        // The sort column follows the same rule as the displayed count.
        const subQuery = {
            subQuery: vi.fn(),
            select: vi.fn(),
            from: vi.fn(),
            where: vi.fn(),
            andWhere: vi.fn(),
        };
        for (const method of ['subQuery', 'select', 'from', 'where', 'andWhere'] as const) {
            subQuery[method].mockReturnValue(subQuery);
        }
        const sortSelect = qb.addSelect.mock.calls.find((call) => call[1] === 'sessions_count');
        sortSelect?.[0](subQuery);
        expect(subQuery.andWhere).toHaveBeenCalledWith('s.status <> :cancelledStatus', {
            cancelledStatus: TrainingSessionStatus.CANCELLED,
        });
    });

    it('maps the grouped counts of the page, cancelled sessions left out, with defaults', async () => {
        const { repository, typeormRepo } = setup(
            [training('a'), training('b')],
            [{ id: 'a', validatedMatchesCount: 7, lastSessionDate: '2026-11-28T18:00:00.000Z' }],
        );

        const { items } = await repository.searchForAdmin({ page: 1, pageSize: 20 });

        expect(typeormRepo.query).toHaveBeenCalledTimes(1);
        const sql = String(typeormRepo.query.mock.calls[0][0]).replace(/\s+/g, ' ');
        expect(sql).toContain('WHERE training_id = ANY($1::uuid[]) AND status <> $2');
        expect(typeormRepo.query.mock.calls[0][1]).toEqual([
            ['a', 'b'],
            TrainingSessionStatus.CANCELLED,
            MatchStatus.VALIDATED,
        ]);
        expect(items[0]).toMatchObject({
            id: 'a',
            membersCount: 6,
            validatedMatchesCount: 7,
            lastSessionDate: new Date('2026-11-28T18:00:00.000Z'),
        });
        expect(items[1]).toMatchObject({
            id: 'b',
            validatedMatchesCount: 0,
            lastSessionDate: null,
        });
    });
});
