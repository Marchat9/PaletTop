import { TrainingClubRankingCache } from 'src/modules/training/services/training-club-ranking-cache.service';
import { describe, expect, it, vi } from 'vitest';
import { Repository } from 'typeorm';
import { TrainingSession } from 'src/entities/training-session.entity';
import { TrainingSessionRepository } from './training-session.repository';

describe('TrainingSessionRepository.findStatsByTraining', () => {
    it('counts each person once: a member by member id, a guest by trimmed lower-case name', async () => {
        const typeormRepo = { query: vi.fn(async (_sql: string, _params: unknown[]) => []) };
        const repository = new TrainingSessionRepository(
            typeormRepo as unknown as Repository<TrainingSession>,
            new TrainingClubRankingCache(),
        );

        await repository.findStatsByTraining('training-1');

        const sql = String(typeormRepo.query.mock.calls[0][0]).replace(/\s+/g, ' ');
        expect(sql).toContain(
            "COUNT(DISTINCT COALESCE('member:' || p.member_id::text, 'guest:' || lower(btrim(p.name))))",
        );
    });
});

describe('TrainingSessionRepository season queries', () => {
    /** A query builder that records its conditions and answers with `raw`. */
    function setup(raw: { rows?: { id: string }[]; row?: { day: string | null } }) {
        const conditions: { sql: string; params?: Record<string, unknown> }[] = [];
        const builder = {
            select: vi.fn().mockReturnThis(),
            where: vi.fn((sql: string, params?: Record<string, unknown>) => {
                conditions.push({ sql, params });
                return builder;
            }),
            andWhere: vi.fn((sql: string, params?: Record<string, unknown>) => {
                conditions.push({ sql, params });
                return builder;
            }),
            getRawMany: vi.fn(async () => raw.rows ?? []),
            getRawOne: vi.fn(async () => raw.row),
        };
        const typeormRepo = { createQueryBuilder: vi.fn(() => builder) };
        const repository = new TrainingSessionRepository(
            typeormRepo as unknown as Repository<TrainingSession>,
            new TrainingClubRankingCache(),
        );
        return { repository, conditions };
    }

    const leavesCancelledOut = (conditions: { sql: string; params?: Record<string, unknown> }[]) =>
        conditions.some(
            (condition) =>
                condition.sql === 'session.status != :cancelled' &&
                condition.params?.cancelled === 'CANCELLED',
        );

    it('leaves cancelled sessions out of the sessions of a period', async () => {
        const { repository, conditions } = setup({ rows: [{ id: 's1' }] });

        const ids = await repository.findIdsByTrainingBetween('training-1', '2026-09-01', null);

        expect(ids).toEqual(['s1']);
        expect(leavesCancelledOut(conditions)).toBe(true);
    });

    it('leaves out the sessions that do not count in stats', async () => {
        const { repository, conditions } = setup({ rows: [{ id: 's1' }] });

        await repository.findIdsByTrainingBetween('training-1', null, null);

        expect(conditions.some((c) => c.sql === 'session.counts_in_stats = true')).toBe(true);
    });

    it('still counts an excluded session as the first session day', async () => {
        const { repository, conditions } = setup({ row: { day: '2026-10-05' } });

        await repository.findFirstDayByTraining('training-1');

        expect(conditions.some((c) => c.sql.includes('counts_in_stats'))).toBe(false);
    });

    it('leaves cancelled sessions out of the first session day', async () => {
        const { repository, conditions } = setup({ row: { day: '2026-10-05' } });

        const day = await repository.findFirstDayByTraining('training-1');

        expect(day).toBe('2026-10-05');
        expect(leavesCancelledOut(conditions)).toBe(true);
    });
});
