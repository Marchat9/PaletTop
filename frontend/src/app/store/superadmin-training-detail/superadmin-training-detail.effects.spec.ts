import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action } from '@ngrx/store';
import { provideMockStore } from '@ngrx/store/testing';
import { merge, Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SuperAdminTrainingOverviewDto,
  SuperAdminTrainingRankingResultDto,
  SuperAdminTrainingSessionDetailDto,
  SuperAdminTrainingService,
} from 'src/app/services/super-admin-training.service';
import { selectSuperAdminPassword } from 'src/app/store/superadmin/superadmin.selectors';
import { convertErrorToString } from 'src/app/utils/api-call.utils';
import {
  cancelSuperAdminSession,
  cancelSuperAdminSessionFailure,
  cancelSuperAdminSessionSuccess,
  forceCloseSuperAdminSession,
  forceCloseSuperAdminSessionSuccess,
  loadSuperAdminTrainingRanking,
  loadSuperAdminTrainingRankingSuccess,
  loadSuperAdminTrainingSessionDetail,
  loadSuperAdminTrainingSessionDetailSuccess,
  loadSuperAdminTrainingTab,
  loadSuperAdminTrainingTabFailure,
  loadSuperAdminTrainingTabSuccess,
  restoreSuperAdminSession,
  restoreSuperAdminSessionSuccess,
} from './superadmin-training-detail.actions';
import { SuperAdminTrainingDetailEffects } from './superadmin-training-detail.effects';
import {
  initialSuperAdminTrainingDetailState,
  SuperAdminTrainingDetailState,
} from './superadmin-training-detail.reducer';
import { selectSuperAdminTrainingDetailState } from './superadmin-training-detail.selectors';

const OVERVIEW = { id: 'tr1' } as SuperAdminTrainingOverviewDto;
const RANKING: SuperAdminTrainingRankingResultDto = {
  scope: 'CLUB',
  sessionCode: null,
  entries: [],
};
const DETAIL = { rounds: [] } as unknown as SuperAdminTrainingSessionDetailDto;

const LOADED_STATE: SuperAdminTrainingDetailState = {
  ...initialSuperAdminTrainingDetailState,
  trainingId: 'tr1',
  overview: { data: OVERVIEW, isLoading: false, error: null },
};

function setup(state: SuperAdminTrainingDetailState = initialSuperAdminTrainingDetailState) {
  const actions$ = new Subject<Action>();
  const service = {
    getOverview: vi.fn(() => of(OVERVIEW)),
    getSessions: vi.fn(() => of([])),
    getMembers: vi.fn(() => of([])),
    getRanking: vi.fn(() => of(RANKING)),
    getSessionDetail: vi.fn(() => of(DETAIL)),
    forceCloseSession: vi.fn(() => of(undefined)),
    cancelSession: vi.fn(() => of(undefined)),
    restoreSession: vi.fn(() => of('CLOSED')),
  };
  TestBed.configureTestingModule({
    providers: [
      SuperAdminTrainingDetailEffects,
      provideMockActions(() => actions$),
      provideMockStore({
        selectors: [
          { selector: selectSuperAdminPassword, value: 'secret' },
          { selector: selectSuperAdminTrainingDetailState, value: state },
        ],
      }),
      { provide: SuperAdminTrainingService, useValue: service },
    ],
  });
  const effects = TestBed.inject(SuperAdminTrainingDetailEffects);
  const emitted: Action[] = [];
  const all: Observable<Action>[] = [
    effects.loadTab$,
    effects.loadRanking$,
    effects.loadSessionDetail$,
    effects.forceCloseSession$,
    effects.cancelSession$,
    effects.restoreSession$,
    effects.reloadAfterSessionAction$,
  ];
  merge(...all).subscribe((action) => emitted.push(action));
  return { actions$, service, emitted };
}

describe('SuperAdminTrainingDetailEffects', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('loads a tab through the super-admin service with the password', () => {
    const { actions$, service, emitted } = setup();
    actions$.next(loadSuperAdminTrainingTab({ id: 'tr1', tab: 'overview', force: false }));
    expect(service.getOverview).toHaveBeenCalledWith('tr1', 'secret');
    expect(emitted).toEqual([
      loadSuperAdminTrainingTabSuccess({ id: 'tr1', tab: 'overview', data: OVERVIEW }),
    ]);
  });

  it('does not reload a loaded tab unless forced', () => {
    const { actions$, service, emitted } = setup(LOADED_STATE);
    actions$.next(loadSuperAdminTrainingTab({ id: 'tr1', tab: 'overview', force: false }));
    expect(service.getOverview).not.toHaveBeenCalled();
    expect(emitted).toEqual([]);

    actions$.next(loadSuperAdminTrainingTab({ id: 'tr1', tab: 'overview', force: true }));
    expect(service.getOverview).toHaveBeenCalledTimes(1);
  });

  it('maps an HTTP error to the failure of that tab', () => {
    const { actions$, service, emitted } = setup();
    const error = new HttpErrorResponse({
      status: 404,
      error: { message: 'Entraînement introuvable.' },
    });
    service.getMembers.mockReturnValue(throwError(() => error));
    actions$.next(loadSuperAdminTrainingTab({ id: 'tr1', tab: 'members', force: false }));
    expect(emitted).toEqual([
      loadSuperAdminTrainingTabFailure({
        id: 'tr1',
        tab: 'members',
        error: convertErrorToString(error),
      }),
    ]);
  });

  it('the ranking tab loads the leaderboard of the session chosen', () => {
    const { actions$, service, emitted } = setup({
      ...initialSuperAdminTrainingDetailState,
      trainingId: 'tr1',
      rankingSessionId: 's1',
    });
    actions$.next(loadSuperAdminTrainingTab({ id: 'tr1', tab: 'ranking', force: false }));
    expect(service.getRanking).toHaveBeenCalledWith('tr1', 's1', 'secret');
    expect(emitted).toEqual([
      loadSuperAdminTrainingRankingSuccess({ id: 'tr1', sessionId: 's1', data: RANKING }),
    ]);
  });

  it('choosing a session always fetches its ranking', () => {
    const { actions$, service, emitted } = setup();
    actions$.next(loadSuperAdminTrainingRanking({ id: 'tr1', sessionId: null }));
    expect(service.getRanking).toHaveBeenCalledWith('tr1', null, 'secret');
    expect(emitted).toEqual([
      loadSuperAdminTrainingRankingSuccess({ id: 'tr1', sessionId: null, data: RANKING }),
    ]);
  });

  it('loads the detail of a session', () => {
    const { actions$, service, emitted } = setup();
    actions$.next(loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }));
    expect(service.getSessionDetail).toHaveBeenCalledWith('s1', 'secret');
    expect(emitted).toEqual([
      loadSuperAdminTrainingSessionDetailSuccess({ sessionId: 's1', data: DETAIL }),
    ]);
  });

  it('runs a session action through the service with the password', () => {
    const { actions$, service, emitted } = setup(LOADED_STATE);
    actions$.next(forceCloseSuperAdminSession({ sessionId: 's1', pendingMatches: 'KEEP_SCORED' }));
    expect(service.forceCloseSession).toHaveBeenCalledWith('s1', 'KEEP_SCORED', 'secret');
    expect(emitted).toEqual([forceCloseSuperAdminSessionSuccess({ sessionId: 's1' })]);
  });

  it('restore gives back the status the session returned to', () => {
    const { actions$, service, emitted } = setup(LOADED_STATE);
    actions$.next(restoreSuperAdminSession({ sessionId: 's1' }));
    expect(service.restoreSession).toHaveBeenCalledWith('s1', 'secret');
    expect(emitted).toEqual([
      restoreSuperAdminSessionSuccess({ sessionId: 's1', status: 'CLOSED' }),
    ]);
  });

  it('a successful action reloads overview and sessions', () => {
    const { actions$, emitted } = setup(LOADED_STATE);
    actions$.next(forceCloseSuperAdminSessionSuccess({ sessionId: 's1' }));
    expect(emitted).toEqual([
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'overview', force: true }),
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'sessions', force: true }),
    ]);
  });

  it('a successful action also reloads the selected session when it is the one acted on', () => {
    const { actions$, emitted } = setup({ ...LOADED_STATE, selectedSessionId: 's1' });
    actions$.next(restoreSuperAdminSessionSuccess({ sessionId: 's1', status: 'OPEN' }));
    expect(emitted).toEqual([
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'overview', force: true }),
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'sessions', force: true }),
      loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
    ]);
  });

  it('does not reload a selected session other than the one acted on', () => {
    const { actions$, emitted } = setup({ ...LOADED_STATE, selectedSessionId: 's2' });
    actions$.next(cancelSuperAdminSessionSuccess({ sessionId: 's1' }));
    expect(emitted).toEqual([
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'overview', force: true }),
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'sessions', force: true }),
    ]);
  });

  it('a successful action also refreshes the members and the ranking already loaded', () => {
    const { actions$, emitted } = setup({
      ...LOADED_STATE,
      members: { data: [], isLoading: false, error: null },
      rankingSessionId: 's2',
      ranking: { data: RANKING, isLoading: false, error: null },
    });
    actions$.next(cancelSuperAdminSessionSuccess({ sessionId: 's1' }));
    expect(emitted).toEqual([
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'overview', force: true }),
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'sessions', force: true }),
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'members', force: true }),
      loadSuperAdminTrainingRanking({ id: 'tr1', sessionId: 's2' }),
    ]);
  });

  // Cancelled sessions are left out of the ranking select: the club ranking takes the place of the
  // cancelled session's one.
  it('cancelling the session the ranking is read for falls back to the club ranking', () => {
    const { actions$, emitted } = setup({
      ...LOADED_STATE,
      rankingSessionId: 's1',
      ranking: { data: RANKING, isLoading: false, error: null },
    });
    actions$.next(cancelSuperAdminSessionSuccess({ sessionId: 's1' }));
    expect(emitted).toEqual([
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'overview', force: true }),
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'sessions', force: true }),
      loadSuperAdminTrainingRanking({ id: 'tr1', sessionId: null }),
    ]);
  });

  it('restoring the session the ranking is read for keeps that session', () => {
    const { actions$, emitted } = setup({
      ...LOADED_STATE,
      rankingSessionId: 's1',
      ranking: { data: RANKING, isLoading: false, error: null },
    });
    actions$.next(restoreSuperAdminSessionSuccess({ sessionId: 's1', status: 'CLOSED' }));
    expect(emitted).toContainEqual(loadSuperAdminTrainingRanking({ id: 'tr1', sessionId: 's1' }));
  });

  it('maps a failed action to its failure with the backend message, without reloading', () => {
    const { actions$, service, emitted } = setup(LOADED_STATE);
    const error = new HttpErrorResponse({ status: 400, error: { message: 'Code incorrect.' } });
    service.cancelSession.mockReturnValue(throwError(() => error));
    actions$.next(cancelSuperAdminSession({ sessionId: 's1', confirmationCode: 'XYZ' }));
    expect(service.cancelSession).toHaveBeenCalledWith('s1', 'XYZ', 'secret');
    expect(emitted).toEqual([
      cancelSuperAdminSessionFailure({
        id: 'tr1',
        sessionId: 's1',
        error: convertErrorToString(error),
      }),
    ]);
  });
});
