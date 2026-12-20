import { selectTrainingParticipantAwaitingResync } from 'src/app/store/training/training.selectors';
import { isClubViewOf, isSessionFinished } from 'src/app/store/training/training.models';
import { findClubViewSession } from 'src/app/utils/club-view.util';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnDestroy,
  OnInit,
  signal,
  DestroyRef,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import {
  PlayerByeTexts,
  PlayerMatchEmptyTone,
  PlayerStatTile,
  PlayerValidationTexts,
} from 'src/app/models/player-match-view.model';
import { BackLink } from 'src/app/shared/back-link/back-link';
import { Icon } from 'src/app/shared/icon/icon';
import { PlayerMatchCard } from 'src/app/shared/player-match-card/player-match-card';
import { PlayerMatchHistory } from 'src/app/shared/player-match-history/player-match-history';
import { Nullable } from 'src/app/models/nullable.model';
import { PageState } from 'src/app/shared/page-state/page-state';
import { PlayerFinalRank } from 'src/app/shared/player-final-rank/player-final-rank';
import { PlayerHeader } from 'src/app/shared/player-header/player-header';
import {
  PlayerHeaderInfo,
  PlayerHeaderStatus,
} from 'src/app/shared/player-header/player-header.model';
import { PlayerTeammates } from 'src/app/shared/player-teammates/player-teammates';
import { onResyncRequested } from 'src/app/utils/resync-on-reconnect.util';
import {
  loadTrainingClubView,
  loadTrainingParticipantCurrentMatch,
  loadTrainingParticipantHistory,
} from 'src/app/store/training/training.actions';
import {
  startTrainingMatch,
  updateTrainingScore,
  validateTrainingMatch,
} from 'src/app/store/training/training.match.actions';
import {
  leaveTrainingSession,
  loadTrainingClubLeaderboard,
  loadTrainingLeaderboard,
  loadTrainingSessionPublic,
} from 'src/app/store/training/training.session.actions';
import { loadTrainingRounds } from 'src/app/store/training/training.round.actions';
import { Dialog } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Overlay } from '@angular/cdk/overlay';
import {
  LeaderboardPopup,
  LeaderboardPopupData,
  LeaderboardPopupScope,
} from 'src/app/modales/leaderboard-popup/leaderboard-popup';
import {
  LEADERBOARD_MOBILE_QUERY,
  leaderboardDialogPlacement,
} from 'src/app/utils/leaderboard-dialog.util';
import {
  selectCurrentTrainingAdminInformations,
  selectCurrentTrainingSessionData,
  selectCurrentTrainingSessionIsLoading,
  selectStartTrainingMatchError,
  selectStartTrainingMatchLoading,
  selectTrainingClubLeaderboard,
  selectTrainingClubView,
  selectTrainingClubViewError,
  selectTrainingClubViewIsLoading,
  selectTrainingClubViewOwner,
  selectTrainingLeaderboard,
  selectTrainingParticipantCurrentMatch,
  selectTrainingParticipantCurrentMatchError,
  selectTrainingParticipantCurrentMatchIsLoading,
  selectTrainingParticipantHistory,
  selectTrainingRounds,
  selectTrainingRoundsIsLoading,
  selectMemberStats,
  selectMemberStatsLive,
  selectUpdateTrainingScoreError,
  selectValidateTrainingMatchError,
  selectValidateTrainingMatchLoading,
} from 'src/app/store/training/training.selectors';
import { toClubLeaderboard, toSessionLeaderboard } from 'src/app/utils/leaderboard.util';
import { Button } from 'src/app/shared/button/button';
import { trainingBadgeTitle } from 'src/app/shared/training-badge/training-badge';
import { addNotification, setLocalStorageData } from 'src/app/store/app-config/app-config.actions';
import {
  SEEN_TRAINING_BADGES_STORAGE_KEY,
  selectSeenTrainingBadges,
} from 'src/app/store/app-config/app-config.selectors';
import { checkSeenTrainingBadges } from 'src/app/store/app-config/seen-training-badges';
import { loadOwnStats } from 'src/app/store/training/training.stats.actions';
import { TrainingMemberStatsDto } from 'src/app/store/training/training.models';
import { newId } from 'src/app/utils/unique-id.util';
import { trainingSessionLabel } from 'src/app/utils/training-session-label.util';
import { PlayerSeasonCard } from './components/player-season-card/player-season-card';
import {
  historyToResults,
  LiveStatsBaseline,
  liveStatsCheckpoint,
  NO_LIVE_STATS_BASELINE,
  myTeam,
  toPlayerMatchView,
} from './player-training-session-page.utils';

/** What the club view says of this session for the player. */
type PlayerClubAccess = 'loading' | 'error' | 'not-registered' | 'registered';

@Component({
  selector: 'app-player-training-session-page',
  imports: [
    BackLink,
    Button,
    Icon,
    PlayerMatchCard,
    PlayerMatchHistory,
    PageState,
    PlayerFinalRank,
    PlayerHeader,
    PlayerSeasonCard,
    PlayerTeammates,
  ],
  templateUrl: './player-training-session-page.html',
  styleUrl: './player-training-session-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerTrainingSessionPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly breakpointObserver = inject(BreakpointObserver);

  /** The player signs in to their club: the session code alone says which session to play. */
  private readonly clubCode = signal<string | null>(null);
  private readonly memberCode = signal<string | null>(null);
  public readonly sessionCode = signal<string | null>(null);
  /**
   * A guest signs in to the session itself, with the code they were given there: no club view, so
   * no club page, no season statistics and no club ranking.
   */
  private readonly guestParticipantCode = signal<string | null>(null);
  public readonly isGuestAccess = computed(() => this.guestParticipantCode() !== null);
  // Training whose admin page sent the player here, if any.
  private readonly adminTrainingCode = signal<string | null>(null);

  // Plain non-reactive fields: a guard held by a signal would re-run the effect.
  private loadedFor: string | null = null;
  private statsLoadedFor: string | null = null;
  private badgesCheckedFor: TrainingMemberStatsDto | null = null;
  /** Last end of round (or close) seen live. */
  private liveBaseline: LiveStatsBaseline = NO_LIVE_STATS_BASELINE;

  // Selects
  private readonly clubView = this.store.selectSignal(selectTrainingClubView);
  private readonly clubViewLoading = this.store.selectSignal(selectTrainingClubViewIsLoading);
  public readonly clubViewError = this.store.selectSignal(selectTrainingClubViewError);
  private readonly clubViewOwner = this.store.selectSignal(selectTrainingClubViewOwner);
  private readonly currentMatchState = this.store.selectSignal(
    selectTrainingParticipantCurrentMatch,
  );
  public readonly session = this.store.selectSignal(selectCurrentTrainingSessionData);
  private readonly leaderboard = this.store.selectSignal(selectTrainingLeaderboard);
  private readonly leaderboardTable = computed(() => toSessionLeaderboard(this.leaderboard()));
  private readonly clubLeaderboard = this.store.selectSignal(selectTrainingClubLeaderboard);
  private readonly clubLeaderboardTable = computed(() => toClubLeaderboard(this.clubLeaderboard()));
  private readonly history = this.store.selectSignal(selectTrainingParticipantHistory);
  public readonly isLoading = this.store.selectSignal(
    selectTrainingParticipantCurrentMatchIsLoading,
  );
  public readonly error = this.store.selectSignal(selectTrainingParticipantCurrentMatchError);
  public readonly startLoading = this.store.selectSignal(selectStartTrainingMatchLoading);
  public readonly startError = this.store.selectSignal(selectStartTrainingMatchError);
  public readonly scoreError = this.store.selectSignal(selectUpdateTrainingScoreError);
  public readonly validateLoading = this.store.selectSignal(selectValidateTrainingMatchLoading);
  public readonly validateError = this.store.selectSignal(selectValidateTrainingMatchError);

  private readonly adminInformations = this.store.selectSignal(
    selectCurrentTrainingAdminInformations,
  );
  private readonly memberStats = this.store.selectSignal(selectMemberStats);
  /** The stats on screen come from a live refresh: their new tiers deserve a toast. */
  private readonly memberStatsLive = this.store.selectSignal(selectMemberStatsLive);
  private readonly rounds = this.store.selectSignal(selectTrainingRounds);
  private readonly roundsLoading = this.store.selectSignal(selectTrainingRoundsIsLoading);
  private readonly sessionLoading = this.store.selectSignal(selectCurrentTrainingSessionIsLoading);
  /** Rounds and session of this page loaded: the websocket keeps them up to date from then on. */
  private readonly liveStateReady = computed(
    () =>
      !!this.sessionCode() &&
      this.session()?.code === this.sessionCode() &&
      !this.sessionLoading() &&
      !this.roundsLoading(),
  );
  private readonly statsCheckpoint = computed(() =>
    liveStatsCheckpoint(this.session()?.status ?? null, this.rounds()),
  );
  private readonly seenBadges = this.store.selectSignal(selectSeenTrainingBadges);

  /**
   * The player's code in this session, read from their club view (it may differ from their member
   * code). Not before the view of this page is back: the one in memory may be another member's.
   */
  public readonly participantCode = computed(() => {
    const guestCode = this.guestParticipantCode();
    if (guestCode) {
      return guestCode;
    }
    const sessionCode = this.sessionCode();
    if (!sessionCode || this.clubViewLoading()) {
      return null;
    }
    const session = findClubViewSession(this.clubView(), sessionCode);
    return session?.participated ? session.participantCode : null;
  });

  /** Where the club view leaves the page: still loading, refused, or the player is not registered. */
  public readonly clubAccess = computed<PlayerClubAccess>(() => {
    // The guest codes are checked by the participant's own requests, not by a club view.
    if (this.isGuestAccess()) {
      return 'registered';
    }
    if (this.clubViewError()) {
      return 'error';
    }
    if (this.clubViewLoading() || !this.clubView()) {
      return 'loading';
    }
    return this.participantCode() ? 'registered' : 'not-registered';
  });

  public readonly notRegisteredMessage =
    "Vous n'êtes pas inscrit à cette séance. Demandez à l'organisateur de vous inscrire.";

  /** The admin who plays: the link alone is not enough, it must match their saved access. */
  public readonly canBackToAdmin = computed(() => {
    const trainingCode = this.adminTrainingCode();
    return !!trainingCode && this.adminInformations()?.code === trainingCode;
  });

  // Player identity and state
  public readonly me = computed(() => this.currentMatchState()?.participant ?? null);
  public readonly roundNumber = computed(() => this.currentMatchState()?.roundNumber ?? null);
  public readonly isSittingOut = computed(() => this.currentMatchState()?.sitOut ?? false);
  public readonly awaitingResync = this.store.selectSignal(selectTrainingParticipantAwaitingResync);
  /**
   * Club member behind the player: a guest has none, and no statistics either. A member who signed
   * in as a guest (with their code of the session) is treated as one: no season, no club.
   */
  private readonly memberId = computed(() =>
    this.isGuestAccess() ? null : (this.me()?.memberId ?? null),
  );
  /** « Ma saison »: only the player's own stats, never those of another member still in memory. */
  public readonly seasonStats = computed(() => {
    const stats = this.memberStats();
    const memberId = this.memberId();
    return stats && memberId && stats.memberId === memberId ? stats : null;
  });
  private readonly match = computed(() => this.currentMatchState()?.match ?? null);
  /** Closed or cancelled: nothing more is played. */
  public readonly isSessionClosed = computed(() => {
    const status = this.session()?.status;
    return !!status && isSessionFinished(status);
  });
  /** Called off by the super-admin: the server refuses every write, validation included. */
  public readonly isSessionCancelled = computed(() => this.session()?.status === 'CANCELLED');
  public readonly pointsPerGame = computed(() => this.session()?.pointsPerGame ?? 13);

  public readonly matchView = computed(() => {
    const match = this.match();
    const me = this.me();
    return match && me ? toPlayerMatchView(match, me.id, this.roundNumber()) : null;
  });

  /**
   * The player has been marked as gone by the admin, or taken off the list altogether (never
   * played: their row is deleted, and so is their code). Either way they are out of the rotation
   * until the admin brings them back - the page says so instead of leaving them on a stale "at
   * rest" message.
   */
  public readonly hasLeft = computed(() => {
    const me = this.me();
    const session = this.session();
    if (!me || !session) {
      return false;
    }
    const mine = session.participants.find((participant) => participant.id === me.id);
    return !mine || mine.status === 'LEFT';
  });

  /**
   * What the match card actually shows. It falls back to its empty state - the projected message -
   * when the player has left and when the session is over: closing validates the scored matches, so
   * nothing is left to play or to confirm.
   */
  public readonly cardMatch = computed(() =>
    this.hasLeft() || this.isSessionClosed() ? null : this.matchView(),
  );

  /** The other players of my team this round: the partner changes at every generation. */
  public readonly partners = computed(() => {
    const me = this.me();
    if (!me) {
      return [];
    }
    const team = myTeam(this.match(), me.id);
    return (team?.members ?? []).filter((member) => member.id !== me.id);
  });

  public readonly results = computed(() => {
    const me = this.me();
    return me ? historyToResults(this.history(), me.id) : [];
  });

  /** Rank in the session, ties shared (two first ex aequo are both first). */
  private readonly myRanking = computed(() => {
    const me = this.me();
    if (!me) {
      return null;
    }
    const entry = this.leaderboard().find((candidate) => candidate.participantId === me.id);
    const row = this.leaderboardTable().rows.find((candidate) => candidate.id === me.id);
    return entry && row ? { ...entry, rank: row.rank } : null;
  });

  /** Rank in the club: only a roster member has one, a guest is not counted. */
  private readonly myClubRankLabel = computed(() => {
    const memberId = this.me()?.memberId;
    const rows = this.clubLeaderboardTable().rows;
    const row = memberId ? rows.find((candidate) => candidate.id === memberId) : undefined;
    return row ? `${row.rank}/${rows.length}` : '—';
  });

  /**
   * Those the player can compare themselves to: the ones present, plus those who left after
   * playing. The leaderboard alone is not enough, it ignores present players who have not played a
   * match yet.
   */
  private readonly rankedCount = computed(() => {
    const everyone = new Set(
      (this.session()?.participants ?? [])
        .filter((participant) => participant.status === 'PRESENT')
        .map((participant) => participant.id),
    );
    for (const entry of this.leaderboard()) {
      everyone.add(entry.participantId);
    }
    return everyone.size;
  });

  /** The title announces what the card really shows. */
  public readonly matchTitle = computed(() => {
    // Nothing to show once the session is over: closing validated the scored matches.
    if (this.hasLeft() || this.isSessionClosed()) {
      return null;
    }
    if (this.isSittingOut()) {
      return 'Au repos ce round';
    }
    return this.matchView()?.status === 'PENDING' ? 'Prochain match' : 'Match en cours';
  });

  public readonly statTiles = computed<PlayerStatTile[]>(() => {
    const ranking = this.myRanking();
    const total = this.rankedCount();

    const tiles: PlayerStatTile[] = [
      { key: 'wins', label: 'Victoires', value: ranking ? String(ranking.wins) : '—' },
      { key: 'points', label: 'Points', value: ranking ? String(ranking.points) : '—' },
      {
        key: 'session-rank',
        label: 'Séance',
        value: ranking ? `${ranking.rank}/${total}` : '—',
        clickable: true,
      },
    ];
    // A guest is not in the club ranking.
    return this.isGuestAccess()
      ? tiles
      : [
          ...tiles,
          { key: 'club-rank', label: 'Club', value: this.myClubRankLabel(), clickable: true },
        ];
  });

  /** The end of a played session is celebrated, not a cancelled one nor a departure. */
  public readonly cardEmptyTone = computed<PlayerMatchEmptyTone>(() =>
    this.isSessionClosed() && !this.isSessionCancelled() && !this.hasLeft()
      ? 'celebration'
      : 'neutral',
  );

  public readonly finalRankLabel = computed(() => {
    const ranking = this.myRanking();
    return ranking ? `${ranking.rank}/${this.rankedCount()}` : null;
  });

  // ======= Header =======
  public readonly headerInfos = computed<PlayerHeaderInfo[]>(() => {
    const session = this.session();
    return [
      ...(session
        ? [
            {
              label: null,
              value: trainingSessionLabel(session),
              icon: 'event',
            },
          ]
        : []),
      { label: 'Mon code', value: this.participantCode() ?? '—', isCode: true },
    ];
  });
  public readonly headerStatus = computed<Nullable<PlayerHeaderStatus>>(() => {
    if (this.isSessionCancelled()) {
      return { label: 'Séance annulée', tone: 'error', icon: 'event_busy' };
    }
    if (this.isSessionClosed()) {
      return { label: 'Séance terminée', tone: 'pending', icon: 'lock' };
    }
    const round = this.roundNumber();
    return round
      ? { label: `Round ${round}`, tone: 'ongoing', icon: 'sports_score' }
      : { label: 'En attente du premier round', tone: 'pending', icon: 'hourglass_empty' };
  });

  public readonly byeTexts: PlayerByeTexts = {
    title: 'Au repos',
    message: 'Vous ne jouez pas ce round. Le prochain vous remettra en jeu.',
  };

  public readonly validationTexts: PlayerValidationTexts = {
    hint: "Pour valider le score, demandez son code à l'un de vos adversaires.",
    placeholder: 'Code d’un joueur adverse',
  };

  constructor() {
    effect(() => {
      const sessionCode = this.sessionCode();
      const participantCode = this.participantCode();

      if (!sessionCode || !participantCode) {
        return;
      }

      const key = `${sessionCode}:${participantCode}`;
      if (this.loadedFor === key) {
        return;
      }

      this.loadedFor = key;
      this.reload(sessionCode, participantCode);
    });

    // « Ma saison »: once the player is known to be a club member (a guest has no statistics).
    effect(() => {
      const sessionCode = this.sessionCode();
      const participantCode = this.participantCode();
      if (!sessionCode || !participantCode || !this.memberId()) {
        return;
      }
      const key = `${sessionCode}:${participantCode}`;
      if (this.statsLoadedFor === key) {
        return;
      }
      this.statsLoadedFor = key;
      this.store.dispatch(loadOwnStats({ sessionCode, participantCode }));
    });

    // End of a round or close of the session, seen live: the badges may have moved.
    effect(() => {
      const checkpoint = this.statsCheckpoint();
      if (this.liveStateReady()) {
        untracked(() => this.onStatsCheckpoint(checkpoint));
      }
    });

    // « Nouveau badge »: a toast for each tier earned live; any other load only syncs the cache.
    effect(() => {
      const stats = this.seasonStats();
      if (!stats || this.badgesCheckedFor === stats) {
        return;
      }
      this.badgesCheckedFor = stats;
      this.announceNewBadges(stats, untracked(this.memberStatsLive));
    });

    // Reconnection or return to the foreground: a round or some scores may have been missed.
    onResyncRequested(() => {
      const sessionCode = this.sessionCode();
      const participantCode = this.participantCode();
      if (sessionCode && participantCode) {
        this.reload(sessionCode, participantCode);
        // Missed while away: synced without a toast.
        if (untracked(this.memberId)) {
          this.store.dispatch(loadOwnStats({ sessionCode, participantCode, refresh: true }));
        }
      }
    });
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const clubCode = params.get('clubCode');
      const memberCode = params.get('memberCode');
      const sessionCode = params.get('sessionCode');
      const guestCode = params.get('participantCode');

      // A guest: the two codes of the session are enough, no club view to load. A member's link
      // carrying a participant code (an old one) keeps reading it from the club view.
      if (!clubCode && sessionCode && guestCode) {
        this.guestParticipantCode.set(guestCode);
        this.sessionCode.set(sessionCode);
        return;
      }
      this.guestParticipantCode.set(null);

      // Without the codes, the page has nothing to show.
      if (!clubCode || !memberCode || !sessionCode) {
        this.router.navigate(['/player/training']);
        return;
      }

      this.clubCode.set(clubCode);
      this.memberCode.set(memberCode);
      this.sessionCode.set(sessionCode);
      // Gives the player's code in this session: the rest of the page loads from it. The view
      // the club page has just loaded is enough, which spares the per-IP request quota.
      if (!this.canReuseClubView(clubCode, memberCode, sessionCode)) {
        // The session is asked for by its code: an old one may not be on the first page.
        this.store.dispatch(loadTrainingClubView({ clubCode, memberCode, sessionCode }));
      }
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.adminTrainingCode.set(params.get('adminTraining'));
    });
  }

  ngOnDestroy(): void {
    this.store.dispatch(leaveTrainingSession());
  }

  /**
   * The club view in memory is this member's and already gives their code in this session. One
   * saying they are not registered is never trusted: the organiser may have registered them since.
   */
  private canReuseClubView(clubCode: string, memberCode: string, sessionCode: string): boolean {
    if (
      !isClubViewOf(this.clubViewOwner(), clubCode, memberCode) ||
      this.clubViewLoading() ||
      this.clubViewError()
    ) {
      return false;
    }
    const session = findClubViewSession(this.clubView(), sessionCode);
    return !!session?.participated && !!session.participantCode;
  }

  // ========= Navigation =========

  public backToAdmin(): void {
    this.router.navigate([
      `/admin/training/${this.adminTrainingCode()}/session/${this.sessionCode()}`,
    ]);
  }

  /** Wrong link: let the player type their codes again instead of leaving them on a dead end. */
  public retypeCodes(): void {
    this.router.navigate(['/player/training']);
  }

  public backToClub(): void {
    this.router.navigate(['/player/training', this.clubCode(), this.memberCode()]);
  }

  public goHome(): void {
    void this.router.navigate(['/accueil']);
  }

  // ========= Actions =========

  public startMatch(): void {
    const sessionCode = this.sessionCode();
    const participantCode = this.participantCode();
    const matchId = this.match()?.id;
    if (!sessionCode || !participantCode || !matchId) {
      return;
    }
    this.store.dispatch(startTrainingMatch({ sessionCode, matchId, participantCode }));
  }

  public updateScore(scores: { myScore: number; opponentScore: number }): void {
    const sessionCode = this.sessionCode();
    const participantCode = this.participantCode();
    const view = this.matchView();
    if (!sessionCode || !participantCode || !view) {
      return;
    }

    this.store.dispatch(
      updateTrainingScore({
        sessionCode,
        matchId: view.id,
        participantCode,
        scoreA: view.iAmTeamA ? scores.myScore : scores.opponentScore,
        scoreB: view.iAmTeamA ? scores.opponentScore : scores.myScore,
      }),
    );
  }

  public validateMatch(opponentParticipantCode: string): void {
    const sessionCode = this.sessionCode();
    const participantCode = this.participantCode();
    const matchId = this.match()?.id;
    if (!sessionCode || !participantCode || !matchId) {
      return;
    }
    this.store.dispatch(
      validateTrainingMatch({ sessionCode, matchId, participantCode, opponentParticipantCode }),
    );
  }

  public openStats(): void {
    this.router.navigate(['/player/training', this.clubCode(), this.memberCode(), 'stats']);
  }

  /** The « Séance » and « Club » tiles open their leaderboard. */
  public onTileClicked(tile: PlayerStatTile): void {
    if (tile.key === 'session-rank') {
      this.openSessionLeaderboard();
    } else if (tile.key === 'club-rank') {
      this.openClubLeaderboard();
    }
  }

  public openSessionLeaderboard(): void {
    this.openLeaderboard('session', this.me()?.id ?? null);
  }

  /** Loaded on opening, then kept up to date by the server at the end of each round. */
  public openClubLeaderboard(): void {
    const sessionCode = this.sessionCode();
    if (!sessionCode) {
      return;
    }
    this.store.dispatch(loadTrainingClubLeaderboard({ sessionCode }));
    this.openLeaderboard('club', this.me()?.memberId ?? null);
  }

  private openLeaderboard(scope: LeaderboardPopupScope, highlightedId: string | null): void {
    this.dialog.open<void, LeaderboardPopupData>(LeaderboardPopup, {
      data: { scope, highlightedId },
      ...leaderboardDialogPlacement(
        this.overlay,
        this.breakpointObserver.isMatched(LEADERBOARD_MOBILE_QUERY),
        'dialog-panel',
      ),
    });
  }

  /**
   * The first time the live state is seen, it is only remembered. Then each new end of round (or
   * the close) reloads the player's stats, whose new tiers are announced. A correction inside a
   * round already over does not count twice.
   */
  private onStatsCheckpoint(checkpoint: string | null): void {
    const baseline = this.liveBaseline;
    if (!baseline.baselineSet) {
      this.liveBaseline = { baselineSet: true, key: checkpoint };
      return;
    }
    if (checkpoint === null || checkpoint === baseline.key) {
      return;
    }
    this.liveBaseline = { baselineSet: true, key: checkpoint };
    const sessionCode = this.sessionCode();
    const participantCode = this.participantCode();
    if (!sessionCode || !participantCode || !this.memberId()) {
      return;
    }
    this.store.dispatch(loadOwnStats({ sessionCode, participantCode, live: true, refresh: true }));
  }

  /**
   * Stores the tiers seen on this device; only a live refresh (`announce`) shows a toast for the new
   * ones. The first visit only seeds the cache.
   */
  private announceNewBadges(stats: TrainingMemberStatsDto, announce: boolean): void {
    const seen = untracked(this.seenBadges);
    const { newBadges, entries } = checkSeenTrainingBadges(seen, stats.memberId, stats.badges);
    for (const badge of announce ? newBadges : []) {
      this.store.dispatch(
        addNotification({
          notification: {
            id: newId(),
            message: `Nouveau badge : ${trainingBadgeTitle(badge)}`,
            typeIcon: 'success',
            type: 'success',
            createdAt: Date.now(),
          },
        }),
      );
    }
    if (entries) {
      this.store.dispatch(
        setLocalStorageData({ key: SEEN_TRAINING_BADGES_STORAGE_KEY, value: entries }),
      );
    }
  }

  private reload(sessionCode: string, participantCode: string): void {
    // What the reload brings in happened while the page was not watching: no toast for it.
    this.liveBaseline = NO_LIVE_STATS_BASELINE;
    // The rounds tell when one is over (to refresh the badges live).
    this.store.dispatch(loadTrainingRounds({ sessionCode }));
    this.store.dispatch(loadTrainingParticipantCurrentMatch({ sessionCode, participantCode }));
    this.store.dispatch(loadTrainingParticipantHistory({ sessionCode, participantCode }));
    this.store.dispatch(loadTrainingSessionPublic({ sessionCode }));
    this.store.dispatch(loadTrainingLeaderboard({ sessionCode }));
    // For the « Club » tile: the server then sends it again at the end of each round. A guest has
    // no such tile.
    if (!this.isGuestAccess()) {
      this.store.dispatch(loadTrainingClubLeaderboard({ sessionCode }));
    }
  }
}
