import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { TeamDisplay } from 'src/enum/tounament.enum';

/** Display settings, changeable at any time unlike the rest of the configuration. */
export class UpdateDisplayDto {
    @IsString()
    @IsNotEmpty()
    password!: string;

    @IsEnum(TeamDisplay)
    teamDisplay!: TeamDisplay;
}
