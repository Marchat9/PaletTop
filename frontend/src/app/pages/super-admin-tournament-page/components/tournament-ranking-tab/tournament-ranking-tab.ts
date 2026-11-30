import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  CompetitionMode,
  ScoreCalculation,
} from 'src/app/models/tournament-configuration-detail.model';
import { PlanBracket } from 'src/app/models/tournament-plan.model';
import { SuperAdminTournamentRankingDto } from 'src/app/services/super-admin-tournament.service';
import { BracketChips } from 'src/app/shared/bracket-chips/bracket-chips';
import { Card } from 'src/app/shared/card/card';
import { Leaderboard } from 'src/app/shared/leaderboard/leaderboard';
import { PlanTable } from 'src/app/shared/plan-table/plan-table';
import { toTournamentLeaderboard } from 'src/app/utils/leaderboard.util';

/**
 * "Ranking" tab of the super-admin tournament page: the global ranking and, for a structured
 * tournament, its brackets (read only: the chips and the plan table of the admin form, without the
 * consolation buttons of `app-bracket-panel`).
 */
@Component({
  selector: 'app-tournament-ranking-tab',
  imports: [BracketChips, Card, Leaderboard, PlanTable],
  templateUrl: './tournament-ranking-tab.html',
  styleUrl: './tournament-ranking-tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TournamentRankingTabComponent {
  public readonly ranking = input.required<SuperAdminTournamentRankingDto>();
  public readonly scoreCalculation = input.required<ScoreCalculation>();
  public readonly competitionMode = input.required<CompetitionMode>();

  public readonly table = computed(() =>
    toTournamentLeaderboard(this.ranking().ranking, this.scoreCalculation()),
  );

  /** Only a structured tournament has brackets. */
  public readonly hasBrackets = computed(() => this.competitionMode() === 'standard');
  public readonly plan = computed(() => this.ranking().plan);
  public readonly brackets = computed<PlanBracket[]>(() => this.plan()?.brackets ?? []);
}
