import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Training } from 'src/entities/training.entity';
import { TrainingManualSeason } from 'src/entities/training-manual-season.entity';
import { AdminPasswordService } from 'src/modules/admin-password/admin-password.service';
import { TrainingManualSeasonRepository } from '../repositories/training-manual-season.repository';
import { TrainingRepository } from '../repositories/training.repository';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import { TrainingAuthService } from './training-auth.service';
import { TrainingSeasonsService } from './training-seasons.service';

const TRAINING = { id: 'training-1', code: 'CLUB-1' } as Training;
const AUTH_ERROR = 'Entraînement introuvable ou mot de passe invalide';
const END_BEFORE_START = 'La fin de la saison ne peut pas précéder son début.';

interface StoredSeason {
    id: string;
    name: string;
    startsOn: string;
    endsOn: string;
    trainingId?: string;
}

const AUTUMN: StoredSeason = {
    id: 'ms-autumn',
    name: 'Champ interne automne',
    startsOn: '2026-10-01',
    endsOn: '2026-11-15',
};

function makeService(stored: StoredSeason[] = [], firstSessionDay: string | null = '2026-09-08') {
    const rows = stored.map((season) => ({ trainingId: TRAINING.id, ...season }));
    const manualSeasonRepo = {
        findByTraining: vi.fn(() =>
            Promise.resolve(rows.map((row) => ({ ...row }) as unknown as TrainingManualSeason)),
        ),
        findById: vi.fn((id: string, trainingId: string) =>
            Promise.resolve(
                (rows.find((row) => row.id === id && row.trainingId === trainingId) ??
                    null) as unknown as TrainingManualSeason | null,
            ),
        ),
        create: vi.fn((data: Partial<TrainingManualSeason>) => ({ ...data })),
        save: vi.fn((season: TrainingManualSeason) => {
            const existing = rows.find((row) => row.id === season.id);
            if (existing) Object.assign(existing, season);
            else rows.push({ trainingId: TRAINING.id, ...season, id: `ms-${rows.length}` });
            return Promise.resolve(season);
        }),
        remove: vi.fn((season: TrainingManualSeason) => {
            rows.splice(
                rows.findIndex((row) => row.id === season.id),
                1,
            );
            return Promise.resolve();
        }),
    };
    const sessionRepo = {
        findFirstDayByTraining: vi.fn(() => Promise.resolve(firstSessionDay)),
    };
    const trainingRepo = {
        findAdminPasswordHash: vi.fn(() => Promise.resolve('hash')),
        findForAdmin: vi.fn(() => Promise.resolve(TRAINING)),
    };
    const adminPassword = {
        verify: vi.fn((_hash: string, password: string) => Promise.resolve(password === 'secret')),
    };
    const authService = new TrainingAuthService(
        trainingRepo as unknown as TrainingRepository,
        adminPassword as unknown as AdminPasswordService,
    );
    const cache = new TrainingClubRankingCache();
    const invalidate = vi.spyOn(cache, 'invalidate');
    const service = new TrainingSeasonsService(
        authService,
        manualSeasonRepo as unknown as TrainingManualSeasonRepository,
        sessionRepo as unknown as TrainingSessionRepository,
        cache,
    );
    return { service, manualSeasonRepo, rows, invalidate };
}

describe('TrainingSeasonsService', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        // 29 November 2026, 11:00 in Paris.
        vi.setSystemTime(new Date('2026-11-29T10:00:00Z'));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('resolve', () => {
        it('returns the automatic season of today when no season is asked for, not a custom one', async () => {
            const { service } = makeService([AUTUMN]);

            const resolved = await service.resolve(TRAINING);

            expect(resolved.season?.id).toBe('2026-09-01');
            expect(resolved.seasons.map((season) => season.name)).toEqual([
                'Champ interne automne',
                'Saison 2026-2027',
            ]);
        });

        it('returns the season containing the default day when no season is asked for', async () => {
            const { service } = makeService([], '2025-10-01');

            const resolved = await service.resolve(TRAINING, undefined, '2026-03-15');

            expect(resolved.season?.id).toBe('2025-09-01');
            await expect(
                service.resolve(TRAINING, '2026-09-01', '2026-03-15'),
            ).resolves.toMatchObject({ season: { id: '2026-09-01' } });
        });

        it('returns no season for "all"', async () => {
            const { service } = makeService();

            await expect(service.resolve(TRAINING, 'all')).resolves.toMatchObject({ season: null });
        });

        it('finds a custom season by its id', async () => {
            const { service } = makeService([AUTUMN]);

            await expect(service.resolve(TRAINING, 'ms-autumn')).resolves.toMatchObject({
                season: { id: 'ms-autumn', from: '2026-10-01', to: '2026-11-16' },
            });
        });

        it('maps an old date id to the converted custom season starting that day', async () => {
            const { service } = makeService([AUTUMN]);

            await expect(service.resolve(TRAINING, '2026-10-01')).resolves.toMatchObject({
                season: { id: 'ms-autumn' },
            });
        });

        it('falls back to the default season for an unknown date id', async () => {
            const { service } = makeService([AUTUMN]);

            await expect(service.resolve(TRAINING, '2020-09-01')).resolves.toMatchObject({
                season: { id: '2026-09-01' },
            });
        });

        it('still refuses an unknown id that is not a date', async () => {
            const { service } = makeService();

            await expect(service.resolve(TRAINING, 'nope')).rejects.toThrow(
                new BadRequestException('Saison introuvable.'),
            );
        });
    });

    describe('createSeason', () => {
        const INPUT = { name: 'Hiver', startsOn: '2026-12-01', endsOn: '2027-02-28' };

        it('stores a season that overlaps an automatic one and invalidates the ranking cache', async () => {
            const { service, manualSeasonRepo, invalidate } = makeService();

            const seasons = await service.createSeason('CLUB-1', 'secret', INPUT);

            expect(manualSeasonRepo.save).toHaveBeenCalledWith(
                expect.objectContaining({ ...INPUT, training: TRAINING }),
            );
            expect(invalidate).toHaveBeenCalledWith('training-1');
            expect(seasons.map((season) => season.name)).toEqual(['Hiver', 'Saison 2026-2027']);
            expect(seasons[1].to).toBe('2027-09-01');
        });

        it('accepts a start in the future', async () => {
            const { service } = makeService();

            await expect(
                service.createSeason('CLUB-1', 'secret', {
                    name: 'Janv 27',
                    startsOn: '2027-01-04',
                    endsOn: '2027-01-31',
                }),
            ).resolves.toHaveLength(2);
        });

        it('accepts a one-day season', async () => {
            const { service } = makeService();

            await expect(
                service.createSeason('CLUB-1', 'secret', {
                    name: 'Tournoi',
                    startsOn: '2026-12-19',
                    endsOn: '2026-12-19',
                }),
            ).resolves.toHaveLength(2);
        });

        it('refuses an end before the start and writes nothing', async () => {
            const { service, manualSeasonRepo, invalidate } = makeService();

            await expect(
                service.createSeason('CLUB-1', 'secret', {
                    name: 'Hiver',
                    startsOn: '2026-12-20',
                    endsOn: '2026-12-15',
                }),
            ).rejects.toThrow(new BadRequestException(END_BEFORE_START));
            expect(manualSeasonRepo.save).not.toHaveBeenCalled();
            expect(invalidate).not.toHaveBeenCalled();
        });

        it('refuses a wrong admin password', async () => {
            const { service, manualSeasonRepo } = makeService();

            await expect(service.createSeason('CLUB-1', 'wrong', INPUT)).rejects.toThrow(
                AUTH_ERROR,
            );
            expect(manualSeasonRepo.save).not.toHaveBeenCalled();
        });
    });

    describe('updateSeason', () => {
        it('changes the name and the dates of a custom season', async () => {
            const { service, rows, invalidate } = makeService([AUTUMN]);

            await service.updateSeason('CLUB-1', 'secret', 'ms-autumn', {
                name: 'Automne',
                startsOn: '2026-10-05',
                endsOn: '2026-12-10',
            });

            expect(rows[0]).toMatchObject({
                name: 'Automne',
                startsOn: '2026-10-05',
                endsOn: '2026-12-10',
            });
            expect(invalidate).toHaveBeenCalledWith('training-1');
        });

        it('refuses an end before the start', async () => {
            const { service, manualSeasonRepo } = makeService([AUTUMN]);

            await expect(
                service.updateSeason('CLUB-1', 'secret', 'ms-autumn', {
                    name: 'Automne',
                    startsOn: '2026-10-05',
                    endsOn: '2026-10-01',
                }),
            ).rejects.toThrow(new BadRequestException(END_BEFORE_START));
            expect(manualSeasonRepo.save).not.toHaveBeenCalled();
        });

        it('refuses an automatic season id', async () => {
            const { service } = makeService([AUTUMN]);

            await expect(
                service.updateSeason('CLUB-1', 'secret', '2026-09-01', {
                    name: 'x',
                    startsOn: '2026-09-01',
                    endsOn: '2026-09-30',
                }),
            ).rejects.toThrow(new NotFoundException('Saison introuvable.'));
        });

        it('refuses a season of another training', async () => {
            const { service } = makeService([{ ...AUTUMN, trainingId: 'training-2' }]);

            await expect(
                service.updateSeason('CLUB-1', 'secret', 'ms-autumn', {
                    name: 'x',
                    startsOn: '2026-10-01',
                    endsOn: '2026-10-30',
                }),
            ).rejects.toThrow(NotFoundException);
        });
    });

    describe('deleteSeason', () => {
        it('removes a custom season, keeps the automatic ones and invalidates the cache', async () => {
            const { service, rows, invalidate } = makeService([AUTUMN]);

            const seasons = await service.deleteSeason('CLUB-1', 'secret', 'ms-autumn');

            expect(rows).toHaveLength(0);
            expect(seasons.map((season) => season.id)).toEqual(['2026-09-01']);
            expect(invalidate).toHaveBeenCalledWith('training-1');
        });

        it('refuses an unknown season', async () => {
            const { service } = makeService();

            await expect(service.deleteSeason('CLUB-1', 'secret', 'ms-none')).rejects.toThrow(
                NotFoundException,
            );
        });
    });
});
