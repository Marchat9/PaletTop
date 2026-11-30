import { Dialog } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { first } from 'rxjs';
import { ConfirmationPopupComponent } from 'src/app/modales/confirmation-popup/confirmation-popup';
import {
  ClubMergePopupData,
  SuperAdminClubMergePopupComponent,
} from 'src/app/modales/super-admin-club-merge-popup/super-admin-club-merge-popup';
import { SuperAdminClubRenamePopupComponent } from 'src/app/modales/super-admin-club-rename-popup/super-admin-club-rename-popup';
import { SuperAdminTournamentDeletePopupComponent } from 'src/app/modales/super-admin-tournament-delete-popup/super-admin-tournament-delete-popup';
import { SuperAdminPasswordResetPopupComponent } from 'src/app/modales/super-admin-password-reset-popup/super-admin-password-reset-popup';
import { SuperAdminTournamentStatusPopupComponent } from 'src/app/modales/super-admin-tournament-status-popup/super-admin-tournament-status-popup';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { SuperAdminClubSummaryDto } from 'src/app/services/super-admin-club.service';
import { SuperAdminLiveItemDto } from 'src/app/services/super-admin-dashboard.service';
import { SuperAdminTournamentSummaryDto } from 'src/app/services/super-admin-tournament.service';
import { SuperAdminTrainingSummaryDto } from 'src/app/services/super-admin-training.service';
import { Button } from 'src/app/shared/button/button';
import { MetricTileComponent } from 'src/app/shared/metric-tile/metric-tile';
import { AppSettingKey } from 'src/app/models/app-setting.model';
import {
  loadSuperAdminSettings,
  resetSetting,
  updateSetting,
} from 'src/app/store/app-settings/app-settings.actions';
import {
  selectAppSettingDetails,
  selectSavingAppSettingKey,
} from 'src/app/store/app-settings/app-settings.selectors';
import { loadMetrics } from 'src/app/store/metrics/metrics.actions';
import { selectMetrics } from 'src/app/store/metrics/metrics.selectors';
import {
  deleteSuperAdminClubs,
  searchSuperAdminClubs,
  SuperAdminClubSearchCriteria,
} from 'src/app/store/superadmin-clubs/superadmin-clubs.actions';
import { selectSuperAdminClubsList } from 'src/app/store/superadmin-clubs/superadmin-clubs.selectors';
import { loadSuperAdminDashboard } from 'src/app/store/superadmin-dashboard/superadmin-dashboard.actions';
import { selectSuperAdminDashboard } from 'src/app/store/superadmin-dashboard/superadmin-dashboard.selectors';
import {
  deleteSuperAdminTournaments,
  searchSuperAdminTournaments,
  SuperAdminTournamentSearchCriteria,
} from 'src/app/store/superadmin-tournaments/superadmin-tournaments.actions';
import { selectSuperAdminTournamentsList } from 'src/app/store/superadmin-tournaments/superadmin-tournaments.selectors';
import {
  deleteSuperAdminTrainings,
  searchSuperAdminTrainings,
  SuperAdminTrainingSearchCriteria,
} from 'src/app/store/superadmin-trainings/superadmin-trainings.actions';
import { selectSuperAdminTrainingsList } from 'src/app/store/superadmin-trainings/superadmin-trainings.selectors';
import { clearSuperAdminSession } from 'src/app/store/superadmin/superadmin.actions';
import { selectSuperAdminPassword } from 'src/app/store/superadmin/superadmin.selectors';
import { isNavigatingWithinSuperAdmin } from 'src/app/utils/super-admin-session.util';
import { SuperAdminClubTableComponent } from './components/super-admin-club-table/super-admin-club-table';
import { SuperAdminLiveBannerComponent } from './components/super-admin-live-banner/super-admin-live-banner';
import {
  AppSettingChange,
  SuperAdminSettingsComponent,
} from './components/super-admin-settings/super-admin-settings';
import { SuperAdminTournamentTableComponent } from './components/super-admin-tournament-table/super-admin-tournament-table';
import { SuperAdminTrainingTableComponent } from './components/super-admin-training-table/super-admin-training-table';

const DIALOG_OPTIONS = {
  panelClass: 'dialog-panel',
  backdropClass: 'dialog-backdrop-light',
} as const;

@Component({
  selector: 'app-super-admin-page',
  imports: [
    Button,
    MetricTileComponent,
    SuperAdminClubTableComponent,
    SuperAdminLiveBannerComponent,
    SuperAdminSettingsComponent,
    SuperAdminTournamentTableComponent,
    SuperAdminTrainingTableComponent,
  ],
  templateUrl: './super-admin-page.html',
  styleUrl: './super-admin-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperAdminPageComponent implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly dialog = inject(Dialog);
  private readonly router = inject(Router);

  public readonly metrics = this.store.selectSignal(selectMetrics);
  public readonly dashboard = this.store.selectSignal(selectSuperAdminDashboard);
  /** All-time figures of the dashboard, « — » until they are loaded. */
  public readonly matchesPlayed = computed(() => `${this.dashboard().data?.matchesPlayed ?? '—'}`);
  public readonly participations = computed(
    () => `${this.dashboard().data?.distinctPlayers ?? '—'}`,
  );
  public readonly staleTournaments = computed(
    () => `${this.dashboard().data?.staleTournaments ?? '—'}`,
  );
  public readonly tournaments = this.store.selectSignal(selectSuperAdminTournamentsList);
  public readonly trainings = this.store.selectSignal(selectSuperAdminTrainingsList);
  public readonly clubs = this.store.selectSignal(selectSuperAdminClubsList);
  public readonly appSettings = this.store.selectSignal(selectAppSettingDetails);
  public readonly savingSettingKey = this.store.selectSignal(selectSavingAppSettingKey);

  // Template references TournamentStatus.ACTIVE/.DRAFT/.FINISHED directly (not
  // string literals like 'ACTIVE') — TypeScript string enums are nominal types,
  // so a bare string literal isn't assignable to a TournamentStatus-typed
  // parameter even when the runtime value matches.
  readonly TournamentStatus = TournamentStatus;

  constructor() {
    if (this.store.selectSignal(selectSuperAdminPassword)() === null) {
      this.router.navigate(['/']);
    }
  }

  ngOnInit(): void {
    this.refresh();
  }

  ngOnDestroy(): void {
    // A super-admin detail page still needs the password: only leaving the area wipes it.
    if (!isNavigatingWithinSuperAdmin(this.router)) {
      this.store.dispatch(clearSuperAdminSession());
    }
  }

  refresh(): void {
    this.store.dispatch(loadMetrics());
    this.store.dispatch(loadSuperAdminDashboard());
    this.store.dispatch(searchSuperAdminTournaments({ criteria: this.tournaments().criteria }));
    this.store.dispatch(searchSuperAdminTrainings({ criteria: this.trainings().criteria }));
    this.store.dispatch(searchSuperAdminClubs({ criteria: this.clubs().criteria }));
    this.store.dispatch(loadSuperAdminSettings());
  }

  /** Opens the super-admin page of a live tournament, or of the training of a live session. */
  onLiveItemSelected(item: SuperAdminLiveItemDto): void {
    if (item.kind === 'TOURNAMENT') {
      void this.router.navigate(['/super-admin/tournament', item.id]);
    } else if (item.trainingId) {
      void this.router.navigate(['/super-admin/training', item.trainingId]);
    }
  }

  onSettingSave({ key, value }: AppSettingChange): void {
    this.store.dispatch(updateSetting({ key, value }));
  }

  onSettingReset(key: AppSettingKey): void {
    this.dialog
      .open<boolean>(ConfirmationPopupComponent, {
        data: {
          title: 'Réinitialiser le paramètre',
          message:
            "Revenir à la valeur de la variable d'environnement, ou à défaut à la valeur par défaut ?",
          confirmLabel: 'Réinitialiser',
        },
        ...DIALOG_OPTIONS,
      })
      .closed.pipe(first())
      .subscribe((confirmed) => {
        if (confirmed) {
          this.store.dispatch(resetSetting({ key }));
        }
      });
  }

  onStatTileClick(status: TournamentStatus): void {
    this.store.dispatch(
      searchSuperAdminTournaments({
        criteria: { ...this.tournaments().criteria, status, page: 1 },
      }),
    );
  }

  onTournamentSearch(criteria: SuperAdminTournamentSearchCriteria): void {
    this.store.dispatch(searchSuperAdminTournaments({ criteria }));
  }

  onTournamentDetailRequested(id: string): void {
    void this.router.navigate(['/super-admin/tournament', id]);
  }

  onTournamentPasswordResetRequested(tournament: SuperAdminTournamentSummaryDto): void {
    this.dialog.open(SuperAdminPasswordResetPopupComponent, {
      data: {
        kind: 'tournament',
        id: tournament.id,
        code: tournament.code,
        name: tournament.name,
      },
      ...DIALOG_OPTIONS,
    });
  }

  onTournamentDeleteOneRequested(tournament: SuperAdminTournamentSummaryDto): void {
    if (tournament.status === TournamentStatus.ACTIVE) {
      this.dialog.open(SuperAdminTournamentDeletePopupComponent, {
        data: { id: tournament.id, code: tournament.code, name: tournament.name },
        ...DIALOG_OPTIONS,
      });
      return;
    }

    this.dialog
      .open<boolean>(ConfirmationPopupComponent, {
        data: {
          title: 'Supprimer le tournoi',
          message: `Supprimer "${tournament.name}" (${tournament.code}) ? Cette action est irréversible.`,
          confirmLabel: 'Supprimer',
        },
        ...DIALOG_OPTIONS,
      })
      .closed.pipe(first())
      .subscribe((confirmed) => {
        if (confirmed) {
          this.store.dispatch(deleteSuperAdminTournaments({ ids: [tournament.id] }));
        }
      });
  }

  onTournamentDeleteSelectionRequested(ids: string[]): void {
    const hasActive = this.tournaments().items.some(
      (item) => ids.includes(item.id) && item.status === TournamentStatus.ACTIVE,
    );

    this.dialog
      .open<boolean>(ConfirmationPopupComponent, {
        data: {
          title: 'Supprimer la sélection',
          message: hasActive
            ? `Supprimer les ${ids.length} tournois sélectionnés, dont au moins un tournoi actif ? Cette action est irréversible.`
            : `Supprimer les ${ids.length} tournois sélectionnés ? Cette action est irréversible.`,
          confirmLabel: 'Supprimer',
        },
        ...DIALOG_OPTIONS,
      })
      .closed.pipe(first())
      .subscribe((confirmed) => {
        if (confirmed) {
          this.store.dispatch(deleteSuperAdminTournaments({ ids }));
        }
      });
  }

  onTournamentStatusChangeRequested(ids: string[]): void {
    this.dialog.open<boolean>(SuperAdminTournamentStatusPopupComponent, {
      data: { ids },
      ...DIALOG_OPTIONS,
    });
  }

  onTrainingSearch(criteria: SuperAdminTrainingSearchCriteria): void {
    this.store.dispatch(searchSuperAdminTrainings({ criteria }));
  }

  onTrainingDetailRequested(id: string): void {
    void this.router.navigate(['/super-admin/training', id]);
  }

  onTrainingPasswordResetRequested(training: SuperAdminTrainingSummaryDto): void {
    this.dialog.open(SuperAdminPasswordResetPopupComponent, {
      data: { kind: 'training', id: training.id, code: training.code, name: training.name },
      ...DIALOG_OPTIONS,
    });
  }

  onTrainingDeleteOneRequested(training: SuperAdminTrainingSummaryDto): void {
    this.confirmTrainingDelete(
      "Supprimer l'entraînement",
      `Supprimer "${training.name}" (${training.code}) et toutes ses sessions ? Cette action est irréversible.`,
      [training.id],
    );
  }

  onTrainingDeleteSelectionRequested(ids: string[]): void {
    this.confirmTrainingDelete(
      'Supprimer la sélection',
      `Supprimer les ${ids.length} entraînements sélectionnés et toutes leurs sessions ? Cette action est irréversible.`,
      ids,
    );
  }

  private confirmTrainingDelete(title: string, message: string, ids: string[]): void {
    this.dialog
      .open<boolean>(ConfirmationPopupComponent, {
        data: { title, message, confirmLabel: 'Supprimer' },
        ...DIALOG_OPTIONS,
      })
      .closed.pipe(first())
      .subscribe((confirmed) => {
        if (confirmed) {
          this.store.dispatch(deleteSuperAdminTrainings({ ids }));
        }
      });
  }

  onClubSearch(criteria: SuperAdminClubSearchCriteria): void {
    this.store.dispatch(searchSuperAdminClubs({ criteria }));
  }

  onClubRenameRequested(club: SuperAdminClubSummaryDto): void {
    this.dialog.open(SuperAdminClubRenamePopupComponent, {
      data: { id: club.id, name: club.name },
      ...DIALOG_OPTIONS,
    });
  }

  onClubMergeRequested(ids: string[]): void {
    const [first, second] = ids.map((id) => this.clubs().items.find((club) => club.id === id));
    if (ids.length !== 2 || !first || !second) return;

    const data: ClubMergePopupData = { first, second };
    this.dialog.open(SuperAdminClubMergePopupComponent, { data, ...DIALOG_OPTIONS });
  }

  onClubDeleteOneRequested(club: SuperAdminClubSummaryDto): void {
    const message =
      club.playersCount > 0
        ? `Supprimer "${club.name}" ? ${club.playersCount} joueur(s) actuellement rattachés seront dissociés du club (pas supprimés).`
        : `Supprimer "${club.name}" ? Aucun joueur n'y est rattaché.`;

    this.dialog
      .open<boolean>(ConfirmationPopupComponent, {
        data: { title: 'Supprimer le club', message, confirmLabel: 'Supprimer' },
        ...DIALOG_OPTIONS,
      })
      .closed.pipe(first())
      .subscribe((confirmed) => {
        if (confirmed) {
          this.store.dispatch(deleteSuperAdminClubs({ ids: [club.id] }));
        }
      });
  }

  onClubDeleteSelectionRequested(ids: string[]): void {
    this.dialog
      .open<boolean>(ConfirmationPopupComponent, {
        data: {
          title: 'Supprimer la sélection',
          message: `Supprimer les ${ids.length} clubs sélectionnés ? Les joueurs rattachés seront dissociés, pas supprimés.`,
          confirmLabel: 'Supprimer',
        },
        ...DIALOG_OPTIONS,
      })
      .closed.pipe(first())
      .subscribe((confirmed) => {
        if (confirmed) {
          this.store.dispatch(deleteSuperAdminClubs({ ids }));
        }
      });
  }
}
