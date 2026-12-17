import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Button } from 'src/app/shared/button/button';
import { Icon } from 'src/app/shared/icon/icon';
import { StatusPill, StatusPillTone } from 'src/app/shared/status-pill/status-pill';
import {
  ArrangedSeason,
  SEASON_STATUS_LABELS,
  SeasonStatus,
  seasonStatus,
  seasonSubtitle,
} from 'src/app/utils/training-season.util';

const STATUS_TONES: Record<SeasonStatus, StatusPillTone> = {
  ongoing: 'ongoing',
  ended: 'neutral',
  upcoming: 'pending',
};

interface SeasonRow {
  id: string;
  name: string;
  depth: number;
  statusLabel: string;
  tone: StatusPillTone;
  subtitle: string;
  selected: boolean;
}

/** Every season of the club, a season included in another one indented under it. */
@Component({
  selector: 'app-season-list',
  imports: [Button, Icon, StatusPill],
  templateUrl: './season-list.html',
  styleUrl: './season-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeasonList {
  public readonly seasons = input.required<ArrangedSeason[]>();
  public readonly selectedId = input<string | null>(null);
  /** Paris day (`YYYY-MM-DD`). */
  public readonly today = input.required<string>();

  public readonly selected = output<string>();
  public readonly addRequested = output<void>();

  protected readonly rows = computed<SeasonRow[]>(() =>
    this.seasons().map(({ season, depth }) => {
      const status = seasonStatus(season, this.today());
      return {
        id: season.id,
        name: season.name,
        depth,
        statusLabel: SEASON_STATUS_LABELS[status],
        tone: STATUS_TONES[status],
        subtitle: seasonSubtitle(season, true),
        selected: season.id === this.selectedId(),
      };
    }),
  );
}
