import { describe, expect, it } from 'vitest';
import { isSessionFinished } from './training.models';

describe('isSessionFinished', () => {
  it('isSessionFinished is true for CLOSED and CANCELLED, false for OPEN', () => {
    expect(isSessionFinished('CLOSED')).toBe(true);
    expect(isSessionFinished('CANCELLED')).toBe(true);
    expect(isSessionFinished('OPEN')).toBe(false);
  });
});
