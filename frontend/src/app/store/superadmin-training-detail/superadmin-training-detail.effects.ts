import { inject, Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Action, Store } from '@ngrx/store';
import {
  catchError,
  concatMap,
  filter,
  groupBy,
  map,
  merge,
  mergeMap,
  Observable,
  of,
  switchMap,
  withLatestFrom,
} from 'rxjs';
import { Nullable } from 'src/app/models/nullable.model';
import { SuperAdminTrainingService } from 'src/app/services/super-admin-training.service';
import { selectSuperAdminPassword } from 'src/app/store/superadmin/superadmin.selectors';
import { convertErrorToString } from 'src/app/utils/api-call.utils';
import {
  SuperAdminTrainingListTab,
  SuperAdminTrainingTabData,
  cancelSuperAdminSession,
  cancelSuperAdminSessionFailure,
  cancelSuperAdminSessionSuccess,
  forceCloseSuperAdminSession,
  forceCloseSuperAdminSessionFailure,
  forceCloseSuperAdminSessionSuccess,
  loadSuperAdminTrainingRanking,
  loadSuperAdminTrainingRankingFailure,
  loadSuperAdminTrainingRankingSuccess,
  loadSuperAdminTrainingSessionDetail,
  loadSuperAdminTrainingSessionDetailFailure,
  loadSuperAdminTrainingSessionDetailSuccess,
  loadSuperAdminTrainingTab,
  loadSuperAdminTrainingTabFailure,
  loadSuperAdminTrainingTabSuccess,
  restoreSuperAdminSession,
  restoreSuperAdminSessionFailure,
  restoreSuperAdminSessionSuccess,
} from './superadmin-training-detail.actions';
import { isSuperAdminTrainingTabLoaded } from './superadmin-training-detail.reducer';
import { selectSuperAdminTrainingDetailState } from './superadmin-training-detail.selectors';

/** A ranking to fetch: of the club when `sessionId` is null. */
interface RankingRequest {
  id: string;
  sessionId: Nullable<string>;
}

@Injectable()
export class SuperAdminTrainingDetailEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly trainingService = inject(SuperAdminTrainingService);
  /** Training shown when a session action is asked, so that its failure can be tied to it. */
  private readonly trainingId$ = this.store
    .select(selectSuperAdminTrainingDetailState)
    .pipe(map((state) => state.trainingId));

  // Tabs load in parallel; a new request for the same tab replaces the pending one.
  loadTab$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadSuperAdminTrainingTab),
      withLatestFrom(
        this.store.select(selectSuperAdminTrainingDetailState),
        this.store.select(selectSuperAdminPassword),
      ),
      // The reducer has already run: a tab it left untouched still holds its data.
      filter(
        ([{ id, tab, force }, state]) => !isSuperAdminTrainingTabLoaded(state, id, tab, force),
      ),
      mergeMap(([{ id, tab }, , password]) =>
        tab === 'ranking' ? [] : [{ id, tab, password: password ?? '' }],
      ),
      groupBy(({ tab }) => tab),
      mergeMap((tabRequests$) =>
        tabRequests$.pipe(
          switchMap(({ id, tab, password }) =>
            this.fetchTab(id, tab, password).pipe(
              map((payload) => loadSuperAdminTrainingTabSuccess({ id, ...payload })),
              catchError((error) =>
                of(
                  loadSuperAdminTrainingTabFailure({ id, tab, error: convertErrorToString(error) }),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );

  // The ranking tab and a session chosen in it share one stream: the latest request wins.
  loadRanking$ = createEffect(() => {
    const fromTab$: Observable<RankingRequest> = this.actions$.pipe(
      ofType(loadSuperAdminTrainingTab),
      withLatestFrom(this.store.select(selectSuperAdminTrainingDetailState)),
      filter(
        ([{ id, tab, force }, state]) =>
          tab === 'ranking' && !isSuperAdminTrainingTabLoaded(state, id, tab, force),
      ),
      map(([{ id }, state]) => ({ id, sessionId: state.rankingSessionId })),
    );
    const fromSelection$: Observable<RankingRequest> = this.actions$.pipe(
      ofType(loadSuperAdminTrainingRanking),
      map(({ id, sessionId }) => ({ id, sessionId })),
    );
    return merge(fromTab$, fromSelection$).pipe(
      withLatestFrom(this.store.select(selectSuperAdminPassword)),
      switchMap(([{ id, sessionId }, password]) =>
        this.trainingService.getRanking(id, sessionId, password ?? '').pipe(
          map((data) => loadSuperAdminTrainingRankingSuccess({ id, sessionId, data })),
          catchError((error) =>
            of(
              loadSuperAdminTrainingRankingFailure({
                id,
                sessionId,
                error: convertErrorToString(error),
              }),
            ),
          ),
        ),
      ),
    );
  });

  loadSessionDetail$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadSuperAdminTrainingSessionDetail),
      withLatestFrom(this.store.select(selectSuperAdminPassword)),
      switchMap(([{ sessionId }, password]) =>
        this.trainingService.getSessionDetail(sessionId, password ?? '').pipe(
          map((data) => loadSuperAdminTrainingSessionDetailSuccess({ sessionId, data })),
          catchError((error) =>
            of(
              loadSuperAdminTrainingSessionDetailFailure({
                sessionId,
                error: convertErrorToString(error),
              }),
            ),
          ),
        ),
      ),
    ),
  );

  // Session actions run one after the other: none of them is dropped.
  forceCloseSession$ = createEffect(() =>
    this.actions$.pipe(
      ofType(forceCloseSuperAdminSession),
      withLatestFrom(this.store.select(selectSuperAdminPassword), this.trainingId$),
      concatMap(([{ sessionId, pendingMatches }, password, id]) =>
        this.trainingService.forceCloseSession(sessionId, pendingMatches, password ?? '').pipe(
          map(() => forceCloseSuperAdminSessionSuccess({ sessionId })),
          catchError((error) =>
            of(
              forceCloseSuperAdminSessionFailure({
                id,
                sessionId,
                error: convertErrorToString(error),
              }),
            ),
          ),
        ),
      ),
    ),
  );

  cancelSession$ = createEffect(() =>
    this.actions$.pipe(
      ofType(cancelSuperAdminSession),
      withLatestFrom(this.store.select(selectSuperAdminPassword), this.trainingId$),
      concatMap(([{ sessionId, confirmationCode }, password, id]) =>
        this.trainingService.cancelSession(sessionId, confirmationCode, password ?? '').pipe(
          map(() => cancelSuperAdminSessionSuccess({ sessionId })),
          catchError((error) =>
            of(
              cancelSuperAdminSessionFailure({ id, sessionId, error: convertErrorToString(error) }),
            ),
          ),
        ),
      ),
    ),
  );

  restoreSession$ = createEffect(() =>
    this.actions$.pipe(
      ofType(restoreSuperAdminSession),
      withLatestFrom(this.store.select(selectSuperAdminPassword), this.trainingId$),
      concatMap(([{ sessionId }, password, id]) =>
        this.trainingService.restoreSession(sessionId, password ?? '').pipe(
          map((status) => restoreSuperAdminSessionSuccess({ sessionId, status })),
          catchError((error) =>
            of(
              restoreSuperAdminSessionFailure({
                id,
                sessionId,
                error: convertErrorToString(error),
              }),
            ),
          ),
        ),
      ),
    ),
  );

  // A session action changes the counts and statuses shown: overview and sessions are reloaded,
  // members and ranking too when already loaded, and the session shown in detail when it is the
  // one acted on.
  reloadAfterSessionAction$ = createEffect(() =>
    this.actions$.pipe(
      ofType(
        forceCloseSuperAdminSessionSuccess,
        cancelSuperAdminSessionSuccess,
        restoreSuperAdminSessionSuccess,
      ),
      withLatestFrom(this.store.select(selectSuperAdminTrainingDetailState)),
      mergeMap(([action, state]) => {
        const { sessionId } = action;
        const reloads: Action[] = [];
        const { trainingId } = state;
        if (trainingId) {
          reloads.push(
            loadSuperAdminTrainingTab({ id: trainingId, tab: 'overview', force: true }),
            loadSuperAdminTrainingTab({ id: trainingId, tab: 'sessions', force: true }),
          );
          // Member stats and rankings leave cancelled sessions out: refresh them when cached.
          if (state.members.data !== null) {
            reloads.push(
              loadSuperAdminTrainingTab({ id: trainingId, tab: 'members', force: true }),
            );
          }
          // A cancelled session leaves the ranking select: the club ranking takes its place.
          if (
            action.type === cancelSuperAdminSessionSuccess.type &&
            state.rankingSessionId === sessionId
          ) {
            reloads.push(loadSuperAdminTrainingRanking({ id: trainingId, sessionId: null }));
          } else if (state.ranking.data !== null) {
            reloads.push(
              loadSuperAdminTrainingRanking({ id: trainingId, sessionId: state.rankingSessionId }),
            );
          }
        }
        if (state.selectedSessionId === sessionId) {
          reloads.push(loadSuperAdminTrainingSessionDetail({ sessionId }));
        }
        return reloads;
      }),
    ),
  );

  private fetchTab(
    id: string,
    tab: SuperAdminTrainingListTab,
    password: string,
  ): Observable<SuperAdminTrainingTabData> {
    switch (tab) {
      case 'overview':
        return this.trainingService.getOverview(id, password).pipe(map((data) => ({ tab, data })));
      case 'sessions':
        return this.trainingService.getSessions(id, password).pipe(map((data) => ({ tab, data })));
      case 'members':
        return this.trainingService.getMembers(id, password).pipe(map((data) => ({ tab, data })));
    }
  }
}
