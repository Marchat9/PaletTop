import { inject, Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import {
  catchError,
  filter,
  groupBy,
  map,
  mergeMap,
  Observable,
  of,
  switchMap,
  withLatestFrom,
} from 'rxjs';
import { SuperAdminTournamentService } from 'src/app/services/super-admin-tournament.service';
import { selectSuperAdminPassword } from 'src/app/store/superadmin/superadmin.selectors';
import { convertErrorToString } from 'src/app/utils/api-call.utils';
import {
  SuperAdminTournamentTab,
  SuperAdminTournamentTabData,
  loadSuperAdminTournamentTab,
  loadSuperAdminTournamentTabFailure,
  loadSuperAdminTournamentTabSuccess,
} from './superadmin-tournament-detail.actions';
import { isSuperAdminTournamentTabLoaded } from './superadmin-tournament-detail.reducer';
import { selectSuperAdminTournamentDetailState } from './superadmin-tournament-detail.selectors';

@Injectable()
export class SuperAdminTournamentDetailEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly tournamentService = inject(SuperAdminTournamentService);

  // Tabs load in parallel; a new request for the same tab replaces the pending one.
  loadTab$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadSuperAdminTournamentTab),
      withLatestFrom(
        this.store.select(selectSuperAdminTournamentDetailState),
        this.store.select(selectSuperAdminPassword),
      ),
      // The reducer has already run: a tab it left untouched still holds its data.
      filter(
        ([{ id, tab, force }, state]) => !isSuperAdminTournamentTabLoaded(state, id, tab, force),
      ),
      groupBy(([{ tab }]) => tab),
      mergeMap((tabActions$) =>
        tabActions$.pipe(
          switchMap(([{ id, tab }, , password]) =>
            this.fetchTab(id, tab, password ?? '').pipe(
              map((payload) => loadSuperAdminTournamentTabSuccess({ id, ...payload })),
              catchError((error) =>
                of(
                  loadSuperAdminTournamentTabFailure({
                    id,
                    tab,
                    error: convertErrorToString(error),
                  }),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );

  private fetchTab(
    id: string,
    tab: SuperAdminTournamentTab,
    password: string,
  ): Observable<SuperAdminTournamentTabData> {
    switch (tab) {
      case 'overview':
        return this.tournamentService
          .getOverview(id, password)
          .pipe(map((data) => ({ tab, data })));
      case 'teams':
        return this.tournamentService.getTeams(id, password).pipe(map((data) => ({ tab, data })));
      case 'rounds':
        return this.tournamentService.getRounds(id, password).pipe(map((data) => ({ tab, data })));
      case 'ranking':
        return this.tournamentService.getRanking(id, password).pipe(map((data) => ({ tab, data })));
      case 'configuration':
        return this.tournamentService
          .getConfiguration(id, password)
          .pipe(map((data) => ({ tab, data })));
    }
  }
}
