import { createReducer, on } from '@ngrx/store';
import { ApiCall } from 'src/app/models/api-call.model';
import { Nullable } from 'src/app/models/nullable.model';
import { SuperAdminDashboardDto } from 'src/app/services/super-admin-dashboard.service';
import {
  loadSuperAdminDashboard,
  loadSuperAdminDashboardFailure,
  loadSuperAdminDashboardSuccess,
} from './superadmin-dashboard.actions';

export type SuperAdminDashboardState = ApiCall<Nullable<SuperAdminDashboardDto>>;

export const initialSuperAdminDashboardState: SuperAdminDashboardState = {
  data: null,
  isLoading: false,
  error: null,
};

export const superAdminDashboardReducer = createReducer(
  initialSuperAdminDashboardState,
  // The previous figures stay on screen while a refresh is running.
  on(loadSuperAdminDashboard, (state) => ({ ...state, isLoading: true, error: null })),
  on(loadSuperAdminDashboardSuccess, (_state, { dashboard }) => ({
    data: dashboard,
    isLoading: false,
    error: null,
  })),
  // Outdated figures would read as live ones: they are dropped with the error.
  on(loadSuperAdminDashboardFailure, (_state, { error }) => ({
    data: null,
    isLoading: false,
    error,
  })),
);
