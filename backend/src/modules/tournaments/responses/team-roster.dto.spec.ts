import { Tournament } from 'src/entities/tournament.entity';
import { TeamDisplay } from 'src/enum/tounament.enum';
import { describe, expect, it } from 'vitest';
import { toTeamRosters } from './team-roster.dto';

function tournament(teamDisplay: TeamDisplay): Tournament {
    return {
        configuration: { teamDisplay },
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
    it.each([TeamDisplay.NAME_PLAYERS, TeamDisplay.NUMBER_PLAYERS, TeamDisplay.PLAYERS])(
        'gives the player names of each team in the %s mode, never a code nor a club',
        (mode) => {
            expect(toTeamRosters(tournament(mode))).toEqual({
                teamDisplay: mode,
                rosters: [{ teamId: 'a', players: ['Ana', 'Bob'] }],
            });
        },
    );

    it('gives nothing when the tournament shows the team names only', () => {
        expect(toTeamRosters(tournament(TeamDisplay.NAME))).toEqual({
            teamDisplay: TeamDisplay.NAME,
            rosters: [],
        });
    });
});
