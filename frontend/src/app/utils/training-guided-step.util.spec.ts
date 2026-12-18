import { trainingGuidedStep, TrainingGuidedStepInput } from './training-guided-step.util';

const club: TrainingGuidedStepInput = {
  memberCount: 5,
  adminMemberId: 'M1',
  adminStepSkipped: false,
  sessionStatuses: [],
};

describe('trainingGuidedStep', () => {
  it('is « members » while the club has nobody', () => {
    expect(trainingGuidedStep({ ...club, memberCount: 0, adminMemberId: null })).toBe('members');
  });

  it('moves on to « me » as soon as one member exists and the admin did not say who they are', () => {
    expect(trainingGuidedStep({ ...club, memberCount: 1, adminMemberId: null })).toBe('me');
  });

  it('skips « me » once the admin is picked', () => {
    expect(trainingGuidedStep({ ...club, memberCount: 1 })).toBe('session');
  });

  it('skips « me » when the admin said they do not play', () => {
    expect(trainingGuidedStep({ ...club, adminMemberId: null, adminStepSkipped: true })).toBe(
      'session',
    );
  });

  it('is « session » with members but no session', () => {
    expect(trainingGuidedStep(club)).toBe('session');
  });

  it('ignores cancelled sessions', () => {
    expect(trainingGuidedStep({ ...club, sessionStatuses: ['CANCELLED'] })).toBe('session');
  });

  it('is « play » while a session is open', () => {
    expect(trainingGuidedStep({ ...club, sessionStatuses: ['OPEN'] })).toBe('play');
  });

  it('puts the open session first, whatever else is missing', () => {
    expect(
      trainingGuidedStep({
        memberCount: 0,
        adminMemberId: null,
        adminStepSkipped: false,
        sessionStatuses: ['CLOSED', 'OPEN'],
      }),
    ).toBe('play');
  });

  it('is « done » once a session is over and none is open', () => {
    expect(trainingGuidedStep({ ...club, sessionStatuses: ['CLOSED', 'CANCELLED'] })).toBe('done');
  });

  it('is « done » for a club that never filled in the first steps', () => {
    expect(
      trainingGuidedStep({
        memberCount: 0,
        adminMemberId: null,
        adminStepSkipped: false,
        sessionStatuses: ['CLOSED'],
      }),
    ).toBe('done');
  });
});
