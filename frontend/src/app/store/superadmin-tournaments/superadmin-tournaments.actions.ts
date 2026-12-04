import { createAction, props } from '@ngrx/store';
import { CompetitionMode } from 'src/app/models/tournament-configuration-detail.model';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { SuperAdminTournamentSummaryDto } from 'src/app/services/super-admin-tournament.service';

export type SuperAdminTournamentSortBy =
  'name' | 'code' | 'status' | 'date' | 'createdAt' | 'teamsCount';

export interface SuperAdminTournamentSearchCriteria {
  page: number;
  pageSize: number;
  search: string;
  status: TournamentStatus | null;
  mode: CompetitionMode | null;
  sortBy: SuperAdminTournamentSortBy;
  sortDir: 'ASC' | 'DESC';
}

export const searchSuperAdminTournaments = createAction(
  '[SuperAdminTournaments] Search',
  props<{ criteria: SuperAdminTournamentSearchCriteria }>(),
);
export const searchSuperAdminTournamentsSuccess = createAction(
  '[SuperAdminTournaments] Search Success',
  props<{ items: SuperAdminTournamentSummaryDto[]; total: number }>(),
);
export const searchSuperAdminTournamentsFailure = createAction(
  '[SuperAdminTournaments] Search Failure',
  props<{ error: string }>(),
);

export const deleteSuperAdminTournaments = createAction(
  '[SuperAdminTournaments] Delete',
  props<{ ids: string[] }>(),
);
/** Carries the requested ids, so that a page only reacts to its own deletion. */
export const deleteSuperAdminTournamentsSuccess = createAction(
  '[SuperAdminTournaments] Delete Success',
  props<{ ids: string[] }>(),
);
export const deleteSuperAdminTournamentsFailure = createAction(
  '[SuperAdminTournaments] Delete Failure',
  props<{ ids: string[]; error: string }>(),
);

export const changeSuperAdminTournamentsStatus = createAction(
  '[SuperAdminTournaments] Change Status',
  props<{ ids: string[]; status: TournamentStatus }>(),
);
export const changeSuperAdminTournamentsStatusSuccess = createAction(
  '[SuperAdminTournaments] Change Status Success',
);
export const changeSuperAdminTournamentsStatusFailure = createAction(
  '[SuperAdminTournaments] Change Status Failure',
  props<{ error: string }>(),
);

export const resetSuperAdminTournamentPassword = createAction(
  '[SuperAdminTournaments] Reset Password',
  props<{ id: string; newPassword: string }>(),
);
export const resetSuperAdminTournamentPasswordSuccess = createAction(
  '[SuperAdminTournaments] Reset Password Success',
);
export const resetSuperAdminTournamentPasswordFailure = createAction(
  '[SuperAdminTournaments] Reset Password Failure',
  props<{ error: string }>(),
);
