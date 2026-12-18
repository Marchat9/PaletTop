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
import { Button } from 'src/app/shared/button/button';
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
  seasonPeriodOf,
  seasonSelectOptions,
} from 'src/app/utils/training-season.util';

/**
 * Club ranking of the training admin page: one season (or every session) at a time, exports, and
 * the way into the season settings and the members' statistics.
 */
@Component({
  selector: 'app-training-club-ranking-card',
  imports: [Card, Button, Icon, InputSelect, Leaderboard],
  templateUrl: './training-club-ranking-card.html',
  styleUrl: './training-club-ranking-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingClubRankingCard {
  public readonly ranking = input<Nullable<TrainingClubRankingDto>>(null);
  public readonly isLoading = input<boolean>(false);
  public readonly pdfLoading = input<boolean>(false);

  /** Id of the season picked, or `all`. */
  public readonly seasonChange = output<string>();
  public readonly exportPdf = output<void>();
  public readonly exportCsv = output<void>();
  public readonly manageSeason = output<void>();
  /** Member whose statistics to open; null from the « Statistiques » button. */
  public readonly openStats = output<string | null>();

  protected readonly legend = TRAINING_RANKING_LEGEND;

  // The legend is above the table, with the scope of the ranking.
  protected readonly table = computed(() => ({
    ...toClubLeaderboard(this.ranking()?.entries ?? []),
    legend: null,
  }));
  protected readonly hasEntries = computed(() => (this.ranking()?.entries.length ?? 0) > 0);
  protected readonly seasonOptions = computed<InputSelectOption[]>(() => [
    ...seasonSelectOptions(this.ranking()?.seasons ?? [], parisDay(new Date())),
    { value: ALL_SEASONS_ID, label: ALL_SEASONS_LABEL },
  ]);
  protected readonly periodDates = computed(() =>
    seasonPeriodOf(this.ranking()?.seasons ?? [], this.selectedSeasonId()),
  );
  protected readonly hint =
    'Les saisons automatiques vont du 1er septembre au 31 août ; une saison personnalisée peut les chevaucher.';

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
