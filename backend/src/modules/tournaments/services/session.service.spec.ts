import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { describe, expect, it, vi } from 'vitest';
import { Tournament } from 'src/entities/tournament.entity';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { StructuredCompetitionConfiguration } from 'src/entities/tournament-competition-configuration.entity';
import { MatchStatus, MatchesSessionStatus, TournamentStatus } from 'src/enum/status.enum';
import { CompetitionMode } from 'src/enum/tounament.enum';
import { PlanSettings } from '../strategies/tournament-strategy.abstract';
import { TournamentStrategyFactory } from '../strategies/tournament-strategy.factory';
import { SessionService } from './session.service';

// The rollback itself is done by the database; here @Transactional() just runs the method.
vi.mock('typeorm-transactional', () => ({
    Transactional: () => () => undefined,
}));
// The tournament DTO mappers are out of the scope of these tests.
vi.mock('../responses/admin-tournament.dto', () => ({
    toAdminTournamentDto: vi.fn(() => ({})),
    toTournamentMetaDto: vi.fn(() => ({})),
}));

const planSettings: PlanSettings = {
    maxConsolations: 4,
    thresholds: { okRatio: 0.9, warningRatio: 0.75 },
};

function setup(prepareTournamentStart: () => Promise<Tournament>) {
    const publish = vi.fn();
    const tournament = {
        id: 'T1',
        code: 'CODE',
        status: TournamentStatus.DRAFT,
        teams: [{ id: 'team-1' }],
        configuration: { competitionMode: CompetitionMode.CHAMPIONSHIP },
    } as unknown as Tournament;

    const tournamentRepo = {
        updateStatus: vi.fn(async (t: Tournament, status: TournamentStatus) => ({ ...t, status })),
    };
    const sessionRepo = {
        create: vi.fn((data: object) => data),
        save: vi.fn(async (data: object) => ({ id: 'S1', ...data })),
    };
    const authService = { findWithAdminAuth: vi.fn(async () => tournament) };
    const gateway = {
        emitSessionUpdated: vi.fn(),
        emitTournamentUpdated: vi.fn(),
        emitMatchUpdated: vi.fn(),
    };
    const rankingService = { scheduleRankingUpdate: vi.fn() };
    const strategy = { prepareTournamentStart: vi.fn(prepareTournamentStart) };
    const strategyFactory = { create: vi.fn(() => strategy) };

    const service = new SessionService(
        tournamentRepo as never,
        sessionRepo as never,
        authService as never,
        gateway as never,
        rankingService as never,
        strategyFactory as never,
        {
            buildPlan: vi.fn(async () => null),
            getPlanSettings: vi.fn(async () => planSettings),
        } as never,
        { get: vi.fn(async () => 6) } as never,
        { publish } as never,
    );
    return { service, gateway, rankingService, tournamentRepo, sessionRepo, strategy, publish };
}

describe('SessionService.startTournament', () => {
    it('lets a failed start step reach the caller without telling anyone it started', async () => {
        const { service, gateway, rankingService, publish } = setup(async () => {
            throw new Error('Il faut exactement 8 équipes');
        });

        await expect(service.startTournament('CODE', 'pw')).rejects.toThrow('exactement 8');

        // Events go out only once the transaction is committed.
        expect(gateway.emitSessionUpdated).not.toHaveBeenCalled();
        expect(gateway.emitTournamentUpdated).not.toHaveBeenCalled();
        expect(gateway.emitMatchUpdated).not.toHaveBeenCalled();
        expect(rankingService.scheduleRankingUpdate).not.toHaveBeenCalled();
        expect(publish).not.toHaveBeenCalled();
    });

    // Review focus: a team added or removed between the launch check and « Lancer ».
    it('refuses with a 409 when the team count changed since the launch check, before any write', async () => {
        const { service, tournamentRepo, sessionRepo, strategy } = setup(async () => {
            throw new Error('must not be called');
        });

        const start = service.startTournament('CODE', 'pw', { expectedTeamCount: 2 });
        await expect(start).rejects.toThrow(ConflictException);
        await expect(start).rejects.toThrow(
            "Le nombre d'équipes a changé, relancez la vérification.",
        );
        expect(sessionRepo.save).not.toHaveBeenCalled();
        expect(tournamentRepo.updateStatus).not.toHaveBeenCalled();
        expect(strategy.prepareTournamentStart).not.toHaveBeenCalled();
    });

    it('refuses options written for another mode than the tournament, before any write', async () => {
        const { service, sessionRepo, strategy } = setup(async () => {
            throw new Error('must not be called');
        });

        await expect(
            service.startTournament('CODE', 'pw', { competitionMode: CompetitionMode.STANDARD }),
        ).rejects.toThrow(BadRequestException);
        expect(sessionRepo.save).not.toHaveBeenCalled();
        expect(strategy.prepareTournamentStart).not.toHaveBeenCalled();
    });

    it('passes the plan settings and the confirmed choice to the strategy', async () => {
        const { service, strategy } = setup(async () => {
            throw new Error('stop after prepare');
        });

        await expect(
            service.startTournament('CODE', 'pw', {
                expectedTeamCount: 1,
                consolationCount: 3,
                eliminatedAfterQualifying: 5,
            }),
        ).rejects.toThrow('stop after prepare');
        expect(strategy.prepareTournamentStart).toHaveBeenCalledWith(
            expect.objectContaining({ status: TournamentStatus.ACTIVE }),
            {
                settings: planSettings,
                choice: { consolationCount: 3, eliminatedAfterQualifying: 5 },
            },
        );
    });
});

/** A draft structured tournament started with the real strategy (its repositories mocked). */
function setupStructured(teamCount: number, consolationCount: number, maxTeamCapacity = 128) {
    const publish = vi.fn();
    const tournament = {
        id: 'T1',
        code: 'CODE',
        name: 'Open',
        status: TournamentStatus.DRAFT,
        teams: Array.from({ length: teamCount }, (_, i) => ({ id: `team-${i}` })),
        configuration: {
            maxTeamCapacity,
            competitionMode: CompetitionMode.STANDARD,
            competitionConfiguration: {
                numberOfQualifyingRounds: 4,
                consolationCount,
                hasChallenges: false,
                hasThirdPlaceMatch: false,
            },
        },
    } as unknown as Tournament;

    const tournamentRepo = {
        updateStatus: vi.fn(async (t: Tournament, status: TournamentStatus) => ({ ...t, status })),
        save: vi.fn(async (t: Tournament) => t),
    };
    const sessionRepo = {
        create: vi.fn((data: object) => data),
        save: vi.fn(async (data: object) => ({ id: 'S1', ...data })),
    };
    const gateway = {
        emitSessionUpdated: vi.fn(),
        emitTournamentUpdated: vi.fn(),
        emitMatchUpdated: vi.fn(),
    };
    const rankingService = { scheduleRankingUpdate: vi.fn() };
    const factory = new TournamentStrategyFactory(
        {} as never,
        {} as never,
        {} as never,
        tournamentRepo as never,
    );
    const strategy = factory.create(CompetitionMode.STANDARD);
    // Pools and matches are out of scope: only the configuration written at launch matters here.
    vi.spyOn(strategy, 'assignTeamsToFirstPools').mockResolvedValue([]);
    vi.spyOn(strategy, 'generateSessionMatches').mockResolvedValue([]);

    const service = new SessionService(
        tournamentRepo as never,
        sessionRepo as never,
        { findWithAdminAuth: vi.fn(async () => tournament) } as never,
        gateway as never,
        rankingService as never,
        { create: vi.fn(() => strategy) } as never,
        {
            buildPlan: vi.fn(async () => null),
            getPlanSettings: vi.fn(async () => planSettings),
        } as never,
        { get: vi.fn(async () => 6) } as never,
        { publish } as never,
    );
    const storedConfig = (): StructuredCompetitionConfiguration =>
        tournamentRepo.save.mock.calls[0][0].configuration
            .competitionConfiguration as StructuredCompetitionConfiguration;
    return { service, tournament, tournamentRepo, gateway, storedConfig, strategy, publish };
}

describe('SessionService.startTournament (structured plan frozen at launch)', () => {
    it('tells the super-admin the tournament started, once it is written', async () => {
        const { service, publish } = setupStructured(8, 1);

        await service.startTournament('CODE', 'pw', { expectedTeamCount: 8 });

        expect(publish).toHaveBeenCalledTimes(1);
        expect(publish).toHaveBeenCalledWith({
            type: NotificationEventType.TOURNAMENT_STARTED,
            name: 'Open',
            competitionMode: CompetitionMode.STANDARD,
            teamCount: 8,
        });
    });

    it('freezes the extra consolation chosen for 136 teams on a 128-team target', async () => {
        const { service, storedConfig } = setupStructured(136, 2);

        await service.startTournament('CODE', 'pw', {
            expectedTeamCount: 136,
            consolationCount: 3,
            eliminatedAfterQualifying: 0,
        });

        const config = storedConfig();
        expect(config.consolationCount).toBe(3);
        expect(config.eliminatedAfterQualifying).toBe(0);
        expect(config.plan!.brackets.length).toBe(4);
        expect(config.plan!.brackets.map((b) => b.teamCount)).toEqual([64, 32, 32, 8]);
        expect(config.plan!.brackets[3].extra).toBe(true);
    });

    it('hands the bye loser score cap setting to the strategy that generates the first session', async () => {
        const { service, strategy } = setupStructured(128, 2);

        await service.startTournament('CODE', 'pw');

        expect(strategy.generateSessionMatches).toHaveBeenCalledWith(
            expect.anything(),
            expect.anything(),
            { byeLoserCap: 6 },
        );
    });

    it('keeps the stored configuration when an old client sends no choice', async () => {
        const { service, storedConfig } = setupStructured(128, 2);

        await service.startTournament('CODE', 'pw');

        const config = storedConfig();
        expect(config.consolationCount).toBe(2);
        expect(config.eliminatedAfterQualifying).toBe(0);
        expect(config.plan!.brackets.map((b) => b.capacity)).toEqual([64, 32, 32]);
    });

    it('stores the teams stopped after the qualifiers', async () => {
        const { service, storedConfig } = setupStructured(136, 2);

        await service.startTournament('CODE', 'pw', {
            consolationCount: 2,
            eliminatedAfterQualifying: 5,
        });

        const config = storedConfig();
        expect(config.eliminatedAfterQualifying).toBe(5);
        expect(config.plan!.eliminatedAfterQualifying).toBe(5);
        expect(config.plan!.teamCount).toBe(131);
    });

    // Review focus: 2 or 3 teams cannot fill a main bracket and a consolation.
    it.each([2, 3])(
        'refuses an impossible plan for %i teams with a consolation, without starting',
        async (teamCount) => {
            const { service, tournament, tournamentRepo, gateway } = setupStructured(
                teamCount,
                0,
                8,
            );

            await expect(
                service.startTournament('CODE', 'pw', { consolationCount: 1 }),
            ).rejects.toThrow(BadRequestException);
            // Nothing is saved by the strategy; the status change is rolled back with the
            // transaction, and nobody is told the tournament started.
            expect(tournamentRepo.save).not.toHaveBeenCalled();
            expect(tournament.status).toBe(TournamentStatus.DRAFT);
            expect(gateway.emitSessionUpdated).not.toHaveBeenCalled();
            expect(gateway.emitTournamentUpdated).not.toHaveBeenCalled();
        },
    );
});

function setupActive(status: { canGenerateNewSession: boolean; canFinishTournament: boolean }) {
    const publish = vi.fn();
    const validatedSession = {
        id: 'S1',
        sessionNumber: 1,
        status: MatchesSessionStatus.OPEN,
        openedAt: new Date('2026-12-07T13:00:00Z'),
        matches: [{ status: MatchStatus.VALIDATED }],
    };
    const tournament = {
        id: 'T1',
        code: 'CODE',
        name: 'Open',
        status: TournamentStatus.ACTIVE,
        activatedAt: new Date('2026-12-07T13:00:00Z'),
        teams: [{ id: 'team-1' }, { id: 'team-2' }],
        matchsSessions: [validatedSession],
        configuration: { competitionMode: CompetitionMode.STANDARD },
    } as unknown as Tournament;

    const sessionRepo = {
        findAllByTournament: vi.fn(async () => [validatedSession]),
        save: vi.fn(),
        updateStatus: vi.fn(async (session: object, status: MatchesSessionStatus) => ({
            ...session,
            status,
            closedAt: new Date('2026-12-07T16:40:00Z'),
        })),
    };
    const tournamentRepo = {
        updateStatus: vi.fn(async (t: Tournament, status: TournamentStatus) => ({
            ...t,
            status,
            completedAt: new Date('2026-12-07T16:40:00Z'),
        })),
    };
    const strategy = {
        canStartNextSession: vi.fn(() => true),
        isDrawnSession: vi.fn(() => true),
        canCompleteTournament: vi.fn(() => true),
        computeTournamentStatus: vi.fn(() => ({ currentSession: 1, phaseName: '', ...status })),
    };
    const gateway = { emitSessionUpdated: vi.fn(), emitTournamentUpdated: vi.fn() };
    const rankingService = { scheduleRankingUpdate: vi.fn() };
    const service = new SessionService(
        tournamentRepo as never,
        sessionRepo as never,
        { findWithAdminAuth: vi.fn(async () => tournament) } as never,
        gateway as never,
        rankingService as never,
        { create: vi.fn(() => strategy) } as never,
        { buildPlan: vi.fn(async () => null) } as never,
        { get: vi.fn(async () => 6) } as never,
        { publish } as never,
    );
    return { service, sessionRepo, tournament, validatedSession, rankingService, publish };
}

describe('SessionService phase limits', () => {
    it('sums the tournament up for the super-admin once it is completed', async () => {
        const { service, publish, validatedSession } = setupActive({
            canGenerateNewSession: false,
            canFinishTournament: true,
        });
        // The response builders read the teams of each match: none needed here.
        validatedSession.matches = [];

        await service.completeTournament('CODE', 'pw');

        expect(publish).toHaveBeenCalledWith({
            type: NotificationEventType.TOURNAMENT_COMPLETED,
            name: 'Open',
            competitionMode: CompetitionMode.STANDARD,
            teamCount: 2,
            activatedAt: new Date('2026-12-07T13:00:00Z'),
            completedAt: new Date('2026-12-07T16:40:00Z'),
            rounds: [
                {
                    number: 1,
                    openedAt: new Date('2026-12-07T13:00:00Z'),
                    closedAt: new Date('2026-12-07T16:40:00Z'),
                },
            ],
        });
    });

    it('says nothing when the completion is refused', async () => {
        const { service, publish } = setupActive({
            canGenerateNewSession: true,
            canFinishTournament: false,
        });

        await expect(service.completeTournament('CODE', 'pw')).rejects.toThrow(BadRequestException);
        expect(publish).not.toHaveBeenCalled();
    });

    it('refuses a next session once the strategy says none is planned (after the final)', async () => {
        const { service, sessionRepo } = setupActive({
            canGenerateNewSession: false,
            canFinishTournament: true,
        });

        await expect(service.nextSession('CODE', 'pw')).rejects.toThrow(BadRequestException);
        expect(sessionRepo.save).not.toHaveBeenCalled();
    });

    it('refuses to complete a tournament whose phases are not all played', async () => {
        const { service, sessionRepo } = setupActive({
            canGenerateNewSession: true,
            canFinishTournament: false,
        });

        await expect(service.completeTournament('CODE', 'pw')).rejects.toThrow(BadRequestException);
        expect(sessionRepo.updateStatus).not.toHaveBeenCalled();
    });
});

describe('SessionService.nextSession', () => {
    // A bye of the new round is validated at once: its win must reach the ranking without waiting
    // for the next score.
    it('schedules a ranking update once the next round is created', async () => {
        const { service, tournament, validatedSession, rankingService } = setupActive({
            canGenerateNewSession: true,
            canFinishTournament: false,
        });
        const newSession = {
            id: 'S2',
            sessionNumber: 2,
            status: MatchesSessionStatus.OPEN,
            matches: [],
        };
        const internals = service as unknown as Record<string, unknown>;
        internals.writeNextSession = vi.fn(async () => ({
            currentSessionClosed: { ...validatedSession, matches: [] },
            newSession,
            tournamentWithMatches: {
                ...tournament,
                matchsSessions: [validatedSession, newSession],
            },
        }));
        internals.emitHistoryForSession = vi.fn(async () => undefined);
        internals.emitNewMatchForEachTeam = vi.fn();

        await service.nextSession('CODE', 'pw');

        expect(rankingService.scheduleRankingUpdate).toHaveBeenCalledWith('CODE');
    });
});

describe('SessionService.cancelLastSession', () => {
    function match(id: string, status: MatchStatus, isBye = false) {
        return {
            id,
            status,
            isBye,
            teamA: { code: `A${id}` },
            teamB: isBye ? null : { code: `B${id}` },
        };
    }

    function setupCancel(
        lastSessionMatches: ReturnType<typeof match>[],
        options: { status?: TournamentStatus; sessionCount?: number } = {},
    ) {
        const sessionCount = options.sessionCount ?? 2;
        const sessions = Array.from({ length: sessionCount }, (_, index) => ({
            id: `S${index + 1}`,
            sessionNumber: index + 1,
            status:
                index === sessionCount - 1
                    ? MatchesSessionStatus.OPEN
                    : MatchesSessionStatus.CLOSED,
            matches: index === sessionCount - 1 ? lastSessionMatches : [],
        }));
        const tournament = {
            id: 'T1',
            code: 'CODE',
            status: options.status ?? TournamentStatus.ACTIVE,
            teams: [],
            matchsSessions: sessions,
            configuration: { competitionMode: CompetitionMode.CHAMPIONSHIP },
        } as unknown as Tournament;

        const sessionRepo = {
            deleteWithMatches: vi.fn(async () => undefined),
            reopen: vi.fn(async (s: object) => ({ ...s, status: MatchesSessionStatus.OPEN })),
        };
        const authService = { findWithAdminAuth: vi.fn(async () => tournament) };
        const gateway = {
            emitSessionCancelled: vi.fn(),
            emitTournamentUpdated: vi.fn(),
            emitHistoryUpdated: vi.fn(),
        };
        const rankingService = {
            scheduleRankingUpdate: vi.fn(),
            getAllTeamsHistory: vi.fn(async () => new Map()),
        };
        const strategy = {
            isDrawnSession: vi.fn(() => true),
            computeTournamentStatus: vi.fn(() => ({})),
        };
        const service = new SessionService(
            {} as never,
            sessionRepo as never,
            authService as never,
            gateway as never,
            rankingService as never,
            { create: vi.fn(() => strategy) } as never,
            { buildPlan: vi.fn(async () => null) } as never,
            { get: vi.fn(async () => 6) } as never,
            { publish: vi.fn() } as never,
        );
        return { service, sessionRepo, gateway, rankingService };
    }

    it('deletes the latest round, reopens the one before and tells everyone', async () => {
        const { service, sessionRepo, gateway, rankingService } = setupCancel([
            match('M1', MatchStatus.PENDING),
        ]);

        await service.cancelLastSession('CODE', 'pw', false);

        expect(sessionRepo.deleteWithMatches).toHaveBeenCalledWith('S2');
        expect(sessionRepo.reopen).toHaveBeenCalledWith(expect.objectContaining({ id: 'S1' }));
        expect(gateway.emitSessionCancelled).toHaveBeenCalledWith(
            'CODE',
            expect.objectContaining({
                sessionNumber: 2,
                previousSession: expect.objectContaining({ id: 'S1' }),
            }),
        );
        expect(gateway.emitTournamentUpdated).toHaveBeenCalled();
        // A bye of the deleted round counted a win: the ranking changes.
        expect(rankingService.scheduleRankingUpdate).toHaveBeenCalledWith('CODE');
    });

    it('refuses a begun match until the loss of its score is confirmed', async () => {
        const { service, sessionRepo, gateway } = setupCancel([
            match('M1', MatchStatus.ONGOING),
            match('M2', MatchStatus.PENDING),
        ]);

        const attempt = service.cancelLastSession('CODE', 'pw', false);
        await expect(attempt).rejects.toThrow(BadRequestException);
        await expect(attempt).rejects.toThrow('1 match(s) du round 2 ont commencé');
        expect(sessionRepo.deleteWithMatches).not.toHaveBeenCalled();
        expect(gateway.emitSessionCancelled).not.toHaveBeenCalled();
    });

    it('cancels begun and validated matches once confirmed', async () => {
        const { service, sessionRepo } = setupCancel([
            match('M1', MatchStatus.VALIDATED),
            match('M2', MatchStatus.ONGOING),
        ]);

        await service.cancelLastSession('CODE', 'pw', true);

        expect(sessionRepo.deleteWithMatches).toHaveBeenCalledWith('S2');
    });

    it('does not count a bye (validated at once) as a begun match', async () => {
        const { service, sessionRepo } = setupCancel([
            match('M1', MatchStatus.PENDING),
            match('M2', MatchStatus.VALIDATED, true),
        ]);

        await service.cancelLastSession('CODE', 'pw', false);

        expect(sessionRepo.deleteWithMatches).toHaveBeenCalledWith('S2');
    });

    it('refuses to cancel the first round: nothing to go back to', async () => {
        const { service, sessionRepo } = setupCancel([match('M1', MatchStatus.PENDING)], {
            sessionCount: 1,
        });

        await expect(service.cancelLastSession('CODE', 'pw', true)).rejects.toThrow(
            'Le premier round ne peut pas être annulé',
        );
        expect(sessionRepo.deleteWithMatches).not.toHaveBeenCalled();
    });

    it('refuses once the tournament is completed', async () => {
        const { service, sessionRepo } = setupCancel([match('M1', MatchStatus.VALIDATED)], {
            status: TournamentStatus.COMPLETED,
        });

        await expect(service.cancelLastSession('CODE', 'pw', true)).rejects.toThrow(
            BadRequestException,
        );
        expect(sessionRepo.deleteWithMatches).not.toHaveBeenCalled();
    });
});
