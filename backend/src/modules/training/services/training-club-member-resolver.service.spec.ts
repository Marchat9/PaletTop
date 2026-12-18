import { Logger, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { getRequestContext, runWithRequestContext } from 'src/modules/logging/request-context';
import { TrainingMemberRepository } from '../repositories/training-member.repository';
import { TrainingRepository } from '../repositories/training.repository';
import { TrainingClubMemberResolver } from './training-club-member-resolver.service';

const CLUB = { id: 't1', code: 'PALET-LYON' };
const ME = { id: 'm1', code: '6195' };
const INVALID = 'Code club ou code joueur incorrect.';

function setup(club: object | null = CLUB, member: object | null = ME) {
    const trainingRepo = { findByCode: vi.fn().mockResolvedValue(club) };
    const memberRepo = { findByTrainingAndCode: vi.fn().mockResolvedValue(member) };
    const resolver = new TrainingClubMemberResolver(
        trainingRepo as unknown as TrainingRepository,
        memberRepo as unknown as TrainingMemberRepository,
    );
    return { resolver, trainingRepo, memberRepo };
}

describe('TrainingClubMemberResolver', () => {
    it('resolves the club and the member', async () => {
        const { resolver } = setup();

        await expect(resolver.resolveClubMember('PALET-LYON', '6195')).resolves.toEqual({
            training: CLUB,
            member: ME,
        });
    });

    it('sets the request role to joueur on the club code, and leaves it anonymous on a refusal', async () => {
        const { resolver } = setup();
        const { resolver: refusing } = setup(null);
        let role: string | undefined;
        let code: string | null | undefined;
        let refusedRole: string | undefined;

        await runWithRequestContext({ requestId: 'r1', ip: '1.2.3.4' }, async () => {
            await resolver.resolveClubMember('palet-lyon', '6195');
            role = getRequestContext()?.role;
            code = getRequestContext()?.code;
        });
        await runWithRequestContext({ requestId: 'r2', ip: '1.2.3.4' }, async () => {
            await refusing.resolveClubMember('NOPE', '6195').catch(() => undefined);
            refusedRole = getRequestContext()?.role;
        });

        expect(role).toBe('joueur');
        expect(code).toBe('PALET-LYON');
        expect(refusedRole).toBe('anonyme');
    });

    it('normalises the club code and trims the member code, scoped to the club', async () => {
        const { resolver, trainingRepo, memberRepo } = setup();

        await resolver.resolveClubMember('  palet-lyon ', ' 6195 ');

        expect(trainingRepo.findByCode).toHaveBeenCalledWith('PALET-LYON');
        expect(memberRepo.findByTrainingAndCode).toHaveBeenCalledWith('t1', '6195');
    });

    it('refuses an unknown club without looking for the member', async () => {
        const { resolver, memberRepo } = setup(null);

        const error = await resolver.resolveClubMember('NOPE', '6195').catch((e) => e);

        expect(error).toBeInstanceOf(NotFoundException);
        expect(error.message).toBe(INVALID);
        expect(memberRepo.findByTrainingAndCode).not.toHaveBeenCalled();
    });

    it('answers the same for an unknown member code', async () => {
        const error = await setup(CLUB, null)
            .resolver.resolveClubMember('PALET-LYON', '0000')
            .catch((e) => e);

        expect(error).toBeInstanceOf(NotFoundException);
        expect(error.message).toBe(INVALID);
    });

    it('logs a bounded club code without its control characters', async () => {
        const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        const { resolver } = setup(null);

        await resolver
            .resolveClubMember(`FAKE\nFORGED LINE${'X'.repeat(200)}`, '6195')
            .catch(() => null);

        expect(warn).toHaveBeenCalledTimes(1);
        const logged = warn.mock.calls[0][0] as { event: string; scope: string; code: string };
        expect(logged.event).toBe('auth.failed');
        expect(logged.scope).toBe('training-member');
        expect(logged.code).not.toMatch(/[\r\n]/);
        expect(logged.code).not.toContain('X'.repeat(51));
        expect(logged.code).toContain('FAKEFORGED LINE');
        expect(JSON.stringify(logged)).not.toContain('6195');
        warn.mockRestore();
    });
});
