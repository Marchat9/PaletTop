import { describe, expect, it } from 'vitest';
import { FrenchDatepickerIntl } from './french-datepicker-intl';

describe('FrenchDatepickerIntl', () => {
  it('names the month buttons of the calendar in French', () => {
    const intl = new FrenchDatepickerIntl();

    expect(intl.prevMonthLabel).toBe('Mois précédent');
    expect(intl.nextMonthLabel).toBe('Mois suivant');
  });
});
