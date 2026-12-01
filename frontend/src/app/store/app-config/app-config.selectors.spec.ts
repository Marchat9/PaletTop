import { describe, expect, it } from 'vitest';
import {
  SEEN_TRAINING_BADGES_STORAGE_KEY,
  selectSeenTrainingBadges,
  selectSpectatorShowPodium,
  SPECTATOR_PODIUM_STORAGE_KEY,
} from './app-config.selectors';

describe('selectSpectatorShowPodium', () => {
  it('hides the podium until the spectator turns it on', () => {
    expect(selectSpectatorShowPodium.projector({})).toBe(false);
  });

  it('follows the stored choice', () => {
    expect(selectSpectatorShowPodium.projector({ [SPECTATOR_PODIUM_STORAGE_KEY]: true })).toBe(
      true,
    );
    expect(selectSpectatorShowPodium.projector({ [SPECTATOR_PODIUM_STORAGE_KEY]: false })).toBe(
      false,
    );
  });
});

describe('selectSeenTrainingBadges', () => {
  it('is empty until a member was seen', () => {
    expect(selectSeenTrainingBadges.projector({})).toEqual([]);
  });

  it('keeps the well-formed entries only', () => {
    const entry = { memberId: 'M1', tiers: ['streak:0'] };

    expect(
      selectSeenTrainingBadges.projector({
        [SEEN_TRAINING_BADGES_STORAGE_KEY]: [entry, { memberId: 3 }, null, { memberId: 'M2' }],
      }),
    ).toEqual([entry]);
  });
});
