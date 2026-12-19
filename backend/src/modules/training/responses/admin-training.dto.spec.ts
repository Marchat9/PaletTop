import { describe, expect, it } from 'vitest';
import { Training } from 'src/entities/training.entity';
import { TrainingMember } from 'src/entities/training-member.entity';
import { toAdminTrainingDto } from './admin-training.dto';

function member(name: string, code: string): TrainingMember {
    return { id: `id-${code}`, name, code } as TrainingMember;
}

describe('toAdminTrainingDto', () => {
    it('lists the members in alphabetical order, ignoring case and accents', () => {
        const training = {
            id: 't1',
            code: 'CLUB',
            name: 'Club',
            description: null,
            createdAt: new Date('2026-01-01T00:00:00Z'),
            members: [
                member('Xavier', '1111'),
                member('zoé', '2222'),
                member('Émile', '3333'),
                member('Alice', '4444'),
            ],
        } as unknown as Training;

        expect(toAdminTrainingDto(training).members.map((m) => m.name)).toEqual([
            'Alice',
            'Émile',
            'Xavier',
            'zoé',
        ]);
    });
});
