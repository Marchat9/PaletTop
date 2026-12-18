import { Nullable } from '../models/nullable.model';
import {
  TrainingClubViewDto,
  TrainingClubViewResultDto,
  TrainingClubViewSessionDto,
} from '../store/training/training.models';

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

/** How a played session went: as many wins as losses is a draw. */
export type SessionOutcome = 'win' | 'loss' | 'draw';

export function sessionOutcome(result: TrainingClubViewResultDto): SessionOutcome {
  if (result.wins === result.losses) {
    return 'draw';
  }
  return result.wins > result.losses ? 'win' : 'loss';
}

/** Sessions of one calendar month (Paris time). */
export interface MonthGroup {
  label: string;
  sessions: TrainingClubViewSessionDto[];
}

const MONTH_LABEL = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  month: 'long',
  year: 'numeric',
});

/** Consecutive sessions of the same month grouped, in the order given (`Décembre 2026`). */
export function groupSessionsByMonth(sessions: TrainingClubViewSessionDto[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  for (const session of sessions) {
    const month = MONTH_LABEL.format(new Date(session.date));
    const label = month.charAt(0).toUpperCase() + month.slice(1);
    const last = groups.at(-1);
    if (last?.label === label) {
      last.sessions.push(session);
    } else {
      groups.push({ label, sessions: [session] });
    }
  }
  return groups;
}
