import { describe, expect, it } from 'vitest';
import { selectTrainingGuidePreferences, TRAINING_GUIDE_STORAGE_KEY } from './app-config.selectors';
import {
  trainingGuidePreferenceOf,
  withTrainingGuidePreference,
} from './training-guide-preference';

describe('trainingGuidePreferenceOf', () => {
  it('shows the guide of a club it never saw', () => {
    expect(trainingGuidePreferenceOf([], 'ABC', 'id-1')).toEqual({
      trainingCode: 'ABC',
      trainingId: 'id-1',
      hidden: false,
      adminStepSkipped: false,
    });
  });

  it('returns what is stored for the club', () => {
    const stored = {
      trainingCode: 'ABC',
      trainingId: 'id-1',
      hidden: true,
      adminStepSkipped: false,
    };

    expect(trainingGuidePreferenceOf([stored], 'ABC', 'id-1')).toBe(stored);
  });
});

describe('a code that came back for another club', () => {
  const old = { trainingCode: 'ABC', trainingId: 'old', hidden: true, adminStepSkipped: true };

  it('does not inherit what the deleted club chose', () => {
    expect(trainingGuidePreferenceOf([old], 'ABC', 'new')).toEqual({
      trainingCode: 'ABC',
      trainingId: 'new',
      hidden: false,
      adminStepSkipped: false,
    });
  });

  it('replaces the old choices when the new club changes one', () => {
    expect(withTrainingGuidePreference([old], 'ABC', 'new', { hidden: true })).toEqual([
      { trainingCode: 'ABC', trainingId: 'new', hidden: true, adminStepSkipped: false },
    ]);
  });
});

describe('withTrainingGuidePreference', () => {
  it('adds the club with the change on top of the defaults', () => {
    expect(withTrainingGuidePreference([], 'ABC', 'id-1', { hidden: true })).toEqual([
      { trainingCode: 'ABC', trainingId: 'id-1', hidden: true, adminStepSkipped: false },
    ]);
  });

  it('changes one club and leaves the others alone', () => {
    const other = { trainingCode: 'XYZ', trainingId: 'id-2', hidden: true, adminStepSkipped: true };
    const mine = {
      trainingCode: 'ABC',
      trainingId: 'id-1',
      hidden: false,
      adminStepSkipped: false,
    };

    expect(
      withTrainingGuidePreference([other, mine], 'ABC', 'id-1', { adminStepSkipped: true }),
    ).toEqual([
      other,
      { trainingCode: 'ABC', trainingId: 'id-1', hidden: false, adminStepSkipped: true },
    ]);
  });
});

describe('selectTrainingGuidePreferences', () => {
  it('is empty until a club was set', () => {
    expect(selectTrainingGuidePreferences.projector({})).toEqual([]);
  });

  it('keeps the well-formed entries only', () => {
    const entry = {
      trainingCode: 'ABC',
      trainingId: 'id-1',
      hidden: true,
      adminStepSkipped: false,
    };

    expect(
      selectTrainingGuidePreferences.projector({
        [TRAINING_GUIDE_STORAGE_KEY]: [entry, { trainingCode: 3 }, null, { trainingCode: 'XYZ' }],
      }),
    ).toEqual([entry]);
  });
});
