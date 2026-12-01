import { describe, expect, it } from 'vitest';
import { TrainingMatch } from 'src/entities/training-match.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingSessionStatus } from 'src/enum/training.enum';
import { buildMemberStats, collectMemberHistory, PeriodSession } from './member-stats.utils';

interface TestPlayer {
    participant: {
        id: string;
        name: string;
        member: { id: string; name: string } | null;
    };
}

/** A roster member playing in a session: participant id `<memberId>@<sessionId>`. */
function member(memberId: string, sessionId: string): TestPlayer {
    return {
        participant: {
            id: `${memberId}@${sessionId}`,
            name: memberId,
            member: { id: memberId, name: `Name ${memberId}` },
        },
    };
}

function guest(id: string): TestPlayer {
    return { participant: { id, name: id, member: null } };
}

let sequence = 0;

function session(
    id: string,
    day: string,
    status: TrainingSessionStatus = TrainingSessionStatus.CLOSED,
): PeriodSession {
    return { id, code: `C-${id}`, date: new Date(`${day}T18:00:00Z`), status };
}

function match(
    playedIn: PeriodSession,
    a: TestPlayer[],
    scoreA: number,
    b: TestPlayer[] | null,
    scoreB: number,
): TrainingMatch {
    sequence += 1;
    return {
        id: `m${sequence}`,
        isBye: b === null,
        status: MatchStatus.VALIDATED,
        scoreA,
        scoreB,
        createdAt: new Date(playedIn.date.getTime() + sequence * 1000),
        session: {
            id: playedIn.id,
            code: playedIn.code,
            date: playedIn.date,
            status: playedIn.status,
        },
        teamA: { members: a },
        teamB: b === null ? null : { members: b },
    } as unknown as TrainingMatch;
}

const S1 = session('s1', '2026-10-01');
const S2 = session('s2', '2026-10-08');
const S3 = session('s3', '2026-10-15');

describe('buildMemberStats', () => {
    it('partners and opponents need 3 matches together', () => {
        const me = (s: PeriodSession) => member('ME', s.id);
        const matches = [
            // With B: 3 matches, 3 wins. With C: 3 matches, 1 win. With D: 2 matches only.
            match(S1, [me(S1), member('B', 's1')], 13, [member('X', 's1')], 5),
            match(S1, [me(S1), member('B', 's1')], 13, [member('X', 's1')], 5),
            match(S1, [me(S1), member('B', 's1')], 13, [member('Y', 's1')], 5),
            match(S1, [me(S1), member('C', 's1')], 13, [member('Y', 's1')], 5),
            match(S1, [me(S1), member('C', 's1')], 4, [member('Y', 's1')], 13),
            match(S1, [me(S1), member('C', 's1')], 4, [member('Z', 's1')], 13),
            match(S1, [me(S1), member('D', 's1')], 13, [member('Z', 's1')], 5),
            match(S1, [me(S1), member('D', 's1')], 13, [member('Z', 's1'), guest('G')], 5),
            // Guests never appear, however often they play with or against the member.
            match(S1, [me(S1), guest('G')], 13, [guest('H')], 5),
            match(S1, [me(S1), guest('G')], 13, [guest('H')], 5),
        ];

        const stats = buildMemberStats('ME', matches, [S1]);

        expect(stats.partners).toEqual([
            { memberId: 'B', name: 'Name B', played: 3, wins: 3 },
            { memberId: 'C', name: 'Name C', played: 3, wins: 1 },
        ]);
        // Same win rate and matches: by name. X (2 matches) is left out.
        expect(stats.opponents).toEqual([
            { memberId: 'Y', name: 'Name Y', played: 3, wins: 2 },
            { memberId: 'Z', name: 'Name Z', played: 3, wins: 2 },
        ]);
    });

    it('sorts partners by win rate desc and opponents by win rate asc, ties by matches desc', () => {
        const me = member('ME', 's1');
        const won = (partner: string, opponent: string) =>
            match(S1, [me, member(partner, 's1')], 13, [member(opponent, 's1')], 5);
        const lost = (partner: string, opponent: string) =>
            match(S1, [me, member(partner, 's1')], 5, [member(opponent, 's1')], 13);
        const matches = [
            // Partners: P4 4/4, P3 3/3 (same rate, fewer matches), P5 3/5.
            // Opponents: O3 3/5, O2 4/4, O1 3/3 (same rate, fewer matches).
            won('P3', 'O1'),
            won('P3', 'O1'),
            won('P3', 'O1'),
            won('P4', 'O2'),
            won('P4', 'O2'),
            won('P4', 'O3'),
            won('P4', 'O3'),
            won('P5', 'O2'),
            won('P5', 'O2'),
            lost('P5', 'O3'),
            lost('P5', 'O3'),
            won('P5', 'O3'),
        ];

        const stats = buildMemberStats('ME', matches, [S1]);

        expect(stats.partners.map((duo) => [duo.memberId, duo.played, duo.wins])).toEqual([
            ['P4', 4, 4],
            ['P3', 3, 3],
            ['P5', 5, 3],
        ]);
        expect(stats.opponents.map((duo) => [duo.memberId, duo.played, duo.wins])).toEqual([
            ['O3', 5, 3],
            ['O2', 4, 4],
            ['O1', 3, 3],
        ]);
    });

    it('form lists every session of the period, absent ones with a null rank', () => {
        const matches = [
            // S1: ME wins twice, ranks 1st out of 4 participants.
            match(S1, [member('ME', 's1'), member('A', 's1')], 13, [member('B', 's1')], 5),
            match(S1, [member('ME', 's1')], 13, [member('C', 's1')], 7),
            // S2: ME absent.
            match(S2, [member('A', 's2')], 13, [member('B', 's2')], 5),
            // S3: ME loses, ranks after the winner; ties share the rank.
            match(S3, [member('ME', 's3')], 5, [member('A', 's3')], 13),
            match(S3, [member('B', 's3')], 5, [member('C', 's3')], 13),
        ];

        const stats = buildMemberStats('ME', matches, [S3, S1, S2]);

        expect(stats.form).toEqual([
            { sessionCode: 'C-s1', date: '2026-10-01', rank: 1, of: 4, wins: 2, losses: 0 },
            { sessionCode: 'C-s2', date: '2026-10-08', rank: null, of: 2, wins: 0, losses: 0 },
            { sessionCode: 'C-s3', date: '2026-10-15', rank: 3, of: 4, wins: 0, losses: 1 },
        ]);
        expect(stats.sessionsPlayed).toBe(2);
        expect(stats.sessionsTotal).toBe(3);
        // History: present sessions only, most recent first.
        expect(stats.history.map((line) => [line.sessionCode, line.rank, line.of])).toEqual([
            ['C-s3', 3, 4],
            ['C-s1', 1, 4],
        ]);
        expect(stats.history[1]).toEqual({
            sessionCode: 'C-s1',
            date: '2026-10-01',
            played: 2,
            wins: 2,
            losses: 0,
            goalAverage: 14,
            points: 26,
            rank: 1,
            of: 4,
        });
    });

    it('current streak resets on a loss, best streak keeps the max', () => {
        const me = (s: PeriodSession) => member('ME', s.id);
        const other = (s: PeriodSession) => member('O', s.id);
        const won = (s: PeriodSession) => match(s, [me(s)], 13, [other(s)], 3);
        const lost = (s: PeriodSession) => match(s, [me(s)], 3, [other(s)], 13);
        // Given out of order: the matches are replayed chronologically.
        const s1 = [won(S1), won(S1), won(S1)];
        const s2 = [lost(S2), won(S2)];
        const s3 = [won(S3)];

        const stats = buildMemberStats('ME', [...s3, ...s2, ...s1], [S1, S2, S3]);

        expect(stats.bestStreak).toBe(3);
        expect(stats.currentStreak).toBe(2);
        expect(stats.played).toBe(6);
        expect(stats.wins).toBe(5);
        expect(stats.losses).toBe(1);
        expect(stats.points).toBe(13 * 5 + 3);
        expect(stats.pointsAgainst).toBe(3 * 5 + 13);
        expect(stats.goalAverage).toBe(stats.points - stats.pointsAgainst);

        const endingOnLoss = buildMemberStats('ME', [...s1, lost(S3)], [S1, S3]);
        expect(endingOnLoss.currentStreak).toBe(0);
        expect(endingOnLoss.bestStreak).toBe(3);
    });

    it('ignores byes for figures, partners and streaks, but keeps them in the session rank', () => {
        const matches = [
            match(S1, [member('ME', 's1')], 13, null, 0),
            match(S1, [member('A', 's1')], 13, [member('B', 's1')], 12),
        ];

        const stats = buildMemberStats('ME', matches, [S1]);

        expect(stats.played).toBe(0);
        expect(stats.wins).toBe(0);
        expect(stats.bestStreak).toBe(0);
        // Same ranking as the session leaderboard: the bye counts as a win with its 13 points,
        // ahead of A's 13-12 win on goal-average.
        expect(stats.form[0]).toMatchObject({ rank: 1, of: 3 });
    });
});

describe('collectMemberHistory', () => {
    it('lists the member’s matches chronologically with their roster partners only', () => {
        const matches = [
            match(S2, [member('ME', 's2'), guest('G')], 4, [member('X', 's2')], 13),
            match(S1, [member('ME', 's1'), member('B', 's1')], 13, [member('X', 's1')], 0),
            match(S1, [member('ME', 's1')], 13, null, 0),
        ];

        const history = collectMemberHistory('ME', matches, [S1, S2]);

        expect(history.matches).toEqual([
            { sessionId: 's1', won: true, scored: 13, conceded: 0, partnerIds: ['B'] },
            { sessionId: 's2', won: false, scored: 4, conceded: 13, partnerIds: [] },
        ]);
        expect(history.sessions).toEqual([
            { sessionId: 's1', rank: 1, played: 1, losses: 0, closed: true },
            { sessionId: 's2', rank: 2, played: 1, losses: 1, closed: true },
        ]);
    });

    it('tells whether each session is closed', () => {
        const open = session('s4', '2026-10-22', TrainingSessionStatus.OPEN);
        const matches = [match(open, [member('ME', 's4')], 13, [member('X', 's4')], 2)];

        const history = collectMemberHistory('ME', matches, [open]);

        expect(history.sessions).toEqual([
            { sessionId: 's4', rank: 1, played: 1, losses: 0, closed: false },
        ]);
    });
});
