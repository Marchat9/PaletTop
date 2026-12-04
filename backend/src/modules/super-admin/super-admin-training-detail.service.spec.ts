import { describe, expect, it, vi, type Mock } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { Training } from 'src/entities/training.entity';
import { TrainingMember } from 'src/entities/training-member.entity';
import { TrainingSession } from 'src/entities/training-session.entity';
import { MatchStatus } from 'src/enum/status.enum';
import {
    TrainingRoundStatus,
    TrainingSessionClosedBy,
    TrainingSessionStatus,
} from 'src/enum/training.enum';
import { TrainingMemberRepository } from 'src/modules/training/repositories/training-member.repository';
import {
    TrainingMemberStatsRow,
    TrainingSessionRepository,
    TrainingSessionStatsRow,
} from 'src/modules/training/repositories/training-session.repository';
import { TrainingRepository } from 'src/modules/training/repositories/training.repository';
import {
    TrainingClubLeaderboardEntryDto,
    TrainingLeaderboardEntryDto,
} from 'src/modules/training/responses/training-leaderboard.dto';
import {
    TrainingMatchDto,
    TrainingRoundDto,
} from 'src/modules/training/responses/training-round.dto';
import { TrainingSessionPublicDto } from 'src/modules/training/responses/training-session.dto';
import { TrainingLeaderboardService } from 'src/modules/training/services/training-leaderboard.service';
import { TrainingRoundsService } from 'src/modules/training/services/training-rounds.service';
import { TrainingSessionsService } from 'src/modules/training/services/training-sessions.service';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { SuperAdminTrainingDetailService } from './super-admin-training-detail.service';

const TRAINING_ID = '11111111-1111-4111-8111-111111111111';
const SESSION_ID = '22222222-2222-4222-8222-222222222222';

interface Mocks {
    trainingRepo: { findById: Mock<(id: string) => Promise<Training | null>> };
    trainingSessionRepo: {
        findStatsByTraining: Mock<(id: string) => Promise<TrainingSessionStatsRow[]>>;
        findMemberStatsByTraining: Mock<(id: string) => Promise<TrainingMemberStatsRow[]>>;
        findLatestNotCancelledCode: Mock<(id: string) => Promise<string | null>>;
        findByIdWithTraining: Mock<(id: string) => Promise<TrainingSession | null>>;
    };
    trainingMemberRepo: {
        findByTraining: Mock<(id: string) => Promise<TrainingMember[]>>;
        countByTraining: Mock<(id: string) => Promise<number>>;
    };
    sessionsService: { getPublic: Mock<(code: string) => Promise<TrainingSessionPublicDto>> };
    roundsService: { listRounds: Mock<(code: string) => Promise<TrainingRoundDto[]>> };
    leaderboardService: {
        getLeaderboard: Mock<(code: string) => Promise<TrainingLeaderboardEntryDto[]>>;
        getClubLeaderboard: Mock<(code: string) => Promise<TrainingClubLeaderboardEntryDto[]>>;
    };
    appSettingsService: { get: Mock<() => Promise<{ enabled: boolean; idleHours: number }>> };
}

const TRAINING = {
    id: TRAINING_ID,
    code: 'CLUB',
    name: 'Palet club',
    description: 'Le jeudi',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    adminMemberId: null,
} as unknown as Training;

function sessionRow(overrides: Partial<TrainingSessionStatsRow> = {}): TrainingSessionStatsRow {
    return {
        id: 's1',
        code: 'S1',
        date: new Date('2026-03-01T18:00:00.000Z'),
        status: TrainingSessionStatus.CLOSED,
        closedAt: new Date('2026-03-01T21:00:00.000Z'),
        closedBy: TrainingSessionClosedBy.ORGANIZER,
        cancelledFromStatus: null,
        lastActivityAt: new Date('2026-03-01T20:30:00.000Z'),
        participantsCount: 8,
        roundsCount: 3,
        validatedMatchesCount: 6,
        lastRoundHasUnfinishedMatch: false,
        ...overrides,
    };
}

function sessionEntity(trainingId = TRAINING_ID): TrainingSession {
    return {
        id: SESSION_ID,
        code: 'SESS',
        status: TrainingSessionStatus.CLOSED,
        lastActivityAt: new Date('2026-03-01T20:30:00.000Z'),
        training: { id: trainingId, code: 'OTHR' },
    } as unknown as TrainingSession;
}

function match(status: MatchStatus, isBye = false): TrainingMatchDto {
    return { status, isBye } as TrainingMatchDto;
}

function round(roundNumber: number, matches: TrainingMatchDto[]): TrainingRoundDto {
    return { id: `r${roundNumber}`, roundNumber, status: TrainingRoundStatus.CLOSED, matches };
}

function setup(): { service: SuperAdminTrainingDetailService; mocks: Mocks } {
    const mocks: Mocks = {
        trainingRepo: { findById: vi.fn(async () => TRAINING) },
        trainingSessionRepo: {
            findStatsByTraining: vi.fn(async () => []),
            findMemberStatsByTraining: vi.fn(async () => []),
            findLatestNotCancelledCode: vi.fn(async () => null),
            findByIdWithTraining: vi.fn(async () => sessionEntity()),
        },
        trainingMemberRepo: {
            findByTraining: vi.fn(async () => []),
            countByTraining: vi.fn(async () => 0),
        },
        sessionsService: {
            getPublic: vi.fn(async () => ({ id: SESSION_ID }) as TrainingSessionPublicDto),
        },
        roundsService: { listRounds: vi.fn(async () => []) },
        leaderboardService: {
            getLeaderboard: vi.fn(async () => []),
            getClubLeaderboard: vi.fn(async () => []),
        },
        appSettingsService: { get: vi.fn(async () => ({ enabled: true, idleHours: 24 })) },
    };
    const service = new SuperAdminTrainingDetailService(
        mocks.trainingRepo as unknown as TrainingRepository,
        mocks.trainingSessionRepo as unknown as TrainingSessionRepository,
        mocks.trainingMemberRepo as unknown as TrainingMemberRepository,
        mocks.sessionsService as unknown as TrainingSessionsService,
        mocks.roundsService as unknown as TrainingRoundsService,
        mocks.leaderboardService as unknown as TrainingLeaderboardService,
        mocks.appSettingsService as unknown as AppSettingsService,
    );
    return { service, mocks };
}

describe('SuperAdminTrainingDetailService', () => {
    it('throws when the training does not exist', async () => {
        const { service, mocks } = setup();
        mocks.trainingRepo.findById.mockResolvedValue(null);

        await expect(service.getOverview(TRAINING_ID)).rejects.toThrow(
            new NotFoundException('Entraînement introuvable.'),
        );
    });

    it('overview counts the sessions not cancelled and keeps the five most recent', async () => {
        const { service, mocks } = setup();
        mocks.trainingMemberRepo.countByTraining.mockResolvedValue(12);
        mocks.trainingSessionRepo.findStatsByTraining.mockResolvedValue([
            sessionRow({
                id: 'open',
                date: new Date('2026-07-01T18:00:00.000Z'),
                status: TrainingSessionStatus.OPEN,
                validatedMatchesCount: 2,
            }),
            sessionRow({
                id: 'cancelled',
                date: new Date('2026-06-01T18:00:00.000Z'),
                status: TrainingSessionStatus.CANCELLED,
                validatedMatchesCount: 50,
            }),
            ...[5, 4, 3, 2].map((month) =>
                sessionRow({
                    id: `m${month}`,
                    date: new Date(`2026-0${month}-01T18:00:00.000Z`),
                    validatedMatchesCount: 1,
                }),
            ),
        ]);

        const overview = await service.getOverview(TRAINING_ID);

        expect(overview).toMatchObject({
            id: TRAINING_ID,
            code: 'CLUB',
            name: 'Palet club',
            description: 'Le jeudi',
            createdAt: '2026-01-01T00:00:00.000Z',
            membersCount: 12,
            sessionsCount: 5,
            cancelledSessionsCount: 1,
            validatedMatchesCount: 6,
        });
        expect(overview.openSession?.id).toBe('open');
        expect(overview.recentSessions.map((session) => session.id)).toEqual([
            'open',
            'cancelled',
            'm5',
            'm4',
            'm3',
        ]);
    });

    it('session detail flags an unvalidated match in the last round', async () => {
        const { service, mocks } = setup();
        mocks.roundsService.listRounds.mockResolvedValue([
            round(1, [match(MatchStatus.VALIDATED)]),
            round(2, [match(MatchStatus.VALIDATED, true), match(MatchStatus.ENDED)]),
        ]);

        const detail = await service.getSessionDetail(SESSION_ID);

        expect(mocks.sessionsService.getPublic).toHaveBeenCalledWith('SESS');
        expect(mocks.roundsService.listRounds).toHaveBeenCalledWith('SESS');
        expect(detail.session.id).toBe(SESSION_ID);
        expect(detail.rounds).toHaveLength(2);
        expect(detail.hasUnvalidatedMatchInLastRound).toBe(true);
    });

    it('session detail ignores byes and earlier rounds', async () => {
        const { service, mocks } = setup();
        mocks.roundsService.listRounds.mockResolvedValue([
            round(1, [match(MatchStatus.PENDING)]),
            round(2, [match(MatchStatus.VALIDATED), match(MatchStatus.PENDING, true)]),
        ]);

        const detail = await service.getSessionDetail(SESSION_ID);

        expect(detail.hasUnvalidatedMatchInLastRound).toBe(false);
    });

    it('session detail has no auto-close reading for a closed session', async () => {
        const { service, mocks } = setup();

        const detail = await service.getSessionDetail(SESSION_ID);

        expect(detail.autoClose).toBeNull();
        expect(mocks.appSettingsService.get).not.toHaveBeenCalled();
    });

    it('session detail reads whether an open session is eligible to the auto-close', async () => {
        const { service, mocks } = setup();
        mocks.trainingSessionRepo.findByIdWithTraining.mockResolvedValue({
            ...sessionEntity(),
            status: TrainingSessionStatus.OPEN,
            lastActivityAt: new Date('2020-01-01T10:00:00.000Z'),
        } as TrainingSession);
        mocks.roundsService.listRounds.mockResolvedValue([
            round(1, [match(MatchStatus.VALIDATED)]),
        ]);

        const detail = await service.getSessionDetail(SESSION_ID);

        expect(detail.autoClose).toMatchObject({
            enabled: true,
            idleHours: 24,
            eligibleFrom: '2020-01-02T10:00:00.000Z',
            idleElapsed: true,
            eligible: true,
        });
    });

    it('session detail says a match to validate keeps an idle open session open', async () => {
        const { service, mocks } = setup();
        mocks.trainingSessionRepo.findByIdWithTraining.mockResolvedValue({
            ...sessionEntity(),
            status: TrainingSessionStatus.OPEN,
            lastActivityAt: new Date('2020-01-01T10:00:00.000Z'),
        } as TrainingSession);
        mocks.roundsService.listRounds.mockResolvedValue([
            { ...round(2, [match(MatchStatus.ENDED)]), status: TrainingRoundStatus.OPEN },
        ]);

        const detail = await service.getSessionDetail(SESSION_ID);

        expect(detail.autoClose).toMatchObject({ eligible: false, blockedByRound: 2 });
    });

    it('session detail throws for an unknown session', async () => {
        const { service, mocks } = setup();
        mocks.trainingSessionRepo.findByIdWithTraining.mockResolvedValue(null);

        await expect(service.getSessionDetail(SESSION_ID)).rejects.toThrow(
            new NotFoundException('Séance introuvable.'),
        );
    });

    it('members combine the roster, the stats and the sessions', async () => {
        const { service, mocks } = setup();
        mocks.trainingRepo.findById.mockResolvedValue({
            ...TRAINING,
            adminMemberId: 'm1',
        } as Training);
        mocks.trainingMemberRepo.findByTraining.mockResolvedValue([
            {
                id: 'm1',
                name: 'Alice',
                code: 'SECR',
                createdAt: new Date('2026-01-01T00:00:00.000Z'),
            } as TrainingMember,
        ]);
        mocks.trainingSessionRepo.findMemberStatsByTraining.mockResolvedValue([
            { memberId: 'm1', sessionIds: ['s1'], matchesPlayed: 3 },
        ]);
        mocks.trainingSessionRepo.findStatsByTraining.mockResolvedValue([sessionRow()]);

        const [row] = await service.getMembers(TRAINING_ID);

        expect(row).toMatchObject({
            id: 'm1',
            isAdmin: true,
            sessionsPlayed: 1,
            sessionsSinceJoined: 1,
            matchesPlayed: 3,
            lastSessionDate: '2026-03-01T18:00:00.000Z',
        });
    });

    it('club ranking uses the latest non-cancelled session', async () => {
        const { service, mocks } = setup();
        const entries = [
            {
                memberId: 'm1',
                name: 'Alice',
                wins: 3,
                losses: 1,
                points: 33,
                pointsAgainst: 20,
                goalAverage: 13,
                sessionsPlayed: 2,
            },
        ];
        mocks.trainingSessionRepo.findLatestNotCancelledCode.mockResolvedValue('LAST');
        mocks.leaderboardService.getClubLeaderboard.mockResolvedValue(entries);

        const ranking = await service.getRanking(TRAINING_ID);

        expect(mocks.trainingSessionRepo.findLatestNotCancelledCode).toHaveBeenCalledWith(
            TRAINING_ID,
        );
        expect(mocks.leaderboardService.getClubLeaderboard).toHaveBeenCalledWith('LAST');
        expect(ranking).toEqual({ scope: 'CLUB', sessionCode: 'LAST', entries });
    });

    it('club ranking is empty without any session', async () => {
        const { service, mocks } = setup();

        const ranking = await service.getRanking(TRAINING_ID);

        expect(mocks.leaderboardService.getClubLeaderboard).not.toHaveBeenCalled();
        expect(ranking).toEqual({ scope: 'CLUB', sessionCode: null, entries: [] });
    });

    it('session ranking returns the leaderboard of a session of the training', async () => {
        const { service, mocks } = setup();
        const entries = [
            {
                participantId: 'p1',
                name: 'Alice',
                wins: 1,
                losses: 0,
                points: 11,
                pointsAgainst: 5,
                goalAverage: 6,
            },
        ];
        mocks.leaderboardService.getLeaderboard.mockResolvedValue(entries);

        const ranking = await service.getRanking(TRAINING_ID, SESSION_ID);

        expect(mocks.leaderboardService.getLeaderboard).toHaveBeenCalledWith('SESS');
        expect(ranking).toEqual({ scope: 'SESSION', sessionCode: 'SESS', entries });
    });

    it('session ranking refuses a session of another training', async () => {
        const { service, mocks } = setup();
        mocks.trainingSessionRepo.findByIdWithTraining.mockResolvedValue(
            sessionEntity('33333333-3333-4333-8333-333333333333'),
        );

        await expect(service.getRanking(TRAINING_ID, SESSION_ID)).rejects.toThrow(
            new NotFoundException('Séance introuvable.'),
        );
        expect(mocks.leaderboardService.getLeaderboard).not.toHaveBeenCalled();
    });
});
