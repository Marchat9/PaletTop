import { createAction, props } from '@ngrx/store';
import { Nullable } from 'src/app/models/nullable.model';
import {
  SuperAdminTrainingMemberRowDto,
  SuperAdminTrainingOverviewDto,
  SuperAdminTrainingRankingResultDto,
  SuperAdminTrainingSessionDetailDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import {
  PendingMatchesStrategy,
  TrainingSessionStatus,
} from 'src/app/store/training/training.models';

/** Tabs whose content only depends on the training. */
export type SuperAdminTrainingListTab = 'overview' | 'sessions' | 'members';
export type SuperAdminTrainingTab = SuperAdminTrainingListTab | 'ranking';

/**
 * Data loaded by the tabs fetched through `loadSuperAdminTrainingTab`, the `tab` key telling which
 * block it fills. The ranking has its own success action, since it also depends on the session
 * chosen.
 */
export type SuperAdminTrainingTabData =
  | { tab: 'overview'; data: SuperAdminTrainingOverviewDto }
  | { tab: 'sessions'; data: SuperAdminTrainingSessionRowDto[] }
  | { tab: 'members'; data: SuperAdminTrainingMemberRowDto[] };

/**
 * A tab already loaded for this training is only fetched again when `force` is true. The ranking
 * tab loads the leaderboard of the session currently chosen (the club one at first).
 */
export const loadSuperAdminTrainingTab = createAction(
  '[SuperAdminTrainingDetail] Load Tab',
  props<{ id: string; tab: SuperAdminTrainingTab; force: boolean }>(),
);
/** `id` is the training the request was made for: a result for another one is ignored. */
export const loadSuperAdminTrainingTabSuccess = createAction(
  '[SuperAdminTrainingDetail] Load Tab Success',
  props<{ id: string } & SuperAdminTrainingTabData>(),
);
export const loadSuperAdminTrainingTabFailure = createAction(
  '[SuperAdminTrainingDetail] Load Tab Failure',
  props<{ id: string; tab: SuperAdminTrainingTab; error: string }>(),
);

/** Club leaderboard when `sessionId` is null, else the leaderboard of that session. Always fetched. */
export const loadSuperAdminTrainingRanking = createAction(
  '[SuperAdminTrainingDetail] Load Ranking',
  props<{ id: string; sessionId: Nullable<string> }>(),
);
/** Ignored unless both the training and the session chosen are still the current ones. */
export const loadSuperAdminTrainingRankingSuccess = createAction(
  '[SuperAdminTrainingDetail] Load Ranking Success',
  props<{ id: string; sessionId: Nullable<string>; data: SuperAdminTrainingRankingResultDto }>(),
);
export const loadSuperAdminTrainingRankingFailure = createAction(
  '[SuperAdminTrainingDetail] Load Ranking Failure',
  props<{ id: string; sessionId: Nullable<string>; error: string }>(),
);

/** Selects a session and loads its rounds. Always fetched. */
export const loadSuperAdminTrainingSessionDetail = createAction(
  '[SuperAdminTrainingDetail] Load Session Detail',
  props<{ sessionId: string }>(),
);
/** Ignored unless the session is still the selected one. */
export const loadSuperAdminTrainingSessionDetailSuccess = createAction(
  '[SuperAdminTrainingDetail] Load Session Detail Success',
  props<{ sessionId: string; data: SuperAdminTrainingSessionDetailDto }>(),
);
export const loadSuperAdminTrainingSessionDetailFailure = createAction(
  '[SuperAdminTrainingDetail] Load Session Detail Failure',
  props<{ sessionId: string; error: string }>(),
);
/** Unselects the session shown in detail. */
export const clearSuperAdminTrainingSessionDetail = createAction(
  '[SuperAdminTrainingDetail] Clear Session Detail',
);

/**
 * Failure of a session action. `id` is the training shown when the action was asked: a failure
 * arriving once another training is shown is ignored.
 */
export interface SuperAdminSessionActionFailure {
  id: Nullable<string>;
  sessionId: string;
  error: string;
}

export const forceCloseSuperAdminSession = createAction(
  '[SuperAdminTrainingDetail] Force Close Session',
  props<{ sessionId: string; pendingMatches: PendingMatchesStrategy }>(),
);
export const forceCloseSuperAdminSessionSuccess = createAction(
  '[SuperAdminTrainingDetail] Force Close Session Success',
  props<{ sessionId: string }>(),
);
export const forceCloseSuperAdminSessionFailure = createAction(
  '[SuperAdminTrainingDetail] Force Close Session Failure',
  props<SuperAdminSessionActionFailure>(),
);

/** `confirmationCode` is the session code typed again by the super-admin. */
export const cancelSuperAdminSession = createAction(
  '[SuperAdminTrainingDetail] Cancel Session',
  props<{ sessionId: string; confirmationCode: string }>(),
);
export const cancelSuperAdminSessionSuccess = createAction(
  '[SuperAdminTrainingDetail] Cancel Session Success',
  props<{ sessionId: string }>(),
);
export const cancelSuperAdminSessionFailure = createAction(
  '[SuperAdminTrainingDetail] Cancel Session Failure',
  props<SuperAdminSessionActionFailure>(),
);

export const restoreSuperAdminSession = createAction(
  '[SuperAdminTrainingDetail] Restore Session',
  props<{ sessionId: string }>(),
);
/** `status` is the one the session went back to. */
export const restoreSuperAdminSessionSuccess = createAction(
  '[SuperAdminTrainingDetail] Restore Session Success',
  props<{ sessionId: string; status: TrainingSessionStatus }>(),
);
export const restoreSuperAdminSessionFailure = createAction(
  '[SuperAdminTrainingDetail] Restore Session Failure',
  props<SuperAdminSessionActionFailure>(),
);
/** Hides the error of the last failed session action (another tab was opened). */
export const dismissSuperAdminSessionActionError = createAction(
  '[SuperAdminTrainingDetail] Dismiss Session Action Error',
);

export const clearSuperAdminTrainingDetail = createAction('[SuperAdminTrainingDetail] Clear');
