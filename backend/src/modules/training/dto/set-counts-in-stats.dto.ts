import { IsBoolean, IsNotEmpty, IsString } from 'class-validator';

export class SetCountsInStatsDto {
    @IsString()
    @IsNotEmpty()
    password!: string;

    /** False leaves the session out of every season's statistics. */
    @IsBoolean()
    countsInStats!: boolean;
}
