import { isTeamNameTaken } from './team-name.util';

describe('isTeamNameTaken', () => {
  it('ignores the case and the surrounding spaces, like the server', () => {
    expect(isTeamNameTaken('  les as ', ['Les As'])).toBe(true);
    expect(isTeamNameTaken('ÉQUIPE 2', ['Équipe 2 '])).toBe(true);
  });

  it('accepts another name, and a blank one the server will name', () => {
    expect(isTeamNameTaken('Les Rois', ['Les As'])).toBe(false);
    expect(isTeamNameTaken('   ', ['Les As', ''])).toBe(false);
  });
});
