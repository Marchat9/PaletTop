import { createAction, props } from '@ngrx/store';
import { TeamRosterDto } from 'src/app/models/team-roster.model';

export const loadRosters = createAction(
  '[Roster] Load Rosters',
  props<{ tournamentCode: string }>(),
);
export const loadRostersSuccess = createAction(
  '[Roster] Load Rosters Success',
  props<{ tournamentCode: string; rosters: TeamRosterDto[] }>(),
);
/** Silent: the screens simply show the team names alone. */
export const loadRostersFailure = createAction('[Roster] Load Rosters Failure');
