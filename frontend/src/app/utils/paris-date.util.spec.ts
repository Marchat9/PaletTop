import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayToLocalDate,
  frenchDay,
  localDateToDay,
  oneYearBefore,
  parisDay,
  schoolYear,
} from './paris-date.util';

describe('paris-date.util', () => {
  it('reads the day in Paris, past midnight UTC+1', () => {
    expect(parisDay('2026-11-28T23:30:00.000Z')).toBe('2026-11-29');
    expect(parisDay(new Date('2026-07-10T21:59:00.000Z'))).toBe('2026-07-10');
  });

  it('moves a day across months and years', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('goes back one year on the same day, 29 February falling back to the 28th', () => {
    expect(oneYearBefore('2026-11-30')).toBe('2025-11-30');
    expect(oneYearBefore('2028-02-29')).toBe('2027-02-28');
  });

  it('formats a day the French way', () => {
    expect(frenchDay('2026-11-05')).toBe('05/11/2026');
  });

  it('round-trips a day through a local date', () => {
    expect(localDateToDay(dayToLocalDate('2026-02-09'))).toBe('2026-02-09');
  });

  it('starts the season on 1 September', () => {
    expect(schoolYear('2026-08-31')).toBe(2025);
    expect(schoolYear('2026-09-01')).toBe(2026);
  });
});
