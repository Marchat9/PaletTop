import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { TrainingParticipantStatus, TrainingSessionStatus } from 'src/enum/training.enum';
import { TrainingMemberRepository } from '../repositories/training-member.repository';
import { TrainingRepository } from '../repositories/training.repository';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import { TrainingClubMemberResolver } from './training-club-member-resolver.service';
import { TrainingLeaderboardService } from './training-leaderboard.service';
import { TrainingStatsService } from './training-stats.service';
import { TrainingClubViewService } from './training-club-view.service';

const CLUB = { id: 't1', code: 'PALET-LYON', name: 'Palet Lyon' };
const ME = { id: 'm1', name: 'Jean', code: '6195', training: CLUB };

interface SessionOptions {
    code: string;
    status?: TrainingSessionStatus;
    date: string;
    name?: string | null;
    participants?: object[];
}

const session = ({ code, status, date, name, participants }: SessionOptions) => ({
    id: `id-${code}`,
    code,
    name: name ?? null,
    status: status ?? TrainingSessionStatus.CLOSED,
    date: new Date(date),
    participants: participants ?? [],
});

const meIn = (code: string, status = TrainingParticipantStatus.PRESENT) => ({
    id: `p-${code}`,
    code: `P${code}`,
    name: 'Jean',
    status,
    member: ME,
});

const someoneElse = {
    id: 'px',
    code: 'SECRET',
    name: 'Autre',
    status: TrainingParticipantStatus.PRESENT,
    member: { id: 'm2', name: 'Autre', code: '1111' },
};

const openSession = (code: string, participants: object[] = []) =>
    session({
        code,
        status: TrainingSessionStatus.OPEN,
        date: '2026-12-10T18:00:00Z',
        participants,
    });

const pastSession = (code: string, date = '2026-12-01T18:00:00Z', participants: object[] = []) =>
    session({ code, date, participants });

function setup(
    options: {
        club?: object | null;
        member?: object | null;
        open?: object[];
        past?: object[];
        pastTotal?: number;
        focus?: object | null;
        history?: object[];
    } = {},
) {
    const trainingRepo = {
        findByCode: vi.fn().mockResolvedValue('club' in options ? options.club : CLUB),
    };
    const memberRepo = {
        findByTrainingAndCode: vi.fn().mockResolvedValue('member' in options ? options.member : ME),
    };
    const sessionRepo = {
        findOpenForClubView: vi.fn().mockResolvedValue(options.open ?? []),
        findPastForClubView: vi.fn().mockResolvedValue(options.past ?? []),
        countPastForClubView: vi
            .fn()
            .mockResolvedValue(options.pastTotal ?? options.past?.length ?? 0),
        findOneForClubView: vi.fn().mockResolvedValue(options.focus ?? null),
    };
    const statsService = {
        getMemberStats: vi.fn().mockResolvedValue({ history: options.history ?? [] }),
    };
    const leaderboardService = {
        getClubRankingOf: vi.fn().mockResolvedValue({ entries: [] }),
    };
    const service = new TrainingClubViewService(
        new TrainingClubMemberResolver(
            trainingRepo as unknown as TrainingRepository,
            memberRepo as unknown as TrainingMemberRepository,
        ),
        sessionRepo as unknown as TrainingSessionRepository,
        statsService as unknown as TrainingStatsService,
        leaderboardService as unknown as TrainingLeaderboardService,
    );
    return { service, trainingRepo, memberRepo, sessionRepo, statsService, leaderboardService };
}

const INVALID = 'Code club ou code joueur incorrect.';
const FIRST_PAGE = { pastOffset: 0, pageSize: 10 };

describe('TrainingClubViewService credentials', () => {
    it('refuses an unknown club', async () => {
        const error = await setup({ club: null })
            .service.getClubView('NOPE', '6195', FIRST_PAGE)
            .catch((e: unknown) => e);

        expect(error).toBeInstanceOf(NotFoundException);
        expect((error as NotFoundException).message).toBe(INVALID);
    });

    it('refuses an unknown member code with the same error', async () => {
        const error = await setup({ member: null })
            .service.getClubView('PALET-LYON', '0000', FIRST_PAGE)
            .catch((e: unknown) => e);

        expect(error).toBeInstanceOf(NotFoundException);
        expect((error as NotFoundException).message).toBe(INVALID);
    });

    it('looks the member up in the club only, so another club member code is refused', async () => {
        const { service, memberRepo } = setup({ member: null });

        await expect(service.getClubView('PALET-LYON', '2222', FIRST_PAGE)).rejects.toThrow(
            INVALID,
        );
        expect(memberRepo.findByTrainingAndCode).toHaveBeenCalledWith('t1', '2222');
    });

    it('normalises the club code', async () => {
        const { service, trainingRepo } = setup();

        await service.getClubView(' palet-lyon ', '6195', FIRST_PAGE);

        expect(trainingRepo.findByCode).toHaveBeenCalledWith('PALET-LYON');
    });
});

describe('TrainingClubViewService sessions', () => {
    it('names the club and the member', async () => {
        const view = await setup().service.getClubView('PALET-LYON', '6195', FIRST_PAGE);

        expect(view).toEqual({
            clubName: 'Palet Lyon',
            memberId: 'm1',
            memberName: 'Jean',
            sessions: [],
            pastTotal: 0,
            focusSession: null,
        });
    });

    it('gives the participant code (not the member code) of an open session joined', async () => {
        const { service } = setup({ open: [openSession('S1', [meIn('S1')])] });

        const [line] = (await service.getClubView('PALET-LYON', '6195', FIRST_PAGE)).sessions;

        expect(line).toMatchObject({
            code: 'S1',
            date: '2026-12-10T18:00:00.000Z',
            status: TrainingSessionStatus.OPEN,
            participated: true,
            participantCode: 'PS1',
            result: null,
        });
    });

    it('shows an open session without the member as not participated', async () => {
        const { service } = setup({ open: [openSession('S1', [someoneElse])] });

        const [line] = (await service.getClubView('PALET-LYON', '6195', FIRST_PAGE)).sessions;

        expect(line).toMatchObject({ participated: false, participantCode: null, result: null });
    });

    it('counts the distinct participants of each session', async () => {
        const { service } = setup({
            open: [openSession('S1', [meIn('S1'), someoneElse, { ...someoneElse, id: 'py' }])],
        });

        const [line] = (await service.getClubView('PALET-LYON', '6195', FIRST_PAGE)).sessions;

        expect(line.participantsCount).toBe(2);
    });

    it('takes the result and the place of a played closed session from the member history', async () => {
        const { service, statsService } = setup({
            past: [pastSession('S1', undefined, [meIn('S1')])],
            history: [{ sessionCode: 'S1', played: 4, wins: 3, losses: 1, rank: 2, of: 8 }],
        });

        const [line] = (await service.getClubView('PALET-LYON', '6195', FIRST_PAGE)).sessions;

        expect(line.result).toEqual({ played: 4, wins: 3, losses: 1, rank: 2, of: 8 });
        expect(statsService.getMemberStats).toHaveBeenCalledWith(CLUB, 'm1', 'all');
    });

    it('counts a participant who left as having participated', async () => {
        const { service } = setup({
            past: [pastSession('S1', undefined, [meIn('S1', TrainingParticipantStatus.LEFT)])],
        });

        const [line] = (await service.getClubView('PALET-LYON', '6195', FIRST_PAGE)).sessions;

        expect(line.participated).toBe(true);
        expect(line.participantCode).toBe('PS1');
    });

    it('exposes nothing about the other players', async () => {
        const { service } = setup({
            past: [pastSession('S1', undefined, [meIn('S1'), someoneElse])],
            history: [{ sessionCode: 'S1', played: 1, wins: 1, losses: 0, rank: 1, of: 2 }],
        });

        const view = await service.getClubView('PALET-LYON', '6195', FIRST_PAGE);

        expect(Object.keys(view.sessions[0]).sort()).toEqual([
            'code',
            'date',
            'name',
            'participantCode',
            'participantsCount',
            'participated',
            'result',
            'status',
        ]);
        expect(JSON.stringify(view)).not.toMatch(/Autre|SECRET|1111/);
    });
});

describe('TrainingClubViewService pagination', () => {
    it('lists every open session, then the first page of past sessions', async () => {
        const { service, sessionRepo } = setup({
            open: [openSession('O1'), openSession('O2')],
            past: [pastSession('P1'), pastSession('P2')],
            pastTotal: 12,
        });

        const view = await service.getClubView('PALET-LYON', '6195', FIRST_PAGE);

        expect(view.sessions.map((line) => line.code)).toEqual(['O1', 'O2', 'P1', 'P2']);
        expect(view.pastTotal).toBe(12);
        expect(sessionRepo.findPastForClubView).toHaveBeenCalledWith('t1', 0, 10);
    });

    it('returns only the requested page of past sessions after the first one', async () => {
        const { service, sessionRepo } = setup({
            open: [openSession('O1')],
            past: [pastSession('P11')],
            pastTotal: 12,
        });

        const view = await service.getClubView('PALET-LYON', '6195', {
            pastOffset: 10,
            pageSize: 10,
        });

        expect(view.sessions.map((line) => line.code)).toEqual(['P11']);
        expect(sessionRepo.findOpenForClubView).not.toHaveBeenCalled();
        expect(sessionRepo.findPastForClubView).toHaveBeenCalledWith('t1', 10, 10);
        expect(view.pastTotal).toBe(12);
    });

    it('returns an empty page and the real total beyond the end of the list', async () => {
        const { service } = setup({ past: [], pastTotal: 12 });

        const view = await service.getClubView('PALET-LYON', '6195', {
            pastOffset: 40,
            pageSize: 10,
        });

        expect(view.sessions).toEqual([]);
        expect(view.pastTotal).toBe(12);
    });

    it('returns the requested session in focusSession even when it is not on the page', async () => {
        const { service, sessionRepo } = setup({
            focus: pastSession('OLD', '2025-01-01T18:00:00Z', [meIn('OLD')]),
        });

        const view = await service.getClubView('PALET-LYON', '6195', {
            ...FIRST_PAGE,
            sessionCode: 'OLD',
        });

        expect(sessionRepo.findOneForClubView).toHaveBeenCalledWith('t1', 'OLD');
        expect(view.focusSession).toMatchObject({
            code: 'OLD',
            participated: true,
            participantCode: 'POLD',
        });
        expect(view.sessions).toEqual([]);
    });

    it('has no focusSession when none is asked or the code is unknown', async () => {
        const { service, sessionRepo } = setup();

        const noCode = await service.getClubView('PALET-LYON', '6195', FIRST_PAGE);
        const unknown = await service.getClubView('PALET-LYON', '6195', {
            ...FIRST_PAGE,
            sessionCode: 'NOPE',
        });

        expect(noCode.focusSession).toBeNull();
        expect(unknown.focusSession).toBeNull();
        expect(sessionRepo.findOneForClubView).toHaveBeenCalledTimes(1);
    });
});

describe('TrainingClubViewService club ranking', () => {
    it('serves the ranking of the club of the player, for the season asked', async () => {
        const { service, leaderboardService } = setup();

        await service.getClubRanking('PALET-LYON', '6195', 'all');

        expect(leaderboardService.getClubRankingOf).toHaveBeenCalledWith(CLUB, 'all');
    });

    it('refuses unknown codes with the same error as the club view', async () => {
        const { service, leaderboardService } = setup({ member: null });

        await expect(service.getClubRanking('PALET-LYON', '0000')).rejects.toThrow(INVALID);
        expect(leaderboardService.getClubRankingOf).not.toHaveBeenCalled();
    });
});
