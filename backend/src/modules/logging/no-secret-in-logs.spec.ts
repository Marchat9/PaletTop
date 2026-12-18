import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', '..');
// A log message must never carry what gives access: a team or participant code, a password, a token.
const SECRET_IN_TEMPLATE =
    /\$\{[^}]*(teamCode|participantCode|opponent\w*Code|memberCode|team\.code|participant\.code|password|token)[^}]*\}/i;
const LOG_CALL = /logger\.(?:log|warn|error|debug|verbose)\(\s*(`[^`]*`)/g;

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
            return sourceFiles(path);
        }
        return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
    });
}

describe('log messages', () => {
    it('never interpolate an access code, a password or a token', () => {
        const offenders: string[] = [];
        for (const file of sourceFiles(SRC)) {
            const content = readFileSync(file, 'utf-8');
            for (const [, template] of content.matchAll(LOG_CALL)) {
                if (SECRET_IN_TEMPLATE.test(template)) {
                    offenders.push(`${file.slice(SRC.length + 1)}: ${template}`);
                }
            }
        }
        expect(offenders).toEqual([]);
    });
});
