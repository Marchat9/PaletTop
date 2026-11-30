import { describe, expect, it, vi, type Mock } from 'vitest';
import { RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminPasswordService } from 'src/modules/admin-password/admin-password.service';
import { TournamentRepository } from 'src/modules/tournaments/repositories/tournament.repository';
import { SuperAdminAuthGuard } from './super-admin-auth.guard';
import { SuperAdminTournamentDetailService } from './super-admin-tournament-detail.service';
import { SuperAdminTournamentsController } from './super-admin-tournaments.controller';

const TOURNAMENT_ID = '11111111-1111-4111-8111-111111111111';
const BODY = { password: 'secret' };

type DetailRoute = 'detail' | 'teams' | 'rounds' | 'ranking' | 'configuration';

interface RouteCase {
    method: DetailRoute;
    path: string;
    serviceMethod: keyof DetailServiceMock;
}

const ROUTES: RouteCase[] = [
    { method: 'detail', path: ':id/detail', serviceMethod: 'getOverview' },
    { method: 'teams', path: ':id/teams', serviceMethod: 'getTeams' },
    { method: 'rounds', path: ':id/rounds', serviceMethod: 'getRounds' },
    { method: 'ranking', path: ':id/ranking', serviceMethod: 'getRanking' },
    { method: 'configuration', path: ':id/configuration', serviceMethod: 'getConfiguration' },
];

interface DetailServiceMock {
    getOverview: Mock<(id: string) => Promise<string>>;
    getTeams: Mock<(id: string) => Promise<string>>;
    getRounds: Mock<(id: string) => Promise<string>>;
    getRanking: Mock<(id: string) => Promise<string>>;
    getConfiguration: Mock<(id: string) => Promise<string>>;
}

function setup(): {
    controller: SuperAdminTournamentsController;
    detailService: DetailServiceMock;
} {
    const detailService: DetailServiceMock = {
        getOverview: vi.fn(async () => 'getOverview'),
        getTeams: vi.fn(async () => 'getTeams'),
        getRounds: vi.fn(async () => 'getRounds'),
        getRanking: vi.fn(async () => 'getRanking'),
        getConfiguration: vi.fn(async () => 'getConfiguration'),
    };
    const configService = {
        getOrThrow: () => ({ maxPageSize: 100 }),
    } as unknown as ConfigService;
    const controller = new SuperAdminTournamentsController(
        {} as TournamentRepository,
        {} as AdminPasswordService,
        configService,
        detailService as unknown as SuperAdminTournamentDetailService,
    );
    return { controller, detailService };
}

describe('SuperAdminTournamentsController', () => {
    it('every route is protected by SuperAdminAuthGuard', () => {
        const guards: unknown[] =
            Reflect.getMetadata('__guards__', SuperAdminTournamentsController) ?? [];

        expect(guards).toContain(SuperAdminAuthGuard);
    });

    it.each(ROUTES)('$path is a POST route delegating to $serviceMethod', async (route) => {
        const { controller, detailService } = setup();
        const handler = SuperAdminTournamentsController.prototype[route.method];

        expect(Reflect.getMetadata('path', handler)).toBe(route.path);
        expect(Reflect.getMetadata('method', handler)).toBe(RequestMethod.POST);
        await expect(controller[route.method](TOURNAMENT_ID, BODY)).resolves.toBe(
            route.serviceMethod,
        );
        expect(detailService[route.serviceMethod]).toHaveBeenCalledWith(TOURNAMENT_ID);
    });
});
