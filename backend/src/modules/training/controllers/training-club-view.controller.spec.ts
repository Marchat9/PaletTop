import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { TrainingClubViewDto } from '../responses/training-club-view.dto';
import { TrainingClubViewService } from '../services/training-club-view.service';
import { CLUB_VIEW_THROTTLE, TrainingClubViewController } from './training-club-view.controller';

function makeController(getClubView = vi.fn()) {
    const service = { getClubView };
    const controller = new TrainingClubViewController(
        service as unknown as TrainingClubViewService,
    );
    return { controller, service };
}

describe('TrainingClubViewController.getClubView', () => {
    it('returns the view of the service', async () => {
        const view = { clubName: 'Club' } as TrainingClubViewDto;
        const { controller, service } = makeController(vi.fn().mockResolvedValue(view));

        await expect(controller.getClubView('CLUB', '6195')).resolves.toBe(view);
        expect(service.getClubView).toHaveBeenCalledWith('CLUB', '6195');
    });

    it('lets the HTTP errors of the service through', async () => {
        const { controller } = makeController(
            vi.fn().mockRejectedValue(new NotFoundException('Code club ou code joueur incorrect.')),
        );

        await expect(controller.getClubView('CLUB', '0000')).rejects.toThrow(NotFoundException);
    });

    it('wraps an unexpected error', async () => {
        const { controller } = makeController(vi.fn().mockRejectedValue(new Error('boom')));

        await expect(controller.getClubView('CLUB', '6195')).rejects.toThrow(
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
