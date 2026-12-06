import { sessionGuidedStep } from './session-guided-step.util';

const open = { status: 'OPEN', participantCount: 12, roundCount: 0, ongoingMatchCount: 0 };

describe('sessionGuidedStep', () => {
  it('is « welcome » while nobody is registered', () => {
    expect(sessionGuidedStep({ ...open, participantCount: 0 })).toBe('welcome');
  });

  it('is « launch » with players but no round yet, even if too few to launch', () => {
    expect(sessionGuidedStep(open)).toBe('launch');
    expect(sessionGuidedStep({ ...open, participantCount: 2 })).toBe('launch');
  });

  it('is « play » while matches of the round still wait for a score', () => {
    expect(sessionGuidedStep({ ...open, roundCount: 3, ongoingMatchCount: 1 })).toBe('play');
  });

  it('is « finish » once every match of the round is validated', () => {
    expect(sessionGuidedStep({ ...open, roundCount: 3, ongoingMatchCount: 0 })).toBe('finish');
  });

  it('is « done » once the session is closed', () => {
    expect(sessionGuidedStep({ ...open, status: 'CLOSED', roundCount: 3 })).toBe('done');
  });

  it('has no step for a cancelled session', () => {
    expect(sessionGuidedStep({ ...open, status: 'CANCELLED' })).toBeNull();
  });
});
