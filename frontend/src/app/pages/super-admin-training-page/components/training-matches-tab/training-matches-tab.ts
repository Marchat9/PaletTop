import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import {
  SuperAdminTrainingSessionDetailDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import { Card } from 'src/app/shared/card/card';
import { InputSelect, InputSelectOption } from 'src/app/shared/input-select/input-select';
import { MetricTileComponent } from 'src/app/shared/metric-tile/metric-tile';
import { PageState } from 'src/app/shared/page-state/page-state';
import { StatusPill, StatusPillTone } from 'src/app/shared/status-pill/status-pill';
import {
  TrainingMatchDto,
  TrainingMatchStatus,
  TrainingRoundDto,
} from 'src/app/store/training/training.models';
import { matchDurationMinutes } from 'src/app/utils/match-duration.util';
import { formatShortDate, teamLabel } from '../../super-admin-training.utils';

type MatchFilter = 'all' | 'not_validated' | 'validated' | 'bye';

/** One choice of the state filter. */
interface MatchFilterOption extends InputSelectOption {
  value: MatchFilter;
}

/** Label and pill colour of a match state. */
interface MatchStatePresentation {
  label: string;
  tone: StatusPillTone;
}

/** One line of the matches table, with its texts ready for the template. */
interface MatchRowView {
  id: string;
  plate: string;
  teamA: string;
  teamB: string;
  score: string;
  state: MatchStatePresentation;
  startedAt: string | null;
  finishedAt: string | null;
  duration: string;
}

const NONE = '—';

const MATCH_STATES: Record<TrainingMatchStatus, MatchStatePresentation> = {
  PENDING: { label: 'Pas commencé', tone: 'draft' },
  ONGOING: { label: 'En cours', tone: 'ongoing' },
  ENDED: { label: 'Score saisi, non validé', tone: 'pending' },
  VALIDATED: { label: 'Validé', tone: 'success' },
};

const BYE_STATE: MatchStatePresentation = { label: 'Exempté', tone: 'neutral' };

const FILTER_OPTIONS: MatchFilterOption[] = [
  { value: 'all', label: 'Tous les matchs' },
  { value: 'not_validated', label: 'Non validés' },
  { value: 'validated', label: 'Validés' },
  { value: 'bye', label: 'Exemptés' },
];

function matchesFilter(match: TrainingMatchDto, filter: MatchFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'bye':
      return match.isBye;
    case 'validated':
      return !match.isBye && match.status === 'VALIDATED';
    case 'not_validated':
      return !match.isBye && match.status !== 'VALIDATED';
  }
}

function hasScore(match: TrainingMatchDto): boolean {
  return match.status === 'ENDED' || match.status === 'VALIDATED';
}

function durationOf(match: TrainingMatchDto): number | null {
  return matchDurationMinutes(match.startedAt ?? null, match.finishedAt ?? null);
}

function toView(match: TrainingMatchDto): MatchRowView {
  const duration = durationOf(match);
  return {
    id: match.id,
    plate: match.plateNumber ? `${match.plateNumber}` : NONE,
    teamA: teamLabel(match.teamA),
    // A bye has no opponent: its label is already shown by the state pill.
    teamB: match.teamB ? teamLabel(match.teamB) : NONE,
    score: hasScore(match) ? `${match.scoreA} – ${match.scoreB}` : NONE,
    state: match.isBye
      ? BYE_STATE
      : (MATCH_STATES[match.status] ?? { label: match.status, tone: 'neutral' }),
    startedAt: match.startedAt ?? null,
    finishedAt: match.finishedAt ?? null,
    duration: duration === null ? NONE : `${duration} min`,
  };
}

function roundLabel(round: TrainingRoundDto): string {
  const label = `Manche ${round.roundNumber}`;
  return round.status === 'OPEN' ? `${label} · en cours` : label;
}

function sessionLabel(session: SuperAdminTrainingSessionRowDto): string {
  const label = `${formatShortDate(session.date)} · ${session.code}`;
  if (session.status === 'CANCELLED') return `${label} · annulée`;
  return session.status === 'OPEN' ? `${label} · ouverte` : label;
}

/**
 * "Matches" tab of the super-admin training page: the matches of one round of one session,
 * filtered by state. The session is picked here, the page loads its detail.
 */
@Component({
  selector: 'app-training-matches-tab',
  imports: [Card, DatePipe, InputSelect, MetricTileComponent, PageState, StatusPill],
  templateUrl: './training-matches-tab.html',
  styleUrl: './training-matches-tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingMatchesTabComponent {
  /** Sessions of the training, to pick one from. */
  public readonly sessions = input<SuperAdminTrainingSessionRowDto[]>([]);
  /** Session whose matches are asked for. */
  public readonly sessionId = input<Nullable<string>>(null);
  public readonly detail = input<Nullable<SuperAdminTrainingSessionDetailDto>>(null);
  public readonly isLoading = input<boolean>(false);
  public readonly error = input<Nullable<string>>(null);

  public readonly sessionChange = output<string>();

  public readonly filterOptions = FILTER_OPTIONS;
  /** Round picked by the super-admin; none: the latest one. */
  private readonly pickedRoundId = signal<string | null>(null);
  public readonly filter = signal<MatchFilter>('all');

  public readonly sessionOptions = computed<InputSelectOption[]>(() =>
    this.sessions().map((session) => ({ value: session.id, label: sessionLabel(session) })),
  );

  /** The detail of the picked session only: the previous one may still be on screen. */
  private readonly loadedDetail = computed(() => {
    const detail = this.detail();
    return detail && detail.session.id === this.sessionId() ? detail : null;
  });

  private readonly sortedRounds = computed(() =>
    [...(this.loadedDetail()?.rounds ?? [])].sort((a, b) => a.roundNumber - b.roundNumber),
  );

  public readonly roundOptions = computed<InputSelectOption[]>(() =>
    this.sortedRounds().map((round) => ({ value: round.id, label: roundLabel(round) })),
  );

  public readonly round = computed<TrainingRoundDto | null>(() => {
    const rounds = this.sortedRounds();
    const picked = rounds.find((round) => round.id === this.pickedRoundId());
    return picked ?? rounds.at(-1) ?? null;
  });

  public readonly hasSessions = computed(() => this.sessions().length > 0);
  public readonly isDetailLoading = computed(
    () => this.loadedDetail() === null && this.error() === null,
  );

  private readonly matches = computed(() => this.round()?.matches ?? []);

  public readonly rows = computed<MatchRowView[]>(() =>
    this.matches()
      .filter((match) => matchesFilter(match, this.filter()))
      .sort((a, b) => (a.plateNumber ?? Infinity) - (b.plateNumber ?? Infinity))
      .map(toView),
  );

  public readonly validatedCount = computed(() => this.countOf('validated'));
  /** Ongoing matches included: every played match whose score is not validated yet. */
  public readonly notValidatedCount = computed(() => this.countOf('not_validated'));
  public readonly byeCount = computed(() => this.countOf('bye'));
  public readonly averageDuration = computed(() => {
    const durations = this.matches()
      .map(durationOf)
      .filter((duration): duration is number => duration !== null);
    if (durations.length === 0) {
      return NONE;
    }
    const total = durations.reduce((sum, duration) => sum + duration, 0);
    return `${Math.round(total / durations.length)} min`;
  });

  onSessionChange(sessionId: string): void {
    this.pickedRoundId.set(null);
    this.sessionChange.emit(sessionId);
  }

  onRoundChange(id: string): void {
    this.pickedRoundId.set(id);
  }

  onFilterChange(value: string): void {
    this.filter.set(FILTER_OPTIONS.find((option) => option.value === value)?.value ?? 'all');
  }

  private countOf(filter: MatchFilter): string {
    return `${this.matches().filter((match) => matchesFilter(match, filter)).length}`;
  }
}
