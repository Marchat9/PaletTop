import { TrainingClubRankingCache } from 'src/modules/training/services/training-club-ranking-cache.service';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { Repository } from 'typeorm';
import { Tournament } from 'src/entities/tournament.entity';
import { TrainingSession } from 'src/entities/training-session.entity';
import { MatchStatus, TournamentStatus } from 'src/enum/status.enum';
import { TrainingSessionStatus } from 'src/enum/training.enum';
import {
    TournamentLiveStatsRow,
    TournamentPlayStatsRow,
    TournamentRepository,
} from 'src/modules/tournaments/repositories/tournament.repository';
import {
    TrainingPlayStatsRow,
    TrainingSessionLiveStatsRow,
    TrainingSessionRepository,
} from 'src/modules/training/repositories/training-session.repository';
import { SuperAdminDashboardService } from './super-admin-dashboard.service';
import { STALE_TOURNAMENT_MINUTES } from './super-admin-stale.util';

const NOW = new Date('2026-11-30T15:00:00.000Z');

function minutesAgo(minutes: number): Date {
    return new Date(NOW.getTime() - minutes * 60 * 1000);
}

interface Mocks {
    tournamentRepo: {
        findLiveStats: Mock<() => Promise<TournamentLiveStatsRow[]>>;
        findPlayStats: Mock<() => Promise<TournamentPlayStatsRow>>;
    };
    trainingSessionRepo: {
        findLiveStats: Mock<() => Promise<TrainingSessionLiveStatsRow[]>>;
        findPlayStats: Mock<() => Promise<TrainingPlayStatsRow>>;
    };
}

function tournamentRow(overrides: Partial<TournamentLiveStatsRow> = {}): TournamentLiveStatsRow {
    return {
        id: 't1',
        code: 'TOURNOI',
        name: 'Open de Nantes',
        currentRound: 3,
        validatedMatches: 5,
        totalMatches: 8,
        awaitingValidation: false,
        lastActivityAt: minutesAgo(5),
        ...overrides,
    };
}

function sessionRow(
    overrides: Partial<TrainingSessionLiveStatsRow> = {},
): TrainingSessionLiveStatsRow {
    return {
        id: 's1',
        code: 'SEANCE',
        trainingId: 'training-1',
        trainingName: 'Palet club',
        date: new Date('2026-11-30T14:00:00.000Z'),
        lastActivityAt: minutesAgo(2),
        currentRound: 2,
        validatedMatches: 1,
        totalMatches: 4,
        awaitingValidation: false,
        ...overrides,
    };
}

function setup(): { service: SuperAdminDashboardService; mocks: Mocks } {
    const mocks: Mocks = {
        tournamentRepo: {
            findLiveStats: vi.fn(async () => []),
            findPlayStats: vi.fn(async () => ({ matchesPlayed: 0, distinctPlayers: 0 })),
        },
        trainingSessionRepo: {
            findLiveStats: vi.fn(async () => []),
            findPlayStats: vi.fn(async () => ({ matchesPlayed: 0, distinctPlayers: 0 })),
        },
    };
    const service = new SuperAdminDashboardService(
        mocks.tournamentRepo as unknown as TournamentRepository,
        mocks.trainingSessionRepo as unknown as TrainingSessionRepository,
    );
    return { service, mocks };
}

function normalize(sql: unknown): string {
    return String(sql).replace(/\s+/g, ' ');
}

describe('SuperAdminDashboardService', () => {
    it('live marks a tournament stale after 30 minutes without activity', async () => {
        const { service, mocks } = setup();
        mocks.tournamentRepo.findLiveStats.mockResolvedValue([
            tournamentRow({ id: 'fresh', lastActivityAt: minutesAgo(STALE_TOURNAMENT_MINUTES) }),
            tournamentRow({ id: 'stale', lastActivityAt: minutesAgo(31) }),
            tournamentRow({ id: 'never', lastActivityAt: null }),
        ]);
        mocks.trainingSessionRepo.findLiveStats.mockResolvedValue([
            sessionRow({ id: 'idle-session', lastActivityAt: minutesAgo(45) }),
        ]);

        const dashboard = await service.getDashboard(NOW);

        expect(STALE_TOURNAMENT_MINUTES).toBe(30);
        expect(dashboard.live.map((item) => [item.id, item.isStale])).toEqual([
            ['fresh', false],
            ['stale', true],
            ['never', false],
            ['idle-session', true],
        ]);
        // Only tournaments are counted as stuck.
        expect(dashboard.staleTournaments).toBe(1);
    });

    it('describes the current round of each live item', async () => {
        const { service, mocks } = setup();
        mocks.tournamentRepo.findLiveStats.mockResolvedValue([
            tournamentRow(),
            tournamentRow({ id: 't2', currentRound: null, validatedMatches: 0, totalMatches: 0 }),
        ]);
        mocks.trainingSessionRepo.findLiveStats.mockResolvedValue([sessionRow()]);

        const dashboard = await service.getDashboard(NOW);

        expect(dashboard.live).toEqual([
            {
                kind: 'TOURNAMENT',
                id: 't1',
                code: 'TOURNOI',
                name: 'Open de Nantes',
                trainingId: null,
                progressLabel: 'Partie 3 · 5/8 matchs validés',
                progressRatio: 5 / 8,
                lastActivityAt: minutesAgo(5).toISOString(),
                isStale: false,
            },
            expect.objectContaining({
                id: 't2',
                progressLabel: 'Aucune partie lancée',
                progressRatio: 0,
            }),
            {
                kind: 'TRAINING_SESSION',
                id: 's1',
                code: 'SEANCE',
                name: 'Palet club',
                trainingId: 'training-1',
                progressLabel: 'Manche 2 · 1/4 matchs validés',
                progressRatio: 0.25,
                lastActivityAt: minutesAgo(2).toISOString(),
                isStale: false,
            },
        ]);
    });

    it('counts matches of every date', async () => {
        const { service, mocks } = setup();
        mocks.tournamentRepo.findPlayStats.mockResolvedValue({
            matchesPlayed: 120,
            distinctPlayers: 64,
        });
        mocks.trainingSessionRepo.findPlayStats.mockResolvedValue({
            matchesPlayed: 30,
            distinctPlayers: 12,
        });

        const dashboard = await service.getDashboard(NOW);

        expect(dashboard.matchesPlayed).toBe(150);
        expect(dashboard.distinctPlayers).toBe(76);
        // No period: the statistics are asked for without any date bound.
        expect(mocks.tournamentRepo.findPlayStats).toHaveBeenCalledWith();
        expect(mocks.trainingSessionRepo.findPlayStats).toHaveBeenCalledWith();

        const tournamentQuery = vi.fn(async (_sql: string, _params: unknown[]) => [
            { matchesPlayed: 0, distinctPlayers: 0 },
        ]);
        await new TournamentRepository({
            query: tournamentQuery,
        } as unknown as Repository<Tournament>).findPlayStats();
        const tournamentSql = normalize(tournamentQuery.mock.calls[0][0]);
        expect(tournamentSql).not.toMatch(/date|createdAt|finishedAt/i);
        expect(tournamentSql).toContain('m.status = $1 AND NOT m."isBye"');
    });

    it('cancelled tournaments are not counted', async () => {
        const tournamentQuery = vi.fn(async (_sql: string, _params: unknown[]) => [
            { matchesPlayed: 0, distinctPlayers: 0 },
        ]);
        await new TournamentRepository({
            query: tournamentQuery,
        } as unknown as Repository<Tournament>).findPlayStats();

        const sql = normalize(tournamentQuery.mock.calls[0][0]);
        expect(sql).toContain('JOIN tournament t ON t.id = m."tournamentId"');
        expect(sql).toContain('WHERE t.status <> $2 AND m.status = $1 AND NOT m."isBye"');
        expect(tournamentQuery.mock.calls[0][1]).toEqual([
            MatchStatus.VALIDATED,
            TournamentStatus.CANCELLED,
        ]);
    });

    it('cancelled sessions are not counted', async () => {
        const trainingQuery = vi.fn(async (_sql: string, _params: unknown[]) => [
            { matchesPlayed: 0, distinctPlayers: 0 },
        ]);
        await new TrainingSessionRepository(
            {
                query: trainingQuery,
            } as unknown as Repository<TrainingSession>,
            new TrainingClubRankingCache(),
        ).findPlayStats();

        const sql = normalize(trainingQuery.mock.calls[0][0]);
        expect(sql).toContain('WHERE s.status <> $1 AND m.status = $2 AND NOT m."isBye"');
        expect(sql).not.toMatch(/s\.date|createdAt/);
        expect(trainingQuery.mock.calls[0][1]).toEqual([
            TrainingSessionStatus.CANCELLED,
            MatchStatus.VALIDATED,
        ]);
        // Members once by member id; guests once per session and trimmed lower-case name.
        expect(sql).toContain(
            "COALESCE( 'member:' || p.member_id::text, 'guest:' || p.session_id::text || ':' || lower(btrim(p.name)) )",
        );
    });

    // Every remaining match of the round has its score: only the organizer's validation is missing.
    it('does not flag a tournament waiting for the validation of its round as stale', async () => {
        const { service, mocks } = setup();
        mocks.tournamentRepo.findLiveStats.mockResolvedValue([
            tournamentRow({
                id: 'waiting',
                awaitingValidation: true,
                lastActivityAt: minutesAgo(STALE_TOURNAMENT_MINUTES * 4),
            }),
            tournamentRow({
                id: 'stale',
                lastActivityAt: minutesAgo(STALE_TOURNAMENT_MINUTES * 4),
            }),
        ]);

        const dashboard = await service.getDashboard(NOW);

        expect(dashboard.live.map((item) => [item.id, item.isStale])).toEqual([
            ['waiting', false],
            ['stale', true],
        ]);
        expect(dashboard.staleTournaments).toBe(1);
        expect(dashboard.live[0].progressLabel).toBe(
            'Partie 3 · 5/8 matchs validés · en attente de validation',
        );
        expect(dashboard.live[1].progressLabel).toBe('Partie 3 · 5/8 matchs validés');
    });

    it('asks the live stats for the matches still to play of the current round', async () => {
        const tournamentQuery = vi.fn(async (_sql: string, _params: unknown[]) => [
            {
                id: 't1',
                code: 'T1',
                name: 'Tournoi',
                currentRound: 2,
                validatedMatches: 1,
                totalMatches: 4,
                awaitingValidation: true,
                lastActivityAt: null,
            },
        ]);

        const rows = await new TournamentRepository({
            query: tournamentQuery,
        } as unknown as Repository<Tournament>).findLiveStats();

        const sql = normalize(tournamentQuery.mock.calls[0][0]);
        expect(sql).toContain('m.status IN ($3, $4)');
        expect(sql).toContain('AS "awaitingValidation"');
        expect(tournamentQuery.mock.calls[0][1]).toEqual([
            TournamentStatus.ACTIVE,
            MatchStatus.VALIDATED,
            MatchStatus.PENDING,
            MatchStatus.ONGOING,
        ]);
        expect(rows[0].awaitingValidation).toBe(true);
    });

    it('does not flag a training session waiting for the validation of its round as stale', async () => {
        const { service, mocks } = setup();
        mocks.trainingSessionRepo.findLiveStats.mockResolvedValue([
            sessionRow({
                id: 'waiting',
                awaitingValidation: true,
                lastActivityAt: minutesAgo(STALE_TOURNAMENT_MINUTES * 4),
            }),
            sessionRow({
                id: 'stale',
                lastActivityAt: minutesAgo(STALE_TOURNAMENT_MINUTES * 4),
            }),
        ]);

        const dashboard = await service.getDashboard(NOW);

        expect(dashboard.live.map((item) => [item.id, item.isStale])).toEqual([
            ['waiting', false],
            ['stale', true],
        ]);
        expect(dashboard.live[0].progressLabel).toBe(
            'Manche 2 · 1/4 matchs validés · en attente de validation',
        );
    });

    it('asks the training live stats for the matches still to play of the last round', async () => {
        const sessionQuery = vi.fn(async (_sql: string, _params: unknown[]) => [
            {
                ...sessionRow({ awaitingValidation: true }),
                date: '2026-11-30T14:00:00.000Z',
                lastActivityAt: '2026-11-30T15:00:00.000Z',
            },
        ]);

        const rows = await new TrainingSessionRepository(
            {
                query: sessionQuery,
            } as unknown as Repository<TrainingSession>,
            new TrainingClubRankingCache(),
        ).findLiveStats();

        const sql = normalize(sessionQuery.mock.calls[0][0]);
        expect(sql).toContain('m.status IN ($3, $4)');
        expect(sql).toContain('AS "awaitingValidation"');
        expect(sessionQuery.mock.calls[0][1]).toEqual([
            TrainingSessionStatus.OPEN,
            MatchStatus.VALIDATED,
            MatchStatus.PENDING,
            MatchStatus.ONGOING,
        ]);
        expect(rows[0].awaitingValidation).toBe(true);
    });
});
