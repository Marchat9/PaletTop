import { IsEnum } from 'class-validator';
import { PendingMatchesStrategy } from 'src/enum/training.enum';
import { SuperAdminActionDto } from './super-admin-action.dto';

export class SuperAdminSessionForceCloseDto extends SuperAdminActionDto {
    @IsEnum(PendingMatchesStrategy)
    pendingMatches!: PendingMatchesStrategy;
}
