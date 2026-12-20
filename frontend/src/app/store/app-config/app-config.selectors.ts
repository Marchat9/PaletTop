import { createFeatureSelector, createSelector } from '@ngrx/store';
import {
  AppConfigState,
  SeenTrainingBadgesEntry,
  TrainingGuidePreference,
} from './app-config.model';

export const appConfigFeatureKey = 'AppConfig';

export const selectAppConfigState = createFeatureSelector<AppConfigState>(appConfigFeatureKey);

export const selectTheme = createSelector(selectAppConfigState, (state) => state.theme);

export const selectNotifications = createSelector(
  selectAppConfigState,
  (state) => state.notifications,
);

export const selectNotificationCount = createSelector(
  selectNotifications,
  (notifications) => notifications.length,
);

export const selectLocalStorageData = createSelector(
  selectAppConfigState,
  (state) => state.localStorageData,
);

export const selectLocalStorageDataByKey = (key: string) =>
  createSelector(selectLocalStorageData, (data) => data[key]);

/** Spectator screens: whether the ranking opens on its podium (hidden unless turned on). */
export const SPECTATOR_PODIUM_STORAGE_KEY = 'spectatorShowPodium';
export const selectSpectatorShowPodium = createSelector(
  selectLocalStorageData,
  (data) => data[SPECTATOR_PODIUM_STORAGE_KEY] === true,
);

/** Badge tiers already announced, per training member (see `SeenTrainingBadgesEntry`). */
export const SEEN_TRAINING_BADGES_STORAGE_KEY = 'seenTrainingBadges';
export const selectSeenTrainingBadges = createSelector(
  selectLocalStorageData,
  (data): SeenTrainingBadgesEntry[] => {
    const entries = data[SEEN_TRAINING_BADGES_STORAGE_KEY];
    return Array.isArray(entries) ? entries.filter(isSeenTrainingBadgesEntry) : [];
  },
);

/** Choices about the « Prochaine étape » card, per training group (see `TrainingGuidePreference`). */
export const TRAINING_GUIDE_STORAGE_KEY = 'trainingGuide';
export const selectTrainingGuidePreferences = createSelector(
  selectLocalStorageData,
  (data): TrainingGuidePreference[] => {
    const entries = data[TRAINING_GUIDE_STORAGE_KEY];
    return Array.isArray(entries) ? entries.filter(isTrainingGuidePreference) : [];
  },
);

function isTrainingGuidePreference(entry: unknown): entry is TrainingGuidePreference {
  const candidate = entry as TrainingGuidePreference | null;
  return (
    typeof candidate?.trainingCode === 'string' &&
    typeof candidate.trainingId === 'string' &&
    typeof candidate.hidden === 'boolean' &&
    typeof candidate.adminStepSkipped === 'boolean'
  );
}

function isSeenTrainingBadgesEntry(entry: unknown): entry is SeenTrainingBadgesEntry {
  const candidate = entry as SeenTrainingBadgesEntry | null;
  return (
    typeof candidate?.memberId === 'string' &&
    Array.isArray(candidate.tiers) &&
    candidate.tiers.every((tier) => typeof tier === 'string')
  );
}
