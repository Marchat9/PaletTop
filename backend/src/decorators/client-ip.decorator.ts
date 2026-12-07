import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import { getClientIp } from 'src/utils/client-ip.util';

/** The real IP of the caller (behind the edge network too), see `getClientIp`. */
export const ClientIp = createParamDecorator(
    (_data: unknown, context: ExecutionContext): string => {
        const request = context.switchToHttp().getRequest<Request>();
        return getClientIp(request);
    },
);
