import { TeamDisplayMode } from '../models/team-display.model';
import { TournamentDto } from '../store/tournament/tournament.models';
import { rostersOfTournament, toTeamRosters } from './team-roster.util';

function tournament(teamDisplay?: TeamDisplayMode): TournamentDto {
  return {
    configuration: { teamDisplay },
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
    expect(rostersOfTournament(tournament('name_players')).get('a')).toEqual(['Ana', 'Bob']);
    expect(rostersOfTournament(tournament()).get('a')).toEqual(['Ana', 'Bob']);
  });

  it('gives the players in every mode that shows them', () => {
    expect(rostersOfTournament(tournament('number_players')).get('a')).toEqual(['Ana', 'Bob']);
    expect(rostersOfTournament(tournament('players')).get('a')).toEqual(['Ana', 'Bob']);
  });

  it('gives nothing when the mode shows the team names alone or there is no tournament', () => {
    expect(rostersOfTournament(tournament('name')).size).toBe(0);
    expect(rostersOfTournament(null).size).toBe(0);
  });
});
