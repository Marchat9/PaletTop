import { createAction, props } from '@ngrx/store';
import { SuperAdminDashboardDto } from 'src/app/services/super-admin-dashboard.service';

export const loadSuperAdminDashboard = createAction('[SuperAdminDashboard] Load');
export const loadSuperAdminDashboardSuccess = createAction(
  '[SuperAdminDashboard] Load Success',
  props<{ dashboard: SuperAdminDashboardDto }>(),
);
export const loadSuperAdminDashboardFailure = createAction(
  '[SuperAdminDashboard] Load Failure',
  props<{ error: string }>(),
);
