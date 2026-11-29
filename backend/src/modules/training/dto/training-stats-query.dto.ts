import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class TrainingStatsQueryDto {
    @IsString()
    @IsNotEmpty()
    password!: string;

    /** Season id (its start date) or `all`; the newest season when absent. */
    @IsOptional()
    @IsString()
    seasonId?: string;
}
