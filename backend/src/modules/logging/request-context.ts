import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestRole = 'super-admin' | 'admin' | 'joueur' | 'spectateur' | 'anonyme';

export interface RequestContext {
    requestId: string;
    ip: string;
    role: RequestRole;
    code: string | null;
    /** Team number inside the tournament `code`: only meaningful next to it, never the team code. */
    team: number | null;
}

export interface RequestContextInit {
    requestId: string;
    ip: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** Runs `fn` with a fresh context: every log written during the request can read it. */
export function runWithRequestContext<T>(initial: RequestContextInit, fn: () => T): T {
    return storage.run({ ...initial, role: 'anonyme', code: null, team: null }, fn);
}

export function getRequestContext(): RequestContext | undefined {
    return storage.getStore();
}

/** Called by the authentication checks once they succeeded. No-op outside a request. */
export function setRequestRole(role: RequestRole, code?: string, team?: number): void {
    const context = storage.getStore();
    if (!context) {
        return;
    }
    context.role = role;
    context.code = code ?? context.code;
    // A team number says nothing without its tournament.
    context.team = context.code !== null && team !== undefined ? team : context.team;
}
