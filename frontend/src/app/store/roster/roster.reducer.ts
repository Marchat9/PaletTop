import { createReducer, on } from '@ngrx/store';
import { Nullable } from 'src/app/models/nullable.model';
import { DEFAULT_TEAM_DISPLAY, TeamDisplayMode } from 'src/app/models/team-display.model';
import { TeamRosterDto } from 'src/app/models/team-roster.model';
import { wsRostersUpdated } from '../realtime/realtime.actions';
import { loadRosters, loadRostersFailure, loadRostersSuccess } from './roster.actions';

export interface RosterState {
  tournamentCode: Nullable<string>;
  teamDisplay: TeamDisplayMode;
  rosters: TeamRosterDto[];
}

export const initialRosterState: RosterState = {
  tournamentCode: null,
  teamDisplay: DEFAULT_TEAM_DISPLAY,
  rosters: [],
};

export const rosterReducer = createReducer(
  initialRosterState,
  on(loadRosters, (state, { tournamentCode }): RosterState =>
    state.tournamentCode === tournamentCode ? state : { ...initialRosterState, tournamentCode },
  ),
  on(loadRostersSuccess, (state, { tournamentCode, payload }): RosterState =>
    state.tournamentCode === tournamentCode ? { ...state, ...payload } : state,
  ),
  on(loadRostersFailure, (state): RosterState => ({ ...state, rosters: [] })),
  on(wsRostersUpdated, (state, { teamDisplay, rosters }): RosterState => ({
    ...state,
    teamDisplay,
    rosters,
  })),
);
