import { normalizeCode } from 'src/app/utils/code-format.util';
import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Overlay } from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
  DestroyRef,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import {
  ConfirmationData,
  ConfirmationPopupComponent,
} from 'src/app/modales/confirmation-popup/confirmation-popup';
import { disconnectTrainingAdministrator } from 'src/app/store/training/training.actions';
import {
  addTrainingMember,
  connectTrainingAdministrator,
  removeTrainingMember,
} from 'src/app/store/training/training.admin.actions';
import { loadTrainingSessions } from 'src/app/store/training/training.session.actions';
import {
  loadClubRanking,
  resumeAutomaticSeasons,
  startManualSeason,
} from 'src/app/store/training/training.stats.actions';
import {
  selectAddTrainingMemberLoading,
  selectClubRanking,
  selectClubRankingLoading,
  selectCurrentTrainingAdminInformations,
  selectCurrentTrainingData,
  selectCurrentTrainingIsLoading,
  selectManageSeasonError,
  selectManageSeasonLoading,
  selectTrainingSessions,
  selectTrainingSessionsIsLoading,
} from 'src/app/store/training/training.selectors';
import { TrainingMemberDto } from 'src/app/store/training/training.models';
import {
  EditTrainingMemberPopup,
  EditTrainingMemberPopupData,
  EditTrainingMemberPopupResult,
} from 'src/app/modales/edit-training-member-popup/edit-training-member-popup';
import {
  EditTrainingPopup,
  EditTrainingPopupData,
} from 'src/app/modales/edit-training-popup/edit-training-popup';
import {
  ManageTrainingSeasonData,
  ManageTrainingSeasonPopup,
  ManageTrainingSeasonRequest,
} from 'src/app/modales/manage-training-season-popup/manage-training-season-popup';
import { PdfExportService } from 'src/app/services/pdf-export.service';
import { addNotification } from 'src/app/store/app-config/app-config.actions';
import { clubRankingCsv, downloadTextFile } from 'src/app/utils/csv.util';
import { LEADERBOARD_MOBILE_QUERY } from 'src/app/utils/leaderboard-dialog.util';
import { parisDay } from 'src/app/utils/paris-date.util';
import {
  buildClubRankingPdf,
  clubRankingFileName,
  clubRankingSeasonName,
} from 'src/app/utils/pdf/training-ranking-pdf.util';
import { resumedAutomaticSeasonName } from 'src/app/utils/training-season.util';
import { newId } from 'src/app/utils/unique-id.util';
import { TrainingClubRankingCard } from './components/training-club-ranking-card/training-club-ranking-card';
import { TrainingHeader } from './components/training-header/training-header';
import { TrainingRosterCard } from './components/training-roster-card/training-roster-card';
import { TrainingSessionList } from './components/training-session-list/training-session-list';

@Component({
  selector: 'app-admin-training-page',
  imports: [TrainingHeader, TrainingSessionList, TrainingClubRankingCard, TrainingRosterCard],
  templateUrl: './admin-training-page.html',
  styleUrl: './admin-training-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminTrainingPage implements OnInit {
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly overlay = inject(Overlay);
  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly dialog = inject(Dialog);
  private readonly pdfExport = inject(PdfExportService);

  public readonly trainingCode = signal<string | null>(null);

  // Plain non-reactive field: a guard living in a signal would re-run the effect.
  private sessionsRequestedFor: string | null = null;

  // Selects
  public readonly training = this.store.selectSignal(selectCurrentTrainingData);
  public readonly sessions = this.store.selectSignal(selectTrainingSessions);
  public readonly sessionsLoading = this.store.selectSignal(selectTrainingSessionsIsLoading);
  public readonly addMemberLoading = this.store.selectSignal(selectAddTrainingMemberLoading);
  private readonly adminSession = this.store.selectSignal(selectCurrentTrainingAdminInformations);
  private readonly trainingIsLoading = this.store.selectSignal(selectCurrentTrainingIsLoading);
  public readonly clubRanking = this.store.selectSignal(selectClubRanking);
  public readonly clubRankingLoading = this.store.selectSignal(selectClubRankingLoading);

  public readonly isPdfExporting = signal(false);

  // Season popup: open until its request goes through, a refusal shown inside it.
  private readonly manageSeasonLoading = this.store.selectSignal(selectManageSeasonLoading);
  private readonly manageSeasonError = this.store.selectSignal(selectManageSeasonError);
  private seasonDialogRef: DialogRef<void, ManageTrainingSeasonPopup> | null = null;
  /** A request sent from the open popup; the store has not answered it yet if loading. */
  private readonly seasonRequestSent = signal(false);
  /** Plain field: set once the request is seen loading, so a stale idle state cannot close. */
  private seasonRequestSeenLoading = false;
  /** Only the refusal of a request sent from the popup on screen, not one left from before. */
  private readonly seasonRequestError = computed(() =>
    this.seasonRequestSent() ? (this.manageSeasonError() ?? null) : null,
  );

  // Compute
  public readonly trainingLoading = computed(() => !this.training() && this.trainingIsLoading());
  private readonly adminPassword = computed(() => this.adminSession()?.password ?? null);
  // Most recent date, whatever the order of the list (a session can be created for a past date).
  public readonly lastSessionDate = computed(
    () =>
      this.sessions()
        .map((session) => session.date)
        .sort()
        .at(-1) ?? null,
  );

  constructor() {
    // Connects as soon as the code from the URL and the stored password are both known.
    effect(() => {
      const code = this.trainingCode();
      const password = this.adminPassword();
      const currentTrainingCode = this.training()?.code;

      if (!code || !password || currentTrainingCode === code) {
        return;
      }

      this.store.dispatch(connectTrainingAdministrator({ code, password }));
    });

    // With no data and no loading in flight, the admin session is lost.
    effect(() => {
      if (!this.training() && !this.trainingLoading()) {
        this.reconnectAsAdmin();
      }
    });

    // Sessions and the club ranking do not come with the group: dedicated calls are needed once
    // connected. The guard avoids replaying them every time the group is replaced in memory, which
    // happens after each member added or removed.
    effect(() => {
      const code = this.training()?.code;
      if (!code || this.sessionsRequestedFor === code) {
        return;
      }

      this.sessionsRequestedFor = code;
      this.store.dispatch(loadTrainingSessions({ trainingCode: code }));
      this.store.dispatch(loadClubRanking({}));
    });

    // The season popup closes once its request went through; a refusal keeps it open, shown in it.
    effect(() => {
      const loading = this.manageSeasonLoading();
      const error = this.manageSeasonError();
      if (!this.seasonRequestSent()) {
        return;
      }
      if (loading) {
        this.seasonRequestSeenLoading = true;
        return;
      }
      if (this.seasonRequestSeenLoading && !error) {
        untracked(() => this.seasonDialogRef?.close());
      }
    });
  }

  ngOnInit(): void {
    this.activatedRoute.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const code = params.get('trainingCode');
      if (code) {
        // Normalized like the stored code: otherwise "abc" never equals the loaded "ABC" and the
        // connection effect fires again on every response.
        this.trainingCode.set(normalizeCode(code));
      } else {
        this.reconnectAsAdmin();
      }
    });
  }

  // ========= Actions =========

  public disconnect(): void {
    // Leave the page first: cleared while still on screen, the session makes the page ask for the
    // admin login again, and that navigation won over the one to the home page.
    void this.router
      .navigate(['/accueil'])
      .then(() => this.store.dispatch(disconnectTrainingAdministrator()));
  }

  public openEdit(): void {
    const training = this.training();
    if (!training) {
      return;
    }
    this.dialog.open<void, EditTrainingPopupData>(EditTrainingPopup, {
      data: { code: training.code, name: training.name, description: training.description },
      panelClass: 'dialog-panel',
      backdropClass: 'dialog-backdrop-light',
      disableClose: false,
    });
  }

  private reconnectAsAdmin(): void {
    this.store.dispatch(disconnectTrainingAdministrator());
    this.router.navigate(['/admin/training']);
  }

  public openSession(sessionCode: string): void {
    const trainingCode = this.training()?.code;
    if (!trainingCode) {
      return;
    }
    this.router.navigate([`/admin/training/${trainingCode}/session/${sessionCode}`]);
  }

  public createSession(): void {
    const trainingCode = this.training()?.code;
    if (!trainingCode) {
      return;
    }
    this.router.navigate([`/admin/training/${trainingCode}/session-creation`]);
  }

  // ========= Club ranking =========

  public changeSeason(seasonId: string): void {
    this.store.dispatch(loadClubRanking({ seasonId }));
  }

  /** Downloads the club ranking of the period shown as an A4 PDF. */
  public async exportClubRankingPdf(): Promise<void> {
    const training = this.training();
    const ranking = this.clubRanking();
    if (!training || !ranking || this.isPdfExporting()) {
      return;
    }

    this.isPdfExporting.set(true);
    try {
      await this.pdfExport.download(
        buildClubRankingPdf(training.name, ranking),
        clubRankingFileName(training.name, clubRankingSeasonName(ranking), 'pdf'),
      );
    } catch {
      this.store.dispatch(
        addNotification({
          notification: {
            id: newId(),
            message: "Le classement n'a pas pu être généré. Réessayez.",
            typeIcon: 'warning',
            type: 'Téléchargement',
            createdAt: Date.now(),
          },
        }),
      );
    } finally {
      this.isPdfExporting.set(false);
    }
  }

  public exportClubRankingCsv(): void {
    const training = this.training();
    const ranking = this.clubRanking();
    if (!training || !ranking) {
      return;
    }
    const file = clubRankingCsv(training.name, ranking);
    downloadTextFile(file.fileName, file.content, 'text/csv;charset=utf-8');
  }

  public openSeasonSettings(): void {
    const ranking = this.clubRanking();
    const current = ranking?.seasons[0];
    if (!ranking || !current) {
      return;
    }

    const today = parisDay(new Date());
    this.seasonRequestSent.set(false);
    this.seasonRequestSeenLoading = false;
    const dialogRef = this.dialog.open<void, ManageTrainingSeasonData, ManageTrainingSeasonPopup>(
      ManageTrainingSeasonPopup,
      {
        data: {
          automatic: ranking.automatic,
          current,
          seasons: ranking.seasons,
          today,
          resumedSeasonName: resumedAutomaticSeasonName(ranking.seasons, today),
          loading: this.manageSeasonLoading,
          error: this.seasonRequestError,
        },
        panelClass: 'dialog-panel',
        backdropClass: 'dialog-backdrop-light',
        disableClose: false,
      },
    );
    this.seasonDialogRef = dialogRef;
    dialogRef.componentInstance?.seasonRequested.subscribe((request) =>
      this.sendSeasonRequest(request),
    );
    dialogRef.closed.subscribe(() => {
      if (this.seasonDialogRef === dialogRef) {
        this.seasonDialogRef = null;
        this.seasonRequestSent.set(false);
      }
    });
  }

  private sendSeasonRequest(request: ManageTrainingSeasonRequest): void {
    this.seasonRequestSeenLoading = false;
    this.seasonRequestSent.set(true);
    if (request.kind === 'manual') {
      this.store.dispatch(startManualSeason({ input: request.input }));
    } else {
      this.store.dispatch(resumeAutomaticSeasons());
    }
  }

  /** Statistics of a member; without one, of the first of the ranking. */
  public openMemberStats(memberId: string | null): void {
    const trainingCode = this.training()?.code;
    const target = memberId ?? this.clubRanking()?.entries[0]?.memberId;
    if (!trainingCode || !target) {
      return;
    }
    // The period shown goes along: the stats open on the same one.
    this.router.navigate([`/admin/training/${trainingCode}/stats/${target}`], {
      queryParams: { seasonId: this.clubRanking()?.seasonId },
    });
  }

  // ========= Members =========

  public addMember(name: string): void {
    const code = this.training()?.code;
    if (!code) {
      return;
    }
    this.store.dispatch(addTrainingMember({ code, name }));
  }

  public openMember(member: TrainingMemberDto): void {
    const trainingCode = this.training()?.code;
    if (!trainingCode) {
      return;
    }

    // Same limit as the leaderboards: below it, the popup opens from the bottom and swipes down.
    const isSheet = this.breakpointObserver.isMatched(LEADERBOARD_MOBILE_QUERY);
    this.dialog
      .open<EditTrainingMemberPopupResult, EditTrainingMemberPopupData>(EditTrainingMemberPopup, {
        data: {
          trainingCode,
          member,
          isAdminPlayer: this.training()?.adminMemberId === member.id,
          isSheet,
        },
        ...(isSheet
          ? {
              positionStrategy: this.overlay.position().global().bottom('0').width('100%'),
              panelClass: 'popup-sheet-panel',
            }
          : { panelClass: 'dialog-panel' }),
        backdropClass: 'dialog-backdrop-light',
        disableClose: false,
      })
      .closed.subscribe((result) => {
        if (result === 'remove') {
          this.removeMember(member);
        }
      });
  }

  private removeMember(member: TrainingMemberDto): void {
    const code = this.training()?.code;
    if (!code) {
      return;
    }

    const data: ConfirmationData = {
      title: 'Retirer le membre',
      message: `${member.name} sera retiré(e) du roster du club. Les séances déjà jouées ne sont pas modifiées.`,
      confirmLabel: 'Retirer',
    };

    this.dialog
      .open<boolean, ConfirmationData>(ConfirmationPopupComponent, {
        data,
        panelClass: 'dialog-panel',
        backdropClass: 'dialog-backdrop-light',
        disableClose: false,
      })
      .closed.subscribe((confirmed) => {
        if (confirmed) {
          this.store.dispatch(removeTrainingMember({ code, memberId: member.id }));
        }
      });
  }
}
