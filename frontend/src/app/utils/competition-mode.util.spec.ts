import { competitionModeLabel } from './competition-mode.util';

describe('competitionModeLabel', () => {
  it('reads the label of the creation form', () => {
    expect(competitionModeLabel('standard')).toBe('Tournoi structuré');
    expect(competitionModeLabel('up_down')).toBe('Montantes / Descendantes');
  });
});
