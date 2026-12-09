import { describe, expect, it } from 'vitest';
import { Team } from 'src/entities/team.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { GlobalRankingEntry } from 'src/modules/tournaments/responses/ranking.dto';
import {
    SessionMatchResponseDto,
    SessionResponseDto,
} from 'src/modules/tournaments/responses/session.response';
import { buildTeamRows, computeTournamentProgress } from './super-admin-tournament-detail.utils';

function match(status: MatchStatus, isBye = false): SessionMatchResponseDto {
    return { status, isBye } as SessionMatchResponseDto;
}

function round(sessionNumber: number, matches: SessionMatchResponseDto[]): SessionResponseDto {
    return {
        id: `session-${sessionNumber}`,
        sessionNumber,
        status: 'OPEN',
        isDrawnRound: true,
        matches,
    };
}

function team(id: string, name: string): Team {
    return {
        id,
        name,
        code: `code-${id}`,
        club: 'Team Club',
        players: [
            { id: `${id}-p1`, name: 'Alice', club: { id: 'c1', name: 'Palet Club' } },
            { id: `${id}-p2`, name: 'Bob', club: { id: 'c1', name: 'Palet Club' } },
        ],
    } as unknown as Team;
}

describe('computeTournamentProgress', () => {
    it('progress counts validated, pending and bye matches', () => {
        const progress = computeTournamentProgress([
            round(1, [
                match(MatchStatus.VALIDATED),
                match(MatchStatus.VALIDATED),
                match(MatchStatus.VALIDATED, true),
            ]),
            round(2, [
                match(MatchStatus.VALIDATED),
                match(MatchStatus.ONGOING),
                match(MatchStatus.PENDING),
                match(MatchStatus.VALIDATED, true),
            ]),
            round(3, []),
        ]);

        expect(progress).toEqual({
            currentRound: 2,
            totalMatches: 7,
            validatedMatches: 3,
            pendingMatches: 2,
            byeMatches: 2,
        });
    });

    it('progress currentRound is the last round when every match is validated', () => {
        const progress = computeTournamentProgress([
            round(1, [match(MatchStatus.VALIDATED)]),
            round(2, [match(MatchStatus.VALIDATED)]),
        ]);

        expect(progress.currentRound).toBe(2);
        expect(progress.pendingMatches).toBe(0);
    });

    it('progress currentRound ignores a bye that is not validated', () => {
        const progress = computeTournamentProgress([
            round(1, [match(MatchStatus.PENDING)]),
            round(2, [match(MatchStatus.VALIDATED), match(MatchStatus.PENDING, true)]),
        ]);

        expect(progress.currentRound).toBe(1);
        expect(progress.pendingMatches).toBe(1);
        expect(progress.byeMatches).toBe(1);
    });

    it('progress currentRound is null without rounds', () => {
        expect(computeTournamentProgress([])).toEqual({
            currentRound: null,
            totalMatches: 0,
            validatedMatches: 0,
            pendingMatches: 0,
            byeMatches: 0,
        });
    });
});

describe('buildTeamRows', () => {
    it('maps the ranking stats onto the team', () => {
        const ranking: GlobalRankingEntry[] = [
            {
                rank: 1,
                teamId: 't1',
                teamNumber: 1,
                teamName: 'Les Palets',
                wins: 3,
                losses: 1,
                pointsFor: 50,
                pointsAgainst: 30,
                goalAverage: 20,
                matchesPlayed: 4,
                tournamentPoints: 6,
                sectionLabel: 'Tableau principal',
            },
        ];

        expect(buildTeamRows([team('t1', 'Les Palets')], ranking)).toEqual([
            {
                id: 't1',
                name: 'Les Palets',
                code: 'code-t1',
                players: ['Alice', 'Bob'],
                clubs: ['Team Club', 'Palet Club'],
                played: 4,
                wins: 3,
                losses: 1,
                pointsFor: 50,
                pointsAgainst: 30,
                section: 'Tableau principal',
            },
        ]);
    });

    it('team rows default to zero stats when the team is not ranked', () => {
        const [row] = buildTeamRows([team('t2', 'Les Absents')], []);

        expect(row).toMatchObject({
            id: 't2',
            played: 0,
            wins: 0,
            losses: 0,
            pointsFor: 0,
            pointsAgainst: 0,
            section: null,
        });
    });
});
