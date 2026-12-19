import { rostersOfTournament, teamDisplayOfTournament } from 'src/app/utils/team-roster.util';
import { UpDownTournamentConfig } from 'src/app/models/tournament-configuration-detail.model';
import { LaunchChoice, TournamentPlan } from 'src/app/models/tournament-plan.model';
import {
  EDIT_CONFIGURATION,
  openLaunchCheckPopup,
} from 'src/app/modales/launch-check-popup/launch-check-popup';
import { openStartSummaryPopup } from 'src/app/modales/start-summary-popup/start-summary-popup';
import {
  buildLaunchPlanBody,
  isSummaryLaunch,
  launchChoiceOfConfiguration,
  launchChoiceOfOption,
} from 'src/app/utils/launch-check.util';
import { LEADERBOARD_MOBILE_QUERY } from 'src/app/utils/leaderboard-dialog.util';
import { previewLaunchPlan } from 'src/app/store/tournament-plan/tournament-plan.actions';
import {
  selectLaunchPlan,
  selectLaunchPlanLoading,
} from 'src/app/store/tournament-plan/tournament-plan.selectors';
import { normalizeCode } from 'src/app/utils/code-format.util';
import { newId } from 'src/app/utils/unique-id.util';
import { teamDisplayName } from 'src/app/utils/team-label.util';
import { buildRankingPdf, rankingPdfFileName } from 'src/app/utils/pdf/ranking-pdf.util';
import { buildMatchesPdf, matchesPdfFileName } from 'src/app/utils/pdf/matches-pdf.util';
import {
  buildRoundHistoryViews,
  toTournamentRoundHistories,
} from 'src/app/utils/rounds-history.util';
import { toTournamentAdminMatchGroups } from 'src/app/utils/match-groups.util';
import { TournamentParcours } from 'src/app/shared/tournament-parcours/tournament-parcours';
import { PdfExportService } from 'src/app/services/pdf-export.service';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { TournamentNextStep } from './components/tournament-next-step/tournament-next-step';
import { RoundsHistory } from 'src/app/shared/rounds-history/rounds-history';
import { Dialog } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Overlay } from '@angular/cdk/overlay';
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
  DestroyRef,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { ConfirmationData } from 'src/app/modales/confirmation-popup/confirmation-popup';
import { addNotification } from 'src/app/store/app-config/app-config.actions';
import { Notification } from 'src/app/store/app-config/app-config.model';
import { ScoreUpdate } from 'src/app/models/score-update.model';
import { TeamConfigEvent, TeamConfigEventType } from 'src/app/models/team-config.model';
import { AnimateOnChangeDirective } from 'src/app/shared/animate-on-change/animate-on-change.directive';
import { Leaderboard } from 'src/app/shared/leaderboard/leaderboard';
import { Button } from 'src/app/shared/button/button';
import { toTournamentLeaderboard } from 'src/app/utils/leaderboard.util';
import { adminUpdateScore } from 'src/app/store/match/match.actions';
import { selectRanking, selectRankingIsLoading } from 'src/app/store/ranking/ranking.selectors';
import { disconnectTournamentAdministrator } from 'src/app/store/tournament/tournament.actions';
import {
  connectTournamentAdministrator,
  removeTournamentAdministratorTeam,
  updateTournamentAdministratorSingleTeam,
  updateTournamentAdministratorTeam,
} from 'src/app/store/tournament/tournament.admin.actions';
import {
  completeTournament,
  cancelSession,
  nextSession,
  startTournament,
} from 'src/app/store/tournament/tournament.match.actions';
import {
  selectCancelSessionLoading,
  selectCompleteTournamentLoading,
  selectCurrentTournamentAdminInformations,
  selectCurrentTournamentIsAdminView,
  selectCurrentTournamentData,
  selectCurrentTournamentIsLoading,
  selectNextSessionLoading,
  selectStartTournamentLoading,
  selectStartTournamentTeamCountChanged,
} from 'src/app/store/tournament/tournament.selectors';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';
import { CurrentRoundCard } from 'src/app/shared/current-round-card/current-round-card';
import { MatchesSessionDto, SessionStatus } from 'src/app/models/matches-session.model';
import { Nullable } from 'src/app/models/nullable.model';
import { TournamentHeaderComponent } from './components/tournament-header/tournament-header.component';
import { TournamentTeamConfigurationCard } from './components/tournament-team-configuration-card/tournament-team-configuration-card';
import { DonationCard } from './components/donation-card/donation-card';
import { openConfirmation } from 'src/app/modales/confirmation-popup/open-confirmation';
import { podiumStepViews } from 'src/app/utils/leaderboard.util';
import { buildTournamentRoundConfirmation } from 'src/app/utils/round-confirmation.util';
import { selectLocalStorageData } from 'src/app/store/app-config/app-config.selectors';
import {
  removeLocalStorageData,
  setLocalStorageData,
} from 'src/app/store/app-config/app-config.actions';
import {
  isRoundConfirmationSkipped,
  skipRoundConfirmationKey,
} from 'src/app/store/app-config/round-confirmation';
import { environment } from 'src/environments/environment';
import {
  clearTournamentClubSuggestions,
  searchTournamentClubs,
} from 'src/app/store/tournament-club/tournament-club.actions';
import { selectTournamentClubSuggestions } from 'src/app/store/tournament-club/tournament-club.selectors';
import { selectSessions } from 'src/app/store/session/session.selectors';
import { selectAdminUpdateScoreLoading } from 'src/app/store/match/match.selectors';
import { onResyncRequested } from 'src/app/utils/resync-on-reconnect.util';
import {
  CONFIGURATION_MODE_SECTION,
  CONFIGURATION_SECTION_QUERY_PARAM,
} from '../admin-tournament-configuration-page/configuration-page.constants';

const TEAM_COUNT_CHANGED_NOTICE =
  "Le nombre d'équipes a changé depuis la dernière vérification : voici le parcours à jour.";

@Component({
  selector: 'app-admin-tournament-page',
  standalone: true,
  imports: [
    CommonModule,
    TournamentHeaderComponent,
    TournamentTeamConfigurationCard,
    CurrentRoundCard,
    DonationCard,
    TournamentNextStep,
    Leaderboard,
    Button,
    RoundsHistory,
    TournamentParcours,
    AnimateOnChangeDirective,
  ],
  templateUrl: './admin-tournament-page.component.html',
  styleUrl: './admin-tournament-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminTournamentPageComponent implements OnInit {
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly pdfExport = inject(PdfExportService);

  readonly tournamentCode = signal<string | null>(null);

  // Selects
  public readonly tournament = this.store.selectSignal(selectCurrentTournamentData);
  private readonly adminSession = this.store.selectSignal(selectCurrentTournamentAdminInformations);
  private readonly isAdminView = this.store.selectSignal(selectCurrentTournamentIsAdminView);
  public readonly sessions = this.store.selectSignal(selectSessions);
  public readonly ranking = this.store.selectSignal(selectRanking);
  public readonly clubSuggestions = this.store.selectSignal(selectTournamentClubSuggestions);

  // Loadings
  /** The tournament is being fetched, a first time or again. */
  private readonly tournamentFetching = this.store.selectSignal(selectCurrentTournamentIsLoading);
  public readonly tournamentLoading = computed(
    () => !this.tournament() && this.tournamentFetching(),
  );
  public readonly completeLoading = this.store.selectSignal(selectCompleteTournamentLoading);
  public readonly cancelLoading = this.store.selectSignal(selectCancelSessionLoading);
  public readonly startLoading = this.store.selectSignal(selectStartTournamentLoading);
  private readonly launchPlan = this.store.selectSignal(selectLaunchPlan);
  private readonly launchPlanLoading = this.store.selectSignal(selectLaunchPlanLoading);
  /** The start is busy from the launch check to the answer of the server. */
  public readonly startPending = computed(() => this.startLoading() || this.launchPlanLoading());
  public readonly nextLoading = this.store.selectSignal(selectNextSessionLoading);
  public readonly scoreUpdateLoading = this.store.selectSignal(selectAdminUpdateScoreLoading);
  public readonly rankingLoading = computed(
    () => !this.ranking() && this.store.selectSignal(selectRankingIsLoading)(),
  );
  private readonly rosters = computed(() => rostersOfTournament(this.tournament()));
  private readonly teamDisplay = computed(() => teamDisplayOfTournament(this.tournament()));
  public readonly rankingTable = computed(() =>
    toTournamentLeaderboard(
      this.ranking() ?? [],
      this.tournament()?.configuration?.scoreCalculation ?? 'victory_goal_average',
      this.rosters(),
      this.teamDisplay(),
    ),
  );

  // Compute
  public readonly adminPassword = computed(() => this.adminSession()?.password ?? null);
  /** The final ranking PDF is offered once the tournament is over and its ranking is loaded. */
  public readonly canDownloadRanking = computed(
    () =>
      this.tournament()?.status === TournamentStatus.FINISHED && (this.ranking()?.length ?? 0) > 0,
  );
  public readonly isRankingExporting = signal(false);
  /** The PDF of every match is offered once the tournament is over. */
  public readonly canDownloadMatches = computed(
    () =>
      this.tournament()?.status === TournamentStatus.FINISHED && (this.sessions()?.length ?? 0) > 0,
  );
  public readonly isMatchesExporting = signal(false);
  /** Drawn rounds stay correctable while the tournament runs and once it is over, not cancelled. */
  public readonly canEditRoundsHistory = computed(
    () => this.tournament()?.status !== TournamentStatus.CANCELLED,
  );

  public readonly pointsPerGame = computed(() =>
    Number(this.tournament()?.configuration?.pointsPerGame ?? 13),
  );
  public readonly isActive = computed(() => this.tournament()?.status === TournamentStatus.ACTIVE);
  /** A finished tournament takes no score correction any more: the history is only for reading. */
  public readonly roundsHistoryDescription = computed(() =>
    this.isFinished()
      ? 'Revoir les matchs joués des rounds tirés au sort.'
      : 'Revoir les matchs joués et corriger un score des rounds tirés au sort.',
  );
  public readonly isFinished = computed(
    () => this.tournament()?.status === TournamentStatus.FINISHED,
  );
  public readonly donationUrl = environment.about.donationUrl;
  private readonly localStorageData = this.store.selectSignal(selectLocalStorageData);
  /** A double click lands before the dialog covers the button: a single dialog opens. */
  private isConfirmingRound = false;
  private isConfirmingCancel = false;
  /** Once the tournament is over, the organiser is invited to support the app. */
  public readonly showDonation = computed(() => this.isFinished() && !!this.donationUrl);
  public readonly canGenerateNewSession = computed(
    () => this.tournament()?.tournamentStatus?.canGenerateNewSession ?? false,
  );
  public readonly currentSession = computed<Nullable<MatchesSessionDto>>(() => {
    const list = this.sessions();
    return !list?.length
      ? null
      : list.reduce((latest, s) => (s.sessionNumber > latest.sessionNumber ? s : latest));
  });
  public readonly currentRoundNumber = computed(() =>
    this.isActive() ? (this.currentSession()?.sessionNumber ?? null) : null,
  );
  public readonly currentRoundGroups = computed(() =>
    toTournamentAdminMatchGroups(
      this.currentSession()?.matches ?? [],
      this.rosters(),
      this.teamDisplay(),
    ),
  );
  /** The plan of a structured tournament as the server froze it: never recomputed here. */
  public readonly parcoursPlan = computed(() => this.tournament()?.plan ?? null);
  /** Number of the last finished round (qualifying rounds counted, like the rounds of the plan). */
  public readonly parcoursDoneRounds = computed(() =>
    (this.sessions() ?? []).reduce(
      (last, session) =>
        session.status === SessionStatus.CLOSED ? Math.max(last, session.sessionNumber) : last,
      0,
    ),
  );
  public readonly parcoursCurrentRound = computed(
    () =>
      (this.sessions() ?? []).find((session) => session.status === SessionStatus.OPEN)
        ?.sessionNumber ?? null,
  );
  /** Matches of the current round still without a score; byes are not played. */
  public readonly unscoredMatchCount = computed(
    () =>
      (this.currentSession()?.matches ?? []).filter(
        (match) => !match.isBye && match.status !== 'VALIDATED',
      ).length,
  );
  /** A round can be cancelled once there is one before it to go back to. */
  public readonly canCancelRound = computed(
    () => this.isActive() && (this.sessions()?.length ?? 0) >= 2,
  );
  /** Number of the round the guided card would start. */
  public readonly nextRoundNumber = computed(() => (this.currentSession()?.sessionNumber ?? 0) + 1);
  /** The last round is done: the guided card offers to finish the tournament. */
  public readonly canFinish = computed(
    () => this.tournament()?.tournamentStatus?.canFinishTournament ?? false,
  );
  /** The settings can only be read once the tournament has started. */
  public readonly settingsReadOnly = computed(
    () => !!this.tournament() && this.tournament()?.status !== TournamentStatus.DRAFT,
  );
  /** Top of the final ranking, shown on the card of a finished tournament. */
  public readonly winnersPodium = computed(() =>
    this.isFinished() ? podiumStepViews(this.rankingTable().rows) : [],
  );
  public readonly showCurrentRound = computed(() => this.isActive() && !!this.currentSession());
  /** Where the tournament stands while no round is listed. */
  public readonly currentRoundMessage = computed(() => {
    switch (this.tournament()?.status) {
      case TournamentStatus.DRAFT:
        return "Le tournoi n'a pas encore démarré : les rounds apparaîtront ici une fois lancé depuis la carte « Prochaine étape ».";
      case TournamentStatus.FINISHED:
        return '🎉 Le tournoi est terminé, félicitation à tout le monde. 🎉';
      case TournamentStatus.CANCELLED:
        return "Le tournoi est annulé. Contactez l'administrateur pour plus d'informations.";
      default:
        return null;
    }
  });
  public readonly roundHistories = computed(() => {
    const tournament = this.tournament();
    return toTournamentRoundHistories(
      this.sessions() ?? [],
      tournament?.configuration?.competitionMode ?? 'standard',
      this.canEditRoundsHistory(),
      tournament?.configuration?.competitionConfiguration as UpDownTournamentConfig | undefined,
      this.rosters(),
      this.teamDisplay(),
    );
  });

  // Launch check: the plan of the registered teams is asked for, then the right popup opens.
  private readonly teamCountChanged = this.store.selectSignal(
    selectStartTournamentTeamCountChanged,
  );
  private readonly launchRequested = signal(false);
  /** Team count the launch check is computed for: the start refuses (409) any other count. */
  private launchTeamCount = 0;
  private launchNotice: Nullable<string> = null;
  /** The start was sent from this page: its refusal (409) is ours to answer. */
  private startSent = false;
  /**
   * After a refusal (409): the tournament the refused check was computed from. The check runs
   * again once the tournament fetched anew replaces it, with the teams registered right now.
   */
  private readonly staleTournament = signal<Nullable<TournamentDto>>(null);

  private readonly isMobile = toSignal(
    this.breakpointObserver.observe(LEADERBOARD_MOBILE_QUERY).pipe(map((state) => state.matches)),
    { initialValue: this.breakpointObserver.isMatched(LEADERBOARD_MOBILE_QUERY) },
  );

  constructor() {
    // No more rounds to confirm once the tournament is over: its "don't ask again" is dropped.
    effect(() => {
      const tournament = this.tournament();
      const isOver =
        tournament?.status === TournamentStatus.FINISHED ||
        tournament?.status === TournamentStatus.CANCELLED;
      if (!tournament || !isOver) {
        return;
      }
      const key = skipRoundConfirmationKey('tournament', tournament.code);
      if (key in this.localStorageData()) {
        this.store.dispatch(removeLocalStorageData({ key }));
      }
    });

    // Try to connect when code / password change.
    effect(() => {
      const code = this.tournamentCode();
      const password = this.adminPassword();
      const currentTournamentCode = this.tournament()?.code;

      // Same tournament loaded from the player page (admin who also plays): that view only has the
      // player's own team code, so the admin view still has to be fetched.
      if (!code || !password || (currentTournamentCode === code && this.isAdminView())) {
        return;
      }

      this.store.dispatch(connectTournamentAdministrator({ code, password }));
    });

    // check if all required data are present or redirect to admin login page
    effect(() => {
      if (!this.tournament() && !this.tournamentLoading()) {
        this.reconnectAsAdmin();
      }
    });

    // The launch check opens once its plan is there (it is cleared when asked for again).
    effect(() => {
      const plan = this.launchPlan();
      if (plan && this.launchRequested()) {
        untracked(() => {
          this.launchRequested.set(false);
          this.openLaunchPopup(plan);
        });
      }
    });

    // The teams moved since the check: nothing in the store says how many there are now, so the
    // tournament is fetched again before the new check.
    effect(() => {
      if (this.teamCountChanged() && this.startSent) {
        untracked(() => {
          this.startSent = false;
          this.reloadBeforeLaunchCheck();
        });
      }
    });

    // The tournament fetched anew is there: check again, and say why.
    effect(() => {
      const stale = this.staleTournament();
      const tournament = this.tournament();
      if (stale && tournament && tournament !== stale && !this.tournamentFetching()) {
        untracked(() => {
          this.staleTournament.set(null);
          this.requestLaunchCheck(TEAM_COUNT_CHANGED_NOTICE);
        });
      }
    });

    // Club suggestions belong to one tournament: drop them when leaving the page (disconnect,
    // navigation) so they never show up in another tournament.
    this.destroyRef.onDestroy(() => this.store.dispatch(clearTournamentClubSuggestions()));

    onResyncRequested(() => {
      const code = this.tournament()?.code;
      const password = this.adminPassword();
      if (code && password) {
        this.store.dispatch(connectTournamentAdministrator({ code, password }));
      }
    });
  }

  ngOnInit(): void {
    this.activatedRoute.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const code = params.get('tournamentCode');
      if (code) {
        // Normalized like the stored code: otherwise "abc" never equals the loaded "ABC" and the
        // connection effect fires again on every response.
        const normalized = normalizeCode(code);
        if (normalized !== this.tournamentCode()) {
          this.store.dispatch(clearTournamentClubSuggestions());
        }
        this.tournamentCode.set(normalized);
      } else {
        this.reconnectAsAdmin();
      }
    });
  }

  // ========= Actions  =========

  public disconnect(): void {
    // Leave the page first: cleared while still on screen, the session makes the page ask for the
    // admin login again, and that navigation won over the one to the home page.
    void this.router
      .navigate(['/accueil'])
      .then(() => this.store.dispatch(disconnectTournamentAdministrator()));
  }
  private reconnectAsAdmin(): void {
    this.store.dispatch(disconnectTournamentAdministrator());
    // Opened from a link without an admin session: keep the code, only the password is missing.
    const code = this.tournamentCode();
    this.router.navigate(['/admin/tournament'], code ? { queryParams: { code } } : {});
  }

  public backHome(): void {
    void this.router.navigate(['/accueil']);
  }

  /** The configuration has a page of its own. */
  public openConfiguration(brackets = false): void {
    const code = this.tournament()?.code;
    if (!code) {
      return;
    }
    void this.router.navigate(['/admin/tournament', code, 'configuration'], {
      queryParams: brackets
        ? { [CONFIGURATION_SECTION_QUERY_PARAM]: CONFIGURATION_MODE_SECTION }
        : {},
    });
  }

  public searchClubs(search: string): void {
    const code = this.tournament()?.code;
    if (!code) {
      return;
    }
    this.store.dispatch(searchTournamentClubs({ code, search }));
  }

  public updateTournamentTeam(event: TeamConfigEvent): void {
    const code = this.tournament()?.code;
    if (!code) {
      return;
    }
    switch (event.type) {
      case TeamConfigEventType.CREATE_TEAM:
        this.store.dispatch(updateTournamentAdministratorTeam({ code, teams: [event.payload] }));
        break;
      case TeamConfigEventType.IMPORT_TEAMS:
        this.store.dispatch(
          updateTournamentAdministratorTeam({
            code,
            teams: event.payload,
            importSummary: {
              importedCount: event.payload.length,
              ignoredCount: event.ignoredRows ?? 0,
            },
          }),
        );
        break;
      case TeamConfigEventType.UPDATE_TEAM: {
        const team = this.tournament()?.teams.find((t) => t.id === event.payload.teamId);
        if (!team?.code) {
          return;
        }
        this.store.dispatch(
          updateTournamentAdministratorSingleTeam({
            tournamentCode: code,
            teamCode: team.code,
            teamId: event.payload.teamId,
            teamData: { name: event.payload.name, players: event.payload.players },
          }),
        );
        break;
      }
      case TeamConfigEventType.REMOVE_TEAM: {
        const team = this.tournament()?.teams.find((t) => t.id === event.payload.teamId);
        if (!team?.code) {
          return;
        }
        const data: ConfirmationData = {
          title: "Supprimer l'équipe",
          message: `Cette action est irréversible. L'équipe "${teamDisplayName(team)}" et ses joueurs seront définitivement supprimés.`,
          confirmLabel: 'Supprimer',
        };
        openConfirmation(this.dialog, this.overlay, data, this.isMobile()).closed.subscribe(
          (confirmed) => {
            if (confirmed) {
              this.store.dispatch(
                removeTournamentAdministratorTeam({
                  tournamentCode: code,
                  teamCode: team.code!,
                  teamId: event.payload.teamId,
                }),
              );
            }
          },
        );
        break;
      }
      default:
        break;
    }
  }

  public adminScoreUpdate(updatedScore: ScoreUpdate): void {
    this.store.dispatch(adminUpdateScore(updatedScore));
  }

  public onNotification(notification: Notification): void {
    this.store.dispatch(addNotification({ notification }));
  }

  /** Downloads the final ranking as an A4 PDF (tournament header, two columns when long). */
  public async downloadRanking(): Promise<void> {
    const tournament = this.tournament();
    const ranking = this.ranking();
    if (!tournament || !ranking?.length || this.isRankingExporting()) {
      return;
    }

    this.isRankingExporting.set(true);
    try {
      await this.pdfExport.download(
        buildRankingPdf(tournament, ranking, window.location.origin),
        rankingPdfFileName(tournament),
      );
    } catch {
      this.onNotification({
        id: newId(),
        message: "Le classement n'a pas pu être généré. Réessayez.",
        typeIcon: 'warning',
        type: 'Téléchargement',
        createdAt: Date.now(),
      });
    } finally {
      this.isRankingExporting.set(false);
    }
  }

  /** Downloads every match of the finished tournament, round after round, as an A4 PDF. */
  public async downloadMatches(): Promise<void> {
    const tournament = this.tournament();
    const sessions = this.sessions();
    if (!tournament || !sessions?.length || this.isMatchesExporting()) {
      return;
    }

    this.isMatchesExporting.set(true);
    try {
      const rounds = buildRoundHistoryViews(
        sessions,
        tournament.configuration.competitionMode,
        false,
        tournament.configuration.competitionConfiguration as UpDownTournamentConfig,
      );
      await this.pdfExport.download(
        buildMatchesPdf(tournament, rounds, window.location.origin),
        matchesPdfFileName(tournament),
      );
    } catch {
      this.onNotification({
        id: newId(),
        message: "La liste des matchs n'a pas pu être générée. Réessayez.",
        typeIcon: 'warning',
        type: 'Téléchargement',
        createdAt: Date.now(),
      });
    } finally {
      this.isMatchesExporting.set(false);
    }
  }

  public startTournament(): void {
    this.requestLaunchCheck(null);
  }

  /** Asks for the plan of the registered teams; a mode without a plan has its plain confirmation. */
  private requestLaunchCheck(notice: Nullable<string>): void {
    const tournament = this.tournament();
    if (!tournament || this.startPending()) {
      return;
    }
    const body = buildLaunchPlanBody(tournament);
    if (!body) {
      this.confirmPlainStart();
      return;
    }
    this.launchNotice = notice;
    this.launchTeamCount = body.teamCount;
    this.launchRequested.set(true);
    this.store.dispatch(previewLaunchPlan({ body }));
  }

  private reloadBeforeLaunchCheck(): void {
    const tournament = this.tournament();
    const password = this.adminPassword();
    if (!tournament || !password) {
      return;
    }
    this.staleTournament.set(tournament);
    this.store.dispatch(connectTournamentAdministrator({ code: tournament.code, password }));
  }

  /** Exactly the planned count: a summary to confirm. Otherwise: the options to choose from. */
  private openLaunchPopup(plan: TournamentPlan): void {
    const tournament = this.tournament();
    if (!tournament) {
      return;
    }
    const registeredCount = this.launchTeamCount;
    const notice = this.launchNotice;
    this.launchNotice = null;
    const mobile = this.isMobile();

    if (isSummaryLaunch(plan)) {
      openStartSummaryPopup(this.dialog, this.overlay, { plan, mobile, notice }).closed.subscribe(
        (confirmed) => {
          if (confirmed) {
            this.sendStart(launchChoiceOfConfiguration(tournament, registeredCount));
          }
        },
      );
      return;
    }

    openLaunchCheckPopup(this.dialog, {
      plan,
      registeredCount,
      targetCount: tournament.configuration.maxTeamCapacity,
      mobile,
      notice,
    }).closed.subscribe((result) => {
      if (result === EDIT_CONFIGURATION) {
        this.openConfiguration(true);
        return;
      }
      const optionId = result;
      const option = plan.options.find((candidate) => candidate.id === optionId);
      if (option) {
        this.sendStart(launchChoiceOfOption(option, registeredCount));
      }
    });
  }

  private sendStart(launchChoice: LaunchChoice): void {
    if (this.startLoading()) {
      return;
    }
    this.startSent = true;
    this.store.dispatch(startTournament({ launchChoice }));
  }

  private confirmPlainStart(): void {
    const data: ConfirmationData = {
      title: 'Démarrer le tournoi',
      message:
        'Cette action est irréversible. Les équipes seront réparties aléatoirement dans les poules et les matchs du premier round seront générés.',
      confirmLabel: 'Oui, démarrer le tournoi',
      cancelLabel: 'Non, revenir en arrière',
      stacked: true,
    };

    openConfirmation(this.dialog, this.overlay, data, this.isMobile()).closed.subscribe(
      (confirmed) => {
        if (confirmed && !this.startLoading()) {
          this.store.dispatch(startTournament({}));
        }
      },
    );
  }

  private readonly teamCard = viewChild(TournamentTeamConfigurationCard);

  /** From the next-step card: open the team creation (sheet on mobile, form on desktop). */
  public addTeam(): void {
    this.teamCard()?.startTeamCreation();
  }

  /** From the next-step card: open the Excel import wizard. */
  public importTeams(): void {
    this.teamCard()?.startTeamImport();
  }

  public nextSession(): void {
    // The button only re-renders as loading on the next change detection: a double click can
    // land in between. The store signal is already up to date after the first dispatch.
    if (this.nextLoading() || this.isConfirmingRound) {
      return;
    }
    const code = this.tournament()?.code;
    if (
      !code ||
      isRoundConfirmationSkipped(this.localStorageData(), 'tournament', code, Date.now())
    ) {
      this.store.dispatch(nextSession());
      return;
    }

    const roundNumber = (this.currentSession()?.sessionNumber ?? 0) + 1;
    const data: ConfirmationData = {
      ...buildTournamentRoundConfirmation(roundNumber, this.tournament()?.plan ?? null),
      onDontAskAgain: () =>
        this.store.dispatch(
          setLocalStorageData({
            key: skipRoundConfirmationKey('tournament', code),
            value: Date.now(),
          }),
        ),
    };

    this.isConfirmingRound = true;
    openConfirmation(this.dialog, this.overlay, data, this.isMobile()).closed.subscribe(
      (confirmed) => {
        this.isConfirmingRound = false;
        if (confirmed) {
          this.store.dispatch(nextSession());
        }
      },
    );
  }

  public cancelSession(): void {
    if (this.cancelLoading() || this.isConfirmingCancel) {
      return;
    }
    const round = this.currentSession();
    if (!round || !this.canCancelRound()) {
      return;
    }
    const beganCount = round.matches.filter(
      (match) => !match.isBye && match.status !== 'PENDING',
    ).length;
    const data: ConfirmationData = {
      title: `Annuler le round ${round.sessionNumber} ?`,
      message: 'Voici ce qui va se passer :',
      points: [
        `Le round ${round.sessionNumber} est supprimé.`,
        `Le round ${round.sessionNumber - 1} redevient le round en cours : ses scores validés sont conservés et modifiables.`,
        'Vous pourrez ensuite lancer un nouveau round.',
      ],
      notice:
        beganCount > 0
          ? `${beganCount} ${beganCount > 1 ? 'matchs ont commencé' : 'match a commencé'} : ${beganCount > 1 ? 'leurs scores seront perdus' : 'son score sera perdu'}.`
          : undefined,
      stacked: true,
      cancelLabel: 'Non, garder le round',
      confirmLabel: 'Oui, annuler le round',
      // The round and its matches are deleted, not just frozen.
      destructive: true,
    };

    this.isConfirmingCancel = true;
    openConfirmation(this.dialog, this.overlay, data, this.isMobile()).closed.subscribe(
      (confirmed) => {
        this.isConfirmingCancel = false;
        if (confirmed) {
          this.store.dispatch(cancelSession({ confirmLoseScores: beganCount > 0 }));
        }
      },
    );
  }

  public completeTournament(): void {
    const data: ConfirmationData = {
      title: 'Terminer le tournoi ?',
      message: 'Voici ce qui va se passer :',
      points: [
        'Plus aucun score ne pourra être modifié.',
        'Le classement final sera affiché à tous.',
        'Ce choix est définitif.',
      ],
      stacked: true,
      cancelLabel: 'Non, revenir en arrière',
      confirmLabel: 'Oui, terminer le tournoi',
    };

    openConfirmation(this.dialog, this.overlay, data, this.isMobile()).closed.subscribe(
      (confirmed) => {
        if (confirmed) {
          this.store.dispatch(completeTournament());
        }
      },
    );
  }
}
