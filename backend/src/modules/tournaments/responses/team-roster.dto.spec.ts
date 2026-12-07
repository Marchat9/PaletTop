import { Tournament } from 'src/entities/tournament.entity';
import { describe, expect, it } from 'vitest';
import { toTeamRosters } from './team-roster.dto';

function tournament(showPlayers: boolean): Tournament {
    return {
        configuration: { showPlayers },
        teams: [
            {
                id: 'a',
                code: '1234',
                name: 'Les As',
                players: [
                    { id: 'p1', name: 'Ana', club: { name: 'Club' } },
                    { id: 'p2', name: 'Bob' },
                ],
            },
        ],
    } as unknown as Tournament;
}

describe('toTeamRosters', () => {
    it('gives the player names of each team, never a code nor a club', () => {
        expect(toTeamRosters(tournament(true))).toEqual([{ teamId: 'a', players: ['Ana', 'Bob'] }]);
    });

    it('gives nothing when the tournament hides its players', () => {
        expect(toTeamRosters(tournament(false))).toEqual([]);
    });
});
