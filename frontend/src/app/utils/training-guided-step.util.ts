import { Nullable } from 'src/app/models/nullable.model';
import { TrainingSessionStatus } from 'src/app/store/training/training.models';

/** The five steps of the guided card of the training group admin page. */
export type TrainingGuidedStep = 'members' | 'me' | 'session' | 'play' | 'done';

export interface TrainingGuidedStepInput {
  memberCount: number;
  /** Member the admin said they are; null when they did not. */
  adminMemberId: Nullable<string>;
  /** The admin chose « Je ne joue pas »: the step about who they are is skipped. */
  adminStepSkipped: boolean;
  /** Status of every session of the group. */
  sessionStatuses: TrainingSessionStatus[];
}

/**
 * Where the admin stands: adding members, saying who they are, creating a session, playing it, or
 * done once a session is over. An open session always comes first: it is what the admin has to go
 * back to. A cancelled session counts for nothing.
 */
export function trainingGuidedStep(input: TrainingGuidedStepInput): TrainingGuidedStep {
  if (input.sessionStatuses.includes('OPEN')) {
    return 'play';
  }
  if (input.sessionStatuses.includes('CLOSED')) {
    return 'done';
  }
  if (input.memberCount === 0) {
    return 'members';
  }
  if (!input.adminMemberId && !input.adminStepSkipped) {
    return 'me';
  }
  return 'session';
}
