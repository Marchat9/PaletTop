import { Dialog } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnDestroy,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Actions, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { combineLatest, distinctUntilChanged, filter, first, map, skip } from 'rxjs';
import { ConfirmationPopupComponent } from 'src/app/modales/confirmation-popup/confirmation-popup';
import { SuperAdminPasswordResetPopupComponent } from 'src/app/modales/super-admin-password-reset-popup/super-admin-password-reset-popup';
import { SuperAdminTournamentDeletePopupComponent } from 'src/app/modales/super-admin-tournament-delete-popup/super-admin-tournament-delete-popup';
import { SuperAdminTournamentStatusPopupComponent } from 'src/app/modales/super-admin-tournament-status-popup/super-admin-tournament-status-popup';
import {
  CompetitionMode,
  ScoreCalculation,
} from 'src/app/models/tournament-configuration-detail.model';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import {
  SuperAdminTournamentConfigurationDto,
  SuperAdminTournamentOverviewDto,
  SuperAdminTournamentRankingDto,
} from 'src/app/services/super-admin-tournament.service';
import { BackLink } from 'src/app/shared/back-link/back-link';
import { Button } from 'src/app/shared/button/button';
import { DetailTab, DetailTabsComponent } from 'src/app/shared/detail-tabs/detail-tabs';
import { PageState } from 'src/app/shared/page-state/page-state';
import { StatusPill } from 'src/app/shared/status-pill/status-pill';
import {
  clearSuperAdminTournamentDetail,
  loadSuperAdminTournamentTab,
  SuperAdminTournamentTab,
} from 'src/app/store/superadmin-tournament-detail/superadmin-tournament-detail.actions';
import {
  selectSuperAdminTournamentConfiguration,
  selectSuperAdminTournamentOverview,
  selectSuperAdminTournamentRanking,
  selectSuperAdminTournamentRounds,
  selectSuperAdminTournamentTeams,
} from 'src/app/store/superadmin-tournament-detail/superadmin-tournament-detail.selectors';
import {
  deleteSuperAdminTournaments,
  deleteSuperAdminTournamentsFailure,
  deleteSuperAdminTournamentsSuccess,
} from 'src/app/store/superadmin-tournaments/superadmin-tournaments.actions';
import { clearSuperAdminSession } from 'src/app/store/superadmin/superadmin.actions';
import { competitionModeLabel } from 'src/app/utils/competition-mode.util';
import { isNavigatingWithinSuperAdmin } from 'src/app/utils/super-admin-session.util';
import { TournamentConfigurationTabComponent } from './components/tournament-configuration-tab/tournament-configuration-tab';
import { TournamentMatchesTabComponent } from './components/tournament-matches-tab/tournament-matches-tab';
import { TournamentOverviewTabComponent } from './components/tournament-overview-tab/tournament-overview-tab';
import { TournamentRankingTabComponent } from './components/tournament-ranking-tab/tournament-ranking-tab';
import { TournamentTeamsTabComponent } from './components/tournament-teams-tab/tournament-teams-tab';
import { TOURNAMENT_STATUS_PRESENTATION } from './super-admin-tournament.labels';

const DIALOG_OPTIONS = {
  panelClass: 'dialog-panel',
  backdropClass: 'dialog-backdrop-light',
} as const;

const TAB_QUERY_PARAM = 'tab';
const DEFAULT_TAB: SuperAdminTournamentTab = 'overview';
const TAB_IDS: SuperAdminTournamentTab[] = [
  'overview',
  'teams',
  'rounds',
  'ranking',
  'configuration',
];

/** Inputs of the "Ranking" tab: the ranking and, from the header, how it is computed. */
interface RankingTabInputs {
  ranking: SuperAdminTournamentRankingDto;
  scoreCalculation: ScoreCalculation;
  competitionMode: CompetitionMode;
}

/** Inputs of the "Configuration" tab: the configuration and the header's general facts. */
interface ConfigurationTabInputs {
  configuration: SuperAdminTournamentConfigurationDto;
  tournament: SuperAdminTournamentOverviewDto;
}

function toTab(value: string | null): SuperAdminTournamentTab {
  return TAB_IDS.find((tab) => tab === value) ?? DEFAULT_TAB;
}

/** Super-admin page of one tournament, its tabs loaded on first opening. */
@Component({
  selector: 'app-super-admin-tournament-page',
  imports: [
    BackLink,
    Button,
    DatePipe,
    DetailTabsComponent,
    PageState,
    StatusPill,
    TournamentConfigurationTabComponent,
    TournamentMatchesTabComponent,
    TournamentOverviewTabComponent,
    TournamentRankingTabComponent,
    TournamentTeamsTabComponent,
  ],
  templateUrl: './super-admin-tournament-page.html',
  styleUrl: './super-admin-tournament-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperAdminTournamentPageComponent implements OnDestroy {
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(Dialog);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly id$ = this.route.paramMap.pipe(
    map((params) => params.get('id') ?? ''),
    distinctUntilChanged(),
  );
  private readonly tab$ = this.route.queryParamMap.pipe(
    map((params) => params.get(TAB_QUERY_PARAM)),
    distinctUntilChanged(),
  );

  private readonly id = toSignal(this.id$, { initialValue: '' });
  private readonly queryTab = toSignal(this.tab$, { initialValue: null });
  public readonly activeTab = computed(() => toTab(this.queryTab()));

  public readonly overview = this.store.selectSignal(selectSuperAdminTournamentOverview);
  public readonly teams = this.store.selectSignal(selectSuperAdminTournamentTeams);
  public readonly rounds = this.store.selectSignal(selectSuperAdminTournamentRounds);
  public readonly ranking = this.store.selectSignal(selectSuperAdminTournamentRanking);
  public readonly configuration = this.store.selectSignal(selectSuperAdminTournamentConfiguration);
  private readonly tournament = computed(() => this.overview().data);

  /** The ranking tab also needs the header's configuration (always loaded with the page). */
  public readonly rankingTab = computed<RankingTabInputs | null>(() => {
    const ranking = this.ranking().data;
    const tournament = this.tournament();
    if (!ranking || !tournament) return null;
    return {
      ranking,
      scoreCalculation: tournament.configuration.scoreCalculation,
      competitionMode: tournament.configuration.competitionMode,
    };
  });

  public readonly configurationTab = computed<ConfigurationTabInputs | null>(() => {
    const configuration = this.configuration().data;
    const tournament = this.tournament();
    return configuration && tournament ? { configuration, tournament } : null;
  });

  public readonly tabs = computed<DetailTab[]>(() => {
    const tournament = this.tournament();
    const teamsLabel = tournament ? `Équipes (${tournament.teams.length})` : 'Équipes';
    const matchesLabel = tournament ? `Matchs (${tournament.progress.totalMatches})` : 'Matchs';
    return [
      { id: 'overview', label: "Vue d'ensemble" },
      { id: 'teams', label: teamsLabel },
      { id: 'rounds', label: matchesLabel },
      { id: 'ranking', label: 'Classement' },
      { id: 'configuration', label: 'Configuration' },
    ];
  });

  public readonly status = computed(() => {
    const status = this.tournament()?.status;
    return status ? TOURNAMENT_STATUS_PRESENTATION[status] : null;
  });
  public readonly modeLabel = computed(() => {
    const mode = this.tournament()?.configuration.competitionMode;
    return mode ? competitionModeLabel(mode) : '';
  });
  public readonly teamsCount = computed(() => this.tournament()?.teams.length ?? 0);

  constructor() {
    // A new tournament in the same page: the previous one's tabs must not show meanwhile.
    this.id$
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.store.dispatch(clearSuperAdminTournamentDetail()));

    combineLatest([this.id$, this.tab$.pipe(map(toTab))])
      .pipe(takeUntilDestroyed())
      .subscribe(([id, tab]) => {
        // The header always shows the overview, whatever tab is open.
        if (tab !== 'overview') {
          this.store.dispatch(loadSuperAdminTournamentTab({ id, tab: 'overview', force: false }));
        }
        this.store.dispatch(loadSuperAdminTournamentTab({ id, tab, force: false }));
      });
  }

  ngOnDestroy(): void {
    this.store.dispatch(clearSuperAdminTournamentDetail());
    // Back to the list keeps the password: only leaving the super-admin area wipes it.
    if (!isNavigatingWithinSuperAdmin(this.router)) {
      this.store.dispatch(clearSuperAdminSession());
    }
  }

  refresh(): void {
    const tab = this.activeTab();
    // The header (status, team count) comes from the overview: refresh it too.
    if (tab !== 'overview') {
      this.reload('overview');
    }
    this.reload(tab);
  }

  onTabChange(tab: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [TAB_QUERY_PARAM]: tab },
      queryParamsHandling: 'merge',
    });
  }

  backToSuperAdmin(): void {
    void this.router.navigate(['/super-admin']);
  }

  openSpectator(): void {
    const code = this.tournament()?.code;
    if (!code) return;
    const url = this.router.serializeUrl(this.router.createUrlTree(['/spectateur', code]));
    window.open(url, '_blank', 'noopener');
  }

  onStatusChangeRequested(): void {
    this.dialog
      .open<boolean>(SuperAdminTournamentStatusPopupComponent, {
        data: { ids: [this.id()] },
        ...DIALOG_OPTIONS,
      })
      .closed.pipe(first())
      .subscribe((changed) => {
        if (changed) {
          this.reload('overview');
        }
      });
  }

  onPasswordResetRequested(): void {
    const tournament = this.tournament();
    if (!tournament) return;
    this.dialog.open(SuperAdminPasswordResetPopupComponent, {
      data: { kind: 'tournament', id: tournament.id, code: tournament.code, name: tournament.name },
      ...DIALOG_OPTIONS,
    });
  }

  onDeleteRequested(): void {
    const tournament = this.tournament();
    if (!tournament) return;

    // An active tournament asks for its name to be typed: the popup deletes it itself.
    if (tournament.status === TournamentStatus.ACTIVE) {
      this.dialog
        .open<boolean>(SuperAdminTournamentDeletePopupComponent, {
          data: { id: tournament.id, code: tournament.code, name: tournament.name },
          ...DIALOG_OPTIONS,
        })
        .closed.pipe(first())
        .subscribe((deleted) => {
          if (deleted) {
            this.backToSuperAdmin();
          }
        });
      return;
    }

    this.dialog
      .open<boolean>(ConfirmationPopupComponent, {
        data: {
          title: 'Supprimer le tournoi',
          message: `Supprimer "${tournament.name}" (${tournament.code}) ? Cette action est irréversible.`,
          confirmLabel: 'Supprimer',
        },
        ...DIALOG_OPTIONS,
      })
      .closed.pipe(first())
      .subscribe((confirmed) => {
        if (confirmed) {
          this.deleteThenLeave(tournament.id);
        }
      });
  }

  /**
   * Goes back to the list once the deletion succeeded; on failure, stays on the page (the
   * failure is notified by the effects). Only this tournament's deletion outcome counts.
   */
  private deleteThenLeave(id: string): void {
    this.actions$
      .pipe(
        ofType(deleteSuperAdminTournamentsSuccess, deleteSuperAdminTournamentsFailure),
        filter((action) => action.ids.includes(id)),
        first(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((action) => {
        if (action.type === deleteSuperAdminTournamentsSuccess.type) {
          this.backToSuperAdmin();
        }
      });
    this.store.dispatch(deleteSuperAdminTournaments({ ids: [id] }));
  }

  private reload(tab: SuperAdminTournamentTab): void {
    this.store.dispatch(loadSuperAdminTournamentTab({ id: this.id(), tab, force: true }));
  }
}
