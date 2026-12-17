import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Action, Store } from '@ngrx/store';
import { Router } from '@angular/router';
import { catchError, filter, from, map, of, switchMap, withLatestFrom, concatMap } from 'rxjs';
import { TeamService } from 'src/app/services/team.service';
import { TournamentService } from 'src/app/services/tournament.service';
import { convertErrorToString } from 'src/app/utils/api-call.utils';
import { withTimeoutAndOneRetry } from 'src/app/utils/reload-retry.util';
import {
  addNotification,
  removeLocalStorageData,
  setLocalStorageData,
} from '../app-config/app-config.actions';
import {
  STORAGE_TOURNAMENT_CODE_KEY,
  STORAGE_TOURNAMENT_PASSWORD_KEY,
  STORAGE_TOURNAMENT_PLAYER_CODE_KEY,
  STORAGE_TOURNAMENT_TEAM_CODE_KEY,
} from '../app-config/app-config.effects';
import { resetRankingTournament } from '../ranking/ranking.actions';
import {
  createTournament,
  createTournamentFailure,
  createTournamentSuccess,
  disconnectTournamentAdministrator,
  forgetTournamentPlayerCodes,
  loadTournamentInformation,
  loadTournamentInformationFailure,
  loadTournamentInformationSuccess,
  resetTournament,
} from './tournament.actions';
import {
  connectTournamentAdministrator,
  connectTournamentAdministratorFailure,
  connectTournamentAdministratorSuccess,
  removeTournamentAdministratorTeam,
  removeTournamentAdministratorTeamFailure,
  removeTournamentAdministratorTeamSuccess,
  updateTournamentAdministratorConfiguration,
  updateTournamentAdministratorConfigurationFailure,
  updateTournamentAdministratorConfigurationSuccess,
  updateTournamentDisplay,
  updateTournamentDisplayFailure,
  updateTournamentDisplaySuccess,
  updateTournamentAdministratorSingleTeam,
  updateTournamentAdministratorSingleTeamFailure,
  updateTournamentAdministratorSingleTeamSuccess,
  updateTournamentAdministratorTeam,
  updateTournamentAdministratorTeamFailure,
  updateTournamentAdministratorTeamSuccess,
} from './tournament.admin.actions';
import {
  completeTournament,
  completeTournamentFailure,
  completeTournamentSuccess,
  cancelSession,
  cancelSessionFailure,
  cancelSessionSuccess,
  nextSession,
  nextSessionFailure,
  nextSessionSuccess,
  startTournament,
  startTournamentFailure,
  startTournamentSuccess,
} from './tournament.match.actions';
import {
  selectCurrentTournamentAdminInformations,
  selectCurrentTournamentData,
  selectCurrentTournamentPlayerInformations,
} from './tournament.selectors';
import { buildImportSummaryMessage } from 'src/app/utils/import-summary.util';
import { newId } from 'src/app/utils/unique-id.util';

@Injectable()
export class TournamentEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly tournamentService = inject(TournamentService);
  private readonly teamService = inject(TeamService);
  private readonly router = inject(Router);

  getTournamentInformations$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadTournamentInformation),
      withLatestFrom(this.store.select(selectCurrentTournamentPlayerInformations)),
      switchMap(([{ tournamentCode, teamCode }, savedCodes]) =>
        this.tournamentService.joinTournamentAsPlayer(tournamentCode, teamCode).pipe(
          withTimeoutAndOneRetry(),
          switchMap((tournament) =>
            of(
              loadTournamentInformationSuccess({ tournament, teamCode }),
              setLocalStorageData({
                key: STORAGE_TOURNAMENT_PLAYER_CODE_KEY,
                value: tournament.code,
              }),
              setLocalStorageData({ key: STORAGE_TOURNAMENT_TEAM_CODE_KEY, value: teamCode }),
            ),
          ),
          catchError((error) => {
            const failureAction = loadTournamentInformationFailure({
              error: convertErrorToString(error),
            });
            // Only a refusal of the saved codes themselves forgets them: a typo in other codes or a
            // network failure leaves them in place.
            const savedCodesRefused =
              error instanceof HttpErrorResponse &&
              error.status === 404 &&
              savedCodes?.tournamentCode.toUpperCase() === tournamentCode.toUpperCase() &&
              savedCodes.teamCode === teamCode;

            return savedCodesRefused
              ? of(
                  failureAction,
                  forgetTournamentPlayerCodes(),
                  removeLocalStorageData({ key: STORAGE_TOURNAMENT_PLAYER_CODE_KEY }),
                  removeLocalStorageData({ key: STORAGE_TOURNAMENT_TEAM_CODE_KEY }),
                )
              : of(failureAction);
          }),
        ),
      ),
    ),
  );

  createTournament$ = createEffect(() =>
    this.actions$.pipe(
      ofType(createTournament),
      switchMap(({ configuration }) =>
        this.tournamentService.createTournament(configuration).pipe(
          switchMap((tournament) =>
            of(
              createTournamentSuccess({ tournament, password: configuration.adminPassword }),
              setLocalStorageData({ key: STORAGE_TOURNAMENT_CODE_KEY, value: configuration.code }),
              setLocalStorageData({
                key: STORAGE_TOURNAMENT_PASSWORD_KEY,
                value: configuration.adminPassword,
              }),
            ),
          ),
          catchError((error) =>
            of(createTournamentFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  connectTournamentAdministrator$ = createEffect(() =>
    this.actions$.pipe(
      ofType(connectTournamentAdministrator),
      switchMap(({ code, password }) =>
        this.tournamentService.getAdminTournament(code, password).pipe(
          switchMap((tournament) =>
            of(
              connectTournamentAdministratorSuccess({ tournament }),
              setLocalStorageData({ key: STORAGE_TOURNAMENT_CODE_KEY, value: code }),
              setLocalStorageData({ key: STORAGE_TOURNAMENT_PASSWORD_KEY, value: password }),
            ),
          ),
          catchError((error) =>
            of(connectTournamentAdministratorFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  updateTournamentDisplay$ = createEffect(() =>
    this.actions$.pipe(
      ofType(updateTournamentDisplay),
      concatMap(({ code, password, teamDisplay, previous }) =>
        this.tournamentService.updateDisplay(code, password, teamDisplay).pipe(
          map((tournament) => updateTournamentDisplaySuccess({ tournament })),
          catchError(() =>
            of(
              updateTournamentDisplayFailure({ previous }),
              addNotification({
                notification: {
                  id: newId(),
                  message: "Impossible de modifier l'affichage des joueurs.",
                  typeIcon: 'error',
                  type: 'Configuration de tournoi',
                  createdAt: Date.now(),
                },
              }),
            ),
          ),
        ),
      ),
    ),
  );

  updateTournamentConfiguration$ = createEffect(() =>
    this.actions$.pipe(
      ofType(updateTournamentAdministratorConfiguration),
      withLatestFrom(this.store.select(selectCurrentTournamentAdminInformations)),
      switchMap(([{ idtournament, tournament }, adminInformation]) =>
        this.tournamentService
          .updateTournamentConfiguration(idtournament, tournament, adminInformation?.password ?? '')
          .pipe(
            switchMap((tournament) => {
              const actions: Action[] = [
                updateTournamentAdministratorConfigurationSuccess({ tournament }),
                addNotification({
                  notification: {
                    id: newId(),
                    message: 'Modification de la configuration du tournoi réussi.',
                    typeIcon: 'success',
                    type: 'Configuration de tournoi',
                    createdAt: Date.now(),
                  },
                }),
              ];

              if (!adminInformation?.password || tournament.code === adminInformation.code) {
                return of(...actions);
              }
              // The code changed: only the URL is moved here. The page sees its route code change
              // and reconnects the admin with it, which moves the admin session, the stored code and
              // the websocket room. Connecting here as well would connect twice. The URL goes first:
              // the new tournament in the store under the old route, the page would reconnect with
              // the old code and lose the session.
              return from(
                this.router.navigate(['/admin/tournament', tournament.code], { replaceUrl: true }),
              ).pipe(switchMap(() => of(...actions)));
            }),
            catchError((error) =>
              of(
                updateTournamentAdministratorConfigurationFailure({
                  error: convertErrorToString(error),
                }),
              ),
            ),
          ),
      ),
    ),
  );

  updateTournamentTeam$ = createEffect(() =>
    this.actions$.pipe(
      ofType(updateTournamentAdministratorTeam),
      withLatestFrom(this.store.select(selectCurrentTournamentAdminInformations)),
      switchMap(([{ code, teams, importSummary }, adminInformation]) =>
        this.tournamentService
          .addTeamsToTournament(code, teams, adminInformation?.password ?? '')
          .pipe(
            switchMap((tournament) =>
              of(updateTournamentAdministratorTeamSuccess({ tournament, importSummary })),
            ),
            catchError((error) =>
              of(updateTournamentAdministratorTeamFailure({ error: convertErrorToString(error) })),
            ),
          ),
      ),
    ),
  );

  teamsImportedNotification$ = createEffect(() =>
    this.actions$.pipe(
      ofType(updateTournamentAdministratorTeamSuccess),
      filter(({ importSummary }) => !!importSummary),
      map(({ importSummary }) =>
        addNotification({
          notification: {
            id: newId(),
            message: buildImportSummaryMessage(
              importSummary!.importedCount,
              importSummary!.ignoredCount,
            ),
            typeIcon: 'success',
            type: 'Import des équipes',
            createdAt: Date.now(),
          },
        }),
      ),
    ),
  );

  updateSingleTeam$ = createEffect(() =>
    this.actions$.pipe(
      ofType(updateTournamentAdministratorSingleTeam),
      withLatestFrom(this.store.select(selectCurrentTournamentAdminInformations)),
      switchMap(([{ tournamentCode, teamCode, teamId, teamData }, adminInformation]) =>
        this.teamService
          .updateTeam(tournamentCode, teamCode, {
            code: tournamentCode,
            password: adminInformation?.password ?? '',
            teamId,
            teamData,
          })
          .pipe(
            switchMap((team) => of(updateTournamentAdministratorSingleTeamSuccess({ team }))),
            catchError((error) =>
              of(
                updateTournamentAdministratorSingleTeamFailure({
                  error: convertErrorToString(error),
                }),
              ),
            ),
          ),
      ),
    ),
  );

  removeTeam$ = createEffect(() =>
    this.actions$.pipe(
      ofType(removeTournamentAdministratorTeam),
      withLatestFrom(this.store.select(selectCurrentTournamentAdminInformations)),
      switchMap(([{ tournamentCode, teamCode, teamId }, adminInformation]) =>
        this.teamService
          .deleteTeam(tournamentCode, teamCode, {
            code: tournamentCode,
            password: adminInformation?.password ?? '',
            teamId,
          })
          .pipe(
            switchMap(() => of(removeTournamentAdministratorTeamSuccess({ teamId }))),
            catchError((error) =>
              of(
                removeTournamentAdministratorTeamFailure({
                  error: convertErrorToString(error),
                }),
              ),
            ),
          ),
      ),
    ),
  );

  startTournament$ = createEffect(() =>
    this.actions$.pipe(
      ofType(startTournament),
      withLatestFrom(
        this.store.select(selectCurrentTournamentAdminInformations),
        this.store.select(selectCurrentTournamentData),
      ),
      switchMap(([{ launchChoice }, adminInfo, tournament]) =>
        this.tournamentService
          .start(adminInfo!.code, {
            password: adminInfo!.password,
            competitionMode: tournament!.configuration.competitionMode,
            competitionModeStartOptions: launchChoice,
          })
          .pipe(
            switchMap((tournament) => of(startTournamentSuccess({ tournament }))),
            catchError((error) =>
              of(
                startTournamentFailure({
                  error: convertErrorToString(error),
                  teamCountChanged:
                    error instanceof HttpErrorResponse && error.status === HttpStatusCode.Conflict,
                }),
              ),
            ),
          ),
      ),
    ),
  );

  nextSession$ = createEffect(() =>
    this.actions$.pipe(
      ofType(nextSession),
      withLatestFrom(this.store.select(selectCurrentTournamentAdminInformations)),
      switchMap(([, adminInfo]) =>
        this.tournamentService.nextSession(adminInfo!.code, adminInfo!.password).pipe(
          switchMap((tournament) => of(nextSessionSuccess({ tournament }))),
          catchError((error) => of(nextSessionFailure({ error: convertErrorToString(error) }))),
        ),
      ),
    ),
  );

  cancelSession$ = createEffect(() =>
    this.actions$.pipe(
      ofType(cancelSession),
      withLatestFrom(this.store.select(selectCurrentTournamentAdminInformations)),
      switchMap(([{ confirmLoseScores }, adminInfo]) =>
        this.tournamentService
          .cancelLastSession(adminInfo!.code, adminInfo!.password, confirmLoseScores)
          .pipe(
            map((tournament) => cancelSessionSuccess({ tournament })),
            catchError((error) => of(cancelSessionFailure({ error: convertErrorToString(error) }))),
          ),
      ),
    ),
  );

  completeTournament$ = createEffect(() =>
    this.actions$.pipe(
      ofType(completeTournament),
      withLatestFrom(this.store.select(selectCurrentTournamentAdminInformations)),
      switchMap(([, adminInfo]) =>
        this.tournamentService.completeTournament(adminInfo!.code, adminInfo!.password).pipe(
          switchMap((tournament) => of(completeTournamentSuccess({ tournament }))),
          catchError((error) =>
            of(completeTournamentFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  disconnectTournamentAdministrator$ = createEffect(() =>
    this.actions$.pipe(
      ofType(disconnectTournamentAdministrator, createTournament),
      switchMap(() =>
        of(
          resetTournament(),
          resetRankingTournament(),
          removeLocalStorageData({ key: STORAGE_TOURNAMENT_CODE_KEY }),
          removeLocalStorageData({ key: STORAGE_TOURNAMENT_PASSWORD_KEY }),
        ),
      ),
    ),
  );

  tournamentActionErrors$ = createEffect(() =>
    this.actions$.pipe(
      ofType(
        startTournamentFailure,
        nextSessionFailure,
        cancelSessionFailure,
        completeTournamentFailure,
        updateTournamentAdministratorTeamFailure,
        updateTournamentAdministratorConfigurationFailure,
        updateTournamentAdministratorSingleTeamFailure,
        removeTournamentAdministratorTeamFailure,
      ),
      // A start refused because the teams moved is answered by the page with a new check.
      filter((action) => action.type !== startTournamentFailure.type || !action.teamCountChanged),
      map(({ error }) =>
        addNotification({
          notification: {
            id: newId(),
            message: error,
            typeIcon: 'error',
            type: 'error',
            createdAt: Date.now(),
          },
        }),
      ),
    ),
  );
}
