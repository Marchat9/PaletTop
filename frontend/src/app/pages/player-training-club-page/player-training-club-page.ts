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
import { loadTrainingClubView } from 'src/app/store/training/training.actions';
import { isClubViewOf, TrainingClubViewSessionDto } from 'src/app/store/training/training.models';
import {
  selectTrainingClubView,
  selectTrainingClubViewError,
  selectTrainingClubViewIsLoading,
  selectTrainingClubViewOwner,
} from 'src/app/store/training/training.selectors';
import { trainingSessionLabel } from 'src/app/utils/training-session-label.util';
import { TrainingClubHistory } from './components/training-club-history/training-club-history';
import { TrainingClubOpenSession } from './components/training-club-open-session/training-club-open-session';

/** A view loaded this recently (by the sign-in popup) is shown as is, not asked again. */
const FRESH_CLUB_VIEW_MS = 30_000;

/** A player's club: the sessions they can join, their history and their statistics. */
@Component({
  selector: 'app-player-training-club-page',
  imports: [Button, PageState, TrainingClubHistory, TrainingClubOpenSession],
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
  private readonly owner = this.store.selectSignal(selectTrainingClubViewOwner);

  // Compute
  public readonly openSessions = computed<TrainingClubViewSessionDto[]>(() =>
    (this.view()?.sessions ?? []).filter((session) => session.status === 'OPEN'),
  );
  public readonly pastSessions = computed<TrainingClubViewSessionDto[]>(() =>
    (this.view()?.sessions ?? []).filter((session) => session.status !== 'OPEN'),
  );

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
      if (!this.hasFreshView(clubCode, memberCode)) {
        this.store.dispatch(loadTrainingClubView({ clubCode, memberCode }));
      }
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
}
