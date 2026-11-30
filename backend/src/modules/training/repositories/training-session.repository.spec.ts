import { describe, expect, it, vi } from 'vitest';
import { Repository } from 'typeorm';
import { TrainingSession } from 'src/entities/training-session.entity';
import { TrainingSessionRepository } from './training-session.repository';

describe('TrainingSessionRepository.findStatsByTraining', () => {
    it('counts each person once: a member by member id, a guest by trimmed lower-case name', async () => {
        const typeormRepo = { query: vi.fn(async (_sql: string, _params: unknown[]) => []) };
        const repository = new TrainingSessionRepository(
            typeormRepo as unknown as Repository<TrainingSession>,
        );

        await repository.findStatsByTraining('training-1');

        const sql = String(typeormRepo.query.mock.calls[0][0]).replace(/\s+/g, ' ');
        expect(sql).toContain(
            "COUNT(DISTINCT COALESCE('member:' || p.member_id::text, 'guest:' || lower(btrim(p.name))))",
        );
    });
});
