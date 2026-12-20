import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize,
    IsArray,
    IsBoolean,
    IsDate,
    IsEnum,
    IsInt,
    IsNotEmpty,
    IsOptional,
    IsString,
    Max,
    MaxDate,
    MaxLength,
    Min,
} from 'class-validator';
import { MAX_FUTURE_DATE_MESSAGE, oneYearFromNow } from 'src/utils/max-future-date.util';
import { TrainingTeamComposition } from 'src/enum/training.enum';

/**
 * Beyond this a "team" is no longer a team: the bound applies to the target size and to the
 * fallbacks.
 */
export const MAX_PLAYERS_PER_TEAM = 6;

/** Nothing to do with the game, only a bound so a typo cannot travel to the database. */
export const MAX_PLATE_COUNT = 100;
export const MAX_POINTS_PER_GAME = 100;

/** Longest optional session name, so it stays readable in lists. */
export const MAX_SESSION_NAME_LENGTH = 60;

export class CreateTrainingSessionDto {
    @IsString()
    @IsNotEmpty()
    password!: string;

    @Type(() => Date)
    @IsDate()
    @MaxDate(() => oneYearFromNow(), { message: MAX_FUTURE_DATE_MESSAGE })
    date!: Date;

    @IsOptional()
    @Transform(({ value }: { value: unknown }) =>
        typeof value === 'string' ? value.trim() : value,
    )
    @IsString()
    @MaxLength(MAX_SESSION_NAME_LENGTH)
    name?: string;

    @IsInt()
    @Min(1)
    @Max(MAX_PLAYERS_PER_TEAM)
    playersPerTeam!: number;

    /** Allowed fallback sizes; the target size is added by the service. */
    @IsArray()
    @ArrayMaxSize(MAX_PLAYERS_PER_TEAM)
    @IsInt({ each: true })
    @Min(1, { each: true })
    @Max(MAX_PLAYERS_PER_TEAM, { each: true })
    allowedTeamSizes!: number[];

    @IsBoolean()
    preferTargetTeamSize!: boolean;

    @IsInt()
    @Min(1)
    @Max(MAX_PLATE_COUNT)
    plateCount!: number;

    @IsEnum(TrainingTeamComposition)
    teamComposition!: TrainingTeamComposition;

    @IsBoolean()
    avoidSamePartnerConsecutive!: boolean;

    @IsBoolean()
    avoidSameOpponentConsecutive!: boolean;

    @IsInt()
    @Min(1)
    @Max(MAX_POINTS_PER_GAME)
    pointsPerGame!: number;
}
