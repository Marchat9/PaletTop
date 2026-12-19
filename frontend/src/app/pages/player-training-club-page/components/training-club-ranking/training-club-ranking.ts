import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import { Card } from 'src/app/shared/card/card';
import { Icon } from 'src/app/shared/icon/icon';
import { InputSelect, InputSelectOption } from 'src/app/shared/input-select/input-select';
import { Leaderboard } from 'src/app/shared/leaderboard/leaderboard';
import { TrainingClubRankingDto } from 'src/app/store/training/training.models';
import { toClubLeaderboard, TRAINING_RANKING_LEGEND } from 'src/app/utils/leaderboard.util';
import { parisDay } from 'src/app/utils/paris-date.util';
import {
  ALL_SEASONS_ID,
  ALL_SEASONS_LABEL,
  seasonSelectOptions,
} from 'src/app/utils/training-season.util';

/** The club ranking of one season (or of every session) for a player: read only. */
@Component({
  selector: 'app-training-club-ranking',
  imports: [Card, Icon, InputSelect, Leaderboard],
  templateUrl: './training-club-ranking.html',
  styleUrl: './training-club-ranking.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingClubRanking {
  public readonly ranking = input<Nullable<TrainingClubRankingDto>>(null);
  public readonly isLoading = input<boolean>(false);
  /** The player, whose row is highlighted. */
  public readonly memberId = input.required<string>();

  /** Id of the season picked, or `all`. */
  public readonly seasonChange = output<string>();

  protected readonly legend = TRAINING_RANKING_LEGEND;

  // The legend is above the table, with the scope of the ranking.
  protected readonly table = computed(() => ({
    ...toClubLeaderboard(this.ranking()?.entries ?? []),
    legend: null,
  }));
  protected readonly seasonOptions = computed<InputSelectOption[]>(() => [
    ...seasonSelectOptions(this.ranking()?.seasons ?? [], parisDay(new Date())),
    { value: ALL_SEASONS_ID, label: ALL_SEASONS_LABEL },
  ]);

  /**
   * Season shown in the select. Follows the pick, then the ranking loaded: when the new season
   * fails to load, the previous ranking stays and the select must go back to it.
   */
  protected readonly selectedSeasonId = signal('');

  constructor() {
    effect(() => {
      const seasonId = this.ranking()?.seasonId ?? '';
      if (!this.isLoading()) {
        this.selectedSeasonId.set(seasonId);
      }
    });
  }

  protected onSeasonChange(seasonId: string): void {
    this.selectedSeasonId.set(seasonId);
    this.seasonChange.emit(seasonId);
  }
}
