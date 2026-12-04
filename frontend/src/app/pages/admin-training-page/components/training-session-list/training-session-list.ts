import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Button } from 'src/app/shared/button/button';
import { Card } from 'src/app/shared/card/card';
import { Icon } from 'src/app/shared/icon/icon';
import { Skeleton } from 'src/app/shared/skeleton/skeleton';
import { StaggerDirective } from 'src/app/shared/stagger/stagger.directive';
import { StatusPill } from 'src/app/shared/status-pill/status-pill';
import { TrainingSessionSummaryDto } from 'src/app/store/training/training.models';
import {
  TRAINING_SESSION_STATUS_LABELS,
  TRAINING_SESSION_STATUS_TONES,
} from 'src/app/utils/training-session-status.util';

/** Sessions listed before « Voir les N séances précédentes ». */
const LATEST_SESSION_COUNT = 4;

@Component({
  selector: 'app-training-session-list',
  imports: [Card, Button, Icon, Skeleton, StaggerDirective, StatusPill, DatePipe],
  templateUrl: './training-session-list.html',
  styleUrl: './training-session-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingSessionList {
  public readonly sessions = input<TrainingSessionSummaryDto[]>([]);
  public readonly isLoading = input<boolean>(false);

  public readonly selectSession = output<string>();
  public readonly createSession = output<void>();

  protected readonly statusLabels = TRAINING_SESSION_STATUS_LABELS;
  protected readonly statusTones = TRAINING_SESSION_STATUS_TONES;

  protected readonly hasSessions = computed(() => this.sessions().length > 0);
  protected readonly showPrevious = signal(false);

  // Most recent first, whatever the order of the list (a session can be created for a past date).
  private readonly sortedSessions = computed(() =>
    [...this.sessions()].sort((first, second) => second.date.localeCompare(first.date)),
  );
  protected readonly previousCount = computed(() =>
    Math.max(0, this.sessions().length - LATEST_SESSION_COUNT),
  );
  protected readonly visibleSessions = computed(() =>
    this.showPrevious()
      ? this.sortedSessions()
      : this.sortedSessions().slice(0, LATEST_SESSION_COUNT),
  );
  protected readonly toggleLabel = computed(() => {
    if (this.showPrevious()) {
      return 'Masquer les séances précédentes';
    }
    const count = this.previousCount();
    return count === 1 ? 'Voir la séance précédente' : `Voir les ${count} séances précédentes`;
  });
  // Replay key for the cascade: the list changes when a session is created or reloaded.
  protected readonly staggerKey = computed(() =>
    this.sessions()
      .map((session) => session.code)
      .join('-'),
  );

  protected togglePrevious(): void {
    this.showPrevious.update((shown) => !shown);
  }
}
