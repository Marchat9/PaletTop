import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { TrainingOwnStatsQueryDto } from '../dto/training-own-stats-query.dto';
import { TrainingMemberStatsDto } from '../responses/training-member-stats.dto';
import { TrainingParticipantViewService } from '../services/training-participant-view.service';
import { TrainingStatsService } from '../services/training-stats.service';
import { TrainingParticipantController } from './training-participant.controller';

/** The global validation pipe of the application (main.ts). */
const globalPipe = new ValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: true,
});
const parseQuery = (query: object): Promise<TrainingOwnStatsQueryDto> =>
    globalPipe.transform(query, {
        type: 'query',
        metatype: TrainingOwnStatsQueryDto,
    }) as Promise<TrainingOwnStatsQueryDto>;

function makeController() {
    const ownStats = { memberId: 'ME' } as TrainingMemberStatsDto;
    const statsService = { getOwnStats: vi.fn(() => Promise.resolve(ownStats)) };
    const controller = new TrainingParticipantController(
        {} as TrainingParticipantViewService,
        statsService as unknown as TrainingStatsService,
    );
    return { controller, statsService, ownStats };
}

describe('TrainingParticipantController.getOwnStats', () => {
    it('accepts a season id in the query', async () => {
        const { controller, statsService, ownStats } = makeController();

        const query = await parseQuery({ seasonId: '2026-09-01' });

        await expect(controller.getOwnStats('SESSION-1', 'P-ME', query)).resolves.toBe(ownStats);
        expect(statsService.getOwnStats).toHaveBeenCalledWith('SESSION-1', 'P-ME', '2026-09-01');
    });

    it('own stats ignore any member id sent in the query', async () => {
        const { controller, statsService, ownStats } = makeController();

        // The global pipe refuses the extra parameter outright...
        await expect(parseQuery({ seasonId: 'all', memberId: 'SOMEONE-ELSE' })).rejects.toThrow(
            BadRequestException,
        );

        // ...and even if it reached the handler, only the participant identifies the member.
        const smuggled = {
            seasonId: 'all',
            memberId: 'SOMEONE-ELSE',
        } as TrainingOwnStatsQueryDto;
        await expect(controller.getOwnStats('SESSION-1', 'P-ME', smuggled)).resolves.toBe(ownStats);
        expect(statsService.getOwnStats).toHaveBeenCalledWith('SESSION-1', 'P-ME', 'all');
        expect(statsService.getOwnStats.mock.calls[0]).toHaveLength(3);
    });
});
