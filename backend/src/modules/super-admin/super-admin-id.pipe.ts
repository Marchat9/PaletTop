import { NotFoundException, ParseUUIDPipe } from '@nestjs/common';

export const TOURNAMENT_NOT_FOUND = 'Tournoi introuvable.';
export const TRAINING_NOT_FOUND = 'Entraînement introuvable.';
export const SESSION_NOT_FOUND = 'Séance introuvable.';

/**
 * Validates an id route parameter. An id that is not a UUID cannot name anything: it answers the
 * same "not found" message as an unknown id, rather than the pipe's technical English message.
 */
export function idParam(notFoundMessage: string): ParseUUIDPipe {
    return new ParseUUIDPipe({ exceptionFactory: () => new NotFoundException(notFoundMessage) });
}
