import { createReducer, on } from '@ngrx/store';
import { ApiCall, ApiCallStatus } from 'src/app/models/api-call.model';
import { Nullable } from 'src/app/models/nullable.model';
import {
  SuperAdminTrainingMemberRowDto,
  SuperAdminTrainingOverviewDto,
  SuperAdminTrainingRankingResultDto,
  SuperAdminTrainingSessionDetailDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import {
  SuperAdminTrainingTab,
  SuperAdminTrainingTabData,
  cancelSuperAdminSession,
  cancelSuperAdminSessionFailure,
  cancelSuperAdminSessionSuccess,
  clearSuperAdminTrainingDetail,
  clearSuperAdminTrainingSessionDetail,
  dismissSuperAdminSessionActionError,
  forceCloseSuperAdminSession,
  forceCloseSuperAdminSessionFailure,
  forceCloseSuperAdminSessionSuccess,
  loadSuperAdminTrainingRanking,
  loadSuperAdminTrainingRankingFailure,
  loadSuperAdminTrainingRankingSuccess,
  loadSuperAdminTrainingSessionDetail,
  loadSuperAdminTrainingSessionDetailFailure,
  loadSuperAdminTrainingSessionDetailSuccess,
  loadSuperAdminTrainingTab,
  loadSuperAdminTrainingTabFailure,
  loadSuperAdminTrainingTabSuccess,
  restoreSuperAdminSession,
  restoreSuperAdminSessionFailure,
  restoreSuperAdminSessionSuccess,
} from './superadmin-training-detail.actions';

export interface SuperAdminTrainingDetailState {
  /** Training the blocks belong to; loading another one resets them. */
  trainingId: Nullable<string>;
  overview: ApiCall<Nullable<SuperAdminTrainingOverviewDto>>;
  sessions: ApiCall<Nullable<SuperAdminTrainingSessionRowDto[]>>;
  /** Session shown in detail; a result for another one is ignored. */
  selectedSessionId: Nullable<string>;
  selectedSession: ApiCall<Nullable<SuperAdminTrainingSessionDetailDto>>;
  members: ApiCall<Nullable<SuperAdminTrainingMemberRowDto[]>>;
  /** Session the ranking is read for; null for the club leaderboard. */
  rankingSessionId: Nullable<string>;
  ranking: ApiCall<Nullable<SuperAdminTrainingRankingResultDto>>;
  /** Force close, cancel or restore of a session in progress. */
  sessionAction: ApiCallStatus;
}

const emptyBlock: ApiCall<null> = { data: null, isLoading: false, error: null };
const idleStatus: ApiCallStatus = { isLoading: false, error: null };
const loadingStatus: ApiCallStatus = { isLoading: true, error: null };

export const initialSuperAdminTrainingDetailState: SuperAdminTrainingDetailState = {
  trainingId: null,
  overview: emptyBlock,
  sessions: emptyBlock,
  selectedSessionId: null,
  selectedSession: emptyBlock,
  members: emptyBlock,
  rankingSessionId: null,
  ranking: emptyBlock,
  sessionAction: idleStatus,
};

function hasTabData(state: SuperAdminTrainingDetailState, tab: SuperAdminTrainingTab): boolean {
  switch (tab) {
    case 'overview':
      return state.overview.data !== null;
    case 'sessions':
      return state.sessions.data !== null;
    case 'members':
      return state.members.data !== null;
    case 'ranking':
      return state.ranking.data !== null;
  }
}

/** True when the tab of this training already holds data and no refresh is asked. */
export function isSuperAdminTrainingTabLoaded(
  state: SuperAdminTrainingDetailState,
  id: string,
  tab: SuperAdminTrainingTab,
  force: boolean,
): boolean {
  return !force && state.trainingId === id && hasTabData(state, tab);
}

/** The state of this training, a fresh one when another training was shown. */
function forTraining(
  state: SuperAdminTrainingDetailState,
  id: string,
): SuperAdminTrainingDetailState {
  return state.trainingId === id
    ? state
    : { ...initialSuperAdminTrainingDetailState, trainingId: id };
}

/** Sets the loading flag and error of one tab, keeping its data. */
function patchTabStatus(
  state: SuperAdminTrainingDetailState,
  tab: SuperAdminTrainingTab,
  status: ApiCallStatus,
): SuperAdminTrainingDetailState {
  switch (tab) {
    case 'overview':
      return { ...state, overview: { ...state.overview, ...status } };
    case 'sessions':
      return { ...state, sessions: { ...state.sessions, ...status } };
    case 'members':
      return { ...state, members: { ...state.members, ...status } };
    case 'ranking':
      return { ...state, ranking: { ...state.ranking, ...status } };
  }
}

/** Stores the data loaded for one tab. */
function setTabData(
  state: SuperAdminTrainingDetailState,
  result: SuperAdminTrainingTabData,
): SuperAdminTrainingDetailState {
  switch (result.tab) {
    case 'overview':
      return { ...state, overview: { data: result.data, ...idleStatus } };
    case 'sessions':
      return { ...state, sessions: { data: result.data, ...idleStatus } };
    case 'members':
      return { ...state, members: { data: result.data, ...idleStatus } };
  }
}

function isCurrentRanking(
  state: SuperAdminTrainingDetailState,
  id: string,
  sessionId: Nullable<string>,
): boolean {
  return id === state.trainingId && sessionId === state.rankingSessionId;
}

export const superAdminTrainingDetailReducer = createReducer(
  initialSuperAdminTrainingDetailState,
  on(loadSuperAdminTrainingTab, (state, { id, tab, force }) => {
    if (isSuperAdminTrainingTabLoaded(state, id, tab, force)) {
      return state;
    }
    // A refresh keeps the current data on screen while it reloads.
    return patchTabStatus(forTraining(state, id), tab, loadingStatus);
  }),
  // A late result of a previous training (or one arriving after clear) is dropped.
  on(loadSuperAdminTrainingTabSuccess, (state, { id, ...result }) =>
    id === state.trainingId ? setTabData(state, result) : state,
  ),
  on(loadSuperAdminTrainingTabFailure, (state, { id, tab, error }) =>
    id === state.trainingId ? patchTabStatus(state, tab, { isLoading: false, error }) : state,
  ),

  on(loadSuperAdminTrainingRanking, (state, { id, sessionId }) => {
    const current = forTraining(state, id);
    // Another session's leaderboard must not stay on screen while this one loads.
    const data = current.rankingSessionId === sessionId ? current.ranking.data : null;
    return { ...current, rankingSessionId: sessionId, ranking: { data, ...loadingStatus } };
  }),
  on(loadSuperAdminTrainingRankingSuccess, (state, { id, sessionId, data }) =>
    isCurrentRanking(state, id, sessionId) ? { ...state, ranking: { data, ...idleStatus } } : state,
  ),
  on(loadSuperAdminTrainingRankingFailure, (state, { id, sessionId, error }) =>
    isCurrentRanking(state, id, sessionId)
      ? { ...state, ranking: { ...state.ranking, isLoading: false, error } }
      : state,
  ),

  on(loadSuperAdminTrainingSessionDetail, (state, { sessionId }) => {
    const data = state.selectedSessionId === sessionId ? state.selectedSession.data : null;
    return {
      ...state,
      selectedSessionId: sessionId,
      selectedSession: { data, ...loadingStatus },
    };
  }),
  on(loadSuperAdminTrainingSessionDetailSuccess, (state, { sessionId, data }) =>
    sessionId === state.selectedSessionId
      ? { ...state, selectedSession: { data, ...idleStatus } }
      : state,
  ),
  on(loadSuperAdminTrainingSessionDetailFailure, (state, { sessionId, error }) =>
    sessionId === state.selectedSessionId
      ? { ...state, selectedSession: { ...state.selectedSession, isLoading: false, error } }
      : state,
  ),
  on(clearSuperAdminTrainingSessionDetail, (state) => ({
    ...state,
    selectedSessionId: null,
    selectedSession: emptyBlock,
  })),

  on(forceCloseSuperAdminSession, cancelSuperAdminSession, restoreSuperAdminSession, (state) => ({
    ...state,
    sessionAction: loadingStatus,
  })),
  on(
    forceCloseSuperAdminSessionSuccess,
    cancelSuperAdminSessionSuccess,
    restoreSuperAdminSessionSuccess,
    (state) => ({ ...state, sessionAction: idleStatus }),
  ),
  on(
    forceCloseSuperAdminSessionFailure,
    cancelSuperAdminSessionFailure,
    restoreSuperAdminSessionFailure,
    // A failure of an action asked on another training must not show on this one.
    (state, { id, error }) =>
      id === state.trainingId ? { ...state, sessionAction: { isLoading: false, error } } : state,
  ),
  on(dismissSuperAdminSessionActionError, (state) => ({
    ...state,
    sessionAction: { ...state.sessionAction, error: null },
  })),

  on(clearSuperAdminTrainingDetail, () => initialSuperAdminTrainingDetailState),
);
