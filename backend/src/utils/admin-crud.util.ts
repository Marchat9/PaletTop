import { NotFoundException } from '@nestjs/common';
import { In, ObjectLiteral, Repository } from 'typeorm';

export async function deleteManyByIds<T extends ObjectLiteral>(
    repo: Repository<T>,
    ids: string[],
): Promise<void> {
    if (!ids.length) return;
    await repo.delete(ids);
}

/** Names of the rows with these ids, for what is told about them once they are deleted. */
export async function findNamesByIds<T extends ObjectLiteral & { name: string }>(
    repo: Repository<T>,
    ids: string[],
): Promise<string[]> {
    if (!ids.length) return [];
    const rows = await repo.find({
        where: { id: In(ids) } as never,
        select: { name: true } as never,
    });
    return rows.map((row) => row.name);
}

export async function updateAdminPasswordById<T extends ObjectLiteral>(
    repo: Repository<T>,
    id: string,
    // Already hashed by AdminPasswordService: never pass a clear password here.
    newPasswordHash: string,
    notFoundMessage: string,
): Promise<void> {
    const result = await repo.update(id, { adminPassword: newPasswordHash } as never);
    if (!result.affected) {
        throw new NotFoundException(notFoundMessage);
    }
}
