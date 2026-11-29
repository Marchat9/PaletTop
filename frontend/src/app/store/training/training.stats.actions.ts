import { createAction, props } from '@ngrx/store';
import {
  StartManualSeasonInput,
  TrainingClubRankingDto,
  TrainingMemberStatsDto,
  TrainingSeasonDto,
} from './training.models';

// The training code and the admin password come from the admin training state.

// --------- Club ranking (admin) ---------
export const loadClubRanking = createAction(
  '[Training Stats] Load Club Ranking',
  props<{ seasonId?: string }>(),
);
export const loadClubRankingSuccess = createAction(
  '[Training Stats] Load Club Ranking Success',
  props<{ ranking: TrainingClubRankingDto }>(),
);
export const loadClubRankingFailure = createAction(
  '[Training Stats] Load Club Ranking Failure',
  props<{ error: string }>(),
);
// -------------------------------------------------------

// --------- Seasons (admin) ---------
export const startManualSeason = createAction(
  '[Training Stats] Start Manual Season',
  props<{ input: StartManualSeasonInput }>(),
);
export const resumeAutomaticSeasons = createAction('[Training Stats] Resume Automatic Seasons');
export const manageSeasonSuccess = createAction(
  '[Training Stats] Manage Season Success',
  props<{ seasons: TrainingSeasonDto[] }>(),
);
export const manageSeasonFailure = createAction(
  '[Training Stats] Manage Season Failure',
  props<{ error: string }>(),
);
// -------------------------------------------------------

// --------- Member statistics (admin, or the player themself) ---------
export const loadMemberStats = createAction(
  '[Training Stats] Load Member Stats',
  props<{ memberId: string; seasonId?: string }>(),
);
export const loadOwnStats = createAction(
  '[Training Stats] Load Own Stats',
  props<{ sessionCode: string; participantCode: string; seasonId?: string }>(),
);
export const loadMemberStatsSuccess = createAction(
  '[Training Stats] Load Member Stats Success',
  props<{ stats: TrainingMemberStatsDto }>(),
);
export const loadMemberStatsFailure = createAction(
  '[Training Stats] Load Member Stats Failure',
  props<{ error: string }>(),
);
// -------------------------------------------------------
