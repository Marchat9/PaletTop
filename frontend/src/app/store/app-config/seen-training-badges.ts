import { TrainingBadgeDto } from 'src/app/store/training/training.models';
import { SeenTrainingBadgesEntry } from './app-config.model';

/** What the badges of a member change in the cache of the tiers already announced. */
export interface SeenTrainingBadgesCheck {
  /** Badges whose current tier was not announced yet: one toast each. */
  newBadges: TrainingBadgeDto[];
  /** The cache to store, null when it does not change. */
  entries: SeenTrainingBadgesEntry[] | null;
}

function tierKey(badge: TrainingBadgeDto): string {
  return `${badge.key}:${badge.tier}`;
}

/**
 * Compares the earned badges of a member with the tiers already announced on this device. The
 * first time the member is seen, the cache is only seeded: badges earned before are not news.
 */
export function checkSeenTrainingBadges(
  seen: SeenTrainingBadgesEntry[],
  memberId: string,
  badges: TrainingBadgeDto[],
): SeenTrainingBadgesCheck {
  const earned = badges.filter((badge) => badge.tier >= 0);
  const entry = seen.find((candidate) => candidate.memberId === memberId);

  if (!entry) {
    return {
      newBadges: [],
      entries: [...seen, { memberId, tiers: earned.map(tierKey) }],
    };
  }

  const newBadges = earned.filter((badge) => !entry.tiers.includes(tierKey(badge)));
  if (newBadges.length === 0) {
    return { newBadges, entries: null };
  }
  const updated: SeenTrainingBadgesEntry = {
    memberId,
    tiers: [...entry.tiers, ...newBadges.map(tierKey)],
  };
  return {
    newBadges,
    entries: seen.map((candidate) => (candidate === entry ? updated : candidate)),
  };
}
