import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { FrenchDateAdapter } from './french-date-adapter';
import { InputDate } from './input-date';

@Component({
  imports: [InputDate],
  template: `<app-input-date
    [value]="value()"
    [minDate]="min()"
    [maxDate]="max()"
    [required]="required()"
    [clearable]="clearable()"
    clearLabel="Retirer la date"
    (valueChange)="onValueChange($event)"
    (invalidChange)="invalid.set($event)"
  />`,
})
class Host {
  /** Two-way, like the hosts: what the field emits comes back as its value. */
  readonly value = signal<Date | null | undefined>(undefined);
  readonly min = signal<Date | undefined>(undefined);
  readonly max = signal<Date | undefined>(undefined);
  readonly required = signal(false);
  readonly clearable = signal(false);
  readonly invalid = signal(false);
  readonly emitted: (Date | null)[] = [];

  onValueChange(date: Date | null): void {
    this.emitted.push(date);
    this.value.set(date);
  }
}

@Component({
  imports: [InputDate, ReactiveFormsModule],
  template: `<app-input-date [minDate]="min" [formControl]="control" />`,
})
class FormHost {
  readonly min = new Date(2026, 9, 1, 15, 30);
  readonly control = new FormControl<Date | null>(null, Validators.required);
}

function typeInto(fixture: ComponentFixture<unknown>, input: HTMLInputElement, text: string) {
  input.value = text;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('change'));
  fixture.detectChanges();
}

function errorOf(element: HTMLElement): string | null {
  return element.querySelector('.input-date-error')?.textContent?.trim() ?? null;
}

function render(setUp: (host: Host) => void = () => {}) {
  const fixture = TestBed.createComponent(Host);
  setUp(fixture.componentInstance);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const input = element.querySelector<HTMLInputElement>('input')!;
  const type = (text: string) => typeInto(fixture, input, text);
  const error = () => errorOf(element);
  return { fixture, host: fixture.componentInstance, element, input, type, error };
}

function renderForm() {
  const fixture = TestBed.createComponent(FormHost);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const input = element.querySelector<HTMLInputElement>('input')!;
  const type = (text: string) => typeInto(fixture, input, text);
  const error = () => errorOf(element);
  return { fixture, control: fixture.componentInstance.control, element, input, type, error };
}

function day(date: Date | null | undefined): number[] | null {
  return date ? [date.getFullYear(), date.getMonth(), date.getDate()] : null;
}

describe('FrenchDateAdapter', () => {
  let adapter: FrenchDateAdapter;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [FrenchDateAdapter, { provide: MAT_DATE_LOCALE, useValue: 'fr-FR' }],
    });
    adapter = TestBed.inject(FrenchDateAdapter);
  });

  it('reads a typed date as day/month/year', () => {
    const date = adapter.parse('01/10/2026', null)!;
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 9, 1]);
    const short = adapter.parse(' 5.3.2027 ', null)!;
    expect([short.getFullYear(), short.getMonth(), short.getDate()]).toEqual([2027, 2, 5]);
  });

  it('gives an invalid date for a day that does not exist or another format', () => {
    for (const text of ['31/02/2026', '15/13/2026', '2026-10-01', 'demain']) {
      expect(adapter.isValid(adapter.parse(text, null)!)).toBe(false);
    }
  });

  it('gives null for an empty field', () => {
    expect(adapter.parse('  ', null)).toBeNull();
  });

  it('shows dates as dd/MM/yyyy', () => {
    expect(
      adapter.format(new Date(2026, 9, 1), { year: 'numeric', month: 'numeric', day: 'numeric' }),
    ).toBe('01/10/2026');
  });
});

describe('InputDate', () => {
  it('reads a typed French date', () => {
    const { host, type, error } = render();

    type('15/10/2026');

    expect(day(host.value())).toEqual([2026, 9, 15]);
    expect(host.invalid()).toBe(false);
    expect(error()).toBeNull();
  });

  it('emits null when a date is erased with the keyboard, instead of keeping the old one', () => {
    const { host, input, type, error } = render((h) => h.value.set(new Date(2026, 9, 15)));
    expect(input.value).toBe('15/10/2026');

    type('');

    expect(host.emitted).toEqual([null]);
    expect(host.value()).toBeNull();
    expect(host.invalid()).toBe(false);
    expect(error()).toBeNull();
  });

  it('a required field erased shows that the date is required', () => {
    const { host, type, error } = render((h) => {
      h.value.set(new Date(2026, 9, 15));
      h.required.set(true);
    });

    type('');

    expect(host.value()).toBeNull();
    expect(host.invalid()).toBe(true);
    expect(error()).toBe('Date obligatoire.');

    type('16/10/2026');

    expect(host.invalid()).toBe(false);
    expect(error()).toBeNull();
  });

  it('an unreadable text emits null and an error, and keeps the text', () => {
    const { host, input, type, error } = render((h) => h.value.set(new Date(2026, 9, 15)));

    type('32/10/2026');

    expect(host.emitted).toEqual([null]);
    expect(host.value()).toBeNull();
    expect(host.invalid()).toBe(true);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.value).toBe('32/10/2026');
    expect(error()).toBe('Date invalide : utilisez le format jj/mm/aaaa.');

    type('01/11/2026');

    expect(day(host.value())).toEqual([2026, 10, 1]);
    expect(host.invalid()).toBe(false);
    expect(error()).toBeNull();
  });

  it('an emptied field that is not required is not an error', () => {
    const { host, type, error } = render();

    type('32/10/2026');
    type('');

    expect(host.value()).toBeNull();
    expect(host.invalid()).toBe(false);
    expect(error()).toBeNull();
  });

  it('flags a typed date before the minimum or after the maximum, compared by day', () => {
    const { host, type, error } = render((h) => {
      // Times of day do not count: the minimum day itself is allowed.
      h.min.set(new Date(2026, 9, 10, 18, 45));
      h.max.set(new Date(2026, 9, 20, 6, 0));
    });

    type('09/10/2026');
    expect(host.value()).toBeNull();
    expect(host.invalid()).toBe(true);
    expect(error()).toBe('Date trop tôt : au plus tôt le 10/10/2026.');

    type('21/10/2026');
    expect(host.value()).toBeNull();
    expect(error()).toBe('Date trop tard : au plus tard le 20/10/2026.');

    type('10/10/2026');
    expect(day(host.value())).toEqual([2026, 9, 10]);
    expect(host.invalid()).toBe(false);

    type('20/10/2026');
    expect(day(host.value())).toEqual([2026, 9, 20]);
    expect(error()).toBeNull();
  });

  it('a value given from outside replaces an unreadable text and clears its error', () => {
    const { fixture, host, input, type, error } = render();
    type('32/10/2026');

    host.value.set(new Date(2026, 9, 15));
    fixture.detectChanges();

    expect(host.invalid()).toBe(false);
    expect(error()).toBeNull();
    expect(input.value).toBe('15/10/2026');
  });

  it('the clear button empties the field, its error included, and emits null', () => {
    const { fixture, host, element, input, type, error } = render((h) => h.clearable.set(true));
    const clear = () => element.querySelector<HTMLButtonElement>('.input-date-clear');
    expect(clear()).toBeNull();

    type('20/12/2026');
    type('n/importe');
    expect(clear()!.getAttribute('aria-label')).toBe('Retirer la date');
    clear()!.click();
    fixture.detectChanges();

    expect(input.value).toBe('');
    expect(host.value()).toBeNull();
    expect(host.invalid()).toBe(false);
    expect(error()).toBeNull();
    expect(clear()).toBeNull();
  });

  describe('in a form', () => {
    it('sets the control to null when the date is erased: a required control turns invalid', () => {
      const { fixture, control, type } = renderForm();
      control.setValue(new Date(2026, 9, 15));
      fixture.detectChanges();

      type('');

      expect(control.value).toBeNull();
      expect(control.hasError('required')).toBe(true);
    });

    it('sets the control to null and invalid for an unreadable or out of range text', () => {
      const { fixture, control, type, error } = renderForm();
      control.setValue(new Date(2026, 9, 15));
      fixture.detectChanges();

      type('32/10/2026');
      expect(control.value).toBeNull();
      expect(control.getError('invalidDate')).toBe('unreadable');
      expect(error()).toBe('Date invalide : utilisez le format jj/mm/aaaa.');

      type('30/09/2026');
      expect(control.value).toBeNull();
      expect(control.getError('invalidDate')).toBe('tooEarly');

      type('01/10/2026');
      expect(day(control.value)).toEqual([2026, 9, 1]);
      expect(control.valid).toBe(true);
      expect(control.touched).toBe(true);
    });

    it('a value written by the control replaces an unreadable text and clears its error', () => {
      const { fixture, control, input, type, error } = renderForm();
      type('32/10/2026');
      expect(error()).not.toBeNull();

      control.setValue(new Date(2026, 9, 15));
      fixture.detectChanges();

      expect(error()).toBeNull();
      expect(control.valid).toBe(true);
      expect(input.value).toBe('15/10/2026');

      type('n/importe');
      control.setValue(null);
      fixture.detectChanges();

      expect(input.value).toBe('');
      expect(error()).toBeNull();
    });

    it('does not flag a date already in the control before the minimum', () => {
      const { fixture, control } = renderForm();

      control.setValue(new Date(2026, 0, 1));
      fixture.detectChanges();

      expect(control.valid).toBe(true);
    });

    it('accepts the stored date typed again, but not another date before the minimum', () => {
      const { fixture, control, type, error } = renderForm();
      control.setValue(new Date(2026, 0, 1));
      fixture.detectChanges();

      type('02/01/2026');
      expect(control.getError('invalidDate')).toBe('tooEarly');

      type('01/01/2026');
      expect(day(control.value)).toEqual([2026, 0, 1]);
      expect(control.valid).toBe(true);
      expect(error()).toBeNull();
    });
  });
});
