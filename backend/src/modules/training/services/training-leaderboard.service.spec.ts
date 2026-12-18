import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Training } from 'src/entities/training.entity';
import { TrainingMatch } from 'src/entities/training-match.entity';
import { TrainingSession } from 'src/entities/training-session.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { toParisDate } from '../utils/paris-date.utils';
import { TrainingLeaderboardService } from './training-leaderboard.service';
import { TrainingSeasonsService } from './training-seasons.service';

function player(participantId: string, memberId?: string) {
    return { participant: { id: participantId, member: memberId ? { id: memberId } : null } };
}

function match(
    a: ReturnType<typeof player>[],
    scoreA: number,
    b: ReturnType<typeof player>[],
    scoreB: number,
): TrainingMatch {
    return {
        isBye: false,
        status: MatchStatus.VALIDATED,
        scoreA,
        scoreB,
        teamA: { members: a },
        teamB: { members: b },
    } as unknown as TrainingMatch;
}

function makeService(historyMatches: TrainingMatch[]) {
    const sessionRepo = { findRecentIdsByTraining: vi.fn().mockResolvedValue(['prev-session']) };
    const matchRepo = { findValidatedBySessions: vi.fn().mockResolvedValue(historyMatches) };
    const service = new TrainingLeaderboardService(
        sessionRepo as never,
        matchRepo as never,
        {} as never,
        new TrainingClubRankingCache(),
    );
    return { service, sessionRepo, matchRepo };
}

const session = {
    id: 'S',
    pointsPerGame: 13,
    training: { id: 'T' },
    participants: [
        { id: 'P1', member: { id: 'M1' } },
        { id: 'P2', member: { id: 'M2' } },
        { id: 'G', member: null },
        { id: 'P3', member: { id: 'M3' } },
    ],
} as unknown as TrainingSession;

describe('TrainingLeaderboardService.getLevelByParticipant', () => {
    it('mêle la séance en cours et l’historique du membre, garde les invités sur la séance seule', async () => {
        // History (previous session, played in 11 points): M1 scored 11 (won), M2 scored 5.
        const history = [
            {
                ...match([player('h1', 'M1')], 11, [player('h2', 'M2')], 5),
                session: { pointsPerGame: 11 },
            },
        ] as TrainingMatch[];
        const { service, sessionRepo, matchRepo } = makeService(history);

        // Current session: P1 (M1) scored 13 against guest G who scored 5.
        const current = [match([player('P1', 'M1')], 13, [player('G')], 5)];

        const levels = await service.getLevelByParticipant(session, current, 5);

        expect(sessionRepo.findRecentIdsByTraining).toHaveBeenCalledWith('T', 'S', 5);
        expect(matchRepo.findValidatedBySessions).toHaveBeenCalledWith(['prev-session']);
        // Scores as a share of their session's target. P1: (13/13 + 11/11) / 2 = 1 - two wins weigh
        // the same whatever the target.
        expect(levels['P1']).toBe(1);
        // P2: only history via member M2 = 5/11
        expect(levels['P2']).toBeCloseTo(5 / 11);
        // Guest G: current session only = 5/13
        expect(levels['G']).toBeCloseTo(5 / 13);
        // P3: never played → unknown, absent from the map
        expect(levels['P3']).toBeUndefined();
    });

    it('ne va pas chercher d’historique quand la profondeur est nulle', async () => {
        const { matchRepo } = makeService([]);
        const sessionRepo = { findRecentIdsByTraining: vi.fn().mockResolvedValue([]) };
        const serviceNoHistory = new TrainingLeaderboardService(
            sessionRepo as never,
            matchRepo as never,
            {} as never,
            new TrainingClubRankingCache(),
        );

        const current = [match([player('P1', 'M1')], 11, [player('G')], 4)];
        const levels = await serviceNoHistory.getLevelByParticipant(session, current, 0);

        expect(sessionRepo.findRecentIdsByTraining).toHaveBeenCalledWith('T', 'S', 0);
        // As a share of the session's 13-point target.
        expect(levels['P1']).toBeCloseTo(11 / 13);
        expect(levels['G']).toBeCloseTo(4 / 13);
    });
});

describe('TrainingLeaderboardService.getClubLeaderboard', () => {
    function named(participantId: string, memberId?: string, name = memberId ?? participantId) {
        return {
            participant: { id: participantId, member: memberId ? { id: memberId, name } : null },
        };
    }

    function makeClubService(matches: TrainingMatch[]) {
        const current = {
            id: 'S2',
            date: new Date('2026-10-06T18:00:00Z'),
            training: { id: 'T' },
        } as unknown as TrainingSession;
        const sessionRepo = {
            findByCodeOrThrow: vi.fn().mockResolvedValue(current),
            findIdsByTrainingUpTo: vi.fn().mockResolvedValue(['S1', 'S2']),
            findIdsByTrainingBetween: vi.fn().mockResolvedValue(['S1', 'S2', 'S3']),
        };
        const matchRepo = { findValidatedBySessions: vi.fn().mockResolvedValue(matches) };
        const season = {
            id: '2026-09-01',
            name: 'Saison 2026-2027',
            from: '2026-09-01',
            to: null,
            manual: false,
        };
        const seasonsService = {
            resolve: vi.fn().mockResolvedValue({ seasons: [season], season }),
        };
        const service = new TrainingLeaderboardService(
            sessionRepo as never,
            matchRepo as never,
            seasonsService as never,
            new TrainingClubRankingCache(),
        );
        return { service, sessionRepo, matchRepo, current };
    }

    function inSession(sessionId: string, played: TrainingMatch): TrainingMatch {
        return { ...played, session: { id: sessionId } } as TrainingMatch;
    }

    it('additionne victoires et points de chaque membre sur les séances du club', async () => {
        // Session 1: Jean (M1) wins 13-7 against Marie (M2). Session 2: Marie wins 13-11.
        // A member plays under a new participant row each session: the member id ties them.
        const { service, sessionRepo, matchRepo, current } = makeClubService([
            inSession(
                'S1',
                match([named('p1-s1', 'M1', 'Jean')], 13, [named('p2-s1', 'M2', 'Marie')], 7),
            ),
            inSession(
                'S2',
                match([named('p2-s2', 'M2', 'Marie')], 13, [named('p1-s2', 'M1', 'Jean')], 11),
            ),
            inSession(
                'S2',
                match([named('p2-s2b', 'M2', 'Marie')], 13, [named('p3', 'M3', 'Luc')], 2),
            ),
        ]);

        const leaderboard = await service.getClubLeaderboard('123456');

        expect(sessionRepo.findIdsByTrainingUpTo).toHaveBeenCalledWith(current);
        expect(sessionRepo.findIdsByTrainingBetween).toHaveBeenCalledWith('T', '2026-09-01', null);
        expect(matchRepo.findValidatedBySessions).toHaveBeenCalledWith(['S1', 'S2']);
        expect(leaderboard).toEqual([
            {
                memberId: 'M2',
                name: 'Marie',
                wins: 2,
                losses: 1,
                points: 33,
                pointsAgainst: 26,
                goalAverage: 7,
                sessionsPlayed: 2,
            },
            {
                memberId: 'M1',
                name: 'Jean',
                wins: 1,
                losses: 1,
                points: 24,
                pointsAgainst: 20,
                goalAverage: 4,
                sessionsPlayed: 2,
            },
            {
                memberId: 'M3',
                name: 'Luc',
                wins: 0,
                losses: 1,
                points: 2,
                pointsAgainst: 13,
                goalAverage: -11,
                sessionsPlayed: 1,
            },
        ]);
    });

    it('club leaderboard ignores matches of sessions the repository did not return', async () => {
        // S1 was cancelled: the repository leaves it out, so its matches are never fetched.
        const { service, sessionRepo, matchRepo } = makeClubService([]);
        sessionRepo.findIdsByTrainingUpTo.mockResolvedValue(['S2']);

        await service.getClubLeaderboard('123456');

        expect(matchRepo.findValidatedBySessions).toHaveBeenCalledWith(['S2']);
        expect(matchRepo.findValidatedBySessions).not.toHaveBeenCalledWith(
            expect.arrayContaining(['S1']),
        );
    });

    it('laisse les invités de côté, sans fausser les membres qui ont joué avec eux', async () => {
        const { service } = makeClubService([
            inSession(
                'S1',
                match(
                    [named('p1', 'M1', 'Jean'), named('guest')],
                    13,
                    [named('p2', 'M2', 'Marie')],
                    4,
                ),
            ),
        ]);

        const leaderboard = await service.getClubLeaderboard('123456');

        expect(leaderboard).toEqual([
            {
                memberId: 'M1',
                name: 'Jean',
                wins: 1,
                losses: 0,
                points: 13,
                pointsAgainst: 4,
                goalAverage: 9,
                sessionsPlayed: 1,
            },
            {
                memberId: 'M2',
                name: 'Marie',
                wins: 0,
                losses: 1,
                points: 4,
                pointsAgainst: 13,
                goalAverage: -9,
                sessionsPlayed: 1,
            },
        ]);
    });
});

describe('TrainingLeaderboardService.getLeaderboardBySessionId', () => {
    function named(participantId: string) {
        return { participant: { id: participantId, name: participantId, member: null } };
    }

    function bye(team: ReturnType<typeof named>[]): TrainingMatch {
        return {
            isBye: true,
            status: MatchStatus.VALIDATED,
            scoreA: 0,
            scoreB: 0,
            teamA: { members: team },
            teamB: null,
        } as unknown as TrainingMatch;
    }

    async function leaderboardOf(matches: TrainingMatch[]) {
        const matchRepo = { findValidatedBySession: vi.fn().mockResolvedValue(matches) };
        const service = new TrainingLeaderboardService(
            {} as never,
            matchRepo as never,
            {} as never,
            new TrainingClubRankingCache(),
        );
        return service.getLeaderboardBySessionId('S');
    }

    it('ranks equal wins by goal-average before points', async () => {
        // A: 2 wins, GA +1, 32 points. B: 2 wins, GA +6, 22 points.
        const leaderboard = await leaderboardOf([
            match([named('A')], 11, [named('X')], 10),
            match([named('A')], 11, [named('X')], 10),
            match([named('A')], 10, [named('X')], 11),
            match([named('B')], 11, [named('Y')], 0),
            match([named('B')], 11, [named('Y')], 5),
            match([named('B')], 0, [named('Y')], 11),
        ]);

        const names = leaderboard.map((entry) => entry.name).filter((name) => 'AB'.includes(name));
        expect(names).toEqual(['B', 'A']);
    });

    it('ranks equal wins and goal-average by points scored', async () => {
        // A: 1 win, GA +2, 11 points. B: 1 win, GA +2, 13 points.
        const leaderboard = await leaderboardOf([
            match([named('A')], 11, [named('X')], 9),
            match([named('B')], 13, [named('Y')], 11),
        ]);

        const names = leaderboard.map((entry) => entry.name).filter((name) => 'AB'.includes(name));
        expect(names).toEqual(['B', 'A']);
    });

    it('reports losses, points against and goal-average', async () => {
        const leaderboard = await leaderboardOf([
            match([named('A')], 11, [named('X')], 7),
            match([named('A')], 5, [named('Y')], 11),
        ]);

        expect(leaderboard.find((entry) => entry.name === 'A')).toEqual({
            participantId: 'A',
            name: 'A',
            wins: 1,
            losses: 1,
            points: 16,
            pointsAgainst: 18,
            goalAverage: -2,
        });
    });

    it('ignores byes for losses and goal-average', async () => {
        const leaderboard = await leaderboardOf([bye([named('A')])]);

        expect(leaderboard).toEqual([
            {
                participantId: 'A',
                name: 'A',
                wins: 0,
                losses: 0,
                points: 0,
                pointsAgainst: 0,
                goalAverage: 0,
            },
        ]);
    });
});

describe('TrainingLeaderboardService club ranking by season', () => {
    interface FakeSession {
        id: string;
        code: string;
        date: Date;
        createdAt: Date;
        training: Training;
    }

    const training = { id: 'T', code: 'CLUB-1' } as Training;
    const sessions: FakeSession[] = [
        {
            id: 'S-AUG',
            code: '111111',
            date: new Date('2026-08-25T18:00:00Z'),
            createdAt: new Date('2026-08-25T18:00:00Z'),
            training,
        },
        {
            id: 'S-SEP',
            code: '222222',
            date: new Date('2026-09-08T18:00:00Z'),
            createdAt: new Date('2026-09-08T18:00:00Z'),
            training,
        },
        // Open, no validated match yet: neither counted nor dating the ranking.
        {
            id: 'S-OCT',
            code: '333333',
            date: new Date('2026-10-13T18:00:00Z'),
            createdAt: new Date('2026-10-13T18:00:00Z'),
            training,
        },
    ];

    function named(participantId: string, memberId: string) {
        return { participant: { id: participantId, member: { id: memberId, name: memberId } } };
    }

    // Jean wins in August, Marie in September.
    const matches = [
        {
            ...match([named('a1', 'Jean')], 13, [named('a2', 'Marie')], 5),
            session: sessions[0],
        },
        {
            ...match([named('b2', 'Marie')], 13, [named('b1', 'Jean')], 9),
            session: sessions[1],
        },
    ] as TrainingMatch[];

    function makeService(manualSeasons: object[] = [], cache = new TrainingClubRankingCache()) {
        const sessionRepo = {
            findByCodeOrThrow: vi.fn((code: string) =>
                Promise.resolve(sessions.find((session) => session.code === code)),
            ),
            findIdsByTrainingUpTo: vi.fn((current: FakeSession) =>
                Promise.resolve(
                    sessions
                        .filter((session) => session.date <= current.date)
                        .map((session) => session.id),
                ),
            ),
            findIdsByTrainingBetween: vi.fn(
                (_trainingId: string, from: string | null, to: string | null) =>
                    Promise.resolve(
                        sessions
                            .filter((session) => {
                                const day = toParisDate(session.date);
                                return (from === null || day >= from) && (to === null || day < to);
                            })
                            .map((session) => session.id),
                    ),
            ),
            findFirstDayByTraining: vi.fn(() => Promise.resolve('2026-08-25')),
        };
        const matchRepo = {
            findValidatedBySessions: vi.fn((ids: string[]) =>
                Promise.resolve(matches.filter((played) => ids.includes(played.session.id))),
            ),
        };
        const manualSeasonRepo = { findByTraining: vi.fn(() => Promise.resolve(manualSeasons)) };
        const authService = { findWithAdminAuth: vi.fn(() => Promise.resolve(training)) };
        const seasonsService = new TrainingSeasonsService(
            authService as never,
            manualSeasonRepo as never,
            sessionRepo as never,
            new TrainingClubRankingCache(),
        );
        return new TrainingLeaderboardService(
            sessionRepo as never,
            matchRepo as never,
            seasonsService,
            cache,
        );
    }

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-11-29T10:00:00Z'));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('club ranking from a session only counts its season up to that session', async () => {
        const service = makeService();

        const august = await service.getClubLeaderboard('111111');
        const september = await service.getClubLeaderboard('222222');

        expect(august.map((entry) => [entry.memberId, entry.wins])).toEqual([
            ['Jean', 1],
            ['Marie', 0],
        ]);
        expect(september.map((entry) => [entry.memberId, entry.wins])).toEqual([
            ['Marie', 1],
            ['Jean', 0],
        ]);
        expect(september.every((entry) => entry.sessionsPlayed === 1)).toBe(true);
    });

    it('club ranking with "all" counts every session', async () => {
        const service = makeService();

        const ranking = await service.getClubRankingForAdmin('CLUB-1', 'secret', 'all');

        expect(
            ranking.entries.map((entry) => [entry.memberId, entry.wins, entry.sessionsPlayed]),
        ).toEqual([
            ['Jean', 1, 2],
            ['Marie', 1, 2],
        ]);
    });

    it('ranks an already authenticated club the same way as the admin does', async () => {
        const service = makeService();

        const forAdmin = await service.getClubRankingForAdmin('CLUB-1', 'secret', 'all');
        const forClub = await service.getClubRankingOf({ id: 'T' } as never, 'all');

        expect(forClub).toEqual(forAdmin);
    });

    it('serves the admin club ranking from the cache until it is invalidated', async () => {
        const cache = new TrainingClubRankingCache();
        const stored = vi.spyOn(cache, 'set');
        const service = makeService([], cache);

        const first = await service.getClubRankingForAdmin('CLUB-1', 'secret');
        const second = await service.getClubRankingForAdmin('CLUB-1', 'secret');

        expect(stored).toHaveBeenCalledTimes(1);
        expect(second.entries).toBe(first.entries);

        cache.invalidate('T');
        await service.getClubRankingForAdmin('CLUB-1', 'secret');

        expect(stored).toHaveBeenCalledTimes(2);
    });

    it('admin club ranking defaults to the newest season, automatic', async () => {
        const ranking = await makeService().getClubRankingForAdmin('CLUB-1', 'secret');

        expect(ranking.seasonId).toBe('2026-09-01');
        expect(ranking.seasons.map((season) => season.id)).toEqual(['2026-09-01', '2025-09-01']);
        expect(ranking.sessionCount).toBe(1);
        expect(ranking.lastSessionDate).toBe('2026-09-08');
        expect(ranking.entries.map((entry) => [entry.memberId, entry.wins])).toEqual([
            ['Marie', 1],
            ['Jean', 0],
        ]);
    });

    it('admin club ranking echoes "all" back and counts every session', async () => {
        const ranking = await makeService().getClubRankingForAdmin('CLUB-1', 'secret', 'all');

        expect(ranking.seasonId).toBe('all');
        expect(ranking.sessionCount).toBe(2);
        expect(ranking.lastSessionDate).toBe('2026-09-08');
        expect(ranking.entries.map((entry) => [entry.memberId, entry.wins])).toEqual([
            ['Jean', 1],
            ['Marie', 1],
        ]);
    });

    it('admin club ranking still defaults to the automatic season while a custom one overlaps it', async () => {
        const service = makeService([
            { id: 'ms-1', name: 'Hiver', startsOn: '2026-11-01', endsOn: '2027-01-31' },
        ]);

        const ranking = await service.getClubRankingForAdmin('CLUB-1', 'secret');

        expect(ranking.seasonId).toBe('2026-09-01');
        expect(ranking.seasons.map((season) => season.id)).toEqual([
            'ms-1',
            '2026-09-01',
            '2025-09-01',
        ]);
        expect(ranking.sessionCount).toBe(1);
    });

    it('admin club ranking of a custom season only adds up the sessions of its period', async () => {
        const service = makeService([
            { id: 'ms-1', name: 'Hiver', startsOn: '2026-11-01', endsOn: '2027-01-31' },
        ]);

        const ranking = await service.getClubRankingForAdmin('CLUB-1', 'secret', 'ms-1');

        expect(ranking.seasonId).toBe('ms-1');
        expect(ranking.entries).toEqual([]);
        expect(ranking.sessionCount).toBe(0);
        expect(ranking.lastSessionDate).toBeNull();
    });
});
