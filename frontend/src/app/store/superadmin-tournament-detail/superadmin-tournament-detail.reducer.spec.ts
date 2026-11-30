import { describe, expect, it } from 'vitest';
import {
  SuperAdminTournamentOverviewDto,
  SuperAdminTournamentRankingDto,
  SuperAdminTournamentTeamRowDto,
} from 'src/app/services/super-admin-tournament.service';
import {
  clearSuperAdminTournamentDetail,
  loadSuperAdminTournamentTab,
  loadSuperAdminTournamentTabFailure,
  loadSuperAdminTournamentTabSuccess,
} from './superadmin-tournament-detail.actions';
import {
  initialSuperAdminTournamentDetailState,
  superAdminTournamentDetailReducer,
} from './superadmin-tournament-detail.reducer';

const OVERVIEW = { id: 't1', name: 'Open' } as SuperAdminTournamentOverviewDto;
const TEAMS = [{ id: 'team1', name: 'A' }] as SuperAdminTournamentTeamRowDto[];
const RANKING = { ranking: [], plan: null } as SuperAdminTournamentRankingDto;

function loaded() {
  return [
    loadSuperAdminTournamentTab({ id: 't1', tab: 'overview', force: false }),
    loadSuperAdminTournamentTabSuccess({ id: 't1', tab: 'overview', data: OVERVIEW }),
    loadSuperAdminTournamentTab({ id: 't1', tab: 'teams', force: false }),
    loadSuperAdminTournamentTabSuccess({ id: 't1', tab: 'teams', data: TEAMS }),
  ].reduce(superAdminTournamentDetailReducer, initialSuperAdminTournamentDetailState);
}

describe('superAdminTournamentDetailReducer', () => {
  it('returns the initial state for an unknown action', () => {
    expect(superAdminTournamentDetailReducer(undefined, { type: '@@INIT' })).toEqual(
      initialSuperAdminTournamentDetailState,
    );
  });

  it('sets a tab loading then data', () => {
    const loading = superAdminTournamentDetailReducer(
      initialSuperAdminTournamentDetailState,
      loadSuperAdminTournamentTab({ id: 't1', tab: 'overview', force: false }),
    );
    expect(loading.tournamentId).toBe('t1');
    expect(loading.overview).toEqual({ data: null, isLoading: true, error: null });

    const done = superAdminTournamentDetailReducer(
      loading,
      loadSuperAdminTournamentTabSuccess({ id: 't1', tab: 'overview', data: OVERVIEW }),
    );
    expect(done.overview).toEqual({ data: OVERVIEW, isLoading: false, error: null });
  });

  it('stores each tab independently', () => {
    const state = superAdminTournamentDetailReducer(
      loaded(),
      loadSuperAdminTournamentTab({ id: 't1', tab: 'ranking', force: false }),
    );
    expect(state.overview.data).toEqual(OVERVIEW);
    expect(state.teams.data).toEqual(TEAMS);
    expect(state.ranking.isLoading).toBe(true);
    expect(state.rounds).toEqual(initialSuperAdminTournamentDetailState.rounds);
    expect(state.configuration).toEqual(initialSuperAdminTournamentDetailState.configuration);

    const withRanking = superAdminTournamentDetailReducer(
      state,
      loadSuperAdminTournamentTabSuccess({ id: 't1', tab: 'ranking', data: RANKING }),
    );
    expect(withRanking.ranking.data).toEqual(RANKING);
    expect(withRanking.overview.data).toEqual(OVERVIEW);
  });

  it('does not reload a loaded tab unless forced', () => {
    const state = loaded();
    expect(
      superAdminTournamentDetailReducer(
        state,
        loadSuperAdminTournamentTab({ id: 't1', tab: 'overview', force: false }),
      ),
    ).toBe(state);

    const forced = superAdminTournamentDetailReducer(
      state,
      loadSuperAdminTournamentTab({ id: 't1', tab: 'overview', force: true }),
    );
    // A refresh keeps the current data on screen while it reloads.
    expect(forced.overview).toEqual({ data: OVERVIEW, isLoading: true, error: null });
  });

  it('resets every block when another tournament is loaded', () => {
    const state = superAdminTournamentDetailReducer(
      loaded(),
      loadSuperAdminTournamentTab({ id: 't2', tab: 'teams', force: false }),
    );
    expect(state.tournamentId).toBe('t2');
    expect(state.overview).toEqual(initialSuperAdminTournamentDetailState.overview);
    expect(state.teams).toEqual({ data: null, isLoading: true, error: null });
  });

  it('clear resets every block', () => {
    expect(superAdminTournamentDetailReducer(loaded(), clearSuperAdminTournamentDetail())).toEqual(
      initialSuperAdminTournamentDetailState,
    );
  });

  it('failure sets the error of that tab only', () => {
    const loading = superAdminTournamentDetailReducer(
      loaded(),
      loadSuperAdminTournamentTab({ id: 't1', tab: 'rounds', force: false }),
    );
    const state = superAdminTournamentDetailReducer(
      loading,
      loadSuperAdminTournamentTabFailure({ id: 't1', tab: 'rounds', error: 'boom' }),
    );
    expect(state.rounds).toEqual({ data: null, isLoading: false, error: 'boom' });
    expect(state.overview).toEqual({ data: OVERVIEW, isLoading: false, error: null });
    expect(state.teams).toEqual({ data: TEAMS, isLoading: false, error: null });
  });

  it('ignores a success for another tournament', () => {
    const t2 = superAdminTournamentDetailReducer(
      loaded(),
      loadSuperAdminTournamentTab({ id: 't2', tab: 'overview', force: false }),
    );
    const state = superAdminTournamentDetailReducer(
      t2,
      loadSuperAdminTournamentTabSuccess({ id: 't1', tab: 'teams', data: TEAMS }),
    );
    expect(state).toBe(t2);
    expect(state.teams).toEqual(initialSuperAdminTournamentDetailState.teams);
  });

  it('ignores a success arriving after clear', () => {
    const state = superAdminTournamentDetailReducer(
      initialSuperAdminTournamentDetailState,
      loadSuperAdminTournamentTabSuccess({ id: 't1', tab: 'overview', data: OVERVIEW }),
    );
    expect(state).toBe(initialSuperAdminTournamentDetailState);
  });

  it('ignores a failure for another tournament', () => {
    const t2 = superAdminTournamentDetailReducer(
      loaded(),
      loadSuperAdminTournamentTab({ id: 't2', tab: 'teams', force: false }),
    );
    const state = superAdminTournamentDetailReducer(
      t2,
      loadSuperAdminTournamentTabFailure({ id: 't1', tab: 'teams', error: 'boom' }),
    );
    expect(state).toBe(t2);
    expect(state.teams).toEqual({ data: null, isLoading: true, error: null });
  });

  it('ignores a failure arriving after clear', () => {
    const state = superAdminTournamentDetailReducer(
      initialSuperAdminTournamentDetailState,
      loadSuperAdminTournamentTabFailure({ id: 't1', tab: 'rounds', error: 'boom' }),
    );
    expect(state).toBe(initialSuperAdminTournamentDetailState);
  });
});
