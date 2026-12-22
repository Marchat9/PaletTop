import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatTooltip } from '@angular/material/tooltip';
import { Nullable } from 'src/app/models/nullable.model';
import { Button } from 'src/app/shared/button/button';
import { Icon } from 'src/app/shared/icon/icon';
import { TrainingMemberStatsDto } from 'src/app/store/training/training.models';
import {
  bestSessionRank,
  ClubGoal,
  clubFormDots,
  FORM_LENGTH,
  clubGoal,
  FormDot,
} from 'src/app/utils/club-hero.util';
import { ordinal } from 'src/app/utils/ordinal.util';

interface HeroFormDot {
  key: number;
  kind: FormDot;
  symbol: string;
  title: string;
}

interface HeroGoal {
  sentence: string;
  /** Width of the bar, 0 to 100. */
  percent: number;
  /** What the bar measures, for its tooltip. */
  tooltip: string;
}

interface HeroFigure {
  label: string;
  value: string;
  detail: string;
}

const FORM_SYMBOLS: Record<FormDot, string> = { win: 'V', loss: 'D', draw: '=', absent: '-' };
const FORM_TITLES: Record<FormDot, string> = {
  win: 'Séance gagnée',
  loss: 'Séance perdue',
  draw: 'Séance à égalité',
  absent: 'Absent(e)',
};

/** What the form of the header shows, as its tooltip explains it. */
const FORM_TOOLTIP = `Vos ${FORM_LENGTH} dernières séances du club, de la plus ancienne à la plus récente. V : plus de victoires que de défaites, D : plus de défaites que de victoires, = : autant des deux, - : vous n'y étiez pas.`;

/** Shown from this many wins in a row. */
const MIN_STREAK = 2;

const percentFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

function plural(count: number, singular: string, many: string): string {
  return `${count} ${count > 1 ? many : singular}`;
}

function goalSentence(goal: ClubGoal): string {
  const target = ordinal(goal.targetRank);
  switch (goal.kind) {
    case 'catch-up':
      return `Plus que ${plural(goal.winsGap, 'victoire', 'victoires')} pour passer ${target}`;
    case 'goal-average':
      // Same wins and goal average: only the points scored keep them ahead.
      return goal.pointsGap <= 0
        ? `À égalité avec le ${target} : marquez plus de points pour passer devant`
        : `Plus que ${plural(goal.pointsGap, "point d'écart", "points d'écart")} pour passer ${target}`;
    case 'lead':
      return goal.winsGap === 0
        ? `À égalité de victoires avec le ${target}, devant au goal-average`
        : `${plural(goal.winsGap, 'victoire', 'victoires')} d'avance sur le ${target}`;
  }
}

/** How the bar is filled, with the figures of the player and of the one aimed at. */
function goalTooltip(goal: ClubGoal, wins: number, targetWins: number): string {
  const target = ordinal(goal.targetRank);
  const figures = `vous en avez ${wins}, le ${target} en a ${targetWins}`;
  switch (goal.kind) {
    case 'catch-up':
      return `La barre compare vos victoires à celles du ${target} : ${figures}. Elle est pleine quand vous l'avez rattrapé.`;
    case 'goal-average':
      if (goal.pointsGap <= 0) {
        return `Vous avez autant de victoires (${wins}) et le même goal-average que le ${target} : il vous devance aux points marqués.`;
      }
      return `Vous avez autant de victoires que le ${target} (${wins}). Il vous départage au goal-average, la différence entre points marqués et encaissés : il vous en manque ${goal.pointsGap}.`;
    case 'lead':
      return `Vous êtes 1er. La barre compare vos victoires à celles du ${target} : ${figures}.`;
  }
}

/** The top of the player's club page: who they are, where they stand and what to aim for. */
@Component({
  selector: 'app-training-club-hero',
  imports: [Button, Icon, MatTooltip],
  templateUrl: './training-club-hero.html',
  styleUrl: './training-club-hero.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingClubHero {
  public readonly clubName = input.required<string>();
  public readonly memberName = input.required<string>();
  public readonly stats = input<Nullable<TrainingMemberStatsDto>>(null);

  public readonly openStats = output<void>();

  protected readonly formTooltip = FORM_TOOLTIP;

  public readonly initial = computed(() =>
    (Array.from(this.memberName().trim())[0] ?? '').toUpperCase(),
  );

  public readonly rankLabel = computed(() => {
    const stats = this.stats();
    if (!stats || stats.clubRank === null) {
      return '-';
    }
    const season = stats.season ? ` · ${stats.season.name}` : '';
    return `${ordinal(stats.clubRank)} sur ${stats.clubSize}${season}`;
  });

  public readonly goal = computed<Nullable<HeroGoal>>(() => {
    const stats = this.stats();
    const goal = stats ? clubGoal(stats) : null;
    const target = stats?.clubTarget;
    if (!stats || !goal || !target) {
      return null;
    }
    return {
      sentence: goalSentence(goal),
      percent: Math.round(goal.progress * 100),
      tooltip: goalTooltip(goal, stats.wins, target.wins),
    };
  });

  public readonly formDots = computed<HeroFormDot[]>(() =>
    clubFormDots(this.stats()?.form ?? []).map((kind, index) => ({
      key: index,
      kind,
      symbol: FORM_SYMBOLS[kind],
      title: FORM_TITLES[kind],
    })),
  );

  public readonly streak = computed(() => {
    const streak = this.stats()?.currentStreak ?? 0;
    return streak >= MIN_STREAK ? streak : null;
  });

  public readonly figures = computed<HeroFigure[]>(() => {
    const stats = this.stats();
    if (!stats) {
      return [];
    }
    const matches = stats.wins + stats.losses;
    const best = bestSessionRank(stats.history);
    return [
      {
        label: 'Séances jouées',
        value: String(stats.sessionsPlayed),
        detail: `sur ${stats.sessionsTotal}`,
      },
      {
        label: 'Victoires',
        value: matches ? `${percentFormat.format((stats.wins / matches) * 100)} %` : '-',
        detail: `${stats.wins} sur ${matches} matchs`,
      },
      {
        label: 'Écart de points',
        value: stats.goalAverage > 0 ? `+${stats.goalAverage}` : String(stats.goalAverage),
        detail: 'marqués - encaissés',
      },
      {
        label: 'Meilleure place',
        value: best === null ? '-' : ordinal(best),
        detail: 'en séance',
      },
    ];
  });
}
