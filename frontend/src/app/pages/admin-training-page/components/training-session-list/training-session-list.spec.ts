import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TrainingSessionSummaryDto } from 'src/app/store/training/training.models';
import { TrainingSessionList } from './training-session-list';

// Created in any order: listed most recent first.
const sessions = (count: number): TrainingSessionSummaryDto[] =>
  Array.from({ length: count }, (_, index) => ({
    code: `S${index + 1}`,
    name: null,
    date: `2026-10-${`${index + 1}`.padStart(2, '0')}T18:00:00.000Z`,
    status: 'CLOSED' as const,
    participantsCount: 6,
    countsInStats: true,
  })).reverse();

function setup(list: TrainingSessionSummaryDto[]) {
  const fixture = TestBed.createComponent(TrainingSessionList);
  fixture.componentRef.setInput('sessions', [...list].reverse());
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const rowDays = () =>
    Array.from(element.querySelectorAll('.session-row .date')).map((date) =>
      // The weekday depends on the locale of the test run: only the day is compared.
      date.textContent?.trim().split(' ').at(-1),
    );
  const toggle = () => element.querySelector<HTMLElement>('.more-toggle .button');
  return { fixture, element, rowDays, toggle };
}

describe('TrainingSessionList', () => {
  it('shows the 4 latest sessions and "Voir les 4 séances précédentes"', () => {
    const { fixture, element, rowDays, toggle } = setup(sessions(8));

    expect(rowDays()).toEqual(['08/10/2026', '07/10/2026', '06/10/2026', '05/10/2026']);
    expect(toggle()?.textContent).toContain('Voir les 4 séances précédentes');

    toggle()!.click();
    fixture.detectChanges();

    expect(rowDays().length).toBe(8);
    expect(element.textContent).toContain('Masquer les séances précédentes');
  });

  it('shows no toggle with 4 sessions or less', () => {
    const { rowDays, toggle } = setup(sessions(4));

    expect(rowDays().length).toBe(4);
    expect(toggle()).toBeNull();
  });

  it('speaks of one previous session in the singular', () => {
    const { toggle } = setup(sessions(5));

    expect(toggle()?.textContent).toContain('Voir la séance précédente');
  });

  describe('nom de la séance', () => {
    const base: TrainingSessionSummaryDto = {
      code: 'S1',
      name: null,
      date: '2026-10-15T18:30:00.000Z',
      status: 'CLOSED',
      participantsCount: 6,
      countsInStats: true,
    };

    it('montre le nom en titre et la date dessous quand la séance en a un', () => {
      const { element } = setup([{ ...base, name: 'Tournoi du jeudi' }]);

      expect(element.querySelector('.session-row .name')?.textContent?.trim()).toBe(
        'Tournoi du jeudi',
      );
      expect(element.querySelector('.session-row .date')?.textContent).toContain('15/10/2026');
    });

    it("ne montre que la date, sans heure, quand la séance n'a pas de nom", () => {
      const { element } = setup([base]);

      expect(element.querySelector('.session-row .name')).toBeNull();
      const date = element.querySelector('.session-row .date')?.textContent?.trim() ?? '';
      expect(date).toContain('15/10/2026');
      expect(date).not.toMatch(/\d{1,2}[:h]\d{2}/);
    });
  });
});
