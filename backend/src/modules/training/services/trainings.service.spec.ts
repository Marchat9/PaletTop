import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Training } from 'src/entities/training.entity';
import { TrainingMember } from 'src/entities/training-member.entity';
import { TrainingSession } from 'src/entities/training-session.entity';
import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { TrainingsService } from './trainings.service';

const publish = vi.fn();

const PASSWORD = 'secret';
const CREATED_AT = new Date('2026-01-01T18:00:00Z');

function makeService(openSessionCodes: string[] = [], adminMemberId: string | null = null) {
    const training = {
        id: 'training-1',
        code: 'CLUB-1',
        createdAt: CREATED_AT,
        adminMemberId,
        members: [
            { id: 'member-1', name: 'Thomas', code: '1111', createdAt: CREATED_AT },
            { id: 'member-2', name: 'Thomas Durand', code: '2222', createdAt: CREATED_AT },
        ],
    } as Training;

    const participantUpdate = {
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        execute: vi.fn(),
    };
    const manager = {
        update: vi.fn(),
        createQueryBuilder: vi.fn(() => ({ update: vi.fn(() => participantUpdate) })),
    };
    const dataSource = {
        transaction: vi.fn((work: (m: typeof manager) => Promise<void>) => work(manager)),
    };

    const sessionRepo = {
        findOpenCodesWithMember: vi.fn(() => Promise.resolve(openSessionCodes)),
        findOpenParticipantCodes: vi.fn((): Promise<string[]> => Promise.resolve([])),
        findByCodeOrThrow: vi.fn((code: string) =>
            Promise.resolve({ id: `id-${code}`, code } as TrainingSession),
        ),
    };
    const memberRepo = {
        create: vi.fn((data: Partial<TrainingMember>) => ({
            id: 'member-new',
            createdAt: CREATED_AT,
            ...data,
        })),
        save: vi.fn((member: TrainingMember) => Promise.resolve(member)),
        remove: vi.fn(() => Promise.resolve()),
    };
    const trainingRepo = {
        setAdminMember: vi.fn(() => Promise.resolve()),
        create: vi.fn((data: Partial<Training>) => ({
            id: 'training-new',
            createdAt: CREATED_AT,
            ...data,
        })),
        save: vi.fn((data: Training) => Promise.resolve(data)),
    };
    const adminPassword = { hash: vi.fn(() => Promise.resolve('hashed')) };
    const leaderboardService = { getLeaderboardBySessionId: vi.fn(() => Promise.resolve([])) };
    const gateway = { emitSessionUpdatedFrom: vi.fn(), emitLeaderboardUpdated: vi.fn() };

    const cache = new TrainingClubRankingCache();
    const invalidate = vi.spyOn(cache, 'invalidate');

    const service = new TrainingsService(
        trainingRepo as never,
        memberRepo as never,
        sessionRepo as never,
        { findWithAdminAuth: vi.fn(() => Promise.resolve(training)) } as never,
        leaderboardService as never,
        gateway as never,
        dataSource as never,
        adminPassword as never,
        cache,
        { publish } as never,
    );

    return {
        service,
        invalidate,
        manager,
        participantUpdate,
        sessionRepo,
        memberRepo,
        trainingRepo,
        gateway,
    };
}

describe('TrainingsService.create', () => {
    it('stores the hashed admin password, never the clear one', async () => {
        const { service, trainingRepo } = makeService();

        await service.create({ code: 'CLUB-2', name: 'Club', adminPassword: PASSWORD });

        expect(trainingRepo.create).toHaveBeenCalledWith(
            expect.objectContaining({ adminPassword: 'hashed' }),
        );
        expect(JSON.stringify(trainingRepo.create.mock.calls)).not.toContain(PASSWORD);
    });

    it('tells the super-admin about a created club, without its password', async () => {
        publish.mockClear();
        const { service } = makeService();

        await service.create({ code: 'CLUB-2', name: 'Club', adminPassword: PASSWORD }, '1.2.3.4');

        expect(publish).toHaveBeenCalledWith({
            type: NotificationEventType.TRAINING_CLUB_CREATED,
            ip: '1.2.3.4',
            name: 'Club',
        });
        expect(JSON.stringify(publish.mock.calls)).not.toContain(PASSWORD);
    });
});

describe('TrainingsService.renameMember', () => {
    it('renomme le membre et toutes ses participations, séances passées comprises', async () => {
        const { service, manager, participantUpdate } = makeService();

        const result = await service.renameMember('CLUB-1', 'member-1', {
            password: PASSWORD,
            name: 'Thomas Martin',
        });

        expect(manager.update).toHaveBeenCalledWith(TrainingMember, 'member-1', {
            name: 'Thomas Martin',
        });
        expect(participantUpdate.set).toHaveBeenCalledWith({ name: 'Thomas Martin' });
        expect(participantUpdate.where).toHaveBeenCalledWith('member_id = :memberId', {
            memberId: 'member-1',
        });
        expect(result.members.find((m) => m.id === 'member-1')?.name).toBe('Thomas Martin');
    });

    it('prévient les séances encore ouvertes, avec la séance et le classement', async () => {
        const { service, gateway } = makeService(['7599']);

        await service.renameMember('CLUB-1', 'member-1', {
            password: PASSWORD,
            name: 'Thomas Martin',
        });

        expect(gateway.emitSessionUpdatedFrom).toHaveBeenCalledWith(
            expect.objectContaining({ code: '7599' }),
        );
        expect(gateway.emitLeaderboardUpdated).toHaveBeenCalledWith('7599', []);
    });

    // Telling two players apart is the whole point: a rename must not create a new homonym.
    it('refuse un nom déjà porté dans le club, sans tenir compte de la casse', async () => {
        const { service, manager } = makeService();

        await expect(
            service.renameMember('CLUB-1', 'member-1', {
                password: PASSWORD,
                name: 'thomas durand',
            }),
        ).rejects.toThrow(ConflictException);
        expect(manager.update).not.toHaveBeenCalled();
    });

    it('accepte de changer seulement la casse de son propre nom', async () => {
        const { service, manager } = makeService();

        await service.renameMember('CLUB-1', 'member-1', { password: PASSWORD, name: 'THOMAS' });

        expect(manager.update).toHaveBeenCalledWith(TrainingMember, 'member-1', {
            name: 'THOMAS',
        });
    });

    it('refuse un membre qui n’est pas dans le club', async () => {
        const { service } = makeService();

        await expect(
            service.renameMember('CLUB-1', 'member-unknown', { password: PASSWORD, name: 'Léa' }),
        ).rejects.toThrow(NotFoundException);
    });

    // The rename is committed before the broadcast: the admin must not see an error for it.
    it('réussit même si la diffusion aux séances ouvertes échoue', async () => {
        const { service, sessionRepo } = makeService();
        sessionRepo.findOpenCodesWithMember.mockRejectedValueOnce(new Error('db down'));
        const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

        await expect(
            service.renameMember('CLUB-1', 'member-1', {
                password: PASSWORD,
                name: 'Thomas Martin',
            }),
        ).resolves.toBeDefined();
        expect(logError).toHaveBeenCalled();
        logError.mockRestore();
    });
});

describe('TrainingsService.addMember', () => {
    it('refuse un homonyme dans le club', async () => {
        const { service, memberRepo } = makeService();

        await expect(
            service.addMember('CLUB-1', { password: PASSWORD, name: '  thomas ' }),
        ).rejects.toThrow(ConflictException);
        expect(memberRepo.save).not.toHaveBeenCalled();
    });

    it('ajoute un membre au nom inédit', async () => {
        const { service } = makeService();

        const result = await service.addMember('CLUB-1', { password: PASSWORD, name: 'Léa' });

        expect(result.members.map((m) => m.name)).toContain('Léa');
    });

    it('gives a new member a code no participant uses in an open session of the club', async () => {
        const random = vi
            .spyOn(Math, 'random')
            .mockReturnValueOnce(0.33335)
            .mockReturnValue(0.44445);
        const { service, sessionRepo } = makeService();
        // A regenerated member still plays the open session with their old code.
        sessionRepo.findOpenParticipantCodes.mockResolvedValue(['3333']);

        const result = await service.addMember('CLUB-1', { password: PASSWORD, name: 'Lucie' });

        expect(sessionRepo.findOpenParticipantCodes).toHaveBeenCalledWith('training-1');
        expect(result.members.find((m) => m.name === 'Lucie')!.code).toBe('4444');
        random.mockRestore();
    });

    it('gives a new member a 4-digit code not used by another member of the club', async () => {
        const { service, memberRepo } = makeService();

        const result = await service.addMember('CLUB-1', { password: PASSWORD, name: 'Lucie' });

        const added = result.members.find((m) => m.name === 'Lucie')!;
        expect(added.code).toMatch(/^\d{4}$/);
        expect(['1111', '2222']).not.toContain(added.code);
        expect(memberRepo.create).toHaveBeenCalledWith(
            expect.objectContaining({ code: added.code }),
        );
    });
});

describe('TrainingsService.regenerateMemberCode', () => {
    it("regenerates a member's code with one used by no member of the club", async () => {
        const random = vi
            .spyOn(Math, 'random')
            .mockReturnValueOnce(0.11115)
            .mockReturnValueOnce(0.22225)
            .mockReturnValue(0.33335);
        const { service, memberRepo } = makeService();

        const result = await service.regenerateMemberCode('CLUB-1', 'member-1', PASSWORD);

        expect(result).toEqual({ id: 'member-1', name: expect.any(String), code: '3333' });
        expect(memberRepo.save).toHaveBeenCalledWith({ id: 'member-1', code: '3333' });
        random.mockRestore();
    });

    it('regenerates a code no participant uses in an open session of the club', async () => {
        const random = vi
            .spyOn(Math, 'random')
            .mockReturnValueOnce(0.33335)
            .mockReturnValue(0.44445);
        const { service, sessionRepo } = makeService();
        sessionRepo.findOpenParticipantCodes.mockResolvedValue(['3333']);

        const result = await service.regenerateMemberCode('CLUB-1', 'member-1', PASSWORD);

        expect(sessionRepo.findOpenParticipantCodes).toHaveBeenCalledWith('training-1');
        expect(result.code).toBe('4444');
        random.mockRestore();
    });

    it('refuses to regenerate the code of an unknown member', async () => {
        const { service } = makeService();

        await expect(
            service.regenerateMemberCode('CLUB-1', 'member-unknown', PASSWORD),
        ).rejects.toBeInstanceOf(NotFoundException);
    });
});

describe('TrainingsService.setAdminMember', () => {
    it('désigne un membre du groupe comme admin joueur', async () => {
        const { service, trainingRepo } = makeService();

        const result = await service.setAdminMember('CLUB-1', {
            password: PASSWORD,
            memberId: 'member-1',
        });

        expect(trainingRepo.setAdminMember).toHaveBeenCalledWith('training-1', 'member-1');
        expect(result.adminMemberId).toBe('member-1');
    });

    it('retire l’admin joueur sans memberId', async () => {
        const { service, trainingRepo } = makeService([], 'member-1');

        const result = await service.setAdminMember('CLUB-1', { password: PASSWORD });

        expect(trainingRepo.setAdminMember).toHaveBeenCalledWith('training-1', null);
        expect(result.adminMemberId).toBeNull();
    });

    it('refuse un membre qui n’appartient pas au groupe', async () => {
        const { service, trainingRepo } = makeService();

        await expect(
            service.setAdminMember('CLUB-1', { password: PASSWORD, memberId: 'member-other' }),
        ).rejects.toBeInstanceOf(NotFoundException);
        expect(trainingRepo.setAdminMember).not.toHaveBeenCalled();
    });

    it('n’annonce plus d’admin joueur une fois ce membre retiré du groupe', async () => {
        const { service } = makeService([], 'member-1');

        const result = await service.removeMember('CLUB-1', 'member-1', PASSWORD);

        expect(result.adminMemberId).toBeNull();
    });
});

describe('TrainingsService club ranking cache', () => {
    it('drops the club ranking when a member is added, renamed or removed', async () => {
        const { service, invalidate } = makeService();

        await service.addMember('CLUB-1', { password: PASSWORD, name: 'Léa' });
        await service.renameMember('CLUB-1', 'member-1', {
            password: PASSWORD,
            name: 'Thomas Martin',
        });
        await service.removeMember('CLUB-1', 'member-1', PASSWORD);

        expect(invalidate).toHaveBeenCalledTimes(3);
        expect(invalidate).toHaveBeenCalledWith('training-1');
    });

    it('keeps it when a member code is regenerated: no result moves', async () => {
        const { service, invalidate } = makeService();

        await service.regenerateMemberCode('CLUB-1', 'member-1', PASSWORD);

        expect(invalidate).not.toHaveBeenCalled();
    });
});
