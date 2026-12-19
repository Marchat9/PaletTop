import {
  TrainingFormPointDto,
  TrainingMemberStatsDto,
  TrainingSessionLineDto,
} from '../store/training/training.models';

/** How a recent session went for the player; `draw` is as many wins as losses. */
export type FormDot = 'win' | 'loss' | 'draw' | 'absent';

/** Sessions shown in the form of the header. */
export const FORM_LENGTH = 5;

/** The last `count` sessions of the form, oldest first. */
export function clubFormDots(form: TrainingFormPointDto[], count = FORM_LENGTH): FormDot[] {
  return form.slice(-count).map((point): FormDot => {
    if (point.rank === null) {
      return 'absent';
    }
    if (point.wins === point.losses) {
      return 'draw';
    }
    return point.wins > point.losses ? 'win' : 'loss';
  });
}

/** What stands between the player and the next rank (or what they keep when first). */
export interface ClubGoal {
  kind: 'catch-up' | 'goal-average' | 'lead';
  /** Rank of the player aimed at (below the player for the `lead`). */
  targetRank: number;
  /** Wins to catch up with, or the lead in wins for the `lead`. */
  winsGap: number;
  /** Points of goal average to catch up with, only for the `goal-average` kind. */
  pointsGap: number;
  /** Wins over the target's wins, between 0 and 1. */
  progress: number;
}

export function clubGoal(stats: TrainingMemberStatsDto): ClubGoal | null {
  const target = stats.clubTarget;
  if (stats.clubRank === null || !target) {
    return null;
  }
  const progress = target.wins === 0 ? 1 : Math.min(1, stats.wins / target.wins);
  if (stats.clubRank === 1) {
    return {
      kind: 'lead',
      targetRank: target.rank,
      winsGap: stats.wins - target.wins,
      pointsGap: 0,
      progress,
    };
  }
  const winsGap = target.wins - stats.wins;
  if (winsGap > 0) {
    return { kind: 'catch-up', targetRank: target.rank, winsGap, pointsGap: 0, progress };
  }
  return {
    kind: 'goal-average',
    targetRank: target.rank,
    winsGap: 0,
    pointsGap: target.goalAverage - stats.goalAverage,
    progress,
  };
}

/** The best place the player took in a session, null without any session. */
export function bestSessionRank(history: TrainingSessionLineDto[]): number | null {
  return history.length ? Math.min(...history.map((line) => line.rank)) : null;
}
