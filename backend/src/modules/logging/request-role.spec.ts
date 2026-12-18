import { ExecutionContext, Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SuperAdminAuthGuard } from 'src/modules/super-admin/super-admin-auth.guard';
import { TournamentsService } from 'src/modules/tournaments/services/tournaments.service';
import { RankingService } from 'src/modules/tournaments/services/ranking.service';
import { ScoreService } from 'src/modules/tournaments/services/score.service';
import { TournamentAuthService } from 'src/modules/tournaments/services/tournament-auth.service';
import { TrainingAuthService } from 'src/modules/training/services/training-auth.service';
import { TrainingParticipantViewService } from 'src/modules/training/services/training-participant-view.service';
import { TrainingScoreService } from 'src/modules/training/services/training-score.service';
import { TrainingSessionAuthService } from 'src/modules/training/services/training-session-auth.service';
import { getRequestContext, runWithRequestContext } from './request-context';

/** Runs `fn` in a fresh request and returns the context as the access log would read it. */
async function inRequest(
    fn: () => Promise<unknown>,
): Promise<ReturnType<typeof getRequestContext>> {
    let seen: ReturnType<typeof getRequestContext>;
    await runWithRequestContext({ requestId: 'r1', ip: '203.0.113.7' }, async () => {
        await fn().catch(() => undefined);
        seen = { ...getRequestContext()! };
    });
    return seen!;
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('admin authentication', () => {
    const adminPassword = (valid: boolean) => ({ verify: vi.fn().mockResolvedValue(valid) });

    function tournamentAuth(valid: boolean) {
        return new TournamentAuthService(
            {
                findAdminPasswordHash: vi.fn().mockResolvedValue('hash'),
                findForAdmin: vi.fn().mockResolvedValue({ id: 't1', code: 'ABCD' }),
            } as never,
            adminPassword(valid) as never,
        );
    }
    function trainingAuth(valid: boolean) {
        return new TrainingAuthService(
            {
                findAdminPasswordHash: vi.fn().mockResolvedValue('hash'),
                findForAdmin: vi.fn().mockResolvedValue({ id: 'c1' }),
            } as never,
            adminPassword(valid) as never,
        );
    }
    function sessionAuth(valid: boolean) {
        return new TrainingSessionAuthService(
            {
                findTrainingAdminPasswordHash: vi.fn().mockResolvedValue('hash'),
                findForAdmin: vi.fn().mockResolvedValue({ id: 's1' }),
            } as never,
            adminPassword(valid) as never,
        );
    }

    it.each([
        [
            'tournament',
            'ABCD',
            (valid: boolean) => tournamentAuth(valid).findWithAdminAuth({ code: 'ABCD' }, 'pw'),
        ],
        [
            'training',
            'CLUB-1',
            (valid: boolean) => trainingAuth(valid).findWithAdminAuth('CLUB-1', 'pw'),
        ],
        [
            'training-session',
            '123456',
            (valid: boolean) => sessionAuth(valid).findWithAdminAuth('123456', 'pw'),
        ],
    ])('%s: sets the admin role on a correct password', async (_scope, code, call) => {
        const context = await inRequest(() => call(true));
        expect(context).toMatchObject({ role: 'admin', code });
    });

    it.each([
        [
            'tournament',
            'ABCD',
            (valid: boolean) => tournamentAuth(valid).findWithAdminAuth({ code: 'ABCD' }, 'pw'),
        ],
        [
            'training',
            'CLUB-1',
            (valid: boolean) => trainingAuth(valid).findWithAdminAuth('CLUB-1', 'pw'),
        ],
        [
            'training-session',
            '123456',
            (valid: boolean) => sessionAuth(valid).findWithAdminAuth('123456', 'pw'),
        ],
    ])(
        '%s: stays anonymous and logs auth.failed on a wrong password',
        async (scope, code, call) => {
            const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
            const context = await inRequest(() => call(false));
            expect(context).toMatchObject({ role: 'anonyme', code: null });
            expect(warn).toHaveBeenCalledWith(
                expect.objectContaining({ event: 'auth.failed', scope, code }),
            );
            expect(JSON.stringify(warn.mock.calls)).not.toContain('pw');
        },
    );
});

describe('super admin guard', () => {
    function context(): ExecutionContext {
        const request = { body: { password: 'secret' }, headers: {}, ip: '10.0.0.1' };
        return {
            switchToHttp: () => ({ getRequest: () => request }),
        } as unknown as ExecutionContext;
    }

    it('sets the super-admin role once the login succeeded', async () => {
        const guard = new SuperAdminAuthGuard({
            login: vi.fn().mockResolvedValue(undefined),
        } as never);
        expect(await inRequest(() => guard.canActivate(context()))).toMatchObject({
            role: 'super-admin',
        });
    });

    it('keeps the role anonymous when the login is refused', async () => {
        const guard = new SuperAdminAuthGuard({
            login: vi.fn().mockRejectedValue(new Error('no')),
        } as never);
        expect(await inRequest(() => guard.canActivate(context()))).toMatchObject({
            role: 'anonyme',
        });
    });
});

describe('player codes', () => {
    it('tournament score: a valid team code makes the caller a player', async () => {
        const service = new ScoreService(
            { findByCode: vi.fn().mockResolvedValue({ id: 'T1' }) } as never,
            {
                findByIdInTournament: vi.fn().mockResolvedValue({
                    id: 'm1',
                    teamA: { code: 'AAAA', number: 4 },
                    teamB: { code: 'BBBB', number: 9 },
                    status: 'ENDED',
                    scoreA: 13,
                    scoreB: 9,
                    session: { status: 'OPEN' },
                }),
            } as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
        );
        const context = await inRequest(() =>
            service.validateMatch('CODE', 'm1', 'AAAA', 'BBBB', { scoreA: 12, scoreB: 9 }),
        );
        expect(context).toMatchObject({ role: 'joueur', code: 'CODE', team: 4 });
    });

    it('tournament ranking: a valid team code makes the caller a player, a wrong one does not', async () => {
        const tournament = {
            id: 'T1',
            configuration: { competitionMode: 'standard' },
            teams: [{ id: 'x', code: 'AAA', number: 7 }],
        };
        const service = new RankingService(
            { findWithRelations: vi.fn().mockResolvedValue(tournament) } as never,
            { findAllByTournament: vi.fn().mockResolvedValue([]) } as never,
            {} as never,
            { create: vi.fn().mockReturnValue({ computeTeamStatus: vi.fn() }) } as never,
            { getOrThrow: vi.fn(() => ({})) } as never,
        );
        expect(await inRequest(() => service.getPlayerTeam('TRN', 'AAA'))).toMatchObject({
            role: 'joueur',
            code: 'TRN',
            team: 7,
        });
        expect(await inRequest(() => service.getPlayerTeam('TRN', 'ZZZ'))).toMatchObject({
            role: 'anonyme',
        });
    });

    it('training: a valid participant code makes the caller a player', async () => {
        const session = { id: 's1', participants: [{ id: 'p1', code: '4821' }] };
        const service = new TrainingParticipantViewService(
            { findByCodeOrThrow: vi.fn().mockResolvedValue(session) } as never,
            {} as never,
            {} as never,
        );
        expect(await inRequest(() => service.findParticipantOrThrow('1234', '4821'))).toMatchObject(
            { role: 'joueur', code: '1234' },
        );
        expect(await inRequest(() => service.findParticipantOrThrow('1234', '0000'))).toMatchObject(
            { role: 'anonyme' },
        );
    });

    it('training score: a valid participant code makes the caller a player', async () => {
        const found = {
            id: 'm1',
            status: 'ONGOING',
            scoreA: 7,
            scoreB: 2,
            isBye: false,
            teamA: { members: [{ participant: { code: '1111' } }] },
            teamB: { members: [] },
            round: { id: 'r1', roundNumber: 1, status: 'OPEN' },
        };
        const service = new TrainingScoreService(
            { findByIdInSession: vi.fn().mockResolvedValue(found) } as never,
            {
                findByCodeOrThrow: vi.fn().mockResolvedValue({
                    id: 's1',
                    code: '1234',
                    status: 'OPEN',
                    pointsPerGame: 13,
                }),
            } as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
        );
        const context = await inRequest(() =>
            service.updateScore('1234', 'm1', '1111', 4, 3, { scoreA: 4, scoreB: 2 }),
        );
        expect(context).toMatchObject({ role: 'joueur', code: '1234' });
    });
});

describe('invalid team codes', () => {
    function tournamentsService(tournament: object | null) {
        return new TournamentsService(
            { findWithRelations: vi.fn().mockResolvedValue(tournament) } as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
        );
    }
    const stored = () => ({
        id: 'T1',
        code: 'OPEN',
        teams: [{ id: 'a', code: '1111', number: 3, players: [] }],
    });

    it('join: a valid team code makes the caller a player', async () => {
        const context = await inRequest(() =>
            tournamentsService(stored()).findByTournamentCodeAndTeamCode('OPEN', '1111'),
        );
        expect(context).toMatchObject({ role: 'joueur', code: 'OPEN', team: 3 });
    });

    it('join: a wrong team code logs auth.failed without the team code', async () => {
        const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        const context = await inRequest(() =>
            tournamentsService(stored()).findByTournamentCodeAndTeamCode('OPEN', '9999'),
        );
        expect(context).toMatchObject({ role: 'anonyme' });
        expect(warn).toHaveBeenCalledWith(
            expect.objectContaining({ event: 'auth.failed', scope: 'team-code', code: 'OPEN' }),
        );
        expect(JSON.stringify(warn.mock.calls)).not.toContain('9999');
    });

    function scoreService() {
        const match = {
            id: 'm1',
            teamA: { code: 'AAAA' },
            teamB: { code: 'BBBB' },
            status: 'ENDED',
            session: { status: 'OPEN' },
        };
        return new ScoreService(
            { findByCode: vi.fn().mockResolvedValue({ id: 'T1' }) } as never,
            { findByIdInTournament: vi.fn().mockResolvedValue(match) } as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
        );
    }

    it('score: a wrong team code logs auth.failed without the team code', async () => {
        const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        await inRequest(() => scoreService().startMatch('CODE', 'm1', 'WRONG-1'));
        await inRequest(() => scoreService().validateMatch('CODE', 'm1', 'WRONG-2', 'BBBB'));
        await inRequest(() => scoreService().validateMatch('CODE', 'm1', 'AAAA', 'WRONG-3'));
        const events = warn.mock.calls.map(([payload]) => payload);
        expect(events).toHaveLength(3);
        for (const event of events) {
            expect(event).toMatchObject({ event: 'auth.failed', scope: 'team-code', code: 'CODE' });
        }
        expect(JSON.stringify(events)).not.toContain('WRONG');
    });
});

describe('team number in the logs', () => {
    it('history: a valid team code makes the caller a player, with its team number', async () => {
        const tournament = {
            id: 'T1',
            configuration: { competitionMode: 'standard' },
            teams: [{ id: 'x', code: 'AAA', number: 7 }],
        };
        const service = new RankingService(
            { findWithRelations: vi.fn().mockResolvedValue(tournament) } as never,
            { findAllClosedByTournament: vi.fn().mockResolvedValue([]) } as never,
            {} as never,
            { create: vi.fn().mockReturnValue({ computeTeamHistory: vi.fn(() => []) }) } as never,
            { getOrThrow: vi.fn(() => ({})) } as never,
        );
        expect(await inRequest(() => service.getTeamHistory('TRN', 'AAA'))).toMatchObject({
            role: 'joueur',
            code: 'TRN',
            team: 7,
        });
    });

    it('start match: the team number comes from the matching team', async () => {
        const match = {
            id: 'm1',
            teamA: { code: 'AAAA', number: 4 },
            teamB: { code: 'BBBB', number: 9 },
        };
        const service = new ScoreService(
            { findByCode: vi.fn().mockResolvedValue({ id: 'T1' }) } as never,
            { findByIdInTournament: vi.fn().mockResolvedValue(match) } as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
        );
        expect(await inRequest(() => service.startMatch('CODE', 'm1', 'BBBB'))).toMatchObject({
            role: 'joueur',
            code: 'CODE',
            team: 9,
        });
    });

    it('team update and delete name the team by its number, never its code', async () => {
        const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        const team = { id: 'uuid-1', code: '1111', number: 7 };
        const service = new TournamentsService(
            {} as never,
            {
                findById: vi.fn().mockResolvedValue(team),
                remove: vi.fn().mockResolvedValue(undefined),
            } as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
            {} as never,
        );

        await service.deleteTeamById('uuid-1');

        expect(log).toHaveBeenCalledWith('Team 7 deleted');
        expect(JSON.stringify(log.mock.calls)).not.toContain('1111');
    });
});
