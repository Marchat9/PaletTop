import { AdminTrainingSearchItem } from 'src/modules/training/repositories/training.repository';

export interface SuperAdminTrainingSummaryDto {
    id: string;
    code: string;
    name: string;
    description?: string;
    /** Sessions not cancelled. */
    sessionsCount: number;
    openSessionsCount: number;
    /** Roster members. */
    membersCount: number;
    /** Validated matches (byes excluded) of the sessions not cancelled. */
    validatedMatchesCount: number;
    /** Date of the latest session not cancelled; null when there is none. */
    lastSessionDate: string | null;
    createdAt: string;
}

export function toSuperAdminTrainingSummaryDto(
    training: AdminTrainingSearchItem,
): SuperAdminTrainingSummaryDto {
    return {
        id: training.id,
        code: training.code,
        name: training.name,
        description: training.description,
        sessionsCount: training.sessionsCount,
        openSessionsCount: training.openSessionsCount,
        membersCount: training.membersCount,
        validatedMatchesCount: training.validatedMatchesCount,
        lastSessionDate: training.lastSessionDate?.toISOString() ?? null,
        createdAt: training.createdAt.toISOString(),
    };
}
