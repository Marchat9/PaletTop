import { createFeatureSelector, createSelector } from '@ngrx/store';
import { SuperAdminTournamentDetailState } from './superadmin-tournament-detail.reducer';

export const superAdminTournamentDetailFeatureKey = 'superAdminTournamentDetail';

export const selectSuperAdminTournamentDetailState =
  createFeatureSelector<SuperAdminTournamentDetailState>(superAdminTournamentDetailFeatureKey);

export const selectSuperAdminTournamentOverview = createSelector(
  selectSuperAdminTournamentDetailState,
  (state) => state.overview,
);
export const selectSuperAdminTournamentTeams = createSelector(
  selectSuperAdminTournamentDetailState,
  (state) => state.teams,
);
export const selectSuperAdminTournamentRounds = createSelector(
  selectSuperAdminTournamentDetailState,
  (state) => state.rounds,
);
export const selectSuperAdminTournamentRanking = createSelector(
  selectSuperAdminTournamentDetailState,
  (state) => state.ranking,
);
export const selectSuperAdminTournamentConfiguration = createSelector(
  selectSuperAdminTournamentDetailState,
  (state) => state.configuration,
);
