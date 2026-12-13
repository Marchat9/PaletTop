import { createFeatureSelector, createSelector } from '@ngrx/store';
import { DEFAULT_TEAM_DISPLAY } from 'src/app/models/team-display.model';
import { toTeamRosters } from 'src/app/utils/team-roster.util';
import { RosterState } from './roster.reducer';

export const rosterFeatureKey = 'roster';

const selectRosterState = createFeatureSelector<RosterState>(rosterFeatureKey);

export const selectTeamRosters = createSelector(selectRosterState, (state) =>
  toTeamRosters(state?.rosters ?? []),
);

/** How the public screens show a team: the mode the server last announced. */
export const selectTeamDisplay = createSelector(
  selectRosterState,
  (state) => state?.teamDisplay ?? DEFAULT_TEAM_DISPLAY,
);
