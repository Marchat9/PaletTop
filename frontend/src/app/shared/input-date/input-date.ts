import {
  Component,
  ChangeDetectionStrategy,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';
import { CommonModule } from '@angular/common';
import {
  MatDatepickerInput,
  MatDatepickerInputEvent,
  MatDatepickerIntl,
  MatDatepickerModule,
} from '@angular/material/datepicker';
import {
  DateAdapter,
  MAT_DATE_FORMATS,
  MAT_DATE_LOCALE,
  MAT_NATIVE_DATE_FORMATS,
  MatDateFormats,
} from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Icon } from '../icon/icon';
import { FrenchDateAdapter } from './french-date-adapter';
import { FrenchDatepickerIntl } from './french-datepicker-intl';

/** The native formats, with only the year in the header of the calendar (the month is below). */
const DATE_FORMATS: MatDateFormats = {
  ...MAT_NATIVE_DATE_FORMATS,
  display: {
    ...MAT_NATIVE_DATE_FORMATS.display,
    monthYearLabel: { year: 'numeric' },
  },
};

/**
 * Why the field holds no usable date:
 * - `unreadable`: the text is not a `jj/mm/aaaa` date;
 * - `tooEarly` / `tooLate`: the date typed is outside `minDate` / `maxDate`;
 * - `required`: a required field was emptied.
 */
export type InputDateError = 'unreadable' | 'tooEarly' | 'tooLate' | 'required';

/** Error a form control gets from the field: `{ invalidDate: 'unreadable' }`, for instance. */
export interface InputDateValidationErrors {
  invalidDate: InputDateError;
}

/**
 * Date field typed as `jj/mm/aaaa` or picked from a calendar.
 *
 * Whatever the user does, the parent holds what the field shows:
 * - a readable date within `minDate`/`maxDate` (compared by day) is emitted; the date given from
 *   outside (the stored one) stays valid when typed again, even out of range (a past event edited);
 * - an emptied field emits `null` (a `required` field then shows « Date obligatoire. »);
 * - an unreadable or out of range text emits `null` and an error under the field; `invalidChange`
 *   tells the parent, and a form control gets the `invalidDate` error.
 */
@Component({
  selector: 'app-input-date',
  standalone: true,
  imports: [CommonModule, MatDatepickerModule, MatFormFieldModule, MatInputModule, Icon],
  templateUrl: './input-date.html',
  styleUrl: './input-date.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The date adapter is provided here, not by an imported module: a module's providers do not reach
  // the calendar overlay when the field sits in a dialog (NG0201 No provider for DateAdapter).
  providers: [
    { provide: DateAdapter, useClass: FrenchDateAdapter },
    { provide: MatDatepickerIntl, useClass: FrenchDatepickerIntl },
    { provide: MAT_DATE_FORMATS, useValue: DATE_FORMATS },
    { provide: MAT_DATE_LOCALE, useValue: 'fr-FR' },
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => InputDate),
      multi: true,
    },
    {
      provide: NG_VALIDATORS,
      useExisting: forwardRef(() => InputDate),
      multi: true,
    },
  ],
})
export class InputDate implements ControlValueAccessor, Validator {
  private readonly dateAdapter = inject<DateAdapter<Date>>(DateAdapter);

  readonly value = input<Date | null>();
  readonly minDate = input<Date>();
  readonly maxDate = input<Date>();
  readonly disabled = input<boolean>(false);
  readonly required = input<boolean>(false);
  /** Shows a button that empties the field while it holds a text. */
  readonly clearable = input<boolean>(false);
  readonly clearLabel = input<string>('Effacer la date');

  readonly valueChange = output<Date | null>();
  /** True while the field holds no usable date (see `InputDateError`), false once it does again. */
  readonly invalidChange = output<boolean>();

  private readonly pickerInput = viewChild(MatDatepickerInput);

  protected readonly displayedValue = signal<Date | null>(null);
  protected readonly hasText = signal(false);
  protected readonly error = signal<InputDateError | null>(null);
  protected readonly invalid = computed(() => this.error() !== null);
  protected readonly showClear = computed(
    () => this.clearable() && this.hasText() && !this.disabled(),
  );
  protected readonly errorMessage = computed(() => {
    switch (this.error()) {
      case 'unreadable':
        return 'Date invalide : utilisez le format jj/mm/aaaa.';
      case 'tooEarly':
        return `Date trop tôt : au plus tôt le ${this.dayLabel(this.minDate())}.`;
      case 'tooLate':
        return `Date trop tard : au plus tard le ${this.dayLabel(this.maxDate())}.`;
      case 'required':
        return 'Date obligatoire.';
      default:
        return null;
    }
  });

  /** The value the parent holds: the last one given, or the last one emitted. */
  private current: Date | null = null;
  /** The last value given from outside: typed again, it is not checked against the range. */
  private given: Date | null = null;
  private isControlValueAccessorActive = false;
  private onChangeFn: (value: Date | null) => void = () => {};
  private onTouchedFn: () => void = () => {};
  private onValidatorChangeFn: () => void = () => {};

  constructor() {
    effect(() => {
      const value = this.value() ?? null;
      if (this.isControlValueAccessorActive) {
        return;
      }
      // The parent handing back what the field just emitted (null for an unreadable text) must
      // neither wipe the text nor its error.
      untracked(() => {
        if (!this.sameDay(value, this.current)) {
          this.given = value;
          this.showValue(value);
        }
      });
    });
  }

  writeValue(value: Date | null): void {
    this.given = value ?? null;
    this.showValue(this.given);
  }

  registerOnChange(fn: (value: Date | null) => void): void {
    this.isControlValueAccessorActive = true;
    this.onChangeFn = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedFn = fn;
  }

  validate(): ValidationErrors | null {
    const error = this.error();
    // `required` is the control's own validator: the field only reports what it alone knows.
    if (!error || error === 'required') {
      return null;
    }
    const errors: InputDateValidationErrors = { invalidDate: error };
    return errors;
  }

  registerOnValidatorChange(fn: () => void): void {
    this.onValidatorChangeFn = fn;
  }

  onDateChange(event: MatDatepickerInputEvent<Date>): void {
    const text = (event.targetElement as HTMLInputElement).value.trim();
    this.hasText.set(!!text);
    const date = event.value;
    if (!date) {
      this.setError(text ? 'unreadable' : this.required() ? 'required' : null);
      this.emit(null);
      return;
    }
    const rangeError = this.rangeError(date);
    if (rangeError) {
      this.setError(rangeError);
      this.emit(null);
      return;
    }
    date.setHours(-(date.getTimezoneOffset() / 60));
    this.setError(null);
    this.emit(date);
  }

  onTextInput(event: Event): void {
    this.hasText.set(!!(event.target as HTMLInputElement).value.trim());
  }

  clear(): void {
    this.showValue(null);
    this.setError(this.required() ? 'required' : null);
    this.emit(null);
  }

  private emit(date: Date | null): void {
    this.current = date;
    this.valueChange.emit(date);
    this.onChangeFn(date);
    this.onTouchedFn();
  }

  /** A value given from outside replaces the typed text, and with it its error. */
  private showValue(value: Date | null): void {
    this.current = value;
    this.displayedValue.set(value);
    this.hasText.set(!!value);
    // The binding does not see null replacing null: an unreadable text would stay on screen.
    const pickerInput = this.pickerInput();
    if (pickerInput) {
      pickerInput.value = value;
    }
    this.setError(null);
  }

  private rangeError(date: Date): InputDateError | null {
    if (this.sameDay(date, this.given)) {
      return null;
    }
    const min = this.minDate();
    const max = this.maxDate();
    if (min && this.dateAdapter.compareDate(date, min) < 0) {
      return 'tooEarly';
    }
    if (max && this.dateAdapter.compareDate(date, max) > 0) {
      return 'tooLate';
    }
    return null;
  }

  private setError(error: InputDateError | null): void {
    if (error === this.error()) {
      return;
    }
    const wasInvalid = this.invalid();
    this.error.set(error);
    if (wasInvalid !== this.invalid()) {
      this.invalidChange.emit(this.invalid());
    }
    this.onValidatorChangeFn();
  }

  private sameDay(a: Date | null, b: Date | null): boolean {
    if (!a || !b) {
      return a === b;
    }
    return this.dateAdapter.compareDate(a, b) === 0;
  }

  private dayLabel(date: Date | undefined): string {
    return date
      ? this.dateAdapter.format(date, { year: 'numeric', month: '2-digit', day: '2-digit' })
      : '';
  }
}
