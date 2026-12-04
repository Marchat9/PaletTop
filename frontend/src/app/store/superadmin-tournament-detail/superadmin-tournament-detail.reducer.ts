import { createReducer, on } from '@ngrx/store';
import { ApiCall, ApiCallStatus } from 'src/app/models/api-call.model';
import { MatchesSessionDto } from 'src/app/models/matches-session.model';
import { Nullable } from 'src/app/models/nullable.model';
import {
  SuperAdminTournamentConfigurationDto,
  SuperAdminTournamentOverviewDto,
  SuperAdminTournamentRankingDto,
  SuperAdminTournamentTeamRowDto,
} from 'src/app/services/super-admin-tournament.service';
import {
  SuperAdminTournamentTab,
  SuperAdminTournamentTabData,
  clearSuperAdminTournamentDetail,
  loadSuperAdminTournamentTab,
  loadSuperAdminTournamentTabFailure,
  loadSuperAdminTournamentTabSuccess,
} from './superadmin-tournament-detail.actions';

export interface SuperAdminTournamentDetailState {
  /** Tournament the blocks belong to; loading another one resets them. */
  tournamentId: Nullable<string>;
  overview: ApiCall<Nullable<SuperAdminTournamentOverviewDto>>;
  teams: ApiCall<Nullable<SuperAdminTournamentTeamRowDto[]>>;
  rounds: ApiCall<Nullable<MatchesSessionDto[]>>;
  ranking: ApiCall<Nullable<SuperAdminTournamentRankingDto>>;
  configuration: ApiCall<Nullable<SuperAdminTournamentConfigurationDto>>;
}

const emptyBlock = { data: null, isLoading: false, error: null };

export const initialSuperAdminTournamentDetailState: SuperAdminTournamentDetailState = {
  tournamentId: null,
  overview: emptyBlock,
  teams: emptyBlock,
  rounds: emptyBlock,
  ranking: emptyBlock,
  configuration: emptyBlock,
};

/** True when the tab of this tournament already holds data and no refresh is asked. */
export function isSuperAdminTournamentTabLoaded(
  state: SuperAdminTournamentDetailState,
  id: string,
  tab: SuperAdminTournamentTab,
  force: boolean,
): boolean {
  return !force && state.tournamentId === id && state[tab].data !== null;
}

/** Sets the loading flag and error of one tab, keeping its data. */
function patchTabStatus(
  state: SuperAdminTournamentDetailState,
  tab: SuperAdminTournamentTab,
  status: ApiCallStatus,
): SuperAdminTournamentDetailState {
  switch (tab) {
    case 'overview':
      return { ...state, overview: { ...state.overview, ...status } };
    case 'teams':
      return { ...state, teams: { ...state.teams, ...status } };
    case 'rounds':
      return { ...state, rounds: { ...state.rounds, ...status } };
    case 'ranking':
      return { ...state, ranking: { ...state.ranking, ...status } };
    case 'configuration':
      return { ...state, configuration: { ...state.configuration, ...status } };
  }
}

/** Stores the data loaded for one tab. */
function setTabData(
  state: SuperAdminTournamentDetailState,
  result: SuperAdminTournamentTabData,
): SuperAdminTournamentDetailState {
  const done = { isLoading: false, error: null };
  switch (result.tab) {
    case 'overview':
      return { ...state, overview: { data: result.data, ...done } };
    case 'teams':
      return { ...state, teams: { data: result.data, ...done } };
    case 'rounds':
      return { ...state, rounds: { data: result.data, ...done } };
    case 'ranking':
      return { ...state, ranking: { data: result.data, ...done } };
    case 'configuration':
      return { ...state, configuration: { data: result.data, ...done } };
  }
}

export const superAdminTournamentDetailReducer = createReducer(
  initialSuperAdminTournamentDetailState,
  on(loadSuperAdminTournamentTab, (state, { id, tab, force }) => {
    if (isSuperAdminTournamentTabLoaded(state, id, tab, force)) {
      return state;
    }
    const current =
      state.tournamentId === id
        ? state
        : { ...initialSuperAdminTournamentDetailState, tournamentId: id };
    // A refresh keeps the current data on screen while it reloads.
    return patchTabStatus(current, tab, { isLoading: true, error: null });
  }),
  // A late result of a previous tournament (or one arriving after clear) is dropped.
  on(loadSuperAdminTournamentTabSuccess, (state, { id, ...result }) =>
    id === state.tournamentId ? setTabData(state, result) : state,
  ),
  on(loadSuperAdminTournamentTabFailure, (state, { id, tab, error }) =>
    id === state.tournamentId ? patchTabStatus(state, tab, { isLoading: false, error }) : state,
  ),
  on(clearSuperAdminTournamentDetail, () => initialSuperAdminTournamentDetailState),
);
