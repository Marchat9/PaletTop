import { Dialog } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnDestroy } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import {
  combineLatest,
  distinctUntilChanged,
  filter,
  first,
  map,
  pairwise,
  skip,
  skipWhile,
} from 'rxjs';
import {
  SuperAdminSessionCancelData,
  SuperAdminSessionCancelPopupComponent,
} from 'src/app/modales/super-admin-session-cancel-popup/super-admin-session-cancel-popup';
import {
  SuperAdminSessionForceCloseData,
  SuperAdminSessionForceClosePopupComponent,
} from 'src/app/modales/super-admin-session-force-close-popup/super-admin-session-force-close-popup';
import {
  RestoredSessionStatus,
  SuperAdminSessionRestoreData,
  SuperAdminSessionRestorePopupComponent,
} from 'src/app/modales/super-admin-session-restore-popup/super-admin-session-restore-popup';
import { Nullable } from 'src/app/models/nullable.model';
import {
  SuperAdminTrainingSessionDetailDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import { BackLink } from 'src/app/shared/back-link/back-link';
import { Button } from 'src/app/shared/button/button';
import { DetailTab, DetailTabsComponent } from 'src/app/shared/detail-tabs/detail-tabs';
import { InlineNotice } from 'src/app/shared/inline-notice/inline-notice';
import { PageState } from 'src/app/shared/page-state/page-state';
import {
  cancelSuperAdminSession,
  clearSuperAdminTrainingDetail,
  clearSuperAdminTrainingSessionDetail,
  dismissSuperAdminSessionActionError,
  forceCloseSuperAdminSession,
  loadSuperAdminTrainingRanking,
  loadSuperAdminTrainingSessionDetail,
  loadSuperAdminTrainingTab,
  restoreSuperAdminSession,
  SuperAdminTrainingTab,
} from 'src/app/store/superadmin-training-detail/superadmin-training-detail.actions';
import {
  selectSuperAdminTrainingMembers,
  selectSuperAdminTrainingOverview,
  selectSuperAdminTrainingRanking,
  selectSuperAdminTrainingRankingSessionId,
  selectSuperAdminTrainingSelectedSession,
  selectSuperAdminTrainingSelectedSessionId,
  selectSuperAdminTrainingSessionAction,
  selectSuperAdminTrainingSessions,
} from 'src/app/store/superadmin-training-detail/superadmin-training-detail.selectors';
import { clearSuperAdminSession } from 'src/app/store/superadmin/superadmin.actions';
import { PendingMatchesStrategy } from 'src/app/store/training/training.models';
import { isNavigatingWithinSuperAdmin } from 'src/app/utils/super-admin-session.util';
import { TrainingMatchesTabComponent } from './components/training-matches-tab/training-matches-tab';
import { TrainingMembersTabComponent } from './components/training-members-tab/training-members-tab';
import { TrainingOverviewTabComponent } from './components/training-overview-tab/training-overview-tab';
import { TrainingRankingTabComponent } from './components/training-ranking-tab/training-ranking-tab';
import { TrainingSessionsTabComponent } from './components/training-sessions-tab/training-sessions-tab';
import { currentRound, forceClosePendingSummary } from './super-admin-training.utils';

const DIALOG_OPTIONS = {
  panelClass: 'dialog-panel',
  backdropClass: 'dialog-backdrop-light',
} as const;

const TAB_QUERY_PARAM = 'tab';
const DEFAULT_TAB: PageTab = 'overview';
/** The "Matches" tab has no request of its own: it reads the sessions list and one session. */
type PageTab = SuperAdminTrainingTab | 'matches';
const TAB_IDS: PageTab[] = ['overview', 'sessions', 'matches', 'members', 'ranking'];

function toTab(value: string | null): PageTab {
  return TAB_IDS.find((tab) => tab === value) ?? DEFAULT_TAB;
}

/** The open session of a session list: its detail is shown in the "Sessions" tab. */
function openSessionId(sessions: Nullable<SuperAdminTrainingSessionRowDto[]>): Nullable<string> {
  return sessions?.find((session) => session.status === 'OPEN')?.id ?? null;
}

/**
 * Super-admin page of one training, its tabs loaded on first opening. The session actions
 * (force-close, cancel, restore) are confirmed in a popup, then run through the store.
 */
@Component({
  selector: 'app-super-admin-training-page',
  imports: [
    BackLink,
    Button,
    DatePipe,
    DetailTabsComponent,
    InlineNotice,
    PageState,
    TrainingMatchesTabComponent,
    TrainingMembersTabComponent,
    TrainingOverviewTabComponent,
    TrainingRankingTabComponent,
    TrainingSessionsTabComponent,
  ],
  templateUrl: './super-admin-training-page.html',
  styleUrl: './super-admin-training-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperAdminTrainingPageComponent implements OnDestroy {
  private readonly store = inject(Store);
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

  public readonly overview = this.store.selectSignal(selectSuperAdminTrainingOverview);
  public readonly sessions = this.store.selectSignal(selectSuperAdminTrainingSessions);
  public readonly members = this.store.selectSignal(selectSuperAdminTrainingMembers);
  public readonly ranking = this.store.selectSignal(selectSuperAdminTrainingRanking);
  public readonly rankingSessionId = this.store.selectSignal(
    selectSuperAdminTrainingRankingSessionId,
  );
  public readonly selectedSession = this.store.selectSignal(
    selectSuperAdminTrainingSelectedSession,
  );
  public readonly selectedSessionId = this.store.selectSignal(
    selectSuperAdminTrainingSelectedSessionId,
  );
  public readonly sessionAction = this.store.selectSignal(selectSuperAdminTrainingSessionAction);

  private readonly training = computed(() => this.overview().data);
  public readonly sessionRows = computed(() => this.sessions().data ?? []);

  public readonly tabs = computed<DetailTab[]>(() => {
    const training = this.training();
    return [
      { id: 'overview', label: "Vue d'ensemble" },
      {
        id: 'sessions',
        label: training
          ? `Sessions (${training.sessionsCount + training.cancelledSessionsCount})`
          : 'Sessions',
      },
      { id: 'matches', label: 'Matchs' },
      { id: 'members', label: training ? `Membres (${training.membersCount})` : 'Membres' },
      { id: 'ranking', label: 'Classement' },
    ];
  });

  constructor() {
    // A new training in the same page: the previous one's tabs must not show meanwhile.
    this.id$
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.store.dispatch(clearSuperAdminTrainingDetail()));

    combineLatest([this.id$, this.tab$.pipe(map(toTab))])
      .pipe(takeUntilDestroyed())
      .subscribe(([id, tab]) => {
        // The header always shows the overview, whatever tab is open.
        if (tab !== 'overview') {
          this.store.dispatch(loadSuperAdminTrainingTab({ id, tab: 'overview', force: false }));
        }
        // The ranking and the matches pick their session among the sessions of the training.
        if (tab === 'ranking' || tab === 'matches') {
          this.store.dispatch(loadSuperAdminTrainingTab({ id, tab: 'sessions', force: false }));
        }
        if (tab !== 'matches') {
          this.store.dispatch(loadSuperAdminTrainingTab({ id, tab, force: false }));
        }
      });

    // The error of a session action belongs to the tab it was run from.
    this.tab$
      .pipe(map(toTab), distinctUntilChanged(), skip(1), takeUntilDestroyed())
      .subscribe(() => this.store.dispatch(dismissSuperAdminSessionActionError()));

    // The open session's rounds are shown in the "Sessions" tab: follow the open session. The
    // "Matches" tab picks the session it shows itself.
    this.store
      .select(selectSuperAdminTrainingSessions)
      .pipe(
        map((sessions) => openSessionId(sessions.data)),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((sessionId) => {
        if (this.activeTab() === 'matches') {
          return;
        }
        if (sessionId) {
          this.store.dispatch(loadSuperAdminTrainingSessionDetail({ sessionId }));
        } else if (this.selectedSessionId()) {
          this.store.dispatch(clearSuperAdminTrainingSessionDetail());
        }
      });

    // The "Matches" tab shows the session picked there, or by default the open one, else the most
    // recent: once the sessions are known, and again when the tab is opened.
    combineLatest([this.tab$.pipe(map(toTab)), this.store.select(selectSuperAdminTrainingSessions)])
      .pipe(takeUntilDestroyed())
      .subscribe(([tab, sessions]) => {
        const rows = sessions.data;
        if (tab !== 'matches' || !rows?.length) {
          return;
        }
        const current = this.selectedSessionId();
        const target = rows.some((row) => row.id === current)
          ? current
          : (openSessionId(rows) ?? rows[0].id);
        if (target && target !== current) {
          this.store.dispatch(loadSuperAdminTrainingSessionDetail({ sessionId: target }));
        }
      });

    // Leaving the "Matches" tab gives the "Sessions" tab its open session's detail back.
    this.tab$
      .pipe(map(toTab), distinctUntilChanged(), pairwise(), takeUntilDestroyed())
      .subscribe(([previous, tab]) => {
        if (previous === 'matches' && tab !== 'matches') {
          this.followOpenSession();
        }
      });
  }

  ngOnDestroy(): void {
    this.store.dispatch(clearSuperAdminTrainingDetail());
    // Back to the list keeps the password: only leaving the super-admin area wipes it.
    if (!isNavigatingWithinSuperAdmin(this.router)) {
      this.store.dispatch(clearSuperAdminSession());
    }
  }

  refresh(): void {
    const tab = this.activeTab();
    // The header (name, counts) comes from the overview: refresh it too.
    if (tab !== 'overview') {
      this.reload('overview');
    }
    // The session selects of the ranking and the matches read the sessions list.
    if (tab === 'ranking' || tab === 'matches') {
      this.reload('sessions');
    }
    if (tab !== 'matches') {
      this.reload(tab);
    }
    const sessionId = this.selectedSessionId();
    if ((tab === 'sessions' || tab === 'matches') && sessionId) {
      this.store.dispatch(loadSuperAdminTrainingSessionDetail({ sessionId }));
    }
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

  openSessionSpectator(sessionCode: string): void {
    const url = this.router.serializeUrl(
      this.router.createUrlTree(['/spectateur/training', sessionCode]),
    );
    window.open(url, '_blank', 'noopener');
  }

  /** The "Matches" tab shows the session selected in the store: select this one, then go there. */
  onMatchesRequested(session: SuperAdminTrainingSessionRowDto): void {
    this.store.dispatch(loadSuperAdminTrainingSessionDetail({ sessionId: session.id }));
    this.onTabChange('matches');
  }

  onMatchesSessionChange(sessionId: string): void {
    this.store.dispatch(loadSuperAdminTrainingSessionDetail({ sessionId }));
  }

  onRankingSessionChange(sessionId: Nullable<string>): void {
    this.store.dispatch(loadSuperAdminTrainingRanking({ id: this.id(), sessionId }));
  }

  onForceCloseRequested(session: SuperAdminTrainingSessionRowDto): void {
    const selected = this.selectedSession().data;
    if (selected?.session.id === session.id) {
      this.openForceCloseDialog(session, selected);
      return;
    }
    // Only the open session block's detail is loaded: fetch this session's first, so the popup
    // names its round and what is pending, then give the open session block its detail back.
    this.store.dispatch(loadSuperAdminTrainingSessionDetail({ sessionId: session.id }));
    combineLatest([
      this.store.select(selectSuperAdminTrainingSelectedSessionId),
      this.store.select(selectSuperAdminTrainingSelectedSession),
    ])
      .pipe(
        // Until the request is in the store, the selection still is the open session's.
        skipWhile(([sessionId]) => sessionId !== session.id),
        filter(
          ([sessionId, block]) =>
            sessionId !== session.id ||
            block.error !== null ||
            (!block.isLoading && block.data?.session.id === session.id),
        ),
        first(),
      )
      .subscribe(([sessionId, block]) => {
        const detail = sessionId === session.id ? block.data : null;
        this.openForceCloseDialog(session, detail?.session.id === session.id ? detail : null);
        this.followOpenSession();
      });
  }

  private openForceCloseDialog(
    session: SuperAdminTrainingSessionRowDto,
    detail: Nullable<SuperAdminTrainingSessionDetailDto>,
  ): void {
    const data: SuperAdminSessionForceCloseData = {
      sessionCode: session.code,
      pendingSummary: forceClosePendingSummary(detail),
      roundNumber: currentRound(detail)?.roundNumber ?? null,
    };
    this.dialog
      .open<PendingMatchesStrategy>(SuperAdminSessionForceClosePopupComponent, {
        data,
        ...DIALOG_OPTIONS,
      })
      .closed.pipe(first())
      .subscribe((pendingMatches) => {
        if (pendingMatches) {
          this.store.dispatch(
            forceCloseSuperAdminSession({ sessionId: session.id, pendingMatches }),
          );
        }
      });
  }

  /** The detail shown is the open session's, as the "Sessions" tab expects. */
  private followOpenSession(): void {
    const sessionId = openSessionId(this.sessions().data);
    if (sessionId) {
      this.store.dispatch(loadSuperAdminTrainingSessionDetail({ sessionId }));
    } else {
      this.store.dispatch(clearSuperAdminTrainingSessionDetail());
    }
  }

  onCancelRequested(session: SuperAdminTrainingSessionRowDto): void {
    const data: SuperAdminSessionCancelData = { sessionCode: session.code };
    this.dialog
      .open<string>(SuperAdminSessionCancelPopupComponent, { data, ...DIALOG_OPTIONS })
      .closed.pipe(first())
      .subscribe((confirmationCode) => {
        if (confirmationCode) {
          this.store.dispatch(cancelSuperAdminSession({ sessionId: session.id, confirmationCode }));
        }
      });
  }

  onRestoreRequested(session: SuperAdminTrainingSessionRowDto): void {
    const targetStatus = this.restoreTarget(session);
    if (!targetStatus) return;
    const data: SuperAdminSessionRestoreData = {
      sessionCode: session.code,
      trainingName: this.training()?.name ?? null,
      sessionDate: session.date,
      closedAt: session.closedAt ?? session.date,
      targetStatus,
    };
    this.dialog
      .open<true>(SuperAdminSessionRestorePopupComponent, { data, ...DIALOG_OPTIONS })
      .closed.pipe(first())
      .subscribe((confirmed) => {
        if (confirmed) {
          this.store.dispatch(restoreSuperAdminSession({ sessionId: session.id }));
        }
      });
  }

  /** The status the restore gives back, read from the row; none for a session not cancelled. */
  private restoreTarget(session: SuperAdminTrainingSessionRowDto): Nullable<RestoredSessionStatus> {
    switch (session.restoreStatus) {
      case 'OPEN':
      case 'CLOSED':
        return session.restoreStatus;
      default:
        return null;
    }
  }

  private reload(tab: SuperAdminTrainingTab): void {
    this.store.dispatch(loadSuperAdminTrainingTab({ id: this.id(), tab, force: true }));
  }
}
