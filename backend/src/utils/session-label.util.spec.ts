import { describe, expect, it } from 'vitest';
import { sessionDayLabel, sessionLabel, uniqueSessionLabel } from './session-label.util';

describe('uniqueSessionLabel', () => {
    it('keeps a label nobody wears yet', () => {
        expect(uniqueSessionLabel('Tournoi', ['Autre'], 60)).toBe('Tournoi');
    });

    it('numbers the second, third and fourth session of the same label', () => {
        expect(uniqueSessionLabel('Tournoi', ['Tournoi'], 60)).toBe('Tournoi (2)');
        expect(uniqueSessionLabel('Tournoi', ['Tournoi', 'Tournoi (2)'], 60)).toBe('Tournoi (3)');
        expect(uniqueSessionLabel('Tournoi', ['Tournoi', 'Tournoi (2)', 'Tournoi (3)'], 60)).toBe(
            'Tournoi (4)',
        );
    });

    it('shortens the label so that the suffix still fits', () => {
        const label = 'a'.repeat(60);

        const result = uniqueSessionLabel(label, [label], 60);

        expect(result).toBe(`${'a'.repeat(56)} (2)`);
        expect(result).toHaveLength(60);
    });
});

describe('sessionLabel', () => {
    it('falls back to the Paris day of the session', () => {
        const date = new Date('2026-12-12T22:30:00Z');

        expect(sessionDayLabel(date)).toMatch(/12\/12/);
        expect(sessionLabel({ name: null, date })).toBe(sessionDayLabel(date));
        expect(sessionLabel({ name: 'Finale', date })).toBe('Finale');
    });
});
