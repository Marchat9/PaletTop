import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { TrainingParticipantStatus, TrainingSessionStatus } from 'src/enum/training.enum';
import { TrainingMemberRepository } from '../repositories/training-member.repository';
import { TrainingRepository } from '../repositories/training.repository';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import { TrainingClubMemberResolver } from './training-club-member-resolver.service';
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

function setup(
    options: {
        club?: object | null;
        member?: object | null;
        sessions?: object[];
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
        findByTrainingForClubView: vi.fn().mockResolvedValue(options.sessions ?? []),
    };
    const statsService = {
        getMemberStats: vi.fn().mockResolvedValue({ history: options.history ?? [] }),
    };
    const service = new TrainingClubViewService(
        new TrainingClubMemberResolver(
            trainingRepo as unknown as TrainingRepository,
            memberRepo as unknown as TrainingMemberRepository,
        ),
        sessionRepo as unknown as TrainingSessionRepository,
        statsService as unknown as TrainingStatsService,
    );
    return { service, trainingRepo, memberRepo, sessionRepo, statsService };
}

const INVALID = 'Code club ou code joueur incorrect.';

describe('TrainingClubViewService credentials', () => {
    it('refuses an unknown club', async () => {
        const error = await setup({ club: null })
            .service.getClubView('NOPE', '6195')
            .catch((e: unknown) => e);

        expect(error).toBeInstanceOf(NotFoundException);
        expect((error as NotFoundException).message).toBe(INVALID);
    });

    it('refuses an unknown member code with the same error', async () => {
        const error = await setup({ member: null })
            .service.getClubView('PALET-LYON', '0000')
            .catch((e: unknown) => e);

        expect(error).toBeInstanceOf(NotFoundException);
        expect((error as NotFoundException).message).toBe(INVALID);
    });

    it('looks the member up in the club only, so another club member code is refused', async () => {
        const { service, memberRepo } = setup({ member: null });

        await expect(service.getClubView('PALET-LYON', '2222')).rejects.toThrow(INVALID);
        expect(memberRepo.findByTrainingAndCode).toHaveBeenCalledWith('t1', '2222');
    });

    it('normalises the club code', async () => {
        const { service, trainingRepo } = setup();

        await service.getClubView(' palet-lyon ', '6195');

        expect(trainingRepo.findByCode).toHaveBeenCalledWith('PALET-LYON');
    });
});

describe('TrainingClubViewService sessions', () => {
    it('names the club and the member', async () => {
        const view = await setup().service.getClubView('PALET-LYON', '6195');

        expect(view).toEqual({
            clubName: 'Palet Lyon',
            memberId: 'm1',
            memberName: 'Jean',
            sessions: [],
        });
    });

    it('gives the participant code (not the member code) of an open session joined', async () => {
        const { service } = setup({
            sessions: [
                session({
                    code: 'S1',
                    status: TrainingSessionStatus.OPEN,
                    date: '2026-12-10T18:00:00Z',
                    participants: [meIn('S1')],
                }),
            ],
        });

        const [line] = (await service.getClubView('PALET-LYON', '6195')).sessions;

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
        const { service } = setup({
            sessions: [
                session({
                    code: 'S1',
                    status: TrainingSessionStatus.OPEN,
                    date: '2026-12-10T18:00:00Z',
                    participants: [someoneElse],
                }),
            ],
        });

        const [line] = (await service.getClubView('PALET-LYON', '6195')).sessions;

        expect(line).toMatchObject({ participated: false, participantCode: null, result: null });
    });

    it('takes the result of a played closed session from the member history', async () => {
        const { service, statsService } = setup({
            sessions: [
                session({ code: 'S1', date: '2026-12-01T18:00:00Z', participants: [meIn('S1')] }),
            ],
            history: [{ sessionCode: 'S1', played: 4, wins: 3, losses: 1, rank: 1 }],
        });

        const [line] = (await service.getClubView('PALET-LYON', '6195')).sessions;

        expect(line.result).toEqual({ played: 4, wins: 3, losses: 1 });
        expect(statsService.getMemberStats).toHaveBeenCalledWith(CLUB, 'm1', 'all');
    });

    it('counts a participant who left as having participated', async () => {
        const { service } = setup({
            sessions: [
                session({
                    code: 'S1',
                    date: '2026-12-01T18:00:00Z',
                    participants: [meIn('S1', TrainingParticipantStatus.LEFT)],
                }),
            ],
        });

        const [line] = (await service.getClubView('PALET-LYON', '6195')).sessions;

        expect(line.participated).toBe(true);
        expect(line.participantCode).toBe('PS1');
    });

    it('leaves cancelled sessions out and lists open ones first, then by recency', async () => {
        const { service } = setup({
            sessions: [
                session({ code: 'NEW', date: '2026-12-12T18:00:00Z' }),
                session({
                    code: 'CAN',
                    status: TrainingSessionStatus.CANCELLED,
                    date: '2026-12-11T18:00:00Z',
                }),
                session({
                    code: 'OLDOPEN',
                    status: TrainingSessionStatus.OPEN,
                    date: '2026-12-02T18:00:00Z',
                }),
                session({ code: 'OLD', date: '2026-12-01T18:00:00Z' }),
            ],
        });

        const view = await service.getClubView('PALET-LYON', '6195');

        expect(view.sessions.map((line) => line.code)).toEqual(['OLDOPEN', 'NEW', 'OLD']);
    });

    it('exposes nothing about the other players', async () => {
        const { service } = setup({
            sessions: [
                session({
                    code: 'S1',
                    name: 'Soirée',
                    date: '2026-12-01T18:00:00Z',
                    participants: [meIn('S1'), someoneElse],
                }),
            ],
            history: [{ sessionCode: 'S1', played: 1, wins: 1, losses: 0 }],
        });

        const view = await service.getClubView('PALET-LYON', '6195');

        expect(Object.keys(view.sessions[0]).sort()).toEqual([
            'code',
            'date',
            'name',
            'participantCode',
            'participated',
            'result',
            'status',
        ]);
        expect(JSON.stringify(view)).not.toMatch(/Autre|SECRET|1111/);
    });
});
