import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import { resolveClientIp } from 'src/utils/client-ip.util';

/** The real IP of the caller (behind the edge network too), see `resolveClientIp`. */
export const ClientIp = createParamDecorator(
    (_data: unknown, context: ExecutionContext): string => {
        const request = context.switchToHttp().getRequest<Request>();
        return resolveClientIp(request.headers['cf-connecting-ip'], request.ip);
    },
);
