import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { TrainingClubViewDto } from '../responses/training-club-view.dto';
import { TrainingMemberStatsDto } from '../responses/training-member-stats.dto';
import { TrainingStatsService } from '../services/training-stats.service';
import { TrainingClubViewService } from '../services/training-club-view.service';
import {
    CLUB_VIEW_PAGE_SIZE,
    CLUB_VIEW_THROTTLE,
    TrainingClubViewController,
} from './training-club-view.controller';

function makeController(
    getClubView = vi.fn(),
    getClubMemberStats = vi.fn(),
    getClubRanking = vi.fn(),
) {
    const service = { getClubView, getClubRanking };
    const statsService = { getClubMemberStats };
    const controller = new TrainingClubViewController(
        service as unknown as TrainingClubViewService,
        statsService as unknown as TrainingStatsService,
    );
    return { controller, service, statsService };
}

describe('TrainingClubViewController.getClubView', () => {
    it('returns the view of the service', async () => {
        const view = { clubName: 'Club' } as TrainingClubViewDto;
        const { controller, service } = makeController(vi.fn().mockResolvedValue(view));

        await expect(controller.getClubView('CLUB', '6195', {})).resolves.toBe(view);
        expect(service.getClubView).toHaveBeenCalledWith('CLUB', '6195', {
            pastOffset: 0,
            pageSize: CLUB_VIEW_PAGE_SIZE,
            sessionCode: undefined,
        });
    });

    it('passes the page of past sessions and the session to focus on', async () => {
        const { controller, service } = makeController(vi.fn().mockResolvedValue({}));

        await controller.getClubView('CLUB', '6195', { pastOffset: 20, sessionCode: 'S1' });

        expect(service.getClubView).toHaveBeenCalledWith('CLUB', '6195', {
            pastOffset: 20,
            pageSize: CLUB_VIEW_PAGE_SIZE,
            sessionCode: 'S1',
        });
    });

    it('serves ten past sessions per page', () => {
        expect(CLUB_VIEW_PAGE_SIZE).toBe(10);
    });

    it('lets the HTTP errors of the service through', async () => {
        const { controller } = makeController(
            vi.fn().mockRejectedValue(new NotFoundException('Code club ou code joueur incorrect.')),
        );

        await expect(controller.getClubView('CLUB', '0000', {})).rejects.toThrow(NotFoundException);
    });

    it('wraps an unexpected error', async () => {
        const { controller } = makeController(vi.fn().mockRejectedValue(new Error('boom')));

        await expect(controller.getClubView('CLUB', '6195', {})).rejects.toThrow(
            'Erreur lors de la récupération du club.',
        );
    });

    it('is rate limited to 30 requests per minute', () => {
        expect(CLUB_VIEW_THROTTLE).toEqual({ limit: 30, ttl: 60_000 });
        const handler = TrainingClubViewController.prototype.getClubView;
        expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(30);
        expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(60_000);
    });
});

describe('TrainingClubViewController.getStats', () => {
    it('returns the statistics, passing the season of the query', async () => {
        const stats = { memberId: 'm1' } as TrainingMemberStatsDto;
        const { controller, statsService } = makeController(
            vi.fn(),
            vi.fn().mockResolvedValue(stats),
        );

        await expect(controller.getStats('CLUB', '6195', { seasonId: 'all' })).resolves.toBe(stats);
        expect(statsService.getClubMemberStats).toHaveBeenCalledWith('CLUB', '6195', 'all');
    });

    it('lets the HTTP errors of the service through', async () => {
        const { controller } = makeController(
            vi.fn(),
            vi.fn().mockRejectedValue(new NotFoundException('Code club ou code joueur incorrect.')),
        );

        await expect(controller.getStats('CLUB', '0000', {})).rejects.toThrow(NotFoundException);
    });

    it('wraps an unexpected error', async () => {
        const { controller } = makeController(vi.fn(), vi.fn().mockRejectedValue(new Error('x')));

        await expect(controller.getStats('CLUB', '6195', {})).rejects.toThrow(
            'Erreur lors de la récupération des statistiques.',
        );
    });

    it('shares the rate limit of the club view', () => {
        const handler = TrainingClubViewController.prototype.getStats;
        expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(30);
        expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(60_000);
    });
});

describe('TrainingClubViewController.getClubRanking', () => {
    it('returns the ranking of the season of the query', async () => {
        const ranking = { entries: [] };
        const { controller, service } = makeController(
            vi.fn(),
            vi.fn(),
            vi.fn().mockResolvedValue(ranking),
        );

        await expect(controller.getClubRanking('CLUB', '6195', { seasonId: 'all' })).resolves.toBe(
            ranking,
        );
        expect(service.getClubRanking).toHaveBeenCalledWith('CLUB', '6195', 'all');
    });

    it('lets the HTTP errors of the service through', async () => {
        const { controller } = makeController(
            vi.fn(),
            vi.fn(),
            vi.fn().mockRejectedValue(new NotFoundException('Code club ou code joueur incorrect.')),
        );

        await expect(controller.getClubRanking('CLUB', '0000', {})).rejects.toThrow(
            NotFoundException,
        );
    });

    it('shares the rate limit of the club view', () => {
        const handler = TrainingClubViewController.prototype.getClubRanking;
        expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(30);
        expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(60_000);
    });
});
