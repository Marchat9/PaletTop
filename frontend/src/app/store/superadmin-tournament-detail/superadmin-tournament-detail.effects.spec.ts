import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action } from '@ngrx/store';
import { provideMockStore } from '@ngrx/store/testing';
import { Observable, of, ReplaySubject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MatchesSessionDto } from 'src/app/models/matches-session.model';
import {
  SuperAdminTournamentOverviewDto,
  SuperAdminTournamentService,
} from 'src/app/services/super-admin-tournament.service';
import { selectSuperAdminPassword } from 'src/app/store/superadmin/superadmin.selectors';
import { convertErrorToString } from 'src/app/utils/api-call.utils';
import {
  loadSuperAdminTournamentTab,
  loadSuperAdminTournamentTabFailure,
  loadSuperAdminTournamentTabSuccess,
} from './superadmin-tournament-detail.actions';
import { SuperAdminTournamentDetailEffects } from './superadmin-tournament-detail.effects';
import {
  initialSuperAdminTournamentDetailState,
  SuperAdminTournamentDetailState,
} from './superadmin-tournament-detail.reducer';
import { selectSuperAdminTournamentDetailState } from './superadmin-tournament-detail.selectors';

const OVERVIEW = { id: 't1' } as SuperAdminTournamentOverviewDto;
const ROUNDS = [{ id: 's1', sessionNumber: 1 }] as MatchesSessionDto[];

function setup(state: SuperAdminTournamentDetailState = initialSuperAdminTournamentDetailState) {
  const actions$ = new ReplaySubject<Action>(1);
  const service = {
    getOverview: vi.fn(() => of(OVERVIEW)),
    getTeams: vi.fn(() => of([])),
    getRounds: vi.fn(() => of(ROUNDS)),
    getRanking: vi.fn(() => of({ ranking: [], plan: null })),
    getConfiguration: vi.fn(() => of({})),
  };
  TestBed.configureTestingModule({
    providers: [
      SuperAdminTournamentDetailEffects,
      provideMockActions(() => actions$),
      provideMockStore({
        selectors: [
          { selector: selectSuperAdminPassword, value: 'secret' },
          { selector: selectSuperAdminTournamentDetailState, value: state },
        ],
      }),
      { provide: SuperAdminTournamentService, useValue: service },
    ],
  });
  const emitted: Action[] = [];
  (TestBed.inject(SuperAdminTournamentDetailEffects).loadTab$ as Observable<Action>).subscribe(
    (action) => emitted.push(action),
  );
  return { actions$, service, emitted };
}

describe('SuperAdminTournamentDetailEffects', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('loads a tab through the super-admin service with the password', () => {
    const { actions$, service, emitted } = setup();
    actions$.next(loadSuperAdminTournamentTab({ id: 't1', tab: 'overview', force: false }));
    expect(service.getOverview).toHaveBeenCalledWith('t1', 'secret');
    expect(emitted).toEqual([
      loadSuperAdminTournamentTabSuccess({ id: 't1', tab: 'overview', data: OVERVIEW }),
    ]);
  });

  it('calls the endpoint matching the tab', () => {
    const { actions$, service, emitted } = setup();
    actions$.next(loadSuperAdminTournamentTab({ id: 't1', tab: 'rounds', force: false }));
    expect(service.getRounds).toHaveBeenCalledWith('t1', 'secret');
    expect(service.getOverview).not.toHaveBeenCalled();
    expect(emitted).toEqual([
      loadSuperAdminTournamentTabSuccess({ id: 't1', tab: 'rounds', data: ROUNDS }),
    ]);
  });

  it('does not reload a loaded tab unless forced', () => {
    const state: SuperAdminTournamentDetailState = {
      ...initialSuperAdminTournamentDetailState,
      tournamentId: 't1',
      overview: { data: OVERVIEW, isLoading: false, error: null },
    };
    const { actions$, service, emitted } = setup(state);
    actions$.next(loadSuperAdminTournamentTab({ id: 't1', tab: 'overview', force: false }));
    expect(service.getOverview).not.toHaveBeenCalled();
    expect(emitted).toEqual([]);

    actions$.next(loadSuperAdminTournamentTab({ id: 't1', tab: 'overview', force: true }));
    expect(service.getOverview).toHaveBeenCalledTimes(1);
  });

  it('maps an HTTP error to the failure of that tab', () => {
    const { actions$, service, emitted } = setup();
    const error = new HttpErrorResponse({ status: 401, error: { message: 'Mot de passe' } });
    service.getTeams.mockReturnValue(throwError(() => error));
    actions$.next(loadSuperAdminTournamentTab({ id: 't1', tab: 'teams', force: false }));
    expect(emitted).toEqual([
      loadSuperAdminTournamentTabFailure({
        id: 't1',
        tab: 'teams',
        error: convertErrorToString(error),
      }),
    ]);
  });
});
