import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateTrainingSeasonDto } from './create-training-season.dto';

function day(offsetDays: number): string {
    return new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function errorsOf(startsOn: string, endsOn: string): Promise<string[]> {
    const dto = plainToInstance(CreateTrainingSeasonDto, {
        password: 'pw',
        name: 'Saison',
        startsOn,
        endsOn,
    });
    return (await validate(dto)).map((error) => error.property);
}

describe('CreateTrainingSeasonDto dates', () => {
    it('accepts a season ending within one year from now', async () => {
        expect(await errorsOf(day(-100), day(200))).toEqual([]);
    });

    it('rejects an end more than one year from now', async () => {
        expect(await errorsOf(day(-100), '9999-12-31')).toEqual(['endsOn']);
    });

    it('rejects a start more than one year from now', async () => {
        expect(await errorsOf(day(500), day(600))).toEqual(['startsOn', 'endsOn']);
    });
});
