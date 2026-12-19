import { Injectable } from '@angular/core';
import { NativeDateAdapter } from '@angular/material/core';

/** `jj/mm/aaaa`, the day and month on one or two digits, `/`, `.` or `-` between them. */
const FRENCH_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;

/**
 * Native dates read the French way: a typed `01/10/2026` is 1 October, not 10 January as
 * `Date.parse` reads it. Anything else typed is an invalid date, so the field shows an error.
 */
@Injectable()
export class FrenchDateAdapter extends NativeDateAdapter {
  /**
   * The calendar labels its first week with the short name of the month: it gets the whole name,
   * « DÉCEMBRE » rather than « DÉC. » (the months of the year view come out whole too).
   */
  override getMonthNames(style: 'long' | 'short' | 'narrow'): string[] {
    return super.getMonthNames(style === 'short' ? 'long' : style);
  }

  override parse(value: unknown, parseFormat?: unknown): Date | null {
    if (typeof value !== 'string') {
      return super.parse(value, parseFormat);
    }
    const text = value.trim();
    if (!text) {
      return null;
    }
    const match = FRENCH_DATE.exec(text);
    if (!match) {
      return this.invalid();
    }
    const [day, month, year] = match.slice(1).map(Number);
    const date = new Date(year, month - 1, day);
    // `new Date` rolls an impossible day over (31/02 → 3 March): refuse it instead.
    return date.getMonth() === month - 1 && date.getDate() === day ? date : this.invalid();
  }
}
