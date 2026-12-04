import { daysSince, elapsedLabel, minutesSince, relativeTimeLabel } from './relative-time.util';

const NOW = new Date('2026-11-30T12:00:00.000Z');

describe('relative-time.util', () => {
  it('counts whole minutes, never negative', () => {
    expect(minutesSince('2026-11-30T11:45:30.000Z', NOW)).toBe(14);
    expect(minutesSince('2026-11-30T12:05:00.000Z', NOW)).toBe(0);
  });

  it('reads the largest whole unit', () => {
    expect(elapsedLabel('2026-11-30T11:59:40.000Z', NOW)).toBe("moins d'une minute");
    expect(elapsedLabel('2026-11-30T11:12:00.000Z', NOW)).toBe('48 min');
    expect(elapsedLabel('2026-11-30T09:00:00.000Z', NOW)).toBe('3 h');
    expect(elapsedLabel('2026-11-26T08:00:00.000Z', NOW)).toBe('4 j');
  });

  it('counts whole calendar days, 0 on the same day and for a future date', () => {
    expect(daysSince('2026-11-30T12:00:00.000Z', NOW)).toBe(0);
    expect(daysSince('2026-11-18T12:00:00.000Z', NOW)).toBe(12);
    expect(daysSince('2026-12-02T12:00:00.000Z', NOW)).toBe(0);
  });

  it('reads « à l’instant » under a minute, else « il y a … »', () => {
    expect(relativeTimeLabel('2026-11-30T11:59:40.000Z', NOW)).toBe("à l'instant");
    expect(relativeTimeLabel('2026-11-30T11:58:00.000Z', NOW)).toBe('il y a 2 min');
  });
});
