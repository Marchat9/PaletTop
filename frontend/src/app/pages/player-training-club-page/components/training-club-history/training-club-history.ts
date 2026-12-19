import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import { Button } from 'src/app/shared/button/button';
import { Card } from 'src/app/shared/card/card';
import { StatusPill } from 'src/app/shared/status-pill/status-pill';
import { TrainingClubViewSessionDto } from 'src/app/store/training/training.models';
import { groupSessionsByMonth, SessionOutcome, sessionOutcome } from 'src/app/utils/club-view.util';
import { ordinal } from 'src/app/utils/ordinal.util';
import { trainingSessionLabel } from 'src/app/utils/training-session-label.util';

interface HistoryRow {
  session: TrainingClubViewSessionDto;
  day: string;
  month: string;
  label: string;
  participated: boolean;
  /** `3V - 1D`, null without a played match. */
  result: string | null;
  outcome: SessionOutcome | null;
  /** `2e sur 8`, null without a played match. */
  place: string | null;
}

interface HistoryMonth {
  label: string;
  rows: HistoryRow[];
}

const DAY = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric' });
const MONTH = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', month: 'short' });

function toRow(session: TrainingClubViewSessionDto): HistoryRow {
  const date = new Date(session.date);
  const result = session.participated ? session.result : null;
  return {
    session,
    day: DAY.format(date),
    month: MONTH.format(date),
    label: trainingSessionLabel(session),
    participated: session.participated,
    result: result ? `${result.wins}V - ${result.losses}D` : null,
    outcome: result ? sessionOutcome(result) : null,
    place: result ? `${ordinal(result.rank)} sur ${result.of}` : null,
  };
}

/** The past sessions of the club by month, with the player's result and what they can open. */
@Component({
  selector: 'app-training-club-history',
  imports: [Button, Card, StatusPill],
  templateUrl: './training-club-history.html',
  styleUrl: './training-club-history.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingClubHistory {
  public readonly sessions = input.required<TrainingClubViewSessionDto[]>();
  /** Past sessions of the club in all, loaded or not. */
  public readonly total = input.required<number>();
  /** Sessions a page brings: the size of the first page the server sent. */
  public readonly pageSize = input.required<number>();
  public readonly isLoadingMore = input(false);
  public readonly loadMoreError = input<Nullable<string>>(null);

  public readonly ranking = output<TrainingClubViewSessionDto>();
  public readonly matches = output<TrainingClubViewSessionDto>();
  public readonly loadMore = output<void>();

  public readonly months = computed<HistoryMonth[]>(() =>
    groupSessionsByMonth(this.sessions()).map((group) => ({
      label: group.label,
      rows: group.sessions.map(toRow),
    })),
  );

  private readonly remaining = computed(() => Math.max(0, this.total() - this.sessions().length));

  public readonly hasMore = computed(() => this.remaining() > 0);

  public readonly loadMoreLabel = computed(() => {
    const next = Math.min(this.pageSize(), this.remaining());
    return `Voir ${next} ${next > 1 ? 'séances' : 'séance'} de plus`;
  });

  public readonly shownLabel = computed(() => {
    const shown = this.sessions().length;
    return `${shown} ${shown > 1 ? 'séances affichées' : 'séance affichée'} sur ${this.total()}`;
  });
}
