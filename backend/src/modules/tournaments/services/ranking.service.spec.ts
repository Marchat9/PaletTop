import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { RealtimeGateway } from 'src/modules/realtime/realtime.gateway';
import { TournamentRepository } from '../repositories/tournament.repository';
import { SessionRepository } from '../repositories/session.repository';
import { TournamentStrategyFactory } from '../strategies/tournament-strategy.factory';
import { RankingConfig } from 'src/config/ranking.config';
import { RankingService } from './ranking.service';

const DEFAULT_RANKING_CONFIG: RankingConfig = {
    debounceMs: 500,
    burstDebounceMs: 2_000,
    burstWindowMs: 5_000,
    burstThreshold: 5,
    maxWaitMs: 5_000,
};

function configServiceOf(overrides: Partial<RankingConfig> = {}): ConfigService {
    return {
        getOrThrow: vi.fn(() => ({ ...DEFAULT_RANKING_CONFIG, ...overrides })),
    } as unknown as ConfigService;
}

describe('RankingService.scheduleRankingUpdate', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('logs a failing ranking update instead of leaving an unhandled rejection', async () => {
        const tournamentRepo = {
            findWithRelations: vi.fn().mockResolvedValue(null),
        } as unknown as TournamentRepository;
        const gateway = { emitRankingUpdated: vi.fn() } as unknown as RealtimeGateway;
        const service = new RankingService(
            tournamentRepo,
            {} as SessionRepository,
            gateway,
            {} as TournamentStrategyFactory,
            configServiceOf(),
        );
        const getRanking = vi
            .spyOn(service, 'getGlobalRanking')
            .mockRejectedValue(new NotFoundException('Tournoi introuvable'));
        const onUnhandled = vi.fn();
        process.on('unhandledRejection', onUnhandled);

        service.scheduleRankingUpdate('GONE');
        await vi.runAllTimersAsync();
        await Promise.resolve();
        process.off('unhandledRejection', onUnhandled);

        expect(getRanking).toHaveBeenCalledWith('GONE');
        expect(gateway.emitRankingUpdated).not.toHaveBeenCalled();
        expect(onUnhandled).not.toHaveBeenCalled();
    });
});

describe('RankingService.scheduleRankingUpdate adaptive debounce', () => {
    function build(config: Partial<RankingConfig> = {}): {
        service: RankingService;
        emitted: Mock;
    } {
        const emitted = vi.fn();
        const service = new RankingService(
            {} as TournamentRepository,
            {} as SessionRepository,
            { emitRankingUpdated: emitted } as unknown as RealtimeGateway,
            {} as TournamentStrategyFactory,
            configServiceOf(config),
        );
        vi.spyOn(service, 'getGlobalRanking').mockResolvedValue([]);
        return { service, emitted };
    }

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('emits once, after the short delay, when validations are rare', async () => {
        const { service, emitted } = build();

        service.scheduleRankingUpdate('T1');
        await vi.advanceTimersByTimeAsync(499);
        expect(emitted).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);

        expect(emitted).toHaveBeenCalledTimes(1);
    });

    it('waits the long delay once a burst of validations is detected', async () => {
        const { service, emitted } = build();

        for (let i = 0; i < 5; i++) {
            service.scheduleRankingUpdate('T1');
            await vi.advanceTimersByTimeAsync(100);
        }
        // 500 ms of silence would have been enough outside a burst.
        await vi.advanceTimersByTimeAsync(1_500);
        expect(emitted).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(500);

        expect(emitted).toHaveBeenCalledTimes(1);
    });

    it('never postpones the ranking beyond the maximum wait, however long the burst lasts', async () => {
        const { service, emitted } = build();

        for (let elapsed = 0; elapsed < 5_000; elapsed += 100) {
            service.scheduleRankingUpdate('T1');
            await vi.advanceTimersByTimeAsync(100);
        }

        expect(emitted).toHaveBeenCalled();
    });

    it('tracks each tournament on its own', async () => {
        const { service, emitted } = build();

        for (let i = 0; i < 5; i++) {
            service.scheduleRankingUpdate('BUSY');
        }
        service.scheduleRankingUpdate('CALM');
        await vi.advanceTimersByTimeAsync(500);

        expect(emitted).toHaveBeenCalledTimes(1);
        expect(emitted).toHaveBeenCalledWith('CALM', []);
    });

    it('takes the delays from the ranking configuration', async () => {
        const { service, emitted } = build({ debounceMs: 100 });

        service.scheduleRankingUpdate('T1');
        await vi.advanceTimersByTimeAsync(100);

        expect(emitted).toHaveBeenCalledTimes(1);
    });
});

describe('RankingService.getPlayerTeam', () => {
    const tournament = {
        id: 'T1',
        configuration: { competitionMode: 'standard' },
        teams: [{ id: 'team-1', code: 'AAA', name: 'Les Rouges', players: [] }],
    };

    function build(status: object): { service: RankingService; computeTeamStatus: Mock } {
        const computeTeamStatus = vi.fn().mockReturnValue(status);
        const service = new RankingService(
            { findWithRelations: vi.fn().mockResolvedValue(tournament) } as never,
            { findAllByTournament: vi.fn().mockResolvedValue([{ matches: [] }]) } as never,
            {} as RealtimeGateway,
            { create: vi.fn().mockReturnValue({ computeTeamStatus }) } as never,
            configServiceOf(),
        );
        return { service, computeTeamStatus };
    }

    it('adds the team status computed by the strategy to the team', async () => {
        const { service, computeTeamStatus } = build({
            eliminatedAfterQualifying: false,
        });

        const team = await service.getPlayerTeam('TRN', 'AAA');

        expect(team).toMatchObject({
            id: 'team-1',
            name: 'Les Rouges',
            eliminatedAfterQualifying: false,
        });
        expect(computeTeamStatus).toHaveBeenCalledWith(tournament, [], 'team-1');
    });

    it('refuses an unknown team code', async () => {
        const { service } = build({ eliminatedAfterQualifying: false });

        await expect(service.getPlayerTeam('TRN', 'ZZZ')).rejects.toBeInstanceOf(NotFoundException);
    });
});
