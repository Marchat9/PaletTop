import { DatePipe } from '@angular/common';
import { teamDisplayName } from 'src/app/utils/team-label.util';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import {
  MatchesSessionDto,
  SessionMatchDto,
  SessionStatus,
} from 'src/app/models/matches-session.model';
import { PlayerMatchStatus } from 'src/app/models/player-match-view.model';
import { Card } from 'src/app/shared/card/card';
import { InputSelect, InputSelectOption } from 'src/app/shared/input-select/input-select';
import { MetricTileComponent } from 'src/app/shared/metric-tile/metric-tile';
import { StatusPill, StatusPillTone } from 'src/app/shared/status-pill/status-pill';
import { byeLabelOf } from 'src/app/utils/bye-label.util';
import { matchDurationMinutes } from 'src/app/utils/match-duration.util';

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
  group: string;
  teamA: string;
  teamB: string;
  score: string;
  state: MatchStatePresentation;
  startedAt: string | null;
  finishedAt: string | null;
  duration: string;
}

const NONE = '—';

const MATCH_STATES: Record<PlayerMatchStatus, MatchStatePresentation> = {
  PENDING: { label: 'Pas commencé', tone: 'draft' },
  ONGOING: { label: 'En cours', tone: 'ongoing' },
  ENDED: { label: 'Score saisi, non validé', tone: 'pending' },
  VALIDATED: { label: 'Validé', tone: 'success' },
};

const FILTER_OPTIONS: MatchFilterOption[] = [
  { value: 'all', label: 'Tous les matchs' },
  { value: 'not_validated', label: 'Non validés' },
  { value: 'validated', label: 'Validés' },
  { value: 'bye', label: 'Exemptés' },
];

function matchesFilter(match: SessionMatchDto, filter: MatchFilter): boolean {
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

function isKnownMatchStatus(status: string): status is PlayerMatchStatus {
  return Object.hasOwn(MATCH_STATES, status);
}

function hasScore(match: SessionMatchDto): boolean {
  return match.isBye || match.status === 'ENDED' || match.status === 'VALIDATED';
}

function stateOf(match: SessionMatchDto): MatchStatePresentation {
  if (match.isBye) {
    return { label: byeLabelOf(match), tone: 'neutral' };
  }
  return isKnownMatchStatus(match.status)
    ? MATCH_STATES[match.status]
    : { label: match.status, tone: 'neutral' };
}

function durationOf(match: SessionMatchDto): number | null {
  return matchDurationMinutes(match.startedAt ?? null, match.finishedAt ?? null);
}

function toView(match: SessionMatchDto): MatchRowView {
  const duration = durationOf(match);
  return {
    id: match.id,
    plate: match.plateNumber ? `${match.plateNumber}` : NONE,
    group: match.group?.label ?? NONE,
    teamA: teamDisplayName(match.teamA),
    // A bye has no opponent: its label is already shown by the state pill.
    teamB: match.teamB ? teamDisplayName(match.teamB) : NONE,
    score: hasScore(match) ? `${match.scoreA} – ${match.scoreB}` : NONE,
    state: stateOf(match),
    startedAt: match.startedAt ?? null,
    finishedAt: match.finishedAt ?? null,
    duration: duration === null ? NONE : `${duration} min`,
  };
}

function roundLabel(round: MatchesSessionDto): string {
  const label = `Tour ${round.sessionNumber}`;
  return round.status === SessionStatus.OPEN ? `${label} · en cours` : label;
}

/** "Matches" tab of the super-admin tournament page: the matches of one round, filtered by state. */
@Component({
  selector: 'app-tournament-matches-tab',
  imports: [Card, DatePipe, InputSelect, MetricTileComponent, StatusPill],
  templateUrl: './tournament-matches-tab.html',
  styleUrl: './tournament-matches-tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TournamentMatchesTabComponent {
  public readonly rounds = input.required<MatchesSessionDto[]>();

  public readonly filterOptions = FILTER_OPTIONS;
  /** Round picked by the super-admin; null: the latest one. */
  private readonly pickedRoundId = signal<string | null>(null);
  public readonly filter = signal<MatchFilter>('all');

  private readonly sortedRounds = computed(() =>
    [...this.rounds()].sort((a, b) => a.sessionNumber - b.sessionNumber),
  );

  public readonly roundOptions = computed<InputSelectOption[]>(() =>
    this.sortedRounds().map((round) => ({ value: round.id, label: roundLabel(round) })),
  );

  public readonly round = computed<MatchesSessionDto | null>(() => {
    const rounds = this.sortedRounds();
    const picked = rounds.find((round) => round.id === this.pickedRoundId());
    return picked ?? rounds.at(-1) ?? null;
  });

  private readonly matches = computed(() => this.round()?.matches ?? []);

  /** Elimination rounds play several brackets at once: their column tells them apart. */
  public readonly hasGroups = computed(() => this.matches().some((match) => !!match.group));
  public readonly columnCount = computed(() => (this.hasGroups() ? 8 : 7));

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
