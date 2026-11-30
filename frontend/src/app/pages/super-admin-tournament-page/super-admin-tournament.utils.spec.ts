import { describe, expect, it } from 'vitest';
import { matchDurationMinutes } from './super-admin-tournament.utils';

describe('matchDurationMinutes', () => {
  it('duration is null when the match is not finished', () => {
    expect(matchDurationMinutes('2026-11-30T14:00:00.000Z', null)).toBeNull();
    expect(matchDurationMinutes(null, null)).toBeNull();
    expect(matchDurationMinutes(null, '2026-11-30T14:20:00.000Z')).toBeNull();
  });

  it('duration rounds to minutes', () => {
    expect(matchDurationMinutes('2026-11-30T14:00:00.000Z', '2026-11-30T14:23:29.000Z')).toBe(23);
    expect(matchDurationMinutes('2026-11-30T14:00:00.000Z', '2026-11-30T14:23:31.000Z')).toBe(24);
  });

  // Clocks out of sync can store an end before the start: no negative duration is shown.
  it('duration is null when the match ends before it starts', () => {
    expect(matchDurationMinutes('2026-11-30T14:20:00.000Z', '2026-11-30T14:00:00.000Z')).toBeNull();
  });
});
