import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { TournamentParameters } from './tournament-parameters';
import { TournamentParametersForm } from './tournament-parameters-form.model';

/** Date of the tournament being edited; today for a new one. */
let storedDate = new Date();

@Component({
  imports: [TournamentParameters],
  template: `<app-tournament-parameters [group]="group" />`,
})
class Host {
  readonly date = storedDate;
  // Same date control as the tournament configuration form.
  readonly group: TournamentParametersForm = new FormGroup({
    name: new FormControl('Coupe', { nonNullable: true }),
    code: new FormControl('PALET-2026', { nonNullable: true }),
    date: new FormControl<Date | null>(this.date, {
      nonNullable: true,
      validators: [Validators.required],
    }),
    adminPassword: new FormControl('secret', { nonNullable: true }),
    description: new FormControl<string | null>(null),
  });
}

function render(date = new Date()) {
  storedDate = date;
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const input = element.querySelector<HTMLInputElement>('app-input-date input')!;
  const type = (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  return { control: fixture.componentInstance.group.controls.date, element, type };
}

function frenchDay(date: Date): string {
  const day = `${date.getDate()}`.padStart(2, '0');
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

describe('TournamentParameters', () => {
  it('explains every general field under it', () => {
    const { element } = render();

    const helps = Array.from(element.querySelectorAll('.form-help')).map((help) =>
      help.textContent?.replace(/\s+/g, ' ').trim(),
    );

    expect(helps).toEqual([
      'Le nom affiché aux équipes et aux spectateurs. 100 caractères maximum.',
      "Les joueurs et les spectateurs l'utilisent pour rejoindre le tournoi : choisissez-le simple à dicter. Lettres, chiffres, espaces, « - » et « _ » uniquement.",
      'Il protège le pilotage du tournoi (équipes, scores, rounds). Gardez-le pour vous : on vous le redemandera pour revenir gérer ce tournoi.',
      'Le jour où se joue le tournoi. Vous ne pouvez pas choisir une date passée.',
      'Optionnelle : une présentation, un lieu ou des consignes pour les participants. 1 000 caractères maximum.',
    ]);
  });

  it('an event date erased with the keyboard empties the control: the form is invalid', () => {
    const { control, element, type } = render();

    type('');

    expect(control.value).toBeNull();
    expect(control.hasError('required')).toBe(true);
    expect(element.textContent).toContain('Date obligatoire.');
  });

  it('an unreadable event date does not keep the previous one: the form is invalid', () => {
    const { control, element, type } = render();

    type('31/02/2027');

    expect(control.value).toBeNull();
    expect(control.getError('invalidDate')).toBe('unreadable');
    expect(element.textContent).toContain('Date invalide : utilisez le format jj/mm/aaaa.');
  });

  it('an event date typed in the past is flagged', () => {
    const { control, type } = render();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    type(frenchDay(yesterday));

    expect(control.getError('invalidDate')).toBe('tooEarly');
  });

  it('a past event date already stored stays valid when typed again', () => {
    const lastMonth = new Date();
    lastMonth.setMonth(lastMonth.getMonth() - 1);
    const { control, type } = render(lastMonth);

    type(frenchDay(lastMonth));

    expect(control.valid).toBe(true);
    expect(control.value && frenchDay(control.value)).toBe(frenchDay(lastMonth));
  });

  it('another past date than the stored one is still flagged', () => {
    const lastMonth = new Date();
    lastMonth.setMonth(lastMonth.getMonth() - 1);
    const { control, type } = render(lastMonth);
    const dayAfter = new Date(lastMonth);
    dayAfter.setDate(dayAfter.getDate() + 1);

    type(frenchDay(dayAfter));

    expect(control.getError('invalidDate')).toBe('tooEarly');
  });

  it('a typed event date goes to the control', () => {
    const { control, type } = render();
    const later = new Date();
    later.setDate(later.getDate() + 10);

    type(frenchDay(later));

    expect(control.valid).toBe(true);
    expect(control.value && frenchDay(control.value)).toBe(frenchDay(later));
  });
});
