import { SuperAdminDashboardDto } from 'src/app/services/super-admin-dashboard.service';
import {
  loadSuperAdminDashboard,
  loadSuperAdminDashboardFailure,
  loadSuperAdminDashboardSuccess,
} from './superadmin-dashboard.actions';
import {
  initialSuperAdminDashboardState,
  superAdminDashboardReducer,
} from './superadmin-dashboard.reducer';

const DASHBOARD: SuperAdminDashboardDto = {
  matchesPlayed: 8,
  distinctPlayers: 19,
  staleTournaments: 1,
  live: [],
};

describe('superAdminDashboardReducer', () => {
  it('returns the initial state for an unknown action', () => {
    expect(superAdminDashboardReducer(undefined, { type: '@@INIT' })).toEqual(
      initialSuperAdminDashboardState,
    );
  });

  it('keeps the previous figures while loading', () => {
    const loaded = { data: DASHBOARD, isLoading: false, error: 'old' };

    const state = superAdminDashboardReducer(loaded, loadSuperAdminDashboard());

    expect(state).toEqual({ data: DASHBOARD, isLoading: true, error: null });
  });

  it('stores the dashboard on success', () => {
    const state = superAdminDashboardReducer(
      { ...initialSuperAdminDashboardState, isLoading: true },
      loadSuperAdminDashboardSuccess({ dashboard: DASHBOARD }),
    );

    expect(state).toEqual({ data: DASHBOARD, isLoading: false, error: null });
  });

  it('drops the figures and keeps the error on failure', () => {
    const state = superAdminDashboardReducer(
      { data: DASHBOARD, isLoading: true, error: null },
      loadSuperAdminDashboardFailure({ error: 'Mot de passe invalide' }),
    );

    expect(state).toEqual({ data: null, isLoading: false, error: 'Mot de passe invalide' });
  });
});
