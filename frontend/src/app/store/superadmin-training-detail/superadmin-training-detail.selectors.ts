import { createFeatureSelector, createSelector } from '@ngrx/store';
import { SuperAdminTrainingDetailState } from './superadmin-training-detail.reducer';

export const superAdminTrainingDetailFeatureKey = 'superAdminTrainingDetail';

export const selectSuperAdminTrainingDetailState =
  createFeatureSelector<SuperAdminTrainingDetailState>(superAdminTrainingDetailFeatureKey);

export const selectSuperAdminTrainingOverview = createSelector(
  selectSuperAdminTrainingDetailState,
  (state) => state.overview,
);
export const selectSuperAdminTrainingSessions = createSelector(
  selectSuperAdminTrainingDetailState,
  (state) => state.sessions,
);
export const selectSuperAdminTrainingSelectedSessionId = createSelector(
  selectSuperAdminTrainingDetailState,
  (state) => state.selectedSessionId,
);
export const selectSuperAdminTrainingSelectedSession = createSelector(
  selectSuperAdminTrainingDetailState,
  (state) => state.selectedSession,
);
export const selectSuperAdminTrainingMembers = createSelector(
  selectSuperAdminTrainingDetailState,
  (state) => state.members,
);
export const selectSuperAdminTrainingRankingSessionId = createSelector(
  selectSuperAdminTrainingDetailState,
  (state) => state.rankingSessionId,
);
export const selectSuperAdminTrainingRanking = createSelector(
  selectSuperAdminTrainingDetailState,
  (state) => state.ranking,
);
export const selectSuperAdminTrainingSessionAction = createSelector(
  selectSuperAdminTrainingDetailState,
  (state) => state.sessionAction,
);
