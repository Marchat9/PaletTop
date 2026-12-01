import { describe, expect, it } from 'vitest';
import { TrainingBadgeDto } from 'src/app/store/training/training.models';
import { SeenTrainingBadgesEntry } from './app-config.model';
import { checkSeenTrainingBadges } from './seen-training-badges';

const BADGES: TrainingBadgeDto[] = [
  { key: 'streak', tier: 0, value: 3, next: 5 },
  { key: 'social', tier: 1, value: 10, next: 15 },
  { key: 'unbeaten', tier: -1, value: 0, next: 1 },
];

describe('checkSeenTrainingBadges', () => {
  it('only seeds the cache on the first visit of a member', () => {
    const result = checkSeenTrainingBadges([], 'M1', BADGES);

    expect(result.newBadges).toEqual([]);
    expect(result.entries).toEqual([{ memberId: 'M1', tiers: ['streak:0', 'social:1'] }]);
  });

  it('returns the tiers not seen yet and adds them to the member entry', () => {
    const seen: SeenTrainingBadgesEntry[] = [
      { memberId: 'M2', tiers: ['king:0'] },
      { memberId: 'M1', tiers: ['streak:0', 'social:0'] },
    ];

    const result = checkSeenTrainingBadges(seen, 'M1', BADGES);

    expect(result.newBadges).toEqual([BADGES[1]]);
    expect(result.entries).toEqual([
      { memberId: 'M2', tiers: ['king:0'] },
      { memberId: 'M1', tiers: ['streak:0', 'social:0', 'social:1'] },
    ]);
  });

  it('leaves the cache unchanged when every tier was already seen', () => {
    const seen: SeenTrainingBadgesEntry[] = [{ memberId: 'M1', tiers: ['streak:0', 'social:1'] }];

    const result = checkSeenTrainingBadges(seen, 'M1', BADGES);

    expect(result.newBadges).toEqual([]);
    expect(result.entries).toBeNull();
  });
});
