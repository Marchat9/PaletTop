import { describe, expect, it } from 'vitest';
import { teamDisplayName } from './team-label.util';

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
