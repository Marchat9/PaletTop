import { describe, expect, it } from 'vitest';
import { selectTrainingGuidePreferences, TRAINING_GUIDE_STORAGE_KEY } from './app-config.selectors';
import {
  trainingGuidePreferenceOf,
  withTrainingGuidePreference,
} from './training-guide-preference';

describe('trainingGuidePreferenceOf', () => {
  it('shows the guide of a club it never saw', () => {
    expect(trainingGuidePreferenceOf([], 'ABC')).toEqual({
      trainingCode: 'ABC',
      hidden: false,
      adminStepSkipped: false,
    });
  });

  it('returns what is stored for the club', () => {
    const stored = { trainingCode: 'ABC', hidden: true, adminStepSkipped: false };

    expect(trainingGuidePreferenceOf([stored], 'ABC')).toBe(stored);
  });
});

describe('withTrainingGuidePreference', () => {
  it('adds the club with the change on top of the defaults', () => {
    expect(withTrainingGuidePreference([], 'ABC', { hidden: true })).toEqual([
      { trainingCode: 'ABC', hidden: true, adminStepSkipped: false },
    ]);
  });

  it('changes one club and leaves the others alone', () => {
    const other = { trainingCode: 'XYZ', hidden: true, adminStepSkipped: true };
    const mine = { trainingCode: 'ABC', hidden: false, adminStepSkipped: false };

    expect(withTrainingGuidePreference([other, mine], 'ABC', { adminStepSkipped: true })).toEqual([
      other,
      { trainingCode: 'ABC', hidden: false, adminStepSkipped: true },
    ]);
  });
});

describe('selectTrainingGuidePreferences', () => {
  it('is empty until a club was set', () => {
    expect(selectTrainingGuidePreferences.projector({})).toEqual([]);
  });

  it('keeps the well-formed entries only', () => {
    const entry = { trainingCode: 'ABC', hidden: true, adminStepSkipped: false };

    expect(
      selectTrainingGuidePreferences.projector({
        [TRAINING_GUIDE_STORAGE_KEY]: [entry, { trainingCode: 3 }, null, { trainingCode: 'XYZ' }],
      }),
    ).toEqual([entry]);
  });
});
