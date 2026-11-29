import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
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
}

export const TRAINING_BADGE_DEFINITIONS: Record<TrainingBadgeKey, TrainingBadgeDefinition> = {
  streak: {
    name: 'En feu',
    icon: 'local_fire_department',
    description: "Victoires d'affilée",
  },
  king: { name: 'Roi de la soirée', icon: 'emoji_events', description: "1er d'une séance" },
  assiduous: { name: 'Fidèle', icon: 'event_available', description: 'Séances jouées' },
  unbeaten: {
    name: 'Invaincu',
    icon: 'shield',
    description: 'Séance sans défaite (3 matchs min.)',
  },
  perfect: { name: 'Carton plein', icon: 'target', description: 'Victoire sans point encaissé' },
  duo: {
    name: 'Duo de choc',
    icon: 'handshake',
    description: 'Victoires avec le même partenaire',
  },
  social: { name: 'Rassembleur', icon: 'diversity_3', description: 'Partenaires différents' },
  marathon: { name: 'Marathonien', icon: 'sports_score', description: 'Matchs joués' },
};

export type TrainingBadgeVariant = 'mini' | 'full';

interface TierView {
  /** Style class: the medal colour. */
  className: 'locked' | 'bronze' | 'silver' | 'gold';
  /** Read by screen readers after the badge name. */
  label: string;
  /** Roman level on the medal, null while locked. */
  level: string | null;
}

const TIERS: Record<TrainingBadgeTier, TierView> = {
  [-1]: { className: 'locked', label: 'à débloquer', level: null },
  0: { className: 'bronze', label: 'bronze', level: 'I' },
  1: { className: 'silver', label: 'argent', level: 'II' },
  2: { className: 'gold', label: 'or', level: 'III' },
};

/** Name and level of an earned badge (« Rassembleur II »), as the « Nouveau badge » toast says it. */
export function trainingBadgeTitle(badge: TrainingBadgeDto): string {
  const level = TIERS[badge.tier].level;
  const name = TRAINING_BADGE_DEFINITIONS[badge.key].name;
  return level ? `${name} ${level}` : name;
}

/**
 * A training badge: a medal in the colour of its tier. `full` adds the name, what it counts and
 * the progress to the next tier (stats pages); `mini` is the medal alone (earned badges in a line).
 * Never shown in ranking tables.
 */
@Component({
  selector: 'app-training-badge',
  imports: [Icon],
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
  protected readonly progress = computed(() => {
    const { value, next } = this.badge();
    return next === null ? `${value} · niveau max` : `${value} / ${next}`;
  });
}
