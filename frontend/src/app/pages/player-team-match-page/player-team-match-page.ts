import { selectTeamDisplay, selectTeamRosters } from 'src/app/store/roster/roster.selectors';
import { normalizeCode } from 'src/app/utils/code-format.util';
import { selectMatchAwaitingResync } from 'src/app/store/match/match.selectors';
import { Dialog } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Overlay } from '@angular/cdk/overlay';
import {
  LEADERBOARD_MOBILE_QUERY,
  leaderboardDialogPlacement,
} from 'src/app/utils/leaderboard-dialog.util';
import { Button } from 'src/app/shared/button/button';
import { JoinTournamentPopupComponent } from 'src/app/modales/join-tournament-popup/join-tournament-popup';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import {
  LeaderboardPopup,
  LeaderboardPopupData,
} from 'src/app/modales/leaderboard-popup/leaderboard-popup';
import { SessionStatus } from 'src/app/models/matches-session.model';
import { Nullable } from 'src/app/models/nullable.model';
import { PlayerMatchDto } from 'src/app/models/player-match.model';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import {
  historyToResults,
  matchTitleOf,
  toPlayerMatchView,
} from 'src/app/pages/player-team-match-page/player-team-match-page.utils';
import {
  PlayerByeTexts,
  PlayerStatTile,
  PlayerValidatedTexts,
  PlayerValidationTexts,
} from 'src/app/models/player-match-view.model';
import { PlayerMatchCard } from 'src/app/shared/player-match-card/player-match-card';
import { PlayerMatchHistory } from 'src/app/shared/player-match-history/player-match-history';
import { Icon } from 'src/app/shared/icon/icon';
import { addNotification } from 'src/app/store/app-config/app-config.actions';
import { selectMatchHistory } from 'src/app/store/match-history/match-history.selectors';
import { startMatch, updateScore, validateMatch } from 'src/app/store/match/match.actions';
import {
  selectCurrentMatch,
  selectStartMatchError,
  selectStartMatchLoading,
  selectUpdateScoreError,
  selectValidateMatchError,
  selectValidateMatchLoading,
} from 'src/app/store/match/match.selectors';
import { selectRanking } from 'src/app/store/ranking/ranking.selectors';
import { loadSessions } from 'src/app/store/session/session.actions';
import { selectSessions } from 'src/app/store/session/session.selectors';
import {
  selectTeamData,
  selectTeamError,
  selectTeamIsLoading,
} from 'src/app/store/team/team.selectors';
import { loadTournamentInformation } from 'src/app/store/tournament/tournament.actions';
import {
  selectCurrentTournament,
  selectCurrentTournamentData,
} from 'src/app/store/tournament/tournament.selectors';
import { onResyncRequested, onSessionCancelled } from 'src/app/utils/resync-on-reconnect.util';
import { PageState } from 'src/app/shared/page-state/page-state';
import { InlineNotice } from 'src/app/shared/inline-notice/inline-notice';
import { PlayerParcours } from 'src/app/shared/player-parcours/player-parcours';
import { computePlayerParcours } from 'src/app/utils/player-parcours.util';
import { PlayerFinalRank } from 'src/app/shared/player-final-rank/player-final-rank';
import { PlayerHeader } from 'src/app/shared/player-header/player-header';
import {
  PlayerHeaderInfo,
  PlayerHeaderStatus,
} from 'src/app/shared/player-header/player-header.model';
import { PlayerTeammates } from 'src/app/shared/player-teammates/player-teammates';
import { newId } from 'src/app/utils/unique-id.util';

export type TeamMatchStatus = 'NOT_STARTED' | 'CANCELLED' | 'ELIMINATED_QUALIFYING' | 'FINISH';

/**
 * What a validated bye gave: a win with a neutral goal average, the legacy points of an old bye,
 * or nothing (up-down ranking round).
 */
function byeAwardLabel(match: Nullable<PlayerMatchDto> | undefined): Nullable<string> {
  if (!match) return null;
  if (match.byeWin) return 'Victoire accordée';
  return match.scoreA > 0 ? `Victoire accordée · +${match.scoreA} pts` : null;
}

@Component({
  selector: 'app-player-team-match-page',
  standalone: true,
  imports: [
    PageState,
    InlineNotice,
    PlayerFinalRank,
    PlayerHeader,
    PlayerParcours,
    PlayerTeammates,
    PlayerMatchHistory,
    PlayerMatchCard,
    Icon,
    Button,
  ],
  templateUrl: './player-team-match-page.html',
  styleUrl: './player-team-match-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerTeamMatchPageComponent {
  private readonly store = inject(Store);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly breakpointObserver = inject(BreakpointObserver);

  private readonly teamCode = this.route.snapshot.paramMap.get('teamCode');
  // Normalized like the codes stored by the server: typed in lowercase, some calls found nothing
  // and the page announced the end of the tournament.
  private readonly tournamentPathCode = normalizeOptionalCode(
    this.route.snapshot.paramMap.get('tournamentCode'),
  );

  private readonly tournamentState = this.store.selectSignal(selectCurrentTournament);
  private readonly tournamentData = this.store.selectSignal(selectCurrentTournamentData);
  private readonly ranking = this.store.selectSignal(selectRanking);
  private readonly matchHistory = this.store.selectSignal(selectMatchHistory);
  public readonly team = this.store.selectSignal(selectTeamData);
  private readonly match = this.store.selectSignal(selectCurrentMatch);
  private readonly sessions = this.store.selectSignal(selectSessions);
  private readonly rosters = this.store.selectSignal(selectTeamRosters);
  private readonly teamDisplay = this.store.selectSignal(selectTeamDisplay);

  // Loading
  public readonly teamIsLoading = this.store.selectSignal(selectTeamIsLoading);
  public readonly startMatchLoading = this.store.selectSignal(selectStartMatchLoading);
  public readonly validateMatchLoading = this.store.selectSignal(selectValidateMatchLoading);

  // Error
  public readonly startMatchError = this.store.selectSignal(selectStartMatchError);
  public readonly validateMatchError = this.store.selectSignal(selectValidateMatchError);
  public readonly updateScoreError = this.store.selectSignal(selectUpdateScoreError);
  public readonly teamError = this.store.selectSignal(selectTeamError);
  public readonly error = computed(() => this.tournamentState().error ?? this.teamError());

  // Data
  public readonly currentSession = computed(() =>
    this.sessions()?.find((session) => session.status === SessionStatus.OPEN),
  );
  public readonly currentMatch: Signal<Nullable<PlayerMatchDto>> = computed(() =>
    this.currentSession()?.matches.some((match) => match.id === this.match()?.id)
      ? this.match()
      : null,
  );
  public readonly teamMatchStatus: Signal<Nullable<TeamMatchStatus>> = computed(() => {
    const teamId = this.team()?.id;

    const isDraft = this.tournamentData()?.status === TournamentStatus.DRAFT;
    const isCancelled = this.tournamentData()?.status === TournamentStatus.CANCELLED;
    const isStopped = !!this.team()?.eliminatedAfterQualifying;
    const isFinishedForTeam = !this.currentSession()?.matches.some(
      (match) => match.teamA.id === teamId || match.teamB?.id === teamId,
    );
    switch (true) {
      case isDraft:
        return 'NOT_STARTED';
      case isCancelled:
        return 'CANCELLED';
      case isStopped:
        return 'ELIMINATED_QUALIFYING';
      case isFinishedForTeam:
        return 'FINISH';
      default:
        return null;
    }
  });
  /** Bracket of the match shown on the card, named by the server. */
  private readonly currentBracketLabel = computed(
    () =>
      this.currentSession()?.matches.find((match) => match.id === this.currentMatch()?.id)?.group
        ?.label ?? null,
  );
  public readonly parcoursSteps = computed(() => {
    const team = this.team();
    const hasQualifiers = this.tournamentData()?.configuration.competitionMode === 'standard';
    return team ? computePlayerParcours(this.sessions() ?? [], team.id, hasQualifiers) : [];
  });
  public readonly recentResults = computed(() => historyToResults(this.matchHistory()));

  /** Projection towards the shared card: it knows neither team nor tournament. */
  /**
   * The title announces what the card shows. A finished tournament shows no match but a closing
   * block that stands on its own: the title disappears rather than announcing a match that is not
   * there.
   */
  public readonly matchTitle = computed(() => {
    if (this.matchView()?.isBye) {
      return {
        title: 'Au repos ce round',
        bracket: null,
      };
    }
    if (!this.matchView()) {
      return null;
    }
    const title = matchTitleOf(this.matchView()!.status);
    const bracket = this.currentBracketLabel();
    return {
      title,
      bracket,
    };
  });

  public readonly awaitingResync = this.store.selectSignal(selectMatchAwaitingResync);

  public readonly matchView = computed(() => {
    const match = this.currentMatch();
    const teamId = this.team()?.id;
    return match && teamId
      ? toPlayerMatchView(match, teamId, this.rosters(), this.teamDisplay())
      : null;
  });

  public readonly byeTexts = computed<PlayerByeTexts>(() => ({
    title: 'Exempté',
    message: 'Votre équipe est exemptée pour ce round.',
    awardLabel: byeAwardLabel(this.currentMatch()),
    pendingLabel: 'En attente de confirmation',
  }));

  public readonly validatedTexts: PlayerValidatedTexts = {
    title: 'En attente des autres matchs',
    message: "L'organisateur prépare la suite. Vous n'avez rien à faire.",
  };

  public readonly validationTexts: PlayerValidationTexts = {
    hint: 'Pour valider le score, demandez le code équipe de votre adversaire.',
    placeholder: 'Code équipe adverse',
  };

  public readonly rankLabel = computed(() => {
    const value = Number(this.rank());
    if (!Number.isInteger(value) || value <= 0) {
      return null;
    }
    return `${value}${value === 1 ? 'er' : 'ème'}`;
  });
  public readonly isLoading = computed(
    () =>
      !this.tournamentState().data && (this.tournamentState().isLoading || this.teamIsLoading()),
  );
  public readonly tournamentCode = computed(() => this.tournamentData()?.code ?? '—');
  public readonly phaseName = computed(
    () => this.tournamentData()?.tournamentStatus?.phaseName || null,
  );
  /** Points to win the current match: its own target (a bracket final), else the tournament's. */
  public readonly pointsPerGame = computed(
    () =>
      this.currentMatch()?.targetScore ??
      Number(this.tournamentData()?.configuration.pointsPerGame ?? 13),
  );

  public readonly wins = computed(() => {
    const team = this.team();
    if (!team) return '—';
    const entry = this.ranking()?.find((r) => r.teamId === team.id);
    return entry ? `${entry.wins} / ${entry.matchesPlayed}` : '—';
  });

  public readonly nbTeams = computed(() => this.ranking().length);
  public readonly rank = computed(() => {
    const team = this.team();
    if (!team) return '—';
    const entry = this.ranking()?.find((r) => r.teamId === team.id);
    return entry ? String(entry.rank) : '—';
  });

  // ======= Header =======
  public readonly headerInfos = computed<PlayerHeaderInfo[]>(() => [
    { label: 'Code équipe', value: this.team()?.code ?? '—', isCode: true },
  ]);
  public readonly headerStatus = computed<Nullable<PlayerHeaderStatus>>(() => {
    const phase = this.phaseName();
    return phase ? { label: phase, tone: 'ongoing', icon: 'sports_score' } : null;
  });
  public readonly statTiles = computed<PlayerStatTile[]>(() => [
    { key: 'wins', label: 'Victoires / matchs', value: this.wins() },
    {
      key: 'rank',
      label: 'Classement',
      value: this.nbTeams() ? `${this.rank()}/${this.nbTeams()}` : this.rank(),
      clickable: true,
    },
  ]);
  public readonly teamMembersSubtitle = computed(
    () => `${this.team()?.players.length ?? 0} joueur(s) inscrit(s).`,
  );

  constructor() {
    effect(() => {
      if (this.tournamentPathCode?.length === 0 || this.teamCode?.length !== 4) {
        this.router.navigate(['/player/tournament']);
        return;
      }
      const isActive = this.tournamentData()?.status === TournamentStatus.ACTIVE;

      if (
        !this.tournamentState().data &&
        !this.tournamentState().isLoading &&
        !this.tournamentState().error
      ) {
        this.store.dispatch(
          loadTournamentInformation({
            tournamentCode: this.tournamentPathCode!,
            teamCode: this.teamCode!,
          }),
        );
      }

      if (isActive && (!this.sessions() || this.sessions()?.length === 0)) {
        this.store.dispatch(loadSessions({ code: this.tournamentPathCode! }));
      }
    });

    onResyncRequested(() => this.resync());
    // The round the team was playing is gone: its match must come back from the server.
    onSessionCancelled(() => this.resync());

    // Resync signalled while the player was on another page: nobody reloaded the match, and the
    // tournament already in the store is not reloaded on entry, so the score would stay locked.
    if (this.awaitingResync()) {
      this.resync();
    }
  }

  private resync(): void {
    if (!this.tournamentPathCode || !this.teamCode) return;
    this.store.dispatch(
      loadTournamentInformation({
        tournamentCode: this.tournamentPathCode,
        teamCode: this.teamCode,
      }),
    );
    this.store.dispatch(loadSessions({ code: this.tournamentPathCode }));
  }

  public startMatch(): void {
    const matchId = this.currentMatch()?.id;
    const teamCode = this.team()?.code;
    if (!matchId || !teamCode) {
      return;
    }
    this.store.dispatch(startMatch({ matchId, teamCode }));
  }

  public updateScore(scores: { myScore: number; opponentScore: number }): void {
    const match = this.currentMatch();
    const teamCode = this.team()?.code;
    if (!match || !teamCode) {
      return;
    }

    const iAmTeamA = match.teamA.id === this.team()?.id;
    this.store.dispatch(
      updateScore({
        matchId: match.id,
        teamCode,
        scoreA: iAmTeamA ? scores.myScore : scores.opponentScore,
        scoreB: iAmTeamA ? scores.opponentScore : scores.myScore,
      }),
    );
  }

  public validateMatch(opponentTeamCode: string): void {
    const matchId = this.currentMatch()?.id;
    const teamCode = this.team()?.code;
    if (!matchId || !teamCode) {
      return;
    }
    this.store.dispatch(validateMatch({ matchId, teamCode, opponentTeamCode }));
  }

  public openRankModale(): void {
    const team = this.team();
    const tournamentName = this.tournamentData()?.name;
    const scoreCalculation = this.tournamentData()?.configuration?.scoreCalculation;
    if (!team || !scoreCalculation || !tournamentName) {
      this.store.dispatch(
        addNotification({
          notification: {
            id: newId(),
            message: "Impossible d'afficher le classement.",
            typeIcon: 'error',
            type: 'classement',
            createdAt: Date.now(),
          },
        }),
      );
      return;
    }

    const data: LeaderboardPopupData = {
      scope: 'tournament',
      highlightedId: team.id,
      tournamentName,
      scoreCalculation,
    };

    this.dialog.open<void, LeaderboardPopupData>(LeaderboardPopup, {
      data,
      ...leaderboardDialogPlacement(
        this.overlay,
        this.breakpointObserver.isMatched(LEADERBOARD_MOBILE_QUERY),
        'dialog-panel',
      ),
    });
  }

  /** Wrong link: let the player type their codes again instead of leaving them on a dead end. */
  public retypeCodes(): void {
    this.dialog
      .open<{ tournamentCode: string; teamCode: string }>(JoinTournamentPopupComponent, {
        panelClass: 'dialog-panel',
        backdropClass: 'dialog-backdrop',
      })
      .closed.subscribe((codes) => {
        if (codes) {
          // Same route with other params: go through the home page so the page is rebuilt (it
          // reads its codes once, from the route snapshot).
          void this.router
            .navigateByUrl('/accueil', { skipLocationChange: true })
            .then(() =>
              this.router.navigate(['/player/tournament', codes.tournamentCode, codes.teamCode]),
            );
        }
      });
  }

  /** A team stopped after the qualifiers keeps up with the tournament as a spectator. */
  public followTournament(): void {
    const code = this.tournamentData()?.code;
    if (code) {
      void this.router.navigate(['/spectateur', code]);
    }
  }

  public goHome(): void {
    void this.router.navigate(['/accueil']);
  }
}

function normalizeOptionalCode(code: string | null): string | null {
  return code ? normalizeCode(code) : null;
}
