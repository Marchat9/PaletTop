import { IsBoolean, IsNotEmpty, IsString } from 'class-validator';

/** Display settings, changeable at any time unlike the rest of the configuration. */
export class UpdateDisplayDto {
    @IsString()
    @IsNotEmpty()
    password!: string;

    @IsBoolean()
    showPlayers!: boolean;
}
