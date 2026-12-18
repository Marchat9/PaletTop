import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { setRequestRole } from 'src/modules/logging/request-context';
import { Training } from 'src/entities/training.entity';
import { TrainingMember } from 'src/entities/training-member.entity';
import { TrainingMemberRepository } from '../repositories/training-member.repository';
import { TrainingRepository } from '../repositories/training.repository';

/** Same answer whatever is wrong, so that club or member codes cannot be told apart by trying. */
export const INVALID_CODES_MESSAGE = 'Code club ou code joueur incorrect.';

/** Longest part of a user-supplied code written to the logs. */
const LOGGED_CODE_MAX_LENGTH = 50;

/** A user-supplied code made safe to log: no control character (no forged line), bounded length. */
function loggableCode(code: string): string {
    // eslint-disable-next-line no-control-regex
    return code.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, LOGGED_CODE_MAX_LENGTH);
}

/** A club member and the club behind a pair of codes. */
export interface ClubMember {
    training: Training;
    member: TrainingMember;
}

/** Depends on repositories only, so that any service can use it without a cycle. */
@Injectable()
export class TrainingClubMemberResolver {
    private readonly logger = new Logger(TrainingClubMemberResolver.name);

    constructor(
        private readonly trainingRepo: TrainingRepository,
        private readonly memberRepo: TrainingMemberRepository,
    ) {}

    /** Club then member, with one message for every failure (the player code is never logged). */
    async resolveClubMember(clubCode: string, memberCode: string): Promise<ClubMember> {
        const code = clubCode.trim().toUpperCase();
        const training = await this.trainingRepo.findByCode(code);
        const member = training
            ? await this.memberRepo.findByTrainingAndCode(training.id, memberCode.trim())
            : null;
        if (!training || !member) {
            this.logger.warn({
                event: 'auth.failed',
                scope: 'training-member',
                code: loggableCode(code),
            });
            throw new NotFoundException(INVALID_CODES_MESSAGE);
        }
        setRequestRole('joueur', training.code);
        return { training, member };
    }
}
