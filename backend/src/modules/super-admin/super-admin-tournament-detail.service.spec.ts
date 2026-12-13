import { describe, expect, it, vi, type Mock } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { Team } from 'src/entities/team.entity';
import { Tournament } from 'src/entities/tournament.entity';
import { MatchStatus, TournamentStatus } from 'src/enum/status.enum';
import { CompetitionMode } from 'src/enum/tounament.enum';
import { TournamentRepository } from 'src/modules/tournaments/repositories/tournament.repository';
import { GlobalRankingEntry } from 'src/modules/tournaments/responses/ranking.dto';
import {
    SessionMatchResponseDto,
    SessionResponseDto,
} from 'src/modules/tournaments/responses/session.response';
import { RankingService } from 'src/modules/tournaments/services/ranking.service';
import { SessionService } from 'src/modules/tournaments/services/session.service';
import { TournamentPlanService } from 'src/modules/tournaments/services/tournament-plan.service';
import { TournamentPlan } from 'src/modules/tournaments/strategies/structured/plan/plan.types';
import { SuperAdminTournamentDetailService } from './super-admin-tournament-detail.service';

const TOURNAMENT_ID = '11111111-1111-4111-8111-111111111111';
const CREATED_AT = new Date('2026-11-01T08:00:00.000Z');
const ACTIVATED_AT = new Date('2026-11-01T09:00:00.000Z');
const COMPLETED_AT = new Date('2026-11-01T18:00:00.000Z');
const LAST_SCORE_AT = new Date('2026-11-01T17:30:00.000Z');

interface Mocks {
    tournamentRepo: {
        findForAdmin: Mock<() => Promise<Tournament | null>>;
        findLastScoreAt: Mock<(id: string) => Promise<Date | null>>;
    };
    sessionService: { getSessions: Mock<(code: string) => Promise<SessionResponseDto[]>> };
    rankingService: {
        getGlobalRanking: Mock<(code: string) => Promise<GlobalRankingEntry[]>>;
    };
    planService: { buildPlan: Mock<(t: Tournament) => Promise<TournamentPlan | null>> };
}

function tournament(overrides: Partial<Tournament> = {}): Tournament {
    return {
        id: TOURNAMENT_ID,
        code: 'ABCD',
        name: 'Open de Bretagne',
        date: new Date('2026-11-01T00:00:00.000Z'),
        status: TournamentStatus.COMPLETED,
        configuration: {
            competitionMode: CompetitionMode.STANDARD,
            competitionConfiguration: { numberOfSessions: 4 },
        },
        teams: [],
        createdAt: CREATED_AT,
        activatedAt: ACTIVATED_AT,
        completedAt: COMPLETED_AT,
        ...overrides,
    } as unknown as Tournament;
}

function rankingEntry(rank: number): GlobalRankingEntry {
    return {
        rank,
        teamId: `t${rank}`,
        teamNumber: rank,
        teamName: `Team ${rank}`,
        wins: 0,
        losses: 0,
        pointsFor: 0,
        pointsAgainst: 0,
        goalAverage: 0,
        matchesPlayed: 0,
        tournamentPoints: 0,
    };
}

const PLAN = { brackets: [] } as unknown as TournamentPlan;

function setup(found: Tournament | null = tournament()): {
    service: SuperAdminTournamentDetailService;
    mocks: Mocks;
} {
    const mocks: Mocks = {
        tournamentRepo: {
            findForAdmin: vi.fn(async () => found),
            findLastScoreAt: vi.fn(async () => LAST_SCORE_AT),
        },
        sessionService: {
            getSessions: vi.fn(async () => [
                {
                    id: 's1',
                    sessionNumber: 1,
                    status: 'CLOSED',
                    isDrawnRound: true,
                    matches: [
                        { status: MatchStatus.VALIDATED, isBye: false },
                    ] as SessionMatchResponseDto[],
                },
            ]),
        },
        rankingService: {
            getGlobalRanking: vi.fn(async () => [1, 2, 3, 4, 5, 6, 7].map(rankingEntry)),
        },
        planService: { buildPlan: vi.fn(async () => PLAN) },
    };
    const service = new SuperAdminTournamentDetailService(
        mocks.tournamentRepo as unknown as TournamentRepository,
        mocks.sessionService as unknown as SessionService,
        mocks.rankingService as unknown as RankingService,
        mocks.planService as unknown as TournamentPlanService,
    );
    return { service, mocks };
}

describe('SuperAdminTournamentDetailService', () => {
    it('getOverview maps activatedAt, completedAt and lastScoreAt to ISO strings and keeps the top 5', async () => {
        const { service, mocks } = setup();

        const overview = await service.getOverview(TOURNAMENT_ID);

        expect(overview.id).toBe(TOURNAMENT_ID);
        expect(overview.code).toBe('ABCD');
        expect(overview.activatedAt).toBe(ACTIVATED_AT.toISOString());
        expect(overview.completedAt).toBe(COMPLETED_AT.toISOString());
        expect(overview.lastScoreAt).toBe(LAST_SCORE_AT.toISOString());
        expect(overview.topRanking.map((entry) => entry.rank)).toEqual([1, 2, 3, 4, 5]);
        expect(overview.progress).toEqual({
            currentRound: 1,
            totalMatches: 1,
            validatedMatches: 1,
            pendingMatches: 0,
            byeMatches: 0,
        });
        expect(mocks.tournamentRepo.findLastScoreAt).toHaveBeenCalledWith(TOURNAMENT_ID);
        expect(mocks.rankingService.getGlobalRanking).toHaveBeenCalledWith('ABCD');
    });

    it('getRounds delegates to SessionService with the tournament code', async () => {
        const { service, mocks } = setup();

        const rounds = await service.getRounds(TOURNAMENT_ID);

        expect(mocks.sessionService.getSessions).toHaveBeenCalledWith('ABCD');
        expect(rounds).toHaveLength(1);
        expect(rounds[0].id).toBe('s1');
    });

    it('getRanking returns the plan with the ranking', async () => {
        const { service, mocks } = setup();

        const result = await service.getRanking(TOURNAMENT_ID);

        expect(result.plan).toBe(PLAN);
        expect(result.ranking).toHaveLength(7);
        expect(mocks.rankingService.getGlobalRanking).toHaveBeenCalledWith('ABCD');
    });

    it('getTeams builds one row per team from the ranking', async () => {
        const { service } = setup(
            tournament({
                teams: [
                    { id: 't1', name: 'Team 1', code: 'T1', players: [] },
                    { id: 'x', name: 'Unranked', code: 'X', players: [] },
                ] as unknown as Team[],
            }),
        );

        const rows = await service.getTeams(TOURNAMENT_ID);

        expect(rows.map((row) => row.id)).toEqual(['t1', 'x']);
        expect(rows[1].played).toBe(0);
    });

    it('getConfiguration exposes the configuration, the plan and the timestamps', async () => {
        const { service } = setup();

        const config = await service.getConfiguration(TOURNAMENT_ID);

        expect(config.competitionMode).toBe(CompetitionMode.STANDARD);
        expect(config.competitionConfiguration).toEqual({ numberOfSessions: 4 });
        expect(config.plan).toBe(PLAN);
        expect(config.createdAt).toBe(CREATED_AT.toISOString());
        expect(config.activatedAt).toBe(ACTIVATED_AT.toISOString());
        expect(config.completedAt).toBe(COMPLETED_AT.toISOString());
        expect(config).not.toHaveProperty('updatedAt');
    });

    it('throws NotFoundException for an unknown id', async () => {
        const { service, mocks } = setup(null);

        await expect(service.getOverview(TOURNAMENT_ID)).rejects.toThrow(
            new NotFoundException('Tournoi introuvable.'),
        );
        await expect(service.getTeams(TOURNAMENT_ID)).rejects.toBeInstanceOf(NotFoundException);
        await expect(service.getRounds(TOURNAMENT_ID)).rejects.toBeInstanceOf(NotFoundException);
        await expect(service.getRanking(TOURNAMENT_ID)).rejects.toBeInstanceOf(NotFoundException);
        await expect(service.getConfiguration(TOURNAMENT_ID)).rejects.toBeInstanceOf(
            NotFoundException,
        );
        expect(mocks.sessionService.getSessions).not.toHaveBeenCalled();
        expect(mocks.rankingService.getGlobalRanking).not.toHaveBeenCalled();
    });

    it('draft tournament without rounds returns empty progress and ranking', async () => {
        const { service, mocks } = setup(
            tournament({
                status: TournamentStatus.DRAFT,
                activatedAt: null,
                completedAt: null,
            }),
        );
        mocks.sessionService.getSessions.mockResolvedValue([]);
        mocks.tournamentRepo.findLastScoreAt.mockResolvedValue(null);

        const overview = await service.getOverview(TOURNAMENT_ID);

        expect(overview.activatedAt).toBeNull();
        expect(overview.completedAt).toBeNull();
        expect(overview.lastScoreAt).toBeNull();
        expect(overview.topRanking).toEqual([]);
        expect(overview.progress).toEqual({
            currentRound: null,
            totalMatches: 0,
            validatedMatches: 0,
            pendingMatches: 0,
            byeMatches: 0,
        });
        // Nothing to rank before the launch: the standings are not computed.
        expect(mocks.rankingService.getGlobalRanking).not.toHaveBeenCalled();
        expect((await service.getRanking(TOURNAMENT_ID)).ranking).toEqual([]);
    });
});
