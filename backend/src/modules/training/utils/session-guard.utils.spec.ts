import { BadRequestException, Logger } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { TrainingSession } from 'src/entities/training-session.entity';
import { TrainingSessionStatus } from 'src/enum/training.enum';
import { assertSessionOpen } from './session-guard.utils';

function sessionWith(status: TrainingSessionStatus): TrainingSession {
    return { code: '1234', status } as TrainingSession;
}

describe('assertSessionOpen', () => {
    const logger = new Logger('session-guard.spec');

    it('assertSessionOpen passes for an open session', () => {
        expect(() =>
            assertSessionOpen(sessionWith(TrainingSessionStatus.OPEN), logger, 'Check-in'),
        ).not.toThrow();
    });

    it('assertSessionOpen throws for a closed session with the closed message', () => {
        expect(() =>
            assertSessionOpen(sessionWith(TrainingSessionStatus.CLOSED), logger, 'Check-in'),
        ).toThrow(new BadRequestException('Cette séance est clôturée.'));
    });

    it('assertSessionOpen throws for a cancelled session with the cancelled message', () => {
        expect(() =>
            assertSessionOpen(sessionWith(TrainingSessionStatus.CANCELLED), logger, 'Check-in'),
        ).toThrow(new BadRequestException('Cette séance a été annulée.'));
    });
});
