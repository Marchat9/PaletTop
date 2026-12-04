import { StatusPillTone } from 'src/app/shared/status-pill/status-pill';
import { TrainingSessionStatus } from 'src/app/store/training/training.models';

/** How a session status reads on a pill, wherever sessions are listed or shown. */
export const TRAINING_SESSION_STATUS_LABELS: Record<TrainingSessionStatus, string> = {
  OPEN: 'Ouverte',
  CLOSED: 'Clôturée',
  CANCELLED: 'Annulée',
};

// Green when open, grey-blue when closed, red when called off by the super-admin.
export const TRAINING_SESSION_STATUS_TONES: Record<TrainingSessionStatus, StatusPillTone> = {
  OPEN: 'ongoing',
  CLOSED: 'pending',
  CANCELLED: 'error',
};
