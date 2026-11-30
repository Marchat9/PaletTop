import { Nullable } from 'src/app/models/nullable.model';
import {
  SuperAdminTrainingSessionDetailDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import {
  TrainingMatchDto,
  TrainingParticipantPublicDto,
  TrainingRoundDto,
  TrainingSessionClosedBy,
  TrainingTeamDto,
} from 'src/app/store/training/training.models';

/** A member who came within this many days counts as active. */
export const ACTIVE_MEMBER_DAYS = 30;

const MILLISECONDS_PER_DAY = 86_400_000;

export const NONE = '—';

/** How a session was closed, as the history reads it. */
export const CLOSED_BY_LABELS: Record<TrainingSessionClosedBy, string> = {
  ORGANIZER: "par l'organisateur",
  AUTO: 'automatique (inactivité)',
  SUPER_ADMIN: 'par le super-admin',
};

const CANCELLED_ORIGIN_LABEL = 'annulée par le super-admin';

/** Where a member stands by their last session. */
export type MemberActivity = 'active' | 'inactive' | 'never';

/** What a match of the current round still needs. */
export type MatchProgress = 'validated' | 'unvalidated' | 'unscored' | 'bye';

/** Matches of a round that keep a normal closing from going through. */
export interface PendingMatchCounts {
  unvalidated: number;
  unscored: number;
}

/** « Clôture » column of the history: a cancelled session reads as cancelled, whatever closed it. */
export function closingOriginLabel(row: SuperAdminTrainingSessionRowDto): string {
  if (row.status === 'CANCELLED') return CANCELLED_ORIGIN_LABEL;
  return row.closedBy ? CLOSED_BY_LABELS[row.closedBy] : NONE;
}

/**
 * Active when the last session is at most `ACTIVE_MEMBER_DAYS` whole days back (as « il y a N j »
 * reads), inactive before, never without a session.
 */
export function memberActivity(lastSessionDate: Nullable<string>, now: Date): MemberActivity {
  if (!lastSessionDate) return 'never';
  return daysSince(lastSessionDate, now) <= ACTIVE_MEMBER_DAYS ? 'active' : 'inactive';
}

/** Whole days between a past date and `now` (0 on the same day). */
export function daysSince(date: string, now: Date): number {
  const start = new Date(date);
  const startDay = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((today - startDay) / MILLISECONDS_PER_DAY));
}

/** « 30/11/2026 ». */
export function formatShortDate(date: string): string {
  return new Date(date).toLocaleDateString('fr-FR');
}

/** The team's own name, else its players joined (« Julien & Maëlle »). */
export function teamLabel(team: TrainingTeamDto): string {
  return team.name || team.members.map((member) => member.name).join(' & ');
}

export function matchProgress(match: TrainingMatchDto): MatchProgress {
  if (match.isBye) return 'bye';
  if (match.status === 'VALIDATED') return 'validated';
  return match.status === 'ENDED' ? 'unvalidated' : 'unscored';
}

/** The round being played: the highest-numbered one. */
export function currentRound(
  detail: Nullable<SuperAdminTrainingSessionDetailDto>,
): Nullable<TrainingRoundDto> {
  const rounds = detail?.rounds ?? [];
  return rounds.reduce<Nullable<TrainingRoundDto>>(
    (latest, round) => (!latest || round.roundNumber > latest.roundNumber ? round : latest),
    null,
  );
}

export function pendingMatchCounts(round: TrainingRoundDto): PendingMatchCounts {
  const progress = round.matches.map(matchProgress);
  return {
    unvalidated: progress.filter((state) => state === 'unvalidated').length,
    unscored: progress.filter((state) => state === 'unscored').length,
  };
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count > 1 ? many : one}`;
}

/** What the force-close popup says about the current round of the open session. */
export function forceClosePendingSummary(
  detail: Nullable<SuperAdminTrainingSessionDetailDto>,
): string {
  const round = currentRound(detail);
  if (!round) {
    return 'Les matchs non validés de la manche en cours seront traités selon le choix ci-dessous.';
  }

  const { unvalidated, unscored } = pendingMatchCounts(round);
  if (unvalidated === 0 && unscored === 0) {
    return `Tous les matchs de la manche ${round.roundNumber} sont validés.`;
  }

  const parts: string[] = [];
  if (unvalidated > 0) {
    parts.push(
      plural(unvalidated, 'match a un score non validé', 'matchs ont un score non validé'),
    );
  }
  if (unscored > 0) {
    parts.push(plural(unscored, "match n'a pas de score", "matchs n'ont pas de score"));
  }
  return (
    `La manche ${round.roundNumber} n'est pas terminée : ${parts.join(', ')}. ` +
    'Une clôture normale serait refusée.'
  );
}

/** A player of the open session, once per person. */
export interface PresentPlayer {
  id: string;
  name: string;
  left: boolean;
}

/**
 * The session's players, each person once: a player who left and checked in again has one row per
 * check-in, and the name is their identity within a session (same rule as the backend count). The
 * player shows as left only when every check-in of theirs left.
 */
export function presentPlayers(participants: TrainingParticipantPublicDto[]): PresentPlayer[] {
  const byName = new Map<string, PresentPlayer>();
  for (const participant of participants) {
    const key = participant.name.trim().toLocaleLowerCase('fr');
    const left = participant.status === 'LEFT';
    const known = byName.get(key);
    if (!known) {
      byName.set(key, { id: participant.id, name: participant.name, left });
    } else if (known.left && !left) {
      byName.set(key, { id: participant.id, name: participant.name, left });
    }
  }
  return [...byName.values()];
}
