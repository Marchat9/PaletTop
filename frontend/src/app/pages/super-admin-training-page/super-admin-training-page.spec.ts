import { Dialog } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  Navigation,
  ParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { SuperAdminSessionCancelPopupComponent } from 'src/app/modales/super-admin-session-cancel-popup/super-admin-session-cancel-popup';
import { SuperAdminSessionForceClosePopupComponent } from 'src/app/modales/super-admin-session-force-close-popup/super-admin-session-force-close-popup';
import { SuperAdminSessionRestorePopupComponent } from 'src/app/modales/super-admin-session-restore-popup/super-admin-session-restore-popup';
import {
  SuperAdminTrainingOverviewDto,
  SuperAdminTrainingSessionDetailDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import {
  cancelSuperAdminSession,
  clearSuperAdminTrainingDetail,
  dismissSuperAdminSessionActionError,
  forceCloseSuperAdminSession,
  loadSuperAdminTrainingRanking,
  loadSuperAdminTrainingSessionDetail,
  loadSuperAdminTrainingTab,
  restoreSuperAdminSession,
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
import { TrainingSessionStatus } from 'src/app/store/training/training.models';
import { SuperAdminTrainingPageComponent } from './super-admin-training-page';

const EMPTY_BLOCK = { data: null, isLoading: false, error: null };

/** Query params of the page under test. */
interface PageQueryParams {
  tab?: string;
}

function row(
  id: string,
  status: TrainingSessionStatus,
  overrides: Partial<SuperAdminTrainingSessionRowDto> = {},
): SuperAdminTrainingSessionRowDto {
  return {
    id,
    code: `S${id}`,
    date: '2026-11-30T18:00:00.000Z',
    status,
    closedAt: null,
    closedBy: null,
    participantsCount: 8,
    roundsCount: 3,
    validatedMatchesCount: 6,
    lastActivityAt: null,
    restoreStatus: null,
    ...overrides,
  };
}

/** An open session whose round 3 has one unvalidated and one unscored match. */
const OPEN_DETAIL = {
  session: { id: 's1', participants: [] },
  rounds: [
    {
      id: 'r3',
      roundNumber: 3,
      status: 'OPEN',
      matches: [
        { id: 'm1', status: 'VALIDATED', isBye: false },
        { id: 'm2', status: 'ENDED', isBye: false },
        { id: 'm3', status: 'PENDING', isBye: false },
      ],
    },
  ],
  hasUnvalidatedMatchInLastRound: true,
} as unknown as SuperAdminTrainingSessionDetailDto;

function setup(queryParams: PageQueryParams = {}, dialogResult: unknown = undefined) {
  const dialog = {
    open: vi.fn((): { closed: Observable<unknown> } => ({ closed: of(dialogResult) })),
  };
  const paramMap = new BehaviorSubject<ParamMap>(convertToParamMap({ id: 't1' }));
  const queryParamMap = new BehaviorSubject<ParamMap>(convertToParamMap(queryParams));
  const activatedRoute = { paramMap, queryParamMap } as unknown as ActivatedRoute;

  TestBed.configureTestingModule({
    imports: [SuperAdminTrainingPageComponent],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: activatedRoute },
      { provide: Dialog, useValue: dialog },
      provideMockStore({
        selectors: [
          ...[
            selectSuperAdminTrainingOverview,
            selectSuperAdminTrainingSessions,
            selectSuperAdminTrainingMembers,
            selectSuperAdminTrainingRanking,
            selectSuperAdminTrainingSelectedSession,
          ].map((selector) => ({ selector, value: EMPTY_BLOCK })),
          { selector: selectSuperAdminTrainingRankingSessionId, value: null },
          { selector: selectSuperAdminTrainingSelectedSessionId, value: null },
          {
            selector: selectSuperAdminTrainingSessionAction,
            value: { isLoading: false, error: null },
          },
        ],
      }),
    ],
  });

  const store = TestBed.inject(MockStore);
  const dispatchSpy = vi.spyOn(store, 'dispatch');
  const fixture = TestBed.createComponent(SuperAdminTrainingPageComponent);
  fixture.detectChanges();
  const router = TestBed.inject(Router);
  return {
    fixture,
    component: fixture.componentInstance,
    store,
    dispatchSpy,
    dialog,
    paramMap,
    queryParamMap,
    router,
  };
}

/** Destroys the page while a navigation towards the given url is in progress. */
function destroyWhileNavigatingTo(
  { fixture, router }: { fixture: { destroy: () => void }; router: Router },
  url: string,
): void {
  const tree = router.parseUrl(url);
  vi.spyOn(router, 'currentNavigation').mockReturnValue({
    finalUrl: tree,
    extractedUrl: tree,
  } as Navigation);
  fixture.destroy();
}

describe('SuperAdminTrainingPageComponent', () => {
  it('defaults to the overview tab and falls back to it on an unknown tab', () => {
    expect(setup().component.activeTab()).toBe('overview');
    TestBed.resetTestingModule();
    expect(setup({ tab: 'nope' }).component.activeTab()).toBe('overview');
  });

  it('loads the active tab and the overview for the header', () => {
    const { dispatchSpy } = setup({ tab: 'members' });

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadSuperAdminTrainingTab({ id: 't1', tab: 'overview', force: false }),
    );
    expect(dispatchSpy).toHaveBeenCalledWith(
      loadSuperAdminTrainingTab({ id: 't1', tab: 'members', force: false }),
    );
  });

  it('loads the sessions with the ranking tab, to pick a session from', () => {
    const { dispatchSpy } = setup({ tab: 'ranking' });

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadSuperAdminTrainingTab({ id: 't1', tab: 'sessions', force: false }),
    );
    expect(dispatchSpy).toHaveBeenCalledWith(
      loadSuperAdminTrainingTab({ id: 't1', tab: 'ranking', force: false }),
    );
  });

  it('loads the sessions with the matches tab, which has no request of its own', () => {
    const { dispatchSpy } = setup({ tab: 'matches' });

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadSuperAdminTrainingTab({ id: 't1', tab: 'sessions', force: false }),
    );
    expect(dispatchSpy).not.toHaveBeenCalledWith(expect.objectContaining({ tab: 'matches' }));
  });

  describe('matches tab', () => {
    function withSessions(sessions: SuperAdminTrainingSessionRowDto[], selectedId: string | null) {
      const context = setup({ tab: 'matches' });
      context.store.overrideSelector(selectSuperAdminTrainingSelectedSessionId, selectedId);
      context.store.overrideSelector(selectSuperAdminTrainingSessions, {
        ...EMPTY_BLOCK,
        data: sessions,
      });
      context.store.refreshState();
      return context;
    }

    it('shows the open session by default', () => {
      const { dispatchSpy } = withSessions([row('s1', 'CLOSED'), row('s2', 'OPEN')], null);

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadSuperAdminTrainingSessionDetail({ sessionId: 's2' }),
      );
    });

    it('shows the most recent session when none is open', () => {
      const { dispatchSpy } = withSessions([row('s1', 'CLOSED'), row('s2', 'CLOSED')], null);

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
      );
    });

    it('keeps the session already picked', () => {
      const { dispatchSpy } = withSessions([row('s1', 'OPEN'), row('s2', 'CLOSED')], 's2');

      expect(dispatchSpy).not.toHaveBeenCalledWith(
        loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
      );
    });

    it('opens the matches tab on the session asked for from the sessions tab', () => {
      const { component, dispatchSpy, router } = setup({ tab: 'sessions' });
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      component.onMatchesRequested(row('s2', 'CLOSED'));

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadSuperAdminTrainingSessionDetail({ sessionId: 's2' }),
      );
      expect(navigate).toHaveBeenCalledWith(
        [],
        expect.objectContaining({ queryParams: { tab: 'matches' } }),
      );
    });

    it('loads the detail of the session picked', () => {
      const { component, dispatchSpy } = setup({ tab: 'matches' });

      component.onMatchesSessionChange('s3');

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadSuperAdminTrainingSessionDetail({ sessionId: 's3' }),
      );
    });

    it('gives the open session back to the sessions tab when it is left', () => {
      const { store, dispatchSpy, queryParamMap } = withSessions(
        [row('s1', 'OPEN'), row('s2', 'CLOSED')],
        's2',
      );
      dispatchSpy.mockClear();

      queryParamMap.next(convertToParamMap({ tab: 'sessions' }));
      store.refreshState();

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
      );
    });
  });

  it('loads the ranking of the session chosen', () => {
    const { component, dispatchSpy } = setup({ tab: 'ranking' });

    component.onRankingSessionChange('s2');

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadSuperAdminTrainingRanking({ id: 't1', sessionId: 's2' }),
    );
  });

  it('loads the detail of the open session once the sessions are there', () => {
    const { store, dispatchSpy } = setup({ tab: 'sessions' });

    store.overrideSelector(selectSuperAdminTrainingSessions, {
      ...EMPTY_BLOCK,
      data: [row('s1', 'OPEN'), row('s2', 'CLOSED')],
    });
    store.refreshState();

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
    );
  });

  it('opens the force-close popup and dispatches forceCloseSuperAdminSession with the chosen strategy', () => {
    const { component, store, dialog, dispatchSpy } = setup({ tab: 'sessions' }, 'DROP_ROUND');
    store.overrideSelector(selectSuperAdminTrainingSelectedSession, {
      ...EMPTY_BLOCK,
      data: OPEN_DETAIL,
    });
    store.refreshState();

    component.onForceCloseRequested(row('s1', 'OPEN'));

    expect(dialog.open).toHaveBeenCalledWith(
      SuperAdminSessionForceClosePopupComponent,
      expect.objectContaining({
        data: {
          sessionCode: 'Ss1',
          pendingSummary:
            "La manche 3 n'est pas terminée : 1 match a un score non validé, 1 match n'a pas de " +
            'score. Une clôture normale serait refusée.',
          roundNumber: 3,
        },
      }),
    );
    expect(dispatchSpy).toHaveBeenCalledWith(
      forceCloseSuperAdminSession({ sessionId: 's1', pendingMatches: 'DROP_ROUND' }),
    );
  });

  it('loads the detail of a session other than the one shown before opening the force-close popup, then follows the open session again', () => {
    const { component, store, dialog, dispatchSpy } = setup({ tab: 'sessions' }, undefined);
    store.overrideSelector(selectSuperAdminTrainingSessions, {
      ...EMPTY_BLOCK,
      data: [row('s1', 'OPEN'), row('s9', 'OPEN')],
    });
    store.overrideSelector(selectSuperAdminTrainingSelectedSessionId, 's1');
    store.overrideSelector(selectSuperAdminTrainingSelectedSession, {
      ...EMPTY_BLOCK,
      data: OPEN_DETAIL,
    });
    store.refreshState();
    dispatchSpy.mockClear();

    component.onForceCloseRequested(row('s9', 'OPEN'));

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadSuperAdminTrainingSessionDetail({ sessionId: 's9' }),
    );
    expect(dialog.open).not.toHaveBeenCalled();

    store.overrideSelector(selectSuperAdminTrainingSelectedSessionId, 's9');
    store.overrideSelector(selectSuperAdminTrainingSelectedSession, {
      ...EMPTY_BLOCK,
      data: { ...OPEN_DETAIL, session: { ...OPEN_DETAIL.session, id: 's9' } },
    });
    store.refreshState();

    expect(dialog.open).toHaveBeenCalledWith(
      SuperAdminSessionForceClosePopupComponent,
      expect.objectContaining({
        data: expect.objectContaining({ sessionCode: 'Ss9', roundNumber: 3 }),
      }),
    );
    expect(dispatchSpy).toHaveBeenLastCalledWith(
      loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
    );
  });

  it('opens the force-close popup without the pending summary when the session detail fails to load', () => {
    const { component, store, dialog } = setup({ tab: 'sessions' }, undefined);
    component.onForceCloseRequested(row('s9', 'OPEN'));

    store.overrideSelector(selectSuperAdminTrainingSelectedSessionId, 's9');
    store.overrideSelector(selectSuperAdminTrainingSelectedSession, {
      ...EMPTY_BLOCK,
      error: 'boom',
    });
    store.refreshState();

    expect(dialog.open).toHaveBeenCalledWith(
      SuperAdminSessionForceClosePopupComponent,
      expect.objectContaining({
        data: expect.objectContaining({ sessionCode: 'Ss9', roundNumber: null }),
      }),
    );
  });

  it('does not dispatch when the popup is dismissed', () => {
    const { component, store, dispatchSpy } = setup({ tab: 'sessions' }, undefined);
    store.overrideSelector(selectSuperAdminTrainingSelectedSession, {
      ...EMPTY_BLOCK,
      data: OPEN_DETAIL,
    });
    store.refreshState();
    dispatchSpy.mockClear();

    component.onForceCloseRequested(row('s1', 'OPEN'));
    component.onCancelRequested(row('s2', 'CLOSED'));
    component.onRestoreRequested(row('s3', 'CANCELLED', { restoreStatus: 'OPEN' }));

    expect(dispatchSpy).not.toHaveBeenCalled();
  });

  it('dispatches cancelSuperAdminSession with the code typed in the popup', () => {
    const { component, dialog, dispatchSpy } = setup({ tab: 'sessions' }, 'Ss2');

    component.onCancelRequested(row('s2', 'CLOSED'));

    expect(dialog.open).toHaveBeenCalledWith(
      SuperAdminSessionCancelPopupComponent,
      expect.objectContaining({ data: { sessionCode: 'Ss2' } }),
    );
    expect(dispatchSpy).toHaveBeenCalledWith(
      cancelSuperAdminSession({ sessionId: 's2', confirmationCode: 'Ss2' }),
    );
  });

  it('opens the restore popup with the status the row gives back, then restores', () => {
    const { component, store, dialog, dispatchSpy } = setup({ tab: 'sessions' }, true);
    store.overrideSelector(selectSuperAdminTrainingOverview, {
      ...EMPTY_BLOCK,
      data: { name: 'Palet Club du Lundi' } as SuperAdminTrainingOverviewDto,
    });
    store.refreshState();

    component.onRestoreRequested(
      row('s3', 'CANCELLED', { restoreStatus: 'CLOSED', closedAt: '2026-11-09T21:00:00.000Z' }),
    );

    expect(dialog.open).toHaveBeenCalledWith(
      SuperAdminSessionRestorePopupComponent,
      expect.objectContaining({
        data: {
          sessionCode: 'Ss3',
          trainingName: 'Palet Club du Lundi',
          sessionDate: '2026-11-30T18:00:00.000Z',
          closedAt: '2026-11-09T21:00:00.000Z',
          targetStatus: 'CLOSED',
        },
      }),
    );
    expect(dispatchSpy).toHaveBeenCalledWith(restoreSuperAdminSession({ sessionId: 's3' }));
  });

  it('shows a failed session action', () => {
    const { fixture, store } = setup({ tab: 'sessions' });

    store.overrideSelector(selectSuperAdminTrainingSessionAction, {
      isLoading: false,
      error: 'Seule une séance ouverte peut être clôturée.',
    });
    store.refreshState();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Seule une séance ouverte peut être clôturée.',
    );
  });

  it('refresh forces the reload of the active tab and of the overview', () => {
    const { component, dispatchSpy } = setup({ tab: 'members' });
    dispatchSpy.mockClear();

    component.refresh();

    expect(dispatchSpy.mock.calls.map(([action]) => action)).toEqual([
      loadSuperAdminTrainingTab({ id: 't1', tab: 'overview', force: true }),
      loadSuperAdminTrainingTab({ id: 't1', tab: 'members', force: true }),
    ]);
  });

  // The ranking tab picks its session among the sessions list: it must not lag behind.
  it('refresh on the ranking tab also reloads the sessions of the session select', () => {
    const { component, dispatchSpy } = setup({ tab: 'ranking' });
    dispatchSpy.mockClear();

    component.refresh();

    expect(dispatchSpy.mock.calls.map(([action]) => action)).toEqual([
      loadSuperAdminTrainingTab({ id: 't1', tab: 'overview', force: true }),
      loadSuperAdminTrainingTab({ id: 't1', tab: 'sessions', force: true }),
      loadSuperAdminTrainingTab({ id: 't1', tab: 'ranking', force: true }),
    ]);
  });

  // The error of a session action belongs to the tab it was run from.
  it('dismisses the error of a failed session action when another tab is opened', () => {
    const { dispatchSpy, queryParamMap } = setup({ tab: 'sessions' });
    dispatchSpy.mockClear();

    queryParamMap.next(convertToParamMap({ tab: 'ranking' }));

    expect(dispatchSpy).toHaveBeenCalledWith(dismissSuperAdminSessionActionError());
  });

  it('does not dismiss anything on first opening', () => {
    const { dispatchSpy } = setup({ tab: 'sessions' });

    expect(dispatchSpy).not.toHaveBeenCalledWith(dismissSuperAdminSessionActionError());
  });

  it('dispatches clear when the route id changes, before loading the new training', () => {
    const { dispatchSpy, paramMap } = setup();
    dispatchSpy.mockClear();

    paramMap.next(convertToParamMap({ id: 't2' }));

    expect(dispatchSpy.mock.calls.map(([action]) => action)).toEqual([
      clearSuperAdminTrainingDetail(),
      loadSuperAdminTrainingTab({ id: 't2', tab: 'overview', force: false }),
    ]);
  });

  it('clears the super-admin password when leaving the super-admin area', () => {
    const page = setup();

    destroyWhileNavigatingTo(page, '/accueil');

    expect(page.dispatchSpy).toHaveBeenCalledWith(clearSuperAdminSession());
    expect(page.dispatchSpy).toHaveBeenCalledWith(clearSuperAdminTrainingDetail());
  });

  it('keeps the super-admin password when navigating back to the super-admin list', () => {
    const page = setup();

    destroyWhileNavigatingTo(page, '/super-admin');

    expect(page.dispatchSpy).not.toHaveBeenCalledWith(clearSuperAdminSession());
    expect(page.dispatchSpy).toHaveBeenCalledWith(clearSuperAdminTrainingDetail());
  });
});
