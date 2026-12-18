import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { combineLatest } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { AdminPageHeader } from 'src/app/shared/admin-page-header/admin-page-header';
import { BackLink } from 'src/app/shared/back-link/back-link';
import { InputSelect, InputSelectOption } from 'src/app/shared/input-select/input-select';
import { Skeleton } from 'src/app/shared/skeleton/skeleton';
import { TrainingMemberStats } from 'src/app/shared/training-member-stats/training-member-stats';
import { disconnectTrainingAdministrator } from 'src/app/store/training/training.actions';
import { connectTrainingAdministrator } from 'src/app/store/training/training.admin.actions';
import {
  selectCurrentTrainingAdminInformations,
  selectCurrentTrainingData,
  selectCurrentTrainingIsLoading,
  selectMemberStats,
  selectMemberStatsError,
  selectMemberStatsErrorStatus,
  selectMemberStatsLoading,
} from 'src/app/store/training/training.selectors';
import { loadMemberStats } from 'src/app/store/training/training.stats.actions';
import { normalizeCode } from 'src/app/utils/code-format.util';
import { parisDay } from 'src/app/utils/paris-date.util';
import {
  ALL_SEASONS_ID,
  ALL_SEASONS_LABEL,
  seasonPeriodOf,
  seasonSelectOptions,
} from 'src/app/utils/training-season.util';

/** Statistics of one member of the club, for the admin: member and period to pick. */
@Component({
  selector: 'app-admin-training-stats-page',
  imports: [AdminPageHeader, BackLink, InputSelect, Skeleton, TrainingMemberStats],
  templateUrl: './admin-training-stats-page.html',
  styleUrl: './admin-training-stats-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminTrainingStatsPage implements OnInit {
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly store = inject(Store);

  public readonly trainingCode = signal<string | null>(null);
  public readonly memberId = signal<string | null>(null);
  /** Period asked for (`?seasonId=` of the URL); undefined lets the server pick the current season. */
  private readonly seasonId = signal<string | undefined>(undefined);

  // Plain non-reactive field: a guard living in a signal would re-run the effect.
  private statsRequestedFor: string | null = null;

  // Selects
  public readonly training = this.store.selectSignal(selectCurrentTrainingData);
  private readonly adminSession = this.store.selectSignal(selectCurrentTrainingAdminInformations);
  private readonly trainingIsLoading = this.store.selectSignal(selectCurrentTrainingIsLoading);
  public readonly stats = this.store.selectSignal(selectMemberStats);
  public readonly statsLoading = this.store.selectSignal(selectMemberStatsLoading);
  private readonly statsError = this.store.selectSignal(selectMemberStatsError);
  private readonly statsErrorStatus = this.store.selectSignal(selectMemberStatsErrorStatus);
  /** The server refuses the period itself (400 « Saison introuvable »), not a passing failure. */
  private readonly seasonRefused = computed(() => this.statsErrorStatus() === 400);

  // Compute
  private readonly trainingLoading = computed(() => !this.training() && this.trainingIsLoading());
  private readonly adminPassword = computed(() => this.adminSession()?.password ?? null);
  /** The group of the URL is the one loaded: its admin code is the one the stats call reads. */
  private readonly connected = computed(
    () => !!this.trainingCode() && this.training()?.code === this.trainingCode(),
  );
  public readonly memberName = computed(
    () =>
      this.training()?.members.find((member) => member.id === this.memberId())?.name ??
      this.stats()?.name ??
      null,
  );
  public readonly memberOptions = computed<InputSelectOption[]>(() =>
    (this.training()?.members ?? []).map((member) => ({ value: member.id, label: member.name })),
  );
  public readonly periodOptions = computed<InputSelectOption[]>(() => [
    ...seasonSelectOptions(this.stats()?.seasons ?? [], parisDay(new Date())),
    { value: ALL_SEASONS_ID, label: ALL_SEASONS_LABEL },
  ]);
  public readonly periodDates = computed(() =>
    seasonPeriodOf(this.stats()?.seasons ?? [], this.selectedPeriod()),
  );
  public readonly selectedPeriod = computed(() => {
    const stats = this.stats();
    if (!stats) {
      return this.seasonId() ?? '';
    }
    return stats.season?.id ?? ALL_SEASONS_ID;
  });

  constructor() {
    // Connects as soon as the code from the URL and the stored password are both known: on a
    // direct load of the page, the group (its members) is not in memory yet.
    effect(() => {
      const code = this.trainingCode();
      const password = this.adminPassword();
      if (!code || !password || this.training()?.code === code) {
        return;
      }
      this.store.dispatch(connectTrainingAdministrator({ code, password }));
    });

    // With no data and no loading in flight, the admin session is lost.
    effect(() => {
      if (!this.training() && !this.trainingLoading()) {
        this.reconnectAsAdmin();
      }
    });

    // Once connected, loads the member's statistics, again each time the member or the period
    // changes.
    effect(() => {
      const memberId = this.memberId();
      const seasonId = this.seasonId();
      const request = `${memberId}|${seasonId ?? ''}`;
      if (!this.connected() || !memberId || this.statsRequestedFor === request) {
        return;
      }
      this.statsRequestedFor = request;
      this.store.dispatch(loadMemberStats(seasonId ? { memberId, seasonId } : { memberId }));
    });

    // A period of the URL the server does not know (a season since removed, a typo): dropped from
    // the URL, the default period loads instead. A network or server failure keeps it: only the
    // error shows, a reload can still find that period.
    effect(() => {
      // Every signal read up front: a short-circuit would leave the error untracked.
      const seasonId = this.seasonId();
      const memberId = this.memberId();
      const error = this.statsError();
      const loading = this.statsLoading();
      const refused = this.seasonRefused();
      // Only the answer to this period's own request: not an error left from an earlier one.
      const requested = this.statsRequestedFor === `${memberId}|${seasonId}`;
      if (seasonId && requested && error && refused && !loading) {
        untracked(() =>
          this.router.navigate([this.statsPath(this.memberId())], { replaceUrl: true }),
        );
      }
    });
  }

  ngOnInit(): void {
    combineLatest([this.activatedRoute.paramMap, this.activatedRoute.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, query]) => {
        const code = params.get('trainingCode');
        if (!code) {
          this.reconnectAsAdmin();
          return;
        }
        // Normalized like the stored code: otherwise "abc" never equals the loaded "ABC".
        this.trainingCode.set(normalizeCode(code));
        this.memberId.set(params.get('memberId'));
        this.seasonId.set(query.get('seasonId') || undefined);
      });
  }

  // ========= Actions =========

  public backToTraining(): void {
    this.router.navigate([`/admin/training/${this.trainingCode()}`]);
  }

  /** The period picked stays the same for the next member. */
  public changeMember(memberId: string): void {
    if (!memberId || memberId === this.memberId()) {
      return;
    }
    const seasonId = this.selectedPeriod();
    if (seasonId) {
      this.router.navigate([this.statsPath(memberId)], { queryParams: { seasonId } });
    } else {
      this.router.navigate([this.statsPath(memberId)]);
    }
  }

  /** The period lives in the URL: a reload or a way back keeps it. */
  public changePeriod(seasonId: string): void {
    if (!seasonId) {
      return;
    }
    this.router.navigate([this.statsPath(this.memberId())], {
      queryParams: { seasonId },
      replaceUrl: true,
    });
  }

  private statsPath(memberId: string | null): string {
    return `/admin/training/${this.trainingCode()}/stats/${memberId}`;
  }

  private reconnectAsAdmin(): void {
    this.store.dispatch(disconnectTrainingAdministrator());
    this.router.navigate(['/admin/training']);
  }
}
