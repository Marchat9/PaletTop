import { Transform } from 'class-transformer';
import { IsISO8601, IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { IsNotMoreThanOneYearAhead } from 'src/utils/max-future-date.util';
import { MAX_NAME_LENGTH, maxLengthMessage } from 'src/utils/text-limits.util';
import { trimmed } from 'src/utils/trim.transform';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = 'La date doit être au format AAAA-MM-JJ.';

export class CreateTrainingSeasonDto {
    @IsString()
    @IsNotEmpty()
    password!: string;

    @Transform(trimmed)
    @IsString()
    @IsNotEmpty({ message: 'Le nom de la saison est obligatoire.' })
    @MaxLength(MAX_NAME_LENGTH, { message: maxLengthMessage('Nom', MAX_NAME_LENGTH) })
    name!: string;

    /** First day of the season (`YYYY-MM-DD`). */
    @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
    @Matches(DATE_ONLY, { message: DATE_MESSAGE })
    @IsNotMoreThanOneYearAhead()
    startsOn!: string;

    /** Last day of the season (`YYYY-MM-DD`, inclusive). */
    @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
    @Matches(DATE_ONLY, { message: DATE_MESSAGE })
    @IsNotMoreThanOneYearAhead()
    endsOn!: string;
}
