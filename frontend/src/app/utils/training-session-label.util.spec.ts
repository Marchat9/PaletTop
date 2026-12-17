import { describe, expect, it } from 'vitest';
import { trainingSessionLabel } from './training-session-label.util';

describe('trainingSessionLabel', () => {
  it('uses the name when the session has one', () => {
    expect(
      trainingSessionLabel({ name: 'Tournoi interne', date: '2026-12-17T19:30:00.000Z' }),
    ).toBe('Tournoi interne');
  });

  it('falls back to the date alone, never the time', () => {
    const label = trainingSessionLabel({ name: null, date: '2026-12-17T19:30:00.000Z' });

    expect(label).toBe('jeudi 17 décembre');
    expect(label).not.toMatch(/19|20|h/);
  });
});
