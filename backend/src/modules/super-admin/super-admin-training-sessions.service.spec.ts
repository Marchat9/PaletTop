import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi, type Mock, type MockInstance } from 'vitest';
import { TrainingMatch } from 'src/entities/training-match.entity';
import { TrainingRound } from 'src/entities/training-round.entity';
import { TrainingSession } from 'src/entities/training-session.entity';
import { MatchStatus } from 'src/enum/status.enum';
import {
    PendingMatchesStrategy,
    TrainingRoundStatus,
    TrainingSessionClosedBy,
    TrainingSessionStatus,
} from 'src/enum/training.enum';
import { TrainingClubRankingCache } from 'src/modules/training/services/training-club-ranking-cache.service';
import { TrainingSessionClosingState } from 'src/modules/training/repositories/training-session.repository';
import { SuperAdminTrainingSessionsService } from './super-admin-training-sessions.service';

// The rollback itself is done by the database; here @Transactional() just runs the method.
vi.mock('typeorm-transactional', () => ({
    Transactional: () => () => undefined,
}));

const SESSION_ID = '33333333-3333-4333-8333-333333333333';
const ROUND_ID = 'round-1';
const CLOSED_AT = new Date('2026-11-20T20:00:00Z');

interface SessionRepoMock {
    findAllByIdsWithRelations: Mock<(ids: string[]) => Promise<TrainingSession[]>>;
    closeOpenSession: Mock<
        (sessionId: string, closedAt: Date, closedBy: TrainingSessionClosedBy) => Promise<boolean>
    >;
    updateClosingState: Mock<
        (sessionId: string, state: TrainingSessionClosingState) => Promise<void>
    >;
}

interface RoundRepoMock {
    findLatestBySession: Mock<(sessionId: string) => Promise<TrainingRound | null>>;
    closeRound: Mock<(roundId: string) => Promise<void>>;
    deleteRound: Mock<(roundId: string) => Promise<void>>;
    reopenRound: Mock<(roundId: string) => Promise<void>>;
}

interface MatchRepoMock {
    validateEnded: Mock<(roundId: string) => Promise<void>>;
    deletePendingInRound: Mock<(roundId: string) => Promise<void>>;
}

interface GatewayMock {
    emitSessionUpdatedFrom: Mock<(session: TrainingSession) => void>;
}

interface Setup {
    service: SuperAdminTrainingSessionsService;
    session: TrainingSession;
    sessionRepo: SessionRepoMock;
    roundRepo: RoundRepoMock;
    matchRepo: MatchRepoMock;
    gateway: GatewayMock;
    invalidate: MockInstance<TrainingClubRankingCache['invalidate']>;
}

interface SetupOptions {
    session?: Partial<TrainingSession> | null;
    round?: TrainingRound | null;
}

function match(status: MatchStatus, isBye = false): TrainingMatch {
    return { id: `match-${status}`, status, isBye } as TrainingMatch;
}

function round(status: TrainingRoundStatus, matches: TrainingMatch[] = []): TrainingRound {
    return { id: ROUND_ID, roundNumber: 3, status, matches } as TrainingRound;
}

function setup({
    session: sessionOverrides = {},
    round: latestRound = null,
}: SetupOptions = {}): Setup {
    const session = {
        id: SESSION_ID,
        code: 'S-77QA',
        status: TrainingSessionStatus.OPEN,
        closedAt: null,
        closedBy: null,
        cancelledFromStatus: null,
        cancelledFromClosedBy: null,
        lastActivityAt: new Date('2026-11-20T19:00:00Z'),
        training: { id: 'training-1', code: 'CLUB-1' },
        participants: [],
        teams: [],
        ...sessionOverrides,
    } as unknown as TrainingSession;
    const sessionRepo: SessionRepoMock = {
        findAllByIdsWithRelations: vi.fn(async () => (sessionOverrides === null ? [] : [session])),
        closeOpenSession: vi.fn(async () => true),
        updateClosingState: vi.fn(async () => undefined),
    };
    const roundRepo: RoundRepoMock = {
        findLatestBySession: vi.fn(async () => latestRound),
        closeRound: vi.fn(async () => undefined),
        deleteRound: vi.fn(async () => undefined),
        reopenRound: vi.fn(async () => undefined),
    };
    const matchRepo: MatchRepoMock = {
        validateEnded: vi.fn(async () => undefined),
        deletePendingInRound: vi.fn(async () => undefined),
    };
    const gateway: GatewayMock = { emitSessionUpdatedFrom: vi.fn() };
    const cache = new TrainingClubRankingCache();
    const invalidate = vi.spyOn(cache, 'invalidate');
    const service = new SuperAdminTrainingSessionsService(
        sessionRepo as never,
        roundRepo as never,
        matchRepo as never,
        gateway as never,
        cache,
    );
    return { service, session, sessionRepo, roundRepo, matchRepo, gateway, invalidate };
}

function expectNoWrite({ sessionRepo, roundRepo, matchRepo, gateway }: Setup): void {
    expect(sessionRepo.closeOpenSession).not.toHaveBeenCalled();
    expect(sessionRepo.updateClosingState).not.toHaveBeenCalled();
    expect(roundRepo.closeRound).not.toHaveBeenCalled();
    expect(roundRepo.deleteRound).not.toHaveBeenCalled();
    expect(roundRepo.reopenRound).not.toHaveBeenCalled();
    expect(matchRepo.validateEnded).not.toHaveBeenCalled();
    expect(matchRepo.deletePendingInRound).not.toHaveBeenCalled();
    expect(gateway.emitSessionUpdatedFrom).not.toHaveBeenCalled();
}

describe('SuperAdminTrainingSessionsService.forceClose', () => {
    it('forceClose KEEP_SCORED validates ended matches, deletes pending ones and closes round and session with SUPER_ADMIN', async () => {
        const ctx = setup({
            round: round(TrainingRoundStatus.OPEN, [
                match(MatchStatus.ENDED),
                match(MatchStatus.PENDING),
            ]),
        });

        await ctx.service.forceClose(SESSION_ID, PendingMatchesStrategy.KEEP_SCORED);

        expect(ctx.matchRepo.validateEnded).toHaveBeenCalledWith(ROUND_ID);
        expect(ctx.matchRepo.deletePendingInRound).toHaveBeenCalledWith(ROUND_ID);
        expect(ctx.roundRepo.closeRound).toHaveBeenCalledWith(ROUND_ID);
        expect(ctx.roundRepo.deleteRound).not.toHaveBeenCalled();
        expect(ctx.sessionRepo.closeOpenSession).toHaveBeenCalledWith(
            SESSION_ID,
            expect.any(Date),
            TrainingSessionClosedBy.SUPER_ADMIN,
        );
        expect(ctx.session.status).toBe(TrainingSessionStatus.CLOSED);
        expect(ctx.session.closedBy).toBe(TrainingSessionClosedBy.SUPER_ADMIN);
    });

    it('forceClose DROP_ROUND deletes the open round then closes the session', async () => {
        const ctx = setup({
            round: round(TrainingRoundStatus.OPEN, [match(MatchStatus.ONGOING)]),
        });

        await ctx.service.forceClose(SESSION_ID, PendingMatchesStrategy.DROP_ROUND);

        expect(ctx.roundRepo.deleteRound).toHaveBeenCalledWith(ROUND_ID);
        expect(ctx.roundRepo.closeRound).not.toHaveBeenCalled();
        expect(ctx.matchRepo.validateEnded).not.toHaveBeenCalled();
        expect(ctx.matchRepo.deletePendingInRound).not.toHaveBeenCalled();
        expect(ctx.sessionRepo.closeOpenSession).toHaveBeenCalledWith(
            SESSION_ID,
            expect.any(Date),
            TrainingSessionClosedBy.SUPER_ADMIN,
        );
    });

    it('forceClose without open round only closes the session', async () => {
        const ctx = setup({ round: round(TrainingRoundStatus.CLOSED) });

        await ctx.service.forceClose(SESSION_ID, PendingMatchesStrategy.KEEP_SCORED);

        expect(ctx.roundRepo.closeRound).not.toHaveBeenCalled();
        expect(ctx.roundRepo.deleteRound).not.toHaveBeenCalled();
        expect(ctx.matchRepo.validateEnded).not.toHaveBeenCalled();
        expect(ctx.matchRepo.deletePendingInRound).not.toHaveBeenCalled();
        expect(ctx.sessionRepo.closeOpenSession).toHaveBeenCalledOnce();
    });

    it('forceClose fails when the session was cancelled meanwhile, so the transaction rolls back', async () => {
        const ctx = setup({
            round: round(TrainingRoundStatus.OPEN, [match(MatchStatus.ENDED)]),
        });
        ctx.sessionRepo.closeOpenSession.mockResolvedValue(false);

        await expect(
            ctx.service.forceClose(SESSION_ID, PendingMatchesStrategy.KEEP_SCORED),
        ).rejects.toThrow(new BadRequestException('Seule une séance ouverte peut être clôturée.'));
        expect(ctx.session.status).toBe(TrainingSessionStatus.OPEN);
        expect(ctx.gateway.emitSessionUpdatedFrom).not.toHaveBeenCalled();
        expect(ctx.invalidate).not.toHaveBeenCalled();
    });

    it('forceClose refuses a closed session', async () => {
        const ctx = setup({
            session: { status: TrainingSessionStatus.CLOSED, closedAt: CLOSED_AT },
        });

        await expect(
            ctx.service.forceClose(SESSION_ID, PendingMatchesStrategy.KEEP_SCORED),
        ).rejects.toThrow(new BadRequestException('Seule une séance ouverte peut être clôturée.'));
        expectNoWrite(ctx);
    });

    it('forceClose refuses an unknown session', async () => {
        const ctx = setup({ session: null });

        await expect(
            ctx.service.forceClose(SESSION_ID, PendingMatchesStrategy.KEEP_SCORED),
        ).rejects.toThrow(new NotFoundException('Séance introuvable.'));
        expectNoWrite(ctx);
    });
});

describe('SuperAdminTrainingSessionsService.cancel', () => {
    it('cancel refuses a wrong code', async () => {
        const ctx = setup();

        await expect(ctx.service.cancel(SESSION_ID, 'S-77QB')).rejects.toThrow(
            new BadRequestException('Le code saisi ne correspond pas à la séance.'),
        );
        expectNoWrite(ctx);
    });

    it("cancel accepts ' s-77qa '", async () => {
        const ctx = setup({
            round: round(TrainingRoundStatus.OPEN, [match(MatchStatus.PENDING)]),
        });

        await ctx.service.cancel(SESSION_ID, ' s-77qa ');

        // The open round is closed, its matches are left as they are.
        expect(ctx.roundRepo.closeRound).toHaveBeenCalledWith(ROUND_ID);
        expect(ctx.matchRepo.validateEnded).not.toHaveBeenCalled();
        expect(ctx.matchRepo.deletePendingInRound).not.toHaveBeenCalled();
        expect(ctx.roundRepo.deleteRound).not.toHaveBeenCalled();
        expect(ctx.sessionRepo.updateClosingState).toHaveBeenCalledWith(SESSION_ID, {
            status: TrainingSessionStatus.CANCELLED,
            closedAt: expect.any(Date),
            closedBy: TrainingSessionClosedBy.SUPER_ADMIN,
            cancelledFromStatus: TrainingSessionStatus.OPEN,
            cancelledFromClosedBy: null,
        });
        expect(ctx.session.status).toBe(TrainingSessionStatus.CANCELLED);
    });

    it('cancel refuses an already cancelled session', async () => {
        const ctx = setup({
            session: { status: TrainingSessionStatus.CANCELLED, closedAt: CLOSED_AT },
        });

        await expect(ctx.service.cancel(SESSION_ID, 'S-77QA')).rejects.toThrow(
            new BadRequestException('Cette séance est déjà annulée.'),
        );
        expectNoWrite(ctx);
    });

    it('cancel of a closed session keeps its closedAt', async () => {
        const ctx = setup({
            session: {
                status: TrainingSessionStatus.CLOSED,
                closedAt: CLOSED_AT,
                closedBy: TrainingSessionClosedBy.ORGANIZER,
            },
            round: round(TrainingRoundStatus.CLOSED),
        });

        await ctx.service.cancel(SESSION_ID, 'S-77QA');

        expect(ctx.roundRepo.closeRound).not.toHaveBeenCalled();
        expect(ctx.sessionRepo.updateClosingState).toHaveBeenCalledWith(SESSION_ID, {
            status: TrainingSessionStatus.CANCELLED,
            closedAt: CLOSED_AT,
            closedBy: TrainingSessionClosedBy.SUPER_ADMIN,
            cancelledFromStatus: TrainingSessionStatus.CLOSED,
            cancelledFromClosedBy: TrainingSessionClosedBy.ORGANIZER,
        });
        expect(ctx.session.closedAt).toBe(CLOSED_AT);
    });

    it('cancel records the previous status and closing origin', async () => {
        const ctx = setup({
            session: {
                status: TrainingSessionStatus.CLOSED,
                closedAt: CLOSED_AT,
                closedBy: TrainingSessionClosedBy.AUTO,
            },
        });

        await ctx.service.cancel(SESSION_ID, 'S-77QA');

        expect(ctx.sessionRepo.updateClosingState).toHaveBeenCalledWith(
            SESSION_ID,
            expect.objectContaining({
                status: TrainingSessionStatus.CANCELLED,
                closedBy: TrainingSessionClosedBy.SUPER_ADMIN,
                cancelledFromStatus: TrainingSessionStatus.CLOSED,
                cancelledFromClosedBy: TrainingSessionClosedBy.AUTO,
            }),
        );
        expect(ctx.session.status).toBe(TrainingSessionStatus.CANCELLED);
        expect(ctx.session.cancelledFromStatus).toBe(TrainingSessionStatus.CLOSED);
        expect(ctx.session.cancelledFromClosedBy).toBe(TrainingSessionClosedBy.AUTO);
    });
});

describe('SuperAdminTrainingSessionsService.restore', () => {
    const cancelledWhileClosed: Partial<TrainingSession> = {
        status: TrainingSessionStatus.CANCELLED,
        closedAt: CLOSED_AT,
        closedBy: TrainingSessionClosedBy.SUPER_ADMIN,
        cancelledFromStatus: TrainingSessionStatus.CLOSED,
        cancelledFromClosedBy: TrainingSessionClosedBy.ORGANIZER,
    };
    const cancelledWhileOpen: Partial<TrainingSession> = {
        status: TrainingSessionStatus.CANCELLED,
        closedAt: CLOSED_AT,
        closedBy: TrainingSessionClosedBy.SUPER_ADMIN,
        cancelledFromStatus: TrainingSessionStatus.OPEN,
        cancelledFromClosedBy: null,
    };
    const legacyCancelled: Partial<TrainingSession> = {
        status: TrainingSessionStatus.CANCELLED,
        closedAt: CLOSED_AT,
        closedBy: TrainingSessionClosedBy.SUPER_ADMIN,
        cancelledFromStatus: null,
        cancelledFromClosedBy: null,
    };

    function expectBackToOpen(ctx: Setup, lastActivityBefore: Date): void {
        expect(ctx.sessionRepo.updateClosingState).toHaveBeenCalledWith(SESSION_ID, {
            status: TrainingSessionStatus.OPEN,
            closedAt: null,
            closedBy: null,
            lastActivityAt: expect.any(Date),
            cancelledFromStatus: null,
            cancelledFromClosedBy: null,
        });
        expect(ctx.session.status).toBe(TrainingSessionStatus.OPEN);
        expect(ctx.session.closedAt).toBeNull();
        expect(ctx.session.closedBy).toBeNull();
        expect(ctx.session.cancelledFromStatus).toBeNull();
        expect(ctx.session.cancelledFromClosedBy).toBeNull();
        expect(ctx.session.lastActivityAt).not.toBe(lastActivityBefore);
    }

    it('restore of a session cancelled while closed by the organizer returns CLOSED with ORGANIZER and keeps closedAt', async () => {
        // An unfinished match does not matter: the session was already closed when cancelled.
        const ctx = setup({
            session: cancelledWhileClosed,
            round: round(TrainingRoundStatus.CLOSED, [match(MatchStatus.ENDED)]),
        });

        await expect(ctx.service.restore(SESSION_ID)).resolves.toBe(TrainingSessionStatus.CLOSED);

        expect(ctx.roundRepo.reopenRound).not.toHaveBeenCalled();
        expect(ctx.sessionRepo.updateClosingState).toHaveBeenCalledWith(SESSION_ID, {
            status: TrainingSessionStatus.CLOSED,
            closedAt: CLOSED_AT,
            closedBy: TrainingSessionClosedBy.ORGANIZER,
            cancelledFromStatus: null,
            cancelledFromClosedBy: null,
        });
        expect(ctx.session.status).toBe(TrainingSessionStatus.CLOSED);
        expect(ctx.session.closedAt).toBe(CLOSED_AT);
        expect(ctx.session.closedBy).toBe(TrainingSessionClosedBy.ORGANIZER);
        expect(ctx.session.cancelledFromStatus).toBeNull();
        expect(ctx.session.cancelledFromClosedBy).toBeNull();
    });

    it('restore of a session closed before its author was recorded, then cancelled, returns CLOSED with a null closedBy', async () => {
        const ctx = setup({
            session: { ...cancelledWhileClosed, cancelledFromClosedBy: null },
            round: round(TrainingRoundStatus.CLOSED, [match(MatchStatus.VALIDATED)]),
        });

        await expect(ctx.service.restore(SESSION_ID)).resolves.toBe(TrainingSessionStatus.CLOSED);

        expect(ctx.sessionRepo.updateClosingState).toHaveBeenCalledWith(
            SESSION_ID,
            expect.objectContaining({ status: TrainingSessionStatus.CLOSED, closedBy: null }),
        );
        expect(ctx.session.closedBy).toBeNull();
    });

    it('restore of a session cancelled while open between rounds returns OPEN without reopening a finished round', async () => {
        const ctx = setup({
            session: cancelledWhileOpen,
            round: round(TrainingRoundStatus.CLOSED, [
                match(MatchStatus.VALIDATED),
                match(MatchStatus.PENDING, true),
            ]),
        });
        const before = ctx.session.lastActivityAt;

        await expect(ctx.service.restore(SESSION_ID)).resolves.toBe(TrainingSessionStatus.OPEN);

        expect(ctx.roundRepo.reopenRound).not.toHaveBeenCalled();
        expectBackToOpen(ctx, before);
    });

    it('restore of a session cancelled while open reopens the latest round when a match is unfinished', async () => {
        const ctx = setup({
            session: cancelledWhileOpen,
            round: round(TrainingRoundStatus.CLOSED, [
                match(MatchStatus.VALIDATED),
                match(MatchStatus.ENDED),
            ]),
        });
        const before = ctx.session.lastActivityAt;

        await expect(ctx.service.restore(SESSION_ID)).resolves.toBe(TrainingSessionStatus.OPEN);

        expect(ctx.roundRepo.reopenRound).toHaveBeenCalledWith(ROUND_ID);
        expectBackToOpen(ctx, before);
    });

    it('restore of a session cancelled before round 1 returns OPEN', async () => {
        const ctx = setup({ session: cancelledWhileOpen, round: null });
        const before = ctx.session.lastActivityAt;

        await expect(ctx.service.restore(SESSION_ID)).resolves.toBe(TrainingSessionStatus.OPEN);

        expect(ctx.roundRepo.reopenRound).not.toHaveBeenCalled();
        expectBackToOpen(ctx, before);
    });

    it('restore of a legacy cancelled session without previous state falls back to the match rule', async () => {
        const finished = setup({
            session: legacyCancelled,
            round: round(TrainingRoundStatus.CLOSED, [match(MatchStatus.VALIDATED)]),
        });

        await expect(finished.service.restore(SESSION_ID)).resolves.toBe(
            TrainingSessionStatus.CLOSED,
        );
        expect(finished.roundRepo.reopenRound).not.toHaveBeenCalled();
        expect(finished.sessionRepo.updateClosingState).toHaveBeenCalledWith(SESSION_ID, {
            status: TrainingSessionStatus.CLOSED,
            closedAt: CLOSED_AT,
            closedBy: TrainingSessionClosedBy.SUPER_ADMIN,
            cancelledFromStatus: null,
            cancelledFromClosedBy: null,
        });

        const unfinished = setup({
            session: legacyCancelled,
            round: round(TrainingRoundStatus.CLOSED, [match(MatchStatus.ENDED)]),
        });
        const before = unfinished.session.lastActivityAt;

        await expect(unfinished.service.restore(SESSION_ID)).resolves.toBe(
            TrainingSessionStatus.OPEN,
        );
        expect(unfinished.roundRepo.reopenRound).toHaveBeenCalledWith(ROUND_ID);
        expectBackToOpen(unfinished, before);
    });

    it('restore refuses a session that is not cancelled', async () => {
        const ctx = setup({
            session: { status: TrainingSessionStatus.CLOSED, closedAt: CLOSED_AT },
        });

        await expect(ctx.service.restore(SESSION_ID)).rejects.toThrow(
            new BadRequestException('Seule une séance annulée peut être rétablie.'),
        );
        expectNoWrite(ctx);
    });
});

describe('SuperAdminTrainingSessionsService realtime', () => {
    it('the three actions emit the session update', async () => {
        const closing = setup();
        await closing.service.forceClose(SESSION_ID, PendingMatchesStrategy.KEEP_SCORED);
        expect(closing.gateway.emitSessionUpdatedFrom).toHaveBeenCalledWith(closing.session);

        const cancelling = setup();
        await cancelling.service.cancel(SESSION_ID, 'S-77QA');
        expect(cancelling.gateway.emitSessionUpdatedFrom).toHaveBeenCalledWith(cancelling.session);

        const restoring = setup({ session: { status: TrainingSessionStatus.CANCELLED } });
        await restoring.service.restore(SESSION_ID);
        expect(restoring.gateway.emitSessionUpdatedFrom).toHaveBeenCalledWith(restoring.session);
    });
});

describe('SuperAdminTrainingSessionsService club ranking cache', () => {
    it('drops the cached club ranking of the training after each of the three actions', async () => {
        const closing = setup();
        await closing.service.forceClose(SESSION_ID, PendingMatchesStrategy.DROP_ROUND);
        expect(closing.invalidate).toHaveBeenCalledWith('training-1');

        const cancelling = setup();
        await cancelling.service.cancel(SESSION_ID, 'S-77QA');
        expect(cancelling.invalidate).toHaveBeenCalledWith('training-1');

        const restoring = setup({ session: { status: TrainingSessionStatus.CANCELLED } });
        await restoring.service.restore(SESSION_ID);
        expect(restoring.invalidate).toHaveBeenCalledWith('training-1');
    });

    it('keeps the cache when an action is refused', async () => {
        const cancelling = setup();
        await expect(cancelling.service.cancel(SESSION_ID, 'WRONG')).rejects.toBeInstanceOf(
            BadRequestException,
        );
        const restoring = setup();
        await expect(restoring.service.restore(SESSION_ID)).rejects.toBeInstanceOf(
            BadRequestException,
        );
        expect(cancelling.invalidate).not.toHaveBeenCalled();
        expect(restoring.invalidate).not.toHaveBeenCalled();
    });
});
