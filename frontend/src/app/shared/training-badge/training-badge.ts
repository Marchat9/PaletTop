import { ChangeDetectionStrategy, Component, computed, input, viewChild } from '@angular/core';
import { MatTooltip } from '@angular/material/tooltip';
import {
  TrainingBadgeDto,
  TrainingBadgeKey,
  TrainingBadgeTier,
} from 'src/app/store/training/training.models';
import { Icon } from '../icon/icon';

export interface TrainingBadgeDefinition {
  name: string;
  /** Material Symbols icon. */
  icon: string;
  /** What the value counts. */
  description: string;
  /** How the value is computed, as the tooltip explains it. */
  rule: string;
}

export const TRAINING_BADGE_DEFINITIONS: Record<TrainingBadgeKey, TrainingBadgeDefinition> = {
  streak: {
    name: 'En feu',
    icon: 'local_fire_department',
    description: "Meilleure série de victoires d'affilée",
    rule: "Meilleure série de victoires consécutives, sur tout l'historique du club. Une défaite remet la série à zéro, mais le record est conservé.",
  },
  king: {
    name: 'Roi de la soirée',
    icon: 'emoji_events',
    description: 'Séances clôturées terminées à la 1re place',
    rule: "Séances clôturées où le classement final place en 1er (une place partagée compte), sur tout l'historique du club. Compté à la clôture de la séance.",
  },
  assiduous: {
    name: 'Fidèle',
    icon: 'event_available',
    description: 'Séances jouées',
    rule: "Séances avec au moins un match joué, sur tout l'historique du club.",
  },
  unbeaten: {
    name: 'Invaincu',
    icon: 'shield',
    description: 'Séance sans défaite (3 matchs min.)',
    rule: "Séances d'au moins 3 matchs sans aucune défaite, sur tout l'historique du club.",
  },
  perfect: {
    name: 'Carton plein',
    icon: 'target',
    description: 'Victoire sans point encaissé',
    rule: "Victoires où l'équipe adverse n'a marqué aucun point, sur tout l'historique du club.",
  },
  duo: {
    name: 'Duo de choc',
    icon: 'handshake',
    description: 'Victoires avec le partenaire le plus gagnant',
    rule: "Victoires cumulées avec le partenaire qui en totalise le plus (un seul partenaire compte), sur tout l'historique du club.",
  },
  social: {
    name: 'Rassembleur',
    icon: 'diversity_3',
    description: 'Partenaires différents',
    rule: "Partenaires différents (membres du club) avec qui un match a été joué, sur tout l'historique du club.",
  },
  marathon: {
    name: 'Marathonien',
    icon: 'sports_score',
    description: 'Matchs joués',
    rule: "Matchs joués et validés, sur tout l'historique du club.",
  },
};

export type TrainingBadgeVariant = 'mini' | 'full';

interface TierView {
  /** Style class: the medal colour. */
  className: 'locked' | 'bronze' | 'silver' | 'gold';
  /** Read by screen readers after the badge name. */
  label: string;
  /** Roman level on the medal, null while locked. */
  level: string | null;
  /** Tier name in the tooltip, null while locked. */
  displayName: 'Bronze' | 'Argent' | 'Or' | null;
}

const TIERS: Record<TrainingBadgeTier, TierView> = {
  [-1]: { className: 'locked', label: 'à débloquer', level: null, displayName: null },
  0: { className: 'bronze', label: 'bronze', level: 'I', displayName: 'Bronze' },
  1: { className: 'silver', label: 'argent', level: 'II', displayName: 'Argent' },
  2: { className: 'gold', label: 'or', level: 'III', displayName: 'Or' },
};

/** Name and level of an earned badge (« Rassembleur II »), as the « Nouveau badge » toast says it. */
export function trainingBadgeTitle(badge: TrainingBadgeDto): string {
  const level = TIERS[badge.tier].level;
  const name = TRAINING_BADGE_DEFINITIONS[badge.key].name;
  return level ? `${name} ${level}` : name;
}

/** What the value is called on the progress line: a record or a total, not a current counter. */
const PROGRESS_LABELS: Record<TrainingBadgeKey, string> = {
  streak: 'Record',
  king: 'Total',
  assiduous: 'Total',
  unbeaten: 'Total',
  perfect: 'Total',
  duo: 'Meilleur duo',
  social: 'Total',
  marathon: 'Total',
};

/** What the badge counts, how, and what is left to reach the next tier (three lines). */
export function trainingBadgeTooltip(badge: TrainingBadgeDto): string {
  const { name, rule } = TRAINING_BADGE_DEFINITIONS[badge.key];
  const { displayName, level } = TIERS[badge.tier];
  const title = displayName ? `${name} · ${displayName} (${level})` : `${name} · À débloquer`;
  const label = PROGRESS_LABELS[badge.key];
  let progress: string;
  if (badge.next === null) {
    progress = `${label} : ${badge.value} · niveau max atteint`;
  } else {
    const verb = displayName ? 'passer' : 'débloquer';
    const nextName = TIERS[(badge.tier + 1) as TrainingBadgeTier].displayName;
    progress = `${label} : ${badge.value} / ${badge.next} pour ${verb} ${nextName}`;
  }
  return [title, rule, progress].join('\n');
}

/**
 * A training badge: a medal in the colour of its tier. `full` adds the name, what it counts and
 * the progress to the next tier (stats pages); `mini` is the medal alone (earned badges in a line).
 * Never shown in ranking tables.
 */
@Component({
  selector: 'app-training-badge',
  imports: [Icon, MatTooltip],
  templateUrl: './training-badge.html',
  styleUrl: './training-badge.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingBadge {
  public readonly badge = input.required<TrainingBadgeDto>();
  public readonly variant = input<TrainingBadgeVariant>('full');

  protected readonly definition = computed(() => TRAINING_BADGE_DEFINITIONS[this.badge().key]);
  protected readonly tier = computed(() => TIERS[this.badge().tier]);
  protected readonly ariaLabel = computed(() => `${this.definition().name} · ${this.tier().label}`);
  protected readonly tooltip = computed(() => trainingBadgeTooltip(this.badge()));
  private readonly tooltipTrigger = viewChild(MatTooltip);

  protected readonly progress = computed(() => {
    const { value, next } = this.badge();
    return next === null ? `${value} · niveau max` : `${value} / ${next}`;
  });

  /**
   * A tap opens the tooltip (Material only opens it on a long press, and then fails to reopen it).
   * A touch outside closes it: the overlay already handles that. With a mouse the hover has
   * opened it, and showing an open tooltip does nothing.
   */
  protected showTooltip(): void {
    this.tooltipTrigger()?.show();
  }
}
