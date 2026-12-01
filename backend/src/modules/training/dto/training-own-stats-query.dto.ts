import { IsOptional, IsString } from 'class-validator';

/**
 * Query of a player's own statistics: only the season. The member always comes from the
 * participant code, never from the request.
 */
export class TrainingOwnStatsQueryDto {
    /** Season id (its start date) or `all`; the season of the participant session when absent. */
    @IsOptional()
    @IsString()
    seasonId?: string;
}
