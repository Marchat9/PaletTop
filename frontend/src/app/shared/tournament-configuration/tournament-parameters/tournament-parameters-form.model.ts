import { FormControl, FormGroup } from '@angular/forms';

export type TournamentParametersForm = FormGroup<{
  name: FormControl<string>;
  code: FormControl<string>;
  /** Null while the field is emptied or holds an unreadable or out of range text. */
  date: FormControl<Date | null>;
  adminPassword: FormControl<string>;
  description: FormControl<string | null>;
}>;
