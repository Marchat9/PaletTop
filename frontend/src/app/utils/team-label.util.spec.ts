import { describe, expect, it } from 'vitest';
import { teamDisplayName, teamLabelParts } from './team-label.util';

describe('teamDisplayName', () => {
  it('shows the name the admin gave', () => {
    expect(teamDisplayName({ number: 4, name: 'Les As' })).toBe('Les As');
  });

  it('falls back to the number for a team without name', () => {
    expect(teamDisplayName({ number: 4, name: null })).toBe('Équipe 4');
  });

  it('treats a blank name as no name', () => {
    expect(teamDisplayName({ number: 4, name: '   ' })).toBe('Équipe 4');
  });
});

describe('teamLabelParts', () => {
  const team = { id: 'a', number: 4 };
  const rosters = new Map([['a', ['Ana', 'Bob']]]);

  it('shows the name alone in the name mode, whatever the rosters hold', () => {
    expect(teamLabelParts(team, 'name', rosters)).toEqual({
      number: undefined,
      players: undefined,
      hideName: false,
    });
  });

  it('keeps the name and adds the players in the name and players mode', () => {
    expect(teamLabelParts(team, 'name_players', rosters)).toEqual({
      number: undefined,
      players: ['Ana', 'Bob'],
      hideName: false,
    });
  });

  it('gives a badge number and hides the name behind the players in the number mode', () => {
    expect(teamLabelParts(team, 'number_players', rosters)).toEqual({
      number: 4,
      players: ['Ana', 'Bob'],
      hideName: true,
    });
  });

  it('shows the players alone, with no number, in the players mode', () => {
    expect(teamLabelParts(team, 'players', rosters)).toEqual({
      number: undefined,
      players: ['Ana', 'Bob'],
      hideName: true,
    });
  });

  it('keeps the name of a team without player, which would otherwise show nothing', () => {
    expect(teamLabelParts(team, 'players', new Map()).hideName).toBe(false);
    expect(teamLabelParts(team, 'number_players', new Map())).toEqual({
      number: 4,
      players: undefined,
      hideName: false,
    });
  });
});
