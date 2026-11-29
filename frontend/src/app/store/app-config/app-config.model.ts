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
