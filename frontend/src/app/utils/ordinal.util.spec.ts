import { describe, expect, it } from 'vitest';
import { ordinal } from './ordinal.util';

describe('ordinal', () => {
  it('writes the first as 1er', () => {
    expect(ordinal(1)).toBe('1er');
  });

  it('writes the others with an e', () => {
    expect(ordinal(2)).toBe('2e');
    expect(ordinal(30)).toBe('30e');
  });
});
