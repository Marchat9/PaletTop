import { createFeatureSelector, createSelector } from '@ngrx/store';
import { toTeamRosters } from 'src/app/utils/team-roster.util';
import { RosterState } from './roster.reducer';

export const rosterFeatureKey = 'roster';

const selectRosterState = createFeatureSelector<RosterState>(rosterFeatureKey);

export const selectTeamRosters = createSelector(selectRosterState, (state) =>
  toTeamRosters(state?.rosters ?? []),
);
