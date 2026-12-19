import { createAction, props } from '@ngrx/store';
import {
  TrainingClubRankingDto,
  TrainingMemberStatsDto,
  TrainingSeasonDto,
  TrainingSeasonInput,
} from './training.models';

// The training code and the admin password come from the admin training state.

// --------- Club ranking (admin) ---------
export const loadClubRanking = createAction(
  '[Training Stats] Load Club Ranking',
  props<{ seasonId?: string }>(),
);
/**
 * The club ranking read with a player's codes. It answers with `loadClubRankingSuccess` and
 * `loadClubRankingFailure`; without `seasonId`, the newest season.
 */
export const loadClubMemberRanking = createAction(
  '[Training Stats] Load Club Member Ranking',
  props<{ clubCode: string; memberCode: string; seasonId?: string }>(),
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
export const createSeason = createAction(
  '[Training Stats] Create Season',
  props<{ input: TrainingSeasonInput }>(),
);
export const updateSeason = createAction(
  '[Training Stats] Update Season',
  props<{ seasonId: string; input: TrainingSeasonInput }>(),
);
export const deleteSeason = createAction(
  '[Training Stats] Delete Season',
  props<{ seasonId: string }>(),
);
export const manageSeasonSuccess = createAction(
  '[Training Stats] Manage Season Success',
  props<{ seasons: TrainingSeasonDto[] }>(),
);
export const manageSeasonFailure = createAction(
  '[Training Stats] Manage Season Failure',
  props<{ error: string }>(),
);

// --------- Sessions left out of the statistics (admin) ---------
export const setSessionCountsInStats = createAction(
  '[Training Stats] Set Session Counts In Stats',
  props<{ sessionCode: string; countsInStats: boolean }>(),
);
export const setSessionCountsInStatsSuccess = createAction(
  '[Training Stats] Set Session Counts In Stats Success',
);
/** `previous` is the value the switch goes back to. */
export const setSessionCountsInStatsFailure = createAction(
  '[Training Stats] Set Session Counts In Stats Failure',
  props<{ sessionCode: string; previous: boolean; error: string }>(),
);
// -------------------------------------------------------

// --------- Member statistics (admin, or the player themself) ---------
export const loadMemberStats = createAction(
  '[Training Stats] Load Member Stats',
  props<{ memberId: string; seasonId?: string }>(),
);
/** The player's own statistics to load, from their session and participant codes. */
export interface LoadOwnStatsRequest {
  sessionCode: string;
  participantCode: string;
  seasonId?: string;
  /** Refreshed at the end of a round or at the close: its new badge tiers get a toast. */
  live?: boolean;
  /** The same participant reloaded (live, resync): the stats on screen stay until the answer. */
  refresh?: boolean;
}

export const loadOwnStats = createAction(
  '[Training Stats] Load Own Stats',
  props<LoadOwnStatsRequest>(),
);
/** A club member's statistics, from the club and member codes (the club view's player). */
export const loadClubMemberStats = createAction(
  '[Training Stats] Load Club Member Stats',
  props<{ clubCode: string; memberCode: string; seasonId?: string }>(),
);
export const loadMemberStatsSuccess = createAction(
  '[Training Stats] Load Member Stats Success',
  props<{ stats: TrainingMemberStatsDto; live: boolean }>(),
);
/** The participant has no statistics (a guest): nothing to show, and no error either. */
export const loadOwnStatsUnavailable = createAction('[Training Stats] Load Own Stats Unavailable');
/** `status`: HTTP status of the refusal, null without an answer (network). */
export const loadMemberStatsFailure = createAction(
  '[Training Stats] Load Member Stats Failure',
  props<{ error: string; status: number | null }>(),
);
// -------------------------------------------------------
