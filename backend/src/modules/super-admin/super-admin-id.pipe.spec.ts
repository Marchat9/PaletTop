import { ArgumentMetadata, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { idParam, TOURNAMENT_NOT_FOUND } from './super-admin-id.pipe';

const METADATA: ArgumentMetadata = { type: 'param', data: 'id' };

describe('idParam', () => {
    it('answers the not found message for an id that is not a UUID', async () => {
        const pipe = idParam(TOURNAMENT_NOT_FOUND);

        await expect(pipe.transform('abc', METADATA)).rejects.toEqual(
            new NotFoundException(TOURNAMENT_NOT_FOUND),
        );
    });

    it('lets a UUID through', async () => {
        const id = '3f1c2a4e-8b7d-4c6e-9a1b-2d3e4f5a6b7c';

        await expect(idParam(TOURNAMENT_NOT_FOUND).transform(id, METADATA)).resolves.toBe(id);
    });
});
