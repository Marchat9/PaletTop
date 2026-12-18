import { SessionResponseDto } from './session.response';

/** Broadcast when the admin cancels the latest round: clients drop it and show the one before. */
export interface SessionCancelledDto {
    /** Number of the round that was deleted. */
    sessionNumber: number;
    /** The round reopened in its place. */
    previousSession: SessionResponseDto;
}
