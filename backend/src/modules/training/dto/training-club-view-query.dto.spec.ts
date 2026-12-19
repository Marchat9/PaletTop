import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { TrainingClubViewQueryDto } from './training-club-view-query.dto';

const errorsOf = (query: object) =>
    validate(plainToInstance(TrainingClubViewQueryDto, query)).then((errors) =>
        errors.map((error) => error.property),
    );

describe('TrainingClubViewQueryDto', () => {
    it('accepts an empty query', async () => {
        await expect(errorsOf({})).resolves.toEqual([]);
    });

    it('reads pastOffset from its string form', async () => {
        const query = plainToInstance(TrainingClubViewQueryDto, { pastOffset: '20' });

        expect(query.pastOffset).toBe(20);
        await expect(errorsOf({ pastOffset: '20', sessionCode: 'S1' })).resolves.toEqual([]);
    });

    it('rejects a negative pastOffset', async () => {
        await expect(errorsOf({ pastOffset: '-1' })).resolves.toEqual(['pastOffset']);
    });

    it('rejects a pastOffset that is not an integer', async () => {
        await expect(errorsOf({ pastOffset: 'abc' })).resolves.toEqual(['pastOffset']);
        await expect(errorsOf({ pastOffset: '1.5' })).resolves.toEqual(['pastOffset']);
    });
});
