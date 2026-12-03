import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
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

interface StoredSeason {
    name: string;
    startsOn: string;
    endsOn: string | null;
}

function makeService(stored: StoredSeason[] = [], firstSessionDay: string | null = '2026-09-08') {
    const rows = stored.map((season, index) => ({ id: `ms-${index}`, ...season }));
    const store = (season: TrainingManualSeason) => {
        const existing = rows.find((row) => row.id === season.id);
        if (existing) Object.assign(existing, season);
        else rows.push({ ...season, id: `ms-${rows.length}` });
    };
    const manualSeasonRepo = {
        findByTraining: vi.fn(() =>
            Promise.resolve(rows.map((row) => ({ ...row }) as TrainingManualSeason)),
        ),
        create: vi.fn((data: Partial<TrainingManualSeason>) => ({ ...data })),
        save: vi.fn((season: TrainingManualSeason) => {
            store(season);
            return Promise.resolve(season);
        }),
        saveAll: vi.fn((seasons: TrainingManualSeason[]) => {
            seasons.forEach(store);
            return Promise.resolve();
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
        it('returns the newest season by default', async () => {
            const { service } = makeService();

            const resolved = await service.resolve(TRAINING);

            expect(resolved.season?.id).toBe('2026-09-01');
            expect(resolved.seasons.map((season) => season.name)).toEqual(['Saison 2026-2027']);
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

        it('refuses an unknown season', async () => {
            const { service } = makeService();

            await expect(service.resolve(TRAINING, '2020-09-01')).rejects.toThrow(
                new BadRequestException('Saison introuvable.'),
            );
        });
    });

    describe('startManualSeason', () => {
        it('refuses a future start', async () => {
            const { service, manualSeasonRepo } = makeService();

            await expect(
                service.startManualSeason('CLUB-1', 'secret', {
                    startsOn: '2026-11-30',
                    endsOn: null,
                    name: 'Hiver',
                }),
            ).rejects.toBeInstanceOf(BadRequestException);
            expect(manualSeasonRepo.saveAll).not.toHaveBeenCalled();
        });

        it('refuses a start more than one year back', async () => {
            const { service, manualSeasonRepo } = makeService([], null);

            await expect(
                service.startManualSeason('CLUB-1', 'secret', {
                    startsOn: '2025-11-28',
                    endsOn: null,
                    name: 'Hiver',
                }),
            ).rejects.toThrow(
                new BadRequestException(
                    "Une saison ne peut pas commencer plus d'un an dans le passé : au plus tôt le 29/11/2025.",
                ),
            );
            expect(manualSeasonRepo.saveAll).not.toHaveBeenCalled();
        });

        it('accepts a start exactly one year back', async () => {
            const { service, manualSeasonRepo } = makeService([], null);

            await service.startManualSeason('CLUB-1', 'secret', {
                startsOn: '2025-11-29',
                endsOn: null,
                name: 'Hiver',
            });

            expect(manualSeasonRepo.saveAll).toHaveBeenCalledWith([
                expect.objectContaining({ name: 'Hiver', startsOn: '2025-11-29' }),
            ]);
        });

        it('refuses an end before the start', async () => {
            const { service, manualSeasonRepo } = makeService();

            await expect(
                service.startManualSeason('CLUB-1', 'secret', {
                    startsOn: '2026-10-01',
                    endsOn: '2026-09-30',
                    name: 'Hiver',
                }),
            ).rejects.toBeInstanceOf(BadRequestException);
            expect(manualSeasonRepo.saveAll).not.toHaveBeenCalled();
        });

        it('refuses a start on or before the latest manual start', async () => {
            const { service, manualSeasonRepo } = makeService([
                { name: 'Automne', startsOn: '2026-10-01', endsOn: '2026-10-31' },
            ]);

            for (const startsOn of ['2026-10-01', '2026-09-15']) {
                await expect(
                    service.startManualSeason('CLUB-1', 'secret', {
                        startsOn,
                        endsOn: null,
                        name: 'Hiver',
                    }),
                ).rejects.toThrow(
                    new ConflictException(
                        'Une nouvelle saison doit commencer après le 01/10/2026, début de la dernière saison manuelle.',
                    ),
                );
            }
            expect(manualSeasonRepo.saveAll).not.toHaveBeenCalled();
        });

        it('cuts the running manual season and adds the new one in a single write', async () => {
            const { service, manualSeasonRepo } = makeService([
                { name: 'Automne', startsOn: '2026-10-01', endsOn: null },
            ]);

            await service.startManualSeason('CLUB-1', 'secret', {
                startsOn: '2026-11-15',
                endsOn: null,
                name: 'Hiver',
            });

            expect(manualSeasonRepo.saveAll).toHaveBeenCalledTimes(1);
            expect(manualSeasonRepo.saveAll).toHaveBeenCalledWith([
                expect.objectContaining({ name: 'Automne', endsOn: '2026-11-14' }),
                expect.objectContaining({ name: 'Hiver', startsOn: '2026-11-15', endsOn: null }),
            ]);
            expect(manualSeasonRepo.save).not.toHaveBeenCalled();
        });

        it('drops the club ranking of the training: its seasons changed', async () => {
            const { service, invalidate } = makeService([]);

            await service.startManualSeason('CLUB-1', 'secret', {
                startsOn: '2026-11-15',
                endsOn: null,
                name: 'Hiver',
            });

            expect(invalidate).toHaveBeenCalledTimes(1);
        });

        it('ends the running manual season the day before', async () => {
            const { service, rows } = makeService([
                { name: 'Automne', startsOn: '2026-10-01', endsOn: null },
            ]);

            const seasons = await service.startManualSeason('CLUB-1', 'secret', {
                startsOn: '2026-11-15',
                endsOn: null,
                name: 'Hiver',
            });

            expect(rows.find((row) => row.name === 'Automne')?.endsOn).toBe('2026-11-14');
            expect(seasons.slice(0, 2)).toEqual([
                { id: '2026-11-15', name: 'Hiver', from: '2026-11-15', to: null, manual: true },
                {
                    id: '2026-10-01',
                    name: 'Automne',
                    from: '2026-10-01',
                    to: '2026-11-15',
                    manual: true,
                },
            ]);
        });

        it('defaults the name to "<season> (2)", then (3) for the next one', async () => {
            const { service, rows } = makeService();

            await service.startManualSeason('CLUB-1', 'secret', {
                startsOn: '2026-10-01',
                endsOn: null,
                name: null,
            });
            await service.startManualSeason('CLUB-1', 'secret', {
                startsOn: '2026-11-01',
                endsOn: null,
                name: null,
            });

            expect(rows.map((row) => row.name)).toEqual([
                'Saison 2026-2027 (2)',
                'Saison 2026-2027 (3)',
            ]);
        });

        it('refuses a wrong password', async () => {
            const { service, manualSeasonRepo } = makeService();

            await expect(
                service.startManualSeason('CLUB-1', 'wrong', {
                    startsOn: '2026-10-01',
                    endsOn: null,
                    name: 'Hiver',
                }),
            ).rejects.toThrow(new NotFoundException(AUTH_ERROR));
            expect(manualSeasonRepo.saveAll).not.toHaveBeenCalled();
        });
    });

    describe('resumeAutomatic', () => {
        it('ends the running manual season yesterday', async () => {
            const { service, rows } = makeService([
                { name: 'Automne', startsOn: '2026-10-01', endsOn: null },
            ]);

            const seasons = await service.resumeAutomatic('CLUB-1', 'secret');

            expect(rows[0].endsOn).toBe('2026-11-28');
            expect(seasons[0]).toEqual({
                id: '2026-11-29',
                name: 'Saison 2026-2027 (2)',
                from: '2026-11-29',
                to: null,
                manual: false,
            });
        });

        it('names the resumed season after a default-named manual one: (2) then (3)', async () => {
            const { service } = makeService();

            await service.startManualSeason('CLUB-1', 'secret', {
                startsOn: '2026-11-01',
                endsOn: null,
                name: null,
            });
            const seasons = await service.resumeAutomatic('CLUB-1', 'secret');

            expect(seasons.map((season) => season.name)).toEqual([
                'Saison 2026-2027 (3)',
                'Saison 2026-2027 (2)',
                'Saison 2026-2027',
            ]);
        });

        it('deletes the running manual season when it started today', async () => {
            const { service, manualSeasonRepo, rows } = makeService([
                { name: 'Automne', startsOn: '2026-10-01', endsOn: '2026-11-28' },
                { name: 'Hiver', startsOn: '2026-11-29', endsOn: null },
            ]);

            await service.resumeAutomatic('CLUB-1', 'secret');

            expect(manualSeasonRepo.remove).toHaveBeenCalledTimes(1);
            expect(rows.map((row) => row.name)).toEqual(['Automne']);
        });

        it('drops the club ranking when going back to automatic seasons', async () => {
            const { service, invalidate } = makeService([
                { name: 'Automne', startsOn: '2026-10-01', endsOn: null },
            ]);

            await service.resumeAutomatic('CLUB-1', 'secret');

            expect(invalidate).toHaveBeenCalledTimes(1);
        });

        it('refuses when already automatic', async () => {
            const { service, manualSeasonRepo } = makeService([
                { name: 'Automne', startsOn: '2026-10-01', endsOn: '2026-10-31' },
            ]);

            await expect(service.resumeAutomatic('CLUB-1', 'secret')).rejects.toThrow(
                new BadRequestException('Les saisons sont déjà automatiques.'),
            );
            expect(manualSeasonRepo.save).not.toHaveBeenCalled();
            expect(manualSeasonRepo.remove).not.toHaveBeenCalled();
        });

        it('refuses a wrong password', async () => {
            const { service } = makeService([
                { name: 'Automne', startsOn: '2026-10-01', endsOn: null },
            ]);

            await expect(service.resumeAutomatic('CLUB-1', 'wrong')).rejects.toThrow(
                new NotFoundException(AUTH_ERROR),
            );
        });
    });
});
