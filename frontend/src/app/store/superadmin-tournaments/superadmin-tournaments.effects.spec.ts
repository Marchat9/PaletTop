import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action } from '@ngrx/store';
import { provideMockStore } from '@ngrx/store/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ReplaySubject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { SuperAdminTournamentService } from 'src/app/services/super-admin-tournament.service';
import { addNotification } from 'src/app/store/app-config/app-config.actions';
import { selectSuperAdminPassword } from 'src/app/store/superadmin/superadmin.selectors';
import { loadSuperAdminDashboard } from 'src/app/store/superadmin-dashboard/superadmin-dashboard.actions';
import {
  changeSuperAdminTournamentsStatusSuccess,
  deleteSuperAdminTournaments,
  deleteSuperAdminTournamentsFailure,
  deleteSuperAdminTournamentsSuccess,
  resetSuperAdminTournamentPasswordSuccess,
} from './superadmin-tournaments.actions';
import { SuperAdminTournamentsEffects } from './superadmin-tournaments.effects';

/** The service methods the effects under test call. */
interface TournamentServiceMock {
  delete: ReturnType<typeof vi.fn>;
}

function setup(service: TournamentServiceMock = { delete: vi.fn() }) {
  const actions$ = new ReplaySubject<Action>(1);
  TestBed.configureTestingModule({
    providers: [
      SuperAdminTournamentsEffects,
      provideMockActions(() => actions$),
      provideMockStore({ selectors: [{ selector: selectSuperAdminPassword, value: 'secret' }] }),
      { provide: SuperAdminTournamentService, useValue: service },
    ],
  });
  return { actions$, effects: TestBed.inject(SuperAdminTournamentsEffects) };
}

describe('SuperAdminTournamentsEffects', () => {
  it('reloads the dashboard after a status change or a deletion', () => {
    const { actions$, effects } = setup();
    const emitted: Action[] = [];
    effects.refreshDashboardAfterMutation$.subscribe((action) => emitted.push(action));

    actions$.next(changeSuperAdminTournamentsStatusSuccess());
    actions$.next(deleteSuperAdminTournamentsSuccess({ ids: ['t1'] }));

    expect(emitted).toEqual([loadSuperAdminDashboard(), loadSuperAdminDashboard()]);
  });

  it('does not reload the dashboard after a password reset', () => {
    const { actions$, effects } = setup();
    const emitted: Action[] = [];
    effects.refreshDashboardAfterMutation$.subscribe((action) => emitted.push(action));

    actions$.next(resetSuperAdminTournamentPasswordSuccess());

    expect(emitted).toEqual([]);
  });

  it('tells which tournaments were deleted', () => {
    const { actions$, effects } = setup({ delete: vi.fn(() => of(undefined)) });
    const emitted: Action[] = [];
    effects.delete$.subscribe((action) => emitted.push(action));

    actions$.next(deleteSuperAdminTournaments({ ids: ['t1', 't2'] }));

    expect(emitted).toEqual([deleteSuperAdminTournamentsSuccess({ ids: ['t1', 't2'] })]);
  });

  it('tells which tournaments could not be deleted, with the error', () => {
    const error = new HttpErrorResponse({ status: 500, error: { message: 'Erreur serveur' } });
    const { actions$, effects } = setup({ delete: vi.fn(() => throwError(() => error)) });
    const emitted: Action[] = [];
    effects.delete$.subscribe((action) => emitted.push(action));

    actions$.next(deleteSuperAdminTournaments({ ids: ['t1'] }));

    expect(emitted).toHaveLength(1);
    const failure = emitted[0] as ReturnType<typeof deleteSuperAdminTournamentsFailure>;
    expect(failure.type).toBe(deleteSuperAdminTournamentsFailure.type);
    expect(failure.ids).toEqual(['t1']);
    expect(failure.error).toBeTruthy();
  });

  it('notifies the user when a deletion fails', () => {
    const { actions$, effects } = setup();
    const emitted: Action[] = [];
    effects.notifyDeleteFailure$.subscribe((action) => emitted.push(action));

    actions$.next(
      deleteSuperAdminTournamentsFailure({ ids: ['t1'], error: 'Mot de passe invalide' }),
    );

    expect(emitted).toHaveLength(1);
    const notification = (emitted[0] as ReturnType<typeof addNotification>).notification;
    expect(emitted[0].type).toBe(addNotification.type);
    expect(notification.typeIcon).toBe('error');
    expect(notification.message).toContain('Mot de passe invalide');
  });
});
