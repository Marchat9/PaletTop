import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import { TeamConfigEvent } from 'src/app/models/team-config.model';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { PdfExportService } from 'src/app/services/pdf-export.service';
import { CARD_EXPAND_MS, CardCollapsible } from 'src/app/shared/card-collapsible/card-collapsible';
import { Icon } from 'src/app/shared/icon/icon';
import { Notification } from 'src/app/store/app-config/app-config.model';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';
import { Button } from 'src/app/shared/button/button';
import { TeamConfig } from './team-config/team-config';
import { newId } from 'src/app/utils/unique-id.util';
import { registeredTeamsLabel, registrationCapacity } from 'src/app/utils/team-capacity.util';
import { buildTeamListPdf, teamListPdfFileName } from 'src/app/utils/pdf/team-list-pdf.util';

@Component({
  selector: 'app-tournament-team-configuration-card',
  standalone: true,
  imports: [CardCollapsible, TeamConfig, Button, Icon],
  templateUrl: './tournament-team-configuration-card.html',
  styleUrl: './tournament-team-configuration-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TournamentTeamConfigurationCard {
  // ======= Input / Output =======
  public readonly tournament = input<Nullable<TournamentDto>>(null);

  public readonly clubSuggestions = input<string[]>([]);

  public readonly onTeamUpdate = output<TeamConfigEvent>();
  public readonly notification = output<Notification>();
  public readonly clubSearchRequested = output<string>();
  // ==============================

  public readonly isExporting = signal(false);

  private readonly teamConfig = viewChild(TeamConfig);
  private readonly card = viewChild.required(CardCollapsible);
  private readonly pdfExport = inject(PdfExportService);

  /** "Add a team" asked from the next-step card. */
  public startTeamCreation(): void {
    if (this.card().isExpanded()) {
      this.teamConfig()?.startTeamCreation();
      return;
    }
    this.card().expand();
    // A collapsed content is inert and has no height: the field takes the focus and is scrolled to
    // once the card has finished unfolding.
    setTimeout(() => this.teamConfig()?.startTeamCreation(), CARD_EXPAND_MS);
  }

  /** "Import from Excel" asked from the next-step card. */
  public startTeamImport(): void {
    this.teamConfig()?.openImportWizard();
  }

  public readonly hasTeams = computed(() => (this.tournament()?.teams?.length ?? 0) > 0);

  /** « 12 / 16 équipes », or « 12 équipes (cible 16) » when the capacity is only a target. */
  public readonly registeredLabel = computed(() => {
    const tournament = this.tournament();
    return tournament ? registeredTeamsLabel(tournament) : '?';
  });

  // Expanded in draft while the teams stay under 90% of what the tournament accepts (a structured
  // tournament accepts teams above its target).
  public readonly isExpanded = computed(() => {
    const tournamentLimitTeams = registrationCapacity(this.tournament());
    const teamsLength = this.tournament()?.teams?.length ?? 0;
    const tournamentStatus = this.tournament()?.status;

    return (
      tournamentStatus === TournamentStatus.DRAFT &&
      (tournamentLimitTeams === 0 ||
        teamsLength < tournamentLimitTeams - Math.ceil(tournamentLimitTeams / 10))
    );
  });

  /** Downloads the team list as an A4 PDF (header, codes and join QR codes). */
  public async downloadTeamList(): Promise<void> {
    const tournament = this.tournament();
    if (!tournament || this.isExporting()) {
      return;
    }

    this.isExporting.set(true);
    try {
      await this.pdfExport.download(
        buildTeamListPdf(tournament, window.location.origin),
        teamListPdfFileName(tournament),
      );
    } catch {
      this.emitExportErrorNotification();
    } finally {
      this.isExporting.set(false);
    }
  }

  private emitExportErrorNotification(): void {
    this.notification.emit({
      id: newId(),
      message: "La liste des équipes n'a pas pu être générée. Réessayez.",
      typeIcon: 'warning',
      type: 'Téléchargement',
      createdAt: Date.now(),
    });
  }
}
