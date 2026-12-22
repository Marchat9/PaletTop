import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, map, of, switchMap, takeUntil } from 'rxjs';
import { SuperAdminService } from 'src/app/services/super-admin.service';
import {
  clearSuperAdminSession,
  connectSuperAdmin,
  connectSuperAdminFailure,
  connectSuperAdminSuccess,
} from './superadmin.actions';
import { addNotification } from '../app-config/app-config.actions';
import {
  deleteSuperAdminClubsSuccess,
  mergeSuperAdminClubsSuccess,
  renameSuperAdminClubSuccess,
} from '../superadmin-clubs/superadmin-clubs.actions';
import {
  changeSuperAdminTournamentsStatusSuccess,
  deleteSuperAdminTournamentsSuccess,
  resetSuperAdminTournamentPasswordSuccess,
} from '../superadmin-tournaments/superadmin-tournaments.actions';
import {
  cancelSuperAdminSessionSuccess,
  forceCloseSuperAdminSessionSuccess,
  restoreSuperAdminSessionSuccess,
} from '../superadmin-training-detail/superadmin-training-detail.actions';
import {
  deleteSuperAdminTrainingsSuccess,
  resetSuperAdminTrainingPasswordSuccess,
} from '../superadmin-trainings/superadmin-trainings.actions';
import { newId } from 'src/app/utils/unique-id.util';

/** What the super-admin reads once the server has confirmed an action. */
const DONE_MESSAGES: Record<string, string> = {
  [renameSuperAdminClubSuccess.type]: 'Club renommé.',
  [deleteSuperAdminClubsSuccess.type]: 'Suppression effectuée.',
  [mergeSuperAdminClubsSuccess.type]: 'Clubs fusionnés.',
  [changeSuperAdminTournamentsStatusSuccess.type]: 'Statut modifié.',
  [deleteSuperAdminTournamentsSuccess.type]: 'Suppression effectuée.',
  [resetSuperAdminTournamentPasswordSuccess.type]: 'Mot de passe réinitialisé.',
  [deleteSuperAdminTrainingsSuccess.type]: 'Suppression effectuée.',
  [resetSuperAdminTrainingPasswordSuccess.type]: 'Mot de passe réinitialisé.',
  [cancelSuperAdminSessionSuccess.type]: 'Session annulée.',
  [forceCloseSuperAdminSessionSuccess.type]: 'Session clôturée.',
  [restoreSuperAdminSessionSuccess.type]: 'Session rétablie.',
};

@Injectable()
export class SuperAdminEffects {
  private readonly actions$ = inject(Actions);
  private readonly superAdminService = inject(SuperAdminService);

  connectSuperAdmin$ = createEffect(() =>
    this.actions$.pipe(
      ofType(connectSuperAdmin),
      switchMap(({ password }) =>
        this.superAdminService.login(password).pipe(
          takeUntil(this.actions$.pipe(ofType(clearSuperAdminSession))),
          map(() => connectSuperAdminSuccess({ password })),
          catchError((error: unknown) => {
            let message: string;
            switch (true) {
              case error instanceof HttpErrorResponse && error.status === 429:
                message = 'Trop de tentatives. Veuillez réessayer plus tard.';
                break;
              case error instanceof HttpErrorResponse && error.status === 401:
                message = 'Mot de passe invalide';
                break;
              default:
                message = 'Erreur inconnue';
                break;
            }
            return of(connectSuperAdminFailure({ error: message }));
          }),
        ),
      ),
    ),
  );

  confirmAction$ = createEffect(() =>
    this.actions$.pipe(
      ofType(
        renameSuperAdminClubSuccess,
        deleteSuperAdminClubsSuccess,
        mergeSuperAdminClubsSuccess,
        changeSuperAdminTournamentsStatusSuccess,
        deleteSuperAdminTournamentsSuccess,
        resetSuperAdminTournamentPasswordSuccess,
        deleteSuperAdminTrainingsSuccess,
        resetSuperAdminTrainingPasswordSuccess,
        cancelSuperAdminSessionSuccess,
        forceCloseSuperAdminSessionSuccess,
        restoreSuperAdminSessionSuccess,
      ),
      map(({ type }) =>
        addNotification({
          notification: {
            id: newId(),
            message: DONE_MESSAGES[type],
            typeIcon: 'success',
            type: 'Super-admin',
            createdAt: Date.now(),
          },
        }),
      ),
    ),
  );
}
