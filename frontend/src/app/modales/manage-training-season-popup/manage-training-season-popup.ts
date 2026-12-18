import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Overlay } from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  output,
  Signal,
  signal,
  untracked,
} from '@angular/core';
import { openConfirmation } from 'src/app/modales/confirmation-popup/open-confirmation';
import { Icon } from 'src/app/shared/icon/icon';
import { SwipeToDismissDirective } from 'src/app/shared/swipe-to-dismiss/swipe-to-dismiss.directive';
import {
  TrainingSeasonDto,
  TrainingSeasonInput,
  TrainingSessionSummaryDto,
} from 'src/app/store/training/training.models';
import { parisDay } from 'src/app/utils/paris-date.util';
import { arrangeSeasons } from 'src/app/utils/training-season.util';
import { SeasonDetail, SessionCountsInStatsChange } from './components/season-detail/season-detail';
import { SeasonList } from './components/season-list/season-list';

export interface ManageTrainingSeasonData {
  /** Every season of the club (the popup follows the store: a request refreshes it). */
  seasons: Signal<TrainingSeasonDto[]>;
  /** Every session of the club. */
  sessions: Signal<TrainingSessionSummaryDto[]>;
  /** Paris day (`YYYY-MM-DD`). */
  today: string;
  /** Opened as a mobile bottom sheet: it shows a handle and can be swiped down. */
  isSheet?: boolean;
  /** True while the page sends a season request. */
  loading: Signal<boolean>;
  /** Why the server refused the last season request; null otherwise. */
  error: Signal<string | null>;
}

export type ManageTrainingSeasonRequest =
  | { kind: 'create'; input: TrainingSeasonInput }
  | { kind: 'update'; seasonId: string; input: TrainingSeasonInput }
  | { kind: 'delete'; seasonId: string };

type PendingKind = ManageTrainingSeasonRequest['kind'];

/**
 * Seasons of a club: the list of every season and the detail of the one picked. Two columns on a
 * wide screen, two screens (the list, then the detail) on a narrow one. Hands every request to the
 * page, which sends it; the popup stays open and follows the seasons the page gets back.
 */
@Component({
  selector: 'app-manage-training-season-popup',
  imports: [Icon, SeasonDetail, SeasonList, SwipeToDismissDirective],
  templateUrl: './manage-training-season-popup.html',
  styleUrl: './manage-training-season-popup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManageTrainingSeasonPopup {
  private readonly dialogRef = inject(DialogRef<void>);
  private readonly data = inject<ManageTrainingSeasonData>(DIALOG_DATA);
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly breakpointObserver = inject(BreakpointObserver);

  protected readonly isSheet = !!this.data.isSheet;
  protected readonly today = this.data.today;
  protected readonly loading = this.data.loading;
  protected readonly arranged = computed(() => arrangeSeasons(this.data.seasons()));

  /** Id of the season shown; null while a new one is being written. */
  protected readonly selectedId = signal<string | null>(this.defaultSeasonId());
  protected readonly creating = signal(false);
  /** Narrow screens only: which of the two screens shows. */
  protected readonly screen = signal<'list' | 'detail'>('list');
  /** The detail holds name or dates not sent yet. */
  protected readonly dirty = signal(false);
  /** Why the server refused the last request, until the form is edited or sent again. */
  protected readonly requestError = computed(() =>
    this.errorDismissed() ? null : this.data.error(),
  );
  private readonly errorDismissed = signal(false);

  protected readonly selectedSeason = computed(() => {
    const id = this.selectedId();
    return this.data.seasons().find((season) => season.id === id) ?? null;
  });
  /** Sessions whose Paris day is in the saved period of the season shown. */
  protected readonly periodSessions = computed(() => {
    const season = this.selectedSeason();
    if (!season) {
      return [];
    }
    return this.data
      .sessions()
      .filter((session) => {
        const day = parisDay(session.date);
        return day >= season.from && day < season.to;
      })
      .sort((first, second) => second.date.localeCompare(first.date));
  });

  public readonly seasonRequested = output<ManageTrainingSeasonRequest>();
  public readonly countsInStatsChanged = output<SessionCountsInStatsChange>();

  private pending: { kind: PendingKind; idsBefore: Set<string> } | null = null;
  private wasLoading = false;

  constructor() {
    // A request that went through: a new season is shown, a deleted one sends back to the list.
    effect(() => {
      const loading = this.data.loading();
      const error = this.data.error();
      const seasons = this.data.seasons();
      untracked(() => {
        if (loading) {
          this.wasLoading = true;
          return;
        }
        if (!this.wasLoading || !this.pending) {
          return;
        }
        this.wasLoading = false;
        const { kind, idsBefore } = this.pending;
        this.pending = null;
        if (error) {
          return;
        }
        this.dirty.set(false);
        if (kind === 'create') {
          this.creating.set(false);
          this.selectedId.set(seasons.find((season) => !idsBefore.has(season.id))?.id ?? null);
        } else if (kind === 'delete') {
          this.selectedId.set(this.defaultSeasonId());
          this.screen.set('list');
        }
      });
    });
  }

  public onSelect(id: string): void {
    this.leaveDetail(() => {
      this.creating.set(false);
      this.selectedId.set(id);
      this.errorDismissed.set(true);
      this.dirty.set(false);
      this.screen.set('detail');
    });
  }

  public onAdd(): void {
    this.leaveDetail(() => {
      this.creating.set(true);
      this.selectedId.set(null);
      this.errorDismissed.set(true);
      this.dirty.set(false);
      this.screen.set('detail');
    });
  }

  public onBack(): void {
    this.leaveDetail(() => {
      this.creating.set(false);
      this.dirty.set(false);
      this.screen.set('list');
    });
  }

  public onClose(): void {
    this.leaveDetail(() => this.dialogRef.close());
  }

  public onSaved(input: TrainingSeasonInput): void {
    const season = this.selectedSeason();
    this.errorDismissed.set(false);
    this.send(season ? { kind: 'update', seasonId: season.id, input } : { kind: 'create', input });
  }

  public onDeleteRequested(): void {
    const season = this.selectedSeason();
    if (!season) {
      return;
    }
    openConfirmation(
      this.dialog,
      this.overlay,
      {
        title: 'Supprimer cette saison ?',
        message: `La saison « ${season.name} » sera supprimée.`,
        icon: 'delete',
        confirmLabel: 'Supprimer',
        destructive: true,
        points: [
          'Les séances et leurs matchs ne sont pas touchés.',
          'Le classement et les statistiques de cette saison disparaissent.',
          'Les autres saisons ne changent pas.',
        ],
      },
      this.isMobile(),
    ).closed.subscribe((confirmed) => {
      if (confirmed) {
        this.errorDismissed.set(false);
        this.send({ kind: 'delete', seasonId: season.id });
      }
    });
  }

  public onDirtyChange(dirty: boolean): void {
    this.dirty.set(dirty);
    if (dirty) {
      this.errorDismissed.set(true);
    }
  }

  private send(request: ManageTrainingSeasonRequest): void {
    this.pending = {
      kind: request.kind,
      idsBefore: new Set(this.data.seasons().map((season) => season.id)),
    };
    this.wasLoading = false;
    this.seasonRequested.emit(request);
  }

  /** Runs `leave` at once, or once the admin agreed to drop the edits not sent yet. */
  private leaveDetail(leave: () => void): void {
    if (!this.dirty()) {
      leave();
      return;
    }
    openConfirmation(
      this.dialog,
      this.overlay,
      {
        title: 'Abandonner les modifications ?',
        message: 'Le nom ou les dates modifiés n’ont pas été enregistrés.',
        icon: 'warning',
        confirmLabel: 'Abandonner',
        cancelLabel: 'Continuer la saisie',
      },
      this.isMobile(),
    ).closed.subscribe((confirmed) => {
      if (confirmed) {
        leave();
      }
    });
  }

  private isMobile(): boolean {
    return this.breakpointObserver.isMatched('(max-width: 767.98px)');
  }

  /** The season of today: where the admin most likely wants to look first. */
  private defaultSeasonId(): string | null {
    const seasons = this.data.seasons();
    const current = seasons.find(
      (season) => !season.manual && season.from <= this.data.today && this.data.today < season.to,
    );
    return (current ?? seasons[0])?.id ?? null;
  }
}
