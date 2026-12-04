import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { CompetitionMode } from 'src/app/models/tournament-configuration-detail.model';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { SuperAdminTournamentSummaryDto } from 'src/app/services/super-admin-tournament.service';
import { Button } from 'src/app/shared/button/button';
import { ButtonIcon } from 'src/app/shared/button-icon/button-icon';
import { CardCollapsible } from 'src/app/shared/card-collapsible/card-collapsible';
import { Icon } from 'src/app/shared/icon/icon';
import { InputSelect, InputSelectOption } from 'src/app/shared/input-select/input-select';
import { InputText } from 'src/app/shared/input-text/input-text';
import { ProgressBar, ProgressBarTone } from 'src/app/shared/progress-bar/progress-bar';
import { StatusPill, StatusPillTone } from 'src/app/shared/status-pill/status-pill';
import {
  SuperAdminTournamentSearchCriteria,
  SuperAdminTournamentSortBy,
} from 'src/app/store/superadmin-tournaments/superadmin-tournaments.actions';
import { SuperAdminTournamentsListState } from 'src/app/store/superadmin-tournaments/superadmin-tournaments.reducer';
import { competitionModeLabel } from 'src/app/utils/competition-mode.util';
import { relativeTimeLabel } from 'src/app/utils/relative-time.util';
import {
  computeSortState,
  computeTotalPages,
  nextSortDirection,
  pruneSelection,
  selectAll,
  toggleSelection,
} from '../super-admin-table.utils';

const STATUS_TONES: Record<TournamentStatus, StatusPillTone> = {
  [TournamentStatus.DRAFT]: 'draft',
  [TournamentStatus.ACTIVE]: 'ongoing',
  [TournamentStatus.FINISHED]: 'success',
  [TournamentStatus.CANCELLED]: 'error',
};

const STATUS_LABELS: Record<TournamentStatus, string> = {
  [TournamentStatus.DRAFT]: 'Brouillon',
  [TournamentStatus.ACTIVE]: 'Actif',
  [TournamentStatus.FINISHED]: 'Terminé',
  [TournamentStatus.CANCELLED]: 'Annulé',
};

const STATUS_FILTER_OPTIONS: InputSelectOption[] = [
  { value: '', label: 'Tous les statuts' },
  { value: TournamentStatus.DRAFT, label: 'Brouillon' },
  { value: TournamentStatus.ACTIVE, label: 'Actif' },
  { value: TournamentStatus.FINISHED, label: 'Terminé' },
  { value: TournamentStatus.CANCELLED, label: 'Annulé' },
];

const COMPETITION_MODES: CompetitionMode[] = ['standard', 'up_down', 'championship'];

const MODE_FILTER_OPTIONS: InputSelectOption[] = [
  { value: '', label: 'Tous les modes' },
  ...COMPETITION_MODES.map((mode) => ({ value: mode, label: competitionModeLabel(mode) })),
];

const NO_ACTIVITY = '—';

/** One row of the table, with its derived columns ready to display. */
interface TournamentRowView {
  tournament: SuperAdminTournamentSummaryDto;
  modeLabel: string;
  /** False while no match has been generated: « Pas démarré » replaces the bar. */
  hasMatches: boolean;
  progressRatio: number;
  progressTone: ProgressBarTone;
  /** « 4/6 matchs ». */
  progressLabel: string;
  lastActivity: string;
  /** Active tournament without activity for more than 30 minutes (flag from the backend). */
  isStale: boolean;
}

function toRow(tournament: SuperAdminTournamentSummaryDto, now: Date): TournamentRowView {
  const { validatedMatchesCount, totalMatchesCount, lastActivityAt, isStale } = tournament;
  return {
    tournament,
    modeLabel: competitionModeLabel(tournament.competitionMode),
    hasMatches: totalMatchesCount > 0,
    progressRatio: totalMatchesCount > 0 ? validatedMatchesCount / totalMatchesCount : 0,
    progressTone: isStale ? 'warning' : 'primary',
    progressLabel: `${validatedMatchesCount}/${totalMatchesCount} matchs`,
    lastActivity: lastActivityAt ? relativeTimeLabel(lastActivityAt, now) : NO_ACTIVITY,
    isStale,
  };
}

@Component({
  selector: 'app-super-admin-tournament-table',
  imports: [
    Button,
    ButtonIcon,
    CardCollapsible,
    DatePipe,
    Icon,
    InputSelect,
    InputText,
    ProgressBar,
    StatusPill,
  ],
  templateUrl: './super-admin-tournament-table.html',
  styleUrl: './super-admin-tournament-table.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperAdminTournamentTableComponent {
  readonly list = input.required<SuperAdminTournamentsListState>();

  readonly searchRequested = output<SuperAdminTournamentSearchCriteria>();
  readonly detailRequested = output<string>();
  readonly passwordResetRequested = output<SuperAdminTournamentSummaryDto>();
  readonly deleteOneRequested = output<SuperAdminTournamentSummaryDto>();
  readonly deleteSelectionRequested = output<string[]>();
  readonly statusChangeRequested = output<string[]>();

  readonly statusFilterOptions = STATUS_FILTER_OPTIONS;
  readonly modeFilterOptions = MODE_FILTER_OPTIONS;
  readonly statusLabels = STATUS_LABELS;
  readonly statusTones = STATUS_TONES;

  /** Relative times are computed when the page arrives: a refresh brings them up to date. */
  readonly rows = computed<TournamentRowView[]>(() => {
    const now = new Date();
    return this.list().items.map((tournament) => toRow(tournament, now));
  });

  readonly selectedIds = signal<Set<string>>(new Set());
  readonly selectedCount = computed(() => this.selectedIds().size);
  readonly totalPages = computed(() =>
    computeTotalPages(this.list().total, this.list().criteria.pageSize),
  );

  // Drives the sort arrow on sortable headers.
  readonly sortState = computed(() => {
    const { sortBy, sortDir } = this.list().criteria;
    return computeSortState(sortBy, sortDir);
  });

  constructor() {
    // Keeps the selection limited to ids still present in the current list —
    // covers page/search/sort/filter changes and a row being deleted individually
    // in one place, instead of clearing selectedIds by hand in every action.
    effect(() => {
      const currentIds = this.list().items.map((item) => item.id);
      this.selectedIds.update((selected) => pruneSelection(selected, currentIds));
    });
  }

  onSearchInput(value: string): void {
    this.searchRequested.emit({ ...this.list().criteria, page: 1, search: value.trim() });
  }

  onStatusFilterChange(value: string): void {
    this.searchRequested.emit({
      ...this.list().criteria,
      page: 1,
      status: (value as TournamentStatus) || null,
    });
  }

  onModeFilterChange(value: string): void {
    this.searchRequested.emit({
      ...this.list().criteria,
      page: 1,
      mode: (value as CompetitionMode) || null,
    });
  }

  onSort(column: SuperAdminTournamentSortBy): void {
    const { sortBy, sortDir } = this.list().criteria;
    this.searchRequested.emit({
      ...this.list().criteria,
      sortBy: column,
      sortDir: nextSortDirection(sortBy, sortDir, column),
    });
  }

  onPageChange(page: number): void {
    this.searchRequested.emit({ ...this.list().criteria, page });
  }

  toggleSelectAll(checked: boolean): void {
    this.selectedIds.set(
      selectAll(
        this.list().items.map((item) => item.id),
        checked,
      ),
    );
  }

  toggleSelect(id: string, checked: boolean): void {
    this.selectedIds.update((selected) => toggleSelection(selected, id, checked));
  }

  openDetail(tournament: SuperAdminTournamentSummaryDto): void {
    this.detailRequested.emit(tournament.id);
  }

  openPasswordReset(tournament: SuperAdminTournamentSummaryDto): void {
    this.passwordResetRequested.emit(tournament);
  }

  deleteOne(tournament: SuperAdminTournamentSummaryDto): void {
    this.deleteOneRequested.emit(tournament);
  }

  deleteSelection(): void {
    this.deleteSelectionRequested.emit(Array.from(this.selectedIds()));
  }

  changeSelectionStatus(): void {
    this.statusChangeRequested.emit(Array.from(this.selectedIds()));
  }
}
