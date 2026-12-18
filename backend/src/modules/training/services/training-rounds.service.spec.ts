import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { TrainingRound } from 'src/entities/training-round.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingRoundStatus, TrainingSessionStatus } from 'src/enum/training.enum';
import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { TrainingRoundsService } from './training-rounds.service';

interface MatchSpec {
    id: string;
    status: MatchStatus;
    isBye?: boolean;
}

function round(
    roundNumber: number,
    matches: MatchSpec[],
    status = TrainingRoundStatus.OPEN,
): TrainingRound {
    return {
        id: `round-${roundNumber}`,
        roundNumber,
        status,
        matches: matches.map((match) => ({ isBye: false, teamA: { members: [] }, ...match })),
    } as unknown as TrainingRound;
}

function makeService(latest: TrainingRound | null, previous: TrainingRound | null = null) {
    const session = {
        id: 's1',
        code: '123456',
        status: TrainingSessionStatus.OPEN,
        training: { id: 'training-1' },
    };
    const roundRepoInTransaction = {
        delete: vi.fn(() => Promise.resolve()),
        update: vi.fn(() => Promise.resolve()),
    };
    const dataSource = {
        transaction: vi.fn((work: (manager: unknown) => Promise<void>) =>
            work({ getRepository: () => roundRepoInTransaction }),
        ),
    };
    const roundRepo = {
        findLatestBySession: vi.fn(() => Promise.resolve(latest)),
        findBySessionAndNumber: vi.fn(() => Promise.resolve(previous)),
    };
    const sessionRepo = { touchLastActivity: vi.fn(() => Promise.resolve()) };
    const leaderboardService = {
        getLeaderboardBySessionId: vi.fn(() => Promise.resolve([])),
        getClubLeaderboard: vi.fn(() => Promise.resolve([])),
    };
    const gateway = {
        emitRoundCancelled: vi.fn(),
        emitLeaderboardUpdated: vi.fn(),
        emitClubLeaderboardUpdated: vi.fn(),
    };
    const cache = new TrainingClubRankingCache();
    const invalidate = vi.spyOn(cache, 'invalidate');

    const service = new TrainingRoundsService(
        sessionRepo as never,
        roundRepo as never,
        { findWithAdminAuth: vi.fn(() => Promise.resolve(session)) } as never,
        leaderboardService as never,
        gateway as never,
        {} as never,
        dataSource as never,
        {} as never,
        cache,
    );
    return {
        service,
        roundRepoInTransaction,
        sessionRepo,
        leaderboardService,
        gateway,
        invalidate,
    };
}

describe('TrainingRoundsService.cancelLastRound', () => {
    it('deletes a round nobody has begun and reopens the previous one', async () => {
        const previous = round(
            1,
            [{ id: 'm0', status: MatchStatus.VALIDATED }],
            TrainingRoundStatus.CLOSED,
        );
        const latest = round(2, [
            { id: 'm1', status: MatchStatus.PENDING },
            { id: 'bye', status: MatchStatus.PENDING, isBye: true },
        ]);
        const ctx = makeService(latest, previous);

        const result = await ctx.service.cancelLastRound('123456', 'pw', false);

        expect(ctx.roundRepoInTransaction.delete).toHaveBeenCalledWith('round-2');
        expect(ctx.roundRepoInTransaction.update).toHaveBeenCalledWith('round-1', {
            status: TrainingRoundStatus.OPEN,
        });
        expect(result.roundNumber).toBe(2);
        expect(result.cancelledMatchIds).toEqual(['m1', 'bye']);
        expect(result.previousRound?.status).toBe(TrainingRoundStatus.OPEN);
        expect(ctx.gateway.emitRoundCancelled).toHaveBeenCalledWith('123456', result);
        // Nothing validated was lost: the leaderboards did not move.
        expect(ctx.invalidate).not.toHaveBeenCalled();
        expect(ctx.gateway.emitLeaderboardUpdated).not.toHaveBeenCalled();
    });

    it('cancels the first round without any previous round to reopen', async () => {
        const ctx = makeService(round(1, [{ id: 'm1', status: MatchStatus.PENDING }]));

        const result = await ctx.service.cancelLastRound('123456', 'pw', false);

        expect(ctx.roundRepoInTransaction.delete).toHaveBeenCalledWith('round-1');
        expect(ctx.roundRepoInTransaction.update).not.toHaveBeenCalled();
        expect(result.previousRound).toBeNull();
    });

    it('refuses a round with a begun match until the loss of its scores is confirmed', async () => {
        const latest = round(2, [
            { id: 'm1', status: MatchStatus.ONGOING },
            { id: 'm2', status: MatchStatus.PENDING },
        ]);
        const ctx = makeService(latest);

        await expect(ctx.service.cancelLastRound('123456', 'pw', false)).rejects.toBeInstanceOf(
            BadRequestException,
        );
        expect(ctx.roundRepoInTransaction.delete).not.toHaveBeenCalled();
        expect(ctx.gateway.emitRoundCancelled).not.toHaveBeenCalled();
    });

    it('cancels a round with validated matches once confirmed, and refreshes the leaderboards', async () => {
        const previous = round(
            1,
            [{ id: 'm0', status: MatchStatus.VALIDATED }],
            TrainingRoundStatus.CLOSED,
        );
        const latest = round(2, [
            { id: 'm1', status: MatchStatus.VALIDATED },
            { id: 'm2', status: MatchStatus.ONGOING },
        ]);
        const ctx = makeService(latest, previous);

        await ctx.service.cancelLastRound('123456', 'pw', true);

        expect(ctx.roundRepoInTransaction.delete).toHaveBeenCalledWith('round-2');
        // The club ranking is cached on the server: broadcasting alone would send the old one.
        expect(ctx.invalidate).toHaveBeenCalledWith('training-1');
        expect(ctx.leaderboardService.getLeaderboardBySessionId).toHaveBeenCalledWith('s1');
        expect(ctx.gateway.emitLeaderboardUpdated).toHaveBeenCalled();
        expect(ctx.gateway.emitClubLeaderboardUpdated).toHaveBeenCalled();
    });

    it('refuses when no round has been generated yet', async () => {
        const ctx = makeService(null);

        await expect(ctx.service.cancelLastRound('123456', 'pw', true)).rejects.toBeInstanceOf(
            BadRequestException,
        );
    });
});
