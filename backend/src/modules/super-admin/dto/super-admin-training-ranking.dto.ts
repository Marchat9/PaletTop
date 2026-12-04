import { IsOptional, IsUUID } from 'class-validator';
import { SuperAdminActionDto } from './super-admin-action.dto';

/** Without a session: the club leaderboard; with one: the leaderboard of that session. */
export class SuperAdminTrainingRankingDto extends SuperAdminActionDto {
    @IsOptional()
    @IsUUID()
    sessionId?: string;
}
