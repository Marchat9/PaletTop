import { describe, expect, it, vi } from 'vitest';
import { RequestMethod } from '@nestjs/common';
import { SuperAdminAuthGuard } from './super-admin-auth.guard';
import { SuperAdminDashboardController } from './super-admin-dashboard.controller';
import { SuperAdminDashboardService } from './super-admin-dashboard.service';
import { SuperAdminDashboardDto } from './responses/super-admin-dashboard.dto';

const DASHBOARD: SuperAdminDashboardDto = {
    matchesPlayed: 3,
    distinctPlayers: 6,
    staleTournaments: 0,
    live: [],
};

describe('SuperAdminDashboardController', () => {
    it('is protected by SuperAdminAuthGuard', () => {
        const guards: unknown[] =
            Reflect.getMetadata('__guards__', SuperAdminDashboardController) ?? [];

        expect(guards).toContain(SuperAdminAuthGuard);
    });

    it('POST super-admin/dashboard returns the dashboard of the service', async () => {
        const getDashboard = vi.fn(async () => DASHBOARD);
        const controller = new SuperAdminDashboardController({
            getDashboard,
        } as unknown as SuperAdminDashboardService);
        const handler = SuperAdminDashboardController.prototype.dashboard;

        expect(Reflect.getMetadata('path', SuperAdminDashboardController)).toBe(
            'super-admin/dashboard',
        );
        expect(Reflect.getMetadata('method', handler)).toBe(RequestMethod.POST);
        await expect(controller.dashboard({ password: 'secret' })).resolves.toBe(DASHBOARD);
        expect(getDashboard).toHaveBeenCalledOnce();
    });
});
