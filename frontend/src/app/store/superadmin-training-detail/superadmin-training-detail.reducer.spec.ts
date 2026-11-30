import { describe, expect, it } from 'vitest';
import {
  SuperAdminTrainingMemberRowDto,
  SuperAdminTrainingOverviewDto,
  SuperAdminTrainingRankingResultDto,
  SuperAdminTrainingSessionDetailDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import {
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
} from './superadmin-training-detail.actions';
import {
  initialSuperAdminTrainingDetailState,
  superAdminTrainingDetailReducer,
} from './superadmin-training-detail.reducer';

const OVERVIEW = { id: 'tr1', name: 'Club' } as SuperAdminTrainingOverviewDto;
const SESSIONS = [{ id: 's1', code: 'ABC' }] as SuperAdminTrainingSessionRowDto[];
const MEMBERS = [{ id: 'm1', name: 'Anne' }] as SuperAdminTrainingMemberRowDto[];
const CLUB_RANKING: SuperAdminTrainingRankingResultDto = {
  scope: 'CLUB',
  sessionCode: 'ABC',
  entries: [],
};
const SESSION_RANKING: SuperAdminTrainingRankingResultDto = {
  scope: 'SESSION',
  sessionCode: 'ABC',
  entries: [],
};
const DETAIL = { rounds: [] } as unknown as SuperAdminTrainingSessionDetailDto;

function loaded() {
  return [
    loadSuperAdminTrainingTab({ id: 'tr1', tab: 'overview', force: false }),
    loadSuperAdminTrainingTabSuccess({ id: 'tr1', tab: 'overview', data: OVERVIEW }),
    loadSuperAdminTrainingTab({ id: 'tr1', tab: 'sessions', force: false }),
    loadSuperAdminTrainingTabSuccess({ id: 'tr1', tab: 'sessions', data: SESSIONS }),
  ].reduce(superAdminTrainingDetailReducer, initialSuperAdminTrainingDetailState);
}

describe('superAdminTrainingDetailReducer', () => {
  it('returns the initial state for an unknown action', () => {
    expect(superAdminTrainingDetailReducer(undefined, { type: '@@INIT' })).toEqual(
      initialSuperAdminTrainingDetailState,
    );
  });

  it('sets a tab loading then data', () => {
    const loading = superAdminTrainingDetailReducer(
      initialSuperAdminTrainingDetailState,
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'members', force: false }),
    );
    expect(loading.trainingId).toBe('tr1');
    expect(loading.members).toEqual({ data: null, isLoading: true, error: null });

    const done = superAdminTrainingDetailReducer(
      loading,
      loadSuperAdminTrainingTabSuccess({ id: 'tr1', tab: 'members', data: MEMBERS }),
    );
    expect(done.members).toEqual({ data: MEMBERS, isLoading: false, error: null });
  });

  it('does not reload a loaded tab unless forced', () => {
    const state = loaded();
    expect(
      superAdminTrainingDetailReducer(
        state,
        loadSuperAdminTrainingTab({ id: 'tr1', tab: 'overview', force: false }),
      ),
    ).toBe(state);

    const forced = superAdminTrainingDetailReducer(
      state,
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'overview', force: true }),
    );
    expect(forced.overview).toEqual({ data: OVERVIEW, isLoading: true, error: null });
  });

  it('failure sets the error of that tab only', () => {
    const loading = superAdminTrainingDetailReducer(
      loaded(),
      loadSuperAdminTrainingTab({ id: 'tr1', tab: 'members', force: false }),
    );
    const state = superAdminTrainingDetailReducer(
      loading,
      loadSuperAdminTrainingTabFailure({ id: 'tr1', tab: 'members', error: 'boom' }),
    );
    expect(state.members).toEqual({ data: null, isLoading: false, error: 'boom' });
    expect(state.overview.data).toEqual(OVERVIEW);
  });

  it('resets every block when another training is loaded', () => {
    const withSession = superAdminTrainingDetailReducer(
      loaded(),
      loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
    );
    const state = superAdminTrainingDetailReducer(
      withSession,
      loadSuperAdminTrainingTab({ id: 'tr2', tab: 'sessions', force: false }),
    );
    expect(state.trainingId).toBe('tr2');
    expect(state.overview).toEqual(initialSuperAdminTrainingDetailState.overview);
    expect(state.selectedSessionId).toBeNull();
    expect(state.sessions).toEqual({ data: null, isLoading: true, error: null });
  });

  it('ignores a tab result for another training or after clear', () => {
    const tr2 = superAdminTrainingDetailReducer(
      loaded(),
      loadSuperAdminTrainingTab({ id: 'tr2', tab: 'overview', force: false }),
    );
    expect(
      superAdminTrainingDetailReducer(
        tr2,
        loadSuperAdminTrainingTabSuccess({ id: 'tr1', tab: 'sessions', data: SESSIONS }),
      ),
    ).toBe(tr2);
    expect(
      superAdminTrainingDetailReducer(
        tr2,
        loadSuperAdminTrainingTabFailure({ id: 'tr1', tab: 'overview', error: 'boom' }),
      ),
    ).toBe(tr2);
    expect(
      superAdminTrainingDetailReducer(
        initialSuperAdminTrainingDetailState,
        loadSuperAdminTrainingTabSuccess({ id: 'tr1', tab: 'overview', data: OVERVIEW }),
      ),
    ).toBe(initialSuperAdminTrainingDetailState);
  });

  describe('ranking', () => {
    it('loads the club ranking through the tab', () => {
      const loading = superAdminTrainingDetailReducer(
        loaded(),
        loadSuperAdminTrainingTab({ id: 'tr1', tab: 'ranking', force: false }),
      );
      expect(loading.ranking.isLoading).toBe(true);
      const done = superAdminTrainingDetailReducer(
        loading,
        loadSuperAdminTrainingRankingSuccess({ id: 'tr1', sessionId: null, data: CLUB_RANKING }),
      );
      expect(done.ranking).toEqual({ data: CLUB_RANKING, isLoading: false, error: null });
    });

    it('choosing a session clears the previous leaderboard while it loads', () => {
      const club = [
        loadSuperAdminTrainingRanking({ id: 'tr1', sessionId: null }),
        loadSuperAdminTrainingRankingSuccess({ id: 'tr1', sessionId: null, data: CLUB_RANKING }),
      ].reduce(superAdminTrainingDetailReducer, loaded());
      const state = superAdminTrainingDetailReducer(
        club,
        loadSuperAdminTrainingRanking({ id: 'tr1', sessionId: 's1' }),
      );
      expect(state.rankingSessionId).toBe('s1');
      expect(state.ranking).toEqual({ data: null, isLoading: true, error: null });
    });

    it('ignores a result for a session no longer chosen', () => {
      const state = [
        loadSuperAdminTrainingRanking({ id: 'tr1', sessionId: null }),
        loadSuperAdminTrainingRanking({ id: 'tr1', sessionId: 's1' }),
      ].reduce(superAdminTrainingDetailReducer, loaded());
      expect(
        superAdminTrainingDetailReducer(
          state,
          loadSuperAdminTrainingRankingSuccess({ id: 'tr1', sessionId: null, data: CLUB_RANKING }),
        ),
      ).toBe(state);
      expect(
        superAdminTrainingDetailReducer(
          state,
          loadSuperAdminTrainingRankingFailure({ id: 'tr1', sessionId: null, error: 'boom' }),
        ),
      ).toBe(state);

      const done = superAdminTrainingDetailReducer(
        state,
        loadSuperAdminTrainingRankingSuccess({ id: 'tr1', sessionId: 's1', data: SESSION_RANKING }),
      );
      expect(done.ranking.data).toEqual(SESSION_RANKING);
    });

    it('ignores a ranking of another training', () => {
      const state = superAdminTrainingDetailReducer(
        loaded(),
        loadSuperAdminTrainingRanking({ id: 'tr1', sessionId: null }),
      );
      expect(
        superAdminTrainingDetailReducer(
          state,
          loadSuperAdminTrainingRankingSuccess({ id: 'tr2', sessionId: null, data: CLUB_RANKING }),
        ),
      ).toBe(state);
    });
  });

  describe('session detail', () => {
    it('selects a session, loading then data', () => {
      const loading = superAdminTrainingDetailReducer(
        loaded(),
        loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
      );
      expect(loading.selectedSessionId).toBe('s1');
      expect(loading.selectedSession).toEqual({ data: null, isLoading: true, error: null });

      const done = superAdminTrainingDetailReducer(
        loading,
        loadSuperAdminTrainingSessionDetailSuccess({ sessionId: 's1', data: DETAIL }),
      );
      expect(done.selectedSession).toEqual({ data: DETAIL, isLoading: false, error: null });
    });

    it('ignores the detail of a session no longer selected', () => {
      const state = [
        loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
        loadSuperAdminTrainingSessionDetail({ sessionId: 's2' }),
      ].reduce(superAdminTrainingDetailReducer, loaded());
      expect(
        superAdminTrainingDetailReducer(
          state,
          loadSuperAdminTrainingSessionDetailSuccess({ sessionId: 's1', data: DETAIL }),
        ),
      ).toBe(state);
      expect(
        superAdminTrainingDetailReducer(
          state,
          loadSuperAdminTrainingSessionDetailFailure({ sessionId: 's1', error: 'boom' }),
        ),
      ).toBe(state);
    });

    it('a reload of the same session keeps its data on screen', () => {
      const state = [
        loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
        loadSuperAdminTrainingSessionDetailSuccess({ sessionId: 's1', data: DETAIL }),
        loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
      ].reduce(superAdminTrainingDetailReducer, loaded());
      expect(state.selectedSession).toEqual({ data: DETAIL, isLoading: true, error: null });
    });

    it('clearing the selection empties the detail', () => {
      const state = [
        loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
        loadSuperAdminTrainingSessionDetailSuccess({ sessionId: 's1', data: DETAIL }),
        clearSuperAdminTrainingSessionDetail(),
      ].reduce(superAdminTrainingDetailReducer, loaded());
      expect(state.selectedSessionId).toBeNull();
      expect(state.selectedSession).toEqual(initialSuperAdminTrainingDetailState.selectedSession);
      expect(state.overview.data).toEqual(OVERVIEW);
    });
  });

  describe('session actions', () => {
    it('sessionAction loading then cleared on success', () => {
      const loading = superAdminTrainingDetailReducer(
        loaded(),
        forceCloseSuperAdminSession({ sessionId: 's1', pendingMatches: 'KEEP_SCORED' }),
      );
      expect(loading.sessionAction).toEqual({ isLoading: true, error: null });

      const done = superAdminTrainingDetailReducer(
        loading,
        forceCloseSuperAdminSessionSuccess({ sessionId: 's1' }),
      );
      expect(done.sessionAction).toEqual({ isLoading: false, error: null });
    });

    it('a new action clears the previous error', () => {
      const state = [
        restoreSuperAdminSession({ sessionId: 's1' }),
        restoreSuperAdminSessionFailure({ id: 'tr1', sessionId: 's1', error: 'boom' }),
        cancelSuperAdminSession({ sessionId: 's1', confirmationCode: 'ABC' }),
      ].reduce(superAdminTrainingDetailReducer, loaded());
      expect(state.sessionAction).toEqual({ isLoading: true, error: null });
      expect(
        superAdminTrainingDetailReducer(state, cancelSuperAdminSessionSuccess({ sessionId: 's1' }))
          .sessionAction,
      ).toEqual({ isLoading: false, error: null });
    });

    it('sessionAction error kept on failure', () => {
      const state = [
        forceCloseSuperAdminSession({ sessionId: 's1', pendingMatches: 'DROP_ROUND' }),
        forceCloseSuperAdminSessionFailure({
          id: 'tr1',
          sessionId: 's1',
          error: 'Séance introuvable.',
        }),
      ].reduce(superAdminTrainingDetailReducer, loaded());
      expect(state.sessionAction).toEqual({ isLoading: false, error: 'Séance introuvable.' });
      expect(state.sessions.data).toEqual(SESSIONS);
    });

    // The super-admin moved on to another training while the action was running.
    it('ignores the failure of an action run for another training', () => {
      const state = [
        cancelSuperAdminSession({ sessionId: 's1', confirmationCode: 'ABC' }),
        clearSuperAdminTrainingDetail(),
        loadSuperAdminTrainingTab({ id: 'tr2', tab: 'overview', force: false }),
        cancelSuperAdminSessionFailure({ id: 'tr1', sessionId: 's1', error: 'boom' }),
      ].reduce(superAdminTrainingDetailReducer, loaded());
      expect(state.sessionAction).toEqual({ isLoading: false, error: null });
    });

    it('dismissing the error of a failed action clears it', () => {
      const state = [
        restoreSuperAdminSession({ sessionId: 's1' }),
        restoreSuperAdminSessionFailure({ id: 'tr1', sessionId: 's1', error: 'boom' }),
        dismissSuperAdminSessionActionError(),
      ].reduce(superAdminTrainingDetailReducer, loaded());
      expect(state.sessionAction).toEqual({ isLoading: false, error: null });
      expect(state.sessions.data).toEqual(SESSIONS);
    });
  });

  it('clear resets everything', () => {
    const state = [
      loadSuperAdminTrainingSessionDetail({ sessionId: 's1' }),
      loadSuperAdminTrainingRanking({ id: 'tr1', sessionId: 's1' }),
      restoreSuperAdminSession({ sessionId: 's1' }),
    ].reduce(superAdminTrainingDetailReducer, loaded());
    expect(superAdminTrainingDetailReducer(state, clearSuperAdminTrainingDetail())).toEqual(
      initialSuperAdminTrainingDetailState,
    );
  });
});
