import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  viewChild,
} from '@angular/core';
import { Card } from 'src/app/shared/card/card';
import { DragScrollDirective } from 'src/app/shared/drag-scroll/drag-scroll.directive';
import { Icon } from 'src/app/shared/icon/icon';
import { InfoTile } from 'src/app/shared/info-tile/info-tile';
import { TrainingBadge } from 'src/app/shared/training-badge/training-badge';
import {
  TrainingDuoDto,
  TrainingFormPointDto,
  TrainingMemberStatsDto,
} from 'src/app/store/training/training.models';

/** A KPI of the period, shown as an info tile. */
interface StatsTile {
  icon: string;
  label: string;
  value: string;
}

/** One session of the form chart. */
interface FormBar {
  key: string;
  /** Rank in the session (« 1er », « 4e »), null when absent. */
  rank: string | null;
  of: number;
  /** Wins-losses of the session, null when absent. */
  score: string | null;
  /** `dd/MM`. */
  date: string;
  /** Height of the bar, as a percentage: the higher, the better ranked. */
  height: number;
  first: boolean;
  absent: boolean;
  title: string;
}

/** A partner or an opponent, ready to show. */
interface DuoRow {
  memberId: string;
  name: string;
  played: number;
  record: string;
  /** Rounded win rate, 0 to 100. */
  winRate: number;
}

/** A card of partners or of opponents. */
interface DuoCard {
  icon: string;
  title: string;
  description: string;
  nameLabel: string;
  rows: DuoRow[];
}

/** One session played, ready to show. */
interface HistoryRow {
  sessionCode: string;
  /** `YYYY-MM-DD`. */
  day: string;
  /** `dd/MM/yyyy`. */
  date: string;
  /** `dd/MM/yy`, for a phone. */
  shortDate: string;
  played: number;
  record: string;
  goalAverage: string;
  points: number;
  rank: string;
  won: boolean;
}

/** Height of the bar of the last of a session: still visible. */
const LAST_BAR_HEIGHT = 18;

const numberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function ordinal(rank: number): string {
  return rank === 1 ? '1er' : `${rank}e`;
}

/** `YYYY-MM-DD` → `dd/MM` (or `dd/MM/yyyy`). */
function dayLabel(date: string, withYear: boolean): string {
  const [year, month, day] = date.split('-');
  return withYear ? `${day}/${month}/${year}` : `${day}/${month}`;
}

/** `YYYY-MM-DD` → `dd/MM/yy`. */
function shortDayLabel(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year.slice(2)}`;
}

function winRate(wins: number, played: number): number {
  return played > 0 ? Math.round((wins / played) * 100) : 0;
}

function formBar(point: TrainingFormPointDto): FormBar {
  const date = dayLabel(point.date, false);
  if (point.rank === null) {
    return {
      key: point.sessionCode,
      rank: null,
      of: point.of,
      score: null,
      date,
      height: 0,
      first: false,
      absent: true,
      title: `${date} : absent(e)`,
    };
  }
  const height =
    point.of <= 1
      ? 100
      : LAST_BAR_HEIGHT + ((100 - LAST_BAR_HEIGHT) * (point.of - point.rank)) / (point.of - 1);
  return {
    key: point.sessionCode,
    rank: ordinal(point.rank),
    of: point.of,
    score: `${point.wins}-${point.losses}`,
    date,
    height,
    first: point.rank === 1,
    absent: false,
    title: `${date} : ${ordinal(point.rank)} sur ${point.of}, ${point.wins} V ${point.losses} D`,
  };
}

function duoRow(duo: TrainingDuoDto): DuoRow {
  return {
    memberId: duo.memberId,
    name: duo.name,
    played: duo.played,
    record: `${duo.wins}-${duo.played - duo.wins}`,
    winRate: winRate(duo.wins, duo.played),
  };
}

/**
 * Statistics of a training member over a period: KPI tiles, form (rank per session), partners and
 * opponents, badges and the sessions played. Shared by the admin and the player stats pages.
 */
@Component({
  selector: 'app-training-member-stats',
  imports: [Card, DragScrollDirective, Icon, InfoTile, TrainingBadge],
  templateUrl: './training-member-stats.html',
  styleUrls: ['./training-member-stats.scss', './training-member-stats-form.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingMemberStats {
  public readonly stats = input.required<TrainingMemberStatsDto>();
  /** Seen by the member themself: « Mes partenaires », « Mes adversaires ». */
  public readonly forPlayer = input<boolean>(false);

  protected readonly tiles = computed<StatsTile[]>(() => {
    const stats = this.stats();
    const rate = stats.played > 0 ? ` (${winRate(stats.wins, stats.played)} %)` : '';
    const perMatch =
      stats.played > 0 ? ` (${numberFormat.format(stats.points / stats.played)}/m)` : '';
    return [
      {
        icon: 'military_tech',
        label: 'Rang club',
        value: stats.clubRank === null ? '—' : `${ordinal(stats.clubRank)} / ${stats.clubSize}`,
      },
      {
        icon: 'event_available',
        label: 'Séances',
        value: `${stats.sessionsPlayed} / ${stats.sessionsTotal}`,
      },
      { icon: 'sports_score', label: 'Victoires', value: `${stats.wins} / ${stats.played}${rate}` },
      { icon: 'balance', label: 'Goal-average', value: signed(stats.goalAverage) },
      { icon: 'scoreboard', label: 'Pts marqués', value: `${stats.points}${perMatch}` },
      { icon: 'local_fire_department', label: 'Meilleure série', value: `${stats.bestStreak} V` },
    ];
  });

  protected readonly formBars = computed<FormBar[]>(() => this.stats().form.map(formBar));
  protected readonly formHint = computed(
    () =>
      `${this.forPlayer() ? 'Fais' : 'Faites'} glisser le graphique vers la droite pour voir les ` +
      'séances précédentes',
  );
  private readonly formScroll = viewChild<ElementRef<HTMLElement>>('formScroll');

  constructor() {
    // The latest sessions matter most: the chart opens on them, the earlier ones a swipe away.
    afterRenderEffect(() => {
      this.formBars();
      const scroller = this.formScroll()?.nativeElement;
      if (scroller) {
        scroller.scrollLeft = scroller.scrollWidth;
      }
    });
  }

  protected readonly duoCards = computed<DuoCard[]>(() => {
    const stats = this.stats();
    const mine = this.forPlayer();
    return [
      {
        icon: 'handshake',
        title: mine ? 'Mes partenaires' : 'Partenaires',
        description: 'Avec qui le bilan est le meilleur (3 matchs ensemble minimum).',
        nameLabel: 'Partenaire',
        rows: stats.partners.map(duoRow),
      },
      {
        icon: 'swords',
        title: mine ? 'Mes adversaires' : 'Adversaires',
        description: 'Les plus difficiles en premier (3 matchs minimum).',
        nameLabel: 'Adversaire',
        rows: stats.opponents.map(duoRow),
      },
    ];
  });

  protected readonly earnedBadges = computed(
    () => this.stats().badges.filter((badge) => badge.tier >= 0).length,
  );

  protected readonly history = computed<HistoryRow[]>(() =>
    this.stats().history.map((line) => ({
      sessionCode: line.sessionCode,
      day: line.date,
      date: dayLabel(line.date, true),
      shortDate: shortDayLabel(line.date),
      played: line.played,
      record: `${line.wins}-${line.losses}`,
      goalAverage: signed(line.goalAverage),
      points: line.points,
      rank: `${line.rank}/${line.of}`,
      won: line.rank === 1,
    })),
  );
}
