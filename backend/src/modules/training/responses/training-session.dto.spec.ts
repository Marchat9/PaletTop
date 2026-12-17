import { describe, expect, it } from 'vitest';
import { TrainingSession } from 'src/entities/training-session.entity';
import { TrainingParticipant } from 'src/entities/training-participant.entity';
import { TrainingMember } from 'src/entities/training-member.entity';
import { TrainingParticipantStatus, TrainingSessionStatus } from 'src/enum/training.enum';
import {
    toTrainingSessionAdminDto,
    toTrainingSessionPublicDto,
    toTrainingSessionSummaryDto,
} from './training-session.dto';

function participant(
    id: string,
    memberId: string | null,
    status = TrainingParticipantStatus.PRESENT,
): TrainingParticipant {
    return {
        id,
        name: id,
        member: memberId ? ({ id: memberId } as TrainingMember) : null,
        status,
    } as TrainingParticipant;
}

function session(participants: TrainingParticipant[]): TrainingSession {
    return {
        code: 'S1',
        date: new Date('2026-11-30T18:00:00.000Z'),
        status: TrainingSessionStatus.OPEN,
        participants,
    } as TrainingSession;
}

describe('toTrainingSessionSummaryDto', () => {
    it('counts a member who left and checked in again once', () => {
        const dto = toTrainingSessionSummaryDto(
            session([
                participant('p1', 'm1', TrainingParticipantStatus.LEFT),
                participant('p2', 'm1'),
                participant('p3', 'm2', TrainingParticipantStatus.LEFT),
            ]),
        );

        expect(dto.participantsCount).toBe(2);
    });

    it('counts guests separately', () => {
        const dto = toTrainingSessionSummaryDto(
            session([participant('p1', null), participant('p2', null), participant('p3', 'm1')]),
        );

        expect(dto.participantsCount).toBe(3);
    });

    it('counts a guest who left and checked in again under the same name once', () => {
        const left = participant('p1', null, TrainingParticipantStatus.LEFT);
        const back = participant('p2', null);
        left.name = 'Bob';
        back.name = 'BOB';

        expect(toTrainingSessionSummaryDto(session([left, back])).participantsCount).toBe(1);
    });
});

describe('session name', () => {
    function named(name: string | null): TrainingSession {
        return {
            ...session([]),
            id: 's1',
            name,
            createdAt: new Date('2026-11-30T10:00:00.000Z'),
            training: { code: 'CLUB' },
        } as unknown as TrainingSession;
    }

    it.each([['Tournoi du jeudi'], [null]])('is exposed as %s by every session DTO', (name) => {
        expect(toTrainingSessionPublicDto(named(name)).name).toBe(name);
        expect(toTrainingSessionAdminDto(named(name)).name).toBe(name);
        expect(toTrainingSessionSummaryDto(named(name)).name).toBe(name);
    });
});
