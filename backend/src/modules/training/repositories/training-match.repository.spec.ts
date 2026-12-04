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
