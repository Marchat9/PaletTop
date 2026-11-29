import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  Signal,
  signal,
} from '@angular/core';
import { Button } from 'src/app/shared/button/button';
import { Icon } from 'src/app/shared/icon/icon';
import { InlineNotice } from 'src/app/shared/inline-notice/inline-notice';
import { InputDate } from 'src/app/shared/input-date/input-date';
import { InputText } from 'src/app/shared/input-text/input-text';
import { Switch } from 'src/app/shared/switch/switch';
import { StartManualSeasonInput, TrainingSeasonDto } from 'src/app/store/training/training.models';
import {
  addDays,
  dayToLocalDate,
  frenchDay,
  localDateToDay,
  oneYearBefore,
  schoolYear,
} from 'src/app/utils/paris-date.util';
import { defaultManualSeasonName } from 'src/app/utils/training-season.util';

export interface ManageTrainingSeasonData {
  /** True when the training is on automatic seasons. */
  automatic: boolean;
  /** The season running today (the newest one). */
  current: TrainingSeasonDto;
  /** Every season, most recent first: names the new manual season when its name is left empty. */
  seasons: TrainingSeasonDto[];
  /** Paris day (`YYYY-MM-DD`). */
  today: string;
  /** Automatic season that resumes today when the manual one stops. */
  resumedSeasonName: string;
  /** True while the page sends the season request. */
  loading: Signal<boolean>;
  /** Why the server refused the request sent from this popup; null otherwise. */
  error: Signal<string | null>;
}

export type ManageTrainingSeasonRequest =
  { kind: 'manual'; input: StartManualSeasonInput } | { kind: 'automatic' };

/** What the primary button does with the switch as it is. */
type SeasonChange = 'manual' | 'automatic' | 'none';

/**
 * Season settings of a training: automatic seasons (1 September → 31 August), or a manual season
 * with a start and an optional end. Hands the choice to the page, which sends it and closes the
 * popup once it went through; a refusal is shown here, the form left as it was.
 */
@Component({
  selector: 'app-manage-training-season-popup',
  imports: [Button, Icon, InlineNotice, InputDate, InputText, Switch],
  templateUrl: './manage-training-season-popup.html',
  styleUrl: './manage-training-season-popup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManageTrainingSeasonPopup {
  private readonly dialogRef = inject(DialogRef<void>);
  private readonly data = inject<ManageTrainingSeasonData>(DIALOG_DATA);

  protected readonly current = this.data.current;
  protected readonly today = frenchDay(this.data.today);
  protected readonly resumedSeasonName = this.data.resumedSeasonName;
  /** The automatic season running or resuming today ends on 31 August. */
  protected readonly automaticSeasonEnd = `31/08/${schoolYear(this.data.today) + 1}`;
  protected readonly currentStart = frenchDay(this.data.current.from);
  /** A manual season started today has nothing to keep: it is deleted, not stopped. */
  protected readonly currentStartsToday = this.data.current.from >= this.data.today;
  protected readonly currentStopDay = frenchDay(addDays(this.data.today, -1));
  /** A manual season starts one year back at most (the server refuses earlier). */
  private readonly earliestStart = oneYearBefore(this.data.today);
  protected readonly minStartDate = dayToLocalDate(this.earliestStart);
  protected readonly maxStartDate = dayToLocalDate(this.data.today);
  protected readonly loading = this.data.loading;
  /** Set by any edit: the refusal was about the form as it was, it goes as soon as it changes. */
  private readonly refusalDismissed = signal(false);
  /** Why the server refused the last request, until the admin edits the form or sends it again. */
  protected readonly requestError = computed(() =>
    this.refusalDismissed() ? null : this.data.error(),
  );

  /** The season change chosen: the page sends it. */
  public readonly seasonRequested = output<ManageTrainingSeasonRequest>();

  public readonly automaticOn = signal(this.data.automatic);
  /** Left empty, the server names the season: the placeholder shows that name. */
  public readonly name = signal('');
  /** Null while the start field is empty or unreadable: the season cannot start without one. */
  public readonly startsOn = signal<string | null>(this.data.today);
  public readonly endsOn = signal<string | null>(null);
  /**
   * The field holds a text that is not a usable date (unreadable, out of range, or a required start
   * emptied): it shows why, and the season cannot start.
   */
  private readonly startUnreadable = signal(false);
  private readonly endUnreadable = signal(false);

  protected readonly namePlaceholder = computed(() =>
    defaultManualSeasonName(this.data.seasons, this.startsOn() ?? this.data.today),
  );

  protected readonly change = computed<SeasonChange>(() => {
    if (!this.automaticOn()) {
      return 'manual';
    }
    return this.data.automatic ? 'none' : 'automatic';
  });
  protected readonly primaryLabel = computed(() =>
    this.change() === 'manual' ? 'Démarrer la saison' : 'Repasser en automatique',
  );
  protected readonly startDate = computed(() => {
    const start = this.startsOn();
    return start ? dayToLocalDate(start) : undefined;
  });
  protected readonly endDate = computed(() => {
    const end = this.endsOn();
    return end ? dayToLocalDate(end) : undefined;
  });

  public readonly startError = computed(() => {
    const start = this.startsOn();
    if (start && start > this.data.today) {
      return 'Le début ne peut pas être dans le futur.';
    }
    if (start && start < this.earliestStart) {
      return `Le début ne peut pas être avant le ${frenchDay(this.earliestStart)}.`;
    }
    return null;
  });
  public readonly endError = computed(() => {
    const start = this.startsOn();
    const end = this.endsOn();
    return start && end && end < start ? 'La fin ne peut pas précéder le début.' : null;
  });
  protected readonly canSubmit = computed(() => {
    if (this.loading()) {
      return false;
    }
    switch (this.change()) {
      case 'manual':
        return (
          !!this.startsOn() &&
          !this.startError() &&
          !this.endError() &&
          !this.startUnreadable() &&
          !this.endUnreadable()
        );
      case 'automatic':
        return true;
      case 'none':
        return false;
    }
  });

  public onAutomaticChange(checked: boolean): void {
    this.refusalDismissed.set(true);
    this.automaticOn.set(checked);
    // The date fields are recreated empty of any typed text: their errors go with it, and a start
    // left empty or unreadable goes back to today.
    this.startUnreadable.set(false);
    this.endUnreadable.set(false);
    if (!this.startsOn()) {
      this.startsOn.set(this.data.today);
    }
  }

  public onNameChange(value: string): void {
    this.refusalDismissed.set(true);
    this.name.set(value);
  }

  public onStartChange(date: Date | null): void {
    this.refusalDismissed.set(true);
    this.startsOn.set(date ? localDateToDay(date) : null);
  }

  public onEndChange(date: Date | null): void {
    this.refusalDismissed.set(true);
    this.endsOn.set(date ? localDateToDay(date) : null);
  }

  public onStartInvalidChange(invalid: boolean): void {
    this.startUnreadable.set(invalid);
  }

  public onEndInvalidChange(invalid: boolean): void {
    this.endUnreadable.set(invalid);
  }

  public onCancel(): void {
    this.dialogRef.close();
  }

  public onSubmit(): void {
    const startsOn = this.startsOn();
    if (!this.canSubmit() || !startsOn) {
      return;
    }
    // A new answer is awaited: its refusal, if any, shows again.
    this.refusalDismissed.set(false);
    if (this.change() === 'automatic') {
      this.seasonRequested.emit({ kind: 'automatic' });
      return;
    }
    this.seasonRequested.emit({
      kind: 'manual',
      input: {
        startsOn,
        endsOn: this.endsOn(),
        // Left empty, the server names it after the season it starts in.
        name: this.name().trim() || null,
      },
    });
  }
}
