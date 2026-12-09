import { inject, Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, map, of, switchMap, takeUntil } from 'rxjs';
import { RosterService } from 'src/app/services/roster.service';
import { wsRostersUpdated } from '../realtime/realtime.actions';
import { loadSpectatorTournament } from '../spectator/spectator.actions';
import { loadTournamentInformation } from '../tournament/tournament.actions';
import { loadRosters, loadRostersFailure, loadRostersSuccess } from './roster.actions';

@Injectable()
export class RosterEffects {
  private readonly actions$ = inject(Actions);
  private readonly rosterService = inject(RosterService);

  /** The player and spectator pages load their tournament again on resync: the rosters follow. */
  loadWithTournament$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadTournamentInformation, loadSpectatorTournament),
      map(({ tournamentCode }) => loadRosters({ tournamentCode })),
    ),
  );

  load$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadRosters),
      switchMap(({ tournamentCode }) =>
        this.rosterService.getRosters(tournamentCode).pipe(
          // A live update received meanwhile is newer than this answer.
          takeUntil(this.actions$.pipe(ofType(wsRostersUpdated))),
          map((payload) => loadRostersSuccess({ tournamentCode, payload })),
          catchError(() => of(loadRostersFailure())),
        ),
      ),
    ),
  );
}
