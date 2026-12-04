import { inject, Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, map, of, switchMap, withLatestFrom } from 'rxjs';
import { SuperAdminDashboardService } from 'src/app/services/super-admin-dashboard.service';
import { selectSuperAdminPassword } from 'src/app/store/superadmin/superadmin.selectors';
import { convertErrorToString } from 'src/app/utils/api-call.utils';
import {
  loadSuperAdminDashboard,
  loadSuperAdminDashboardFailure,
  loadSuperAdminDashboardSuccess,
} from './superadmin-dashboard.actions';

@Injectable()
export class SuperAdminDashboardEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly dashboardService = inject(SuperAdminDashboardService);

  load$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadSuperAdminDashboard),
      withLatestFrom(this.store.select(selectSuperAdminPassword)),
      switchMap(([, password]) =>
        this.dashboardService.getDashboard(password ?? '').pipe(
          map((dashboard) => loadSuperAdminDashboardSuccess({ dashboard })),
          catchError((error) =>
            of(loadSuperAdminDashboardFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );
}
