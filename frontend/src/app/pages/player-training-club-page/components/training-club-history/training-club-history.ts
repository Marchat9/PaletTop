import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TrainingClubViewSessionDto } from 'src/app/store/training/training.models';
import { Card } from 'src/app/shared/card/card';
import { trainingSessionLabel } from 'src/app/utils/training-session-label.util';

interface HistoryRow {
  code: string;
  label: string;
  participated: boolean;
  result: string | null;
  positive: boolean;
}

/** The club sessions that are no longer open, with the member's result in each. */
@Component({
  selector: 'app-training-club-history',
  imports: [Card],
  templateUrl: './training-club-history.html',
  styleUrl: './training-club-history.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingClubHistory {
  public readonly sessions = input.required<TrainingClubViewSessionDto[]>();

  public readonly rows = computed<HistoryRow[]>(() =>
    this.sessions().map((session) => ({
      code: session.code,
      label: trainingSessionLabel(session),
      participated: session.participated,
      result:
        session.participated && session.result
          ? `${session.result.wins} V · ${session.result.losses} D`
          : null,
      positive: !!session.result && session.result.wins > session.result.losses,
    })),
  );
}
