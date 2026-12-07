import { TournamentDto } from '../store/tournament/tournament.models';
import { rostersOfTournament, toTeamRosters } from './team-roster.util';

function tournament(showPlayers?: boolean): TournamentDto {
  return {
    configuration: { showPlayers },
    teams: [
      {
        id: 'a',
        name: 'Les As',
        players: [
          { id: 'p1', name: 'Ana' },
          { id: 'p2', name: 'Bob' },
        ],
      },
    ],
  } as unknown as TournamentDto;
}

describe('team rosters', () => {
  it('indexes the player names by team', () => {
    expect(toTeamRosters([{ teamId: 'a', players: ['Ana'] }]).get('a')).toEqual(['Ana']);
    expect(rostersOfTournament(tournament(true)).get('a')).toEqual(['Ana', 'Bob']);
    expect(rostersOfTournament(tournament()).get('a')).toEqual(['Ana', 'Bob']);
  });

  it('gives nothing when the players are hidden or there is no tournament', () => {
    expect(rostersOfTournament(tournament(false)).size).toBe(0);
    expect(rostersOfTournament(null).size).toBe(0);
  });
});
