import { describe, expect, it } from 'vitest';
import { normalizeSearch } from './normalize-search.util';

describe('normalizeSearch', () => {
  it('drops accents and case, so that « eloise » finds « Éloïse »', () => {
    expect(normalizeSearch('Éloïse')).toBe('eloise');
    expect(normalizeSearch('ÇA GÈRE')).toBe('ca gere');
  });

  it('trims surrounding spaces', () => {
    expect(normalizeSearch('  Anne ')).toBe('anne');
  });
});
