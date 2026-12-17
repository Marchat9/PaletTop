import { IsBoolean, IsOptional } from 'class-validator';
import { AdminQualifyingDto } from './admin-qualifying.dto';

export class CancelSessionDto extends AdminQualifyingDto {
    /** Required once a match of the round has begun: its score is deleted with the round. */
    @IsOptional()
    @IsBoolean()
    confirmLoseScores?: boolean;
}
