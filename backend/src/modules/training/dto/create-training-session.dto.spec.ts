import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { TrainingTeamComposition } from 'src/enum/training.enum';
import { CreateTrainingSessionDto, MAX_SESSION_NAME_LENGTH } from './create-training-session.dto';

const validBody = {
    password: 'pw',
    date: '2026-12-10T18:00:00.000Z',
    playersPerTeam: 2,
    allowedTeamSizes: [2],
    preferTargetTeamSize: false,
    plateCount: 4,
    teamComposition: Object.values(TrainingTeamComposition)[0],
    avoidSamePartnerConsecutive: true,
    avoidSameOpponentConsecutive: true,
    pointsPerGame: 13,
};

describe('CreateTrainingSessionDto name', () => {
    it('rejects a name longer than the limit', async () => {
        const dto = plainToInstance(CreateTrainingSessionDto, {
            ...validBody,
            name: 'a'.repeat(MAX_SESSION_NAME_LENGTH + 1),
        });

        const errors = await validate(dto);

        expect(errors.map((e) => e.property)).toEqual(['name']);
    });

    it('accepts a name of exactly the limit', async () => {
        const dto = plainToInstance(CreateTrainingSessionDto, {
            ...validBody,
            name: 'a'.repeat(60),
        });

        expect(await validate(dto)).toHaveLength(0);
    });

    it('accepts a missing name', async () => {
        expect(await validate(plainToInstance(CreateTrainingSessionDto, validBody))).toHaveLength(
            0,
        );
    });

    it('trims the name, a blank one becoming empty', async () => {
        const dto = plainToInstance(CreateTrainingSessionDto, { ...validBody, name: '   ' });

        expect(await validate(dto)).toHaveLength(0);
        expect(dto.name).toBe('');
    });
});

describe('CreateTrainingSessionDto date', () => {
    function inDays(days: number): string {
        return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    }

    it('accepts a date within one year from now', async () => {
        const dto = plainToInstance(CreateTrainingSessionDto, {
            ...validBody,
            date: inDays(300),
        });

        expect(await validate(dto)).toEqual([]);
    });

    it('rejects a date more than one year from now', async () => {
        const dto = plainToInstance(CreateTrainingSessionDto, {
            ...validBody,
            date: inDays(400),
        });

        const errors = await validate(dto);

        expect(errors.map((e) => e.property)).toEqual(['date']);
    });
});
