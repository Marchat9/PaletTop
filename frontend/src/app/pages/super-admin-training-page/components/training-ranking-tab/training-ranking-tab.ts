import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import {
  SuperAdminTrainingRankingResultDto,
  SuperAdminTrainingSessionRowDto,
} from 'src/app/services/super-admin-training.service';
import { InputRadio, InputRadioOption } from 'src/app/shared/input-radio/input-radio';
import { InputSelect, InputSelectOption } from 'src/app/shared/input-select/input-select';
import { Leaderboard } from 'src/app/shared/leaderboard/leaderboard';
import { toClubLeaderboard, toSessionLeaderboard } from 'src/app/utils/leaderboard.util';
import { formatShortDate } from '../../super-admin-training.utils';

/** Whose leaderboard is shown: the club's, or one session's. */
type RankingScope = 'club' | 'session';

/** One choice of the scope radio. */
interface RankingScopeOption extends InputRadioOption {
  value: RankingScope;
}

const SCOPE_OPTIONS: RankingScopeOption[] = [
  { value: 'club', label: 'Global (club)' },
  { value: 'session', label: 'Une session' },
];

/** "Ranking" tab of the super-admin training page: the club leaderboard or one session's. */
@Component({
  selector: 'app-training-ranking-tab',
  imports: [InputRadio, InputSelect, Leaderboard],
  templateUrl: './training-ranking-tab.html',
  styleUrl: './training-ranking-tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingRankingTabComponent {
  public readonly ranking = input<Nullable<SuperAdminTrainingRankingResultDto>>(null);
  public readonly isLoading = input<boolean>(false);
  public readonly error = input<Nullable<string>>(null);
  /** Session whose leaderboard is asked for; null for the club one. */
  public readonly sessionId = input<Nullable<string>>(null);
  /** Sessions of the training, to pick one from. */
  public readonly sessions = input<SuperAdminTrainingSessionRowDto[]>([]);

  /** The session to rank, or null for the club. */
  public readonly sessionChange = output<Nullable<string>>();

  public readonly scopeOptions = SCOPE_OPTIONS;
  public readonly scope = computed<RankingScope>(() => (this.sessionId() ? 'session' : 'club'));

  /** Cancelled sessions are left out of every ranking. */
  public readonly sessionOptions = computed<InputSelectOption[]>(() =>
    this.sessions()
      .filter((session) => session.status !== 'CANCELLED')
      .map((session) => ({
        value: session.id,
        label: `${formatShortDate(session.date)} · ${session.code}`,
      })),
  );
  public readonly hasSessions = computed(() => this.sessionOptions().length > 0);

  public readonly table = computed(() => {
    const ranking = this.ranking();
    if (!ranking) return toSessionLeaderboard([]);
    return ranking.scope === 'CLUB'
      ? toClubLeaderboard(ranking.entries)
      : toSessionLeaderboard(ranking.entries);
  });

  public readonly title = computed(() => {
    const ranking = this.ranking();
    return ranking?.scope === 'SESSION'
      ? `Classement de la session ${ranking.sessionCode}`
      : 'Classement du club';
  });

  onScopeChange(value: string): void {
    if (value === 'club') {
      this.sessionChange.emit(null);
      return;
    }
    const first = this.sessionOptions()[0];
    if (first && !this.sessionId()) {
      this.sessionChange.emit(first.value);
    }
  }

  onSessionChange(sessionId: string): void {
    this.sessionChange.emit(sessionId);
  }
}
