import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Button } from 'src/app/shared/button/button';
import { Card } from 'src/app/shared/card/card';
import { Icon } from 'src/app/shared/icon/icon';
import { TrainingBadge } from 'src/app/shared/training-badge/training-badge';
import { TrainingMemberStatsDto } from 'src/app/store/training/training.models';
import { ALL_SEASONS_LABEL } from 'src/app/utils/training-season.util';

/** A figure of the season, its value above what it counts. */
interface SeasonStat {
  value: string;
  label: string;
}

/**
 * « Ma saison » on the player's session page: win rate, goal-average and current streak of the
 * season, the badges earned, and the way to the full statistics. Club members only.
 */
@Component({
  selector: 'app-player-season-card',
  imports: [Button, Card, Icon, TrainingBadge],
  templateUrl: './player-season-card.html',
  styleUrl: './player-season-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerSeasonCard {
  public readonly stats = input.required<TrainingMemberStatsDto>();

  public readonly openStats = output<void>();

  protected readonly seasonName = computed(() => this.stats().season?.name ?? ALL_SEASONS_LABEL);

  protected readonly figures = computed<SeasonStat[]>(() => {
    const { played, wins, goalAverage, currentStreak } = this.stats();
    return [
      {
        value: played > 0 ? `${Math.round((wins / played) * 100)} %` : '—',
        label: 'de victoires',
      },
      { value: goalAverage > 0 ? `+${goalAverage}` : String(goalAverage), label: 'goal-average' },
      { value: String(currentStreak), label: "victoires d'affilée" },
    ];
  });

  protected readonly earnedBadges = computed(() =>
    this.stats().badges.filter((badge) => badge.tier >= 0),
  );
}
