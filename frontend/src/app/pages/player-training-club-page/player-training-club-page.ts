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
import { Dialog } from '@angular/cdk/dialog';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { openTrainingNotRegisteredPopup } from 'src/app/modales/training-not-registered-popup/training-not-registered-popup';
import { Button } from 'src/app/shared/button/button';
import { PageState } from 'src/app/shared/page-state/page-state';
import {
  loadMoreTrainingClubSessions,
  loadTrainingClubView,
} from 'src/app/store/training/training.actions';
import { isClubViewOf, TrainingClubViewSessionDto } from 'src/app/store/training/training.models';
import {
  selectClubRanking,
  selectClubRankingLoading,
  selectMemberStats,
  selectTrainingClubView,
  selectTrainingClubViewError,
  selectTrainingClubViewIsLoading,
  selectTrainingClubViewMoreError,
  selectTrainingClubViewMoreLoading,
  selectTrainingClubViewOwner,
} from 'src/app/store/training/training.selectors';
import {
  loadClubMemberRanking,
  loadClubMemberStats,
} from 'src/app/store/training/training.stats.actions';
import { trainingSessionLabel } from 'src/app/utils/training-session-label.util';
import { TrainingClubHero } from './components/training-club-hero/training-club-hero';
import { TrainingClubHistory } from './components/training-club-history/training-club-history';
import { TrainingClubOpenSession } from './components/training-club-open-session/training-club-open-session';
import { TrainingClubRanking } from './components/training-club-ranking/training-club-ranking';

/** A view loaded this recently (by the sign-in popup) is shown as is, not asked again. */
const FRESH_CLUB_VIEW_MS = 30_000;

/** Open sessions shown before the player asks for the others. */
const VISIBLE_OPEN_SESSIONS = 3;

type ClubTab = 'sessions' | 'ranking';

/** A player's club: where they stand, the sessions they can join, their history and the ranking. */
@Component({
  selector: 'app-player-training-club-page',
  imports: [
    Button,
    PageState,
    TrainingClubHero,
    TrainingClubHistory,
    TrainingClubOpenSession,
    TrainingClubRanking,
  ],
  templateUrl: './player-training-club-page.html',
  styleUrl: './player-training-club-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerTrainingClubPage implements OnInit {
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(Dialog);
  private readonly router = inject(Router);
  private readonly store = inject(Store);

  private readonly clubCode = signal<string | null>(null);
  private readonly memberCode = signal<string | null>(null);

  // Selects
  public readonly view = this.store.selectSignal(selectTrainingClubView);
  public readonly isLoading = this.store.selectSignal(selectTrainingClubViewIsLoading);
  public readonly error = this.store.selectSignal(selectTrainingClubViewError);
  public readonly isLoadingMore = this.store.selectSignal(selectTrainingClubViewMoreLoading);
  public readonly loadMoreError = this.store.selectSignal(selectTrainingClubViewMoreError);
  private readonly owner = this.store.selectSignal(selectTrainingClubViewOwner);
  private readonly memberStats = this.store.selectSignal(selectMemberStats);
  public readonly ranking = this.store.selectSignal(selectClubRanking);
  public readonly rankingLoading = this.store.selectSignal(selectClubRankingLoading);

  // State
  public readonly tab = signal<ClubTab>('sessions');
  public readonly openExpanded = signal(false);
  /** Past sessions a page brings: the size of the first page the server sent. */
  public readonly pageSize = signal(0);

  // Compute
  /** The statistics are those of the player of this view: the slice is shared with other pages. */
  public readonly stats = computed(() => {
    const stats = this.memberStats();
    return stats && stats.memberId === this.view()?.memberId ? stats : null;
  });
  public readonly openSessions = computed<TrainingClubViewSessionDto[]>(() =>
    (this.view()?.sessions ?? []).filter((session) => session.status === 'OPEN'),
  );
  public readonly visibleOpenSessions = computed<TrainingClubViewSessionDto[]>(() =>
    this.openExpanded() ? this.openSessions() : this.openSessions().slice(0, VISIBLE_OPEN_SESSIONS),
  );
  public readonly hiddenOpenCount = computed(
    () => this.openSessions().length - VISIBLE_OPEN_SESSIONS,
  );
  public readonly pastSessions = computed<TrainingClubViewSessionDto[]>(() =>
    (this.view()?.sessions ?? []).filter((session) => session.status !== 'OPEN'),
  );
  public readonly openToggleLabel = computed(() => {
    const hidden = this.hiddenOpenCount();
    return this.openExpanded()
      ? 'Masquer les autres séances ouvertes'
      : `Voir ${hidden === 1 ? "l'autre séance ouverte" : `les ${hidden} autres séances ouvertes`}`;
  });

  /** A session the player tried to join without being registered: the view is asked again. */
  private readonly pendingJoin = signal<TrainingClubViewSessionDto | null>(null);

  constructor() {
    // The admin may have registered the player since the page was loaded: the answer to a join
    // attempt comes from a fresh view, so that no refresh is needed.
    effect(() => {
      const pending = this.pendingJoin();
      if (!pending || this.isLoading()) {
        return;
      }
      const session = this.view()?.sessions.find((candidate) => candidate.code === pending.code);
      untracked(() => {
        this.pendingJoin.set(null);
        if (session) {
          this.join(session, true);
        }
      });
    });

    // The first page tells how many sessions a page holds; the following ones do not change it.
    effect(() => {
      const loaded = this.pastSessions().length;
      untracked(() => {
        if (this.pageSize() === 0 && loaded > 0) {
          this.pageSize.set(loaded);
        }
      });
    });
  }

  ngOnInit(): void {
    this.activatedRoute.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const clubCode = params.get('clubCode');
      const memberCode = params.get('memberCode');
      if (!clubCode || !memberCode) {
        this.retypeCodes();
        return;
      }
      this.clubCode.set(clubCode);
      this.memberCode.set(memberCode);
      this.pageSize.set(0);
      if (!this.hasFreshView(clubCode, memberCode)) {
        this.store.dispatch(loadTrainingClubView({ clubCode, memberCode }));
      }
      this.store.dispatch(loadClubMemberStats({ clubCode, memberCode }));
      this.store.dispatch(loadClubMemberRanking({ clubCode, memberCode }));
    });
  }

  /** The popup has just loaded this member's view: asking again would only spend the IP quota. */
  private hasFreshView(clubCode: string, memberCode: string): boolean {
    const owner = this.owner();
    if (!owner || !isClubViewOf(owner, clubCode, memberCode)) {
      return false;
    }
    return (
      !!this.view() &&
      !this.isLoading() &&
      !this.error() &&
      Date.now() - owner.loadedAt < FRESH_CLUB_VIEW_MS
    );
  }

  // ========= Actions =========

  public retypeCodes(): void {
    this.router.navigate(['/player/training']);
  }

  public showTab(tab: ClubTab): void {
    this.tab.set(tab);
  }

  public toggleOpenSessions(): void {
    this.openExpanded.update((expanded) => !expanded);
  }

  public join(session: TrainingClubViewSessionDto, isFresh = false): void {
    if (!session.participated) {
      if (!isFresh) {
        this.pendingJoin.set(session);
        this.store.dispatch(
          loadTrainingClubView({ clubCode: this.clubCode()!, memberCode: this.memberCode()! }),
        );
        return;
      }
      openTrainingNotRegisteredPopup(this.dialog, { sessionLabel: trainingSessionLabel(session) });
      return;
    }
    this.openMatches(session);
  }

  /** The live page of a session, which anyone may follow: its leaderboard and its matches. */
  public watch(session: TrainingClubViewSessionDto): void {
    this.router.navigate(['/spectateur/training', session.code]);
  }

  /** The ranking of a session is the one its spectator page shows. */
  public openRanking(session: TrainingClubViewSessionDto): void {
    this.watch(session);
  }

  /** The player's own page of a session: their matches and their code in it. */
  public openMatches(session: TrainingClubViewSessionDto): void {
    this.router.navigate([
      '/player/training',
      this.clubCode(),
      this.memberCode(),
      'session',
      session.code,
    ]);
  }

  public openStats(): void {
    this.router.navigate(['/player/training', this.clubCode(), this.memberCode(), 'stats']);
  }

  public loadMore(): void {
    this.store.dispatch(
      loadMoreTrainingClubSessions({ clubCode: this.clubCode()!, memberCode: this.memberCode()! }),
    );
  }

  public changeSeason(seasonId: string): void {
    this.store.dispatch(
      loadClubMemberRanking({
        clubCode: this.clubCode()!,
        memberCode: this.memberCode()!,
        seasonId,
      }),
    );
  }
}
