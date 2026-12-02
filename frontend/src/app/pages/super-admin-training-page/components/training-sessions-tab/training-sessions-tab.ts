import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import {
  SuperAdminTrainingSessionAutoCloseDto,
  SuperAdminTrainingSessionDetailDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import { Button } from 'src/app/shared/button/button';
import { Card } from 'src/app/shared/card/card';
import { PageState } from 'src/app/shared/page-state/page-state';
import { StatusPill, StatusPillTone } from 'src/app/shared/status-pill/status-pill';
import { TrainingMatchDto } from 'src/app/store/training/training.models';
import {
  TRAINING_SESSION_STATUS_LABELS,
  TRAINING_SESSION_STATUS_TONES,
} from 'src/app/utils/training-session-status.util';
import {
  closingOriginLabel,
  currentRound,
  formatShortDate,
  MatchProgress,
  matchProgress,
  PresentPlayer,
  presentPlayers,
  teamLabel,
} from '../../super-admin-training.utils';

/** One line of the sessions history, its texts ready for the template. */
interface SessionRowView {
  row: SuperAdminTrainingSessionRowDto;
  date: string;
  statusLabel: string;
  statusTone: StatusPillTone;
  closingOrigin: string;
  canForceClose: boolean;
  canCancel: boolean;
  canRestore: boolean;
}

/** One match of the current round of the open session. */
interface OpenMatchView {
  id: string;
  teamA: string;
  teamB: string | null;
  state: string;
  progress: MatchProgress;
}

/** Whether the auto-close job would close the open session, its texts ready for the template. */
interface AutoCloseView {
  tone: StatusPillTone;
  label: string;
  detail: string;
}

/** The open session block: its row, and its current round once the detail is loaded. */
interface OpenSessionView {
  row: SuperAdminTrainingSessionRowDto;
  title: string;
  roundTitle: string;
  matches: OpenMatchView[];
  /** Null until the detail is loaded. */
  autoClose: Nullable<AutoCloseView>;
  players: PresentPlayer[];
}

function matchState(match: TrainingMatchDto, progress: MatchProgress): string {
  const score = `${match.scoreA} – ${match.scoreB}`;
  switch (progress) {
    case 'bye':
      return 'exempté';
    case 'validated':
      return `${score} · validé`;
    case 'unvalidated':
      return `${score} · non validé`;
    case 'unscored':
      return 'pas de score';
  }
}

function toMatchView(match: TrainingMatchDto): OpenMatchView {
  const progress = matchProgress(match);
  const teamA = teamLabel(match.teamA);
  const teamB = match.teamB ? teamLabel(match.teamB) : null;
  return { id: match.id, teamA, teamB, state: matchState(match, progress), progress };
}

function formatDateTime(date: string): string {
  return new Date(date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

/** What the auto-close job does with the open session, said in a label and a sentence. */
function toAutoCloseView(autoClose: SuperAdminTrainingSessionAutoCloseDto): AutoCloseView {
  const { idleHours, blockedByRound, closesRound, dropsRound } = autoClose;
  if (!autoClose.enabled) {
    return {
      tone: 'neutral',
      label: 'Clôture automatique désactivée',
      detail:
        'La clôture automatique est désactivée dans les paramètres : la session reste ouverte.',
    };
  }
  if (autoClose.eligible) {
    let round = '';
    if (closesRound) {
      round = ` La manche ${closesRound} sera clôturée avec elle.`;
    } else if (dropsRound) {
      round = ` La manche ${dropsRound}, dont aucun match n'a commencé, sera supprimée.`;
    }
    return {
      tone: 'pending',
      label: 'Éligible à la clôture automatique',
      detail: `Sans activité depuis plus de ${idleHours} h : elle sera clôturée au prochain passage du job.${round}`,
    };
  }
  if (blockedByRound !== null) {
    const when = autoClose.idleElapsed
      ? `Sans activité depuis plus de ${idleHours} h, mais`
      : `Éligible dès le ${formatDateTime(autoClose.eligibleFrom)} (${idleHours} h sans activité), mais`;
    return {
      tone: 'draft',
      label: 'Non éligible : manche en cours',
      detail: `${when} la manche ${blockedByRound} a un match commencé ou à valider : elle ne sera pas clôturée tant qu'il n'est pas validé.`,
    };
  }
  return {
    tone: 'neutral',
    label: 'Pas encore éligible à la clôture automatique',
    detail: `Éligible dès le ${formatDateTime(autoClose.eligibleFrom)} (${idleHours} h sans activité).`,
  };
}

function toRowView(row: SuperAdminTrainingSessionRowDto): SessionRowView {
  return {
    row,
    date: formatShortDate(row.date),
    statusLabel: TRAINING_SESSION_STATUS_LABELS[row.status],
    statusTone: TRAINING_SESSION_STATUS_TONES[row.status],
    closingOrigin: closingOriginLabel(row),
    canForceClose: row.status === 'OPEN',
    canCancel: row.status !== 'CANCELLED',
    canRestore: row.status === 'CANCELLED',
  };
}

/**
 * "Sessions" tab of the super-admin training page: the open session with its current round, then
 * the history. Every action is only requested: the page asks for confirmation and runs it.
 */
@Component({
  selector: 'app-training-sessions-tab',
  imports: [Button, Card, DatePipe, PageState, StatusPill],
  templateUrl: './training-sessions-tab.html',
  styleUrl: './training-sessions-tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingSessionsTabComponent {
  public readonly sessions = input.required<SuperAdminTrainingSessionRowDto[]>();
  /** Detail of the session selected in the store: used once it is the open one. */
  public readonly openSessionDetail = input<Nullable<SuperAdminTrainingSessionDetailDto>>(null);
  public readonly openSessionDetailError = input<Nullable<string>>(null);
  /** A session action is running: its buttons wait. */
  public readonly actionInProgress = input<boolean>(false);

  /** Session code to open in the spectator view. */
  public readonly spectatorRequested = output<string>();
  public readonly forceCloseRequested = output<SuperAdminTrainingSessionRowDto>();
  public readonly cancelRequested = output<SuperAdminTrainingSessionRowDto>();
  public readonly restoreRequested = output<SuperAdminTrainingSessionRowDto>();
  /** The matches of this session are asked for, in the "Matches" tab. */
  public readonly matchesRequested = output<SuperAdminTrainingSessionRowDto>();

  private readonly openRow = computed(() =>
    this.sessions().find((session) => session.status === 'OPEN'),
  );

  private readonly loadedDetail = computed(() => {
    const detail = this.openSessionDetail();
    return detail && detail.session.id === this.openRow()?.id ? detail : null;
  });

  public readonly isDetailLoading = computed(() => this.loadedDetail() === null);

  public readonly openSession = computed<Nullable<OpenSessionView>>(() => {
    const row = this.openRow();
    if (!row) return null;
    const detail = this.loadedDetail();
    const round = currentRound(detail);
    return {
      row,
      title: `Session du ${formatShortDate(row.date)} · ${row.code}`,
      roundTitle: round ? `Manche ${round.roundNumber} · matchs` : 'Aucune manche',
      matches: round ? round.matches.map(toMatchView) : [],
      autoClose: detail?.autoClose ? toAutoCloseView(detail.autoClose) : null,
      players: presentPlayers(detail?.session.participants ?? []),
    };
  });

  /** Every session but the one shown in the open session block. */
  public readonly history = computed<SessionRowView[]>(() => {
    const open = this.openRow();
    return this.sessions()
      .filter((session) => session !== open)
      .map(toRowView);
  });
}
