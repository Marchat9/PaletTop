import { createAction, props } from '@ngrx/store';
import { MatchesSessionDto } from 'src/app/models/matches-session.model';
import {
  SuperAdminTournamentConfigurationDto,
  SuperAdminTournamentOverviewDto,
  SuperAdminTournamentRankingDto,
  SuperAdminTournamentTeamRowDto,
} from 'src/app/services/super-admin-tournament.service';

export type SuperAdminTournamentTab = 'overview' | 'teams' | 'rounds' | 'ranking' | 'configuration';

/** Data loaded by each tab, the `tab` key telling which block it fills. */
export type SuperAdminTournamentTabData =
  | { tab: 'overview'; data: SuperAdminTournamentOverviewDto }
  | { tab: 'teams'; data: SuperAdminTournamentTeamRowDto[] }
  | { tab: 'rounds'; data: MatchesSessionDto[] }
  | { tab: 'ranking'; data: SuperAdminTournamentRankingDto }
  | { tab: 'configuration'; data: SuperAdminTournamentConfigurationDto };

/** A tab already loaded for this tournament is only fetched again when `force` is true. */
export const loadSuperAdminTournamentTab = createAction(
  '[SuperAdminTournamentDetail] Load Tab',
  props<{ id: string; tab: SuperAdminTournamentTab; force: boolean }>(),
);
/** `id` is the tournament the request was made for: a result for another one is ignored. */
export const loadSuperAdminTournamentTabSuccess = createAction(
  '[SuperAdminTournamentDetail] Load Tab Success',
  props<{ id: string } & SuperAdminTournamentTabData>(),
);
export const loadSuperAdminTournamentTabFailure = createAction(
  '[SuperAdminTournamentDetail] Load Tab Failure',
  props<{ id: string; tab: SuperAdminTournamentTab; error: string }>(),
);
export const clearSuperAdminTournamentDetail = createAction('[SuperAdminTournamentDetail] Clear');
