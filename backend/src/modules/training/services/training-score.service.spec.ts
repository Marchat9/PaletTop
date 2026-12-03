import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { TrainingMatch } from 'src/entities/training-match.entity';
import { TrainingSession } from 'src/entities/training-session.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingRoundStatus, TrainingSessionStatus } from 'src/enum/training.enum';
import { TrainingScoreService } from './training-score.service';

function makeService(
    match: TrainingMatch,
    status = TrainingSessionStatus.OPEN,
    othersValidated = false,
) {
    const session = {
        id: 'session-1',
        code: '1234',
        status,
        pointsPerGame: 13,
        training: { id: 'club-1' },
    } as unknown as TrainingSession;

    const gateway = {
        emitMatchUpdated: vi.fn(),
        emitLeaderboardUpdated: vi.fn(),
        emitClubLeaderboardUpdated: vi.fn(),
    };
    const leaderboardService = {
        getLeaderboardBySessionId: vi.fn(() => Promise.resolve([])),
        getClubLeaderboard: vi.fn(() => Promise.resolve([{ memberId: 'a' }])),
    };
    const matchRepo = {
        findByIdInSession: vi.fn(() => Promise.resolve(match)),
        save: vi.fn((rows: TrainingMatch[]) => Promise.resolve(rows)),
        areOthersValidatedInRound: vi.fn(() => Promise.resolve(othersValidated)),
    };

    const cache = new TrainingClubRankingCache();
    const invalidate = vi.spyOn(cache, 'invalidate');

    const service = new TrainingScoreService(
        matchRepo as never,
        { touchLastActivity: vi.fn() } as never,
        { findWithAdminAuth: vi.fn(() => Promise.resolve(session)) } as never,
        leaderboardService as never,
        gateway as never,
        cache,
    );

    return { service, gateway, leaderboardService, matchRepo, invalidate };
}

function match(overrides: Partial<TrainingMatch>): TrainingMatch {
    return {
        id: 'm1',
        status: MatchStatus.PENDING,
        isBye: false,
        scoreA: 0,
        scoreB: 0,
        startedAt: null,
        finishedAt: null,
        teamA: { members: [] },
        teamB: { members: [] },
        round: { id: 'r1', roundNumber: 2, status: TrainingRoundStatus.OPEN },
        ...overrides,
    } as unknown as TrainingMatch;
}

describe('TrainingScoreService.adminUpdateScore', () => {
    it('rediffuse le classement quand un score atteint la cible et valide le match', async () => {
        const { service, gateway } = makeService(match({ status: MatchStatus.ONGOING }));

        await service.adminUpdateScore('1234', 'm1', 'pwd', 13, 5);

        expect(gateway.emitLeaderboardUpdated).toHaveBeenCalledTimes(1);
    });

    // Reopening a validated match removes its points from the leaderboard: the broadcast has to
    // fire on the way out too, not only on the way in.
    it('rediffuse le classement quand une correction rouvre un match validé', async () => {
        const { service, gateway } = makeService(
            match({ status: MatchStatus.VALIDATED, scoreA: 13, scoreB: 5, finishedAt: new Date() }),
        );

        await service.adminUpdateScore('1234', 'm1', 'pwd', 10, 5);

        expect(gateway.emitLeaderboardUpdated).toHaveBeenCalledTimes(1);
    });

    it('ne rediffuse pas le classement pour une correction qui laisse le match en cours', async () => {
        const { service, gateway } = makeService(match({ status: MatchStatus.ONGOING }));

        await service.adminUpdateScore('1234', 'm1', 'pwd', 8, 5);

        expect(gateway.emitLeaderboardUpdated).not.toHaveBeenCalled();
    });
});

describe('TrainingScoreService club ranking cache', () => {
    it('drops the club ranking when a score validates the match', async () => {
        const { service, invalidate } = makeService(match({ status: MatchStatus.ONGOING }));

        await service.adminUpdateScore('1234', 'm1', 'pwd', 13, 5);

        expect(invalidate).toHaveBeenCalledWith('club-1');
    });

    it('drops it too when a correction reopens a validated match', async () => {
        const { service, invalidate } = makeService(
            match({ status: MatchStatus.VALIDATED, scoreA: 13, scoreB: 5, finishedAt: new Date() }),
        );

        await service.adminUpdateScore('1234', 'm1', 'pwd', 10, 5);

        expect(invalidate).toHaveBeenCalledWith('club-1');
    });

    it('keeps it while the match stays unvalidated: the ranking did not move', async () => {
        const { service, invalidate } = makeService(match({ status: MatchStatus.ONGOING }));

        await service.adminUpdateScore('1234', 'm1', 'pwd', 8, 5);

        expect(invalidate).not.toHaveBeenCalled();
    });
});

describe('TrainingScoreService club leaderboard broadcast', () => {
    it('broadcasts the club leaderboard once, when the last match of the round is validated', async () => {
        const { service, gateway, matchRepo } = makeService(
            match({ status: MatchStatus.ONGOING }),
            TrainingSessionStatus.OPEN,
            true,
        );

        await service.adminUpdateScore('1234', 'm1', 'pwd', 13, 5);

        expect(matchRepo.areOthersValidatedInRound).toHaveBeenCalledWith('r1', 'm1');
        expect(gateway.emitClubLeaderboardUpdated).toHaveBeenCalledTimes(1);
        expect(gateway.emitClubLeaderboardUpdated).toHaveBeenCalledWith('1234', [
            { memberId: 'a' },
        ]);
    });

    it('does not compute it while other matches of the round are still played', async () => {
        const { service, gateway, leaderboardService } = makeService(
            match({ status: MatchStatus.ONGOING }),
        );

        await service.adminUpdateScore('1234', 'm1', 'pwd', 13, 5);

        expect(leaderboardService.getClubLeaderboard).not.toHaveBeenCalled();
        expect(gateway.emitClubLeaderboardUpdated).not.toHaveBeenCalled();
    });

    it('broadcasts it again when a correction changes a match of a finished round', async () => {
        const validated = { status: MatchStatus.VALIDATED, scoreA: 13, scoreB: 5 };
        const corrected = makeService(match(validated), TrainingSessionStatus.OPEN, true);
        const reopened = makeService(match(validated), TrainingSessionStatus.OPEN, true);

        await corrected.service.adminUpdateScore('1234', 'm1', 'pwd', 13, 9);
        await reopened.service.adminUpdateScore('1234', 'm1', 'pwd', 10, 5);

        expect(corrected.gateway.emitClubLeaderboardUpdated).toHaveBeenCalledTimes(1);
        expect(reopened.gateway.emitClubLeaderboardUpdated).toHaveBeenCalledTimes(1);
    });

    it('keeps the score saved when the club leaderboard cannot be computed', async () => {
        const { service, gateway, leaderboardService } = makeService(
            match({ status: MatchStatus.ONGOING }),
            TrainingSessionStatus.OPEN,
            true,
        );
        leaderboardService.getClubLeaderboard.mockRejectedValue(new Error('db down'));

        await expect(service.adminUpdateScore('1234', 'm1', 'pwd', 13, 5)).resolves.toMatchObject({
            scoreA: 13,
        });
        expect(gateway.emitClubLeaderboardUpdated).not.toHaveBeenCalled();
    });
});

describe('TrainingScoreService.adminUpdateScore on a closed round', () => {
    it('refuses to reopen a match of a closed round, but accepts a final correction', async () => {
        const validated = {
            status: MatchStatus.VALIDATED,
            scoreA: 13,
            scoreB: 5,
            round: { status: TrainingRoundStatus.CLOSED },
        } as unknown as Partial<TrainingMatch>;

        const reopened = makeService(match(validated));
        await expect(reopened.service.adminUpdateScore('1234', 'm1', 'pw', 5, 5)).rejects.toThrow(
            'round est clôturé',
        );

        const corrected = makeService(match(validated));
        await expect(
            corrected.service.adminUpdateScore('1234', 'm1', 'pw', 13, 7),
        ).resolves.toMatchObject({ scoreA: 13, scoreB: 7 });
    });
});

describe('TrainingScoreService.adminUpdateScore on a closed session', () => {
    it('refuses any correction: the results of a closed session are final', async () => {
        const { service, gateway } = makeService(
            match({ status: MatchStatus.VALIDATED, scoreA: 13, scoreB: 5 }),
            TrainingSessionStatus.CLOSED,
        );

        await expect(service.adminUpdateScore('1234', 'm1', 'pw', 13, 7)).rejects.toThrow(
            'Cette séance est clôturée.',
        );
        expect(gateway.emitMatchUpdated).not.toHaveBeenCalled();
    });
});

describe('TrainingScoreService.updateScore against a stale score', () => {
    function setupPlayer(
        found: TrainingMatch,
        updated: boolean,
        latest: TrainingMatch = found,
        status = TrainingSessionStatus.OPEN,
    ) {
        const session = {
            id: 'session-1',
            code: '1234',
            status,
            pointsPerGame: 13,
        } as unknown as TrainingSession;
        const matchRepo = {
            findByIdInSession: vi.fn().mockResolvedValueOnce(found).mockResolvedValue(latest),
            updateIfStatus: vi.fn(() => Promise.resolve(updated)),
            areOthersValidatedInRound: vi.fn(() => Promise.resolve(false)),
        };
        const service = new TrainingScoreService(
            matchRepo as never,
            {
                findByCodeOrThrow: vi.fn(() => Promise.resolve(session)),
                touchLastActivity: vi.fn(),
            } as never,
            {} as never,
            { getLeaderboardBySessionId: vi.fn(() => Promise.resolve([])) } as never,
            { emitMatchUpdated: vi.fn(), emitLeaderboardUpdated: vi.fn() } as never,
            new TrainingClubRankingCache(),
        );
        return { service, matchRepo };
    }

    const playerMatch = (scoreA: number, scoreB: number, status = MatchStatus.ONGOING) =>
        match({
            status,
            scoreA,
            scoreB,
            teamA: { members: [{ participant: { code: '1111' } }] },
        } as unknown as Partial<TrainingMatch>);

    it('writes the score only if it is still the one the player started from', async () => {
        const { service, matchRepo } = setupPlayer(playerMatch(4, 2), true);

        await service.updateScore('1234', 'm1', '1111', 4, 3, { scoreA: 4, scoreB: 2 });

        expect(matchRepo.updateIfStatus).toHaveBeenCalledWith(
            'm1',
            expect.anything(),
            expect.objectContaining({ scoreA: 4, scoreB: 3 }),
            { scoreA: 4, scoreB: 2 },
        );
    });

    it("refuses a score based on an outdated one, without erasing the opponent's points", async () => {
        const { service, matchRepo } = setupPlayer(playerMatch(7, 2), true);

        await expect(
            service.updateScore('1234', 'm1', '1111', 4, 3, { scoreA: 4, scoreB: 2 }),
        ).rejects.toThrow(ConflictException);
        expect(matchRepo.updateIfStatus).not.toHaveBeenCalled();
    });

    it('refuses it too when the opponent scores between the read and the write', async () => {
        const { service } = setupPlayer(playerMatch(4, 2), false, playerMatch(5, 2));

        await expect(
            service.updateScore('1234', 'm1', '1111', 4, 3, { scoreA: 4, scoreB: 2 }),
        ).rejects.toThrow(ConflictException);
    });

    it('keeps the validated message when the match was validated meanwhile', async () => {
        const { service } = setupPlayer(
            playerMatch(4, 2),
            false,
            playerMatch(13, 2, MatchStatus.VALIDATED),
        );

        await expect(
            service.updateScore('1234', 'm1', '1111', 4, 3, { scoreA: 4, scoreB: 2 }),
        ).rejects.toThrow("Le match vient d'être validé");
    });

    it('writes as before for a client that sends no previous score', async () => {
        const { service, matchRepo } = setupPlayer(playerMatch(7, 2), true);

        await service.updateScore('1234', 'm1', '1111', 4, 3);

        expect(matchRepo.updateIfStatus).toHaveBeenCalledWith(
            'm1',
            expect.anything(),
            expect.anything(),
            null,
        );
    });

    const endedMatch = () =>
        match({
            status: MatchStatus.ENDED,
            scoreA: 13,
            scoreB: 9,
            teamA: { members: [{ participant: { code: '1111' } }] },
            teamB: { members: [{ participant: { code: '2222' } }] },
        } as unknown as Partial<TrainingMatch>);

    it('refuses to validate a score the player never saw', async () => {
        const { service, matchRepo } = setupPlayer(endedMatch(), true);

        await expect(
            service.validateMatch('1234', 'm1', '1111', '2222', { scoreA: 12, scoreB: 9 }),
        ).rejects.toThrow(ConflictException);
        expect(matchRepo.updateIfStatus).not.toHaveBeenCalled();
    });

    it('validates the score seen by the player, only if it is still the saved one', async () => {
        const { service, matchRepo } = setupPlayer(endedMatch(), true);

        await service.validateMatch('1234', 'm1', '1111', '2222', { scoreA: 13, scoreB: 9 });

        expect(matchRepo.updateIfStatus).toHaveBeenCalledWith(
            'm1',
            [MatchStatus.ENDED],
            expect.objectContaining({ status: MatchStatus.VALIDATED }),
            { scoreA: 13, scoreB: 9 },
        );
    });

    it('refuses as stale a validation whose score changes between the read and the write', async () => {
        const changed = { ...endedMatch(), scoreB: 10 } as TrainingMatch;
        const { service } = setupPlayer(endedMatch(), false, changed);

        await expect(
            service.validateMatch('1234', 'm1', '1111', '2222', { scoreA: 13, scoreB: 9 }),
        ).rejects.toThrow(ConflictException);
    });

    it('refuses a validation once the session is closed: its results are final', async () => {
        const ended = endedMatch();
        const { service, matchRepo } = setupPlayer(
            ended,
            true,
            ended,
            TrainingSessionStatus.CLOSED,
        );

        await expect(
            service.validateMatch('1234', 'm1', '1111', '2222', { scoreA: 13, scoreB: 9 }),
        ).rejects.toThrow('Cette séance est clôturée.');
        expect(matchRepo.updateIfStatus).not.toHaveBeenCalled();
    });

    it('keeps the already validated message when the other team validated first', async () => {
        const validated = { ...endedMatch(), status: MatchStatus.VALIDATED } as TrainingMatch;
        const { service } = setupPlayer(endedMatch(), false, validated);

        await expect(
            service.validateMatch('1234', 'm1', '1111', '2222', { scoreA: 13, scoreB: 9 }),
        ).rejects.toThrow('Le match a déjà été validé');
    });
});
