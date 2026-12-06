import { describe, expect, it, vi } from 'vitest';
import { In, Repository } from 'typeorm';
import { TrainingMatch } from 'src/entities/training-match.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingMatchRepository } from './training-match.repository';

function setupRepository() {
    const typeormRepo = {
        delete: vi.fn(async () => ({ affected: 2, raw: [] })),
        update: vi.fn(async () => ({ affected: 1, raw: [], generatedMaps: [] })),
        find: vi.fn(),
        manager: { createQueryBuilder: vi.fn() },
    };
    const repository = new TrainingMatchRepository(
        typeormRepo as unknown as Repository<TrainingMatch>,
    );
    return { repository, typeormRepo };
}

describe('TrainingMatchRepository.deletePendingInRound', () => {
    it('filters the status in the DELETE statement itself, byes excluded', async () => {
        const { repository, typeormRepo } = setupRepository();

        await repository.deletePendingInRound('round-1');

        // One conditional DELETE, nothing read first: a match moved to ENDED meanwhile survives.
        expect(typeormRepo.find).not.toHaveBeenCalled();
        expect(typeormRepo.delete).toHaveBeenCalledExactlyOnceWith({
            round: { id: 'round-1' },
            status: In([MatchStatus.PENDING, MatchStatus.ONGOING]),
            isBye: false,
        });
    });
});

describe('TrainingMatchRepository.validateEnded', () => {
    it('validates only the ENDED matches of the round', async () => {
        const { repository, typeormRepo } = setupRepository();

        await repository.validateEnded('round-1');

        expect(typeormRepo.update).toHaveBeenCalledExactlyOnceWith(
            { round: { id: 'round-1' }, status: MatchStatus.ENDED },
            { status: MatchStatus.VALIDATED },
        );
    });
});

describe('TrainingMatchRepository.hasPlayed', () => {
    it('asks one EXISTS query on the team memberships joined to the matches', async () => {
        const { repository, typeormRepo } = setupRepository();
        const builder = {
            innerJoin: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            getExists: vi.fn(async () => true),
        };
        typeormRepo.manager.createQueryBuilder.mockReturnValue(builder);

        await expect(repository.hasPlayed('p1')).resolves.toBe(true);

        expect(builder.innerJoin).toHaveBeenCalledWith(
            TrainingMatch,
            'match',
            'match.team_a_id = teamMember.team_id OR match.team_b_id = teamMember.team_id',
        );
        expect(builder.where).toHaveBeenCalledWith('teamMember.participant_id = :participantId', {
            participantId: 'p1',
        });
    });
});
