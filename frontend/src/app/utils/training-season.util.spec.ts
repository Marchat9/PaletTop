import { describe, expect, it } from 'vitest';
import { TrainingSeasonDto } from 'src/app/store/training/training.models';
import {
  AUTOMATIC_SEASONS_HINT,
  defaultManualSeasonName,
  resumedAutomaticSeasonName,
  seasonHint,
} from './training-season.util';

const automatic = (from: string, to: string | null, name: string): TrainingSeasonDto => ({
  id: from,
  name,
  from,
  to,
  manual: false,
});
const manual = (from: string, to: string | null, name: string): TrainingSeasonDto => ({
  id: from,
  name,
  from,
  to,
  manual: true,
});

describe('training-season.util', () => {
  describe('seasonHint', () => {
    it('explains automatic seasons', () => {
      expect(seasonHint(true, automatic('2026-09-01', null, 'Saison 2026-2027'))).toBe(
        AUTOMATIC_SEASONS_HINT,
      );
    });

    it('gives the start and the last day of a manual season', () => {
      expect(seasonHint(false, manual('2026-11-15', '2027-01-01', "Saison d'hiver"))).toBe(
        "Saison manuelle « Saison d'hiver » depuis le 15/11/2026, jusqu'au 31/12/2026.",
      );
    });

    it('says when a manual season has no end', () => {
      expect(seasonHint(false, manual('2026-11-15', null, "Saison d'hiver"))).toBe(
        "Saison manuelle « Saison d'hiver » depuis le 15/11/2026, sans date de fin.",
      );
    });
  });

  describe('resumedAutomaticSeasonName', () => {
    it('numbers the new piece after the automatic one of the same school year', () => {
      const seasons = [
        manual('2026-11-15', null, "Saison d'hiver"),
        automatic('2026-09-01', '2026-11-15', 'Saison 2026-2027'),
      ];
      expect(resumedAutomaticSeasonName(seasons, '2026-11-29')).toBe('Saison 2026-2027 (2)');
    });

    it('goes on with the automatic season when the manual one only started today', () => {
      const seasons = [
        manual('2026-11-29', null, "Saison d'hiver"),
        automatic('2026-09-01', '2026-11-29', 'Saison 2026-2027'),
      ];
      expect(resumedAutomaticSeasonName(seasons, '2026-11-29')).toBe('Saison 2026-2027');
    });

    it('names a fresh school year without a number', () => {
      const seasons = [manual('2026-06-01', null, 'Été')];
      expect(resumedAutomaticSeasonName(seasons, '2026-11-29')).toBe('Saison 2026-2027');
    });

    it('numbers the new piece after a manual season named after the school year', () => {
      const seasons = [
        manual('2026-11-01', null, 'Saison 2026-2027 (2)'),
        automatic('2026-09-01', '2026-11-01', 'Saison 2026-2027'),
      ];
      expect(resumedAutomaticSeasonName(seasons, '2026-11-29')).toBe('Saison 2026-2027 (3)');
    });

    it('counts every manual season named after the school year, whatever their order', () => {
      const seasons = [
        manual('2026-11-01', null, 'Hiver'),
        manual('2026-10-01', '2026-11-01', 'Saison 2026-2027 (2)'),
        manual('2026-06-01', '2026-10-01', 'Été'),
      ];
      expect(resumedAutomaticSeasonName(seasons, '2026-11-29')).toBe('Saison 2026-2027 (3)');
    });
  });

  describe('defaultManualSeasonName', () => {
    it('numbers the season it starts in after every season named after it', () => {
      const seasons = [
        automatic('2026-11-29', null, 'Saison 2026-2027 (3)'),
        manual('2026-11-01', '2026-11-29', 'Saison 2026-2027 (2)'),
        automatic('2026-09-01', '2026-11-01', 'Saison 2026-2027'),
      ];
      expect(defaultManualSeasonName(seasons, '2026-11-29')).toBe('Saison 2026-2027 (4)');
    });

    it('numbers a custom manual season once, never twice', () => {
      const seasons = [
        manual('2026-11-01', null, 'Hiver (2)'),
        manual('2026-10-01', '2026-11-01', 'Hiver'),
        automatic('2026-09-01', '2026-10-01', 'Saison 2026-2027'),
      ];
      expect(defaultManualSeasonName(seasons, '2026-11-29')).toBe('Hiver (3)');
    });

    it('takes a past start in the season containing it', () => {
      const seasons = [
        automatic('2026-09-01', null, 'Saison 2026-2027'),
        automatic('2025-09-01', '2026-09-01', 'Saison 2025-2026'),
      ];
      expect(defaultManualSeasonName(seasons, '2026-03-01')).toBe('Saison 2025-2026 (2)');
    });
  });
});
