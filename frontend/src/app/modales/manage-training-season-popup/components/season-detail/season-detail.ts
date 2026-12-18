import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { Button } from 'src/app/shared/button/button';
import { InlineNotice } from 'src/app/shared/inline-notice/inline-notice';
import { InputDate } from 'src/app/shared/input-date/input-date';
import { InputText } from 'src/app/shared/input-text/input-text';
import { Switch } from 'src/app/shared/switch/switch';
import {
  TrainingSeasonDto,
  TrainingSeasonInput,
  TrainingSessionSummaryDto,
} from 'src/app/store/training/training.models';
import { addDays, dayToLocalDate, frenchDay, localDateToDay } from 'src/app/utils/paris-date.util';

export interface SessionCountsInStatsChange {
  sessionCode: string;
  countsInStats: boolean;
}

/**
 * One season: name and dates (editable for a custom season, read-only for an automatic one) and the
 * sessions of its period, each with a switch « compter dans les stats ». The switch applies at
 * once; name and dates are sent with « Enregistrer ».
 */
@Component({
  selector: 'app-season-detail',
  imports: [Button, DatePipe, InlineNotice, InputDate, InputText, Switch],
  templateUrl: './season-detail.html',
  styleUrl: './season-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeasonDetail {
  /** The season shown; null while a new one is being written. */
  public readonly season = input<TrainingSeasonDto | null>(null);
  /** Sessions whose Paris day is in the saved period of the season. */
  public readonly sessions = input<TrainingSessionSummaryDto[]>([]);
  /** Paris day (`YYYY-MM-DD`): the start of a new season. */
  public readonly today = input.required<string>();
  public readonly loading = input(false);
  /** Why the server refused the last request; null otherwise. */
  public readonly error = input<string | null>(null);

  public readonly saved = output<TrainingSeasonInput>();
  public readonly deleteRequested = output<void>();
  public readonly countsInStatsChanged = output<SessionCountsInStatsChange>();
  public readonly dirtyChange = output<boolean>();

  /** The fields start from the season shown and start over when another one is shown. */
  public readonly name = linkedSignal(() => this.season()?.name ?? '');
  public readonly startsOn = linkedSignal<string | null>(() => this.season()?.from ?? this.today());
  public readonly endsOn = linkedSignal<string | null>(() => {
    const season = this.season();
    return season ? addDays(season.to, -1) : null;
  });
  private readonly startUnreadable = signal(false);
  private readonly endUnreadable = signal(false);

  protected readonly creating = computed(() => this.season() === null);
  protected readonly readOnly = computed(() => this.season()?.manual === false);
  protected readonly title = computed(() => this.season()?.name ?? 'Nouvelle saison');
  protected readonly canDelete = computed(() => this.season()?.manual === true);

  protected readonly startDate = computed(() => {
    const start = this.startsOn();
    return start ? dayToLocalDate(start) : undefined;
  });
  protected readonly endDate = computed(() => {
    const end = this.endsOn();
    return end ? dayToLocalDate(end) : undefined;
  });
  protected readonly dateError = computed(() => {
    const start = this.startsOn();
    const end = this.endsOn();
    return start && end && end < start ? 'La fin ne peut pas précéder le début.' : null;
  });

  /** True once name or dates differ from the season shown (always for a season being written). */
  public readonly dirty = computed(() => {
    const season = this.season();
    if (!season) {
      return this.name().trim() !== '' || this.endsOn() !== null;
    }
    return (
      this.name() !== season.name ||
      this.startsOn() !== season.from ||
      this.endsOn() !== addDays(season.to, -1)
    );
  });
  protected readonly canSave = computed(
    () =>
      !this.loading() &&
      !this.readOnly() &&
      this.name().trim() !== '' &&
      !!this.startsOn() &&
      !!this.endsOn() &&
      !this.dateError() &&
      !this.startUnreadable() &&
      !this.endUnreadable() &&
      this.dirty(),
  );

  protected readonly sessionRows = computed(() =>
    this.sessions().map((session) => ({
      code: session.code,
      date: session.date,
      participants: `${session.participantsCount} ${session.participantsCount > 1 ? 'participants' : 'participant'}`,
      counts: session.countsInStats,
    })),
  );
  protected readonly countLine = computed(() => {
    const total = this.sessions().length;
    const counted = this.sessions().filter((session) => session.countsInStats).length;
    return `${total} ${total > 1 ? 'séances' : 'séance'} · ${counted} ${counted > 1 ? 'comptées' : 'comptée'}`;
  });
  protected readonly automaticNotice = computed(() => {
    const season = this.season();
    return season
      ? `Saison automatique : du ${frenchDay(season.from)} au ${frenchDay(addDays(season.to, -1))}. Son nom et ses dates ne se modifient pas.`
      : '';
  });

  constructor() {
    effect(() => this.dirtyChange.emit(this.dirty()));
  }

  public onNameChange(value: string): void {
    this.name.set(value);
  }

  public onStartChange(date: Date | null): void {
    this.startsOn.set(date ? localDateToDay(date) : null);
  }

  public onEndChange(date: Date | null): void {
    this.endsOn.set(date ? localDateToDay(date) : null);
  }

  public onStartInvalidChange(invalid: boolean): void {
    this.startUnreadable.set(invalid);
  }

  public onEndInvalidChange(invalid: boolean): void {
    this.endUnreadable.set(invalid);
  }

  public onSave(): void {
    const startsOn = this.startsOn();
    const endsOn = this.endsOn();
    if (!this.canSave() || !startsOn || !endsOn) {
      return;
    }
    this.saved.emit({ name: this.name().trim(), startsOn, endsOn });
  }

  public onCountsInStatsChange(sessionCode: string, countsInStats: boolean): void {
    this.countsInStatsChanged.emit({ sessionCode, countsInStats });
  }
}
