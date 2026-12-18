import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { BackLink } from 'src/app/shared/back-link/back-link';
import { Icon } from 'src/app/shared/icon/icon';
import { InputSelect, InputSelectOption } from 'src/app/shared/input-select/input-select';
import { PlayerHeader } from 'src/app/shared/player-header/player-header';
import { Skeleton } from 'src/app/shared/skeleton/skeleton';
import { TrainingMemberStats } from 'src/app/shared/training-member-stats/training-member-stats';
import {
  selectMemberStats,
  selectMemberStatsLoading,
  selectOwnStatsSeasonId,
} from 'src/app/store/training/training.selectors';
import { loadClubMemberStats } from 'src/app/store/training/training.stats.actions';
import { parisDay } from 'src/app/utils/paris-date.util';
import {
  ALL_SEASONS_ID,
  ALL_SEASONS_LABEL,
  seasonPeriodOf,
  seasonSelectOptions,
} from 'src/app/utils/training-season.util';

/** The player's own statistics, reached from their club page with the club and member codes. */
@Component({
  selector: 'app-player-training-stats-page',
  imports: [BackLink, Icon, InputSelect, PlayerHeader, Skeleton, TrainingMemberStats],
  templateUrl: './player-training-stats-page.html',
  styleUrl: './player-training-stats-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerTrainingStatsPage implements OnInit {
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly store = inject(Store);

  private readonly clubCode = signal<string | null>(null);
  private readonly memberCode = signal<string | null>(null);

  // Selects
  public readonly stats = this.store.selectSignal(selectMemberStats);
  public readonly statsLoading = this.store.selectSignal(selectMemberStatsLoading);
  private readonly pickedSeasonId = this.store.selectSignal(selectOwnStatsSeasonId);

  // Compute
  /** Nothing loading and nothing to show (a guest has no statistics): only the message is left. */
  public readonly unavailable = computed(() => !this.stats() && !this.statsLoading());
  public readonly periodOptions = computed<InputSelectOption[]>(() => [
    ...seasonSelectOptions(this.stats()?.seasons ?? [], parisDay(new Date())),
    { value: ALL_SEASONS_ID, label: ALL_SEASONS_LABEL },
  ]);
  /** The season picked last while it loads (the stats in memory are still the previous one's). */
  public readonly selectedPeriod = computed(() => {
    const picked = this.pickedSeasonId();
    if (picked && this.statsLoading()) {
      return picked;
    }
    const stats = this.stats();
    return stats ? (stats.season?.id ?? ALL_SEASONS_ID) : '';
  });
  public readonly periodDates = computed(() =>
    seasonPeriodOf(this.stats()?.seasons ?? [], this.selectedPeriod()),
  );
  public readonly eyebrow = computed(() => {
    const stats = this.stats();
    const selected = this.selectedPeriod();
    const label = this.statsLoading()
      ? this.periodOptions().find((option) => option.value === selected)?.label
      : stats && (stats.season?.name ?? ALL_SEASONS_LABEL);
    return label ? `Mes statistiques · ${label}` : 'Mes statistiques';
  });

  ngOnInit(): void {
    this.activatedRoute.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const clubCode = params.get('clubCode');
      const memberCode = params.get('memberCode');
      // Same codes as the club page: without them, there is nothing to show.
      if (!clubCode || !memberCode) {
        this.router.navigate(['/player/training']);
        return;
      }
      this.clubCode.set(clubCode);
      this.memberCode.set(memberCode);
      this.store.dispatch(loadClubMemberStats({ clubCode, memberCode }));
    });
  }

  // ========= Actions =========

  public backToClub(): void {
    this.router.navigate(['/player/training', this.clubCode(), this.memberCode()]);
  }

  public changePeriod(seasonId: string): void {
    const clubCode = this.clubCode();
    const memberCode = this.memberCode();
    if (!seasonId || !clubCode || !memberCode) {
      return;
    }
    this.store.dispatch(loadClubMemberStats({ clubCode, memberCode, seasonId }));
  }
}
