import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action } from '@ngrx/store';
import { provideMockStore } from '@ngrx/store/testing';
import { Observable, of, ReplaySubject, throwError } from 'rxjs';
import {
  SuperAdminDashboardDto,
  SuperAdminDashboardService,
} from 'src/app/services/super-admin-dashboard.service';
import { selectSuperAdminPassword } from 'src/app/store/superadmin/superadmin.selectors';
import { convertErrorToString } from 'src/app/utils/api-call.utils';
import {
  loadSuperAdminDashboard,
  loadSuperAdminDashboardFailure,
  loadSuperAdminDashboardSuccess,
} from './superadmin-dashboard.actions';
import { SuperAdminDashboardEffects } from './superadmin-dashboard.effects';

const DASHBOARD: SuperAdminDashboardDto = {
  matchesPlayed: 8,
  distinctPlayers: 19,
  staleTournaments: 0,
  live: [],
};

function setup(getDashboard: () => Observable<SuperAdminDashboardDto>) {
  const actions$ = new ReplaySubject<Action>(1);
  const service = { getDashboard: vi.fn(getDashboard) };
  TestBed.configureTestingModule({
    providers: [
      SuperAdminDashboardEffects,
      provideMockActions(() => actions$),
      provideMockStore({ selectors: [{ selector: selectSuperAdminPassword, value: 'secret' }] }),
      { provide: SuperAdminDashboardService, useValue: service },
    ],
  });
  return { actions$, service, effects: TestBed.inject(SuperAdminDashboardEffects) };
}

describe('SuperAdminDashboardEffects', () => {
  it('loads the dashboard with the super-admin password', () => {
    const { actions$, service, effects } = setup(() => of(DASHBOARD));
    const emitted: Action[] = [];
    effects.load$.subscribe((action) => emitted.push(action));

    actions$.next(loadSuperAdminDashboard());

    expect(service.getDashboard).toHaveBeenCalledWith('secret');
    expect(emitted).toEqual([loadSuperAdminDashboardSuccess({ dashboard: DASHBOARD })]);
  });

  it('reports a failure', () => {
    const error = new HttpErrorResponse({ status: 500, error: { message: 'Boom' } });
    const { actions$, effects } = setup(() => throwError(() => error));
    const emitted: Action[] = [];
    effects.load$.subscribe((action) => emitted.push(action));

    actions$.next(loadSuperAdminDashboard());

    expect(emitted).toEqual([
      loadSuperAdminDashboardFailure({ error: convertErrorToString(error) }),
    ]);
  });
});
