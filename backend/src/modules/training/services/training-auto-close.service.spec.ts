import { describe, expect, it, vi } from 'vitest';
import { TrainingRound } from 'src/entities/training-round.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingRoundStatus } from 'src/enum/training.enum';
import { TrainingAutoCloseService } from './training-auto-close.service';

// The rollback itself is done by the database; here @Transactional() just runs the method.
vi.mock('typeorm-transactional', () => ({
    Transactional: () => () => undefined,
}));

function round(statuses: MatchStatus[], status = TrainingRoundStatus.OPEN): TrainingRound {
    return {
        id: 'round-1',
        roundNumber: 1,
        status,
        matches: statuses.map((matchStatus) => ({ isBye: false, status: matchStatus })),
    } as unknown as TrainingRound;
}

function makeService(latestRound: TrainingRound | null, deletesRound = true) {
    const sessionRepo = {
        findExpiredOpen: vi.fn(() => Promise.resolve([{ id: 's1', code: '123456' }])),
        closeMany: vi.fn((_ids: string[]) => Promise.resolve()),
        findAllByIdsWithRelations: vi.fn(() => Promise.resolve([])),
    };
    const roundRepo = {
        findLatestBySession: vi.fn(() => Promise.resolve(latestRound)),
        closeRound: vi.fn(() => Promise.resolve()),
        deleteRoundIfUnstarted: vi.fn(() => Promise.resolve(deletesRound)),
    };
    const service = new TrainingAutoCloseService(
        {
            get: vi.fn(() =>
                Promise.resolve({ enabled: false, cronExpression: '', idleHours: 24 }),
            ),
        } as never,
        {} as never,
        sessionRepo as never,
        { emitSessionUpdatedFrom: vi.fn() } as never,
        roundRepo as never,
    );
    return { service, sessionRepo, roundRepo };
}

describe('TrainingAutoCloseService', () => {
    it('closes the round in progress with the idle session when all its matches are validated', async () => {
        const { service, sessionRepo, roundRepo } = makeService(
            round([MatchStatus.VALIDATED, MatchStatus.VALIDATED]),
        );

        await service.runAutoClose();

        expect(sessionRepo.closeMany).toHaveBeenCalledWith(['s1']);
        expect(roundRepo.closeRound).toHaveBeenCalledWith('round-1');
    });

    it('leaves the session and its round open while a match is not validated', async () => {
        const { service, sessionRepo, roundRepo } = makeService(
            round([MatchStatus.VALIDATED, MatchStatus.ENDED]),
        );

        await service.runAutoClose();

        expect(sessionRepo.closeMany).not.toHaveBeenCalled();
        expect(roundRepo.closeRound).not.toHaveBeenCalled();
    });

    it('deletes a round no match of which has begun and closes the idle session', async () => {
        const { service, sessionRepo, roundRepo } = makeService(
            round([MatchStatus.PENDING, MatchStatus.PENDING]),
        );

        await service.runAutoClose();

        expect(roundRepo.deleteRoundIfUnstarted).toHaveBeenCalledWith('round-1');
        expect(roundRepo.closeRound).not.toHaveBeenCalled();
        expect(sessionRepo.closeMany).toHaveBeenCalledWith(['s1']);
    });

    it('does not count a bye as a begun match when it looks for an abandoned round', async () => {
        const abandoned = {
            ...round([MatchStatus.PENDING]),
            matches: [
                { isBye: false, status: MatchStatus.PENDING },
                { isBye: true, status: MatchStatus.VALIDATED },
            ],
        } as unknown as TrainingRound;
        const { service, sessionRepo, roundRepo } = makeService(abandoned);

        await service.runAutoClose();

        expect(roundRepo.deleteRoundIfUnstarted).toHaveBeenCalledWith('round-1');
        expect(sessionRepo.closeMany).toHaveBeenCalledWith(['s1']);
    });

    it.each([
        ['a match is ongoing', [MatchStatus.PENDING, MatchStatus.ONGOING]],
        ['a score is entered but not validated', [MatchStatus.PENDING, MatchStatus.ENDED]],
    ])('keeps the round and the session open when %s', async (_label, statuses) => {
        const { service, sessionRepo, roundRepo } = makeService(round(statuses));

        await service.runAutoClose();

        expect(roundRepo.deleteRoundIfUnstarted).not.toHaveBeenCalled();
        expect(sessionRepo.closeMany).not.toHaveBeenCalled();
    });

    it('leaves the session open when a match began after the round was read', async () => {
        const { service, sessionRepo } = makeService(round([MatchStatus.PENDING]), false);

        await service.runAutoClose();

        expect(sessionRepo.closeMany).not.toHaveBeenCalled();
    });

    it('closes the session when all its rounds are already closed', async () => {
        const { service, sessionRepo, roundRepo } = makeService(
            round([MatchStatus.VALIDATED], TrainingRoundStatus.CLOSED),
        );

        await service.runAutoClose();

        expect(sessionRepo.closeMany).toHaveBeenCalledWith(['s1']);
        expect(roundRepo.closeRound).not.toHaveBeenCalled();
    });

    it('closes a session without round', async () => {
        const { service, sessionRepo, roundRepo } = makeService(null);

        await service.runAutoClose();

        expect(sessionRepo.closeMany).toHaveBeenCalledWith(['s1']);
        expect(roundRepo.closeRound).not.toHaveBeenCalled();
    });

    // Each session is closed in its own transaction: one failing is rolled back alone.
    it('still closes the other sessions when one of them fails, and does not announce it', async () => {
        const { service, sessionRepo } = makeService(null);
        sessionRepo.findExpiredOpen.mockResolvedValue([
            { id: 's1', code: '111111' },
            { id: 's2', code: '222222' },
        ]);
        sessionRepo.closeMany.mockImplementation((ids: string[]) =>
            ids[0] === 's1' ? Promise.reject(new Error('db down')) : Promise.resolve(),
        );

        await service.runAutoClose();

        expect(sessionRepo.closeMany).toHaveBeenCalledWith(['s2']);
        expect(sessionRepo.findAllByIdsWithRelations).toHaveBeenCalledWith(['s2']);
    });
});
