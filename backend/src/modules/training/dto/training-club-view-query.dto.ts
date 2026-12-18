import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';

/** Query of the club view: which page of past sessions, and a session to always include. */
export class TrainingClubViewQueryDto {
    /** Number of past sessions already received; 0 (the first page) when absent. */
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    pastOffset?: number;

    /** Code of a session the answer must contain (as `focusSession`), whatever the page. */
    @IsOptional()
    @IsString()
    sessionCode?: string;
}
