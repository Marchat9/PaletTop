import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { getClientIp } from 'src/utils/client-ip.util';
import { SuperAdminService } from './super-admin.service';
import { setRequestRole } from 'src/modules/logging/request-context';

@Injectable()
export class SuperAdminAuthGuard implements CanActivate {
    constructor(private readonly superAdminService: SuperAdminService) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<Request>();
        const password = (request.body as Record<string, unknown> | undefined)?.password;

        if (typeof password !== 'string' || !password) {
            throw new UnauthorizedException('Mot de passe invalide');
        }

        const ip = getClientIp(request);
        await this.superAdminService.login(password, ip);
        setRequestRole('super-admin');
        return true;
    }
}
