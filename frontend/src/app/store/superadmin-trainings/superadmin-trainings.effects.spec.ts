import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action } from '@ngrx/store';
import { provideMockStore } from '@ngrx/store/testing';
import { ReplaySubject } from 'rxjs';
import { SuperAdminTrainingService } from 'src/app/services/super-admin-training.service';
import { loadSuperAdminDashboard } from 'src/app/store/superadmin-dashboard/superadmin-dashboard.actions';
import {
  deleteSuperAdminTrainingsSuccess,
  resetSuperAdminTrainingPasswordSuccess,
} from './superadmin-trainings.actions';
import { SuperAdminTrainingsEffects } from './superadmin-trainings.effects';

function setup() {
  const actions$ = new ReplaySubject<Action>(1);
  TestBed.configureTestingModule({
    providers: [
      SuperAdminTrainingsEffects,
      provideMockActions(() => actions$),
      provideMockStore(),
      { provide: SuperAdminTrainingService, useValue: {} },
    ],
  });
  return { actions$, effects: TestBed.inject(SuperAdminTrainingsEffects) };
}

describe('SuperAdminTrainingsEffects', () => {
  it('reloads the dashboard after a deletion, which removes the open sessions too', () => {
    const { actions$, effects } = setup();
    const emitted: Action[] = [];
    effects.refreshDashboardAfterDelete$.subscribe((action) => emitted.push(action));

    actions$.next(deleteSuperAdminTrainingsSuccess());
    actions$.next(resetSuperAdminTrainingPasswordSuccess());

    expect(emitted).toEqual([loadSuperAdminDashboard()]);
  });
});
