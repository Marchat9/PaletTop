import { inject, Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { catchError, map, of, switchMap, withLatestFrom } from 'rxjs';
import { SuperAdminTournamentService } from 'src/app/services/super-admin-tournament.service';
import { convertErrorToString } from 'src/app/utils/api-call.utils';
import { newId } from 'src/app/utils/unique-id.util';
import { addNotification } from 'src/app/store/app-config/app-config.actions';
import { selectSuperAdminPassword } from 'src/app/store/superadmin/superadmin.selectors';
import { loadMetrics } from 'src/app/store/metrics/metrics.actions';
import { loadSuperAdminDashboard } from 'src/app/store/superadmin-dashboard/superadmin-dashboard.actions';
import {
  changeSuperAdminTournamentsStatus,
  changeSuperAdminTournamentsStatusFailure,
  changeSuperAdminTournamentsStatusSuccess,
  deleteSuperAdminTournaments,
  deleteSuperAdminTournamentsFailure,
  deleteSuperAdminTournamentsSuccess,
  resetSuperAdminTournamentPassword,
  resetSuperAdminTournamentPasswordFailure,
  resetSuperAdminTournamentPasswordSuccess,
  searchSuperAdminTournaments,
  searchSuperAdminTournamentsFailure,
  searchSuperAdminTournamentsSuccess,
} from './superadmin-tournaments.actions';
import { selectSuperAdminTournamentsList } from './superadmin-tournaments.selectors';

@Injectable()
export class SuperAdminTournamentsEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly tournamentService = inject(SuperAdminTournamentService);

  search$ = createEffect(() =>
    this.actions$.pipe(
      ofType(searchSuperAdminTournaments),
      withLatestFrom(this.store.select(selectSuperAdminPassword)),
      switchMap(([{ criteria }, password]) =>
        this.tournamentService
          .search({
            password: password ?? '',
            page: criteria.page,
            pageSize: criteria.pageSize,
            search: criteria.search || undefined,
            status: criteria.status ?? undefined,
            mode: criteria.mode ?? undefined,
            sortBy: criteria.sortBy,
            sortDir: criteria.sortDir,
          })
          .pipe(
            map(({ items, total }) => searchSuperAdminTournamentsSuccess({ items, total })),
            catchError((error) =>
              of(searchSuperAdminTournamentsFailure({ error: convertErrorToString(error) })),
            ),
          ),
      ),
    ),
  );

  delete$ = createEffect(() =>
    this.actions$.pipe(
      ofType(deleteSuperAdminTournaments),
      withLatestFrom(this.store.select(selectSuperAdminPassword)),
      switchMap(([{ ids }, password]) =>
        this.tournamentService.delete(ids, password ?? '').pipe(
          map(() => deleteSuperAdminTournamentsSuccess({ ids })),
          catchError((error) =>
            of(deleteSuperAdminTournamentsFailure({ ids, error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  // Whatever the page or popup that asked for it, a failed deletion must not go unnoticed.
  notifyDeleteFailure$ = createEffect(() =>
    this.actions$.pipe(
      ofType(deleteSuperAdminTournamentsFailure),
      map(({ error }) =>
        addNotification({
          notification: {
            id: newId(),
            message: `La suppression a échoué : ${error}`,
            typeIcon: 'error',
            type: 'error',
            createdAt: Date.now(),
          },
        }),
      ),
    ),
  );

  changeStatus$ = createEffect(() =>
    this.actions$.pipe(
      ofType(changeSuperAdminTournamentsStatus),
      withLatestFrom(this.store.select(selectSuperAdminPassword)),
      switchMap(([{ ids, status }, password]) =>
        this.tournamentService.changeStatus(ids, status, password ?? '').pipe(
          map(() => changeSuperAdminTournamentsStatusSuccess()),
          catchError((error) =>
            of(changeSuperAdminTournamentsStatusFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  resetPassword$ = createEffect(() =>
    this.actions$.pipe(
      ofType(resetSuperAdminTournamentPassword),
      withLatestFrom(this.store.select(selectSuperAdminPassword)),
      switchMap(([{ id, newPassword }, password]) =>
        this.tournamentService.resetPassword(id, newPassword, password ?? '').pipe(
          map(() => resetSuperAdminTournamentPasswordSuccess()),
          catchError((error) =>
            of(resetSuperAdminTournamentPasswordFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  // Re-run the last search after any mutation succeeds, so the table reflects
  // the change without the caller needing to remember to re-dispatch.
  refreshAfterMutation$ = createEffect(() =>
    this.actions$.pipe(
      ofType(
        deleteSuperAdminTournamentsSuccess,
        changeSuperAdminTournamentsStatusSuccess,
        resetSuperAdminTournamentPasswordSuccess,
      ),
      withLatestFrom(this.store.select(selectSuperAdminTournamentsList)),
      map(([, list]) => searchSuperAdminTournaments({ criteria: list.criteria })),
    ),
  );

  // Deletions and status changes shift the metrics tiles' counts — reload them
  // so the stat tiles never go stale after a mutation.
  refreshMetricsAfterMutation$ = createEffect(() =>
    this.actions$.pipe(
      ofType(
        deleteSuperAdminTournamentsSuccess,
        changeSuperAdminTournamentsStatusSuccess,
        resetSuperAdminTournamentPasswordSuccess,
      ),
      map(() => loadMetrics()),
    ),
  );

  // A status change or a deletion can end a live tournament: reload the dashboard so its
  // live cards and stuck-tournament count never point to a finished or deleted tournament.
  refreshDashboardAfterMutation$ = createEffect(() =>
    this.actions$.pipe(
      ofType(deleteSuperAdminTournamentsSuccess, changeSuperAdminTournamentsStatusSuccess),
      map(() => loadSuperAdminDashboard()),
    ),
  );
}
