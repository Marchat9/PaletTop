import { createFeatureSelector } from '@ngrx/store';
import { SuperAdminDashboardState } from './superadmin-dashboard.reducer';

export const superAdminDashboardFeatureKey = 'superAdminDashboard';

export const selectSuperAdminDashboard = createFeatureSelector<SuperAdminDashboardState>(
  superAdminDashboardFeatureKey,
);
