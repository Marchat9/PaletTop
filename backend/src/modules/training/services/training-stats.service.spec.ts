import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { Training } from 'src/entities/training.entity';
import { TrainingMatch } from 'src/entities/training-match.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingBadgeKey, TrainingSessionStatus } from 'src/enum/training.enum';
import { TrainingBadgeDto } from '../responses/training-badge.dto';
import { TrainingClubLeaderboardEntryDto } from '../responses/training-leaderboard.dto';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import { TrainingSeason } from '../utils/season.utils';
import { TrainingParticipantViewService } from './training-participant-view.service';
import { TrainingStatsService } from './training-stats.service';

interface FakeSession {
    id: string;
    code: string;
    date: Date;
    createdAt: Date;
    status: TrainingSessionStatus;
}

const training = { id: 'T', code: 'CLUB-1' } as Training;

const LAST_SEASON: TrainingSeason = {
    id: '2026-01-01',
    name: 'Saison 1',
    from: '2026-01-01',
    to: '2026-09-01',
    manual: true,
};
const THIS_SEASON: TrainingSeason = {
    id: '2026-09-01',
    name: 'Saison 2',
    from: '2026-09-01',
    to: null,
    manual: true,
};

function fakeSession(
    id: string,
    day: string,
    status: TrainingSessionStatus = TrainingSessionStatus.CLOSED,
): FakeSession {
    const date = new Date(`${day}T18:00:00Z`);
    return { id, code: `C-${id}`, date, createdAt: date, status };
}

const JUNE = fakeSession('june', '2026-06-10');
const OCTOBER = fakeSession('october', '2026-10-07');

function player(memberId: string, sessionId: string) {
    return {
        participant: {
            id: `${memberId}@${sessionId}`,
            name: memberId,
            member: { id: memberId, name: `Name ${memberId}` },
        },
    };
}

let sequence = 0;

function match(session: FakeSession, winner: string, loser: string): TrainingMatch {
    sequence += 1;
    return {
        id: `m${sequence}`,
        isBye: false,
        status: MatchStatus.VALIDATED,
        scoreA: 13,
        scoreB: 4,
        createdAt: new Date(session.date.getTime() + sequence * 1000),
        session,
        teamA: { members: [player(winner, session.id)] },
        teamB: { members: [player(loser, session.id)] },
    } as unknown as TrainingMatch;
}

// Last season ME won 3 in a row; this season ME lost once.
const matches = [
    match(JUNE, 'ME', 'O'),
    match(JUNE, 'ME', 'O'),
    match(JUNE, 'ME', 'O'),
    match(OCTOBER, 'O', 'ME'),
];

const clubRanking: TrainingClubLeaderboardEntryDto[] = [
    {
        memberId: 'O',
        name: 'Name O',
        wins: 1,
        losses: 0,
        points: 13,
        pointsAgainst: 4,
        goalAverage: 9,
        sessionsPlayed: 1,
    },
    {
        memberId: 'ME',
        name: 'Name ME',
        wins: 0,
        losses: 1,
        points: 4,
        pointsAgainst: 13,
        goalAverage: -9,
        sessionsPlayed: 1,
    },
];

function makeService(memberTrainingId = 'T', history: TrainingMatch[] = matches) {
    const memberRepo = {
        findById: vi.fn((id: string) =>
            Promise.resolve(
                id === 'ME'
                    ? { id: 'ME', name: 'Name ME', training: { id: memberTrainingId } }
                    : null,
            ),
        ),
    };
    const sessionRepo = {
        findIdsByTrainingBetween: vi.fn(() =>
            Promise.resolve([...new Set(history.map((played) => played.session.id))]),
        ),
    };
    const matchRepo = {
        findValidatedBySessions: vi.fn((ids: string[]) =>
            Promise.resolve(history.filter((played) => ids.includes(played.session.id))),
        ),
    };
    const seasonsService = {
        resolve: vi.fn((_training: Training, seasonId?: string, defaultDay?: string) =>
            Promise.resolve({
                seasons: [THIS_SEASON, LAST_SEASON],
                season:
                    seasonId === 'all'
                        ? null
                        : seasonId === undefined && defaultDay && defaultDay < THIS_SEASON.from
                          ? LAST_SEASON
                          : THIS_SEASON,
            }),
        ),
    };
    const leaderboardService = { getClubRanking: vi.fn(() => Promise.resolve(clubRanking)) };
    const authService = { findWithAdminAuth: vi.fn(() => Promise.resolve(training)) };
    // The real participant lookup, on a session of the training with a member and a guest.
    const participantSession = {
        code: 'SESSION-1',
        // A session of last season, opened from an old link.
        date: JUNE.date,
        training,
        participants: [
            { id: 'p-me', code: 'P-ME', name: 'Name ME', member: { id: 'ME' } },
            { id: 'p-guest', code: 'P-GUEST', name: 'Guest', member: null },
        ],
    };
    const participantSessionRepo = {
        findByCodeOrThrow: vi.fn(() => Promise.resolve(participantSession)),
    };
    const participantViewService = new TrainingParticipantViewService(
        participantSessionRepo as unknown as TrainingSessionRepository,
        {} as never,
        {} as never,
    );
    const service = new TrainingStatsService(
        memberRepo as never,
        sessionRepo as never,
        matchRepo as never,
        seasonsService as never,
        leaderboardService as never,
        authService as never,
        participantViewService,
    );
    return {
        service,
        memberRepo,
        sessionRepo,
        matchRepo,
        seasonsService,
        leaderboardService,
        authService,
    };
}

describe('TrainingStatsService.getMemberStats', () => {
    it('badges cover the whole history, figures only the period', async () => {
        const { service, sessionRepo, matchRepo, leaderboardService } = makeService();

        const stats = await service.getMemberStats(training, 'ME');

        // The whole history is loaded once, the period is filtered in memory.
        expect(sessionRepo.findIdsByTrainingBetween).toHaveBeenCalledWith('T', null, null);
        expect(matchRepo.findValidatedBySessions).toHaveBeenCalledTimes(1);
        expect(matchRepo.findValidatedBySessions).toHaveBeenCalledWith([JUNE.id, OCTOBER.id]);
        expect(leaderboardService.getClubRanking).toHaveBeenCalledWith(training, THIS_SEASON);

        expect(stats.bestStreak).toBe(0);
        expect(stats.played).toBe(1);
        expect(stats.losses).toBe(1);
        expect(stats.form.map((point) => point.sessionCode)).toEqual(['C-october']);
        const streak = stats.badges.find((badge) => badge.key === TrainingBadgeKey.STREAK);
        expect(streak).toMatchObject({ tier: 0, value: 3 });
        const marathon = stats.badges.find((badge) => badge.key === TrainingBadgeKey.MARATHON);
        expect(marathon?.value).toBe(4);
    });

    it('counts « Roi de la soirée » only once the session where the member is first is closed', async () => {
        const tonight = fakeSession('tonight', '2026-10-14', TrainingSessionStatus.OPEN);
        const openHistory = [match(tonight, 'ME', 'O')];
        const { service: openService } = makeService('T', openHistory);

        const whileOpen = await openService.getMemberStats(training, 'ME');

        const king = (badges: TrainingBadgeDto[]) =>
            badges.find((badge) => badge.key === TrainingBadgeKey.KING);
        expect(king(whileOpen.badges)).toMatchObject({ tier: -1, value: 0 });

        tonight.status = TrainingSessionStatus.CLOSED;
        const afterClose = await openService.getMemberStats(training, 'ME');
        expect(king(afterClose.badges)).toMatchObject({ tier: 0, value: 1 });
    });

    it('describes the member, the season and their club rank', async () => {
        const { service } = makeService();

        const stats = await service.getMemberStats(training, 'ME');

        expect(stats).toMatchObject({
            memberId: 'ME',
            name: 'Name ME',
            season: { id: THIS_SEASON.id, name: 'Saison 2', from: '2026-09-01', to: null },
            clubRank: 2,
            clubSize: 2,
            sessionsPlayed: 1,
            sessionsTotal: 1,
        });
        expect(stats.seasons.map((season) => season.id)).toEqual([THIS_SEASON.id, LAST_SEASON.id]);
    });

    it('covers every session with "all"', async () => {
        const { service, leaderboardService } = makeService();

        const stats = await service.getMemberStats(training, 'ME', 'all');

        expect(leaderboardService.getClubRanking).toHaveBeenCalledWith(training, null);
        expect(stats.season).toBeNull();
        expect(stats.played).toBe(4);
        expect(stats.bestStreak).toBe(3);
        expect(stats.currentStreak).toBe(0);
        expect(stats.sessionsTotal).toBe(2);
    });

    it('refuses an unknown member, or a member of another training', async () => {
        await expect(makeService().service.getMemberStats(training, 'NOBODY')).rejects.toThrow(
            new NotFoundException('Membre introuvable.'),
        );
        await expect(makeService('OTHER').service.getMemberStats(training, 'ME')).rejects.toThrow(
            new NotFoundException('Membre introuvable.'),
        );
    });

    it('gives a null club rank to a member absent from the ranking', async () => {
        const { service, leaderboardService } = makeService();
        leaderboardService.getClubRanking.mockResolvedValue([clubRanking[0]]);

        const stats = await service.getMemberStats(training, 'ME');

        expect(stats.clubRank).toBeNull();
        expect(stats.clubSize).toBe(1);
    });
});

describe('TrainingStatsService.getMemberStatsForAdmin', () => {
    it('checks the admin password, then serves the member of this training', async () => {
        const { service, authService } = makeService();

        const stats = await service.getMemberStatsForAdmin('CLUB-1', 'pw', 'ME', 'all');

        expect(authService.findWithAdminAuth).toHaveBeenCalledWith('CLUB-1', 'pw');
        expect(stats.memberId).toBe('ME');
        expect(stats.season).toBeNull();
    });

    it('admin stats refuse a member of another training', async () => {
        await expect(
            makeService('OTHER').service.getMemberStatsForAdmin('CLUB-1', 'pw', 'ME'),
        ).rejects.toThrow(new NotFoundException('Membre introuvable.'));
    });

    it('refuses a wrong admin password before reading any member', async () => {
        const { service, authService, memberRepo } = makeService();
        authService.findWithAdminAuth.mockRejectedValue(
            new NotFoundException('Entraînement introuvable ou mot de passe invalide'),
        );

        await expect(service.getMemberStatsForAdmin('CLUB-1', 'bad', 'ME')).rejects.toThrow(
            NotFoundException,
        );
        expect(memberRepo.findById).not.toHaveBeenCalled();
    });
});

describe('TrainingStatsService.getOwnStats', () => {
    it("own stats are the participant's member", async () => {
        const { service, memberRepo, seasonsService } = makeService();

        const stats = await service.getOwnStats('SESSION-1', 'P-ME', 'all');

        expect(memberRepo.findById).toHaveBeenCalledWith('ME');
        expect(seasonsService.resolve).toHaveBeenCalledWith(training, 'all', '2026-06-10');
        expect(stats.memberId).toBe('ME');
    });

    it('defaults to the season containing the participant session, not the newest one', async () => {
        const { service, seasonsService } = makeService();

        const stats = await service.getOwnStats('SESSION-1', 'P-ME');

        expect(seasonsService.resolve).toHaveBeenCalledWith(training, undefined, '2026-06-10');
        expect(stats.season?.id).toBe(LAST_SEASON.id);
        expect(stats.wins).toBe(3);
    });

    it('a guest participant gets 404', async () => {
        const { service, memberRepo } = makeService();

        await expect(service.getOwnStats('SESSION-1', 'P-GUEST')).rejects.toThrow(
            new NotFoundException('Statistiques réservées aux membres du club.'),
        );
        expect(memberRepo.findById).not.toHaveBeenCalled();
    });

    it('a wrong participant code gets 404', async () => {
        const { service, memberRepo } = makeService();

        // Same error as the current-match route.
        await expect(service.getOwnStats('SESSION-1', 'NOPE')).rejects.toThrow(
            new NotFoundException('Code participant invalide pour cette séance.'),
        );
        expect(memberRepo.findById).not.toHaveBeenCalled();
    });
});
