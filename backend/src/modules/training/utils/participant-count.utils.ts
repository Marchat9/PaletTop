import { TrainingParticipant } from 'src/entities/training-participant.entity';
import { nameKey } from './same-name.utils';

/**
 * People who took part in a session, whatever their check-in rows. A member counts once by member
 * id, even after leaving and checking in again. A guest counts once by name, compared like the
 * check-in does (sameName): within a session the name is the guest's identity, so a guest who left
 * and checked in again counts once. Participants who left count too: they did play.
 * Same rule as the SQL count of the super-admin session stats.
 */
export function countDistinctParticipants(participants: TrainingParticipant[] | undefined): number {
    const people = new Set(
        (participants ?? []).map((p) =>
            p.member ? `member:${p.member.id}` : `guest:${nameKey(p.name)}`,
        ),
    );
    return people.size;
}
