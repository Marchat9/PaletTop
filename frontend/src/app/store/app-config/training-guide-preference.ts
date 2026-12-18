import { TrainingGuidePreference } from './app-config.model';

/** What the admin of a club chose about the « Prochaine étape » card, on top of the defaults. */
export type TrainingGuidePreferenceChange = Partial<Omit<TrainingGuidePreference, 'trainingCode'>>;

function defaultPreference(trainingCode: string): TrainingGuidePreference {
  return { trainingCode, hidden: false, adminStepSkipped: false };
}

/** The choices stored for a club; the defaults (guide shown, nothing skipped) when it has none. */
export function trainingGuidePreferenceOf(
  preferences: TrainingGuidePreference[],
  trainingCode: string,
): TrainingGuidePreference {
  return (
    preferences.find((candidate) => candidate.trainingCode === trainingCode) ??
    defaultPreference(trainingCode)
  );
}

/** The list to store once a club's choice changed: the other clubs keep theirs. */
export function withTrainingGuidePreference(
  preferences: TrainingGuidePreference[],
  trainingCode: string,
  change: TrainingGuidePreferenceChange,
): TrainingGuidePreference[] {
  const updated = { ...trainingGuidePreferenceOf(preferences, trainingCode), ...change };
  const known = preferences.some((candidate) => candidate.trainingCode === trainingCode);
  return known
    ? preferences.map((candidate) =>
        candidate.trainingCode === trainingCode ? updated : candidate,
      )
    : [...preferences, updated];
}
