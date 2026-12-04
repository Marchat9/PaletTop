import { describe, expect, it } from 'vitest';
import { TrainingParticipant } from 'src/entities/training-participant.entity';
import { TrainingMember } from 'src/entities/training-member.entity';
import { TrainingParticipantStatus } from 'src/enum/training.enum';
import { countDistinctParticipants } from './participant-count.utils';

function participant(
    id: string,
    memberId: string | null,
    status = TrainingParticipantStatus.PRESENT,
    name = id,
): TrainingParticipant {
    return {
        id,
        name,
        member: memberId ? ({ id: memberId } as TrainingMember) : null,
        status,
    } as TrainingParticipant;
}

describe('countDistinctParticipants', () => {
    it('counts nobody when there is no participant', () => {
        expect(countDistinctParticipants([])).toBe(0);
        expect(countDistinctParticipants(undefined)).toBe(0);
    });

    it('counts a member who left and checked in again once', () => {
        expect(
            countDistinctParticipants([
                participant('p1', 'm1', TrainingParticipantStatus.LEFT),
                participant('p2', 'm1'),
            ]),
        ).toBe(1);
    });

    it('counts a member who left the session', () => {
        expect(
            countDistinctParticipants([
                participant('p1', 'm1', TrainingParticipantStatus.LEFT),
                participant('p2', 'm2'),
            ]),
        ).toBe(2);
    });

    it('counts guests separately', () => {
        expect(
            countDistinctParticipants([
                participant('p1', null),
                participant('p2', null, TrainingParticipantStatus.LEFT),
                participant('p3', 'm1'),
            ]),
        ).toBe(3);
    });

    it('counts a guest who left and checked in again under the same name once', () => {
        expect(
            countDistinctParticipants([
                participant('p1', null, TrainingParticipantStatus.LEFT, 'Bob'),
                participant('p2', null, TrainingParticipantStatus.PRESENT, ' bob '),
            ]),
        ).toBe(1);
    });

    it('counts two guests with different names twice', () => {
        expect(
            countDistinctParticipants([
                participant('p1', null, TrainingParticipantStatus.PRESENT, 'Bob'),
                participant('p2', null, TrainingParticipantStatus.PRESENT, 'Bobby'),
            ]),
        ).toBe(2);
    });

    it('does not merge a guest with a member of the same name', () => {
        expect(
            countDistinctParticipants([
                participant('p1', 'm1', TrainingParticipantStatus.LEFT, 'Alice'),
                participant('p2', null, TrainingParticipantStatus.PRESENT, 'Alice'),
            ]),
        ).toBe(2);
    });
});
