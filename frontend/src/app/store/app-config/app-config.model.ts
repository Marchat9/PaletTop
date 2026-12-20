import { ThemeMode } from 'src/app/models/theme-mode.model';

export interface Notification {
  id: string;
  message: string;
  typeIcon: 'success' | 'error' | 'warning' | 'info';
  type: string;
  createdAt: number;
}

export interface AppConfigState {
  theme: ThemeMode;
  notifications: Notification[];
  localStorageData: Record<string, unknown>;
}

/**
 * Badge tiers a member has already been told about on this device (`key:tier`, such as
 * `social:1`): a tier earned since then triggers the « Nouveau badge » toast once.
 */
export interface SeenTrainingBadgesEntry {
  memberId: string;
  tiers: string[];
}

/** What the admin of a training group chose about the « Prochaine étape » card, on this device. */
export interface TrainingGuidePreference {
  trainingCode: string;
  /** Tells a club from an older one that had the same code. */
  trainingId: string;
  /** « Masquer le guide »: the card is gone until « Afficher le guide » in the header menu. */
  hidden: boolean;
  /** « Je ne joue pas, passer »: the step about who the admin is no longer comes up. */
  adminStepSkipped: boolean;
}
