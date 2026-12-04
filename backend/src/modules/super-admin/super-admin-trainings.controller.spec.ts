import { describe, expect, it, vi, type Mock } from 'vitest';
import { RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminPasswordService } from 'src/modules/admin-password/admin-password.service';
import { TrainingRepository } from 'src/modules/training/repositories/training.repository';
import { SuperAdminAuthGuard } from './super-admin-auth.guard';
import { SuperAdminTrainingDetailService } from './super-admin-training-detail.service';
import { SuperAdminTrainingSessionsService } from './super-admin-training-sessions.service';
import { SuperAdminTrainingsController } from './super-admin-trainings.controller';

const ID = '11111111-1111-4111-8111-111111111111';
const SESSION_ID = '22222222-2222-4222-8222-222222222222';
const BODY = { password: 'secret' };

type DetailRoute = 'detail' | 'sessions' | 'sessionDetail' | 'members';

interface DetailServiceMock {
    getOverview: Mock<(id: string) => Promise<string>>;
    getSessions: Mock<(id: string) => Promise<string>>;
    getSessionDetail: Mock<(sessionId: string) => Promise<string>>;
    getMembers: Mock<(id: string) => Promise<string>>;
    getRanking: Mock<(id: string, sessionId?: string) => Promise<string>>;
}

interface RouteCase {
    method: DetailRoute;
    path: string;
    serviceMethod: keyof DetailServiceMock;
}

const ROUTES: RouteCase[] = [
    { method: 'detail', path: ':id/detail', serviceMethod: 'getOverview' },
    { method: 'sessions', path: ':id/sessions', serviceMethod: 'getSessions' },
    {
        method: 'sessionDetail',
        path: 'sessions/:sessionId/detail',
        serviceMethod: 'getSessionDetail',
    },
    { method: 'members', path: ':id/members', serviceMethod: 'getMembers' },
];

function setup(): {
    controller: SuperAdminTrainingsController;
    detailService: DetailServiceMock;
} {
    const detailService: DetailServiceMock = {
        getOverview: vi.fn(async () => 'getOverview'),
        getSessions: vi.fn(async () => 'getSessions'),
        getSessionDetail: vi.fn(async () => 'getSessionDetail'),
        getMembers: vi.fn(async () => 'getMembers'),
        getRanking: vi.fn(async () => 'getRanking'),
    };
    const configService = {
        getOrThrow: () => ({ maxPageSize: 100 }),
    } as unknown as ConfigService;
    const controller = new SuperAdminTrainingsController(
        {} as TrainingRepository,
        {} as AdminPasswordService,
        {} as SuperAdminTrainingSessionsService,
        configService,
        detailService as unknown as SuperAdminTrainingDetailService,
    );
    return { controller, detailService };
}

describe('SuperAdminTrainingsController', () => {
    it('every route is protected by SuperAdminAuthGuard', () => {
        const guards: unknown[] =
            Reflect.getMetadata('__guards__', SuperAdminTrainingsController) ?? [];

        expect(guards).toContain(SuperAdminAuthGuard);
    });

    it.each(ROUTES)('$path is a POST route delegating to $serviceMethod', async (route) => {
        const { controller, detailService } = setup();
        const handler = SuperAdminTrainingsController.prototype[route.method];
        const id = route.method === 'sessionDetail' ? SESSION_ID : ID;

        expect(Reflect.getMetadata('path', handler)).toBe(route.path);
        expect(Reflect.getMetadata('method', handler)).toBe(RequestMethod.POST);
        await expect(controller[route.method](id, BODY)).resolves.toBe(route.serviceMethod);
        expect(detailService[route.serviceMethod]).toHaveBeenCalledWith(id);
    });

    it(':id/ranking is a POST route passing the optional session to getRanking', async () => {
        const { controller, detailService } = setup();
        const handler = SuperAdminTrainingsController.prototype.ranking;

        expect(Reflect.getMetadata('path', handler)).toBe(':id/ranking');
        expect(Reflect.getMetadata('method', handler)).toBe(RequestMethod.POST);
        await expect(controller.ranking(ID, { ...BODY, sessionId: SESSION_ID })).resolves.toBe(
            'getRanking',
        );
        expect(detailService.getRanking).toHaveBeenCalledWith(ID, SESSION_ID);
        await controller.ranking(ID, BODY);
        expect(detailService.getRanking).toHaveBeenLastCalledWith(ID, undefined);
    });
});
