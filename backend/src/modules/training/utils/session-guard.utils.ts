import { BadRequestException, Logger } from '@nestjs/common';
import { TrainingSession } from 'src/entities/training-session.entity';
import { TrainingSessionStatus } from 'src/enum/training.enum';

export const SESSION_CANCELLED_MESSAGE = 'Cette séance a été annulée.';

/**
 * Blocks the "session still alive" actions (check-in, teams, round generation, score entry, admin
 * score correction) once the session is CLOSED: its results, club leaderboard included, are final.
 * A CANCELLED session is refused too: it no longer counts, nothing can be played in it.
 */
export function assertSessionOpen(session: TrainingSession, logger: Logger, action: string): void {
    if (session.status === TrainingSessionStatus.CLOSED) {
        logger.warn(`${action} refused: training session ${session.code} is closed`);
        throw new BadRequestException('Cette séance est clôturée.');
    }
    if (session.status === TrainingSessionStatus.CANCELLED) {
        logger.warn(`${action} refused: training session ${session.code} is cancelled`);
        throw new BadRequestException(SESSION_CANCELLED_MESSAGE);
    }
}
