import { Dialog } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Overlay } from '@angular/cdk/overlay';
import {
  LeaderboardPopup,
  LeaderboardPopupData,
} from 'src/app/modales/leaderboard-popup/leaderboard-popup';
import {
  LEADERBOARD_MOBILE_QUERY,
  leaderboardDialogPlacement,
} from 'src/app/utils/leaderboard-dialog.util';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnDestroy,
  OnInit,
  signal,
  untracked,
  DestroyRef,
  ElementRef,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { openConfirmation } from 'src/app/modales/confirmation-popup/open-confirmation';
import { openNotAPlayerPopup } from 'src/app/modales/not-a-player-popup/not-a-player-popup';
import { openRemovePlayerPopup } from 'src/app/modales/remove-player-popup/remove-player-popup';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { ConfirmationData } from 'src/app/modales/confirmation-popup/confirmation-popup';
import { BackLink } from 'src/app/shared/back-link/back-link';
import { AdminHeaderInfo } from 'src/app/shared/admin-page-header/admin-page-header.model';
import { AnimateOnChangeDirective } from 'src/app/shared/animate-on-change/animate-on-change.directive';
import {
  addNotification,
  removeLocalStorageData,
  setLocalStorageData,
} from 'src/app/store/app-config/app-config.actions';
import { selectLocalStorageData } from 'src/app/store/app-config/app-config.selectors';
import {
  isRoundConfirmationSkipped,
  skipRoundConfirmationKey,
} from 'src/app/store/app-config/round-confirmation';
import { sessionGuidedStep } from 'src/app/utils/session-guided-step.util';
import { buildTrainingRoundConfirmation } from 'src/app/utils/round-confirmation.util';
import { connectTrainingAdministrator } from 'src/app/store/training/training.admin.actions';
import { adminUpdateTrainingScore } from 'src/app/store/training/training.match.actions';
import {
  cancelTrainingRound,
  generateTrainingRound,
  loadTrainingRounds,
} from 'src/app/store/training/training.round.actions';
import {
  closeTrainingSession,
  loadTrainingClubLeaderboard,
  connectTrainingSessionAdministrator,
  leaveTrainingSession,
  loadTrainingLeaderboard,
  checkinTrainingParticipant,
  removeTrainingParticipant,
} from 'src/app/store/training/training.session.actions';
import { onResyncRequested } from 'src/app/utils/resync-on-reconnect.util';
import {
  TrainingCheckinPopup,
  TrainingCheckinPopupData,
} from 'src/app/modales/training-checkin-popup/training-checkin-popup';
import {
  createTrainingTeam,
  dissolveTrainingTeam,
} from 'src/app/store/training/training.team.actions';
import {
  isSessionFinished,
  TrainingParticipantAdminDto,
  TrainingSessionAdminDto,
  TrainingTeamDto,
} from 'src/app/store/training/training.models';
import {
  selectCloseTrainingSessionLoading,
  selectCloseTrainingSessionError,
  selectCreateTrainingTeamLoading,
  selectCurrentTrainingAdminInformations,
  selectCurrentTrainingData,
  selectCurrentTrainingSessionData,
  selectCheckinTrainingParticipantError,
  selectCurrentTrainingSessionError,
  selectCurrentTrainingSessionIsLoading,
  selectAdminUpdateTrainingScoreLoading,
  selectCancelTrainingRoundLoading,
  selectGenerateTrainingRoundLoading,
  selectLastCheckedInTrainingParticipant,
  selectTrainingLeaderboard,
  selectTrainingLeaderboardIsLoading,
  selectTrainingRounds,
  selectTrainingRoundsIsLoading,
} from 'src/app/store/training/training.selectors';
import { describeRoundPreview, previewRound } from 'src/app/utils/round-preview.util';
import { TrainingTeamCreation } from './admin-training-session-page.models';
import { ScoreUpdate } from 'src/app/models/score-update.model';
import { CurrentRoundCard } from 'src/app/shared/current-round-card/current-round-card';
import { RoundsHistory } from 'src/app/shared/rounds-history/rounds-history';
import { toTrainingAdminMatchGroups } from 'src/app/utils/match-groups.util';
import { toTrainingRoundHistories } from 'src/app/utils/rounds-history.util';
import { SessionActions } from './components/session-actions/session-actions';
import { isInTeam, teamLabel } from 'src/app/utils/training-team.util';
import { SessionHeader } from './components/session-header/session-header';
import { Leaderboard } from 'src/app/shared/leaderboard/leaderboard';
import { Button } from 'src/app/shared/button/button';
import { toSessionLeaderboard } from 'src/app/utils/leaderboard.util';
import { SessionParticipants } from './components/session-participants/session-participants';
import { SessionTeams } from './components/session-teams/session-teams';
import { newId } from 'src/app/utils/unique-id.util';
import {
  SESSION_HIGHLIGHT_CLOSE,
  SESSION_HIGHLIGHT_QUERY_PARAM,
} from 'src/app/utils/training-session-highlight.util';

@Component({
  selector: 'app-admin-training-session-page',
  imports: [
    BackLink,
    AnimateOnChangeDirective,
    SessionHeader,
    SessionActions,
    CurrentRoundCard,
    SessionParticipants,
    SessionTeams,
    Leaderboard,
    Button,
    RoundsHistory,
  ],
  templateUrl: './admin-training-session-page.html',
  styleUrl: './admin-training-session-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminTrainingSessionPage implements OnInit, OnDestroy {
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly breakpointObserver = inject(BreakpointObserver);

  public readonly trainingCode = signal<string | null>(null);
  public readonly sessionCode = signal<string | null>(null);
  /** Sent here by « Clôturer la séance » of the club page: the closing button is highlighted. */
  public readonly highlightClose = signal(false);

  // Plain non-reactive field: a guard held by a signal would re-run the effect.
  private loadedSessionCode: string | null = null;

  // Selects
  public readonly training = this.store.selectSignal(selectCurrentTrainingData);
  public readonly sessionLoading = this.store.selectSignal(selectCurrentTrainingSessionIsLoading);
  public readonly rounds = this.store.selectSignal(selectTrainingRounds);
  public readonly roundsLoading = this.store.selectSignal(selectTrainingRoundsIsLoading);
  public readonly leaderboard = this.store.selectSignal(selectTrainingLeaderboard);
  public readonly leaderboardLoading = this.store.selectSignal(selectTrainingLeaderboardIsLoading);
  public readonly leaderboardTable = computed(() => toSessionLeaderboard(this.leaderboard()));
  public readonly lastCheckedIn = this.store.selectSignal(selectLastCheckedInTrainingParticipant);
  public readonly createTeamLoading = this.store.selectSignal(selectCreateTrainingTeamLoading);
  public readonly generateRoundLoading = this.store.selectSignal(
    selectGenerateTrainingRoundLoading,
  );
  public readonly cancelRoundLoading = this.store.selectSignal(selectCancelTrainingRoundLoading);
  public readonly closeSessionLoading = this.store.selectSignal(selectCloseTrainingSessionLoading);
  private readonly localStorageData = this.store.selectSignal(selectLocalStorageData);
  /** A double click lands before the dialog covers the button: a single dialog opens. */
  private isConfirmingRound = false;
  private isConfirmingCancel = false;
  private readonly closeSessionRequestError = this.store.selectSignal(
    selectCloseTrainingSessionError,
  );
  public readonly scoreLoading = this.store.selectSignal(selectAdminUpdateTrainingScoreLoading);
  private readonly adminSession = this.store.selectSignal(selectCurrentTrainingAdminInformations);
  private readonly sessionError = this.store.selectSignal(selectCurrentTrainingSessionError);
  private readonly checkinError = this.store.selectSignal(selectCheckinTrainingParticipantError);
  private readonly sessionData = this.store.selectSignal(selectCurrentTrainingSessionData);

  /**
   * The page only shows the admin view of a session. The store holds a single session slot, where
   * the public view may have landed (player page visited just before): it is recognised by its
   * participants having no code, and the admin response is awaited rather than showing empty codes.
   *
   * Sticky on purpose: once an admin view is on screen it stays there. A reload in flight or a
   * public payload landing in the shared slot must not empty the page - only an error, or another
   * session, does.
   */
  private readonly adminView = signal<TrainingSessionAdminDto | null>(null);
  public readonly session = this.adminView.asReadonly();

  private readonly adminPassword = computed(() => this.adminSession()?.password ?? null);
  public readonly isSessionOpen = computed(() => this.session()?.status === 'OPEN');
  /** Closed or cancelled. */
  private readonly isSessionFinished = computed(() => {
    const status = this.session()?.status;
    return !!status && isSessionFinished(status);
  });

  public readonly presentParticipants = computed(
    () => this.session()?.participants.filter((p) => p.status === 'PRESENT') ?? [],
  );

  /** The group admin who also plays, once checked in to this session. */
  public readonly adminParticipant = computed(() => {
    const adminMemberId = this.training()?.adminMemberId;
    return adminMemberId
      ? (this.presentParticipants().find((p) => p.memberId === adminMemberId) ?? null)
      : null;
  });

  /** The group admin in the club roster: their member code signs them in as a player. */
  private readonly adminMember = computed(() => {
    const training = this.training();
    const adminMemberId = training?.adminMemberId;
    return adminMemberId
      ? (training?.members.find((member) => member.id === adminMemberId) ?? null)
      : null;
  });

  /** Players of an active fixed team: they cannot be removed before the team is dissolved. */
  private readonly fixedTeamMemberIds = computed(() =>
    (this.session()?.teams ?? [])
      .filter((team) => team.kind === 'FIXED')
      .flatMap((team) => team.members.map((member) => member.id)),
  );

  /** A player can only belong to one active fixed team. */
  public readonly participantsWithoutTeam = computed(() => {
    const takenIds = new Set(this.fixedTeamMemberIds());
    return this.presentParticipants().filter((participant) => !takenIds.has(participant.id));
  });

  private readonly sortedRounds = computed(() =>
    [...this.rounds()].sort((a, b) => a.roundNumber - b.roundNumber),
  );
  public readonly currentRound = computed(() => this.sortedRounds().at(-1) ?? null);
  public readonly roundHistories = computed(() =>
    toTrainingRoundHistories(this.sortedRounds().slice(0, -1), this.isSessionOpen()),
  );
  public readonly currentRoundGroups = computed(() =>
    toTrainingAdminMatchGroups(this.currentRound()?.matches ?? []),
  );
  /** Only an open round of an open session takes a score correction. */
  public readonly isCurrentRoundEditable = computed(
    () => this.isSessionOpen() && this.currentRound()?.status === 'OPEN',
  );
  public readonly pointsPerGame = computed(() => this.session()?.pointsPerGame ?? 13);
  public readonly currentRoundMessage = computed(() =>
    this.isSessionOpen()
      ? 'Aucun round généré. Inscrivez les joueurs présents, puis générez le premier round : les équipes seront formées automatiquement selon les réglages de la séance.'
      : "Aucun round n'a été joué pendant cette séance.",
  );

  /** Nothing left to play for the admin: no round yet, or their match of this round is validated. */
  public readonly playMyMatchesDisabled = computed(() => {
    const round = this.currentRound();
    if (!round) {
      return true;
    }
    const participantId = this.adminParticipant()?.id;
    const myMatch = round.matches.find(
      (match) =>
        !!participantId &&
        (isInTeam(match.teamA, participantId) || isInTeam(match.teamB, participantId)),
    );
    return myMatch?.status === 'VALIDATED';
  });

  public readonly ongoingMatchCount = computed(
    () =>
      this.currentRound()?.matches.filter((match) => !match.isBye && match.status !== 'VALIDATED')
        .length ?? 0,
  );
  /** Matches not played yet or in progress: they block the closing, a scored one does not. */
  private readonly unplayedMatchCount = computed(
    () =>
      this.currentRound()?.matches.filter(
        (match) => !match.isBye && (match.status === 'PENDING' || match.status === 'ONGOING'),
      ).length ?? 0,
  );
  /** Scored matches awaiting validation: closing the session validates them. */
  public readonly endedMatchCount = computed(
    () =>
      this.currentRound()?.matches.filter((match) => !match.isBye && match.status === 'ENDED')
        .length ?? 0,
  );
  /** The session closes once no match of the current round is left to play (or before any round). */
  public readonly canCloseSession = computed(
    () => this.isSessionOpen() && this.unplayedMatchCount() === 0,
  );
  // A refused closing no longer applies once no match of the round is left to play.
  public readonly closeSessionError = computed(() =>
    this.unplayedMatchCount() > 0 ? this.closeSessionRequestError() : null,
  );
  public readonly roundTileLabel = computed(() =>
    this.isSessionOpen() ? 'Round en cours' : 'Rounds joués',
  );
  public readonly fixedTeamCount = computed(
    () => this.session()?.teams.filter((team) => team.kind === 'FIXED').length ?? 0,
  );
  public readonly headerInfos = computed<AdminHeaderInfo[]>(() => [
    { icon: 'how_to_reg', label: 'Présents', value: String(this.presentParticipants().length) },
    {
      icon: 'sports_score',
      label: this.roundTileLabel(),
      value: String(this.currentRound()?.roundNumber ?? 0),
    },
    // Nothing is validated any more once the session is closed or cancelled.
    ...(this.isSessionOpen()
      ? [
          {
            icon: 'pending_actions',
            label: 'Matchs à valider',
            value: String(this.ongoingMatchCount()),
          },
        ]
      : []),
    { icon: 'groups', label: 'Équipes fixes', value: String(this.fixedTeamCount()) },
  ]);

  /** Split settings of the session, as the preview reads them. */
  private readonly previewSettings = computed(() => {
    const session = this.session();
    return session
      ? {
          playersPerTeam: session.playersPerTeam,
          allowedTeamSizes: session.allowedTeamSizes,
          preferTargetTeamSize: session.preferTargetTeamSize,
          plateCount: session.plateCount,
        }
      : null;
  });

  /** Is there even a round to generate with the current headcount and settings? */
  private readonly hasPlayableRound = computed(() => {
    const settings = this.previewSettings();
    return !!settings && previewRound(this.presentParticipants().length, settings) !== null;
  });

  /** Only the latest round can be cancelled, as long as the session is open. */
  public readonly canCancelRound = computed(() => this.isSessionOpen() && !!this.currentRound());

  /** Number of the round « Lancer » would start. */
  public readonly nextRoundNumber = computed(() => (this.currentRound()?.roundNumber ?? 0) + 1);
  public readonly guidedStep = computed(() =>
    sessionGuidedStep({
      status: this.session()?.status ?? '',
      participantCount: this.presentParticipants().length,
      roundCount: this.rounds().length,
      ongoingMatchCount: this.ongoingMatchCount(),
    }),
  );

  public readonly canGenerateRound = computed(
    () =>
      this.isSessionOpen() &&
      this.presentParticipants().length > 0 &&
      this.ongoingMatchCount() === 0 &&
      this.hasPlayableRound(),
  );

  /** The matches of the current round that keep the next one from starting. */
  private readonly blockingMatches = computed(
    () =>
      this.currentRound()?.matches.filter(
        (match) => !match.isBye && match.status !== 'VALIDATED',
      ) ?? [],
  );

  /**
   * A player who left mid-match will never validate their score: the session stops there until the
   * admin corrects the score for them. Worth saying so.
   */
  private readonly goneFromBlockingMatches = computed(() => {
    const gone = new Map(
      (this.session()?.participants ?? [])
        .filter((participant) => participant.status === 'LEFT')
        .map((participant) => [participant.id, participant.name]),
    );

    const names = new Set<string>();
    for (const match of this.blockingMatches()) {
      for (const team of [match.teamA, match.teamB]) {
        for (const member of team?.members ?? []) {
          const name = gone.get(member.id);
          if (name) {
            names.add(name);
          }
        }
      }
    }
    return [...names];
  });

  /**
   * What the next round would give with the current headcount. Shown before the click: if the
   * configuration allows no match, the admin knows right away, and knows what to change.
   */
  public readonly nextRoundPreview = computed(() => {
    const settings = this.previewSettings();
    if (!settings || !this.canGenerateRound()) {
      return null;
    }
    return describeRoundPreview(this.presentParticipants().length, settings, 'present');
  });

  /** Explained under the action bar rather than leaving a greyed-out button without a reason. */
  public readonly generateBlockedReason = computed(() => {
    if (!this.isSessionOpen() || this.canGenerateRound()) {
      return null;
    }
    if (this.presentParticipants().length === 0) {
      return 'Inscrivez au moins un joueur pour générer un round.';
    }

    const gone = this.goneFromBlockingMatches();
    if (gone.length > 0) {
      const who = gone.join(' et ');
      const verb = gone.length > 1 ? 'sont parti(e)s' : 'est parti(e)';
      return `${who} ${verb} en cours de match. Corrigez le score de ce match (crayon sur sa ligne) pour débloquer le round suivant.`;
    }

    // No combination of sizes can form two teams: say it before the click, with what has to change.
    const settings = this.previewSettings();
    if (settings && !this.hasPlayableRound()) {
      return describeRoundPreview(this.presentParticipants().length, settings, 'present');
    }

    return 'Tous les matchs du round en cours doivent être validés avant de générer le suivant.';
  });

  /** These blocks call for an action from the admin, not just for patience. */
  public readonly generateBlockedIsAlert = computed(
    () =>
      this.goneFromBlockingMatches().length > 0 ||
      (this.presentParticipants().length > 0 && !this.hasPlayableRound()),
  );

  constructor() {
    // Registered from « Jouer mes matchs »: go and play once the check-in is back.
    effect(() => {
      if (this.playOnceRegistered() && this.adminParticipant()) {
        untracked(() => {
          this.playOnceRegistered.set(false);
          // No round yet: the player page would be empty, and the round is launched from here.
          if (!this.playMyMatchesDisabled()) {
            this.playMyMatches();
          }
        });
      }
    });

    // A refused check-in must not leave the request pending for a later, unrelated registration.
    effect(() => {
      if (this.checkinError()) {
        this.playOnceRegistered.set(false);
      }
    });

    // No more rounds to confirm once the session is closed or cancelled: its "don't ask again" is
    // dropped.
    effect(() => {
      const session = this.session();
      if (!session || !this.isSessionFinished()) {
        return;
      }
      const key = skipRoundConfirmationKey('training', session.code);
      if (key in this.localStorageData()) {
        this.store.dispatch(removeLocalStorageData({ key }));
      }
    });

    // What the page shows. A failed refresh keeps the last admin view on screen - the store keeps
    // its data on failure - and so does a public payload landing in the shared slot. The view is
    // only dropped when the store has nothing left, or holds another session.
    effect(() => {
      const session = this.sessionData();
      const sessionCode = this.sessionCode();
      const isAdminView =
        !!session && session.participants.every((participant) => 'code' in participant);

      untracked(() => {
        if (isAdminView && session.code === sessionCode) {
          this.adminView.set(session as TrainingSessionAdminDto);
        } else if (!session || session.code !== sessionCode) {
          this.adminView.set(null);
        }
      });
    });

    // `trainingAdminGuard` has already sent away anyone without a password: all that is left here is
    // loading the group the URL asks for.
    effect(() => {
      const trainingCode = this.trainingCode();
      const password = this.adminPassword();

      if (!trainingCode || !password) {
        return;
      }
      if (this.training()?.code !== trainingCode) {
        this.store.dispatch(connectTrainingAdministrator({ code: trainingCode, password }));
      }
    });

    // Loads the session and what goes with it, once the password is known.
    //
    // The guard is an instance field, not a comparison with the session in memory: coming back to
    // an already loaded session, it is still in the store while the socket has just been closed -
    // so everything does need to be reloaded and re-subscribed.
    effect(() => {
      const sessionCode = this.sessionCode();
      const password = this.adminPassword();

      if (!sessionCode || !password || this.loadedSessionCode === sessionCode) {
        return;
      }

      this.loadedSessionCode = sessionCode;
      this.reloadSession(sessionCode);
    });

    // The requested session could not be loaded. As long as something valid is still on screen
    // (brief network drop), the admin stays where they are - the toast is enough. Otherwise the
    // page has nothing to show: back to the group, from where the right session can be reopened.
    effect(() => {
      const sessionCode = this.sessionCode();
      const hasError = !!this.sessionError();
      const displayed = this.session();

      if (!sessionCode || !hasError || displayed?.code === sessionCode) {
        return;
      }
      untracked(() => this.backToTraining());
    });

    // The URL can name a session that belongs to another group: session codes are unique across the
    // whole application, nothing prevents pasting one that is not from here.
    effect(() => {
      const trainingCode = this.trainingCode();
      const session = this.session();

      if (!trainingCode || !session || session.code !== this.sessionCode()) {
        return;
      }
      // A server that does not say which group the session belongs to leaves nothing to decide on:
      // nobody is sent away on a guess.
      if (!session.trainingCode || session.trainingCode === trainingCode) {
        return;
      }

      untracked(() => {
        this.store.dispatch(
          addNotification({
            notification: {
              id: newId(),
              message: 'Séance introuvable pour ce groupe d’entraînement.',
              typeIcon: 'error',
              type: 'error',
              createdAt: Date.now(),
            },
          }),
        );
        this.backToTraining();
      });
    });

    // Websocket reconnection or return to the foreground: some broadcasts may have been missed.
    onResyncRequested(() => {
      const sessionCode = this.sessionCode();
      if (sessionCode) {
        this.reloadSession(sessionCode);
      }
    });
  }

  ngOnInit(): void {
    this.activatedRoute.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.trainingCode.set(params.get('trainingCode'));
      this.sessionCode.set(params.get('sessionCode'));
    });
    this.activatedRoute.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) =>
        this.highlightClose.set(
          params.get(SESSION_HIGHLIGHT_QUERY_PARAM) === SESSION_HIGHLIGHT_CLOSE,
        ),
      );
  }

  ngOnDestroy(): void {
    this.store.dispatch(leaveTrainingSession());
  }

  private reloadSession(sessionCode: string): void {
    this.store.dispatch(connectTrainingSessionAdministrator({ sessionCode }));
    this.store.dispatch(loadTrainingRounds({ sessionCode }));
    this.store.dispatch(loadTrainingLeaderboard({ sessionCode }));
  }

  // ========= Navigation =========

  /** Set once the admin asked to be registered from the explanation: play as soon as they are. */
  private readonly playOnceRegistered = signal(false);

  public playMyMatches(): void {
    const sessionCode = this.session()?.code;
    if (!sessionCode) {
      return;
    }
    const trainingCode = this.trainingCode();
    // The player page signs in with the club and member codes: the member, not the participant.
    const adminMemberCode = this.adminParticipant() ? this.adminMember()?.code : null;
    if (!trainingCode || !adminMemberCode) {
      this.explainNotAPlayer(sessionCode);
      return;
    }
    // The player page has no other way to link back: the public session hides its training code.
    this.router.navigate(
      [`/player/training/${trainingCode}/${adminMemberCode}/session/${sessionCode}`],
      { queryParams: { adminTraining: trainingCode } },
    );
  }

  /** The admin is not in the list of players: say why, and offer to register when possible. */
  private explainNotAPlayer(sessionCode: string): void {
    const adminMemberId = this.training()?.adminMemberId ?? null;
    openNotAPlayerPopup(this.dialog, this.overlay, {
      canRegister: !!adminMemberId,
      mobile: this.isMobile(),
    }).closed.subscribe((choice) => {
      if (choice === 'register' && adminMemberId) {
        this.playOnceRegistered.set(true);
        this.store.dispatch(checkinTrainingParticipant({ sessionCode, memberId: adminMemberId }));
      }
    });
  }

  private readonly teamsCard = viewChild(SessionTeams);
  private readonly teamsCardElement = viewChild('teamsCard', { read: ElementRef });
  private readonly leaderboardElement = viewChild('sessionLeaderboard', { read: ElementRef });
  private readonly isMobile = toSignal(
    this.breakpointObserver.observe(LEADERBOARD_MOBILE_QUERY).pipe(map((state) => state.matches)),
    { initialValue: this.breakpointObserver.isMatched(LEADERBOARD_MOBILE_QUERY) },
  );

  public backToTraining(): void {
    this.router.navigate([`/admin/training/${this.trainingCode()}`]);
  }

  /** The spectator screen of the session, in a new tab so that the admin page stays open. */
  public openSpectator(): void {
    const sessionCode = this.sessionCode();
    if (!sessionCode) {
      return;
    }
    const url = this.router.serializeUrl(
      this.router.createUrlTree(['/spectateur/training', sessionCode]),
    );
    window.open(url, '_blank', 'noopener');
  }

  // ========= Check-in =========

  public openCheckin(): void {
    const sessionCode = this.sessionCode();
    if (!sessionCode) {
      return;
    }

    const mobile = this.isMobile();
    this.dialog.open<void, TrainingCheckinPopupData>(TrainingCheckinPopup, {
      data: { sessionCode, mobile },
      ...(mobile
        ? {
            positionStrategy: this.overlay.position().global().bottom('0').width('100%'),
            panelClass: 'popup-sheet-panel',
          }
        : { panelClass: 'dialog-panel-large' }),
      backdropClass: 'dialog-backdrop-light',
      disableClose: false,
    });
  }

  /** From the guided card: pick the player to remove, then confirm. */
  public removePlayer(): void {
    openRemovePlayerPopup(this.dialog, this.overlay, {
      participants: this.presentParticipants(),
      lockedIds: this.fixedTeamMemberIds(),
      mobile: this.isMobile(),
    }).closed.subscribe((participant) => {
      if (participant) {
        this.markParticipantLeft(participant);
      }
    });
  }

  private markParticipantLeft(participant: TrainingParticipantAdminDto): void {
    const sessionCode = this.sessionCode();
    if (!sessionCode) {
      return;
    }

    // Before the first round nothing was played: the player is simply taken off the list.
    const data: ConfirmationData =
      this.rounds().length === 0
        ? {
            title: `Retirer ${participant.name} ?`,
            message: `${participant.name} sera simplement enlevé(e) de la liste des joueurs.`,
            confirmLabel: `Oui, retirer ${participant.name}`,
            cancelLabel: 'Non, revenir en arrière',
            stacked: true,
          }
        : {
            title: 'Marquer comme parti',
            message: `${participant.name} ne sera plus apparié(e) aux prochains rounds. Ses résultats restent au classement de la séance.`,
            confirmLabel: 'Oui, marquer comme parti',
            cancelLabel: 'Non, revenir en arrière',
            stacked: true,
          };

    openConfirmation(this.dialog, this.overlay, data, this.isMobile()).closed.subscribe(
      (confirmed) => {
        if (confirmed) {
          this.store.dispatch(
            removeTrainingParticipant({ sessionCode, participantId: participant.id }),
          );
        }
      },
    );
  }

  // ========= Teams =========

  public createTeam(creation: TrainingTeamCreation): void {
    const sessionCode = this.sessionCode();
    if (!sessionCode) {
      return;
    }
    this.store.dispatch(
      createTrainingTeam({
        sessionCode,
        participantIds: creation.participantIds,
        name: creation.name,
      }),
    );
  }

  public dissolveTeam(team: TrainingTeamDto): void {
    const sessionCode = this.sessionCode();
    if (!sessionCode) {
      return;
    }

    const data: ConfirmationData = {
      title: "Dissoudre l'équipe",
      message: `${teamLabel(team)} ne jouera plus ensemble. Les joueurs seront appariés individuellement aux prochains rounds.`,
      confirmLabel: 'Dissoudre',
    };

    openConfirmation(this.dialog, this.overlay, data, this.isMobile()).closed.subscribe(
      (confirmed) => {
        if (confirmed) {
          this.store.dispatch(dissolveTrainingTeam({ sessionCode, teamId: team.id }));
        }
      },
    );
  }

  // ========= Rounds and scores =========

  public generateRound(): void {
    const sessionCode = this.sessionCode();
    if (!sessionCode || this.generateRoundLoading() || this.isConfirmingRound) {
      return;
    }
    if (isRoundConfirmationSkipped(this.localStorageData(), 'training', sessionCode, Date.now())) {
      this.store.dispatch(generateTrainingRound({ sessionCode }));
      return;
    }

    const data: ConfirmationData = {
      ...buildTrainingRoundConfirmation(),
      onDontAskAgain: () =>
        this.store.dispatch(
          setLocalStorageData({
            key: skipRoundConfirmationKey('training', sessionCode),
            value: Date.now(),
          }),
        ),
    };

    this.isConfirmingRound = true;
    openConfirmation(this.dialog, this.overlay, data, this.isMobile()).closed.subscribe(
      (confirmed) => {
        this.isConfirmingRound = false;
        if (confirmed) {
          this.store.dispatch(generateTrainingRound({ sessionCode }));
        }
      },
    );
  }

  /** The latest round goes away; the scores already entered in it are lost, which is said. */
  public cancelRound(): void {
    const sessionCode = this.sessionCode();
    const round = this.currentRound();
    if (!sessionCode || !round || this.cancelRoundLoading() || this.isConfirmingCancel) {
      return;
    }

    const begunCount = round.matches.filter(
      (match) => !match.isBye && match.status !== 'PENDING',
    ).length;
    const data: ConfirmationData = {
      title: `Annuler le round ${round.roundNumber} ?`,
      message: 'Voici ce qui va se passer :',
      points: [
        `Le round ${round.roundNumber} est supprimé.`,
        round.roundNumber > 1
          ? `Le round ${round.roundNumber - 1} redevient le round en cours : ses scores validés sont conservés et modifiables.`
          : 'La séance revient avant le premier round.',
        'Vous pourrez ensuite lancer un nouveau round.',
      ],
      notice:
        begunCount > 0
          ? `${begunCount} ${begunCount > 1 ? 'matchs ont commencé' : 'match a commencé'} : ${begunCount > 1 ? 'leurs scores seront perdus' : 'son score sera perdu'}.`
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
          this.store.dispatch(
            cancelTrainingRound({ sessionCode, confirmLoseScores: begunCount > 0 }),
          );
        }
      },
    );
  }

  public updateScore(update: ScoreUpdate): void {
    const sessionCode = this.sessionCode();
    if (!sessionCode) {
      return;
    }
    this.store.dispatch(
      adminUpdateTrainingScore({
        sessionCode,
        matchId: update.matchId,
        scoreA: update.scoreA,
        scoreB: update.scoreB,
      }),
    );
  }

  public openClubLeaderboard(): void {
    const sessionCode = this.sessionCode();
    if (!sessionCode) {
      return;
    }
    this.store.dispatch(loadTrainingClubLeaderboard({ sessionCode }));
    this.dialog.open<void, LeaderboardPopupData>(LeaderboardPopup, {
      data: { scope: 'club', highlightedId: this.adminParticipant()?.memberId ?? null },
      ...leaderboardDialogPlacement(
        this.overlay,
        this.breakpointObserver.isMatched(LEADERBOARD_MOBILE_QUERY),
        'dialog-panel',
      ),
    });
  }

  public closeSession(): void {
    const sessionCode = this.sessionCode();
    if (!sessionCode) {
      return;
    }

    const endedCount = this.endedMatchCount();
    // Only said when some scores wait: closing validates them, nothing to announce otherwise.
    const pendingValidation =
      endedCount > 0
        ? [
            `${endedCount} score${endedCount > 1 ? 's' : ''} en attente de validation ${
              endedCount > 1 ? 'seront validés' : 'sera validé'
            } automatiquement.`,
          ]
        : [];
    const data: ConfirmationData = {
      title: 'Clôturer la séance ?',
      message: 'Voici ce qui va se passer :',
      points: [
        ...pendingValidation,
        'Plus aucun joueur ne pourra être inscrit.',
        'Le classement de la séance sera figé.',
      ],
      stacked: true,
      cancelLabel: 'Non, revenir en arrière',
      confirmLabel: 'Oui, clôturer la séance',
    };

    openConfirmation(this.dialog, this.overlay, data, this.isMobile()).closed.subscribe(
      (confirmed) => {
        if (confirmed) {
          this.store.dispatch(closeTrainingSession({ sessionCode }));
        }
      },
    );
  }

  /** From the guided card: open the creation of a fixed team, where the teams are. */
  public manageTeams(): void {
    this.teamsCard()?.openCreation();
    this.teamsCardElement()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** From the guided card of a finished session: jump to its ranking. */
  public showSessionRanking(): void {
    this.leaderboardElement()?.nativeElement.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }
}
