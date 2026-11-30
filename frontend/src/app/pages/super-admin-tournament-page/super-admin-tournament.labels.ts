import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import {
  CompetitionMode,
  ScoreCalculation,
} from 'src/app/models/tournament-configuration-detail.model';
import { StatusPillTone } from 'src/app/shared/status-pill/status-pill';
import {
  competitionModeOptions,
  scoreCalculationOptions,
} from 'src/app/shared/tournament-configuration/tournament-create.data';

/** How a tournament status reads in the super-admin pages: label and pill colour. */
export interface TournamentStatusPresentation {
  label: string;
  tone: StatusPillTone;
}

export const TOURNAMENT_STATUS_PRESENTATION: Record<
  TournamentStatus,
  TournamentStatusPresentation
> = {
  [TournamentStatus.DRAFT]: { label: 'Brouillon', tone: 'draft' },
  [TournamentStatus.ACTIVE]: { label: 'Actif', tone: 'ongoing' },
  [TournamentStatus.FINISHED]: { label: 'Terminé', tone: 'success' },
  [TournamentStatus.CANCELLED]: { label: 'Annulé', tone: 'error' },
};

export function competitionModeLabel(mode: CompetitionMode): string {
  return competitionModeOptions.find((option) => option.value === mode)?.label ?? mode;
}

export function scoreCalculationLabel(calculation: ScoreCalculation): string {
  return (
    scoreCalculationOptions.find((option) => option.value === calculation)?.label ?? calculation
  );
}
