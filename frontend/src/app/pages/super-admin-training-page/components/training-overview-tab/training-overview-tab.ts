import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import {
  SuperAdminTrainingOverviewDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import { Button } from 'src/app/shared/button/button';
import { Card } from 'src/app/shared/card/card';
import { MetricTileComponent } from 'src/app/shared/metric-tile/metric-tile';
import { StatusPill, StatusPillTone } from 'src/app/shared/status-pill/status-pill';
import {
  TRAINING_SESSION_STATUS_LABELS,
  TRAINING_SESSION_STATUS_TONES,
} from 'src/app/utils/training-session-status.util';
import { formatShortDate } from '../../super-admin-training.utils';

/** One session line of the overview, its texts ready for the template. */
export interface OverviewSessionView {
  id: string;
  code: string;
  date: string;
  statusLabel: string;
  statusTone: StatusPillTone;
  players: number;
  rounds: number;
  matches: number;
}

function toView(row: SuperAdminTrainingSessionRowDto): OverviewSessionView {
  return {
    id: row.id,
    code: row.code,
    date: formatShortDate(row.date),
    statusLabel: TRAINING_SESSION_STATUS_LABELS[row.status],
    statusTone: TRAINING_SESSION_STATUS_TONES[row.status],
    players: row.participantsCount,
    rounds: row.roundsCount,
    matches: row.validatedMatchesCount,
  };
}

/** "Overview" tab of the super-admin training page: key figures, open and recent sessions. */
@Component({
  selector: 'app-training-overview-tab',
  imports: [Button, Card, MetricTileComponent, StatusPill],
  templateUrl: './training-overview-tab.html',
  styleUrl: './training-overview-tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingOverviewTabComponent {
  public readonly overview = input.required<SuperAdminTrainingOverviewDto>();

  /** Session code to open in the spectator view. */
  public readonly spectatorRequested = output<string>();
  public readonly sessionsTabRequested = output<void>();

  public readonly membersCount = computed(() => String(this.overview().membersCount));
  public readonly sessionsCount = computed(() => String(this.overview().sessionsCount));
  public readonly matchesCount = computed(() => String(this.overview().validatedMatchesCount));

  public readonly openSession = computed<Nullable<OverviewSessionView>>(() => {
    const session = this.overview().openSession;
    return session ? toView(session) : null;
  });
  public readonly recentSessions = computed(() => this.overview().recentSessions.map(toView));
}
