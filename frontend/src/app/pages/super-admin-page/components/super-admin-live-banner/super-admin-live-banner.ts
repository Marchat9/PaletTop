import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import {
  SuperAdminDashboardDto,
  SuperAdminLiveItemDto,
  SuperAdminLiveItemKind,
} from 'src/app/services/super-admin-dashboard.service';
import { Button } from 'src/app/shared/button/button';
import { Icon } from 'src/app/shared/icon/icon';
import { ProgressBar, ProgressBarTone } from 'src/app/shared/progress-bar/progress-bar';
import { SuperAdminDashboardState } from 'src/app/store/superadmin-dashboard/superadmin-dashboard.reducer';
import { elapsedLabel, relativeTimeLabel } from 'src/app/utils/relative-time.util';

const KIND_LABELS: Record<SuperAdminLiveItemKind, string> = {
  TOURNAMENT: 'Tournoi',
  TRAINING_SESSION: 'Entraînement',
};

/** One card of the banner, ready to display. */
interface LiveCardView {
  item: SuperAdminLiveItemDto;
  /** « Tournoi · Open de Vannes ». */
  title: string;
  progressLabel: string;
  progressRatio: number;
  progressTone: ProgressBarTone;
  /** « Dernière activité il y a 2 min », « Aucune activité depuis 48 min ». */
  activityLabel: string;
  isStale: boolean;
}

function activityLabel(item: SuperAdminLiveItemDto, now: Date): string {
  if (!item.lastActivityAt) return 'Aucune activité pour le moment';
  return item.isStale
    ? `Aucune activité depuis ${elapsedLabel(item.lastActivityAt, now)}`
    : `Dernière activité ${relativeTimeLabel(item.lastActivityAt, now)}`;
}

function progressTone(item: SuperAdminLiveItemDto): ProgressBarTone {
  if (item.isStale) return 'warning';
  return item.kind === 'TOURNAMENT' ? 'primary' : 'neutral';
}

function toCard(item: SuperAdminLiveItemDto, now: Date): LiveCardView {
  return {
    item,
    title: `${KIND_LABELS[item.kind]} · ${item.name}`,
    progressLabel: item.progressLabel,
    progressRatio: item.progressRatio,
    progressTone: progressTone(item),
    activityLabel: activityLabel(item, now),
    isStale: item.isStale,
  };
}

/** Cards shown before the list is unfolded: more would push the rest of the page far down. */
const VISIBLE_CARDS = 6;

/** « En direct maintenant »: one card per running tournament or open training session. */
@Component({
  selector: 'app-super-admin-live-banner',
  imports: [Button, Icon, ProgressBar],
  templateUrl: './super-admin-live-banner.html',
  styleUrl: './super-admin-live-banner.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperAdminLiveBannerComponent {
  public readonly dashboard = input.required<SuperAdminDashboardState>();

  /** A card was clicked: the page opens the matching super-admin page. */
  public readonly itemSelected = output<SuperAdminLiveItemDto>();

  private readonly data = computed<Nullable<SuperAdminDashboardDto>>(() => this.dashboard().data);

  /** Relative times are computed when the figures arrive: a refresh brings them up to date. */
  public readonly cards = computed<LiveCardView[]>(() => {
    const now = new Date();
    return (this.data()?.live ?? []).map((item) => toCard(item, now));
  });
  public readonly liveCount = computed(() => this.cards().length);
  public readonly showAll = signal(false);
  public readonly visibleCards = computed(() =>
    this.showAll() ? this.cards() : this.cards().slice(0, VISIBLE_CARDS),
  );
  public readonly foldable = computed(() => this.liveCount() > VISIBLE_CARDS);
  public readonly toggleLabel = computed(() =>
    this.showAll() ? 'Réduire la liste' : `Voir les ${this.liveCount()} en cours`,
  );
  public readonly isFirstLoad = computed(() => this.dashboard().isLoading && !this.data());
  public readonly error = computed(() => this.dashboard().error);

  toggleAll(): void {
    this.showAll.update((value) => !value);
  }

  onSelect(card: LiveCardView): void {
    this.itemSelected.emit(card.item);
  }
}
