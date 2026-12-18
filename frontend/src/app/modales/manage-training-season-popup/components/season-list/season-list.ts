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

/** True when no later season is at the same level before the group (its parent) ends. */
function isLastOfGroup(all: ArrangedSeason[], index: number): boolean {
  const depth = all[index].depth;
  for (let next = index + 1; next < all.length && all[next].depth >= depth; next++) {
    if (all[next].depth === depth) {
      return false;
    }
  }
  return true;
}

interface SeasonRow {
  id: string;
  name: string;
  depth: number;
  /** Last season of its group: the guide line stops at it instead of going on. */
  last: boolean;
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
    this.seasons().map(({ season, depth }, index, all) => {
      const status = seasonStatus(season, this.today());
      return {
        id: season.id,
        name: season.name,
        depth,
        last: isLastOfGroup(all, index),
        statusLabel: SEASON_STATUS_LABELS[status],
        tone: STATUS_TONES[status],
        subtitle: seasonSubtitle(season, true),
        selected: season.id === this.selectedId(),
      };
    }),
  );
}
