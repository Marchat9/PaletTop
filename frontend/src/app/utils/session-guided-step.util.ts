/** The five steps of the guided card of the session admin page. */
export type SessionGuidedStep = 'welcome' | 'launch' | 'play' | 'finish' | 'done';

export interface SessionGuidedStepInput {
  /** OPEN, CLOSED or CANCELLED. */
  status: string;
  /** Players present in the session. */
  participantCount: number;
  roundCount: number;
  /** Matches of the current round not validated yet (byes excluded). */
  ongoingMatchCount: number;
}

/**
 * Where the admin stands: welcoming players, launching the first round, playing, ready to finish
 * (every match validated) or over. Null when there is nothing to do (a cancelled session).
 */
export function sessionGuidedStep(input: SessionGuidedStepInput): SessionGuidedStep | null {
  if (input.status === 'CLOSED') {
    return 'done';
  }
  if (input.status !== 'OPEN') {
    return null;
  }
  if (input.participantCount === 0 && input.roundCount === 0) {
    return 'welcome';
  }
  if (input.roundCount === 0) {
    return 'launch';
  }
  return input.ongoingMatchCount > 0 ? 'play' : 'finish';
}
