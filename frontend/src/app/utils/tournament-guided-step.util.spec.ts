import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { tournamentGuidedStep } from './tournament-guided-step.util';

describe('tournamentGuidedStep', () => {
  it('is « prepare » while the tournament is a draft', () => {
    expect(tournamentGuidedStep(TournamentStatus.DRAFT, false, false)).toBe('prepare');
  });

  it('is « play » while rounds are being played', () => {
    expect(tournamentGuidedStep(TournamentStatus.ACTIVE, false, true)).toBe('play');
  });

  it('is « finish » once the last round is done', () => {
    expect(tournamentGuidedStep(TournamentStatus.ACTIVE, true, false)).toBe('finish');
  });

  it('is « done » once the tournament is finished', () => {
    expect(tournamentGuidedStep(TournamentStatus.FINISHED, false, false)).toBe('done');
  });

  it('has no step for a cancelled tournament', () => {
    expect(tournamentGuidedStep(TournamentStatus.CANCELLED, false, false)).toBeNull();
  });

  // Up-down without a round limit: the tournament can be finished AND a next round started.
  it('stays « play » when a next round is still possible, even if the tournament could finish', () => {
    expect(tournamentGuidedStep(TournamentStatus.ACTIVE, true, true)).toBe('play');
  });
});
