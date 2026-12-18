import { Nullable } from '../models/nullable.model';
import { TrainingClubViewDto, TrainingClubViewSessionDto } from '../store/training/training.models';

/**
 * A session of the club view by its code: among the sessions loaded, else the one the server sent
 * apart because it was asked for (an old session absent from the first pages).
 */
export function findClubViewSession(
  view: Nullable<TrainingClubViewDto>,
  sessionCode: string,
): TrainingClubViewSessionDto | null {
  if (!view) {
    return null;
  }
  const loaded = view.sessions.find((session) => session.code === sessionCode);
  if (loaded) {
    return loaded;
  }
  return view.focusSession?.code === sessionCode ? view.focusSession : null;
}
