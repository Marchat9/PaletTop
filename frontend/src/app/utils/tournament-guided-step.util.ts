import { TournamentStatus } from 'src/app/models/tournament-status.enum';

/** The four steps of the guided card of the tournament admin page. */
export type TournamentGuidedStep = 'prepare' | 'play' | 'finish' | 'done';

/**
 * Where the admin stands: preparing, playing rounds, ready to finish (last round done, no next
 * round possible) or over.
 * Null when there is nothing to do (a cancelled tournament).
 */
export function tournamentGuidedStep(
  status: TournamentStatus,
  canFinish: boolean,
  canGenerateNext: boolean,
): TournamentGuidedStep | null {
  switch (status) {
    case TournamentStatus.DRAFT:
      return 'prepare';
    case TournamentStatus.ACTIVE:
      // Without a round limit (up-down) the tournament can end AND go on: keep playing then.
      return canFinish && !canGenerateNext ? 'finish' : 'play';
    case TournamentStatus.FINISHED:
      return 'done';
    default:
      return null;
  }
}
