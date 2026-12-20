import { createAction, props } from '@ngrx/store';
import {
  AdminTrainingDto,
  TrainingClubViewDto,
  TrainingCurrentMatchDto,
  TrainingMatchDto,
} from './training.models';

// ---------------- Training Creation -----------------
export const createTraining = createAction(
  '[Training] Create Training',
  props<{ code: string; name: string; description?: string; adminPassword: string }>(),
);
export const createTrainingSuccess = createAction(
  '[Training] Create Training Success',
  props<{ training: AdminTrainingDto; password: string }>(),
);
export const createTrainingFailure = createAction(
  '[Training] Create Training Failure',
  props<{ error: string }>(),
);
// -------------------------------------------------------

// ----------- Join Training Session as Participant -----------
export const loadTrainingParticipantCurrentMatch = createAction(
  '[Training] Load Training Participant Current Match',
  props<{ sessionCode: string; participantCode: string }>(),
);
export const loadTrainingParticipantCurrentMatchSuccess = createAction(
  '[Training] Load Training Participant Current Match Success',
  props<{ sessionCode: string; participantCode: string; currentMatch: TrainingCurrentMatchDto }>(),
);
export const loadTrainingParticipantCurrentMatchFailure = createAction(
  '[Training] Load Training Participant Current Match Failure',
  props<{ error: string }>(),
);
// The saved codes were refused by the server: they must no longer be offered to the player.
export const forgetTrainingParticipantCodes = createAction(
  '[Training] Forget Training Participant Codes',
);
// -------------------------------------------------------

// ----------- Load the club view of a member -----------
/** `sessionCode`: a session the view must carry even when it is not on the first page. */
export const loadTrainingClubView = createAction(
  '[Training] Load Training Club View',
  props<{ clubCode: string; memberCode: string; sessionCode?: string }>(),
);
export const loadTrainingClubViewSuccess = createAction(
  '[Training] Load Training Club View Success',
  props<{ clubCode: string; memberCode: string; view: TrainingClubViewDto; loadedAt?: number }>(),
);
/** `status`: HTTP status of the refusal, null or absent without an answer (network). */
export const loadTrainingClubViewFailure = createAction(
  '[Training] Load Training Club View Failure',
  props<{ error: string; status?: number | null }>(),
);
// Next page of the past sessions of the club view in memory.
export const loadMoreTrainingClubSessions = createAction(
  '[Training] Load More Training Club Sessions',
  props<{ clubCode: string; memberCode: string }>(),
);
export const loadMoreTrainingClubSessionsSuccess = createAction(
  '[Training] Load More Training Club Sessions Success',
  props<{ clubCode: string; memberCode: string; view: TrainingClubViewDto }>(),
);
export const loadMoreTrainingClubSessionsFailure = createAction(
  '[Training] Load More Training Club Sessions Failure',
  props<{ error: string }>(),
);
// The saved club and member codes were refused by the server: they must no longer be offered.
export const forgetTrainingClubAccess = createAction('[Training] Forget Training Club Access');
// The saved session and guest codes were refused by the server: they must no longer be offered.
export const forgetTrainingGuestAccess = createAction('[Training] Forget Training Guest Access');
// -------------------------------------------------------

// ----------- Load Training Participant History -----------
export const loadTrainingParticipantHistory = createAction(
  '[Training] Load Training Participant History',
  props<{ sessionCode: string; participantCode: string }>(),
);
export const loadTrainingParticipantHistorySuccess = createAction(
  '[Training] Load Training Participant History Success',
  props<{ history: TrainingMatchDto[] }>(),
);
export const loadTrainingParticipantHistoryFailure = createAction(
  '[Training] Load Training Participant History Failure',
  props<{ error: string }>(),
);
// -------------------------------------------------------

export const resetTraining = createAction('[Training] Reset Training');
export const disconnectTrainingAdministrator = createAction(
  '[Training] Disconnect Training Administrator',
);
