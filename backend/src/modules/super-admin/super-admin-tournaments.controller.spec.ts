import { NotificationEventType } from 'src/modules/notifications/notification-event.types';
import { NotificationService } from 'src/modules/notifications/notification.service';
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
        {} as NotificationService,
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

describe('SuperAdminTournamentsController notifications', () => {
    function build() {
        const publish = vi.fn();
        const repo = {
            findNamesByIds: vi.fn(async (ids: string[]) => ids.map((id) => `Nom ${id}`)),
            deleteMany: vi.fn(async () => undefined),
            updateAdminPassword: vi.fn(async () => undefined),
        };
        const controller = new SuperAdminTournamentsController(
            repo as unknown as TournamentRepository,
            { hash: vi.fn(async () => 'hashed') } as unknown as AdminPasswordService,
            { getOrThrow: () => ({ maxPageSize: 100 }) } as unknown as ConfigService,
            {} as unknown as SuperAdminTournamentDetailService,
            { publish } as unknown as NotificationService,
        );
        return { controller, repo, publish };
    }

    it('tells the super-admin which ones were deleted, with the IP', async () => {
        const { controller, repo, publish } = build();

        await controller.delete({ ...BODY, ids: ['a', 'b'] }, '1.2.3.4');

        expect(repo.deleteMany).toHaveBeenCalledWith(['a', 'b']);
        expect(publish).toHaveBeenCalledWith({
            type: NotificationEventType.ENTITY_DELETED,
            ip: '1.2.3.4',
            entity: 'tournament',
            names: ['Nom a', 'Nom b'],
        });
    });

    it('says nothing when there was nothing to delete', async () => {
        const { controller, repo, publish } = build();
        repo.findNamesByIds.mockResolvedValue([]);

        await controller.delete({ ...BODY, ids: ['a'] }, '1.2.3.4');

        expect(publish).not.toHaveBeenCalled();
    });

    it('tells a password was reset, without the password', async () => {
        const { controller, publish } = build();

        await controller.resetPassword(
            TOURNAMENT_ID,
            { ...BODY, newPassword: 'brand-new-secret' },
            '1.2.3.4',
        );

        expect(publish).toHaveBeenCalledWith({
            type: NotificationEventType.ADMIN_PASSWORD_CHANGED,
            ip: '1.2.3.4',
            entity: 'tournament',
            name: `Nom ${TOURNAMENT_ID}`,
        });
        expect(JSON.stringify(publish.mock.calls)).not.toContain('brand-new-secret');
    });
});
