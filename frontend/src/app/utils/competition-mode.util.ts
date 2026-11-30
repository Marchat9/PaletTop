import { CompetitionMode } from 'src/app/models/tournament-configuration-detail.model';
import { competitionModeOptions } from 'src/app/shared/tournament-configuration/tournament-create.data';

/** « Tournoi structuré », « Montantes / Descendantes »…: the label of the creation form. */
export function competitionModeLabel(mode: CompetitionMode): string {
  return competitionModeOptions.find((option) => option.value === mode)?.label ?? mode;
}
