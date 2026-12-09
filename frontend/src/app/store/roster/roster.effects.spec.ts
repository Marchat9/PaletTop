import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action } from '@ngrx/store';
import { firstValueFrom, of, Subject, throwError, toArray, take } from 'rxjs';
import { vi } from 'vitest';
import { RosterService } from 'src/app/services/roster.service';
import { loadSpectatorTournament } from '../spectator/spectator.actions';
import { loadTournamentInformation } from '../tournament/tournament.actions';
import { loadRosters, loadRostersFailure, loadRostersSuccess } from './roster.actions';
import { RosterEffects } from './roster.effects';

const PAYLOAD = {
  teamDisplay: 'name_players' as const,
  rosters: [{ teamId: 'a', players: ['Ana'] }],
};

function setup(getRosters = vi.fn(() => of(PAYLOAD))) {
  const actions$ = new Subject<Action>();
  TestBed.configureTestingModule({
    providers: [
      RosterEffects,
      provideMockActions(() => actions$),
      { provide: RosterService, useValue: { getRosters } },
    ],
  });
  return { effects: TestBed.inject(RosterEffects), actions$ };
}

describe('RosterEffects', () => {
  it('loads the rosters with the player and the spectator pages, resync included', async () => {
    const { effects, actions$ } = setup();
    const emitted = firstValueFrom(effects.loadWithTournament$.pipe(take(2), toArray()));

    actions$.next(loadTournamentInformation({ tournamentCode: 'ABCD', teamCode: '1234' }));
    actions$.next(loadSpectatorTournament({ tournamentCode: 'EFGH' }));

    expect(await emitted).toEqual([
      loadRosters({ tournamentCode: 'ABCD' }),
      loadRosters({ tournamentCode: 'EFGH' }),
    ]);
  });

  it('fetches them', async () => {
    const { effects, actions$ } = setup();
    const result = firstValueFrom(effects.load$);

    actions$.next(loadRosters({ tournamentCode: 'ABCD' }));

    expect(await result).toEqual(loadRostersSuccess({ tournamentCode: 'ABCD', payload: PAYLOAD }));
  });

  it('reports a failure without a message to the user', async () => {
    const { effects, actions$ } = setup(vi.fn(() => throwError(() => new Error('down'))));
    const result = firstValueFrom(effects.load$);

    actions$.next(loadRosters({ tournamentCode: 'ABCD' }));

    expect(await result).toEqual(loadRostersFailure());
  });
});
