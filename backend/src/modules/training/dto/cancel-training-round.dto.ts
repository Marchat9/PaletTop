import { IsBoolean, IsOptional } from 'class-validator';
import { TrainingPasswordDto } from './training-password.dto';

export class CancelTrainingRoundDto extends TrainingPasswordDto {
    /**
     * The admin has been told that the scores already entered in the round will be lost. Without
     * it, a round with a match begun is not cancelled.
     */
    @IsOptional()
    @IsBoolean()
    confirmLoseScores?: boolean;
}
