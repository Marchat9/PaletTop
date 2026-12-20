import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { CreateTrainingSessionDto } from '../dto/create-training-session.dto';
import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { TrainingMember } from 'src/entities/training-member.entity';
import { TrainingParticipant } from 'src/entities/training-participant.entity';
import { TrainingSession } from 'src/entities/training-session.entity';
import { MatchStatus } from 'src/enum/status.enum';
import {
    TrainingParticipantStatus,
    TrainingRoundStatus,
    TrainingSessionClosedBy,
    TrainingSessionStatus,
} from 'src/enum/training.enum';
import { TrainingRound } from 'src/entities/training-round.entity';
import { TrainingSessionsService } from './training-sessions.service';

// The rollback itself is done by the database; here @Transactional() just runs the method.
vi.mock('typeorm-transactional', () => ({
    Transactional: () => () => undefined,
}));

const MEMBER = {
    id: 'member-1',
    name: 'Jean Dubois',
    code: '7777',
    training: { id: 'training-1' },
} as TrainingMember;

function participant(overrides: Partial<TrainingParticipant>): TrainingParticipant {
    return {
        id: 'p1',
        name: 'Jean Dubois',
        code: '4821',
        status: TrainingParticipantStatus.PRESENT,
        member: MEMBER,
        createdAt: new Date('2026-01-01T18:00:00Z'),
        ...overrides,
    } as TrainingParticipant;
}

function makeService(
    participants: TrainingParticipant[],
    latestRound: TrainingRound | null = null,
    activeMembership: unknown = null,
    hasPlayed = false,
) {
    const session = {
        id: 'session-1',
        code: '1234',
        status: TrainingSessionStatus.OPEN,
        training: { id: 'training-1', code: 'CLUB-1' },
        participants,
        teams: [],
        date: new Date('2026-01-01T00:00:00Z'),
        createdAt: new Date('2026-01-01T00:00:00Z'),
    } as unknown as TrainingSession;

    const participantRepo = {
        create: vi.fn((data: Partial<TrainingParticipant>) => ({ id: 'new-id', ...data })),
        save: vi.fn((p: TrainingParticipant) => Promise.resolve(p)),
        remove: vi.fn(() => Promise.resolve()),
    };

    const sessionRepo = {
        touchLastActivity: vi.fn(),
        closeSession: vi.fn(() => Promise.resolve()),
        setCountsInStats: vi.fn(() => Promise.resolve()),
    };
    const roundRepo = {
        findLatestBySession: vi.fn(() => Promise.resolve(latestRound)),
        closeRound: vi.fn(() => Promise.resolve()),
    };
    const matchRepo = {
        validateEnded: vi.fn(() => Promise.resolve()),
        hasPlayed: vi.fn(() => Promise.resolve(hasPlayed)),
    };
    const cache = new TrainingClubRankingCache();
    const invalidate = vi.spyOn(cache, 'invalidate');
    const service = new TrainingSessionsService(
        sessionRepo as never,
        participantRepo as never,
        {
            findById: vi.fn(() => Promise.resolve(MEMBER)),
            findByTraining: vi.fn(() => Promise.resolve([MEMBER])),
        } as never,
        { findActiveFixedMembership: vi.fn(() => Promise.resolve(activeMembership)) } as never,
        {} as never,
        { findWithAdminAuth: vi.fn(() => Promise.resolve(session)) } as never,
        { emitSessionUpdatedFrom: vi.fn() } as never,
        roundRepo as never,
        matchRepo as never,
        cache,
        { publish: vi.fn() } as never,
    );

    return { service, session, participantRepo, sessionRepo, roundRepo, matchRepo, invalidate };
}

describe('TrainingSessionsService.checkin', () => {
    it('rend sa propre ligne au membre qui revient, code compris', async () => {
        const left = participant({ status: TrainingParticipantStatus.LEFT });
        const { service, participantRepo } = makeService([left]);

        const result = await service.checkin('1234', { password: 'pwd', memberId: MEMBER.id });

        // A new row would detach the results already played: leaderboard and history hang on the
        // participant id.
        expect(participantRepo.create).not.toHaveBeenCalled();
        expect(result.participants).toHaveLength(1);
        expect(result.participants[0]).toMatchObject({
            id: 'p1',
            // Not the member code '7777': the returning row keeps the code it was checked in with.
            code: '4821',
            status: TrainingParticipantStatus.PRESENT,
        });
    });

    it('gives a member checking in for the first time their club code', async () => {
        const { service } = makeService([]);

        const result = await service.checkin('1234', { password: 'pwd', memberId: MEMBER.id });

        expect(result.participants[0].code).toBe('7777');
    });

    it('never gives a guest the code of a club member', async () => {
        const random = vi
            .spyOn(Math, 'random')
            .mockReturnValueOnce(0.77775)
            .mockReturnValue(0.12345);
        const { service } = makeService([]);

        const result = await service.checkin('1234', { password: 'pwd', name: 'Visiteur' });

        expect(result.participants[0].code).toBe('1234');
        random.mockRestore();
    });

    it('reprend la première ligne quand un membre est déjà parti plusieurs fois', async () => {
        const older = participant({
            id: 'p-old',
            code: '1111',
            status: TrainingParticipantStatus.LEFT,
            createdAt: new Date('2026-01-01T18:00:00Z'),
        });
        const newer = participant({
            id: 'p-new',
            code: '2222',
            status: TrainingParticipantStatus.LEFT,
            createdAt: new Date('2026-01-01T19:00:00Z'),
        });
        const { service } = makeService([newer, older]);

        const result = await service.checkin('1234', { password: 'pwd', memberId: MEMBER.id });

        const present = result.participants.filter(
            (p) => p.status === TrainingParticipantStatus.PRESENT,
        );
        expect(present).toHaveLength(1);
        expect(present[0].id).toBe('p-old');
    });

    it('refuse un membre déjà présent', async () => {
        const { service } = makeService([participant({})]);

        await expect(
            service.checkin('1234', { password: 'pwd', memberId: MEMBER.id }),
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it("crée une ligne par venue pour un invité, qui n'a pas d'identité hors de la séance", async () => {
        const guestGone = participant({
            id: 'guest-1',
            name: 'Visiteur',
            member: null,
            status: TrainingParticipantStatus.LEFT,
        });
        const { service, participantRepo } = makeService([guestGone]);

        const result = await service.checkin('1234', { password: 'pwd', name: 'Visiteur' });

        expect(participantRepo.create).toHaveBeenCalled();
        expect(result.participants).toHaveLength(2);
    });

    it("refuse un invité qui porte le nom d'un membre du club, même absent de la séance", async () => {
        const { service, participantRepo } = makeService([]);

        await expect(
            service.checkin('1234', { password: 'pwd', name: '  jean DUBOIS ' }),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(participantRepo.create).not.toHaveBeenCalled();
    });

    it('refuse un invité homonyme d’un invité déjà présent', async () => {
        const guest = participant({ id: 'guest-1', name: 'Visiteur', member: null });
        const { service, participantRepo } = makeService([guest]);

        await expect(
            service.checkin('1234', { password: 'pwd', name: 'visiteur' }),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(participantRepo.create).not.toHaveBeenCalled();
    });
});

describe('TrainingSessionsService.create', () => {
    it('gives up with a 409 instead of looping when no session code is free', async () => {
        const sessionRepo = { codeExists: vi.fn(() => Promise.resolve(true)) };
        const service = new TrainingSessionsService(
            sessionRepo as never,
            {} as never,
            {} as never,
            {} as never,
            { findWithAdminAuth: vi.fn(() => Promise.resolve({ id: 't1', members: [] })) } as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            new TrainingClubRankingCache(),
            { publish: vi.fn() } as never,
        );

        await expect(service.create('CLUB', { password: 'pw' } as never)).rejects.toBeInstanceOf(
            ConflictException,
        );
        expect(sessionRepo.codeExists).toHaveBeenCalledTimes(50);
    });
});

describe('TrainingSessionsService.create notification', () => {
    function build() {
        const publish = vi.fn();
        const sameDay: Array<{ name: string | null; date: Date }> = [];
        const sessionRepo = {
            codeExists: vi.fn(() => Promise.resolve(false)),
            findOfDay: vi.fn(() => Promise.resolve(sameDay)),
            create: vi.fn((data: object) => data),
            save: vi.fn((data: object) =>
                Promise.resolve({ id: 's1', createdAt: new Date(), ...data }),
            ),
        };
        const service = new TrainingSessionsService(
            sessionRepo as never,
            {} as never,
            {} as never,
            {} as never,
            {
                findWithAdminAuth: vi.fn(() =>
                    Promise.resolve({ id: 't1', name: 'Club du jeudi', members: [] }),
                ),
            } as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            new TrainingClubRankingCache(),
            { publish } as never,
        );
        return { service, publish, sessionRepo, sameDay };
    }

    const dto = {
        password: 'pw',
        date: new Date('2026-12-10T18:00:00Z'),
        playersPerTeam: 2,
        allowedTeamSizes: [2],
    } as CreateTrainingSessionDto;

    it('tells the super-admin about a created session, with its club and the IP', async () => {
        const { service, publish } = build();

        await service.create('CLUB', dto, '1.2.3.4');

        expect(publish).toHaveBeenCalledWith({
            type: NotificationEventType.TRAINING_SESSION_CREATED,
            ip: '1.2.3.4',
            clubName: 'Club du jeudi',
            date: new Date('2026-12-10T18:00:00Z'),
        });
    });

    it('saves the trimmed name of the session', async () => {
        const { service, sessionRepo } = build();

        await service.create('CLUB', { ...dto, name: '  Tournoi du jeudi ' });

        expect(sessionRepo.create).toHaveBeenCalledWith(
            expect.objectContaining({ name: 'Tournoi du jeudi' }),
        );
    });

    it('numbers a second session of the day with the same name', async () => {
        const { service, sessionRepo, sameDay } = build();
        sameDay.push({ name: 'Tournoi', date: dto.date });

        await service.create('CLUB', { ...dto, name: 'Tournoi' });
        sameDay.push({ name: 'Tournoi (2)', date: dto.date });
        await service.create('CLUB', { ...dto, name: 'Tournoi' });

        expect(sessionRepo.create).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({ name: 'Tournoi (2)' }),
        );
        expect(sessionRepo.create).toHaveBeenNthCalledWith(
            2,
            expect.objectContaining({ name: 'Tournoi (3)' }),
        );
    });

    it('numbers a second nameless session of the day after its day label', async () => {
        const { service, sessionRepo, sameDay } = build();
        sameDay.push({ name: null, date: dto.date });

        await service.create('CLUB', dto);

        const saved = sessionRepo.create.mock.calls[0][0] as { name: string };
        expect(saved.name).toMatch(/ \(2\)$/);
        expect(saved.name).toMatch(/10\/12/);
    });

    it('saves no name when it is blank or missing', async () => {
        const { service, sessionRepo } = build();

        await service.create('CLUB', { ...dto, name: '   ' });
        await service.create('CLUB', dto);

        expect(sessionRepo.create).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({ name: null }),
        );
        expect(sessionRepo.create).toHaveBeenNthCalledWith(
            2,
            expect.objectContaining({ name: null }),
        );
    });
});

describe('TrainingSessionsService.checkin of a guest', () => {
    it('refuses a guest named like a present participant, whatever the case', async () => {
        const present = participant({ status: TrainingParticipantStatus.PRESENT });
        const { service, participantRepo } = makeService([present]);

        await expect(
            service.checkin('1234', {
                password: 'pw',
                name: ` ${present.name.toUpperCase()} `,
            } as never),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(participantRepo.save).not.toHaveBeenCalled();
    });
});

describe('TrainingSessionsService.close', () => {
    function round(statuses: { status: MatchStatus; isBye?: boolean }[]): TrainingRound {
        return {
            id: 'round-2',
            roundNumber: 2,
            status: TrainingRoundStatus.OPEN,
            matches: statuses.map((match) => ({ isBye: false, ...match })),
        } as unknown as TrainingRound;
    }

    it('closes the round in progress with the session when all its matches are validated', async () => {
        const { service, sessionRepo, roundRepo } = makeService(
            [],
            round([
                { status: MatchStatus.VALIDATED },
                // A bye needs no validation.
                { status: MatchStatus.PENDING, isBye: true },
            ]),
        );

        const closed = await service.close('1234', 'pw');

        expect(roundRepo.closeRound).toHaveBeenCalledWith('round-2');
        expect(sessionRepo.closeSession).toHaveBeenCalled();
        expect(closed.status).toBe(TrainingSessionStatus.CLOSED);
    });

    it('drops the club ranking of the training once closed, not when already closed', async () => {
        const { service, invalidate, session } = makeService([]);

        await service.close('1234', 'pw');
        expect(invalidate).toHaveBeenCalledWith('training-1');

        invalidate.mockClear();
        await service.close('1234', 'pw');
        expect(session.status).toBe(TrainingSessionStatus.CLOSED);
        expect(invalidate).not.toHaveBeenCalled();
    });

    it('validates the scored matches awaiting validation before closing the round', async () => {
        const { service, sessionRepo, roundRepo, matchRepo } = makeService(
            [],
            round([{ status: MatchStatus.VALIDATED }, { status: MatchStatus.ENDED }]),
        );

        const closed = await service.close('1234', 'pw');

        expect(matchRepo.validateEnded).toHaveBeenCalledWith('round-2');
        expect(roundRepo.closeRound).toHaveBeenCalledWith('round-2');
        expect(sessionRepo.closeSession).toHaveBeenCalled();
        expect(closed.status).toBe(TrainingSessionStatus.CLOSED);
    });

    it.each([MatchStatus.PENDING, MatchStatus.ONGOING])(
        'refuses to close the session while a match of the round is %s',
        async (status) => {
            const { service, sessionRepo, roundRepo, matchRepo } = makeService(
                [],
                round([{ status: MatchStatus.ENDED }, { status }]),
            );

            await expect(service.close('1234', 'pw')).rejects.toThrow(
                new BadRequestException(
                    "Le round 2 n'est pas terminé : tous ses matchs doivent être joués avant de clôturer la séance.",
                ),
            );
            // Nothing is validated when the closing is refused.
            expect(matchRepo.validateEnded).not.toHaveBeenCalled();
            expect(roundRepo.closeRound).not.toHaveBeenCalled();
            expect(sessionRepo.closeSession).not.toHaveBeenCalled();
        },
    );

    it('closes a session without any round', async () => {
        const { service, sessionRepo, roundRepo } = makeService([]);

        await service.close('1234', 'pw');

        expect(roundRepo.closeRound).not.toHaveBeenCalled();
        expect(sessionRepo.closeSession).toHaveBeenCalled();
    });

    it('close records ORGANIZER as closedBy', async () => {
        const { service, session, sessionRepo } = makeService([]);

        await service.close('1234', 'pw');

        expect(sessionRepo.closeSession).toHaveBeenCalledWith(
            session.id,
            expect.any(Date),
            TrainingSessionClosedBy.ORGANIZER,
        );
    });

    it('leaves an already closed session untouched', async () => {
        const { service, session, sessionRepo, roundRepo } = makeService([]);
        session.status = TrainingSessionStatus.CLOSED;

        await service.close('1234', 'pw');

        expect(roundRepo.findLatestBySession).not.toHaveBeenCalled();
        expect(sessionRepo.closeSession).not.toHaveBeenCalled();
    });

    it('close does not overwrite a cancelled session', async () => {
        const { service, session, sessionRepo, roundRepo } = makeService([]);
        session.status = TrainingSessionStatus.CANCELLED;

        await expect(service.close('1234', 'pw')).rejects.toThrow(
            new BadRequestException('Cette séance a été annulée.'),
        );
        expect(roundRepo.findLatestBySession).not.toHaveBeenCalled();
        expect(sessionRepo.closeSession).not.toHaveBeenCalled();
        expect(session.status).toBe(TrainingSessionStatus.CANCELLED);
    });
});

describe('TrainingSessionsService.removeParticipant', () => {
    const ROUND_ONE = {
        id: 'round-1',
        roundNumber: 1,
        status: TrainingRoundStatus.OPEN,
        matches: [],
    } as unknown as TrainingRound;

    it('deletes the participant when the session has no round yet', async () => {
        const { service, session, participantRepo } = makeService([
            participant({ id: 'p1' }),
            participant({ id: 'p2', name: 'Lou' }),
        ]);

        await service.removeParticipant('1234', 'p1', 'pw');

        expect(participantRepo.remove).toHaveBeenCalledTimes(1);
        expect(participantRepo.save).not.toHaveBeenCalled();
        expect(session.participants.map((p) => p.id)).toEqual(['p2']);
    });

    it('deletes a participant who never played, even once rounds were played', async () => {
        const { service, session, participantRepo, matchRepo } = makeService(
            [participant({ id: 'p1' }), participant({ id: 'p2', name: 'Lou' })],
            ROUND_ONE,
            null,
            false,
        );

        await service.removeParticipant('1234', 'p1', 'pw');

        expect(matchRepo.hasPlayed).toHaveBeenCalledWith('p1');
        expect(participantRepo.remove).toHaveBeenCalledTimes(1);
        expect(participantRepo.save).not.toHaveBeenCalled();
        expect(session.participants.map((p) => p.id)).toEqual(['p2']);
    });

    it('marks a participant who played as left, keeping the row and the results', async () => {
        const { service, session, participantRepo } = makeService(
            [participant({ id: 'p1' })],
            ROUND_ONE,
            null,
            true,
        );

        await service.removeParticipant('1234', 'p1', 'pw');

        expect(participantRepo.remove).not.toHaveBeenCalled();
        expect(participantRepo.save).toHaveBeenCalledTimes(1);
        expect(session.participants[0].status).toBe(TrainingParticipantStatus.LEFT);
    });

    it('refuses a player of an active fixed team, even before round 1, and deletes nothing', async () => {
        const { service, session, participantRepo } = makeService(
            [participant({ id: 'p1' })],
            null,
            { id: 'membership-1' },
        );

        await expect(service.removeParticipant('1234', 'p1', 'pw')).rejects.toThrow(
            BadRequestException,
        );
        expect(participantRepo.remove).not.toHaveBeenCalled();
        expect(participantRepo.save).not.toHaveBeenCalled();
        expect(session.participants).toHaveLength(1);
    });
});

describe('TrainingSessionsService.setCountsInStats', () => {
    it('writes the flag, invalidates the club ranking of the training and returns the summary', async () => {
        const { service, sessionRepo, invalidate } = makeService([]);

        const summary = await service.setCountsInStats('1234', 'pw', false);

        expect(sessionRepo.setCountsInStats).toHaveBeenCalledWith('session-1', false);
        expect(invalidate).toHaveBeenCalledWith('training-1');
        expect(summary).toMatchObject({ code: '1234', countsInStats: false });
    });
});
