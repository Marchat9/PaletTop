import { createReducer, on } from '@ngrx/store';
import { Nullable } from 'src/app/models/nullable.model';
import { TeamRosterDto } from 'src/app/models/team-roster.model';
import { wsRostersUpdated } from '../realtime/realtime.actions';
import { loadRosters, loadRostersFailure, loadRostersSuccess } from './roster.actions';

export interface RosterState {
  tournamentCode: Nullable<string>;
  rosters: TeamRosterDto[];
}

export const initialRosterState: RosterState = {
  tournamentCode: null,
  rosters: [],
};

export const rosterReducer = createReducer(
  initialRosterState,
  on(loadRosters, (state, { tournamentCode }): RosterState => ({
    tournamentCode,
    rosters: state.tournamentCode === tournamentCode ? state.rosters : [],
  })),
  on(loadRostersSuccess, (state, { tournamentCode, rosters }): RosterState =>
    state.tournamentCode === tournamentCode ? { ...state, rosters } : state,
  ),
  on(loadRostersFailure, (state): RosterState => ({ ...state, rosters: [] })),
  on(wsRostersUpdated, (state, { rosters }): RosterState => ({ ...state, rosters })),
);
