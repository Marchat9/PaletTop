import { TrainingGuidePreference } from './app-config.model';

/** What the admin of a club chose about the « Prochaine étape » card, on top of the defaults. */
export type TrainingGuidePreferenceChange = Partial<
  Omit<TrainingGuidePreference, 'trainingCode' | 'trainingId'>
>;

function defaultPreference(trainingCode: string, trainingId: string): TrainingGuidePreference {
  return { trainingCode, trainingId, hidden: false, adminStepSkipped: false };
}

/**
 * The choices stored for a club; the defaults (guide shown, nothing skipped) when it has none. A
 * code can come back for another club (the first one was deleted): the choices of the old one,
 * which carry its id, are not the new club's.
 */
export function trainingGuidePreferenceOf(
  preferences: TrainingGuidePreference[],
  trainingCode: string,
  trainingId: string,
): TrainingGuidePreference {
  return (
    preferences.find(
      (candidate) => candidate.trainingCode === trainingCode && candidate.trainingId === trainingId,
    ) ?? defaultPreference(trainingCode, trainingId)
  );
}

/** The list to store once a club's choice changed: the other clubs keep theirs. */
export function withTrainingGuidePreference(
  preferences: TrainingGuidePreference[],
  trainingCode: string,
  trainingId: string,
  change: TrainingGuidePreferenceChange,
): TrainingGuidePreference[] {
  const updated = {
    ...trainingGuidePreferenceOf(preferences, trainingCode, trainingId),
    ...change,
  };
  const others = preferences.filter((candidate) => candidate.trainingCode !== trainingCode);
  const known = preferences.some(
    (candidate) => candidate.trainingCode === trainingCode && candidate.trainingId === trainingId,
  );
  return known
    ? preferences.map((candidate) =>
        candidate.trainingCode === trainingCode ? updated : candidate,
      )
    : [...others, updated];
}
