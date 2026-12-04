import { IsNotEmpty, IsString } from 'class-validator';
import { SuperAdminActionDto } from './super-admin-action.dto';

export class SuperAdminSessionCancelDto extends SuperAdminActionDto {
    /** The session code typed again by the super-admin; compared trimmed and upper-cased. */
    @IsString()
    @IsNotEmpty()
    confirmationCode!: string;
}
